import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import { createIsolatedDataDir } from './helpers/testDataIsolation';
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'os';
import path from 'path';
import fs from 'fs';
import * as THREE from 'three';
import WebSocket from 'ws';

// Ensure complete test data isolation so persistent data/*.json is never touched
const testDataDir = createIsolatedDataDir('beach-office-m1'); // fixture-seeded temp dir (M0 WS-6); never copies live data/
process.env.AGENT_DATA_DIR = testDataDir;
process.env.INTEGRATION_SECRET_KEY = process.env.INTEGRATION_SECRET_KEY || 'test-secret-key-m1-sandbox-32chars!';

import {
  CharacterManager,
  WorkforceStateMapper,
  InteractionRegistry,
  EmployeeVisualState
} from '../src/character';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { createServer } from '../src/server/server';
import { AgentProfile, Task, CompanyExecutiveState } from '../src/core/types';
import { SecretRedactor } from '../src/core/SecretRedactor';

test('Phase M.1: Live Workforce End-to-End Verification', async (t) => {
  const scene = new THREE.Scene();
  const charManager = CharacterManager.getInstance();
  charManager.setScene(scene);

  const engine = new OfficeEngine();
  const manager = engine.org.getManager()!;
  const leads = engine.org.getTeamLeads();

  assert.ok(manager, 'Office manager must exist');
  assert.ok(leads.length > 0, 'Team leads must exist');

  await t.test('1. Submit legitimate task to Ava -> real backend creates and assigns task', async () => {
    const liveState = engine.companyStateService.getLiveState();
    // Prompt includes keywords that trigger task creation delegation in MockProvider
    const prompt = 'Ava, please create an engineering task: Refactor API Gateway Authentication for Engineering & Automation with high priority';

    const interaction = await manager.interactWithBoss(prompt, liveState);
    assert.ok(interaction.speech, 'Ava must provide spoken response');
    assert.ok(interaction.action || interaction.assistantResponse?.delegation, 'Must generate task creation action or delegation');

    let createdTask: Task | undefined;
    if (interaction.action) {
      const res = await engine.executeManagerAction(interaction.action);
      assert.match(res, /Refactor API Gateway Authentication/, 'Action execution must reference task title');
      createdTask = engine.taskBoard.getAllTasks().find(tk => tk.title.includes('Refactor API Gateway Authentication'));
    }

    assert.ok(createdTask, 'Task must be registered in TaskBoard');
    assert.equal(createdTask.priority, 'high');
    assert.equal(createdTask.department, 'Engineering & Automation');
    assert.ok(createdTask.delegationPath.length > 0, 'Must have delegation path');
  });

  await t.test('2. Responsible employee displayed state matches persisted task state during execution and completion', async () => {
    const testTask = engine.taskBoard.createTask(
      'Verify Kernel Hardening Flags',
      'Audit sysctl network and kernel flags',
      'Security Operations',
      'high',
      'Boss'
    );

    const leadMarcus = engine.org.getAgent('lead-marcus')!;
    testTask.assignedLeadId = leadMarcus.profile.id;
    testTask.assignedWorkerId = leadMarcus.profile.id;
    engine.taskBoard.updateStatus(testTask.id, 'in_progress', 'Auditing sysctl configuration');

    // Check in-progress visual mapping
    const workingVisual = WorkforceStateMapper.computeVisualState({
      agent: leadMarcus.profile,
      activeTask: testTask,
      isMoving: false
    });

    assert.equal(workingVisual.animationState, 'typing');
    assert.equal(workingVisual.haloColor, 0x38bdf8);
    assert.match(workingVisual.statusBadge, /WORKING/);

    // Complete the task
    engine.taskBoard.updateStatus(testTask.id, 'completed', 'Audit deliverable signed off');
    testTask.executionStatus = 'completed';
    testTask.deliverable = '# Deliverable: Kernel Hardening\nSysctl flags conform to CIS benchmark.';

    const completedVisual = WorkforceStateMapper.computeVisualState({
      agent: leadMarcus.profile,
      activeTask: testTask,
      isMoving: false
    });

    assert.equal(completedVisual.animationState, 'idle');
    assert.equal(completedVisual.haloColor, 0x4ade80);
    assert.match(completedVisual.statusBadge, /COMPLETED/);
  });

  await t.test('3. Employee inspector retrieves correct task ID, status, and result metadata without secret leakage', async () => {
    const inspectedTask = engine.taskBoard.createTask(
      'Audit AWS Metadata Token Access',
      'Ensure IMDSv2 is strictly enforced on all worker nodes with key sk-ant-api03-secret123456789012345678901234',
      'Engineering & Automation',
      'medium',
      'User'
    );
    inspectedTask.assignedWorkerId = 'dev-devon';
    inspectedTask.deliverable = 'IMDSv2 enforced. Token hop limit set to 1. ApiKey: Bearer test_auth_token_987654321';

    const activeTask = WorkforceStateMapper.resolveActiveTaskForEmployee('dev-devon', [inspectedTask]);
    assert.ok(activeTask, 'Active task must be found for employee');
    assert.equal(activeTask.id, inspectedTask.id);

    // Sanitize inspector deliverable and descriptions
    const sanitizedDeliverable = SecretRedactor.redact(inspectedTask.deliverable);
    const sanitizedDescription = SecretRedactor.redact(inspectedTask.description);

    assert.doesNotMatch(sanitizedDeliverable, /Bearer test_auth_token_987654321/);
    assert.doesNotMatch(sanitizedDescription, /sk-ant-api03/);
    assert.match(sanitizedDeliverable, /\[REDACTED_TOKEN\]/);
    assert.match(sanitizedDescription, /\[REDACTED_ANTHROPIC_KEY\]/);
  });

  await t.test('4. Ask Ava for task status and verify answer against backend records', async () => {
    const knownTask = engine.taskBoard.createTask(
      'Verify Sandbox Isolation Level 3',
      'Verify container capabilities and seccomp profiles',
      'Engineering & Automation',
      'high',
      'Boss'
    );
    knownTask.assignedWorkerId = 'dev-devon';
    knownTask.executionStatus = 'completed';
    knownTask.deliverable = 'Seccomp profile verified. 44 syscalls blocked.';
    engine.taskBoard.updateStatus(knownTask.id, 'completed', 'Execution finished and verified');

    const liveState = engine.companyStateService.getLiveState();
    const query = `What happened to ${knownTask.id}?`;

    const interaction = await manager.interactWithBoss(query, liveState);
    assert.ok(interaction.speech, 'Ava must reply to task status query');
    assert.match(interaction.speech, new RegExp(knownTask.id), 'Ava must reference task ID');
    assert.match(interaction.speech.toLowerCase(), /completed/, 'Ava must report completed status accurately');
  });

  await t.test('5. Blocked or failed task never appears as completed', async () => {
    const blockedTask = engine.taskBoard.createTask(
      'Blocked Database Migration Task',
      'Requires Boss approval for production schema alter',
      'Engineering & Automation',
      'urgent',
      'Boss'
    );
    blockedTask.assignedWorkerId = 'dev-devon';
    blockedTask.blockReason = 'Requires executive budget sign-off';
    engine.taskBoard.updateStatus(blockedTask.id, 'blocked', 'Requires executive budget sign-off');

    const devProfile = engine.org.getAgent('dev-devon')!.profile;
    const visual = WorkforceStateMapper.computeVisualState({
      agent: devProfile,
      activeTask: blockedTask,
      isMoving: false
    });

    assert.equal(visual.animationState, 'waiting');
    assert.equal(visual.haloColor, 0xef4444);
    assert.match(visual.statusBadge, /BLOCKED/);
    assert.doesNotMatch(visual.statusBadge, /COMPLETED/);

    const liveState = engine.companyStateService.getLiveState();
    const blockerQuery = 'Which tasks are blocked?';
    const interaction = await manager.interactWithBoss(blockerQuery, liveState);

    assert.ok(interaction.speech, 'Ava must answer blocker query');
    assert.match(interaction.speech, /Blocked Database Migration Task/, 'Must report the blocked task');
    assert.doesNotMatch(interaction.speech.toLowerCase(), /zero tasks are currently blocked/, 'Must not claim zero blockers');
  });

  await t.test('6. Truthful 404 for unknown task query', async () => {
    const liveState = engine.companyStateService.getLiveState();
    const unknownQuery = 'What happened to task-nonexistent-404-id?';

    const interaction = await manager.interactWithBoss(unknownQuery, liveState);
    assert.ok(interaction.speech, 'Ava must provide answer');
    assert.match(interaction.speech, /task-nonexistent-404-id/, 'Must reference requested task ID');
    assert.match(interaction.speech.toLowerCase(), /found no registered initiative|invalid|not found/i, 'Must report task not found');
  });

  await t.test('7. Real-time WebSocket connection, event broadcast, disconnect, and state resync', async () => {
    const { server, wsManager, sessionToken } = createServer(engine);
    await new Promise<void>((resolve) => server.listen(0, () => resolve()));
    const port = (server.address() as any).port;
    const wsUrl = `ws://127.0.0.1:${port}/ws?token=${encodeURIComponent(sessionToken)}`;
    const httpUrl = `http://127.0.0.1:${port}`;

    try {
      // Connect WS
      let ws = new WebSocket(wsUrl);
      await new Promise<void>((resolve, reject) => {
        ws.on('open', () => resolve());
        ws.on('error', reject);
      });

      const events: any[] = [];
      ws.on('message', (raw) => {
        try {
          events.push(JSON.parse(raw.toString()));
        } catch {}
      });

      // Emit office event on engine bus
      engine.bus.emit('office_event', {
        id: 'evt-test-1',
        type: 'task:assigned',
        timestamp: new Date().toISOString(),
        agentId: 'mgr-ava',
        taskId: 'task-test-ws',
        message: 'Task assigned for test'
      });

      await new Promise((r) => setTimeout(r, 200));
      assert.ok(events.length > 0, 'Must receive WebSocket broadcast events');
      assert.ok(events.some(e => e.type === 'office_event' || e.data?.type === 'task:assigned'));

      // Disconnect WS
      ws.close();
      await new Promise((r) => setTimeout(r, 100));

      // Reconnect WS
      ws = new WebSocket(wsUrl);
      await new Promise<void>((resolve, reject) => {
        ws.on('open', () => resolve());
        ws.on('error', reject);
      });

      // Verify refreshed state replaces stale state via HTTP
      const stateRes = await fetch(`${httpUrl}/api/company/state`);
      assert.equal(stateRes.status, 200);
      const stateData = await stateRes.json();
      assert.equal(stateData.success, true);
      assert.ok(stateData.state.metrics.totalAgents > 0);

      ws.close();
      await new Promise((r) => setTimeout(r, 50));
    } finally {
      // Cleanly terminate WebSocket server clients and HTTP sockets
      wsManager.wss.clients.forEach(c => c.terminate());
      wsManager.wss.close();
      (server as any).closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  await t.test('8. First-person interaction registry and camera mode safety', async () => {
    const registry = InteractionRegistry.getInstance();
    registry.clear();

    const targetPos = new THREE.Vector3(10, 0, 10);
    registry.register({
      id: 'desk-devon',
      type: 'desk',
      label: 'Devon Vance Workstation',
      position: targetPos,
      interactionRadius: 3.5,
      requiresDirectLook: true,
      onInteract: () => {}
    });

    // Player approaching desk looking at it
    const playerPos = new THREE.Vector3(10, 0, 8);
    const playerLookDir = new THREE.Vector3(0, 0, 1); // Looking along +Z towards target
    const target = registry.findBestInteractable(playerPos, playerLookDir);

    assert.ok(target, 'Desk interactable must be found when looking directly at it');
    assert.equal(target.id, 'desk-devon');

    // Player facing away
    const lookAwayDir = new THREE.Vector3(0, 0, -1);
    const targetAway = registry.findBestInteractable(playerPos, lookAwayDir);
    assert.equal(targetAway, null, 'Desk interactable must be gated by view direction');

    registry.clear();
  });

  charManager.clear();

  // Clean up temporary isolated directory
  try {
    fs.rmSync(testDataDir, { recursive: true, force: true });
  } catch {}
});
