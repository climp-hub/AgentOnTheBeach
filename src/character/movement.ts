/**
 * Constant-speed character locomotion model (Assignment 03).
 *
 * Replaces the previous exponential approach (`position.lerp(target, dt * 4)`), whose speed was
 * proportional to the remaining distance: on a 14.4 m walk it covered ~0.96 m in the first 60 FPS
 * frame and up to 5.77 m in a slow (0.1 s) frame.
 *
 * Rules:
 *  - Characters advance toward their target at a bounded, constant world-space speed.
 *  - Per-frame delta time is clamped to MAX_FRAME_DT_S, so a stalled frame can never move a
 *    character more than WALK_SPEED_MPS * MAX_FRAME_DT_S (0.22 m).
 *  - Movement starts only when the target is more than START_MOVING_DISTANCE away horizontally
 *    (hysteresis against re-triggering on tiny target nudges) and ends exactly on the target.
 *
 * The same constants and step function are mirrored in public/voxel-characters.js (browser build,
 * no bundler). tests/phaseMovement_stabilization.test.ts verifies the two stay identical.
 */

/** Walking speed. Matches the animation's nominal cadence (leg-swing factor = groundSpeed / 2.2). */
export const WALK_SPEED_MPS = 2.2;
/** Largest frame interval the integrator will honour; longer stalls are clamped. */
export const MAX_FRAME_DT_S = 0.1;
/** Horizontal distance beyond which a stationary character starts walking. */
export const START_MOVING_DISTANCE = 0.32;
/** Distance under which the character is considered exactly on its target. */
export const ARRIVAL_EPSILON = 0.001;

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface StepResult {
  x: number;
  y: number;
  z: number;
  /** Distance actually travelled this frame (m). */
  stepTaken: number;
  /** Remaining 3D distance to the target after this frame (m). */
  remaining: number;
  arrived: boolean;
  /** Facing angle (Three.js rotation.y convention: atan2(dx, dz)) toward the target, or null if on target. */
  heading: number | null;
}

/**
 * Advances `pos` toward `target` by at most `speed * clamp(deltaTime)`. Pure and allocation-light.
 * Never overshoots; arriving within one step lands exactly on the target.
 */
export function stepTowards(pos: Vec3Like, target: Vec3Like, speed: number, deltaTime: number): StepResult {
  const dt = Math.min(Math.max(Number.isFinite(deltaTime) ? deltaTime : 0, 0), MAX_FRAME_DT_S);
  const dx = target.x - pos.x;
  const dy = target.y - pos.y;
  const dz = target.z - pos.z;
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const heading = Math.hypot(dx, dz) > 1e-6 ? Math.atan2(dx, dz) : null;
  const maxStep = Math.max(0, speed) * dt;

  if (dist <= Math.max(maxStep, ARRIVAL_EPSILON)) {
    return { x: target.x, y: target.y, z: target.z, stepTaken: dist, remaining: 0, arrived: true, heading };
  }
  const k = maxStep / dist;
  return {
    x: pos.x + dx * k,
    y: pos.y + dy * k,
    z: pos.z + dz * k,
    stepTaken: maxStep,
    remaining: dist - maxStep,
    arrived: false,
    heading
  };
}

/** Whether a stationary character should start walking toward `target`. */
export function shouldStartMoving(pos: Vec3Like, target: Vec3Like): boolean {
  return Math.hypot(target.x - pos.x, target.z - pos.z) > START_MOVING_DISTANCE;
}
