import './helpers/testEnvironment';
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { createIsolatedDataDir } from './helpers/testDataIsolation';
import { StorageManager } from '../src/core/events/StorageManager';
import { SqliteWriteGateway } from '../src/core/events/SqliteWriteGateway';
import { EventStore } from '../src/core/events/EventStore';

test('Stage 1B: Aggregate Sequencing, OCC Conflicts & Atomic Outbox Commits', async (t) => {
  const testDataDir = createIsolatedDataDir('phaseEvent_occ_sequencing');
  const storage = new StorageManager({ baseDir: path.join(testDataDir, 'events') });
  const db = storage.getEventsDb();
  const gateway = new SqliteWriteGateway(storage.getEventsDbPath());
  const eventStore = new EventStore(db, gateway);

  t.after(() => {
    storage.closeAll();
  });

  await t.test('1. Sequential event append correctly advances aggregate sequence monotonically', async () => {
    // Append initial event (expectedSequence: 0)
    const [evt1] = await eventStore.append('task', 'task-alpha', 0, [
      {
        event_id: 'evt-alpha-1',
        event_name: 'TaskCreated',
        schema_version: 1,
        causation_id: null,
        correlation_id: 'corr-alpha',
        actor_id: 'lead-alex',
        occurred_at: new Date().toISOString(),
        payload: { title: 'Implement Event Store' }
      }
    ]);

    assert.equal(evt1.aggregate_sequence, 1);

    // Append second event (expectedSequence: 1)
    const [evt2] = await eventStore.append('task', 'task-alpha', 1, [
      {
        event_id: 'evt-alpha-2',
        event_name: 'TaskAssigned',
        schema_version: 1,
        causation_id: 'evt-alpha-1',
        correlation_id: 'corr-alpha',
        actor_id: 'lead-alex',
        occurred_at: new Date().toISOString(),
        payload: { workerId: 'dev-devon' }
      }
    ]);

    assert.equal(evt2.aggregate_sequence, 2);

    // Read stream back
    const stream = await eventStore.readStream('task', 'task-alpha');
    assert.equal(stream.length, 2);
    assert.equal(stream[0].aggregate_sequence, 1);
    assert.equal(stream[1].aggregate_sequence, 2);
  });

  await t.test('2. OCC Conflict: Attempting to append with stale expectedSequence is rejected', async () => {
    // Current sequence on task-alpha is 2. Trying to append with expectedSequence 1 must throw.
    await assert.rejects(
      async () => {
        await eventStore.append('task', 'task-alpha', 1, [
          {
            event_id: 'evt-alpha-conflict',
            event_name: 'TaskStaleUpdate',
            schema_version: 1,
            causation_id: null,
            correlation_id: 'corr-conflict',
            actor_id: 'dev-devon',
            occurred_at: new Date().toISOString(),
            payload: { invalid: true }
          }
        ]);
      },
      /OCC_CONCURRENCY_CONFLICT/
    );

    // Stream remains unchanged at sequence 2
    const stream = await eventStore.readStream('task', 'task-alpha');
    assert.equal(stream.length, 2);
  });

  await t.test('3. Atomicity: Domain events and Outbox entries commit atomically within the same transaction', async () => {
    const outboxRowsBefore: any[] = db.prepare('SELECT COUNT(*) as count FROM outbox').all();
    const countBefore = outboxRowsBefore[0].count;

    // Append 3 events in a single batch
    await eventStore.append('task', 'task-beta', 0, [
      {
        event_id: 'evt-beta-1',
        event_name: 'TaskCreated',
        schema_version: 1,
        causation_id: null,
        correlation_id: 'corr-beta',
        actor_id: 'mgr-ava',
        occurred_at: new Date().toISOString(),
        payload: { title: 'Security Audit Beta' }
      },
      {
        event_id: 'evt-beta-2',
        event_name: 'TaskStarted',
        schema_version: 1,
        causation_id: 'evt-beta-1',
        correlation_id: 'corr-beta',
        actor_id: 'lead-marcus',
        occurred_at: new Date().toISOString(),
        payload: { started: true }
      }
    ]);

    // Check that exactly 2 outbox entries were created atomically
    const outboxRowsAfter: any[] = db.prepare('SELECT * FROM outbox WHERE event_id IN (?, ?)').all('evt-beta-1', 'evt-beta-2');
    assert.equal(outboxRowsAfter.length, 2);
    assert.equal(outboxRowsAfter[0].status, 'PENDING');
    assert.equal(outboxRowsAfter[1].status, 'PENDING');
  });

  await t.test('4. Aggregate snapshotting persists and retrieves state cleanly', async () => {
    await eventStore.saveSnapshot({
      aggregate_type: 'task',
      aggregate_id: 'task-beta',
      last_sequence: 2,
      schema_version: 1,
      reducer_version: 1,
      state: { status: 'in_progress', completedSubtasks: 1 },
      created_at: Date.now()
    });

    const snapshot = await eventStore.getLatestSnapshot('task', 'task-beta');
    assert.ok(snapshot);
    assert.equal(snapshot.last_sequence, 2);
    assert.equal(snapshot.reducer_version, 1);
    assert.equal(snapshot.state.status, 'in_progress');
  });
});
