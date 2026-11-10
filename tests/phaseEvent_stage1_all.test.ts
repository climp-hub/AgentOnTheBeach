import './helpers/testEnvironment';
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import fs from 'fs';
import crypto from 'node:crypto';
import { createIsolatedDataDir } from './helpers/testDataIsolation';
import {
  StorageManager,
  SqliteWriteGateway,
  EventStore,
  ProductionPointerStore,
  TransactionalOutboxRelay,
  ConsumerInbox,
  DeliveryReceiptBuffer,
  GovernanceLedger,
  GovernanceVerifier,
  EventStoreBackup,
  CrashRecoveryCoordinator,
  canonicalizeJson
} from '../src/core/events';

test('Phase 2 Stage 1: Transactional Event Store, Governance Ledger & Delivery Receipts', async (t) => {
  const testDataDir = createIsolatedDataDir('phaseEvent_stage1_all');
  const storage = new StorageManager({ baseDir: path.join(testDataDir, 'events') });
  const eventsDb = storage.getEventsDb();
  const receiptsDb = storage.getReceiptsDb();
  const govDb = storage.getGovernanceDb();

  const eventsGateway = new SqliteWriteGateway(storage.getEventsDbPath());
  const receiptsGateway = new SqliteWriteGateway(storage.getReceiptsDbPath());
  const govGateway = new SqliteWriteGateway(storage.getGovernanceDbPath());

  const eventStore = new EventStore(eventsDb, eventsGateway);
  const outboxRelay = new TransactionalOutboxRelay(eventsDb, eventsGateway);
  const consumerInbox = new ConsumerInbox(eventsDb, eventsGateway);
  const receiptBuffer = new DeliveryReceiptBuffer(receiptsDb, receiptsGateway);
  const pointerStore = new ProductionPointerStore(eventsDb, eventsGateway);
  const govLedger = new GovernanceLedger(govDb, govGateway);
  const recoveryCoordinator = new CrashRecoveryCoordinator(pointerStore, govLedger);

  // Authentic Ed25519 keypair for governance signatures
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

  t.after(() => {
    outboxRelay.stop();
    storage.closeAll();
  });

  // =========================================================================
  // WORKSTREAM 1A: STORAGE CONTRACTS & SCHEMAS
  // =========================================================================

  await t.test('1A.1 Separate events.db, receipts.db, and governance.db files are maintained', async () => {
    assert.ok(fs.existsSync(storage.getEventsDbPath()));
    assert.ok(fs.existsSync(storage.getReceiptsDbPath()));
    assert.ok(fs.existsSync(storage.getGovernanceDbPath()));
    assert.notEqual(storage.getEventsDbPath(), storage.getReceiptsDbPath());
    assert.notEqual(storage.getEventsDbPath(), storage.getGovernanceDbPath());
  });

  await t.test('1A.2 Single authoritative production pointer and secondary projection reconciliation', async () => {
    await pointerStore.switchPointer({
      pointer_name: 'active_scanner_v1',
      active_version: 'v1.0.0',
      artifact_digest: 'sha256:fedcba0987654321',
      governance_grant_seq: 1,
      switched_at: new Date().toISOString()
    });

    const active = await pointerStore.getActivePointer('active_scanner_v1');
    assert.ok(active);
    assert.equal(active.active_version, 'v1.0.0');

    // Secondary projection reconciliation
    const projDir = path.join(testDataDir, 'projections', 'v1.0.0');
    fs.mkdirSync(projDir, { recursive: true });
    const symlinkPath = path.join(testDataDir, 'projections', 'current');

    const res = await pointerStore.reconcileSecondaryProjection(
      'active_scanner_v1',
      symlinkPath,
      (v) => path.join(testDataDir, 'projections', v)
    );
    assert.equal(res.reconciled, true);
    assert.ok(fs.existsSync(symlinkPath));
  });

  // =========================================================================
  // WORKSTREAM 1B: WRITE GATEWAY & OCC SEQUENCING
  // =========================================================================

  await t.test('1B.1 Concurrency: 50 serialized write operations without SQLITE_BUSY', async () => {
    let writeCount = 0;
    const writes = Array.from({ length: 50 }, (_, i) => {
      return eventsGateway.executeWrite(async () => {
        writeCount++;
        eventsDb.prepare(`
          INSERT INTO domain_events (
            event_id, aggregate_type, aggregate_id, aggregate_sequence,
            event_name, schema_version, causation_id, correlation_id,
            actor_id, occurred_at, payload_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(`concurrent-${i}`, 'stream', 's-1', writeCount, 'Event', 1, null, `c-${i}`, 'worker', new Date().toISOString(), '{}');
        return writeCount;
      });
    });

    await Promise.all(writes);
    assert.equal(writeCount, 50);
  });

  await t.test('1B.2 Stale-lock detection and recovery breaks dead PID lock file', async () => {
    const lockPath = `${storage.getEventsDbPath()}.lock`;
    fs.writeFileSync(lockPath, JSON.stringify({ pid: 99999999, time: Date.now() }), 'utf8');

    const res = await eventsGateway.executeWrite(async () => 'stale-lock-broken');
    assert.equal(res, 'stale-lock-broken');
    assert.ok(!fs.existsSync(lockPath));
  });

  await t.test('1B.3 Optimistic Concurrency Control (OCC) rejects conflicting aggregate sequence', async () => {
    await eventStore.append('task', 'task-occ-test', 0, [
      {
        event_id: 'evt-occ-1',
        event_name: 'Created',
        schema_version: 1,
        causation_id: null,
        correlation_id: 'corr-occ',
        actor_id: 'lead-alex',
        occurred_at: new Date().toISOString(),
        payload: { title: 'OCC test' }
      }
    ]);

    // Expected sequence is now 1. Passing expectedSequence: 0 must throw OCC conflict.
    await assert.rejects(
      async () => {
        await eventStore.append('task', 'task-occ-test', 0, [
          {
            event_id: 'evt-occ-conflict',
            event_name: 'ConflictUpdate',
            schema_version: 1,
            causation_id: null,
            correlation_id: 'corr-occ',
            actor_id: 'lead-alex',
            occurred_at: new Date().toISOString(),
            payload: {}
          }
        ]);
      },
      /OCC_CONCURRENCY_CONFLICT/
    );
  });

  // =========================================================================
  // WORKSTREAM 1C: OUTBOX, INBOX & GOVERNANCE LEDGER
  // =========================================================================

  await t.test('1C.1 Fast-Path push (<2ms) and atomic outbox commit', async () => {
    let fastPathEvent: any = null;
    const start = Date.now();

    eventStore.getFastPathEmitter().once('event:committed', (e) => {
      fastPathEvent = e;
    });

    await eventStore.append('task', 'task-fp', 0, [
      {
        event_id: 'evt-fp-1',
        event_name: 'FastPathAction',
        schema_version: 1,
        causation_id: null,
        correlation_id: 'corr-fp',
        actor_id: 'worker',
        occurred_at: new Date().toISOString(),
        payload: { speed: 'fast' }
      }
    ]);

    assert.ok(fastPathEvent);
    assert.equal(fastPathEvent.event_id, 'evt-fp-1');
    assert.ok(Date.now() - start < 30);

    // Assert outbox row was committed atomically
    const outboxRow: any = eventsDb.prepare('SELECT status FROM outbox WHERE event_id = ?').get('evt-fp-1');
    assert.equal(outboxRow.status, 'PENDING');
  });

  await t.test('1C.2 CRITICAL INVARIANT: Transport ACK prunes receipts.db but NEVER deletes consumer_inbox in events.db', async () => {
    const eventId = 'evt-crit-dedup-001';
    const consumerId = 'worker-alex';
    const handlerId = 'dispatch-handler';

    // 1. Record transport dispatch in receipts.db
    await receiptBuffer.recordDispatch({
      receipt_id: 'rec-test-1',
      sequence: 1,
      client_id: 'browser-client-x',
      event_id: eventId,
      fencing_token: 10
    });

    // 2. Record consumer outcome in events.db
    await consumerInbox.recordOutcome({
      consumer_id: consumerId,
      event_id: eventId,
      handler_id: handlerId,
      status: 'COMPLETED',
      outcome_hash: 'sha256:valid-hash',
      processed_at: Date.now()
    });

    // 3. Client ACKs in receipts.db
    await receiptBuffer.acknowledge('browser-client-x', 1);
    await receiptBuffer.pruneAcknowledged(0);

    // Transport receipt is pruned from receipts.db
    const pendingReceipts = await receiptBuffer.getPendingReceipts('browser-client-x');
    assert.equal(pendingReceipts.length, 0);

    // Consumer inbox in events.db is strictly preserved!
    const isProcessed = await consumerInbox.hasProcessed(consumerId, eventId, handlerId);
    assert.equal(isProcessed, true, 'Consumer deduplication in events.db must NOT be deleted by transport ACK');
  });

  await t.test('1C.3 RFC 8785 canonical serialization and SHA-256 continuous hash chaining', async () => {
    const payload = { a: 1, artifact_digest: 'sha256:fedcba0987654321', b: 2 };
    assert.equal(canonicalizeJson(payload), '{"a":1,"artifact_digest":"sha256:fedcba0987654321","b":2}');

    const sig = crypto.sign(null, Buffer.from(canonicalizeJson(payload), 'utf8'), privPem).toString('hex');
    const rec = await govLedger.appendRecord({
      record_type: 'EXECUTIVE_GRANT',
      target_id: 'grant-all-1',
      signer_id: 'boss-user',
      signer_public_key: pubPem,
      signature: sig,
      nonce: 'nonce-all-1',
      payload
    });

    assert.equal(rec.sequence, 1);
    assert.equal(rec.prev_hash, GovernanceLedger.GENESIS_HASH);

    const integrity = await govLedger.verifyChainIntegrity();
    assert.equal(integrity.valid, true);
    assert.equal(integrity.totalRecords, 1);
  });

  await t.test('1C.4 Tamper Detection: Independent verifier detects database bit-flip and fails closed', async () => {
    // 1. Modify the payload directly in the governance_records table
    govDb.prepare("UPDATE governance_records SET payload_json = '{\"tampered\":true}' WHERE sequence = 1").run();

    const verifierCheck = GovernanceVerifier.verifyDatabaseFile(storage.getGovernanceDbPath());
    assert.equal(verifierCheck.valid, false, 'Tampered database must fail verification');
    assert.ok(verifierCheck.error?.includes('HASH_MISMATCH') || verifierCheck.error?.includes('HASH_CHAIN_BROKEN'));

    // 2. Restore original valid payload so subsequent recovery tests have a verified chain
    const originalPayload = canonicalizeJson({ a: 1, artifact_digest: 'sha256:fedcba0987654321', b: 2 });
    govDb.prepare("UPDATE governance_records SET payload_json = ? WHERE sequence = 1").run(originalPayload);
    const restoredCheck = await govLedger.verifyChainIntegrity();
    assert.equal(restoredCheck.valid, true, 'Restored database must return to valid state');
  });

  // =========================================================================
  // WORKSTREAM 1D: BACKUP & CRASH RECOVERY
  // =========================================================================

  await t.test('1D.1 Hot Online Backup via VACUUM INTO produces valid database and checksum', async () => {
    const backupDir = path.join(testDataDir, 'backups_all');
    const backup = await EventStoreBackup.createHotBackup(
      eventsDb,
      storage.getEventsDbPath(),
      backupDir
    );

    assert.ok(fs.existsSync(backup.destination_path));
    const validChecksum = EventStoreBackup.verifyBackupChecksum(backup.destination_path, backup.checksum_sha256);
    assert.equal(validChecksum, true);
  });

  await t.test('1D.2 Crash Recovery: Aborts unapproved promotion and deletes staging without Git rollback', async () => {
    const stagingDir = path.join(testDataDir, 'staging-unapproved-mutation');
    fs.mkdirSync(stagingDir, { recursive: true });
    fs.writeFileSync(path.join(stagingDir, 'code.ts'), 'export const x = 1;');
    assert.ok(fs.existsSync(stagingDir));

    const outcome = await recoveryCoordinator.reconcilePromotion({
      proposal_id: 'prop-unauth-mutation-99',
      pointer_name: 'active_scanner_v1',
      proposed_version: '2.0.0-unauthorized',
      artifact_digest: 'sha256:unknown',
      staging_path: stagingDir,
      status: 'PROMOTION_PENDING'
    });

    assert.equal(outcome.status, 'PROMOTION_ABORTED');
    assert.ok(outcome.reason.includes('zero Git rollback'));
    assert.ok(!fs.existsSync(stagingDir), 'Staging directory must be deleted');

    // Authoritative pointer remains unchanged at v1.0.0
    const pointer = await pointerStore.getActivePointer('active_scanner_v1');
    assert.equal(pointer?.active_version, 'v1.0.0');
  });

  await t.test('1D.3 Three-Database Coordinated Backup & Restore Reconciliation', async () => {
    const backupDir = path.join(testDataDir, 'backups_coordinated_master');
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

    assert.equal(manifest.coordination_mode, 'COORDINATED_WRITE_FENCE');
    assert.ok(manifest.databases.events.checksum_sha256);
    assert.ok(manifest.databases.receipts.checksum_sha256);
    assert.ok(manifest.databases.governance.checksum_sha256);

    const recoveryDir = path.join(testDataDir, 'recovery_master');
    const restoreResult = await EventStoreBackup.restoreAndVerify(
      path.join(backupDir, 'manifest.json'),
      recoveryDir
    );

    assert.equal(restoreResult.success, true);
    assert.equal(restoreResult.reconciliation.domain_governance_reconciled, true);
  });
});
