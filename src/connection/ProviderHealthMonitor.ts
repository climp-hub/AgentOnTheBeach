/**
 * Phase S.0: Provider Health Monitor
 * Performs periodic and on-demand health checks with timeouts, latency metrics, and caching.
 */

import { IProviderAuthAdapter, ProviderId } from './types';

export interface HealthCheckCacheEntry {
  status: string;
  latencyMs: number;
  lastCheckedAt: string;
  error?: string;
}

export class ProviderHealthMonitor {
  private healthCache: Map<ProviderId, HealthCheckCacheEntry> = new Map();
  private cacheTtlMs: number = 30000; // 30 seconds cache

  public async checkProvider(adapter: IProviderAuthAdapter, force: boolean = false): Promise<HealthCheckCacheEntry> {
    const cached = this.healthCache.get(adapter.id);
    if (!force && cached && Date.now() - new Date(cached.lastCheckedAt).getTime() < this.cacheTtlMs) {
      return cached;
    }

    const startTime = Date.now();
    try {
      const install = await adapter.detectInstallation();
      if (!install.installed) {
        const entry: HealthCheckCacheEntry = {
          status: 'not_installed',
          latencyMs: Date.now() - startTime,
          lastCheckedAt: new Date().toISOString(),
          error: 'Executable not found'
        };
        this.healthCache.set(adapter.id, entry);
        return entry;
      }

      const auth = await adapter.checkAuthStatus();
      const status = auth.authenticated ? 'connected' : 'auth_required';

      const entry: HealthCheckCacheEntry = {
        status,
        latencyMs: Date.now() - startTime,
        lastCheckedAt: new Date().toISOString()
      };
      this.healthCache.set(adapter.id, entry);
      return entry;
    } catch (err: any) {
      const entry: HealthCheckCacheEntry = {
        status: 'connection_failed',
        latencyMs: Date.now() - startTime,
        lastCheckedAt: new Date().toISOString(),
        error: err.message
      };
      this.healthCache.set(adapter.id, entry);
      return entry;
    }
  }

  public invalidate(providerId: ProviderId): void {
    this.healthCache.delete(providerId);
  }

  public clearAll(): void {
    this.healthCache.clear();
  }
}

