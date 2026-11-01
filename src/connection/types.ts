/**
 * Phase S.0: AI Provider Account Connection & Authentication Center Types
 */

import { DiscoveredModel } from '../integrations/types';

export type ProviderId = 'antigravity' | 'claude_code' | 'opencode';

export type ProviderConnectionStatus =
  | 'not_installed'
  | 'not_connected'
  | 'auth_required'
  | 'connecting'
  | 'connected'
  | 'connection_failed'
  | 'unavailable';

export interface ProviderCapabilities {
  coding: boolean;
  reasoning: boolean;
  toolCalling: boolean;
  subagentExecution: boolean;
  vision: boolean;
  streaming: boolean;
  structuredOutput: boolean;
  costAccounting: boolean;
}

export interface ProviderValidationResult {
  success: boolean;
  message: string;
  timestamp: string;
  latencyMs: number;
  modelId?: string;
  providerIdentity?: string;
  isLive: boolean;
  error?: string;
}

export interface ProviderAccountInfo {
  providerId: ProviderId;
  displayName: string;
  description: string;
  status: ProviderConnectionStatus;
  version?: string;
  executablePath?: string;
  authenticated: boolean;
  authMethod?: string;
  accountIdentifier?: string; // e.g. masked email, username, or key fingerprint
  availableModels: DiscoveredModel[];
  modelCount: number;
  capabilities: ProviderCapabilities;
  lastHealthCheck?: string;
  latencyMs?: number;
  lastValidationResult?: ProviderValidationResult;
  error?: string;
  supportedAuthTypes: ('api_key' | 'oauth_cli' | 'local_runtime' | 'environment')[];
  requiresManualOAuth?: boolean;
  manualOAuthInstructions?: string;
  runtimeVsProviderNote?: string;
}

export interface InitiateAuthOptions {
  apiKey?: string;
  accountLabel?: string;
  customEndpoint?: string;
}

export interface InitiateAuthResult {
  success: boolean;
  status: ProviderConnectionStatus;
  message: string;
  requiresManualOAuth?: boolean;
  oauthUrl?: string;
  instructions?: string;
}

export interface IProviderAuthAdapter {
  readonly id: ProviderId;
  readonly displayName: string;
  readonly description: string;
  readonly supportedAuthTypes: ('api_key' | 'oauth_cli' | 'local_runtime' | 'environment')[];

  detectInstallation(): Promise<{ installed: boolean; version?: string; path?: string }>;
  checkAuthStatus(): Promise<{ authenticated: boolean; authMethod?: string; accountIdentifier?: string; message?: string }>;
  initiateAuth(options?: InitiateAuthOptions): Promise<InitiateAuthResult>;
  retrieveAvailableModels(): Promise<DiscoveredModel[]>;
  retrieveCapabilities(): ProviderCapabilities;
  validateConnection(options?: { live?: boolean; timeoutMs?: number }): Promise<ProviderValidationResult>;
  disconnect(options?: { confirmRevoke?: boolean }): Promise<{ success: boolean; message: string }>;
  getAccountInfo(): Promise<ProviderAccountInfo>;
}

