import { DatabaseSync } from 'node:sqlite';
import { TransportReceipt, IDeliveryReceiptBuffer } from './types';
import { SqliteWriteGateway } from './SqliteWriteGateway';

export class DeliveryReceiptBuffer implements IDeliveryReceiptBuffer {
  constructor(
    private db: DatabaseSync,
    private writeGateway: SqliteWriteGateway
  ) {}

  public async recordDispatch(receipt: Omit<TransportReceipt, 'dispatched_at' | 'status'>): Promise<TransportReceipt> {
    const dispatchedAt = Date.now();
    const fullReceipt: TransportReceipt = {
      ...receipt,
      status: 'PENDING',
      dispatched_at: dispatchedAt
    };

    await this.writeGateway.executeWrite(() => {
      const stmt = this.db.prepare(`
        INSERT OR REPLACE INTO transport_receipts (
          receipt_id, sequence, client_id, event_id, status, fencing_token, dispatched_at, acknowledged_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      stmt.run(
        fullReceipt.receipt_id,
        fullReceipt.sequence,
        fullReceipt.client_id,
        fullReceipt.event_id,
        fullReceipt.status,
        fullReceipt.fencing_token,
        fullReceipt.dispatched_at,
        null
      );
    });

    return fullReceipt;
  }

  public async acknowledge(clientId: string, sequence: number): Promise<boolean> {
    return await this.writeGateway.executeWrite(() => {
      const stmt = this.db.prepare(`
        UPDATE transport_receipts
        SET status = 'ACKED', acknowledged_at = ?
        WHERE client_id = ? AND sequence = ? AND status = 'PENDING'
      `);
      const info = stmt.run(Date.now(), clientId, sequence);
      return Number(info.changes) > 0;
    });
  }

  public async pruneAcknowledged(olderThanMs: number = 3600000): Promise<number> {
    const threshold = Date.now() - olderThanMs;
    return await this.writeGateway.executeWrite(() => {
      const stmt = this.db.prepare(`
        DELETE FROM transport_receipts
        WHERE status = 'ACKED' AND acknowledged_at IS NOT NULL AND acknowledged_at <= ?
      `);
      const info = stmt.run(threshold);
      return Number(info.changes);
    });
  }

  public async getPendingReceipts(clientId: string): Promise<TransportReceipt[]> {
    const stmt = this.db.prepare(`
      SELECT receipt_id, sequence, client_id, event_id, status, fencing_token, dispatched_at, acknowledged_at
      FROM transport_receipts
      WHERE client_id = ? AND status = 'PENDING'
      ORDER BY sequence ASC
    `);
    const rows: any[] = stmt.all(clientId);
    return rows.map(r => ({
      receipt_id: r.receipt_id,
      sequence: r.sequence,
      client_id: r.client_id,
      event_id: r.event_id,
      status: r.status,
      fencing_token: r.fencing_token,
      dispatched_at: r.dispatched_at,
      acknowledged_at: r.acknowledged_at
    }));
  }
}
