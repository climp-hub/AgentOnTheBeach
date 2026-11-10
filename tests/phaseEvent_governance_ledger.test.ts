import './helpers/testEnvironment';
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import crypto from 'node:crypto';
import { createIsolatedDataDir } from './helpers/testDataIsolation';
import { StorageManager } from '../src/core/events/StorageManager';
import { SqliteWriteGateway } from '../src/core/events/SqliteWriteGateway';
import { GovernanceLedger } from '../src/core/events/GovernanceLedger';
import { GovernanceVerifier } from '../src/core/events/GovernanceVerifier';
import { canonicalizeJson } from '../src/core/events/canonical';

test('Stage 1C: Canonical Serialization, Hash Chaining, Ed25519 & Tamper Detection', async (t) => {
  const testDataDir = createIsolatedDataDir('phaseEvent_governance_ledger');
  const storage = new StorageManager({ baseDir: path.join(testDataDir, 'events') });
  const govDb = storage.getGovernanceDb();
  const govDbPath = storage.getGovernanceDbPath();
  const gateway = new SqliteWriteGateway(govDbPath);
  const ledger = new GovernanceLedger(govDb, gateway);

  // Generate an authentic Ed25519 keypair for tests
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

  t.after(() => {
    storage.closeAll();
  });

  await t.test('1. RFC 8785 Canonical JSON produces bit-exact deterministic byte streams regardless of key order', async () => {
    const objA = { z: 1, a: 2, m: { y: 'test', b: [3, 2, 1] } };
    const objB = { a: 2, m: { b: [3, 2, 1], y: 'test' }, z: 1 };

    const canonA = canonicalizeJson(objA);
    const canonB = canonicalizeJson(objB);

    assert.equal(canonA, canonB, 'Canonical JCS must produce identical byte strings for equivalent objects');
    assert.equal(canonA, '{"a":2,"m":{"b":[3,2,1],"y":"test"},"z":1}');
  });

  await t.test('2. Hash chaining links records sequentially from GENESIS to head with verified Ed25519 signatures', async () => {
    // Record 1: Executive Grant
    const payload1 = { grant_type: 'TOOL_EXECUTION', tool: 'dns_recon', authorized: true };
    const sig1 = crypto.sign(null, Buffer.from(canonicalizeJson(payload1), 'utf8'), privPem).toString('hex');

    const rec1 = await ledger.appendRecord({
      record_type: 'EXECUTIVE_GRANT',
      target_id: 'grant-001',
      signer_id: 'mgr-ava',
      signer_public_key: pubPem,
      signature: sig1,
      nonce: 'nonce-101',
      payload: payload1
    });

    assert.equal(rec1.sequence, 1);
    assert.equal(rec1.prev_hash, GovernanceLedger.GENESIS_HASH);
    assert.ok(rec1.hash);

    // Record 2: Review Verdict
    const payload2 = { verdict: 'APPROVED', reviewer: 'lead-marcus', task: 'task-sec-1' };
    const sig2 = crypto.sign(null, Buffer.from(canonicalizeJson(payload2), 'utf8'), privPem).toString('hex');

    const rec2 = await ledger.appendRecord({
      record_type: 'REVIEW_VERDICT',
      target_id: 'review-001',
      signer_id: 'lead-marcus',
      signer_public_key: pubPem,
      signature: sig2,
      nonce: 'nonce-102',
      payload: payload2
    });

    assert.equal(rec2.sequence, 2);
    assert.equal(rec2.prev_hash, rec1.hash, 'Record 2 prev_hash must strictly match Record 1 hash');

    // Verify chain integrity
    const chainCheck = await ledger.verifyChainIntegrity();
    assert.equal(chainCheck.valid, true);
    assert.equal(chainCheck.totalRecords, 2);
    assert.equal(chainCheck.headSequence, 2);
  });

  await t.test('3. Forged or invalid Ed25519 signature is rejected immediately at append time', async () => {
    const payload = { unauthorized: true };
    const fakeSignature = 'deadbeef'.repeat(16); // 64 bytes of garbage hex

    await assert.rejects(
      async () => {
        await ledger.appendRecord({
          record_type: 'EXECUTIVE_GRANT',
          target_id: 'grant-forged',
          signer_id: 'attacker-fake-boss',
          signer_public_key: pubPem,
          signature: fakeSignature,
          nonce: 'nonce-forged',
          payload
        });
      },
      /GOVERNANCE_SIGNATURE/
    );
  });

  await t.test('4. Merkle checkpoints seal record batches and are independently verifiable', async () => {
    // Append Record 3 so we have a clean batch
    const payload3 = { checkpoint_test: true };
    const sig3 = crypto.sign(null, Buffer.from(canonicalizeJson(payload3), 'utf8'), privPem).toString('hex');
    await ledger.appendRecord({
      record_type: 'AUDIT_RECORD',
      target_id: 'audit-001',
      signer_id: 'mgr-ava',
      signer_public_key: pubPem,
      signature: sig3,
      nonce: 'nonce-103',
      payload: payload3
    });

    const cp = await ledger.createCheckpoint('boss-user', pubPem, privPem, 'git-tag-v1.0.0');
    assert.ok(cp);
    assert.equal(cp.from_sequence, 1);
    assert.equal(cp.to_sequence, 3);
    assert.ok(cp.merkle_root);
    assert.ok(cp.signature);
    assert.equal(cp.external_anchor_ref, 'git-tag-v1.0.0');

    // Independent scanner verifies the database file
    const fileVerification = GovernanceVerifier.verifyDatabaseFile(govDbPath);
    assert.equal(fileVerification.valid, true);
    assert.equal(fileVerification.totalRecords, 3);
  });

  await t.test('5. TAMPER DETECTION: Modifying a byte in SQLite causes verification to fail closed', async () => {
    // Tamper with record 2 payload directly in the SQLite table
    govDb.prepare("UPDATE governance_records SET payload_json = '{\"tampered\":true}' WHERE sequence = 2").run();

    // Verify via ledger: must detect hash mismatch
    const tamperedLedgerCheck = await ledger.verifyChainIntegrity();
    assert.equal(tamperedLedgerCheck.valid, false, 'Tampered chain must fail verification');
    assert.ok(tamperedLedgerCheck.error?.includes('HASH_MISMATCH') || tamperedLedgerCheck.error?.includes('HASH_CHAIN_BROKEN'));

    // Verify via independent scanner: must also fail closed
    const tamperedScannerCheck = GovernanceVerifier.verifyDatabaseFile(govDbPath);
    assert.equal(tamperedScannerCheck.valid, false, 'Independent verifier must fail closed on tampered database file');
    assert.ok(tamperedScannerCheck.error);
  });
});
