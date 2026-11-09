import { exec, spawn } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import fs from 'fs';
import { PersistenceConfig } from '../core/PersistenceConfig';
import {
  IIntegrationAdapter,
  IntegrationId,
  IntegrationHealthResult,
  DiscoveredModel,
  ExecutionOptions,
  ExecutionResult
} from './types';
import { CredentialStore } from './CredentialStore';
import {
  buildClaudeCliCatalog,
  buildClaudeUsageReport,
  parseClaudeCliJson,
  usdToWholeCentsCeil,
  validateClaudeModelSelection
} from './ClaudeModelCatalog';
import { BillingMode, ProviderUsageReport } from './types';

const execAsync = promisify(exec);

export interface ClaudeCodeAdapterDeps {
  /** Injected for deterministic tests; defaults to child_process.spawn. */
  spawnFn?: typeof spawn;
  /** Injected for deterministic tests; defaults to API-key check + `claude auth status`. */
  resolveBillingMode?: () => Promise<BillingMode>;
}

export class ClaudeCodeAdapter implements IIntegrationAdapter {
  public readonly id: IntegrationId = 'claude_code';
  public readonly displayName = 'Claude Code (Anthropic)';
  public readonly description = 'Anthropic agentic CLI coding runtime with deep codebase reasoning';

  private spawnFn: typeof spawn;
  private billingResolver?: () => Promise<BillingMode>;
  private billingCache?: { mode: BillingMode; at: number };

  constructor(deps: ClaudeCodeAdapterDeps = {}) {
    this.spawnFn = deps.spawnFn || spawn;
    this.billingResolver = deps.resolveBillingMode;
  }

  /** API key => metered API; claude.ai OAuth session => subscription; otherwise unknown/unauthenticated. */
  public async resolveBillingMode(): Promise<BillingMode> {
    if (this.billingResolver) return this.billingResolver();
    if (process.env.ANTHROPIC_API_KEY || CredentialStore.hasCredential('anthropic')) return 'anthropic_api_key';
    if (this.billingCache && Date.now() - this.billingCache.at < 60000) return this.billingCache.mode;
    let mode: BillingMode = 'unknown';
    try {
      const { stdout } = await execAsync('claude auth status', { timeout: 3000 });
      const data = parseClaudeCliJson(stdout);
      if (data?.loggedIn === true && data.authMethod === 'claude.ai') mode = 'claude_subscription';
    } catch {}
    this.billingCache = { mode, at: Date.now() };
    return mode;
  }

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
    // Only CLI-verified selections are listed; availability follows the real auth state.
    return buildClaudeCliCatalog('claude_code', (await this.resolveBillingMode()) !== 'unknown');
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

    const notStarted = (error: string, requestedModel?: string): ExecutionResult => ({
      success: false,
      output: '',
      error,
      providerUsed: this.id,
      requestedModel,
      modelUsed: undefined,
      durationMs: Date.now() - startTime,
      outcome: 'not_started'
    });

    // The selection is forwarded verbatim; the CLI resolves aliases. Retired IDs are rejected up front.
    let requestedModel: string | undefined;
    try {
      requestedModel = validateClaudeModelSelection(options.modelId);
    } catch (err: any) {
      return notStarted(err.message, options.modelId);
    }

    // Bounded workspace directory validation with strict boundary restrictions
    const targetDir = options.workspaceDir
      ? path.resolve(options.workspaceDir)
      : path.resolve(PersistenceConfig.getWorkspaceDir(), options.taskId || 'claude-task');

    const relative = path.relative(process.cwd(), targetDir);
    const isInsideProject = !relative.startsWith('..') && !path.isAbsolute(relative);
    const isInsideTmp = targetDir.startsWith('/tmp') || targetDir.startsWith(PersistenceConfig.getWorkspaceDir());

    if (!isInsideProject && !isInsideTmp) {
      return notStarted(`Workspace boundary violation: ${targetDir} is outside approved workspace tree.`, requestedModel);
    }

    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    const apiKey = CredentialStore.getCredential('anthropic') || process.env.ANTHROPIC_API_KEY;
    const billingMode = await this.resolveBillingMode();

    // Print mode non-interactive execution with structured json output and safe permission prompts
    const args = ['-p', prompt, '--output-format', 'json', '--permission-prompts', 'none'];
    if (requestedModel) args.push('--model', requestedModel);
    if (typeof options.maxBudgetUsd === 'number' && Number.isFinite(options.maxBudgetUsd) && options.maxBudgetUsd > 0) {
      // Soft stop: checked by the CLI after a turn completes, not a hard pre-execution cap.
      args.push('--max-budget-usd', options.maxBudgetUsd.toFixed(4));
    }

    return new Promise((resolve) => {
      let isSettled = false;
      let stdoutAcc = '';
      let stderrAcc = '';

      const finish = (result: Omit<ExecutionResult, 'providerUsed' | 'requestedModel' | 'durationMs'>) => {
        if (isSettled) return;
        isSettled = true;
        clearTimeout(timer);
        resolve({ ...result, providerUsed: this.id, requestedModel, durationMs: Date.now() - startTime });
      };

      // Usage from whatever JSON the CLI emitted; never fabricated when absent.
      const usageFrom = (stdout: string): { parsed?: any; usage?: ProviderUsageReport } => {
        const parsed = parseClaudeCliJson(stdout);
        return parsed ? { parsed, usage: buildClaudeUsageReport(parsed, requestedModel, billingMode) } : {};
      };
      const costCents = (usage?: ProviderUsageReport) =>
        usage?.estimate.totalCostUsd !== undefined ? usdToWholeCentsCeil(usage.estimate.totalCostUsd) : undefined;

      let child: ReturnType<typeof spawn>;
      try {
        child = this.spawnFn('claude', args, {
          cwd: targetDir,
          stdio: ['ignore', 'pipe', 'pipe'],
          env: {
            ...process.env,
            ...(apiKey ? { ANTHROPIC_API_KEY: apiKey } : {}),
            CI: '1'
          }
        });
      } catch (err: any) {
        resolve(notStarted(`Failed to spawn claude: ${err.message}`, requestedModel));
        return;
      }

      // Interrupted runs: usage is unknown unless the CLI already printed its JSON result.
      const interrupt = (error: string) => {
        const { usage } = usageFrom(stdoutAcc);
        finish({
          success: false,
          output: stdoutAcc.slice(0, maxChars),
          error,
          modelUsed: usage?.executedModel,
          usage,
          estimatedCostCents: costCents(usage),
          outcome: 'interrupted'
        });
      };

      const timer = setTimeout(() => {
        if (!isSettled) {
          child.kill('SIGTERM');
          interrupt(`Claude Code task execution timed out after ${timeoutMs}ms`);
        }
      }, timeoutMs);

      if (options.abortSignal) {
        options.abortSignal.addEventListener('abort', () => {
          if (!isSettled) {
            child.kill('SIGKILL');
            interrupt('Execution cancelled by user request');
          }
        });
      }

      child.stdout?.on('data', (chunk) => {
        stdoutAcc += chunk.toString();
        if (stdoutAcc.length > maxChars) {
          stdoutAcc = stdoutAcc.slice(0, maxChars);
        }
      });

      child.stderr?.on('data', (chunk) => {
        stderrAcc += chunk.toString();
      });

      child.on('close', (code) => {
        if (isSettled) return;
        const { parsed, usage } = usageFrom(stdoutAcc);

        if (parsed) {
          // is_error is authoritative: the CLI reports subtype "success" even for a 404 model error.
          const failed = parsed.is_error === true;
          finish({
            success: !failed,
            output: failed ? '' : String(parsed.result ?? '').slice(0, maxChars),
            error: failed
              ? String(parsed.result || (parsed.subtype && parsed.subtype !== 'success' ? parsed.subtype : '') || `Claude Code API error (exit ${code})`)
              : undefined,
            modelUsed: usage?.executedModel,
            usage,
            tokensUsed: usage?.models.length
              ? {
                  input: parsed.usage?.input_tokens,
                  output: parsed.usage?.output_tokens,
                  total: (parsed.usage?.input_tokens || 0) + (parsed.usage?.output_tokens || 0)
                }
              : undefined,
            estimatedCostCents: costCents(usage),
            outcome: failed ? 'failed' : 'completed',
            isTruncated: stdoutAcc.length >= maxChars
          });
          return;
        }

        const isSuccess = code === 0;
        finish({
          success: isSuccess,
          output: stdoutAcc.trim() || stderrAcc.trim(),
          error: isSuccess ? undefined : `Claude Code exited with code ${code}: ${stderrAcc.slice(0, 500)}`,
          modelUsed: undefined,
          outcome: isSuccess ? 'completed' : 'failed',
          isTruncated: stdoutAcc.length >= maxChars
        });
      });

      child.on('error', (err) => {
        if (isSettled) return;
        clearTimeout(timer);
        isSettled = true;
        resolve(notStarted(`Failed to spawn claude: ${err.message}`, requestedModel));
      });
    });
  }
}

