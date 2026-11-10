# Multi-Repository Reference Adoption Inventory

**Repository:** `climp-hub/AgentOnTheBeach`  
**Date:** 2026-11-09  
**Author:** Independent Architecture & Security Reviewer (Antigravity)  
**Primary Engineer:** Claude Code  
**Architecture Approver:** ChatGPT  
**Working Baseline:** `d583a004106672fb0e6923b004a0095be2c45973`  
**Inspection Scope:** 6 Primary External References + 1 Foundation Runtime  

---

## Executive Summary

To systematically evolve **Agent on the Beach** into a production-grade, self-learning, self-building, self-developing autonomous AI organization, we conducted an exhaustive, read-only architectural investigation across six external multi-agent virtual office and workspace repositories, alongside the upstream foundation agent runtime (`NousResearch/hermes-agent`).

Every reference project was cloned into an isolated reference root (`/workspaces/references/`) outside the Git workspace to protect repository cleanliness and prevent unintended code importation. Each repository was analyzed for default branch, exact commit SHA, runtime architecture, agent lifecycle, state persistence, memory, 3D rendering approach, backend API contracts, security models, testing strategies, and exact license terms.

```
+---------------------------------------------------------------------------------------------------------------+
|                                    REFERENCE REPOSITORY AUDIT SUMMARY                                         |
+---+--------------------------------------+-------------+------------------------------------------+-----------+
| # | Repository                           | Branch      | Commit SHA                               | License   |
+---+--------------------------------------+-------------+------------------------------------------+-----------+
| 1 | fathah/hermes-office                 | main        | eeb6f31f06c6c9a9f32bf359339fe547d5b92c47 | MIT       |
| 2 | JuniorXcoder/hermes-virtual-office   | main        | 1d23350d7df734b551bea52167d02aeaf23158e2 | MIT       |
| 3 | AgentSystemLabs/agent-office         | main        | 852e2ab28c4f3f31bffdf4b20353bd119c9d3270 | MIT       |
| 4 | ajsahni/agents-office                | main        | 3773c9b6aed6a1d2c3ab2765d113c644261c2019 | RESTRICTED|
| 5 | NosytLabs/agent-office               | main        | aaa2c45f57858dd9015941cb13b2aa0c42462be7 | MIT       |
| 6 | outsourc-e/hermes-workspace          | main        | c631425d8baa933f8c61d8447040f4ec8b5f571c | MIT       |
| 7 | NousResearch/hermes-agent (Found.)   | main        | a5664060c17d85c0cea322d1eaed6bae28f65097 | MIT       |
+---+--------------------------------------+-------------+------------------------------------------+-----------+
```

> [!WARNING]
> **RESTRICTED LICENSE ALERT:** `ajsahni/agents-office` is licensed under PolyForm Noncommercial 1.0.0 with custom additional terms from Sahni.ai (Term 3 explicitly forbids adapting the software to front, drive, or bundle another agent system). No source code, assets, or direct implementations may be copied from `ajsahni/agents-office`. Its inclusion is strictly limited to high-level conceptual product research.

---

## 1. Reference Dossiers

### 1.1 `fathah/hermes-office` (Claw3D)
* **Repository URL:** `https://github.com/fathah/hermes-office`
* **Default Branch:** `main`
* **Inspected Commit SHA:** `eeb6f31f06c6c9a9f32bf359339fe547d5b92c47`
* **Commit Date:** Sat May 30 15:49:27 2026 -0500
* **License:** MIT License (Copyright 2026 Luke The Dev)
* **Declared Version:** `claw3d` v0.1.4

#### Technology Stack & Runtime Dependencies
* **Core Framework:** Next.js 16.1.7 (App Router), React 19.2.3, TypeScript 5.
* **3D & 2D Engine:** Three.js `0.183.2`, `@react-three/fiber` `9.5.0`, `@react-three/drei` `10.7.7`, Phaser `3.90.0` (for retro 2D office view).
* **Networking & Crypto:** WebSocket (`ws` `8.18.3`), `@noble/ed25519` `3.0.0` (cryptographic token signing).
* **Styling & UI:** Tailwind CSS, `clsx`, `lucide-react`, `canvas-confetti`.

#### Directory Tree
```
hermes-office/
├── assets/                  # Packaged skills (assets/skills/<id>/SKILL.md)
├── docs/                    # Architecture, API, and tutorial documentation
├── public/                  # Static textures, fonts, sounds, 3D glTF models
├── scripts/                 # Maintenance, doctor, and cleanup scripts
├── server/                  # Node.js gateway proxy & adapter server
│   ├── access-gate.js       # IP & token access gating
│   ├── demo-gateway-adapter.js # Standalone mock gateway
│   ├── gateway-proxy.js     # WebSocket proxy to OpenClaw
│   ├── hermes-gateway-adapter.js # Multi-agent orchestration adapter
│   ├── index.js             # HTTP/HTTPS entry server
│   ├── network-policy.js    # Network isolation controls
│   └── studio-settings.js   # Local presentation settings
├── src/
│   ├── app/                 # Next.js App Router (/agents, /office, /office/builder)
│   ├── components/          # Shared React UI components
│   ├── features/            # Feature slices (company-builder, retro-office, agents)
│   └── lib/                 # Subsystem modules (agent-state, skills, cron, security)
└── tests/                   # Vitest unit tests & Playwright E2E suites
```

#### Runtime & Orchestration Components
* **Orchestration Pattern:** Gateway-first proxy pattern. Next.js Studio acts as the visualization and interaction shell, while an upstream OpenClaw/Hermes Gateway (`http://localhost:8642`, WebSocket port `18789`) acts as the authoritative system of record for agents, sessions, and executions.
* **Multi-Agent Management (`server/hermes-gateway-adapter.js`):** The primary agent acts as orchestrator and exposes commands:
  - `spawn_agent(name, role, instructions, wipe, continuity, boundaries)`
  - `delegate_task(agent_id, message)`
  - `list_team()`
  - `configure_agent(agent_id, ...)`
  - `dismiss_agent(agent_id)`

#### Agent Lifecycle & State Management
* Agents are dynamically instantiated as distinct 3D character avatars with individual conversation histories, dedicated system prompts, and custom boundaries.
* Sub-agents run concurrently; state changes (idle, thinking, speaking, working) are transmitted over WebSocket frames (`/api/gateway/ws`) and reconciled in browser state.

#### Skills & Memory Implementation
* **Packaged Skills Catalog:** Skills are packaged under `assets/skills/<package-id>/SKILL.md` (e.g. `todo-board`).
* **Gateway Installation (`src/lib/skills/install-gateway.ts`):** Client-safe embedded definitions (`packaged.ts`) install into remote workspaces by temporarily spawning a helper gateway agent that commits files to the agent's filesystem.
* **Triggers & Activation:** Declarative regex and prompt triggers defined in `triggers.ts`.

#### UI & 3D Rendering Approach
* **Dual Viewport System:** Modern 3D office rendered via React Three Fiber / Drei (`/office`), complemented by an optional 2D isometric pixel-art office rendered via Phaser 3 (`/retro-office`).
* **Interactive Office Builder:** Full in-browser layout editor (`/office/builder`) for placing workstations, meeting desks, and props, persisted in `studio-settings.js`.

#### Backend & API Contracts
* Custom Node server terminates `/api/gateway/ws` and proxies to upstream gateway.
* REST endpoints for `/api/studio` settings, `/api/skills` catalog, and health diagnostics.

#### Security & Permission Model
* Server-side authentication token validation with `@noble/ed25519` keypairs.
* Server-enforced network policy (`server/network-policy.js`) blocking unauthorized external network egress.
* Explicit browser/gateway separation: raw filesystem operations belong strictly on the server.

#### Test Strategy
* **Unit Testing:** Vitest (`vitest.config.ts`, `tests/unit/`).
* **End-to-End Testing:** Playwright (`playwright.config.ts`, `playwright.kanban.config.ts`, `tests/e2e/`).
* **Smoke Diagnostics:** `scripts/smoke-dev-server.mjs` and `scripts/claw3doctor.mjs`.

---

### 1.2 `JuniorXcoder/hermes-virtual-office`
* **Repository URL:** `https://github.com/JuniorXcoder/hermes-virtual-office`
* **Default Branch:** `main`
* **Inspected Commit SHA:** `1d23350d7df734b551bea52167d02aeaf23158e2`
* **Commit Date:** Fri Oct 9 15:54:17 2026 +0700
* **License:** MIT License (Copyright 2026 Hermes Virtual Office Contributors)
* **Declared Version:** `hermes-virtual-office` v0.1.0

#### Technology Stack & Runtime Dependencies
* **Core Framework:** Next.js 15.1.0, React 19.0.0, TypeScript 5.7.
* **3D Rendering:** Pure Three.js `0.171.0` (direct canvas rendering without React Three Fiber wrapper overhead).
* **State Management:** Zustand `5.0.2` (atomic selector-driven store).
* **Styling:** Tailwind CSS `4.3.3` with `@tailwindcss/postcss`.

#### Directory Tree
```
hermes-virtual-office/
├── docs/                    # Design, commands, and roadmap specs
├── scripts/
│   └── selftest.ts          # Deterministic invariant self-test suite
├── src/
│   ├── app/                 # Next.js App Router (dashboard, office viewport)
│   ├── components/          # UI modals, telemetry feeds, evidence marks
│   ├── lib/
│   │   ├── api.ts           # Internal HTTP routing
│   │   ├── local-guard.ts   # Local filesystem containment guards
│   │   ├── store.ts         # Zustand UI state store
│   │   ├── hermes/          # Core multi-agent orchestration
│   │   │   ├── a2a.ts       # Agent-to-Agent message routing
│   │   │   ├── a2a-transcript.ts # Meeting transcript compilation
│   │   │   ├── approvals.ts # Human-in-the-loop approval gates
│   │   │   ├── audit.ts     # Attributable audit ledgers
│   │   │   ├── board.ts     # Task board & stuck-agent detection
│   │   │   ├── control.ts   # Emergency stop & action authorization
│   │   │   ├── evidence.ts  # Substantive evidence models ('proven', 'unproven', 'open')
│   │   │   ├── kanban.ts    # Comprehensive task lifecycle management
│   │   │   ├── meeting.ts   # Structured multi-agent conference room sessions
│   │   │   └── selfrepair.ts # Autonomous diagnostics and recovery
│   │   └── office/          # 3D spatial simulation
│   │       ├── anim.ts      # Skeletal and procedural animations
│   │       ├── avatar.ts    # Character mesh generation & textures
│   │       ├── build.ts     # Procedural architectural layout builder
│   │       ├── duty.ts      # Agent duty state machine
│   │       ├── facing.ts    # Trigonometric agent orientation solving
│   │       ├── health.ts    # Real-time workforce vitals & indicators
│   │       ├── layout.ts    # Spatial coordinate mapping
│   │       ├── nav.ts       # Waypoint navigation & obstacle avoidance
│   │       └── scene.ts     # Three.js scene, camera, lighting, render loop
│   └── types/               # TypeScript interfaces
└── PLAN-command-control.md  # Detailed operational specification
```

#### Runtime & Orchestration Components
* **Pure Three.js Direct Rendering:** Direct control of the Three.js scene graph, render loops, and buffer geometries without React reconciler overhead, resulting in high FPS stability.
* **Agent-to-Agent (A2A) Protocols (`src/lib/hermes/a2a.ts`):** Structured point-to-point and broadcast messaging between agents, supporting formal consultations, peer handoffs, and delegation.
* **Collaborative Meeting Engine (`src/lib/hermes/meeting.ts`):** Manages multi-agent conferences in physical meeting rooms:
  - Phase 1: Gathering & seating allocation.
  - Phase 2: Agenda presentation & round-robin turn-taking.
  - Phase 3: Dialogue streaming with real-time markdown transcript generation (`a2a-transcript.ts`).
  - Phase 4: Action item extraction and task assignment.
  - Phase 5: Adjournment and return to assigned workstations.

#### Agent Lifecycle & State Management
* **Duty State Machine (`src/lib/office/duty.ts`):** Strict agent state transitions (`desk_work`, `break_lounge`, `in_meeting`, `patrol`, `emergency_stop`).
* **Vitals & Health (`src/lib/office/health.ts`):** Real-time monitoring of agent health with visual aura colors (nominal green, degraded yellow, stuck red).
* **Emergency Stop (`ESTOP_PATH` in `control.ts`):** Global killswitch immediately halting all executing agent tasks and freezing movement.

#### Skills & Memory Implementation
* **Evidence-Based Deliverable Verification (`evidence.ts`):** Classifies deliverables into three rigorous states: `'proven'`, `'unproven'`, and `'open'`. Imposes batch verification caps to prevent model hallucination flooding.
* **Task Stall & Loop Detection (`board.ts`):** Automated detection of agent thrashing (`LOOP_THRESHOLD`, `STUCK_MINUTES`), automatically generating intervention alerts for human review.

#### UI & 3D Rendering Approach
* **Deterministic Layout Math (`build.ts`, `layout.ts`):** Procedurally generated multi-room office layout with exact Cartesian bounds, wall cutouts, and lighting positions.
* **Orientation Solver (`facing.ts`):** Mathematical $\operatorname{atan2}$ facing solver ensuring seated agents face their monitors and conversing agents face their peers.

#### Backend & API Contracts
* Typed REST routes for task dispatch, approvals, meeting requests, and health summaries.
* File-backed audit logs (`auditPathFor`) maintaining immutable transaction history.

#### Security & Permission Model
* Granular action permission checking (`checkAgentAction` in `control.ts`).
* Actions classified into `read`, `write`, `execute`, and `admin` with strict human approval gates on sensitive operations.
* Containment validation (`local-guard.ts`) blocking symlink escapes.

#### Test Strategy
* **Mathematical Invariant Self-Testing (`scripts/selftest.ts`):** Fast, headless test harness validating spatial dimensions, clearance margins, camera frustums, facing orientations, and permission tables without requiring a browser or mock DOM.

---

### 1.3 `AgentSystemLabs/agent-office`
* **Repository URL:** `https://github.com/AgentSystemLabs/agent-office`
* **Default Branch:** `main`
* **Inspected Commit SHA:** `852e2ab28c4f3f31bffdf4b20353bd119c9d3270`
* **Commit Date:** Thu Oct 8 22:29:02 2026 -0400
* **License:** MIT License (Copyright 2026 AgentSystemLabs)
* **Declared Version:** `agent-office` v0.1.0

#### Technology Stack & Runtime Dependencies
* **Core Framework:** Node.js 20+, TypeScript 5, Vite (Client Build), ES Modules.
* **Terminal & Runtime:** `@lydell/node-pty` `1.2.0-beta.15`, `@xterm/headless` `6.0.0`, `@xterm/xterm`.
* **3D & Multiplayer:** Three.js `0.186.0`, WebSocket (`ws` `8.21.3`), WebRTC Audio/Voice channels.
* **Collaboration:** `@excalidraw/excalidraw` `0.18.1` (in-meeting whiteboards).

#### Directory Tree
```
agent-office/
├── bin/                     # CLI entry executable (agent-office.js)
├── blender/                 # Blender source assets & export scripts
├── deploy/                  # Docker & cloud deployment configurations
├── docs/                    # Architectural guides & protocol specifications
├── src/
│   ├── client/              # Frontend application
│   │   ├── core/            # Scene graph, camera, WebGL renderer
│   │   ├── features/        # Interactive office features
│   │   ├── lite.ts          # 2D Lite fallback for low-resource devices
│   │   ├── lite.html        # Lightweight 2D HTML interface
│   │   ├── main.ts          # 3D viewport bootstrap
│   │   ├── ui/              # Modals, terminals, Kanban boards, changes view
│   │   └── world/           # Meshes, floorplans, lighting, collision grids
│   ├── server/              # Backend server & runtime manager
│   │   ├── accounts.ts      # Authentication & user profile state
│   │   ├── building.ts      # Multi-floor building layout & expansion
│   │   ├── changes.ts       # Git diff inspection & commit generator
│   │   ├── github.ts        # GitHub API, issues, PRs, webhook integration
│   │   ├── leave-on-merge.ts # Automatic worker dismissal upon PR merge
│   │   ├── limits.ts        # Host CPU, memory & worker concurrency governor
│   │   ├── machine.ts       # Hardware monitoring & system metrics
│   │   ├── meetings.ts      # Conference room voice/text coordination
│   │   ├── ptys.ts          # Multi-tenant pseudo-terminal manager
│   │   ├── ptyhost.ts       # Subprocess PTY host runner
│   │   ├── queue.ts         # Priority task dispatch queue
│   │   ├── whiteboard.ts    # Real-time shared Excalidraw whiteboards
│   │   └── worktrees.ts     # Isolated Git worktree lifecycle management
│   └── shared/              # Shared types, protocol schemas, and constants
└── tests/                   # 80+ comprehensive unit test suites
```

#### Runtime & Orchestration Components
* **Git Worktree Isolation (`src/server/worktrees.ts`):** Every worker agent runs inside an isolated, dedicated Git worktree (`git worktree add`). Workers cannot corrupt each other's branch state or the primary working tree.
* **Multi-Tenant PTY Manager (`src/server/ptys.ts`):** Native interactive pseudo-terminals powered by `@lydell/node-pty`. Users can open a live terminal tab for any desk worker, view output in real time via `@xterm/xterm`, and send input.
* **GitHub Integration & PR Lifecycle (`github.ts`, `leave-on-merge.ts`):**
  - Ingests GitHub issues into the office task queue.
  - Assigns workers to branch off, implement changes, and submit PRs.
  - Monitors PR review status via GitHub webhooks.
  - Automatically triggers `leave-on-merge`: the worker celebrates, cleans up its git worktree, and vacates its desk upon PR merge.

#### Agent Lifecycle & State Management
* Workers occupy dedicated desks on a multi-floor layout (`building.ts`, `floor.ts`).
* Desks reflect real-time agent status: idle, typing, compiling, error, waiting on human input.

#### Skills & Memory Implementation
* **Task Queue & Work Delegation (`queue.ts`):** Prioritized task queue managing dispatch across available workers.
* **Change Telemetry (`changes.ts`):** Tracks uncommitted file changes per worktree, formatting live unified diffs for developer inspection.

#### UI & 3D Rendering Approach
* **Cartoon 3D Office:** Stylized Three.js environment with character animations, customizable avatars, and multi-floor elevators.
* **2D Lite Mode (`src/client/lite.ts`, `lite.html`):** Complete 2D non-WebGL fallback view designed for low-power laptops, mobile devices, or headless setups. Displays workers, terminals, and boards with minimal memory and zero GPU consumption.

#### Backend & API Contracts
* WebSocket multiplexer managing terminal data streams, WebRTC signaling, 3D entity positions, and task notifications.
* REST endpoints for GitHub webhooks, workspace administration, and PTY controls.

#### Security & Permission Model
* Sandboxed execution via container jail or isolated worktrees (`jail.ts`).
* Concurrency and resource caps (`limits.ts`) protecting the host machine from out-of-memory crashes.

#### Test Strategy
* Extensive Node.js native test suite: 80+ test files in `tests/` covering `worktrees.test.ts`, `meetings.test.ts`, `machine.test.ts`, `leave-on-merge.test.ts`, and `actions.test.ts`.

---

### 1.4 `ajsahni/agents-office` (Restricted Reference)
* **Repository URL:** `https://github.com/ajsahni/agents-office`
* **Default Branch:** `main`
* **Inspected Commit SHA:** `3773c9b6aed6a1d2c3ab2765d113c644261c2019`
* **Commit Date:** Thu Oct 8 23:29:52 2026 +1300
* **License:** **RESTRICTED** — PolyForm Noncommercial License 1.0.0 with Sahni.ai Additional Terms.
* **Declared Version:** `agents-office` v3.2.1-beta.2

> [!CAUTION]
> **LEGAL INVARIANT & CLEAN-ROOM CONSTRAINT:**
> Sahni.ai Additional Term 3 explicitly states:
> *"You may not adapt Agents Office to drive, display or front another agent system, workforce, platform or product, or bundle it with one, whether it is yours or a third party's."*
> **Enforcement:** Zero lines of code, zero assets, and zero UI components from this repository may be copied, adapted, or incorporated into Agent on the Beach. This review inspects its architectural concepts exclusively for high-level industry benchmarking.

#### Conceptual Architecture & Patterns (Research Only)
* **Johnny Decimal Cognitive Storage (`brain/`):** Organizes agent organizational memory into structured numeric categories:
  - `00-Meta`, `10-Business`, `20-Brand`, `30-Customers`, `40-Marketing`, `50-Emails`, `60-Sales`, `70-Delivery`, `80-Finance`, `90-Operations`.
* **Human Correction Promotion (`learn.mjs`):**
  - When a user rejects or revises a deliverable (`"revise: ..."`), the feedback is logged to `<brain>/feedback/<agent-id>.md`.
  - An LLM evaluator classifies the correction into either a "one-off" task note or a "standing rule".
  - Standing rules are promoted and automatically injected into that agent's system prompt on all subsequent turns, allowing the agent to continuously adapt from human feedback.
* **Isometric Graph Visualization (`graph-build.mjs`, `d3-force`):** Uses D3 force-directed graphs to model knowledge graphs and agent relationship topologies.

---

### 1.5 `NosytLabs/agent-office`
* **Repository URL:** `https://github.com/NosytLabs/agent-office`
* **Default Branch:** `main`
* **Inspected Commit SHA:** `aaa2c45f57858dd9015941cb13b2aa0c42462be7`
* **Commit Date:** Mon Nov 9 10:58:28 2026 -0400
* **License:** MIT License (Copyright 2026 Teknium / Nous Research)
* **Declared Version:** `agent-office-checks` v0.5.0

#### Technology Stack & Runtime Dependencies
* **Backend:** Pure Python 3 (standard library only: `sqlite3`, `hashlib`, `urllib`, `threading`, `json`). Zero external framework dependencies.
* **Frontend:** Dependency-free Vanilla HTML5, CSS3, Canvas (`web/`).
* **Extension:** Native VS Code Webview extension (`vscode/`).

#### Directory Tree
```
nosytlabs-agent-office/
├── claude/                  # Claude CLI observer adapter
├── codex/                   # Codex execution adapter
├── docs/                    # Architecture and protocol specifications
├── gemini/                  # Gemini provider adapter
├── opencode/                # OpenCode integration
├── site/                    # Documentation website
├── tests/                   # Python pytest & Node.js native test suites
├── tools/                   # Asset build & sprite packing tools
├── vscode/                  # VS Code panel extension
├── web/                     # Dependency-free canvas frontend
├── event_store.py           # Transactional SQLite WAL event store
├── event_inbox.py           # Immutable publisher inbox processor
├── opencode_handoff.py      # Durable OpenCode session handoff with receipts
├── progress.py              # Task progress tracking
├── settings_store.py        # Settings persistence
├── state_model.py           # State reconciliation & immutable snapshots
└── task_runner.py           # Subprocess task execution harness
```

#### Runtime & Orchestration Components
* **Transactional Event Store (`event_store.py`):**
  - Publishers write immutable event files into dedicated inboxes (`event_inbox.py`).
  - Consumer commits event effects and receipts transactionally into an SQLite database with Write-Ahead Logging (WAL).
  - Guarantees exactly-once processing: crashes cannot cause event replay or corrupt the shared log.
  - Live checkpoints and bounded circular history (`DEFAULT_HISTORY_LIMIT = 1000`, `DEFAULT_HISTORY_DAYS = 7`, `DEFAULT_HISTORY_MAX_BYTES = 5MB`).
* **Durable Session Handoff (`opencode_handoff.py`):**
  - Connects to an existing local runtime session with persistent operation receipts.
  - Submissions are recorded in a dedicated receipts ledger before dispatch.
  - If a connection drops, a server restarts, or an acknowledgement is lost, the client reconciles against the receipts ledger before retrying, preventing duplicate execution.
  - Enforces conservative concurrency (`MAX_ACTIVE_OPERATIONS = 2`) and loopback-only communication (`127.0.0.1`).

#### Agent Lifecycle & State Management
* Multi-provider agent observer adapters (`claude/`, `gemini/`, `codex/`, `opencode/`) parse streaming CLI telemetry into canonical state events.
* State reconciliation via immutable snapshots (`state_model.py`).

#### Skills & Memory Implementation
* Persistent settings store (`settings_store.py`) and task progress tracking (`progress.py`).
* Usage accounting with strict schema migration and database integrity (`usage.py`).

#### UI & 3D Rendering Approach
* Dependency-free 2D pixel-art isometric canvas (`web/`) with sprite-based characters, furniture, and environmental animations.
* Zero npm runtime dependencies in the frontend for maximum portability and fast loading.

#### Backend & API Contracts
* Lightweight Python HTTP server (`run.py`) exposing transactional SSE event streams and REST dispatch endpoints.

#### Security & Permission Model
* Strict loopback-only binding (`127.0.0.1`); rejects non-local connections.
* Never accepts, stores, or logs raw API credentials in runtime adapters.
* Redacted error summaries: runtime error messages are sanitized before transmission to prevent secret leaks.

#### Test Strategy
* Dual test suite: Python `pytest` for backend event store logic (`pytest.ini`, `conftest.py`) and Node.js native tests for web/vscode panels (`package.json`, 18 test files).

---

### 1.6 `outsourc-e/hermes-workspace`
* **Repository URL:** `https://github.com/outsourc-e/hermes-workspace`
* **Default Branch:** `main`
* **Inspected Commit SHA:** `c631425d8baa933f8c61d8447040f4ec8b5f571c`
* **Commit Date:** Sat Aug 22 01:24:02 2026 -0400
* **License:** MIT License (Copyright 2026 Eric / outsourc-e)
* **Declared Version:** `hermes-workspace` v2.3.0

#### Technology Stack & Runtime Dependencies
* **Core Framework:** React 19, Vite, TanStack Router (`1.166.7`), TanStack Start, TypeScript.
* **Desktop Shell:** Electron (with `electron-builder`).
* **3D & Physics:** `@react-three/fiber` `9.6.1`, `@react-three/drei` `10.7.7`, `@react-three/rapier` `2.2.0` (rigid-body physics!).
* **Editor & UI:** `@monaco-editor/react` `4.7.0`, `@hugeicons/react`, Tailwind CSS 4.

#### Directory Tree
```
hermes-workspace/
├── agents/                  # Specialized agent profiles (orchestrator, builder, qa, reviewer, etc.)
├── docker/                  # Docker Compose configurations
├── electron/                # Electron main and preload processes
├── memory/                  # Episodic and goal-oriented memory logs
│   ├── goals/               # High-level strategic objectives
│   └── swarm/               # Shared swarm knowledge
├── skills/                  # Core agent skills
├── src/
│   ├── components/          # Reusable UI widgets & Monaco editors
│   ├── screens/             # Functional views (agora, swarm, playground, tasks)
│   ├── server/              # Backend gateway & orchestration server
│   ├── stores/              # State management stores
│   └── styles/              # Sci-fi themed CSS design system
├── swarm.yaml               # Declarative multi-agent swarm definition
└── vite.config.ts           # Vite build configuration
```

#### Runtime & Orchestration Components
* **Declarative Swarm Orchestration (`swarm.yaml`):**
  - Defines an autonomous organization of specialized workers: `orchestrator`, `builder`, `qa`, `reviewer`, `strategist`, `ops-watch`, `km-agent`, `researcher`, `maintainer`.
  - Maps explicit skills, preferred task types, and capabilities to each role.
* **Greenlight Governance Gate (`greenlightRequiredFor`):**
  - Formal permission gate mandating explicit human approval for sensitive actions:
    `merge`, `publish`, `destructive`, `external-send`, `credential-change`.
* **Proof Contracts:**
  - Tasks must produce verifiable proof contracts before being marked complete.

#### Agent Lifecycle & State Management
* Agents operate either as standalone specialists or as coordinated swarms under the `orchestrator`.
* Handoffs between agents follow explicit contract schemas.

#### Skills & Memory Implementation
* **Three-Tier Memory Architecture:**
  1. *Daily Episodic Logs (`memory/YYYY-MM-DD.md`):* Timestamped chronological records of agent actions and observations.
  2. *Goal Memory (`memory/goals/`):* Long-term strategic targets and completion metrics.
  3. *Swarm Knowledge (`memory/swarm/`, `gbrain`):* Shared procedural knowledge across workers.

#### UI & 3D Rendering Approach
* High-performance Electron desktop app integrating Monaco Editor for code inspection and a 3D R3F/Rapier physics canvas for spatial workforce representation.

#### Backend & API Contracts
* Local HTTP and WebSocket server (`server-entry.js`) providing real-time streaming to the React client and Electron shell.

#### Security & Permission Model
* Mandatory Human Greenlight Gate for mutating operations.
* Workspace sandboxing isolating agent filesystem mutations.

#### Test Strategy
* Vitest test suites (`vitest run`, `src/router.test.ts`) and smoke tests (`scripts/managed-companion-smoke.mjs`).

---

### 1.7 `NousResearch/hermes-agent` (Foundation Runtime)
* **Repository URL:** `https://github.com/NousResearch/hermes-agent`
* **Default Branch:** `main`
* **Inspected Commit SHA:** `a5664060c17d85c0cea322d1eaed6bae28f65097`
* **Commit Date:** Mon Nov 9 15:33:10 2026 -0500
* **License:** MIT License (Copyright 2025 Nous Research)
* **Declared Version:** `1.0.0` (Derived from `hermes_cli/__init__.py`)

#### Technology Stack & Runtime Dependencies
* **Core:** Python 3.10+, `asyncio`, JSON-RPC 2.0.
* **Protocol:** Agent Client Protocol (ACP) stdio adapter (`acp_adapter/`).
* **Environment:** Pluggable terminal backends (Docker, Local, Modal, Daytona).

#### Key Architectural Findings
* **ACP Stdio Transport (`acp_adapter/entry.py`, `server.py`):** JSON-RPC 2.0 over standard I/O. All application logging is strictly routed to `stderr` with `RedactingFormatter`, keeping `stdout` reserved for protocol frames.
* **Docker Hardening (`tools/environments/docker.py`):** Pluggable container isolation with `--cap-drop ALL`, `--security-opt no-new-privileges`, CPU/memory limits, and PID limits (`--pids-limit 128`).
* **Loop Guardrails (`agent/tool_guardrails.py`):**
  - Distinguishes idempotent tools from mutating tools.
  - Detects consecutive identical calls (`STALL_GUARD_IDENTICAL_CALL_THRESHOLD = 3`).
  - Detects 2-to-4 call alternating cycle loops (`_STALL_GUARD_MAX_CYCLE_PERIOD = 4`) over a 64-call history window.
* **Subagent Lifecycle (`agent/subagent_lifecycle.py`):** Immutable contracts (`SubagentLaunchRequest`, `SubagentHandle`) and depth caps (`max_spawn_depth`) preventing runaway delegation loops.
* **Environment Scrubbing:** Strips Tier-1 secrets (`GH_TOKEN`, bot tokens, remote compute keys) from child processes.

---

## 2. Cross-Repository Invariant & Technology Matrix

| Dimension | `hermes-office` | `hermes-virtual-office` | `agent-office` (ASL) | `agents-office` (Sahni) | `agent-office` (Nosyt) | `hermes-workspace` | `hermes-agent` |
|---|---|---|---|---|---|---|---|
| **Language** | TypeScript / JS | TypeScript | TypeScript | JavaScript (ESM) | Python 3 / JS | TypeScript | Python 3 |
| **Frontend** | Next.js 16 + R3F | Next.js 15 + Three.js | Vite + React 18 | Vanilla + Three.js | Vanilla JS + Canvas | React 19 + R3F | CLI / ACP |
| **3D Engine** | Three.js (R3F) | Pure Three.js | Pure Three.js | Pure Three.js | None (2D Canvas) | Three.js (R3F + Rapier) | Headless |
| **Terminal/PTY**| None | None | Node-PTY + XTerm | None | None | None | Stdio / Docker |
| **Git Worktrees**| None | None | Dedicated Worktrees | None | None | None | Worktree helper |
| **Multi-Agent** | Spawn / Delegate | A2A Protocol & Meetings| Desk PTY Workers | Routines & Teams | Multi-Provider Observer| Declarative Swarm | Subagent Lifecycle |
| **License** | MIT | MIT | MIT | **RESTRICTED** | MIT | MIT | MIT |
| **Adoption Path**| Code / Patterns | Code / Patterns | Code / Patterns | **Concepts Only** | Code / Patterns | Code / Patterns | Core ACP Adapter |
