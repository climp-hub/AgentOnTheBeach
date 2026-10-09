import fs from 'fs';
import path from 'path';
import { Task } from './types';
import { PersistenceConfig } from './PersistenceConfig';

export interface PersistedTaskState {
  version: string;
  tasks: Task[];
  updatedAt: string;
}

export class TaskPersistence {
  private static customFilePath: string | null = null;

  public static getFilePath(): string {
    return this.customFilePath || PersistenceConfig.getFilePath('tasks.json');
  }

  public static setFilePath(customPath: string | null): void {
    this.customFilePath = customPath;
  }

  public static load(): PersistedTaskState {
    const filePath = this.getFilePath();
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.tasks)) {
          return {
            version: parsed.version || '1.0.0',
            tasks: parsed.tasks,
            updatedAt: parsed.updatedAt || new Date().toISOString()
          };
        }
      }
    } catch (err) {
      console.error('[TaskPersistence] Failed to read tasks.json:', err);
    }

    return {
      version: '1.0.0',
      tasks: [],
      updatedAt: new Date().toISOString()
    };
  }

  public static save(state: PersistedTaskState): void {
    const filePath = this.getFilePath();
    try {
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      state.updatedAt = new Date().toISOString();
      fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf-8');
    } catch (err) {
      console.error('[TaskPersistence] Failed to write tasks.json:', err);
    }
  }
}
