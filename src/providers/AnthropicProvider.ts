import { ILlmProvider, GenerateOptions, ProviderHealth } from './ILlmProvider';
import { MockProvider } from './MockProvider';

export class AnthropicProvider implements ILlmProvider {
  public name = 'anthropic';
  public model: string;
  private apiKey: string;
  private baseUrl: string;
  private fallbackProvider: MockProvider;
  private onFallbackCallback?: (info: { agentId?: string; originalModel: string; fallbackModel: string; reason: string }) => void;

  constructor(
    model: string = 'claude-3-opus-20240229',
    apiKey?: string,
    baseUrl?: string,
    onFallback?: (info: { agentId?: string; originalModel: string; fallbackModel: string; reason: string }) => void
  ) {
    this.model = model || process.env.ANTHROPIC_MODEL || 'claude-3-opus-20240229';
    this.apiKey = apiKey || process.env.ANTHROPIC_API_KEY || '';
    this.baseUrl = (baseUrl || process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com/v1').replace(/\/$/, '');
    this.fallbackProvider = new MockProvider();
    this.onFallbackCallback = onFallback;
  }

  public setFallbackCallback(cb: (info: { agentId?: string; originalModel: string; fallbackModel: string; reason: string }) => void): void {
    this.onFallbackCallback = cb;
  }

  async generate(prompt: string, options?: GenerateOptions): Promise<string> {
    if (this.apiKey) {
      try {
        const url = `${this.baseUrl}/messages`;
        const payload: Record<string, any> = {
          model: this.model,
          max_tokens: options?.maxTokens ?? 2048,
          temperature: options?.temperature ?? 0.7,
          messages: [
            {
              role: 'user',
              content: prompt
            }
          ]
        };

        if (options?.systemPrompt) {
          payload.system = options.systemPrompt;
        }

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 25000);

        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': this.apiKey,
            'anthropic-version': '2023-06-01'
          },
          body: JSON.stringify(payload),
          signal: controller.signal
        });
        clearTimeout(timeout);

        if (!response.ok) {
          const errText = await response.text().catch(() => '');
          throw new Error(`Anthropic API HTTP ${response.status}: ${errText.slice(0, 200)}`);
        }

        const data: any = await response.json();
        const text = data?.content?.[0]?.text;
        if (text && typeof text === 'string') {
          return text.trim();
        }
      } catch (err: any) {
        const reason = err.name === 'AbortError' ? 'Claude API request timeout (25s)' : err.message;
        console.warn(`[AnthropicProvider] ${this.model} error: ${reason}. Switching to resilient fallback.`);
        if (this.onFallbackCallback) {
          this.onFallbackCallback({
            agentId: options?.agentId,
            originalModel: this.model,
            fallbackModel: 'mock-evaluator',
            reason
          });
        }
      }
    } else {
      // No API key configured: trigger explicit fallback
      if (this.onFallbackCallback) {
        this.onFallbackCallback({
          agentId: options?.agentId,
          originalModel: this.model,
          fallbackModel: 'mock-evaluator',
          reason: 'Missing ANTHROPIC_API_KEY credentials in environment.'
        });
      }
    }

    return await this.fallbackProvider.generate(prompt, options);
  }

  async getHealth(): Promise<ProviderHealth> {
    if (!this.apiKey) {
      return {
        status: 'unconfigured',
        message: 'ANTHROPIC_API_KEY not configured in environment. Using resilient fallback.',
        checkedAt: new Date().toISOString()
      };
    }
    return {
      status: 'available',
      message: `Configured for ${this.model}`,
      checkedAt: new Date().toISOString()
    };
  }
}
