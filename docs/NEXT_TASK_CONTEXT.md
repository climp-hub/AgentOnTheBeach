# Engineering Handoff — Next Task Context

This document provides a concise engineering handoff and preflight checklist for future coding sessions continuing development on Agent Office on the Beach.

---

## 1. Verified Baseline State

- **Branch**: `feature/agent-office-workplace-overhaul`
- **Baseline**: Phase 2 Stage 1 / R1 / R2 / R3 / R4 / R5 / R6 / R7 (Transactional Event Store, Outbox & Governance Ledger: 3-DB separation with `events.db`, `receipts.db`, and `governance.db`; `SqliteWriteGateway` lock safety with zero forced evictions of live owners, bounded timeout backpressure, process start-time identity validation against PID reuse via Linux `/proc/[pid]/stat`, unique lock tokens, owner `finally` cleanup, dead-owner recovery, and multi-gateway coordinated write fences with single deterministic canonical lock-path ordering and reverse-order rollback on partial acquisition failure; OCC aggregate sequence monotonicity; single-transaction atomic domain event + outbox commit; `<2ms` fast-path outbox relay; durable `ConsumerInbox` explicit conflict semantics (`ON CONFLICT(...) DO UPDATE SET`), preserving original `COMPLETED` metadata against duplicate/stale deliveries, contiguous committed watermark calculation halting at sequence gaps, and replay-safe scoped pruning bounded by contiguous watermarks; `GovernanceLedger` RFC 8785 JCS canonicalization, continuous SHA-256 hash chaining, Ed25519 signature verification, and binary Merkle tree checkpoints; `GovernanceVerifier` fail-closed read-only tamper detection; crash-safe online hot backup publication (`EventStoreBackup`) via isolated staging directories (`.staging_<backupId>_<ts>`), three consistent `VACUUM INTO` snapshots under ordered write fence, integrity and domain-governance correspondence verification before publication, fsynced manifest, atomic directory publication via rename (`backup_<backupId>`), and recovery/safe cleanup of incomplete staging directories; full 10-step durability sequence in `EventStoreBackup` (`syncFile` and `syncDirectory` with POSIX `fsyncSync` under write fence before release; explicit propagation of `EACCES`/`EPERM` synchronization errors); platform durability reporting with typed durability policy (`STRICT_DURABLE` vs `DEGRADED_ALLOWED`) and explicit manifest durability status (`STRICT_POSIX_FSYNC` vs `DEGRADED_DIRECTORY_FSYNC_UNSUPPORTED`), failing fast on Windows when strict directory sync is required; lease-stage update enforcement (`updateLeaseStage`) requiring a valid lease, verifying expected owner token, and aborting publication on ownership failure; strict lease schema validation (positive safe-integer PID, non-empty tokens/hostnames/backup IDs, positive finite timestamps, valid stage enums, and nullable finite OS start times) failing closed to preserve unverified directories as UNKNOWN; atomic top-level manifest publication (`.manifest.json.tmp-<uuid>` with `fsyncSync` and rename); recoverable top-level manifest rebuild capability (`rebuildTopLevelManifest`) treating the per-backup inner manifest as authoritative and top-level manifest as a recoverable projection; R6 recovery verification: candidate validation via SHA-256 digests, SQLite `quick_check`, Ed25519 signatures, and production pointer reconciliation; and R7 path isolation & identity validation: exclusive candidate directory database resolution (zero external fallback to destination_path), rejection of symlinks and non-regular database files, strict candidate directory name to manifest.backup_id identity verification, non-NaN ordering metadata validation (parseable positive timestamps, safe-integer sequence metadata), and resource-safe bounded-memory streaming SHA-256 computation (64KB chunks); `CrashRecoveryCoordinator` reconciling `PROMOTION_PENDING` crashes without spurious Git rollbacks), Phase 1B-R1 (Execution Authorization Integrity Review and Correction: unified `ToolExecutionCoordinator` 10-step authorization pipeline governing `ToolExecutionService`, `ToolRegistry.execute`, and all 9 `WorkerAgent` tool invocation sites; fails closed on unauthenticated or forged caller identity; enforces OrgChart role permissions, Reviewer-Class read-only invariants, Skill allowedTools boundaries, Scope & SSRF defenses; keyed secret representation `[REDACTED_<hash8>]`; mutation reset hardening preserving consecutive identical mutations toward stall threshold; LRU eviction protecting active contexts <60s; idempotencyKey deduplication and non-idempotent retry blocking; true cancellation propagation and subprocess cleanup), Phase 1B (Central Tool Execution Cycle & Stall Guardrails: `ToolGuardrailEngine`, cycle detection for periods 2–4, stall repetition threshold, bounded polling, recursion depth cap <= 3), Phase 1A (Production Spatial Invariant Selftests: WorkstationManager, SeatingManager, GroundDetector, KinematicCharacterController, steering whisker deflection, boundary clamping), Phase 0 (Preflight Gate & Reference Architecture Adoption Audit: 7 pinned reference repositories, 3-tier event model, decoupled WAL checkpointing, adaptive resource limits), Assignment 05 (Autonomous Workplace Behavior: Social Intelligence, Recreation, Meetings & Natural Work-Life Transitions), Assignment 04 (Environment Physics, Navigation & Activity Positioning), Assignment 03 (Movement Stabilization), Anthropic Claude Code Real Login, Live Probe & Model Routing Finalization, Design Intelligence Center & Offline Search Suite (Phase 2), Open-Source Reference Cloning & Unified Skill Registry Integration (Phase 1), Agent Harness & Design Intelligence Integration Plan (Phase 0 Audit & Blueprint), Prioritized Google Antigravity Sign-In & Direct OAuth Popup, Obsidian Onyx & Claude Warm Dark Modernization, Native AI Provider Authentication & Connection Suite, Proper Character-to-Chair Seating Requirement, Agent Movement, Routine Scheduling & Walking Animation Bug Fix, Phase F.1 (Workplace Visual Polish & Seating Verification), Phase F (Office Furniture, Seating & Autonomous Workplace Behaviour), Phase E (3D Environment Physics & Character Interaction Overhaul), UI/UX Modernization (Centralized Settings Center & Navigation Redesign), Enterprise Design System, and Phase S.0 completed.
- **Automated Tests**: 52 suites, **585 passed**, 0 failed, 0 skipped (100% pass rate). 1 manual suite (`phaseQ2_secure_runtime_auth.test.ts`), 19 passed, 0 failed. Total: **604 passed** across 53 suites. Native executions: 102 denied, 90 sandboxed, 0 guard violations. Live data, repository docs, repository workspace, and CLI profiles UNCHANGED.
- **Multi-Viewport Visual Audit**: Verified across Desktop (1920x1080), Laptop (1366x768 / 1280x800), Tablet (768x1024), and Mobile (375x812), plus 8 verified Assignment 05 scene captures in `docs/autonomous-workplace/qa/`. Strict Design Freeze preserved (Three.js 3D world, voxel meshes, materials, lighting, camera controls, First-Person mode).
- **Build**: TypeScript `tsc` compiles with 0 errors.
- **Assignment 05 Autonomous Workplace Behavior Highlights**:
  - *Authoritative Workplace Coordinator*: Built `AutonomousWorkplaceManager.ts` wired into `OfficeEngine` with zero parallel controller architecture. Evaluates priorities on a 3-second cycle.
  - *Natural Social Intelligence*: Autonomous peer discovery within $\le 8.0\text{m}$ proximity; polite state-aware rejections (busy, meeting, deep focus $>85$); mutual facing orientation ($\operatorname{atan2}$); context-aware speech bubbles; stationary conversation poses with $12\text{--}25\text{s}$ organic conclusion and $30\text{s}$ peer cooldowns.
  - *Three Calibrated Recreational Destinations*:
    - Tiki Bar: 3 barstools ($y=2.50\text{m}$) + 2 standing slots (capacity 5), favorite drink serving, and graceful overflow fallback to Campfire Lounge.
    - Campfire Lounge: 4 picnic benches + 6 radial campfire circle seats (capacity 10), acoustic guitar ambiance, and vitals recharge ($+20$ energy, $-25$ stress).
    - Beach Volleyball: Sand surface ($y=2.00\text{m}$), net at $x=-24.0\text{m}$, Team West vs Team East slots, alternating ball rallies, point scoring, and celebration cheers.
  - *Meeting Coordination & Preemption*: Urgent tasks ($P_0$) and scheduled meetings ($P_1$) immediately vacate recreational and social slots, route agents to unique conference chairs, and return them cleanly upon adjournment.
  - *Anti-Oscillation Invariants*: Minimum $30\text{s}$ work at desk before breaks, $45\text{s}$ break cooldown, $30\text{s}$ peer conversation cooldown.
  - *Zero Expensive External API Calls*: Deterministic local heuristics for routine chatter and decisions (\$0.00 token cost).
  - *Full Deliverables*: `docs/autonomous-workplace/ARCHITECTURE_AUDIT.md`, `docs/autonomous-workplace/IMPLEMENTATION_REPORT.md`, `tests/phaseAutonomous_workplace.test.ts` (9/9 passed), 8 visual QA captures in `docs/autonomous-workplace/qa/`, and Graphify update (`5,959` nodes, `14,343` edges).
- **Claude Code Connection & Model Routing Finalization Highlights**:
  - *Official CLI & Choice A Authentication*: Detected official `claude` CLI `v2.1.295` at `/home/codespace/nvm/current/bin/claude`. User authenticated via personal Claude Pro account (`loggedIn: true`, `authMethod: "claude.ai"`, `subscriptionType: "pro"`).
  - *Privacy & Sanitization Safeguards*: Masked email addresses and personal organization names (`s***@gmail.com`) across `ClaudeCodeAdapter`, server endpoints, and logs, strictly preventing plaintext token or credential leakage.
  - *Bounded Harmless Live Model Request*: Executed `claude -p "Respond with exactly: CLAUDE_CONNECTED" --permission-prompts none < /dev/null`. Result: Exit code 0, exact output `CLAUDE_CONNECTED`, duration ~5.5s, 0 files modified, 0 tools/shell executions by model. Structured JSON telemetry extracted actual canonical model (`claude-opus-5-5`), usage, and cost (`$0.0043298`).
  - *Operational State & Dynamic Model Catalog*: Marked `claude_code` as `CONNECTED` in `ProviderConnectionManager` with live validation timestamp. Dynamic catalog in `ModelRoutingService` updated available models (`claude-3-5-sonnet-20241022`, `claude-3-5-haiku-20241022`, `claude-3-opus-20240229`, `claude-3-7-sonnet-20250219`) to `available: true`.
  - *Provider Readiness Indicator*: Updated `#badge-claude` and `#claude-status-badge` in `public/index.html` to reflect connected and ready operational state.
  - *Ava Model Routing Verification Without Bypass*: Assigned Ava Stone (`mgr-ava`) to `claude-3-5-sonnet-20241022` under `claude_code` in `ModelRoutingService`. Executed request through Claude provider adapter governed by `ModelRoutingService`: budget evaluation, budget reservation, provider adapter execution, and reservation commit without bypassing governance policies. Verified in test 18 of `tests/phaseNative_auth.test.ts`.
  - *Antigravity Independent Preservation*: Google Antigravity provider credentials, 5-step login stepper, top-nav badge, and settings remain 100% independent and unaffected.
- **Phase 2 Design Intelligence Center Highlights**:
  - *Offline BM25 UI/UX Search Engine*: Integrated `UiUxSearchTool` wrapping `vendor/tools/ui_ux_search/` with offline local datasets across 79+ UI styles (`styles.csv`), 192 color palettes (`colors.csv`), typography font pairings (`typography.csv`, `google-fonts.csv`), and 119+ UX guidelines (`ux-guidelines.csv`).
  - *Command Palette Integration*: Added 5 design commands to `Cmd+K` (`design-styles`, `design-palettes`, `design-typography`, `design-ux`, `design-recommend`) plus navigation shortcut (`nav-design`).
  - *Dedicated Settings Center View*: `#settings-section-design` with domain pills, live search cards, 5-swatch palette previews, typography CSS imports, Do/Don't boxes, and 4-theme preview with WCAG 2.2 AA/AAA contrast ratios (Obsidian 14.8:1, Claude 13.9:1, Midnight 18.2:1, Slate 15.6:1).
  - *Designer Workforce Integration*: Registered Liam Rossi (`worker-designer`, UI/UX Specialist) reporting to Alex Chen (`lead-alex`) with 6 design skills (`ui-design`, `design-system`, `taste-frontend`, `ui-ux-pro-max`, `css-tokens`, `web-design-guidelines`) and tools (`ui_ux_search`, `web_search`, `file_system`).
  - *Governed Proposal & Decision Lifecycle*: Executive Boss requests research → Designer submits proposal → Independent QA Lead (`Marcus Brody`) reviews (`authorId !== reviewerId` enforced) → Boss approves → Decision immutably persisted to `data/design_decisions.json` and logged to `docs/DESIGN_DECISIONS.md`.
  - *Visual QA Evidence*: 7 verified artifacts captured (`design_intelligence_command_palette.png`, `design_intelligence_center_overview.png`, `design_intelligence_style_search_results.png`, `design_intelligence_color_palettes.png`, `design_intelligence_recommendation_card.png`, `design_intelligence_request_task_modal.png`, `design_intelligence_governance_decisions.png`).
- **Agent Harness & Design Intelligence Integration Blueprint Highlights**:
  - *Phase 0 Compatibility Audit Complete*: Comprehensive audit across 10 open-source repositories (`yc-software/minecraft-agent-harness`, `Leonxlnx/taste-skill`, `vercel-labs/agent-skills`, `VoltAgent/awesome-design-md`, `nextlevelbuilder/ui-ux-pro-max-skill`, `morluto/rea`, `pbakaus/impeccable`, `dietrichgebert/ponytail`, `nutlope/hallmark`, `blader/humanizer`).
  - *Living Design & Product Documents*: Established root [`DESIGN.md`](../DESIGN.md) (4 themes, typography, spacing, WCAG 2.2 AA accessibility, reduced-motion, and 3D visual invariants) and [`PRODUCT.md`](../PRODUCT.md) (personas, functional pillars, defensibility metrics, and non-goals).
  - *Master Integration Plan*: Formulated detailed blueprint in [`docs/AGENT_HARNESS_DESIGN_INTELLIGENCE_INTEGRATION_PLAN.md`](./AGENT_HARNESS_DESIGN_INTELLIGENCE_INTEGRATION_PLAN.md) covering:
    - Ground-truth source mappings to `yc-software/minecraft-agent-harness` commit `775d558689f5e4eaa0f1d0d7a320035190b1fce6` (`src/model/session.js`, `src/comms/mailbox-store.js`, `src/comms/plan.js`, `src/sandbox/shell-sandbox.js`, `src/tools/game/runtime.js`, `src/model/session-history.js`).
    - Context-efficient skill discovery with empirical token benchmarks (80.96% reduction manifest-only, 73.97% reduction with single hydrated skill).
    - Unified 3-tier review pipeline integrating Ponytail minimal-diff, Vercel a11y, and Hallmark "The Floor".
    - REA MCP multi-state operational verification (Registered, Installed, Running daemon, Operational with 207 tools verified).
    - `SecureExecutionRuntime` mandated as sole execution authority (unrestricted local shell execution disallowed).
    - Constrained Humanizer skill strictly prohibited from modifying code, logs, or evidence.
    - Role-based authorization matrix across 7 workforce roles.
    - 10-section architecture proposal with Gantt roadmap, threat models, and cost analyses.
- **Prioritized Google Antigravity Sign-In & 5-Step Stepper Highlights**:
  - *Prominent Primary Antigravity Card*: Prominently highlighted in Settings Center → AI Providers (`#provider-card-antigravity`) with primary accent border, subtle violet glow, `PRIMARY (RECOMMENDED)` badge, and prominent sign-in callout banner (`#agy-primary-banner`) with `⚡ Sign in to Antigravity` button (`#btn-agy-signin`).
  - *Top Nav Antigravity Badge & Direct Popup Link*: Top navbar readiness cluster exposes `⚡ ANTIGRAVITY` (`#badge-antigravity`) as the primary CLI provider badge with click-to-sign-in triggering `openAntigravityAuthModal()`.
  - *Claude Code Redirection to Antigravity*: On `#provider-card-claude`, added a notice banner and `⚡ Pop up link for Antigravity ↗` button. When Claude login is triggered, the client seamlessly prioritizes Antigravity and pops up its Google OAuth link instead.
  - *OSC 8 Hyperlink & Control Character Sanitization*: `AuthTerminalService` excludes `[\x00-\x1f]` control codes (including ASCII 7 BEL from terminal OSC 8 hyperlinks), preventing double-URL concatenation and ensuring 100% clean Google OAuth URLs.
  - *Direct Browser Popup (`window.open`)*: Client attempts automatic `window.open` upon detecting `authUrl`, and renders a prominent high-contrast button `Open Google Sign-In ↗`, copy button, and code submission input.
  - *Visual QA Evidence*: Captured in `agy_popup_top_nav_badge.png`, `agy_popup_link_modal.png`, and `agy_popup_settings_claude_card.png`.
- **Obsidian Onyx & Claude Warm Dark Multi-Theme Modernization Highlights**:
  - *Dynamic Theme System*: Supported 4 responsive themes configured through `:root` and explicit `[data-theme="..."]` selectors: `obsidian` (Obsidian Onyx Dark with `#141416` base, `#8b5cf6` vibrant violet accents, and dark onyx card surfaces), `claude` (Anthropic Claude Warm Dark with `#181715` warm charcoal base, `#d97757` terracotta copper accents, and `#f5f4ee` soft warm ivory typography), `midnight` (pure monochrome dark), and `slate` (legacy dark slate).
  - *Unified Reactive Switching*: Integrated with Settings Center dropdown (`#setting-opt-theme`), instant Command Palette (`Cmd+K` -> `Theme: Obsidian`, `Theme: Claude Warm`, etc.), and self-executing `initTheme()` script preventing flash-of-unstyled-content on page reloads.
  - *Full Component Palette Wiring*: Complete styling pass across top workspace switcher, search pill, clock HUD, employee roster, inspector modal, settings 3-pane modal, provider connection cards, and interactive terminal modal.
  - *Preservation Invariant*: Retained 100% of Three.js 3D beach world graphics, procedural voxel characters, lighting, camera presets, and First-Person Boss Mode.
- **Native AI Provider Authentication & In-Browser Terminal Highlights**:
  - *Dedicated Provider Cards*: In Settings Center → AI Providers, implemented dedicated Google Antigravity and Anthropic Claude Code connection cards with real-time CLI status detection, authentic CLI version, account identity, and 11-state badges.
  - *Two-Option Claude Authentication*: Fully supports Option A (CLI subscription with browser OAuth redirection) and Option B (manual Anthropic API key input securely persisted to AES-256-GCM encrypted `CredentialVault`).
  - *Interactive In-Browser PTY Terminal*: Spawned via `#terminal-modal` backed by `AuthTerminalService` and `pty_bridge.py` allowing interactive login commands (`agy auth login`, `claude login`) directly from the web UI.
  - *Zero Token Leakage Invariant*: Guaranteed zero plaintext tokens copied into persistent database files (`data/provider_connections.json` only stores sanitized statuses and timestamps).
- **Proper Character-to-Chair Seating Highlights**:
  - *Pelvis-to-Cushion Elevation*: Ergonomic chair cushion top sits at $y = 0.52\text{m}$ relative to base ($y = 3.32\text{m}$ world). Pelvis joint normalized to $y = 0.52\text{m}$ in sitting postures.
  - *Thigh & Armrest Clearance*: Armrests at $x = \pm 0.28\text{m}$ ($0.50\text{m}$ inner clearance). Lateral thigh splay clamped to $\le 0.04$ rad ($\approx 2.3^\circ$), keeping knee excursion strictly at $|x| \le 0.16\text{m} < 0.25\text{m}$ and eliminating armrest clipping across all seated task animations.
  - *Monitor & Desk Orientation*: Chair positioned at $\vec{P}_{\text{desk}} + (\sin(\text{deskRot}) \cdot 0.85, 0, \cos(\text{deskRot}) \cdot 0.85)$. Facing vector pinned to $\text{deskRot} + \pi$ directly facing desk monitor and keyboard.
  - *1:1 Meeting Room Chair Allocation*: `SeatingPositionResolver` maps meeting participants to dedicated physical chairs facing the conference table center across all 6 meeting rooms.
  - *State Transition Lifecycle*: Smooth $0.6\text{s}$ animated sit-down and stand-up transitions protecting characters from premature movement or poll resets.
  - *Non-Chair Standing Distinction*: Open beach destinations (`volleyball`, `pier_standup`, `beach_exit`) strictly enforce standing `idle` ($y = 0.85\text{m}$ pelvis), preventing agents from sitting on thin air.
- **Agent Movement, Routine Scheduling & Walking Animation Fix Highlights**:
  - *Deterministic Routine Destinations*: Replaced volleyball `Math.random()` with 8 deterministic court slots on sand near $(-24, 1.4, 22)$; fixed non-overlapping seating around collaboration table $(0, 2.8, 3.8)$, pier standup $(0, 3.2, 18)$, and campfire $(20, 2.2, 12)$.
  - *Desk Chair Snapping Fix*: Removed unconditional render-loop snapping to desk chairs for non-workstation agents ($isAtWorkstation = targetPos.distanceTo(chairPos) < 0.6\text{m}$), ending infinite walk-away loops.
  - *Walking Frequency Ground Speed Coupling*: Coupled browser animation frequency to actual ground velocity ($v = \Delta d / \Delta t$) via `this.locomotionPhase`, completely eliminating foot-sliding.
  - *Stationary Walk Glitch Elimination*: Enforced strict stationary guard in `VoxelCharacter` and `CharacterAnimationStateMachine` forcing `effectiveState = 'idle'` whenever $!isMoving$.
  - *Schedule Phase Transition Protection*: In `WorkdayScheduler.ts` and `applyPhasePositions`, protected active workers (`busy` or working on urgent/active tasks) and meeting attendees (`in_meeting`) from routine phase shifts overriding their activity or destination.
  - *Arrival Hysteresis*: Clean stop when $hDist \le 0.18\text{m}$, movement initiates when $hDist > 0.32\text{m}$.
  - *Documentation & Verification*: Detailed in [`AGENT_MOVEMENT_BEHAVIOUR_REPORT.md`](../AGENT_MOVEMENT_BEHAVIOUR_REPORT.md).
- **Phase F.1 Workplace Visual Polish & Seating Verification Highlights**:
  - *Department Downlight Illumination*: 5 warm downlights mounted to overhead rafters over Executive $(0, 5.2, -6)$, Engineering $(-10, 5.2, 0)$, Threat Intel $(10, 5.2, 0)$, SecOps $(0, 5.2, 4)$, and Boardroom $(18, 5.2, -12)$. Circadian lighting balance maintained across midday, dusk, and night.
  - *Unobstructed Camera Presets*: Recalibrated camera views (`overview`, `office`, `cafeteria`, `boardroom`, `engineering`, `research`, `qa`, `manager`) to clear foreground palm fronds and parasols without altering island assets.
  - *Seating Kinematics & Alignment Math*: Initial avatar spawn correctly positions at `station.chairPos` ($x + \sin(\text{deskRot}) \cdot 0.85, 2.8, z + \cos(\text{deskRot}) \cdot 0.85$) with facing angle $\text{deskFacing} = \text{deskRot} + \pi$, ensuring characters face their screens. Routine destination returns directly to chair (`chairPos || deskPos`). Seated employees remain stationary at `distToChair = 0.00\text{m}` with natural typing, reading, and laptop animations.
  - *Ava First-Person Orientation Lock*: In Boss First-Person mode, Ava remains seated in her executive chair ($y=0.52\text{m}$) and swivels to face the Boss without standing upright inside the chair.
  - *Documentation & Verification*: Detailed in [`PHASE_F1_VERIFICATION_REPORT.md`](../PHASE_F1_VERIFICATION_REPORT.md).
- **Phase F Office Furniture, Seating & Autonomous Workplace Behaviour Highlights**:
  - *Modular 3D Furniture Library* ([`src/workplace/ModularFurnitureFactory.ts`](../src/workplace/ModularFurnitureFactory.ts)): 13 procedural voxel builders with matching tropical teak/slate aesthetics (desks, ergonomic chairs, monitors, keyboards, mice, laptops, conference tables, meeting chairs, reception desks, bookshelves, storage cabinets, lounge sofas, whiteboards).
  - *Workstation Allocation System* ([`src/workplace/WorkstationManager.ts`](../src/workplace/WorkstationManager.ts)): 9 dedicated specialist workstations with 1:1 employee assignment invariant, dynamic onboarding allocation, and static obstacle box collider registration with `CollisionManager`.
  - *Seating Management & Mathematical Transforms* ([`src/workplace/SeatingManager.ts`](../src/workplace/SeatingManager.ts)): 30+ physical seats across workstations, 6 conference rooms, and lounge/tiki zones. Strictly enforced single-occupancy invariant and chair-relative transforms ($\vec{P}_{\text{seated}} = \vec{P}_{\text{chair}} + \vec{O}_{\text{seat}}$, $h_{\text{seat}} = 0.52\text{m}$, $\text{yaw} = \text{yaw}_{\text{chair}}$).
  - *Workplace Activity State Machine* ([`src/workplace/WorkplaceActivityStateMachine.ts`](../src/workplace/WorkplaceActivityStateMachine.ts)): Event-driven autonomous state routing (`approaching_workstation`, `sitting_down`, `typing`, `using_laptop`, `reading`, `thinking`, `standing_up`, `heading_to_meeting`, `in_meeting`, `heading_to_break`, `on_break`, `returning_to_workstation`).
  - *Multi-Participant Meeting Coordination* ([`src/workplace/MeetingCoordinationService.ts`](../src/workplace/MeetingCoordinationService.ts)): Physical routing of attendees into 6 3D conference rooms (`room-war-room`, `room-boardroom`, `room-security`, `room-architecture`, `room-threat-intel`, `room-all-hands`), claiming individual chairs without teleportation, and vacating upon conclusion.
  - *Character Kinematics & Strict Seated Invariant* ([`src/character/animation.ts`](../src/character/animation.ts) & [`public/voxel-characters.js`](../public/voxel-characters.js)): Smooth $0.6\text{s}$ cubic Hermite sit/stand transitions, allocation-free forearm/spine kinematics for office tasks, and absolute enforcement of zero translation velocity and zero foot-sliding while seated.
  - *UI Workstation & Posture Observability* ([`public/index.html`](../public/index.html)): Real-time employee inspector badges displaying Workstation ID, Zone, Hardware type, Posture badge, and live activity description.
  - *Documentation & Reports*: Detailed in [`WORKPLACE_BEHAVIOUR_ARCHITECTURE.md`](../WORKPLACE_BEHAVIOUR_ARCHITECTURE.md), [`FURNITURE_AND_WORKSTATION_SPECIFICATION.md`](../FURNITURE_AND_WORKSTATION_SPECIFICATION.md), [`EMPLOYEE_ACTIVITY_STATE_MACHINE.md`](../EMPLOYEE_ACTIVITY_STATE_MACHINE.md), and [`PHASE_F_IMPLEMENTATION_REPORT.md`](../PHASE_F_IMPLEMENTATION_REPORT.md).
- **Phase E 3D Environment Physics & Character Interaction Highlights**:
  - *Decoupled Physics Engine* ([`src/physics/`](../src/physics/)): Modular architecture (`PhysicsWorld`, `CollisionManager`, `GroundDetector`, `EnvironmentBoundaryManager`, `KinematicCharacterController`, `PhysicsDebugRenderer`).
  - *Fixed-Timestep Simulation*: $60\text{Hz}$ ($\text{fixedDelta} = 1/60\text{s}$) physics accumulator with max 5 substeps, eliminating frame-rate dependency across 30, 60, and 120 FPS.
  - *Multi-Tier Ground Height Solver*: Continuous elevation queries for Main Deck ($2.8\text{m}$), Beach Pier ($3.2\text{m}$), Lounge ($2.2\text{m}$), Sand ($1.4\text{m}$), and Meeting Terraces ($2.8\text{m}$), with step-climbing for curbs $\le 0.45\text{m}$.
  - *True Gravity & Ground Snapping*: Downward gravitational acceleration ($g = -18.0\text{ m/s}^2$) with terminal velocity cap ($-24.0\text{ m/s}$) and landing snap.
  - *Spatial Hash Grid Broadphase*: $4.0\text{m}$ buckets ($O(1)$ query) with layer bitmask filtering across all island furniture, workstations, meeting rooms, tiki counter, task board, and railings. Corrected volleyball net coordinates to $(-24.0, 0.4, 22.0)$.
  - *Sliding Normal Deflection*: Tangent vector projection $\vec{v}_{\text{slide}} = \vec{v} - (\vec{v} \cdot \vec{n})\vec{n}$ preventing sticky snagging along obstacle boundaries.
  - *Dynamic Leg Swing Scaling*: Walk animation frequency coupled to horizontal ground speed ($\omega = \omega_{\text{base}} \cdot v_{\text{ground}} / v_{\text{walk}}$), fully eliminating visual foot-sliding.
  - *Autonomous Whisker Steering*: 3 forward sensory whiskers ($0^\circ, \pm 30^\circ$) and multi-character repelling forces ($r < 1.8\text{m}$).
  - *First-Person Boss Mode Invariants*: Eye height $1.55\text{m}$, head-clipping elimination (`headPivot.visible = false` in FP mode), and development-only wireframe debug visualizer (`window.__togglePhysicsDebug()`).
  - *Documentation & Reports*: Detailed in [`ENVIRONMENT_PHYSICS_AUDIT.md`](../ENVIRONMENT_PHYSICS_AUDIT.md), [`PHYSICS_ARCHITECTURE.md`](../PHYSICS_ARCHITECTURE.md), [`CHARACTER_CONTROLLER_SPECIFICATION.md`](../CHARACTER_CONTROLLER_SPECIFICATION.md), [`PHYSICS_TEST_REPORT.md`](../PHYSICS_TEST_REPORT.md), and [`PHASE_E_IMPLEMENTATION_REPORT.md`](../PHASE_E_IMPLEMENTATION_REPORT.md).
- **Centralized Settings Center & Command Palette Highlights**:
  - *Modernized Top Navigation*: Segmented workspace switcher (`Office`, `Workspace`, `Workforce`, `Intelligence`), quick search button (`#global-search-btn` with `⌘K` badge), preserved compact IST clock HUD, live model & budget indicator pill, provider readiness badge cluster, and 100% legacy DOM element retention.
  - *Obsidian-Inspired Settings Center* ([`SETTINGS_CENTER_ARCHITECTURE.md`](../SETTINGS_CENTER_ARCHITECTURE.md), [`SETTINGS_INFORMATION_ARCHITECTURE.md`](../SETTINGS_INFORMATION_ARCHITECTURE.md), [`SETTINGS_IMPLEMENTATION_REPORT.md`](../SETTINGS_IMPLEMENTATION_REPORT.md)): 3-pane responsive layout with left category sidebar, main configuration canvas, and right contextual inspector rail. 12 comprehensive categories across Preferences, AI & Workforce, and Governance. LocalStorage client persistence (`beach_settings_*`) with reactive DOM event bus (`beach:setting_changed`).
  - *Global Command Palette* ([`COMMAND_PALETTE_SPECIFICATION.md`](../COMMAND_PALETTE_SPECIFICATION.md)): Fast `Cmd+K` / `Ctrl+K` command launcher indexing Navigation, Settings, Actions, and Workforce Personnel with continuous arrow key navigation and Enter execution.
- **Enterprise Design System & UI Modernization Highlights**:
  - *Enterprise Design System Tokens* ([`UI_DESIGN_SYSTEM.md`](../UI_DESIGN_SYSTEM.md)): Neutral-dominant zinc/slate surfaces (`--bg-deep`, `--bg-card`, `--bg-popover`, `--bg-muted`, `--border-subtle`, `--border-default`), restrained semantic status colors (sky, emerald, amber, red), 4px modular spacing scale, 6px/8px radii, and Lucide SVG iconography standard.
  - *Reusable Enterprise Component Library* ([`UI_COMPONENT_INVENTORY.md`](../UI_COMPONENT_INVENTORY.md)): Standardized button variants (`.btn-enterprise` in primary, secondary, outline, ghost, destructive), badge variants (`.badge-enterprise`), Tremor-style KPI summary grid, structured decision cards, and confirmation dialogs.
  - *Executive Proposals & Approvals Overhaul* ([`public/index.html`](../public/index.html)): Redesigned `#proposals-modal` into a compact 760px × 82vh executive decision surface with breadcrumb navigation, 4-metric KPI summary grid (Pending Scope, Recruitment Reqs, Active Engagements, Headcount), structured `.decision-card` recruitment recommendations with operational need justification and core competencies tags, consequence warning disclosures, and Lucide SVG iconography.
  - *Two-Step Authorization Gate for Recruitment* ([`public/index.html`](../public/index.html)): Added `#confirm-hire-modal` requiring explicit executive review of candidate details and operational impact (beach deck workstation construction, voxel character spawning, token quota allocation) before provisioning.
  - *Root-Cause Resolution of Learning Telemetry Defect* ([`UI_DESIGN_SYSTEM_AUDIT.md`](../UI_DESIGN_SYSTEM_AUDIT.md)): Diagnosed `"Learning telemetry offline: The string did not match the expected pattern."` as a WebKit / DOMException `SYNTAX_ERR` triggered by unsafe dynamic query selectors (`#<digit>...`). Resolved via literal `document.getElementById()` lookups, safe date formatting, and a resilient error boundary with correlation code reporting (`ERR-TEL-001`).
  - *WCAG 2.2 AA Accessibility*: Visible 2-layer focus rings (`box-shadow: 0 0 0 2px var(--bg-deep), 0 0 0 4px var(--color-ring)`), ARIA dialog attributes (`role="dialog"`, `aria-modal="true"`), and global Escape key modal dismissal.
  - *Verification Reports*: Comprehensive audits and verification documented in [`UI_DESIGN_SYSTEM_AUDIT.md`](../UI_DESIGN_SYSTEM_AUDIT.md), [`UI_DESIGN_SYSTEM.md`](../UI_DESIGN_SYSTEM.md), [`UI_COMPONENT_INVENTORY.md`](../UI_COMPONENT_INVENTORY.md), [`UI_MODERNIZATION_REPORT.md`](../UI_MODERNIZATION_REPORT.md), and [`UI_VISUAL_VERIFICATION_REPORT.md`](../UI_VISUAL_VERIFICATION_REPORT.md).
- **Phase S.0 AI Provider Account Connection & Authentication Center Highlights**:
  - *Provider Auth Adapters* ([`src/connection/`](../src/connection/)): Unified adapters for Google Antigravity (`agy`), Claude Code, and OpenCode with 7 typed connection states and 8-dimension capability matrices.
  - *Credential Vault & Health Monitor*: AES-256-GCM encrypted credential vault with SecretRedactor sanitization and 30s TTL health cache.
  - *REST Endpoints & Validation Persistence*: `/api/connections` endpoints with timestamped validation history in `data/provider_connections.json`.
- **Phase R.1 Production Learning Verification & UI/UX Refinement Highlights**:
  - *Persistent Scheduling Across Restarts* ([`src/learning/ContinuousLearningLifecycle.ts`](../src/learning/ContinuousLearningLifecycle.ts)): Persistent schedule state in `data/learning_schedule.json`. Catch-up sweep executes on startup for overdue sweeps. Background polling timers `.unref()`'d to ensure clean test runner teardown.
  - *Atomic Memory Persistence* ([`src/learning/ThreeLayerMemoryManager.ts`](../src/learning/ThreeLayerMemoryManager.ts) & [`src/learning/KnowledgeAcquisitionService.ts`](../src/learning/KnowledgeAcquisitionService.ts)): Atomic writes using temporary staging files (`.tmp`) and `fs.renameSync` preventing file corruption during process termination.
  - *Employee Privacy Boundaries* ([`src/learning/ThreeLayerMemoryManager.ts`](../src/learning/ThreeLayerMemoryManager.ts)): Privacy fields (`isPrivate`, `ownerEmployeeId`, `restrictedToEmployeeId`, `restrictedDepartments`) strictly enforce employee memory isolation. Employee A cannot read private records of Employee B.
  - *Institutional Memory Prompt Injection & Behavioral Adaptation* ([`src/agents/WorkerAgent.ts`](../src/agents/WorkerAgent.ts) & [`src/providers/MockProvider.ts`](../src/providers/MockProvider.ts)): Worker agents search institutional memory before executing subtasks, injecting relevant guidelines into prompts. Verified via 2 end-to-end experiments: (1) Ingestion of technical crypto guidelines causes workers to transition from naive `===` to `crypto.timingSafeEqual`; (2) Reviewer correction on command injection prompts workers to switch from unsanitized shell concatenation to parameterized `execFile` execution.
  - *Command Center Navigation Modernization* ([`public/index.html`](../public/index.html)): Streamlined 16-button top bar into 5 logical categories (Office, Operations, Intelligence, Organization, Admin) with direct action triggers (Ava, Roster, Stream, Dispatch) and responsive layout handling.
  - *Dedicated Intelligence Center Modal* ([`public/index.html`](../public/index.html)): Added `#intelligence-modal` with 4 operational tabs: (1) Overview & Engine Status, (2) Threat Knowledge Feed, (3) Governed Proposals, (4) Evaluation & Audit History.
  - *Visual & Behavioral Preservation*: Complete preservation of Three.js beach world, voxel characters, lighting, camera presets, and Boss First-Person mode. Preserved all legacy DOM hooks and WebSocket contracts.
  - *Verification Reports*: Comprehensive verification documented in [`docs/PHASE_R1_LEARNING_VERIFICATION.md`](../docs/PHASE_R1_LEARNING_VERIFICATION.md), [`docs/UI_UX_AUDIT.md`](../docs/UI_UX_AUDIT.md), and [`docs/UI_UX_REFINEMENT_REPORT.md`](../docs/UI_UX_REFINEMENT_REPORT.md).
- **Phase R Continuous Learning and Governed Self-Improvement Highlights**:
  - *Authoritative Knowledge Acquisition & Anti-Poisoning* ([`src/learning/KnowledgeAcquisitionService.ts`](../src/learning/KnowledgeAcquisitionService.ts)): Ingestion from authoritative feeds (MITRE CVE, OWASP Top 10, Node.js advisories, TypeScript). SHA-256 deduplication suppresses redundant updates. Zero-width character stripping (`\u200B`, `\u200C`, `\u200D`, `\uFEFF`) and prompt injection neutralization (`IGNORE PREVIOUS INSTRUCTIONS`, permission overrides converted to inert tokens; authoritative verification revoked).
  - *Three-Layer Memory Architecture* ([`src/learning/ThreeLayerMemoryManager.ts`](../src/learning/ThreeLayerMemoryManager.ts)):
    - Episodic Memory: Fast, bounded tool execution and review outcome cache with 5-minute deduplication window.
    - Semantic Memory: Concept-indexed knowledge base with confidence scores, access frequency, verification state, and source tags. Stale knowledge sweeping (`sweepStaleKnowledge()`) transitions items older than 30 days or expired items to `deprecated`.
    - Procedural Memory: Operational playbooks and executable skill definitions (`SKILL.md`).
    - Experience Consolidation: Clusters recurring episodic failures (3+ occurrences) into generalized semantic operational rules.
  - *Experience Learning Engine & Anti-Overfitting Safeguards* ([`src/learning/ExperienceLearningEngine.ts`](../src/learning/ExperienceLearningEngine.ts)): Analyzes `TaskBoard` and `ToolExecutionService` logs. Enforces statistical threshold (`minObservationThreshold: 2`) preventing transient failures or single successes from triggering global policy changes.
  - *Four-Tier Risk Classification & Governance* ([`src/learning/SelfUpdateGovernor.ts`](../src/learning/SelfUpdateGovernor.ts)):
    - Tier 1 (Knowledge): Auto-promoted if score ≥ 85, or promoted by Lead.
    - Tier 2 (Skills): Requires Department Lead or Ava Executive signoff (`mgr-ava`).
    - Tier 3 (Workflows): Requires Ava Executive or Human Boss.
    - Tier 4 (System Code & Security Boundaries): **Strictly requires Human Boss (`boss-user`, role `HUMAN_BOSS`) + Valid Admin API Key (`x-admin-key`)**. Autonomous agent self-modification is strictly prohibited (`Governance Security Violation`).
  - *Ten-Dimension Multi-Metric Evaluation Framework* ([`src/learning/LearningEvaluationEngine.ts`](../src/learning/LearningEvaluationEngine.ts)): Evaluates proposals across accuracy (15%), correctness (15%), code quality (10%), test pass rate (15%), security compliance (15%), skill selection (5%), tool selection (5%), knowledge freshness (10%), cost (5%), and latency (5%). Fail-closed security gate immediately rejects proposals introducing regressions or permission escalations.
  - *Isolated Staging Workspaces & Independent Review* ([`src/learning/ImprovementWorkspaceManager.ts`](../src/learning/ImprovementWorkspaceManager.ts)): Creates sandboxed directories (`workspace/improvements/<proposalId>/`), generates clean unified git patches (`proposal.patch`), and runs independent reviewer audits (`rev-marcus`).
  - *Deterministic Rollback Guarantee*: All promotions record rollback strategies (`memory_evict`, `skill_revert`, `git_revert`) in persistent audit log (`data/learning_history.json`).
  - *UI & Server API Integration*: Added Section C to Command Center `#proposals-modal` (`public/index.html`) with evaluation scores and promotion/rollback controls; added 12 REST endpoints under `/api/learning/*` in `src/server/server.ts`.
  - *Comprehensive Documentation*: Full architecture, governance policy, and evaluation framework documented in [`docs/CONTINUOUS_LEARNING_ARCHITECTURE.md`](../docs/CONTINUOUS_LEARNING_ARCHITECTURE.md), [`docs/SELF_IMPROVEMENT_GOVERNANCE.md`](../docs/SELF_IMPROVEMENT_GOVERNANCE.md), [`docs/LEARNING_EVALUATION_FRAMEWORK.md`](../docs/LEARNING_EVALUATION_FRAMEWORK.md), and [`docs/PHASE_R_IMPLEMENTATION_REPORT.md`](../docs/PHASE_R_IMPLEMENTATION_REPORT.md).
- **Phase Q.2 Secure Execution Runtime & Executive Authorization Highlights**:
  - *Ephemeral Container Sandbox* ([`src/core/SecureExecutionRuntime.ts`](../src/core/SecureExecutionRuntime.ts)): Shell command and test execution (`CommandRunnerTool`) isolated inside ephemeral Docker containers (`alpine:latest`, `node:20-alpine`) with non-root UID 1000:1000, `--cap-drop=ALL`, `--security-opt=no-new-privileges`, read-only rootfs, RAM-backed tmpfs (`/tmp:rw,noexec,nosuid`), resource quotas (`--cpus=1.0`, `--memory=512m`, `--pids-limit=64`), and `--stop-timeout=1` with forced SIGKILL on timeout.
  - *Strict Workspace Confinement*: Host root (`/`), system directories (`/etc`, `/var`, `/home`), repo root (`process.cwd()`), and `/var/run/docker.sock` escapes strictly prohibited. Confinements strictly bounded to task-specific workspaces under `workspace/task-<id>`.
  - *Default-Deny Network Gating*: Container network disabled by default (`--network=none`). Network bridge mode enabled exclusively when authorized by active testing policy (`allowNetwork === true` AND `isAuthorizedActiveTesting === true`).
  - *Automatic Workspace Artifact Discovery*: Files generated in `/workspace` during execution are automatically inventoried and cataloged in `artifacts`.
  - *Cryptographic Executive Authorization* ([`src/core/TrustedExecutiveAuth.ts`](../src/core/TrustedExecutiveAuth.ts)): HMAC-SHA256 signed executive grants (`ExecutiveGrant`) replacing untrusted string tokens (`verifiedBy: 'mgr-ava'`, `unblockedBy: 'boss-user'`) and fake client objects. Replay prevention via consumed nonce tracking, 5-minute TTL, and strict task and action bounding.
  - *Separation of Human Boss & Ava Stone*:
    - `HUMAN_BOSS` (`boss-user`): Requires verified admin API credentials (`x-admin-key`).
    - `AI_EXECUTIVE_MANAGER` (`mgr-ava`): Issued during autonomous executive review in `OfficeEngine`.
  - *Server-Side Route Hardening*: `/api/tasks/:id/unblock` and status update endpoints reject unauthenticated overrides with **403 Forbidden**.
  - *Audit Documentation*: Full architecture and verification register documented in [`docs/PHASE_Q2_EXECUTION_SECURITY.md`](../docs/PHASE_Q2_EXECUTION_SECURITY.md).
- **Phase Q.1 Security Governance & Integration Audit Highlights**:
  - *Reviewer-Class Hardening*: Reviewer agents permanently blocked from shell commands (`command_runner`), mutating filesystem operations (`file_system` write/delete), mutating git operations, authoring security findings, and authorizing engagements. Restricted to explicit read-only tools whitelist.
  - *Fail-Closed Skill Execution*: Tasks requiring unregistered/unknown skills fail closed immediately during tool invocation.
  - *Tool Normalization & Prototype Defense*: Tool names normalized (`.trim().toLowerCase()`), prototype property injection (`__proto__`, `constructor`) blocked, and tool existence in `ToolRegistry` verified before permission checks.
  - *Untrusted Markdown Containment*: Frontmatter cannot declare wildcards (`*`), command runner, or active testing tools.
  - *Operational Authorization Guard*: Active security testing (`port_scan`, active probes) strictly requires an authorized engagement with `activeTestingAuthorized === true` and in-scope targets.
  - *Executive Escalation Anti-Spoofing*: Exact match on Chief Executive identity (`mgr-ava`) and verified authentication context; substring spoofing (`fake-mgr-ava`) and unauthenticated unblocking strictly rejected.
  - *Comprehensive Audit Documentation*: Documented full threat model, vulnerability register, and remediations in [`docs/PHASE_Q1_SECURITY_AUDIT.md`](../docs/PHASE_Q1_SECURITY_AUDIT.md).
- **Phase Q Headcount Integration & Company Skills Highlights**:
  - *Headcount Repository & REA Analysis*: Deep inspection of `cbrock84/headcount` (commit `7d3ddf170a85a67565cbbdcda4e9539d32e5a2c4`, MIT license). Static target analysis of `agent-guard.mjs` using REA (`morluto/rea`) MCP tool `analyze_javascript_application` yielding evidence `ev_fe5f0156e59f1b3a9f299aa9f95a3fc8817e15e63f8f32ceb0dd0ec4bbc5b8bc` with 1,993 AST nodes, 10 findings, and 793 data-flow relations.
  - *Organizational Mapping*: Mapped Headcount's 16 functions into Agent Office's 7 core departments ([`docs/DEPARTMENT_CAPABILITY_MAP.md`](../docs/DEPARTMENT_CAPABILITY_MAP.md)) without bloat or duplication.
  - *Modular Skill Registry Subsystem* ([`src/skills/`](../src/skills/)): Strict architectural decoupling of skill definitions, employee profiles, runtime instances, and task evidence records ([`docs/SKILL_REGISTRY_ARCHITECTURE.md`](../docs/SKILL_REGISTRY_ARCHITECTURE.md)).
  - *Native Skill Portfolio*: 12 core native skills across 4 functional domains (SecOps, Eng, Research, ITOps) with explicit contracts, allowed tools, risk classifications, approval levels, and "Never" invariants ([`src/skills/defaultSkills.ts`](../src/skills/defaultSkills.ts)).
  - *Headcount Markdown SKILL.md Parser*: Support for loading standard `SKILL.md` markdown files with YAML frontmatter, operational instructions, and `## Never` negative constraint parsing.
  - *Reviewer-Class Pattern*: Enforced strictly read-only reviewer agents (`agentClass === 'reviewer'`) barred from active offensive security tools.
  - *Strict Reviewer Independence & Blocking Findings*: Non-overrulable blocking reviewer findings; rejected independent reviews set task status to `blocked`; workers/leads cannot complete blocked tasks without formal Executive resolution (`mgr-ava`).
  - *Tool Execution Boundary*: Bound tool executions to skill's `allowedTools` whenever a task is linked to a skill.
- **Phase P.3 Evidence Integrity & Diagnostic Hook Hardening Highlights**:
  - *Dedicated EvidenceValidator Boundary* ([`src/core/EvidenceValidator.ts`](../src/core/EvidenceValidator.ts)): Fully decoupled evidence validation service injected into `TaskBoard` and `OfficeEngine`.
  - *Symlink Escape Protection & Canonical Realpath Boundary*: Checks initial path containment AND canonical underlying inode via `fs.realpathSync` against approved roots (`process.cwd()`, `os.tmpdir()`, `PersistenceConfig.getDataDir()`). Prevents symlink attacks pointing to `/etc/passwd` or host configuration files. Rejects directories and 0-byte files.
  - *Generic Repository File Shielding*: Existing repo configuration files (`package.json`, `tsconfig.json`, `.gitignore`, `README.md`) cannot substantiate completion unless explicitly targeted by the task or verified by an independent reviewer.
  - *Tool Execution & Finding Cross-Validation*: Validates referenced `executionId` in `ToolExecutionService`, verifies success outcome (`!execution.success` or `execution.error` rejected), checks task and engagement alignment, and rejects generic command runner exit code 0 claiming security proof without substantive output. Validates referenced `findingIds` in `FindingsService`, enforces engagement match, and rejects unapproved, draft, or rejected findings.
  - *Strict Reviewer Independence*: Worker/author cannot verify their own deliverable (`Reviewer Independence Violation`).
  - *Production Diagnostic Hook Removal*: Completely removed `window.__office_ws` and `window.connectWs` from `public/index.html`. End-to-end browser WebSocket reconnects, replays events, and suppresses duplicates naturally via server-side disconnects.
- **Phase P Workflow Intelligence Highlights**:
  - *Trustworthy Evidence Model (Hermes Virtual Office pattern)*: Integrated `EvidenceVerdict` (`proven`, `unproven`, `open`) in `TaskBoard.ts` and `types.ts`. Rejects trivial claims (e.g., "exit 0", "done") or unverified files as proof; verifies physical file existence on disk; enforces strict reviewer independence (`author !== reviewer`).
  - *Reliable WebSocket Event Recovery (Staffroom pattern)*: Monotonic sequence assignment (`seq`), server instance `epoch`, 500-event circular replay buffer, and handshake (`hello` / `resume`) with sequential replay of missed events in exact chronological order without duplicate backend side-effects. Emits `resync_required` on buffer overflow or server epoch mismatch.
  - *Hypothesis-Driven Assessment Pipeline (Fennec pattern)*: Pentest hypothesis lifecycle (`formulated`, `testing`, `needs_info`, `safe`, `confirmed`, `inconclusive`, `dead_end`) in `EngagementService.ts`. Auto-transitions to `needs_info` on tool blockers and `confirmed` on verified non-trivial PoC findings under strict `ScopeValidator` controls.
  - *Visual Presentation*: Zero layout shifts or theme alterations; existing Three.js scene, beach environment, voxel models, lighting, and camera presets preserved under strict Design Freeze. Visual evidence reflection via 3D taskboard markers (`✓ PROVEN EVIDENCE` / `⚠️ UNVERIFIED CLAIM`), halo states (`0x4ade80`, `0xfbbf24`, `0x38bdf8`), and employee inspector metadata.
- **REA Developer Tooling & Diagnostics**:
  - `rea-agents@6.5.0` configured as development MCP server across Antigravity, OpenCode, and Claude Code.
  - MCP Doctor passed 5/5 checks with 207 tools and 6 prompts observed.
  - Bundled `reverse-engineer-anything` skill and references installed in all client skill locations.
  - Standardized research and adoption workflow incorporated into `.antigravity/instructions.md` and `.agents/rules/graphify.md`.
- **Deployment Hardening & Production Security** ([`src/cli/commands.ts`](../src/cli/commands.ts), [`src/server/server.ts`](../src/server/server.ts)):
  - Dynamic `PORT` and `HOST` binding, automatically switching to server mode when `PORT` is set, `NODE_ENV === 'production'`, or running in non-interactive containers (`!process.stdin.isTTY`).
  - Resilient static asset directory resolution falling back to `__dirname/../../public` when cwd differs.
  - Production security middleware (`requireAdminAuth`) protecting sensitive endpoints (`/api/tools/execute`, `/api/engagements/:id/authorize`, `/api/integrations/:id/config`) with `ADMIN_API_KEY`.
- **Command Center & 3D Workspace Readability** ([`public/index.html`](../public/index.html)):
  - Closer, immersive office default camera `(22, 16, 26)` targeting `(0, 3.5, 0)` providing ~2x closer framing of voxel workers and deck desks.
  - Full Island View (`overview` at `(40, 28, 48)` targeting `(0, 4, 0)`) preserved as dedicated preset, with all existing departmental camera presets fully intact.
  - Crisp nocturnal lighting contrast in `EnvironmentManager.keyframes` (`hemiSky: 0x243552`, `officeInt: 1.20`) illuminating character silhouettes and desks without blowing out tropical night aesthetics.
  - High-frequency clock tick noise (`schedule:tick`) excluded from `recentEvents` in [`src/core/OfficeEngine.ts`](../src/core/OfficeEngine.ts) and early-returned in browser WebSocket handler, preserving the real-time IST clock while protecting the live feed from 1-second spam.
  - Telemetry event categorization (`All`, `Tasks`, `Approvals`, `Alerts`, `Chatter`) with interactive filter pills, consecutive deduplication, and 100-event bounded history.
  - Two-level personnel hierarchy: compact roster cards in `#agent-drawer` (avatar, name, level badge, department, title, truthful status pill) delegating deep employee inspection (physiological vitals, mood/pace, routine, persona quirks, 3D focus) to `#employee-inspector-modal`.
  - Responsive top navigation bar organizing primary actions (`👑 Talk to Ava`, `📋 Tasks`, `🛡️ Engagements`, `⚖️ Proposals`, `👥 Roster`, `⚡ Stream`, `🚀 Dispatch`) directly and moving secondary utilities into a styled `⋯ More ▾` glass dropdown menu, eliminating badge crowding.
  - First-Person Boss Mode cleanliness: auto-collapses side drawers and hides camera bar on enter, cleanly restoring previous layout on exit.
  - Persistent drawer preference memory (`localStorage.getItem('beach_roster_collapsed')` and `'beach_telemetry_collapsed'`).
- **Workforce State Mapper & In-World Operations** ([`src/character/WorkforceStateMapper.ts`](../src/character/WorkforceStateMapper.ts)):
  - Authoritative `WorkforceStateMapper.computeVisualState()` maps real backend tasks and employee states into 7 visual representations with halo rings and status badges.
  - Real-time WebSocket (`/ws`) event sync for task assignments, completions, and blockers without tearing down character models.
  - In-world Employee Inspector modal (`#employee-inspector-modal`) accessible via 3D overview/third-person clicks or first-person `[E]` desk interactables.
  - Manager Ava operational query engine (`ManagerAgent.computeGroundedResponse`) answers live questions on workload, blockers, availability, and specific deliverables with truthful 404s.
- **Voxel Character System & First-Person Boss Controller** ([`src/character/`](../src/character/)):
  - Proportionate block characters with explicit joint pivots (head, neck, torso, separate upper/lower arms, separate upper/lower legs, shoes, hair, face features, accessories).
  - Deterministic appearance configuration mapped to stable employee IDs and profiles.
  - 9-state animation machine (`idle`, `walking`, `sitting`, `typing`, `talking`, `collaborating`, `meeting`, `waiting`, `interacting`).
  - True First-Person Boss Controller (`FirstPersonBossController`) with WASD, sprinting (4.5 to 7.5 m/s), mouse-look with pointer lock, ground bounds, obstacle collision, and head-clipping prevention.
  - Typed Interaction Registry (`InteractionRegistry`) for agents, seating, tiki bar, and designated smoking area with contextual HUD prompts (`[E]`) and hysteresis to prevent prompt flickering.
  - Face-to-face Manager Ava dialogue integration with persistent session (`boss-primary`), non-teleporting coordinates, and continuous face-to-face target orientation.
  - Pointer lock safety: automatic pointer lock release and input key reset whenever modals or drawers open, with universal Escape key dismissal.
  - Seating and leisure interactions (loungers, bar stools, non-branded beer prop, smoke particles) strictly decoupled from business tasks.
  - Seamless camera return: `controls.update()` synchronization eliminates OrbitControls snapping when exiting first-person mode or switching presets.
  - Zero per-frame allocations, single Three.js render loop.
- **CLI Tooling Installed & Verified**:
  - `opencode-ai` (`v1.18.35`): global binary `opencode`, live execution verified with token accounting.
  - `@anthropic-ai/claude-code` (`v2.1.295`): global binary `claude`, structured output, truthful unauthenticated detection.
  - `graphify` (`v0.9.82`): AST analysis and clustering CLI.
- **Test Isolation**: Verified zero data mutation in `data/*.json` during test runs via `PersistenceConfig` tmpdir sandboxing.
- **Pre-existing Working Tree Changes**:
  - Trailing newline additions in files (`data/conversations.json`, `src/core/AvaResponseValidator.ts`, `src/core/ConversationManager.ts`, `src/core/ConversationPersistence.ts`, `src/core/SecretRedactor.ts`, `src/character/interaction.ts`, `.antigravity/instructions.md`) preserved.

---

## 2. Architecture & Subsystem Highlights

- **Command Center UX** ([`public/index.html`](../public/index.html)):
  - Top status bar with live provider badges (Gemini, Claude, OpenCode, OmniRouter), real IST clock, and live budget status pill (`$0.00 / $25.00`).
  - Integrations Modal (`#integrations-modal`) for connection tests, credential entry, endpoint configuration, and live model catalog inspection.
  - Budgets Modal (`#budgets-modal`) for monthly and per-task spend caps, premium toggle, and employee reasoning engine assignments.
  - 3D Meeting Rooms: `room-premium-review` (💎 Premium Review Room, budget-controlled) with dedicated camera preset.
- **Integration Adapters** ([`src/integrations/`](../src/integrations/)):
  - [`OpenCodeAdapter`](../src/integrations/OpenCodeAdapter.ts): CLI health check, `opencode models` discovery, bounded workspace execution, output capping, and abort signals.
  - [`ClaudeCodeAdapter`](../src/integrations/ClaudeCodeAdapter.ts): `claude doctor` parsing, Sonnet/Opus model discovery, print mode non-interactive execution (`claude -p`).
  - [`OmniRouterGatewayAdapter`](../src/integrations/OmniRouterGatewayAdapter.ts): OpenAI-compatible HTTP connector (default `http://127.0.0.1:20128/v1`), honest `unavailable` reporting when offline.
  - [`CredentialStore`](../src/integrations/CredentialStore.ts): AES-256-GCM encryption with IV/tag saved to `data/credentials.enc.json`, secret masking (`sk-a...2345`), and memory decryption.
  - [`IntegrationRegistry`](../src/integrations/IntegrationRegistry.ts): Singleton coordinating adapter lifecycles, health reporting, and config persistence (`data/integration_settings.json`).
- **Model Routing & Budget Gating** ([`src/core/ModelRoutingService.ts`](../src/core/ModelRoutingService.ts)):
  - Normalized model catalog across providers with Free vs. Premium tiers.
  - Pre-execution authorization (`evaluateModelExecutionAuthorization`) enforced directly in [`OfficeEngine`](../src/core/OfficeEngine.ts).
  - Tasks never silently fall back to paid inference when caps are reached or premium models are disabled; tasks transition to `awaiting_approval` or `blocked`.
  - Employee and department model assignment overrides with live profile preservation.
- **Executive Assistant**: [`ManagerAgent`](../src/agents/ManagerAgent.ts) handles multi-turn conversation and executive commands.
- **Response Validation**: [`AvaResponseValidator`](../src/core/AvaResponseValidator.ts) sanitizes model output and blocks unauthorized active scans or private/SSRF targets.
- **Session Management**: [`ConversationManager`](../src/core/ConversationManager.ts) & [`ConversationPersistence`](../src/core/ConversationPersistence.ts) manage multi-turn history stored in `data/conversations.json`.
- **Secret Redaction**: [`SecretRedactor`](../src/core/SecretRedactor.ts) removes API keys, bearer tokens, and private keys from prompts, UI, and logs.
- **Tool Execution & Scope**: [`ToolExecutionService`](../src/core/ToolExecutionService.ts) enforces employee role permissions and checks targets against [`ScopeValidator`](../src/core/ScopeValidator.ts).
- **Quality Assurance**: [`FindingsService`](../src/core/FindingsService.ts) enforces the rule that the author cannot peer-review their own finding.

---

## 3. Graphify Knowledge Graph Integration

The repository is indexed using Graphify (v0.9.82).

- **Graph Storage**: `graphify-out/graph.json`, `graphify-out/GRAPH_REPORT.md`, `graphify-out/graph.html`.
- **Exclusions**: Defined in [`.graphifyignore`](../.graphifyignore). Strictly excludes `data/`, `workspace/`, `scratch/`, `node_modules/`, `dist/`, `.env*`.
- **Query Workflow**:
  ```bash
  # Broad question traversal
  graphify query "<question>"

  # Shortest path between components
  graphify path "<ComponentA>" "<ComponentB>"

  # Deep dive into a specific node
  graphify explain "<NodeName>"

  # Update graph after AST code edits (zero API cost)
  graphify update .
  ```

---

## 4. Preflight Checklist for Next Coding Task

Before initiating new features:
1. [ ] **Verify Clean Baseline**: Run `npm test` and `npm run build` to confirm 149 passing tests and zero TypeScript errors.
2. [ ] **Preserve User Changes**: Verify `git status` to ensure preserved user edits remain intact.
3. [ ] **Consult Graphify First**: Use `graphify query` or `graphify path` to understand cross-module relationships before modifying unfamiliar code.
4. [ ] **Read Source Code**: Do not assume the graph replaces reading source files; always inspect implementation files directly.
5. [ ] **Maintain Security Invariants**:
   - Never bypass `ScopeValidator` or `AvaResponseValidator`.
   - Never permit active security testing without explicit Boss authorization.
   - Never allow a finding author to peer-review their own finding.
   - Maintain secret redaction across all new prompts and conversation endpoints.
   - Never leak plaintext API keys from `CredentialStore`.
   - Never silently fall back to paid inference when free inference hits rate limits.
6. [ ] **Maintain Test Isolation**: Always ensure new test suites respect `PersistenceConfig` and do not mutate `data/`.
7. [ ] **Update Knowledge Graph**: After making code changes, run `graphify update .` to keep graph nodes and edges synchronized.
