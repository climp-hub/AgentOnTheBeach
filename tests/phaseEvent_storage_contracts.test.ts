import './helpers/testEnvironment';
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import fs from 'fs';
import { createIsolatedDataDir } from './helpers/testDataIsolation';
import { StorageManager } from '../src/core/events/StorageManager';
import { ProductionPointerStore } from '../src/core/events/ProductionPointerStore';
import { SqliteWriteGateway } from '../src/core/events/SqliteWriteGateway';

test('Stage 1A: Event Storage Contracts, 3-DB Separation and Schemas', async (t) => {
  const testDataDir = createIsolatedDataDir('phaseEvent_storage_contracts');
  const eventsBaseDir = path.join(testDataDir, 'events');
  const storage = new StorageManager({ baseDir: eventsBaseDir });

  t.after(() => {
    storage.closeAll();
  });

  await t.test('1. Three distinct database files with separate schemas are created', async () => {
    const eventsDb = storage.getEventsDb();
    const receiptsDb = storage.getReceiptsDb();
    const govDb = storage.getGovernanceDb();

    assert.ok(eventsDb, 'events.db must be initialized');
    assert.ok(receiptsDb, 'receipts.db must be initialized');
    assert.ok(govDb, 'governance.db must be initialized');

    assert.ok(fs.existsSync(storage.getEventsDbPath()), 'events.db file must exist on disk');
    assert.ok(fs.existsSync(storage.getReceiptsDbPath()), 'receipts.db file must exist on disk');
    assert.ok(fs.existsSync(storage.getGovernanceDbPath()), 'governance.db file must exist on disk');
    assert.notEqual(storage.getEventsDbPath(), storage.getReceiptsDbPath());
    assert.notEqual(storage.getEventsDbPath(), storage.getGovernanceDbPath());
  });

  await t.test('2. events.db enforces tables, primary keys, and unique aggregate stream constraints', async () => {
    const db = storage.getEventsDb();

    // Verify domain_events table exists
    const tables: any[] = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
    const tableNames = tables.map(t => t.name);

    assert.ok(tableNames.includes('domain_events'), 'domain_events table must exist');
    assert.ok(tableNames.includes('outbox'), 'outbox table must exist');
    assert.ok(tableNames.includes('consumer_inbox'), 'consumer_inbox table must exist');
    assert.ok(tableNames.includes('aggregate_snapshots'), 'aggregate_snapshots table must exist');
    assert.ok(tableNames.includes('production_pointers'), 'production_pointers table must exist');

    // Test unique constraint: (aggregate_type, aggregate_id, aggregate_sequence)
    const insertStmt = db.prepare(`
      INSERT INTO domain_events (
        event_id, aggregate_type, aggregate_id, aggregate_sequence,
        event_name, schema_version, causation_id, correlation_id,
        actor_id, occurred_at, payload_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertStmt.run('evt-1', 'task', 'task-100', 1, 'TaskCreated', 1, null, 'corr-1', 'worker-1', new Date().toISOString(), '{}');

    // Duplicate sequence on same aggregate must throw
    assert.throws(() => {
      insertStmt.run('evt-2', 'task', 'task-100', 1, 'TaskStarted', 1, null, 'corr-1', 'worker-1', new Date().toISOString(), '{}');
    }, /UNIQUE constraint failed/);

    // Different aggregate with sequence 1 is allowed
    insertStmt.run('evt-3', 'task', 'task-200', 1, 'TaskCreated', 1, null, 'corr-2', 'worker-1', new Date().toISOString(), '{}');
  });

  await t.test('3. receipts.db and governance.db have dedicated separate table structures', async () => {
    const receiptsDb = storage.getReceiptsDb();
    const govDb = storage.getGovernanceDb();

    const receiptTables: any[] = receiptsDb.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
    assert.ok(receiptTables.map(t => t.name).includes('transport_receipts'));
    assert.ok(!receiptTables.map(t => t.name).includes('domain_events'), 'receipts.db must NOT contain domain events');

    const govTables: any[] = govDb.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
    assert.ok(govTables.map(t => t.name).includes('governance_records'));
    assert.ok(govTables.map(t => t.name).includes('governance_checkpoints'));
    assert.ok(!govTables.map(t => t.name).includes('outbox'), 'governance.db must NOT contain outbox');
  });

  await t.test('4. ProductionPointerStore enforces single authoritative pointer and secondary projection reconciliation', async () => {
    const db = storage.getEventsDb();
    const gateway = new SqliteWriteGateway(storage.getEventsDbPath());
    const pointerStore = new ProductionPointerStore(db, gateway);

    await pointerStore.switchPointer({
      pointer_name: 'active_skill_sast',
      active_version: 'v1.2.0',
      artifact_digest: 'sha256:abcd1234efgh5678',
      governance_grant_seq: 42,
      switched_at: new Date().toISOString()
    });

    const active = await pointerStore.getActivePointer('active_skill_sast');
    assert.ok(active);
    assert.equal(active.active_version, 'v1.2.0');
    assert.equal(active.artifact_digest, 'sha256:abcd1234efgh5678');

    // Test secondary projection reconciliation (reconstructing a symlink projection from the DB pointer)
    const stagedDir = path.join(testDataDir, 'skills', 'v1.2.0');
    fs.mkdirSync(stagedDir, { recursive: true });
    const symlinkPath = path.join(testDataDir, 'skills', 'current');

    const res = await pointerStore.reconcileSecondaryProjection(
      'active_skill_sast',
      symlinkPath,
      (version) => path.join(testDataDir, 'skills', version)
    );

    assert.equal(res.reconciled, true);
    assert.ok(fs.existsSync(symlinkPath));
  });
});
