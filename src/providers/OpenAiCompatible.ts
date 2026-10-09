import { ILlmProvider, GenerateOptions, ProviderHealth } from './ILlmProvider';

export class OpenAiCompatibleProvider implements ILlmProvider {
  public name = 'openai_compatible';
  public model: string;
  private apiKey: string;
  private baseUrl: string;

  constructor(apiKey: string = '', model: string = 'gpt-4o-mini', baseUrl: string = 'https://api.openai.com/v1') {
    this.apiKey = apiKey || process.env.OPENAI_API_KEY || '';
    this.model = model;
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  async generate(prompt: string, options?: GenerateOptions): Promise<string> {
    const messages: Array<{ role: string; content: string }> = [];

    if (options?.systemPrompt) {
      messages.push({ role: 'system', content: options.systemPrompt });
    }

    messages.push({ role: 'user', content: prompt });

    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };

    if (this.apiKey) {
      headers['Authorization'] = `Bearer ${this.apiKey}`;
    }

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: this.model,
          messages,
          temperature: options?.temperature ?? 0.7,
          max_tokens: options?.maxTokens ?? 2000
        })
      });

      if (!response.ok) {
        throw new Error(`OpenAI-compatible API failed: ${response.status} ${await response.text()}`);
      }

      const data: any = await response.json();
      return data.choices?.[0]?.message?.content?.trim() || '';
    } catch (err: any) {
      throw new Error(`OpenAI API request error: ${err.message}`);
    }
  }

  async getHealth(): Promise<ProviderHealth> {
    if (!this.apiKey) {
      return {
        status: 'unconfigured',
        message: 'OPENAI_API_KEY not configured in environment. Configure OPENAI_API_KEY to enable this model.',
        checkedAt: new Date().toISOString()
      };
    }
    return {
      status: 'available',
      message: `Configured for ${this.model} (${this.baseUrl})`,
      checkedAt: new Date().toISOString()
    };
  }
}

