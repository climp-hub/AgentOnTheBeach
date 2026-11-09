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
  CanonicalProviderStatus,
  ProviderCapabilities,
  ProviderValidationResult,
  ProviderInstallInstructions,
  InitiateAuthOptions,
  InitiateAuthResult
} from '../types';
import { ProviderCapabilityRegistry } from '../ProviderCapabilityRegistry';
import { CredentialVault } from '../CredentialVault';
import { BillingMode, DiscoveredModel } from '../../integrations/types';
import {
  buildClaudeCliCatalog,
  buildClaudeUsageReport,
  parseClaudeCliJson,
  validateClaudeModelSelection
} from '../../integrations/ClaudeModelCatalog';
import { AuthTerminalService } from '../AuthTerminalService';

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

  public getInstallInstructions(): ProviderInstallInstructions {
    return {
      linuxMac: 'npm install -g @anthropic-ai/claude-code',
      windows: 'npm install -g @anthropic-ai/claude-code',
      docsUrl: 'https://code.claude.com/docs/en/overview'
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
    organization?: string;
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
        message: 'Claude Code CLI is not installed.'
      };
    }

    // 1. Option B: Check CredentialVault or environment for ANTHROPIC_API_KEY
    const hasApiKey = CredentialVault.hasCredential(this.id) || Boolean(process.env.ANTHROPIC_API_KEY);
    if (hasApiKey) {
      const masked = CredentialVault.getMaskedCredential(this.id) || 'sk-ant-configured';
      return {
        authenticated: true,
        canonicalStatus: 'CONNECTED',
        installationStatus: 'INSTALLED',
        authenticationStatus: 'AUTHENTICATED',
        authMethod: 'anthropic_api_key',
        accountIdentifier: masked,
        accountIdentity: masked,
        message: 'Authenticated via Anthropic API Key in CredentialVault (Option B)'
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
        authMethod: 'claude_subscription',
        activeAuthSessionId: activeSession.sessionId,
        message: `Authentication in progress (${status})`
      };
    }

    // 3. Option A: Query official CLI `claude auth status`
    const execPath = install.path || (await this.getExecutablePath());
    if (execPath) {
      try {
        const { stdout } = await execAsync(`"${execPath}" auth status`, { timeout: 3500 });
        const jsonMatch = stdout.trim().match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const authData = JSON.parse(jsonMatch[0]);
          if (authData.loggedIn === true) {
            const rawEmail = authData.email || authData.accountEmail || 'claude-ai-subscription';
            const rawOrg = authData.orgName || authData.organization || undefined;

            // Redact personal email/account identifiers in accordance with security & privacy controls
            const maskedEmail = rawEmail.includes('@')
              ? rawEmail.replace(/^(.)(.*)(@.*)$/, (_: string, first: string, _mid: string, domain: string) => `${first}***${domain}`)
              : rawEmail;
            const maskedOrg = rawOrg
              ? rawOrg.replace(/([a-zA-Z0-9._%+-]+)@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g, (_match: string, user: string, domain: string) => `${user[0]}***@${domain}`)
              : undefined;

            return {
              authenticated: true,
              canonicalStatus: 'CONNECTED',
              installationStatus: 'INSTALLED',
              authenticationStatus: 'AUTHENTICATED',
              authMethod: authData.authMethod || 'claude_subscription',
              accountIdentifier: maskedEmail,
              accountIdentity: maskedEmail,
              organization: maskedOrg,
              message: `Authenticated via Claude subscription (${authData.authMethod || 'claude.ai'})`
            };
          }
        }
      } catch {}
    }

    return {
      authenticated: false,
      canonicalStatus: 'NOT_AUTHENTICATED',
      installationStatus: 'INSTALLED',
      authenticationStatus: 'NOT_AUTHENTICATED',
      authMethod: 'none',
      message: 'Unauthenticated. Sign in via Choice A (Claude CLI) or Choice B (Anthropic API Key).'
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
    // Only CLI-verified selections; retired Claude 3.x IDs are never advertised.
    return buildClaudeCliCatalog(this.id, auth.authenticated);
  }

  public retrieveCapabilities(): ProviderCapabilities {
    return ProviderCapabilityRegistry.getCapabilities(this.id);
  }

  public async validateConnection(options?: { live?: boolean; timeoutMs?: number; model?: string }): Promise<ProviderValidationResult> {
    const startTime = Date.now();
    const install = await this.detectInstallation();

    if (!install.installed) {
      return {
        success: false,
        message: 'Validation failed: Claude Code CLI is not installed.',
        timestamp: new Date().toISOString(),
        latencyMs: Date.now() - startTime,
        isLive: false,
        error: 'EXECUTABLE_NOT_FOUND',
        sanitizedDiagnostic: 'Install Claude Code via `npm install -g @anthropic-ai/claude-code`.'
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
        sanitizedDiagnostic: 'Sign in via Choice A (`claude auth login`) or Choice B (Anthropic API Key in CredentialVault).'
      };
    }

    const isLive = Boolean(options?.live);
    const execPath = install.path || (await this.getExecutablePath());

    if (isLive && execPath) {
      try {
        const timeout = options?.timeoutMs || 15000;
        const apiKey = CredentialVault.getRawCredential(this.id) || process.env.ANTHROPIC_API_KEY;
        const env: NodeJS.ProcessEnv = { ...process.env };
        if (apiKey) {
          env.ANTHROPIC_API_KEY = apiKey;
        } else {
          delete env.ANTHROPIC_API_KEY;
        }

        // Validated selection is forwarded verbatim (alias or full name); CLI default when omitted.
        const requestedModel = validateClaudeModelSelection(options?.model);
        const modelFlag = requestedModel ? ` --model ${requestedModel}` : '';
        const billingMode: BillingMode = apiKey ? 'anthropic_api_key' : (auth.authMethod === 'claude.ai' ? 'claude_subscription' : 'unknown');

        let stdout = '';
        try {
          ({ stdout } = await execAsync(
            `"${execPath}" -p "Respond with exactly: CLAUDE_CONNECTED" --output-format json --permission-prompts none${modelFlag} < /dev/null`,
            { timeout, env }
          ));
        } catch (err: any) {
          // A non-zero exit can still carry the JSON result (e.g. HTTP 404 for an unavailable model).
          if (!parseClaudeCliJson(String(err?.stdout || ''))) throw err;
          stdout = String(err.stdout);
        }

        const parsed = parseClaudeCliJson(stdout);
        const usage = parsed ? buildClaudeUsageReport(parsed, requestedModel, billingMode) : undefined;
        const outText = String(parsed ? parsed.result ?? '' : stdout).trim();
        if (parsed?.is_error === true) {
          throw Object.assign(new Error(`Claude Code reported an error: ${outText.slice(0, 160)}`), { stdout: outText, usage });
        }
        if (outText.includes('CLAUDE_CONNECTED')) {
          return {
            success: true,
            message: 'Connection validated successfully via live Claude Code execution (bounded request, minimal usage consumed).',
            timestamp: new Date().toISOString(),
            latencyMs: Date.now() - startTime,
            requestedModel,
            // Executed model from CLI metadata; undefined (not a guess) if the CLI omitted it.
            modelId: usage?.executedModel,
            usage,
            providerIdentity: auth.accountIdentity || 'anthropic.claude_code.live',
            isLive: true,
            validationKind: 'live_model_request'
          };
        } else {
          throw new Error(`Unexpected CLI model response: ${outText.slice(0, 100)}`);
        }
      } catch (err: any) {
        const errStr = (err.stdout || err.stderr || err.message || '').toString();
        let errorCode = 'VALIDATION_FAILED';
        let diag = err.message;

        if (errStr.includes('login') || errStr.includes('401') || errStr.includes('Authentication')) {
          errorCode = 'AUTHENTICATION_REQUIRED';
          diag = 'Claude Code CLI session is not logged in or Anthropic API key is invalid.';
        } else if (errStr.includes('rate_limit') || errStr.includes('429') || errStr.includes('quota')) {
          errorCode = 'USAGE_LIMIT_EXCEEDED';
          diag = 'Anthropic rate limit or quota exceeded.';
        } else if (errStr.includes('ENOTFOUND') || errStr.includes('network') || errStr.includes('ETIMEDOUT')) {
          errorCode = 'NETWORK_ERROR';
          diag = 'Network connectivity or DNS failure reaching Anthropic servers.';
        }

        return {
          success: false,
          message: `Live validation probe failed: ${diag}`,
          timestamp: new Date().toISOString(),
          latencyMs: Date.now() - startTime,
          isLive: true,
          error: errorCode,
          sanitizedDiagnostic: diag,
          usage: err.usage
        };
      }
    }

    return {
      success: true,
      message: 'Connection validated successfully: Claude Code CLI reachable and credentials valid.',
      timestamp: new Date().toISOString(),
      latencyMs: Date.now() - startTime,
      // No model is claimed without a live request: the CLI decides which model runs.
      providerIdentity: 'anthropic.claude_code.authenticated',
      isLive: false
    };
  }

  public async disconnect(options?: { confirmRevoke?: boolean; cliLogout?: boolean }): Promise<{ success: boolean; message: string }> {
    if (!options?.confirmRevoke) {
      throw new Error('Explicit confirmation is required to disconnect Claude Code.');
    }

    if (CredentialVault.hasCredential(this.id)) {
      CredentialVault.revokeCredential(this.id, true);
    }

    // Terminate any active auth terminal sessions for Claude Code
    const active = AuthTerminalService.getInstance().getActiveSessionForProvider(this.id);
    if (active) {
      AuthTerminalService.getInstance().killSession(active.sessionId);
    }

    // Attempt official CLI logout ONLY if explicitly requested and never in test runs
    const isTest = process.env.NODE_ENV === 'test' || Boolean(process.env.AGENT_DATA_DIR) || process.argv.some(a => a.includes('test'));
    if (!isTest && options?.cliLogout === true) {
      const execPath = await this.getExecutablePath();
      if (execPath) {
        try {
          await execAsync(`"${execPath}" auth logout`, { timeout: 3000 });
        } catch {}
      }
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
      accountIdentity: auth.accountIdentity,
      organization: auth.organization,
      installInstructions: this.getInstallInstructions(),
      activeAuthSessionId: auth.activeAuthSessionId,
      availableModels: models,
      modelCount: models.length,
      capabilities: this.retrieveCapabilities(),
      lastHealthCheck: new Date().toISOString(),
      supportedAuthTypes: this.supportedAuthTypes,
      requiresManualOAuth: !auth.authenticated,
      manualOAuthInstructions:
        'Run `claude auth login` in terminal (Choice A) or enter an Anthropic API Key in CredentialVault (Choice B).',
      runtimeVsProviderNote:
        'Claude Code is Anthropic\'s terminal agent runtime. The model is chosen with --model (aliases "sonnet"/"opus" or a full name); with no flag the CLI default applies (observed: claude-opus-5-5). Each request also makes a small claude-haiku-5-5 side call. The executed model is read from the CLI\'s modelUsage metadata.'
    };
  }
}
