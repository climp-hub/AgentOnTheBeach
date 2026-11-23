import './helpers/testEnvironment'; // M0 WS-6: must stay first import
import { createIsolatedDataDir } from './helpers/testDataIsolation';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { EventEmitter } from 'events';
import { PersistenceConfig } from '../src/core/PersistenceConfig';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { OrgChart } from '../src/core/OrgChart';
import { TaskBoard } from '../src/core/TaskBoard';
import { WorkdayScheduler } from '../src/core/WorkdayScheduler';
import { AutonomousWorkplaceManager } from '../src/core/AutonomousWorkplaceManager';
import { WorkforceStateMapper } from '../src/character/WorkforceStateMapper';
import { BaseAgent } from '../src/agents/BaseAgent';
import { DEFAULT_OFFICE_AGENTS } from '../src/presets/defaultOffice';
import { OfficeEvent } from '../src/core/types';
import { createServer } from '../src/server/server';
import { readFrontendSource, frontendSourceExists } from './helpers/frontendSource';

const testDataDir = createIsolatedDataDir('beach-247-continuous');
process.env.AGENT_DATA_DIR = testDataDir;
PersistenceConfig.setDataDir(testDataDir);

test('Project SELF — 24/7 Continuous Operations & Serialized Transition Guardrails', async (t) => {
  let bus: EventEmitter;
  let org: OrgChart;
  let taskBoard: TaskBoard;
  let scheduler: WorkdayScheduler;
  let manager: AutonomousWorkplaceManager;

  t.beforeEach(() => {
    PersistenceConfig.setDataDir(testDataDir);
    bus = new EventEmitter();
    bus.setMaxListeners(100);
    org = new OrgChart(bus, DEFAULT_OFFICE_AGENTS);
    taskBoard = new TaskBoard(bus);
    (taskBoard as any).tasks.clear();
    scheduler = new WorkdayScheduler(bus, org, taskBoard);
    manager = new AutonomousWorkplaceManager(bus, org, taskBoard, scheduler);
  });

  t.afterEach(() => {
    manager.stop();
    scheduler.stop();
  });

  t.after(() => {
    PersistenceConfig.resetDataDir();
  });

  await t.test('1. Scheduler reports open 24/7 WORKDAY ACTIVE state across 00:00, 03:00, 12:00, and 23:59', () => {
    const probes: Array<[number, number]> = [
      [0, 0],
      [3, 0],
      [12, 0],
      [23, 59]
    ];

    for (const [hour, minute] of probes) {
      scheduler.setTime(hour, minute);
      const state = scheduler.getState();
      assert.notEqual(state.phase, 'NIGHT_REST', `Hour ${hour}:${minute} must never enter NIGHT_REST`);
      assert.equal(state.workStatus, 'WORKDAY ACTIVE', `Hour ${hour}:${minute} must remain WORKDAY ACTIVE`);
      assert.equal(state.isWorkHours, true, `Hour ${hour}:${minute} must keep isWorkHours=true`);
      assert.equal(state.isAfterHours, false, `Hour ${hour}:${minute} must keep isAfterHours=false`);
      assert.equal(scheduler.isWorkHours(), true);
      assert.equal(scheduler.isAfterHours(), false);
    }
  });

  await t.test('2. Scheduler cannot close office even when legacy setPhase("NIGHT_REST") is invoked', () => {
    scheduler.setPhase('NIGHT_REST');
    const state = scheduler.getState();
    assert.notEqual(state.phase, 'NIGHT_REST');
    assert.equal(state.phase, 'DEEP_FOCUS');
    assert.equal(state.isWorkHours, true);
    assert.equal(state.isAfterHours, false);
    assert.equal(state.workStatus, 'WORKDAY ACTIVE');
  });

  await t.test('3. Unassigned employees remain available at workstation without RESTING_NIGHT across 24 hours', () => {
    const chloe = org.getAgent('qa-chloe')!;
    const leo = org.getAgent('res-leo')!;
    const hours = [0, 3, 6, 12, 18, 22, 23];
    const chillStates = new Set(['AT_LOUNGE', 'AT_TIKI_BAR', 'PLAYING_VOLLEYBALL']);

    // Idle-chill on (default): unassigned staff hang out between jobs at any hour, never a night shutdown
    manager.setIdleChillPolicy({ enabled: true, afterSeconds: 0 });
    for (const h of hours) {
      scheduler.setTime(h, 15);
      scheduler.tick();
      for (const emp of [chloe, leo]) {
        const decision = manager.evaluateAgentDecision(emp, Date.now() + h * 5000);
        assert.notEqual(decision, 'RESTING_NIGHT', `Employee ${emp.profile.id} entered RESTING_NIGHT at ${h}:15`);
        assert.notEqual(emp.profile.routine?.destination, 'campfire', `Campfire rest triggered automatically at ${h}:15`);
        assert.ok(decision === 'IDLE' || chillStates.has(decision), `Unassigned ${emp.profile.id} is available (got ${decision}) at ${h}:15`);
      }
    }

    // Idle-chill off: they stand by at their workstations around the clock
    manager.setIdleChillPolicy({ enabled: false });
    const base = Date.now() + 60 * 60_000;
    manager.tick(base); // chill visits are no longer extended -> released
    for (const emp of [chloe, leo]) manager.evaluateAgentDecision(emp, base + 1_000); // walk back to the desk
    for (const h of hours) {
      scheduler.setTime(h, 15);
      scheduler.tick();
      for (const emp of [chloe, leo]) {
        const decision = manager.evaluateAgentDecision(emp, base + 2_000 + h * 5000);
        assert.notEqual(decision, 'RESTING_NIGHT', `Employee ${emp.profile.id} entered RESTING_NIGHT at ${h}:15`);
        assert.notEqual(emp.profile.routine?.currentActivity, 'resting_night', `Activity was resting_night at ${h}:15`);
        assert.notEqual(emp.profile.routine?.destination, 'campfire', `Campfire rest triggered automatically at ${h}:15`);
        assert.equal(decision, 'IDLE', `Unassigned employee ${emp.profile.id} stays IDLE/available at ${h}:15`);
        assert.equal(emp.profile.routine?.destination, 'workstation');
      }
    }
    manager.setIdleChillPolicy(AutonomousWorkplaceManager.defaultIdleChillPolicy());
  });

  await t.test('4. Active tasks always take priority over routines, breaks, and vitals across all hours', () => {
    const devon = org.getAgent('dev-devon')!;
    const task = taskBoard.createTask(
      'Continuous Perimeter & Telemetry Sync',
      'Active 24/7 execution invariant',
      'Engineering & Automation',
      'low',
      'mgr-ava',
      { assignedWorkerId: devon.profile.id }
    );
    taskBoard.updateStatus(task.id, 'in_progress');

    // Simulate extreme fatigue while holding an active task
    devon.profile.vitals!.energy = 5;
    devon.profile.vitals!.stress = 99;
    devon.tickVitals(30, 'DEEP_FOCUS');

    // Attempt forbidden chilling downgrade while actively working
    devon.setStatus('busy');
    devon.setStatus('chilling');
    assert.equal(devon.profile.status, 'busy', 'Active busy employee must not be downgraded into chilling');

    for (const hour of [0, 3, 13, 18, 23]) {
      scheduler.setTime(hour, 10);
      scheduler.tick();
      const decision = manager.evaluateAgentDecision(devon, Date.now() + hour * 2000);
      assert.equal(decision, 'WORKING', `Hour ${hour}:10 interrupted active task!`);
      assert.equal(devon.profile.status, 'busy');
      assert.equal(devon.profile.routine?.destination, 'workstation');
      assert.equal(devon.profile.routine?.currentActivity, 'working_at_desk');
    }

    taskBoard.updateStatus(task.id, 'completed', 'Completed cleanly');
  });

  await t.test('5. Marcus Brody active-task vs routine race prevention: zero chilling/campfire/desk oscillation', async () => {
    const marcus = org.getAgent('lead-marcus')!;
    assert.ok(marcus, 'Marcus Brody must exist in org');

    const task = taskBoard.createTask(
      'Zero-Trust Continuous QA Pipeline Verification',
      'Verify serialized transition guard on Team Lead',
      'Quality & Testing',
      'high',
      'mgr-ava',
      { assignedLeadId: marcus.profile.id }
    );
    taskBoard.updateStatus(task.id, 'review_by_lead');

    const transitions: string[] = [];
    const listener = (ev: OfficeEvent) => {
      if (ev.agentId === marcus.profile.id && (ev.type === 'agent:status_changed' || ev.type === 'agent:activity_changed')) {
        transitions.push(ev.message);
      }
    };
    bus.on('office_event', listener);

    try {
      // Establish initial working/reviewing state at 23:30
      scheduler.setTime(23, 30);
      const initial = manager.evaluateAgentDecision(marcus, Date.now());
      assert.equal(initial, 'WORKING');

      transitions.length = 0;

      // Stress concurrent ticks & phase shifts while Marcus owns active review task
      for (const hour of [0, 3, 9, 13, 17, 23]) {
        scheduler.setTime(hour, 5);
        await Promise.all([
          Promise.resolve().then(() => scheduler.tick()),
          Promise.resolve().then(() => manager.evaluateAgentDecision(marcus, Date.now() + 1000)),
          Promise.resolve().then(() => marcus.tickVitals(15, 'DEEP_FOCUS')),
          Promise.resolve().then(() => manager.evaluateAgentDecision(marcus, Date.now() + 2000))
        ]);
      }

      const badOscillation = transitions.some(msg =>
        msg.includes('chilling') ||
        msg.includes('RESTING_NIGHT') ||
        msg.includes('resting_night') ||
        msg.includes('CAMPFIRE')
      );
      assert.equal(badOscillation, false, `Detected forbidden oscillation in transitions: ${JSON.stringify(transitions)}`);
      assert.equal(marcus.profile.routine?.destination, 'workstation');
      assert.equal(marcus.profile.routine?.currentActivity, 'working_at_desk');
    } finally {
      bus.off('office_event', listener);
      taskBoard.updateStatus(task.id, 'completed', 'Done');
    }
  });

  await t.test('6. Legacy persisted resting_night snapshots sanitize automatically on agent/engine startup', () => {
    class ProbeAgent extends BaseAgent {
      public async handleMessage(): Promise<string> { return 'ok'; }
    }
    const probe = new ProbeAgent(
      {
        id: 'probe-legacy',
        name: 'Legacy Probe',
        title: 'Engineer',
        department: 'Engineering & Automation',
        level: 'WORKER',
        seniority: 'senior',
        lifecycleStatus: 'active',
        status: 'chilling',
        avatar: '💻',
        skills: ['TypeScript'],
        systemPrompt: 'probe',
        provider: 'anthropic',
        model: 'claude-3-5-sonnet',
        createdAt: new Date().toISOString(),
        routine: {
          currentActivity: 'resting_night',
          activityReason: 'Office closed for night rest. Stargazing by the quiet campfire',
          destination: 'campfire',
          activityStartedAt: new Date().toISOString()
        }
      },
      bus
    );

    assert.equal(probe.profile.status, 'idle');
    assert.equal(probe.profile.routine?.currentActivity, 'working_at_desk');
    assert.equal(probe.profile.routine?.destination, 'workstation');

    // Runtime attempt to call setActivity('resting_night') is normalized as well
    probe.setActivity('resting_night', 'legacy', 'campfire');
    assert.notEqual(probe.profile.routine?.currentActivity, 'resting_night');
    assert.equal(probe.profile.routine?.destination, 'workstation');
  });

  await t.test('7. WorkforceStateMapper and UI dashboard omit RESTING_NIGHT / Office closed labels', () => {
    const mapped = WorkforceStateMapper.computeVisualState({
      agent: {
        id: 'ops-mira',
        department: 'IT & Operations',
        status: 'chilling',
        routine: { currentActivity: 'resting_night', destination: 'campfire' } as any
      }
    });
    assert.notEqual(mapped.statusBadge, '🌙 RESTING (CAMPFIRE)');
    assert.equal(mapped.statusBadge, '🌴 ON BREAK');

    const indexHtml = readFrontendSource();
    assert.equal(indexHtml.includes('🌙 RESTING'), false, 'public/index.html must not render RESTING label');
    assert.equal(indexHtml.includes('Office closed'), false, 'public/index.html must not mention Office closed');
  });

  await t.test('8. Live REST endpoints /api/schedule, /api/company/state, and /api/workplace/overview reflect 24/7 WORKDAY ACTIVE state', async () => {
    const engine = new OfficeEngine();
    engine.getWorkdayScheduler().setTime(3, 15); // 03:15 AM
    engine.autonomousWorkplace.tick();
    const { server, sessionToken } = createServer(engine);
    await new Promise<void>(resolve => server.listen(0, () => resolve()));

    try {
      const port = (server.address() as any).port;
      const headers = { Authorization: `Bearer ${sessionToken}` };

      const statusRes = await fetch(`http://127.0.0.1:${port}/api/status`, { headers });
      assert.equal(statusRes.status, 200);
      const statusBody = await statusRes.json() as any;
      assert.equal(statusBody.status, 'operational');

      const schedRes = await fetch(`http://127.0.0.1:${port}/api/schedule`, { headers });
      assert.equal(schedRes.status, 200);
      const schedBody = await schedRes.json() as any;
      assert.equal(schedBody.state.workStatus, 'WORKDAY ACTIVE');
      assert.equal(schedBody.state.isWorkHours, true);
      assert.equal(schedBody.state.isAfterHours, false);
      assert.notEqual(schedBody.state.phase, 'NIGHT_REST');

      const compRes = await fetch(`http://127.0.0.1:${port}/api/company/state`, { headers });
      assert.equal(compRes.status, 200);
      const compBody = await compRes.json() as any;
      assert.equal(compBody.state.schedule.workStatus, 'WORKDAY ACTIVE');
      assert.equal(compBody.state.schedule.isWorkHours, true);
      assert.equal(compBody.state.schedule.isAfterHours, false);

      const ovRes = await fetch(`http://127.0.0.1:${port}/api/workplace/overview`, { headers });
      assert.equal(ovRes.status, 200);
      const ovBody = await ovRes.json() as any;
      assert.equal(ovBody.overview.stateCounts.RESTING_NIGHT, 0);

      const agentsRes = await fetch(`http://127.0.0.1:${port}/api/agents`, { headers });
      assert.equal(agentsRes.status, 200);
      const agentsBody = await agentsRes.json() as any;
      for (const ag of agentsBody.agents || []) {
        assert.notEqual(ag.routine?.currentActivity, 'resting_night', `Agent ${ag.id} has resting_night activity`);
        assert.notEqual(ag.visualState?.statusBadge, '🌙 RESTING (CAMPFIRE)', `Agent ${ag.id} shows RESTING badge`);
      }
    } finally {
      engine.stop();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });
});
