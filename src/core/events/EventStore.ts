import { DatabaseSync } from 'node:sqlite';
import { DomainEvent, AggregateSnapshot, IEventStore } from './types';
import { SqliteWriteGateway } from './SqliteWriteGateway';
import { EventEmitter } from 'events';

export class EventStore implements IEventStore {
  // Fast-path in-memory notification bus (<2ms latency optimization)
  private fastPathEmitter: EventEmitter = new EventEmitter();

  constructor(
    private db: DatabaseSync,
    private writeGateway: SqliteWriteGateway
  ) {}

  public getFastPathEmitter(): EventEmitter {
    return this.fastPathEmitter;
  }

  /**
   * Appends one or more events to an aggregate stream with Optimistic Concurrency Control (OCC).
   * Atomically commits both domain events and outbox records in a single local transaction.
   */
  public async append(
    aggregateType: string,
    aggregateId: string,
    expectedSequence: number,
    events: Omit<DomainEvent, 'global_sequence' | 'aggregate_sequence'>[]
  ): Promise<DomainEvent[]> {
    if (events.length === 0) return [];

    return await this.writeGateway.executeWrite(async () => {
      // 1. Check current stream sequence
      const seqStmt = this.db.prepare(
        'SELECT MAX(aggregate_sequence) as current_seq FROM domain_events WHERE aggregate_type = ? AND aggregate_id = ?'
      );
      const row: any = seqStmt.get(aggregateType, aggregateId);
      const currentSeq = row?.current_seq ?? 0;

      if (currentSeq !== expectedSequence) {
        throw new Error(
          `OCC_CONCURRENCY_CONFLICT: Aggregate [${aggregateType}:${aggregateId}] expected sequence ${expectedSequence}, but found current sequence ${currentSeq}.`
        );
      }

      const committedEvents: DomainEvent[] = [];
      let nextSeq = currentSeq;

      // 2. Execute atomic multi-statement transaction
      this.db.exec('BEGIN TRANSACTION;');
      try {
        const insertEventStmt = this.db.prepare(`
          INSERT INTO domain_events (
            event_id, aggregate_type, aggregate_id, aggregate_sequence,
            event_name, schema_version, causation_id, correlation_id,
            actor_id, occurred_at, payload_json, payload_ref
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        const insertOutboxStmt = this.db.prepare(`
          INSERT INTO outbox (event_id, destination, payload_json, status, created_at)
          VALUES (?, 'websocket', ?, 'PENDING', ?)
        `);

        const now = Date.now();

        for (const evt of events) {
          nextSeq++;
          const occurredAt = evt.occurred_at || new Date().toISOString();
          const payloadJson = JSON.stringify(evt.payload ?? {});

          insertEventStmt.run(
            evt.event_id,
            aggregateType,
            aggregateId,
            nextSeq,
            evt.event_name,
            evt.schema_version ?? 1,
            evt.causation_id ?? null,
            evt.correlation_id,
            evt.actor_id,
            occurredAt,
            payloadJson,
            evt.payload_ref ?? null
          );

          const committed: DomainEvent = {
            ...evt,
            aggregate_type: aggregateType,
            aggregate_id: aggregateId,
            aggregate_sequence: nextSeq,
            occurred_at: occurredAt,
            schema_version: evt.schema_version ?? 1
          };

          // Atomic outbox insertion in the same transaction
          insertOutboxStmt.run(
            evt.event_id,
            JSON.stringify(committed),
            now
          );

          committedEvents.push(committed);
        }

        this.db.exec('COMMIT;');
      } catch (err) {
        this.db.exec('ROLLBACK;');
        throw err;
      }

      // 3. Fast-Path In-Memory Notification (<2ms latency optimization)
      for (const evt of committedEvents) {
        try {
          this.fastPathEmitter.emit('event:committed', evt);
        } catch {}
      }

      return committedEvents;
    });
  }

  public async readStream(
    aggregateType: string,
    aggregateId: string,
    fromSequence: number = 1,
    limit: number = 1000
  ): Promise<DomainEvent[]> {
    const stmt = this.db.prepare(`
      SELECT global_sequence, event_id, aggregate_type, aggregate_id, aggregate_sequence,
             event_name, schema_version, causation_id, correlation_id, actor_id,
             occurred_at, payload_json, payload_ref
      FROM domain_events
      WHERE aggregate_type = ? AND aggregate_id = ? AND aggregate_sequence >= ?
      ORDER BY aggregate_sequence ASC
      LIMIT ?
    `);

    const rows: any[] = stmt.all(aggregateType, aggregateId, fromSequence, limit);
    return rows.map(r => ({
      global_sequence: r.global_sequence,
      event_id: r.event_id,
      aggregate_type: r.aggregate_type,
      aggregate_id: r.aggregate_id,
      aggregate_sequence: r.aggregate_sequence,
      event_name: r.event_name,
      schema_version: r.schema_version,
      causation_id: r.causation_id,
      correlation_id: r.correlation_id,
      actor_id: r.actor_id,
      occurred_at: r.occurred_at,
      payload: JSON.parse(r.payload_json),
      payload_ref: r.payload_ref
    }));
  }

  public async readCategory(
    aggregateType: string,
    fromGlobalSequence: number = 1,
    limit: number = 1000
  ): Promise<DomainEvent[]> {
    const stmt = this.db.prepare(`
      SELECT global_sequence, event_id, aggregate_type, aggregate_id, aggregate_sequence,
             event_name, schema_version, causation_id, correlation_id, actor_id,
             occurred_at, payload_json, payload_ref
      FROM domain_events
      WHERE aggregate_type = ? AND global_sequence >= ?
      ORDER BY global_sequence ASC
      LIMIT ?
    `);

    const rows: any[] = stmt.all(aggregateType, fromGlobalSequence, limit);
    return rows.map(r => ({
      global_sequence: r.global_sequence,
      event_id: r.event_id,
      aggregate_type: r.aggregate_type,
      aggregate_id: r.aggregate_id,
      aggregate_sequence: r.aggregate_sequence,
      event_name: r.event_name,
      schema_version: r.schema_version,
      causation_id: r.causation_id,
      correlation_id: r.correlation_id,
      actor_id: r.actor_id,
      occurred_at: r.occurred_at,
      payload: JSON.parse(r.payload_json),
      payload_ref: r.payload_ref
    }));
  }

  public async saveSnapshot<T>(snapshot: AggregateSnapshot<T>): Promise<void> {
    await this.writeGateway.executeWrite(() => {
      const stmt = this.db.prepare(`
        INSERT OR REPLACE INTO aggregate_snapshots (
          aggregate_type, aggregate_id, last_sequence,
          schema_version, reducer_version, state_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      stmt.run(
        snapshot.aggregate_type,
        snapshot.aggregate_id,
        snapshot.last_sequence,
        snapshot.schema_version,
        snapshot.reducer_version,
        JSON.stringify(snapshot.state),
        snapshot.created_at || Date.now()
      );
    });
  }

  public async getLatestSnapshot<T>(
    aggregateType: string,
    aggregateId: string
  ): Promise<AggregateSnapshot<T> | null> {
    const stmt = this.db.prepare(`
      SELECT aggregate_type, aggregate_id, last_sequence,
             schema_version, reducer_version, state_json, created_at
      FROM aggregate_snapshots
      WHERE aggregate_type = ? AND aggregate_id = ?
    `);

    const row: any = stmt.get(aggregateType, aggregateId);
    if (!row) return null;

    return {
      aggregate_type: row.aggregate_type,
      aggregate_id: row.aggregate_id,
      last_sequence: row.last_sequence,
      schema_version: row.schema_version,
      reducer_version: row.reducer_version,
      state: JSON.parse(row.state_json),
      created_at: row.created_at
    };
  }
}
