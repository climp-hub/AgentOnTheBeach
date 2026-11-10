import './helpers/testEnvironment';
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import { createIsolatedDataDir } from './helpers/testDataIsolation';
import { StorageManager } from '../src/core/events/StorageManager';
import { SqliteWriteGateway } from '../src/core/events/SqliteWriteGateway';
import { ConsumerInbox } from '../src/core/events/ConsumerInbox';

test('Phase 2 Stage 1 R1: Consumer Inbox Replay-Safe Pruning & Deduplication', async (t) => {
  const testDataDir = createIsolatedDataDir('phaseEvent_inbox_replay_safety');
  const storage = new StorageManager({ baseDir: path.join(testDataDir, 'events') });
  const eventsDb = storage.getEventsDb();
  const gateway = new SqliteWriteGateway(storage.getEventsDbPath());
  const inbox = new ConsumerInbox(eventsDb, gateway);

  t.after(() => {
    storage.closeAll();
  });

  // =========================================================================
  // 1. Multiple Aggregates with Independent Sequences
  // =========================================================================
  await t.test('1. Independent Aggregate Sequences: Pruning stream A never removes records of stream B', async () => {
    // Record outcomes for aggregate stream A (task-101, seq 1..5)
    for (let seq = 1; seq <= 5; seq++) {
      await inbox.recordOutcome({
        consumer_id: 'worker-1',
        consumer_group: 'secops-dispatch',
        event_id: `evt-a-${seq}`,
        handler_id: 'task-handler',
        aggregate_type: 'task',
        aggregate_id: 'task-101',
        aggregate_sequence: seq,
        status: 'COMPLETED',
        processed_at: Date.now() - 50000 // 50 seconds ago (outside retry horizon)
      });
    }

    // Record outcomes for aggregate stream B (task-102, seq 1..3)
    for (let seq = 1; seq <= 3; seq++) {
      await inbox.recordOutcome({
        consumer_id: 'worker-1',
        consumer_group: 'secops-dispatch',
        event_id: `evt-b-${seq}`,
        handler_id: 'task-handler',
        aggregate_type: 'task',
        aggregate_id: 'task-102',
        aggregate_sequence: seq,
        status: 'COMPLETED',
        processed_at: Date.now() - 50000
      });
    }

    // Prune stream A up to watermark sequence 4
    const pruned = await inbox.pruneScoped({
      consumerGroup: 'secops-dispatch',
      aggregateType: 'task',
      aggregateId: 'task-101',
      watermarkSequence: 4,
      replayHorizonMs: 1000
    });

    assert.equal(pruned, 4, 'Should prune exactly 4 records from stream A (seq 1..4)');

    // Stream A seq 5 must still exist
    const hasA5 = await inbox.hasProcessed('worker-1', 'evt-a-5', 'task-handler');
    assert.equal(hasA5, true, 'Stream A seq 5 must remain intact');

    // ALL Stream B records must remain completely intact!
    for (let seq = 1; seq <= 3; seq++) {
      const hasB = await inbox.hasProcessed('worker-1', `evt-b-${seq}`, 'task-handler');
      assert.equal(hasB, true, `Stream B seq ${seq} must NOT be pruned by stream A watermark`);
    }
  });

  // =========================================================================
  // 2. Multiple Consumer Groups Isolation
  // =========================================================================
  await t.test('2. Consumer Group Isolation: Pruning group X never affects group Y', async () => {
    const eventId = 'evt-shared-event-001';

    // Group 1: 'audit-projector'
    await inbox.recordOutcome({
      consumer_id: 'audit-worker',
      consumer_group: 'audit-projector',
      event_id: eventId,
      handler_id: 'audit-handler',
      aggregate_type: 'engagement',
      aggregate_id: 'eng-1',
      aggregate_sequence: 1,
      status: 'COMPLETED',
      processed_at: Date.now() - 30000
    });

    // Group 2: 'notification-worker'
    await inbox.recordOutcome({
      consumer_id: 'notif-worker',
      consumer_group: 'notification-worker',
      event_id: eventId,
      handler_id: 'notif-handler',
      aggregate_type: 'engagement',
      aggregate_id: 'eng-1',
      aggregate_sequence: 1,
      status: 'COMPLETED',
      processed_at: Date.now() - 30000
    });

    // Prune 'audit-projector' group
    const pruned = await inbox.pruneScoped({
      consumerGroup: 'audit-projector',
      aggregateType: 'engagement',
      aggregateId: 'eng-1',
      watermarkSequence: 1
    });

    assert.equal(pruned, 1);

    // Audit group record is pruned
    const hasAudit = await inbox.hasProcessed('audit-worker', eventId, 'audit-handler');
    assert.equal(hasAudit, false);

    // Notification group record is STRICTLY preserved
    const hasNotif = await inbox.hasProcessed('notif-worker', eventId, 'notif-handler');
    assert.equal(hasNotif, true, 'Notification group record must NOT be deleted by audit group prune');
  });

  // =========================================================================
  // 3. Delayed Redelivery: Active Retry Horizon Protection
  // =========================================================================
  await t.test('3. Active Retry Horizon: Recent events within retry window are NOT pruned even below watermark', async () => {
    // Record event processed 1 second ago (within 10s retry horizon)
    const recentEventId = 'evt-recent-redelivery-001';
    await inbox.recordOutcome({
      consumer_id: 'worker-alex',
      consumer_group: 'dispatch-pool',
      event_id: recentEventId,
      handler_id: 'task-handler',
      aggregate_type: 'task',
      aggregate_id: 'task-retry',
      aggregate_sequence: 1,
      status: 'COMPLETED',
      processed_at: Date.now() - 1000 // 1s ago
    });

    // Attempt to prune with watermarkSequence: 5 and replayHorizonMs: 10000 (10s)
    const pruned = await inbox.pruneScoped({
      consumerGroup: 'dispatch-pool',
      aggregateType: 'task',
      aggregateId: 'task-retry',
      watermarkSequence: 5,
      replayHorizonMs: 10000 // Protect events processed in last 10s!
    });

    assert.equal(pruned, 0, 'Recent event must NOT be pruned due to active retry horizon protection');

    // Deduplication remains active: duplicate redelivery is recognized!
    const isProcessed = await inbox.hasProcessed('worker-alex', recentEventId, 'task-handler');
    assert.equal(isProcessed, true);
  });

  // =========================================================================
  // 4. Projection Rebuilds: Generation Isolation
  // =========================================================================
  await t.test('4. Projection Rebuilds: Generation 1 rebuild runs isolated from generation 0', async () => {
    const historicalEventId = 'evt-hist-proj-01';

    // Live consumer runs in generation 0
    await inbox.recordOutcome({
      consumer_id: 'proj-service',
      consumer_group: 'company-projection',
      event_id: historicalEventId,
      handler_id: 'projection-reducer',
      aggregate_type: 'company',
      aggregate_id: 'c-1',
      aggregate_sequence: 1,
      replay_generation: 0,
      status: 'COMPLETED',
      processed_at: Date.now() - 60000
    });

    // Check generation 0: processed
    assert.equal(await inbox.hasProcessed('proj-service', historicalEventId, 'projection-reducer', { replayGeneration: 0 }), true);

    // Generation 1 (rebuild from scratch) has NOT processed this event yet
    assert.equal(await inbox.hasProcessed('proj-service', historicalEventId, 'projection-reducer', { replayGeneration: 1 }), false);

    // Rebuild processes event in generation 1
    await inbox.recordOutcome({
      consumer_id: 'proj-service',
      consumer_group: 'company-projection',
      event_id: historicalEventId,
      handler_id: 'projection-reducer',
      aggregate_type: 'company',
      aggregate_id: 'c-1',
      aggregate_sequence: 1,
      replay_generation: 1,
      status: 'COMPLETED',
      processed_at: Date.now()
    });

    assert.equal(await inbox.hasProcessed('proj-service', historicalEventId, 'projection-reducer', { replayGeneration: 1 }), true);

    // Prune old generation 0 records
    const prunedGen0 = await inbox.pruneScoped({
      consumerGroup: 'company-projection',
      replayGeneration: 0,
      aggregateType: 'company',
      aggregateId: 'c-1',
      watermarkSequence: 10
    });

    assert.equal(prunedGen0, 1);

    // Generation 1 remains completely intact!
    assert.equal(await inbox.hasProcessed('proj-service', historicalEventId, 'projection-reducer', { replayGeneration: 1 }), true);
  });

  // =========================================================================
  // 5. Stale ACKs and Duplicate Events
  // =========================================================================
  await t.test('5. Stale ACKs and duplicate events: Handled safely with idempotent recording', async () => {
    const dupEventId = 'evt-idempotent-dup-99';

    // First arrival
    await inbox.recordOutcome({
      consumer_id: 'worker-dup',
      consumer_group: 'idempotent-group',
      event_id: dupEventId,
      handler_id: 'idempotent-handler',
      status: 'COMPLETED',
      outcome_hash: 'sha256:hash-v1',
      processed_at: Date.now() - 500
    });

    assert.equal(await inbox.hasProcessed('worker-dup', dupEventId, 'idempotent-handler'), true);

    // Duplicate arrival with same ID and handler
    await inbox.recordOutcome({
      consumer_id: 'worker-dup',
      consumer_group: 'idempotent-group',
      event_id: dupEventId,
      handler_id: 'idempotent-handler',
      status: 'COMPLETED',
      outcome_hash: 'sha256:hash-v1',
      processed_at: Date.now()
    });

    const rec = await inbox.getRecord('worker-dup', dupEventId, 'idempotent-handler');
    assert.ok(rec);
    assert.equal(rec.outcome_hash, 'sha256:hash-v1');
    assert.equal(rec.status, 'COMPLETED');
  });

  // =========================================================================
  // 6. Safe vs. Unsafe Pruning Boundaries
  // =========================================================================
  await t.test('6. Safe pruning boundary enforcement: Global sequence without stream scope is rejected', async () => {
    // Attempting to prune by watermarkSequence without aggregate stream scope must throw PRUNE_SAFETY_VIOLATION
    await assert.rejects(
      async () => {
        await inbox.pruneScoped({
          watermarkSequence: 100 // Unsafe global sequence comparison!
        });
      },
      /PRUNE_SAFETY_VIOLATION/
    );
  });

  // =========================================================================
  // 7. Explicit Conflict Semantics: Stale ACKs Never Overwrite COMPLETED Receipts
  // =========================================================================
  await t.test('7. Explicit Conflict Handling: Stale FAILED/PROCESSING arrival never overwrites COMPLETED metadata', async () => {
    const eventId = 'evt-conflict-test-001';
    const originalProcessedAt = 1600000000000;
    const originalHash = 'sha256:authoritative-completed-hash';

    // 1. Initial successful completion
    await inbox.recordOutcome({
      consumer_id: 'worker-conflict',
      consumer_group: 'settlement',
      event_id: eventId,
      handler_id: 'payment-handler',
      aggregate_type: 'invoice',
      aggregate_id: 'inv-100',
      aggregate_sequence: 1,
      status: 'COMPLETED',
      outcome_hash: originalHash,
      processed_at: originalProcessedAt
    });

    // 2. Delayed/out-of-order retry attempt reporting FAILED status
    await inbox.recordOutcome({
      consumer_id: 'worker-conflict',
      consumer_group: 'settlement',
      event_id: eventId,
      handler_id: 'payment-handler',
      aggregate_type: 'invoice',
      aggregate_id: 'inv-100',
      aggregate_sequence: 1,
      status: 'FAILED',
      outcome_hash: 'sha256:stale-failed-hash',
      processed_at: Date.now()
    });

    const record = await inbox.getRecord('worker-conflict', eventId, 'payment-handler');
    assert.ok(record);
    assert.equal(record.status, 'COMPLETED', 'Status must remain COMPLETED despite stale FAILED update');
    assert.equal(record.outcome_hash, originalHash, 'Original outcome hash must be strictly preserved');
    assert.equal(record.processed_at, originalProcessedAt, 'Original processed_at timestamp must be strictly preserved');
  });

  // =========================================================================
  // 8. Contiguous Committed Watermark: Sequence Gap Protection
  // =========================================================================
  await t.test('8. Contiguous Watermark & Sequence Gaps: Pruning never advances past uncommitted sequence gaps', async () => {
    const streamType = 'order';
    const streamId = 'order-gap-999';
    const group = 'order-processor';

    // Record sequences 1, 2, 4, 5 (sequence 3 is MISSING / in-flight gap)
    for (const seq of [1, 2, 4, 5]) {
      await inbox.recordOutcome({
        consumer_id: 'order-worker-1',
        consumer_group: group,
        event_id: `evt-order-${seq}`,
        handler_id: 'order-handler',
        aggregate_type: streamType,
        aggregate_id: streamId,
        aggregate_sequence: seq,
        status: 'COMPLETED',
        processed_at: Date.now() - 60000 // 60s ago
      });
    }

    // Verify contiguous watermark stops at 2 due to missing sequence 3
    const initialWatermark = await inbox.getContiguousCommittedWatermark(group, streamType, streamId);
    assert.equal(initialWatermark, 2, 'Contiguous watermark must halt at sequence 2 due to missing sequence 3');

    // Attempt to prune up to sequence 5: Must be capped at contiguous watermark (2)
    const prunedCount = await inbox.pruneScoped({
      consumerGroup: group,
      aggregateType: streamType,
      aggregateId: streamId,
      watermarkSequence: 5,
      replayHorizonMs: 1000
    });

    assert.equal(prunedCount, 2, 'Must prune only sequences 1 and 2');

    // Verify sequences 4 and 5 are strictly preserved
    assert.equal(await inbox.hasProcessed('order-worker-1', 'evt-order-1', 'order-handler'), false);
    assert.equal(await inbox.hasProcessed('order-worker-1', 'evt-order-2', 'order-handler'), false);
    assert.equal(await inbox.hasProcessed('order-worker-1', 'evt-order-4', 'order-handler'), true, 'Sequence 4 must not be pruned');
    assert.equal(await inbox.hasProcessed('order-worker-1', 'evt-order-5', 'order-handler'), true, 'Sequence 5 must not be pruned');

    // Now commit missing sequence 3
    await inbox.recordOutcome({
      consumer_id: 'order-worker-1',
      consumer_group: group,
      event_id: 'evt-order-3',
      handler_id: 'order-handler',
      aggregate_type: streamType,
      aggregate_id: streamId,
      aggregate_sequence: 3,
      status: 'COMPLETED',
      processed_at: Date.now() - 60000
    });

    // Contiguous watermark now advances all the way to 5
    const updatedWatermark = await inbox.getContiguousCommittedWatermark(group, streamType, streamId);
    assert.equal(updatedWatermark, 5, 'Contiguous watermark advances to 5 now that gap at 3 is filled');

    // Prune again: now safely prunes 3, 4, 5
    const remainingPruned = await inbox.pruneScoped({
      consumerGroup: group,
      aggregateType: streamType,
      aggregateId: streamId,
      watermarkSequence: 5,
      replayHorizonMs: 1000
    });
    assert.equal(remainingPruned, 3, 'Prunes remaining sequences 3, 4, 5');
    assert.equal(await inbox.hasProcessed('order-worker-1', 'evt-order-4', 'order-handler'), false);
    assert.equal(await inbox.hasProcessed('order-worker-1', 'evt-order-5', 'order-handler'), false);
  });

  // =========================================================================
  // 9. Multiple Consumers with Independent Sequence Watermarks
  // =========================================================================
  await t.test('9. Multiple Consumers: Independent sequence watermarks and gap enforcement per consumer group', async () => {
    const aggType = 'pipeline';
    const aggId = 'pipe-multi';

    // Consumer Group A: processed seq 1, 2, 3 (contiguous 3)
    for (const seq of [1, 2, 3]) {
      await inbox.recordOutcome({
        consumer_id: 'worker-A',
        consumer_group: 'group-A',
        event_id: `evt-pipe-${seq}`,
        handler_id: 'pipe-handler',
        aggregate_type: aggType,
        aggregate_id: aggId,
        aggregate_sequence: seq,
        status: 'COMPLETED',
        processed_at: Date.now() - 60000
      });
    }

    // Consumer Group B: processed seq 1 and 3 (gap at seq 2, contiguous 1)
    for (const seq of [1, 3]) {
      await inbox.recordOutcome({
        consumer_id: 'worker-B',
        consumer_group: 'group-B',
        event_id: `evt-pipe-${seq}`,
        handler_id: 'pipe-handler',
        aggregate_type: aggType,
        aggregate_id: aggId,
        aggregate_sequence: seq,
        status: 'COMPLETED',
        processed_at: Date.now() - 60000
      });
    }

    assert.equal(await inbox.getContiguousCommittedWatermark('group-A', aggType, aggId), 3);
    assert.equal(await inbox.getContiguousCommittedWatermark('group-B', aggType, aggId), 1);

    // Prune Group A up to watermark 3
    const prunedA = await inbox.pruneScoped({
      consumerGroup: 'group-A',
      aggregateType: aggType,
      aggregateId: aggId,
      watermarkSequence: 3,
      replayHorizonMs: 1000
    });
    assert.equal(prunedA, 3);

    // Group B records are 100% untouched
    assert.equal(await inbox.hasProcessed('worker-B', 'evt-pipe-1', 'pipe-handler'), true);
    assert.equal(await inbox.hasProcessed('worker-B', 'evt-pipe-3', 'pipe-handler'), true);

    // Prune Group B with requested watermark 3 -> capped at contiguous watermark 1!
    const prunedB = await inbox.pruneScoped({
      consumerGroup: 'group-B',
      aggregateType: aggType,
      aggregateId: aggId,
      watermarkSequence: 3,
      replayHorizonMs: 1000
    });
    assert.equal(prunedB, 1, 'Group B prunes only sequence 1 due to gap at sequence 2');
    assert.equal(await inbox.hasProcessed('worker-B', 'evt-pipe-3', 'pipe-handler'), true, 'Group B sequence 3 is preserved');
  });
});
