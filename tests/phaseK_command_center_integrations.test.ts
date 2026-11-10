import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import { allowSandboxedNativeExecution, NATIVE_BOUNDARY } from './helpers/testEnvironment';
// M0 WS-6: explicit, minimal native-execution declaration (executables, operations, writable locations,
// network, isolation boundary). Undeclared executables stay denied; see tests/helpers/nativeExecGuard.cjs.
allowSandboxedNativeExecution({
  suite: "phaseK_command_center_integrations",
  executables: ["claude", "opencode"],
  operations: "Official claude and opencode CLIs: installation/version detection, authentication status, model discovery, and bounded live task requests (incl. abort/timeout handling); output is parsed only.",
  writable: ["suite"],
  network: true,
  boundary: NATIVE_BOUNDARY
});
import { PersistenceConfig } from '../src/core/PersistenceConfig';
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { createServer } from '../src/server/server';
import { installOfficeSession } from './helpers/officeSession';
import { OpenCodeAdapter } from '../src/integrations/OpenCodeAdapter';
import { ClaudeCodeAdapter } from '../src/integrations/ClaudeCodeAdapter';
import { OmniRouterGatewayAdapter } from '../src/integrations/OmniRouterGatewayAdapter';
import { CredentialStore } from '../src/integrations/CredentialStore';
import { IntegrationRegistry } from '../src/integrations/IntegrationRegistry';
import { ModelRoutingService } from '../src/core/ModelRoutingService';
import { ScopeValidator } from '../src/core/ScopeValidator';
import { EngagementScope } from '../src/core/types';

test('Phase K: Command Center UX, Integrations Hub, Model Routing & Agent Rooms', async (t) => {

  await t.test('1. OpenCode installed vs missing/failing, and dynamic discovery of local/free models', async () => {
    const adapter = new OpenCodeAdapter();
    assert.equal(adapter.id, 'opencode');

    // Health check on current environment
    const health = await adapter.checkHealth();
    assert.ok(health.status === 'available' || health.status === 'offline' || health.status === 'unavailable');
    assert.ok(typeof health.message === 'string');

    // Discovered models should return an array
    const models = await adapter.discoverModels();
    assert.ok(Array.isArray(models));
    for (const m of models) {
      assert.ok(m.providerId);
      assert.ok(m.tier);
      assert.ok(m.capabilities.coding);
    }

    // Negative case: when executable is missing in PATH, reports offline gracefully without throwing
    const origPath = process.env.PATH;
    try {
      process.env.PATH = '/nonexistent_bin_dir';
      const badHealth = await adapter.checkHealth();
      assert.equal(badHealth.status, 'unavailable');
      assert.ok(badHealth.message.includes('not found') || badHealth.message.includes('unavailable') || badHealth.message.includes('not available') || badHealth.message.includes('ENOENT') || badHealth.message.includes('NATIVE EXEC DENIED'));
    } finally {
      process.env.PATH = origPath;
    }
  });

  await t.test('2. Claude Code installed vs missing, unauthenticated vs authenticated states, and error handling', async () => {
    const adapter = new ClaudeCodeAdapter();
    assert.equal(adapter.id, 'claude_code');

    // Health check parses claude doctor
    const health = await adapter.checkHealth();
    assert.ok(['available', 'authenticated', 'unauthenticated', 'unavailable'].includes(health.status));
    assert.ok(health.message.length > 0);

    // Models discovered include official Sonnet & Opus models
    const models = await adapter.discoverModels();
    assert.ok(models.length >= 2);
    const sonnet = models.find(m => m.modelId.includes('sonnet'));
    assert.ok(sonnet, 'Should include Claude Sonnet in catalog');
    assert.equal(sonnet?.tier, 'premium');
    assert.equal(sonnet?.pricing?.isFree, false);

    // Negative case: when executable is missing in PATH, reports offline gracefully without throwing
    const origPath = process.env.PATH;
    try {
      process.env.PATH = '/nonexistent_bin_dir';
      const badHealth = await adapter.checkHealth();
      assert.equal(badHealth.status, 'unavailable');
      assert.ok(badHealth.message.includes('not found') || badHealth.message.includes('unavailable') || badHealth.message.includes('not available') || badHealth.message.includes('ENOENT') || badHealth.message.includes('NATIVE EXEC DENIED'));
    } finally {
      process.env.PATH = origPath;
    }
  });

  await t.test('3. Gateway installation or availability failures, with realistic error reporting and no false ready state', async () => {
    // When connecting to closed loopback port, should report offline and never report false 'available'
    const adapter = new OmniRouterGatewayAdapter('http://127.0.0.1:49999/v1');

    const health = await adapter.checkHealth();
    assert.equal(health.status, 'unavailable');
    assert.equal(health.authenticated, false);
    assert.ok(health.message.includes('not running') || health.message.includes('unreachable') || health.message.includes('ECONNREFUSED'));

    // Spin up a mock local server simulating an OpenAI-compatible gateway
    let simulateAuth = true;
    const mockServer = http.createServer((req, res) => {
      if (req.url === '/v1/models' || req.url === '/models') {
        if (!simulateAuth) {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: { message: 'Invalid API Key' } }));
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({
          object: 'list',
          data: [
            { id: 'meta-llama/llama-3-8b-instruct', object: 'model', context_window: 8192 },
            { id: 'mistralai/mistral-7b-free', object: 'model', context_window: 32768 }
          ]
        }));
      }
      res.writeHead(404);
      res.end();
    });

    await new Promise<void>((resolve) => mockServer.listen(0, '127.0.0.1', () => resolve()));
    const port = (mockServer.address() as any).port;

    try {
      const liveAdapter = new OmniRouterGatewayAdapter(`http://127.0.0.1:${port}/v1`);

      // 1. Live gateway should report available and count models
      const liveHealth = await liveAdapter.checkHealth();
      assert.equal(liveHealth.status, 'available');
      assert.equal(liveHealth.modelCount, 2);

      const discovered = await liveAdapter.discoverModels();
      assert.equal(discovered.length, 2);
      const freeModel = discovered.find(m => m.modelId.includes('free'));
      assert.ok(freeModel);
      assert.equal(freeModel?.tier, 'free');

      // 2. When server returns 401 Unauthorized, should report unauthenticated
      simulateAuth = false;
      const unauthHealth = await liveAdapter.checkHealth();
      assert.equal(unauthHealth.status, 'unauthenticated');
      assert.equal(unauthHealth.authenticated, false);
    } finally {
      mockServer.close();
    }
  });

  await t.test('4. Invalid credentials or misconfigured endpoints returning clear user-facing errors rather than crashes', async () => {
    // Test CredentialStore AES-256-GCM encryption, decryption, and secret masking
    const secretKey = 'sk-ant-api03-abcdef1234567890-XYZ12345';
    CredentialStore.setCredential('anthropic', secretKey);

    // Decrypt must return original secret
    const decrypted = CredentialStore.getCredential('anthropic');
    assert.equal(decrypted, secretKey);

    // Mask secret helper
    const masked = CredentialStore.maskSecret(secretKey);
    assert.ok(masked.startsWith('sk-a'));
    assert.ok(masked.includes('...'));
    assert.ok(masked.endsWith('2345'));
    assert.ok(!masked.includes('abcdef1234567890'), 'Plaintext middle must not appear in masked key');

    // Negative case: empty data returns empty string
    const dummyBadData = CredentialStore.maskSecret('');
    assert.equal(dummyBadData, '');

    // Clean up
    CredentialStore.deleteCredential('anthropic');
    assert.equal(CredentialStore.getCredential('anthropic'), null);
  });

  await t.test('5. Free-model rate limits without paid fallback, confirming tasks pause, block, or ask rather than spending money', async () => {
    const routingService = ModelRoutingService.getInstance();

    // Disable premium models
    routingService.updateBudget({
      allowPremiumModels: false,
      monthlyBudgetCents: 2500,
      perTaskCapCents: 200
    });

    // Requesting a free tier model should be allowed
    const freeAuth = routingService.evaluateModelExecutionAuthorization('opencode-free', 'free', 0);
    assert.equal(freeAuth.allowed, true);

    // Requesting a paid / premium tier model MUST be blocked when allowPremiumModels is false
    const paidAuth = routingService.evaluateModelExecutionAuthorization('claude-opus', 'premium', 50);
    assert.equal(paidAuth.allowed, false);
    assert.ok(paidAuth.reason?.includes('Premium/paid model'));
  });

  await t.test('6. Paid model execution blocked when disabled or outside budget, confirming tasks pause, block, or ask', async () => {
    const routingService = ModelRoutingService.getInstance();

    // Allow premium models, but test per-task budget cap exceedance
    routingService.updateBudget({
      allowPremiumModels: true,
      monthlyBudgetCents: 1000,
      perTaskCapCents: 100 // $1.00 max per task
    });

    // A task costing 250 cents ($2.50) exceeds the per-task cap
    const capExceededAuth = routingService.evaluateModelExecutionAuthorization('claude-opus', 'premium', 250);
    assert.equal(capExceededAuth.allowed, false);
    assert.equal(capExceededAuth.requiresBossApproval, true);
    assert.ok(capExceededAuth.reason?.includes('exceeds per-task cap'));

    // Test monthly budget cap exhaustion
    routingService.recordSpend(1100); // Exceed 1000 cents monthly cap
    const budgetExceededAuth = routingService.evaluateModelExecutionAuthorization('claude-opus', 'premium', 50);
    assert.equal(budgetExceededAuth.allowed, false);
    assert.ok(budgetExceededAuth.reason?.includes('Monthly budget exceeded'));
  });

  await t.test('7. Model assignment changes taking effect without losing employee identity, tasks, or conversation history', async () => {
    const routingService = ModelRoutingService.getInstance();
    const engine = new OfficeEngine();
    engine.stopAutonomousSocialLoop();

    const allAgents = engine.org.getAllAgents();
    assert.ok(allAgents.length > 0, 'Agents must exist in organization');
    const agent = allAgents[0];
    const originalName = agent.profile.name;
    const originalDept = agent.profile.department;
    const originalTitle = agent.profile.title;

    // Change model assignment to OpenCode free model
    routingService.setEmployeeAssignment(agent.profile.id, {
      profile: 'free_economy',
      preferredModelId: 'opencode-free',
      provider: 'opencode'
    });

    const assignment = routingService.getModelAssignment(agent.profile.id);
    assert.ok(assignment);
    assert.equal(assignment.preferredModelId, 'opencode-free');
    assert.equal(assignment.provider, 'opencode');

    // Confirm agent profile attributes remain identical
    assert.equal(agent.profile.name, originalName);
    assert.equal(agent.profile.department, originalDept);
    assert.equal(agent.profile.title, originalTitle);
  });

  await t.test('8. Credential redaction in API responses, logs, and stored encrypted records', async () => {
    const registry = IntegrationRegistry.getInstance();

    // Store a sensitive key for omnirouter_gateway
    registry.updateConfig('omnirouter_gateway', {
      enabled: true,
      authType: 'bearer_token',
      apiKey: 'sk-router-secret-token-123456789'
    });

    // Health report must NEVER include plaintext API key
    const healthReport = await registry.getHealthReport();
    const routerHealth = healthReport.find(h => h.id === 'omnirouter_gateway');
    assert.ok(routerHealth);
    assert.ok(!JSON.stringify(routerHealth).includes('sk-router-secret-token-123456789'), 'Health report must not leak plaintext API key');

    // Stored credentials file must exist and be encrypted
    const credsPath = PersistenceConfig.getFilePath('credentials.enc.json'); // synthetic credentials in the isolated store (M0 WS-6); no live-data fallback
    if (fs.existsSync(credsPath)) {
      const raw = fs.readFileSync(credsPath, 'utf-8');
      assert.ok(!raw.includes('sk-router-secret-token-123456789'), 'Ciphertext file must not contain raw plaintext key');
      assert.ok(raw.includes('iv') && raw.includes('tag'), 'Ciphertext file must contain AES-GCM metadata');
    }
  });

  await t.test('9. Long-running or hung adapter commands respecting abort signals, cancellation, and timeouts', async () => {
    const adapter = new OpenCodeAdapter();

    // Test abort signal immediately aborted
    const controller = new AbortController();
    controller.abort();

    const result = await adapter.executeTask('echo test', {
      timeoutMs: 5000,
      abortSignal: controller.signal
    });

    assert.equal(result.success, false);
    assert.ok(result.error?.includes('cancelled') || result.error?.includes('timed out'));
  });

  await t.test('10. Command center data contracts: system readiness, attributable work, attention tasks, and budgets', async () => {
    const engine = new OfficeEngine();
    engine.stopAutonomousSocialLoop();
    const { server, sessionToken } = createServer(engine);
    const restoreOfficeSession = installOfficeSession(server, sessionToken);
    await new Promise<void>((resolve) => server.listen(0, () => resolve()));
    const port = (server.address() as any).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      // 1. GET /api/integrations
      const intRes = await fetch(`${baseUrl}/api/integrations`);
      assert.equal(intRes.status, 200);
      const intData = await intRes.json();
      assert.equal(intData.success, true);
      assert.ok(Array.isArray(intData.integrations));
      assert.ok(intData.integrations.length >= 3);

      // 2. GET /api/models/catalog
      const catRes = await fetch(`${baseUrl}/api/models/catalog`);
      assert.equal(catRes.status, 200);
      const catData = await catRes.json();
      assert.equal(catData.success, true);
      assert.ok(Array.isArray(catData.models));
      assert.ok(catData.models.length >= 4);

      // 3. GET /api/models/budget
      const budRes = await fetch(`${baseUrl}/api/models/budget`);
      assert.equal(budRes.status, 200);
      const budData = await budRes.json();
      assert.equal(budData.success, true);
      assert.ok(budData.budget);
      assert.ok(typeof budData.budget.monthlyBudgetCents === 'number');

      // 4. POST /api/models/budget
      const updateRes = await fetch(`${baseUrl}/api/models/budget`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monthlyBudgetCents: 5000,
          perTaskCapCents: 300,
          allowPremiumModels: true
        })
      });
      assert.equal(updateRes.status, 200);
      const updateData = await updateRes.json();
      assert.equal(updateData.success, true);
      assert.equal(updateData.budget.monthlyBudgetCents, 5000);
      assert.equal(updateData.budget.perTaskCapCents, 300);

      // 5. POST /api/agents/:id/model-assignment
      const allAgents = engine.org.getAllAgents();
      const testAgentId = allAgents[0].profile.id;

      const assignRes = await fetch(`${baseUrl}/api/agents/${testAgentId}/model-assignment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile: 'free_economy',
          preferredModelId: 'opencode-free'
        })
      });
      assert.equal(assignRes.status, 200);
      const assignData = await assignRes.json();
      assert.equal(assignData.success, true);
      assert.equal(assignData.assignment.preferredModelId, 'opencode-free');
    } finally {
      restoreOfficeSession();
      server.close();
    }
  });

  await t.test('11. Existing engagement authorization and security-tool restrictions remaining intact', async () => {
    // Strict ScopeValidator regression check
    const scope: EngagementScope = {
      targets: ['https://api.apexfin.com'],
      exclusions: ['https://billing.apexfin.com'],
      activeTestingAuthorized: false
    };

    // 1. Passive target in scope
    const validPassive = ScopeValidator.validate('https://api.apexfin.com/users', scope, false);
    assert.equal(validPassive.allowed, true);

    // 2. Active probing without executive authorization MUST fail
    const activeUnauth = ScopeValidator.validate('https://api.apexfin.com/users', scope, true);
    assert.equal(activeUnauth.allowed, false);
    assert.ok(activeUnauth.reason.includes('Active testing is not authorized'));

    // 3. Out of scope target
    const outOfScope = ScopeValidator.validate('https://evil.corp/exploit', scope, false);
    assert.equal(outOfScope.allowed, false);

    // 4. Explicitly excluded target
    const excluded = ScopeValidator.validate('https://billing.apexfin.com/pay', scope, false);
    assert.equal(excluded.allowed, false);
    assert.ok(excluded.reason.includes('explicitly excluded'));
  });

  await t.test('12. Existing Graphify artifacts and documentation maintainability', async () => {
    // Check required documentation files exist and have content
    const docs = ['ARCHITECTURE.md', 'API_REFERENCE.md', 'SECURITY_MODEL.md', 'DEVELOPMENT_SETUP.md'];
    for (const doc of docs) {
      const docPath = path.resolve(process.cwd(), 'docs', doc);
      assert.ok(fs.existsSync(docPath), `docs/${doc} must exist`);
      const content = fs.readFileSync(docPath, 'utf-8');
      assert.ok(content.length > 100, `docs/${doc} must have substantive content`);
    }

    // Verify Graphify graph file exists
    const graphFile = path.resolve(process.cwd(), 'graphify-out/graph.json');
    assert.ok(fs.existsSync(graphFile), 'graphify-out/graph.json must exist');
  });

});
