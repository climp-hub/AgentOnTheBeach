import fs from 'fs';
import path from 'path';
import { ProviderType } from './models';
import { PersistenceConfig } from './PersistenceConfig';

export interface PersistedAgentModel {
  agentId: string;
  provider: ProviderType;
  model: string;
  updatedAt: string;
}

export class ModelPersistence {
  private static customFilePath: string | null = null;

  public static getFilePath(): string {
    return this.customFilePath || PersistenceConfig.getFilePath('agent_models.json');
  }

  public static setFilePath(customPath: string | null): void {
    this.customFilePath = customPath;
  }

  static getAll(): Record<string, PersistedAgentModel> {
    const filePath = this.getFilePath();
    try {
      if (!fs.existsSync(filePath)) {
        return {};
      }
      const data = fs.readFileSync(filePath, 'utf-8');
      return JSON.parse(data);
    } catch (e) {
      return {};
    }
  }

  static loadAll(): Record<string, PersistedAgentModel> {
    return this.getAll();
  }

  static get(agentId: string): PersistedAgentModel | undefined {
    const all = this.getAll();
    return all[agentId];
  }

  static save(agentId: string, provider: ProviderType, model: string): void {
    const filePath = this.getFilePath();
    try {
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const all = this.getAll();
      all[agentId] = {
        agentId,
        provider,
        model,
        updatedAt: new Date().toISOString()
      };
      fs.writeFileSync(filePath, JSON.stringify(all, null, 2), 'utf-8');
    } catch (err) {
      console.error(`Failed to persist model for agent ${agentId}:`, err);
    }
  }
}
