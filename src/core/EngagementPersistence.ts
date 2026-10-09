import fs from 'fs';
import path from 'path';
import { SecurityEngagement } from './types';
import { PersistenceConfig } from './PersistenceConfig';

export interface PersistedEngagementState {
  version: string;
  engagements: SecurityEngagement[];
  updatedAt: string;
}

export class EngagementPersistence {
  private static customFilePath: string | null = null;

  public static getFilePath(): string {
    return this.customFilePath || PersistenceConfig.getFilePath('engagements.json');
  }

  public static setFilePath(customPath: string | null): void {
    this.customFilePath = customPath;
  }

  public static load(): PersistedEngagementState {
    const filePath = this.getFilePath();
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8');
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
    const filePath = this.getFilePath();
    try {
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      state.updatedAt = new Date().toISOString();
      fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf-8');
    } catch (err) {
      console.error('[EngagementPersistence] Failed to write engagements.json:', err);
    }
  }
}
