import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import { allowSandboxedNativeExecution, NATIVE_BOUNDARY } from './helpers/testEnvironment';
// M0 WS-6: explicit, minimal native-execution declaration (executables, operations, writable locations,
// network, isolation boundary). Undeclared executables stay denied; see tests/helpers/nativeExecGuard.cjs.
// WS6-N2: MANUAL suite. It needs real containers from the host Docker daemon, which ordinary runs never
// expose; it is excluded from `npm test` and runs only with
//   OFFICE_TEST_MANUAL=1 npx tsx tests/run-all-tests.ts --manual tests/phaseQ2_secure_runtime_auth.test.ts
// Outside a manual run this declaration is rejected (the suite fails closed instead of reaching Docker).
allowSandboxedNativeExecution({
  suite: "phaseQ2_secure_runtime_auth",
  executables: ["docker"],
  operations: "MANUAL: Docker CLI requests to the host daemon (Unix socket) starting SecureExecutionRuntime test containers; containers mount only the suite root's temporary workspace and default to --network=none.",
  writable: ["suite"],
  network: false,
  boundary: NATIVE_BOUNDARY,
  manual: { hostDocker: true }
});
import { createIsolatedDataDir } from './helpers/testDataIsolation';
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import fs from 'fs';
import os from 'os';
import http from 'http';
import { spawnSync } from 'child_process';
import { EventEmitter } from 'events';
import { SecureExecutionRuntime } from '../src/core/SecureExecutionRuntime';
import { TrustedExecutiveAuth, ExecutiveGrant } from '../src/core/TrustedExecutiveAuth';
import { CommandRunnerTool } from '../src/tools/CommandRunnerTool';
import { TaskBoard } from '../src/core/TaskBoard';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { createServer } from '../src/server/server';
import { installOfficeSession } from './helpers/officeSession';
import { PersistenceConfig } from '../src/core/PersistenceConfig';

// Ensure complete test data isolation so persistent data/*.json is never mutated or touched
const testDataDir = createIsolatedDataDir('beach-office-q2-data'); // fixture-seeded temp dir (M0 WS-6); never copies live data/
PersistenceConfig.setDataDir(testDataDir);

test('Phase Q.2: Secure Execution Runtime and Trusted Executive Authorization', async (t) => {
  const bus = new EventEmitter();
  const runtime = SecureExecutionRuntime.getInstance();

  // Reset executive auth cache before tests
  TrustedExecutiveAuth.resetCache();

  // =========================================================================
  // 1. Secure Ephemeral Container Execution & Non-Root Sandbox
  // =========================================================================

  await t.test('1. Runs command in ephemeral container as non-root user with dropped capabilities', async () => {
    const testTaskId = `task-sec-test-${Date.now()}`;
    const result = await runtime.executeCommand('id -u && id -g', {
      taskId: testTaskId
    });

    assert.strictEqual(result.success, true);
    assert.strictEqual(result.exitCode, 0);
    assert.strictEqual(result.isolated, true);
    assert.strictEqual(result.policy.nonRootUser, '1000:1000');
    assert.strictEqual(result.policy.capabilitiesDropped, true);
    assert.strictEqual(result.policy.noNewPrivileges, true);
    // Verified non-root UID 1000
    assert.match(result.stdout, /1000/);
  });

  await t.test('2. Root filesystem is strictly read-only; /tmp is mounted via tmpfs', async () => {
    const testTaskId = `task-ro-${Date.now()}`;
    
    // Attempting to write to root filesystem /prohibited fails with read-only error
    const roResult = await runtime.executeCommand('touch /prohibited_file.txt', {
      taskId: testTaskId
    });
    assert.strictEqual(roResult.success, false);
    assert.match(roResult.stderr.toLowerCase() + roResult.output.toLowerCase(), /read-only file system/i);

    // Writing to /tmp succeeds (tmpfs)
    const tmpResult = await runtime.executeCommand('touch /tmp/safe_temp.txt && echo "tmpfs_ok" > /tmp/safe_temp.txt && cat /tmp/safe_temp.txt', {
      taskId: testTaskId
    });
    assert.strictEqual(tmpResult.success, true);
    assert.strictEqual(tmpResult.stdout.trim(), 'tmpfs_ok');
  });

  // =========================================================================
  // 2. Host Escape and Docker Socket Exposure Defense
  // =========================================================================

  await t.test('3. Host root, system paths, and repository root escapes are rejected', () => {
    // Prohibited host roots
    assert.throws(
      () => runtime.validateAndPrepareWorkspace('/etc'),
      /Sandbox Security Violation.*prohibited host root/
    );
    assert.throws(
      () => runtime.validateAndPrepareWorkspace('/'),
      /Sandbox Security Violation.*prohibited host root/
    );
    assert.throws(
      () => runtime.validateAndPrepareWorkspace('/var'),
      /Sandbox Security Violation.*prohibited host root/
    );

    // Repository root prohibited
    assert.throws(
      () => runtime.validateAndPrepareWorkspace(process.cwd()),
      /Sandbox Security Violation.*cannot be the project repository root/
    );
  });

  await t.test('4. Access or mount to Docker socket is strictly prohibited', async () => {
    // Workspace path targeting socket
    assert.throws(
      () => runtime.validateAndPrepareWorkspace('/var/run/docker.sock'),
      /Sandbox Security Violation.*Docker socket/
    );

    // Command attempting to touch docker socket
    await assert.rejects(
      async () => {
        await runtime.executeCommand('ls -la /var/run/docker.sock');
      },
      /Sandbox Security Violation.*Docker socket/
    );
  });

  // =========================================================================
  // 3. Network Gating by Default & Explicit Policy Enforcement
  // =========================================================================

  await t.test('5. Network access is disabled by default (--network=none)', async () => {
    const testTaskId = `task-net-off-${Date.now()}`;
    const result = await runtime.executeCommand('ping -c 1 8.8.8.8 || wget -T 2 -qO- http://1.1.1.1 || echo "network_unreachable"', {
      taskId: testTaskId
    });

    assert.strictEqual(result.isolated, true);
    assert.strictEqual(result.policy.networkAllowed, false);
    // Should confirm network was unreachable
    assert.match(result.output, /(bad address|network unreachable|network_unreachable|failed)/i);
  });

  await t.test('6. Network access requested without authorized active testing is rejected', async () => {
    await assert.rejects(
      async () => {
        await runtime.executeCommand('echo "probe"', {
          allowNetwork: true,
          isAuthorizedActiveTesting: false // not authorized!
        });
      },
      /Sandbox Security Violation: Network access is disabled by default and requires explicit authorized engagement policy/
    );
  });

  await t.test('7. Network access is enabled only with explicit authorized policy', async () => {
    const testTaskId = `task-net-on-${Date.now()}`;
    const result = await runtime.executeCommand('echo "network_mode_bridge_active"', {
      taskId: testTaskId,
      allowNetwork: true,
      isAuthorizedActiveTesting: true // authorized!
    });

    assert.strictEqual(result.success, true);
    assert.strictEqual(result.policy.networkAllowed, true);
    assert.strictEqual(result.stdout.trim(), 'network_mode_bridge_active');
  });

  // =========================================================================
  // 4. Resource Limits: Memory, Process Limit, Timeout & Cleanup
  // =========================================================================

  await t.test('8. Memory limits and Out-Of-Memory (OOM) termination', async () => {
    // Restrict memory to 32m and attempt to allocate and fill 64m buffer
    const testTaskId = `task-oom-${Date.now()}`;
    const result = await runtime.executeCommand(
      'node -e "const b = Buffer.alloc(64 * 1024 * 1024); b.fill(1); console.log(\'alloc_success\')"',
      {
        taskId: testTaskId,
        maxMemory: '32m'
      }
    );

    assert.strictEqual(result.success, false);
    // Process killed with code 137 (OOM) or non-zero memory error
    assert.ok(result.exitCode === 137 || result.error?.includes('Resource limit') || result.error?.includes('failed'));
  });

  await t.test('9. Execution timeout terminates command and cleans up container', async () => {
    const testTaskId = `task-timeout-${Date.now()}`;
    const startTime = Date.now();
    const result = await runtime.executeCommand('sleep 10', {
      taskId: testTaskId,
      timeoutMs: 1500
    });

    const elapsed = Date.now() - startTime;
    assert.strictEqual(result.success, false);
    assert.ok(elapsed < 6000, `Expected timeout in ~1.5s, took ${elapsed}ms`);
    assert.match(result.error || '', /timed out/i);

    // Verify container was cleaned up and is not running
    if (result.containerId) {
      const inspectRes = spawnSync('docker', ['ps', '-q', '-f', `name=${result.containerId}`], { encoding: 'utf8' });
      assert.strictEqual(inspectRes.stdout.trim(), '', 'Container must be completely removed after timeout.');
    }
  });

  await t.test('10. Artifact discovery records generated files inside workspace', async () => {
    const testTaskId = `task-art-${Date.now()}`;
    const result = await runtime.executeCommand(
      'echo "# Benchmark Results" > benchmark.md && mkdir -p logs && echo "status=ok" > logs/test.log',
      { taskId: testTaskId }
    );

    assert.strictEqual(result.success, true);
    assert.ok(result.artifacts.includes('benchmark.md'), 'Must detect generated benchmark.md artifact');
    assert.ok(result.artifacts.includes(path.join('logs', 'test.log')), 'Must detect generated logs/test.log artifact');
  });

  await t.test('11. CommandRunnerTool integrates with SecureExecutionRuntime', async () => {
    const runner = new CommandRunnerTool();
    const cmdResult = await runner.execute({
      command: 'echo "hello from secure command runner"',
      taskId: `task-tool-${Date.now()}`
    });

    assert.strictEqual(cmdResult.success, true);
    assert.strictEqual(cmdResult.output, 'hello from secure command runner');
    assert.strictEqual(cmdResult.data.isolated, true);
    assert.strictEqual(cmdResult.data.policy.capabilitiesDropped, true);
  });

  // =========================================================================
  // 5. Executive Authorization: Anti-Spoofing & Cryptographic Validation
  // =========================================================================

  await t.test('12. Plain strings verifiedBy: "mgr-ava" or "boss-user" without grant CANNOT resolve blocking reviewer findings', () => {
    const taskBoard = new TaskBoard(bus);
    const task = taskBoard.createTask(
      'Core Zero-Day Mitigation',
      'Deploy hotfix for kernel vuln',
      'Engineering & Automation',
      'critical',
      'lead-alex'
    );

    taskBoard.addReview(task.id, {
      reviewerId: 'rev-marcus',
      reviewerName: 'Marcus Security Auditor',
      reviewerRole: 'TEAM_LEAD',
      status: 'rejected',
      feedback: 'CRITICAL: Kernel hotfix signature verification missing.',
      timestamp: new Date().toISOString(),
      isReviewerClass: true,
      isBlocking: true
    });

    // 1. Caller passing verifiedBy: 'mgr-ava' without grant -> REJECTED
    assert.throws(
      () => {
        taskBoard.completeTask(task.id, 'Patch applied', {
          verifiedBy: 'mgr-ava'
        });
      },
      /Blocking Reviewer Finding.*Requires trusted server-side executive authorization/
    );

    // 2. Caller passing executiveAuth: { authenticated: true } without grant -> REJECTED
    assert.throws(
      () => {
        taskBoard.completeTask(task.id, 'Patch applied', {
          verifiedBy: 'boss-user',
          executiveAuth: {
            authenticated: true,
            agentId: 'boss-user'
          }
        });
      },
      /Blocking Reviewer Finding.*Requires trusted server-side executive authorization/
    );

    // 3. Caller attempting unblockTask with unblockedBy: 'mgr-ava' without grant -> REJECTED
    assert.throws(
      () => {
        taskBoard.unblockTask(task.id, 'in_progress', {
          unblockedBy: 'mgr-ava'
        });
      },
      /Blocking Reviewer Finding.*Chief Executive authorization required/
    );
  });

  await t.test('13. Authenticated Ava Executive Grant allows formal completion and resolution', () => {
    const taskBoard = new TaskBoard(bus);
    const task = taskBoard.createTask(
      'Service Mesh Authorization Enforcement',
      'Configure Istio AuthorizationPolicy',
      'Engineering & Automation',
      'high',
      'lead-alex'
    );

    taskBoard.addReview(task.id, {
      reviewerId: 'rev-marcus',
      reviewerName: 'Marcus Security Auditor',
      reviewerRole: 'TEAM_LEAD',
      status: 'rejected',
      feedback: 'HIGH: JWT issuer claims require stricter regex matching.',
      timestamp: new Date().toISOString(),
      isReviewerClass: true,
      isBlocking: true
    });

    // Issue authentic Ava grant
    const avaGrant = TrustedExecutiveAuth.issueAvaGrant(
      task.id,
      'complete_task',
      'Executive risk acceptance granted based on perimeter firewall mitigations'
    );

    assert.strictEqual(avaGrant.identityType, 'AI_EXECUTIVE_MANAGER');
    assert.strictEqual(avaGrant.principalId, 'mgr-ava');

    // Completing task with authentic grant -> SUCCEEDS
    assert.doesNotThrow(() => {
      taskBoard.completeTask(task.id, 'Completed with regex rules', {
        verifiedBy: 'mgr-ava',
        executiveGrant: avaGrant
      });
    });

    const completed = taskBoard.getTask(task.id)!;
    assert.strictEqual(completed.status, 'completed');
    const review = completed.reviews.find(r => r.reviewerId === 'rev-marcus')!;
    assert.strictEqual(review.isBlocking, false);
    assert.match(review.feedback, /\[EXECUTIVE RISK ACCEPTED\]/);
    assert.match(review.feedback, /AI_EXECUTIVE_MANAGER/);
    assert.match(review.feedback, new RegExp(avaGrant.grantId));
  });

  await t.test('14. Replay attacks: Reusing an executive grant a second time is rejected', () => {
    const taskBoard = new TaskBoard(bus);
    const task1 = taskBoard.createTask('Task Alpha', 'Desc', 'Engineering', 'high', 'lead-alex');

    taskBoard.addReview(task1.id, {
      reviewerId: 'rev-marcus',
      reviewerName: 'Marcus Security Auditor',
      reviewerRole: 'TEAM_LEAD',
      status: 'rejected',
      feedback: 'Finding',
      timestamp: new Date().toISOString(),
      isReviewerClass: true,
      isBlocking: true
    });

    const grant = TrustedExecutiveAuth.issueAvaGrant(task1.id, 'complete_task', 'Risk accepted for task 1');

    // First use -> SUCCEEDS
    taskBoard.completeTask(task1.id, 'Done', { executiveGrant: grant });

    // Verify grant is consumed and cannot be replayed
    const replayCheck = TrustedExecutiveAuth.verifyAndConsumeGrant(grant, task1.id, 'complete_task');
    assert.strictEqual(replayCheck.valid, false);
    assert.match(replayCheck.error || '', /already been consumed/i);
  });

  await t.test('15. Target task bounding: Grant issued for task-A is rejected on task-B', () => {
    const taskBoard = new TaskBoard(bus);
    const taskA = taskBoard.createTask('Task A', 'Desc', 'Engineering', 'high', 'lead-alex');
    const taskB = taskBoard.createTask('Task B', 'Desc', 'Engineering', 'high', 'lead-alex');

    taskBoard.addReview(taskB.id, {
      reviewerId: 'rev-marcus',
      reviewerName: 'Marcus Security Auditor',
      reviewerRole: 'TEAM_LEAD',
      status: 'rejected',
      feedback: 'Finding on task B',
      timestamp: new Date().toISOString(),
      isReviewerClass: true,
      isBlocking: true
    });

    const grantForA = TrustedExecutiveAuth.issueAvaGrant(taskA.id, 'complete_task', 'Authorized for task A only');

    assert.throws(
      () => {
        taskBoard.completeTask(taskB.id, 'Attempting to use Task A grant on Task B', {
          executiveGrant: grantForA
        });
      },
      /Task Mismatch/
    );
  });

  await t.test('16. Tampered signature and expired grants are rejected', () => {
    const taskBoard = new TaskBoard(bus);
    const task = taskBoard.createTask('Tamper Test', 'Desc', 'Engineering', 'high', 'lead-alex');

    taskBoard.addReview(task.id, {
      reviewerId: 'rev-marcus',
      reviewerName: 'Marcus Security Auditor',
      reviewerRole: 'TEAM_LEAD',
      status: 'rejected',
      feedback: 'Blocking finding',
      timestamp: new Date().toISOString(),
      isReviewerClass: true,
      isBlocking: true
    });

    const grant = TrustedExecutiveAuth.issueAvaGrant(task.id, 'complete_task', 'Legitimate executive rationale');

    // 1. Tampered signature
    const tamperedGrant: ExecutiveGrant = {
      ...grant,
      signature: 'deadbeef1234567890abcdef'
    };
    assert.throws(
      () => taskBoard.completeTask(task.id, 'Done', { executiveGrant: tamperedGrant }),
      /Invalid signature or grant payload tampered/
    );

    // 2. Expired grant
    const expiredGrant: ExecutiveGrant = {
      ...grant,
      expiresAt: new Date(Date.now() - 10000).toISOString() // 10 seconds ago
    };
    assert.throws(
      () => taskBoard.completeTask(task.id, 'Done', { executiveGrant: expiredGrant }),
      /Grant expired/
    );
  });

  await t.test('17. Human Boss grant requires admin credentials and is distinct from Ava', () => {
    const testTaskId = `task-boss-${Date.now()}`;

    // Missing admin credentials -> REJECTED
    assert.throws(
      () => TrustedExecutiveAuth.issueBossGrant(testTaskId, 'unblock_task', 'Substantive reason for executive unblock', 'wrong-key'),
      /Invalid admin credentials/
    );

    // Valid admin credentials -> SUCCEEDS
    const bossGrant = TrustedExecutiveAuth.issueBossGrant(
      testTaskId,
      'unblock_task',
      'Substantive reason for human executive override',
      'beach-office-admin-master-key'
    );

    assert.strictEqual(bossGrant.identityType, 'HUMAN_BOSS');
    assert.strictEqual(bossGrant.principalId, 'boss-user');
    assert.strictEqual(bossGrant.principalName, 'Authenticated Boss');
  });

  // =========================================================================
  // 6. Server API Route Security
  // =========================================================================

  await t.test('18. Server API enforces executive authorization for unblocking and status updates', async () => {
    const engine = new OfficeEngine();
    const { server, sessionToken } = createServer(engine);
    const restoreOfficeSession = installOfficeSession(server, sessionToken);
    await new Promise<void>(resolve => server.listen(0, resolve));
    const port = (server.address() as any).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      const task = engine.taskBoard.createTask(
        'Database Encryption at Rest',
        'Enable LUKS on NVMe volumes',
        'Engineering',
        'critical',
        'lead-alex'
      );

      engine.taskBoard.addReview(task.id, {
        reviewerId: 'rev-marcus',
        reviewerName: 'Marcus Security Auditor',
        reviewerRole: 'TEAM_LEAD',
        status: 'rejected',
        feedback: 'CRITICAL: Key management kms policy unverified.',
        timestamp: new Date().toISOString(),
        isReviewerClass: true,
        isBlocking: true
      });

      // 1. Unauthenticated unblock attempt -> 403 Forbidden
      const unauthRes = await fetch(`${baseUrl}/api/tasks/${task.id}/unblock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resumeStatus: 'in_progress',
          unblockedBy: 'fake-mgr-ava'
        })
      });
      assert.strictEqual(unauthRes.status, 403);
      const unauthJson = await unauthRes.json() as any;
      assert.strictEqual(unauthJson.success, false);
      assert.match(unauthJson.error, /Chief Executive authorization required/);

      // 2. Authenticated Boss unblock with admin key -> 200 OK
      const authRes = await fetch(`${baseUrl}/api/tasks/${task.id}/unblock`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': 'beach-office-admin-master-key'
        },
        body: JSON.stringify({
          resumeStatus: 'in_progress',
          unblockedBy: 'boss-user',
          reason: 'Human Boss executive risk acceptance for staging environment'
        })
      });
      assert.strictEqual(authRes.status, 200);
      const authJson = await authRes.json() as any;
      assert.strictEqual(authJson.success, true);
      assert.strictEqual(authJson.task.status, 'in_progress');

      // Verify audit trail in reviews
      const updatedTask = engine.taskBoard.getTask(task.id)!;
      const review = updatedTask.reviews.find(r => r.reviewerId === 'rev-marcus')!;
      assert.strictEqual(review.isBlocking, false);
      assert.match(review.feedback, /\[EXECUTIVE OVERRIDE\]/);
      assert.match(review.feedback, /HUMAN_BOSS/);
    } finally {
      restoreOfficeSession();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });
});
