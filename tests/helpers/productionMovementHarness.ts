/**
 * Loads the PRODUCTION movement code into a Node sandbox for deterministic tests and benchmarks:
 *   - public/voxel-characters.js (VoxelCharacter + Movement model), unmodified, with Three.js r128;
 *   - from public/index.html: the real `routineDestinations` table, `handleRoutineShift()` and the
 *     body of the 3-second /api/agents polling callback, extracted by brace matching.
 * No browser, network, AI provider or model routing is involved.
 */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import * as THREE from 'three';
import { readFrontendSource, frontendSourceExists } from './frontendSource';

const ROOT = process.cwd();

/** Returns the source text from `startToken` through its matching closing brace. */
export function extractBalanced(src: string, startToken: string): string {
  const start = src.indexOf(startToken);
  if (start < 0) throw new Error(`Token not found in source: ${startToken}`);
  const open = src.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error(`Unbalanced braces after: ${startToken}`);
}

export interface ProductionCharacterSystem {
  VoxelCharacter: any;
  generateEmployeeAppearance: (agent: any) => any;
  Movement: {
    WALK_SPEED_MPS: number;
    MAX_FRAME_DT_S: number;
    START_MOVING_DISTANCE: number;
    ARRIVAL_EPSILON: number;
    stepTowards: (pos: any, target: any, speed: number, dt: number) => any;
    shouldStartMoving: (pos: any, target: any) => boolean;
  };
}

export function loadCharacterSystem(): ProductionCharacterSystem {
  const ctx: any = { window: { THREE }, THREE, console };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'public/voxel-characters.js'), 'utf8'), ctx);
  return ctx.window.VoxelCharacterSystem;
}

export interface RoutineHarness {
  agentMeshes: Map<string, any>;
  routineDestinations: Record<string, (entry: any) => any>;
  handleRoutineShift: (agentId: string, routine: any) => void;
  /** Runs the production polling callback body for one /api/agents response. */
  applyPoll: (response: { agents: any[] }) => void;
}

export function loadRoutineHarness(sys: ProductionCharacterSystem = loadCharacterSystem()): RoutineHarness {
  const html = readFrontendSource();
  // routineDestinations is an IIFE: `const routineDestinations = (() => { ... })();`
  const destinations = extractBalanced(html, 'const routineDestinations = (() => {') + ')()';
  const handle = extractBalanced(html, 'function handleRoutineShift(agentId, routine) {');
  const pollLoop = extractBalanced(html, 'd.agents.forEach(a => {');
  // window.VoxelCharacterSystem gives the destinations the same measured surface model as the browser.
  const ctx: any = { THREE, window: { VoxelCharacterSystem: sys }, agentMeshes: new Map(), cachedMeetingRooms: [], renderAgentList: () => {}, console };
  vm.runInNewContext(
    `${destinations};\n${handle}\n` +
      `this.routineDestinations = routineDestinations;\n` +
      `this.handleRoutineShift = handleRoutineShift;\n` +
      `this.applyPoll = function (d) { ${pollLoop}); };`,
    ctx
  );
  return ctx;
}

/** Creates an index.html-shaped agent entry backed by a real production VoxelCharacter. */
export function createEntry(sys: ProductionCharacterSystem, agent: any, chairPos: THREE.Vector3, chillPos?: THREE.Vector3) {
  const voxelChar = new sys.VoxelCharacter(agent.id, agent.name || agent.id, sys.generateEmployeeAppearance(agent));
  voxelChar.group.position.copy(chairPos);
  voxelChar.setTargetPosition(chairPos);
  return {
    agent: { ...agent },
    voxelChar,
    group: voxelChar.group,
    chairPos: chairPos.clone(),
    deskPos: chairPos.clone().add(new THREE.Vector3(0, 0, -0.8)),
    chillPos: (chillPos || new THREE.Vector3(18, 2.2, 10)).clone(),
    targetPos: chairPos.clone(),
    handDrinkGroup: null as any
  };
}

/**
 * One animation frame for an entry, mirroring the movement-relevant part of index.html animate():
 * hand the target to the character, then integrate. Includes the production "settle onto chair"
 * rule (only when already within START_MOVING_DISTANCE of the chair).
 */
export function stepEntry(sys: ProductionCharacterSystem, entry: any, delta: number, time: number, opts: { seatedStatus?: boolean } = {}) {
  const clamped = Math.min(0.1, delta); // index.html: Math.min(0.1, clock.getDelta())
  const isMoving = entry.voxelChar.isMoving() || sys.Movement.shouldStartMoving(entry.group.position, entry.targetPos);
  const atChair = entry.group.position.distanceTo(entry.chairPos) <= sys.Movement.START_MOVING_DISTANCE;
  entry.voxelChar.setTargetPosition(entry.targetPos);
  if (!isMoving && opts.seatedStatus && atChair) entry.group.position.copy(entry.chairPos);
  entry.voxelChar.update(clamped, time);
}

export { THREE };
