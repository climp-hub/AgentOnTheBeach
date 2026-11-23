export const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models';

export const ROLE_MODELS = {
  executive: ['openai/gpt-6.2-sol', 'anthropic/claude-opus-5.5', 'google/gemini-4-neon'],
  engineering: ['anthropic/claude-opus-5.5', 'openai/gpt-6.2-sol', 'deepseek/deepseek-v4.1-flash-1017'],
  research: ['google/gemini-4-neon', 'openai/gpt-6.2-sol', 'deepseek/deepseek-v4.1-flash-1017'],
  workforce: ['deepseek/deepseek-v4.1-flash-1017', 'google/gemini-4-neon', 'openai/gpt-6.2-sol'],
  review: ['google/gemini-4-neon', 'openai/gpt-6.2-sol', 'anthropic/claude-opus-5.5'],
} as const;

export type ModelRole = keyof typeof ROLE_MODELS;
export const APPROVED_MODELS = [...new Set(Object.values(ROLE_MODELS).flat())];
export type ApprovedModel = typeof APPROVED_MODELS[number];

export function getConversationModelRole(employeeId: string, department: string): Exclude<ModelRole, 'review'> {
  if (employeeId === 'mgr-ava') return 'executive';
  if (department === 'Research & Threat Intelligence') return 'research';
  if (department.includes('Engineering')) return 'engineering';
  return 'workforce';
}

export interface OpenRouterModelMetadata {
  id: ApprovedModel;
  reference: string;
  contextTokens: number;
  completionTokens: number;
  inputUsdPerToken: number;
  outputUsdPerToken: number;
  tools: boolean;
  structuredOutputs: boolean;
  enabled: boolean;
}

interface CatalogueModel {
  id: string;
  context_length?: number;
  top_provider?: { max_completion_tokens?: number };
  supported_parameters?: string[];
  pricing?: { prompt?: string; completion?: string };
}

export class OpenRouterModelRegistry {
  private models: OpenRouterModelMetadata[] = [];
  private refreshedAt = 0;
  private pending?: Promise<OpenRouterModelMetadata[]>;

  constructor(private readonly fetchCatalogue: typeof fetch = fetch) {}

  public async refresh(): Promise<OpenRouterModelMetadata[]> {
    if (Date.now() - this.refreshedAt < 300_000) return this.models;
    this.pending ??= this.load().finally(() => { this.pending = undefined; });
    return this.pending;
  }

  private async load(): Promise<OpenRouterModelMetadata[]> {
    const response = await this.fetchCatalogue(OPENROUTER_MODELS_URL, { signal: AbortSignal.timeout(8_000) });
    if (!response.ok) throw new Error('OpenRouter catalogue unavailable');
    const { data } = await response.json() as { data: CatalogueModel[] };
    this.models = APPROVED_MODELS.map(id => {
      const model = data.find(entry => entry.id === id);
      const tools = model?.supported_parameters?.includes('tools') === true;
      const structuredOutputs = model?.supported_parameters?.includes('structured_outputs') === true;
      const contextTokens = model?.context_length ?? 0;
      const completionTokens = model?.top_provider?.max_completion_tokens ?? 0;
      const inputUsdPerToken = Number(model?.pricing?.prompt ?? NaN);
      const outputUsdPerToken = Number(model?.pricing?.completion ?? NaN);
      const enabled = tools && structuredOutputs && contextTokens > 0 && completionTokens > 0
        && [inputUsdPerToken, outputUsdPerToken].every(price => Number.isFinite(price) && price >= 0);
      return { id, reference: `openrouter/${id}`, contextTokens, completionTokens,
        inputUsdPerToken, outputUsdPerToken, tools, structuredOutputs, enabled };
    });
    this.refreshedAt = Date.now();
    return this.models;
  }
}
