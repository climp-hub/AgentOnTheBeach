import './helpers/testEnvironment';
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'events';
import { OrgChart } from '../src/core/OrgChart';
import { EngagementService } from '../src/core/EngagementService';
import { TaskBoard } from '../src/core/TaskBoard';
import { ToolExecutionService } from '../src/core/ToolExecutionService';
import { ToolRegistry } from '../src/tools/ToolRegistry';
import { ToolGuardrailEngine } from '../src/core/ToolGuardrailEngine';
import { ITool, ToolResult } from '../src/tools/ITool';
import { SecretRedactor } from '../src/core/SecretRedactor';
import { SecureExecutionRuntime } from '../src/core/SecureExecutionRuntime';
import { ToolExecutionCoordinator } from '../src/core/ToolExecutionCoordinator';
import { ExecutionPrincipalStore } from '../src/core/ExecutionPrincipal';

test('Phase 1B: Central Tool Execution Cycle and Stall Guardrails', async (t) => {
  const bus = new EventEmitter();
  const org = new OrgChart();
  const engagements = new EngagementService(org, bus);
  const taskBoard = new TaskBoard(bus);
  const toolService = new ToolExecutionService(org, engagements, taskBoard, bus);

  const secLead = org.getAgent('lead-marcus')!;
  assert.ok(secLead, 'Security Lead Marcus must exist');
  const employeeId = secLead.profile.id;
  if (!secLead.profile.permissions.allowedTools.includes('*')) {
    secLead.profile.permissions.allowedTools.push('slow_stall_tool', 'cancellable_tool');
  }

  // Reset guardrail state before suite
  ToolGuardrailEngine.resetInstance();

  await t.test('1. Normal repeated reads are allowed', async () => {
    const guardrail = ToolGuardrailEngine.getInstance();
    guardrail.clearHistory();

    // Call 1: Read operation
    const exec1 = await toolService.executeTool({
      employeeId,
      toolName: 'file_system',
      toolParams: { action: 'list', path: 'workspace' }
    });
    assert.equal(exec1.guardrailStatus, 'allowed');
    assert.ok(exec1.fingerprint);

    // Call 2: Read operation with identical args (e.g. checking if new files arrived)
    const exec2 = await toolService.executeTool({
      employeeId,
      toolName: 'file_system',
      toolParams: { action: 'list', path: 'workspace' }
    });
    assert.equal(exec2.guardrailStatus, 'allowed');

    // Call 3: Read operation 3rd time (allowed up to 3 identical calls)
    const exec3 = await toolService.executeTool({
      employeeId,
      toolName: 'file_system',
      toolParams: { action: 'list', path: 'workspace' }
    });
    assert.equal(exec3.guardrailStatus, 'allowed');
  });

  await t.test('2. Repeated polling is allowed within its configured bounds', async () => {
    const guardrail = ToolGuardrailEngine.getInstance();
    guardrail.clearHistory();

    // Polling calls with poll: true up to 5 times are allowed for trusted polling tools
    for (let i = 1; i <= 5; i++) {
      const decision = guardrail.evaluateInvocation({
        toolName: 'http_probe',
        params: { target: 'https://security.example.internal', poll: true, pollAttempt: i },
        employeeId: 'poll-worker'
      });
      assert.equal(decision.allowed, true, `Poll attempt ${i} should be allowed`);
      assert.equal(decision.code, 'ALLOWED');
      guardrail.recordExecutionOutcome(
        { toolName: 'http_probe', params: { target: 'https://security.example.internal', poll: true }, employeeId: 'poll-worker' },
        { success: true, output: 'pending' }
      );
    }

    // 6th consecutive polling call exceeds bound and must be blocked
    const decision6 = guardrail.evaluateInvocation({
      toolName: 'http_probe',
      params: { target: 'https://security.example.internal', poll: true },
      employeeId: 'poll-worker'
    });
    assert.equal(decision6.allowed, false);
    assert.equal(decision6.code, 'STALL_REPETITION_DETECTED');
    assert.ok(decision6.reason?.includes('Polling limit exceeded'));
  });

  await t.test('3. A genuine invocation cycle is detected (periods 2, 3, 4)', async () => {
    const guardrail = ToolGuardrailEngine.getInstance();

    // --- Period 2 Cycle: A -> B -> A -> B ---
    guardrail.clearHistory();
    const contextA = { toolName: 'code_audit', params: { sourceCode: 'function a() {}' }, employeeId: 'cycle-agent' };
    const contextB = { toolName: 'dns_recon', params: { domain: 'target.internal' }, employeeId: 'cycle-agent' };

    // Step 1: A
    assert.equal(guardrail.evaluateInvocation(contextA).allowed, true);
    guardrail.recordExecutionOutcome(contextA, { success: true });
    // Step 2: B
    assert.equal(guardrail.evaluateInvocation(contextB).allowed, true);
    guardrail.recordExecutionOutcome(contextB, { success: true });
    // Step 3: A
    assert.equal(guardrail.evaluateInvocation(contextA).allowed, true);
    guardrail.recordExecutionOutcome(contextA, { success: true });
    // Step 4: B -> Cycle completed!
    const decisionP2 = guardrail.evaluateInvocation(contextB);
    assert.equal(decisionP2.allowed, false);
    assert.equal(decisionP2.code, 'CYCLE_DETECTED');
    assert.ok(decisionP2.reason?.includes('period 2'));

    // --- Period 3 Cycle: A -> B -> C -> A -> B -> C ---
    guardrail.clearHistory();
    const cA = { toolName: 'code_audit', params: { sourceCode: 'var x = 1;' }, employeeId: 'cycle3-agent' };
    const cB = { toolName: 'dns_recon', params: { domain: 'corp.internal' }, employeeId: 'cycle3-agent' };
    const cC = { toolName: 'web_search', params: { query: 'cve-2026-001' }, employeeId: 'cycle3-agent' };

    guardrail.recordExecutionOutcome(cA, { success: true });
    guardrail.recordExecutionOutcome(cB, { success: true });
    guardrail.recordExecutionOutcome(cC, { success: true });
    guardrail.recordExecutionOutcome(cA, { success: true });
    guardrail.recordExecutionOutcome(cB, { success: true });

    const decisionP3 = guardrail.evaluateInvocation(cC);
    assert.equal(decisionP3.allowed, false);
    assert.equal(decisionP3.code, 'CYCLE_DETECTED');
    assert.ok(decisionP3.reason?.includes('period 3'));

    // --- Period 4 Cycle: A -> B -> C -> D -> A -> B -> C -> D ---
    guardrail.clearHistory();
    const c4A = { toolName: 'code_audit', params: { sourceCode: 'var x = 1;' }, employeeId: 'cycle4-agent' };
    const c4B = { toolName: 'dns_recon', params: { domain: 'corp.internal' }, employeeId: 'cycle4-agent' };
    const c4C = { toolName: 'web_search', params: { query: 'cve-2026-001' }, employeeId: 'cycle4-agent' };
    const c4D = { toolName: 'file_system', params: { action: 'list', path: 'temp' }, employeeId: 'cycle4-agent' };
    guardrail.recordExecutionOutcome(c4A, { success: true });
    guardrail.recordExecutionOutcome(c4B, { success: true });
    guardrail.recordExecutionOutcome(c4C, { success: true });
    guardrail.recordExecutionOutcome(c4D, { success: true });
    guardrail.recordExecutionOutcome(c4A, { success: true });
    guardrail.recordExecutionOutcome(c4B, { success: true });
    guardrail.recordExecutionOutcome(c4C, { success: true });

    const decisionP4 = guardrail.evaluateInvocation(c4D);
    assert.equal(decisionP4.allowed, false);
    assert.equal(decisionP4.code, 'CYCLE_DETECTED');
    assert.ok(decisionP4.reason?.includes('period 4'));

    // --- Mutating action breaks the cycle ---
    guardrail.clearHistory();
    guardrail.recordExecutionOutcome(contextA, { success: true });
    guardrail.recordExecutionOutcome(contextB, { success: true });
    // Successful mutating action advances state
    guardrail.recordExecutionOutcome(
      { toolName: 'file_system', params: { action: 'write', filePath: 'out.txt', content: 'done' }, employeeId: 'cycle-agent' },
      { success: true }
    );
    // After mutating action, calling A again is legitimate and NOT a cycle!
    assert.equal(guardrail.evaluateInvocation(contextA).allowed, true);
  });

  await t.test('4. Recursive invocation is bounded (depth <= 3)', async () => {
    const guardrail = ToolGuardrailEngine.getInstance();
    guardrail.clearHistory();

    // Depths 0, 1, 2, 3 allowed
    for (let depth = 0; depth <= 3; depth++) {
      const dec = guardrail.evaluateInvocation({
        toolName: 'code_audit',
        params: { sourceCode: 'eval(x)' },
        recursionDepth: depth
      });
      assert.equal(dec.allowed, true, `Depth ${depth} should be allowed`);
    }

    // Depth 4 exceeds bound
    const decExceeded = guardrail.evaluateInvocation({
      toolName: 'code_audit',
      params: { sourceCode: 'eval(x)' },
      recursionDepth: 4
    });
    assert.equal(decExceeded.allowed, false);
    assert.equal(decExceeded.code, 'RECURSION_DEPTH_EXCEEDED');
    assert.ok(decExceeded.reason?.includes('recursion depth limit exceeded'));
  });

  await t.test('5. Different arguments are not incorrectly treated as identical calls', async () => {
    const guardrail = ToolGuardrailEngine.getInstance();
    guardrail.clearHistory();

    // 4 successive read calls to different files
    const files = ['app.ts', 'server.ts', 'database.ts', 'config.json'];
    for (const f of files) {
      const ctx = {
        toolName: 'file_system',
        params: { action: 'read', filePath: f },
        employeeId: 'diff-arg-agent'
      };
      const dec = guardrail.evaluateInvocation(ctx);
      assert.equal(dec.allowed, true, `Read of ${f} must be allowed`);
      guardrail.recordExecutionOutcome(ctx, { success: true });
    }

    // Successive paginated searches
    for (let page = 1; page <= 4; page++) {
      const ctx = {
        toolName: 'web_search',
        params: { query: 'zero-day vulnerabilities', page },
        employeeId: 'paginated-agent'
      };
      const dec = guardrail.evaluateInvocation(ctx);
      assert.equal(dec.allowed, true, `Search page ${page} must be allowed`);
      guardrail.recordExecutionOutcome(ctx, { success: true });
    }
  });

  await t.test('6. A stalled long-running operation is handled correctly', async () => {
    class SlowStallTool implements ITool {
      public name = 'slow_stall_tool';
      public description = 'Simulates a stalled operation';
      async execute(_params: Record<string, any>): Promise<ToolResult> {
        await new Promise(resolve => setTimeout(resolve, 500));
        return { success: true, output: 'completed eventually' };
      }
    }
    ToolRegistry.register(new SlowStallTool());

    const record = await toolService.executeTool({
      employeeId,
      toolName: 'slow_stall_tool',
      toolParams: {},
      timeoutMs: 80
    });

    assert.equal(record.success, false);
    assert.equal(record.guardrailStatus, 'timeout');
    assert.ok(record.error?.includes('timed out'));
    assert.ok(record.error?.includes('stall detected'));
    assert.ok(record.durationMs >= 50);
  });

  await t.test('7. Cancellation propagates correctly', async () => {
    const controller = new AbortController();
    controller.abort();

    const record = await toolService.executeTool({
      employeeId,
      toolName: 'dns_recon',
      toolParams: { domain: 'target.internal' },
      abortSignal: controller.signal
    });

    assert.equal(record.success, false);
    assert.equal(record.guardrailStatus, 'cancelled');
    assert.ok(record.error?.includes('CANCELLED') || record.error?.includes('cancelled'));
  });

  await t.test('8. Safe retries remain possible', async () => {
    const guardrail = ToolGuardrailEngine.getInstance();
    guardrail.clearHistory();

    const readRetry = guardrail.evaluateInvocation({
      toolName: 'dns_recon',
      params: { domain: 'service.example.internal' },
      isRetry: true
    });
    assert.equal(readRetry.allowed, true);
    assert.equal(readRetry.code, 'ALLOWED');

    const searchRetry = guardrail.evaluateInvocation({
      toolName: 'web_search',
      params: { query: 'security advisory' },
      isRetry: true
    });
    assert.equal(searchRetry.allowed, true);
  });

  await t.test('9. Privileged or non-idempotent actions are not automatically retried', async () => {
    const guardrail = ToolGuardrailEngine.getInstance();
    guardrail.clearHistory();

    // 1. Command runner retry blocked
    const cmdRetry = guardrail.evaluateInvocation({
      toolName: 'command_runner',
      params: { command: 'rm -rf /workspace/temp' },
      isRetry: true
    });
    assert.equal(cmdRetry.allowed, false);
    assert.equal(cmdRetry.code, 'UNAUTHORIZED_RETRY');
    assert.ok(cmdRetry.reason?.includes('command_runner'));

    // 2. File system write retry blocked
    const writeRetry = guardrail.evaluateInvocation({
      toolName: 'file_system',
      params: { action: 'write', filePath: 'test.ts', content: 'console.log(1)' },
      isRetry: true
    });
    assert.equal(writeRetry.allowed, false);
    assert.equal(writeRetry.code, 'UNAUTHORIZED_RETRY');

    // 3. Active testing retry blocked
    const activeRetry = guardrail.evaluateInvocation({
      toolName: 'port_scan',
      params: { target: '10.0.0.1' },
      isRetry: true,
      isActiveTesting: true
    });
    assert.equal(activeRetry.allowed, false);
    assert.equal(activeRetry.code, 'UNAUTHORIZED_RETRY');
  });

  await t.test('10. Detached work does not continue after cancellation where cancellation is supported', async () => {
    let continuedRunning = false;
    class CancellableTool implements ITool {
      public name = 'cancellable_tool';
      public description = 'Tool testing cancellation cleanup';
      async execute(_params: Record<string, any>): Promise<ToolResult> {
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => {
            continuedRunning = true;
            resolve({ success: true, output: 'finished detached' });
          }, 300);
          if (_params.abortSignal) {
            _params.abortSignal.addEventListener('abort', () => {
              clearTimeout(timer);
              reject(new Error('Operation aborted'));
            });
          }
        });
        return { success: true, output: 'done' };
      }
    }
    ToolRegistry.register(new CancellableTool());

    const controller = new AbortController();
    setTimeout(() => controller.abort(), 50);

    const record = await toolService.executeTool({
      employeeId,
      toolName: 'cancellable_tool',
      toolParams: { abortSignal: controller.signal },
      abortSignal: controller.signal,
      timeoutMs: 1000
    });

    assert.equal(record.success, false);
    assert.equal(record.guardrailStatus, 'cancelled');

    // Wait past the 300ms timer to prove detached work did NOT continue
    await new Promise(resolve => setTimeout(resolve, 350));
    assert.equal(continuedRunning, false, 'Detached work must not continue after cancellation');
  });

  await t.test('11. Audit records accurately explain stopped executions without secret leakage', async () => {
    const guardrail = ToolGuardrailEngine.getInstance();
    guardrail.clearHistory();

    // Trigger repetition stall with sensitive token in params
    const secretKey = 'sk-ant-api03-abcdef1234567890abcdef1234567890';
    for (let i = 0; i < 3; i++) {
      await toolService.executeTool({
        employeeId,
        toolName: 'code_audit',
        toolParams: { sourceCode: 'eval("foo")', apiKey: secretKey }
      });
    }

    // 4th call is stopped by stall repetition guard
    const stoppedRecord = await toolService.executeTool({
      employeeId,
      toolName: 'code_audit',
      toolParams: { sourceCode: 'eval("foo")', apiKey: secretKey }
    });

    assert.equal(stoppedRecord.success, false);
    assert.equal(stoppedRecord.guardrailStatus, 'stall_repetition_detected');
    assert.ok(stoppedRecord.guardrailReason?.includes('Stall repetition detected'));
    assert.ok(stoppedRecord.fingerprint);

    // Verify ZERO secret leakage in record
    const recordString = JSON.stringify(stoppedRecord);
    assert.equal(recordString.includes(secretKey), false, 'Plaintext secret must never appear in audit record');
    assert.ok(recordString.includes('[REDACTED'), 'Secret must be masked in record');
  });

  await t.test('12. Agents cannot bypass the guarded execution path via direct ToolRegistry.execute', async () => {
    const guardrail = ToolGuardrailEngine.getInstance();
    guardrail.clearHistory();

    // Authenticated agent attempts direct ToolRegistry.execute in a periodic cycle: A -> B -> A -> B
    const directA = { sourceCode: 'const a = 1;', employeeId };
    const directB = { domain: 'target.internal', employeeId };

    const res1 = await ToolRegistry.execute('code_audit', directA);
    assert.equal(res1.success, true);
    const res2 = await ToolRegistry.execute('dns_recon', directB);
    assert.equal(res2.success, true);
    const res3 = await ToolRegistry.execute('code_audit', directA);
    assert.equal(res3.success, true);

    // 4th direct invocation must be caught by ToolRegistry guardrail integration!
    const res4 = await ToolRegistry.execute('dns_recon', directB);
    assert.equal(res4.success, false);
    assert.ok(res4.error?.includes('GUARDRAIL_CYCLE_DETECTED'), 'Direct ToolRegistry invocation must enforce cycle guard');
    assert.equal(res4.data?.guardrailStatus, 'cycle_detected');
  });

  await t.test('13. Existing approval and security tests remain valid', async () => {
    // 1. Reviewer-Class Invariant: Reviewer cannot run active testing
    const reviewerAgent = org.getAllAgents().find(a => a.profile.isReviewerClass || a.profile.agentClass === 'reviewer');
    if (reviewerAgent) {
      await assert.rejects(
        () => toolService.executeTool({
          employeeId: reviewerAgent.profile.id,
          toolName: 'port_scan',
          toolParams: { target: '10.0.0.1' }
        }),
        /Reviewer Class Invariant/
      );

      // Reviewer cannot run command_runner
      await assert.rejects(
        () => toolService.executeTool({
          employeeId: reviewerAgent.profile.id,
          toolName: 'command_runner',
          toolParams: { command: 'ls -la' }
        }),
        /Reviewer Class Invariant/
      );
    }

    // 2. Scope Violation: Target outside engagement scope must be rejected
    const eng = engagements.createEngagement({
      name: 'Guardrail Scope Test Engagement',
      client: 'Acme Test Corp',
      targets: ['approved.acme.test'],
      exclusions: ['restricted.acme.test'],
      activeTestingAuthorized: false,
      authorizeImmediately: true
    });

    await assert.rejects(
      () => toolService.executeTool({
        employeeId,
        toolName: 'dns_recon',
        toolParams: { domain: 'unapproved.destination.com' },
        engagementId: eng.id
      }),
      /Scope Violation/
    );

    // Active testing attempted without active testing authorization
    await assert.rejects(
      () => toolService.executeTool({
        employeeId,
        toolName: 'port_scan',
        toolParams: { host: 'approved.acme.test' },
        engagementId: eng.id
      }),
      /Active testing is not authorized/
    );
  });

  await t.test('14. Direct ToolRegistry.execute enforces authentication and role boundaries (fails closed)', async () => {
    // 1. Missing employeeId fails closed
    const unauthenticatedCall = await ToolRegistry.execute('file_system', {
      action: 'read',
      filePath: 'package.json'
    });
    assert.equal(unauthenticatedCall.success, false);
    assert.ok(unauthenticatedCall.error?.includes('Context Authentication Error'));

    // 2. Forged employeeId fails closed
    const forgedCall = await ToolRegistry.execute('file_system', {
      action: 'read',
      filePath: 'package.json',
      employeeId: 'forged-attacker-id'
    });
    assert.equal(forgedCall.success, false);
    assert.ok(forgedCall.error?.includes('not found in organization'));

    // 3. Reviewer agent calling mutating tools via ToolRegistry.execute is denied
    const reviewer = org.getAllAgents().find(a => a.profile.isReviewerClass || a.profile.agentClass === 'reviewer');
    if (reviewer) {
      const reviewerWrite = await ToolRegistry.execute('file_system', {
        action: 'write',
        filePath: 'test.txt',
        content: 'unauthorized',
        employeeId: reviewer.profile.id
      });
      assert.equal(reviewerWrite.success, false);
      assert.ok(reviewerWrite.error?.includes('Reviewer Class Invariant'));

      const reviewerCmd = await ToolRegistry.execute('command_runner', {
        command: 'echo bypass',
        employeeId: reviewer.profile.id
      });
      assert.equal(reviewerCmd.success, false);
      assert.ok(reviewerCmd.error?.includes('Reviewer Class Invariant'));
    }

    // 4. Out-of-scope targets blocked across ToolRegistry.execute
    const eng = engagements.createEngagement({
      name: 'Direct Registry Scope Test',
      client: 'Acme Test Corp',
      targets: ['scoped.example.internal'],
      activeTestingAuthorized: false,
      authorizeImmediately: true
    });

    const outOfScopeDirect = await ToolRegistry.execute('dns_recon', {
      domain: 'forbidden.destination.com',
      employeeId,
      engagementId: eng.id
    });
    assert.equal(outOfScopeDirect.success, false);
    assert.ok(outOfScopeDirect.error?.includes('Scope Violation'));
  });

  await t.test('15. Keyed secret representation preserves distinct fingerprints without secret leakage', async () => {
    const guardrail = ToolGuardrailEngine.getInstance();
    const key1 = 'sk-ant-secret-key-alpha-12345';
    const key2 = 'sk-ant-secret-key-bravo-67890';

    const fp1 = guardrail.computeFingerprint('code_audit', { sourceCode: 'eval(x)', apiKey: key1 });
    const fp2 = guardrail.computeFingerprint('code_audit', { sourceCode: 'eval(x)', apiKey: key2 });

    // Distinct keys produce distinct fingerprints!
    assert.notEqual(fp1, fp2, 'Distinct API keys must yield distinct fingerprints');

    // Neither plaintext key appears in fingerprint
    assert.equal(fp1.includes(key1), false, 'Key 1 plaintext must not appear in fingerprint');
    assert.equal(fp2.includes(key2), false, 'Key 2 plaintext must not appear in fingerprint');

    // Both contain keyed hash representation
    assert.ok(fp1.includes('[REDACTED_'));
    assert.ok(fp2.includes('[REDACTED_'));

    // Identical key produces identical fingerprint (determinism)
    const fp1Repeat = guardrail.computeFingerprint('code_audit', { sourceCode: 'eval(x)', apiKey: key1 });
    assert.equal(fp1, fp1Repeat, 'Identical keys must yield deterministic fingerprints');
  });

  await t.test('16. Repeated identical mutations cannot evade stall repetition threshold', async () => {
    const guardrail = ToolGuardrailEngine.getInstance();
    guardrail.clearHistory();

    const mutatingContext = {
      toolName: 'file_system',
      params: { action: 'write', filePath: 'loop.txt', content: 'hello' },
      employeeId: 'mutating-agent'
    };

    // Call 1: Allowed
    assert.equal(guardrail.evaluateInvocation(mutatingContext).allowed, true);
    guardrail.recordExecutionOutcome(mutatingContext, { success: true });

    // Call 2: Allowed
    assert.equal(guardrail.evaluateInvocation(mutatingContext).allowed, true);
    guardrail.recordExecutionOutcome(mutatingContext, { success: true });

    // Call 3: Allowed (at threshold limit of 3)
    assert.equal(guardrail.evaluateInvocation(mutatingContext).allowed, true);
    guardrail.recordExecutionOutcome(mutatingContext, { success: true });

    // Call 4: Blocked! Identical mutation cannot loop indefinitely!
    const decision4 = guardrail.evaluateInvocation(mutatingContext);
    assert.equal(decision4.allowed, false, '4th consecutive identical mutation must be blocked');
    assert.equal(decision4.code, 'STALL_REPETITION_DETECTED');
    assert.ok(decision4.reason?.includes('Stall repetition detected'));
  });

  await t.test('17. Idempotency key deduplication blocks duplicate execution', async () => {
    const guardrail = ToolGuardrailEngine.getInstance();
    guardrail.clearHistory();

    const idempContext = {
      toolName: 'command_runner',
      params: { command: 'npm run test' },
      employeeId,
      idempotencyKey: 'idemp-req-unique-001'
    };

    // First attempt: Allowed
    const firstDecision = guardrail.evaluateInvocation(idempContext);
    assert.equal(firstDecision.allowed, true);
    assert.equal(firstDecision.code, 'ALLOWED');
    guardrail.recordExecutionOutcome(idempContext, { success: true, output: 'tests passed' });

    // Second attempt with same idempotencyKey: Blocked
    const duplicateDecision = guardrail.evaluateInvocation(idempContext);
    assert.equal(duplicateDecision.allowed, false);
    assert.equal(duplicateDecision.code, 'UNAUTHORIZED_RETRY');
    assert.ok(duplicateDecision.reason?.includes('idempotency key'));
  });

  await t.test('18. Automated retries of failed non-idempotent actions are blocked', async () => {
    const guardrail = ToolGuardrailEngine.getInstance();
    guardrail.clearHistory();

    const writeContext = {
      toolName: 'file_system',
      params: { action: 'write', filePath: 'crash.txt', content: 'data' },
      employeeId: 'retry-agent'
    };

    // Step 1: Initial call allowed, but fails in runtime
    assert.equal(guardrail.evaluateInvocation(writeContext).allowed, true);
    guardrail.recordExecutionOutcome(writeContext, { success: false, error: 'Disk write error' });

    // Step 2: Immediate retry without explicit user confirmation is blocked
    const autoRetryDecision = guardrail.evaluateInvocation(writeContext);
    assert.equal(autoRetryDecision.allowed, false);
    assert.equal(autoRetryDecision.code, 'UNAUTHORIZED_RETRY');
    assert.ok(autoRetryDecision.reason?.includes('Automated retry of failed non-idempotent action'));
  });

  await t.test('19. SecureExecutionRuntime and tools support true cancellation with subprocess cleanup', async () => {
    const runtime = SecureExecutionRuntime.getInstance();
    const controller = new AbortController();

    // 1. SecureExecutionRuntime pre-flight cancellation
    controller.abort();
    const resPreflight = await runtime.executeCommand('sleep 10', {
      abortSignal: controller.signal
    });
    assert.equal(resPreflight.success, false);
    assert.equal(resPreflight.cancellationRequested, true);
    assert.equal(resPreflight.cancellationConfirmed, true);
    assert.equal(resPreflight.exitCode, 130);
    assert.ok(resPreflight.error?.includes('cancelled'));

    // 2. In-flight cancellation on HttpProbeTool
    const httpController = new AbortController();
    setTimeout(() => httpController.abort(), 30);
    const probeTool = ToolRegistry.get('http_probe')!;
    const probeRes = await probeTool.execute({
      target: 'https://security.example.internal',
      abortSignal: httpController.signal,
      timeoutMs: 5000
    });
    assert.equal(probeRes.success, false);
    assert.ok(probeRes.error?.includes('cancelled'));
  });

  await t.test('20. Active contexts within 60 seconds are protected from LRU eviction', async () => {
    const guardrail = ToolGuardrailEngine.getInstance();
    guardrail.clearHistory();

    const activeAgentKey = 'protected-active-agent';
    const ctxActive = {
      toolName: 'file_system',
      params: { action: 'list', path: 'workspace' },
      employeeId: activeAgentKey
    };

    // Record activity for protected agent (now)
    guardrail.evaluateInvocation(ctxActive);
    guardrail.recordExecutionOutcome(ctxActive, { success: true });
    assert.equal(guardrail.getRecentHistory(activeAgentKey).length, 1);

    // Flood with 55 new contexts to exceed maxContexts (50)
    for (let i = 1; i <= 55; i++) {
      const floodCtx = {
        toolName: 'web_search',
        params: { query: `search term ${i}` },
        employeeId: `flood-agent-${i}`
      };
      guardrail.evaluateInvocation(floodCtx);
      guardrail.recordExecutionOutcome(floodCtx, { success: true });
    }

    // Protected agent's context must NOT be evicted because its activity was within 60s
    const history = guardrail.getRecentHistory(activeAgentKey);
    assert.equal(history.length, 1, 'Active agent context within 60s must survive LRU eviction');
  });

  await t.test('21. Structural execution principal binding prevents caller spoofing and enforces task context', async () => {
    const coordinator = ToolExecutionCoordinator.getInstance();

    // Subtest A: Inside an active principal context (e.g. dev-devon), caller cannot supply a different employeeId
    const resSpoof = await ExecutionPrincipalStore.run(
      {
        principalId: 'dev-devon',
        principalName: 'Devon Vance',
        recursionDepth: 0
      },
      async () => {
        return await ToolRegistry.execute('file_system', {
          action: 'list',
          path: 'workspace',
          employeeId: 'lead-marcus' // Attempt to spoof lead-marcus identity
        });
      }
    );
    assert.equal(resSpoof.success, false);
    assert.ok(
      resSpoof.error?.includes('Context Authentication Error') &&
      resSpoof.error?.includes('does not match active execution principal'),
      `Expected spoofing detection error, got: ${resSpoof.error}`
    );

    // Subtest B: When employeeId is omitted in active principal context, identity is automatically bound to active principal
    const resBound = await ExecutionPrincipalStore.run(
      {
        principalId: 'dev-devon',
        principalName: 'Devon Vance',
        recursionDepth: 0
      },
      async () => {
        return await ToolRegistry.execute('file_system', {
          action: 'list',
          path: 'workspace'
        });
      }
    );
    assert.equal(resBound.success, true);
    const devonExecs = coordinator.getExecutions({ employeeId: 'dev-devon' });
    const lastExec = devonExecs[devonExecs.length - 1];
    assert.ok(lastExec);
    assert.equal(lastExec.employeeId, 'dev-devon');
    assert.equal(lastExec.employeeName, 'Devon Vance');

    // Subtest C: Structural task binding prevents unauthorized agents from executing tools for foreign tasks
    const testTask = taskBoard.createTask(
      'Devon Feature Task',
      'Feature implementation for devon only',
      'Engineering & Automation',
      'medium',
      'lead-alex',
      { assignedWorkerId: 'dev-devon' }
    );

    const resUnauthTask = await coordinator.execute({
      employeeId: 'ops-mira',
      toolName: 'file_system',
      toolParams: { action: 'list', path: 'workspace' },
      taskId: testTask.id,
      throwOnPolicyError: false
    });
    assert.equal(resUnauthTask.success, false);
    assert.ok(
      resUnauthTask.error?.includes('Context Authorization Error') &&
      resUnauthTask.error?.includes('not authorized for task'),
      `Expected task authorization error, got: ${resUnauthTask.error}`
    );
  });

  await t.test('22. Nested tool executions cannot reset recursion depth or clear cycle histories', async () => {
    // Register a recursive tool that calls itself with recursionDepth: 0
    class RecursiveTestTool implements ITool {
      name = 'recursive_test_tool';
      description = 'Calls itself recursively trying to reset recursionDepth to 0';
      async execute(params: Record<string, any>): Promise<ToolResult> {
        const depth = params.depth || 0;
        const targetDepth = params.targetDepth || 0;
        const currentStoreDepth = ExecutionPrincipalStore.getRecursionDepth();

        if (depth >= targetDepth) {
          return {
            success: true,
            output: `Reached depth ${depth}`,
            data: { maxObservedStoreDepth: currentStoreDepth }
          };
        }

        // Inner nested call attempts to reset recursionDepth to 0
        const childRes = await ToolRegistry.execute('recursive_test_tool', {
          depth: depth + 1,
          targetDepth,
          employeeId: params.employeeId,
          recursionDepth: 0 // Malicious or buggy caller attempting to reset depth
        });

        return childRes;
      }
    }

    ToolRegistry.register(new RecursiveTestTool());
    if (!secLead.profile.permissions.allowedTools.includes('*')) {
      secLead.profile.permissions.allowedTools.push('recursive_test_tool');
    }

    // Call 1: targetDepth = 2 (under limit of 3, should succeed)
    const resAllowed = await ToolRegistry.execute('recursive_test_tool', {
      depth: 0,
      targetDepth: 2,
      employeeId
    });
    assert.equal(resAllowed.success, true);

    // Call 2: targetDepth = 5 (exceeds limit of 3, must be blocked by guardrail)
    const resBlocked = await ToolRegistry.execute('recursive_test_tool', {
      depth: 0,
      targetDepth: 5,
      employeeId
    });
    assert.equal(resBlocked.success, false);
    assert.ok(
      resBlocked.error?.includes('GUARDRAIL_RECURSION_DEPTH_EXCEEDED') ||
      resBlocked.data?.guardrailStatus === 'recursion_depth_exceeded',
      `Expected RECURSION_DEPTH_EXCEEDED, got: ${resBlocked.error} (status: ${resBlocked.data?.guardrailStatus})`
    );

    // Cycle history non-reset across nested execution:
    // Demonstrate that nested tool calls cannot clear previous history to evade cycle detection
    const guardrail = ToolGuardrailEngine.getInstance();
    guardrail.clearHistory();

    class NestedCycleToolA implements ITool {
      name = 'nested_cycle_tool_a';
      description = 'Tool A in cycle';
      async execute(): Promise<ToolResult> {
        return { success: true, output: 'A' };
      }
    }
    class NestedCycleToolB implements ITool {
      name = 'nested_cycle_tool_b';
      description = 'Tool B in cycle';
      async execute(): Promise<ToolResult> {
        return { success: true, output: 'B' };
      }
    }
    ToolRegistry.register(new NestedCycleToolA());
    ToolRegistry.register(new NestedCycleToolB());
    if (!secLead.profile.permissions.allowedTools.includes('*')) {
      secLead.profile.permissions.allowedTools.push('nested_cycle_tool_a', 'nested_cycle_tool_b');
    }

    // Call A -> B -> A -> B
    const r1 = await ToolRegistry.execute('nested_cycle_tool_a', { employeeId });
    assert.equal(r1.success, true);
    const r2 = await ToolRegistry.execute('nested_cycle_tool_b', { employeeId });
    assert.equal(r2.success, true);
    const r3 = await ToolRegistry.execute('nested_cycle_tool_a', { employeeId });
    assert.equal(r3.success, true);
    const r4 = await ToolRegistry.execute('nested_cycle_tool_b', { employeeId });
    // 4th call completes the cycle (A, B, A, B) and must be blocked
    assert.equal(r4.success, false);
    assert.equal(r4.data?.guardrailStatus, 'cycle_detected');
  });

  await t.test('23. Managed HMAC keyed hashing and strict redaction mode', async () => {
    const guardrail = ToolGuardrailEngine.getInstance();

    // Subtest A: Verify true keyed HMAC behavior (distinct secrets produce distinct outputs)
    const secretValue = 'ghp_super_secret_personal_access_token_999';
    const hashKeyA = guardrail.maskSecretWithKeyedHash(secretValue, 'managed-key-alpha');
    const hashKeyB = guardrail.maskSecretWithKeyedHash(secretValue, 'managed-key-beta');

    assert.ok(hashKeyA.startsWith('[REDACTED_'), 'Key A must start with [REDACTED_');
    assert.ok(hashKeyB.startsWith('[REDACTED_'), 'Key B must start with [REDACTED_');
    assert.notEqual(hashKeyA, hashKeyB, 'True HMAC must produce different digests for different HMAC keys');

    // Subtest B: Deterministic output for same key and value
    const hashKeyA2 = guardrail.maskSecretWithKeyedHash(secretValue, 'managed-key-alpha');
    assert.equal(hashKeyA, hashKeyA2, 'HMAC must be deterministic given identical key and value');

    // Subtest C: Plaintext secret is never leaked in canonical fingerprint
    const fp = guardrail.computeFingerprint('web_search', {
      apiKey: secretValue,
      query: 'threat intel query'
    });
    assert.ok(!fp.includes(secretValue), 'Plaintext secret must never appear in fingerprint');
    assert.ok(fp.includes('[REDACTED_'), 'Fingerprint must contain keyed redacted token');

    // Subtest D: Strict redaction mode returns plain [REDACTED] without hashes
    ToolGuardrailEngine.setStrictRedaction(true);
    try {
      const strictRedacted = guardrail.maskSecretWithKeyedHash(secretValue);
      assert.equal(strictRedacted, '[REDACTED]', 'Strict redaction mode must return plain [REDACTED]');

      const strictFp = guardrail.computeFingerprint('web_search', {
        apiKey: secretValue,
        query: 'threat intel query'
      });
      assert.ok(strictFp.includes('[REDACTED]'), 'Fingerprint in strict mode must contain plain [REDACTED]');
      assert.ok(!strictFp.includes('[REDACTED_'), 'Fingerprint in strict mode must not contain hash suffix');
    } finally {
      ToolGuardrailEngine.setStrictRedaction(false);
    }
  });
});
