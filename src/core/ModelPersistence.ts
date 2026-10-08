import fs from 'fs';
import path from 'path';
import { ProviderType } from './models';

export interface PersistedAgentModel {
  agentId: string;
  provider: ProviderType;
  model: string;
  updatedAt: string;
}

export class ModelPersistence {
  private static filePath = path.resolve(process.cwd(), 'data', 'agent_models.json');

  static getAll(): Record<string, PersistedAgentModel> {
    try {
      if (!fs.existsSync(this.filePath)) {
        return {};
      }
      const data = fs.readFileSync(this.filePath, 'utf-8');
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
    try {
      const dir = path.dirname(this.filePath);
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
      fs.writeFileSync(this.filePath, JSON.stringify(all, null, 2), 'utf-8');
    } catch (err) {
      console.error(`Failed to persist model for agent ${agentId}:`, err);
    }
  }
}
