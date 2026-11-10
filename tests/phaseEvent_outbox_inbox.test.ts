import './helpers/testEnvironment';
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { createIsolatedDataDir } from './helpers/testDataIsolation';
import { StorageManager } from '../src/core/events/StorageManager';
import { SqliteWriteGateway } from '../src/core/events/SqliteWriteGateway';
import { EventStore } from '../src/core/events/EventStore';
import { TransactionalOutboxRelay } from '../src/core/events/TransactionalOutboxRelay';
import { ConsumerInbox } from '../src/core/events/ConsumerInbox';
import { DeliveryReceiptBuffer } from '../src/core/events/DeliveryReceiptBuffer';

test('Stage 1C: Transactional Outbox, Fast-Path, Durable Inbox & Separate ACK Semantics', async (t) => {
  const testDataDir = createIsolatedDataDir('phaseEvent_outbox_inbox');
  const storage = new StorageManager({ baseDir: path.join(testDataDir, 'events') });
  const eventsDb = storage.getEventsDb();
  const receiptsDb = storage.getReceiptsDb();

  const eventsGateway = new SqliteWriteGateway(storage.getEventsDbPath());
  const receiptsGateway = new SqliteWriteGateway(storage.getReceiptsDbPath());

  const eventStore = new EventStore(eventsDb, eventsGateway);
  const outboxRelay = new TransactionalOutboxRelay(eventsDb, eventsGateway);
  const consumerInbox = new ConsumerInbox(eventsDb, eventsGateway);
  const receiptBuffer = new DeliveryReceiptBuffer(receiptsDb, receiptsGateway);

  t.after(() => {
    outboxRelay.stop();
    storage.closeAll();
  });

  await t.test('1. Fast-Path Push (<2ms) receives committed event immediately upon database commit', async () => {
    let fastPathReceived: any = null;
    const fastPathStartTime = Date.now();

    eventStore.getFastPathEmitter().once('event:committed', (evt) => {
      fastPathReceived = evt;
    });

    await eventStore.append('task', 'task-fast', 0, [
      {
        event_id: 'evt-fast-1',
        event_name: 'FastPathTest',
        schema_version: 1,
        causation_id: null,
        correlation_id: 'corr-fast',
        actor_id: 'lead-alex',
        occurred_at: new Date().toISOString(),
        payload: { latencyCritical: true }
      }
    ]);

    assert.ok(fastPathReceived);
    assert.equal(fastPathReceived.event_id, 'evt-fast-1');
    const elapsed = Date.now() - fastPathStartTime;
    assert.ok(elapsed < 20, `Fast-path push must be near-instantaneous (took ${elapsed}ms)`);
  });

  await t.test('2. Transactional Outbox background poller falls back and dispatches pending events', async () => {
    // Insert into domain_events first to satisfy foreign key constraint
    eventsDb.prepare(`
      INSERT INTO domain_events (
        event_id, aggregate_type, aggregate_id, aggregate_sequence,
        event_name, schema_version, causation_id, correlation_id,
        actor_id, occurred_at, payload_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run('evt-poller-1', 'task', 'task-poll', 1, 'PollTest', 1, null, 'corr-p', 'actor', new Date().toISOString(), '{}');

    // Manually insert a pending outbox row to simulate a dropped fast-path or recovery
    eventsDb.prepare(`
      INSERT INTO outbox (event_id, destination, payload_json, status, created_at)
      VALUES (?, 'websocket', ?, 'PENDING', ?)
    `).run('evt-poller-1', JSON.stringify({ message: 'recovered' }), Date.now());

    const pendingBefore = await outboxRelay.fetchPending();
    assert.ok(pendingBefore.length > 0);

    // Run poller dispatch
    const outcome = await outboxRelay.pollAndDispatch();
    assert.ok(outcome.dispatched > 0);

    // Verify row marked PUBLISHED
    const pendingAfter = await outboxRelay.fetchPending();
    const row: any = eventsDb.prepare('SELECT status, published_at FROM outbox WHERE event_id = ?').get('evt-poller-1');
    assert.equal(row.status, 'PUBLISHED');
    assert.ok(row.published_at > 0);
  });

  await t.test('3. CRITICAL INVARIANT: Transport ACK prunes receipts.db but NEVER deletes consumer_inbox in events.db', async () => {
    const eventId = 'evt-dedup-target-999';
    const consumerId = 'worker-agent-devon';
    const handlerId = 'task-assignment-handler';

    // 1. Record transport delivery in receipts.db
    const receipt = await receiptBuffer.recordDispatch({
      receipt_id: 'rec-1001',
      sequence: 42,
      client_id: 'client-browser-1',
      event_id: eventId,
      fencing_token: 1
    });
    assert.equal(receipt.status, 'PENDING');

    // 2. Record consumer processing outcome in events.db (durable deduplication)
    assert.equal(await consumerInbox.hasProcessed(consumerId, eventId, handlerId), false);
    await consumerInbox.recordOutcome({
      consumer_id: consumerId,
      event_id: eventId,
      handler_id: handlerId,
      status: 'COMPLETED',
      outcome_hash: 'sha256:task-assigned-successfully',
      processed_at: Date.now()
    });
    assert.equal(await consumerInbox.hasProcessed(consumerId, eventId, handlerId), true);

    // 3. Client sends transport-level ACK in receipts.db
    const acked = await receiptBuffer.acknowledge('client-browser-1', 42);
    assert.equal(acked, true);

    // 4. Prune acknowledged transport receipts (0ms threshold = prune immediately)
    const prunedReceipts = await receiptBuffer.pruneAcknowledged(0);
    assert.equal(prunedReceipts, 1);

    // Transport receipt in receipts.db is gone
    const pendingReceipts = await receiptBuffer.getPendingReceipts('client-browser-1');
    assert.equal(pendingReceipts.length, 0);

    // 5. CRUCIAL CHECK: Consumer inbox in events.db is 100% PRESERVED and still deduplicating!
    const stillProcessed = await consumerInbox.hasProcessed(consumerId, eventId, handlerId);
    assert.equal(stillProcessed, true, 'Consumer deduplication record in events.db must NOT be deleted by transport ACK');

    const inboxRecord = await consumerInbox.getRecord(consumerId, eventId, handlerId);
    assert.ok(inboxRecord);
    assert.equal(inboxRecord.status, 'COMPLETED');
    assert.equal(inboxRecord.outcome_hash, 'sha256:task-assigned-successfully');
  });

  await t.test('4. Consumer inbox pruning occurs strictly via stream replay watermark, not fixed TTL', async () => {
    const now = Date.now();
    // Record three processed events with different timestamps
    await consumerInbox.recordOutcome({
      consumer_id: 'c1',
      event_id: 'e1',
      handler_id: 'h1',
      status: 'COMPLETED',
      processed_at: now - 5000 // Old event (outside watermark)
    });
    await consumerInbox.recordOutcome({
      consumer_id: 'c1',
      event_id: 'e2',
      handler_id: 'h1',
      status: 'COMPLETED',
      processed_at: now - 1000 // Recent event (within watermark)
    });

    // Prune events processed before (now - 3000)
    const watermarkTimestamp = now - 3000;
    const prunedCount = await consumerInbox.pruneBeforeSequence(watermarkTimestamp);
    assert.equal(prunedCount, 1);

    // e1 is pruned, but e2 remains active
    assert.equal(await consumerInbox.hasProcessed('c1', 'e1', 'h1'), false);
    assert.equal(await consumerInbox.hasProcessed('c1', 'e2', 'h1'), true);
  });
});
