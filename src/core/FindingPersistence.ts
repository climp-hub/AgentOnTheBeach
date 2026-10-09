import fs from 'fs';
import path from 'path';
import { SecurityFinding } from './types';

export interface PersistedFindingState {
  version: string;
  findings: SecurityFinding[];
  updatedAt: string;
}

export class FindingPersistence {
  private static filePath = path.resolve(process.cwd(), 'data', 'findings.json');

  public static load(): PersistedFindingState {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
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
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      state.updatedAt = new Date().toISOString();
      fs.writeFileSync(this.filePath, JSON.stringify(state, null, 2), 'utf-8');
    } catch (err) {
      console.error('[FindingPersistence] Failed to write findings.json:', err);
    }
  }

  public static getFilePath(): string {
    return this.filePath;
  }
}
