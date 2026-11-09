# Dynamic Organizational Campus

**Status:** Architecture proposal. The detailed scene audit and measurements are in [`docs/dynamic-island/ARCHITECTURE_AUDIT.md`](../dynamic-island/ARCHITECTURE_AUDIT.md) (Assignment 06 Phase A, awaiting approval). Implementation of Assignment 06 is a **separate approved task** and is not part of this initiative.

## 1. Role in the organization architecture
The campus is the visual and spatial representation of the organization model. It doesn't drive the organization. It **follows** organizational state that the server already owns (departments, headcount, meeting demand), and gives the owner an interactive view of capacity, activity and bottlenecks.

## 2. Current state (summary of the Phase A audit)
| Item | Status |
|---|---|
| 3D world (Three.js r128) built once at page load in `public/index.html`; characters, movement and navigation in `public/voxel-characters.js` | ✅ |
| Walkable surfaces: hard-coded `heightAt`; no surface registry | 🟡 blocks expansion |
| Agent navigation: grid A* over fixed bounds; obstacles rebuilt only at page load | 🟡 live-hire desks are not obstacles until reload |
| Boss first-person: separate hard-coded obstacles and bounds | 🟡 |
| Desk placement: 10 fixed seats + 10 procedural slots; **from the 21st employee, desks stack**; no server persistence | 🟡 defect |
| Activity zones: server slots and browser destinations use different coordinates; fixed capacities | 🟡 |
| `src/physics` / `src/workplace` TypeScript modules | Test-only (audit BUG-019) |

## 3. Districts mapped to organizational needs

| District | Organizational driver (server signal) | Contents |
|---|---|---|
| Corporate Headquarters (existing main deck) | Always present | Ava, leads, existing desks |
| Engineering and Development | Engineering headcount; engineering-gate volume | 12-desk workspace modules, pairing tables |
| Research and Strategy | Research headcount; research task volume | Lab benches, brainstorming area, presentation room |
| Security Operations | Security headcount; active authorized engagements | War-room pod, analyst desks |
| Collaboration and Meetings | Meeting demand > room supply (sustained) | Meeting pavilions |
| Testing and Experimentation | Sandbox job and experiment volume (visualization of `SecureExecutionRuntime` activity; no real access) | Test lab with status displays |
| Recreation and Social | Recreation utilization ≥ 80 % sustained | Extra bar and lounge slots, beach areas |
| Future specialized departments | A new department reaching the minimum headcount | Department pod template |

**Justification rule:** a district is activated only by a measured, sustained signal from the server. Empty departments never trigger one (live data contains 14 unstaffed, auto-named departments). Activation is persisted and never reversed automatically.

## 4. Architecture

```mermaid
flowchart LR
  ORG[OrgChart / HR / TaskBoard / MeetingRoom metrics] --> CLS[CampusLayoutService: site plan, capacity, triggers, persisted slots]
  CLS -->|campus:district_activated, campus:desk_assigned| BUS[OfficeEngine bus → WebSocket]
  CLS -->|GET /api/campus/layout| UI
  BUS --> UI[Browser]
  subgraph UI[Browser]
    DB[District builder: THREE.Group per district] --> WM[World model: registerSurface → heightAt; NAV bounds; shared obstacles]
    WM --> NAV[WorldNavigation A*]
    WM --> BOSS[FirstPersonBossController]
  end
```

- **Server-authoritative**, following the Assignment 05 pattern. Layout and desk assignments persist in `data/campus_layout.json`.
- **One world model:** new surfaces register with the existing `heightAt` and navigation, and the Boss controller consumes the same obstacles. No second controller.
- **Additive rendering:** one group per district, built once, never rebuilding the existing scene and never scaling the island mesh.

## 5. Capacity strategy (from the Phase A audit, *computed*, to be validated)
- About 1,280 m² of clear sand on the existing island gives roughly **67 employees** without over-water construction.
- 75–100 employees need stilted, over-water districts. That requires surface registration over water, wider navigation bounds and wider Boss bounds.

## 6. Interfaces and dependencies
| Interface | Direction | Notes |
|---|---|---|
| `GET /api/campus/layout` | Server → UI | Read-only; behind BUG-001 Host and Origin controls |
| `campus:*` events | Server → UI over WS | Authenticated WS only |
| `registerSurface`, `rebuildAgentNavigation` | Browser-internal | Extends `voxel-characters.js` |
| HR hire flow | Existing | Triggers slot assignment server-side |

## 7. Risks
Rendering cost at 100 employees (measure; share geometry). Navigation rebuild cost. Coordinate drift between server and browser (single source). The monolithic `index.html` (additive modules). Existing tests that pin current placement formulas need approved replacement invariants.

## 8. Evaluation criteria
At 10/20/35/50/75/100 employees: zero desk overlaps; all desks on walkable surfaces and reachable; district connectivity; District A unchanged; Boss collision with all desks; frame time and navigation rebuild time within budgets set in Phase F.
