/**
 * Phase S.0 & Native Auth Extension: AI Provider Account Connection & Authentication Center Types
 */

import { DiscoveredModel, ProviderUsageReport } from '../integrations/types';

export type ProviderId = 'antigravity' | 'claude_code' | 'opencode' | 'hermes';

/**
 * 11-State Provider Authentication State Model
 */
export type CanonicalProviderStatus =
  | 'NOT_INSTALLED'
  | 'INSTALLED'
  | 'NOT_AUTHENTICATED'
  | 'AUTHENTICATION_REQUIRED'
  | 'AUTHENTICATING'
  | 'WAITING_FOR_BROWSER'
  | 'WAITING_FOR_AUTHORIZATION_CODE'
  | 'CONNECTED'
  | 'CONNECTION_FAILED'
  | 'SESSION_EXPIRED'
  | 'DISCONNECTED';

export type ProviderConnectionStatus =
  | 'not_installed'
  | 'not_connected'
  | 'auth_required'
  | 'connecting'
  | 'connected'
  | 'connection_failed'
  | 'unavailable'
  | CanonicalProviderStatus;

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
  /** Executed model as reported by provider metadata (never a hardcoded guess). */
  modelId?: string;
  /** Selection forwarded to the provider; undefined = provider default. */
  requestedModel?: string;
  /** Provider-reported usage, estimate and billing labels for live requests. */
  usage?: ProviderUsageReport;
  providerIdentity?: string;
  isLive: boolean;
  error?: string;
  rawResponse?: string;
  sanitizedDiagnostic?: string;
  validationKind?: 'live_model_request' | 'cli_reachability' | 'api_key_check' | 'auth_check';
}

export interface ProviderInstallInstructions {
  linuxMac: string;
  windows: string;
  docsUrl: string;
}

export interface ProviderAccountInfo {
  providerId: ProviderId;
  displayName: string;
  description: string;
  status: ProviderConnectionStatus;
  canonicalStatus: CanonicalProviderStatus;
  installationStatus: 'NOT_INSTALLED' | 'INSTALLED';
  authenticationStatus:
    | 'NOT_AUTHENTICATED'
    | 'AUTHENTICATION_REQUIRED'
    | 'AUTHENTICATING'
    | 'WAITING_FOR_BROWSER'
    | 'WAITING_FOR_AUTHORIZATION_CODE'
    | 'CONNECTED'
    | 'SESSION_EXPIRED';
  version?: string;
  executablePath?: string;
  authenticated: boolean;
  authMethod?: string;
  accountIdentifier?: string; // e.g. masked email, username, or key fingerprint
  accountIdentity?: string; // Safely extracted user email / account name
  organization?: string; // Account organization or project name
  availableModels: DiscoveredModel[];
  modelCount: number;
  capabilities: ProviderCapabilities;
  lastHealthCheck?: string;
  latencyMs?: number;
  lastValidationResult?: ProviderValidationResult;
  lastConnectionTest?: ProviderValidationResult;
  error?: string;
  supportedAuthTypes: ('api_key' | 'oauth_cli' | 'local_runtime' | 'environment')[];
  requiresManualOAuth?: boolean;
  manualOAuthInstructions?: string;
  installInstructions?: ProviderInstallInstructions;
  runtimeVsProviderNote?: string;
  activeAuthSessionId?: string;
}

export interface InitiateAuthOptions {
  apiKey?: string;
  accountLabel?: string;
  customEndpoint?: string;
  interactiveTerminal?: boolean;
}

export interface InitiateAuthResult {
  success: boolean;
  status: ProviderConnectionStatus;
  canonicalStatus?: CanonicalProviderStatus;
  message: string;
  requiresManualOAuth?: boolean;
  oauthUrl?: string;
  instructions?: string;
  sessionId?: string;
}

// BUG-002: no 'terminal' action — the server never starts an interactive CLI shell.
export type AuthTerminalAction = 'login' | 'logout' | 'status';

export interface AuthTerminalSessionInfo {
  sessionId: string;
  providerId: ProviderId;
  action: AuthTerminalAction;
  isRunning: boolean;
  createdAt: string;
  lastActivityAt: number;
  authUrl?: string;
  exitCode?: number | null;
  recentOutput?: string;
}

export interface AuthTerminalStartResult {
  success: boolean;
  sessionId?: string;
  providerId: ProviderId;
  action: AuthTerminalAction;
  status: CanonicalProviderStatus;
  initialOutput?: string;
  authUrl?: string;
  error?: string;
}

export interface IProviderAuthAdapter {
  readonly id: ProviderId;
  readonly displayName: string;
  readonly description: string;
  readonly supportedAuthTypes: ('api_key' | 'oauth_cli' | 'local_runtime' | 'environment')[];

  detectInstallation(): Promise<{ installed: boolean; version?: string; path?: string }>;
  checkAuthStatus(): Promise<{
    authenticated: boolean;
    authMethod?: string;
    accountIdentifier?: string;
    accountIdentity?: string;
    organization?: string;
    message?: string;
    canonicalStatus?: CanonicalProviderStatus;
  }>;
  initiateAuth(options?: InitiateAuthOptions): Promise<InitiateAuthResult>;
  retrieveAvailableModels(): Promise<DiscoveredModel[]>;
  retrieveCapabilities(): ProviderCapabilities;
  validateConnection(options?: { live?: boolean; timeoutMs?: number; model?: string }): Promise<ProviderValidationResult>;
  disconnect(options?: { confirmRevoke?: boolean }): Promise<{ success: boolean; message: string }>;
  getAccountInfo(): Promise<ProviderAccountInfo>;
  getInstallInstructions?(): ProviderInstallInstructions;
}

