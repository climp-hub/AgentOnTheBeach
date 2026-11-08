import path from 'path';
import fs from 'fs';

export class PersistenceConfig {
  private static customDataDir: string | null = null;

  public static getDataDir(): string {
    if (this.customDataDir) {
      return this.customDataDir;
    }
    if (process.env.AGENT_DATA_DIR) {
      return path.resolve(process.env.AGENT_DATA_DIR);
    }
    return path.resolve(process.cwd(), 'data');
  }

  public static setDataDir(dir: string | null): void {
    this.customDataDir = dir ? path.resolve(dir) : null;
    if (this.customDataDir && !fs.existsSync(this.customDataDir)) {
      fs.mkdirSync(this.customDataDir, { recursive: true });
    }
  }

  public static getFilePath(filename: string): string {
    const dir = this.getDataDir();
    return path.resolve(dir, filename);
  }

  public static resetDataDir(): void {
    this.customDataDir = null;
  }

  /**
   * Root directory for generated workspace artifacts (task outputs, engagement deliverables,
   * improvement staging, sandbox mounts). Default: `<cwd>/workspace` (unchanged production
   * behavior). Override with AGENT_WORKSPACE_DIR (used by tests to keep artifacts in a
   * per-suite temporary directory). Resolved on every call so the override is always honored.
   */
  public static getWorkspaceDir(): string {
    if (process.env.AGENT_WORKSPACE_DIR) {
      return path.resolve(process.env.AGENT_WORKSPACE_DIR);
    }
    return path.resolve(process.cwd(), 'workspace');
  }

  /**
   * Destination of the human-readable design decisions log. Default:
   * `<cwd>/docs/DESIGN_DECISIONS.md` (unchanged production behavior). Override with
   * DESIGN_DECISIONS_DOC_PATH; DesignIntelligenceService also accepts an explicit path.
   */
  public static getDesignDecisionsDocPath(): string {
    if (process.env.DESIGN_DECISIONS_DOC_PATH) {
      return path.resolve(process.env.DESIGN_DECISIONS_DOC_PATH);
    }
    return path.resolve(process.cwd(), 'docs', 'DESIGN_DECISIONS.md');
  }
}
