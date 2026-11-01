# Agent Office on the Beach — 3D Physics Architecture Specification
## Phase E Technical Architecture

**Version:** 1.0.0  
**Domain:** 3D Kinematics, Collision Detection & Character Interaction  
**Status:** Approved Architecture

---

## 1. Architectural Philosophy & Engine Evaluation

### 1.1 The Rapier Evaluation
During Phase E discovery, the integration of **Rapier 3D** (`@dimforge/rapier3d` / `@dimforge/rapier3d-compat`) was formally evaluated against the requirements of Agent Office on the Beach:

1. **Rapier Character Controller:**
   - *Strengths:* Industrial-grade continuous collision detection (CCD), automatic stair stepping, slide-along-planes, slope limits.
   - *Challenges:* Requires asynchronous WebAssembly instantiation (`await RAPIER.init()`), which complicates instantaneous unit testing in headless Node.js environments; introduces ~2.5MB binary payload to the client bundle; requires foreign pointer management and garbage collection synchronization with Three.js object pools.
2. **Rapier Rigid-Body Dynamics:**
   - *Strengths:* Physically accurate impulse simulation, multi-body constraints, ragdoll physics.
   - *Challenges:* The Agent Office application is a stylized, isometric and first-person management simulation. Solid desks, meeting tables, and voxel characters do not require free-floating dynamic rigid bodies or momentum-transfer bouncing. Applying unconstrained rigid bodies to characters introduces physics instability (capsule tipping, jittering against walls, erratic push-backs).
3. **Dedicated Physics Abstraction Layer (Selected Strategy):**
   - We construct a modular, deterministic, zero-WASM-dependency physics layer in pure TypeScript (`src/physics/`) that implements the exact kinematic behaviors of modern character controllers (fixed-timestep integration, spatial broadphase, capsule-AABB sliding, multi-tier ground detection, and obstacle steering) while remaining 100% testable in Node.js and lightweight in the browser.
   - Furthermore, all components adhere to clean interfaces (`IPhysicsWorld`, `ICollisionManager`, `IGroundDetector`, `ICharacterController`). If full rigid-body simulations (e.g. throwing objects or destructible furniture) are ever required in a future phase, a Rapier backend can be slotted beneath these interfaces without altering game or character code.

---

## 2. Core Subsystem Architecture

```
┌────────────────────────────────────────────────────────────────────────┐
│                          THREE.JS RENDER LOOP                          │
│                      (clock.getDelta(), animate())                     │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ deltaTime
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                        PHYSICS WORLD (Accumulator)                     │
│         - Fixed Timestep: dt = 1/60s (16.67ms)                         │
│         - Max Substeps: 5 (prevents spiral of death)                   │
└──────────────────┬─────────────────────────────────┬───────────────────┘
                   │                                 │
                   ▼                                 ▼
┌──────────────────────────────────────┐  ┌──────────────────────────────┐
│        COLLISION MANAGER             │  │       GROUND DETECTION       │
│  - Spatial Hash Grid (2D / 3D)       │  │  - Multi-Deck Elevation      │
│  - Layered Filter (Static, Furniture)│  │  - Step-Climbing (0.45m max) │
│  - Capsule / AABB Narrowphase        │  │  - Ocean Slope Barrier       │
└──────────────────┬───────────────────┘  └──────────────┬───────────────┘
                   │                                     │
                   └──────────────────┬──────────────────┘
                                      │
                                      ▼
┌────────────────────────────────────────────────────────────────────────┐
│                     KINEMATIC CHARACTER CONTROLLERS                    │
│                                                                        │
│   ┌──────────────────────────────┐   ┌─────────────────────────────┐   │
│   │ First-Person Boss Controller │   │ Autonomous Voxel Characters │   │
│   │ - Player Input (WASD/Sprint) │   │ - Target Seeking & Steering │   │
│   │ - True Gravity & Falling     │   │ - Obstacle Avoidance        │   │
│   │ - Normal-Aligned Sliding     │   │ - Ground Snapping           │   │
│   │ - Acceleration & Friction    │   │ - Leg Swing Frequency Sync  │   │
│   └──────────────────────────────┘   └─────────────────────────────┘   │
└─────────────────────────────────────┬──────────────────────────────────┘
                                      │
                                      ▼
┌────────────────────────────────────────────────────────────────────────┐
│                       VISUAL TRANSFORMATION SYNC                       │
│    (Three.js Mesh & Camera positions updated with zero memory alloc)   │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Subsystem Detailed Specifications

### 3.1 `PhysicsWorld`
- **Purpose:** Coordinates fixed-timestep physics updates independent of the visual rendering frame rate.
- **Key Invariants:**
  - `fixedDelta = 1 / 60` (0.016667s).
  - Accumulates variable frame delta times: `accumulator += Math.min(rawDelta, 0.1)`.
  - Executes fixed step iterations while `accumulator >= fixedDelta`.
  - Interpolation factor $\alpha = \text{accumulator} / \text{fixedDelta}$ available for sub-frame smoothing if desired.

### 3.2 `CollisionManager` & `SpatialHashGrid`
- **Purpose:** Manages static and dynamic colliders, resolves narrowphase intersections, and computes sliding deflection normals.
- **Broadphase Spatial Hash Grid:**
  - The $72\text{m} \times 72\text{m}$ island is divided into $4\text{m} \times 4\text{m}$ grid buckets.
  - Queries for a character capsule check only the $3 \times 3$ surrounding buckets rather than iterating over hundreds of scene meshes ($O(1)$ query complexity).
- **Collision Layers:**
  1. `LAYER_STATIC_TERRAIN`: Deck borders, retaining walls, boardwalk stilts.
  2. `LAYER_FURNITURE`: Workstations, executive tables, meeting chairs, tiki counter, espresso machine.
  3. `LAYER_INTERACTIVE`: Whiteboards, task board, volleyball net, campfire.
  4. `LAYER_BOUNDARY`: Island perimeters, ocean dropoff limits.
  5. `LAYER_CHARACTERS`: Dynamic capsule colliders of AI colleagues.
  6. `LAYER_PLAYER`: First-Person Boss capsule.

### 3.3 `GroundDetection`
- **Purpose:** Computes continuous ground elevation, step-climbing thresholds, and water boundaries.
- **Elevation Solver:**
  - Evaluates hierarchical surface elevation:
    1. Modern Teak Pavilion Deck ($Y = 2.8\text{m}$).
    2. Executive Meeting Terraces ($Y = 2.8\text{m}$).
    3. South Boardwalk Pier & Standup Circle ($Y = 3.2\text{m}$).
    4. East Cafeteria & Tiki Lounge Deck ($Y = 2.2\text{m}$).
    5. Natural Beach Sand Island ($Y = 1.4\text{m}$).
  - Maximum Step Height: $h_{\text{step}} = 0.45\text{m}$. A character cannot step onto a higher deck without a ramp or stair transition.
  - Ocean Depth Boundary: Minimum allowable walking $Y = 1.0\text{m}$. Prevents characters from entering the water plane at $Y = 0.2\text{m}$.

### 3.4 `EnvironmentBoundaryManager`
- **Purpose:** Restricts all entities to the navigable island zone.
- **Perimeter Boundaries:**
  - Hard rectangular clamp: $X \in [-35.0, 35.0]$, $Z \in [-23.0, 35.0]$.
  - Coastal radial safety barrier: Soft boundary damping when approaching the open sea.

### 3.5 `CharacterController`
- **Purpose:** Encapsulates physical kinematics for an individual entity.
- **Physical Dynamics:**
  - Acceleration: $a = 24.0\text{ m/s}^2$.
  - Ground Drag / Friction: $d = 18.0\text{ m/s}^2$.
  - Gravity: $g = -18.0\text{ m/s}^2$ (scaled for crisp, responsive arcade feel).
  - Terminal Fall Velocity: $v_{\text{term}} = -24.0\text{ m/s}$.
  - Normal-Aligned Slide: When colliding with an obstacle with surface normal $\vec{n}$, velocity is projected: $\vec{v}_{\text{slide}} = \vec{v} - (\vec{v} \cdot \vec{n})\vec{n}$.

### 3.6 `PhysicsDebugRenderer`
- **Purpose:** Development-only Three.js visualization of all physics primitives.
- **Features:**
  - Visualizes AABB and cylindrical colliders with color-coded wireframes (cyan for furniture, yellow for boundaries, green for grounded characters).
  - Displays ground elevation probe rays and contact points.
  - Zero performance cost when disabled; toggled via `window.__togglePhysicsDebug()`.

