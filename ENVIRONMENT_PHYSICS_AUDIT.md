# Agent Office on the Beach — 3D Environment Physics & Character Interaction Audit
## Phase E Audit Report

**Date:** November 2026  
**Auditor:** Agent Office Core Engineering Team  
**System:** Three.js Tropical Office & Beach Simulation  
**Status:** Audit Completed — Overhaul Architecture Specified

---

## 1. Executive Summary

A comprehensive architectural and runtime audit of the 3D environment physics, character movement, collision handling, and interaction systems was performed across [`src/character/`](file:///workspaces/AgentOnTheBeach/src/character/), [`public/voxel-characters.js`](file:///workspaces/AgentOnTheBeach/public/voxel-characters.js), and [`public/index.html`](file:///workspaces/AgentOnTheBeach/public/index.html).

While the visual identity, Three.js lighting, voxel character aesthetics, and First-Person camera controls provide an impressive aesthetic foundation, the underlying physical behavior operates as a collection of disjointed kinematic scripts rather than a unified 3D physical simulation. This audit details the specific defects discovered across 8 core physical subsystems and establishes the requirements for the Phase E overhaul.

---

## 2. Audit Findings by Subsystem

### 2.1 Delta-Time & Frame-Rate Independence
- **Current Implementation:** In [`public/index.html`](file:///workspaces/AgentOnTheBeach/public/index.html#L10435), the primary render loop executes `animate()`, calling `clock.getElapsedTime()` but never calling `clock.getDelta()`. Instead, hardcoded constants are passed directly to controllers:
  ```javascript
  entry.voxelChar.update(0.016, time);
  fpController.update(0.016, time);
  ```
- **Defects Identified:**
  1. *Frame-Rate Sensitivity:* On high-refresh displays (120Hz/144Hz), `animate()` fires up to 144 times per second with a fixed `dt = 0.016`, resulting in characters moving at 2.4× their intended velocity.
  2. *Low Frame-Rate Degradation:* On 30 FPS mobile devices, characters move at half-speed and physics updates lag behind visual rendering.
  3. *Zero Accumulator:* There is no fixed-timestep physics accumulator, causing integration drift and potential tunneling through thin colliders.

---

### 2.2 Gravity, Vertical Kinematics & Ground Detection
- **Current Implementation:** In [`src/character/firstPersonController.ts`](file:///workspaces/AgentOnTheBeach/src/character/firstPersonController.ts#L258-L273), ground elevation is determined by 4 hardcoded axis-aligned bounding rectangles (`getGroundHeightAt(x, z)`):
  - Main Deck: `x ∈ [-16.5, 16.5], z ∈ [-12.5, 12.5] → Y = 2.8`
  - South Pier / Standup: `x ∈ [-4.5, 4.5], z ∈ [12.0, 30.0] → Y = 3.2`
  - East Lounge: `x ∈ [12.5, 29.5], z ∈ [0.5, 15.5] → Y = 2.2`
  - Natural Sand: default `Y = 1.4`
  Vertical position is updated via an exponential lerp:
  ```typescript
  this.position.y += (targetGroundY - this.position.y) * Math.min(1.0, deltaTime * 12.0);
  ```
- **Defects Identified:**
  1. *Absence of True Gravity:* There is no vertical acceleration vector ($g = 9.81\text{ m/s}^2$). Stepping off the deck edge causes the player to float downwards like an elevator rather than accelerating under gravity.
  2. *Stepping Discontinuities:* Transitions between the 2.8m deck and the 1.4m sand have no step height gating. A player can "climb" a vertical 1.4m cliff instantly without stairs or ramps.
  3. *Unaccounted Terrain Zones:* The volleyball court, campfire pit, and meeting room extensions (Executive Room at $Z = -12$, War Room at $X = -20$, Engineering Room at $Z = -12$) are not accurately bounded by `getGroundHeightAt()`, causing players to sink into the floor or walk below decks.

---

### 2.3 Collision Detection & Obstacle Geometry
- **Current Implementation:** The obstacle system consists of a simple array of 2D AABBs (`BoxObstacle`: `minX, maxX, minZ, maxZ`) evaluated in `checkCollision(testPos)`.
- **Defects Identified:**
  1. *Missing Furniture Colliders:* Only 9 workstations, the tiki counter, and the holographic task board are registered.
  2. *Missing Physical Structures:* The following key objects have zero colliders:
     - 6 Physical Meeting Room Conference Tables (Executive, 1-on-1, Security War Room, Engineering, Research, Premium Review).
     - Over 25 conference and workstation swivel chairs.
     - Glass perimeter deck railings.
     - Coffee and espresso bar equipment.
     - Server racks and standalone whiteboards.
     - Volleyball net, posts, and campfire ring.
  3. *Non-Boss Characters Have Zero Colliders:* Autonomous voxel characters move via `group.position.lerp(targetPos, dt * 4.0)`. They do not query `checkCollision()` at all, walking directly through desks, chairs, walls, and fellow workers.

---

### 2.4 Movement Dynamics: Acceleration & Deceleration
- **Current Implementation:** Player velocity changes discontinuously:
  ```typescript
  deltaX = (fwdX * (-moveZ) + rightX * moveX) * speed * deltaTime;
  ```
- **Defects Identified:**
  1. *Zero Momentum:* When directional keys are pressed, maximum velocity is reached in frame 0. When released, velocity drops to 0 instantly.
  2. *Slide Artifacts:* Axis-separated sliding (`position.x += deltaX` if no collision; `position.z += deltaZ` if no collision) creates jitter along non-cardinal obstacles because normal deflection is ignored.

---

### 2.5 Character Animation Synchronization
- **Current Implementation:** Joint kinematics are updated in [`src/character/animation.ts`](file:///workspaces/AgentOnTheBeach/src/character/animation.ts) via sinusoidal oscillators (`t = elapsedTime`).
- **Defects Identified:**
  1. *Foot Sliding:* The walking oscillation frequency is fixed (`DEFAULT_KINEMATICS.walkSpeed = 8.0`) and decoupled from actual ground velocity. When a character decelerates or slides along an obstacle, the leg swinging animation runs at full sprint speed.
  2. *Stationary Walking Glitch:* When an autonomous agent's target position is within an obstacle, the distance check `dist > 0.3` remains true while the character is blocked, causing the agent to walk in place indefinitely against furniture.

---

### 2.6 Ocean & Environmental Boundaries
- **Current Implementation:** Boundaries are clamped to `x ∈ [-36, 36], z ∈ [-24, 36]`.
- **Defects Identified:**
  1. *Subsea Walking:* The water plane is placed at $Y = 0.2$. Sand ground level extends out to $Y = 1.4$ and slopes below sea level. Characters walking near island perimeters can walk underwater with water plane clipping across their torsos.
  2. *No Coastal Barrier:* No soft boundary or slope steepness check prevents characters from wandering into deep ocean waters.

---

### 2.7 Physics Debugging & Inspection
- **Current Implementation:** No visual physics debugging exists in the codebase.
- **Defects Identified:**
  1. Developers cannot visualize collider bounds, ground detection rays, contact points, or velocity vectors in real time, making collision tuning prone to guessing.

---

## 3. Comparison of Architecture Options

| Criterion | Current Custom System | Full Rapier WASM Migration | Hybrid Decoupled Physics Layer (Selected) |
|---|---|---|---|
| **Physics Model** | Primitive 2D AABB & Lerp | Full 3D Rigid-Body & Character Controller | High-Performance 3D Kinematics & Spatial Grid |
| **WASM Dependency** | None (Zero bundle impact) | Heavy (~2.5 MB WASM + async init) | None (Pure TypeScript / JS) |
| **Browser Compatibility** | 100% universal | Requires SharedArrayBuffer / WASM support | 100% universal (Canvas / WebGL / Mobile) |
| **Test Execution** | Instantaneous Node.js unit tests | Requires Node.js WASM polyfills & async init | Instantaneous zero-overhead test execution |
| **Frame Independence** | ❌ Defective (Hardcoded 0.016) | ✅ Fixed timestep | ✅ Fixed timestep accumulator (`1/60s`) |
| **Collider Coverage** | ❌ Minimal (9 desks only) | ✅ Full mesh / capsule colliders | ✅ Comprehensive capsule, OBB, & spatial grid |
| **Character Avoidance** | ❌ None (Lerp through geometry) | ✅ Dynamic character controller | ✅ Steering behaviors & capsule repulsion |
| **Architecture Decoupling**| ❌ Coupled inside controllers | ⚠️ Foreign engine object bindings | ✅ Pure interfaces (`IPhysicsWorld`, `ICollider`) |

---

## 4. Remediation Plan

1. **Architecture Decoupling (`src/physics/`):**
   - Create clean interfaces: `IPhysicsWorld`, `ICollisionManager`, `IGroundDetector`, `ICharacterController`, `IEnvironmentBoundaryManager`.
   - Implement fixed-timestep physics updates (`dt = 1/60s`) with an accumulator loop inside Three.js `animate()`.
2. **Comprehensive Collider & Spatial Grid:**
   - Implement spatial partitioning (`SpatialHashGrid`) to query nearby colliders in $O(1)$ time.
   - Catalog and register 100% of physical office objects: conference tables, chairs, coffee bar, tiki lounge, deck perimeter railings, boardwalk pillars.
3. **True Ground Physics & Gravity:**
   - Integrate vertical acceleration ($g = -18.0\text{ m/s}^2$ scaled for arcade responsiveness), terminal velocity ($-24\text{ m/s}$), and ground contact snapping with maximum step height ($0.45\text{ m}$).
4. **Kinematic Dynamics:**
   - Implement continuous acceleration, ground friction, and normal-aligned sliding deflection.
5. **Character Avoidance & Animation Sync:**
   - Synchronize leg swing frequency dynamically with actual horizontal ground velocity ($v_{\text{ground}}$).
   - Implement obstacle avoidance steering so non-player characters navigate around furniture.
6. **Physics Debug Renderer:**
   - Provide a zero-overhead wireframe visualizer for colliders, ground rays, and boundaries activated only via dev tools (`window.__togglePhysicsDebug()`).

