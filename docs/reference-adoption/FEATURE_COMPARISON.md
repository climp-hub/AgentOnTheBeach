# Multi-Repository Feature Comparison & Subsystem Mapping

**Repository:** `climp-hub/AgentOnTheBeach`  
**Date:** 2026-11-09  
**Author:** Independent Architecture & Security Reviewer (Antigravity)  
**Primary Engineer:** Claude Code  
**Architecture Approver:** ChatGPT  
**Working Baseline:** `d583a004106672fb0e6923b004a0095be2c45973`  

---

## Executive Summary

This document performs an exhaustive cross-reference feature comparison between **Agent on the Beach** and the seven audited reference systems:
1. `fathah/hermes-office`
2. `JuniorXcoder/hermes-virtual-office`
3. `AgentSystemLabs/agent-office`
4. `ajsahni/agents-office` (Concepts only / Restricted)
5. `NosytLabs/agent-office`
6. `outsourc-e/hermes-workspace`
7. `NousResearch/hermes-agent`

The analysis is divided into two parts:
- **Part 1:** Comprehensive 10-Area Feature Comparison (Areas A through J).
- **Part 2:** Audit of Existing Agent on the Beach Subsystems (Implemented, Partial, Duplicated, and Missing).

---

## Part 1: Ten-Area Feature Comparison Matrix

### Area A: Runtime Adapters & Event Observers
*How agent CLIs and LLMs are spawned, observed, and integrated.*

| Repository | Runtime Transport | Spawning Mechanism | Event Observation & Stream Parsing | Process Lifecycle |
|---|---|---|---|---|
| **`hermes-office`** | HTTP / WebSocket | Upstream OpenClaw gateway daemon | WebSocket event frames forwarded through Next.js proxy | Managed by upstream gateway |
| **`hermes-virtual-office`** | Internal TS / REST | Direct state calls to Hermes client | Streaming token deltas, action state callbacks | Managed in-process via Zustand |
| **`agent-office` (ASL)** | PTY / Stdio | `@lydell/node-pty` spawned per desk worker | Real-time terminal byte streams piped to `@xterm/xterm` | Worker process tied to desk lifecycle |
| **`agents-office` (Sahni)** | CLI / SDK | Claude CLI spawned via child process | Streamed stdout/stderr chunks parsed for tool markers | Process per task turn |
| **`agent-office` (Nosyt)** | Loopback HTTP / SSE | Separate background processes | Multi-provider observer parsing JSON logs into canonical events | Decoupled; transactional receipts |
| **`hermes-workspace`** | Electron IPC / WS | Child processes / local Python CLI | Real-time event streams with Monaco editor syncing | Workspace-managed tasks |
| **`hermes-agent`** | JSON-RPC 2.0 stdio (ACP)| `python3 -m acp_adapter.entry` (`shell: false`)| Structured notifications (`session/update`, thoughts, tools)| Formal handshake (`init` -> `new` -> `prompt` -> `cancel`)|
| **`Agent on the Beach`** | **Unified Adapters (ACP, CLI, REST)** | `spawn` with explicit args (`shell: false`) | Unified streaming, SecretRedactor scrubbing, Token accounting | Governed by `ResourceGovernor` leases |

---

### Area B: Agent-to-Agent Communication & Collaborative Meetings
*How autonomous workers converse, share context, and hold conferences.*

| Repository | Direct Messaging (A2A) | Group Meetings | Meeting Transcripts & Outputs | Spatial Meeting Coordination |
|---|---|---|---|---|
| **`hermes-office`** | Delegation via `delegate_task()` | None | Basic chat log | None |
| **`hermes-virtual-office`** | Point-to-point via `a2a.ts` | Multi-agent conferences in `meeting.ts` | Real-time Markdown transcript + Action items | Agents navigate to conference table chairs |
| **`agent-office` (ASL)** | Mention-based chat | Multi-user conference rooms + WebRTC Voice | Chat log + Shared Excalidraw whiteboards | Character seating around conference table |
| **`agents-office` (Sahni)** | Static team groupings | None | None | Visual clustering via D3 force layout |
| **`agent-office` (Nosyt)** | Event inbox messaging | None | Event history log | None |
| **`hermes-workspace`** | Swarm task delegation | Agora collaborative workspace | Task handoff notes & proof contracts | Visual swarm board |
| **`hermes-agent`** | Subagent IPC over threads | Delegation batches | Subagent terminal states | Headless |
| **`Agent on the Beach`** | **Peer proximity discovery ($\le 8\text{m}$)** | **Meeting Room coordination (`MeetingRoom.ts`)**| **Deliverable QA reviews & Markdown summaries** | **6 conference rooms + Executive Beach Deck** |

---

### Area C: Duty State Machines & Movement
*How characters move through their workday between work, rest, and leisure.*

| Repository | Agent State Machine | Movement & Pathfinding | Collision Deflection | Daily Routine Phases |
|---|---|---|---|---|
| **`hermes-office`** | Basic idle / working | Waypoint interpolation | Bounding box checks | None |
| **`hermes-virtual-office`** | `duty.ts` (desk, break, meeting, patrol) | Waypoint navigation (`nav.ts`) | Trigonometric vector deflection | Duty transitions |
| **`agent-office` (ASL)** | Desk sitting / walking / asleep | A* navmesh on floor grid | Grid cell reservation | Work / break / off-duty |
| **`agents-office` (Sahni)** | Working / idle | None (isometric positioning) | None | `routines.mjs` daily schedule |
| **`agent-office` (Nosyt)** | Idle, typing, walking, pet care | 2D tile pathfinding | Tile-based grid collision | Day / night schedule |
| **`hermes-workspace`** | Task-based states | Rapier physics rigid-body | Dynamic physics collision | Task status driven |
| **`hermes-agent`** | Headless state transitions | None | None | None |
| **`Agent on the Beach`** | **`AutonomousWorkplaceManager` (9 states)**| **Spatial Hash Grid + Ground detection** | **Sliding normal deflection + Whisker sensors** | **`WorkdayScheduler` (5 calendar phases)** |

---

### Area D: Project Workspaces, Worktrees & GitHub Integration
*How agents manipulate code, isolate working trees, and interact with version control.*

| Repository | Workspace Isolation | Git Worktrees | GitHub Issues & PRs | Auto-Teardown on Merge |
|---|---|---|---|---|
| **`hermes-office`** | Directory per workspace | None | Basic issue loading | None |
| **`hermes-virtual-office`** | Subdirectory per task | None | Basic task sync | None |
| **`agent-office` (ASL)** | **Dedicated Git worktrees (`worktrees.ts`)**| **`git worktree add` per desk worker**| **Issues, PR creation, comments, webhooks** | **`leave-on-merge.ts` (Auto-cleanup on merge)** |
| **`agents-office` (Sahni)** | Local repository clone | None | Direct commit generation | None |
| **`agent-office` (Nosyt)** | Dedicated session folders | None | None | Manual session cleanup |
| **`hermes-workspace`** | Workspace directories | None | GitHub action dispatch | None |
| **`hermes-agent`** | Pluggable container / local dir | Subagent worktree helper | Git tools | None |
| **`Agent on the Beach`** | **`ImprovementWorkspaceManager` (temp dirs)**| **Partial (ad-hoc git commands via `GitTool`)** | **`EngineeringReviewService` (PR review gates)**| **Missing (Manual desk vacancy)** |

---

### Area E: Persistent Memory & Skill Evolution
*How agents remember knowledge, learn from experience, and acquire new skills.*

| Repository | Memory Tiers | Human Feedback Adaptation | Skill Format | Skill Discovery & Distribution |
|---|---|---|---|---|
| **`hermes-office`** | OpenClaw session memory | None | `assets/skills/<id>/SKILL.md` | In-app Marketplace (`catalog.ts`) |
| **`hermes-virtual-office`** | Audit logs & Kanban state | None | Evidence markers | In-memory verification |
| **`agent-office` (ASL)** | Persistent SQLite state | Terminal feedback | Scripted actions | In-repo actions |
| **`agents-office` (Sahni)** | Johnny Decimal `brain/` | **Correction classification (`learn.mjs`)**| `SKILLS.md` instruction files | Local filesystem |
| **`agent-office` (Nosyt)** | Transactional SQLite WAL event store | Usage and XP tracking | Skill scripts | Local registry |
| **`hermes-workspace`** | **Daily logs + Goals + Swarm (`memory/`)**| Prompt iteration | Declarative skills | `swarm.yaml` mapping |
| **`hermes-agent`** | Session state + User profile | Self-improving skills engine | Python skill modules | Dynamic skill registry |
| **`Agent on the Beach`** | **Three-Layer Memory (Episodic/Semantic/Proc)**| **`ContinuousLearningLifecycle` (4-tier risk)**| **Modular `SKILL.md` + Compact Manifests**| **`SkillRegistry` with local hydration** |

---

### Area F: Subagent Orchestration & Durable Checkpoints
*How tasks are decomposed across hierarchies and protected from mid-flight crashes.*

| Repository | Subagent Spawning | Hierarchy & Depth Limits | Durable Checkpoints | Recovery on Restart |
|---|---|---|---|---|
| **`hermes-office`** | `spawn_agent()` gateway command | Single-level subagents | Gateway-owned sessions | Reconnects to gateway |
| **`hermes-virtual-office`** | A2A delegation | Round-robin / Peer-to-peer | In-memory + SQLite audit | `restart-guard.ts` |
| **`agent-office` (ASL)** | Desk worker spawning | Flat workforce across floors | PTY session state | Re-spawns on reload |
| **`agents-office` (Sahni)** | None | Fixed team hierarchy | None | Reads static JSON config |
| **`agent-office` (Nosyt)** | None | Single agent | **SQLite WAL transaction log (`event_store.py`)**| **Full replay from last receipt** |
| **`hermes-workspace`** | Declarative Swarm routing | Mission decomposition | Task state records | Electron state restore |
| **`hermes-agent`** | **`subagent_lifecycle.py`** | **`max_spawn_depth` enforcement** | Checkpoint markers | Session resume |
| **`Agent on the Beach`** | **Lead -> Worker delegation (`OrgChart.ts`)** | **Lead capacity limits + DAG dependencies**| **Atomic JSON files (`.tmp` + rename)** | **Crash recovery in `OfficeEngine`** |

---

### Area G: Hardware Monitoring & Resource Governor
*How system resource limits are measured and enforced to protect the host machine.*

| Repository | Host Resource Monitoring | Concurrency Limits | Backpressure & Rejection | Process Reaping |
|---|---|---|---|---|
| **`hermes-office`** | None | None | None | Managed by gateway |
| **`hermes-virtual-office`** | Health monitoring (aura colors) | Max concurrent meetings | Alert banners | Manual intervention |
| **`agent-office` (ASL)** | **`machine.ts` (Host CPU, RAM, Load)**| **`limits.ts` (Worker caps per machine)**| **Rejects spawns under high load** | **Terminates idle/orphaned PTYs** |
| **`agents-office` (Sahni)** | None | Single active turn | None | Process exit |
| **`agent-office` (Nosyt)** | None | `MAX_ACTIVE_OPERATIONS = 2` | Rejects excess concurrent requests | Immediate exit |
| **`hermes-workspace`** | None | Swarm worker caps | Task queuing | Electron window exit |
| **`hermes-agent`** | Docker cgroups (`cpus`, `memory`, `pids`) | ThreadPool limits | Stdio backpressure | Container pruning |
| **`Agent on the Beach`** | **`ResourceGovernor` (CPU, RAM, Swap, Disk)**| **Per-agent (2) & Org-wide (8) caps** | **Immediate admission rejection** | **`terminateOwnedProcesses()` tracking** |

---

### Area H: Dynamic 3D Office & District Expansion
*How physical space scales as headcount and capabilities grow.*

| Repository | Scene Technology | Spatial Layout Approach | Multi-District / Multi-Floor | Office Editing |
|---|---|---|---|---|
| **`hermes-office`** | Three.js + R3F + Drei | Single room office + Retro 2D | None | In-browser `/office/builder` |
| **`hermes-virtual-office`** | Pure Three.js (Direct Canvas)| Procedural multi-room suite | Multiple rooms (Conference, Lounge, Desk)| Procedural layout math |
| **`agent-office` (ASL)** | Three.js (Vite) | Multi-floor commercial building | Multiple floors with elevators | Static Blender models |
| **`agents-office` (Sahni)** | Three.js Isometric | Single floor isometric room | Single floor | Static layout |
| **`agent-office` (Nosyt)** | 2D HTML5 Canvas | 2D pixel-art office grid | Expandable rooms | Static spritesheet |
| **`hermes-workspace`** | Three.js + R3F + Rapier | Sci-fi command center | Multi-district Agora | Static layout |
| **`hermes-agent`** | Headless | None | None | None |
| **`Agent on the Beach`** | **Pure Three.js (Direct Canvas)** | **3D Tropical Beach + Campus Grounds**| **Multi-room: HQ, Meeting Deck, Tiki, Court** | **Dynamic furniture generator (`src/physics/`)**|

---

### Area I: Human Approvals & Security Governance
*How actions are vetted and protected from privilege escalation.*

| Repository | Approval Routing | Privileged Action Classification | Defense-in-Depth Bounds | Invariant Verification |
|---|---|---|---|---|
| **`hermes-office`** | Gateway approval requests | Tool permissions | Ed25519 token gate | Basic typecheck |
| **`hermes-virtual-office`** | In-app modal approval queue | Action types (read, write, exec, admin) | Symlink containment | **Headless invariant self-test** |
| **`agent-office` (ASL)** | User terminal confirmation | Sandboxed bash commands | Container jail option | Test suites |
| **`agents-office` (Sahni)** | Manual terminal review | Implicit in Claude CLI | None | Unit checks |
| **`agent-office` (Nosyt)** | Durable operation receipts | Read-only vs mutating | Loopback-only (`127.0.0.1`) | Schema constraints |
| **`hermes-workspace`** | **Greenlight Gate (`greenlightRequiredFor`)**| Sensitive actions list | Electron boundary | Smoke tests |
| **`hermes-agent`** | Per-turn approval callback | Idempotent vs Mutating tools | Docker `--cap-drop ALL`, Secret scrub | Evals |
| **`Agent on the Beach`** | **Trusted Executive Grants (HMAC-SHA256)**| **Fail-closed non-self-approval rule**| **SSRF Defense + Container Sandbox + PII Scrub**| **`liveDataGuard` + `nativeExecGuard`**|

---

### Area J: Visual Interfaces, Mobile Support & Workspace Customization
*How users interact across different form factors and personal preferences.*

| Repository | Primary View | Low-Resource / Mobile View | Theme & Customization | Command Palette & HUD |
|---|---|---|---|---|
| **`hermes-office`** | 3D WebGL (Next.js) | 2D Phaser Retro Office | Theme settings | HUD widgets |
| **`hermes-virtual-office`** | 3D Three.js WebGL | Responsive web view | Dark dashboard | Health indicators |
| **`agent-office` (ASL)** | 3D Cartoon WebGL | **Complete 2D Lite Mode (`/lite`)** | Character customizer | In-game modals |
| **`agents-office` (Sahni)** | 3D Isometric WebGL | None | Single theme | None |
| **`agent-office` (Nosyt)** | 2D Canvas Webview | Native lightweight Canvas | Custom spritesheets | VS Code Panel HUD |
| **`hermes-workspace`** | Electron Desktop | None | Sci-fi Dark theme | Monaco Editor tabs |
| **`hermes-agent`** | CLI Terminal | None | Terminal colors | Terminal prompts |
| **`Agent on the Beach`** | **Immersive 3D Beach + First-Person**| **Responsive Mobile / Tablet Web** | **4 Themes (Obsidian, Claude, Midnight, Slate)**| **Global `Cmd+K` + HUD Holograms**|

---

## Part 2: Audit of Existing Agent on the Beach Subsystems

Below is the objective subsystem audit mapping reference capabilities against existing Agent on the Beach source files:

```
+---------------------------------------------------------------------------------------------------------------+
|                                    SUBSYSTEM IMPLEMENTATION AUDIT MATRIX                                      |
+---+---------------------------------+------------------------------------------+-------------+----------------+
| # | Subsystem                       | Key Implementation Source File(s)        | Status      | Classification |
+---+---------------------------------+------------------------------------------+-------------+----------------+
| 1 | OfficeEngine                    | src/core/OfficeEngine.ts                 | Production  | Implemented    |
| 2 | WorkerAgent                     | src/agents/WorkerAgent.ts                | Production  | Implemented    |
| 3 | BaseAgent                       | src/agents/BaseAgent.ts                  | Production  | Implemented    |
| 4 | AutonomousWorkplaceManager      | src/core/AutonomousWorkplaceManager.ts   | Production  | Implemented    |
| 5 | WorkplaceActivityStateMachine   | src/core/AutonomousWorkplaceManager.ts   | Production  | Implemented    |
| 6 | WorkdayScheduler                | src/core/WorkdayScheduler.ts             | Production  | Implemented    |
| 7 | ToolRegistry                    | src/tools/ToolRegistry.ts                | Production  | Implemented    |
| 8 | ToolExecutionService            | src/core/ToolExecutionService.ts         | Production  | Partial        |
| 9 | SecureExecutionRuntime          | src/core/SecureExecutionRuntime.ts       | Production  | Implemented    |
| 10| SkillRegistry                   | src/skills/SkillRegistry.ts              | Production  | Implemented    |
| 11| ModelRoutingService             | src/core/ModelRoutingService.ts          | Production  | Implemented    |
| 12| ThreeLayerMemoryManager         | src/learning/ThreeLayerMemoryManager.ts  | Production  | Implemented    |
| 13| ContinuousLearningLifecycle     | src/learning/ContinuousLearningLifecycle.ts | Production| Implemented    |
| 14| SelfUpdateGovernor              | src/learning/SelfUpdateGovernor.ts       | Production  | Implemented    |
| 15| EngineeringReviewService        | src/core/EngineeringReviewService.ts     | Production  | Partial        |
| 16| Dynamic Organizational Campus   | src/physics/, public/js/office/          | Production  | Implemented    |
| 17| Git Worktree Isolation          | *None*                                   | Proposed    | Missing        |
| 18| Transactional Event Receipts    | *None*                                   | Proposed    | Missing        |
| 19| Mathematical Invariant Selftest | *None*                                   | Proposed    | Missing        |
| 20| 2D Lite Fallback Mode           | *None*                                   | Proposed    | Missing        |
+---+---------------------------------+------------------------------------------+-------------+----------------+
```

### Detailed Subsystem Status Breakdown

#### 1. `OfficeEngine` — `IMPLEMENTED`
* **Current State:** Coordinates core state services, task queues, heartbeat pulses, and engine ticks. Wired cleanly to `AutonomousWorkplaceManager` with zero parallel controller drift.
* **Reference Enhancements:** Can be enriched with a transactional event log (inspired by `NosytLabs/agent-office` `event_store.py`) to guarantee crash-resilient event delivery.

#### 2. `WorkerAgent` & `BaseAgent` — `IMPLEMENTED`
* **Current State:** Implements role-constrained execution, session management, and independent QA boundaries.
* **Reference Enhancements:** Adopt explicit Swarm proof contracts (inspired by `outsourc-e/hermes-workspace`) and dedicated Git worktree assignment (inspired by `AgentSystemLabs/agent-office`).

#### 3. `AutonomousWorkplaceManager` & `WorkplaceActivityStateMachine` — `IMPLEMENTED`
* **Current State:** 3-second cycle coordinator with 9 priority-driven states, peer proximity discovery ($\le 8\text{m}$), natural conversations, and 3 recreational zones (Tiki Bar, Campfire Lounge, Beach Volleyball).
* **Reference Enhancements:** Add formal A2A meeting transcripts (inspired by `JuniorXcoder/hermes-virtual-office` `meeting-a2a.ts`).

#### 4. `WorkdayScheduler` — `IMPLEMENTED`
* **Current State:** Manages 5 calendar phases across the working day (Morning Standup, Focus Execution, Lunch Break, Collaborative Work, Daily Wrapup).
* **Reference Enhancements:** Routine customization and periodic detached cron execution (inspired by `hermes-agent` `cron/`).

#### 5. `ToolRegistry` & `ToolExecutionService` — `PARTIAL`
* **Current State:** Protects both `.get()` and `.execute()` paths with execution wrappers, RBAC validation (`ScopeValidator`), and attributable audit logging.
* **Gap Identified:** Missing cycle loop detection and identical call stall guards (found in `NousResearch/hermes-agent` `tool_guardrails.py`), allowing potential infinite tool loops if an external LLM repeats actions.

#### 6. `SecureExecutionRuntime` — `IMPLEMENTED`
* **Current State:** Docker-based ephemeral container sandbox (`alpine:latest`, `node:20-alpine`), non-root (`1000:1000`), `--cap-drop ALL`, `--security-opt no-new-privileges`, resource quotas (CPU, 512MB RAM, 64 PIDs), default-deny network.

#### 7. `SkillRegistry` — `IMPLEMENTED`
* **Current State:** Local discovery, compact manifests (80.96% token reduction), on-demand instruction hydration, role-based authorization, and runtime mutation freeze.
* **Reference Enhancements:** Packaged skill marketplace catalog (inspired by `fathah/hermes-office`).

#### 8. `ModelRoutingService` — `IMPLEMENTED`
* **Current State:** Routes tasks to model tiers (`free`, `standard`, `premium`) based on budget policies, task criticality, and provider availability (Google Antigravity, Claude Code, OpenCode, Hermes).

#### 9. `ThreeLayerMemoryManager`, `ContinuousLearningLifecycle` & `SelfUpdateGovernor` — `IMPLEMENTED`
* **Current State:** Episodic, semantic, and procedural memory tiers with atomic file persistence. 4-tier risk classification with strict Human Boss authorization for Tier 4 updates.
* **Reference Enhancements:** Human correction promotion from deliverable revisions directly into standing rules (inspired by `ajsahni/agents-office` `learn.mjs` conceptual pattern).

#### 10. `EngineeringReviewService` — `PARTIAL`
* **Current State:** Tracks code changes, runs tests, and enforces reviewer independence (`author !== reviewer`).
* **Gap Identified:** Uses the main repository tree for change tracking. Missing isolated Git worktrees per worker and automatic `leave-on-merge` PR lifecycle (found in `AgentSystemLabs/agent-office`).

#### 11. `Dynamic Organizational Campus` — `IMPLEMENTED`
* **Current State:** Three.js beach office with Spatial Hash Grid physics, continuous collision detection, terrain climbing, voxel characters, 9-state animation machine, First-Person Boss mode.
* **Reference Enhancements:** Headless mathematical invariant selftesting (inspired by `JuniorXcoder/hermes-virtual-office` `scripts/selftest.ts`).

#### 12. `Git Worktree Isolation` — `MISSING`
* **Gap Identified:** In `AgentOnTheBeach`, agents currently operate in shared or temporary directories without dedicated Git worktrees. Adopting `worktrees.ts` from `AgentSystemLabs/agent-office` will isolate every coding worker into its own temporary branch and directory.

#### 13. `Transactional Event Store & Receipts` — `MISSING`
* **Gap Identified:** WebSocket telemetry is published directly without durable disk-backed receipt logging. Adopting `NosytLabs/agent-office` `event_store.py` will guarantee crash-proof event stream replay.

#### 14. `2D Lite Mode Fallback` — `MISSING`
* **Gap Identified:** When running on low-resource machines or mobile viewports without WebGL, the 3D scene can stress GPU/RAM. Adopting the `/lite` pattern from `AgentSystemLabs/agent-office` will provide an ultra-lightweight 2D interface.
