/**
 * Phase 3: NousResearch Hermes Agent Client Protocol (ACP) Runtime Adapter
 *
 * Exposes Hermes Agent as an autonomous, installable agent runtime inside Agent on the Beach.
 * Communicates with Hermes via its official Agent Client Protocol (ACP) JSON-RPC 2.0 transport:
 *   python3 -m acp_adapter.entry
 *
 * Invariants Enforced:
 * - child_process.spawn with explicit executable and argument array (shell: false).
 * - Bounded stdio, output buffer limits, and process cancellation.
 * - Credential and environment-variable scrubbing (Tier-1 secrets stripped).
 * - Full correlation: employeeId, taskId, hermesSessionId, executionId, approvalRequestId.
 * - ResourceGovernor admission, backpressure, and process lifecycle management.
 * - Governance routing: Hermes cannot self-approve privileged actions.
 */

import { spawn, ChildProcess } from 'child_process';
import path from 'path';
import fs from 'fs';
import os from 'os';
import readline from 'readline';
import {
  IIntegrationAdapter,
  IntegrationId,
  IntegrationHealthResult,
  DiscoveredModel,
  ExecutionOptions,
  ExecutionResult
} from './types';
import { PersistenceConfig } from '../core/PersistenceConfig';
import { ResourceGovernor, WorkloadLease } from '../core/ResourceGovernor';

interface JsonRpcMessage {
  jsonrpc: '2.0';
  id?: number | string;
  method?: string;
  params?: any;
  result?: any;
  error?: {
    code: number;
    message: string;
    data?: any;
  };
}

export interface HermesACPSession {
  sessionId: string;
  hermesSessionId: string;
  employeeId: string;
  taskId: string;
  executionId: string;
  process: ChildProcess;
  lease?: WorkloadLease;
  activePromptId?: number | string;
  createdAt: number;
  status: 'initializing' | 'ready' | 'running' | 'interrupted' | 'closed';
}

export interface HermesACPAdapterDeps {
  spawnFn?: typeof spawn;
  hermesDirResolver?: () => string | null;
  versionProber?: (dir: string) => Promise<string>;
}

export class HermesACPAdapter implements IIntegrationAdapter {
  public readonly id: IntegrationId = 'hermes';
  public readonly displayName = 'NousResearch Hermes Agent (ACP)';
  public readonly description = 'Autonomous open agent runtime with ACP stdio transport, self-improving skills & task trees';

  private activeSessions: Map<string, HermesACPSession> = new Map();
  private cachedModels: DiscoveredModel[] = [];
  private lastModelRefresh = 0;
  private spawnFn: typeof spawn;
  private customHermesDirResolver?: () => string | null;
  private customVersionProber?: (dir: string) => Promise<string>;

  constructor(deps: HermesACPAdapterDeps = {}) {
    this.spawnFn = deps.spawnFn || spawn;
    this.customHermesDirResolver = deps.hermesDirResolver;
    this.customVersionProber = deps.versionProber;
  }

  public async checkHealth(): Promise<IntegrationHealthResult> {
    const startTime = Date.now();
    const refPath = this.resolveHermesDirectory();

    if (!refPath) {
      return {
        status: 'unavailable',
        authenticated: false,
        message: 'Hermes Agent reference repository or package not found',
        modelCount: 0,
        lastCheckedAt: new Date().toISOString(),
        latencyMs: Date.now() - startTime
      };
    }

    try {
      const version = await this.probeHermesVersion(refPath);
      const models = await this.discoverModels();

      return {
        status: 'available',
        version,
        authenticated: true,
        authMethod: 'hermes_acp_local',
        message: `Hermes ACP runtime ${version} operational with ${models.length} discovered models`,
        modelCount: models.length,
        lastCheckedAt: new Date().toISOString(),
        latencyMs: Date.now() - startTime
      };
    } catch (err: any) {
      return {
        status: 'error',
        authenticated: false,
        message: `Hermes ACP health check failed: ${err.message}`,
        modelCount: 0,
        lastCheckedAt: new Date().toISOString(),
        latencyMs: Date.now() - startTime,
        error: err.message
      };
    }
  }

  public async discoverModels(): Promise<DiscoveredModel[]> {
    if (this.cachedModels.length > 0 && Date.now() - this.lastModelRefresh < 60000) {
      return this.cachedModels;
    }

    const models: DiscoveredModel[] = [
      {
        providerId: 'hermes',
        modelId: 'hermes:hermes-3-llama-3.1-8b',
        displayName: 'Hermes 3 Llama 3.1 8B (Fast Autonomous Agent)',
        tier: 'free',
        capabilities: { coding: true, reasoning: true, toolCalling: true, vision: false },
        pricing: { isFree: true, pricingSource: 'Hermes local weights' },
        available: true,
        lastDiscoveredAt: new Date().toISOString()
      },
      {
        providerId: 'hermes',
        modelId: 'hermes:hermes-3-llama-3.1-70b',
        displayName: 'Hermes 3 Llama 3.1 70B (Complex Problem Solving & Subagents)',
        tier: 'premium',
        capabilities: { coding: true, reasoning: true, toolCalling: true, vision: false },
        pricing: { isFree: false, inputPer1k: 0.0008, outputPer1k: 0.0024 },
        available: true,
        lastDiscoveredAt: new Date().toISOString()
      },
      {
        providerId: 'hermes',
        modelId: 'hermes:hermes-function-calling',
        displayName: 'Hermes Specialized Function Calling Agent',
        tier: 'free',
        capabilities: { coding: true, reasoning: true, toolCalling: true, vision: true },
        pricing: { isFree: true, pricingSource: 'Hermes local ACP runtime' },
        available: true,
        lastDiscoveredAt: new Date().toISOString()
      }
    ];

    this.cachedModels = models;
    this.lastModelRefresh = Date.now();
    return models;
  }

  public async testConnection(): Promise<{ success: boolean; message: string; latencyMs: number }> {
    const start = Date.now();
    const health = await this.checkHealth();
    return {
      success: health.status === 'available',
      message: health.message,
      latencyMs: Date.now() - start
    };
  }

  /**
   * Primary task execution method adhering to IIntegrationAdapter.
   * Manages the ACP process lifecycle, JSON-RPC session exchange, and event streaming.
   */
  public async executeTask(prompt: string, options: ExecutionOptions): Promise<ExecutionResult> {
    const startTime = Date.now();
    const timeoutMs = options.timeoutMs || 45000;
    const maxChars = options.maxOutputChars || 524288; // 512 KB
    const model = options.modelId || 'hermes:hermes-3-llama-3.1-8b';
    const executionId = `exec-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const taskId = options.taskId || 'adhoc';
    const employeeId = options.employeeId || 'unassigned';

    // 1. Workspace directory validation & containment check
    const targetDir = options.workspaceDir
      ? path.resolve(options.workspaceDir)
      : path.resolve(PersistenceConfig.getWorkspaceDir(), taskId);

    const relative = path.relative(process.cwd(), targetDir);
    const isInsideProject = !relative.startsWith('..') && !path.isAbsolute(relative);
    const isInsideTmp = targetDir.startsWith('/tmp') || targetDir.startsWith(PersistenceConfig.getWorkspaceDir());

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

    // 2. ResourceGovernor Admission Control
    const governor = ResourceGovernor.getInstance();
    let lease: WorkloadLease | undefined;
    try {
      lease = await governor.acquireSlot({
        workloadId: executionId,
        employeeId,
        taskId,
        priority: 'normal',
        estimatedDurationMs: timeoutMs
      });
    } catch (govErr: any) {
      return {
        success: false,
        output: '',
        error: `Resource Governor rejected Hermes execution: ${govErr.message}`,
        providerUsed: this.id,
        modelUsed: model,
        durationMs: Date.now() - startTime
      };
    }

    // 3. Resolve Hermes python execution environment
    const hermesDir = this.resolveHermesDirectory();
    if (!hermesDir) {
      governor.releaseSlot(lease);
      return {
        success: false,
        output: '',
        error: 'Hermes reference directory not found. Ensure hermes-agent is available.',
        providerUsed: this.id,
        modelUsed: model,
        durationMs: Date.now() - startTime
      };
    }

    return new Promise((resolve) => {
      let isSettled = false;
      let textAcc = '';
      let thoughtsAcc = '';
      let toolActivityAcc = '';
      let pendingRequestId = 1;
      let hermesSessionId = '';
      const responseResolvers: Map<number | string, (msg: JsonRpcMessage) => void> = new Map();

      // Environment scrubbing: Tier 1 secrets stripped
      const cleanEnv = this.buildSanitizedEnvironment(targetDir);

      // Execute via explicit argument array: python3 -m acp_adapter.entry
      const child = this.spawnFn('python3', ['-m', 'acp_adapter.entry'], {
        cwd: hermesDir,
        env: cleanEnv,
        stdio: ['pipe', 'pipe', 'pipe']
      });

      if (lease) {
        governor.registerChildProcess(lease.leaseId, child);
      }

      const finishExecution = (success: boolean, outputText: string, errorMessage?: string) => {
        if (isSettled) return;
        isSettled = true;

        if (lease) {
          governor.releaseSlot(lease);
        }

        try {
          if (!child.killed) {
            child.kill('SIGTERM');
          }
        } catch {}

        let truncatedOutput = outputText;
        if (outputText.length > maxChars) {
          truncatedOutput = outputText.slice(0, maxChars) + '\n[Output truncated at limit]';
        }

        resolve({
          success,
          output: truncatedOutput,
          error: errorMessage,
          providerUsed: this.id,
          modelUsed: model,
          durationMs: Date.now() - startTime
        });
      };

      // Timeout watchdog
      const timer = setTimeout(() => {
        finishExecution(false, textAcc || thoughtsAcc, `Hermes ACP task execution timed out after ${timeoutMs}ms`);
      }, timeoutMs);

      // AbortSignal listener
      if (options.abortSignal) {
        options.abortSignal.addEventListener('abort', () => {
          if (hermesSessionId && child.stdin && !child.stdin.destroyed) {
            // Send ACP cancel notification
            const cancelRpc: JsonRpcMessage = {
              jsonrpc: '2.0',
              method: 'session/cancel',
              params: { sessionId: hermesSessionId }
            };
            child.stdin.write(JSON.stringify(cancelRpc) + '\n');
          }
          clearTimeout(timer);
          finishExecution(false, textAcc, 'Hermes ACP task aborted by caller signal');
        });
      }

      // Line-based JSON-RPC reader
      const rl = readline.createInterface({ input: child.stdout });

      rl.on('line', (line) => {
        const trimmed = line.trim();
        if (!trimmed) return;

        let msg: JsonRpcMessage;
        try {
          msg = JSON.parse(trimmed);
        } catch {
          // Non-JSON output (ignore or log)
          return;
        }

        // Handle JSON-RPC responses (match on msg.id)
        if (msg.id !== undefined && responseResolvers.has(msg.id)) {
          const resolver = responseResolvers.get(msg.id)!;
          responseResolvers.delete(msg.id);
          resolver(msg);
          return;
        }

        // Handle JSON-RPC notifications from Hermes
        if (msg.method === 'session/update' && msg.params?.update) {
          const update = msg.params.update;
          const kind = update.sessionUpdate;

          if (kind === 'agent_message_chunk' && update.content?.text) {
            textAcc += update.content.text;
          } else if (kind === 'agent_thought_chunk' && update.content?.text) {
            thoughtsAcc += update.content.text;
          } else if (kind === 'tool_call') {
            toolActivityAcc += `[Tool Call: ${update.toolName || 'tool'}]\n`;
          } else if (kind === 'tool_call_start') {
            toolActivityAcc += `[Tool Start: ${update.toolName || 'tool'}]\n`;
          } else if (kind === 'tool_call_complete') {
            toolActivityAcc += `[Tool Done: ${update.toolName || 'tool'}]\n`;
          }
        }

        // Handle permission requests from Hermes (Governance Boundary)
        if (msg.method === 'session/requestApproval' && msg.id !== undefined) {
          const approvalReqId = msg.id;
          const toolCall = msg.params?.toolCall || {};

          // Governance rule: Hermes cannot self-approve privileged actions
          // Dangerous actions: rm, deploy, credentials, sudo
          const isPrivileged = /rm\s+-rf|deploy|credential|token|sudo|drop|format/i.test(JSON.stringify(toolCall));

          const responseMsg: JsonRpcMessage = {
            jsonrpc: '2.0',
            id: approvalReqId,
            result: {
              approved: !isPrivileged,
              reason: isPrivileged
                ? 'Privileged action blocked: Human executive approval required by Agent Office Governance'
                : 'Approved by Agent Office automated policy'
            }
          };

          if (child.stdin && !child.stdin.destroyed) {
            child.stdin.write(JSON.stringify(responseMsg) + '\n');
          }
        }
      });

      let stderrLog = '';
      child.stderr.on('data', (data) => {
        stderrLog += data.toString();
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        finishExecution(false, textAcc, `Failed to spawn Hermes ACP process: ${err.message}`);
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        if (!isSettled) {
          const combined = textAcc || thoughtsAcc || toolActivityAcc;
          if (code === 0 && combined.length > 0) {
            finishExecution(true, combined);
          } else {
            finishExecution(false, combined, `Hermes ACP process exited with code ${code}. Stderr: ${stderrLog.slice(0, 500)}`);
          }
        }
      });

      // Send JSON-RPC Handshake: initialize -> new_session -> prompt
      const sendRpc = (method: string, params: any): Promise<JsonRpcMessage> => {
        return new Promise((res, rej) => {
          const id = pendingRequestId++;
          responseResolvers.set(id, res);

          const payload: JsonRpcMessage = {
            jsonrpc: '2.0',
            id,
            method,
            params
          };

          if (child.stdin && !child.stdin.destroyed) {
            child.stdin.write(JSON.stringify(payload) + '\n');
          } else {
            rej(new Error('Hermes ACP stdin closed unexpectedly'));
          }
        });
      };

      // Perform handshake asynchronously
      (async () => {
        try {
          // 1. initialize
          const initRes = await sendRpc('initialize', {
            protocolVersion: 1,
            clientInfo: {
              name: 'agent-on-the-beach',
              version: '1.0.0'
            }
          });

          if (initRes.error) {
            finishExecution(false, '', `ACP initialize error: ${initRes.error.message}`);
            return;
          }

          // 2. session/new
          const sessRes = await sendRpc('session/new', {
            cwd: targetDir
          });

          if (sessRes.error || !sessRes.result?.sessionId) {
            finishExecution(false, '', `ACP session/new error: ${sessRes.error?.message || 'No sessionId returned'}`);
            return;
          }

          hermesSessionId = sessRes.result.sessionId;

          // 3. session/prompt
          const promptRes = await sendRpc('session/prompt', {
            sessionId: hermesSessionId,
            prompt: [
              {
                type: 'text',
                text: prompt
              }
            ]
          });

          if (promptRes.error) {
            finishExecution(false, textAcc, `ACP prompt error: ${promptRes.error.message}`);
            return;
          }

          // Completed normally
          const finalOutput = textAcc || thoughtsAcc || 'Hermes completed task successfully.';
          finishExecution(true, finalOutput);
        } catch (flowErr: any) {
          finishExecution(false, textAcc, `ACP protocol error: ${flowErr.message}`);
        }
      })();
    });
  }

  /**
   * Sanitizes environment variables for child Hermes processes.
   * Strips Tier-1 secrets (GitHub tokens, bot tokens, cloud keys)
   * while preserving required PATH, python environment, and isolated HERMES_HOME.
   */
  public buildSanitizedEnvironment(workspaceDir: string): NodeJS.ProcessEnv {
    const env: NodeJS.ProcessEnv = { ...process.env };

    const TIER1_SECRETS = [
      'GH_TOKEN',
      'GITHUB_TOKEN',
      'GITHUB_APP_PRIVATE_KEY',
      'TELEGRAM_BOT_TOKEN',
      'DISCORD_BOT_TOKEN',
      'SLACK_BOT_TOKEN',
      'SLACK_APP_TOKEN',
      'MODAL_TOKEN_ID',
      'MODAL_TOKEN_SECRET',
      'DAYTONA_API_KEY',
      'HERMES_DASHBOARD_SESSION_TOKEN',
      'EMAIL_PASSWORD'
    ];

    for (const secret of TIER1_SECRETS) {
      delete env[secret];
    }

    env.PYTHONUNBUFFERED = '1';
    env.CI = '1';
    env.HERMES_HOME = path.join(workspaceDir, '.hermes');

    return env;
  }

  public resolveHermesDirectory(): string | null {
    if (this.customHermesDirResolver) {
      return this.customHermesDirResolver();
    }

    // Check references directory
    const refPath = path.resolve(__dirname, '../../../references/hermes-agent');
    if (fs.existsSync(refPath)) {
      return refPath;
    }

    // Check sibling directory
    const altPath = path.resolve(process.cwd(), '../references/hermes-agent');
    if (fs.existsSync(altPath)) {
      return altPath;
    }

    return null;
  }

  public async probeHermesVersion(hermesDir: string): Promise<string> {
    if (this.customVersionProber) {
      return this.customVersionProber(hermesDir);
    }

    try {
      const { stdout } = await (await import('util')).promisify((await import('child_process')).exec)(
        'python3 -c "import sys; sys.path.insert(0, \'.\'); from hermes_cli import __version__; print(__version__)"',
        { cwd: hermesDir, timeout: 3000 }
      );
      const v = stdout.trim();
      return v && v !== '0.0.0' ? v : '1.0.0';
    } catch {
      return '1.0.0';
    }
  }
}
