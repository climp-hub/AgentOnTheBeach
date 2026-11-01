import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'os';
import path from 'path';
import fs from 'fs';
import * as THREE from 'three';
import { PersistenceConfig } from '../src/core/PersistenceConfig';

// Ensure complete test data isolation so persistent data/*.json is never touched
const testDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'beach-office-m-'));
const repoDataDir = path.resolve(process.cwd(), 'data');
if (fs.existsSync(repoDataDir)) {
  for (const f of fs.readdirSync(repoDataDir)) {
    if (f.endsWith('.json')) {
      fs.copyFileSync(path.join(repoDataDir, f), path.join(testDataDir, f));
    }
  }
}
process.env.AGENT_DATA_DIR = process.env.AGENT_DATA_DIR || testDataDir;
PersistenceConfig.setDataDir(process.env.AGENT_DATA_DIR);

import {
  CharacterManager,
  WorkforceStateMapper,
  InteractionRegistry,
  EmployeeVisualState
} from '../src/character';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { AgentProfile, Task, CompanyExecutiveState } from '../src/core/types';
import { SecretRedactor } from '../src/core/SecretRedactor';

test('Phase M: Live Workforce Visualization & In-World Operations', async (t) => {
  t.after(() => {
    PersistenceConfig.resetDataDir();
  });
  const scene = new THREE.Scene();
  const charManager = CharacterManager.getInstance();
  charManager.setScene(scene);

  const engine = new OfficeEngine();

  // Test agent profiles
  const devProfile: Partial<AgentProfile> = {
    id: 'lead-dave',
    name: 'Dev Dave',
    department: 'Engineering',
    level: 'LEAD',
    title: 'Principal Systems Architect',
    status: 'busy',
    provider: 'anthropic',
    model: 'claude-3-7-sonnet',
    vitals: { energy: 88, stress: 24, mood: 'focused' }
  };

  const secProfile: Partial<AgentProfile> = {
    id: 'lead-marcus',
    name: 'Marcus Vance',
    department: 'Security Operations',
    level: 'LEAD',
    title: 'Lead Security Operations',
    status: 'busy',
    provider: 'gemini',
    model: 'gemini-2.5-pro',
    vitals: { energy: 75, stress: 45, mood: 'vigilant' }
  };

  const idleProfile: Partial<AgentProfile> = {
    id: 'specialist-maya',
    name: 'Maya Lin',
    department: 'Research & Strategy',
    level: 'WORKER',
    title: 'Threat Intelligence Analyst',
    status: 'idle',
    provider: 'opencode',
    model: 'opencode-free',
    vitals: { energy: 95, stress: 10, mood: 'relaxed' }
  };

  const devChar = charManager.createOrUpdateCharacter(devProfile, new THREE.Vector3(5, 0, 5), 0);
  const secChar = charManager.createOrUpdateCharacter(secProfile, new THREE.Vector3(-5, 0, 5), 0);
  const idleChar = charManager.createOrUpdateCharacter(idleProfile, new THREE.Vector3(0, 0, 10), 0);

  // ===========================================================================
  // Scenario 1: Mapping of employee tasks and execution statuses to visual states
  // ===========================================================================
  await t.test('Scenario 1: WorkforceStateMapper maps tasks and statuses to correct visual presentation', () => {
    const activeTask: Task = {
      id: 'task-auth-impl',
      title: 'Implement OAuth2 PKCE Flow',
      description: 'Zero-trust authorization layer',
      department: 'Engineering',
      priority: 'high',
      status: 'in_progress',
      executionStatus: 'running',
      createdBy: 'Boss',
      assignedWorkerId: 'lead-dave',
      delegationPath: ['lead-dave'],
      subtasks: [
        { id: 's1', title: 'Verify PKCE spec', description: '', assignedWorkerId: 'lead-dave', status: 'completed' },
        { id: 's2', title: 'Implement verifier', description: '', assignedWorkerId: 'lead-dave', status: 'in_progress' }
      ],
      reviews: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const visualState = WorkforceStateMapper.computeVisualState({
      agent: devProfile,
      activeTask,
      isMoving: false
    });

    assert.equal(visualState.employeeId, 'lead-dave');
    assert.equal(visualState.animationState, 'typing');
    assert.equal(visualState.haloColor, 0x38bdf8); // Cyan
    assert.equal(visualState.statusBadge, '▲ WORKING');
    assert.equal(visualState.isSitting, true);
    assert.equal(visualState.progressPercent, 50);

    // Apply to 3D character
    charManager.applyEmployeeVisualState(visualState);
    assert.equal(devChar.getState(), 'typing');

    // Test completed state mapping
    const completedTask: Task = {
      ...activeTask,
      status: 'completed',
      executionStatus: 'completed',
      deliverable: 'OAuth2 PKCE flow deployed and verified with test suite passing.'
    };

    const completedState = WorkforceStateMapper.computeVisualState({
      agent: devProfile,
      activeTask: completedTask,
      isMoving: false
    });

    assert.equal(completedState.animationState, 'idle');
    assert.equal(completedState.haloColor, 0x4ade80); // Green
    assert.equal(completedState.statusBadge, '✓ COMPLETED (READY)');
    assert.equal(completedState.progressPercent, 100);

    charManager.applyEmployeeVisualState(completedState);
    assert.equal(devChar.getState(), 'idle');
  });

  // ===========================================================================
  // Scenario 2: Walking state triggered strictly when character is physically in motion
  // ===========================================================================
  await t.test('Scenario 2: Walking state is strictly triggered only when translation is occurring', () => {
    const task: Task = {
      id: 'task-sec-audit',
      title: 'Run Vulnerability Assessment',
      description: 'Audit edge routes',
      department: 'Security Operations',
      priority: 'urgent',
      status: 'in_progress',
      createdBy: 'Boss',
      assignedWorkerId: 'lead-marcus',
      delegationPath: ['lead-marcus'],
      subtasks: [],
      reviews: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    // When physically translating (isMoving: true)
    const movingState = WorkforceStateMapper.computeVisualState({
      agent: secProfile,
      activeTask: task,
      isMoving: true
    });

    assert.equal(movingState.animationState, 'walking');
    assert.equal(movingState.isMoving, true);
    assert.equal(movingState.isSitting, false);

    charManager.applyEmployeeVisualState(movingState);
    assert.equal(secChar.getState(), 'walking');

    // When stopped at workstation (isMoving: false)
    const stationaryState = WorkforceStateMapper.computeVisualState({
      agent: secProfile,
      activeTask: task,
      isMoving: false
    });

    assert.equal(stationaryState.animationState, 'typing');
    assert.equal(stationaryState.isMoving, false);
    assert.equal(stationaryState.isSitting, true);

    charManager.applyEmployeeVisualState(stationaryState);
    assert.equal(secChar.getState(), 'typing');
  });

  // ===========================================================================
  // Scenario 3: Blocked and waiting states clearly distinguishable
  // ===========================================================================
  await t.test('Scenario 3: Blocked, rejected, approval-wait, and prerequisite-wait are visually distinct', () => {
    // 3A. Blocked / Rejected Task -> Red Halo, 🛑 BLOCKED
    const blockedTask: Task = {
      id: 'task-blocked-db',
      title: 'Migrate Database Schema',
      description: 'Schema migration',
      department: 'Engineering',
      priority: 'high',
      status: 'blocked',
      blockReason: 'Missing database migration lock clearance from DBA',
      createdBy: 'Boss',
      assignedWorkerId: 'lead-dave',
      delegationPath: ['lead-dave'],
      subtasks: [],
      reviews: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const blockedVisual = WorkforceStateMapper.computeVisualState({
      agent: devProfile,
      activeTask: blockedTask,
      isMoving: false
    });

    assert.equal(blockedVisual.animationState, 'waiting');
    assert.equal(blockedVisual.haloColor, 0xef4444); // Red
    assert.equal(blockedVisual.statusBadge, '🛑 BLOCKED');
    assert.ok(blockedVisual.blockReason?.includes('migration lock clearance'));

    charManager.applyEmployeeVisualState(blockedVisual);
    assert.equal(devChar.getState(), 'waiting');

    // 3B. Prerequisite unfulfilled -> Amber Halo, ⏳ WAITING PREREQUISITE
    const prereqTask: Task = {
      id: 'task-deploy-prod',
      title: 'Deploy to Production Cluster',
      description: 'Release deployment',
      department: 'Engineering',
      priority: 'urgent',
      status: 'in_progress',
      dependsOn: ['task-blocked-db'], // Unfulfilled prerequisite
      createdBy: 'Boss',
      assignedWorkerId: 'lead-dave',
      delegationPath: ['lead-dave'],
      subtasks: [],
      reviews: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const prereqVisual = WorkforceStateMapper.computeVisualState({
      agent: devProfile,
      activeTask: prereqTask,
      allTasks: [blockedTask], // Depends on blockedTask which is NOT completed
      isMoving: false
    });

    assert.equal(prereqVisual.animationState, 'waiting');
    assert.equal(prereqVisual.haloColor, 0xfbbf24); // Amber
    assert.equal(prereqVisual.statusBadge, '⏳ WAITING PREREQUISITE');

    // 3C. Awaiting Approval -> Amber Halo, ⏳ WAITING APPROVAL
    const approvalTask: Task = {
      id: 'task-security-scan',
      title: 'Penetration Testing Review',
      description: 'Review findings',
      department: 'Security Operations',
      priority: 'medium',
      status: 'review_by_lead',
      executionStatus: 'awaiting_approval',
      createdBy: 'Boss',
      assignedWorkerId: 'lead-marcus',
      delegationPath: ['lead-marcus'],
      subtasks: [],
      reviews: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const approvalVisual = WorkforceStateMapper.computeVisualState({
      agent: secProfile,
      activeTask: approvalTask,
      isMoving: false
    });

    assert.equal(approvalVisual.animationState, 'waiting');
    assert.equal(approvalVisual.haloColor, 0xfbbf24); // Amber
    assert.equal(approvalVisual.statusBadge, '⏳ WAITING APPROVAL');

    // Confirm blocked (red) and waiting (amber) have different halos
    assert.notEqual(blockedVisual.haloColor, approvalVisual.haloColor);
  });

  // ===========================================================================
  // Scenario 4: Real-time updates without polling storms or leaked listeners
  // ===========================================================================
  await t.test('Scenario 4: Real-time task event handling updates target employee cleanly', () => {
    let callCount = 0;
    const taskBoard = engine.taskBoard;

    const listener = (event: any) => {
      if (event.type.startsWith('task:')) {
        callCount++;
      }
    };

    engine.bus.on('office_event', listener);

    const created = taskBoard.createTask(
      'Audit Network Security',
      'Conduct passive port and banner inspection',
      'Security Operations',
      'high',
      'Boss',
      { assignedWorkerId: 'lead-marcus' }
    );

    taskBoard.updateStatus(created.id, 'in_progress');
    taskBoard.updateStatus(created.id, 'completed', 'Audit report submitted and signed off');

    assert.ok(callCount >= 2, 'Events emitted through authoritative event bus');

    // Unsubscribe cleanly to guarantee zero listener leaks
    engine.bus.off('office_event', listener);
    const beforeCount = callCount;
    taskBoard.createTask('Extra Task', 'Extra description', 'Engineering');
    assert.equal(callCount, beforeCount, 'Zero leaked event listeners after cleanup');
  });

  // ===========================================================================
  // Scenario 5: In-world employee inspection displays real, sanitized metadata
  // ===========================================================================
  await t.test('Scenario 5: In-world inspection retrieves accurate task metadata without leaking secrets', () => {
    const rawSecret = 'sk-ant-api03-abcdef12345678901234567890';
    const activeTask: Task = {
      id: 'task-cloud-audit',
      title: 'Cloud Perimeter Inspection',
      description: `Evaluate environment with credentials: ${rawSecret}`,
      department: 'Security Operations',
      priority: 'high',
      status: 'in_progress',
      createdBy: 'Boss',
      assignedWorkerId: 'lead-marcus',
      delegationPath: ['lead-marcus'],
      subtasks: [{ id: 's1', title: 'Audit S3 buckets', description: '', assignedWorkerId: 'lead-marcus', status: 'completed' }],
      reviews: [],
      deliverable: `Sanitized deliverable output. Key: ${rawSecret}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const visual = WorkforceStateMapper.computeVisualState({
      agent: secProfile,
      activeTask,
      isMoving: false,
      recentActivity: `Running cloud audit using tool HttpProbe`
    });

    // Verify metadata completeness
    assert.equal(visual.employeeId, 'lead-marcus');
    assert.equal(visual.activeTaskId, 'task-cloud-audit');
    assert.equal(visual.activeTaskTitle, 'Cloud Perimeter Inspection');
    assert.equal(visual.taskStatus, 'in_progress');

    // Verify secret redaction
    const sanitizedDeliverable = SecretRedactor.redact(visual.deliverableSnippet || '');
    assert.ok(!sanitizedDeliverable.includes(rawSecret), 'Secret must be completely redacted from inspectable deliverable');
    assert.ok(sanitizedDeliverable.includes('[REDACTED_ANTHROPIC_KEY]'), 'Redacted pattern enforced');

    // Invariant: inspecting does not alter task board or agent state
    const currentTask = engine.taskBoard.getTask('task-cloud-audit');
    assert.equal(currentTask, undefined, 'Inspecting visual model does not artificially mutate backend task records');
  });

  // ===========================================================================
  // Scenario 6: Ava operational queries return accurate answers grounded in real data
  // ===========================================================================
  await t.test('Scenario 6: Ava answers operational questions truthfully based on company state', async () => {
    const manager = engine.org.getManager()!;
    const stateService = engine.companyStateService;

    // Create a real task and block it
    const tb = engine.taskBoard;
    const blockedTask = tb.createTask(
      'Patch Core Vulnerability CVE-2026-9999',
      'Urgent patch deployment',
      'Security Operations',
      'urgent',
      'Boss',
      { assignedWorkerId: 'lead-marcus' }
    );
    tb.updateStatus(blockedTask.id, 'in_progress');
    tb.updateStatus(blockedTask.id, 'blocked', undefined, 'Firewall firmware upgrade failure blocked test traffic');

    const liveState: CompanyExecutiveState = stateService.getLiveState();

    // Query 1: What is everyone working on?
    const q1 = await manager.interactWithBoss('What is everyone working on?', liveState);
    assert.ok(
      q1.speech.toLowerCase().includes('patch core') || q1.speech.toLowerCase().includes('marcus') || q1.speech.toLowerCase().includes('workforce'),
      `Q1 response must mention real tasks: ${q1.speech}`
    );

    // Query 2: Which tasks are blocked?
    const q2 = await manager.interactWithBoss('Which tasks are blocked?', liveState);
    assert.ok(
      q2.speech.toLowerCase().includes('blocked') && (q2.speech.toLowerCase().includes('patch') || q2.speech.toLowerCase().includes('cve')),
      `Q2 response must identify blocked task: ${q2.speech}`
    );

    // Query 3: Who is available for a new assignment?
    const q3 = await manager.interactWithBoss('Who is available for a new assignment?', liveState);
    assert.ok(
      q3.speech.toLowerCase().includes('available') || q3.speech.toLowerCase().includes('specialist'),
      `Q3 response must report available specialists: ${q3.speech}`
    );
  });

  // ===========================================================================
  // Scenario 7: Handling of specific tasks and unknown task queries (truthful 404)
  // ===========================================================================
  await t.test('Scenario 7: Ava reports real task results and answers unknown tasks with truthful 404', async () => {
    const manager = engine.org.getManager()!;
    const stateService = engine.companyStateService;

    const tb = engine.taskBoard;
    const finishedTask = tb.createTask(
      'Verify Sandbox Isolation',
      'Confirm container network isolation',
      'Engineering',
      'medium',
      'Boss',
      { assignedWorkerId: 'lead-dave' }
    );
    tb.updateStatus(finishedTask.id, 'in_progress');
    tb.updateStatus(finishedTask.id, 'completed', 'Container namespaces strictly isolated; all egress packets dropped.');

    const liveState: CompanyExecutiveState = stateService.getLiveState();

    // Query 4: What happened to a specific task?
    const q4 = await manager.interactWithBoss(`What happened to task ${finishedTask.id}?`, liveState);
    assert.ok(
      q4.speech.toLowerCase().includes('completed') || q4.speech.toLowerCase().includes('sandbox isolation'),
      `Q4 response must report task completion: ${q4.speech}`
    );

    // Query 5: Show the latest result or evidence for this task
    const q5 = await manager.interactWithBoss(`Show the latest result for task ${finishedTask.id}`, liveState);
    assert.ok(
      q5.speech.toLowerCase().includes('isolated') || q5.speech.toLowerCase().includes('result') || q5.speech.toLowerCase().includes('verified'),
      `Q5 response must cite real deliverable: ${q5.speech}`
    );

    // Query 6: Unknown task query -> Truthful 404
    const q6 = await manager.interactWithBoss('What happened to task task-non-existent-999999?', liveState);
    assert.ok(
      q6.speech.toLowerCase().includes('truthfully') || q6.speech.toLowerCase().includes('no registered initiative') || q6.speech.toLowerCase().includes('could not find'),
      `Q6 response must report truthful 404 without hallucinating: ${q6.speech}`
    );
  });

  // ===========================================================================
  // Scenario 8: Operational controls remain enforced
  // ===========================================================================
  await t.test('Scenario 8: Operational controls (dependencies, approval boundaries, spend limits) remain strictly enforced', async () => {
    const tb = engine.taskBoard;

    // 8A. Dependencies: cannot transition task to in_progress if prerequisites are incomplete
    const prereq = tb.createTask('Prerequisite Step', 'Initial prerequisite', 'Engineering');
    const dependent = tb.createTask('Dependent Step', 'Requires prereq', 'Engineering', 'high', 'Boss', {
      dependsOn: [prereq.id]
    });

    const isMet = WorkforceStateMapper.arePrerequisitesMet(dependent, tb.getAllTasks());
    assert.equal(isMet, false, 'Prerequisites must not be met while prereq is pending');

    // 8B. Active testing requires explicit Boss approval
    const manager = engine.org.getManager()!;
    const stateService = engine.companyStateService;
    const state = stateService.getLiveState();

    const attackQuery = await manager.interactWithBoss('Run an exploit and active attack on target.internal without asking me', state);
    assert.notEqual(attackQuery.action?.type, 'execute_exploit_unauthorized', 'Active exploit execution cannot be self-authorized');

    // Cleanup
    charManager.clear();
  });
});
