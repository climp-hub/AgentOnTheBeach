import path from 'path';
import { ITool, ToolResult } from './ITool';
import { SecureExecutionRuntime, ExecutionPolicy } from '../core/SecureExecutionRuntime';
import { PersistenceConfig } from '../core/PersistenceConfig';

export interface CommandRunnerParams extends ExecutionPolicy {
  command: string;
  cwd?: string;
  timeoutMs?: number;
  taskId?: string;
  engagementId?: string;
  employeeId?: string;
}

export class CommandRunnerTool implements ITool {
  public name = 'command_runner';
  public description = 'Execute shell and testing commands in an isolated ephemeral container sandbox.';
  private readonly explicitDefaultCwd?: string;

  /** Explicit default cwd, else the configured workspace root (default <cwd>/workspace). */
  public get defaultCwd(): string {
    return this.explicitDefaultCwd || PersistenceConfig.getWorkspaceDir();
  }

  constructor(defaultCwd?: string) {
    this.explicitDefaultCwd = defaultCwd;
  }

  async execute(params: CommandRunnerParams): Promise<ToolResult> {
    if (!params.command) {
      return { success: false, output: '', error: 'Command string is required.' };
    }

    try {
      const runtime = SecureExecutionRuntime.getInstance();
      const result = await runtime.executeCommand(params.command, {
        cwd: params.cwd,
        taskId: params.taskId,
        timeoutMs: params.timeoutMs,
        allowNetwork: params.allowNetwork,
        isAuthorizedActiveTesting: params.isAuthorizedActiveTesting,
        maxCpu: params.maxCpu,
        maxMemory: params.maxMemory,
        pidsLimit: params.pidsLimit,
        image: params.image,
        abortSignal: params.abortSignal
      });

      return {
        success: result.success,
        output: result.output,
        error: result.error,
        data: {
          exitCode: result.exitCode,
          stdout: result.stdout,
          stderr: result.stderr,
          artifacts: result.artifacts,
          isolated: result.isolated,
          policy: result.policy,
          durationMs: result.durationMs,
          cancellationRequested: result.cancellationRequested,
          cancellationConfirmed: result.cancellationConfirmed
        }
      };
    } catch (err: any) {
      return {
        success: false,
        output: '',
        error: `Sandbox execution failed: ${err.message}`,
        data: { error: err.message }
      };
    }
  }
}
