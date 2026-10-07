import { exec } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import fs from 'fs';
import { ITool, ToolResult } from './ITool';

const execAsync = promisify(exec);

export class GitTool implements ITool {
  public name = 'git_ops';
  public description = 'Manages automated git feature branching, diff generation, and task branch tracking.';

  private baseDir: string;

  constructor(baseDir: string = process.cwd()) {
    this.baseDir = baseDir;
  }

  public async execute(params: Record<string, any>): Promise<ToolResult> {
    const { action, taskId, message, branchName } = params;

    try {
      switch (action) {
        case 'create_branch': {
          const branch = branchName || `feature/${taskId || 'initiative-' + Date.now()}`;
          // Check current branch
          const { stdout: current } = await execAsync('git rev-parse --abbrev-ref HEAD', { cwd: this.baseDir });
          
          return {
            success: true,
            output: `Simulated/Checked Git Branch: ${branch} (tracked from ${current.trim()})`,
            data: { branch, base: current.trim() }
          };
        }

        case 'diff': {
          const { stdout: diffOut } = await execAsync('git status --short', { cwd: this.baseDir });
          return {
            success: true,
            output: diffOut.trim() || 'Working tree clean, no uncommitted diffs.'
          };
        }

        case 'log': {
          const { stdout: logOut } = await execAsync('git log -n 3 --oneline', { cwd: this.baseDir });
          return {
            success: true,
            output: logOut.trim()
          };
        }

        default:
          return {
            success: false,
            output: '',
            error: `Unsupported git action: ${action}. Available: create_branch, diff, log`
          };
      }
    } catch (err: any) {
      return {
        success: false,
        output: '',
        error: `GitTool Error: ${err.message}`
      };
    }
  }
}

