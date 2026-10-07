export interface ToolResult {
  success: boolean;
  output: string;
  error?: string;
  data?: any;
}

export interface ITool {
  name: string;
  description: string;
  execute(params: Record<string, any>): Promise<ToolResult>;
}

