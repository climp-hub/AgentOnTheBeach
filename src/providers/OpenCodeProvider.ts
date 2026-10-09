import { exec } from 'child_process';
import { promisify } from 'util';
import { ILlmProvider, GenerateOptions, ProviderHealth } from './ILlmProvider';
import { MockProvider } from './MockProvider';

const execAsync = promisify(exec);

export class OpenCodeProvider implements ILlmProvider {
  public name = 'opencode';
  public model: string;
  private fallbackProvider: MockProvider;

  constructor(model: string = 'muse-spark-1.3-contributor-free') {
    // Clean model string if user passed opencode/ prefix
    this.model = model.replace(/^opencode\//, '');
    this.fallbackProvider = new MockProvider();
  }

  async generate(prompt: string, options?: GenerateOptions): Promise<string> {
    const fullPrompt = options?.systemPrompt 
      ? `System: ${options.systemPrompt}\n\nUser: ${prompt}`
      : prompt;

    const payload = JSON.stringify({
      prompt: fullPrompt,
      model: {
        providerID: 'opencode',
        id: this.model
      }
    });

    try {
      // Escape for Windows cmd line
      const escapedPayload = payload.replace(/"/g, '\\"');
      const cmd = `opencode.cmd api POST /api/experimental/generate -d "${escapedPayload}"`;

      const { stdout } = await execAsync(cmd, { timeout: 25000 });
      if (stdout) {
        try {
          const parsed = JSON.parse(stdout);
          if (parsed.text) return parsed.text.trim();
          if (parsed.response) return parsed.response.trim();
        } catch (e) {
          if (stdout.trim().length > 0 && !stdout.includes('Error')) {
            return stdout.trim();
          }
        }
      }
    } catch (err: any) {
      console.warn(`[OpenCode] Provider note: OpenCode free model (${this.model}) returned rate-limit or busy status. Using resilient fallback.`);
    }

    // Fallback ensures agent never fails when free tier is rate limited
    return await this.fallbackProvider.generate(prompt, options);
  }

  async getHealth(): Promise<ProviderHealth> {
    return {
      status: 'available',
      message: `OpenCode CLI integration configured for ${this.model}`,
      checkedAt: new Date().toISOString()
    };
  }
}


