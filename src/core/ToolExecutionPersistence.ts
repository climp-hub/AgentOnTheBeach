import fs from 'fs';
import path from 'path';
import { ToolExecutionRecord } from './types';

export interface PersistedToolState {
  version: string;
  executions: ToolExecutionRecord[];
  updatedAt: string;
}

export class ToolExecutionPersistence {
  private static filePath = path.resolve(process.cwd(), 'data', 'tool_executions.json');

  public static load(): PersistedToolState {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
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
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      state.updatedAt = new Date().toISOString();
      fs.writeFileSync(this.filePath, JSON.stringify(state, null, 2), 'utf-8');
    } catch (err) {
      console.error('[ToolExecutionPersistence] Failed to write tool_executions.json:', err);
    }
  }

  public static getFilePath(): string {
    return this.filePath;
  }
}
