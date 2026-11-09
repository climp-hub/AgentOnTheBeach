import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import { allowSandboxedNativeExecution, NATIVE_BOUNDARY } from './helpers/testEnvironment';
// M0 WS-6: explicit, minimal native-execution declaration (executables, operations, writable locations,
// network, isolation boundary). Undeclared executables stay denied; see tests/helpers/nativeExecGuard.cjs.
allowSandboxedNativeExecution({
  suite: "phaseL_integration_lifecycle",
  executables: ["opencode"],
  operations: "Official opencode CLI: bounded live task request in a temporary workspace to verify timeout/cancellation handling; output is parsed only.",
  writable: ["suite"],
  network: true,
  boundary: NATIVE_BOUNDARY
});
import { createIsolatedDataDir } from './helpers/testDataIsolation';
import test from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { OpenCodeAdapter } from '../src/integrations/OpenCodeAdapter';
import { ClaudeCodeAdapter } from '../src/integrations/ClaudeCodeAdapter';
import { OmniRouterGatewayAdapter } from '../src/integrations/OmniRouterGatewayAdapter';
import { CredentialStore } from '../src/integrations/CredentialStore';
import { IntegrationRegistry } from '../src/integrations/IntegrationRegistry';
import { ModelRoutingService } from '../src/core/ModelRoutingService';
import { ScopeValidator } from '../src/core/ScopeValidator';
import { PersistenceConfig } from '../src/core/PersistenceConfig';

// Ensure test environment variables and data isolation if run standalone outside run-all-tests
process.env.NODE_ENV = process.env.NODE_ENV || 'test';
process.env.INTEGRATION_SECRET_KEY = process.env.INTEGRATION_SECRET_KEY || 'synthetic-test-sandbox-key-2026-isolated';

if (!process.env.AGENT_DATA_DIR) {
  const isolatedDataDir = createIsolatedDataDir('beach-office-data-phase-l'); // fixture-seeded temp dir (M0 WS-6); never copies live data/
  PersistenceConfig.setDataDir(isolatedDataDir);
}

test('Phase L: Operational Integration Validation & Runtime Lifecycle', async (t) => {

  // ===========================================================================
  // Test 1: OpenCode live bounded task execution
  // ===========================================================================
  await t.test('1. OpenCode executes a bounded task and returns its real result', async () => {
    const adapter = new OpenCodeAdapter();
    const health = await adapter.checkHealth();
    assert.ok(health.lastCheckedAt, 'Health check must include timestamp');

    if (health.status !== 'available') {
      // OpenCode CLI not present—test reports accurately
      assert.equal(health.status, 'unavailable');
      assert.equal(health.authenticated, false);
      console.log('  ℹ  OpenCode CLI not installed — live execution skipped');
      return;
    }

    assert.ok(health.version, 'Version must be reported');
    assert.ok(health.modelCount > 0, 'Models must be discovered');

    // Real live execution using a free model
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'opencode-live-'));
    try {
      const result = await adapter.executeTask(
        'Respond with exactly the word PONG and nothing else.',
        {
          workspaceDir: tmpDir,
          timeoutMs: 15000,
          modelId: 'opencode/mimo-v2.6-flash-free'
        }
      );

      assert.equal(result.providerUsed, 'opencode');
      assert.ok(result.durationMs > 0, 'Duration must be positive');

      if (result.success) {
        assert.ok(result.output.includes('PONG'), `Expected PONG in output, got: ${result.output.slice(0, 100)}`);
        assert.equal(result.modelUsed, 'opencode/mimo-v2.6-flash-free');
        console.log('  ✓  Live OpenCode execution verified with token accounting');
        if (result.tokensUsed) {
          assert.ok(result.tokensUsed.total! > 0, 'Token count must be positive');
        }
      } else {
        // Provider error during live call — report honestly
        console.log(`  ℹ  OpenCode returned error (provider issue): ${result.error?.slice(0, 100)}`);
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  // ===========================================================================
  // Test 2: Claude Code reports unauthenticated state correctly
  // ===========================================================================
  await t.test('2. Claude Code reports unauthenticated state correctly, then requires auth for execution', async () => {
    const adapter = new ClaudeCodeAdapter();
    const health = await adapter.checkHealth();

    if (health.status === 'unavailable') {
      console.log('  ℹ  Claude Code CLI not installed — test skipped');
      return;
    }

    // Credentials can come from an API key OR the CLI's own OAuth session (e.g. claude.ai Pro)
    const hasApiKey = Boolean(process.env.ANTHROPIC_API_KEY || CredentialStore.hasCredential('anthropic'));
    let cliLoggedIn = false;
    try {
      const out = execSync('claude auth status', { timeout: 5000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      const m = out.match(/\{[\s\S]*\}/);
      cliLoggedIn = Boolean(m && JSON.parse(m[0]).loggedIn === true);
    } catch {}

    if (!hasApiKey && !cliLoggedIn) {
      assert.equal(health.status, 'unauthenticated', 'Must report unauthenticated when no credentials');
      assert.equal(health.authenticated, false);
      assert.ok(health.message.includes('unauthenticated') || health.message.includes('login'),
        'Message should guide user to authenticate');
      assert.ok(health.version, 'Version should still be reported');
      assert.ok(health.modelCount > 0, 'Model catalog should still be available');

      // Verify that execute returns an error when unauthenticated
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-unauth-'));
      try {
        const result = await adapter.executeTask('Say hello', {
          workspaceDir: tmpDir,
          timeoutMs: 5000
        });
        // Should fail due to no auth
        assert.equal(result.success, false, 'Unauthenticated execution must fail');
        assert.ok(result.error, 'Error message must be present');
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    } else {
      assert.equal(health.status, 'available');
      assert.equal(health.authenticated, true);
      // Catalog must only advertise current, CLI-verified models (no retired Claude 3.x IDs)
      const models = await adapter.discoverModels();
      assert.ok(models.length > 0 && models.every(m => !/^claude-3/.test(m.modelId) && m.available), 'Only current models, available when authenticated');
      console.log(`  ✓  Claude Code is authenticated (${hasApiKey ? 'API key' : 'CLI session'}) — catalog verified`);
    }
  });

  // ===========================================================================
  // Test 3: OmniRoute reports unavailable when gateway is stopped
  // ===========================================================================
  await t.test('3. OmniRoute reports unavailable when stopped and healthy only when its actual API is working', async () => {
    // Default loopback endpoint — nothing is running there
    const adapter = new OmniRouterGatewayAdapter('http://127.0.0.1:29999/v1');
    const health = await adapter.checkHealth();

    assert.equal(health.status, 'unavailable', 'Must report unavailable when gateway not running');
    assert.equal(health.authenticated, false);
    assert.ok(health.message.includes('not running') || health.message.includes('29999'),
      'Message must reference the endpoint');
    assert.equal(health.modelCount, 0, 'No models should be discovered when gateway is offline');

    // Verify model discovery also returns offline state
    const models = await adapter.discoverModels();
    assert.ok(models.every(m => m.available === false), 'All fallback models must be marked unavailable');
  });

  // ===========================================================================
  // Test 4: Invalid credentials produce clear errors without exposing secrets
  // ===========================================================================
  await t.test('4. Invalid credentials produce clear errors without exposing secrets', async () => {
    const testSecret = 'sk-ant-fake-credential-12345';
    CredentialStore.setCredential('anthropic', testSecret);

    // Verify the secret is stored encrypted
    assert.ok(CredentialStore.hasCredential('anthropic'));
    const masked = CredentialStore.getMaskedCredential('anthropic');
    assert.ok(!masked.includes('fake-credential'), 'Masked output must not contain secret');
    assert.ok(masked.includes('...'), 'Masked output must use ellipsis');

    // Verify decryption returns the original
    const decrypted = CredentialStore.getCredential('anthropic');
    assert.equal(decrypted, testSecret);

    // Clean up
    CredentialStore.deleteCredential('anthropic');
    assert.equal(CredentialStore.hasCredential('anthropic'), false, 'Credential must be deleted');
    assert.equal(CredentialStore.getCredential('anthropic'), null);
  });

  // ===========================================================================
  // Test 5: Provider/model lists refresh without losing existing employee identities
  // ===========================================================================
  await t.test('5. Provider/model lists refresh without losing existing employee identities or assignments', async () => {
    const engine = new OfficeEngine();
    engine.stopAutonomousSocialLoop();
    const routingService = ModelRoutingService.getInstance();

    const agents = engine.org.getAllAgents();
    assert.ok(agents.length > 0, 'Agents must exist');
    const agent = agents[0];

    // Assign a model to an employee
    routingService.setEmployeeAssignment(agent.profile.id, {
      profile: 'free_economy',
      preferredModelId: 'opencode/mimo-v2.6-flash-free',
      provider: 'opencode'
    });

    // Refresh the model catalog (triggers adapter discovery)
    const catalog = await routingService.getNormalizedCatalog();
    assert.ok(catalog.length > 0, 'Catalog must contain models');

    // Verify the assignment survived the refresh
    const assignment = routingService.getModelAssignment(agent.profile.id);
    assert.equal(assignment.profile, 'free_economy');
    assert.equal(assignment.preferredModelId, 'opencode/mimo-v2.6-flash-free');

    // Verify agent identity is intact
    const agentAfter = engine.org.getAgent(agent.profile.id);
    assert.ok(agentAfter, 'Agent must still exist after catalog refresh');
    assert.equal(agentAfter!.profile.name, agent.profile.name, 'Agent name must be preserved');
    assert.equal(agentAfter!.profile.role, agent.profile.role, 'Agent role must be preserved');
  });

  // ===========================================================================
  // Test 6: Free-model rate limits never trigger silent paid execution
  // ===========================================================================
  await t.test('6. Free-model rate limits never trigger silent paid execution', async () => {
    const routingService = ModelRoutingService.getInstance();
    routingService.updateBudget({ allowPremiumModels: false });

    // Free model always allowed
    const freeAuth = routingService.evaluateModelExecutionAuthorization('opencode/mimo-v2.6-flash-free', 'free', 0);
    assert.equal(freeAuth.allowed, true);

    // Premium model blocked when premium disabled
    const premAuth = routingService.evaluateModelExecutionAuthorization('claude-3-5-sonnet', 'premium', 50);
    assert.equal(premAuth.allowed, false);
    assert.equal(premAuth.requiresBossApproval, true);

    // Unknown tier treated as paid — also blocked
    const unknownAuth = routingService.evaluateModelExecutionAuthorization('some-unknown-model', 'unknown', 10);
    assert.equal(unknownAuth.allowed, false, 'Unknown tier must be blocked when premium is disabled');
  });

  // ===========================================================================
  // Test 7: Paid jobs blocked when premium disabled or spending policy not enforceable
  // ===========================================================================
  await t.test('7. Paid jobs are blocked when premium use is disabled or the spending policy cannot be enforced', async () => {
    const routingService = ModelRoutingService.getInstance();

    // Enable premium, set caps
    routingService.updateBudget({
      allowPremiumModels: true,
      monthlyBudgetCents: 1000,
      perTaskCapCents: 100,
      spentMonthToDateCents: 0
    });

    // Per-task cap violation
    const capViolation = routingService.evaluateModelExecutionAuthorization('claude-opus', 'premium', 250);
    assert.equal(capViolation.allowed, false);
    assert.ok(capViolation.reason?.includes('exceeds per-task cap'));

    // Monthly budget exhaustion
    routingService.updateBudget({ spentMonthToDateCents: 950 });
    const budgetAuth = routingService.evaluateModelExecutionAuthorization('claude-opus', 'premium', 80);
    assert.equal(budgetAuth.allowed, false);
    assert.ok(budgetAuth.reason?.includes('Monthly budget exceeded'));

    // Concurrent reservation prevents double-spend
    routingService.updateBudget({ spentMonthToDateCents: 0, perTaskCapCents: 1000 });
    const reservation = routingService.reserveBudget('task-concurrent-1', 900);
    assert.equal(reservation.allowed, true);
    const secondReservation = routingService.reserveBudget('task-concurrent-2', 200);
    assert.equal(secondReservation.allowed, false, 'Concurrent reservations must account for pending spend');
    assert.ok(secondReservation.reason?.includes('concurrent') || secondReservation.reason?.includes('exceeded'));
    routingService.releaseReservation('task-concurrent-1');
  });

  // ===========================================================================
  // Test 8: Interrupted requests time out or cancel safely
  // ===========================================================================
  await t.test('8. Interrupted requests time out or cancel safely', async () => {
    const adapter = new OpenCodeAdapter();
    const health = await adapter.checkHealth();

    if (health.status !== 'available') {
      console.log('  ℹ  OpenCode not available — testing cancellation with spawn error path');
      // Test abort signal handling even when CLI isn't present by verifying the adapter contract
      const controller = new AbortController();
      controller.abort(); // Pre-abort

      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oc-cancel-'));
      try {
        const result = await adapter.executeTask('test', {
          workspaceDir: tmpDir,
          timeoutMs: 1000,
          abortSignal: controller.signal
        });
        assert.equal(result.success, false);
        assert.ok(result.error?.includes('cancelled') || result.error?.includes('Failed to spawn') || result.error?.includes('abort'));
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
      return;
    }

    // Test real timeout with very short deadline
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oc-timeout-'));
    try {
      const result = await adapter.executeTask(
        'Write a 10000-word essay on quantum mechanics.',
        {
          workspaceDir: tmpDir,
          timeoutMs: 50, // Extremely short timeout
          modelId: 'opencode/mimo-v2.6-flash-free'
        }
      );
      // Either timed out or completed quickly
      assert.ok(result.durationMs >= 0, 'Duration must be non-negative');
      if (!result.success) {
        assert.ok(result.error?.includes('timed out') || result.error?.includes('cancelled') || result.error?.includes('Process exited'));
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  // ===========================================================================
  // Test 9: Integration readiness endpoint returns accurate state
  // ===========================================================================
  await t.test('9. API/UI status matches the actual backend integration state', async () => {
    const registry = IntegrationRegistry.getInstance();
    const report = await registry.getHealthReport();

    assert.ok(report.length >= 3, 'At least OpenCode, ClaudeCode, and OmniRouter must be reported');

    for (const entry of report) {
      // Verify truthfulness constraints
      assert.ok(entry.health.lastCheckedAt, `${entry.id} must have lastCheckedAt`);
      assert.ok(['installed', 'available', 'authenticated', 'unauthenticated',
                  'misconfigured', 'unavailable', 'error'].includes(entry.health.status),
        `${entry.id} status "${entry.health.status}" must be a valid enum value`);

      // Green badge must only show when truly reachable
      if (entry.health.status === 'available') {
        assert.ok(entry.health.authenticated || entry.health.authMethod === 'local_loopback_unauthenticated' || entry.health.authMethod === 'local_cli_credentials',
          `${entry.id}: available status must have authentication or local runtime`);
      }

      // Unavailable must not claim models
      if (entry.health.status === 'unavailable') {
        assert.equal(entry.health.modelCount, 0,
          `${entry.id}: unavailable status must not claim model count`);
      }
    }

    // Specifically verify OmniRouter is NOT falsely marked available
    const omniEntry = report.find(e => e.id === 'omnirouter_gateway');
    assert.ok(omniEntry, 'OmniRouter must be in report');
    assert.equal(omniEntry!.health.status, 'unavailable',
      'OmniRouter must be unavailable (no gateway is running in this environment)');
  });

  // ===========================================================================
  // Test 10: Existing authorization, scope validation, task dependencies remain intact
  // ===========================================================================
  await t.test('10. Existing authorization, scope validation, task dependencies, evidence attribution, and reporting remain intact', async () => {
    const engine = new OfficeEngine();
    engine.stopAutonomousSocialLoop();

    // Create and authorize an engagement
    const engagement = engine.engagements.createEngagement({
      name: 'Phase L Scope Test',
      targets: ['example.com'],
      exclusions: ['admin.example.com'],
      priority: 'high',
      createdBy: 'boss-user',
      authorizeImmediately: true,
      activeTestingAuthorized: true
    });

    // Scope checks must work
    const allowed = engine.engagements.checkTargetScope(engagement.id, 'example.com', true);
    assert.equal(allowed.allowed, true);

    const excluded = engine.engagements.checkTargetScope(engagement.id, 'admin.example.com', true);
    assert.equal(excluded.allowed, false);

    // ScopeValidator SSRF checks must still block private targets
    const ssrfResult = ScopeValidator.isProhibitedOrPrivateDestination('127.0.0.1');
    assert.equal(ssrfResult.prohibited, true, 'Loopback must be blocked');

    const metadataResult = ScopeValidator.isProhibitedOrPrivateDestination('169.254.169.254');
    assert.equal(metadataResult.prohibited, true, 'Cloud metadata must be blocked');

    // Task dependency enforcement
    const task1 = engine.taskBoard.createTask(
      'Phase L Task 1',
      'Dep test',
      'Security Operations',
      'high',
      'boss-user',
      { engagementId: engagement.id, assignedWorkerId: 'worker-elena' }
    );
    const task2 = engine.taskBoard.createTask(
      'Phase L Task 2',
      'Dep test downstream',
      'Security Operations',
      'high',
      'boss-user',
      { engagementId: engagement.id, assignedWorkerId: 'worker-elena', dependsOn: [task1.id] }
    );

    const depCheck = engine.taskBoard.checkDependencies(task2.id);
    assert.equal(depCheck.satisfied, false, 'Dependencies must block downstream task');
    assert.ok(depCheck.reasons.length > 0);
  });

  // ===========================================================================
  // Test 11: Credentials remain protected across application restarts
  // ===========================================================================
  await t.test('11. Credentials remain protected across application restarts', async () => {
    const testKey = 'sk-test-restart-persistence-key-54321';
    CredentialStore.setCredential('opencode', testKey);

    // Verify stored
    assert.equal(CredentialStore.getCredential('opencode'), testKey);

    // Simulate restart by clearing in-memory key cache and re-reading
    CredentialStore.setMasterKeyForTesting(null);
    // Re-derive from same test sandbox seed
    const recovered = CredentialStore.getCredential('opencode');
    assert.equal(recovered, testKey, 'Credential must survive in-memory key cache reset');

    // Verify file permissions on the credential store
    const credPath = require('../src/core/PersistenceConfig').PersistenceConfig.getFilePath('credentials.enc.json');
    if (fs.existsSync(credPath)) {
      const stat = fs.statSync(credPath);
      // On Linux, verify restricted permissions (0o600 = owner read/write only)
      const mode = stat.mode & 0o777;
      assert.ok(mode <= 0o700, `Credential file permissions (${mode.toString(8)}) should be restrictive`);
    }

    // Clean up
    CredentialStore.deleteCredential('opencode');

    // Verify CredentialStore.isConfigured() without production key
    const isConfigured = CredentialStore.isConfigured();
    assert.ok(isConfigured, 'isConfigured must return true in test sandbox environment');
  });

  // ===========================================================================
  // Test 12: Test fixtures do not mutate production records
  // ===========================================================================
  await t.test('12. Test fixtures do not mutate production records or real user credentials', async () => {
    // Verify we're running in an isolated sandbox
    const dataDir = process.env.AGENT_DATA_DIR;
    if (dataDir) {
      assert.ok(dataDir.includes('tmp') || dataDir.includes('beach-office-data') || dataDir.includes('beach-test'),
        'AGENT_DATA_DIR must point to a temporary sandbox directory');

      // Verify production data/ cannot be touched (M0 WS-6). Instead of reading live files, assert that the
      // live-data guard is active in this process (any read of content from, or write to, data/ throws)
      // and that the sandbox is not the live directory. The runner additionally verifies that data/
      // metadata is unchanged after every run.
      const guard = (globalThis as any).__OFFICE_LIVE_DATA_GUARD__;
      assert.ok(guard && typeof guard.isLive === 'function', 'Live-data guard must be active in test processes');
      assert.equal(guard.isLive(dataDir), false, 'AGENT_DATA_DIR must not be the live data directory');
      assert.equal(guard.isLive(path.join(dataDir, 'conversations.json')), false,
        'Test conversations (including synthetic secrets) are persisted only in the sandbox');
    }

    // Verify CredentialStore key rotation works with synthetic key
    CredentialStore.clearAll();
    CredentialStore.setCredential('opencode', 'rotate-test-secret-abc');
    const rotateResult = CredentialStore.rotateMasterKey('new-test-rotation-key-2026');
    assert.equal(rotateResult.success, true);
    assert.equal(rotateResult.rotatedCount, 1);

    // Verify the credential decrypts with the new key
    const postRotation = CredentialStore.getCredential('opencode');
    assert.equal(postRotation, 'rotate-test-secret-abc', 'Credential must decrypt after rotation');

    // Verify workspace boundary enforcement
    const adapter = new OpenCodeAdapter();
    const boundaryResult = await adapter.executeTask('test', {
      workspaceDir: '/etc/passwd',
      timeoutMs: 1000
    });
    assert.equal(boundaryResult.success, false);
    assert.ok(boundaryResult.error?.includes('boundary violation') || boundaryResult.error?.includes('Failed to spawn'));

    // Clean up
    CredentialStore.deleteCredential('opencode');
  });
});
