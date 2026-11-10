/**
 * Phase K: Integration Architecture & Model Routing Types
 */

export type IntegrationId =
  | 'opencode'
  | 'claude_code'
  | 'omnirouter_gateway'
  | 'gemini'
  | 'anthropic'
  | 'ollama'
  | 'mock'
  | 'hermes';

export type IntegrationStatus =
  | 'installed'
  | 'available'
  | 'authenticated'
  | 'unauthenticated'
  | 'misconfigured'
  | 'unavailable'
  | 'error';

export type ModelTier = 'free' | 'premium' | 'unknown';

export interface DiscoveredModel {
  providerId: IntegrationId | string;
  modelId: string;
  displayName: string;
  tier: ModelTier;
  contextWindow?: number;
  capabilities: {
    coding: boolean;
    reasoning: boolean;
    toolCalling: boolean;
    vision: boolean;
  };
  pricing?: {
    inputPer1k?: number;
    outputPer1k?: number;
    isFree: boolean;
    pricingSource?: string;
  };
  available: boolean;
  lastDiscoveredAt: string;
  /** Value passed to the provider CLI's model flag (e.g. Claude Code `--model sonnet`). */
  cliSelector?: string;
  aliases?: string[];
  /** Why this model is listed as available (what was actually verified). */
  availabilityEvidence?: string;
}

export type BillingMode = 'claude_subscription' | 'anthropic_api_key' | 'unknown';

/** Per-model usage exactly as reported by the provider CLI (undefined = not reported). */
export interface ModelUsageEntry {
  modelId: string;
  /** primary = the model that served the request; auxiliary = provider side requests (e.g. Claude Code's Haiku call). */
  role: 'primary' | 'auxiliary';
  inputTokens?: number;
  outputTokens?: number;
  cacheReadInputTokens?: number;
  cacheCreationInputTokens?: number;
  /** Provider-reported per-model cost estimate (list-price equivalent), not a charge. */
  reportedCostUsd?: number;
}

export interface ProviderUsageReport {
  source: 'claude_code_cli_json';
  /** Selection forwarded to the CLI; undefined means the CLI default was used. */
  requestedModel?: string;
  /** Model observed in execution metadata; undefined when the provider did not report it. */
  executedModel?: string;
  modelMismatch: boolean;
  models: ModelUsageEntry[];
  usageMetadataComplete: boolean;
  estimate: {
    totalCostUsd?: number;
    basis: 'api_list_price_equivalent';
    reportedBy: 'claude_code_total_cost_usd';
  };
  /** Actual provider charges are never observable from the CLI. */
  billing: {
    mode: BillingMode;
    isActualProviderCharge: false;
    actualChargeUsd: null;
    note: string;
  };
}

export interface IntegrationHealthResult {
  status: IntegrationStatus;
  version?: string;
  endpoint?: string;
  authenticated: boolean;
  authMethod?: string;
  message: string;
  modelCount: number;
  lastCheckedAt: string;
  latencyMs?: number;
  error?: string;
}

export interface IntegrationConfig {
  id: IntegrationId;
  enabled: boolean;
  endpoint?: string;
  authType: 'api_key' | 'oauth_cli' | 'local_daemon' | 'none';
  maskedApiKey?: string;
  hasCredentials: boolean;
  customSettings?: Record<string, any>;
}

export interface ExecutionOptions {
  taskId?: string;
  employeeId?: string;
  engagementId?: string;
  workspaceDir?: string;
  timeoutMs?: number;
  maxOutputChars?: number;
  modelId?: string;
  systemPrompt?: string;
  abortSignal?: AbortSignal;
  /**
   * Claude Code `--max-budget-usd`. Soft stop only: the CLI checks it after a turn
   * completes, so a single request can exceed it (observed: $0.254 against $0.25).
   */
  maxBudgetUsd?: number;
}

export interface ExecutionResult {
  success: boolean;
  output: string;
  error?: string;
  modelUsed?: string;
  providerUsed: IntegrationId;
  durationMs: number;
  tokensUsed?: {
    input?: number;
    output?: number;
    total?: number;
  };
  estimatedCostCents?: number;
  isTruncated?: boolean;
  /** Selection forwarded to the provider (Claude Code: --model value; undefined = CLI default). */
  requestedModel?: string;
  /** Structured provider usage, estimate and billing labels (Claude Code only). */
  usage?: ProviderUsageReport;
  /** How the run ended; distinguishes interrupted runs whose usage is unknown. */
  outcome?: 'completed' | 'failed' | 'interrupted' | 'not_started';
}

export interface IIntegrationAdapter {
  readonly id: IntegrationId;
  readonly displayName: string;
  readonly description: string;

  checkHealth(): Promise<IntegrationHealthResult>;
  discoverModels(): Promise<DiscoveredModel[]>;
  testConnection(): Promise<{ success: boolean; message: string; latencyMs: number }>;
  executeTask?(prompt: string, options: ExecutionOptions): Promise<ExecutionResult>;
  disconnect?(): Promise<void>;
}

export interface BudgetConfig {
  monthlyBudgetCents: number;
  spentMonthToDateCents: number;
  perTaskCapCents: number;
  allowPremiumModels: boolean;
  requireApprovalAboveCents: number;
}

