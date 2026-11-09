import { spawnSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import { ITool, ToolResult } from './ITool';

export class UiUxSearchTool implements ITool {
  public name = 'ui_ux_search';
  public description = 'Search offline design intelligence database (79+ UI styles, 192 color palettes, 119+ UX rules) without network requests.';
  public isActiveTesting = false;
  public requiredPermission = 'ui-design';

  private scriptPath: string;

  constructor(customScriptPath?: string) {
    this.scriptPath = customScriptPath || path.resolve(process.cwd(), 'vendor/tools/ui_ux_search/scripts/search.py');
  }

  async execute(params: {
    query: string;
    domain?: string;
    maxResults?: number;
    designSystem?: boolean;
    variance?: number;
    motion?: number;
    density?: number;
    projectName?: string;
  }): Promise<ToolResult> {
    if (!params.query || typeof params.query !== 'string' || params.query.trim().length === 0) {
      return {
        success: false,
        output: '',
        error: 'Search query is required and must be a non-empty string.'
      };
    }

    if (!fs.existsSync(this.scriptPath)) {
      return {
        success: false,
        output: '',
        error: `UI/UX search script not found at ${this.scriptPath}`
      };
    }

    const args = [this.scriptPath, '--json'];

    if (params.designSystem) {
      args.push('--design-system');
      if (params.projectName && typeof params.projectName === 'string') {
        args.push('--project-name', params.projectName);
      }
      if (params.variance && Number.isInteger(params.variance) && params.variance >= 1 && params.variance <= 10) {
        args.push('--variance', String(params.variance));
      }
      if (params.motion && Number.isInteger(params.motion) && params.motion >= 1 && params.motion <= 10) {
        args.push('--motion', String(params.motion));
      }
      if (params.density && Number.isInteger(params.density) && params.density >= 1 && params.density <= 10) {
        args.push('--density', String(params.density));
      }
    } else {
      if (params.domain && typeof params.domain === 'string') {
        const allowedDomains = ['style', 'color', 'chart', 'landing', 'product', 'ux', 'typography', 'icons', 'gsap', 'react', 'web', 'google-fonts'];
        if (allowedDomains.includes(params.domain)) {
          args.push('--domain', params.domain);
        }
      }

      if (params.maxResults && Number.isInteger(params.maxResults) && params.maxResults > 0 && params.maxResults <= 20) {
        args.push('--max-results', String(params.maxResults));
      }
    }

    // Pass query as positional argument
    args.push(params.query.trim());

    try {
      const result = spawnSync('python3', args, {
        cwd: path.dirname(this.scriptPath),
        timeout: 10000,
        encoding: 'utf8'
      });

      if (result.error) {
        return {
          success: false,
          output: '',
          error: `Execution error: ${result.error.message}`
        };
      }

      if (result.status !== 0) {
        return {
          success: false,
          output: result.stdout || '',
          error: result.stderr || `search.py exited with code ${result.status}`
        };
      }

      try {
        const parsed = JSON.parse(result.stdout);
        return {
          success: true,
          output: result.stdout,
          data: parsed
        };
      } catch {
        return {
          success: true,
          output: result.stdout
        };
      }
    } catch (err: any) {
      return {
        success: false,
        output: '',
        error: `Failed to execute UI/UX search: ${err.message}`
      };
    }
  }
}

