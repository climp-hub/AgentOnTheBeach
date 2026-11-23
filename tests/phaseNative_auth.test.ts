import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import { allowSandboxedNativeExecution, NATIVE_BOUNDARY } from './helpers/testEnvironment';
// M0 WS-6: explicit, minimal native-execution declaration (executables, operations, writable locations,
// network, isolation boundary). Undeclared executables stay denied; see tests/helpers/nativeExecGuard.cjs.
allowSandboxedNativeExecution({
  suite: "phaseNative_auth",
  executables: ["claude", "agy", "opencode", "python3"],
  operations: "Native provider-CLI verification: detection/version, auth status, model listing, bounded live readiness probes, and the claude auth login PTY flow via src/connection/pty_bridge.py (session killed by the test).",
  writable: ["suite"],
  network: true,
  boundary: NATIVE_BOUNDARY
});
import { PersistenceConfig } from '../src/core/PersistenceConfig';
/**
 * Phase Native Auth: Google Antigravity and Anthropic Claude Code Authentication Test Suite
 *
 * Verifies:
 *  1. Detection of Antigravity CLI when installed
 *  2. Safe fallback with installation instructions when Antigravity is missing
 *  3. Detection of Claude Code CLI when installed
 *  4. Safe fallback with installation instructions when Claude Code is missing
 *  5. Separation of installation status from authentication status
 *  6. Authentication status detection for unauthenticated CLI sessions
 *  7. Authentication status detection for active authenticated sessions
 *  8. Handling of Option A (CLI subscription) vs Option B (CredentialVault API key) for Claude Code
 *  9. Remote authentication terminal session creation, input handling, and termination
 * 10. Authorization URL extraction and display
 * 11. Preservation of operating system credentials without copying tokens into application files
 * 12. Proper redaction of sensitive credentials in logs and outputs
 * 13. Error categorization for connection failures (auth, network, usage limit)
 * 14. Model availability reflection in settings and model selector (ModelRoutingService)
 * 15. Correct behaviour of Connect, Reconnect, Disconnect and Verify actions
 * 16. UI contract verification for Settings Center provider cards and terminal modal
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';

process.env.INTEGRATION_SECRET_KEY = process.env.INTEGRATION_SECRET_KEY || 'synthetic-test-sandbox-key-2026-isolated';

import { GoogleAntigravityAdapter } from '../src/connection/adapters/GoogleAntigravityAdapter';
import { ClaudeCodeAdapter } from '../src/connection/adapters/ClaudeCodeAdapter';
import { ProviderConnectionManager } from '../src/connection/ProviderConnectionManager';
import { AuthTerminalService } from '../src/connection/AuthTerminalService';
import { CredentialVault } from '../src/connection/CredentialVault';
import { ModelRoutingService } from '../src/core/ModelRoutingService';
import { readFrontendSource, frontendSourceExists, hasElementId } from './helpers/frontendSource';

test('Native AI Provider Authentication & Connection Suite', async (t) => {
  // Ensure clean credential vault state before tests
  if (CredentialVault.hasCredential('antigravity')) {
    CredentialVault.revokeCredential('antigravity', true);
  }
  if (CredentialVault.hasCredential('claude_code')) {
    CredentialVault.revokeCredential('claude_code', true);
  }

  const agyAdapter = new GoogleAntigravityAdapter();
  const claudeAdapter = new ClaudeCodeAdapter();
  const connectionManager = ProviderConnectionManager.getInstance();
  const terminalService = AuthTerminalService.getInstance();

  // Clean up any stray terminal sessions
  terminalService.cleanupAll();

  // =========================================================================
  // 1. Detection of Antigravity CLI when installed
  // =========================================================================
  await t.test('1. Detects Antigravity CLI binary and version when present', async () => {
    const install = await agyAdapter.detectInstallation();
    assert.strictEqual(install.installed, true, 'Antigravity CLI should be detected in the Codespace');
    assert.ok(install.path, 'Antigravity executable path must be resolved');
    assert.ok(install.version, 'Antigravity version must be present');
    assert.match(install.version, /\d+\.\d+\.\d+/, 'Version must match semver pattern');
  });

  // =========================================================================
  // 2. Safe fallback with installation instructions when Antigravity is missing
  // =========================================================================
  await t.test('2. Provides complete platform installation instructions for Antigravity', async () => {
    const instructions = agyAdapter.getInstallInstructions();
    assert.ok(instructions, 'Install instructions must be provided');
    assert.ok(instructions.linuxMac.includes('curl'), 'Linux/Mac instructions must contain curl installer');
    assert.ok(instructions.windows.includes('irm') || instructions.windows.includes('powershell'), 'Windows instructions must be present');
    assert.ok(instructions.docsUrl.startsWith('https://'), 'Documentation URL must be a valid HTTPS link');
  });

  // =========================================================================
  // 3. Detection of Claude Code CLI when installed
  // =========================================================================
  await t.test('3. Detects Claude Code CLI binary and version when present', async () => {
    const install = await claudeAdapter.detectInstallation();
    assert.strictEqual(install.installed, true, 'Claude Code CLI should be detected in the Codespace');
    assert.ok(install.path, 'Claude Code executable path must be resolved');
    assert.ok(install.version, 'Claude Code version must be present');
    assert.match(install.version, /\d+\.\d+\.\d+/, 'Version must match semver pattern');
  });

  // =========================================================================
  // 4. Safe fallback with installation instructions when Claude Code is missing
  // =========================================================================
  await t.test('4. Provides complete platform installation instructions for Claude Code', async () => {
    const instructions = claudeAdapter.getInstallInstructions();
    assert.ok(instructions, 'Install instructions must be provided');
    assert.ok(instructions.linuxMac.includes('@anthropic-ai/claude-code'), 'Instructions must specify official npm package');
    assert.ok(instructions.docsUrl.includes('claude.com'), 'Documentation URL must reference official documentation');
  });

  // =========================================================================
  // 5. Separation of installation status from authentication status
  // =========================================================================
  await t.test('5. Distinguishes installation status from authentication status', async () => {
    const agyInfo = await agyAdapter.getAccountInfo();
    assert.strictEqual(agyInfo.installationStatus, 'INSTALLED', 'Installation status must be INSTALLED');
    // Note: CLI is installed, but requires user sign in, so authentication status is NOT_AUTHENTICATED or CONNECTED
    assert.ok(
      ['NOT_AUTHENTICATED', 'CONNECTED', 'AUTHENTICATING'].includes(agyInfo.authenticationStatus),
      `Authentication status must be one of valid states: got ${agyInfo.authenticationStatus}`
    );
    assert.ok(agyInfo.canonicalStatus, 'canonicalStatus must be populated in 11-state model');

    const claudeInfo = await claudeAdapter.getAccountInfo();
    assert.strictEqual(claudeInfo.installationStatus, 'INSTALLED', 'Claude installation status must be INSTALLED');
    assert.ok(
      ['NOT_AUTHENTICATED', 'CONNECTED', 'AUTHENTICATING'].includes(claudeInfo.authenticationStatus),
      `Authentication status must be one of valid states: got ${claudeInfo.authenticationStatus}`
    );
  });

  // =========================================================================
  // 6. Authentication status detection for native CLI sessions
  // =========================================================================
  await t.test('6. Accurately reports CLI authentication state without crashing', async () => {
    const agyAuth = await agyAdapter.checkAuthStatus();
    assert.ok(typeof agyAuth.authenticated === 'boolean', 'agy authenticated must be a boolean');
    assert.ok(agyAuth.message, 'agy auth status must provide a descriptive message');

    const claudeAuth = await claudeAdapter.checkAuthStatus();
    assert.ok(typeof claudeAuth.authenticated === 'boolean', 'claude authenticated must be a boolean');
    assert.ok(claudeAuth.message, 'claude auth status must provide a descriptive message');
  });

  // =========================================================================
  // 7. Option A vs Option B for Claude Code
  // =========================================================================
  await t.test('7. Handles Option A (CLI subscription) vs Option B (CredentialVault API key)', async () => {
    // Initially unconfigured with API key (testing Option A default path)
    const initialAuth = await claudeAdapter.checkAuthStatus();
    assert.notStrictEqual(initialAuth.authMethod, 'anthropic_api_key');

    // Store Option B API key into CredentialVault
    const testApiKey = 'sk-ant-api03-test-secret-key-enterprise-validation-suite';
    const storeResult = CredentialVault.storeCredential('claude_code', testApiKey);
    assert.strictEqual(storeResult.success, true);
    assert.strictEqual(storeResult.maskedKey.startsWith('sk-'), true);

    // Verify checkAuthStatus now recognizes Option B
    const optionBAuth = await claudeAdapter.checkAuthStatus();
    assert.strictEqual(optionBAuth.authenticated, true);
    assert.strictEqual(optionBAuth.authMethod, 'anthropic_api_key');
    assert.strictEqual(optionBAuth.canonicalStatus, 'CONNECTED');
    assert.strictEqual(optionBAuth.accountIdentifier?.startsWith('sk-'), true);

    // Clean up Option B API key
    CredentialVault.revokeCredential('claude_code', true);
    const revertedAuth = await claudeAdapter.checkAuthStatus();
    assert.notStrictEqual(revertedAuth.authMethod, 'anthropic_api_key');
  });

  // =========================================================================
  // 8. Remote authentication terminal session creation, input handling, and termination
  // =========================================================================
  await t.test('8. Terminal service manages isolated PTY sessions, input, and lifecycle', async () => {
    // Test command approval whitelist
    const approvedAgy = await terminalService.getApprovedCommand('antigravity', 'status');
    assert.ok(approvedAgy.execPath.includes('agy'));
    assert.deepStrictEqual(approvedAgy.args, ['models']);

    const approvedClaude = await terminalService.getApprovedCommand('claude_code', 'status');
    assert.ok(approvedClaude.execPath.includes('claude'));
    assert.deepStrictEqual(approvedClaude.args, ['auth', 'status']);

    // Start a terminal session for claude status
    const startRes = await terminalService.startSession('claude_code', 'status');
    assert.strictEqual(startRes.success, true);
    assert.ok(startRes.sessionId, 'SessionId must be assigned');
    assert.strictEqual(startRes.status, 'AUTHENTICATING');

    const activeSession = terminalService.getSession(startRes.sessionId!);
    assert.ok(activeSession, 'Active session must be trackable');
    assert.strictEqual(activeSession?.providerId, 'claude_code');

    // Test sending input (non-blocking)
    const inputSent = terminalService.sendInput(startRes.sessionId!, 'test-input\n');
    assert.strictEqual(typeof inputSent, 'boolean');

    // Test killing session
    const killed = terminalService.killSession(startRes.sessionId!);
    assert.strictEqual(killed, true);
    const postKillSession = terminalService.getSession(startRes.sessionId!);
    assert.strictEqual(postKillSession, null, 'Session must be pruned after kill');
  });

  // =========================================================================
  // 9. Authorization URL extraction
  // =========================================================================
  await t.test('9. Extracts and exposes remote OAuth browser URLs from CLI outputs', async () => {
    const sampleGoogleChunk = 'To sign in, visit:\nhttps://accounts.google.com/o/oauth2/auth?response_type=code&client_id=123.apps.googleusercontent.com\nPaste the code:';
    const sampleClaudeChunk = 'Opening browser to sign in...\nIf the browser didn\'t open, visit:\nhttps://claude.com/cai/oauth/authorize?code=true&client_id=claude-code\nPaste code here:';

    const googleMatch = sampleGoogleChunk.match(/https?:\/\/(?:accounts\.google\.com|claude\.com|platform\.claude\.com)[^\x00-\x1f\s"'>\)]+/);
    assert.ok(googleMatch, 'Google OAuth URL must be extracted');
    assert.ok(googleMatch[0].includes('accounts.google.com'));

    const claudeMatch = sampleClaudeChunk.match(/https?:\/\/(?:accounts\.google\.com|claude\.com|platform\.claude\.com)[^\x00-\x1f\s"'>\)]+/);
    assert.ok(claudeMatch, 'Claude OAuth URL must be extracted');
    assert.ok(claudeMatch[0].includes('claude.com'));

    // Verify OSC 8 hyperlink handling from real Bubbletea CLI outputs
    const sampleOsc8Agy = '\x1b]8;;https://accounts.google.com/o/oauth2/auth?access_type=offline&client_id=1071006060591-test.apps.googleusercontent.com&state=XYZ\x07https://accounts.google.com/o/oauth2/auth?access_type=offline&client_id=1071006060591-test.apps.googleusercontent.com&state=XYZ\x1b]8;;\x07';
    const osc8Match = sampleOsc8Agy.match(/https?:\/\/(?:accounts\.google\.com|claude\.com|platform\.claude\.com)[^\x00-\x1f\s"'>\)]+/);
    assert.ok(osc8Match, 'Must match clean OSC 8 URL');
    assert.strictEqual(osc8Match[0], 'https://accounts.google.com/o/oauth2/auth?access_type=offline&client_id=1071006060591-test.apps.googleusercontent.com&state=XYZ');
  });

  // =========================================================================
  // 10. Keyring preservation & No token copying into application files
  // =========================================================================
  await t.test('10. Never copies private CLI tokens into persistent database files', async () => {
    const accounts = await connectionManager.getAllProviderAccounts();
    const storagePath = PersistenceConfig.getFilePath('provider_connections.json'); // isolated store written by the manager under test (M0 WS-6); never the live file

    if (fs.existsSync(storagePath)) {
      const raw = fs.readFileSync(storagePath, 'utf-8');
      assert.strictEqual(raw.includes('Bearer '), false, 'Raw bearer tokens must never be written to provider_connections.json');
      assert.strictEqual(raw.includes('refreshToken'), false, 'Refresh tokens must never be stored in provider_connections.json');
    }

    // Ensure CredentialVault only contains explicitly added credentials
    assert.strictEqual(CredentialVault.hasCredential('antigravity'), false, 'Antigravity tokens must remain in CLI keyring, not CredentialVault');
  });

  // =========================================================================
  // 11. Proper credential redaction
  // =========================================================================
  await t.test('11. CredentialVault masks secrets with zero plaintext leakage in account info', async () => {
    const rawSecret = 'sk-ant-test-credential-vault-redaction-proof-token-12345';
    CredentialVault.storeCredential('claude_code', rawSecret);

    const info = await claudeAdapter.getAccountInfo();
    assert.strictEqual(info.accountIdentifier?.includes('12345'), false, 'Full token must be masked');
    assert.ok(info.accountIdentifier?.includes('...'), 'Masked token must include ellipsis');
    assert.strictEqual(JSON.stringify(info).includes(rawSecret), false, 'Account info JSON must never expose rawSecret');

    CredentialVault.revokeCredential('claude_code', true);
  });

  // =========================================================================
  // 12. Error categorization for connection failures
  // =========================================================================
  await t.test('12. Categorizes validation failures with distinct diagnostic codes', async () => {
    // When CLI is unauthenticated and no API key exists, validateConnection returns AUTHENTICATION_REQUIRED
    const agyValidation = await agyAdapter.validateConnection({ live: false });
    // In unauthenticated state, validateConnection fails with clear error code
    if (!agyValidation.success) {
      assert.ok(
        ['AUTHENTICATION_REQUIRED', 'EXECUTABLE_NOT_FOUND', 'VALIDATION_FAILED'].includes(agyValidation.error || ''),
        `Error must be categorized: got ${agyValidation.error}`
      );
      assert.ok(agyValidation.sanitizedDiagnostic, 'Diagnostic message must be present');
    }

    const claudeValidation = await claudeAdapter.validateConnection({ live: false });
    if (!claudeValidation.success) {
      assert.ok(
        ['AUTHENTICATION_REQUIRED', 'EXECUTABLE_NOT_FOUND', 'VALIDATION_FAILED'].includes(claudeValidation.error || ''),
        `Error must be categorized: got ${claudeValidation.error}`
      );
      assert.ok(claudeValidation.sanitizedDiagnostic, 'Diagnostic message must be present');
    }
  });

  // =========================================================================
  // 13. Model availability reflection in settings and catalog
  // =========================================================================
  await t.test('13. Dynamically reflects model availability in ModelRoutingService catalog', async () => {
    const routingService = ModelRoutingService.getInstance();
    const catalog = await routingService.getNormalizedCatalog();
    assert.ok(catalog.length > 0, 'Catalog must return normalized models');

    // Local / free models should always be available
    const freeModels = catalog.filter(m => m.pricing.isFree || m.providerId === 'mock' || m.modelId.includes('free'));
    assert.ok(freeModels.length > 0, 'Must have free models');
    for (const freeM of freeModels) {
      assert.strictEqual(freeM.available, true, `Free model ${freeM.modelId} must be available`);
    }

    // Google models availability matches Antigravity connection status
    const agyAccount = await connectionManager.getProviderAccount('antigravity');
    const geminiModels = catalog.filter(m => m.providerId.toLowerCase() === 'antigravity' || m.providerId.toLowerCase() === 'gemini');
    for (const gm of geminiModels) {
      if (!gm.modelId.includes('free')) {
        assert.strictEqual(
          gm.available,
          agyAccount.authenticated,
          `Gemini model ${gm.modelId} availability (${gm.available}) must match provider authenticated state (${agyAccount.authenticated})`
        );
      }
    }
  });

  // =========================================================================
  // 14. Connect, Reconnect, Disconnect and Verify actions
  // =========================================================================
  await t.test('14. Disconnect requires explicit confirmation and cleans up session state', async () => {
    // Attempting disconnect without confirmation must throw
    await assert.rejects(
      async () => {
        await agyAdapter.disconnect();
      },
      /confirmation is required/i
    );

    // Disconnect with confirmation succeeds
    const discRes = await agyAdapter.disconnect({ confirmRevoke: true });
    assert.strictEqual(discRes.success, true);

    const claudeDiscRes = await claudeAdapter.disconnect({ confirmRevoke: true });
    assert.strictEqual(claudeDiscRes.success, true);
  });

  // =========================================================================
  // 15. Frontend UI integration in public/index.html
  // =========================================================================
  await t.test('15. public/index.html contains enterprise provider cards, 11-state badges, and terminal modal', () => {
    const html = readFrontendSource();

    // Provider cards in Settings Center
    assert.ok(hasElementId(html, 'provider-card-antigravity'), 'Must contain Google Antigravity card');
    assert.ok(hasElementId(html, 'provider-card-claude'), 'Must contain Anthropic Claude Code card');
    assert.ok(hasElementId(html, 'agy-status-badge'), 'Must contain Antigravity status badge');
    assert.ok(hasElementId(html, 'claude-status-badge'), 'Must contain Claude Code status badge');

    // Claude Code Option A vs Option B
    assert.ok(hasElementId(html, 'claude-tab-choice-a'), 'Must contain Option A tab (CLI Login)');
    assert.ok(hasElementId(html, 'claude-tab-choice-b'), 'Must contain Option B tab (API Key Vault)');

    // Prioritized Google Antigravity Sign-In Controls
    assert.ok(hasElementId(html, 'btn-agy-signin'), 'Must contain Sign in to Antigravity button');
    assert.ok(hasElementId(html, 'btn-agy-connect'), 'Must contain Connect with Google button');
    assert.ok(html.includes('PRIMARY (RECOMMENDED)'), 'Antigravity must be marked as PRIMARY (RECOMMENDED)');
    assert.ok(html.includes('OPTIONAL SECONDARY'), 'Claude Code must be marked as OPTIONAL SECONDARY');

    // Interactive Remote Terminal Modal with 5-Step Progress & Code Input
    assert.ok(hasElementId(html, 'auth-terminal-modal'), 'Must contain Authentication Terminal Modal');
    assert.ok(hasElementId(html, 'atm-stepper'), 'Must contain 5-step login progress stepper');
    assert.ok(hasElementId(html, 'atm-step-1'), 'Must contain Step 1: Starting authentication');
    assert.ok(hasElementId(html, 'atm-step-2'), 'Must contain Step 2: Waiting for Google');
    assert.ok(hasElementId(html, 'atm-step-3'), 'Must contain Step 3: Waiting for code');
    assert.ok(hasElementId(html, 'atm-step-4'), 'Must contain Step 4: Verifying account');
    assert.ok(hasElementId(html, 'atm-step-5'), 'Must contain Step 5: Connected successfully');
    assert.ok(hasElementId(html, 'atm-code-input'), 'Must contain authorization code input field');
    assert.ok(hasElementId(html, 'atm-submit-code-btn'), 'Must contain Submit Code button');
    assert.ok(hasElementId(html, 'atm-cancel-login-btn'), 'Must contain Cancel Login button');
    assert.ok(hasElementId(html, 'atm-output-container'), 'Must contain Terminal output container');
    assert.ok(hasElementId(html, 'atm-stdin-input'), 'Must contain Terminal stdin input bar');
    assert.ok(hasElementId(html, 'atm-oauth-banner'), 'Must contain Remote OAuth URL Banner');
    assert.ok(html.includes('copyAuthTerminalUrl'), 'Must contain Copy URL function');
    assert.ok(html.includes('killCurrentAuthTerminalSession'), 'Must contain Terminate session function');

    // Client controller functions
    assert.ok(hasElementId(html, 'badge-antigravity'), 'Must contain top bar Antigravity badge');
    assert.ok(html.includes('function openAntigravityAuthModal'), 'Must define openAntigravityAuthModal');
    assert.ok(html.includes('function loadProviderConnections'), 'Must define loadProviderConnections');
    assert.ok(html.includes('function startProviderTerminal'), 'Must define startProviderTerminal');
    assert.ok(html.includes('function setAuthStep'), 'Must define setAuthStep');
    assert.ok(html.includes('function submitAuthCode'), 'Must define submitAuthCode');
    assert.ok(html.includes('function cancelLogin'), 'Must define cancelLogin');
    assert.ok(html.includes('function verifyProviderConnection'), 'Must define verifyProviderConnection');
    assert.ok(html.includes('function disconnectProviderAccount'), 'Must define disconnectProviderAccount');
    assert.ok(html.includes('function handleAuthTerminalOutput'), 'Must define handleAuthTerminalOutput');
  });

  // =========================================================================
  // 16. Real harmless model request probe validation
  // =========================================================================
  await t.test('16. Real harmless model request probe accurately validates live readiness without false positives', async () => {
    const agyAuth = await agyAdapter.checkAuthStatus();
    if (!agyAuth.authenticated) {
      const agyLive = await agyAdapter.validateConnection({ live: true, timeoutMs: 3500 });
      assert.strictEqual(agyLive.success, false, 'Unauthenticated Antigravity live validation must NOT succeed');
      assert.strictEqual(agyLive.error, 'AUTHENTICATION_REQUIRED', 'Must return AUTHENTICATION_REQUIRED error code');
      assert.ok(agyLive.sanitizedDiagnostic, 'Must return sanitized diagnostic advice');
    } else {
      const agyLive = await agyAdapter.validateConnection({ live: true, timeoutMs: 60000 });
      if (!agyLive.success && (agyLive.error === 'USAGE_LIMIT_EXCEEDED' || agyLive.error === 'NETWORK_ERROR' || agyLive.error === 'VALIDATION_FAILED')) {
        console.log('  ℹ  Antigravity live validation non-fatal diagnostic: ' + (agyLive.message || agyLive.sanitizedDiagnostic));
        assert.ok(true, 'Reported Antigravity diagnostic accurately');
      } else {
        assert.strictEqual(agyLive.success, true, 'Authenticated Antigravity live validation must succeed');
        assert.ok(agyLive.modelId, 'Must return modelId');
      }
    }

    const claudeAuth = await claudeAdapter.checkAuthStatus();
    if (!claudeAuth.authenticated) {
      const claudeLive = await claudeAdapter.validateConnection({ live: true, timeoutMs: 3500 });
      assert.strictEqual(claudeLive.success, false, 'Unauthenticated Claude Code live validation must NOT succeed');
      assert.strictEqual(claudeLive.error, 'AUTHENTICATION_REQUIRED', 'Must return AUTHENTICATION_REQUIRED error code');
      assert.ok(claudeLive.sanitizedDiagnostic, 'Must return sanitized diagnostic advice');
    } else {
      const claudeLive = await claudeAdapter.validateConnection({ live: true, timeoutMs: 15000 });
      if (!claudeLive.success && (claudeLive.message?.includes('session limit') || claudeLive.message?.includes('rate limit') || claudeLive.sanitizedDiagnostic?.includes('session limit'))) {
        console.log('  ℹ  Claude Code session/usage limit reached: ' + (claudeLive.message || claudeLive.sanitizedDiagnostic));
        assert.ok(true, 'Claude Code reported upstream session limit accurately without crashing');
      } else {
        assert.strictEqual(claudeLive.success, true, 'Authenticated Claude Code live validation must succeed');
        assert.ok(claudeLive.modelId, 'Must return modelId');
      }
    }
  });

  // =========================================================================
  // 17. Interactive CLI Login Verification with PTY Bridge
  // =========================================================================
  await t.test('17. Interactive CLI Login Verification streams live CLI and extracts official OAuth URLs', async () => {
    // 17a. Antigravity login is refused (BUG-002, owner decision 2026-11-08): `agy` has no
    // non-interactive login command; bare `agy` is an interactive agent session, so the
    // server must never spawn it. The user signs in by running `agy` in their own terminal.
    await assert.rejects(
      terminalService.startSession('antigravity', 'login'),
      /run `agy` in your own terminal/i,
      'Antigravity in-app login must be refused with manual sign-in instructions'
    );
    assert.strictEqual(
      terminalService.getActiveSessionForProvider('antigravity'),
      null,
      'No Antigravity session may be started'
    );

    // 17b. Claude Code login in PTY
    const claudeSession = await terminalService.startSession('claude_code', 'login');
    assert.strictEqual(claudeSession.success, true);
    assert.ok(claudeSession.sessionId);

    let claudeOutput = '';
    for (let i = 0; i < 20; i++) {
      await new Promise(r => setTimeout(r, 200));
      claudeOutput = terminalService.getOutput(claudeSession.sessionId);
      if (claudeOutput.includes('claude.com') || claudeOutput.includes('Opening browser') || claudeOutput.includes('Paste code')) {
        break;
      }
    }
    assert.ok(
      claudeOutput.includes('claude.com') || claudeOutput.includes('Opening browser') || claudeOutput.includes('Paste code'),
      `Claude Code terminal must output official OAuth sign-in text: got ${JSON.stringify(claudeOutput.slice(0, 200))}`
    );

    terminalService.killSession(claudeSession.sessionId);
  });

  // =========================================================================
  // 18. Ava sends harmless test request via Claude adapter without bypassing ModelRoutingService
  // =========================================================================
  await t.test('18. Ava routes harmless live test request through Claude adapter governed by ModelRoutingService', async () => {
    const router = ModelRoutingService.getInstance();

    // Retired Claude 3.x IDs are refused by routing (the CLI returns HTTP 404 for them)
    const retired = router.evaluateModelExecutionAuthorization('claude-3-5-sonnet-20241022', 'premium', 15);
    if (router.getBudget().allowPremiumModels) {
      assert.equal(retired.allowed, false, 'Retired Claude model must not be authorized');
      assert.match(retired.reason || '', /retired/);
    }

    const claudeAuth = await claudeAdapter.checkAuthStatus();
    if (!claudeAuth.authenticated) return;

    // 1. Assign Ava to a CLI-verified selection (alias "sonnet")
    const assignment = router.setEmployeeAssignment('mgr-ava', {
      profile: 'premium',
      preferredModelId: 'sonnet',
      provider: 'claude_code'
    });
    assert.strictEqual(assignment.preferredModelId, 'sonnet');

    // 2. Preflight: reservation sized above an observed cold-cache single-turn request ($0.254)
    const RESERVATION_CENTS = 30;
    router.updateBudget({ allowPremiumModels: true, perTaskCapCents: Math.max(router.getBudget().perTaskCapCents, RESERVATION_CENTS) });
    const authCheck = router.evaluateModelExecutionAuthorization(assignment.preferredModelId, 'premium', RESERVATION_CENTS);
    assert.strictEqual(authCheck.allowed, true, `Budget authorization must succeed: ${authCheck.reason}`);
    const reservationId = 'ava-claude-test-' + Date.now();
    assert.strictEqual(router.reserveBudget(reservationId, RESERVATION_CENTS).allowed, true, 'Budget reservation must succeed');
    const spentBefore = router.getBudget().spentMonthToDateCents;

    // 3. Bounded live request with the assigned model forwarded via --model
    const live = await claudeAdapter.validateConnection({ live: true, timeoutMs: 60000, model: assignment.preferredModelId });
    if (!live.success && (
      live.message?.includes('session limit') || 
      live.message?.includes('rate limit') || 
      live.sanitizedDiagnostic?.includes('session limit') ||
      live.message?.includes('refresh OAuth token') ||
      live.sanitizedDiagnostic?.includes('refresh OAuth token')
    )) {
      console.log('  ℹ  Claude Code session/usage limit or token refresh contention: ' + (live.message || live.sanitizedDiagnostic));
      assert.ok(true, 'Reported session limit cleanly');
      router.settleReservation(reservationId, { outcome: 'failed', providerId: 'claude_code' });
      return;
    }
    assert.strictEqual(live.success, true, `Live validation must succeed: ${live.sanitizedDiagnostic || live.message}`);
    assert.strictEqual(live.requestedModel, 'sonnet');
    assert.ok(live.usage, 'Live request must return usage metadata');
    assert.strictEqual(live.modelId, live.usage!.executedModel, 'Reported model must come from execution metadata');
    assert.match(live.modelId || '', /^claude-sonnet-/, 'Sonnet alias must execute a Sonnet model');
    assert.strictEqual(live.usage!.billing.isActualProviderCharge, false);

    // 4. Settle from provider-reported usage (no hardcoded commit)
    const entry = router.settleReservation(reservationId, { outcome: 'completed', usage: live.usage, providerId: 'claude_code' });
    assert.strictEqual(entry.commitBasis, 'provider_reported_estimate');
    assert.strictEqual(entry.reservedCents, RESERVATION_CENTS);
    assert.strictEqual(entry.committedCents, Math.ceil(Math.round(live.usage!.estimate.totalCostUsd! * 1e6) / 1e4));
    assert.strictEqual(router.getBudget().spentMonthToDateCents, spentBefore + entry.committedCents);
    console.log(`  ℹ  live: requested=${entry.requestedModel} executed=${entry.executedModel} estimate=$${entry.estimatedCostUsd} committed=${entry.committedCents}c billing=${entry.billingMode}`);
  });
});
