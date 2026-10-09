import fs from 'fs';
import path from 'path';
import { Task } from './types';

export interface PersistedTaskState {
  version: string;
  tasks: Task[];
  updatedAt: string;
}

export class TaskPersistence {
  private static filePath = path.resolve(process.cwd(), 'data', 'tasks.json');

  public static load(): PersistedTaskState {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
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
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      state.updatedAt = new Date().toISOString();
      fs.writeFileSync(this.filePath, JSON.stringify(state, null, 2), 'utf-8');
    } catch (err) {
      console.error('[TaskPersistence] Failed to write tasks.json:', err);
    }
  }

  public static getFilePath(): string {
    return this.filePath;
  }
}
