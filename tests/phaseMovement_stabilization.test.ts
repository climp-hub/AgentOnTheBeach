import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
/**
 * Assignment 03: Agent movement & navigation stabilization.
 *
 * Deterministic tests against the PRODUCTION code (see tests/helpers/productionMovementHarness.ts):
 * public/voxel-characters.js runs unmodified in a sandbox; routineDestinations, handleRoutineShift and
 * the /api/agents polling callback are extracted from public/index.html. Fixed frame sequences only:
 * no timers, browser, network, AI providers or model routing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { loadCharacterSystem, loadRoutineHarness, createEntry, stepEntry, THREE } from './helpers/productionMovementHarness';
import * as TsMovement from '../src/character/movement';

const sys = loadCharacterSystem();
const M = sys.Movement;
const MAX_STEP = M.WALK_SPEED_MPS * M.MAX_FRAME_DT_S; // 0.22 m

/** Walks one character to `target` with a fixed frame interval; returns per-frame metrics. */
function walk(start: THREE.Vector3, target: THREE.Vector3, dt: number, maxSeconds = 120, dtSequence?: number[]) {
  const c = new sys.VoxelCharacter('sim', 'Sim', sys.generateEmployeeAppearance({ id: 'sim' }));
  c.group.position.copy(start);
  c.setTargetPosition(target);
  const steps: number[] = [];
  let t = 0, arrivedAt: number | null = null, frames = 0;
  while (t < maxSeconds) {
    const d = dtSequence ? dtSequence[frames % dtSequence.length] : dt;
    const prev = c.group.position.clone();
    c.update(Math.min(0.1, d), t += d); // index.html clamps delta to 0.1 s before update
    frames++;
    steps.push(c.group.position.distanceTo(prev));
    if (arrivedAt === null && !c.isMoving() && c.group.position.distanceTo(target) === 0) { arrivedAt = t; break; }
  }
  return { c, steps, arrivedAt, frames, maxStep: Math.max(...steps) };
}

test('Assignment 03: constant-speed movement & navigation stabilization (production code, deterministic)', async (t) => {
  await t.test('0. Browser movement model is identical to src/character/movement.ts', () => {
    assert.equal(M.WALK_SPEED_MPS, TsMovement.WALK_SPEED_MPS);
    assert.equal(M.MAX_FRAME_DT_S, TsMovement.MAX_FRAME_DT_S);
    assert.equal(M.START_MOVING_DISTANCE, TsMovement.START_MOVING_DISTANCE);
    assert.equal(M.ARRIVAL_EPSILON, TsMovement.ARRIVAL_EPSILON);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 40 - 20;
    for (let i = 0; i < 500; i++) {
      const p = { x: rnd(), y: rnd() / 10, z: rnd() }, q = { x: rnd(), y: rnd() / 10, z: rnd() }, dt = Math.abs(rnd()) / 40;
      // Spread: sandbox objects have a different Object prototype; compare field values only.
      assert.deepEqual({ ...M.stepTowards(p, q, 2.2, dt) }, { ...TsMovement.stepTowards(p, q, 2.2, dt) });
    }
  });

  await t.test('1. Short-distance movement (1.0 m) completes at walking speed without overshoot', () => {
    const start = new THREE.Vector3(0, 2.8, 0), target = new THREE.Vector3(1, 2.8, 0);
    const r = walk(start, target, 1 / 60);
    assert.ok(r.arrivedAt !== null, 'must arrive');
    assert.ok(Math.abs(r.arrivedAt! - 1 / M.WALK_SPEED_MPS) <= 1 / 60 + 1e-9, `completion ${r.arrivedAt}s ≈ d/v`);
    assert.ok(r.maxStep <= M.WALK_SPEED_MPS / 60 + 1e-9, `max step ${r.maxStep}`);
    assert.equal(r.c.group.position.distanceTo(target), 0, 'lands exactly on target');
  });

  await t.test('2. Long-distance movement (30 m) stays at constant speed', () => {
    const start = new THREE.Vector3(-15, 2.8, 0), target = new THREE.Vector3(15, 2.8, 0);
    const r = walk(start, target, 1 / 60);
    const walking = r.steps.slice(0, -1); // final frame may be a partial step
    const speeds = walking.map(s => s * 60);
    assert.ok(speeds.every(v => Math.abs(v - M.WALK_SPEED_MPS) < 1e-6), 'every full frame moves exactly v·dt');
    assert.ok(Math.abs(r.arrivedAt! - 30 / M.WALK_SPEED_MPS) <= 1 / 60 + 1e-9);
  });

  await t.test('3. Destination change during movement turns smoothly without position jumps', () => {
    const c = new sys.VoxelCharacter('sim', 'Sim', sys.generateEmployeeAppearance({ id: 'sim' }));
    c.group.position.set(0, 2.8, 0);
    c.setTargetPosition(new THREE.Vector3(20, 2.8, 0));
    let t = 0, maxStep = 0;
    for (let i = 0; i < 60; i++) { const p = c.group.position.clone(); c.update(1 / 60, t += 1 / 60); maxStep = Math.max(maxStep, c.group.position.distanceTo(p)); }
    const midway = c.group.position.clone();
    assert.ok(midway.x > 2 && midway.x < 2.3, `walked ~2.2 m in 1 s (x=${midway.x})`);
    const newTarget = new THREE.Vector3(midway.x, 2.8, 10);
    c.setTargetPosition(newTarget);
    for (let i = 0; i < 600 && (c.isMoving() || c.group.position.distanceTo(newTarget) > 0); i++) {
      const p = c.group.position.clone(); c.update(1 / 60, t += 1 / 60); maxStep = Math.max(maxStep, c.group.position.distanceTo(p));
    }
    assert.equal(c.group.position.distanceTo(newTarget), 0, 'arrives at the new destination');
    assert.ok(maxStep <= M.WALK_SPEED_MPS / 60 + 1e-9, `no jump on redirect (max ${maxStep})`);
    assert.ok(Math.abs(c.group.rotation.y - 0) < 0.05, `faces the new heading (+Z), got ${c.group.rotation.y}`);
  });

  await t.test('4. Stationary agents do not drift or flicker for sub-threshold target nudges', () => {
    const c = new sys.VoxelCharacter('sim', 'Sim', sys.generateEmployeeAppearance({ id: 'sim' }));
    c.group.position.set(3, 2.8, 3);
    c.setTargetPosition(new THREE.Vector3(3.2, 2.8, 3.1)); // 0.22 m < 0.32 m hysteresis
    for (let i = 0; i < 300; i++) c.update(1 / 60, i / 60);
    assert.equal(c.isMoving(), false);
    assert.deepEqual(c.group.position.toArray(), [3, 2.8, 3]);
    assert.equal(c.getMovementState().arrived, true);
  });

  await t.test('5. Different frame rates give the same speed and completion time', () => {
    const start = new THREE.Vector3(-6, 2.8, 2), target = new THREE.Vector3(6, 2.8, 10);
    const d = start.distanceTo(target);
    for (const fps of [24, 30, 60, 144]) {
      const r = walk(start, target, 1 / fps);
      assert.ok(Math.abs(r.arrivedAt! - d / M.WALK_SPEED_MPS) <= 1 / fps + 1e-9, `${fps} FPS completion ${r.arrivedAt}`);
      assert.ok(r.maxStep <= M.WALK_SPEED_MPS / fps + 1e-9, `${fps} FPS max step ${r.maxStep}`);
    }
  });

  await t.test('6. Large or invalid delta-time intervals cannot produce unbounded jumps', () => {
    for (const dt of [0.25, 0.5, 2, 30, Infinity]) {
      const s = M.stepTowards({ x: 0, y: 0, z: 0 }, { x: 100, y: 0, z: 0 }, M.WALK_SPEED_MPS, dt);
      assert.ok(s.stepTaken <= MAX_STEP + 1e-12, `dt=${dt} step ${s.stepTaken}`);
    }
    for (const dt of [NaN, -1, 0]) {
      assert.equal(M.stepTowards({ x: 0, y: 0, z: 0 }, { x: 100, y: 0, z: 0 }, M.WALK_SPEED_MPS, dt).stepTaken, 0, `dt=${dt}`);
    }
    // Directly on the character, without the index.html clamp
    const c = new sys.VoxelCharacter('sim', 'Sim', sys.generateEmployeeAppearance({ id: 'sim' }));
    c.group.position.set(0, 2.8, 0);
    c.setTargetPosition(new THREE.Vector3(50, 2.8, 0));
    c.update(5.0, 5.0);
    assert.ok(c.group.position.x <= MAX_STEP + 1e-12, `5 s stall moved ${c.group.position.x} m`);
  });

  await t.test('7. Duplicate destination updates (3 s polling) never reset an in-progress walk', () => {
    const h = loadRoutineHarness();
    const e = createEntry(sys, { id: 'dev-devon', status: 'busy' }, new THREE.Vector3(-8, 2.8, 2));
    h.agentMeshes.set(e.agent.id, e);
    const poll = (dest: string) => h.applyPoll({ agents: [{ id: e.agent.id, status: 'chilling', routine: { destination: dest } }] });
    poll('workstation');
    poll('campfire');
    const campfireTarget = e.targetPos.clone();
    assert.ok(campfireTarget.distanceTo(e.chairPos) > 10, 'campfire target applied');
    let t = 0, lastRemaining = Infinity;
    for (let frame = 0; frame < 60 * 9; frame++) {
      if (frame % 180 === 0) poll('campfire'); // identical update every 3 s
      assert.ok(e.targetPos.equals(campfireTarget), 'target unchanged by duplicate updates');
      stepEntry(sys, e, 1 / 60, t += 1 / 60);
      const remaining = e.group.position.distanceTo(campfireTarget);
      assert.ok(remaining <= lastRemaining + 1e-9, 'progress never regresses');
      lastRemaining = remaining;
    }
  });

  await t.test('8. Polling now applies real destination changes (regression: pre-assignment swallowed them)', () => {
    const html = fs.readFileSync(path.resolve(process.cwd(), 'public/index.html'), 'utf8');
    const pollBody = html.slice(html.indexOf('d.agents.forEach(a => {'), html.indexOf('d.agents.forEach(a => {') + 900);
    assert.ok(!/entry\.agent\.routine\s*=\s*a\.routine;/.test(pollBody), 'poll loop must not pre-assign routine');
    const h = loadRoutineHarness();
    const e = createEntry(sys, { id: 'lead-alex', status: 'busy' }, new THREE.Vector3(-4, 2.8, 2));
    h.agentMeshes.set(e.agent.id, e);
    const seq = ['workstation', 'tiki_bar', 'volleyball', 'workstation'];
    const targets = seq.map(dest => { h.applyPoll({ agents: [{ id: e.agent.id, status: 'busy', routine: { destination: dest } }] }); return e.targetPos.clone(); });
    assert.ok(targets[1].equals(e.chillPos), 'tiki_bar applied');
    assert.ok(targets[2].distanceTo(new THREE.Vector3(-27.5, 2.0, 20)) < 1e-9, 'volleyball court spot applied (on the measured 2.0 m sand surface)');
    assert.ok(targets[3].equals(e.chairPos), 'back to workstation chair');
  });

  await t.test('9. WebSocket reconnection: resync replay and late updates cause no snapping', () => {
    const h = loadRoutineHarness();
    const e = createEntry(sys, { id: 'res-leo', status: 'busy' }, new THREE.Vector3(6, 2.8, 2));
    h.agentMeshes.set(e.agent.id, e);
    const routine = (dest: string) => ({ agents: [{ id: e.agent.id, status: 'busy', routine: { destination: dest } }] });
    h.applyPoll(routine('workstation'));
    h.applyPoll(routine('pier_edge'));
    let t = 0, maxStep = 0;
    const run = (frames: number) => { for (let i = 0; i < frames; i++) { const p = e.group.position.clone(); stepEntry(sys, e, 1 / 60, t += 1 / 60); maxStep = Math.max(maxStep, e.group.position.distanceTo(p)); } };
    run(120);
    // Connection drops; the client reconnects and the fallback poll replays the same state twice.
    const before = e.targetPos.clone();
    h.applyPoll(routine('pier_edge'));
    h.applyPoll(routine('pier_edge'));
    assert.ok(e.targetPos.equals(before), 'replayed state does not reset the target');
    // A late update (stale tab, slow network) changes the destination mid-walk.
    h.applyPoll(routine('workstation'));
    run(60 * 20);
    assert.ok(maxStep <= M.WALK_SPEED_MPS / 60 + 1e-9, `no snapping across reconnect/late update (max ${maxStep})`);
    assert.equal(e.group.position.distanceTo(e.chairPos), 0, 'ends back on its own chair');
  });

  await t.test('10. Seating: agents walk to and keep their assigned chair; standing up does not teleport', () => {
    const sit = new THREE.Vector3(-10, 2.8, 4);
    const e = createEntry(sys, { id: 'lead-marcus', status: 'busy' }, sit);
    // Start away from the chair (e.g. returning from a break) with the chair as destination.
    e.group.position.set(5, 2.8, 12);
    e.targetPos.copy(e.chairPos);
    let t = 0, maxStep = 0;
    for (let i = 0; i < 60 * 15; i++) { const p = e.group.position.clone(); stepEntry(sys, e, 1 / 60, t += 1 / 60, { seatedStatus: true }); maxStep = Math.max(maxStep, e.group.position.distanceTo(p)); }
    assert.ok(maxStep <= M.WALK_SPEED_MPS / 60 + 1e-9, `walked to chair without the old far-snap (max ${maxStep})`);
    assert.equal(e.group.position.distanceTo(sit), 0, 'seated exactly on its own chair');
    // While seated with an unchanged destination, the agent stays put.
    for (let i = 0; i < 600; i++) stepEntry(sys, e, 1 / 60, t += 1 / 60, { seatedStatus: true });
    assert.equal(e.group.position.distanceTo(sit), 0);
    // Busy agent whose destination is NOT the chair must not be teleported to it (old competing write).
    const away = createEntry(sys, { id: 'ops-mira', status: 'busy' }, new THREE.Vector3(10, 2.8, 4));
    away.targetPos.set(0, 2.8, 3.8); // collab table
    for (let i = 0; i < 60 * 10; i++) stepEntry(sys, away, 1 / 60, t += 1 / 60, { seatedStatus: true });
    assert.ok(away.group.position.distanceTo(new THREE.Vector3(0, 2.8, 3.8)) < 1e-9, 'stays at its destination, not snapped to chair');
    // The production animate() uses the same guard
    const html = fs.readFileSync(path.resolve(process.cwd(), 'public/index.html'), 'utf8');
    assert.equal((html.match(/if \(atChair\) entry\.group\.position\.copy\(entry\.chairPos\);/g) || []).length, 2);
    assert.match(html, /const atChair = .*START_MOVING_DISTANCE/);
  });

  await t.test('11. Existing scheduled activities: all routine destinations reachable, multiple agents at once', () => {
    const h = loadRoutineHarness();
    const ids = ['mgr-ava', 'lead-alex', 'lead-marcus', 'dev-devon', 'ops-mira', 'res-leo'];
    const entries = ids.map((id, i) => createEntry(sys, { id, status: 'busy' }, new THREE.Vector3(-10 + i * 4, 2.8, 2)));
    entries.forEach(e => h.agentMeshes.set(e.agent.id, e));
    for (const dest of ['volleyball', 'campfire', 'pier_standup', 'collab_table', 'tiki_bar', 'beach_exit', 'workstation']) {
      h.applyPoll({ agents: ids.map(id => ({ id, status: 'chilling', routine: { destination: dest } })) });
      const goals = entries.map(e => e.targetPos.clone());
      let t = 0, maxStep = 0;
      for (let i = 0; i < 60 * 40; i++) {
        for (const e of entries) { const p = e.group.position.clone(); stepEntry(sys, e, 1 / 60, t += 1 / 60); maxStep = Math.max(maxStep, e.group.position.distanceTo(p)); }
      }
      entries.forEach((e, k) => assert.equal(e.group.position.distanceTo(goals[k]), 0, `${e.agent.id} reached ${dest}`));
      assert.ok(maxStep <= M.WALK_SPEED_MPS / 60 + 1e-9, `${dest}: max step ${maxStep}`);
    }
    // Volleyball spots stay distinct and stable per agent (existing invariant)
    h.applyPoll({ agents: ids.map(id => ({ id, status: 'chilling', routine: { destination: 'volleyball' } })) });
    const spots = entries.map(e => e.targetPos.toArray().join(','));
    assert.equal(new Set(spots).size, ids.length);
  });

  await t.test('13. Characters get a real frame interval (getElapsedTime() then getDelta() yields ~0 in r128)', () => {
    const clock = new THREE.Clock();
    clock.getElapsedTime();
    const t0 = Date.now();
    while (Date.now() - t0 < 20) { /* one ~20 ms frame */ }
    clock.getElapsedTime();
    const oldDelta = Math.min(0.1, clock.getDelta());
    assert.ok(oldDelta < 0.001, `old animate() delta is ~0 (${oldDelta}s), the root cause of frozen walking`);
    const html = fs.readFileSync(path.resolve(process.cwd(), 'public/index.html'), 'utf8');
    const animateSrc = html.slice(html.indexOf('function animate() {'), html.indexOf('function animate() {') + 30000);
    // Assignment 04: the shared clock order is fixed (getDelta() first), so every consumer gets a real interval.
    assert.match(animateSrc, /const delta = Math\.min\(0\.1, clock\.getDelta\(\)\);\s*const time = clock\.elapsedTime;/);
    assert.doesNotMatch(animateSrc, /clock\.getElapsedTime\(\)/, 'getElapsedTime() must not consume the frame interval first');
    assert.match(animateSrc, /const agentDelta = delta;/);
    assert.match(animateSrc, /entry\.voxelChar\.update\(agentDelta, time\);/, 'characters use the frame interval');
    assert.match(animateSrc, /fpController\.update\(delta, time\);/, 'Boss controller receives the real frame interval');
    // The fixed order yields the real interval
    const fixed = new THREE.Clock();
    fixed.getDelta();
    const t1 = Date.now();
    while (Date.now() - t1 < 20) { /* one ~20 ms frame */ }
    const fixedDelta = Math.min(0.1, fixed.getDelta());
    assert.ok(fixedDelta >= 0.019 && fixedDelta < 0.1, `fixed order delta is the real frame interval (${fixedDelta}s)`);
  });

  await t.test('12. Walking animation is driven by actual displacement and stops on arrival', () => {
    const c = new sys.VoxelCharacter('sim', 'Sim', sys.generateEmployeeAppearance({ id: 'sim' }));
    const seen: Array<{ moving: boolean; speed: number }> = [];
    const orig = c.animStateMachine.update.bind(c.animStateMachine);
    c.animStateMachine.update = (j: any, dt: number, et: number, moving: boolean, speed: number) => { seen.push({ moving, speed }); return orig(j, dt, et, moving, speed); };
    c.group.position.set(0, 2.8, 0);
    c.setTargetPosition(new THREE.Vector3(3, 2.8, 0));
    for (let i = 0; i < 180; i++) c.update(1 / 60, i / 60);
    const walking = seen.filter(s => s.moving);
    assert.ok(walking.slice(0, -1).every(s => Math.abs(s.speed - M.WALK_SPEED_MPS) < 1e-6), 'cadence input equals real ground speed');
    assert.ok(seen.slice(walking.length + 1).every(s => !s.moving && s.speed === 0), 'stops naturally after arrival');
  });
});
