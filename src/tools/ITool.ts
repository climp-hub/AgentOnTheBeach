export interface ToolResult {
  success: boolean;
  output: string;
  error?: string;
  data?: any;
}

export interface ITool {
  name: string;
  description: string;
  isActiveTesting?: boolean;
  requiredPermission?: string;
  execute(params: Record<string, any>): Promise<ToolResult>;
}


