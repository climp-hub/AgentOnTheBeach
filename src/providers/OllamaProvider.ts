import { ILlmProvider, GenerateOptions } from './ILlmProvider';

export class OllamaProvider implements ILlmProvider {
  public name = 'ollama';
  private baseUrl: string;
  private model: string;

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
}

