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
  | 'mock';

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
  engagementId?: string;
  workspaceDir?: string;
  timeoutMs?: number;
  maxOutputChars?: number;
  modelId?: string;
  systemPrompt?: string;
  abortSignal?: AbortSignal;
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

