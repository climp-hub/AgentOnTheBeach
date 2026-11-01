import fs from 'fs';
import path from 'path';
import { ConversationSession } from './types';
import { PersistenceConfig } from './PersistenceConfig';

export interface PersistedConversationState {
  version: string;
  sessions: ConversationSession[];
  updatedAt: string;
}

export class ConversationPersistence {
  private static customFilePath: string | null = null;

  public static getFilePath(): string {
    return this.customFilePath || PersistenceConfig.getFilePath('conversations.json');
  }

  public static setFilePath(customPath: string | null): void {
    this.customFilePath = customPath;
  }

  public static load(): PersistedConversationState {
    const filePath = this.getFilePath();
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.sessions)) {
          return {
            version: parsed.version || '1.0.0',
            sessions: parsed.sessions,
            updatedAt: parsed.updatedAt || new Date().toISOString()
          };
        }
      }
    } catch (err) {
      console.error('[ConversationPersistence] Failed to read conversations.json:', err);
    }

    const defaultState: PersistedConversationState = {
      version: '1.0.0',
      sessions: [],
      updatedAt: new Date().toISOString()
    };
    this.save(defaultState);
    return defaultState;
  }

  public static save(state: PersistedConversationState): void {
    const filePath = this.getFilePath();
    try {
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      state.updatedAt = new Date().toISOString();
      fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf-8');
    } catch (err) {
      console.error('[ConversationPersistence] Failed to write conversations.json:', err);
    }
  }
}

