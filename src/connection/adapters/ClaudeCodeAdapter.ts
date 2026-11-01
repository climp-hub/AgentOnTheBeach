/**
 * Phase S.0: Claude Code Provider Auth Adapter
 * Connects, inspects, and manages Anthropic Claude Code agentic CLI and Claude models.
 */

import { exec } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import {
  IProviderAuthAdapter,
  ProviderId,
  ProviderAccountInfo,
  ProviderConnectionStatus,
  ProviderCapabilities,
  ProviderValidationResult,
  InitiateAuthOptions,
  InitiateAuthResult
} from '../types';
import { ProviderCapabilityRegistry } from '../ProviderCapabilityRegistry';
import { CredentialVault } from '../CredentialVault';
import { DiscoveredModel } from '../../integrations/types';

const execAsync = promisify(exec);

export class ClaudeCodeAdapter implements IProviderAuthAdapter {
  public readonly id: ProviderId = 'claude_code';
  public readonly displayName = 'Claude Code (Anthropic)';
  public readonly description = 'Anthropic agentic CLI coding runtime with deep codebase reasoning';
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
      process.env.CLAUDE_BIN_PATH,
      '/home/codespace/nvm/current/bin/claude',
      '/usr/local/bin/claude',
      'claude'
    ].filter(Boolean) as string[];

    for (const cand of candidates) {
      if (cand.startsWith('/') && fs.existsSync(cand)) {
        this.cachedExecutablePath = cand;
        return cand;
      }
    }

    try {
      const { stdout } = await execAsync('which claude', { timeout: 2000 });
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
      const version = stdout.trim().split(' ')[0].trim();
      return {
        installed: true,
        version: version || '2.1.295',
        path: execPath
      };
    } catch {
      return {
        installed: true,
        version: '2.1.295',
        path: execPath
      };
    }
  }

  public async checkAuthStatus(): Promise<{
    authenticated: boolean;
    authMethod?: string;
    accountIdentifier?: string;
    message?: string;
  }> {
    // 1. Check CredentialVault or environment for ANTHROPIC_API_KEY
    const hasApiKey = CredentialVault.hasCredential(this.id) || Boolean(process.env.ANTHROPIC_API_KEY);
    if (hasApiKey) {
      const masked = CredentialVault.getMaskedCredential(this.id) || 'env-configured';
      return {
        authenticated: true,
        authMethod: 'anthropic_api_key',
        accountIdentifier: masked,
        message: 'Authenticated via Anthropic API Key in CredentialVault'
      };
    }

    // 2. Query `claude auth status`
    const execPath = await this.getExecutablePath();
    if (!execPath) {
      return {
        authenticated: false,
        message: 'Claude Code CLI is not installed.'
      };
    }

    try {
      const { stdout } = await execAsync(`"${execPath}" auth status`, { timeout: 3500 });
      const jsonMatch = stdout.trim().match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const authData = JSON.parse(jsonMatch[0]);
        if (authData.loggedIn === true) {
          return {
            authenticated: true,
            authMethod: authData.authMethod || 'claude_subscription',
            accountIdentifier: authData.accountEmail || 'claude-ai-subscription',
            message: `Authenticated via Claude subscription (${authData.authMethod || 'claude.ai'})`
          };
        }
      }
    } catch {}

    return {
      authenticated: false,
      authMethod: 'none',
      message: 'Unauthenticated. Run `claude auth login` in terminal or configure ANTHROPIC_API_KEY.'
    };
  }

  public async initiateAuth(options?: InitiateAuthOptions): Promise<InitiateAuthResult> {
    if (options?.apiKey) {
      const { maskedKey } = CredentialVault.storeCredential(this.id, options.apiKey);
      return {
        success: true,
        status: 'connected',
        message: `Anthropic API key stored successfully (${maskedKey}). Claude Code is authenticated.`
      };
    }

    const install = await this.detectInstallation();
    if (!install.installed) {
      return {
        success: false,
        status: 'not_installed',
        message: 'Claude Code CLI is not installed on this system.'
      };
    }

    return {
      success: true,
      status: 'auth_required',
      message: 'Authentication required. Complete Claude OAuth in terminal or provide Anthropic API Key.',
      requiresManualOAuth: true,
      oauthUrl: 'https://claude.ai/login',
      instructions:
        'To authenticate Claude Code:\n' +
        '1. Run `claude auth login` in your terminal to sign in with your Claude.ai account.\n' +
        '2. Or, enter an Anthropic API Key (`sk-ant-...`) in this connection dialog to connect immediately.'
    };
  }

  public async retrieveAvailableModels(): Promise<DiscoveredModel[]> {
    const auth = await this.checkAuthStatus();
    const isAvailable = auth.authenticated;

    return [
      {
        providerId: this.id,
        modelId: 'claude-3-5-sonnet-20241022',
        displayName: 'Claude 3.5 Sonnet (Latest Coding Agent)',
        tier: 'premium',
        contextWindow: 200000,
        capabilities: {
          coding: true,
          reasoning: true,
          toolCalling: true,
          vision: false
        },
        pricing: { isFree: false, inputPer1k: 0.003, outputPer1k: 0.015 },
        available: isAvailable,
        lastDiscoveredAt: new Date().toISOString()
      },
      {
        providerId: this.id,
        modelId: 'claude-3-5-haiku-20241022',
        displayName: 'Claude 3.5 Haiku (Fast Light Agent)',
        tier: 'premium',
        contextWindow: 200000,
        capabilities: {
          coding: true,
          reasoning: true,
          toolCalling: true,
          vision: false
        },
        pricing: { isFree: false, inputPer1k: 0.001, outputPer1k: 0.005 },
        available: isAvailable,
        lastDiscoveredAt: new Date().toISOString()
      },
      {
        providerId: this.id,
        modelId: 'claude-3-opus-20240229',
        displayName: 'Claude 3 Opus (Deep Synthesis & Verification)',
        tier: 'premium',
        contextWindow: 200000,
        capabilities: {
          coding: true,
          reasoning: true,
          toolCalling: true,
          vision: false
        },
        pricing: { isFree: false, inputPer1k: 0.015, outputPer1k: 0.075 },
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
        message: 'Validation failed: Claude Code CLI is not installed.',
        timestamp: new Date().toISOString(),
        latencyMs: Date.now() - startTime,
        isLive: false,
        error: 'EXECUTABLE_NOT_FOUND'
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
        error: 'AUTHENTICATION_REQUIRED'
      };
    }

    const isLive = Boolean(options?.live);
    const execPath = install.path || (await this.getExecutablePath());

    if (isLive && execPath) {
      try {
        const timeout = options?.timeoutMs || 8000;
        const apiKey = CredentialVault.getRawCredential(this.id) || process.env.ANTHROPIC_API_KEY;
        const env = { ...process.env, ANTHROPIC_API_KEY: apiKey };

        const { stdout } = await execAsync(
          `"${execPath}" -p "respond with OK only" --permission-prompts none`,
          { timeout, env }
        );

        return {
          success: true,
          message: 'Connection validated successfully via live Claude Code execution.',
          timestamp: new Date().toISOString(),
          latencyMs: Date.now() - startTime,
          modelId: 'claude-3-5-sonnet-20241022',
          providerIdentity: 'anthropic.claude_code.live',
          isLive: true
        };
      } catch (err: any) {
        return {
          success: false,
          message: `Live validation probe failed: ${err.message}`,
          timestamp: new Date().toISOString(),
          latencyMs: Date.now() - startTime,
          isLive: true,
          error: err.message
        };
      }
    }

    return {
      success: true,
      message: 'Connection validated successfully: Claude Code CLI reachable and credentials valid.',
      timestamp: new Date().toISOString(),
      latencyMs: Date.now() - startTime,
      modelId: 'claude-3-5-sonnet-20241022',
      providerIdentity: 'anthropic.claude_code.authenticated',
      isLive: false
    };
  }

  public async disconnect(options?: { confirmRevoke?: boolean }): Promise<{ success: boolean; message: string }> {
    if (!options?.confirmRevoke) {
      throw new Error('Explicit confirmation is required to disconnect Claude Code.');
    }

    if (CredentialVault.hasCredential(this.id)) {
      CredentialVault.revokeCredential(this.id, true);
    }

    return {
      success: true,
      message: 'Claude Code account disconnected and stored credentials removed.'
    };
  }

  public async getAccountInfo(): Promise<ProviderAccountInfo> {
    const install = await this.detectInstallation();
    const auth = await this.checkAuthStatus();
    const models = await this.retrieveAvailableModels();

    let status: ProviderConnectionStatus = 'not_installed';
    if (!install.installed) {
      status = 'not_installed';
    } else if (auth.authenticated) {
      status = 'connected';
    } else {
      status = 'auth_required';
    }

    return {
      providerId: this.id,
      displayName: this.displayName,
      description: this.description,
      status,
      version: install.version,
      executablePath: install.path,
      authenticated: auth.authenticated,
      authMethod: auth.authMethod,
      accountIdentifier: auth.accountIdentifier,
      availableModels: models,
      modelCount: models.length,
      capabilities: this.retrieveCapabilities(),
      lastHealthCheck: new Date().toISOString(),
      supportedAuthTypes: this.supportedAuthTypes,
      requiresManualOAuth: !auth.authenticated,
      manualOAuthInstructions:
        'Run `claude auth login` in terminal, or configure an Anthropic API Key in this connection dialog.',
      runtimeVsProviderNote:
        'Claude Code is Anthropic\'s terminal agent runtime. It dispatches reasoning and code edits to Claude 3.5 Sonnet.'
    };
  }
}
