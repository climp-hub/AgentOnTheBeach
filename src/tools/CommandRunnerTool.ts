import { exec } from 'child_process';
import path from 'path';
import { promisify } from 'util';
import { ITool, ToolResult } from './ITool';

const execAsync = promisify(exec);

export class CommandRunnerTool implements ITool {
  public name = 'command_runner';
  public description = 'Execute shell and testing commands in the project workspace directory.';
  private defaultCwd: string;

  constructor(defaultCwd?: string) {
    this.defaultCwd = defaultCwd || path.join(process.cwd(), 'workspace');
  }

  async execute(params: { command: string; cwd?: string; timeoutMs?: number }): Promise<ToolResult> {
    if (!params.command) {
      return { success: false, output: '', error: 'Command string is required.' };
    }

    const workingDir = params.cwd ? path.resolve(this.defaultCwd, params.cwd) : this.defaultCwd;

    try {
      const { stdout, stderr } = await execAsync(params.command, {
        cwd: workingDir,
        timeout: params.timeoutMs || 30000,
        env: { ...process.env, NODE_ENV: 'test' }
      });

      const combined = `${stdout || ''}${stderr ? `\n[STDERR]\n${stderr}` : ''}`.trim();
      return {
        success: true,
        output: combined || '(Command completed with no output)',
        data: { stdout, stderr, cwd: workingDir }
      };
    } catch (err: any) {
      return {
        success: false,
        output: err.stdout || '',
        error: `Command failed (exit code ${err.code || 1}): ${err.message}\n${err.stderr || ''}`.trim(),
        data: { code: err.code, stderr: err.stderr }
      };
    }
  }
}

