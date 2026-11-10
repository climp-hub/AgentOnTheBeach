import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import { EVENTS_DB_SCHEMA, RECEIPTS_DB_SCHEMA, GOVERNANCE_DB_SCHEMA } from './schema';

export interface StorageOptions {
  baseDir?: string;
  readOnlyGovernance?: boolean;
}

export class StorageManager {
  private eventsDb: DatabaseSync | null = null;
  private receiptsDb: DatabaseSync | null = null;
  private governanceDb: DatabaseSync | null = null;
  private baseDir: string;
  private isReadOnlyGovernance: boolean;

  constructor(options?: StorageOptions) {
    const dataDir = process.env.AGENT_DATA_DIR || path.resolve(process.cwd(), 'data');
    this.baseDir = options?.baseDir || path.join(dataDir, 'events');
    this.isReadOnlyGovernance = options?.readOnlyGovernance ?? false;

    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true, mode: 0o700 });
    }
  }

  public getEventsDbPath(): string {
    return path.join(this.baseDir, 'events.db');
  }

  public getReceiptsDbPath(): string {
    return path.join(this.baseDir, 'receipts.db');
  }

  public getGovernanceDbPath(): string {
    return path.join(this.baseDir, 'governance.db');
  }

  public getEventsDb(): DatabaseSync {
    if (!this.eventsDb) {
      const dbPath = this.getEventsDbPath();
      this.eventsDb = new DatabaseSync(dbPath);
      this.eventsDb.exec(EVENTS_DB_SCHEMA);
    }
    return this.eventsDb;
  }

  public getReceiptsDb(): DatabaseSync {
    if (!this.receiptsDb) {
      const dbPath = this.getReceiptsDbPath();
      this.receiptsDb = new DatabaseSync(dbPath);
      this.receiptsDb.exec(RECEIPTS_DB_SCHEMA);
    }
    return this.receiptsDb;
  }

  public getGovernanceDb(): DatabaseSync {
    if (!this.governanceDb) {
      const dbPath = this.getGovernanceDbPath();
      this.governanceDb = new DatabaseSync(dbPath);
      this.governanceDb.exec(GOVERNANCE_DB_SCHEMA);
    }
    return this.governanceDb;
  }

  public closeAll(): void {
    if (this.eventsDb) {
      this.eventsDb.close();
      this.eventsDb = null;
    }
    if (this.receiptsDb) {
      this.receiptsDb.close();
      this.receiptsDb = null;
    }
    if (this.governanceDb) {
      this.governanceDb.close();
      this.governanceDb = null;
    }
  }
}
