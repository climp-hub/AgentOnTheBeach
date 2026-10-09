import fs from 'fs';
import path from 'path';
import { ToolExecutionRecord } from './types';
import { PersistenceConfig } from './PersistenceConfig';

export interface PersistedToolState {
  version: string;
  executions: ToolExecutionRecord[];
  updatedAt: string;
}

export class ToolExecutionPersistence {
  private static customFilePath: string | null = null;

  public static getFilePath(): string {
    return this.customFilePath || PersistenceConfig.getFilePath('tool_executions.json');
  }

  public static setFilePath(customPath: string | null): void {
    this.customFilePath = customPath;
  }

  public static load(): PersistedToolState {
    const filePath = this.getFilePath();
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.executions)) {
          return {
            version: parsed.version || '1.0.0',
            executions: parsed.executions,
            updatedAt: parsed.updatedAt || new Date().toISOString()
          };
        }
      }
    } catch (err) {
      console.error('[ToolExecutionPersistence] Failed to read tool_executions.json:', err);
    }

    return {
      version: '1.0.0',
      executions: [],
      updatedAt: new Date().toISOString()
    };
  }

  public static save(state: PersistedToolState): void {
    const filePath = this.getFilePath();
    try {
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      state.updatedAt = new Date().toISOString();
      fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf-8');
    } catch (err) {
      console.error('[ToolExecutionPersistence] Failed to write tool_executions.json:', err);
    }
  }
}
