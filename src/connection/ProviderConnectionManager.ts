/**
 * Phase S.0: Provider Connection Manager
 * Central orchestrator for AI runtime connection, authentication, model discovery,
 * health monitoring, and connection validation across Antigravity, Claude Code, and OpenCode.
 */

import fs from 'fs';
import {
  IProviderAuthAdapter,
  ProviderId,
  ProviderAccountInfo,
  ProviderValidationResult,
  InitiateAuthOptions,
  InitiateAuthResult,
  AuthTerminalAction,
  AuthTerminalSessionInfo,
  AuthTerminalStartResult
} from './types';
import { GoogleAntigravityAdapter } from './adapters/GoogleAntigravityAdapter';
import { ClaudeCodeAdapter } from './adapters/ClaudeCodeAdapter';
import { OpenCodeAdapter } from './adapters/OpenCodeAdapter';
import { ProviderHealthMonitor } from './ProviderHealthMonitor';
import { CredentialVault } from './CredentialVault';
import { PersistenceConfig } from '../core/PersistenceConfig';
import { AuthTerminalService } from './AuthTerminalService';

interface StoredConnectionMetadata {
  providerId: ProviderId;
  lastValidatedAt?: string;
  lastValidationResult?: ProviderValidationResult;
  customSettings?: Record<string, any>;
}

export class ProviderConnectionManager {
  private static instance: ProviderConnectionManager;
  private adapters: Map<ProviderId, IProviderAuthAdapter> = new Map();
  private healthMonitor: ProviderHealthMonitor;
  private metadataCache: Map<ProviderId, StoredConnectionMetadata> = new Map();

  private constructor() {
    this.healthMonitor = new ProviderHealthMonitor();
    this.registerAdapter(new GoogleAntigravityAdapter());
    this.registerAdapter(new ClaudeCodeAdapter());
    this.registerAdapter(new OpenCodeAdapter());
    this.loadMetadata();
  }

  public static getInstance(): ProviderConnectionManager {
    if (!ProviderConnectionManager.instance) {
      ProviderConnectionManager.instance = new ProviderConnectionManager();
    }
    return ProviderConnectionManager.instance;
  }

  public registerAdapter(adapter: IProviderAuthAdapter): void {
    this.adapters.set(adapter.id, adapter);
  }

  public getAdapter(id: ProviderId): IProviderAuthAdapter | undefined {
    return this.adapters.get(id);
  }

  public getAllAdapters(): IProviderAuthAdapter[] {
    return Array.from(this.adapters.values());
  }

  private getStoragePath(): string {
    return PersistenceConfig.getFilePath('provider_connections.json');
  }

  private loadMetadata(): void {
    const filePath = this.getStoragePath();
    if (fs.existsSync(filePath)) {
      try {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const data = JSON.parse(raw);
        if (Array.isArray(data)) {
          for (const item of data) {
            if (item.providerId) {
              this.metadataCache.set(item.providerId, item);
            }
          }
        }
      } catch {}
    }
  }

  private saveMetadata(): void {
    const filePath = this.getStoragePath();
    const dir = PersistenceConfig.getDataDir();
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    const array = Array.from(this.metadataCache.values());
    fs.writeFileSync(filePath, JSON.stringify(array, null, 2), 'utf-8');
  }

  public async getAllProviderAccounts(): Promise<ProviderAccountInfo[]> {
    const list: ProviderAccountInfo[] = [];
    for (const adapter of this.adapters.values()) {
      const info = await adapter.getAccountInfo();
      const meta = this.metadataCache.get(adapter.id);
      if (meta?.lastValidationResult) {
        info.lastValidationResult = meta.lastValidationResult;
      }
      list.push(info);
    }
    return list;
  }

  public async getProviderAccount(id: ProviderId): Promise<ProviderAccountInfo> {
    const adapter = this.adapters.get(id);
    if (!adapter) {
      throw new Error(`ProviderConnectionManager: Unknown providerId '${id}'`);
    }

    const info = await adapter.getAccountInfo();
    const meta = this.metadataCache.get(id);
    if (meta?.lastValidationResult) {
      info.lastValidationResult = meta.lastValidationResult;
    }
    return info;
  }

  public async connectProvider(id: ProviderId, options?: InitiateAuthOptions): Promise<InitiateAuthResult> {
    const adapter = this.adapters.get(id);
    if (!adapter) {
      throw new Error(`ProviderConnectionManager: Unknown providerId '${id}'`);
    }

    const res = await adapter.initiateAuth(options);
    this.healthMonitor.invalidate(id);
    return res;
  }

  public async validateProvider(
    id: ProviderId,
    options?: { live?: boolean; timeoutMs?: number; model?: string }
  ): Promise<ProviderValidationResult> {
    const adapter = this.adapters.get(id);
    if (!adapter) {
      throw new Error(`ProviderConnectionManager: Unknown providerId '${id}'`);
    }

    const result = await adapter.validateConnection(options);

    // Persist validation result
    const existing = this.metadataCache.get(id) || { providerId: id };
    existing.lastValidatedAt = result.timestamp;
    existing.lastValidationResult = result;
    this.metadataCache.set(id, existing);
    this.saveMetadata();

    this.healthMonitor.invalidate(id);
    return result;
  }

  public async disconnectProvider(
    id: ProviderId,
    options?: { confirmRevoke?: boolean }
  ): Promise<{ success: boolean; message: string }> {
    const adapter = this.adapters.get(id);
    if (!adapter) {
      throw new Error(`ProviderConnectionManager: Unknown providerId '${id}'`);
    }

    const res = await adapter.disconnect(options);

    // Clear validation record
    const existing = this.metadataCache.get(id);
    if (existing) {
      delete existing.lastValidatedAt;
      delete existing.lastValidationResult;
      this.metadataCache.set(id, existing);
      this.saveMetadata();
    }

    this.healthMonitor.invalidate(id);
    return res;
  }

  public async startTerminalSession(
    id: ProviderId,
    action: AuthTerminalAction = 'login'
  ): Promise<AuthTerminalStartResult> {
    const adapter = this.adapters.get(id);
    if (!adapter) {
      throw new Error(`ProviderConnectionManager: Unknown providerId '${id}'`);
    }
    const terminalService = AuthTerminalService.getInstance();
    const result = await terminalService.startSession(id, action);
    this.healthMonitor.invalidate(id);
    return result;
  }

  public sendTerminalInput(sessionId: string, input: string): boolean {
    return AuthTerminalService.getInstance().sendInput(sessionId, input);
  }

  public getTerminalSession(sessionId: string): AuthTerminalSessionInfo | null {
    return AuthTerminalService.getInstance().getSession(sessionId);
  }

  public getTerminalOutput(sessionId: string): string {
    return AuthTerminalService.getInstance().getOutput(sessionId);
  }

  public killTerminalSession(sessionId: string): boolean {
    const killed = AuthTerminalService.getInstance().killSession(sessionId);
    this.adapters.forEach(a => this.healthMonitor.invalidate(a.id));
    return killed;
  }

  public clearCaches(): void {
    this.healthMonitor.clearAll();
  }
}

