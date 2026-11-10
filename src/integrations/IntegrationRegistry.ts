import fs from 'fs';
import {
  IIntegrationAdapter,
  IntegrationId,
  IntegrationHealthResult,
  DiscoveredModel,
  IntegrationConfig
} from './types';
import { OpenCodeAdapter } from './OpenCodeAdapter';
import { ClaudeCodeAdapter } from './ClaudeCodeAdapter';
import { OmniRouterGatewayAdapter } from './OmniRouterGatewayAdapter';
import { HermesACPAdapter } from './HermesACPAdapter';
import { CredentialStore } from './CredentialStore';
import { PersistenceConfig } from '../core/PersistenceConfig';

export class IntegrationRegistry {
  private static instance: IntegrationRegistry;
  private adapters: Map<IntegrationId, IIntegrationAdapter> = new Map();
  private configs: Map<IntegrationId, IntegrationConfig> = new Map();

  private constructor() {
    this.registerAdapter(new OpenCodeAdapter());
    this.registerAdapter(new ClaudeCodeAdapter());
    this.registerAdapter(new OmniRouterGatewayAdapter());
    this.registerAdapter(new HermesACPAdapter());
    this.loadConfigs();
  }

  public static getInstance(): IntegrationRegistry {
    if (!IntegrationRegistry.instance) {
      IntegrationRegistry.instance = new IntegrationRegistry();
    }
    return IntegrationRegistry.instance;
  }

  public registerAdapter(adapter: IIntegrationAdapter): void {
    this.adapters.set(adapter.id, adapter);
  }

  public getAdapter(id: IntegrationId): IIntegrationAdapter | undefined {
    return this.adapters.get(id);
  }

  public getAllAdapters(): IIntegrationAdapter[] {
    return Array.from(this.adapters.values());
  }

  private getConfigPath(): string {
    return PersistenceConfig.getFilePath('integration_settings.json');
  }

  public loadConfigs(): void {
    const filePath = this.getConfigPath();
    if (fs.existsSync(filePath)) {
      try {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          for (const key of Object.keys(parsed)) {
            this.configs.set(key as IntegrationId, parsed[key]);
          }
        }
      } catch {}
    }
  }

  public saveConfigs(): void {
    const filePath = this.getConfigPath();
    const dir = PersistenceConfig.getDataDir();
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    const obj: Record<string, IntegrationConfig> = {};
    for (const [key, val] of this.configs.entries()) {
      obj[key] = val;
    }
    fs.writeFileSync(filePath, JSON.stringify(obj, null, 2), 'utf-8');
  }

  public getConfig(id: IntegrationId): IntegrationConfig {
    const existing = this.configs.get(id);
    if (existing) {
      existing.hasCredentials = CredentialStore.hasCredential(id);
      existing.maskedApiKey = CredentialStore.getMaskedCredential(id);
      return existing;
    }

    const def: IntegrationConfig = {
      id,
      enabled: true,
      authType: id === 'omnirouter_gateway' ? 'local_daemon' : (id === 'claude_code' ? 'oauth_cli' : 'local_daemon'),
      hasCredentials: CredentialStore.hasCredential(id),
      maskedApiKey: CredentialStore.getMaskedCredential(id)
    };
    this.configs.set(id, def);
    return def;
  }

  public updateConfig(id: IntegrationId, patch: Partial<IntegrationConfig> & { apiKey?: string }): IntegrationConfig {
    const current = this.getConfig(id);
    if (patch.enabled !== undefined) current.enabled = patch.enabled;
    if (patch.endpoint !== undefined) {
      current.endpoint = patch.endpoint;
      const adapter = this.adapters.get(id);
      if (adapter && adapter instanceof OmniRouterGatewayAdapter) {
        adapter.setEndpoint(patch.endpoint);
      }
    }
    if (patch.authType !== undefined) current.authType = patch.authType;
    if (patch.customSettings !== undefined) current.customSettings = patch.customSettings;

    if (patch.apiKey !== undefined) {
      CredentialStore.setCredential(id, patch.apiKey);
    }

    current.hasCredentials = CredentialStore.hasCredential(id);
    current.maskedApiKey = CredentialStore.getMaskedCredential(id);
    this.saveConfigs();
    return current;
  }

  public async getHealthReport(): Promise<Array<{ id: IntegrationId; displayName: string; health: IntegrationHealthResult; config: IntegrationConfig }>> {
    const results = [];
    for (const [id, adapter] of this.adapters.entries()) {
      const health = await adapter.checkHealth();
      const config = this.getConfig(id);
      results.push({
        id,
        displayName: adapter.displayName,
        health,
        config
      });
    }
    return results;
  }

  public async getAllDiscoveredModels(): Promise<DiscoveredModel[]> {
    const allModels: DiscoveredModel[] = [];
    for (const adapter of this.adapters.values()) {
      try {
        const models = await adapter.discoverModels();
        allModels.push(...models);
      } catch {}
    }
    return allModels;
  }

  public async disconnectIntegration(id: IntegrationId): Promise<void> {
    CredentialStore.deleteCredential(id);
    const config = this.getConfig(id);
    config.enabled = false;
    config.hasCredentials = false;
    config.maskedApiKey = '';
    this.saveConfigs();

    const adapter = this.adapters.get(id);
    if (adapter && adapter.disconnect) {
      await adapter.disconnect();
    }
  }
}

