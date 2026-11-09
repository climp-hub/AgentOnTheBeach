# Agent Movement & Navigation Stabilization (Assignment 03)

Date: 2026-11-08 · Branch: `feature/agent-office-workplace-overhaul` · Not committed.

## Root causes

Movement is owned by the browser. The backend owns destinations: `/api/agents` polling every 3 s (`routine.destination`, `status`) plus one-shot WebSocket events (meetings, collaboration, phase changes). Its `WorkplaceActivityStateMachine.targetPosition` never reaches the client. Four defects sat in the client chain *destination → `entry.targetPos` → `animate()` → `VoxelCharacter.update()`*:

1. **Near-zero frame delta (primary cause).**
   - `animate()` calls `clock.getElapsedTime()` and then `clock.getDelta()`. In three r128 `getElapsedTime()` already calls `getDelta()`, so `delta` is the gap between two back-to-back calls.
   - Measured in the live app: 0.0000029–0.0000057 s per frame. Node measured 0.0000228 s.
   - Characters therefore crawled: still 28.0 m short of the volleyball court after 25 s.
2. **Distance-proportional speed.** `position.lerp(target, dt × 4)` made speed proportional to the remaining distance. With a real delta that produces 0.96 m single-frame jumps at 60 FPS, and up to 5.77 m on slow frames.
3. **Competing position writes.** Every frame, `animate()` copied stationary busy/available agents onto `chairPos`, whatever their destination was, using its own 0.3 m "stopped" threshold. In the benchmark this caused 120 teleports in 20 s, up to 9.04 m, for a busy agent at the collab table.
4. **Dropped destination changes.** The polling loop assigned `entry.agent.routine = a.routine` *before* calling `handleRoutineShift()`. That made every destination change look unchanged: 5 of 5 changes were swallowed in the benchmark.

The first defect has been in committed code since `9ed99dc` (Phase L2).

## Changes

| File | Change |
|---|---|
| `src/character/movement.ts` (new) | Pure model: `WALK_SPEED_MPS = 2.2` (the animation's nominal cadence), `MAX_FRAME_DT_S = 0.1` (≤ 0.22 m per frame), `START_MOVING_DISTANCE = 0.32` (existing hysteresis), exact arrival, heading |
| `public/voxel-characters.js` | Identical model (parity-tested). `VoxelCharacter.update()` steps at constant speed. Adds `isMoving()`, `getMovementState()` (position, target, speed, heading, remaining distance, arrival, activity) and `VoxelCharacterSystem.Movement` |
| `public/index.html` | `animate()` passes characters a dedicated `agentDelta` (real frame interval, clamped to 0.1 s). "Moving" now includes "about to move". The chair settle (`atChair`) only applies within 0.32 m of the agent's own chair. The fallback avatar uses the same speed rule. The polling loop no longer pre-assigns `routine` |
| `src/character/VoxelCharacter.ts` | TypeScript mirror uses `movement.ts` |
| `tests/phaseMovement_stabilization.test.ts` (new) | 14 deterministic tests on the production code |
| `tests/helpers/productionMovementHarness.ts` (new) | Loads `public/voxel-characters.js` and extracts `routineDestinations`, `handleRoutineShift` and the polling body from `index.html` |
| `tests/benchmarks/movement_benchmark.ts` (new) | Previous vs new, deterministic |
| `tests/visual/movement_visual_qa.mjs` (new) | Safe real-app capture |
| `tests/phaseMovement_routine_scheduling.test.ts` | Test 10 pattern updated from the removed 0.18 m snap to exact arrival; the 0.32 m hysteresis and the flicker simulation are kept |
| `tests/run-all-tests.ts` | Registers the new suite |

**Unchanged:**
- **Backend and schedules:** server code, scheduling, WebSocket protocol and APIs.
- **Visuals:** character models and animation styles.
- **Protected systems:** Boss first-person controller (still receives the original `delta`), camera, seating geometry and destinations.

## Tests

| Check | Result |
|---|---|
| New suite | 14/14 subtests pass (15 counting the suite itself), exit 0 |
| Related suites | 8 suites (movement/scheduling, characters, workplace behaviour, Boss mode, physics, visual): 93 tests, all pass |
| Full regression (`npm test`) | 34/34 suites, **382/382 tests, exit 0** |
| `tsc --noEmit` | exit 1, only the pre-existing Phase 3 error at `src/core/EngineeringReviewService.ts:936` |
| `npm run build` | exit 2, same pre-existing error |
| `tsc` excluding only that file | exit 0 |

The new suite covers:
- short (1 m) and long (30 m) walks;
- redirects mid-walk;
- stationary agents;
- 24 / 30 / 60 / 144 FPS;
- dt of 0.25 s, 0.5 s, 2 s, 30 s, ∞, NaN, negative and zero;
- duplicate polling updates;
- the polling regression;
- reconnect replay and late updates;
- seating, including no teleport to a chair that isn't the destination;
- all 7 routine destinations with 6 agents at once;
- cadence driven by real displacement;
- the clock regression;
- JS/TS parity.

## Benchmark: previous vs new (`movement-benchmark.md`)

Deterministic, with identical frame sequences.

| Scenario | Previous | New |
|---|---|---|
| As shipped (near-zero delta), 60 s, 14.4 m walk | 4.04 m covered | (uses real `agentDelta`) |
| 14.4 m @ 60 FPS: max step / mean speed / completion | 0.961 m / 13.3 m/s / 1.08 s | 0.037 m / 2.20 m/s / 6.57 s |
| 14.4 m with 8–40 ms jitter + 5 % stalls of 100–500 ms: max step / frames > 0.5 m | 5.77 m / 7 | 0.22 m / 0 |
| 37 m volleyball trip: peak speed | 152 m/s | 2.2 m/s |
| Redirect after 1 s: frames > 0.5 m | 17 | 0 |
| Busy agent, destination ≠ chair: teleports over 0.5 m (20 s) | 120 | 0 |
| Polling sync: destination changes applied / swallowed; mean error | 0 / 5; 17.3 m | 5 / 0; 0 m |
| Speed consistency (CV), 60 FPS long walk | 1.12 | 0.03 |

"Previous" (except the first row) assumes a *correct* delta, so it understates how the old code behaved as shipped.

## Visual evidence (`visual/`, 26 screenshots + `visual-qa-results.json`)

**How it was captured:** the real app, with paid AI execution impossible.
- Isolated data copy with credentials excluded.
- `allowPremiumModels=false`.
- No provider CLIs on `PATH`; API keys blanked.
- Bound to 127.0.0.1:3100.
- Server log: no provider or model activity.

Headless SwiftShader renders the full scene at about 0.6 FPS, so the page's own `animate()` was driven by a deterministic 30 FPS virtual clock, rendering only the photographed frames. The server's 3 s routine polling was suppressed during scripted scenarios (230 calls). "Before" = the previous integrator fed the previous `delta` measured live in the browser. The `index.html`-level fixes are compared in the benchmark instead.

| Evidence | Files | Measured |
|---|---|---|
| Walk to collab table (11.2 m; true 1 m short walks are covered by test 1 and the benchmark) | `short-walk-{before,after}-*.png` | Before: 0.008 m/s, still 11.2 m away at 8 s. After: 2.20 m/s, arrived in 5.1 s |
| Long walk to volleyball | `long-walk-{before,after}-*.png` | Before: 28.0 m short after 25 s. After: arrived in 12.8 s, max step 0.073 m |
| Destination change | `redirect-{before,after}-*.png` | After: redirect at 3 s, arrived, 0 frames > 0.5 m |
| Six agents at once | `multi-agent-after-{walking,arrived}.png` | All at 2.19–2.20 m/s, all arrived, spaced around the standup table |
| Sit → stand → tiki bar → back | `sit-stand-after-*.png` | Back on its own chair: 0.000 m, seated |
| Workstation arrival | `workstation-arrival-after-closeup.png` | Seated at its own desk |
| Recreation | `recreation-volleyball-after-on-court.png` | Six distinct court spots |

Largest per-frame step in any "after" scenario: 0.0733 m (2.2 m/s at 30 FPS).

## Remaining limitations

- **Boss first-person controller.** It still receives the near-zero `delta` from the same clock defect, so Boss walking is expected to be effectively frozen. Fixing it means reordering the two clock calls, which changes Boss behaviour, a protected area. That needs explicit approval.
- **Pose at recreation spots.** When stationary, the pose is chosen by `status`, not destination, so `available` or `busy` agents show seated or reading poses on the volleyball court (visible in the screenshots). This was pre-existing, and the unused `SeatingPositionResolver` was written for it.
- **Unused sit/stand transitions.** The `standing_up` and `sitting_down` transitions exist in the animation state machine but are never triggered by `animate()`. `seatingPhase` is written and never read. Pre-existing.
- **Ava voice-mode snap.** The Ava voice overlay still snaps her up to 1 m onto her chair, a one-off, intentionally left (manager voice feature).
- **Other one-shot target writers.** `applyPhasePositions`, WebSocket meeting and collaboration events and coffee or drink actions still set targets directly. They're one-shot, now walk at bounded speed, and last-writer-wins against routine polling.
- **Slower walks.** Walks now take realistic time (14.4 m in 6.6 s). Agents previously arrived almost instantly or never.
- **Screenshot coverage.** Screenshots come from software rendering and a virtual clock; the side panels cover part of the scene.
