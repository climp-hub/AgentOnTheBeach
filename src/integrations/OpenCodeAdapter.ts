import { exec, spawn } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import fs from 'fs';
import {
  IIntegrationAdapter,
  IntegrationId,
  IntegrationHealthResult,
  DiscoveredModel,
  ExecutionOptions,
  ExecutionResult
} from './types';

const execAsync = promisify(exec);

export class OpenCodeAdapter implements IIntegrationAdapter {
  public readonly id: IntegrationId = 'opencode';
  public readonly displayName = 'OpenCode Agent Runtime';
  public readonly description = 'Local headless AI coding assistant & free model provider by SST';

  private cachedModels: DiscoveredModel[] = [];
  private lastModelRefresh = 0;

  async checkHealth(): Promise<IntegrationHealthResult> {
    const startTime = Date.now();
    try {
      const { stdout } = await execAsync('opencode --version', { timeout: 4000 });
      const version = stdout.trim();
      const models = await this.discoverModels();

      return {
        status: 'available',
        version,
        authenticated: true, // Local CLI runtime works without mandatory API key for free models
        authMethod: 'local_cli_credentials',
        message: `OpenCode CLI ${version} ready with ${models.length} discovered models`,
        modelCount: models.length,
        lastCheckedAt: new Date().toISOString(),
        latencyMs: Date.now() - startTime
      };
    } catch (err: any) {
      return {
        status: 'unavailable',
        authenticated: false,
        message: `OpenCode CLI not available: ${err.message || 'executable not found'}`,
        modelCount: 0,
        lastCheckedAt: new Date().toISOString(),
        latencyMs: Date.now() - startTime,
        error: err.message
      };
    }
  }

  async discoverModels(): Promise<DiscoveredModel[]> {
    // Cache for 60 seconds
    if (this.cachedModels.length > 0 && Date.now() - this.lastModelRefresh < 60000) {
      return this.cachedModels;
    }

    try {
      const { stdout } = await execAsync('opencode models', { timeout: 6000 });
      const lines = stdout.split('\n').map(l => l.trim()).filter(l => l.length > 0);

      const models: DiscoveredModel[] = lines.map(line => {
        const isFree = line.includes('-free') || line.startsWith('opencode/');
        const tier = isFree ? 'free' : 'unknown';

        return {
          providerId: line.includes('/') ? line.split('/')[0] : 'opencode',
          modelId: line,
          displayName: line,
          tier,
          capabilities: {
            coding: true,
            reasoning: line.includes('flash') || line.includes('opus') || line.includes('lightning'),
            toolCalling: true,
            vision: line.includes('gemini') || line.includes('multi-modal')
          },
          pricing: {
            isFree,
            pricingSource: isFree ? 'OpenCode community free tier' : 'provider-metered'
          },
          available: true,
          lastDiscoveredAt: new Date().toISOString()
        };
      });

      this.cachedModels = models;
      this.lastModelRefresh = Date.now();
      return models;
    } catch (err) {
      // If CLI execution fails, return fallback known free models dynamically tagged
      const fallbackList = [
        'opencode/mimo-v2.6-flash-free',
        'opencode/nemotron-3.5-lightning-free',
        'opencode/muse-spark-1.3-contributor-free'
      ];
      return fallbackList.map(m => ({
        providerId: 'opencode',
        modelId: m,
        displayName: m,
        tier: 'free',
        capabilities: { coding: true, reasoning: true, toolCalling: true, vision: false },
        pricing: { isFree: true, pricingSource: 'OpenCode static baseline' },
        available: false,
        lastDiscoveredAt: new Date().toISOString()
      }));
    }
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
    const timeoutMs = options.timeoutMs || 45000;
    const maxChars = options.maxOutputChars || 524288; // 512KB cap
    const model = options.modelId || 'opencode/mimo-v2.6-flash-free';

    // Bounded workspace directory validation
    const targetDir = options.workspaceDir
      ? path.resolve(options.workspaceDir)
      : path.resolve(process.cwd(), 'workspace', options.taskId || 'adhoc');

    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    return new Promise((resolve) => {
      let isSettled = false;
      let stdoutAcc = '';
      let stderrAcc = '';

      const args = ['run', '--model', model, prompt];
      const child = spawn('opencode', args, {
        cwd: targetDir,
        env: {
          ...process.env,
          CI: '1'
        }
      });

      const timer = setTimeout(() => {
        if (!isSettled) {
          isSettled = true;
          child.kill('SIGTERM');
          resolve({
            success: false,
            output: stdoutAcc.slice(0, maxChars),
            error: `OpenCode task execution timed out after ${timeoutMs}ms`,
            providerUsed: this.id,
            modelUsed: model,
            durationMs: Date.now() - startTime
          });
        }
      }, timeoutMs);

      if (options.abortSignal) {
        options.abortSignal.addEventListener('abort', () => {
          if (!isSettled) {
            isSettled = true;
            clearTimeout(timer);
            child.kill('SIGKILL');
            resolve({
              success: false,
              output: stdoutAcc.slice(0, maxChars),
              error: 'Execution cancelled by user request',
              providerUsed: this.id,
              modelUsed: model,
              durationMs: Date.now() - startTime
            });
          }
        });
      }

      child.stdout.on('data', (chunk) => {
        stdoutAcc += chunk.toString();
        if (stdoutAcc.length > maxChars) {
          stdoutAcc = stdoutAcc.slice(0, maxChars);
        }
      });

      child.stderr.on('data', (chunk) => {
        stderrAcc += chunk.toString();
      });

      child.on('close', (code) => {
        if (!isSettled) {
          isSettled = true;
          clearTimeout(timer);
          const durationMs = Date.now() - startTime;
          const isSuccess = code === 0;

          resolve({
            success: isSuccess,
            output: stdoutAcc.trim() || stderrAcc.trim(),
            error: isSuccess ? undefined : `Process exited with code ${code}: ${stderrAcc.slice(0, 500)}`,
            providerUsed: this.id,
            modelUsed: model,
            durationMs,
            isTruncated: stdoutAcc.length >= maxChars
          });
        }
      });

      child.on('error', (err) => {
        if (!isSettled) {
          isSettled = true;
          clearTimeout(timer);
          resolve({
            success: false,
            output: stdoutAcc,
            error: `Failed to spawn opencode: ${err.message}`,
            providerUsed: this.id,
            modelUsed: model,
            durationMs: Date.now() - startTime
          });
        }
      });
    });
  }
}

