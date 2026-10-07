import { ITool, ToolResult } from './ITool';
import { FileSystemTool } from './FileSystemTool';
import { CommandRunnerTool } from './CommandRunnerTool';

export class ToolRegistry {
  private static tools: Map<string, ITool> = new Map();

  static {
    this.register(new FileSystemTool());
    this.register(new CommandRunnerTool());
  }

  static register(tool: ITool): void {
    this.tools.set(tool.name, tool);
  }

  static get(name: string): ITool | undefined {
    return this.tools.get(name);
  }

  static getAll(): ITool[] {
    return Array.from(this.tools.values());
  }

  static async execute(toolName: string, params: Record<string, any>): Promise<ToolResult> {
    const tool = this.tools.get(toolName);
    if (!tool) {
      return { success: false, output: '', error: `Tool "${toolName}" not found in registry.` };
    }
    return await tool.execute(params);
  }
}

