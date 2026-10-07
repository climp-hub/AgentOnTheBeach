import { ILlmProvider } from './ILlmProvider';
import { MockProvider } from './MockProvider';
import { OllamaProvider } from './OllamaProvider';
import { OpenAiCompatibleProvider } from './OpenAiCompatible';
import { OpenCodeProvider } from './OpenCodeProvider';

export class ProviderFactory {
  private static instanceCache: Map<string, ILlmProvider> = new Map();

  static getProvider(type: 'mock' | 'ollama' | 'openai' | 'opencode', modelName?: string, baseUrl?: string): ILlmProvider {
    const key = `${type}:${modelName || 'default'}:${baseUrl || 'default'}`;
    if (this.instanceCache.has(key)) {
      return this.instanceCache.get(key)!;
    }

    let provider: ILlmProvider;

    switch (type) {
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
}

