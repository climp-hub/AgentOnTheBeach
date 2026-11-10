import { DatabaseSync } from 'node:sqlite';
import { OutboxRecord, IOutboxRepository } from './types';
import { SqliteWriteGateway } from './SqliteWriteGateway';

export class TransactionalOutboxRelay implements IOutboxRepository {
  private pollIntervalHandle: NodeJS.Timeout | null = null;
  private isPolling: boolean = false;

  constructor(
    private db: DatabaseSync,
    private writeGateway: SqliteWriteGateway,
    private dispatchCallback?: (record: OutboxRecord) => Promise<boolean>
  ) {}

  public start(intervalMs: number = 100): void {
    if (this.pollIntervalHandle) return;
    this.pollIntervalHandle = setInterval(() => this.pollAndDispatch(), intervalMs);
  }

  public stop(): void {
    if (this.pollIntervalHandle) {
      clearInterval(this.pollIntervalHandle);
      this.pollIntervalHandle = null;
    }
  }

  public async fetchPending(limit: number = 50): Promise<OutboxRecord[]> {
    const stmt = this.db.prepare(`
      SELECT outbox_id, event_id, destination, payload_json, status, retry_count, last_error, created_at, published_at
      FROM outbox
      WHERE status = 'PENDING'
      ORDER BY outbox_id ASC
      LIMIT ?
    `);

    const rows: any[] = stmt.all(limit);
    return rows.map(r => ({
      outbox_id: r.outbox_id,
      event_id: r.event_id,
      destination: r.destination,
      payload: JSON.parse(r.payload_json),
      status: r.status,
      retry_count: r.retry_count,
      last_error: r.last_error,
      created_at: r.created_at,
      published_at: r.published_at
    }));
  }

  public async markPublished(outboxId: number): Promise<void> {
    await this.writeGateway.executeWrite(() => {
      const stmt = this.db.prepare(`
        UPDATE outbox
        SET status = 'PUBLISHED', published_at = ?
        WHERE outbox_id = ?
      `);
      stmt.run(Date.now(), outboxId);
    });
  }

  public async recordFailure(outboxId: number, error: string): Promise<void> {
    await this.writeGateway.executeWrite(() => {
      const stmt = this.db.prepare(`
        UPDATE outbox
        SET retry_count = retry_count + 1,
            last_error = ?,
            status = CASE WHEN retry_count >= 5 THEN 'FAILED' ELSE 'PENDING' END
        WHERE outbox_id = ?
      `);
      stmt.run(error, outboxId);
    });
  }

  public async pollAndDispatch(): Promise<{ dispatched: number; failed: number }> {
    if (this.isPolling) return { dispatched: 0, failed: 0 };
    this.isPolling = true;

    let dispatched = 0;
    let failed = 0;

    try {
      const pending = await this.fetchPending(50);
      for (const item of pending) {
        if (!this.dispatchCallback) {
          // No callback registered; mark published directly in tests/offline mode
          await this.markPublished(item.outbox_id);
          dispatched++;
          continue;
        }

        try {
          const success = await this.dispatchCallback(item);
          if (success) {
            await this.markPublished(item.outbox_id);
            dispatched++;
          } else {
            await this.recordFailure(item.outbox_id, 'Dispatch callback returned false');
            failed++;
          }
        } catch (err: any) {
          await this.recordFailure(item.outbox_id, err.message || 'Dispatch error');
          failed++;
        }
      }
    } finally {
      this.isPolling = false;
    }

    return { dispatched, failed };
  }
}
