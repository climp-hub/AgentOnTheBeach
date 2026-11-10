import './helpers/testEnvironment';
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import fs from 'fs';
import crypto from 'node:crypto';
import { createIsolatedDataDir } from './helpers/testDataIsolation';
import { StorageManager } from '../src/core/events/StorageManager';
import { SqliteWriteGateway } from '../src/core/events/SqliteWriteGateway';
import { ProductionPointerStore } from '../src/core/events/ProductionPointerStore';
import { GovernanceLedger } from '../src/core/events/GovernanceLedger';
import { EventStoreBackup } from '../src/core/events/EventStoreBackup';
import { CrashRecoveryCoordinator } from '../src/core/events/CrashRecoveryCoordinator';
import { canonicalizeJson } from '../src/core/events/canonical';

test('Stage 1D: Hot Online Backup, Digest Verification & Crash Recovery', async (t) => {
  const testDataDir = createIsolatedDataDir('phaseEvent_backup_recovery');
  const storage = new StorageManager({ baseDir: path.join(testDataDir, 'events') });
  const eventsDb = storage.getEventsDb();
  const govDb = storage.getGovernanceDb();

  const eventsGateway = new SqliteWriteGateway(storage.getEventsDbPath());
  const govGateway = new SqliteWriteGateway(storage.getGovernanceDbPath());

  const pointerStore = new ProductionPointerStore(eventsDb, eventsGateway);
  const govLedger = new GovernanceLedger(govDb, govGateway);
  const recoveryCoordinator = new CrashRecoveryCoordinator(pointerStore, govLedger);

  // Keypair for signing grants in recovery tests
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

  t.after(() => {
    storage.closeAll();
  });

  await t.test('1. Hot Online Backup via VACUUM INTO produces valid copy and matching SHA-256 checksum', async () => {
    // Insert dummy record into eventsDb
    eventsDb.prepare(`
      INSERT INTO domain_events (
        event_id, aggregate_type, aggregate_id, aggregate_sequence,
        event_name, schema_version, causation_id, correlation_id,
        actor_id, occurred_at, payload_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('evt-bk-1', 'task', 'task-bk', 1, 'BackupTest', 1, null, 'corr-b', 'actor', new Date().toISOString(), '{}');

    const backupDir = path.join(testDataDir, 'backups');
    const backupRecord = await EventStoreBackup.createHotBackup(
      eventsDb,
      storage.getEventsDbPath(),
      backupDir
    );

    assert.ok(backupRecord);
    assert.ok(fs.existsSync(backupRecord.destination_path));
    assert.ok(backupRecord.checksum_sha256);
    assert.ok(backupRecord.file_size_bytes > 0);

    // Verify checksum matches file on disk
    const isValid = EventStoreBackup.verifyBackupChecksum(
      backupRecord.destination_path,
      backupRecord.checksum_sha256
    );
    assert.equal(isValid, true, 'Backup checksum must match file content');
  });

  await t.test('2. Crash Recovery Scenario A: Pending promotion with valid verified grant promotes to ACTIVE', async () => {
    const proposalId = 'prop-skill-v2';
    const artifactDigest = 'sha256:1122334455667788';
    const pointerName = 'active_scanner_skill';

    // 1. Initialize current active pointer to v1.0.0
    await pointerStore.switchPointer({
      pointer_name: pointerName,
      active_version: 'v1.0.0',
      artifact_digest: 'sha256:0000000000000000',
      governance_grant_seq: 1,
      switched_at: new Date().toISOString()
    });

    // 2. Commit a valid executive grant for proposalId to the governance ledger
    const grantPayload = {
      action: 'APPROVE_PROMOTION',
      proposal_id: proposalId,
      artifact_digest: artifactDigest,
      proposed_version: 'v2.0.0'
    };
    const sig = crypto.sign(null, Buffer.from(canonicalizeJson(grantPayload), 'utf8'), privPem).toString('hex');

    await govLedger.appendRecord({
      record_type: 'EXECUTIVE_GRANT',
      target_id: proposalId,
      signer_id: 'boss-user',
      signer_public_key: pubPem,
      signature: sig,
      nonce: 'nonce-grant-v2',
      payload: grantPayload
    });

    // 3. Reconcile crash recovery
    const recoveryOutcome = await recoveryCoordinator.reconcilePromotion({
      proposal_id: proposalId,
      pointer_name: pointerName,
      proposed_version: 'v2.0.0',
      artifact_digest: artifactDigest,
      status: 'PROMOTION_PENDING'
    });

    assert.equal(recoveryOutcome.status, 'ACTIVE');
    assert.ok(recoveryOutcome.reason.includes('Verified executive grant'));

    // Verify pointer was updated to proposed version
    const updatedPointer = await pointerStore.getActivePointer(pointerName);
    assert.equal(updatedPointer?.active_version, 'v2.0.0');
    assert.equal(updatedPointer?.artifact_digest, artifactDigest);
    assert.equal(updatedPointer?.previous_pointer_ref, 'v1.0.0');
  });

  await t.test('3. Crash Recovery Scenario B: Pending promotion without grant aborts and deletes staging WITHOUT Git revert', async () => {
    const proposalId = 'prop-unapproved-mutation';
    const artifactDigest = 'sha256:9988776655443322';
    const pointerName = 'active_scanner_skill';

    // Create a dummy staging workspace
    const stagingDir = path.join(testDataDir, 'workspaces', 'staging-unapproved');
    fs.mkdirSync(stagingDir, { recursive: true });
    fs.writeFileSync(path.join(stagingDir, 'patch.diff'), 'dummy diff content', 'utf8');
    assert.ok(fs.existsSync(stagingDir));

    // Reconcile without any grant in governance ledger
    const recoveryOutcome = await recoveryCoordinator.reconcilePromotion({
      proposal_id: proposalId,
      pointer_name: pointerName,
      proposed_version: 'v3.0.0-unapproved',
      artifact_digest: artifactDigest,
      staging_path: stagingDir,
      status: 'PROMOTION_PENDING'
    });

    assert.equal(recoveryOutcome.status, 'PROMOTION_ABORTED');
    assert.ok(recoveryOutcome.reason.includes('No valid executive grant found'));
    assert.ok(recoveryOutcome.reason.includes('zero Git rollback'));

    // Staging workspace is deleted
    assert.ok(!fs.existsSync(stagingDir), 'Staging workspace must be deleted upon abortion');

    // Production pointer remains untouched at v2.0.0
    const currentPointer = await pointerStore.getActivePointer(pointerName);
    assert.equal(currentPointer?.active_version, 'v2.0.0');
  });

  await t.test('4. Crash Recovery Scenario C: Partial activation without grant reverts active pointer to ROLLED_BACK', async () => {
    const pointerName = 'active_corrupted_pointer';

    // Simulate a crash where the pointer was already switched to v3.0.0 but grant was never recorded
    await pointerStore.switchPointer({
      pointer_name: pointerName,
      active_version: 'v3.0.0-unauthorized',
      artifact_digest: 'sha256:unauth',
      governance_grant_seq: 999,
      switched_at: new Date().toISOString(),
      previous_pointer_ref: 'v2.5.0-safe'
    });

    const recoveryOutcome = await recoveryCoordinator.reconcilePromotion({
      proposal_id: 'prop-unauth',
      pointer_name: pointerName,
      proposed_version: 'v3.0.0-unauthorized',
      artifact_digest: 'sha256:unauth',
      status: 'PROMOTION_PENDING'
    });

    assert.equal(recoveryOutcome.status, 'ROLLED_BACK');
    assert.ok(recoveryOutcome.reason.includes('reverted to previous version'));

    // Pointer must be reverted to previous safe reference
    const revertedPointer = await pointerStore.getActivePointer(pointerName);
    assert.equal(revertedPointer?.active_version, 'v2.5.0-safe');
  });
});
