# Multi-Repository Reference Adoption Implementation Roadmap

**Repository:** `climp-hub/AgentOnTheBeach`  
**Date:** 2026-11-09  
**Author:** Independent Architecture & Security Reviewer (Antigravity)  
**Primary Engineer:** Claude Code  
**Architecture Approver:** ChatGPT  
**Working Baseline:** `d583a004106672fb0e6923b004a0095be2c45973`  
**Implementation Status:** PROPOSED (Read-Only Planning Phase — No commits authorized)  

---

## Executive Summary

This roadmap outlines the phased engineering execution plan for adopting verified architectural patterns from the six audited external reference repositories and the foundation Hermes runtime into **Agent on the Beach**.

Each phase is designed to be **independently testable, backward-compatible, low-risk, and resource-conservative**.

```
+---------------------------------------------------------------------------------------------------------------+
|                                       PHASED ADOPTION ROADMAP SUMMARY                                         |
+-------+------------------------------------------+-----------------------+---------------------+--------------+
| Phase | Focus Subsystem                          | Informing Reference   | Primary Component   | Risk Level   |
+-------+------------------------------------------+-----------------------+---------------------+--------------+
| **0** | Baseline & Invariant Gate                | REA / Test Suite      | testEnvironment.ts  | Zero (Audit) |
| **1** | Tool Cycle/Stall Guardrails & Invariants | hermes-agent / JrX    | ToolExecutionService| Low          |
| **2** | Transactional Event Store & Receipts     | NosytLabs agent-office| CompanyStateService | Low          |
| **3** | Git Worktree Isolation & Auto-Teardown   | ASL agent-office      | ImprovementWorkspace| Medium       |
| **4** | Collaborative Meetings & Transcripts     | JrX hermes-virtual-off| MeetingRoom.ts      | Low          |
| **5** | Swarm Mission Routing & Greenlight Gate  | outsourc-e workspace  | ScopeValidator.ts   | Medium       |
| **6** | Clean-Room Human Correction Promotion    | ajsahni (Concepts)    | ContinuousLearning  | Low          |
| **7** | Low-Resource 2D Lite Mode Fallback       | ASL agent-office      | public/index.html   | Low          |
+-------+------------------------------------------+-----------------------+---------------------+--------------+
```

---

## Phase 0: Prerequisite Verification & Invariant Baselines (Read-Only Gate)

### Objective
Establish preflight verification, confirm test suite baseline, and ensure strict compliance boundaries before code modifications are scheduled.

### Scope & Deliverables
1. **Repository & Working Tree Cleanliness:**
   - Confirm baseline HEAD commit `d583a004106672fb0e6923b004a0095be2c45973`.
   - Verify that all uncommitted development work from previous sessions is preserved.
2. **License Gate Verification:**
   - Enforce clean-room quarantine on `ajsahni/agents-office`. Confirm that zero code, assets, or direct implementations from `ajsahni/agents-office` enter any implementation branch.
3. **Hardware Safety Baseline:**
   - Verify host resource headroom via `ResourceGovernor` (RAM $\ge 10\text{GB}$ available, CPU load $\le 2.0$, disk space $\ge 10\text{GB}$).
4. **Automated Test Baseline:**
   - Run official test runner across existing suites: verify 100% pass rate with zero `liveDataGuard` violations.

---

## Phase 1: Tool Execution Cycle/Stall Guardrails & Invariant Selftests

### 1.1 Objective
Prevent runaway tool loops and verify spatial mechanics by exercising actual production physics and seating classes headlessly.

### 1.2 Implementation Details
* **Component to Extend:** [`src/core/ToolExecutionService.ts`](file:///workspaces/AgentOnTheBeach/src/core/ToolExecutionService.ts).
* **Informing Reference:** `NousResearch/hermes-agent` (`agent/tool_guardrails.py`) and `JuniorXcoder/hermes-virtual-office` (`scripts/selftest.ts`).
* **Source Reuse / License:** MIT License. Permitted.
* **Architecture:**
  - Add `ToolGuardrails` helper inside `ToolExecutionService.ts`:
    - Tracks last 16 tool calls per `executionId`.
    - Detects 3 consecutive identical calls (`STALL_DETECTED`).
    - Detects 2-to-4 call alternating periodicity (`CYCLE_LOOP_DETECTED`).
    - Mutating actions reset stall counters.
  - Implement `tests/phaseInvariant_spatial_selftest.test.ts`:
    - **Production Behavior Verification:** Does NOT merely assert isolated synthetic constants. Directly instantiates production modules: [`src/physics/PhysicsWorld.ts`](file:///workspaces/AgentOnTheBeach/src/physics/PhysicsWorld.ts), [`src/physics/KinematicCharacterController.ts`](file:///workspaces/AgentOnTheBeach/src/physics/KinematicCharacterController.ts), [`src/workplace/SeatingManager.ts`](file:///workspaces/AgentOnTheBeach/src/workplace/SeatingManager.ts), and [`src/workplace/WorkstationManager.ts`](file:///workspaces/AgentOnTheBeach/src/workplace/WorkstationManager.ts).
    - Exercises actual production methods (`resolveSeatingPosition()`, `updateCharacterMovement()`, `checkBoundaries()`).
    - Verifies pelvis elevation ($y=0.52\text{m}$), inward monitor orientation ($\text{deskRot} + \pi$), and boundary collision deflections match live 3D production behavior headlessly.
* **Dependencies:** None (uses existing TypeScript standard library).
* **Security Implications:** Prevents tool-based denial of service and infinite API expenditure.
* **Developer Laptop Resource Implications:** Saves CPU and API costs; tests run in $< 50\text{ms}$ headlessly without WebGL overhead.
* **Regression Tests:**
  - Unit test verifying 3 identical `read_file` calls fail with `STALL_DETECTED`.
  - Unit test verifying alternating `ls` -> `dir` calls fail with `CYCLE_LOOP_DETECTED`.
  - Headless spatial tests verifying actual production seating and collision math across all 9 workstations and 6 meeting rooms.
* **Rollback Strategy:** Feature flag `ENABLE_TOOL_GUARDRAILS = false` in `ToolExecutionService`.

---

## Phase 2: Transactional Event Store & Durable Delivery Receipts

### 2.1 Objective
Guarantee crash-resilient event delivery, exactly-once processing, and seamless WebSocket reconnection without task replay, while maintaining strict separation between transport receipts, domain events, and governance records.

### 2.2 Implementation Details
* **Component to Extend:** [`src/core/CompanyStateService.ts`](file:///workspaces/AgentOnTheBeach/src/core/CompanyStateService.ts) and [`src/server/ws.ts`](file:///workspaces/AgentOnTheBeach/src/server/ws.ts).
* **Informing Reference:** `NosytLabs/agent-office` (`event_store.py`, `opencode_handoff.py`).
* **Source Reuse / License:** MIT License. Permitted.
* **Architecture:**
  - Build `src/core/TransactionalEventStore.ts` with explicit three-tier event classification:
    1. **Ephemeral Delivery Receipts (`delivery_receipts`):**
       - Short-lived transport-level receipts tracking client dispatch, acknowledgement, and deduplication of WebSocket and PTY frames.
       - Subject to bounded circular retention (e.g., 1,000 records or 5MB ring buffer); automatically pruned once acknowledged by the client.
    2. **Durable Domain Events (`domain_events`):**
       - Authoritative state-machine transitions (task lifecycle, employee assignment, routine states).
       - Persisted in structured transactional storage (SQLite WAL under `data/events/events.db`).
       - Retained across restarts to enable deterministic state reconstruction. Pruned ONLY via application-level state snapshots/compaction, never truncated blindly by byte limits.
    3. **Immutable Governance Records (`governance_records`):**
       - Security audit logs, executive HMAC authorization grants (`boss-user` signatures, Ava escalations), independent QA review decisions (`author !== reviewer`), ToolExecution audit records, and security-hold tables.
       - **Strictly NON-PRUNABLE:** Permanent append-only audit trail; excluded from circular truncation and compaction.
  - **Storage Mechanics vs. Application Retention:**
     - SQLite WAL checkpointing (`PRAGMA wal_checkpoint(TRUNCATE)`) is employed strictly as a physical disk I/O management mechanism to flush dirty pages from `.db-wal` into `.db` and prevent file descriptor bloat.
     - **WAL checkpointing is explicitly decoupled from application event retention:** flushing WAL pages does NOT delete or evict domain events or governance records.
  - Wire into WebSocket server (`src/server/ws.ts`):
    - Client transmits `lastSeq` on reconnect; server replays missed domain events.
* **Dependencies:** Built-in Node.js `fs` or `node:sqlite`.
* **Security Implications:** Eliminates event spoofing, ensures tamper-evident audit trails, and guarantees non-repudiation for executive approvals.
* **Developer Laptop Resource Implications:** Negligible: batched atomic disk writes; WAL checkpoints bound physical log size to $< 10\text{MB}$.
* **Regression Tests:**
  - Simulate client disconnect during multi-stage task; reconnect with `lastSeq`; assert missed events received in sequence without re-running task.
  - Assert governance records and domain events survive simulated crash and are never deleted during transport receipt buffer rollover.
* **Rollback Strategy:** Fall back to memory-only event emitter if database initialization fails.

---

## Phase 3: Git Worktree Isolation & Worker Branch Lifecycle

### 3.1 Objective
Eliminate file edit collisions between concurrent autonomous workers by giving each worker an isolated Git worktree governed by dynamic, adaptive host resource limits.

### 3.2 Implementation Details
* **Component to Extend:** [`src/learning/ImprovementWorkspaceManager.ts`](file:///workspaces/AgentOnTheBeach/src/learning/ImprovementWorkspaceManager.ts) and [`src/core/EngineeringReviewService.ts`](file:///workspaces/AgentOnTheBeach/src/core/EngineeringReviewService.ts).
* **Informing Reference:** `AgentSystemLabs/agent-office` (`src/server/worktrees.ts`, `leave-on-merge.ts`).
* **Source Reuse / License:** MIT License. Permitted.
* **Architecture:**
  - Build `src/core/GitWorktreeManager.ts`:
    - `acquireWorktree(employeeId, taskId)` creates branch `worker/<emp>-<task>` at `workspace/worktrees/<emp>-<task>` via `git worktree add`.
    - **Adaptive Concurrency & Resource Budgeting:** Concurrency is NOT treated as an unconditional fixed hardware constant. The maximum allowable active worktrees and worker leases is computed dynamically by `ResourceGovernor`:
      - *Nominal Headroom (Free RAM $\ge 4\text{GB}$, CPU load $< 70\%$):* Up to 2 concurrent worker leases / worktrees admitted.
      - *Constrained Headroom (Free RAM $< 2\text{GB}$ or CPU load $\ge 80\%$):* Adaptively throttled to 1 active worker; secondary requests queue with backpressure.
      - *Critical Pressure (Free RAM $< 1\text{GB}$ or disk $< 2\text{GB}$):* New worktree checkouts fail-closed with `RESOURCE_PRESSURE_BACKPRESSURE`.
    - Confines worker file system tools strictly to the dedicated worktree path.
  - Integrate with `EngineeringReviewService`:
    - Generates unified diffs comparing worktree branch to base.
    - On PR merge or task completion, automatically executes `leave-on-merge`: cleans up worktree via `git worktree remove --force` and deletes the temporary branch.
* **Dependencies:** System `git` CLI (already verified and sandboxed).
* **Security Implications:** Prevents rogue agent edits from spilling into the primary repository or other agents' branches.
* **Developer Laptop Resource Implications:** Shared git object store; consumes $< 25\text{MB}$ per active worktree; dynamic backpressure prevents thermal and RAM exhaustion.
* **Regression Tests:**
  - Verify two concurrent workers editing the same file in separate worktrees do not conflict.
  - Verify `leave-on-merge` leaves zero dangling worktrees or lockfiles.
  - Verify `ResourceGovernor` dynamically rejects/queues worktree creation under synthetic memory pressure.
* **Rollback Strategy:** Revert to existing `mkdtempSync` directory isolation if `git worktree` is unavailable.

---

## Phase 4: Multi-Agent Collaborative Meetings & Structured Transcripts

### 4.1 Objective
Transform physical conference room gatherings into productive, structured deliberations that compile consensus transcripts and decompose tasks.

### 4.2 Implementation Details
* **Component to Extend:** [`src/core/MeetingRoom.ts`](file:///workspaces/AgentOnTheBeach/src/core/MeetingRoom.ts) and [`src/core/AutonomousWorkplaceManager.ts`](file:///workspaces/AgentOnTheBeach/src/core/AutonomousWorkplaceManager.ts).
* **Informing Reference:** `JuniorXcoder/hermes-virtual-office` (`src/lib/hermes/meeting.ts`, `a2a-transcript.ts`).
* **Source Reuse / License:** MIT License. Permitted.
* **Architecture:**
  - Implement 5-phase meeting coordinator in `MeetingRoom.ts`:
    - Seating allocation around meeting table.
    - Agenda announcement by host agent.
    - Round-robin discussion turns with token bounding (max 250 tokens per turn).
    - Transcript synthesis into `docs/meetings/YYYY-MM-DD-<topic>.md`.
    - Action item extraction: parsed tasks automatically registered on `TaskBoard`.
  - Enforce reviewer independence (`author !== reviewer`) during meeting deliberations.
* **Dependencies:** None.
* **Security Implications:** Strict role-based speaking permissions; secret redaction applied to transcripts.
* **Developer Laptop Resource Implications:** Sequential turns prevent concurrent LLM spikes; capped at 4 participants per meeting.
* **Regression Tests:**
  - Run a simulated 3-agent meeting; verify seating orientation, transcript file generation, and action item task creation.
* **Rollback Strategy:** Retain visual seating without automated transcript synthesis.

---

## Phase 5: Swarm Mission Routing & Greenlight Governance Gate

### 5.1 Objective
Enable complex multi-disciplinary mission decomposition while mathematically enforcing that autonomous agents cannot self-approve privileged actions.

### 5.2 Implementation Details
* **Component to Extend:** [`src/core/OrgChart.ts`](file:///workspaces/AgentOnTheBeach/src/core/OrgChart.ts), [`src/core/ScopeValidator.ts`](file:///workspaces/AgentOnTheBeach/src/core/ScopeValidator.ts), and [`src/core/TrustedExecutiveAuth.ts`](file:///workspaces/AgentOnTheBeach/src/core/TrustedExecutiveAuth.ts).
* **Informing Reference:** `outsourc-e/hermes-workspace` (`swarm.yaml`) and `NousResearch/hermes-agent` (`subagent_lifecycle.py`).
* **Source Reuse / License:** MIT License. Permitted.
* **Architecture:**
  - Declarative Swarm Definitions: Define specialist profiles in `src/skills/swarmRoles.ts` (`orchestrator`, `builder`, `reviewer`, `qa`, `researcher`, `strategist`).
  - Mission Decomposition: `ManagerAgent` (Ava) decomposes broad goals into typed DAG subtasks with capability requirements.
  - **Greenlight Gate:**
    - High-risk operations (`git_merge`, `cloud_deploy`, `credential_mutation`, `active_port_scan`) require cryptographic signature from `boss-user`.
    - Neither Ava nor any subagent can sign these grants.
    - Delegation recursion depth hard-capped at 2 (`max_spawn_depth = 2`).
* **Dependencies:** Existing `crypto` HMAC-SHA256 in `TrustedExecutiveAuth.ts`.
* **Security Implications:** Blocks autonomous privilege escalation and unauthorized external scanning.
* **Developer Laptop Resource Implications:** Depth cap strictly prevents fork bombs.
* **Regression Tests:**
  - Attempt to execute a deployment action without a Boss signature; assert execution is rejected with `GREENLIGHT_REQUIRED`.
* **Rollback Strategy:** Immediate fallback to standard single-task execution.

---

## Phase 6: Clean-Room Human Correction Promotion to Standing Rules

### 6.1 Objective
Allow agents to permanently learn and adopt organizational preferences from human feedback without code copying or license contamination.

### 6.2 Implementation Details
* **Component to Extend:** [`src/learning/ContinuousLearningLifecycle.ts`](file:///workspaces/AgentOnTheBeach/src/learning/ContinuousLearningLifecycle.ts) and [`src/learning/ThreeLayerMemoryManager.ts`](file:///workspaces/AgentOnTheBeach/src/learning/ThreeLayerMemoryManager.ts).
* **Informing Reference:** Conceptually inspired by `ajsahni/agents-office` (`learn.mjs`) and `outsourc-e/hermes-workspace` (`gbrain`).
* **Source Reuse / License:** **100% CLEAN-ROOM IMPLEMENTATION.** Sahni.ai code strictly forbidden. Native TypeScript authoring within existing procedural memory architecture.
* **Architecture:**
  - When the Boss or QA Lead revises a task deliverable, the correction is evaluated by `ExperienceLearningEngine`:
    - One-off task corrections stored in Episodic Memory.
    - Generalizable organizational rules evaluated against the 10-dimension evaluation engine.
    - Confirmed rules promoted to Procedural Memory (`procedural_rules.json`).
  - Active rules injected dynamically into prompt assembly (capped at 10 rules per role).
  - Boss can view, edit, or evict standing rules via the Intelligence Center modal (`#intelligence-modal`).
* **Dependencies:** None.
* **Security Implications:** Anti-poisoning filter strips prompt injections and zero-width characters before rule promotion.
* **Developer Laptop Resource Implications:** Minor: adds $< 2\text{KB}$ to prompt context.
* **Regression Tests:**
  - Submit a revision correction; assert it is evaluated, promoted to procedural memory, and present in the worker's subsequent prompt.
* **Rollback Strategy:** 1-click memory eviction restores default procedural rules.

---

## Phase 7: Low-Resource 2D Lite Mode & Mobile Dashboard

### 7.1 Objective
Provide an ultra-lightweight, battery-efficient 2D interface for low-spec laptops, mobile phones, or headless servers where WebGL 3D rendering is unneeded.

### 7.2 Implementation Details
* **Component to Extend:** [`public/index.html`](file:///workspaces/AgentOnTheBeach/public/index.html) and Command Center client.
* **Informing Reference:** `AgentSystemLabs/agent-office` (`src/client/lite.ts`, `lite.html`).
* **Source Reuse / License:** MIT License. Permitted.
* **Architecture:**
  - Implement `/lite` URL route and top-bar toggle:
    - Renders pure HTML5/Tailwind cards displaying active agents, desk assignments, vitals, task status, and interactive terminal logs.
    - Bypasses Three.js scene initialization, texture loading, and 60FPS render loops entirely.
  - Automatic Fallback Trigger:
    - If WebGL is unavailable or frame rate drops below 15 FPS for $> 5\text{s}$, client prompts to switch to 2D Lite mode.
* **Dependencies:** None (uses existing DOM & Tailwind stylesheets).
* **Security Implications:** Same session authentication and authorization controls apply.
* **Developer Laptop Resource Implications:** Saves $> 250\text{MB}$ RAM and reduces GPU utilization to 0%.
* **Regression Tests:**
  - Verify all core operations (approvals, task assignment, terminal log view) function in 2D Lite mode without WebGL.
* **Rollback Strategy:** URL toggle allows instant switching back to 3D mode.

---

## 8. Independent Review Handoff & Authorization Gate

Per the project protocol, **this investigation is strictly read-only**:
- No application source code has been altered.
- No new dependencies have been installed.
- No Git commits or branch modifications have been created.
- All five required architectural documents have been compiled in `docs/reference-adoption/`.

Execution is now halted for independent architectural review and authorization by **Antigravity** (Reviewer) and **ChatGPT** (Approver) before any implementation phase commences.
