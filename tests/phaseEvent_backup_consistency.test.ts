import './helpers/testEnvironment';
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import fs from 'fs';
import os from 'os';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { createIsolatedDataDir } from './helpers/testDataIsolation';
import { StorageManager } from '../src/core/events/StorageManager';
import { SqliteWriteGateway, getLinuxProcessStartTime } from '../src/core/events/SqliteWriteGateway';
import { EventStore } from '../src/core/events/EventStore';
import { ProductionPointerStore } from '../src/core/events/ProductionPointerStore';
import { ConsumerInbox } from '../src/core/events/ConsumerInbox';
import { DeliveryReceiptBuffer } from '../src/core/events/DeliveryReceiptBuffer';
import { GovernanceLedger } from '../src/core/events/GovernanceLedger';
import { EventStoreBackup, StagingLease, syncDirectory, readLeaseSafe } from '../src/core/events/EventStoreBackup';
import { canonicalizeJson } from '../src/core/events/canonical';

test('Phase 2 Stage 1 R1: Three-Database Consistent Online Backup & Verification', async (t) => {
  const testDataDir = createIsolatedDataDir('phaseEvent_backup_consistency');
  const baseDir = path.join(testDataDir, 'events');
  const storage = new StorageManager({ baseDir });

  const eventsDb = storage.getEventsDb();
  const receiptsDb = storage.getReceiptsDb();
  const govDb = storage.getGovernanceDb();

  const eventsGateway = new SqliteWriteGateway(storage.getEventsDbPath());
  const receiptsGateway = new SqliteWriteGateway(storage.getReceiptsDbPath());
  const govGateway = new SqliteWriteGateway(storage.getGovernanceDbPath());

  const eventStore = new EventStore(eventsDb, eventsGateway);
  const pointerStore = new ProductionPointerStore(eventsDb, eventsGateway);
  const inbox = new ConsumerInbox(eventsDb, eventsGateway);
  const receipts = new DeliveryReceiptBuffer(receiptsDb, receiptsGateway);
  const govLedger = new GovernanceLedger(govDb, govGateway);

  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

  t.after(() => {
    storage.closeAll();
  });

  // =========================================================================
  // Seed Consistent Test State Across All 3 Databases
  // =========================================================================
  // 1. Governance Record: Executive Grant for Scanner v1
  const grantPayload = { proposal_id: 'prop-sec-01', artifact_digest: 'sha256:abc123456789' };
  const grantSig = crypto.sign(null, Buffer.from(canonicalizeJson(grantPayload), 'utf8'), privPem).toString('hex');
  const govRecord = await govLedger.appendRecord({
    record_type: 'EXECUTIVE_GRANT',
    target_id: 'prop-sec-01',
    signer_id: 'boss-user',
    signer_public_key: pubPem,
    signature: grantSig,
    nonce: 'nonce-grant-01',
    payload: grantPayload
  });

  // Create Merkle Checkpoint in governance.db
  await govLedger.createCheckpoint('boss-user', pubPem, privPem);

  // 2. Production Pointer in events.db bound to Governance Grant #1
  await pointerStore.switchPointer({
    pointer_name: 'active_scanner_v1',
    active_version: 'v1.0.0',
    artifact_digest: 'sha256:abc123456789',
    governance_grant_seq: govRecord.sequence,
    switched_at: new Date().toISOString()
  });

  // 3. Domain Events across 2 aggregates in events.db
  await eventStore.append('task', 'task-1', 0, [
    {
      event_id: 'evt-task-1',
      event_name: 'TaskCreated',
      schema_version: 1,
      causation_id: null,
      correlation_id: 'corr-1',
      actor_id: 'worker',
      occurred_at: new Date().toISOString(),
      payload: { title: 'T1' }
    }
  ]);
  await eventStore.append('task', 'task-2', 0, [
    {
      event_id: 'evt-task-2',
      event_name: 'TaskCreated',
      schema_version: 1,
      causation_id: null,
      correlation_id: 'corr-2',
      actor_id: 'worker',
      occurred_at: new Date().toISOString(),
      payload: { title: 'T2' }
    }
  ]);

  // 4. Consumer Inbox in events.db
  await inbox.recordOutcome({
    consumer_id: 'worker-alex',
    consumer_group: 'secops',
    event_id: 'evt-task-1',
    handler_id: 'dispatch',
    aggregate_type: 'task',
    aggregate_id: 'task-1',
    aggregate_sequence: 1,
    status: 'COMPLETED',
    outcome_hash: 'sha256:task-1-hash',
    processed_at: 1700000000000
  });

  // 5. Transport Receipts in receipts.db
  await receipts.recordDispatch({
    receipt_id: 'rec-01',
    sequence: 1,
    client_id: 'browser-01',
    event_id: 'evt-task-1',
    fencing_token: 10
  });

  const backupDir = path.join(testDataDir, 'backups_coordinated');

  // =========================================================================
  // 1. Coordinated Three-Database Backup
  // =========================================================================
  await t.test('1. Three-database coordinated backup creates valid manifest and file digests', async () => {
    const manifest = await EventStoreBackup.createCoordinatedBackup({
      eventsDb,
      receiptsDb,
      governanceDb: govDb,
      eventsGateway,
      receiptsGateway,
      governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir
    });

    assert.equal(manifest.schema_version, '1.0.0');
    assert.equal(manifest.coordination_mode, 'COORDINATED_WRITE_FENCE');
    assert.ok(manifest.backup_timestamp);

    // Verify events checkpoints
    assert.equal(manifest.databases.events.event_count, 2);
    assert.equal(manifest.databases.events.aggregate_checkpoints['task:task-1'], 1);
    assert.equal(manifest.databases.events.aggregate_checkpoints['task:task-2'], 1);
    assert.equal(manifest.databases.events.consumer_inbox_watermark.record_count, 1);
    assert.equal(manifest.databases.events.production_pointers['active_scanner_v1'].active_version, 'v1.0.0');
    assert.equal(manifest.databases.events.production_pointers['active_scanner_v1'].governance_grant_seq, 1);

    // Verify receipts checkpoints
    assert.equal(manifest.databases.receipts.receipt_count, 1);

    // Verify governance checkpoints
    assert.equal(manifest.databases.governance.max_sequence, 1);
    assert.ok(manifest.databases.governance.head_hash);
    assert.ok(manifest.databases.governance.latest_checkpoint_root);

    // Verify files on disk match computed digests
    for (const key of ['events', 'receipts', 'governance'] as const) {
      const entry = manifest.databases[key];
      assert.ok(fs.existsSync(entry.destination_path));
      const bytes = fs.readFileSync(entry.destination_path);
      const computedHash = crypto.createHash('sha256').update(bytes).digest('hex');
      assert.equal(computedHash, entry.checksum_sha256);
    }
  });

  // =========================================================================
  // 2. Restore and Reconcile in Isolated Recovery Directory
  // =========================================================================
  await t.test('2. Restore into isolated recovery directory preserves original databases and passes reconciliation', async () => {
    const manifestPath = path.join(backupDir, 'manifest.json');
    const recoveryDir = path.join(testDataDir, 'recovery_isolated');

    // Record original file sizes and mtimes
    const origEventsMtime = fs.statSync(storage.getEventsDbPath()).mtimeMs;
    const origGovMtime = fs.statSync(storage.getGovernanceDbPath()).mtimeMs;

    const restoreResult = await EventStoreBackup.restoreAndVerify(manifestPath, recoveryDir);

    assert.equal(restoreResult.success, true);
    assert.equal(restoreResult.reconciliation.governance_chain_valid, true);
    assert.equal(restoreResult.reconciliation.domain_governance_reconciled, true);
    assert.equal(restoreResult.reconciliation.checked_production_pointers, 1);

    // Original database files are 100% UNTOUCHED
    assert.equal(fs.statSync(storage.getEventsDbPath()).mtimeMs, origEventsMtime);
    assert.equal(fs.statSync(storage.getGovernanceDbPath()).mtimeMs, origGovMtime);

    // Restored files exist in recoveryDir
    assert.ok(fs.existsSync(path.join(recoveryDir, 'events.db')));
    assert.ok(fs.existsSync(path.join(recoveryDir, 'receipts.db')));
    assert.ok(fs.existsSync(path.join(recoveryDir, 'governance.db')));
  });

  // =========================================================================
  // 3. Failure Mode: Corrupted Backup File Fails Closed
  // =========================================================================
  await t.test('3. Failure Mode: Corrupted backup file (SHA-256 bit flip) fails closed during restore', async () => {
    const manifestPath = path.join(backupDir, 'manifest.json');
    const corruptRecoveryDir = path.join(testDataDir, 'recovery_corrupt_fail');

    // Create a modified copy of backup with a bit flip in events backup file
    const corruptBackupDir = path.join(testDataDir, 'backups_corrupted');
    fs.mkdirSync(corruptBackupDir, { recursive: true });

    // Copy manifest and files
    fs.copyFileSync(manifestPath, path.join(corruptBackupDir, 'manifest.json'));
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

    for (const key of ['receipts', 'governance'] as const) {
      fs.copyFileSync(manifest.databases[key].destination_path, path.join(corruptBackupDir, manifest.databases[key].file_name));
    }

    // Tamper with events backup: flip 1 byte
    const eventsBytes = fs.readFileSync(manifest.databases.events.destination_path);
    eventsBytes[eventsBytes.length - 1] ^= 0xff; // bit flip!
    const tamperedEventsPath = path.join(corruptBackupDir, manifest.databases.events.file_name);
    fs.writeFileSync(tamperedEventsPath, eventsBytes);

    // Update destination_path in manifest copy to point to tampered files
    manifest.databases.events.destination_path = tamperedEventsPath;
    manifest.databases.receipts.destination_path = path.join(corruptBackupDir, manifest.databases.receipts.file_name);
    manifest.databases.governance.destination_path = path.join(corruptBackupDir, manifest.databases.governance.file_name);
    fs.writeFileSync(path.join(corruptBackupDir, 'manifest.json'), JSON.stringify(manifest));

    // Restore must reject due to checksum mismatch and fail closed!
    await assert.rejects(
      async () => {
        await EventStoreBackup.restoreAndVerify(path.join(corruptBackupDir, 'manifest.json'), corruptRecoveryDir);
      },
      /Checksum mismatch.*File corrupted/
    );
  });

  // =========================================================================
  // 4. Failure Mode: Domain/Governance Correspondence Failure
  // =========================================================================
  await t.test('4. Failure Mode: Production pointer referencing forged/missing governance grant fails closed', async () => {
    const forgedBackupDir = path.join(testDataDir, 'backups_forged_grant');
    const forgedRecoveryDir = path.join(testDataDir, 'recovery_forged_fail');
    fs.mkdirSync(forgedBackupDir, { recursive: true });

    const manifestPath = path.join(backupDir, 'manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

    // Copy valid receipts and governance backups
    for (const key of ['receipts', 'governance'] as const) {
      const dest = path.join(forgedBackupDir, manifest.databases[key].file_name);
      fs.copyFileSync(manifest.databases[key].destination_path, dest);
      manifest.databases[key].destination_path = dest;
    }

    // Create an events backup containing a production pointer referencing non-existent grant #9999
    const tamperedEventsDbPath = path.join(forgedBackupDir, manifest.databases.events.file_name);
    fs.copyFileSync(manifest.databases.events.destination_path, tamperedEventsDbPath);

    const { DatabaseSync: LocalDb } = await import('node:sqlite');
    const localDb = new LocalDb(tamperedEventsDbPath);
    localDb.prepare('UPDATE production_pointers SET governance_grant_seq = 9999 WHERE pointer_name = ?').run('active_scanner_v1');
    localDb.close();

    // Recompute checksum for this tampered DB file so checksum passes but correspondence check fails
    const newBytes = fs.readFileSync(tamperedEventsDbPath);
    manifest.databases.events.destination_path = tamperedEventsDbPath;
    manifest.databases.events.checksum_sha256 = crypto.createHash('sha256').update(newBytes).digest('hex');
    fs.writeFileSync(path.join(forgedBackupDir, 'manifest.json'), JSON.stringify(manifest));

    // Restore must detect correspondence failure and fail closed!
    await assert.rejects(
      async () => {
        await EventStoreBackup.restoreAndVerify(path.join(forgedBackupDir, 'manifest.json'), forgedRecoveryDir);
      },
      /RESTORE_RECONCILIATION_FAILED: Production pointer "active_scanner_v1" references non-existent governance grant #9999/
    );
  });

  // =========================================================================
  // 5. Failure Mode: Interrupted Backup (Missing DB File)
  // =========================================================================
  await t.test('5. Failure Mode: Interrupted backup (missing DB file) fails closed', async () => {
    const interruptedDir = path.join(testDataDir, 'backups_interrupted');
    fs.mkdirSync(interruptedDir, { recursive: true });

    const manifest = {
      schema_version: '1.0.0',
      backup_id: 'interrupted-01',
      databases: {
        events: { destination_path: path.join(interruptedDir, 'events.db'), checksum_sha256: 'abc' },
        receipts: { destination_path: path.join(interruptedDir, 'receipts.db'), checksum_sha256: 'def' },
        governance: { destination_path: path.join(interruptedDir, 'governance.db'), checksum_sha256: 'ghi' }
      }
    };
    const manifestPath = path.join(interruptedDir, 'manifest.json');
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));

    // No DB files were written (simulating crash before file completion)
    await assert.rejects(
      async () => {
        await EventStoreBackup.restoreAndVerify(manifestPath, path.join(testDataDir, 'recovery_interrupted'));
      },
      /Missing backup file/
    );
  });

  // =========================================================================
  // 6. Crash-Safe Publication: Staging Directory Isolation and Atomic Rename
  // =========================================================================
  await t.test('6. Crash-safe publication: Uses isolated staging directory, atomic rename, and purges abandoned staging sets', async () => {
    const publicationBackupDir = path.join(testDataDir, 'backups_staging_test');
    fs.mkdirSync(publicationBackupDir, { recursive: true });

    // Seed a simulated abandoned staging directory from a crashed process with verifiable dead lease
    const abandonedStaging = path.join(publicationBackupDir, '.staging_backup-crashed_123456');
    fs.mkdirSync(abandonedStaging, { recursive: true });
    EventStoreBackup.writeLease(abandonedStaging, {
      backupId: 'backup-crashed-123456',
      ownerToken: 'crashed-token-123',
      pid: 99999999, // Verified dead PID
      osStartTime: 1234,
      processStartTime: Date.now() - 60000,
      hostname: os.hostname(),
      createdAt: Date.now() - 60000,
      stage: 'FENCED_SNAPSHOT'
    });
    fs.writeFileSync(path.join(abandonedStaging, 'events_partial.db'), 'partial-bytes');

    assert.ok(fs.existsSync(abandonedStaging), 'Abandoned staging directory should exist before backup');

    // Run coordinated backup: cleanIncompleteStagingBackups should purge abandoned staging directory
    const manifest = await EventStoreBackup.createCoordinatedBackup({
      eventsDb,
      receiptsDb,
      governanceDb: govDb,
      eventsGateway,
      receiptsGateway,
      governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: publicationBackupDir
    });

    // 1. Abandoned staging directory was purged
    assert.ok(!fs.existsSync(abandonedStaging), 'Abandoned staging directory must be automatically purged');

    // 2. Published directory has format backup_<backupId>
    const publishedDir = path.join(publicationBackupDir, `backup_${manifest.backup_id}`);
    assert.ok(fs.existsSync(publishedDir), 'Published directory backup_<backupId> must exist');
    assert.ok(fs.existsSync(path.join(publishedDir, 'manifest.json')), 'Manifest must exist inside published backup dir');

    // 3. No staging directories remain in the backup root
    const rootFiles = fs.readdirSync(publicationBackupDir);
    const remainingStaging = rootFiles.filter(f => f.startsWith('.staging_'));
    assert.equal(remainingStaging.length, 0, 'No temporary .staging_* directories should remain after publication');

    // 4. Test cleanIncompleteStagingBackups explicitly with verified dead lease
    const fakeAbandoned = path.join(publicationBackupDir, '.staging_test_purge_999');
    fs.mkdirSync(fakeAbandoned, { recursive: true });
    EventStoreBackup.writeLease(fakeAbandoned, {
      backupId: 'test-purge-999',
      ownerToken: 'purge-token-999',
      pid: 99999999, // Verified dead PID
      osStartTime: 5678,
      processStartTime: Date.now() - 30000,
      hostname: os.hostname(),
      createdAt: Date.now() - 30000,
      stage: 'VERIFYING'
    });
    const cleanedCount = EventStoreBackup.cleanIncompleteStagingBackups(publicationBackupDir);
    assert.equal(cleanedCount, 1, 'cleanIncompleteStagingBackups must remove 1 abandoned directory');
    assert.ok(!fs.existsSync(fakeAbandoned));
  });

  // =========================================================================
  // 7. Staging Rollback: Failure During Staging Removes Temporary Directory
  // =========================================================================
  await t.test('7. Staging rollback: Failure during staging/verification safely purges staging directory and exposes no partial set', async () => {
    const failBackupDir = path.join(testDataDir, 'backups_fail_rollback');
    fs.mkdirSync(failBackupDir, { recursive: true });

    // Intentionally create a production pointer that will fail reconciliation against governance.db
    // Pointer references non-existent grant #777777
    await pointerStore.switchPointer({
      pointer_name: 'failing_scanner',
      active_version: 'v0.0.1',
      artifact_digest: 'sha256:nonexistent',
      governance_grant_seq: 777777,
      switched_at: new Date().toISOString()
    });

    await assert.rejects(
      async () => {
        await EventStoreBackup.createCoordinatedBackup({
          eventsDb,
          receiptsDb,
          governanceDb: govDb,
          eventsGateway,
          receiptsGateway,
          governanceGateway: govGateway,
          eventsDbPath: storage.getEventsDbPath(),
          receiptsDbPath: storage.getReceiptsDbPath(),
          governanceDbPath: storage.getGovernanceDbPath(),
          backupDir: failBackupDir
        });
      },
      /BACKUP_RECONCILIATION_FAILED/
    );

    // Staging directory must have been cleanly removed upon error
    const files = fs.readdirSync(failBackupDir);
    const stagingDirs = files.filter(f => f.startsWith('.staging_'));
    assert.equal(stagingDirs.length, 0, 'Staging directory must be deleted upon reconciliation failure');
    const publishedDirs = files.filter(f => f.startsWith('backup_'));
    assert.equal(publishedDirs.length, 0, 'No partial backup directory should be published');

    // Clean up failing pointer
    eventsDb.prepare('DELETE FROM production_pointers WHERE pointer_name = ?').run('failing_scanner');
  });

  // =========================================================================
  // 8. ChatGPT Regression Test 1: Live .init_* owner survives cleanup regardless of age
  // =========================================================================
  await t.test('8. Live .init_* owner survives cleanup regardless of age', async () => {
    const initTestDir = path.join(testDataDir, 'backups_init_preserve');
    fs.mkdirSync(initTestDir, { recursive: true });

    const activeInit = path.join(initTestDir, `.init_test_live_${Date.now()}`);
    fs.mkdirSync(activeInit, { recursive: true });

    // Write lease bound to current live process, backdated 10 hours ago
    const liveLease: StagingLease = {
      backupId: 'backup-init-live',
      ownerToken: 'live-init-token',
      pid: process.pid,
      osStartTime: getLinuxProcessStartTime(process.pid),
      processStartTime: Date.now() - 36000000,
      hostname: os.hostname(),
      createdAt: Date.now() - 36000000, // 10 hours old!
      stage: 'INITIALIZING'
    };
    EventStoreBackup.writeLease(activeInit, liveLease);
    fs.writeFileSync(path.join(activeInit, 'init_marker.txt'), 'in-flight-init');

    // Attempt cleanup: Live .init_* owner must survive regardless of elapsed age
    const cleaned = EventStoreBackup.cleanIncompleteStagingBackups(initTestDir);
    assert.equal(cleaned, 0, 'Must NOT clean active .init_* directory owned by live process');
    assert.ok(fs.existsSync(activeInit), 'Active .init_* directory must remain intact');
    assert.ok(fs.existsSync(path.join(activeInit, 'init_marker.txt')), 'In-flight init marker must be untouched');
  });

  // =========================================================================
  // 9. ChatGPT Regression Test 2: Concurrent lease update and background cleanup cannot delete active staging
  // =========================================================================
  await t.test('9. Concurrent lease update and background cleanup cannot delete active staging', async () => {
    const concurrentLeaseDir = path.join(testDataDir, 'backups_concurrent_lease');
    fs.mkdirSync(concurrentLeaseDir, { recursive: true });

    const activeStaging = path.join(concurrentLeaseDir, `.staging_atomic_lease_${Date.now()}`);
    fs.mkdirSync(activeStaging, { recursive: true });

    const token = 'atomic-lease-token';
    const lease: StagingLease = {
      backupId: 'backup-atomic-lease',
      ownerToken: token,
      pid: process.pid,
      osStartTime: getLinuxProcessStartTime(process.pid),
      processStartTime: Date.now() - 5000,
      hostname: os.hostname(),
      createdAt: Date.now() - 5000,
      stage: 'INITIALIZING'
    };
    EventStoreBackup.writeLease(activeStaging, lease);

    let cleanupCalls = 0;
    const stages: StagingLease['stage'][] = ['FENCED_SNAPSHOT', 'VERIFYING', 'FLUSHING', 'PUBLISHING', 'COMPLETE'];

    // Run atomic lease stage updates in parallel with active background cleanup
    await Promise.all([
      (async () => {
        for (const stage of stages) {
          await new Promise(r => setImmediate(r));
          EventStoreBackup.updateLeaseStage(activeStaging, stage, token);
        }
      })(),
      (async () => {
        for (let i = 0; i < 15; i++) {
          await new Promise(r => setImmediate(r));
          const cleaned = EventStoreBackup.cleanIncompleteStagingBackups(concurrentLeaseDir);
          assert.equal(cleaned, 0, 'Cleanup during atomic lease update must NEVER delete active staging');
          cleanupCalls++;
        }
      })()
    ]);

    assert.ok(cleanupCalls > 0, 'Background cleanup iterations must execute');
    assert.ok(fs.existsSync(activeStaging), 'Active staging directory must remain intact after all updates');
    const finalLease = EventStoreBackup.readLease(activeStaging);
    assert.equal(finalLease?.stage, 'COMPLETE');

    // Clean up with matching token
    const cleaned = EventStoreBackup.cleanStagingDirectory(activeStaging, token);
    assert.equal(cleaned, true);
  });

  // =========================================================================
  // 10. ChatGPT Regression Test 3: Malformed or temporarily unavailable lease fails closed
  // =========================================================================
  await t.test('10. Malformed or temporarily unavailable lease fails closed', async () => {
    const malformedDir = path.join(testDataDir, 'backups_malformed_lease');
    fs.mkdirSync(malformedDir, { recursive: true });

    // Case A: Invalid partial JSON
    const malformedStaging = path.join(malformedDir, `.staging_malformed_${Date.now()}`);
    fs.mkdirSync(malformedStaging, { recursive: true });
    fs.writeFileSync(path.join(malformedStaging, '.staging_lease.json'), '{"incomplete": true, "broken_json": ');

    // Case B: Empty file (simulating zero-byte transient state)
    const emptyStaging = path.join(malformedDir, `.staging_empty_${Date.now()}`);
    fs.mkdirSync(emptyStaging, { recursive: true });
    fs.writeFileSync(path.join(emptyStaging, '.staging_lease.json'), '');

    // Case C: Missing required fields
    const invalidFieldsStaging = path.join(malformedDir, `.staging_invalid_fields_${Date.now()}`);
    fs.mkdirSync(invalidFieldsStaging, { recursive: true });
    fs.writeFileSync(path.join(invalidFieldsStaging, '.staging_lease.json'), '{"backupId": "no-pid-or-token"}');

    // Cleanup must fail closed: UNKNOWN ownership NEVER authorizes deletion
    const cleaned = EventStoreBackup.cleanIncompleteStagingBackups(malformedDir);
    assert.equal(cleaned, 0, 'Must NOT delete directories with malformed or unreadable leases');
    assert.ok(fs.existsSync(malformedStaging), 'Malformed JSON staging directory must be preserved');
    assert.ok(fs.existsSync(emptyStaging), 'Empty lease staging directory must be preserved');
    assert.ok(fs.existsSync(invalidFieldsStaging), 'Invalid fields staging directory must be preserved');
  });

  // =========================================================================
  // 11. ChatGPT Regression Test 4: Missing lease does not authorize deletion
  // =========================================================================
  await t.test('11. Missing lease does not authorize deletion', async () => {
    const missingLeaseDir = path.join(testDataDir, 'backups_missing_lease');
    fs.mkdirSync(missingLeaseDir, { recursive: true });

    // Directory without any lease file
    const unleasedStaging = path.join(missingLeaseDir, `.staging_unleased_${Date.now()}`);
    fs.mkdirSync(unleasedStaging, { recursive: true });
    fs.writeFileSync(path.join(unleasedStaging, 'some_stray_file.txt'), 'stray-bytes');

    const unleasedInit = path.join(missingLeaseDir, `.init_unleased_${Date.now()}`);
    fs.mkdirSync(unleasedInit, { recursive: true });
    fs.writeFileSync(path.join(unleasedInit, 'init_marker.txt'), 'init-bytes');

    // Cleanup must fail closed: Missing lease is UNKNOWN, does not authorize deletion!
    const cleaned = EventStoreBackup.cleanIncompleteStagingBackups(missingLeaseDir);
    assert.equal(cleaned, 0, 'Must NOT delete directories with missing leases');
    assert.ok(fs.existsSync(unleasedStaging), 'Unleased staging directory must be preserved');
    assert.ok(fs.existsSync(unleasedInit), 'Unleased init directory must be preserved');
  });

  // =========================================================================
  // 12. ChatGPT Regression Test 5: Dead owner can still be reclaimed safely
  // =========================================================================
  await t.test('12. Dead owner can still be reclaimed safely', async () => {
    const deadDir = path.join(testDataDir, 'backups_dead_owner_reclaim');
    fs.mkdirSync(deadDir, { recursive: true });

    const deadStaging = path.join(deadDir, `.staging_dead_${Date.now()}`);
    fs.mkdirSync(deadStaging, { recursive: true });
    EventStoreBackup.writeLease(deadStaging, {
      backupId: 'backup-dead-reclaim',
      ownerToken: 'dead-owner-token',
      pid: 99999999, // Verified non-existent PID (ESRCH)
      osStartTime: 12345,
      processStartTime: Date.now() - 60000,
      hostname: os.hostname(),
      createdAt: Date.now() - 60000,
      stage: 'FENCED_SNAPSHOT'
    });
    fs.writeFileSync(path.join(deadStaging, 'events_partial.db'), 'orphan-bytes');

    const cleaned = EventStoreBackup.cleanIncompleteStagingBackups(deadDir);
    assert.equal(cleaned, 1, 'Dead owner staging directory must be safely reclaimed');
    assert.ok(!fs.existsSync(deadStaging));
  });

  // =========================================================================
  // 13. ChatGPT Regression Test 6: PID reuse detection remains covered
  // =========================================================================
  await t.test('13. PID reuse detection remains covered', async () => {
    const reuseDir = path.join(testDataDir, 'backups_pid_reuse');
    fs.mkdirSync(reuseDir, { recursive: true });

    const currentStartTime = getLinuxProcessStartTime(process.pid);
    const reusedStaging = path.join(reuseDir, `.staging_reused_pid_${Date.now()}`);
    fs.mkdirSync(reusedStaging, { recursive: true });
    EventStoreBackup.writeLease(reusedStaging, {
      backupId: 'backup-reused-pid',
      ownerToken: 'reused-token',
      pid: process.pid, // Current PID is alive...
      osStartTime: (currentStartTime ?? 500) + 999999, // ...but start time does not match! PID was recycled!
      processStartTime: Date.now() - 60000,
      hostname: os.hostname(),
      createdAt: Date.now() - 60000,
      stage: 'VERIFYING'
    });
    fs.writeFileSync(path.join(reusedStaging, 'receipts_partial.db'), 'orphan-bytes');

    const cleaned = EventStoreBackup.cleanIncompleteStagingBackups(reuseDir);
    assert.equal(cleaned, 1, 'Recycled PID staging directory must be detected and safely reclaimed');
    assert.ok(!fs.existsSync(reusedStaging));
  });

  // =========================================================================
  // 14. ChatGPT Regression Test 7: POSIX directory synchronization errors propagate
  // =========================================================================
  await t.test('14. POSIX directory synchronization errors propagate', async () => {
    // 14a. Non-existent path propagates error
    assert.throws(
      () => syncDirectory('/nonexistent/path/that/cannot/exist'),
      /DIRECTORY_SYNC_FAILED/
    );

    // 14b. Simulated EACCES permission error propagates and is NOT suppressed
    const origOpenSync = fs.openSync;
    try {
      (fs as any).openSync = () => {
        const err: any = new Error('Permission denied');
        err.code = 'EACCES';
        throw err;
      };
      assert.throws(
        () => syncDirectory(testDataDir),
        /DIRECTORY_SYNC_FAILED.*EACCES/
      );
    } finally {
      (fs as any).openSync = origOpenSync;
    }
  });

  // =========================================================================
  // 15. ChatGPT Regression Test 8: Existing published backup survives a destination collision
  // =========================================================================
  await t.test('15. Existing published backup survives a destination collision', async () => {
    const collisionDir = path.join(testDataDir, 'backups_destination_collision');
    fs.mkdirSync(collisionDir, { recursive: true });

    // First backup creates a valid published backup
    const manifest = await EventStoreBackup.createCoordinatedBackup({
      eventsDb,
      receiptsDb,
      governanceDb: govDb,
      eventsGateway,
      receiptsGateway,
      governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: collisionDir,
      backupId: 'collision-target-01'
    });

    const publishedPath = path.join(collisionDir, 'backup_collision-target-01');
    assert.ok(fs.existsSync(publishedPath), 'Original published backup must exist');
    const origManifestBytes = fs.readFileSync(path.join(publishedPath, 'manifest.json'));

    // Attempt second backup with IDENTICAL backupId (destination collision)
    await assert.rejects(
      async () => {
        await EventStoreBackup.createCoordinatedBackup({
          eventsDb,
          receiptsDb,
          governanceDb: govDb,
          eventsGateway,
          receiptsGateway,
          governanceGateway: govGateway,
          eventsDbPath: storage.getEventsDbPath(),
          receiptsDbPath: storage.getReceiptsDbPath(),
          governanceDbPath: storage.getGovernanceDbPath(),
          backupDir: collisionDir,
          backupId: 'collision-target-01'
        });
      },
      /BACKUP_DESTINATION_COLLISION.*already exists/
    );

    // Verify existing published backup was NOT deleted or modified
    assert.ok(fs.existsSync(publishedPath), 'Original published backup must NOT be deleted');
    const postCollisionBytes = fs.readFileSync(path.join(publishedPath, 'manifest.json'));
    assert.deepEqual(postCollisionBytes, origManifestBytes, 'Original published backup must remain completely intact');
  });

  // =========================================================================
  // 16. ChatGPT Regression Test 9: Interruption before publication preserves previously published backups
  // =========================================================================
  await t.test('16. Interruption before publication preserves previously published backups', async () => {
    const priorPreserveDir = path.join(testDataDir, 'backups_prior_preserve');
    fs.mkdirSync(priorPreserveDir, { recursive: true });

    // Create initial valid published backup
    const validManifest = await EventStoreBackup.createCoordinatedBackup({
      eventsDb,
      receiptsDb,
      governanceDb: govDb,
      eventsGateway,
      receiptsGateway,
      governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: priorPreserveDir,
      backupId: 'prior-valid-backup'
    });

    const priorPublishedPath = path.join(priorPreserveDir, `backup_${validManifest.backup_id}`);
    assert.ok(fs.existsSync(priorPublishedPath));

    // Intentionally introduce an invalid production pointer that fails cross-database reconciliation
    await pointerStore.switchPointer({
      pointer_name: 'failing_scanner_prior',
      active_version: 'v0.0.1',
      artifact_digest: 'sha256:nonexistent',
      governance_grant_seq: 888888,
      switched_at: new Date().toISOString()
    });

    // Run failing backup
    await assert.rejects(
      async () => {
        await EventStoreBackup.createCoordinatedBackup({
          eventsDb,
          receiptsDb,
          governanceDb: govDb,
          eventsGateway,
          receiptsGateway,
          governanceGateway: govGateway,
          eventsDbPath: storage.getEventsDbPath(),
          receiptsDbPath: storage.getReceiptsDbPath(),
          governanceDbPath: storage.getGovernanceDbPath(),
          backupDir: priorPreserveDir,
          backupId: 'failing-backup-02'
        });
      },
      /BACKUP_RECONCILIATION_FAILED/
    );

    // Clean up failing pointer
    eventsDb.prepare('DELETE FROM production_pointers WHERE pointer_name = ?').run('failing_scanner_prior');

    // Prior published backup is 100% intact and undamaged
    assert.ok(fs.existsSync(priorPublishedPath), 'Prior published backup must remain intact');
    const restoreResult = await EventStoreBackup.restoreAndVerify(
      path.join(priorPublishedPath, 'manifest.json'),
      path.join(testDataDir, 'recovery_prior_intact')
    );
    assert.equal(restoreResult.success, true);
  });

  // =========================================================================
  // 17. ChatGPT Regression Test 10: Recovery after rename continues to recognize the published backup
  // =========================================================================
  await t.test('17. Recovery after rename continues to recognize the published backup', async () => {
    const postRenameDir = path.join(testDataDir, 'backups_post_rename');
    fs.mkdirSync(postRenameDir, { recursive: true });

    // Execute a real backup
    const manifest = await EventStoreBackup.createCoordinatedBackup({
      eventsDb,
      receiptsDb,
      governanceDb: govDb,
      eventsGateway,
      receiptsGateway,
      governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: postRenameDir
    });

    const publishedBackupPath = path.join(postRenameDir, `backup_${manifest.backup_id}`);
    assert.ok(fs.existsSync(publishedBackupPath), 'Published directory must exist');

    // Simulate an interruption / crash recovery: run cleanup on postRenameDir
    const cleaned = EventStoreBackup.cleanIncompleteStagingBackups(postRenameDir);
    assert.equal(cleaned, 0, 'Cleanup must NEVER touch published backup_* directories');

    // Prove the published backup is 100% undamaged and restorable
    const recoveryDir = path.join(testDataDir, 'recovery_post_rename');
    const restoreResult = await EventStoreBackup.restoreAndVerify(
      path.join(publishedBackupPath, 'manifest.json'),
      recoveryDir
    );
    assert.equal(restoreResult.success, true);
    assert.equal(restoreResult.reconciliation.governance_chain_valid, true);
    assert.equal(restoreResult.reconciliation.domain_governance_reconciled, true);
  });

  // =========================================================================
  // 18. Active Staging Protection: Owner-token mismatch fails closed and prevents foreign deletion
  // =========================================================================
  await t.test('18. Active staging protection: Owner-token mismatch fails closed and prevents foreign deletion', async () => {
    const mismatchDir = path.join(testDataDir, 'backups_token_mismatch');
    fs.mkdirSync(mismatchDir, { recursive: true });

    const stagingPath = path.join(mismatchDir, `.staging_mismatch_${Date.now()}`);
    fs.mkdirSync(stagingPath, { recursive: true });

    const lease: StagingLease = {
      backupId: 'backup-token-mismatch',
      ownerToken: 'expected-owner-token-alpha',
      pid: 99999999, // Dead PID, but protected by token mismatch
      osStartTime: 12345,
      processStartTime: Date.now() - 30000,
      hostname: os.hostname(),
      createdAt: Date.now() - 30000,
      stage: 'FLUSHING'
    };
    EventStoreBackup.writeLease(stagingPath, lease);

    // Targeted single directory cleanup with mismatched token
    const directCleanResult = EventStoreBackup.cleanStagingDirectory(stagingPath, 'wrong-token-beta');
    assert.equal(directCleanResult, false, 'Targeted cleanup with mismatched token must fail');
    assert.ok(fs.existsSync(stagingPath), 'Staging directory must NOT be deleted when token mismatches');

    // Scoped cleanup with mismatched token
    const scopedCleaned = EventStoreBackup.cleanIncompleteStagingBackups(mismatchDir, { expectedToken: 'wrong-token-beta' });
    assert.equal(scopedCleaned, 0, 'Scoped cleanup with mismatched token must skip foreign directory');
    assert.ok(fs.existsSync(stagingPath), 'Directory must remain');

    // Cleanup with matching token succeeds
    const matchedCleaned = EventStoreBackup.cleanStagingDirectory(stagingPath, 'expected-owner-token-alpha');
    assert.equal(matchedCleaned, true, 'Targeted cleanup with matching token must succeed');
    assert.ok(!fs.existsSync(stagingPath), 'Directory must now be removed');
  });

  // =========================================================================
  // 19. Interruption simulation: Interruption during snapshot creation is safely purged on recovery
  // =========================================================================
  await t.test('19. Interruption simulation: Interruption during snapshot creation is safely purged on recovery', async () => {
    const interruptSnapshotDir = path.join(testDataDir, 'backups_interrupted_snapshot');
    fs.mkdirSync(interruptSnapshotDir, { recursive: true });

    const stagingPath = path.join(interruptSnapshotDir, `.staging_interrupted_snap_${Date.now()}`);
    fs.mkdirSync(stagingPath, { recursive: true });

    const lease: StagingLease = {
      backupId: 'backup-snap-interrupted',
      ownerToken: 'interrupted-token-snap',
      pid: 99999999, // Terminated process
      osStartTime: 11111,
      processStartTime: Date.now() - 40000,
      hostname: os.hostname(),
      createdAt: Date.now() - 40000,
      stage: 'FENCED_SNAPSHOT'
    };
    EventStoreBackup.writeLease(stagingPath, lease);
    fs.writeFileSync(path.join(stagingPath, 'events_backup_partial.db'), 'partial snapshot content');

    const cleaned = EventStoreBackup.cleanIncompleteStagingBackups(interruptSnapshotDir);
    assert.equal(cleaned, 1, 'Incomplete snapshot directory from dead process must be cleaned');
    assert.ok(!fs.existsSync(stagingPath));
  });

  // =========================================================================
  // 20. Interruption simulation: Interruption during manifest publication is safely reclaimed and does not corrupt published set
  // =========================================================================
  await t.test('20. Interruption simulation: Interruption during manifest publication is safely reclaimed and does not corrupt published set', async () => {
    const interruptPublishDir = path.join(testDataDir, 'backups_interrupted_publish');
    fs.mkdirSync(interruptPublishDir, { recursive: true });

    const stagingPath = path.join(interruptPublishDir, `.staging_interrupted_pub_${Date.now()}`);
    fs.mkdirSync(stagingPath, { recursive: true });

    const lease: StagingLease = {
      backupId: 'backup-pub-interrupted',
      ownerToken: 'interrupted-token-pub',
      pid: 99999999, // Terminated process
      osStartTime: 22222,
      processStartTime: Date.now() - 20000,
      hostname: os.hostname(),
      createdAt: Date.now() - 20000,
      stage: 'PUBLISHING'
    };
    EventStoreBackup.writeLease(stagingPath, lease);
    fs.writeFileSync(path.join(stagingPath, 'manifest.json'), '{"partial": true}');
    fs.writeFileSync(path.join(stagingPath, 'events_backup.db'), 'complete events');
    fs.writeFileSync(path.join(stagingPath, 'receipts_backup.db'), 'complete receipts');
    fs.writeFileSync(path.join(stagingPath, 'governance_backup.db'), 'complete gov');

    const cleaned = EventStoreBackup.cleanIncompleteStagingBackups(interruptPublishDir);
    assert.equal(cleaned, 1, 'Staging directory interrupted before rename must be reclaimed');
    assert.ok(!fs.existsSync(stagingPath));

    // Published namespace is completely clean
    const files = fs.readdirSync(interruptPublishDir);
    assert.equal(files.length, 0, 'No corrupted or partial files should exist in published directory');
  });

  // =========================================================================
  // 21. R5.1 Platform Durability Reporting: Unsupported directory synchronization
  //     produces explicit degraded result or fails under strict durability policy
  // =========================================================================
  await t.test('21. Platform durability reporting: Unsupported directory sync behavior', async () => {
    const platformTestDir = path.join(testDataDir, 'backups_platform_durability');
    fs.mkdirSync(platformTestDir, { recursive: true });

    // 1. Strict durability policy on Windows (win32) must fail fast with DURABILITY_POLICY_VIOLATION
    await assert.rejects(
      async () => {
        await EventStoreBackup.createCoordinatedBackup({
          eventsDb,
          receiptsDb,
          governanceDb: govDb,
          eventsGateway,
          receiptsGateway,
          governanceGateway: govGateway,
          eventsDbPath: storage.getEventsDbPath(),
          receiptsDbPath: storage.getReceiptsDbPath(),
          governanceDbPath: storage.getGovernanceDbPath(),
          backupDir: platformTestDir,
          backupId: 'backup-win32-strict',
          platform: 'win32',
          durabilityPolicy: 'STRICT_DURABLE'
        });
      },
      /DURABILITY_POLICY_VIOLATION: Directory synchronization is unsupported on Windows \(win32\)/
    );

    // Default policy is also STRICT_DURABLE
    await assert.rejects(
      async () => {
        await EventStoreBackup.createCoordinatedBackup({
          eventsDb,
          receiptsDb,
          governanceDb: govDb,
          eventsGateway,
          receiptsGateway,
          governanceGateway: govGateway,
          eventsDbPath: storage.getEventsDbPath(),
          receiptsDbPath: storage.getReceiptsDbPath(),
          governanceDbPath: storage.getGovernanceDbPath(),
          backupDir: platformTestDir,
          backupId: 'backup-win32-default',
          platform: 'win32'
        });
      },
      /DURABILITY_POLICY_VIOLATION/
    );

    // 2. Degraded durability policy on Windows succeeds and records DEGRADED_DIRECTORY_FSYNC_UNSUPPORTED
    const degradedManifest = await EventStoreBackup.createCoordinatedBackup({
      eventsDb,
      receiptsDb,
      governanceDb: govDb,
      eventsGateway,
      receiptsGateway,
      governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: platformTestDir,
      backupId: 'backup-win32-degraded',
      platform: 'win32',
      durabilityPolicy: 'DEGRADED_ALLOWED'
    });

    assert.equal(degradedManifest.durability_status, 'DEGRADED_DIRECTORY_FSYNC_UNSUPPORTED');

    // Inner published manifest also records degraded status
    const publishedInnerManifestPath = path.join(platformTestDir, `backup_${degradedManifest.backup_id}`, 'manifest.json');
    const publishedInner = JSON.parse(fs.readFileSync(publishedInnerManifestPath, 'utf8'));
    assert.equal(publishedInner.durability_status, 'DEGRADED_DIRECTORY_FSYNC_UNSUPPORTED');

    // 3. Strict POSIX durability records STRICT_POSIX_FSYNC
    const posixManifest = await EventStoreBackup.createCoordinatedBackup({
      eventsDb,
      receiptsDb,
      governanceDb: govDb,
      eventsGateway,
      receiptsGateway,
      governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: platformTestDir,
      backupId: 'backup-posix-strict',
      platform: 'linux',
      durabilityPolicy: 'STRICT_DURABLE'
    });

    assert.equal(posixManifest.durability_status, 'STRICT_POSIX_FSYNC');
  });

  // =========================================================================
  // 22. R5.2 Lease-Stage Update Enforcement: Lease-stage update fails when lease
  //     is missing or malformed
  // =========================================================================
  await t.test('22. Lease-stage update fails when lease is missing or malformed', async () => {
    const leaseStageTestDir = path.join(testDataDir, 'backups_lease_stage_err');
    fs.mkdirSync(leaseStageTestDir, { recursive: true });

    // A. Missing lease file throws LEASE_STAGE_UPDATE_FAILED
    const missingLeaseDir = path.join(leaseStageTestDir, '.staging_missing_lease');
    fs.mkdirSync(missingLeaseDir, { recursive: true });
    assert.throws(
      () => {
        EventStoreBackup.updateLeaseStage(missingLeaseDir, 'FLUSHING', 'token-123');
      },
      /LEASE_STAGE_UPDATE_FAILED: Staging lease missing/
    );

    // B. Malformed lease file (corrupted JSON) throws LEASE_STAGE_UPDATE_FAILED
    const malformedLeaseDir = path.join(leaseStageTestDir, '.staging_malformed_lease');
    fs.mkdirSync(malformedLeaseDir, { recursive: true });
    fs.writeFileSync(path.join(malformedLeaseDir, '.staging_lease.json'), '{ invalid json');
    assert.throws(
      () => {
        EventStoreBackup.updateLeaseStage(malformedLeaseDir, 'FLUSHING', 'token-123');
      },
      /LEASE_STAGE_UPDATE_FAILED: Staging lease malformed/
    );

    // C. Missing expectedToken argument throws LEASE_STAGE_UPDATE_FAILED
    assert.throws(
      () => {
        EventStoreBackup.updateLeaseStage(malformedLeaseDir, 'FLUSHING', '');
      },
      /LEASE_STAGE_UPDATE_FAILED: Staging directory and expectedToken are required/
    );
  });

  // =========================================================================
  // 23. R5.2 Lease-Stage Update Enforcement: Rejects owner-token mismatch and
  //     aborts backup publication when lease ownership cannot be maintained
  // =========================================================================
  await t.test('23. Lease-stage update rejects owner-token mismatch and aborts backup', async () => {
    const tokenMismatchDir = path.join(testDataDir, 'backups_token_stage_mismatch');
    fs.mkdirSync(tokenMismatchDir, { recursive: true });

    const stagingPath = path.join(tokenMismatchDir, `.staging_token_mismatch_${Date.now()}`);
    fs.mkdirSync(stagingPath, { recursive: true });

    const lease: StagingLease = {
      backupId: 'backup-token-stage-mismatch',
      ownerToken: 'valid-token-alpha',
      pid: process.pid,
      osStartTime: getLinuxProcessStartTime(process.pid),
      processStartTime: Date.now() - 1000,
      hostname: os.hostname(),
      createdAt: Date.now() - 1000,
      stage: 'FENCED_SNAPSHOT'
    };
    EventStoreBackup.writeLease(stagingPath, lease);

    // Mismatched ownerToken must throw LEASE_STAGE_UPDATE_FAILED
    assert.throws(
      () => {
        EventStoreBackup.updateLeaseStage(stagingPath, 'VERIFYING', 'foreign-token-beta');
      },
      /LEASE_STAGE_UPDATE_FAILED: Owner token mismatch/
    );

    // Staging lease stage remains unchanged at FENCED_SNAPSHOT
    const currentLease = EventStoreBackup.readLease(stagingPath);
    assert.equal(currentLease?.stage, 'FENCED_SNAPSHOT');

    // Valid token succeeds
    EventStoreBackup.updateLeaseStage(stagingPath, 'VERIFYING', 'valid-token-alpha');
    const updatedLease = EventStoreBackup.readLease(stagingPath);
    assert.equal(updatedLease?.stage, 'VERIFYING');
  });

  // =========================================================================
  // 24. R5.3 Strict Lease Schema: Invalid PID, timestamp, hostname, backup ID,
  //     and stage fields are rejected and directory preserved as UNKNOWN
  // =========================================================================
  await t.test('24. Strict lease schema: Invalid fields are rejected and directory preserved', async () => {
    const schemaDir = path.join(testDataDir, 'backups_schema_validation');
    fs.mkdirSync(schemaDir, { recursive: true });

    const baseValidLease: StagingLease = {
      backupId: 'backup-schema-valid',
      ownerToken: 'valid-token-xyz',
      pid: 99999999, // Dead PID so that if it WERE valid it would be cleaned
      osStartTime: 12345,
      processStartTime: Date.now() - 10000,
      hostname: os.hostname(),
      createdAt: Date.now() - 10000,
      stage: 'INITIALIZING'
    };

    const invalidCases: { name: string; mutate: (l: any) => void; expectedErr: RegExp }[] = [
      {
        name: 'non-integer PID',
        mutate: (l) => { l.pid = 12.34; },
        expectedErr: /Invalid pid: must be a positive safe integer/
      },
      {
        name: 'zero PID',
        mutate: (l) => { l.pid = 0; },
        expectedErr: /Invalid pid: must be a positive safe integer/
      },
      {
        name: 'negative PID',
        mutate: (l) => { l.pid = -5; },
        expectedErr: /Invalid pid: must be a positive safe integer/
      },
      {
        name: 'empty ownerToken',
        mutate: (l) => { l.ownerToken = '   '; },
        expectedErr: /Invalid ownerToken: must be a non-empty string/
      },
      {
        name: 'empty hostname',
        mutate: (l) => { l.hostname = ''; },
        expectedErr: /Invalid hostname: must be a non-empty string/
      },
      {
        name: 'empty backupId',
        mutate: (l) => { l.backupId = '  '; },
        expectedErr: /Invalid backupId: must be a non-empty string/
      },
      {
        name: 'negative createdAt',
        mutate: (l) => { l.createdAt = -100; },
        expectedErr: /Invalid createdAt: must be a positive finite timestamp/
      },
      {
        name: 'negative processStartTime',
        mutate: (l) => { l.processStartTime = 0; },
        expectedErr: /Invalid processStartTime: must be a positive finite timestamp/
      },
      {
        name: 'invalid stage enum',
        mutate: (l) => { l.stage = 'CORRUPTED_STAGE'; },
        expectedErr: /Invalid stage: must be one of/
      },
      {
        name: 'negative osStartTime',
        mutate: (l) => { l.osStartTime = -10; },
        expectedErr: /Invalid osStartTime/
      }
    ];

    for (const testCase of invalidCases) {
      const caseDir = path.join(schemaDir, `.staging_case_${testCase.name.replace(/[^a-zA-Z0-9]/g, '_')}`);
      fs.mkdirSync(caseDir, { recursive: true });

      const mutatedLease = JSON.parse(JSON.stringify(baseValidLease));
      testCase.mutate(mutatedLease);
      fs.writeFileSync(path.join(caseDir, '.staging_lease.json'), JSON.stringify(mutatedLease, null, 2));

      // readLeaseSafe must report MALFORMED with appropriate error
      const readRes = readLeaseSafe(caseDir);
      assert.equal(readRes.status, 'MALFORMED', `Case [${testCase.name}] should be MALFORMED`);
      if (readRes.status === 'MALFORMED') {
        assert.match(readRes.error, testCase.expectedErr);
      }

      // cleanIncompleteStagingBackups must NOT delete this directory (fails closed as UNKNOWN)
      const cleaned = EventStoreBackup.cleanIncompleteStagingBackups(schemaDir);
      assert.equal(cleaned, 0, `Case [${testCase.name}] directory must NOT be deleted`);
      assert.ok(fs.existsSync(caseDir), `Case [${testCase.name}] directory must remain preserved`);
    }
  });

  // =========================================================================
  // 25. R5.4 Atomic Top-Level Manifest: Crash during top-level manifest update
  //     leaves either old complete manifest or new complete manifest
  // =========================================================================
  await t.test('25. Crash during top-level manifest update leaves either old or new manifest', async () => {
    const atomicManifestDir = path.join(testDataDir, 'backups_atomic_manifest');
    fs.mkdirSync(atomicManifestDir, { recursive: true });

    // Create an initial valid top-level manifest
    const manifestV1: any = {
      schema_version: '1.0.0',
      backup_id: 'backup-v1',
      backup_timestamp: new Date(Date.now() - 10000).toISOString(),
      coordination_mode: 'COORDINATED_WRITE_FENCE',
      databases: {
        events: { destination_path: 'p1', file_name: 'f1', checksum_sha256: 'h1', file_size_bytes: 10, max_global_sequence: 1 },
        receipts: { destination_path: 'p2', file_name: 'f2', checksum_sha256: 'h2', file_size_bytes: 10, max_sequence: 1 },
        governance: { destination_path: 'p3', file_name: 'f3', checksum_sha256: 'h3', file_size_bytes: 10, max_sequence: 1, head_hash: 'h0' }
      }
    };
    EventStoreBackup.writeTopLevelManifestAtomic(atomicManifestDir, manifestV1);

    const topPath = path.join(atomicManifestDir, 'manifest.json');
    assert.ok(fs.existsSync(topPath));
    const initialRead = JSON.parse(fs.readFileSync(topPath, 'utf8'));
    assert.equal(initialRead.backup_id, 'backup-v1');

    // Simulate an interrupted write that leaves an incomplete temporary file
    const strayTmpPath = path.join(atomicManifestDir, `.manifest.json.tmp-${crypto.randomUUID()}`);
    fs.writeFileSync(strayTmpPath, '{"partial_incomplete_json": true');

    // Top-level manifest remains 100% valid and parseable
    const midCrashRead = JSON.parse(fs.readFileSync(topPath, 'utf8'));
    assert.equal(midCrashRead.backup_id, 'backup-v1');

    // Next atomic update cleanly updates to manifestV2 without corruption
    const manifestV2: any = {
      ...manifestV1,
      backup_id: 'backup-v2',
      backup_timestamp: new Date().toISOString()
    };
    EventStoreBackup.writeTopLevelManifestAtomic(atomicManifestDir, manifestV2);

    const postUpdateRead = JSON.parse(fs.readFileSync(topPath, 'utf8'));
    assert.equal(postUpdateRead.backup_id, 'backup-v2');

    // Clean up simulated stray tmp file
    if (fs.existsSync(strayTmpPath)) fs.unlinkSync(strayTmpPath);
  });

  // =========================================================================
  // 26. R5.4 Top-Level Manifest Rebuild: Recovery can rebuild top-level manifest
  //     from valid published backup directories
  // =========================================================================
  await t.test('26. Recovery can rebuild top-level manifest from valid published backups', async () => {
    const rebuildTestDir = path.join(testDataDir, 'backups_rebuild_manifest');
    fs.mkdirSync(rebuildTestDir, { recursive: true });

    // Create 2 sequential valid published backups
    const manifest1 = await EventStoreBackup.createCoordinatedBackup({
      eventsDb,
      receiptsDb,
      governanceDb: govDb,
      eventsGateway,
      receiptsGateway,
      governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: rebuildTestDir,
      backupId: 'backup-rebuild-01'
    });

    // Small delay to ensure timestamp difference
    await new Promise(r => setTimeout(r, 20));

    const manifest2 = await EventStoreBackup.createCoordinatedBackup({
      eventsDb,
      receiptsDb,
      governanceDb: govDb,
      eventsGateway,
      receiptsGateway,
      governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: rebuildTestDir,
      backupId: 'backup-rebuild-02'
    });

    const topManifestPath = path.join(rebuildTestDir, 'manifest.json');
    assert.ok(fs.existsSync(topManifestPath));

    // Case A: Delete top-level manifest.json completely
    fs.unlinkSync(topManifestPath);
    assert.ok(!fs.existsSync(topManifestPath), 'Top manifest deleted');

    // Calling rebuildTopLevelManifest regenerates top-level manifest pointing to backup-rebuild-02 (newest)
    const rebuilt = EventStoreBackup.rebuildTopLevelManifest(rebuildTestDir);
    assert.ok(rebuilt !== null);
    assert.equal(rebuilt?.backup_id, 'backup-rebuild-02');
    assert.ok(fs.existsSync(topManifestPath), 'Top manifest must be regenerated');

    // Case B: Corrupt top-level manifest.json with junk text
    fs.writeFileSync(topManifestPath, 'MALFORMED TRUNCATED GARBAGE DATA');

    // restoreAndVerify targeting rebuildTestDir automatically detects corruption, rebuilds from published backups, and succeeds
    const recoveryDir = path.join(testDataDir, 'recovery_rebuilt');
    const restoreResult = await EventStoreBackup.restoreAndVerify(rebuildTestDir, recoveryDir);
    assert.equal(restoreResult.success, true);
    assert.equal(restoreResult.manifest.backup_id, 'backup-rebuild-02');
    assert.equal(restoreResult.reconciliation.governance_chain_valid, true);
    assert.equal(restoreResult.reconciliation.domain_governance_reconciled, true);
  });

  // =========================================================================
  // 27. R6.1 Candidate Verification: Two backups: newest corrupted, older valid.
  //     Rebuild must select the older valid backup.
  // =========================================================================
  await t.test('27. Two backups: newest corrupted, older valid. Rebuild selects older valid backup', async () => {
    const r6Dir1 = path.join(testDataDir, 'backups_r6_newest_corrupted');
    fs.mkdirSync(r6Dir1, { recursive: true });

    // 1. Create older valid backup
    const manifestOlder = await EventStoreBackup.createCoordinatedBackup({
      eventsDb,
      receiptsDb,
      governanceDb: govDb,
      eventsGateway,
      receiptsGateway,
      governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: r6Dir1,
      backupId: 'backup-older-valid'
    });

    await new Promise(r => setTimeout(r, 25));

    // 2. Create newest backup
    const manifestNewest = await EventStoreBackup.createCoordinatedBackup({
      eventsDb,
      receiptsDb,
      governanceDb: govDb,
      eventsGateway,
      receiptsGateway,
      governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: r6Dir1,
      backupId: 'backup-newest-corrupted'
    });

    // 3. Corrupt the newest backup: tamper with its events database file
    const newestDir = path.join(r6Dir1, `backup_${manifestNewest.backup_id}`);
    const newestEventsPath = path.join(newestDir, manifestNewest.databases.events.file_name);
    const originalBytes = fs.readFileSync(newestEventsPath);
    // Flip a byte in the database file (at offset 200, inside database content)
    originalBytes[200] ^= 0xff;
    fs.writeFileSync(newestEventsPath, originalBytes);

    // Delete top-level manifest.json so rebuildTopLevelManifest must reconstruct it
    const topPath = path.join(r6Dir1, 'manifest.json');
    if (fs.existsSync(topPath)) fs.unlinkSync(topPath);

    // 4. Execute rebuildTopLevelManifest: newest candidate must be skipped; older valid candidate must be selected!
    const rebuilt = EventStoreBackup.rebuildTopLevelManifest(r6Dir1);
    assert.ok(rebuilt !== null, 'Rebuild must find the older valid backup');
    assert.equal(rebuilt?.backup_id, manifestOlder.backup_id, 'Rebuild must select the older valid backup, NOT the corrupted newest');

    // 5. Verify published top-level manifest matches older backup
    assert.ok(fs.existsSync(topPath), 'Top manifest must be published');
    const publishedTop = JSON.parse(fs.readFileSync(topPath, 'utf8'));
    assert.equal(publishedTop.backup_id, manifestOlder.backup_id);
  });

  // =========================================================================
  // 28. R6.2 Candidate Verification: Governance database with invalid chain or signature is rejected.
  // =========================================================================
  await t.test('28. Governance database with invalid chain or signature is rejected', async () => {
    const r6Dir2 = path.join(testDataDir, 'backups_r6_gov_invalid');
    fs.mkdirSync(r6Dir2, { recursive: true });

    const manifest = await EventStoreBackup.createCoordinatedBackup({
      eventsDb,
      receiptsDb,
      governanceDb: govDb,
      eventsGateway,
      receiptsGateway,
      governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: r6Dir2,
      backupId: 'backup-gov-tampered'
    });

    const candidateDir = path.join(r6Dir2, `backup_${manifest.backup_id}`);
    const govFilePath = path.join(candidateDir, manifest.databases.governance.file_name);

    // Open governance database and tamper with record #1 signature directly in SQLite
    const tamperDb = new DatabaseSync(govFilePath);
    try {
      tamperDb.prepare("UPDATE governance_records SET signature = '00000000000000000000000000000000' WHERE sequence = 1").run();
    } finally {
      tamperDb.close();
    }

    // Update manifest checksum so file digest check passes, forcing failure at governance verification step
    const newGovBytes = fs.readFileSync(govFilePath);
    const newGovHash = crypto.createHash('sha256').update(newGovBytes).digest('hex');
    const innerManifestPath = path.join(candidateDir, 'manifest.json');
    const innerManifest = JSON.parse(fs.readFileSync(innerManifestPath, 'utf8'));
    innerManifest.databases.governance.checksum_sha256 = newGovHash;
    fs.writeFileSync(innerManifestPath, JSON.stringify(innerManifest, null, 2));

    // verifyBackupIntegrityAndConsistency must reject this candidate
    const verification = EventStoreBackup.verifyBackupIntegrityAndConsistency(candidateDir, innerManifest);
    assert.equal(verification.valid, false);
    assert.match(verification.error || '', /Governance chain verification failed/);

    // Rebuild must skip this invalid candidate and return null (since no valid backups exist)
    const topPath = path.join(r6Dir2, 'manifest.json');
    if (fs.existsSync(topPath)) fs.unlinkSync(topPath);

    const rebuilt = EventStoreBackup.rebuildTopLevelManifest(r6Dir2);
    assert.equal(rebuilt, null, 'Rebuild must reject backup with tampered governance chain');
    assert.ok(!fs.existsSync(topPath), 'No top-level manifest should be published');
  });

  // =========================================================================
  // 29. R6.3 Candidate Verification: Database digest mismatch is rejected.
  // =========================================================================
  await t.test('29. Database digest mismatch is rejected', async () => {
    const r6Dir3 = path.join(testDataDir, 'backups_r6_digest_mismatch');
    fs.mkdirSync(r6Dir3, { recursive: true });

    const manifest = await EventStoreBackup.createCoordinatedBackup({
      eventsDb,
      receiptsDb,
      governanceDb: govDb,
      eventsGateway,
      receiptsGateway,
      governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: r6Dir3,
      backupId: 'backup-digest-mismatch'
    });

    const candidateDir = path.join(r6Dir3, `backup_${manifest.backup_id}`);
    const receiptsFilePath = path.join(candidateDir, manifest.databases.receipts.file_name);

    // Modify receipts database file without updating the manifest digest
    const receiptsBytes = fs.readFileSync(receiptsFilePath);
    receiptsBytes[150] ^= 0xaa;
    fs.writeFileSync(receiptsFilePath, receiptsBytes);

    const innerManifestPath = path.join(candidateDir, 'manifest.json');
    const innerManifest = JSON.parse(fs.readFileSync(innerManifestPath, 'utf8'));

    const verification = EventStoreBackup.verifyBackupIntegrityAndConsistency(candidateDir, innerManifest);
    assert.equal(verification.valid, false);
    assert.match(verification.error || '', /Checksum mismatch for \[receipts\.db\]/);

    // Rebuild must reject this candidate
    const topPath = path.join(r6Dir3, 'manifest.json');
    if (fs.existsSync(topPath)) fs.unlinkSync(topPath);

    const rebuilt = EventStoreBackup.rebuildTopLevelManifest(r6Dir3);
    assert.equal(rebuilt, null, 'Rebuild must reject candidate with digest mismatch');
    assert.ok(!fs.existsSync(topPath));
  });

  // =========================================================================
  // 30. R6.4 Candidate Verification: SQLite integrity failure is rejected.
  // =========================================================================
  await t.test('30. SQLite integrity failure is rejected', async () => {
    const r6Dir4 = path.join(testDataDir, 'backups_r6_sqlite_corrupt');
    fs.mkdirSync(r6Dir4, { recursive: true });

    const manifest = await EventStoreBackup.createCoordinatedBackup({
      eventsDb,
      receiptsDb,
      governanceDb: govDb,
      eventsGateway,
      receiptsGateway,
      governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: r6Dir4,
      backupId: 'backup-sqlite-corrupt'
    });

    const candidateDir = path.join(r6Dir4, `backup_${manifest.backup_id}`);
    const eventsFilePath = path.join(candidateDir, manifest.databases.events.file_name);

    // Corrupt page 1 b-tree headers in SQLite file (bytes 100-200) with garbage
    const fileBytes = fs.readFileSync(eventsFilePath);
    for (let i = 100; i < 200; i++) {
      fileBytes[i] = 0xee;
    }
    fs.writeFileSync(eventsFilePath, fileBytes);

    // Update manifest checksum so Step 1 passes and Step 2 (PRAGMA quick_check) is triggered
    const newHash = crypto.createHash('sha256').update(fileBytes).digest('hex');
    const innerManifestPath = path.join(candidateDir, 'manifest.json');
    const innerManifest = JSON.parse(fs.readFileSync(innerManifestPath, 'utf8'));
    innerManifest.databases.events.checksum_sha256 = newHash;
    fs.writeFileSync(innerManifestPath, JSON.stringify(innerManifest, null, 2));

    const verification = EventStoreBackup.verifyBackupIntegrityAndConsistency(candidateDir, innerManifest);
    assert.equal(verification.valid, false);
    assert.match(verification.error || '', /quick_check|file is not a database/i);

    // Rebuild skips corrupted SQLite file
    const topPath = path.join(r6Dir4, 'manifest.json');
    if (fs.existsSync(topPath)) fs.unlinkSync(topPath);

    const rebuilt = EventStoreBackup.rebuildTopLevelManifest(r6Dir4);
    assert.equal(rebuilt, null, 'Rebuild must reject candidate with SQLite integrity failure');
    assert.ok(!fs.existsSync(topPath));
  });

  // =========================================================================
  // 31. R6.5 Candidate Verification: Production pointer referencing a missing or
  //     mismatched governance grant is rejected.
  // =========================================================================
  await t.test('31. Production pointer referencing missing or mismatched governance grant is rejected', async () => {
    const r6Dir5 = path.join(testDataDir, 'backups_r6_pointer_mismatch');
    fs.mkdirSync(r6Dir5, { recursive: true });

    // Case A: Missing governance grant
    const manifestA = await EventStoreBackup.createCoordinatedBackup({
      eventsDb,
      receiptsDb,
      governanceDb: govDb,
      eventsGateway,
      receiptsGateway,
      governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: r6Dir5,
      backupId: 'backup-missing-grant'
    });

    const candidateDirA = path.join(r6Dir5, `backup_${manifestA.backup_id}`);
    const eventsPathA = path.join(candidateDirA, manifestA.databases.events.file_name);

    // Insert pointer referencing non-existent grant #999999
    const dbA = new DatabaseSync(eventsPathA);
    try {
      dbA.prepare(
        "INSERT INTO production_pointers (pointer_name, active_version, artifact_digest, governance_grant_seq, switched_at) VALUES ('bad_ptr', 'v9.9.9', 'sha256:fake', 999999, '2026-11-10T00:00:00Z')"
      ).run();
    } finally {
      dbA.close();
    }

    // Update manifest checksum for events.db
    const bytesA = fs.readFileSync(eventsPathA);
    const hashA = crypto.createHash('sha256').update(bytesA).digest('hex');
    const innerPathA = path.join(candidateDirA, 'manifest.json');
    const innerManifestA = JSON.parse(fs.readFileSync(innerPathA, 'utf8'));
    innerManifestA.databases.events.checksum_sha256 = hashA;
    fs.writeFileSync(innerPathA, JSON.stringify(innerManifestA, null, 2));

    const verifA = EventStoreBackup.verifyBackupIntegrityAndConsistency(candidateDirA, innerManifestA);
    assert.equal(verifA.valid, false);
    assert.match(verifA.error || '', /references non-existent governance grant #999999/);

    // Case B: Mismatched artifact digest
    const candidateDirB = path.join(r6Dir5, 'backup_mismatched_digest');
    fs.cpSync(candidateDirA, candidateDirB, { recursive: true });

    // In candidateDirB, point bad_ptr to an existing grant (seq 1) but with mismatched artifact_digest
    const eventsPathB = path.join(candidateDirB, manifestA.databases.events.file_name);
    const dbB = new DatabaseSync(eventsPathB);
    try {
      dbB.prepare(
        "UPDATE production_pointers SET governance_grant_seq = 1, artifact_digest = 'sha256:different_wrong_digest' WHERE pointer_name = 'bad_ptr'"
      ).run();
    } finally {
      dbB.close();
    }

    const bytesB = fs.readFileSync(eventsPathB);
    const hashB = crypto.createHash('sha256').update(bytesB).digest('hex');
    const innerPathB = path.join(candidateDirB, 'manifest.json');
    const innerManifestB = JSON.parse(fs.readFileSync(innerPathB, 'utf8'));
    innerManifestB.backup_id = 'mismatched_digest';
    innerManifestB.databases.events.checksum_sha256 = hashB;
    fs.writeFileSync(innerPathB, JSON.stringify(innerManifestB, null, 2));

    const verifB = EventStoreBackup.verifyBackupIntegrityAndConsistency(candidateDirB, innerManifestB);
    assert.equal(verifB.valid, false);
    assert.match(verifB.error || '', /Artifact digest mismatch for pointer/);

    // Rebuild must skip both invalid candidates
    const topPath = path.join(r6Dir5, 'manifest.json');
    if (fs.existsSync(topPath)) fs.unlinkSync(topPath);

    const rebuilt = EventStoreBackup.rebuildTopLevelManifest(r6Dir5);
    assert.equal(rebuilt, null);
    assert.ok(!fs.existsSync(topPath));
  });

  // =========================================================================
  // 32. R6.6 Candidate Verification: All available backups invalid: no new
  //     top-level manifest is published.
  // =========================================================================
  await t.test('32. All available backups invalid: no new top-level manifest is published', async () => {
    const r6Dir6 = path.join(testDataDir, 'backups_r6_all_invalid');
    fs.mkdirSync(r6Dir6, { recursive: true });

    // Create 2 backups and corrupt both of them
    const m1 = await EventStoreBackup.createCoordinatedBackup({
      eventsDb,
      receiptsDb,
      governanceDb: govDb,
      eventsGateway,
      receiptsGateway,
      governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: r6Dir6,
      backupId: 'backup-inv-01'
    });

    const m2 = await EventStoreBackup.createCoordinatedBackup({
      eventsDb,
      receiptsDb,
      governanceDb: govDb,
      eventsGateway,
      receiptsGateway,
      governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: r6Dir6,
      backupId: 'backup-inv-02'
    });

    // Delete top-level manifest
    const topPath = path.join(r6Dir6, 'manifest.json');
    if (fs.existsSync(topPath)) fs.unlinkSync(topPath);

    // Corrupt candidate 1
    const path1 = path.join(r6Dir6, `backup_${m1.backup_id}`, m1.databases.events.file_name);
    fs.writeFileSync(path1, 'corrupted content 1');

    // Corrupt candidate 2
    const path2 = path.join(r6Dir6, `backup_${m2.backup_id}`, m2.databases.governance.file_name);
    fs.writeFileSync(path2, 'corrupted content 2');

    // Rebuild must return null and write no top-level manifest
    const rebuilt = EventStoreBackup.rebuildTopLevelManifest(r6Dir6);
    assert.equal(rebuilt, null, 'Must return null when all backups are invalid');
    assert.ok(!fs.existsSync(topPath), 'Must NOT create top-level manifest when all backups are invalid');
  });

  // =========================================================================
  // 33. R6.7 Candidate Verification: Existing valid top-level manifest remains
  //     intact when rebuild fails.
  // =========================================================================
  await t.test('33. Existing valid top-level manifest remains intact when rebuild fails', async () => {
    const r6Dir7 = path.join(testDataDir, 'backups_r6_existing_manifest_preserved');
    fs.mkdirSync(r6Dir7, { recursive: true });

    // Seed an existing valid top-level manifest
    const existingTopManifest: any = {
      schema_version: '1.0.0',
      backup_id: 'prior-active-golden-manifest',
      backup_timestamp: '2026-11-10T10:00:00.000Z',
      coordination_mode: 'COORDINATED_WRITE_FENCE',
      durability_status: 'STRICT_POSIX_FSYNC',
      databases: {
        events: { destination_path: 'events.db', file_name: 'events.db', checksum_sha256: 'a1', file_size_bytes: 100, max_global_sequence: 1 },
        receipts: { destination_path: 'receipts.db', file_name: 'receipts.db', checksum_sha256: 'b2', file_size_bytes: 100, max_sequence: 1 },
        governance: { destination_path: 'governance.db', file_name: 'governance.db', checksum_sha256: 'c3', file_size_bytes: 100, max_sequence: 1, head_hash: 'd4' }
      }
    };
    const topPath = path.join(r6Dir7, 'manifest.json');
    EventStoreBackup.writeTopLevelManifestAtomic(r6Dir7, existingTopManifest);
    const initialContent = fs.readFileSync(topPath, 'utf8');

    // Seed a candidate directory that is invalid / corrupted
    const corruptCandidateDir = path.join(r6Dir7, 'backup_corrupt_only');
    fs.mkdirSync(corruptCandidateDir, { recursive: true });
    fs.writeFileSync(path.join(corruptCandidateDir, 'manifest.json'), JSON.stringify({
      schema_version: '1.0.0',
      backup_id: 'corrupt-only',
      backup_timestamp: '2026-11-10T11:00:00.000Z',
      coordination_mode: 'COORDINATED_WRITE_FENCE',
      databases: {
        events: { destination_path: 'bad.db', file_name: 'bad.db', checksum_sha256: 'bad', file_size_bytes: 5 },
        receipts: { destination_path: 'bad2.db', file_name: 'bad2.db', checksum_sha256: 'bad2', file_size_bytes: 5 },
        governance: { destination_path: 'bad3.db', file_name: 'bad3.db', checksum_sha256: 'bad3', file_size_bytes: 5 }
      }
    }));
    // Note: missing DB files!

    // Rebuild must fail (return null)
    const rebuilt = EventStoreBackup.rebuildTopLevelManifest(r6Dir7);
    assert.equal(rebuilt, null, 'Rebuild must fail when no valid candidate exists');

    // The existing top-level manifest must remain strictly untouched!
    assert.ok(fs.existsSync(topPath), 'Existing manifest must remain present');
    const afterContent = fs.readFileSync(topPath, 'utf8');
    assert.equal(afterContent, initialContent, 'Existing manifest content must remain strictly identical');
    const parsed = JSON.parse(afterContent);
    assert.equal(parsed.backup_id, 'prior-active-golden-manifest');
  });

  // =========================================================================
  // 34. R6.8 Candidate Verification: Fully valid newest backup is still selected normally.
  // =========================================================================
  await t.test('34. Fully valid newest backup is still selected normally', async () => {
    const r6Dir8 = path.join(testDataDir, 'backups_r6_valid_newest_selected');
    fs.mkdirSync(r6Dir8, { recursive: true });

    // Create Backup Alpha (older valid)
    const manifestAlpha = await EventStoreBackup.createCoordinatedBackup({
      eventsDb,
      receiptsDb,
      governanceDb: govDb,
      eventsGateway,
      receiptsGateway,
      governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: r6Dir8,
      backupId: 'backup-alpha-older'
    });

    await new Promise(r => setTimeout(r, 25));

    // Create Backup Beta (newer valid)
    const manifestBeta = await EventStoreBackup.createCoordinatedBackup({
      eventsDb,
      receiptsDb,
      governanceDb: govDb,
      eventsGateway,
      receiptsGateway,
      governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: r6Dir8,
      backupId: 'backup-beta-newer'
    });

    // Delete top-level manifest.json
    const topPath = path.join(r6Dir8, 'manifest.json');
    if (fs.existsSync(topPath)) fs.unlinkSync(topPath);

    // Rebuild must discover both valid candidates and select Backup Beta (the newest)
    const rebuilt = EventStoreBackup.rebuildTopLevelManifest(r6Dir8);
    assert.ok(rebuilt !== null);
    assert.equal(rebuilt?.backup_id, manifestBeta.backup_id, 'Must select the newest valid backup');

    assert.ok(fs.existsSync(topPath));
    const published = JSON.parse(fs.readFileSync(topPath, 'utf8'));
    assert.equal(published.backup_id, manifestBeta.backup_id);

    // Verify restore from rebuilt directory works perfectly
    const recoveryDir = path.join(testDataDir, 'recovery_r6_beta');
    const restoreRes = await EventStoreBackup.restoreAndVerify(r6Dir8, recoveryDir);
    assert.equal(restoreRes.success, true);
    assert.equal(restoreRes.manifest.backup_id, manifestBeta.backup_id);
  });

  // =========================================================================
  // 35. R7.1: Missing local events.db with a valid external destination_path
  //     must be rejected.
  // =========================================================================
  await t.test('35. R7.1: Missing local events.db with a valid external destination_path must be rejected', async () => {
    const r7Dir1 = path.join(testDataDir, 'backups_r7_missing_local_events');
    fs.mkdirSync(r7Dir1, { recursive: true });

    const m = await EventStoreBackup.createCoordinatedBackup({
      eventsDb, receiptsDb, governanceDb: govDb,
      eventsGateway, receiptsGateway, governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: r7Dir1,
      backupId: 'backup-r7-no-events'
    });

    const candidateDir = path.join(r7Dir1, `backup_${m.backup_id}`);
    const localEventsPath = path.join(candidateDir, m.databases.events.file_name);

    // Delete local events.db from the candidate backup
    assert.ok(fs.existsSync(localEventsPath));
    fs.unlinkSync(localEventsPath);
    assert.ok(!fs.existsSync(localEventsPath));

    // Notice manifest has a valid external destination_path
    const innerManifest = JSON.parse(fs.readFileSync(path.join(candidateDir, 'manifest.json'), 'utf8'));
    innerManifest.databases.events.destination_path = storage.getEventsDbPath();
    assert.ok(fs.existsSync(innerManifest.databases.events.destination_path), 'External destination_path exists');

    // Direct verification must fail closed
    const verif = EventStoreBackup.verifyBackupIntegrityAndConsistency(candidateDir, innerManifest);
    assert.equal(verif.valid, false);
    assert.match(verif.error || '', /Missing local backup database file for \[events\]/);

    // Rebuild must skip this candidate and return null
    const topPath = path.join(r7Dir1, 'manifest.json');
    if (fs.existsSync(topPath)) fs.unlinkSync(topPath);
    const rebuilt = EventStoreBackup.rebuildTopLevelManifest(r7Dir1);
    assert.equal(rebuilt, null);
    assert.ok(!fs.existsSync(topPath));
  });

  // =========================================================================
  // 36. R7.2: Missing local receipts.db with an external fallback must be rejected
  // =========================================================================
  await t.test('36. R7.2: Missing local receipts.db with an external fallback must be rejected', async () => {
    const r7Dir2 = path.join(testDataDir, 'backups_r7_missing_local_receipts');
    fs.mkdirSync(r7Dir2, { recursive: true });

    const m = await EventStoreBackup.createCoordinatedBackup({
      eventsDb, receiptsDb, governanceDb: govDb,
      eventsGateway, receiptsGateway, governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: r7Dir2,
      backupId: 'backup-r7-no-receipts'
    });

    const candidateDir = path.join(r7Dir2, `backup_${m.backup_id}`);
    const localReceiptsPath = path.join(candidateDir, m.databases.receipts.file_name);

    // Delete local receipts.db
    assert.ok(fs.existsSync(localReceiptsPath));
    fs.unlinkSync(localReceiptsPath);

    // Set manifest destination_path to existing live DB
    const innerManifest = JSON.parse(fs.readFileSync(path.join(candidateDir, 'manifest.json'), 'utf8'));
    innerManifest.databases.receipts.destination_path = storage.getReceiptsDbPath();
    assert.ok(fs.existsSync(innerManifest.databases.receipts.destination_path));

    const verif = EventStoreBackup.verifyBackupIntegrityAndConsistency(candidateDir, innerManifest);
    assert.equal(verif.valid, false);
    assert.match(verif.error || '', /Missing local backup database file for \[receipts\]/);

    const topPath = path.join(r7Dir2, 'manifest.json');
    if (fs.existsSync(topPath)) fs.unlinkSync(topPath);
    const rebuilt = EventStoreBackup.rebuildTopLevelManifest(r7Dir2);
    assert.equal(rebuilt, null);
    assert.ok(!fs.existsSync(topPath));
  });

  // =========================================================================
  // 37. R7.3: Missing local governance.db with an external fallback must be rejected
  // =========================================================================
  await t.test('37. R7.3: Missing local governance.db with an external fallback must be rejected', async () => {
    const r7Dir3 = path.join(testDataDir, 'backups_r7_missing_local_governance');
    fs.mkdirSync(r7Dir3, { recursive: true });

    const m = await EventStoreBackup.createCoordinatedBackup({
      eventsDb, receiptsDb, governanceDb: govDb,
      eventsGateway, receiptsGateway, governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: r7Dir3,
      backupId: 'backup-r7-no-governance'
    });

    const candidateDir = path.join(r7Dir3, `backup_${m.backup_id}`);
    const localGovPath = path.join(candidateDir, m.databases.governance.file_name);

    // Delete local governance.db
    assert.ok(fs.existsSync(localGovPath));
    fs.unlinkSync(localGovPath);

    // Set manifest destination_path to existing live DB
    const innerManifest = JSON.parse(fs.readFileSync(path.join(candidateDir, 'manifest.json'), 'utf8'));
    innerManifest.databases.governance.destination_path = storage.getGovernanceDbPath();
    assert.ok(fs.existsSync(innerManifest.databases.governance.destination_path));

    const verif = EventStoreBackup.verifyBackupIntegrityAndConsistency(candidateDir, innerManifest);
    assert.equal(verif.valid, false);
    assert.match(verif.error || '', /Missing local backup database file for \[governance\]/);

    const topPath = path.join(r7Dir3, 'manifest.json');
    if (fs.existsSync(topPath)) fs.unlinkSync(topPath);
    const rebuilt = EventStoreBackup.rebuildTopLevelManifest(r7Dir3);
    assert.equal(rebuilt, null);
    assert.ok(!fs.existsSync(topPath));
  });

  // =========================================================================
  // 38. R7.4: A symlinked database file pointing outside candidate directory
  //     must be rejected.
  // =========================================================================
  await t.test('38. R7.4: A symlinked database file pointing outside candidate directory must be rejected', async () => {
    const r7Dir4 = path.join(testDataDir, 'backups_r7_symlinked_db');
    fs.mkdirSync(r7Dir4, { recursive: true });

    const m = await EventStoreBackup.createCoordinatedBackup({
      eventsDb, receiptsDb, governanceDb: govDb,
      eventsGateway, receiptsGateway, governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: r7Dir4,
      backupId: 'backup-r7-symlink'
    });

    const candidateDir = path.join(r7Dir4, `backup_${m.backup_id}`);
    const localEventsPath = path.join(candidateDir, m.databases.events.file_name);

    // Remove local events.db and replace with symlink to live DB
    assert.ok(fs.existsSync(localEventsPath));
    fs.unlinkSync(localEventsPath);
    fs.symlinkSync(storage.getEventsDbPath(), localEventsPath);

    const innerManifest = JSON.parse(fs.readFileSync(path.join(candidateDir, 'manifest.json'), 'utf8'));

    // Check verification: must reject symlink explicitly
    const verif = EventStoreBackup.verifyBackupIntegrityAndConsistency(candidateDir, innerManifest);
    assert.equal(verif.valid, false);
    assert.match(verif.error || '', /is a symbolic link; symlinks are strictly rejected/);

    // Rebuild must skip symlinked candidate
    const topPath = path.join(r7Dir4, 'manifest.json');
    if (fs.existsSync(topPath)) fs.unlinkSync(topPath);
    const rebuilt = EventStoreBackup.rebuildTopLevelManifest(r7Dir4);
    assert.equal(rebuilt, null);
    assert.ok(!fs.existsSync(topPath));
  });

  // =========================================================================
  // 39. R7.5: A backup directory whose name differs from manifest.backup_id
  //     must be rejected.
  // =========================================================================
  await t.test('39. R7.5: A backup directory whose name differs from manifest.backup_id must be rejected', async () => {
    const r7Dir5 = path.join(testDataDir, 'backups_r7_identity_mismatch');
    fs.mkdirSync(r7Dir5, { recursive: true });

    const m = await EventStoreBackup.createCoordinatedBackup({
      eventsDb, receiptsDb, governanceDb: govDb,
      eventsGateway, receiptsGateway, governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: r7Dir5,
      backupId: 'backup-r7-original'
    });

    // Rename the directory to something that does NOT match manifest.backup_id
    const originalDir = path.join(r7Dir5, `backup_${m.backup_id}`);
    const renamedDir = path.join(r7Dir5, 'backup_spoofed_directory_name');
    fs.renameSync(originalDir, renamedDir);

    const innerManifest = JSON.parse(fs.readFileSync(path.join(renamedDir, 'manifest.json'), 'utf8'));
    assert.equal(innerManifest.backup_id, 'backup-r7-original');

    // Verification must fail due to directory/manifest mismatch
    const verif = EventStoreBackup.verifyBackupIntegrityAndConsistency(renamedDir, innerManifest);
    assert.equal(verif.valid, false);
    assert.match(verif.error || '', /does not match manifest\.backup_id/);

    // Rebuild must ignore candidate with identity mismatch
    const topPath = path.join(r7Dir5, 'manifest.json');
    if (fs.existsSync(topPath)) fs.unlinkSync(topPath);
    const rebuilt = EventStoreBackup.rebuildTopLevelManifest(r7Dir5);
    assert.equal(rebuilt, null);
    assert.ok(!fs.existsSync(topPath));
  });

  // =========================================================================
  // 40. R7.6: A corrupted newest candidate must still fall back to an older valid candidate
  // =========================================================================
  await t.test('40. R7.6: A corrupted newest candidate must still fall back to an older valid candidate', async () => {
    const r7Dir6 = path.join(testDataDir, 'backups_r7_fallback_to_older');
    fs.mkdirSync(r7Dir6, { recursive: true });

    // Backup 1: Older valid
    const m1 = await EventStoreBackup.createCoordinatedBackup({
      eventsDb, receiptsDb, governanceDb: govDb,
      eventsGateway, receiptsGateway, governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: r7Dir6,
      backupId: 'backup-r7-older-valid'
    });

    await new Promise(r => setTimeout(r, 20));

    // Backup 2: Newer, then corrupted
    const m2 = await EventStoreBackup.createCoordinatedBackup({
      eventsDb, receiptsDb, governanceDb: govDb,
      eventsGateway, receiptsGateway, governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: r7Dir6,
      backupId: 'backup-r7-newer-corrupted'
    });

    // Corrupt m2's events.db by appending junk bytes
    const m2EventsPath = path.join(r7Dir6, `backup_${m2.backup_id}`, m2.databases.events.file_name);
    fs.appendFileSync(m2EventsPath, 'tampered-byte-corruption');

    // Delete top-level manifest
    const topPath = path.join(r7Dir6, 'manifest.json');
    if (fs.existsSync(topPath)) fs.unlinkSync(topPath);

    const rebuilt = EventStoreBackup.rebuildTopLevelManifest(r7Dir6);
    assert.ok(rebuilt !== null);
    assert.equal(rebuilt?.backup_id, m1.backup_id, 'Rebuild must elect the older valid candidate');

    const published = JSON.parse(fs.readFileSync(topPath, 'utf8'));
    assert.equal(published.backup_id, m1.backup_id);
  });

  // =========================================================================
  // 41. R7.7: A fully valid relocated backup must still pass verification
  // =========================================================================
  await t.test('41. R7.7: A fully valid relocated backup must still pass verification', async () => {
    const originalDir = path.join(testDataDir, 'backups_r7_original_location');
    const relocatedDir = path.join(testDataDir, 'backups_r7_relocated_location');
    fs.mkdirSync(originalDir, { recursive: true });
    fs.mkdirSync(relocatedDir, { recursive: true });

    const m = await EventStoreBackup.createCoordinatedBackup({
      eventsDb, receiptsDb, governanceDb: govDb,
      eventsGateway, receiptsGateway, governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: originalDir,
      backupId: 'backup-r7-relocated'
    });

    // Move the entire backup directory to relocatedDir
    const srcCandidateDir = path.join(originalDir, `backup_${m.backup_id}`);
    const destCandidateDir = path.join(relocatedDir, `backup_${m.backup_id}`);
    fs.cpSync(srcCandidateDir, destCandidateDir, { recursive: true });

    const innerManifest = JSON.parse(fs.readFileSync(path.join(destCandidateDir, 'manifest.json'), 'utf8'));

    // Note that manifest destination_path still points to originalDir!
    assert.ok(innerManifest.databases.events.destination_path.startsWith(originalDir));

    // verifyBackupIntegrityAndConsistency must resolve locally and pass!
    const verif = EventStoreBackup.verifyBackupIntegrityAndConsistency(destCandidateDir, innerManifest);
    assert.equal(verif.valid, true, `Relocated backup must pass verification: ${verif.error}`);

    // Rebuild top-level manifest in relocatedDir
    const rebuilt = EventStoreBackup.rebuildTopLevelManifest(relocatedDir);
    assert.ok(rebuilt !== null);
    assert.equal(rebuilt?.backup_id, m.backup_id);

    // Published destination_path in rebuilt manifest must point to the relocated files!
    const publishedTop = JSON.parse(fs.readFileSync(path.join(relocatedDir, 'manifest.json'), 'utf8'));
    assert.ok(publishedTop.databases.events.destination_path.startsWith(destCandidateDir));
  });

  // =========================================================================
  // 42. R7.8: Invalid timestamps and sequence metadata must not influence candidate election
  // =========================================================================
  await t.test('42. R7.8: Invalid timestamps and sequence metadata must not influence candidate election', async () => {
    const r7Dir8 = path.join(testDataDir, 'backups_r7_invalid_ordering_metadata');
    fs.mkdirSync(r7Dir8, { recursive: true });

    // Valid golden backup
    const mValid = await EventStoreBackup.createCoordinatedBackup({
      eventsDb, receiptsDb, governanceDb: govDb,
      eventsGateway, receiptsGateway, governanceGateway: govGateway,
      eventsDbPath: storage.getEventsDbPath(),
      receiptsDbPath: storage.getReceiptsDbPath(),
      governanceDbPath: storage.getGovernanceDbPath(),
      backupDir: r7Dir8,
      backupId: 'backup-r7-valid-ordering'
    });

    // Candidate with unparseable timestamp (NaN)
    const candBadTime = path.join(r7Dir8, 'backup_bad-time');
    fs.cpSync(path.join(r7Dir8, `backup_${mValid.backup_id}`), candBadTime, { recursive: true });
    const manBadTime = JSON.parse(fs.readFileSync(path.join(candBadTime, 'manifest.json'), 'utf8'));
    manBadTime.backup_id = 'bad-time';
    manBadTime.backup_timestamp = 'NOT-A-DATE';
    fs.writeFileSync(path.join(candBadTime, 'manifest.json'), JSON.stringify(manBadTime, null, 2));

    // Candidate with invalid max_global_sequence (NaN or string)
    const candBadSeq = path.join(r7Dir8, 'backup_bad-seq');
    fs.cpSync(path.join(r7Dir8, `backup_${mValid.backup_id}`), candBadSeq, { recursive: true });
    const manBadSeq = JSON.parse(fs.readFileSync(path.join(candBadSeq, 'manifest.json'), 'utf8'));
    manBadSeq.backup_id = 'bad-seq';
    manBadSeq.databases.events.max_global_sequence = 'NaN' as any;
    fs.writeFileSync(path.join(candBadSeq, 'manifest.json'), JSON.stringify(manBadSeq, null, 2));

    // Rebuild must reject both malformed candidates and elect valid backup
    const topPath = path.join(r7Dir8, 'manifest.json');
    if (fs.existsSync(topPath)) fs.unlinkSync(topPath);

    const rebuilt = EventStoreBackup.rebuildTopLevelManifest(r7Dir8);
    assert.ok(rebuilt !== null);
    assert.equal(rebuilt?.backup_id, mValid.backup_id, 'Must elect the valid candidate and ignore invalid ordering metadata');
  });

  // =========================================================================
  // 43. R7.9: Existing valid top-level manifest remains intact when all candidates fail
  // =========================================================================
  await t.test('43. R7.9: Existing valid top-level manifest remains intact when all candidates fail', async () => {
    const r7Dir9 = path.join(testDataDir, 'backups_r7_manifest_preserved_on_failure');
    fs.mkdirSync(r7Dir9, { recursive: true });

    // Write a valid existing top-level manifest
    const existingManifest: any = {
      schema_version: '1.0.0',
      backup_id: 'golden-survivor-backup',
      backup_timestamp: '2026-11-10T12:00:00.000Z',
      coordination_mode: 'COORDINATED_WRITE_FENCE',
      durability_status: 'STRICT_POSIX_FSYNC',
      databases: {
        events: { destination_path: 'events.db', file_name: 'events.db', checksum_sha256: 'e1', file_size_bytes: 10, max_global_sequence: 1 },
        receipts: { destination_path: 'receipts.db', file_name: 'receipts.db', checksum_sha256: 'r1', file_size_bytes: 10, max_sequence: 1 },
        governance: { destination_path: 'governance.db', file_name: 'governance.db', checksum_sha256: 'g1', file_size_bytes: 10, max_sequence: 1, head_hash: 'h1' }
      }
    };
    EventStoreBackup.writeTopLevelManifestAtomic(r7Dir9, existingManifest);
    const topPath = path.join(r7Dir9, 'manifest.json');
    const originalContent = fs.readFileSync(topPath, 'utf8');

    // Add candidate directories that all fail (missing DB files, symlinks, corrupted files)
    const badDir1 = path.join(r7Dir9, 'backup_fail-1');
    fs.mkdirSync(badDir1, { recursive: true });
    fs.writeFileSync(path.join(badDir1, 'manifest.json'), JSON.stringify({
      schema_version: '1.0.0', backup_id: 'fail-1', backup_timestamp: '2026-11-10T13:00:00.000Z',
      databases: {
        events: { destination_path: 'ev.db', file_name: 'ev.db', checksum_sha256: 'none', file_size_bytes: 0 },
        receipts: { destination_path: 'rc.db', file_name: 'rc.db', checksum_sha256: 'none', file_size_bytes: 0 },
        governance: { destination_path: 'gv.db', file_name: 'gv.db', checksum_sha256: 'none', file_size_bytes: 0 }
      }
    }));

    const rebuilt = EventStoreBackup.rebuildTopLevelManifest(r7Dir9);
    assert.equal(rebuilt, null, 'Rebuild must return null when all candidates fail');

    // Existing top-level manifest must remain strictly untouched
    assert.ok(fs.existsSync(topPath));
    const finalContent = fs.readFileSync(topPath, 'utf8');
    assert.equal(finalContent, originalContent, 'Existing top-level manifest must remain strictly intact');
  });

  // =========================================================================
  // 44. R7.10: Hash verification produces identical digest using bounded-memory streaming
  // =========================================================================
  await t.test('44. R7.10: Hash verification produces identical digest using bounded-memory streaming', async () => {
    const testDir = path.join(testDataDir, 'hashing_benchmarks');
    fs.mkdirSync(testDir, { recursive: true });

    // Test different file sizes: 0B, 127B, 4KB, 64KB, 150KB (spanning multiple chunk boundaries)
    const testSizes = [0, 127, 4096, 64 * 1024, 150 * 1024];

    for (const size of testSizes) {
      const filePath = path.join(testDir, `hash_test_${size}.bin`);
      const randomData = crypto.randomBytes(size);
      fs.writeFileSync(filePath, randomData);

      // 1. Whole-file reference hashing
      const referenceDigest = crypto.createHash('sha256').update(randomData).digest('hex');

      // 2. Bounded-memory streaming with default chunk size (64KB)
      const streamingDigestDefault = EventStoreBackup.computeFileSha256Streaming(filePath);
      assert.equal(streamingDigestDefault, referenceDigest, `Digest must match reference for size ${size} with default 64KB chunk`);

      // 3. Bounded-memory streaming with small chunk size (1KB) to force multiple chunks even on small files
      const streamingDigestSmallChunk = EventStoreBackup.computeFileSha256Streaming(filePath, 1024);
      assert.equal(streamingDigestSmallChunk, referenceDigest, `Digest must match reference for size ${size} with 1KB chunk`);

      // 4. Bounded-memory streaming with tiny chunk size (64 bytes) to test high chunk count
      const streamingDigestTinyChunk = EventStoreBackup.computeFileSha256Streaming(filePath, 64);
      assert.equal(streamingDigestTinyChunk, referenceDigest, `Digest must match reference for size ${size} with 64B chunk`);
    }
  });
});
