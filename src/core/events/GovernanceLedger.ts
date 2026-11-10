import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import { GovernanceRecord, GovernanceCheckpoint, VerificationResult, IGovernanceLedger } from './types';
import { SqliteWriteGateway } from './SqliteWriteGateway';
import { canonicalizeJson } from './canonical';

export class GovernanceLedger implements IGovernanceLedger {
  public static readonly GENESIS_HASH = 'GENESIS_AGENT_OFFICE_ON_THE_BEACH_2026_d583a0041066';

  constructor(
    private db: DatabaseSync,
    private writeGateway: SqliteWriteGateway
  ) {}

  /**
   * Appends an immutable, signed governance record into governance.db.
   * Enforces RFC 8785 canonical serialization, continuous SHA-256 hash chaining,
   * and Ed25519 signature verification.
   */
  public async appendRecord<T>(record: {
    record_type: string;
    target_id: string;
    signer_id: string;
    signer_public_key: string; // PEM string or public key representation
    signature: string; // Hex-encoded Ed25519 signature
    nonce: string;
    expires_at?: string | null;
    payload: T;
  }): Promise<GovernanceRecord<T>> {
    return await this.writeGateway.executeWrite(() => {
      // 1. Fetch current tip of the governance chain
      const headStmt = this.db.prepare(
        'SELECT sequence, hash FROM governance_records ORDER BY sequence DESC LIMIT 1'
      );
      const head: any = headStmt.get();

      const nextSequence = (head?.sequence ?? 0) + 1;
      const prevHash = head?.hash ?? GovernanceLedger.GENESIS_HASH;

      // 2. Canonicalize payload via RFC 8785 JCS
      const canonicalPayload = canonicalizeJson(record.payload);

      // 3. Verify Ed25519 signature over canonical payload
      const payloadBuffer = Buffer.from(canonicalPayload, 'utf8');
      const sigBuffer = Buffer.from(record.signature, 'hex');

      let isValidSig = false;
      try {
        isValidSig = crypto.verify(null, payloadBuffer, record.signer_public_key, sigBuffer);
      } catch (err: any) {
        throw new Error(`GOVERNANCE_SIGNATURE_ERROR: Signature verification error: ${err.message}`);
      }

      if (!isValidSig) {
        throw new Error(
          `GOVERNANCE_SIGNATURE_INVALID: Cryptographic signature verification failed for signer [${record.signer_id}].`
        );
      }

      // 4. Compute continuous SHA-256 hash: SHA-256(prev_hash + record_type + target_id + signer_id + nonce + canonical_payload)
      const toHash = `${prevHash}:${record.record_type}:${record.target_id}:${record.signer_id}:${record.nonce}:${canonicalPayload}`;
      const hash = crypto.createHash('sha256').update(toHash, 'utf8').digest('hex');

      const createdAt = new Date().toISOString();

      // 5. Commit record to governance.db
      const insertStmt = this.db.prepare(`
        INSERT INTO governance_records (
          sequence, prev_hash, hash, record_type, target_id,
          signer_id, signer_public_key, signature, nonce,
          created_at, expires_at, payload_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      insertStmt.run(
        nextSequence,
        prevHash,
        hash,
        record.record_type,
        record.target_id,
        record.signer_id,
        record.signer_public_key,
        record.signature,
        record.nonce,
        createdAt,
        record.expires_at || null,
        canonicalPayload
      );

      return {
        sequence: nextSequence,
        prev_hash: prevHash,
        hash,
        ...record,
        created_at: createdAt
      };
    });
  }

  public async getRecord(sequence: number): Promise<GovernanceRecord | null> {
    const stmt = this.db.prepare(`
      SELECT sequence, prev_hash, hash, record_type, target_id,
             signer_id, signer_public_key, signature, nonce,
             created_at, expires_at, payload_json
      FROM governance_records
      WHERE sequence = ?
    `);

    const row: any = stmt.get(sequence);
    if (!row) return null;

    return {
      sequence: row.sequence,
      prev_hash: row.prev_hash,
      hash: row.hash,
      record_type: row.record_type,
      target_id: row.target_id,
      signer_id: row.signer_id,
      signer_public_key: row.signer_public_key,
      signature: row.signature,
      nonce: row.nonce,
      created_at: row.created_at,
      expires_at: row.expires_at,
      payload: JSON.parse(row.payload_json)
    };
  }

  /**
   * Computes binary Merkle root over an array of SHA-256 hash strings.
   */
  public static computeMerkleRoot(hashes: string[]): string {
    if (hashes.length === 0) return crypto.createHash('sha256').update('', 'utf8').digest('hex');
    let currentLevel = hashes.slice();

    while (currentLevel.length > 1) {
      const nextLevel: string[] = [];
      for (let i = 0; i < currentLevel.length; i += 2) {
        const left = currentLevel[i];
        const right = i + 1 < currentLevel.length ? currentLevel[i + 1] : left;
        const combined = crypto.createHash('sha256').update(`${left}:${right}`, 'utf8').digest('hex');
        nextLevel.push(combined);
      }
      currentLevel = nextLevel;
    }

    return currentLevel[0];
  }

  /**
   * Creates an independently verifiable Merkle checkpoint sealing records fromSequence..toSequence.
   */
  public async createCheckpoint(
    signerId: string,
    signerPublicKey: string,
    privateKeyPem: string,
    anchorRef?: string
  ): Promise<GovernanceCheckpoint> {
    return await this.writeGateway.executeWrite(() => {
      // 1. Fetch latest checkpoint to determine start sequence
      const latestCp = this.db.prepare(
        'SELECT to_sequence FROM governance_checkpoints ORDER BY checkpoint_sequence DESC LIMIT 1'
      ).get() as any;

      const fromSeq = (latestCp?.to_sequence ?? 0) + 1;

      // 2. Fetch records in batch
      const recordsStmt = this.db.prepare(
        'SELECT sequence, hash FROM governance_records WHERE sequence >= ? ORDER BY sequence ASC'
      );
      const rows: any[] = recordsStmt.all(fromSeq);

      if (rows.length === 0) {
        throw new Error('GOVERNANCE_CHECKPOINT_EMPTY: No new governance records to seal in checkpoint.');
      }

      const toSeq = rows[rows.length - 1].sequence;
      const chainHeadHash = rows[rows.length - 1].hash;
      const recordHashes = rows.map(r => r.hash);
      const merkleRoot = GovernanceLedger.computeMerkleRoot(recordHashes);

      // 3. Construct checkpoint payload and sign with Ed25519
      const createdAt = new Date().toISOString();
      const cpData = `${fromSeq}:${toSeq}:${merkleRoot}:${chainHeadHash}:${signerId}:${createdAt}`;
      const sigBuffer = crypto.sign(null, Buffer.from(cpData, 'utf8'), privateKeyPem);
      const signature = sigBuffer.toString('hex');

      // 4. Commit checkpoint
      const insertStmt = this.db.prepare(`
        INSERT INTO governance_checkpoints (
          from_sequence, to_sequence, merkle_root, chain_head_hash,
          signer_id, signature, external_anchor_ref, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const info = insertStmt.run(
        fromSeq,
        toSeq,
        merkleRoot,
        chainHeadHash,
        signerId,
        signature,
        anchorRef || null,
        createdAt
      );

      return {
        checkpoint_sequence: Number(info.lastInsertRowid),
        from_sequence: fromSeq,
        to_sequence: toSeq,
        merkle_root: merkleRoot,
        chain_head_hash: chainHeadHash,
        signer_id: signerId,
        signature,
        external_anchor_ref: anchorRef || null,
        created_at: createdAt
      };
    });
  }

  public async getLatestCheckpoint(): Promise<GovernanceCheckpoint | null> {
    const stmt = this.db.prepare(
      'SELECT checkpoint_sequence, from_sequence, to_sequence, merkle_root, chain_head_hash, signer_id, signature, external_anchor_ref, created_at FROM governance_checkpoints ORDER BY checkpoint_sequence DESC LIMIT 1'
    );
    const row: any = stmt.get();
    if (!row) return null;
    return {
      checkpoint_sequence: row.checkpoint_sequence,
      from_sequence: row.from_sequence,
      to_sequence: row.to_sequence,
      merkle_root: row.merkle_root,
      chain_head_hash: row.chain_head_hash,
      signer_id: row.signer_id,
      signature: row.signature,
      external_anchor_ref: row.external_anchor_ref,
      created_at: row.created_at
    };
  }

  /**
   * Verifies the cryptographic integrity of the entire chain from genesis to tip.
   */
  public async verifyChainIntegrity(fromSequence: number = 1, toSequence?: number): Promise<VerificationResult> {
    const query = toSequence
      ? 'SELECT sequence, prev_hash, hash, record_type, target_id, signer_id, signer_public_key, signature, nonce, payload_json FROM governance_records WHERE sequence >= ? AND sequence <= ? ORDER BY sequence ASC'
      : 'SELECT sequence, prev_hash, hash, record_type, target_id, signer_id, signer_public_key, signature, nonce, payload_json FROM governance_records WHERE sequence >= ? ORDER BY sequence ASC';

    const stmt = this.db.prepare(query);
    const rows: any[] = toSequence ? stmt.all(fromSequence, toSequence) : stmt.all(fromSequence);

    if (rows.length === 0) {
      return { valid: true, totalRecords: 0 };
    }

    let expectedPrev: string;
    if (fromSequence === 1) {
      expectedPrev = GovernanceLedger.GENESIS_HASH;
    } else {
      const prevRow: any = this.db.prepare('SELECT hash FROM governance_records WHERE sequence = ?').get(fromSequence - 1);
      if (!prevRow) {
        return { valid: false, totalRecords: 0, error: `Missing preceding record at sequence ${fromSequence - 1}` };
      }
      expectedPrev = prevRow.hash;
    }

    for (let i = 0; i < rows.length; i++) {
      const rec = rows[i];
      const expectedSeq = fromSequence + i;

      if (rec.sequence !== expectedSeq) {
        return {
          valid: false,
          totalRecords: rows.length,
          error: `SEQUENCE_GAP_DETECTED: Expected sequence ${expectedSeq}, found ${rec.sequence}`
        };
      }

      if (rec.prev_hash !== expectedPrev) {
        return {
          valid: false,
          totalRecords: rows.length,
          error: `HASH_CHAIN_BROKEN at sequence ${rec.sequence}: expected prev_hash [${expectedPrev}], recorded [${rec.prev_hash}]`
        };
      }

      // Re-canonicalize and re-hash
      let parsedPayload: any;
      try {
        parsedPayload = JSON.parse(rec.payload_json);
      } catch {
        return { valid: false, totalRecords: rows.length, error: `MALFORMED_JSON at sequence ${rec.sequence}` };
      }

      const canonicalPayload = canonicalizeJson(parsedPayload);
      const toHash = `${rec.prev_hash}:${rec.record_type}:${rec.target_id}:${rec.signer_id}:${rec.nonce}:${canonicalPayload}`;
      const computedHash = crypto.createHash('sha256').update(toHash, 'utf8').digest('hex');

      if (computedHash !== rec.hash) {
        return {
          valid: false,
          totalRecords: rows.length,
          error: `HASH_MISMATCH at sequence ${rec.sequence}: recorded [${rec.hash}], computed [${computedHash}] (Tampering detected!)`
        };
      }

      // Re-verify Ed25519 signature
      try {
        const isValid = crypto.verify(
          null,
          Buffer.from(canonicalPayload, 'utf8'),
          rec.signer_public_key,
          Buffer.from(rec.signature, 'hex')
        );
        if (!isValid) {
          return {
            valid: false,
            totalRecords: rows.length,
            error: `SIGNATURE_FORGERY_DETECTED at sequence ${rec.sequence}: Signature invalid for signer [${rec.signer_id}]`
          };
        }
      } catch (err: any) {
        return {
          valid: false,
          totalRecords: rows.length,
          error: `SIGNATURE_VERIFICATION_ERROR at sequence ${rec.sequence}: ${err.message}`
        };
      }

      expectedPrev = rec.hash;
    }

    const headSeq = rows[rows.length - 1].sequence;
    const headHash = rows[rows.length - 1].hash;

    return {
      valid: true,
      totalRecords: rows.length,
      headSequence: headSeq,
      headHash: headHash
    };
  }
}
