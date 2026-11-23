/**
 * Movement benchmark: previous implementation vs constant-speed implementation (Assignment 03).
 *
 *   npx tsx tests/benchmarks/movement_benchmark.ts [outputDir]
 *
 * "legacy" reproduces the removed code verbatim:
 *   - VoxelCharacter.update(): hysteresis (stop at hDist <= 0.18 with x/z snap, start at > 0.32) and
 *     `position.lerp(target, Math.min(1, dt * 4))`;
 *   - index.html animate(): `isMoving = dist > 0.3`; stationary busy agents `position.copy(chairPos)`;
 *   - index.html polling: `entry.agent.routine = a.routine;` before handleRoutineShift().
 * "new" runs the PRODUCTION code (public/voxel-characters.js and extracted index.html functions).
 * Both receive identical, deterministic frame sequences (seeded RNG). index.html's 0.1 s delta clamp
 * is applied to both. No browser, network or AI provider is involved.
 */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { loadCharacterSystem, loadRoutineHarness, createEntry, stepEntry, extractBalanced, THREE } from '../helpers/productionMovementHarness';
import { readFrontendSource, frontendSourceExists } from '../helpers/frontendSource';

const sys = loadCharacterSystem();

function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

/** Frame interval sources (seconds, before index.html's 0.1 s clamp). Each call returns a fresh, identically seeded source. */
const FRAMES: Record<string, () => () => number> = {
  '60fps': () => () => 1 / 60,
  '30fps': () => () => 1 / 30,
  '144fps': () => () => 1 / 144,
  // Jittery: 8–40 ms frames with 5 % stalls of 100–500 ms (tab switches, GC, heavy UI work)
  jitter: () => { const r = rng(42); return () => (r() < 0.05 ? 0.1 + r() * 0.4 : 0.008 + r() * 0.032); }
};

interface Mover { pos: THREE.Vector3; update(target: THREE.Vector3, dt: number, t: number): void; moving(): boolean }

function legacyMover(start: THREE.Vector3): Mover {
  const pos = start.clone();
  let moving = false;
  return {
    pos,
    moving: () => moving,
    update(target, dt) {
      const hDist = Math.hypot(target.x - pos.x, target.z - pos.z);
      if (moving) { if (hDist <= 0.18) { moving = false; pos.x = target.x; pos.z = target.z; } }
      else if (hDist > 0.32) moving = true;
      if (moving) pos.lerp(target, Math.min(1.0, dt * 4.0));
    }
  };
}

function newMover(start: THREE.Vector3): Mover {
  const c = new sys.VoxelCharacter('b', 'B', sys.generateEmployeeAppearance({ id: 'b' }));
  c.group.position.copy(start);
  c.setTargetPosition(start);
  return { pos: c.group.position, moving: () => c.isMoving(), update(target, dt, t) { c.setTargetPosition(target); c.update(dt, t); } };
}

interface WalkMetrics { maxStepM: number; avgSpeedMps: number; peakSpeedMps: number; completionS: number | null; speedCv: number; framesOver0_5m: number; finalErrorM: number }

/** Walk with optional mid-route redirect. Completion = within 1 cm of final target and stationary. */
function runWalk(make: (s: THREE.Vector3) => Mover, start: THREE.Vector3, target: THREE.Vector3, frames: () => number, redirect?: { atS: number; to: THREE.Vector3 }, maxS = 60): WalkMetrics {
  const m = make(start);
  let goal = target.clone(), t = 0, completion: number | null = null, travelled = 0, movingTime = 0;
  const speeds: number[] = [], steps: number[] = [];
  while (t < maxS) {
    const raw = frames();
    const dt = Math.min(0.1, raw); // index.html clamp
    t += raw;
    if (redirect && t >= redirect.atS && !goal.equals(redirect.to)) goal = redirect.to.clone();
    const prev = m.pos.clone();
    m.update(goal, dt, t);
    const step = m.pos.distanceTo(prev);
    steps.push(step);
    if (step > 1e-9) { travelled += step; movingTime += raw; speeds.push(step / raw); }
    if (completion === null && !m.moving() && m.pos.distanceTo(goal) <= 0.01 && (!redirect || goal.equals(redirect.to))) { completion = t; break; }
  }
  const mean = speeds.reduce((a, b) => a + b, 0) / Math.max(1, speeds.length);
  const sd = Math.sqrt(speeds.reduce((a, v) => a + (v - mean) ** 2, 0) / Math.max(1, speeds.length));
  return {
    maxStepM: +Math.max(...steps).toFixed(4),
    avgSpeedMps: +(travelled / Math.max(1e-9, movingTime)).toFixed(3),
    peakSpeedMps: +Math.max(...speeds).toFixed(3),
    completionS: completion === null ? null : +completion.toFixed(3),
    speedCv: +(sd / Math.max(1e-9, mean)).toFixed(3),
    framesOver0_5m: steps.filter(s => s > 0.5).length,
    finalErrorM: +m.pos.distanceTo(goal).toFixed(4)
  };
}

/** Workstation arrival through the index.html layer: legacy snaps at dist <= 0.3; new settles only at the chair. */
function runSeatArrival(variant: 'legacy' | 'new') {
  const chair = new THREE.Vector3(-10, 2.8, 4);
  const start = new THREE.Vector3(4, 2.8, 12);
  const frames = FRAMES['60fps']();
  let t = 0, maxStep = 0, arrival: number | null = null;
  if (variant === 'new') {
    const e = createEntry(sys, { id: 'lead-marcus', status: 'busy' }, chair);
    e.group.position.copy(start);
    for (let i = 0; i < 60 * 30; i++) {
      const prev = e.group.position.clone();
      stepEntry(sys, e, frames(), t += 1 / 60, { seatedStatus: true });
      maxStep = Math.max(maxStep, e.group.position.distanceTo(prev));
      if (arrival === null && e.group.position.distanceTo(chair) < 1e-9) arrival = t;
    }
  } else {
    const m = legacyMover(start);
    for (let i = 0; i < 60 * 30; i++) {
      const prev = m.pos.clone();
      if (!(m.pos.distanceTo(chair) > 0.3)) m.pos.copy(chair); // old animate(): stationary busy agent snaps to chair
      m.update(chair, frames(), t += 1 / 60);
      maxStep = Math.max(maxStep, m.pos.distanceTo(prev));
      if (arrival === null && m.pos.distanceTo(chair) < 1e-9) arrival = t;
    }
  }
  return { maxStepM: +maxStep.toFixed(4), seatedAtS: arrival === null ? null : +arrival.toFixed(3) };
}

/** Busy agent whose destination is not its chair (e.g. collab table): legacy competing write vs new. */
function runCompetingWrite(variant: 'legacy' | 'new') {
  const chair = new THREE.Vector3(10, 2.8, 4), collab = new THREE.Vector3(0, 2.8, 3.8);
  let t = 0, maxStep = 0, teleports = 0;
  if (variant === 'new') {
    const e = createEntry(sys, { id: 'ops-mira', status: 'busy' }, chair);
    e.targetPos.copy(collab);
    for (let i = 0; i < 60 * 20; i++) { const p = e.group.position.clone(); stepEntry(sys, e, 1 / 60, t += 1 / 60, { seatedStatus: true }); const s = e.group.position.distanceTo(p); maxStep = Math.max(maxStep, s); if (s > 0.5) teleports++; }
    return { maxStepM: +maxStep.toFixed(4), teleportsOver0_5m: teleports, finalDistanceFromDestinationM: +e.group.position.distanceTo(collab).toFixed(4) };
  }
  const m = legacyMover(chair);
  for (let i = 0; i < 60 * 20; i++) {
    const prev = m.pos.clone();
    if (!(m.pos.distanceTo(collab) > 0.3)) m.pos.copy(chair); // old: stationary busy -> copy(chairPos) regardless of destination
    m.update(collab, 1 / 60, t += 1 / 60);
    const s = m.pos.distanceTo(prev); maxStep = Math.max(maxStep, s); if (s > 0.5) teleports++;
  }
  return { maxStepM: +maxStep.toFixed(4), teleportsOver0_5m: teleports, finalDistanceFromDestinationM: +m.pos.distanceTo(collab).toFixed(4) };
}

/** Destination sync through 3 s polling: routine changes applied vs swallowed; final position error. */
function runPollingSync(variant: 'legacy' | 'new') {
  const h = loadRoutineHarness();
  if (variant === 'legacy') {
    // Re-create the previous polling body (pre-assignment before handleRoutineShift) in the same sandbox.
    const html = readFrontendSource();
    const ctx: any = { THREE, window: { VoxelCharacterSystem: sys }, agentMeshes: h.agentMeshes, cachedMeetingRooms: [], console };
    vm.runInNewContext(
      `${extractBalanced(html, 'const routineDestinations = (() => {')})();\n${extractBalanced(html, 'function handleRoutineShift(agentId, routine) {')}\n` +
        `this.applyPoll = function (d) { d.agents.forEach(a => { const entry = agentMeshes.get(a.id); if (entry) { entry.agent.vitals = a.vitals; entry.agent.status = a.status; if (a.routine) { entry.agent.routine = a.routine; handleRoutineShift(a.id, a.routine); } } }); };`,
      ctx
    );
    h.applyPoll = ctx.applyPoll;
  }
  const e = createEntry(sys, { id: 'dev-devon', status: 'busy' }, new THREE.Vector3(-8, 2.8, 2));
  h.agentMeshes.set(e.agent.id, e);
  const schedule = ['workstation', 'tiki_bar', 'tiki_bar', 'volleyball', 'volleyball', 'workstation', 'campfire', 'workstation'];
  let applied = 0, swallowed = 0, t = 0, sumErr = 0, samples = 0;
  for (const dest of schedule) {
    const before = e.targetPos.clone();
    const prevDest = e.agent.routine?.destination;
    h.applyPoll({ agents: [{ id: e.agent.id, status: 'busy', routine: { destination: dest } }] });
    const intended = h.routineDestinations[dest](e);
    if (prevDest !== undefined && prevDest !== dest) { if (e.targetPos.equals(before)) swallowed++; else applied++; }
    for (let i = 0; i < 60 * 30; i++) stepEntry(sys, e, 1 / 60, t += 1 / 60); // 30 s per routine slot
    sumErr += e.group.position.distanceTo(intended); samples++;
  }
  return { destinationChangesApplied: applied, destinationChangesSwallowed: swallowed, meanEndOfSlotErrorM: +(sumErr / samples).toFixed(3) };
}

const out: any = { generatedAt: new Date().toISOString(), method: 'Deterministic simulation; see header comment.', scenarios: {} };
const desk = new THREE.Vector3(-6, 2.8, 2), lounge = new THREE.Vector3(6, 2.8, 10);
const walks: Array<[string, THREE.Vector3, THREE.Vector3, string, any?]> = [
  ['short_1m_60fps', new THREE.Vector3(0, 2.8, 0), new THREE.Vector3(1, 2.8, 0), '60fps'],
  ['desk_to_lounge_14.4m_60fps', desk, lounge, '60fps'],
  ['desk_to_lounge_14.4m_30fps', desk, lounge, '30fps'],
  ['desk_to_lounge_14.4m_144fps', desk, lounge, '144fps'],
  ['desk_to_lounge_14.4m_jitter_with_stalls', desk, lounge, 'jitter'],
  ['long_30m_60fps', new THREE.Vector3(-15, 2.8, 0), new THREE.Vector3(15, 2.8, 0), '60fps'],
  ['volleyball_trip_37m_60fps', new THREE.Vector3(6, 2.8, 2), new THREE.Vector3(-27.5, 1.4, 20), '60fps'],
  ['redirect_after_1s_60fps', desk, lounge, '60fps', { atS: 1.0, to: new THREE.Vector3(-6, 2.8, 12) }]
];
for (const [name, a, b, f, redirect] of walks) {
  out.scenarios[name] = {
    legacy: runWalk(legacyMover, a, b, FRAMES[f](), redirect),
    new: runWalk(newMover, a, b, FRAMES[f](), redirect)
  };
}
// As actually shipped: animate() passed delta from getDelta() right after getElapsedTime(), which in
// three r128 is the interval between two back-to-back calls (measured 2.28e-5 s in Node; see visual QA
// for the in-browser value). Both integrators receive that delta here; real time advances 1/60 s per frame.
{
  const shippedDelta = 2.28e-5;
  const res: any = {};
  for (const [label, make] of [['legacy', legacyMover], ['new', newMover]] as const) {
    const m = make(desk.clone());
    let t = 0;
    for (let i = 0; i < 60 * 60; i++) m.update(lounge, shippedDelta, (t += 1 / 60));
    res[label] = { distanceCoveredIn60sM: +desk.distanceTo(m.pos).toFixed(4), remainingM: +m.pos.distanceTo(lounge).toFixed(3) };
  }
  out.scenarios.as_shipped_near_zero_delta_60s = res;
  out.scenarios.as_shipped_near_zero_delta_60s.note = 'Both integrators are starved by the ~0 delta; Assignment 03 passes a real per-frame agentDelta instead.';
}
out.scenarios.workstation_arrival_with_seat_settle ={ legacy: runSeatArrival('legacy'), new: runSeatArrival('new') };
out.scenarios.busy_agent_destination_not_chair = { legacy: runCompetingWrite('legacy'), new: runCompetingWrite('new') };
out.scenarios.polling_destination_sync = { legacy: runPollingSync('legacy'), new: runPollingSync('new') };

const dir = path.resolve(process.argv[2] || 'docs/movement-stabilization');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'movement-benchmark.json'), JSON.stringify(out, null, 2));

let md = `| Scenario | Metric | Previous | New |\n|---|---|---|---|\n`;
for (const [name, v] of Object.entries<any>(out.scenarios)) {
  for (const k of Object.keys(v.new)) md += `| ${name} | ${k} | ${v.legacy[k]} | ${v.new[k]} |\n`;
}
fs.writeFileSync(path.join(dir, 'movement-benchmark.md'), `# Movement benchmark (generated ${out.generatedAt})\n\n${md}`);
console.log(md);
