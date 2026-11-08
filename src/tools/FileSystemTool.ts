import fs from 'fs/promises';
import path from 'path';
import { ITool, ToolResult } from './ITool';
import { PersistenceConfig } from '../core/PersistenceConfig';

export class FileSystemTool implements ITool {
  public name = 'file_system';
  public description = 'Read, write, and inspect project source files on disk.';
  private readonly explicitBaseDir?: string;

  constructor(baseDir?: string) {
    this.explicitBaseDir = baseDir;
  }

  /** Explicit base dir, else the configured workspace root (default <cwd>/workspace). */
  private get baseDir(): string {
    return this.explicitBaseDir || PersistenceConfig.getWorkspaceDir();
  }

  async execute(params: { action: 'write' | 'read' | 'list'; filePath?: string; content?: string }): Promise<ToolResult> {
    try {
      await fs.mkdir(this.baseDir, { recursive: true });

      if (params.action === 'write') {
        if (!params.filePath || params.content === undefined) {
          return { success: false, output: '', error: 'filePath and content are required for write action.' };
        }

        const fullPath = path.resolve(this.baseDir, params.filePath);
        // Ensure within baseDir or subdirectories
        await fs.mkdir(path.dirname(fullPath), { recursive: true });
        await fs.writeFile(fullPath, params.content, 'utf8');

        return {
          success: true,
          output: `Successfully wrote ${params.content.length} characters to ${params.filePath}`,
          data: { path: params.filePath, bytes: params.content.length }
        };
      }

      if (params.action === 'read') {
        if (!params.filePath) {
          return { success: false, output: '', error: 'filePath is required for read action.' };
        }

        const fullPath = path.resolve(this.baseDir, params.filePath);
        const content = await fs.readFile(fullPath, 'utf8');
        return {
          success: true,
          output: content,
          data: { path: params.filePath }
        };
      }

      if (params.action === 'list') {
        const targetDir = params.filePath ? path.resolve(this.baseDir, params.filePath) : this.baseDir;
        const entries = await fs.readdir(targetDir, { withFileTypes: true });
        const list = entries.map(e => `${e.isDirectory() ? '[DIR] ' : '[FILE]'} ${e.name}`).join('\n');
        return {
          success: true,
          output: list || '(empty directory)',
          data: entries.map(e => ({ name: e.name, isDir: e.isDirectory() }))
        };
      }

      return { success: false, output: '', error: `Unsupported action: ${params.action}` };
    } catch (err: any) {
      return { success: false, output: '', error: err.message };
    }
  }
}

