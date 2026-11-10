import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import { VerificationResult } from './types';
import { GovernanceLedger } from './GovernanceLedger';
import { canonicalizeJson } from './canonical';

export class GovernanceVerifier {
  /**
   * Independently scans and validates a governance.db database file.
   * Runs in read-only mode with zero write privileges.
   */
  public static verifyDatabaseFile(dbPath: string): VerificationResult {
    let db: DatabaseSync | null = null;
    try {
      db = new DatabaseSync(dbPath, { readOnly: true });

      const recordsStmt = db.prepare(
        'SELECT sequence, prev_hash, hash, record_type, target_id, signer_id, signer_public_key, signature, nonce, payload_json FROM governance_records ORDER BY sequence ASC'
      );
      const rows: any[] = recordsStmt.all();

      if (rows.length === 0) {
        return { valid: true, totalRecords: 0 };
      }

      let expectedPrev = GovernanceLedger.GENESIS_HASH;

      for (let i = 0; i < rows.length; i++) {
        const rec = rows[i];
        const expectedSeq = i + 1;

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

        const canonicalPayload = canonicalizeJson(JSON.parse(rec.payload_json));
        const toHash = `${rec.prev_hash}:${rec.record_type}:${rec.target_id}:${rec.signer_id}:${rec.nonce}:${canonicalPayload}`;
        const computedHash = crypto.createHash('sha256').update(toHash, 'utf8').digest('hex');

        if (computedHash !== rec.hash) {
          return {
            valid: false,
            totalRecords: rows.length,
            error: `HASH_MISMATCH at sequence ${rec.sequence}: recorded [${rec.hash}], computed [${computedHash}] (Tampering detected!)`
          };
        }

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

        expectedPrev = rec.hash;
      }

      // Verify checkpoints
      const cpStmt = db.prepare('SELECT * FROM governance_checkpoints ORDER BY checkpoint_sequence ASC');
      const checkpoints: any[] = cpStmt.all();

      for (const cp of checkpoints) {
        const batchStmt = db.prepare(
          'SELECT hash FROM governance_records WHERE sequence >= ? AND sequence <= ? ORDER BY sequence ASC'
        );
        const batchRows: any[] = batchStmt.all(cp.from_sequence, cp.to_sequence);
        const hashes = batchRows.map(r => r.hash);
        const computedMerkle = GovernanceLedger.computeMerkleRoot(hashes);

        if (computedMerkle !== cp.merkle_root) {
          return {
            valid: false,
            totalRecords: rows.length,
            error: `CHECKPOINT_MERKLE_MISMATCH at checkpoint ${cp.checkpoint_sequence}: recorded [${cp.merkle_root}], computed [${computedMerkle}]`
          };
        }
      }

      const headSeq = rows[rows.length - 1].sequence;
      const headHash = rows[rows.length - 1].hash;

      return {
        valid: true,
        totalRecords: rows.length,
        headSequence: headSeq,
        headHash: headHash
      };
    } catch (err: any) {
      return {
        valid: false,
        totalRecords: 0,
        error: `VERIFIER_EXECUTION_ERROR: ${err.message}`
      };
    } finally {
      if (db) db.close();
    }
  }
}
