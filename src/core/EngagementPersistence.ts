import fs from 'fs';
import path from 'path';
import { SecurityEngagement } from './types';

export interface PersistedEngagementState {
  version: string;
  engagements: SecurityEngagement[];
  updatedAt: string;
}

export class EngagementPersistence {
  private static filePath = path.resolve(process.cwd(), 'data', 'engagements.json');

  public static load(): PersistedEngagementState {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.engagements)) {
          return {
            version: parsed.version || '1.0.0',
            engagements: parsed.engagements,
            updatedAt: parsed.updatedAt || new Date().toISOString()
          };
        }
      }
    } catch (err) {
      console.error('[EngagementPersistence] Failed to read engagements.json:', err);
    }

    const defaultState: PersistedEngagementState = {
      version: '1.0.0',
      engagements: [],
      updatedAt: new Date().toISOString()
    };
    this.save(defaultState);
    return defaultState;
  }

  public static save(state: PersistedEngagementState): void {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      state.updatedAt = new Date().toISOString();
      fs.writeFileSync(this.filePath, JSON.stringify(state, null, 2), 'utf-8');
    } catch (err) {
      console.error('[EngagementPersistence] Failed to write engagements.json:', err);
    }
  }

  public static getFilePath(): string {
    return this.filePath;
  }
}
