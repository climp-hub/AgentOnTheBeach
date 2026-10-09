import {
  IIntegrationAdapter,
  IntegrationId,
  IntegrationHealthResult,
  DiscoveredModel,
  ExecutionOptions,
  ExecutionResult
} from './types';
import { CredentialStore } from './CredentialStore';

export class OmniRouterGatewayAdapter implements IIntegrationAdapter {
  public readonly id: IntegrationId = 'omnirouter_gateway';
  public readonly displayName = 'OmniRouter AI Gateway';
  public readonly description = 'Local loopback AI multi-provider load balancer & model routing gateway';

  private endpoint: string;

  constructor(endpoint: string = 'http://127.0.0.1:20128/v1') {
    this.endpoint = endpoint.replace(/\/+$/, '');
  }

  public setEndpoint(endpoint: string): void {
    this.endpoint = endpoint.replace(/\/+$/, '');
  }

  public getEndpoint(): string {
    return this.endpoint;
  }

  async checkHealth(): Promise<IntegrationHealthResult> {
    const startTime = Date.now();
    const apiKey = CredentialStore.getCredential('omnirouter_gateway') || process.env.OMNIROUTER_API_KEY;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);

      const headers: Record<string, string> = {
        'Accept': 'application/json'
      };
      if (apiKey) {
        headers['Authorization'] = `Bearer ${apiKey}`;
      }

      // Check models endpoint as primary health indicator
      const res = await fetch(`${this.endpoint}/models`, {
        method: 'GET',
        headers,
        signal: controller.signal
      });
      clearTimeout(timer);

      if (res.ok) {
        const data = (await res.json()) as any;
        const models = Array.isArray(data.data) ? data.data : [];
        return {
          status: 'available',
          endpoint: this.endpoint,
          authenticated: true,
          authMethod: apiKey ? 'bearer_token' : 'local_loopback_unauthenticated',
          message: `Connected to local gateway at ${this.endpoint} with ${models.length} active models`,
          modelCount: models.length,
          lastCheckedAt: new Date().toISOString(),
          latencyMs: Date.now() - startTime
        };
      } else {
        return {
          status: res.status === 401 || res.status === 403 ? 'unauthenticated' : 'misconfigured',
          endpoint: this.endpoint,
          authenticated: false,
          message: `Gateway responded with HTTP ${res.status}: ${res.statusText}`,
          modelCount: 0,
          lastCheckedAt: new Date().toISOString(),
          latencyMs: Date.now() - startTime,
          error: `HTTP ${res.status}`
        };
      }
    } catch (err: any) {
      return {
        status: 'unavailable',
        endpoint: this.endpoint,
        authenticated: false,
        message: `Local OmniRouter gateway not running at ${this.endpoint} (${err.name === 'AbortError' ? 'timeout' : err.message})`,
        modelCount: 0,
        lastCheckedAt: new Date().toISOString(),
        latencyMs: Date.now() - startTime,
        error: err.message
      };
    }
  }

  async discoverModels(): Promise<DiscoveredModel[]> {
    const apiKey = CredentialStore.getCredential('omnirouter_gateway') || process.env.OMNIROUTER_API_KEY;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);

      const headers: Record<string, string> = { 'Accept': 'application/json' };
      if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;

      const res = await fetch(`${this.endpoint}/models`, {
        method: 'GET',
        headers,
        signal: controller.signal
      });
      clearTimeout(timer);

      if (res.ok) {
        const json = (await res.json()) as any;
        const rawList: any[] = json.data || [];

        return rawList.map(m => {
          const modelId = typeof m === 'string' ? m : (m.id || 'unknown');
          const isFree = modelId.includes('free') || modelId.includes('ollama');
          return {
            providerId: 'omnirouter_gateway',
            modelId,
            displayName: modelId,
            tier: isFree ? 'free' : 'premium',
            contextWindow: m.context_window || 128000,
            capabilities: {
              coding: true,
              reasoning: true,
              toolCalling: true,
              vision: Boolean(m.vision)
            },
            pricing: {
              isFree,
              pricingSource: 'OmniRouter load balancer catalog'
            },
            available: true,
            lastDiscoveredAt: new Date().toISOString()
          };
        });
      }
    } catch {}

    // Fallback known template models if gateway offline
    return [
      {
        providerId: 'omnirouter_gateway',
        modelId: 'omnirouter/auto-best',
        displayName: 'OmniRouter Auto-Best (Intelligent Routing)',
        tier: 'premium',
        capabilities: { coding: true, reasoning: true, toolCalling: true, vision: true },
        pricing: { isFree: false, pricingSource: 'Gateway router dynamic pricing' },
        available: false,
        lastDiscoveredAt: new Date().toISOString()
      },
      {
        providerId: 'omnirouter_gateway',
        modelId: 'omnirouter/fallback-free-ladder',
        displayName: 'OmniRouter Free Fallback Ladder',
        tier: 'free',
        capabilities: { coding: true, reasoning: true, toolCalling: true, vision: false },
        pricing: { isFree: true, pricingSource: 'Gateway community free providers' },
        available: false,
        lastDiscoveredAt: new Date().toISOString()
      }
    ];
  }

  async testConnection(): Promise<{ success: boolean; message: string; latencyMs: number }> {
    const start = Date.now();
    const health = await this.checkHealth();
    return {
      success: health.status === 'available',
      message: health.message,
      latencyMs: Date.now() - start
    };
  }

  async executeTask(prompt: string, options: ExecutionOptions): Promise<ExecutionResult> {
    const startTime = Date.now();
    const timeoutMs = options.timeoutMs || 30000;
    const model = options.modelId || 'omnirouter/auto-best';
    const apiKey = CredentialStore.getCredential('omnirouter_gateway') || process.env.OMNIROUTER_API_KEY;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      if (options.abortSignal) {
        options.abortSignal.addEventListener('abort', () => controller.abort());
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      };
      if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;

      const messages = [];
      if (options.systemPrompt) {
        messages.push({ role: 'system', content: options.systemPrompt });
      }
      messages.push({ role: 'user', content: prompt });

      const res = await fetch(`${this.endpoint}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.2
        }),
        signal: controller.signal
      });
      clearTimeout(timer);

      if (!res.ok) {
        const errText = await res.text();
        return {
          success: false,
          output: '',
          error: `Gateway returned HTTP ${res.status}: ${errText.slice(0, 300)}`,
          providerUsed: this.id,
          modelUsed: model,
          durationMs: Date.now() - startTime
        };
      }

      const data = (await res.json()) as any;
      const text = data.choices?.[0]?.message?.content || '';
      return {
        success: true,
        output: text,
        providerUsed: this.id,
        modelUsed: model,
        durationMs: Date.now() - startTime,
        tokensUsed: {
          input: data.usage?.prompt_tokens,
          output: data.usage?.completion_tokens,
          total: data.usage?.total_tokens
        }
      };
    } catch (err: any) {
      return {
        success: false,
        output: '',
        error: `Gateway request failed: ${err.name === 'AbortError' ? 'timed out' : err.message}`,
        providerUsed: this.id,
        modelUsed: model,
        durationMs: Date.now() - startTime
      };
    }
  }
}
