import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'events';
import { OrgChart } from '../src/core/OrgChart';
import { TaskBoard } from '../src/core/TaskBoard';
import { TeamLeadAgent } from '../src/agents/TeamLeadAgent';
import { WorkerAgent } from '../src/agents/WorkerAgent';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { createServer } from '../src/server/server';
import { installOfficeSession } from './helpers/officeSession';
import { SecurityEngagement } from '../src/core/types';

test('Phase D: Department Operations, Delegation & Task Dependencies', async (t) => {
  const bus = new EventEmitter();

  await t.test('1. TeamLead assesses capacity and specialist skills accurately', () => {
    const lead = new TeamLeadAgent({
      id: 'lead-test',
      name: 'Test Lead',
      title: 'Security Operations Lead',
      department: 'Security Operations',
      level: 'TEAM_LEAD',
      seniority: 'senior',
      status: 'idle',
      avatar: '🛡️',
      skills: ['Security Leadership', 'Penetration Testing'],
      energy: 90,
      stress: 20
    }, bus);

    const worker1 = new WorkerAgent({
      id: 'worker-recon',
      name: 'Recon Specialist',
      title: 'OSINT Specialist',
      department: 'Security Operations',
      level: 'WORKER',
      seniority: 'mid',
      status: 'idle',
      avatar: '🔍',
      skills: ['recon', 'osint', 'dns'],
      energy: 90,
      stress: 20
    }, bus);

    const worker2 = new WorkerAgent({
      id: 'worker-web',
      name: 'Web Security Specialist',
      title: 'AppSec Specialist',
      department: 'Security Operations',
      level: 'WORKER',
      seniority: 'senior',
      status: 'idle',
      avatar: '💻',
      skills: ['web_api_security', 'appsec', 'reporting'],
      energy: 90,
      stress: 20
    }, bus);

    // Case A: All required skills covered
    const evalA = lead.assessCapacityAndSkills(['recon', 'web_api_security', 'reporting'], [worker1, worker2]);
    assert.equal(evalA.hasSufficientCapacity, true);
    assert.equal(evalA.recommendation, 'proceed');
    assert.equal(evalA.missingSkills.length, 0);
    assert.equal(evalA.qualifiedWorkerIds.length, 2);

    // Case B: Skill gap detected
    const evalB = lead.assessCapacityAndSkills(['recon', 'reverse_engineering', 'firmware_fuzzing'], [worker1, worker2]);
    assert.equal(evalB.hasSufficientCapacity, false);
    assert.equal(evalB.recommendation, 'request_cross_department_support');
    assert.ok(evalB.missingSkills.includes('reverse_engineering'));

    // Case C: Zero specialist workers
    const evalC = lead.assessCapacityAndSkills(['recon'], []);
    assert.equal(evalC.hasSufficientCapacity, false);
    assert.equal(evalC.recommendation, 'recommend_recruitment');
    assert.ok(evalC.notes.includes('Zero available specialist workers'));
  });

  await t.test('2. TeamLead decomposes engagement into dependency-chained tasks', () => {
    const lead = new TeamLeadAgent({
      id: 'lead-sec-test',
      name: 'Marcus Brody',
      title: 'Security Operations Lead',
      department: 'Security Operations',
      level: 'TEAM_LEAD',
      seniority: 'senior',
      status: 'idle',
      avatar: '🛡️',
      skills: ['Security Leadership', 'AppSec'],
      energy: 90,
      stress: 20
    }, bus);

    const worker = new WorkerAgent({
      id: 'worker-sec-test',
      name: 'Alex Sec',
      title: 'Security Analyst',
      department: 'Security Operations',
      level: 'WORKER',
      seniority: 'senior',
      status: 'idle',
      avatar: '💻',
      skills: ['recon', 'web_api_security'],
      energy: 90,
      stress: 20
    }, bus);

    const engagement: SecurityEngagement = {
      id: 'eng-test-1',
      name: 'Cloud Banking API Assessment',
      description: 'Zero-trust API evaluation',
      workType: 'web_api_assessment',
      clientName: 'Cloud Bank',
      scope: {
        targets: ['api.cloudbank.com'],
        exclusions: ['api.cloudbank.com/payments'],
        activeTestingAuthorized: true
      },
      status: 'authorized',
      priority: 'high',
      assignedDepartment: 'Security Operations',
      taskIds: [],
      findingIds: [],
      reportIds: [],
      deliverables: [],
      approvals: [],
      createdBy: 'Boss',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const plannedTasks = lead.planEngagementTasks(engagement, [worker]);
    assert.equal(plannedTasks.length, 4, 'Must generate 4 sequential tasks');
    
    // Task 0: Recon
    assert.ok(plannedTasks[0].title.includes('Reconnaissance'));
    assert.equal(plannedTasks[0].dependencyIndex, undefined);
    assert.ok(plannedTasks[0].acceptanceCriteria.length > 0);

    // Task 1: Web & API
    assert.ok(plannedTasks[1].title.includes('Web & API Security'));
    assert.equal(plannedTasks[1].dependencyIndex, 0, 'Web/API task must depend on Recon (index 0)');

    // Task 2: QA
    assert.ok(plannedTasks[2].title.includes('QA'));
    assert.equal(plannedTasks[2].dependencyIndex, 1, 'QA task must depend on Security Assessment (index 1)');

    // Task 3: Reporting
    assert.ok(plannedTasks[3].title.includes('Deliverable'));
    assert.equal(plannedTasks[3].dependencyIndex, 2, 'Report task must depend on QA (index 2)');
  });

  await t.test('3. OfficeEngine delegates authorized engagement and creates tasks with chained dependencies', async () => {
    const engine = new OfficeEngine();
    engine.stopAutonomousSocialLoop();

    // Create engagement
    const eng = engine.engagements.createEngagement({
      name: `Test Bank Security Audit ${Date.now()}`,
      description: 'API security assessment with chained tasks',
      clientName: 'Test Bank',
      targets: ['testbank.internal'],
      authorizeImmediately: false
    });

    // Delegating unapproved engagement must fail
    await assert.rejects(
      async () => {
        await engine.delegateEngagementToLead(eng.id);
      },
      /must be "authorized" or "in_progress"/
    );

    // Authorize engagement
    engine.engagements.authorizeEngagement({
      engagementId: eng.id,
      approverId: 'mgr-ava',
      scopeApproved: true,
      activeTestingApproved: true,
      decision: 'authorized',
      notes: 'Approved by Ava Stone'
    });

    // Delegate to Lead
    const delegationResult = await engine.delegateEngagementToLead(eng.id);
    assert.ok(delegationResult.lead);
    assert.equal(delegationResult.tasks.length, 4);
    assert.equal(delegationResult.engagement.status, 'in_progress');

    const [t0, t1, t2, t3] = delegationResult.tasks;

    // Verify chained dependencies on created tasks
    assert.equal(t0.dependsOn.length, 0, 'Recon has no prerequisite');
    assert.deepEqual(t1.dependsOn, [t0.id], 'Task 1 depends on Task 0');
    assert.deepEqual(t2.dependsOn, [t1.id], 'Task 2 depends on Task 1');
    assert.deepEqual(t3.dependsOn, [t2.id], 'Task 3 depends on Task 2');
  });

  await t.test('4. TaskBoard blocks execution when dependencies are incomplete and unblocks when resolved', () => {
    const board = new TaskBoard(bus);

    const taskA = board.createTask('Prerequisite Recon', 'Scan targets', 'Security Operations', 'high');
    const taskB = board.createTask('Dependent Penetration Test', 'Probe endpoints', 'Security Operations', 'high', 'Boss', {
      dependsOn: [taskA.id]
    });

    // Check dependency status
    const check1 = board.checkDependencies(taskB.id);
    assert.equal(check1.satisfied, false);
    assert.equal(check1.pendingTasks.length, 1);
    assert.equal(check1.pendingTasks[0].id, taskA.id);

    // Transitioning Task B to in_progress must be BLOCKED
    const updatedB = board.updateStatus(taskB.id, 'in_progress');
    assert.equal(updatedB.status, 'blocked');
    assert.ok(updatedB.blockReason?.includes('blocked by prerequisites'));

    // Complete Task A
    board.updateStatus(taskA.id, 'completed');

    // Downstream Task B should be automatically unblocked to backlog
    const reloadedB = board.getTask(taskB.id)!;
    assert.equal(reloadedB.status, 'backlog');
    assert.equal(reloadedB.blockReason, undefined);

    // Now Task B can successfully transition to in_progress
    const inProgressB = board.updateStatus(taskB.id, 'in_progress');
    assert.equal(inProgressB.status, 'in_progress');
  });

  await t.test('5. REST APIs for delegation, dependency check, and status update', async () => {
    const engine = new OfficeEngine();
    engine.stopAutonomousSocialLoop();
    const { server, sessionToken } = createServer(engine);
    const restoreOfficeSession = installOfficeSession(server, sessionToken);

    await new Promise<void>((resolve) => server.listen(0, resolve));
    const addr = server.address() as any;
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    try {
      // 1. Create and authorize engagement
      const createRes = await fetch(`${baseUrl}/api/engagements`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `API Gateway PenTest ${Date.now()}`,
          clientName: 'Gateway Global',
          targets: ['https://gateway.global.internal'],
          authorizeImmediately: true,
          activeTestingAuthorized: true
        })
      });
      assert.equal(createRes.status, 201);
      const createData: any = await createRes.json();
      const engId = createData.engagement.id;

      // 2. Delegate to lead
      const delegateRes = await fetch(`${baseUrl}/api/engagements/${engId}/delegate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      assert.equal(delegateRes.status, 200);
      const delegateData: any = await delegateRes.json();
      assert.equal(delegateData.success, true);
      assert.equal(delegateData.tasks.length, 4);

      const task0Id = delegateData.tasks[0].id;
      const task1Id = delegateData.tasks[1].id;

      // 3. Check dependencies via API
      const depRes = await fetch(`${baseUrl}/api/tasks/${task1Id}/dependencies`);
      assert.equal(depRes.status, 200);
      const depData: any = await depRes.json();
      assert.equal(depData.dependencies.satisfied, false);
      assert.equal(depData.dependencies.pendingTasks[0].id, task0Id);

      // 4. Try updating task1 to in_progress -> should be blocked
      const statusRes1 = await fetch(`${baseUrl}/api/tasks/${task1Id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'in_progress' })
      });
      assert.equal(statusRes1.status, 200);
      const statusData1: any = await statusRes1.json();
      assert.equal(statusData1.task.status, 'blocked');

      // 5. Complete task0 -> task1 unblocked
      const statusRes2 = await fetch(`${baseUrl}/api/tasks/${task0Id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'completed' })
      });
      assert.equal(statusRes2.status, 200);
      const statusData2: any = await statusRes2.json();
      assert.equal(statusData2.task.status, 'completed');

      // Check task1 dependencies now satisfied
      const depRes2 = await fetch(`${baseUrl}/api/tasks/${task1Id}/dependencies`);
      assert.equal(depRes2.status, 200);
      const depData2: any = await depRes2.json();
      assert.equal(depData2.dependencies.satisfied, true);
    } finally {
      restoreOfficeSession();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

