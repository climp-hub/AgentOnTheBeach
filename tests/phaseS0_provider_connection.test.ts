import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import test from 'node:test';
import assert from 'node:assert/strict';

// Ensure test environment flags are set for CredentialStore encryption
process.env.NODE_ENV = 'test';
process.env.INTEGRATION_SECRET_KEY = process.env.INTEGRATION_SECRET_KEY || 'synthetic-test-sandbox-key-2026-isolated';

import { ProviderConnectionManager } from '../src/connection/ProviderConnectionManager';
import { GoogleAntigravityAdapter } from '../src/connection/adapters/GoogleAntigravityAdapter';
import { ClaudeCodeAdapter } from '../src/connection/adapters/ClaudeCodeAdapter';
import { OpenCodeAdapter } from '../src/connection/adapters/OpenCodeAdapter';
import { ProviderCapabilityRegistry } from '../src/connection/ProviderCapabilityRegistry';
import { CredentialVault } from '../src/connection/CredentialVault';
import { ProviderHealthMonitor } from '../src/connection/ProviderHealthMonitor';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { createServer } from '../src/server/server';
import { installOfficeSession } from './helpers/officeSession';
import http from 'http';
import { execSync } from 'child_process';

/**
 * Independent ground truth for the Claude CLI's own OAuth session (e.g. claude.ai Pro).
 * That session lives outside CredentialVault, so "no API key" does not imply "unauthenticated".
 */
function claudeCliLoggedIn(): boolean {
  try {
    const out = execSync('claude auth status', { timeout: 5000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const m = out.match(/\{[\s\S]*\}/);
    return Boolean(m && JSON.parse(m[0]).loggedIn === true);
  } catch {
    return false;
  }
}

test('Phase S.0: AI Provider Account Connection & Authentication Center', async (t) => {
  const manager = ProviderConnectionManager.getInstance();

  // Clean test setup
  manager.clearCaches();

  // =========================================================================
  // 1. Provider Adapter Contracts & Registration
  // =========================================================================
  await t.test('1. Provider adapters adhere to IProviderAuthAdapter contract', async () => {
    const adapters = manager.getAllAdapters();
    assert.equal(adapters.length, 3, 'Must register exactly 3 adapters (Antigravity, Claude Code, OpenCode)');

    const ids = adapters.map(a => a.id).sort();
    assert.deepEqual(ids, ['antigravity', 'claude_code', 'opencode']);

    for (const adapter of adapters) {
      assert.ok(adapter.id, 'Adapter must have an id');
      assert.ok(adapter.displayName, 'Adapter must have a displayName');
      assert.ok(adapter.description, 'Adapter must have a description');
      assert.ok(Array.isArray(adapter.supportedAuthTypes), 'Adapter must declare supportedAuthTypes');
      assert.equal(typeof adapter.detectInstallation, 'function');
      assert.equal(typeof adapter.checkAuthStatus, 'function');
      assert.equal(typeof adapter.initiateAuth, 'function');
      assert.equal(typeof adapter.retrieveAvailableModels, 'function');
      assert.equal(typeof adapter.retrieveCapabilities, 'function');
      assert.equal(typeof adapter.validateConnection, 'function');
      assert.equal(typeof adapter.disconnect, 'function');
    }
  });

  // =========================================================================
  // 2. Installation Detection Across AI Runtimes
  // =========================================================================
  await t.test('2. Accurately detects runtime installation status and versions', async () => {
    const agy = manager.getAdapter('antigravity');
    const claude = manager.getAdapter('claude_code');
    const opencode = manager.getAdapter('opencode');

    assert.ok(agy && claude && opencode);

    // OpenCode is installed in the test environment (1.18.35)
    const openInstall = await opencode.detectInstallation();
    assert.equal(openInstall.installed, true, 'OpenCode CLI must be detected as installed');
    assert.ok(openInstall.version?.includes('1.18'), 'OpenCode version must match 1.18.x');

    // Claude Code is installed in the test environment (2.1.295)
    const claudeInstall = await claude.detectInstallation();
    assert.equal(claudeInstall.installed, true, 'Claude Code CLI must be detected as installed');
    assert.ok(claudeInstall.version?.includes('2.1'), 'Claude Code version must match 2.1.x');

    // Google Antigravity CLI detection
    const agyInstall = await agy.detectInstallation();
    assert.equal(agyInstall.installed, true, 'Antigravity CLI (agy) must be detected as installed');
    assert.ok(agyInstall.version?.length, 'Antigravity version must be detected');
  });

  // =========================================================================
  // 3. Authentication State Detection & Distinction
  // =========================================================================
  await t.test('3. Distinguishes unauthenticated from connected runtime states', async () => {
    const claude = manager.getAdapter('claude_code')!;
    const opencode = manager.getAdapter('opencode')!;

    // OpenCode free tier is connected out-of-the-box
    const openAuth = await opencode.checkAuthStatus();
    assert.equal(openAuth.authenticated, true, 'OpenCode free tier is functional without credentials');
    assert.equal(openAuth.authMethod, 'opencode_free_tier');

    // Without an API key, Claude Code's state must match the CLI's own OAuth session exactly
    if (!process.env.ANTHROPIC_API_KEY) {
      const claudeAuth = await claude.checkAuthStatus();
      const cliLoggedIn = claudeCliLoggedIn();
      assert.equal(claudeAuth.authenticated, cliLoggedIn, 'Claude Code auth state must match `claude auth status`');
      if (cliLoggedIn) {
        assert.notEqual(claudeAuth.authMethod, 'anthropic_api_key', 'CLI session must not be reported as an API key');
      } else {
        assert.equal(claudeAuth.authMethod, 'none');
      }
    }
  });

  // =========================================================================
  // 4. Credential Storage, Masking, and Strict Redaction
  // =========================================================================
  await t.test('4. CredentialVault safely encrypts, masks, and redacts provider secrets', async () => {
    const testApiKey = 'sk-ant-test-credential-vault-sample-key-1234567890';
    const claude = manager.getAdapter('claude_code')!;

    // 1. Store API key
    const storeRes = await claude.initiateAuth({ apiKey: testApiKey });
    assert.equal(storeRes.success, true);
    assert.equal(storeRes.status, 'connected');

    // 2. Verify masked retrieval (full key must NEVER be in masked string)
    assert.equal(CredentialVault.hasCredential('claude_code'), true);
    const masked = CredentialVault.getMaskedCredential('claude_code');
    assert.ok(masked && masked.includes('...'), 'Masked key must redact middle characters');
    assert.ok(!masked?.includes('credential-vault-sample'), 'Masked key must not expose inner secret');

    // 3. Verify checkAuthStatus now reports authenticated
    const authStatus = await claude.checkAuthStatus();
    assert.equal(authStatus.authenticated, true);
    assert.equal(authStatus.authMethod, 'anthropic_api_key');

    // 4. Test redaction helper
    const rawLog = `Calling Claude Code with token: ${testApiKey} on localhost`;
    const redactedLog = CredentialVault.sanitizeDiagnostic(rawLog);
    assert.ok(!redactedLog.includes(testApiKey), 'Diagnostic logs must redact Anthropic keys');
    assert.ok(redactedLog.includes('[REDACTED'), 'Diagnostic logs must insert redaction marker');
  });

  // =========================================================================
  // 5. Invalid Credentials & Validation Failure Handling
  // =========================================================================
  await t.test('5. Rejects invalid credential formats and handles auth failures cleanly', async () => {
    // Malformed Claude key
    assert.throws(
      () => CredentialVault.storeCredential('claude_code', 'too-short'),
      /Invalid Anthropic API key format/
    );

    // Empty secret
    assert.throws(
      () => CredentialVault.storeCredential('claude_code', '   '),
      /Invalid or empty secret/
    );

    // Malformed Antigravity key
    assert.throws(
      () => CredentialVault.storeCredential('antigravity', 'short'),
      /Invalid Google\/Gemini API key/
    );
  });

  // =========================================================================
  // 6. Capability Registry & Matrix Inspection
  // =========================================================================
  await t.test('6. ProviderCapabilityRegistry exposes typed capabilities and requirement matching', () => {
    const agyCaps = ProviderCapabilityRegistry.getCapabilities('antigravity');
    assert.equal(agyCaps.coding, true);
    assert.equal(agyCaps.subagentExecution, true, 'Antigravity natively supports subagents');
    assert.equal(agyCaps.costAccounting, false);

    const claudeCaps = ProviderCapabilityRegistry.getCapabilities('claude_code');
    assert.equal(claudeCaps.coding, true);
    assert.equal(claudeCaps.subagentExecution, true, 'Claude Code supports subagent execution');
    assert.equal(claudeCaps.costAccounting, true, 'Claude Code reports token costs');

    const openCaps = ProviderCapabilityRegistry.getCapabilities('opencode');
    assert.equal(openCaps.coding, true);
    assert.equal(openCaps.subagentExecution, false, 'OpenCode CLI does not natively spawn independent subagents');

    // Requirement matching
    const match1 = ProviderCapabilityRegistry.satisfiesRequirements('antigravity', {
      coding: true,
      subagentExecution: true
    });
    assert.equal(match1.satisfied, true);
    assert.equal(match1.missing.length, 0);

    const match2 = ProviderCapabilityRegistry.satisfiesRequirements('opencode', {
      subagentExecution: true
    });
    assert.equal(match2.satisfied, false);
    assert.deepEqual(match2.missing, ['subagentExecution']);
  });

  // =========================================================================
  // 7. Dynamic Model Discovery Across Runtimes
  // =========================================================================
  await t.test('7. Discovers and categorizes models across connected providers', async () => {
    const agy = manager.getAdapter('antigravity')!;
    const opencode = manager.getAdapter('opencode')!;

    const agyModels = await agy.retrieveAvailableModels();
    assert.ok(agyModels.length >= 3, 'Antigravity should enumerate Gemini models');
    assert.ok(agyModels.some(m => m.modelId === 'gemini-3.8-flash'));

    const openModels = await opencode.retrieveAvailableModels();
    assert.ok(openModels.length > 0, 'OpenCode should enumerate local models');
    assert.ok(openModels.some(m => m.tier === 'free'), 'OpenCode must contain free-tier models');
  });

  // =========================================================================
  // 8. Connection Validation & Health Checks
  // =========================================================================
  await t.test('8. Validates connection and records timestamped validation results', async () => {
    const validation = await manager.validateProvider('opencode', { live: false });
    assert.equal(validation.success, true);
    assert.ok(validation.latencyMs >= 0);
    assert.ok(validation.timestamp);
    assert.equal(validation.providerIdentity, 'opencode.sst.local_runtime');

    // Retrieve account info to confirm validation was persisted
    const account = await manager.getProviderAccount('opencode');
    assert.ok(account.lastValidationResult, 'Account info must reflect persisted validation result');
    assert.equal(account.lastValidationResult?.success, true);
  });

  // =========================================================================
  // 9. Safe Disconnection with Explicit Confirmation Enforcement
  // =========================================================================
  await t.test('9. Disconnect requires explicit confirmation and cleans up credentials safely', async () => {
    const claude = manager.getAdapter('claude_code')!;

    // 1. Unconfirmed disconnect must throw
    await assert.rejects(
      async () => manager.disconnectProvider('claude_code', { confirmRevoke: false }),
      /Explicit confirmation is required/
    );

    // 2. Confirmed disconnect succeeds
    const discRes = await manager.disconnectProvider('claude_code', { confirmRevoke: true });
    assert.equal(discRes.success, true);
    assert.equal(CredentialVault.hasCredential('claude_code'), false, 'Credentials must be wiped on disconnect');

    // 3. Vault credential is gone; any remaining auth can only be the CLI's own OAuth session
    //    (tests never run `claude auth logout`, so that session is intentionally preserved)
    const postAuth = await claude.checkAuthStatus();
    assert.notEqual(postAuth.authMethod, 'anthropic_api_key', 'Revoked API key must no longer authenticate');
    if (!process.env.ANTHROPIC_API_KEY) {
      assert.equal(postAuth.authenticated, claudeCliLoggedIn(), 'Post-disconnect auth must match `claude auth status`');
    }
  });

  // =========================================================================
  // 10. Provider Health Monitor Caching & Latency
  // =========================================================================
  await t.test('10. ProviderHealthMonitor caches health results and measures latency', async () => {
    const monitor = new ProviderHealthMonitor();
    const opencode = manager.getAdapter('opencode')!;

    const check1 = await monitor.checkProvider(opencode);
    assert.equal(check1.status, 'connected');
    assert.ok(check1.latencyMs >= 0);

    // Immediate second check should hit cache
    const check2 = await monitor.checkProvider(opencode);
    assert.equal(check2.lastCheckedAt, check1.lastCheckedAt, 'Second immediate check should return cached result');

    // Invalidation clears cache
    monitor.invalidate('opencode');
    const check3 = await monitor.checkProvider(opencode);
    assert.ok(new Date(check3.lastCheckedAt).getTime() >= new Date(check1.lastCheckedAt).getTime());
  });

  // =========================================================================
  // 11. REST API Endpoints Verification
  // =========================================================================
  await t.test('11. Server REST endpoints expose connection operations and security bounds', async () => {
    const engine = new OfficeEngine();
    const { server, sessionToken } = createServer(engine);
    const restoreOfficeSession = installOfficeSession(server, sessionToken);
    await new Promise<void>((resolve) => server.listen(0, () => resolve()));
    const port = (server.address() as any).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      // 1. GET /api/connections
      const resAll = await fetch(`${baseUrl}/api/connections`);
      assert.equal(resAll.status, 200);
      const dataAll = await resAll.json();
      assert.equal(dataAll.success, true);
      assert.equal(dataAll.count, 3);
      assert.ok(Array.isArray(dataAll.connections));

      // 2. GET /api/connections/capabilities
      const resCaps = await fetch(`${baseUrl}/api/connections/capabilities`);
      assert.equal(resCaps.status, 200);
      const dataCaps = await resCaps.json();
      assert.equal(dataCaps.success, true);
      assert.ok(dataCaps.capabilities.antigravity);
      assert.ok(dataCaps.capabilities.claude_code);
      assert.ok(dataCaps.capabilities.opencode);

      // 3. GET /api/connections/opencode
      const resSingle = await fetch(`${baseUrl}/api/connections/opencode`);
      assert.equal(resSingle.status, 200);
      const dataSingle = await resSingle.json();
      assert.equal(dataSingle.success, true);
      assert.equal(dataSingle.connection.providerId, 'opencode');

      // 4. POST /api/connections/opencode/validate
      const resVal = await fetch(`${baseUrl}/api/connections/opencode/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ live: false })
      });
      assert.equal(resVal.status, 200);
      const dataVal = await resVal.json();
      assert.equal(dataVal.success, true);
      assert.ok(dataVal.validation.timestamp);

      // 5. POST /api/connections/opencode/disconnect without confirmation -> 400 Bad Request
      const resDiscFail = await fetch(`${baseUrl}/api/connections/opencode/disconnect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmRevoke: false })
      });
      assert.equal(resDiscFail.status, 400);

      // 6. POST /api/connections/opencode/disconnect with confirmation -> 200 OK
      const resDiscOk = await fetch(`${baseUrl}/api/connections/opencode/disconnect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmRevoke: true })
      });
      assert.equal(resDiscOk.status, 200);
      const dataDisc = await resDiscOk.json();
      assert.equal(dataDisc.success, true);
    } finally {
      restoreOfficeSession();
      server.close();
    }
  });
});
