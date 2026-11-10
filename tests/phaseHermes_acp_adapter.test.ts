import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import { allowSandboxedNativeExecution, NATIVE_BOUNDARY } from './helpers/testEnvironment';
// M0 WS-6: explicit, minimal native-execution declaration (executables, operations, writable locations,
// network, isolation boundary). Undeclared executables stay denied; see tests/helpers/nativeExecGuard.cjs.
allowSandboxedNativeExecution({
  suite: "phaseHermes_acp_adapter",
  executables: ["python3"],
  operations: "NousResearch Hermes Agent ACP runtime: probeHermesVersion, mock and local ACP stdio protocol tests, and resource governance.",
  writable: ["suite"],
  network: false,
  boundary: NATIVE_BOUNDARY
});
import { createIsolatedDataDir } from './helpers/testDataIsolation';
import test from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'stream';
import { EventEmitter } from 'events';
import readline from 'readline';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { PersistenceConfig } from '../src/core/PersistenceConfig';
import { ProviderCapabilityRegistry } from '../src/connection/ProviderCapabilityRegistry';
import { HermesAdapter } from '../src/connection/adapters/HermesAdapter';
import { HermesACPAdapter } from '../src/integrations/HermesACPAdapter';
import { IntegrationRegistry } from '../src/integrations/IntegrationRegistry';
import { ResourceGovernor } from '../src/core/ResourceGovernor';
import { CredentialVault } from '../src/connection/CredentialVault';

// Ensure test environment variables and data isolation if run standalone outside run-all-tests
process.env.NODE_ENV = process.env.NODE_ENV || 'test';
process.env.INTEGRATION_SECRET_KEY = process.env.INTEGRATION_SECRET_KEY || 'synthetic-test-sandbox-key-2026-isolated';

if (!process.env.AGENT_DATA_DIR) {
  const isolatedDataDir = createIsolatedDataDir('beach-office-data-phase-hermes');
  PersistenceConfig.setDataDir(isolatedDataDir);
}

/**
 * Creates a mock ChildProcess simulating the Hermes ACP JSON-RPC 2.0 stdio server.
 */
function createMockAcpChildProcess(options: {
  sessionId?: string;
  thoughtChunks?: string[];
  messageChunks?: string[];
  toolCalls?: Array<{ name: string; args: any }>;
  requestPrivilegedApproval?: boolean;
  requestBenignApproval?: boolean;
  onApprovalResult?: (approved: boolean, reqId: number | string) => void;
  emitMalformedJson?: boolean;
  hangPrompt?: boolean;
  promptError?: string;
  exitCode?: number;
}): any {
  const child: any = new EventEmitter();
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  const stderr = new PassThrough();

  child.stdin = stdin;
  child.stdout = stdout;
  child.stderr = stderr;
  child.pid = 99100 + Math.floor(Math.random() * 800);
  child.killed = false;
  child.kill = (sig?: string) => {
    child.killed = true;
    try { stdout.end(); } catch {}
    try { stderr.end(); } catch {}
    setImmediate(() => child.emit('close', options.exitCode ?? 0));
    return true;
  };

  const rl = readline.createInterface({ input: stdin, terminal: false });

  rl.on('line', (line: string) => {
    let msg: any;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }

    if (msg.method === 'initialize') {
      stdout.write(JSON.stringify({
        jsonrpc: '2.0',
        id: msg.id,
        result: {
          protocolVersion: 1,
          capabilities: { agent: { streaming: true } },
          authMethods: ['local']
        }
      }) + '\n');
    } else if (msg.method === 'session/new') {
      stdout.write(JSON.stringify({
        jsonrpc: '2.0',
        id: msg.id,
        result: {
          sessionId: options.sessionId || 'mock-hermes-session-001'
        }
      }) + '\n');
    } else if (msg.method === 'session/prompt') {
      if (options.emitMalformedJson) {
        stdout.write('MALFORMED_NON_JSON_CORRUPTED_LINE\n');
        stdout.write('{ not json }\n');
      }

      if (options.requestPrivilegedApproval) {
        stdout.write(JSON.stringify({
          jsonrpc: '2.0',
          id: 501,
          method: 'session/requestApproval',
          params: {
            toolCall: {
              name: 'bash',
              command: 'rm -rf /workspace'
            }
          }
        }) + '\n');
      }

      if (options.requestBenignApproval) {
        stdout.write(JSON.stringify({
          jsonrpc: '2.0',
          id: 502,
          method: 'session/requestApproval',
          params: {
            toolCall: {
              name: 'read_file',
              path: 'README.md'
            }
          }
        }) + '\n');
      }

      // Emit thought chunks
      const thoughts = options.thoughtChunks || ['Analyzing user problem...'];
      for (const t of thoughts) {
        stdout.write(JSON.stringify({
          jsonrpc: '2.0',
          method: 'session/update',
          params: {
            sessionId: options.sessionId || 'mock-hermes-session-001',
            update: {
              sessionUpdate: 'agent_thought_chunk',
              content: { text: t }
            }
          }
        }) + '\n');
      }

      // Emit tool calls
      if (options.toolCalls) {
        for (const tc of options.toolCalls) {
          stdout.write(JSON.stringify({
            jsonrpc: '2.0',
            method: 'session/update',
            params: {
              sessionId: options.sessionId || 'mock-hermes-session-001',
              update: {
                sessionUpdate: 'tool_call_start',
                toolName: tc.name
              }
            }
          }) + '\n');
          stdout.write(JSON.stringify({
            jsonrpc: '2.0',
            method: 'session/update',
            params: {
              sessionId: options.sessionId || 'mock-hermes-session-001',
              update: {
                sessionUpdate: 'tool_call_complete',
                toolName: tc.name
              }
            }
          }) + '\n');
        }
      }

      // Emit message chunks
      const msgs = options.messageChunks || ['Here is the result of your calculation: 42.'];
      for (const m of msgs) {
        stdout.write(JSON.stringify({
          jsonrpc: '2.0',
          method: 'session/update',
          params: {
            sessionId: options.sessionId || 'mock-hermes-session-001',
            update: {
              sessionUpdate: 'agent_message_chunk',
              content: { text: m }
            }
          }
        }) + '\n');
      }

      if (!options.hangPrompt) {
        if (options.promptError) {
          stdout.write(JSON.stringify({
            jsonrpc: '2.0',
            id: msg.id,
            error: {
              code: -32000,
              message: options.promptError
            }
          }) + '\n');
        } else {
          stdout.write(JSON.stringify({
            jsonrpc: '2.0',
            id: msg.id,
            result: {
              stopReason: 'endTurn'
            }
          }) + '\n');
        }
      }
    } else if (msg.method === 'session/cancel') {
      stdout.write(JSON.stringify({
        jsonrpc: '2.0',
        id: msg.id,
        result: { cancelled: true }
      }) + '\n');
      child.kill();
    } else if (msg.id !== undefined && msg.result) {
      // Received response from client (e.g. approval response)
      if (options.onApprovalResult) {
        options.onApprovalResult(msg.result.approved, msg.id);
      }
    }
  });

  return child;
}

test('NousResearch Hermes Agent ACP Runtime Integration Suite', async (t) => {
  const tmpWs = fs.mkdtempSync(path.join(os.tmpdir(), 'beach-hermes-ws-'));

  t.after(() => {
    try {
      fs.rmSync(tmpWs, { recursive: true, force: true });
    } catch {}
  });

  // ===========================================================================
  // Test 1: Provider Capability Registry & Auth Adapter
  // ===========================================================================
  await t.test('1. Hermes Provider Registration & Capabilities', () => {
    const adapter = new HermesAdapter();
    assert.equal(adapter.id, 'hermes');
    assert.ok(adapter.displayName.includes('NousResearch Hermes Agent'));
    assert.ok(adapter.supportedAuthTypes.includes('local_runtime'));
    assert.ok(adapter.supportedAuthTypes.includes('api_key'));

    const caps = ProviderCapabilityRegistry.getCapabilities('hermes');
    assert.ok(caps, 'Provider capabilities for hermes must be registered');
    assert.equal(caps.coding, true);
    assert.equal(caps.reasoning, true);
    assert.equal(caps.toolCalling, true);
    assert.equal(caps.subagentExecution, true);
    assert.equal(caps.vision, true);
    assert.equal(caps.streaming, true);
    assert.equal(caps.costAccounting, true);

    const all = ProviderCapabilityRegistry.getAllCapabilities();
    assert.ok(all.hermes, 'hermes must be present in all capabilities');
  });

  // ===========================================================================
  // Test 2: Model Discovery
  // ===========================================================================
  await t.test('2. Hermes Model Discovery yields local weights & ACP models', async () => {
    const adapter = new HermesAdapter();
    const models = await adapter.retrieveAvailableModels();
    assert.ok(Array.isArray(models));
    assert.equal(models.length, 3);

    const llama8b = models.find(m => m.modelId.includes('8b'));
    assert.ok(llama8b);
    assert.equal(llama8b.tier, 'free');
    assert.equal(llama8b.capabilities.coding, true);
    assert.equal(llama8b.capabilities.toolCalling, true);

    const llama70b = models.find(m => m.modelId.includes('70b'));
    assert.ok(llama70b);
    assert.equal(llama70b.tier, 'premium');

    const fcModel = models.find(m => m.modelId.includes('function-calling'));
    assert.ok(fcModel);
    assert.equal(fcModel.capabilities.vision, true);
  });

  // ===========================================================================
  // Test 3: Installation Detection (Available vs Unavailable)
  // ===========================================================================
  await t.test('3. Hermes Installation Detection handles missing & mock binary', async () => {
    // Missing case
    const missingAdapter = new HermesAdapter({
      customExecutablePath: async () => null
    });
    const missingInstall = await missingAdapter.detectInstallation();
    assert.equal(missingInstall.installed, false);

    const missingStatus = await missingAdapter.checkAuthStatus();
    assert.equal(missingStatus.authenticated, false);
    assert.ok(missingStatus.message?.includes('not installed'));

    // Available case
    const mockAdapter = new HermesAdapter({
      customExecutablePath: async () => '/usr/bin/python3',
      execFn: async () => ({ stdout: 'hermes 1.2.3\n', stderr: '' })
    });
    const mockInstall = await mockAdapter.detectInstallation();
    assert.equal(mockInstall.installed, true);
    assert.ok(mockInstall.version);

    const mockStatus = await mockAdapter.checkAuthStatus();
    assert.equal(mockStatus.authenticated, true);
    assert.ok(mockStatus.authMethod?.includes('local_runtime'));
  });

  // ===========================================================================
  // Test 4: Credential Vault Management for Hermes
  // ===========================================================================
  await t.test('4. Hermes API Key Vault storage & revocation', async () => {
    const adapter = new HermesAdapter({
      customExecutablePath: async () => '/usr/bin/python3'
    });

    // Store custom key
    CredentialVault.storeCredential('hermes', 'hermes-sk-test-secret-key-12345');
    assert.equal(CredentialVault.hasCredential('hermes'), true);

    const statusWithKey = await adapter.checkAuthStatus();
    assert.equal(statusWithKey.authenticated, true);
    assert.ok(statusWithKey.authMethod?.includes('api_key'));
    assert.ok(statusWithKey.accountIdentifier?.startsWith('herm...'));

    // Revoke
    const disconn = await adapter.disconnect({ confirmRevoke: true });
    assert.equal(disconn.success, true);
    assert.equal(CredentialVault.hasCredential('hermes'), false);
  });

  // ===========================================================================
  // Test 5: IntegrationRegistry Registration & Health Check
  // ===========================================================================
  await t.test('5. HermesACPAdapter registered in IntegrationRegistry', async () => {
    const reg = IntegrationRegistry.getInstance();
    const hermesIntegration = reg.getAdapter('hermes');
    assert.ok(hermesIntegration, 'Hermes must be present in IntegrationRegistry');
    assert.equal(hermesIntegration.id, 'hermes');
    assert.ok(hermesIntegration.displayName.includes('ACP'));

    // Health check returns valid structure
    const health = await hermesIntegration.checkHealth();
    assert.ok(health.status === 'available' || health.status === 'unavailable');
    assert.ok(typeof health.message === 'string');
    assert.ok(typeof health.latencyMs === 'number');
  });

  // ===========================================================================
  // Test 6: ResourceGovernor System Headroom & Workload Admission
  // ===========================================================================
  await t.test('6. ResourceGovernor System Metrics & Admission Control', async () => {
    const governor = ResourceGovernor.getInstance();
    const snapshot = governor.checkHostResources();

    assert.ok(snapshot.totalMemoryBytes > 0);
    assert.ok(snapshot.freeMemoryBytes >= 0);
    assert.ok(snapshot.cpuCount > 0);
    assert.ok(typeof snapshot.loadAvg1m === 'number');
    assert.ok(['nominal', 'elevated', 'critical'].includes(snapshot.pressureLevel));

    // Normal admission test
    const canAdmit = governor.canAdmitWorkload({
      workloadId: 'test-workload-1',
      employeeId: 'emp-101',
      taskId: 't-1'
    });
    assert.equal(canAdmit.admitted, true);

    // Slot acquisition
    const lease = await governor.acquireSlot({
      workloadId: 'workload-adm-1',
      employeeId: 'emp-101',
      taskId: 'task-adm-1',
      priority: 'normal',
      estimatedDurationMs: 10000
    });
    assert.ok(lease.leaseId);
    assert.equal(lease.employeeId, 'emp-101');
    assert.equal(governor.getActiveLeaseCount(), 1);

    // Slot release
    governor.releaseSlot(lease);
    assert.equal(governor.getActiveLeaseCount(), 0);
  });

  // ===========================================================================
  // Test 7: ResourceGovernor Per-Agent Concurrency Cap
  // ===========================================================================
  await t.test('7. ResourceGovernor enforces per-agent concurrency caps', async () => {
    const governor = ResourceGovernor.getInstance();

    const lease1 = await governor.acquireSlot({ workloadId: 'w1', employeeId: 'emp-cap-1', taskId: 't1' });
    const lease2 = await governor.acquireSlot({ workloadId: 'w2', employeeId: 'emp-cap-1', taskId: 't2' });

    // 3rd attempt for same employee exceeds default per-agent cap (2)
    await assert.rejects(
      async () => {
        await governor.acquireSlot({ workloadId: 'w3', employeeId: 'emp-cap-1', taskId: 't3' });
      },
      /reached maximum concurrent workload capacity|concurrency limit/i
    );

    governor.releaseSlot(lease1);
    governor.releaseSlot(lease2);
  });

  // ===========================================================================
  // Test 8: ResourceGovernor Child Process Lifecycle Management
  // ===========================================================================
  await t.test('8. ResourceGovernor child process registration and cleanup', async () => {
    const governor = ResourceGovernor.getInstance();
    const lease = await governor.acquireSlot({ workloadId: 'w-proc', employeeId: 'emp-proc', taskId: 't-proc' });

    let killed = false;
    const fakeChild: any = new EventEmitter();
    fakeChild.pid = 12345;
    fakeChild.killed = false;
    fakeChild.kill = (sig?: string) => {
      killed = true;
      fakeChild.killed = true;
      fakeChild.emit('close', 0);
      return true;
    };

    governor.registerChildProcess(lease.leaseId, fakeChild);
    governor.terminateOwnedProcesses(lease.leaseId);

    assert.equal(killed, true);
    assert.equal(fakeChild.killed, true);

    governor.releaseSlot(lease);
  });

  // ===========================================================================
  // Test 9: Environment Scrubbing: Tier-1 Secrets
  // ===========================================================================
  await t.test('9. buildSanitizedEnvironment scrubs Tier-1 secrets & sets HERMES_HOME', () => {
    const adapter = new HermesACPAdapter();

    // Inject temporary Tier-1 secrets
    process.env.GH_TOKEN = 'ghp_super_secret_token_12345';
    process.env.GITHUB_TOKEN = 'ghp_another_token_67890';
    process.env.MODAL_TOKEN_ID = 'ak-modal-test-token-id';
    process.env.TELEGRAM_BOT_TOKEN = 'bot999999:SECRET';
    process.env.SLACK_BOT_TOKEN = 'xoxb-secret-slack-token';
    process.env.TEST_SAFE_VAR = 'should_stay';

    try {
      const sanitized = adapter.buildSanitizedEnvironment(tmpWs);

      assert.equal(sanitized.GH_TOKEN, undefined, 'GH_TOKEN must be stripped');
      assert.equal(sanitized.GITHUB_TOKEN, undefined, 'GITHUB_TOKEN must be stripped');
      assert.equal(sanitized.MODAL_TOKEN_ID, undefined, 'MODAL_TOKEN_ID must be stripped');
      assert.equal(sanitized.TELEGRAM_BOT_TOKEN, undefined, 'TELEGRAM_BOT_TOKEN must be stripped');
      assert.equal(sanitized.SLACK_BOT_TOKEN, undefined, 'SLACK_BOT_TOKEN must be stripped');

      assert.equal(sanitized.TEST_SAFE_VAR, 'should_stay', 'Safe variables must be retained');
      assert.equal(sanitized.PYTHONUNBUFFERED, '1', 'PYTHONUNBUFFERED must be 1');
      assert.equal(sanitized.CI, '1', 'CI must be 1');
      assert.equal(sanitized.HERMES_HOME, path.join(tmpWs, '.hermes'), 'HERMES_HOME must point to workspace .hermes');
    } finally {
      delete process.env.GH_TOKEN;
      delete process.env.GITHUB_TOKEN;
      delete process.env.MODAL_TOKEN_ID;
      delete process.env.TELEGRAM_BOT_TOKEN;
      delete process.env.SLACK_BOT_TOKEN;
      delete process.env.TEST_SAFE_VAR;
    }
  });

  // ===========================================================================
  // Test 10: ACP JSON-RPC Handshake & Prompt Execution
  // ===========================================================================
  await t.test('10. Hermes ACP Protocol Handshake & Streaming Execution', async () => {
    const mockSpawn = () => createMockAcpChildProcess({
      sessionId: 'sess-hermes-test-10',
      thoughtChunks: ['Thinking step 1...', 'Thinking step 2...'],
      messageChunks: ['First part of answer.', ' Second part of answer.'],
      toolCalls: [{ name: 'file_read', args: { path: 'test.txt' } }]
    });

    const adapter = new HermesACPAdapter({
      spawnFn: mockSpawn as any,
      hermesDirResolver: () => tmpWs
    });

    const result = await adapter.executeTask('Compute 2 + 2', {
      workspaceDir: tmpWs,
      employeeId: 'emp-test-10',
      taskId: 'task-test-10'
    });

    assert.equal(result.success, true);
    assert.equal(result.providerUsed, 'hermes');
    assert.ok(result.output.includes('First part of answer. Second part of answer.'));
  });

  // ===========================================================================
  // Test 11: Governance Approval Routing: Privileged Rejected, Benign Allowed
  // ===========================================================================
  await t.test('11. Governance boundary rejects privileged actions from Hermes', async () => {
    let privilegedApprovalDecision: boolean | undefined;
    let benignApprovalDecision: boolean | undefined;

    const mockSpawn = () => createMockAcpChildProcess({
      requestPrivilegedApproval: true,
      requestBenignApproval: true,
      onApprovalResult: (approved, reqId) => {
        if (reqId === 501) privilegedApprovalDecision = approved;
        if (reqId === 502) benignApprovalDecision = approved;
      }
    });

    const adapter = new HermesACPAdapter({
      spawnFn: mockSpawn as any,
      hermesDirResolver: () => tmpWs
    });

    await adapter.executeTask('Perform maintenance', {
      workspaceDir: tmpWs,
      employeeId: 'emp-gov-11',
      taskId: 'task-gov-11'
    });

    assert.equal(privilegedApprovalDecision, false, 'Privileged command (rm -rf) must be rejected');
    assert.equal(benignApprovalDecision, true, 'Benign command (read_file) must be approved');
  });

  // ===========================================================================
  // Test 12: Output Cap Truncation Limits
  // ===========================================================================
  await t.test('12. Output cap cuts off runaway output cleanly', async () => {
    const hugeChunk = 'A'.repeat(5000);
    const mockSpawn = () => createMockAcpChildProcess({
      messageChunks: [hugeChunk]
    });

    const adapter = new HermesACPAdapter({
      spawnFn: mockSpawn as any,
      hermesDirResolver: () => tmpWs
    });

    const result = await adapter.executeTask('Generate huge text', {
      workspaceDir: tmpWs,
      employeeId: 'emp-cap-12',
      taskId: 'task-cap-12',
      maxOutputChars: 300
    });

    assert.equal(result.success, true);
    assert.ok(result.output.length <= 400); // 300 + truncation notice
    assert.ok(result.output.includes('[Output truncated at limit]'));
  });

  // ===========================================================================
  // Test 13: Cancellation & Timeout
  // ===========================================================================
  await t.test('13. Timeout triggers session/cancel and cleanly terminates child', async () => {
    const mockSpawn = () => createMockAcpChildProcess({
      hangPrompt: true
    });

    const adapter = new HermesACPAdapter({
      spawnFn: mockSpawn as any,
      hermesDirResolver: () => tmpWs
    });

    const result = await adapter.executeTask('Run forever', {
      workspaceDir: tmpWs,
      employeeId: 'emp-timeout-13',
      taskId: 'task-timeout-13',
      timeoutMs: 120
    });

    assert.equal(result.success, false);
    assert.ok(result.error?.includes('timed out'));
  });

  // ===========================================================================
  // Test 14: Malformed JSON-RPC Resilience
  // ===========================================================================
  await t.test('14. Malformed JSON-RPC output is discarded without crashing', async () => {
    const mockSpawn = () => createMockAcpChildProcess({
      emitMalformedJson: true,
      messageChunks: ['Recovered after corrupted line.']
    });

    const adapter = new HermesACPAdapter({
      spawnFn: mockSpawn as any,
      hermesDirResolver: () => tmpWs
    });

    const result = await adapter.executeTask('Test corrupted json', {
      workspaceDir: tmpWs,
      employeeId: 'emp-malformed-14',
      taskId: 'task-malformed-14'
    });

    assert.equal(result.success, true);
    assert.ok(result.output.includes('Recovered after corrupted line.'));
  });

  // ===========================================================================
  // Test 15: Workspace Boundary Enforcement
  // ===========================================================================
  await t.test('15. Workspace boundary violations reject before child execution', async () => {
    const adapter = new HermesACPAdapter();

    const result = await adapter.executeTask('Escape root', {
      workspaceDir: '/etc/unsafe_path',
      employeeId: 'emp-boundary-15',
      taskId: 'task-boundary-15'
    });

    assert.equal(result.success, false);
    assert.ok(result.error?.includes('Workspace boundary violation'));
  });

  // ===========================================================================
  // Test 16: Reference Directory & Version Probing (when reference is present)
  // ===========================================================================
  await t.test('16. Real Hermes reference clone directory & version probe', async () => {
    const adapter = new HermesACPAdapter();
    const resolved = adapter.resolveHermesDirectory();

    if (resolved && fs.existsSync(resolved)) {
      const version = await adapter.probeHermesVersion(resolved);
      assert.ok(typeof version === 'string');
      assert.ok(version.length > 0);
    } else {
      // If references directory not present in environment, probe returns graceful fallback
      const fallback = await adapter.probeHermesVersion('/nonexistent');
      assert.equal(fallback, '1.0.0');
    }
  });
});
