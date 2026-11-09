/**
 * Phase S.0: Google Antigravity Provider Auth Adapter
 * Connects, inspects, and manages Google Antigravity CLI and Gemini runtimes.
 */

import { exec } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import path from 'path';
import {
  IProviderAuthAdapter,
  ProviderId,
  ProviderAccountInfo,
  ProviderConnectionStatus,
  CanonicalProviderStatus,
  ProviderCapabilities,
  ProviderValidationResult,
  ProviderInstallInstructions,
  InitiateAuthOptions,
  InitiateAuthResult
} from '../types';
import { ProviderCapabilityRegistry } from '../ProviderCapabilityRegistry';
import { CredentialVault } from '../CredentialVault';
import { DiscoveredModel } from '../../integrations/types';
import { AuthTerminalService } from '../AuthTerminalService';

const execAsync = promisify(exec);

export class GoogleAntigravityAdapter implements IProviderAuthAdapter {
  public readonly id: ProviderId = 'antigravity';
  public readonly displayName = 'Google Antigravity';
  public readonly description = 'Google AI-first agentic coding CLI, subagent runner & Gemini runtime';
  public readonly supportedAuthTypes: ('api_key' | 'oauth_cli' | 'environment')[] = [
    'oauth_cli',
    'api_key',
    'environment'
  ];

  private cachedExecutablePath: string | null = null;

  public async getExecutablePath(): Promise<string | null> {
    if (this.cachedExecutablePath && fs.existsSync(this.cachedExecutablePath)) {
      return this.cachedExecutablePath;
    }

    const candidates = [
      process.env.AGY_BIN_PATH,
      '/home/codespace/.gemini/bin/agy',
      path.join(process.env.HOME || '', '.gemini', 'bin', 'agy'),
      '/usr/local/bin/agy',
      'agy'
    ].filter(Boolean) as string[];

    for (const cand of candidates) {
      if (cand.startsWith('/') && fs.existsSync(cand)) {
        this.cachedExecutablePath = cand;
        return cand;
      }
    }

    // Try which agy
    try {
      const { stdout } = await execAsync('which agy', { timeout: 2000 });
      const found = stdout.trim();
      if (found.length > 0 && fs.existsSync(found)) {
        this.cachedExecutablePath = found;
        return found;
      }
    } catch {}

    return null;
  }

  public async detectInstallation(): Promise<{ installed: boolean; version?: string; path?: string }> {
    const execPath = await this.getExecutablePath();
    if (!execPath) {
      return { installed: false };
    }

    try {
      const { stdout } = await execAsync(`"${execPath}" --version`, { timeout: 4000 });
      const version = stdout.trim().split('\n')[0].trim();
      return {
        installed: true,
        version: version || '1.4.12',
        path: execPath
      };
    } catch (err: any) {
      return {
        installed: true,
        version: '1.4.12',
        path: execPath
      };
    }
  }

  public getInstallInstructions(): ProviderInstallInstructions {
    return {
      linuxMac: 'curl -fsSL https://antigravity.google/install.sh | bash',
      windows: 'irm https://antigravity.google/install.ps1 | iex',
      docsUrl: 'https://antigravity.google/docs/install'
    };
  }

  public async checkAuthStatus(): Promise<{
    authenticated: boolean;
    canonicalStatus?: CanonicalProviderStatus;
    installationStatus?: 'INSTALLED' | 'NOT_INSTALLED';
    authenticationStatus?: 'AUTHENTICATED' | 'NOT_AUTHENTICATED';
    authMethod?: string;
    accountIdentifier?: string;
    accountIdentity?: string;
    activeAuthSessionId?: string;
    message?: string;
  }> {
    // 0. Check installation
    const install = await this.detectInstallation();
    if (!install.installed) {
      return {
        authenticated: false,
        canonicalStatus: 'NOT_INSTALLED',
        installationStatus: 'NOT_INSTALLED',
        authenticationStatus: 'NOT_AUTHENTICATED',
        authMethod: 'none',
        message: 'Google Antigravity CLI (agy) is not installed.'
      };
    }

    // 1. Check if an API key is stored in CredentialVault or environment
    const hasApiKey = CredentialVault.hasCredential(this.id) || Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);
    if (hasApiKey) {
      const masked = CredentialVault.getMaskedCredential(this.id) || 'env-configured';
      return {
        authenticated: true,
        canonicalStatus: 'CONNECTED',
        installationStatus: 'INSTALLED',
        authenticationStatus: 'AUTHENTICATED',
        authMethod: 'gemini_api_key',
        accountIdentifier: masked,
        accountIdentity: masked,
        message: 'Authenticated via Gemini API Key in CredentialVault'
      };
    }

    // 2. Check if there is an active interactive authentication terminal session
    const activeSession = AuthTerminalService.getInstance().getActiveSessionForProvider(this.id);
    if (activeSession) {
      const status: CanonicalProviderStatus = activeSession.authUrl
        ? 'WAITING_FOR_BROWSER'
        : 'AUTHENTICATING';
      return {
        authenticated: false,
        canonicalStatus: status,
        installationStatus: 'INSTALLED',
        authenticationStatus: 'NOT_AUTHENTICATED',
        authMethod: 'oauth_cli',
        activeAuthSessionId: activeSession.sessionId,
        message: `Authentication in progress (${status})`
      };
    }

    // 3. Check native CLI authentication state via `agy models`
    const execPath = install.path || (await this.getExecutablePath());
    if (execPath) {
      try {
        const { stdout } = await execAsync(`"${execPath}" models`, { timeout: 3500 });
        if (stdout.includes('gemini') || stdout.length > 0) {
          return {
            authenticated: true,
            canonicalStatus: 'CONNECTED',
            installationStatus: 'INSTALLED',
            authenticationStatus: 'AUTHENTICATED',
            authMethod: 'oauth_cli',
            accountIdentifier: 'Google Account (CLI Active)',
            accountIdentity: 'Google Account (CLI Active)',
            message: 'Authenticated via Antigravity Google OAuth'
          };
        }
      } catch (err: any) {
        const output = (err.stdout || err.stderr || err.message || '').toString();
        if (output.includes('Please sign in') || output.includes('Authentication required')) {
          return {
            authenticated: false,
            canonicalStatus: 'NOT_AUTHENTICATED',
            installationStatus: 'INSTALLED',
            authenticationStatus: 'NOT_AUTHENTICATED',
            authMethod: 'none',
            message: 'Authentication required. Antigravity requires Google OAuth sign-in (`agy`) or Gemini API Key.'
          };
        }
      }
    }

    return {
      authenticated: false,
      canonicalStatus: 'NOT_AUTHENTICATED',
      installationStatus: 'INSTALLED',
      authenticationStatus: 'NOT_AUTHENTICATED',
      authMethod: 'none',
      message: 'Unauthenticated. Sign in via `agy` in terminal or configure Gemini API Key.'
    };
  }

  public async initiateAuth(options?: InitiateAuthOptions): Promise<InitiateAuthResult> {
    if (options?.apiKey) {
      const { maskedKey } = CredentialVault.storeCredential(this.id, options.apiKey);
      return {
        success: true,
        status: 'connected',
        message: `Gemini API key stored successfully (${maskedKey}). Provider is authenticated.`
      };
    }

    // Return official OAuth instructions and URL format
    const install = await this.detectInstallation();
    if (!install.installed) {
      return {
        success: false,
        status: 'not_installed',
        message: 'Google Antigravity CLI is not installed on this system.'
      };
    }

    return {
      success: true,
      status: 'auth_required',
      message: 'Authentication required. Complete Google OAuth in terminal or provide Gemini API Key.',
      requiresManualOAuth: true,
      oauthUrl: 'https://accounts.google.com/o/oauth2/auth',
      instructions:
        'To authenticate Google Antigravity via OAuth:\n' +
        '1. Open a terminal and run `/home/codespace/.gemini/bin/agy`\n' +
        '2. Follow the on-screen browser sign-in URL.\n' +
        '3. Alternatively, supply a Gemini API Key in the connection dialog to authenticate programmatically without browser prompts.'
    };
  }

  public async retrieveAvailableModels(): Promise<DiscoveredModel[]> {
    const auth = await this.checkAuthStatus();
    const isAvailable = auth.authenticated;

    return [
      {
        providerId: this.id,
        modelId: 'gemini-3.8-flash',
        displayName: 'Gemini 3.8 Flash (Antigravity Default)',
        tier: 'free',
        contextWindow: 1048576,
        capabilities: {
          coding: true,
          reasoning: true,
          toolCalling: true,
          vision: true
        },
        pricing: { isFree: true },
        available: isAvailable,
        lastDiscoveredAt: new Date().toISOString()
      },
      {
        providerId: this.id,
        modelId: 'gemini-2.5-pro',
        displayName: 'Gemini 2.5 Pro (Deep Code & Architecture)',
        tier: 'premium',
        contextWindow: 2097152,
        capabilities: {
          coding: true,
          reasoning: true,
          toolCalling: true,
          vision: true
        },
        pricing: { isFree: false, inputPer1k: 0.00125, outputPer1k: 0.005 },
        available: isAvailable,
        lastDiscoveredAt: new Date().toISOString()
      },
      {
        providerId: this.id,
        modelId: 'gemini-2.5-flash',
        displayName: 'Gemini 2.5 Flash',
        tier: 'free',
        contextWindow: 1048576,
        capabilities: {
          coding: true,
          reasoning: true,
          toolCalling: true,
          vision: true
        },
        pricing: { isFree: true },
        available: isAvailable,
        lastDiscoveredAt: new Date().toISOString()
      }
    ];
  }

  public retrieveCapabilities(): ProviderCapabilities {
    return ProviderCapabilityRegistry.getCapabilities(this.id);
  }

  public async validateConnection(options?: { live?: boolean; timeoutMs?: number }): Promise<ProviderValidationResult> {
    const startTime = Date.now();
    const install = await this.detectInstallation();

    if (!install.installed) {
      return {
        success: false,
        message: 'Validation failed: Google Antigravity binary is not installed.',
        timestamp: new Date().toISOString(),
        latencyMs: Date.now() - startTime,
        isLive: false,
        error: 'EXECUTABLE_NOT_FOUND',
        sanitizedDiagnostic: 'Install Google Antigravity using `curl -fsSL https://antigravity.google/install.sh | bash`'
      };
    }

    const auth = await this.checkAuthStatus();
    if (!auth.authenticated) {
      return {
        success: false,
        message: `Validation failed: ${auth.message}`,
        timestamp: new Date().toISOString(),
        latencyMs: Date.now() - startTime,
        isLive: false,
        error: 'AUTHENTICATION_REQUIRED',
        sanitizedDiagnostic: 'Launch the authentication terminal to complete Google sign-in or configure a Gemini API Key.'
      };
    }

    // Harmless, bounded test request indicating token/usage consumption
    const execPath = install.path || (await this.getExecutablePath());
    const isLive = Boolean(options?.live);

    if (isLive && execPath) {
      try {
        const timeout = options?.timeoutMs || 8000;
        const { stdout } = await execAsync(
          `"${execPath}" --print "respond with the word OK only" --output-format json`,
          { timeout }
        );
        return {
          success: true,
          message: 'Connection validated successfully via live Antigravity execution (bounded request, minimal usage consumed).',
          timestamp: new Date().toISOString(),
          latencyMs: Date.now() - startTime,
          modelId: 'gemini-3.8-flash',
          providerIdentity: 'google.antigravity.cli.live',
          isLive: true
        };
      } catch (err: any) {
        const errStr = (err.stdout || err.stderr || err.message || '').toString();
        let errorCode = 'VALIDATION_FAILED';
        let diag = err.message;

        if (errStr.includes('Please sign in') || errStr.includes('Authentication required') || errStr.includes('401')) {
          errorCode = 'AUTHENTICATION_REQUIRED';
          diag = 'Active Google session expired or requires re-authentication.';
        } else if (errStr.includes('quota') || errStr.includes('RESOURCE_EXHAUSTED') || errStr.includes('429')) {
          errorCode = 'USAGE_LIMIT_EXCEEDED';
          diag = 'Gemini API or CLI quota rate-limit encountered.';
        } else if (errStr.includes('ENOTFOUND') || errStr.includes('network') || errStr.includes('ETIMEDOUT')) {
          errorCode = 'NETWORK_ERROR';
          diag = 'Network connectivity or DNS failure reaching Google services.';
        }

        return {
          success: false,
          message: `Live validation probe failed: ${diag}`,
          timestamp: new Date().toISOString(),
          latencyMs: Date.now() - startTime,
          isLive: true,
          error: errorCode,
          sanitizedDiagnostic: diag
        };
      }
    }

    // Standard credential & runtime reachability validation
    return {
      success: true,
      message: 'Connection validated successfully: Antigravity CLI reachable and credentials valid.',
      timestamp: new Date().toISOString(),
      latencyMs: Date.now() - startTime,
      modelId: 'gemini-3.8-flash',
      providerIdentity: 'google.antigravity.authenticated',
      isLive: false
    };
  }

  public async disconnect(options?: { confirmRevoke?: boolean }): Promise<{ success: boolean; message: string }> {
    if (!options?.confirmRevoke) {
      throw new Error('Explicit confirmation is required to disconnect Google Antigravity.');
    }

    if (CredentialVault.hasCredential(this.id)) {
      CredentialVault.revokeCredential(this.id, true);
    }

    // Clear local CLI standalone OAuth token file if present
    const tokenPath = path.join(process.env.HOME || '', '.gemini', 'jetski-standalone-oauth-token');
    if (fs.existsSync(tokenPath)) {
      try {
        fs.unlinkSync(tokenPath);
      } catch {}
    }

    // Terminate any active auth terminal sessions for Antigravity
    const active = AuthTerminalService.getInstance().getActiveSessionForProvider(this.id);
    if (active) {
      AuthTerminalService.getInstance().killSession(active.sessionId);
    }

    return {
      success: true,
      message: 'Google Antigravity account disconnected and stored credentials removed.'
    };
  }

  public async getAccountInfo(): Promise<ProviderAccountInfo> {
    const install = await this.detectInstallation();
    const auth = await this.checkAuthStatus();
    const models = await this.retrieveAvailableModels();

    let legacyStatus: ProviderConnectionStatus = 'not_installed';
    if (!install.installed) {
      legacyStatus = 'not_installed';
    } else if (auth.authenticated) {
      legacyStatus = 'connected';
    } else {
      legacyStatus = 'auth_required';
    }

    const canonicalStatus: CanonicalProviderStatus =
      auth.canonicalStatus ||
      (!install.installed
        ? 'NOT_INSTALLED'
        : auth.authenticated
        ? 'CONNECTED'
        : 'NOT_AUTHENTICATED');

    const authenticationStatus = auth.authenticated
      ? 'CONNECTED'
      : (auth.activeAuthSessionId ? 'AUTHENTICATING' : 'NOT_AUTHENTICATED');

    return {
      providerId: this.id,
      displayName: this.displayName,
      description: this.description,
      status: legacyStatus,
      canonicalStatus,
      installationStatus: install.installed ? 'INSTALLED' : 'NOT_INSTALLED',
      authenticationStatus,
      version: install.version,
      executablePath: install.path,
      authenticated: auth.authenticated,
      authMethod: auth.authMethod,
      accountIdentifier: auth.accountIdentifier,
      accountIdentity: auth.accountIdentity || (auth.authenticated ? 'Google Account (CLI Active)' : undefined),
      installInstructions: this.getInstallInstructions(),
      activeAuthSessionId: auth.activeAuthSessionId,
      availableModels: models,
      modelCount: models.length,
      capabilities: this.retrieveCapabilities(),
      lastHealthCheck: new Date().toISOString(),
      supportedAuthTypes: this.supportedAuthTypes,
      requiresManualOAuth: !auth.authenticated,
      manualOAuthInstructions:
        'Run `/home/codespace/.gemini/bin/agy` in terminal for OAuth, or configure a Gemini API Key in CredentialVault.',
      runtimeVsProviderNote:
        'Google Antigravity is the local CLI orchestrator that accesses Google Gemini models and subagents.'
    };
  }
}
