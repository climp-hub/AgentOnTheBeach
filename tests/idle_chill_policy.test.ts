import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import { createIsolatedDataDir } from './helpers/testDataIsolation';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import { PersistenceConfig } from '../src/core/PersistenceConfig';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { AutonomousWorkplaceManager } from '../src/core/AutonomousWorkplaceManager';

/*
 * Idle-chill policy: employees with no assignment go chill (lounge / tiki bar / volleyball) instead of
 * standing at their desks, stay there (no vitals- or timer-driven bounce back), and stand by at the desk
 * again when the policy is switched off.
 */
const testDataDir = createIsolatedDataDir('beach-idle-chill');
process.env.AGENT_DATA_DIR = testDataDir;
PersistenceConfig.setDataDir(testDataDir);

const CHILL_STATES = new Set(['AT_LOUNGE', 'AT_TIKI_BAR', 'PLAYING_VOLLEYBALL']);

test('Idle-chill policy: idle employees chill until work arrives', async (t) => {
  const engine = new OfficeEngine();
  engine.getWorkdayScheduler().setTime(10, 0); // outside standup/lunch so only the idle path applies
  const manager = engine.getAutonomousWorkplace();
  t.after(() => {
    engine.stop();
    PersistenceConfig.resetDataDir();
  });

  // Pick an employee with no task so the idle branch is exercised
  const idleAgent = engine.org.getAllAgents().find((a: any) =>
    a.profile.level === 'WORKER' &&
    !engine.taskBoard.getAllTasks().some(task => task.assignedWorkerId === a.profile.id)
  ) as any;
  assert.ok(idleAgent, 'fixture has an unassigned worker');
  const id = idleAgent.profile.id;

  await t.test('policy defaults to on and validates updates', () => {
    const p = manager.getIdleChillPolicy();
    assert.equal(p.enabled, true);
    assert.ok(p.afterSeconds > 0);
    const clamped = manager.setIdleChillPolicy({ afterSeconds: 9999 });
    assert.equal(clamped.afterSeconds, 600, 'afterSeconds is clamped to 10 minutes');
    manager.setIdleChillPolicy({ afterSeconds: 20 });
  });

  await t.test('an idle employee goes to chill after the idle delay, not before', () => {
    manager.setIdleChillPolicy({ enabled: true, afterSeconds: 20 });
    const t0 = Date.now();
    const first = manager.evaluateAgentDecision(idleAgent, t0);
    assert.equal(first, 'IDLE', 'first stands by at the desk');
    const early = manager.evaluateAgentDecision(idleAgent, t0 + 5_000);
    assert.equal(early, 'IDLE', 'still at the desk before the delay');
    const later = manager.evaluateAgentDecision(idleAgent, t0 + 25_000);
    assert.ok(CHILL_STATES.has(later), `goes to chill after the delay (got ${later})`);
    assert.equal(idleAgent.profile.status, 'chilling');
    assert.equal(idleAgent.isIdleChilling(), true, 'agent knows it is idle-chilling');
  });

  await t.test('stays chilling: timed break expiry and full energy do not send it back to the desk', () => {
    const t1 = Date.now() + 25_000 + AutonomousWorkplaceManager.DEFAULT_BREAK_DURATION_MS * 3;
    manager.tick(t1);
    const record = manager.getAgentRecord(id);
    assert.ok(record && CHILL_STATES.has(record.currentActivity), `still chilling after break duration (got ${record?.currentActivity})`);
    // Vitals: fully recharged agents used to be bounced to their workstation immediately
    idleAgent.setVitals({ energy: 98, stress: 5 });
    idleAgent.tickVitals(1, 'DEEP_FOCUS'); // runs the 'recharged -> return to workstation' rule
    assert.equal(idleAgent.profile.status, 'chilling', 'a recharged idle-chilling agent keeps chilling');
  });

  await t.test('switching the policy off ends the chill and the agent stands by at its desk again', () => {
    manager.setIdleChillPolicy({ enabled: false });
    const t2 = Date.now() + 10 * 60_000;
    manager.tick(t2);              // visit is no longer extended -> released
    manager.evaluateAgentDecision(idleAgent, t2 + 1_000);
    const state = manager.evaluateAgentDecision(idleAgent, t2 + 2_000);
    assert.equal(state, 'IDLE', `back to stand-by (got ${state})`);
    assert.equal(idleAgent.isIdleChilling(), false);
    manager.setIdleChillPolicy({ enabled: true, afterSeconds: 20 });
  });

  await t.test('the policy is saved and survives a server restart; reset restores the defaults', () => {
    manager.setIdleChillPolicy({ enabled: false, afterSeconds: 120 });
    const file = PersistenceConfig.getFilePath(AutonomousWorkplaceManager.IDLE_CHILL_FILE);
    assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { enabled: false, afterSeconds: 120 });

    // A fresh engine (= restarted server) over the same data dir loads it
    const restarted = new OfficeEngine();
    try {
      assert.deepEqual(restarted.getAutonomousWorkplace().getIdleChillPolicy(), { enabled: false, afterSeconds: 120 });
      // Reset to defaults (what POST /api/workplace/idle-chill/reset does) is saved too
      restarted.getAutonomousWorkplace().setIdleChillPolicy(AutonomousWorkplaceManager.defaultIdleChillPolicy());
    } finally {
      restarted.stop();
    }
    const again = new OfficeEngine();
    try {
      assert.deepEqual(again.getAutonomousWorkplace().getIdleChillPolicy(), AutonomousWorkplaceManager.defaultIdleChillPolicy());
    } finally {
      again.stop();
    }
  });

  await t.test('a corrupt settings file is ignored (defaults apply)', () => {
    fs.writeFileSync(PersistenceConfig.getFilePath(AutonomousWorkplaceManager.IDLE_CHILL_FILE), '{not json');
    const e = new OfficeEngine();
    try {
      assert.deepEqual(e.getAutonomousWorkplace().getIdleChillPolicy(), AutonomousWorkplaceManager.defaultIdleChillPolicy());
    } finally {
      e.stop();
    }
  });
});
