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
import { CredentialStore } from './CredentialStore';

const execAsync = promisify(exec);

export class ClaudeCodeAdapter implements IIntegrationAdapter {
  public readonly id: IntegrationId = 'claude_code';
  public readonly displayName = 'Claude Code (Anthropic)';
  public readonly description = 'Anthropic agentic CLI coding runtime with deep codebase reasoning';

  async checkHealth(): Promise<IntegrationHealthResult> {
    const startTime = Date.now();
    try {
      const { stdout: verOut } = await execAsync('claude --version', { timeout: 4000 });
      const version = verOut.trim();

      // Check auth status via claude auth status, doctor, or environment credentials
      const hasApiKey = Boolean(process.env.ANTHROPIC_API_KEY || CredentialStore.hasCredential('anthropic'));
      let isAuthenticated = false;
      let authMethod = hasApiKey ? 'anthropic_api_key' : 'none';
      let doctorMessage = '';

      try {
        const { stdout: authOut } = await execAsync('claude auth status', { timeout: 3000 });
        const trimmed = authOut.trim();
        const jsonMatch = trimmed.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const authData = JSON.parse(jsonMatch[0]);
          if (authData.loggedIn === true) {
            isAuthenticated = true;
            authMethod = authData.authMethod || 'claude_subscription';
            doctorMessage = `Authenticated via ${authMethod}`;
          }
        }
      } catch {}

      if (!isAuthenticated && hasApiKey) {
        isAuthenticated = true;
        authMethod = 'anthropic_api_key';
        doctorMessage = 'Authenticated via ANTHROPIC_API_KEY';
      }

      if (!isAuthenticated) {
        doctorMessage = 'Claude Code CLI installed (2.1.295) but unauthenticated. Run `claude auth login` in terminal or configure ANTHROPIC_API_KEY.';
      }

      const models = await this.discoverModels();

      return {
        status: isAuthenticated ? 'available' : 'unauthenticated',
        version,
        authenticated: isAuthenticated,
        authMethod,
        message: doctorMessage,
        modelCount: models.length,
        lastCheckedAt: new Date().toISOString(),
        latencyMs: Date.now() - startTime
      };
    } catch (err: any) {
      return {
        status: 'unavailable',
        authenticated: false,
        message: `Claude Code CLI not available: ${err.message || 'executable not found'}`,
        modelCount: 0,
        lastCheckedAt: new Date().toISOString(),
        latencyMs: Date.now() - startTime,
        error: err.message
      };
    }
  }

  async discoverModels(): Promise<DiscoveredModel[]> {
    // Official Claude models supported by Claude Code CLI
    const models: DiscoveredModel[] = [
      {
        providerId: 'claude_code',
        modelId: 'claude-3-7-sonnet-20250219',
        displayName: 'Claude 3.7 Sonnet (Hybrid Reasoning)',
        tier: 'premium',
        contextWindow: 200000,
        capabilities: { coding: true, reasoning: true, toolCalling: true, vision: true },
        pricing: { inputPer1k: 0.003, outputPer1k: 0.015, isFree: false, pricingSource: 'Anthropic Official' },
        available: true,
        lastDiscoveredAt: new Date().toISOString()
      },
      {
        providerId: 'claude_code',
        modelId: 'claude-3-5-sonnet-20241022',
        displayName: 'Claude 3.5 Sonnet',
        tier: 'premium',
        contextWindow: 200000,
        capabilities: { coding: true, reasoning: true, toolCalling: true, vision: true },
        pricing: { inputPer1k: 0.003, outputPer1k: 0.015, isFree: false, pricingSource: 'Anthropic Official' },
        available: true,
        lastDiscoveredAt: new Date().toISOString()
      },
      {
        providerId: 'claude_code',
        modelId: 'claude-3-5-haiku-20241022',
        displayName: 'Claude 3.5 Haiku',
        tier: 'premium',
        contextWindow: 200000,
        capabilities: { coding: true, reasoning: false, toolCalling: true, vision: false },
        pricing: { inputPer1k: 0.0008, outputPer1k: 0.004, isFree: false, pricingSource: 'Anthropic Official' },
        available: true,
        lastDiscoveredAt: new Date().toISOString()
      },
      {
        providerId: 'claude_code',
        modelId: 'claude-3-opus-20240229',
        displayName: 'Claude 3 Opus',
        tier: 'premium',
        contextWindow: 200000,
        capabilities: { coding: true, reasoning: true, toolCalling: true, vision: true },
        pricing: { inputPer1k: 0.015, outputPer1k: 0.075, isFree: false, pricingSource: 'Anthropic Official' },
        available: true,
        lastDiscoveredAt: new Date().toISOString()
      }
    ];

    return models;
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
    const timeoutMs = options.timeoutMs || 60000;
    const maxChars = options.maxOutputChars || 524288;
    const model = options.modelId || 'claude-3-5-sonnet-20241022';

    // Bounded workspace directory validation with strict boundary restrictions
    const targetDir = options.workspaceDir
      ? path.resolve(options.workspaceDir)
      : path.resolve(process.cwd(), 'workspace', options.taskId || 'claude-task');

    const relative = path.relative(process.cwd(), targetDir);
    const isInsideProject = !relative.startsWith('..') && !path.isAbsolute(relative);
    const isInsideTmp = targetDir.startsWith('/tmp') || targetDir.startsWith(path.resolve(process.cwd(), 'workspace'));

    if (!isInsideProject && !isInsideTmp) {
      return {
        success: false,
        output: '',
        error: `Workspace boundary violation: ${targetDir} is outside approved workspace tree.`,
        providerUsed: this.id,
        modelUsed: model,
        durationMs: 0
      };
    }

    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    const apiKey = CredentialStore.getCredential('anthropic') || process.env.ANTHROPIC_API_KEY;

    return new Promise((resolve) => {
      let isSettled = false;
      let stdoutAcc = '';
      let stderrAcc = '';

      // Print mode non-interactive execution with structured json output and safe permission prompts
      const args = ['-p', prompt, '--output-format', 'json', '--permission-prompts', 'none'];
      const child = spawn('claude', args, {
        cwd: targetDir,
        env: {
          ...process.env,
          ...(apiKey ? { ANTHROPIC_API_KEY: apiKey } : {}),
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
            error: `Claude Code task execution timed out after ${timeoutMs}ms`,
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

          // Attempt structured JSON output parsing
          try {
            const trimmed = stdoutAcc.trim();
            const jsonMatch = trimmed.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
              const parsed = JSON.parse(jsonMatch[0]);
              if (parsed.is_error) {
                resolve({
                  success: false,
                  output: '',
                  error: parsed.result || 'Claude Code API error',
                  providerUsed: this.id,
                  modelUsed: model,
                  durationMs
                });
                return;
              }

              const costCents = typeof parsed.total_cost_usd === 'number'
                ? Math.round(parsed.total_cost_usd * 100)
                : undefined;
              const tokensUsed = parsed.usage ? {
                input: parsed.usage.input_tokens,
                output: parsed.usage.output_tokens,
                total: (parsed.usage.input_tokens || 0) + (parsed.usage.output_tokens || 0)
              } : undefined;

              resolve({
                success: true,
                output: String(parsed.result || stdoutAcc).slice(0, maxChars),
                providerUsed: this.id,
                modelUsed: model,
                durationMs,
                tokensUsed,
                estimatedCostCents: costCents
              });
              return;
            }
          } catch {}

          const isSuccess = code === 0;
          resolve({
            success: isSuccess,
            output: stdoutAcc.trim() || stderrAcc.trim(),
            error: isSuccess ? undefined : `Claude Code exited with code ${code}: ${stderrAcc.slice(0, 500)}`,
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
            error: `Failed to spawn claude: ${err.message}`,
            providerUsed: this.id,
            modelUsed: model,
            durationMs: Date.now() - startTime
          });
        }
      });
    });
  }
}

