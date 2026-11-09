# Assignment 06 — Dynamic Island Expansion: Phase A Architecture Audit

**Date:** 2026-11-08 · **Branch:** `feature/agent-office-workplace-overhaul` (uncommitted working tree) · **Status:** Phase A only, read-only. No code was changed. Implementation (Phases B–F) awaits approval.

**Evidence basis.** Every number below comes from reading the source (`public/index.html`, `public/voxel-characters.js`, `src/core/AutonomousWorkplaceManager.ts`), from arithmetic on those coordinates, or from the live `data/` files (counts only). Nothing in this phase was rendered or measured in a browser. Statements marked *(computed)* are geometric calculations and have not been visually verified.

**Context.** Batch A security remediation is paused with BUG-004 and BUG-005 still open (see `docs/application-audit/`). Implementing this assignment would touch `public/index.html`, the same file BUG-001 and BUG-002 changed, so those changes must be preserved.

---

## 1. How the scene is built today

| Element | Where | Facts |
|---|---|---|
| Island | `index.html` ~L4992 | One `CylinderGeometry(45, 55, 6, 64)` sand mesh at y = −1. Top surface y = 2.0; walkable to r ≤ 44, slope to water at r = 55. |
| Ocean | ~L5004 | 500 × 500 plane, 64 × 64 segments, CPU-animated per frame |
| Main office deck (District A) | ~L5019 | `BoxGeometry(32, 0.8, 24)` at (0, 2.4, 0), top 2.8, so x ±16, z ±12. 9 stilts, glass pergola, 4 pillars at (±14, ±10). |
| Meeting terraces | `voxel-characters.js` `MEETING_TERRACES`; rooms at `index.html` ~L5192–5330 | 6 rooms at height 2.8: Executive (18, −12) 14 seats, 1-on-1 (−6, −11) 4, Security (−20, −4) 10, Engineering (−20, −12) 10, Research (20, −4) 10, Premium Review (0, −15) 8 |
| Pier and standup circle | ~L5669 | Walkway x ±2, z 9–17; round pier r 6 at (0, 18), height 2.5 |
| Cafeteria deck | `heightAt` | x 13–29, z 1–15, height 2.5. Tiki counter (23, 3.1, 4), fire pit (19, 2.9, 13), picnic tables (16, 7) and (16, 11) |
| Beach recreation | ~L5932–6062 | Loungers (28, 15), (25, 18), (22, 21); umbrellas (29, 14), (23, 20); volleyball court group at (−24, 2.0, 22) |
| Palms | ~L5728 | (−22, −12), (−25, 8), (24, −10), (22, 10), (14, 25), (−14, 24) |
| Hire spawn point | `procedurallyConstructDeskForAgent` | (0, 2.8, −24), on sand south of the office |

**Coordinate system.** Y is up. Surfaces are at fixed heights: deck and terraces 2.8, pier and cafeteria 2.5, sand 2.0. All scene objects are created once at page load by imperative code in the inline script. There are no district or group abstractions apart from per-feature `THREE.Group`s such as `cafeGroup`, `volleyGroup` and `roomGroup`.

### 1.1 Ground detection and walkable surfaces (production)
`voxel-characters.js` `heightAt(x, z)` (~L70) is a **hard-coded chain of rectangles and circles**: main deck, then terraces, pier walkway, round pier, cafeteria deck, sand disc, slope, and finally `null` over water. It is shared by agent navigation and by the Boss controller (`getGroundHeightAt`).

**There is no way to register a new surface.** Any new platform is invisible to ground detection. Over the sand it would read as 2.0, and over water as `null`, which means not walkable.

`src/physics/GroundDetection.ts` is **not used at runtime**. It is test-only (audit BUG-019), so expansion must target `voxel-characters.js`.

### 1.2 Navigation and collision (production)
- **Agent navigation.** `WorldNavigation` is a kinematic grid A* (0.5 m cells, agent radius 0.3) over a fixed `NAV_BOUNDS` of x −46…46, z −34…46, which is about 29.8 k cells.
- **Agent obstacles.** `buildFromScene()` derives obstacles from scene meshes in the body band. It ignores meshes larger than 12 m (floors), so platforms won't become obstacles, which is what we want.
- **Navigation rebuilds once.** `rebuildAgentNavigation()` (`index.html` ~L6544) is called **only once**, in `initAgents()`. Desks created by live hires (three call sites: the WS `agent:hired` event, the HR wizard and the direct hire) are **not** added to the obstacle grid until the page reloads *(confirmed by code)*.
- **Boss first-person.** `FirstPersonBossController` (`voxel-characters.js` ~L2201) keeps a **separate, hard-coded obstacle list**: 9 fixed desks with boxes ±1.3 m × ±0.9 m (the real desk is 3.6 × 1.8, so ±1.8), the tiki counter, the task board, 6 meeting tables and the back railing.
- **Boss bounds.** These are hard-coded to x −36…36, z −24…36. Procedural desks and anything outside those bounds are not considered *(confirmed by code)*.
- **Camera.** `OrbitControls` allow distance 10–120 and max polar angle π/2.05, with default target (0, 3.5, 0) and position (22, 16, 26). That's sufficient to frame an island of r ≈ 55, but not stilted districts far beyond it.

### 1.3 Desk and employee placement (production)
- **Fixed layout.** `agentLayout` (~L6510) holds 10 hand-placed seats for the 10 default employees: Ava (0, −6); Engineering x = −10 at z −6, 0, 6; Research x = +10 at z −6, 0, 6; QA (±4, 4). Each seat has a hand-tuned "chill" spot.
- **Procedural desks for hires.** `procedurallyConstructDeskForAgent()` (~L6556) uses `count = agentMeshes.size`, `px = ±14.5` and `pz = −8 + (row % 5) × 4`. That gives **2 columns × 5 rows = 10 distinct positions**.
- **No persistence.** The server stores no desk coordinates (`workstationId` is unused), so placement depends on the browser's iteration order. Removing an employee shifts every later hire's desk on the next reload.
- **Chill spots for hires.** These are at x = 17 + (i mod 6) × 2.2 and z = 25 + 2⌊i/6⌋.

### 1.4 Activity zones (two coordinate models)
- **Server** (`AutonomousWorkplaceManager.initializeRecreationSlots`): Tiki 5 slots at x 13.5–18.5, z 3.5–4.8; lounge 4 benches at (15 / 17, 7 / 11) plus 6 campfire seats on a ring of r 2.4 around (19, 13); volleyball 6 slots at x −28…−20.5, z 19.5–24.5. **Capacity: Tiki 5, Lounge 10, Volleyball 6.**
- **Browser** (`routineDestinations`, ~L6837): computes its *own* targets and does not use the server's slot coordinates.
  - The Tiki destination is each agent's chill spot. The server's Tiki slots sit about 5–9 m west of the rendered counter.
  - `collab_table` has 10 fixed spots that repeat after 10 agents.
  - The pier standup and campfire are single rings of fixed radius (3.6 m and 2.4 m), divided by headcount.
  - Volleyball has 6 court spots plus spectator rows of 6 at z 28.5.

---

## 2. Current capacity and density

### 2.1 Measured areas *(computed from code coordinates)*
| Surface | Size | Area |
|---|---|---|
| Main deck (District A) | 32 × 24 m | 768 m² |
| 6 meeting terraces | | 372 m² |
| Cafeteria deck | 16 × 14 m | 224 m² |
| Walkable sand disc (r ≤ 44), including everything on it | | ≈ 6,082 m² |
| Workstation footprint | desk 3.6 × 1.8 m; chair offset 0.85 m; approach point 1.45 m | ≈ 21 m² per desk including a 1.2 m aisle |

Today's main-deck spacing is 6 m between rows for the fixed desks (comfortable) and 4 m between procedural rows. That leaves roughly a 1.2 m aisle behind each chair, which is tight but navigable.

### 2.2 Workforce capacity (current algorithm)
| Item | Value |
|---|---|
| Live workforce | **12** employees (10 default + 2 hires); 21 departments |
| Distinct desk positions | **20** (10 fixed + 10 procedural) |
| Overlap-free desk positions | **19** *(computed)*: procedural slot (14.5, 8), the 20th employee, overlaps picnic table (16, 7) |
| Deck-edge overhang | All 10 procedural desks extend about 0.5 m past the deck edge at x = 16 *(computed)* |
| From the 21st employee | Each desk is created at **exactly the coordinates** of an earlier procedural desk (`row % 5`), so desks and agents are stacked. This is the visible "crowding" defect. |
| Hire chill spots | Leave the walkable radius from roughly the 30th hire (≈ 40 employees) *(computed)* |
| Ring destinations at 100 employees | Pier ring spacing ≈ 0.23 m, campfire ring ≈ 0.15 m: severe overlap *(computed)* |

### 2.3 Behavior at the required workforce sizes (current code, *computed*)
| Employees | Desk outcome | Other zones |
|---|---|---|
| 10 | All fixed seats, OK | OK |
| 20 | 19 OK, #20 overlaps a picnic table | `collab_table` repeats from 11 |
| 35 | 15 desks stacked on existing ones | Ring crowding begins |
| 50 | 30 stacked | Hire chill spots off-island |
| 75 | 55 stacked | Severe |
| 100 | 80 stacked | Severe; Boss walks through every hire's desk |

### 2.4 Free space on the existing island (no over-water work)
Candidate sites clear of all structures listed in §1, within r ≤ 44 *(computed; to be validated visually in Phase F)*:

| Site | Bounds (x, z) | Area | Notes |
|---|---|---|---|
| W — west sand | −42…−26, −12…12 | ≈ 384 m² | Inside agent bounds; Boss bound x ≥ −36 must grow |
| N — north beach | −12…12, 27…40 | ≈ 312 m² | North of the pier; Boss bound z ≤ 36 must grow |
| S1, S2 — behind the office | −18…−3 and 3…18, −34…−21 | ≈ 195 m² each | Keeps an entrance corridor at x ±3; agent bound z ≥ −34 and Boss bound z ≥ −24 must grow |
| E — east sand | 30…42, −16…0 | ≈ 192 m² | Boss bound x ≤ 36 must grow |

Total ≈ 1,280 m², which is about **48 additional desks** at ≈ 26 m² gross per desk. That's enough for **≈ 67 employees on the existing island**. **75 and 100 employees require over-water, stilted districts beyond r = 45**. That in turn requires surface registration for water areas, larger `NAV_BOUNDS` (for example ±70, ≈ 79 k cells) and wider Boss bounds.

---

## 3. Proposed modular campus architecture

### 3.1 Principles
- **Additive only.** The existing scene is untouched apart from replacing the two defective procedural-desk formulas. There's no scaling of the island mesh and no scene rebuild.
- **Server-side authority**, matching the Assignment 05 pattern. A campus layout is persisted, and the browser renders it.
- **One world model.** New surfaces register with the *existing* `heightAt` and `WorldNavigation`. There is no second controller. The Boss controller reads the same surfaces and obstacles instead of its private hard-coded list.

### 3.2 Components
| Layer | Component | Responsibility |
|---|---|---|
| Server | **`CampusLayoutService`** (new, `src/core/`), persisted to `data/campus_layout.json` through `PersistenceConfig` | Ordered **site plan** (curated, deterministic sites, not random); active districts; desk slots with persistent agent assignment; capacity calculation; expansion triggers; never deletes a district |
| Server | `OfficeEngine` wiring | On `agent:hired` / lifecycle change: assign a slot; if needed, activate the next district; emit `campus:district_activated` and `campus:desk_assigned` on the existing bus and WebSocket |
| Server | API | `GET /api/campus/layout` (read). Writes go through the existing hire flow, so they're automatically token-protected (BUG-001). |
| Browser world model | `voxel-characters.js` | `registerSurface({ id, minX, maxX, minZ, maxZ, height })` consulted **first** by `heightAt`. A `NAV_BOUNDS` grown from the registered campus extents. One shared obstacle list feeds both `WorldNavigation` and `FirstPersonBossController`. |
| Browser scene | **District builder** (inside `index.html`, following the existing style) | One `THREE.Group` per district: a platform reusing `deckMat` and the stilt pattern; railings; walkway or bridge to the nearest existing surface; palms and path lights; desks via the existing `createWorkstation()` at server-assigned coordinates. Built once per district, never rebuilt. |
| Browser glue | `procedurallyConstructDeskForAgent` | Uses the server slot, falling back to today's formula only when the layout API is unavailable (an old server) |
| Browser glue | `rebuildAgentNavigation()` | Called after **every** district or desk addition (debounced). This also fixes the live-hire gap from §1.2. |
| Browser glue | `routineDestinations` | Rings grow in radius and split into concentric rows with headcount; per-district collaboration tables and chill areas |

### 3.3 District mapping to the brief
| District | Contents | Placement |
|---|---|---|
| A — Main Corporate Office | Existing deck, 10 fixed desks plus up to 9 safe procedural desks | Unchanged (procedural slot (14.5, 8) retired) |
| B — Extended Workspace | 12-desk modules (24 × 18 m platform, 4 × 3 desks at 4.6 × 4.5 m pitch, 2 m perimeter walk) | Sites W, then N |
| C — Department Campus | Per-department pod: 6–8 desks, team table, small meeting room | Sites S1 and S2 (then over water) |
| D — Research and Collaboration | Lab benches, brainstorming area, large presentation room | Site E, then over water |
| E — Recreation | Existing Tiki, campfire and volleyball, plus additional slots and loungers when utilization stays high | Beach north-east; adds server recreation slots |

### 3.4 Expansion triggers
| Trigger | Rule |
|---|---|
| Desk capacity | When free desk slots across active districts ≤ **reserve (2)**, or when a hire finds no free slot, activate the next Extended Workspace site |
| Department campus | When a department reaches **≥ 6 active employees** and has no pod, activate a District C pod. Departments with 0 employees never trigger (see Risk R6). |
| Research / collaboration | When Research has ≥ 8 employees, or when meeting-room demand exceeds supply (concurrent meetings > rooms) for a sustained period |
| Recreation | When recreation slot utilization ≥ 80 % for a sustained window |

All triggers are evaluated server-side, persisted, and idempotent. Districts never deactivate when headcount falls.

### 3.5 Capacity plan *(estimate; to be validated in Phase F)*
| Employees | Districts active | Desk capacity |
|---|---|---|
| 10 | A | 19 |
| 20 | A + B1 | 31 |
| 35 | A + B1 + B2 | 43 |
| 50 | A + B1–B2 + C1 | 51–55 |
| 75 | + C2 + one over-water B module | ≈ 79 |
| 100 | + D + over-water modules | ≈ 103 |

---

## 4. Affected files and dependencies

| File | Change type | Dependents and tests |
|---|---|---|
| `public/voxel-characters.js` | `heightAt` surface registry, dynamic `NAV_BOUNDS`, shared obstacles for the Boss controller, ring-destination scaling | `phaseEnvironment_physics_navigation`, `phaseMovement_stabilization` (these run this file in a sandbox), `phaseL2_first_person_boss`, `phaseL2_1_visual_qa`, `phaseE_environment_physics` (`checkCollision`) |
| `public/index.html` | District builder, desk-slot lookup, navigation rebuild on hire, camera overview preset | `phaseEnvironment_physics_navigation` **test 9 pins the current formula by regex** (`px = … 14.5`, `pz = -8 + (row % 5) * 4`) and checks a 1.3 m desk half-width that doesn't match the real 3.6 m desk. It must be replaced by a stronger invariant (no overlap; on a walkable surface), which needs explicit approval. Also `phaseH_frontend`, `phaseL1`, `phaseN`. |
| `src/core/CampusLayoutService.ts` (new) | Capacity model, persistence, triggers | New suite |
| `src/core/OfficeEngine.ts`, `src/server/server.ts` | Wiring, one GET route | `phaseAutonomous_workplace`, BUG-001 route-sweep test (new writes are covered automatically) |
| `src/core/AutonomousWorkplaceManager.ts` | Recreation slot additions per District E; optional reconciliation of server and browser coordinates | `phaseAutonomous_workplace` |
| `tests/visual/*` | 10/20/35/50/75/100 workforce scenarios; output folder must be configurable | The harness writes to `docs/autonomous-workplace/qa/` by default and would overwrite Assignment 05 evidence |

**Graphify.** `graphify affected` (graph from 2026-11-08 17:10) gives useful impact data only for TypeScript symbols:
- `AutonomousWorkplaceManager` is used by `OfficeEngine` and `phaseAutonomous_workplace`.
- `SeatingManager` is used by test-only workplace modules.
- `WorldNavigation` is used by `getGroundHeightAt` and the update loop.

It does **not** index the inline scripts in `index.html`, and it returns "no unique node" for `procedurallyConstructDeskForAgent`, `createWorkstation`, `FirstPersonBossController` and `GroundDetection`. Impact for those comes from manual tracing (above). Run `graphify update .` after Phase B adds TypeScript files.

---

## 5. Risks

| # | Risk | Mitigation |
|---|---|---|
| R1 | `index.html` is a 15 k-line monolith. Earlier assignments declared a "design freeze" on the 3D world, camera and first-person mode. | Additive functions only; existing builders untouched; visual before/after captures for District A |
| R2 | Draw calls and shadows grow with desks. Each workstation is about 15 meshes, so 100 desks is roughly 1.5 k meshes before avatars. | Phase F frame-time measurement; share geometries and materials; consider merging static district geometry; limit shadow casters |
| R3 | Navigation grid growth (over-water districts at ±70 → about 79 k cells) and full-scene traversal in `buildFromScene` on every hire | Debounced rebuild; measure rebuild time at 100 employees |
| R4 | Two coordinate models (server slots vs browser destinations) drift further | Server-authoritative campus layout; browser consumes server coordinates for new districts. Existing zones stay as they are unless reconciliation is approved. |
| R5 | Desk positions are not persisted today, so reassigning desks for existing hires could visibly move them | The first layout load adopts the current positions of existing agents (minus the conflicting slot) as their persisted slots |
| R6 | Live data holds 14 auto-named "Cloud Security Architecture <timestamp>" departments with no staff (likely test artifacts) | Triggers ignore empty departments. Whether to clean the data is the owner's decision; this audit didn't modify `data/`. |
| R7 | Boss bounds and obstacle list are hard-coded | Derive both from the shared world model. Keep the existing `phaseL2` assertions: the ±50 boundary still collides, and Ava's desk still blocks. |
| R8 | Security baseline | Batch A is incomplete (BUG-004 and BUG-005 open), and the running dev server predates the BUG-001–003 fixes. New routes must stay behind the BUG-001 middleware. |
| R9 | Workforce-scale tests create lots of data | Run every scenario in an `AGENT_DATA_DIR` temp copy with the live-data write guard |

---

## 6. Implementation phases (after approval)

| Phase | Scope | Exit criteria |
|---|---|---|
| B | `CampusLayoutService`: site plan, slot model, persistence, triggers; adopt existing positions; GET route | Unit tests for capacity, idempotence, persistence and no-delete; triggers at 10/20/35/50/75/100 |
| C | Surface registry in `heightAt`; dynamic `NAV_BOUNDS`; district builder (platform, stilts, railing, walkway, palms, lights) | Sandbox tests: registered surfaces are walkable and connected to District A; existing heights unchanged |
| D | Desk allocation from server slots; per-district collaboration and chill areas; ring scaling; nav rebuild on hire; retire slot (14.5, 8) | No desk overlap or stacking at 100; all desks on walkable surfaces; replacement for test 9 (approval needed) |
| E | Shared obstacles and bounds for the Boss controller; camera overview preset | `phaseL2`/`L2_1` still green; Boss collides with hired desks; districts reachable |
| F | Visual QA (configurable output to `docs/dynamic-island/qa/`) and performance at 10/20/35/50/75/100 | Per size: capacity, allocation, spacing, navigation, collision, camera, connectivity, District A preservation; frame time and rebuild time recorded |

## 7. Decisions requested
1. Approve the server-authoritative `CampusLayoutService` with persisted desk slots (`data/campus_layout.json`).
2. Approve retiring procedural slot (14.5, 8), and replacing `phaseEnvironment_physics_navigation` test 9's formula regex with overlap and walkability invariants.
3. On-island first (≈ 67 employees), then over-water stilted districts for 75–100. Or should over-water start earlier for visual reasons?
4. Whether to reconcile the server's recreation slot coordinates with the browser's destinations (R4) in this assignment or defer it.
5. Whether the 14 empty "Cloud Security Architecture" departments should be cleaned up (R6). This audit made no data changes.
