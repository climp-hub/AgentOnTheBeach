export interface GenerateOptions {
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
  agentId?: string;
  taskId?: string;
  abortSignal?: AbortSignal;
  timeoutMs?: number;
}

export interface ProviderHealth {
  status: 'available' | 'unavailable' | 'unconfigured';
  message?: string;
  latencyMs?: number;
  checkedAt: string;
}

export interface ILlmProvider {
  name: string;
  model?: string;
  generate(prompt: string, options?: GenerateOptions): Promise<string>;
  getHealth?(): Promise<ProviderHealth>;
}
