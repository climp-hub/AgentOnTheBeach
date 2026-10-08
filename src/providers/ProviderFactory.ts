import { EventEmitter } from 'events';
import { ILlmProvider, ProviderHealth } from './ILlmProvider';
import { MockProvider } from './MockProvider';
import { OllamaProvider } from './OllamaProvider';
import { OpenAiCompatibleProvider } from './OpenAiCompatible';
import { OpenCodeProvider } from './OpenCodeProvider';
import { GeminiProvider } from './GeminiProvider';
import { AnthropicProvider } from './AnthropicProvider';
import { ProviderType, MODEL_CATALOG, getModelConfig } from '../core/models';

export interface ModelTelemetryStats {
  model: string;
  provider: string;
  displayName: string;
  requestCount: number;
  totalLatencyMs: number;
  averageLatencyMs: number;
  errors: number;
  fallbacks: number;
  activeAgents: number;
  lastUsedAt?: string;
}

export class ProviderFactory {
  private static instanceCache: Map<string, ILlmProvider> = new Map();
  private static globalBus?: EventEmitter;
  private static telemetryMap: Map<string, ModelTelemetryStats> = new Map();

  static setEventBus(bus: EventEmitter): void {
    this.globalBus = bus;
  }

  static getProvider(
    type: ProviderType,
    modelName?: string,
    baseUrl?: string,
    eventBus?: EventEmitter
  ): ILlmProvider {
    const bus = eventBus || this.globalBus;
    const resolvedModel = modelName || (type === 'gemini' ? 'gemini-3.8-flash' : (type === 'anthropic' ? 'claude-3-opus-20240229' : 'default'));
    const key = `${type}:${resolvedModel}:${baseUrl || 'default'}`;

    if (this.instanceCache.has(key)) {
      return this.instanceCache.get(key)!;
    }

    const fallbackHandler = (info: { agentId?: string; originalModel: string; fallbackModel: string; reason: string }) => {
      this.recordTelemetry(info.originalModel, type, 1, false);
      this.recordFallback(info.originalModel, type);
      if (bus) {
        bus.emit('office_event', {
          id: Math.random().toString(36).substring(2, 9),
          type: 'agent:model_fallback',
          timestamp: new Date().toISOString(),
          message: `⚠️ Model Fallback for ${info.agentId || 'Agent'}: ${info.originalModel} unavailable (${info.reason.slice(0, 80)}). Re-routed to ${info.fallbackModel}.`,
          data: {
            agentId: info.agentId,
            originalModel: info.originalModel,
            fallbackModel: info.fallbackModel,
            reason: info.reason,
            timestamp: new Date().toISOString()
          }
        });

        bus.emit('agent:model_fallback', {
          agentId: info.agentId,
          originalModel: info.originalModel,
          fallbackModel: info.fallbackModel,
          reason: info.reason,
          timestamp: new Date().toISOString()
        });
      }
    };

    let provider: ILlmProvider;

    switch (type) {
      case 'gemini':
        provider = new GeminiProvider(
          resolvedModel,
          process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY,
          baseUrl || process.env.GEMINI_BASE_URL,
          fallbackHandler
        );
        break;

      case 'anthropic':
        provider = new AnthropicProvider(
          resolvedModel,
          process.env.ANTHROPIC_API_KEY,
          baseUrl || process.env.ANTHROPIC_BASE_URL,
          fallbackHandler
        );
        break;

      case 'opencode':
        provider = new OpenCodeProvider(
          modelName || process.env.OPENCODE_MODEL || 'muse-spark-1.3-contributor-free'
        );
        break;

      case 'ollama':
        provider = new OllamaProvider(
          modelName || process.env.OLLAMA_MODEL || 'llama3',
          baseUrl || process.env.OLLAMA_BASE_URL || 'http://localhost:11434'
        );
        break;

      case 'openai':
        provider = new OpenAiCompatibleProvider(
          process.env.OPENAI_API_KEY || '',
          modelName || process.env.OPENAI_MODEL || 'gpt-4o-mini',
          baseUrl || process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1'
        );
        break;

      case 'mock':
      default:
        provider = new MockProvider();
        break;
    }

    this.instanceCache.set(key, provider);
    return provider;
  }

  static recordTelemetry(
    model: string,
    provider: string,
    latencyMs: number = 0,
    isError: boolean = false
  ): void {
    const config = getModelConfig(model);
    const key = config.id;
    const current = this.telemetryMap.get(key) || {
      model: config.model,
      provider: config.provider,
      displayName: config.displayName,
      requestCount: 0,
      totalLatencyMs: 0,
      averageLatencyMs: 0,
      errors: 0,
      fallbacks: 0,
      activeAgents: 0,
      lastUsedAt: undefined
    };

    current.requestCount += 1;
    current.totalLatencyMs += latencyMs;
    current.averageLatencyMs = Math.round(current.totalLatencyMs / current.requestCount);
    if (isError) current.errors += 1;
    current.lastUsedAt = new Date().toISOString();

    this.telemetryMap.set(key, current);
  }

  static recordFallback(model: string, provider: string): void {
    const config = getModelConfig(model);
    const key = config.id;
    const current = this.telemetryMap.get(key) || {
      model: config.model,
      provider: config.provider,
      displayName: config.displayName,
      requestCount: 0,
      totalLatencyMs: 0,
      averageLatencyMs: 0,
      errors: 0,
      fallbacks: 0,
      activeAgents: 0,
      lastUsedAt: undefined
    };

    current.fallbacks += 1;
    this.telemetryMap.set(key, current);
  }

  static getTelemetry(): Record<string, ModelTelemetryStats> {
    const result: Record<string, ModelTelemetryStats> = {};
    for (const [key, stats] of this.telemetryMap.entries()) {
      result[key] = { ...stats };
    }
    return result;
  }

  static async getHealth(modelId: string): Promise<ProviderHealth> {
    const config = getModelConfig(modelId);
    const provider = this.getProvider(config.provider, config.model);
    if (provider.getHealth) {
      return await provider.getHealth();
    }
    return {
      status: 'available',
      message: `${config.displayName} is operational`,
      checkedAt: new Date().toISOString()
    };
  }
}
