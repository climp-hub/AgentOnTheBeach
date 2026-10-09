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
}
