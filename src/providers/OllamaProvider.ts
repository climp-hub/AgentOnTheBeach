import { ILlmProvider, GenerateOptions, ProviderHealth } from './ILlmProvider';

export class OllamaProvider implements ILlmProvider {
  public name = 'ollama';
  public model: string;
  private baseUrl: string;

  constructor(model: string = 'llama3', baseUrl: string = 'http://localhost:11434') {
    this.model = model;
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  async generate(prompt: string, options?: GenerateOptions): Promise<string> {
    const payload = {
      model: this.model,
      prompt: prompt,
      system: options?.systemPrompt,
      stream: false,
      options: {
        temperature: options?.temperature ?? 0.7,
      }
    };

    try {
      const response = await fetch(`${this.baseUrl}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        throw new Error(`Ollama request failed with status ${response.status}: ${await response.text()}`);
      }

      const data: any = await response.json();
      return data.response?.trim() || '';
    } catch (err: any) {
      throw new Error(`Ollama connection error (${this.baseUrl}): ${err.message}. Make sure Ollama is running ('ollama serve') with model '${this.model}'.`);
    }
  }

  async getHealth(): Promise<ProviderHealth> {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2000);
      const res = await fetch(`${this.baseUrl}/api/tags`, { signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) {
        return {
          status: 'available',
          message: `Ollama operational at ${this.baseUrl} with model ${this.model}`,
          checkedAt: new Date().toISOString()
        };
      }
    } catch {
      // Offline / server not reachable
    }
    return {
      status: 'unavailable',
      message: `Ollama host at ${this.baseUrl} is unreachable or offline.`,
      checkedAt: new Date().toISOString()
    };
  }
}


