export interface GenerateOptions {
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface ILlmProvider {
  name: string;
  generate(prompt: string, options?: GenerateOptions): Promise<string>;
}

