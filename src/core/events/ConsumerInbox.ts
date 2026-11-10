import { DatabaseSync } from 'node:sqlite';
import { ConsumerInboxRecord, IConsumerInbox, ScopedPruneCriteria } from './types';
import { SqliteWriteGateway } from './SqliteWriteGateway';

export class ConsumerInbox implements IConsumerInbox {
  constructor(
    private db: DatabaseSync,
    private writeGateway: SqliteWriteGateway
  ) {
    this.ensureWatermarksTable();
  }

  private ensureWatermarksTable(): void {
    try {
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS consumer_watermarks (
          consumer_group TEXT NOT NULL,
          aggregate_type TEXT NOT NULL,
          aggregate_id TEXT NOT NULL,
          replay_generation INTEGER NOT NULL DEFAULT 0,
          watermark_sequence INTEGER NOT NULL DEFAULT 0,
          updated_at INTEGER NOT NULL,
          PRIMARY KEY (consumer_group, aggregate_type, aggregate_id, replay_generation)
        );
      `);
    } catch {}
  }

  /**
   * Checks whether an event has been successfully processed by a specific consumer handler
   * within an explicit replay generation.
   *
   * PROJECTION REBUILD ISOLATION:
   * When rebuilding a projection from scratch, callers pass an incremented `replayGeneration`
   * (e.g. 1, 2). This allows the rebuild to re-process historical events while ensuring that
   * live consumer deduplication in generation 0 remains completely unaffected.
   */
  public async hasProcessed(
    consumerId: string,
    eventId: string,
    handlerId: string,
    options?: { replayGeneration?: number }
  ): Promise<boolean> {
    const replayGen = options?.replayGeneration ?? 0;
    const stmt = this.db.prepare(`
      SELECT status FROM consumer_inbox
      WHERE consumer_id = ? AND event_id = ? AND handler_id = ? AND replay_generation = ?
    `);
    const row: any = stmt.get(consumerId, eventId, handlerId, replayGen);
    return row !== undefined && row.status === 'COMPLETED';
  }

  /**
   * Records processing outcome in the durable consumer inbox with EXPLICIT CONFLICT HANDLING.
   *
   * CONFLICT PRESERVATION CONTRACT:
   * - Replaces unrestricted `INSERT OR REPLACE` with conflict-safe update semantics.
   * - If an entry has already reached `COMPLETED` status, duplicate deliveries, retries,
   *   or stale ACKs (even with status 'PROCESSING' or 'FAILED') CANNOT overwrite the status
   *   or corrupt the original completion timestamp and outcome hash.
   * - If an entry was previously 'PROCESSING' or 'FAILED', it updates cleanly to the newer status.
   */
  public async recordOutcome(record: ConsumerInboxRecord): Promise<void> {
    await this.writeGateway.executeWrite(() => {
      const stmt = this.db.prepare(`
        INSERT INTO consumer_inbox (
          consumer_id, consumer_group, event_id, handler_id,
          aggregate_type, aggregate_id, aggregate_sequence,
          replay_generation, status, outcome_hash, processed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(consumer_id, event_id, handler_id, replay_generation) DO UPDATE SET
          status = CASE
            WHEN consumer_inbox.status = 'COMPLETED' THEN 'COMPLETED'
            ELSE excluded.status
          END,
          outcome_hash = CASE
            WHEN consumer_inbox.status = 'COMPLETED' THEN consumer_inbox.outcome_hash
            ELSE excluded.outcome_hash
          END,
          processed_at = CASE
            WHEN consumer_inbox.status = 'COMPLETED' THEN consumer_inbox.processed_at
            ELSE excluded.processed_at
          END
      `);
      stmt.run(
        record.consumer_id,
        record.consumer_group || 'default',
        record.event_id,
        record.handler_id,
        record.aggregate_type || null,
        record.aggregate_id || null,
        record.aggregate_sequence ?? null,
        record.replay_generation ?? 0,
        record.status,
        record.outcome_hash || null,
        record.processed_at || Date.now()
      );
    });
  }

  /**
   * Computes the contiguous committed watermark for a specific consumer group and aggregate stream.
   * Scans committed sequences ascending starting from sequence 1.
   * If any sequence is missing (e.g. sequences 1, 2, 4 are committed, but sequence 3 is missing),
   * the contiguous watermark stops at sequence 2.
   * Pruning can NEVER proceed past a sequence gap.
   */
  public async getContiguousCommittedWatermark(
    consumerGroup: string,
    aggregateType: string,
    aggregateId: string,
    replayGeneration: number = 0
  ): Promise<number> {
    return this.computeContiguousWatermark(consumerGroup, aggregateType, aggregateId, replayGeneration);
  }

  private computeContiguousWatermark(
    consumerGroup: string,
    aggregateType: string,
    aggregateId: string,
    replayGeneration: number = 0
  ): number {
    let baseline = 0;
    try {
      const wmRow: any = this.db.prepare(`
        SELECT watermark_sequence FROM consumer_watermarks
        WHERE consumer_group = ? AND aggregate_type = ? AND aggregate_id = ? AND replay_generation = ?
      `).get(consumerGroup, aggregateType, aggregateId, replayGeneration);
      if (wmRow && typeof wmRow.watermark_sequence === 'number') {
        baseline = Number(wmRow.watermark_sequence);
      }
    } catch {}

    const stmt = this.db.prepare(`
      SELECT aggregate_sequence
      FROM consumer_inbox
      WHERE consumer_group = ? AND aggregate_type = ? AND aggregate_id = ?
        AND replay_generation = ? AND status = 'COMPLETED' AND aggregate_sequence IS NOT NULL
        AND aggregate_sequence > ?
      ORDER BY aggregate_sequence ASC
    `);
    const rows: any[] = stmt.all(consumerGroup, aggregateType, aggregateId, replayGeneration, baseline);

    let contiguous = baseline;
    for (const row of rows) {
      const seq = Number(row.aggregate_sequence);
      if (seq === contiguous + 1) {
        contiguous = seq;
      } else if (seq > contiguous + 1) {
        // Gap encountered: cannot advance watermark past missing event
        break;
      }
    }
    return contiguous;
  }

  /**
   * REPLAY-SAFE PRUNING:
   * Prunes deduplication evidence with strict mathematical boundaries:
   * 1. Aggregate Stream Scope: When an aggregate stream (type + id) is specified, sequence comparisons
   *    apply strictly to THAT stream. Unrelated aggregate sequences are NEVER compared or pruned.
   * 2. Contiguous Watermark & Sequence Gap Protection: Pruning is strictly capped at the stream's
   *    contiguous committed sequence watermark. Pruning never skips past sequence gaps.
   * 3. Consumer Group Isolation: Records for one consumer group (e.g. 'audit-projection') are never
   *    pruned based on the watermark of another group (e.g. 'task-dispatch').
   * 4. Retry & Redelivery Horizon: Events processed within active retry horizons (e.g. last 10s)
   *    are never deleted, even if their sequence is <= watermark, preventing duplicate execution
   *    upon delayed transport redelivery.
   * 5. Replay Generation Isolation: Pruning generation 0 leaves generation 1 projection rebuilds intact.
   */
  public async pruneScoped(criteria: ScopedPruneCriteria): Promise<number> {
    return await this.writeGateway.executeWrite(() => {
      const conditions: string[] = [];
      const params: any[] = [];

      // 1. Consumer Group Filter
      if (criteria.consumerGroup) {
        conditions.push('consumer_group = ?');
        params.push(criteria.consumerGroup);
      }

      // 2. Replay Generation Filter
      if (criteria.replayGeneration !== undefined) {
        conditions.push('replay_generation = ?');
        params.push(criteria.replayGeneration);
      }

      let effectiveWatermark: number | undefined;
      const group = criteria.consumerGroup || 'default';
      const gen = criteria.replayGeneration ?? 0;

      // 3. Aggregate Stream Scope & Contiguous Watermark Protection
      if (criteria.aggregateType && criteria.aggregateId) {
        conditions.push('aggregate_type = ? AND aggregate_id = ?');
        params.push(criteria.aggregateType, criteria.aggregateId);

        if (criteria.watermarkSequence !== undefined) {
          const contiguousWatermark = this.computeContiguousWatermark(
            group,
            criteria.aggregateType,
            criteria.aggregateId,
            gen
          );

          // Bound effective watermark strictly by contiguous watermark (never prune past gaps)
          effectiveWatermark = Math.min(criteria.watermarkSequence, contiguousWatermark);

          conditions.push('aggregate_sequence IS NOT NULL AND aggregate_sequence <= ?');
          params.push(effectiveWatermark);
        }
      } else if (criteria.watermarkSequence !== undefined) {
        // Unsafe: comparing aggregate sequences globally across unrelated aggregates is rejected
        throw new Error(
          'PRUNE_SAFETY_VIOLATION: Watermark sequence pruning requires explicit aggregateType and aggregateId stream scope.'
        );
      }

      // 4. Retry Horizon Protection: prevent pruning if processed within retry window
      if (criteria.replayHorizonMs && criteria.replayHorizonMs > 0) {
        const maxAllowedProcessedAt = Date.now() - criteria.replayHorizonMs;
        conditions.push('processed_at <= ?');
        params.push(maxAllowedProcessedAt);
      }

      // 5. Minimum retention window
      if (criteria.safeRetentionWindowMs && criteria.safeRetentionWindowMs > 0) {
        const threshold = Date.now() - criteria.safeRetentionWindowMs;
        conditions.push('processed_at <= ?');
        params.push(threshold);
      }

      if (conditions.length === 0) {
        throw new Error('PRUNE_SAFETY_VIOLATION: pruneScoped requires at least one scoped filter criteria.');
      }

      let maxPrunedInThisBatch: number | undefined;
      if (effectiveWatermark !== undefined && criteria.aggregateType && criteria.aggregateId) {
        try {
          const checkSql = `SELECT MAX(aggregate_sequence) as max_seq FROM consumer_inbox WHERE ${conditions.join(' AND ')}`;
          const row: any = this.db.prepare(checkSql).get(...params);
          if (row && row.max_seq !== null && row.max_seq !== undefined) {
            maxPrunedInThisBatch = Number(row.max_seq);
          }
        } catch {}
      }

      const sql = `DELETE FROM consumer_inbox WHERE ${conditions.join(' AND ')}`;
      const stmt = this.db.prepare(sql);
      const info = stmt.run(...params);

      if (
        maxPrunedInThisBatch !== undefined &&
        Number(info.changes) > 0 &&
        criteria.aggregateType &&
        criteria.aggregateId
      ) {
        try {
          this.db
            .prepare(
              `
            INSERT INTO consumer_watermarks (
              consumer_group, aggregate_type, aggregate_id, replay_generation, watermark_sequence, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(consumer_group, aggregate_type, aggregate_id, replay_generation)
            DO UPDATE SET
              watermark_sequence = MAX(consumer_watermarks.watermark_sequence, excluded.watermark_sequence),
              updated_at = excluded.updated_at
          `
            )
            .run(group, criteria.aggregateType, criteria.aggregateId, gen, maxPrunedInThisBatch, Date.now());
        } catch {}
      }

      return Number(info.changes);
    });
  }

  /**
   * Backward-compatible legacy pruning by timestamp.
   */
  public async pruneBeforeSequence(watermarkProcessedAt: number): Promise<number> {
    return await this.writeGateway.executeWrite(() => {
      const stmt = this.db.prepare(`
        DELETE FROM consumer_inbox
        WHERE processed_at < ?
      `);
      const info = stmt.run(watermarkProcessedAt);
      return Number(info.changes);
    });
  }

  public async getRecord(
    consumerId: string,
    eventId: string,
    handlerId: string,
    options?: { replayGeneration?: number }
  ): Promise<ConsumerInboxRecord | null> {
    const replayGen = options?.replayGeneration ?? 0;
    const stmt = this.db.prepare(`
      SELECT consumer_id, consumer_group, event_id, handler_id,
             aggregate_type, aggregate_id, aggregate_sequence,
             replay_generation, status, outcome_hash, processed_at
      FROM consumer_inbox
      WHERE consumer_id = ? AND event_id = ? AND handler_id = ? AND replay_generation = ?
    `);
    const row: any = stmt.get(consumerId, eventId, handlerId, replayGen);
    if (!row) return null;
    return {
      consumer_id: row.consumer_id,
      consumer_group: row.consumer_group,
      event_id: row.event_id,
      handler_id: row.handler_id,
      aggregate_type: row.aggregate_type,
      aggregate_id: row.aggregate_id,
      aggregate_sequence: row.aggregate_sequence,
      replay_generation: row.replay_generation,
      status: row.status,
      outcome_hash: row.outcome_hash,
      processed_at: row.processed_at
    };
  }

  /**
   * Returns the count of deduplication records matching a consumer group.
   */
  public async getRecordCount(consumerGroup?: string): Promise<number> {
    if (consumerGroup) {
      const stmt = this.db.prepare('SELECT COUNT(*) as count FROM consumer_inbox WHERE consumer_group = ?');
      const row: any = stmt.get(consumerGroup);
      return Number(row?.count ?? 0);
    }
    const stmt = this.db.prepare('SELECT COUNT(*) as count FROM consumer_inbox');
    const row: any = stmt.get();
    return Number(row?.count ?? 0);
  }
}
