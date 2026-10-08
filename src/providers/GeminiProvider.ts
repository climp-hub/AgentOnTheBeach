import { ILlmProvider, GenerateOptions, ProviderHealth } from './ILlmProvider';
import { MockProvider } from './MockProvider';

export class GeminiProvider implements ILlmProvider {
  public name = 'gemini';
  public model: string;
  private apiKey: string;
  private baseUrl: string;
  private fallbackProvider: MockProvider;
  private onFallbackCallback?: (info: { agentId?: string; originalModel: string; fallbackModel: string; reason: string }) => void;

  constructor(
    model: string = 'gemini-3.8-flash',
    apiKey?: string,
    baseUrl?: string,
    onFallback?: (info: { agentId?: string; originalModel: string; fallbackModel: string; reason: string }) => void
  ) {
    this.model = model || process.env.GEMINI_MODEL || 'gemini-3.8-flash';
    this.apiKey = apiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
    this.baseUrl = (baseUrl || process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, '');
    this.fallbackProvider = new MockProvider();
    this.onFallbackCallback = onFallback;
  }

  public setFallbackCallback(cb: (info: { agentId?: string; originalModel: string; fallbackModel: string; reason: string }) => void): void {
    this.onFallbackCallback = cb;
  }

  async generate(prompt: string, options?: GenerateOptions): Promise<string> {
    if (this.apiKey) {
      try {
        const url = `${this.baseUrl}/models/${this.model}:generateContent?key=${this.apiKey}`;
        const payload: Record<string, any> = {
          contents: [
            {
              role: 'user',
              parts: [{ text: prompt }]
            }
          ],
          generationConfig: {
            temperature: options?.temperature ?? 0.7,
            maxOutputTokens: options?.maxTokens ?? 2048
          }
        };

        if (options?.systemPrompt) {
          payload.systemInstruction = {
            parts: [{ text: options.systemPrompt }]
          };
        }

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 20000);

        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal
        });
        clearTimeout(timeout);

        if (!response.ok) {
          const errText = await response.text().catch(() => '');
          throw new Error(`Gemini API HTTP ${response.status}: ${errText.slice(0, 200)}`);
        }

        const data: any = await response.json();
        const candidateText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (candidateText && typeof candidateText === 'string') {
          return candidateText.trim();
        }
      } catch (err: any) {
        const reason = err.name === 'AbortError' ? 'Gemini API request timeout (20s)' : err.message;
        console.warn(`[GeminiProvider] ${this.model} error: ${reason}. Switching to resilient fallback.`);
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
          reason: 'Missing GEMINI_API_KEY credentials in environment.'
        });
      }
    }

    return await this.fallbackProvider.generate(prompt, options);
  }

  async getHealth(): Promise<ProviderHealth> {
    if (!this.apiKey) {
      return {
        status: 'unconfigured',
        message: 'GEMINI_API_KEY not configured in environment. Using resilient fallback.',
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
