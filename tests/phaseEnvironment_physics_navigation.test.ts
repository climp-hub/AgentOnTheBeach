import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
/**
 * Assignment 04: environment physics, navigation, seating and Boss-clock behaviour.
 *
 * Deterministic tests against the PRODUCTION code: public/voxel-characters.js runs unmodified in a
 * sandbox; routineDestinations, routineFocus and resolveLocationPose are extracted from public/index.html.
 * Expected heights are the surfaces measured by raycasting the built scene
 * (tests/visual/environment_audit.mjs): decks/terraces 2.8, pier/walkway/cafeteria 2.5, sand 2.0.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { loadCharacterSystem, loadRoutineHarness, createEntry, extractBalanced, THREE } from './helpers/productionMovementHarness';
import { readFrontendSource, frontendSourceExists } from './helpers/frontendSource';

const sys: any = loadCharacterSystem();
const M = sys.Movement;
const html = readFrontendSource();
const AGENTS = ['mgr-ava', 'lead-marcus', 'lead-alex', 'dev-devon', 'ops-mira', 'worker-designer', 'lead-elena', 'res-leo', 'res-zara', 'qa-chloe'];

function loadPoseHarness() {
  const lineOf = (token: string) => { const i = html.indexOf(token); return html.slice(i, html.indexOf('\n', i)); };
  const ctx: any = { THREE, window: { VoxelCharacterSystem: sys }, agentMeshes: new Map(), cachedMeetingRooms: [], console };
  vm.runInNewContext(
    `${extractBalanced(html, 'const routineDestinations = (() => {')})();\n` +
      `${extractBalanced(html, 'const routineFocus = {')};\n${lineOf('const PICNIC_TABLE_CENTERS')}\n${lineOf('const SEATED_LOUNGE_SEATS')}\n` +
      `${extractBalanced(html, 'function resolveLocationPose(entry) {')}\n` +
      `this.routineDestinations = routineDestinations; this.resolveLocationPose = resolveLocationPose;`,
    ctx
  );
  return ctx;
}

/** Follows a planned route with the production character (ground-following), like index.html animate(). */
function walkRoute(world: any, start: THREE.Vector3, goal: THREE.Vector3, frames = 60 * 60) {
  const c = new sys.VoxelCharacter('nav', 'Nav', sys.generateEmployeeAppearance({ id: 'nav' }));
  c.heightProvider = sys.heightAt;
  c.group.position.copy(start);
  const points = world.findPath(start, goal);
  let index = 0, maxStep = 0, maxDy = 0, minClearance = Infinity;
  const trace: THREE.Vector3[] = [];
  for (let f = 0; f < frames; f++) {
    while (index < points.length - 1 && Math.hypot(points[index].x - c.group.position.x, points[index].z - c.group.position.z) < 0.35) index++;
    const wp = points[index];
    c.setTargetPosition(new THREE.Vector3(wp.x, wp.y, wp.z));
    const prev = c.group.position.clone();
    c.update(1 / 60, f / 60);
    maxStep = Math.max(maxStep, Math.hypot(c.group.position.x - prev.x, c.group.position.z - prev.z));
    maxDy = Math.max(maxDy, Math.abs(c.group.position.y - prev.y));
    trace.push(c.group.position.clone());
    if (index === points.length - 1 && !c.isMoving() && c.group.position.distanceTo(goal) < 1e-6) break;
  }
  for (const p of trace) for (const o of world.obstacles) {
    const dx = Math.max(o.minX - p.x, 0, p.x - o.maxX), dz = Math.max(o.minZ - p.z, 0, p.z - o.maxZ);
    minClearance = Math.min(minClearance, Math.hypot(dx, dz));
  }
  return { c, points, trace, maxStep, maxDy, minClearance };
}

test('Assignment 04: environment physics, navigation & activity positioning (production code)', async (t) => {
  await t.test('1. Walkable surface model matches the measured scene geometry', () => {
    const cases: Array<[number, number, number | null, string]> = [
      [0, 0, 2.8, 'main deck'], [18, -12, 2.8, 'executive terrace'], [0, -15, 2.8, 'premium review terrace'],
      [0, 13, 2.5, 'pier walkway'], [0, 20, 2.5, 'round pier'], [4, 22, 2.5, 'pier rim'],
      [20, 8, 2.5, 'cafeteria deck'], [-24, 22, 2.0, 'volleyball sand'], [-25, -15, 2.0, 'beach sand'],
      [0, 70, null, 'open water']
    ];
    for (const [x, z, h, label] of cases) assert.equal(sys.heightAt(x, z), h, label);
    const slope = sys.heightAt(50, 0);
    assert.ok(slope < 2.0 && slope > -4, `island rim slopes toward the water (${slope})`);
  });

  await t.test('2. Boss controller uses the same measured ground model (was sand 1.4 / pier 3.2 / cafe 2.2)', () => {
    const fp = new sys.FirstPersonBossController(new THREE.PerspectiveCamera(), new THREE.Scene(), { addEventListener() {} }, null, {});
    for (const [x, z] of [[0, 0], [0, 20], [20, 8], [-25, -15], [18, -12]]) {
      assert.equal(fp.getGroundHeightAt(x, z), sys.heightAt(x, z));
    }
  });

  await t.test('3. Agents route around obstacles instead of walking through them', () => {
    const world = new sys.WorldNavigation();
    world.setObstacles([
      { minX: -1.3, maxX: 1.3, minZ: -0.9, maxZ: 0.9 },     // desk directly between start and goal
      { minX: -6, maxX: 6, minZ: 4.0, maxZ: 4.4 }           // wall-like counter
    ]);
    const r = walkRoute(world, new THREE.Vector3(0, 2.8, -4), new THREE.Vector3(0, 2.8, 8));
    assert.ok(r.points.length > 1, 'a detour is planned');
    assert.equal(r.c.group.position.distanceTo(new THREE.Vector3(0, 2.8, 8)), 0, 'reaches the goal');
    assert.ok(r.minClearance >= M.AGENT_RADIUS - 0.05, `body never enters an obstacle (min clearance ${r.minClearance.toFixed(3)} m)`);
    assert.ok(r.maxStep <= M.WALK_SPEED_MPS / 60 + 1e-9, `no teleport (max step ${r.maxStep})`);
  });

  await t.test('4. Ground alignment: walking deck → sand follows the surface; level change is rate-bounded', () => {
    const world = new sys.WorldNavigation();
    world.setObstacles([]);
    const goal = new THREE.Vector3(-24, 2.0, 22);
    const r = walkRoute(world, new THREE.Vector3(-8, 2.8, 2), goal);
    assert.equal(r.c.group.position.distanceTo(goal), 0, 'arrives on the sand');
    assert.ok(r.maxDy <= M.VERTICAL_SPEED_MPS / 60 + 1e-9, `vertical change bounded (max ${r.maxDy})`);
    // The deck edge is an unstepped 0.8 m drop. At 3 m/s vertical, the step-down takes ceil(0.8 / 0.05) = 16
    // frames; allow 2 frames of slack. Every other frame stands exactly on the surface below.
    const offsets = r.trace.map(p => Math.abs(p.y - sys.heightAt(p.x, p.z)));
    const offFrames = offsets.filter(d => d > 1e-6).length;
    assert.ok(offFrames <= 18, `off-surface only during the single deck-edge transition (${offFrames} frames)`);
    assert.ok(Math.max(...offsets) <= 0.8 + 1e-9, `never more than the edge height off the surface (${Math.max(...offsets).toFixed(3)} m)`);
    assert.ok(offsets.slice(-30).every(d => d < 1e-6), 'stands exactly on the sand at the end');
  });

  await t.test('5. Seating: the final approach into a chair beside a desk stays direct; a seated agent does not wander', () => {
    const world = new sys.WorldNavigation();
    world.setObstacles([{ minX: -1.3, maxX: 1.3, minZ: -0.9, maxZ: 0.9 }]);
    const chair = new THREE.Vector3(0, 2.8, 0.85);            // inside the desk clearance
    const path1 = world.findPath(new THREE.Vector3(0, 2.8, 0.85), chair);
    assert.equal(path1.length, 1, 'already-seated agent: no detour out of the clearance');
    const r = walkRoute(world, new THREE.Vector3(6, 2.8, 6), chair);
    assert.equal(r.c.group.position.distanceTo(chair), 0, 'ends exactly on the chair');
    assert.ok(r.maxStep <= M.WALK_SPEED_MPS / 60 + 1e-9);
  });

  await t.test('6. Every shared destination gives each of 10 agents its own position on the real surface', () => {
    const h = loadRoutineHarness(sys);
    AGENTS.forEach((id, i) => h.agentMeshes.set(id, createEntry(sys, { id, status: 'busy' }, new THREE.Vector3(-10 + (i % 5) * 4, 2.8, i < 5 ? -6 : 6))));
    const entries = Array.from(h.agentMeshes.values());
    for (const dest of ['collab_table', 'pier_standup', 'pier_edge', 'beach_exit', 'campfire', 'volleyball']) {
      const pts = entries.map(e => h.routineDestinations[dest](e));
      for (let a = 0; a < pts.length; a++) for (let b = a + 1; b < pts.length; b++) {
        const d = Math.hypot(pts[a].x - pts[b].x, pts[a].z - pts[b].z);
        assert.ok(d >= 0.9, `${dest}: agents ${a} and ${b} only ${d.toFixed(2)} m apart`);
      }
      for (const p of pts) assert.equal(p.y, sys.heightAt(p.x, p.z), `${dest}: stands on the surface at (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
    }
    // Pier spots are on the pier (r 6 around (0, 18)), not in the air beyond it
    for (const e of entries) {
      const p = h.routineDestinations.pier_edge(e);
      assert.ok(Math.hypot(p.x, p.z - 18) <= 5.5 && p.y === 2.5, 'pier edge stays on the pier');
    }
  });

  await t.test('7. Activity poses follow the location: no seated poses away from a real seat', () => {
    const ph = loadPoseHarness();
    AGENTS.forEach((id, i) => ph.agentMeshes.set(id, createEntry(sys, { id, status: 'available' }, new THREE.Vector3(-10 + i * 2, 2.8, 0))));
    const seated = ['sitting', 'typing', 'using_laptop', 'reading', 'thinking', 'meeting', 'coffee_break'];
    const e: any = ph.agentMeshes.get('lead-alex');
    for (const dest of ['volleyball', 'campfire', 'pier_standup', 'pier_edge', 'collab_table', 'beach_exit']) {
      e.agent.routine = { destination: dest };
      e.group.position.copy(ph.routineDestinations[dest](e));
      const pose = ph.resolveLocationPose(e);
      assert.ok(!seated.includes(pose.state) && pose.seated === false, `${dest}: standing pose (${pose.state})`);
    }
    // Volleyball players face the net (x = -28)
    e.agent.routine = { destination: 'volleyball' };
    e.group.position.copy(ph.routineDestinations.volleyball(e));
    const pose = ph.resolveLocationPose(e);
    const dirX = Math.sin(pose.facing);
    assert.ok(Math.sign(dirX) === Math.sign(-28 - e.group.position.x), 'faces the net');
    // Lounge seats: seated only on stools, benches and loungers; standing spots stay standing
    e.agent.routine = undefined;
    e.chillPos = new THREE.Vector3(21, 2.78, 5.6); e.chillSeat = 'stool';
    e.group.position.copy(e.chillPos);
    assert.equal(ph.resolveLocationPose(e).state, 'coffee_break');
    e.chillSeat = 'standing';
    assert.equal(ph.resolveLocationPose(e).seated, false);
    // Anywhere else: idle standing, never sitting in mid-air
    e.group.position.set(-30, 2.0, -10);
    assert.deepEqual({ ...ph.resolveLocationPose(e) }, { state: 'idle', seated: false, hand: false, facing: null });
  });

  await t.test('8. Boss mode: real frame interval moves the controller at its designed speed and collides', () => {
    const fp = new sys.FirstPersonBossController(new THREE.PerspectiveCamera(), new THREE.Scene(), { addEventListener() {} }, null, {});
    fp.setPosition(new THREE.Vector3(0, 2.8, 8), 0);
    fp.enable();
    fp.keys.forward = true;                                   // yaw 0 looks toward -z
    const start = fp.position.clone();
    for (let i = 0; i < 30; i++) fp.update(1 / 60, i / 60);   // 0.5 s with the fixed clock order
    const moved = start.distanceTo(fp.position);
    assert.ok(Math.abs(moved - fp.walkSpeed * 0.5) < 0.05, `moves ${moved.toFixed(3)} m in 0.5 s at ${fp.walkSpeed} m/s`);
    // With the previous ~0 s interval the controller was frozen
    const frozen = new sys.FirstPersonBossController(new THREE.PerspectiveCamera(), new THREE.Scene(), { addEventListener() {} }, null, {});
    frozen.setPosition(new THREE.Vector3(0, 2.8, 8), 0); frozen.enable(); frozen.keys.forward = true;
    for (let i = 0; i < 30; i++) frozen.update(5.7e-6, i / 60);
    assert.ok(frozen.position.distanceTo(new THREE.Vector3(0, 2.8, 8)) < 0.001, 'old clock order froze Boss movement');
    // Collision: walking into Ava's desk (0, -6) stops at the desk boundary
    for (let i = 0; i < 600; i++) fp.update(1 / 60, i / 60);
    assert.ok(fp.position.z >= -6 + 0.9 + fp.playerRadius - 1e-6, `stopped by the desk (z=${fp.position.z.toFixed(2)})`);
    // Stopping and leaving Boss mode
    fp.keys.forward = false;
    const rest = fp.position.clone();
    for (let i = 0; i < 30; i++) fp.update(1 / 60, i / 60);
    assert.ok(rest.distanceTo(fp.position) < 0.01, 'stops when the key is released');
    fp.disable();
    assert.equal(fp.enabled, false);
  });

  await t.test('9. Procedural desks stay on the main deck and the court/campfire sit on real surfaces', () => {
    const body = extractBalanced(html, 'function procedurallyConstructDeskForAgent(agent, animatedEntrance = false) {');
    assert.match(body, /const px = \(isRight \? 1 : -1\) \* 14\.5;/);
    assert.match(body, /const pz = -8 \+ \(row % 5\) \* 4;/);
    for (let count = 0; count < 20; count++) {
      const row = Math.floor(count / 2), px = (count % 2 === 1 ? 1 : -1) * 14.5, pz = -8 + (row % 5) * 4;
      assert.ok(Math.abs(px) + 1.3 <= 16 && Math.abs(pz) + 0.9 <= 12, `desk ${count} inside the deck`);
    }
    assert.match(html, /volleyGroup\.position\.set\(-24, 2\.0, 22\);/, 'court base on the sand (was buried at 0.4)');
    assert.match(html, /firePitGroup\.position\.set\(19, 2\.9, 13\);/, 'fire pit on the cafeteria deck (was buried at 1.8)');
  });
});
