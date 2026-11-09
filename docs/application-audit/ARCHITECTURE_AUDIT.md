# Architecture Audit — Agent Office on the Beach

**Audit date:** 2026-11-08 · **Scope:** Stage 0 (baseline) and Stage 1 (architecture), read-only · **Companion documents:** [BUG_REGISTER.md](BUG_REGISTER.md), [SECURITY_AUDIT.md](SECURITY_AUDIT.md), [PERFORMANCE_AUDIT.md](PERFORMANCE_AUDIT.md), [TEST_COVERAGE_AUDIT.md](TEST_COVERAGE_AUDIT.md), [REMEDIATION_PLAN.md](REMEDIATION_PLAN.md)

---

## 1. Stage 0 — Independently verified baseline

### 1.1 Repository state
| Item | Value |
|---|---|
| Branch | `feature/agent-office-workplace-overhaul` (main: `main`) |
| HEAD | `cdd26a6 docs: add GitHub repository hygiene and data classification report` |
| Working tree | 65 paths: 32 tracked-modified (`git diff --stat`: +5,117 / −815), 2 staged additions (`.gitmodules`, submodule `vendor/references/minecraft-agent-harness`), ~31 untracked (new services, tests, docs, `skills/`, `experiments/`) |
| Preservation | No file outside `docs/application-audit/` was modified by this audit. No git write operations were performed. |
| Toolchain | Node v24.21.0, TypeScript 7.0.2 (`tsc`), tsx 4.x, Three.js r128, Express 5, ws 8 |

### 1.2 Running processes
| PID | Process | Notes |
|---|---|---|
| 2666 | `tsx src/index.ts server` on `0.0.0.0:3000` | The user's dev server, using the **live** `data/`. Left running. The audit sent it only read-only `GET` and `OPTIONS` requests. |
| 799 | `agy --hub …` | Editor Antigravity extension, not part of the app |
| — | No orphaned `pty_bridge.py` or CLI children were found | |

### 1.3 Build and tests (exact results)
| Command | Exit | Result |
|---|---|---|
| `npx tsc --noEmit` | **0** | No type errors |
| `npm test` (`tsx tests/run-all-tests.ts`) | **1** | Aborted at the first suite: `phaseA_org` test #3 failed. The remaining 35 suites were **not run** by the runner (BUG-016). |
| Each of the 36 suites run independently (same env as the runner, temp data copy) | — | **34/36 suites pass**; node:test totals: 401 tests, 396 pass, 5 fail (3 failing leaf tests plus 2 parent wrappers) |

Failing leaf tests:
1. `phaseA_org #3`: "HR department can be initially unstaffed" (1 ≠ 0). Caused by live-data seeding (BUG-015). The HR hire was created on the dev server at 16:47:02 UTC via `POST /api/agents/hire`, before the test run.
2. `phaseNative_auth #13`: catalog availability disagrees with account auth state (BUG-014).
3. `phaseNative_auth #16`: `VALIDATION_FAILED` instead of `AUTHENTICATION_REQUIRED` (BUG-014).

Slow suites, which suggest live CLI or network calls: `phaseNative_auth` 71 s, `phaseL_integration_lifecycle` 50 s, `phaseS0_provider_connection` 37 s, `phaseK_command_center_integrations` 24 s.

### 1.4 Prior reports reviewed
- **Assignment 03:** [docs/movement-stabilization/REPORT.md](../movement-stabilization/REPORT.md). Its limitation "Boss controller frozen by clock defect" is **stale**: the fix is present in the working tree ([public/index.html:11681](../../public/index.html#L11681)).
- **Assignment 04:** [docs/environment-ui-stabilization/REPORT.md](../environment-ui-stabilization/REPORT.md). It claims 35/35 suites and "GO".
- **Assignment 05:** [docs/autonomous-workplace/IMPLEMENTATION_REPORT.md](../autonomous-workplace/IMPLEMENTATION_REPORT.md) and [ARCHITECTURE_AUDIT.md](../autonomous-workplace/ARCHITECTURE_AUDIT.md). They claim 36/36 suites and "GO — READY FOR MERGE & DEPLOYMENT".
- **Assignment 06:** **No report exists** in the repository.
- [docs/PROJECT_STATUS.md](../PROJECT_STATUS.md) and [docs/NEXT_TASK_CONTEXT.md](../NEXT_TASK_CONTEXT.md) claim "36 suites, 375 passed, 0 failed". This was **not reproduced** (BUG-017).

---

## 2. System overview

```
 Browser (public/index.html 15.3k LOC + voxel-characters.js 2.8k LOC, Three.js r128, no bundler)
   │  REST (fetch, ~150 routes)          │  WebSocket /ws (events, terminal output)
   ▼                                     ▼
 src/server/server.ts (2,241 LOC, Express 5)  ── src/server/ws.ts (seq/epoch replay buffer)
   │
   ▼
 OfficeEngine (src/core, composition root; starts loops in constructor)
   ├─ OrgChart · TaskBoard · MeetingRoom · ChatManager · MemoryManager · ConversationManager
   ├─ WorkdayScheduler (setInterval) · AutonomousWorkplaceManager (setInterval 3 s)
   ├─ HRRecruitmentService · EngagementService · FindingsService · EvidenceValidator
   ├─ ToolExecutionService → ToolRegistry → tools/* → SecureExecutionRuntime (Docker)
   ├─ ContinuousLearningLifecycle (setInterval) · SkillRegistry
   └─ agents/* (Manager/TeamLead/Worker) → ProviderFactory → providers/* (LLM)
 Connection layer (singletons): ProviderConnectionManager → adapters/* (exec CLIs)
                                AuthTerminalService → pty_bridge.py → claude / agy
                                CredentialVault → CredentialStore (AES-256-GCM, file)
 Persistence: ~20 JSON files in data/ via per-domain *Persistence classes (PersistenceConfig)
```

Size: `src/` 35.6k LOC TypeScript plus 169 LOC Python; `public/` 18.1k LOC.

---

## 3. Subsystem findings

### 3.1 Frontend (Three.js scene, DOM, modals)
- **Structure.** A single 15,298-line `index.html` holds inline CSS, markup and all application JS. Shared character code lives in `voxel-characters.js`. There is no module system or bundler, so there's no tree-shaking, type checking or unit-level isolation for the browser code.
- **Render loop.** One `requestAnimationFrame(animate)` drives everything, and the clock order is correct now. Per-frame CPU work includes ocean vertex displacement (4,225 vertices plus `computeVertexNormals`). The page has a `visibilitychange` handler, but the rAF loop relies on browser throttling rather than an explicit pause.
- **Lifecycle.** 13 `addEventListener` / 0 `removeEventListener`; 399 `new THREE.*` / 0 `.dispose()` in `index.html`. Characters are disposed in `voxel-characters.js`. Desks and other meshes created on hire are not disposed (BUG-024, suspected).
- **Data rendering.** 94 `innerHTML` sinks and no escaping helper, with server data interpolated directly (BUG-010).
- **Polling.** `/api/agents` every 3 s (full roster re-render), `/api/integrations` and `/api/models/budget` every 30 s, `/api/proposals` badge every 8 s, terminal status every 1.2 s while open. The WebSocket already carries events, so most of this polling is redundant (PERFORMANCE_AUDIT §3).
- **Modals.** A window-manager stack with Escape popping and focus trapping was verified by Assignment 04's browser automation. It was not re-verified in this read-only audit.

### 3.2 Backend core
- **Composition.** `OfficeEngine` constructs about 20 services and **starts** the workplace loop, the scheduler and the learning loop inside its constructor (BUG-022). Every `new OfficeEngine()` in tests or one-shot CLI commands therefore spins up timers. Some timers are `unref()`'d to avoid hanging the process.
- **Singletons.** `ProviderConnectionManager`, `AuthTerminalService`, `SkillRegistry`, `ModelRoutingService`, `ContinuousLearningLifecycle`, `SecureExecutionRuntime` and `IntegrationRegistry` are process-wide singletons. Tests share state across cases, and multiple engines in one process share these singletons.
- **Events.** One `EventEmitter` bus (`setMaxListeners(50)`) is the backbone, and `OfficeWebSocketManager` re-broadcasts with seq/epoch replay (bounded at 500).
- **Error propagation.** The dominant pattern is `try { … } catch { fallback }`. Provider failures fall back to `MockProvider` (sometimes without telemetry, BUG-013), and persistence read failures fall back to defaults (sometimes destructively, BUG-012). The result is that genuine failures are often invisible to the user.
- **Shutdown.** No signal handling and no `server.close()` path; `engine.stop()` exists but is called only in tests (BUG-022).
- **Autonomous workplace.** `AutonomousWorkplaceManager.tick()` runs every 3 s over all agents × all tasks (O(A·T), small at the current size). Newly hired agents are handled lazily via `getOrCreateRecord`.

### 3.3 Environment and physics
- **Two implementations exist (BUG-019):**
  - (a) TypeScript modules in `src/physics`, `src/workplace` and `src/character`: GroundDetection, CollisionManager, CharacterController, SeatingManager, WorkplaceActivityStateMachine, firstPersonController and others.
  - (b) The production browser code in `public/index.html` and `voxel-characters.js` (for example `sys.heightAt`, movement `stepTowards`).
  - Set (a) is **not imported by the server and not loaded by the browser**; it is exercised only by tests.
  - Two suites (`phaseMovement_stabilization`, `phaseEnvironment_physics_navigation`) do execute the real `voxel-characters.js` in a sandbox, which is the right pattern.
- **Coordinates.** Ground heights of 2.0 m (sand) and 2.5 m (deck), with a known pier-edge band at (−6, 18). Prior reports document parasol canopies being avoided by using height functions instead of raycasts. This was not re-measured in this audit.

### 3.4 APIs and persistence
- **REST.** About 150 routes in one file. Validation is ad hoc per route (presence checks; few type or enum checks). Mass-assignment patterns exist (`PATCH /api/agents/:id`, `PATCH /api/org/policies` passes `req.body` straight through).
- **Authorization.** Effectively none by default (BUG-001). `requireAdminAuth` covers 7 routes and only in production with a key. Governance-critical decisions such as engagement authorization have unguarded alternative paths (BUG-006, BUG-009).
- **WebSocket.** No authentication or origin check. Inbound messages handled: `ping`, `hello` / `resume`; outbound: all events plus terminal output (BUG-003).
- **Persistence.**
  - About 20 JSON files are read synchronously at construction and written synchronously, non-atomically, on change (23 `writeFileSync` sites; temp-plus-rename is used only in 3 learning modules).
  - There's no locking or versioning and no migrations: schema changes rely on "fill defaults on read".
  - Corruption handling can be destructive (BUG-012, BUG-020).
  - `AGENT_DATA_DIR` redirects everything; it's used for test isolation.

### 3.5 AI providers and integrations
- **Two parallel adapter stacks:**
  - `src/integrations/*Adapter.ts` (IntegrationRegistry, Command Center).
  - `src/connection/adapters/*Adapter.ts` (ProviderConnectionManager, Settings Center).
  - Both have a class called `ClaudeCodeAdapter` (also noted by Graphify as ambiguous). They duplicate CLI detection and probing and can disagree.
- **CLI execution.** Mostly `exec` with fixed strings or quoted, validated values (`validateClaudeModelSelection` uses a strict regex, which is good). The exception is `OpenCodeProvider` (BUG-004).
- **Health.** `ProviderHealthMonitor` caches, but `/api/connections` still takes 8–11 s (BUG-018). Antigravity status is timing-dependent (BUG-014).
- **Usage and cost.** `ModelRoutingService` plus `ClaudeModelCatalog` parse CLI JSON usage. Per the existing memory note, `total_cost_usd` under a Claude subscription is an estimate, not a charge. That accounting logic was not re-audited here.
- **Credentials.** AES-256-GCM with a random IV and auth tag (sound primitives), a key derived by unsalted SHA-256 of an env secret (acceptable for a high-entropy secret), and a hard-coded fallback key under `AGENT_DATA_DIR` (BUG-011).

### 3.6 Execution sandbox
- **What's verified.** `SecureExecutionRuntime` runs Docker with `--network=none` by default, a non-root user, dropped capabilities, `no-new-privileges`, a read-only rootfs and resource limits. These properties were verified in a prior session, per the memory note.
- **What's not enforced.** The policy inputs (`allowNetwork`, `isAuthorizedActiveTesting`, `image`) are trusted from the caller, so the runtime's guarantees are only as strong as `ToolExecutionService`'s parameter handling, and that layer passes them through (BUG-007).
- **Workspace mount.** It is validated against the repo root via `realpathSync` (good).

---

## 4. Cross-cutting architectural risks

1. **Implicit trust boundary.** The design assumes a single trusted local user, but the server is network-exposed and CORS-open by default. Every "governance" control (reviewer-class invariants, engagement scope, active-testing approval) is enforced only *after* an unauthenticated HTTP boundary that lets callers set the very flags those controls read.
2. **Silent fallbacks.** Fallback-to-mock and fallback-to-defaults make failures invisible: users see plausible output, and tests pass against mocks.
3. **Duplicate implementations.** There are TS vs browser physics, two adapter stacks, and two `ClaudeCodeAdapter` classes. Drift risk is high and test coverage lands on the copy that isn't used.
4. **Monolithic frontend.** The 15k-line HTML file blocks unit testing, static analysis (no TypeScript, no lint) and safe refactoring.
5. **Non-hermetic verification.** Tests depend on live `data/`, installed CLIs, network timing and the user's login state, so results vary between machines and over time.

## 5. Strengths worth preserving
- A strict TypeScript build passes with zero errors.
- A broad behavioral test suite (401 node:test results) with temp-dir data isolation by design.
- Docker sandbox hardening flags are correct when the policy inputs are trusted.
- Claude model selection validation and argument handling are sound.
- Tool-name normalization and prototype-key guards in `ToolExecutionService`.
- The WebSocket seq/epoch replay protocol is clean and bounded.
- Secret redaction is applied to Ava prompts and history.
