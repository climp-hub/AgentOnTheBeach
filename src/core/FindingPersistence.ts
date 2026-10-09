import fs from 'fs';
import path from 'path';
import { SecurityFinding } from './types';
import { PersistenceConfig } from './PersistenceConfig';

export interface PersistedFindingState {
  version: string;
  findings: SecurityFinding[];
  updatedAt: string;
}

export class FindingPersistence {
  private static customFilePath: string | null = null;

  public static getFilePath(): string {
    return this.customFilePath || PersistenceConfig.getFilePath('findings.json');
  }

  public static setFilePath(customPath: string | null): void {
    this.customFilePath = customPath;
  }

  public static load(): PersistedFindingState {
    const filePath = this.getFilePath();
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.findings)) {
          return {
            version: parsed.version || '1.0.0',
            findings: parsed.findings,
            updatedAt: parsed.updatedAt || new Date().toISOString()
          };
        }
      }
    } catch (err) {
      console.error('[FindingPersistence] Failed to read findings.json:', err);
    }

    return {
      version: '1.0.0',
      findings: [],
      updatedAt: new Date().toISOString()
    };
  }

  public static save(state: PersistedFindingState): void {
    const filePath = this.getFilePath();
    try {
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      state.updatedAt = new Date().toISOString();
      fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf-8');
    } catch (err) {
      console.error('[FindingPersistence] Failed to write findings.json:', err);
    }
  }
}
