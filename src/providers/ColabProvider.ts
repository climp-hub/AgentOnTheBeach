import { ILlmProvider, GenerateOptions, ProviderHealth } from './ILlmProvider';

export type ColabAvailabilityStatus = 'HEALTHY' | 'DEGRADED' | 'UNAVAILABLE' | 'RECOVERING';
export type ColabRuntimeType = 'PRIMARY_GPU' | 'BACKUP_TPU' | 'EXISTING_EXTERNAL_PROVIDER' | 'UNAVAILABLE';

export interface ColabRuntimeEndpointInfo {
  url: string;
  healthy: boolean;
  latencyMs?: number;
  message?: string;
  lastChecked?: string;
}

export interface ColabDualRuntimeStatus {
  activeRuntime: ColabRuntimeType;
  status: ColabAvailabilityStatus;
  primaryGpu: ColabRuntimeEndpointInfo;
  backupTpu: ColabRuntimeEndpointInfo;
}

export interface ColabProviderConfig {
  baseUrl?: string;
  backupUrl?: string;
  disableBackup?: boolean;
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
}

export class ColabProvider implements ILlmProvider {
  public name = 'colab';
  public model: string;
  private baseUrl: string;
  private backupUrl?: string;
  private apiKey: string;
  private timeoutMs: number;
  private availabilityStatus: ColabAvailabilityStatus = 'HEALTHY';
  private activeRuntime: ColabRuntimeType = 'PRIMARY_GPU';
  private consecutiveFailures = 0;
  private lastHealthCheckTime = 0;
  private cachedHealth?: ProviderHealth;
  private primaryEndpointInfo: ColabRuntimeEndpointInfo;
  private backupEndpointInfo: ColabRuntimeEndpointInfo;
  private fallbackHandler?: (info: {
    agentId?: string;
    originalModel: string;
    fallbackModel: string;
    reason: string;
  }) => void;

  constructor(
    config?: ColabProviderConfig,
    fallbackHandler?: (info: {
      agentId?: string;
      originalModel: string;
      fallbackModel: string;
      reason: string;
    }) => void
  ) {
    this.baseUrl = (config?.baseUrl || process.env.COLAB_INFERENCE_URL || 'http://127.0.0.1:18080/v1').replace(/\/$/, '');

    // Backup TPU URL is enabled unless disableBackup is true or a custom baseUrl was provided without backupUrl
    if (config?.disableBackup) {
      this.backupUrl = undefined;
    } else if (config?.baseUrl && !config?.backupUrl) {
      this.backupUrl = undefined;
    } else {
      this.backupUrl = (config?.backupUrl || process.env.COLAB_TPU_INFERENCE_URL || 'http://127.0.0.1:18081/v1').replace(/\/$/, '');
    }

    this.apiKey = config?.apiKey || process.env.COLAB_API_KEY || 'colab-secret-beach-key-2026';
    this.model = config?.model || process.env.COLAB_MODEL || 'qwen-coder';
    this.timeoutMs = config?.timeoutMs || 30000;
    this.fallbackHandler = fallbackHandler;

    this.primaryEndpointInfo = {
      url: this.baseUrl,
      healthy: true
    };
    this.backupEndpointInfo = {
      url: this.backupUrl || '',
      healthy: !!this.backupUrl
    };
  }

  public getStatus(): ColabAvailabilityStatus {
    return this.availabilityStatus;
  }

  public setStatus(status: ColabAvailabilityStatus): void {
    this.availabilityStatus = status;
  }

  public getActiveRuntime(): ColabRuntimeType {
    return this.activeRuntime;
  }

  public setActiveRuntime(runtime: ColabRuntimeType): void {
    this.activeRuntime = runtime;
  }

  public getDualRuntimeStatus(): ColabDualRuntimeStatus {
    return {
      activeRuntime: this.activeRuntime,
      status: this.availabilityStatus,
      primaryGpu: { ...this.primaryEndpointInfo },
      backupTpu: { ...this.backupEndpointInfo }
    };
  }

  public async probeEndpoint(
    url: string,
    timeoutMs = 4000
  ): Promise<{ healthy: boolean; latencyMs?: number; message?: string }> {
    const healthUrl = url.replace(/\/v1$/, '') + '/health';
    const startTime = Date.now();
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);

      const resp = await fetch(healthUrl, {
        headers: {
          Authorization: `Bearer ${this.apiKey}`
        },
        signal: controller.signal
      });

      clearTimeout(timeout);
      const latencyMs = Date.now() - startTime;

      if (resp.ok) {
        const data = (await resp.json().catch(() => ({}))) as any;
        if (data.status === 'ok') {
          return { healthy: true, latencyMs, message: 'ok' };
        }
      }
      return { healthy: false, latencyMs, message: `HTTP ${resp.status}` };
    } catch (err: any) {
      return { healthy: false, latencyMs: Date.now() - startTime, message: err.message };
    }
  }

  async generate(prompt: string, options?: GenerateOptions): Promise<string> {
    const messages: Array<{ role: string; content: string }> = [];

    if (options?.systemPrompt) {
      messages.push({ role: 'system', content: options.systemPrompt });
    }
    messages.push({ role: 'user', content: prompt });

    const executeCall = async (targetUrl: string, timeoutLimitMs: number): Promise<string> => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutLimitMs);

      try {
        const response = await fetch(`${targetUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.apiKey}`
          },
          signal: options?.abortSignal || controller.signal,
          body: JSON.stringify({
            model: this.model,
            messages,
            temperature: options?.temperature ?? 0.2,
            max_tokens: options?.maxTokens ?? 2048
          })
        });

        clearTimeout(timeout);

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`HTTP ${response.status}: ${errorText}`);
        }

        const data: any = await response.json();
        return data.choices?.[0]?.message?.content?.trim() || '';
      } catch (err: any) {
        clearTimeout(timeout);
        throw err;
      }
    };

    // Primary GPU attempt
    if (this.activeRuntime === 'PRIMARY_GPU' || this.activeRuntime === 'HEALTHY' as any) {
      try {
        const content = await executeCall(this.baseUrl, options?.timeoutMs || this.timeoutMs);
        this.recordSuccess('PRIMARY_GPU');
        return content;
      } catch (gpuErr: any) {
        const isAbort = gpuErr.name === 'AbortError';
        const gpuReason = isAbort
          ? `Primary GPU timed out after ${options?.timeoutMs || this.timeoutMs}ms`
          : `Primary GPU error: ${gpuErr.message}`;

        // Attempt failover to Backup TPU if configured
        if (this.backupUrl) {
          // Automatic failover
          this.activeRuntime = 'BACKUP_TPU';
          this.availabilityStatus = 'DEGRADED';
          this.primaryEndpointInfo.healthy = false;
          this.primaryEndpointInfo.message = gpuReason;

          try {
            // Backup TPU inference on 24 AMD vCPUs may take slightly longer, so grant up to 2x timeout
            const backupTimeout = Math.max(options?.timeoutMs || this.timeoutMs, 60000);
            const content = await executeCall(this.backupUrl, backupTimeout);
            this.recordSuccess('BACKUP_TPU');
            return content;
          } catch (tpuErr: any) {
            const tpuReason = tpuErr.name === 'AbortError'
              ? `Backup TPU timed out`
              : `Backup TPU error: ${tpuErr.message}`;

            this.backupEndpointInfo.healthy = false;
            this.backupEndpointInfo.message = tpuReason;
            this.activeRuntime = 'EXISTING_EXTERNAL_PROVIDER';
            this.recordFailure(`Dual runtimes failed: [GPU] ${gpuReason}; [TPU] ${tpuReason}`);

            if (this.fallbackHandler) {
              this.fallbackHandler({
                agentId: options?.agentId,
                originalModel: `colab/${this.model}`,
                fallbackModel: 'opencode/deepseek-v4.1-flash-free',
                reason: `Dual runtimes failed: [GPU] ${gpuReason}; [TPU] ${tpuReason}`
              });
            }
            throw new Error(`[ColabProvider] Dual runtimes failed: [GPU] ${gpuReason}; [TPU] ${tpuReason}`);
          }
        } else {
          // No backup configured
          this.activeRuntime = 'EXISTING_EXTERNAL_PROVIDER';
          this.recordFailure(gpuReason);
          if (this.fallbackHandler) {
            this.fallbackHandler({
              agentId: options?.agentId,
              originalModel: `colab/${this.model}`,
              fallbackModel: 'opencode/deepseek-v4.1-flash-free',
              reason: gpuReason
            });
          }
          throw new Error(`[ColabProvider] ${gpuReason}`);
        }
      }
    }

    // If currently running in BACKUP_TPU mode
    if (this.activeRuntime === 'BACKUP_TPU' && this.backupUrl) {
      try {
        const backupTimeout = Math.max(options?.timeoutMs || this.timeoutMs, 60000);
        const content = await executeCall(this.backupUrl, backupTimeout);
        this.recordSuccess('BACKUP_TPU');
        return content;
      } catch (tpuErr: any) {
        const tpuReason = tpuErr.name === 'AbortError'
          ? `Backup TPU timed out`
          : `Backup TPU error: ${tpuErr.message}`;

        this.backupEndpointInfo.healthy = false;
        this.backupEndpointInfo.message = tpuReason;
        this.activeRuntime = 'EXISTING_EXTERNAL_PROVIDER';
        this.recordFailure(`Backup TPU failed: ${tpuReason}`);

        if (this.fallbackHandler) {
          this.fallbackHandler({
            agentId: options?.agentId,
            originalModel: `colab/${this.model}`,
            fallbackModel: 'opencode/deepseek-v4.1-flash-free',
            reason: tpuReason
          });
        }
        throw new Error(`[ColabProvider] ${tpuReason}`);
      }
    }

    // If state is UNAVAILABLE or EXISTING_EXTERNAL_PROVIDER
    const msg = `Colab inference currently unavailable (active runtime: ${this.activeRuntime})`;
    if (this.fallbackHandler) {
      this.fallbackHandler({
        agentId: options?.agentId,
        originalModel: `colab/${this.model}`,
        fallbackModel: 'opencode/deepseek-v4.1-flash-free',
        reason: msg
      });
    }
    throw new Error(`[ColabProvider] ${msg}`);
  }

  async getHealth(): Promise<ProviderHealth> {
    const now = Date.now();
    // Cache health for 4 seconds to prevent redundant network bursts
    if (this.cachedHealth && now - this.lastHealthCheckTime < 4000) {
      return this.cachedHealth;
    }

    const checkTimestamp = new Date().toISOString();

    // Probe Primary GPU
    const primaryProbe = await this.probeEndpoint(this.baseUrl, 3000);
    this.primaryEndpointInfo = {
      url: this.baseUrl,
      healthy: primaryProbe.healthy,
      latencyMs: primaryProbe.latencyMs,
      message: primaryProbe.message,
      lastChecked: checkTimestamp
    };

    // Probe Backup TPU if configured
    let backupProbe: { healthy: boolean; latencyMs?: number; message?: string } = {
      healthy: false,
      message: 'not configured'
    };
    if (this.backupUrl) {
      backupProbe = await this.probeEndpoint(this.backupUrl, 3000);
      this.backupEndpointInfo = {
        url: this.backupUrl,
        healthy: backupProbe.healthy,
        latencyMs: backupProbe.latencyMs,
        message: backupProbe.message,
        lastChecked: checkTimestamp
      };
    }

    this.lastHealthCheckTime = now;

    // Evaluate dual-runtime state
    if (primaryProbe.healthy) {
      // Primary GPU is healthy
      if (this.activeRuntime === 'BACKUP_TPU' || this.activeRuntime === 'UNAVAILABLE' || this.availabilityStatus === 'RECOVERING') {
        this.availabilityStatus = 'HEALTHY';
        this.activeRuntime = 'PRIMARY_GPU';
      }
      this.consecutiveFailures = 0;
      this.cachedHealth = {
        status: 'available',
        message: `Colab GPU llama-server is healthy (Tesla T4 GPU, latency ${primaryProbe.latencyMs}ms)${backupProbe.healthy ? ` | Backup TPU v5e available (${backupProbe.latencyMs}ms)` : ''}`,
        latencyMs: primaryProbe.latencyMs,
        checkedAt: checkTimestamp
      };
      return this.cachedHealth;
    }

    if (backupProbe.healthy) {
      // Primary GPU is down, but Backup TPU is healthy -> Intelligent Failover Active
      this.activeRuntime = 'BACKUP_TPU';
      this.availabilityStatus = 'DEGRADED';
      this.cachedHealth = {
        status: 'available',
        message: `Primary GPU unavailable (${primaryProbe.message}); Backup TPU llama-server is healthy (Cloud TPU v5e-1, latency ${backupProbe.latencyMs}ms)`,
        latencyMs: backupProbe.latencyMs,
        checkedAt: checkTimestamp
      };
      return this.cachedHealth;
    }

    // Both runtimes unreachable
    this.activeRuntime = 'UNAVAILABLE';
    this.availabilityStatus = 'UNAVAILABLE';
    this.consecutiveFailures++;
    this.cachedHealth = {
      status: 'unavailable',
      message: `Colab endpoints unreachable: Primary (${this.baseUrl}: ${primaryProbe.message})${this.backupUrl ? `, Backup (${this.backupUrl}: ${backupProbe.message})` : ''}`,
      latencyMs: primaryProbe.latencyMs,
      checkedAt: checkTimestamp
    };
    return this.cachedHealth;
  }

  private recordSuccess(runtime: ColabRuntimeType): void {
    this.consecutiveFailures = 0;
    if (runtime === 'PRIMARY_GPU') {
      this.availabilityStatus = 'HEALTHY';
      this.activeRuntime = 'PRIMARY_GPU';
    } else if (runtime === 'BACKUP_TPU') {
      this.availabilityStatus = 'DEGRADED';
      this.activeRuntime = 'BACKUP_TPU';
    }
  }

  private recordFailure(reason: string): void {
    this.consecutiveFailures++;
    if (this.consecutiveFailures >= 3) {
      this.availabilityStatus = 'UNAVAILABLE';
      this.activeRuntime = 'UNAVAILABLE';
    } else {
      this.availabilityStatus = 'DEGRADED';
    }
  }
}
