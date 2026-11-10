# Multi-Repository Integration Architecture Specification

**Repository:** `climp-hub/AgentOnTheBeach`  
**Date:** 2026-11-09  
**Author:** Independent Architecture & Security Reviewer (Antigravity)  
**Primary Engineer:** Claude Code  
**Architecture Approver:** ChatGPT  
**Working Baseline:** `d583a004106672fb0e6923b004a0095be2c45973`  

---

## Executive Summary

This architecture specification details the concrete design for evolving **Agent on the Beach** into a self-learning, self-building, self-developing autonomous AI organization by selectively adopting verified patterns from the audited reference systems.

Rather than importing heavyweight monolithic frameworks (e.g. Next.js, Electron, Rapier physics, Excalidraw), this design follows the **Minimal Dependency / Native Extension Principle**: extracting the core mathematical, protocol, and isolation patterns into lightweight, type-safe modules that cleanly extend existing Agent on the Beach subsystems.

Every proposed capability incorporates strict **Developer Laptop Resource Conservation** defaults and **Fail-Closed Security Invariants**.

---

## 1. System Target Architecture

```mermaid
flowchart TD
    subgraph UI_Tier ["Visual & Interaction Tier"]
        HUD["3D Beach Campus (Three.js Canvas)"]
        FP["First-Person Boss Controller"]
        LITE["2D Lite Viewport (/lite - Fallback)"]
        PAL["Global Cmd+K Palette"]
    end

    subgraph Governance_Tier ["Security & Governance Boundary"]
        TEA["TrustedExecutiveAuth (HMAC-SHA256)"]
        GLG["Greenlight Governance Gate (Non-Self-Approval)"]
        SV["ScopeValidator (CIDR / RBAC)"]
        SR["SecretRedactor (PII / Tier-1 Scrubbing)"]
    end

    subgraph Core_Tier ["Core Orchestration & Organization"]
        OE["OfficeEngine (Heartbeat & Tick Loop)"]
        TES["Transactional Event Store (Durable Receipts)"]
        AWM["AutonomousWorkplaceManager (9 States)"]
        WDS["WorkdayScheduler (5 Workday Phases)"]
        MRM["MeetingRoom Coordinator (Structured A2A)"]
    end

    subgraph Workforce_Tier ["Autonomous Workforce & Swarm"]
        AVA["Ava Stone (ManagerAgent / Orchestrator)"]
        LEADS["Team Leads (Alex, Marcus, etc.)"]
        WORKERS["Specialist Workers (Coder, SecOps, QA)"]
        SWARM["Swarm Mission Routing & Proof Contracts"]
    end

    subgraph Execution_Tier ["Execution & Sandbox Boundary"]
        RG["ResourceGovernor (CPU / RAM / Swap / PIDs)"]
        GWT["Git Worktree Manager (Worker Isolation)"]
        TXS["ToolExecutionService (Stall & Cycle Guards)"]
        SER["SecureExecutionRuntime (Docker Container)"]
    end

    subgraph Learning_Tier ["Cognitive & Self-Improvement Engine"]
        CLL["ContinuousLearningLifecycle"]
        TLM["ThreeLayerMemoryManager (Episodic/Semantic/Proc)"]
        SUG["SelfUpdateGovernor (4-Tier Risk Gate)"]
        HCP["Human Correction Promotion (Standing Rules)"]
    end

    UI_Tier <--> Governance_Tier
    Governance_Tier <--> Core_Tier
    Core_Tier <--> Workforce_Tier
    Workforce_Tier --> Execution_Tier
    Execution_Tier --> Learning_Tier
    Learning_Tier --> Core_Tier
```

---

## 2. Detailed Adoption Architectural Decisions

### Pillar 1: Git Worktree Isolation & Worker Branch Lifecycle
* **Why it improves Agent on the Beach:**  
  Currently, worker agents performing code refactoring or bug fixes operate in temporary directories or directly against the working tree. When multiple autonomous agents code concurrently, file conflicts and git index corruption occur. Adopting Git Worktrees gives each employee a completely isolated branch, disk directory, and git index.
* **Informing Reference:** `AgentSystemLabs/agent-office` (`src/server/worktrees.ts`, `leave-on-merge.ts`).
* **Existing Component to Extend:** [`src/learning/ImprovementWorkspaceManager.ts`](file:///workspaces/AgentOnTheBeach/src/learning/ImprovementWorkspaceManager.ts) and [`src/core/EngineeringReviewService.ts`](file:///workspaces/AgentOnTheBeach/src/core/EngineeringReviewService.ts).
* **Code Reuse / License:** MIT License (AgentSystemLabs). Full permission to adapt worktree lifecycle algorithms.
* **Architecture Design:**
  - `WorktreeManager.createWorktree(employeeId, taskId, baseBranch)`:
    Executes `git worktree add -b worker/<emp>-<task> workspace/worktrees/<emp>-<task> HEAD`.
  - The worker agent is confined to `workspace/worktrees/<emp>-<task>` for all file reads and writes.
  - Upon task completion, `EngineeringReviewService` reviews the branch diff against base.
  - Upon Boss/QA approval and merge: `leave-on-merge` automatically triggers `git worktree remove --force` and deletes the branch, freeing desk and disk space.
* **Security Implications:** Eliminates cross-worker contamination and prevents untrusted agent code from modifying files outside its assigned worktree.
* **Developer Laptop Resource Implications:** Git worktrees share the underlying `.git` object store, consuming only working-copy disk space (typically 10–20MB) rather than cloning full repositories. Bounded to a maximum of 2 concurrent worktrees on a developer laptop.
* **Regression Tests:** Assert that worktree files cannot traverse outside the assigned branch directory; assert that worktree cleanup leaves zero orphan directories or dangling branches.

---

### Pillar 2: Transactional Event Store & Durable Delivery Receipts
* **Why it improves Agent on the Beach:**  
  Currently, real-time WebSocket events and telemetry are published transiently in memory. If a client disconnects, restarts, or crashes during a long-running multi-agent task, events are lost, requiring manual investigation. Adopting a transactional receipt store guarantees exactly-once event delivery, crash-resilient session resumption, and permanent governance auditing.
* **Informing Reference:** `NosytLabs/agent-office` (`event_store.py`, `opencode_handoff.py`).
* **Existing Component to Extend:** [`src/core/CompanyStateService.ts`](file:///workspaces/AgentOnTheBeach/src/core/CompanyStateService.ts) and [`src/server/ws.ts`](file:///workspaces/AgentOnTheBeach/src/server/ws.ts).
* **Code Reuse / License:** MIT License (Teknium / Nous Research). Permitted.
* **Architecture Design:**
  - Implements a lightweight, zero-dependency `TransactionalEventStore` with strict three-tier event separation:
    1. **Ephemeral Delivery Receipts (`delivery_receipts`):** Short-lived transport-level receipts tracking client dispatch, acknowledgement, and deduplication of WebSocket and PTY frames. Subject to bounded circular retention (e.g. 1,000 receipts / 5MB ring buffer); automatically pruned once acknowledged by the client.
    2. **Durable Domain Events (`domain_events`):** Authoritative state-machine transitions (task lifecycle, employee assignment, routine states) stored in transactional SQLite WAL (`data/events/events.db`). Retained across restarts for state reconstruction, pruned only via application-level state snapshots.
    3. **Immutable Governance Records (`governance_records`):** Security audit logs, executive HMAC authorization grants (`boss-user` signatures, Ava escalations), independent QA review decisions (`author !== reviewer`), ToolExecution audit records, and security-hold tables. **Strictly non-prunable:** permanent append-only audit trail; excluded from circular truncation.
  - **Storage Mechanics vs. Application Retention:**
    - SQLite WAL checkpointing (`PRAGMA wal_checkpoint(TRUNCATE)`) is employed strictly as a physical disk I/O management mechanism to flush dirty pages from `.db-wal` into `.db` and prevent file descriptor bloat.
    - **WAL checkpointing is explicitly decoupled from application event retention:** flushing WAL pages does NOT delete or evict domain events or governance records.
  - On WebSocket reconnect, the client provides `lastSeenSeq`; the server replays missed domain events without re-executing tasks.
* **Security Implications:** Receipts provide tamper-evident, attributable audit trails linking every action to an `employeeId` and `taskId`. Sensitive credentials remain strictly excluded from event payloads via `SecretRedactor`.
* **Developer Laptop Resource Implications:** SQLite WAL mode uses minimal CPU and single-digit megabytes of RAM. Checkpointing bounds physical log size to $< 10\text{MB}$.
* **Regression Tests:** Simulate a server process kill mid-task; verify on restart that the pending operation is reconciled without duplicating task execution. Assert governance records are never deleted during transport receipt buffer rollover.

---

### Pillar 3: Multi-Agent Collaborative Meetings & Structured Transcripts
* **Why it improves Agent on the Beach:**  
  While Agent on the Beach currently coordinates physical movement to conference rooms (`MeetingRoom.ts`), the in-meeting interaction is largely a state placeholder. Adopting the collaborative conference engine enables structured multi-agent discussions with turn-taking, consensus building, and automatic Markdown deliverable generation.
* **Informing Reference:** `JuniorXcoder/hermes-virtual-office` (`src/lib/hermes/meeting.ts`, `a2a-transcript.ts`).
* **Existing Component to Extend:** [`src/core/MeetingRoom.ts`](file:///workspaces/AgentOnTheBeach/src/core/MeetingRoom.ts) and [`src/core/AutonomousWorkplaceManager.ts`](file:///workspaces/AgentOnTheBeach/src/core/AutonomousWorkplaceManager.ts).
* **Code Reuse / License:** MIT License (Hermes Virtual Office Contributors). Permitted.
* **Architecture Design:**
  - 5-Phase Meeting Protocol:
    1. *Call & Seating:* Chair allocation in one of the 6 conference rooms or Beach Deck.
    2. *Agenda & Context:* Host agent (Lead or Ava) posts the meeting objective.
    3. *Round-Robin Deliberation:* Participating specialist agents (e.g. Coder, QA Lead, SecOps) contribute structured speaking turns bounded by 250 tokens per turn.
    4. *Transcript & Consensus:* Real-time compilation into a timestamped transcript (`docs/meetings/YYYY-MM-DD-<topic>.md`).
    5. *Action Item Extraction:* Decisions automatically decompose into actionable tasks on `TaskBoard`.
* **Security Implications:** Reviewer independence invariant (`author !== reviewer`) is strictly maintained during QA review meetings.
* **Developer Laptop Resource Implications:** In-meeting speech turns use local heuristics or lightweight model tiers (`free` / `standard`), strictly avoiding parallel unmetered API calls. Bounded to a maximum of 4 participants per meeting.
* **Regression Tests:** Verify meeting chair allocation math ($deskFacing = deskRot + \pi$), round-robin turn progression, and action item emission.

---

### Pillar 4: Headless Mathematical Invariant Self-Testing
* **Why it improves Agent on the Beach:**  
  Currently, verifying 3D spatial properties (character seating height, collision bounds, chair-desk facing angles, raycasting targets) requires launching heavy Playwright browser instances with WebGL emulation. Adopting headless mathematical invariant testing allows checking spatial correctness in milliseconds on every CI/test run without a browser.
* **Informing Reference:** `JuniorXcoder/hermes-virtual-office` (`scripts/selftest.ts`).
* **Existing Component to Extend:** `tests/` test infrastructure (new suite `tests/phaseInvariant_spatial_selftest.test.ts`).
* **Code Reuse / License:** MIT License. Permitted.
* **Architecture Design:**
  - Mathematically checks coordinate geometry, bounding boxes, and clearances:
    - *Seating Height Invariant:* Asserts agent pelvis $y$-coordinate matches chair cushion ($y = 0.52\text{m} \pm 0.01$).
    - *Facing Angle Invariant:* Asserts seated agent yaw angle equals desk rotation $+ \pi \pm 0.05$ rad.
    - *Room Containment Invariant:* Asserts every workstation, chair, and prop bounding box is completely within its parent room walls without intersecting exterior boundaries.
    - *Emergency Stop Invariant:* Asserts that triggering emergency stop immediately zeroes all agent velocities and transitions duty state to `idle`.
* **Security Implications:** Zero security risk; purely internal validation.
* **Developer Laptop Resource Implications:** Ultra-lightweight: executes 50+ geometric assertions in $< 50\text{ms}$ using pure Node.js math (zero browser, zero WebGL, zero GPU overhead).
* **Regression Tests:** Direct unit tests asserting that intentional layout misalignments fail closed with informative geometric diffs.

---

### Pillar 5: Swarm Mission Routing & Greenlight Governance Gate
* **Why it improves Agent on the Beach:**  
  As the office scales with specialized roles (SecOps, DevOps, QA, Architecture, Design), missions must be decomposed hierarchically with explicit capabilities matching, while maintaining an immutable human approval boundary.
* **Informing Reference:** `outsourc-e/hermes-workspace` (`swarm.yaml`) and `NousResearch/hermes-agent` (`subagent_lifecycle.py`).
* **Existing Component to Extend:** [`src/core/OrgChart.ts`](file:///workspaces/AgentOnTheBeach/src/core/OrgChart.ts), [`src/core/ScopeValidator.ts`](file:///workspaces/AgentOnTheBeach/src/core/ScopeValidator.ts), and [`src/core/TrustedExecutiveAuth.ts`](file:///workspaces/AgentOnTheBeach/src/core/TrustedExecutiveAuth.ts).
* **Code Reuse / License:** MIT License. Permitted.
* **Architecture Design:**
  - Declarative Swarm Roles: Maps explicit role profiles (`orchestrator`, `builder`, `reviewer`, `qa`, `researcher`) with required capabilities and preferred task types.
  - **Greenlight Governance Gate:**
    - Explicit classification of high-risk actions requiring the Human Boss greenlight:
      `git_merge_to_main`, `cloud_deploy`, `credential_mutation`, `file_system_destroy`, `network_external_active_scan`.
    - Neither Ava Stone (`mgr-ava`) nor any subagent can greenlight these actions.
    - Enforced cryptographically via `TrustedExecutiveAuth` HMAC-SHA256 signatures with 5-minute TTL.
  - Subagent Depth Bounding: Imposes `max_spawn_depth = 2` (Boss -> Lead -> Worker) to prevent runaway recursive delegation trees.
* **Security Implications:** Enforces the fundamental principle that AI agents cannot self-authorize privileged operations.
* **Developer Laptop Resource Implications:** Prevents fork-bombing or exponential subagent spawning.
* **Regression Tests:** Verify that an agent attempting to merge code or mutate credentials without an explicit Boss signature is blocked and logged as an authorization violation.

---

### Pillar 6: Tool Execution Cycle & Stall Guardrails
* **Why it improves Agent on the Beach:**  
  When autonomous agents encounter ambiguous errors or difficult debugging tasks, they occasionally fall into infinite tool call loops (e.g. repeatedly reading the same file or alternating between `ls` and `cat`).
* **Informing Reference:** `NousResearch/hermes-agent` (`agent/tool_guardrails.py`).
* **Existing Component to Extend:** [`src/core/ToolExecutionService.ts`](file:///workspaces/AgentOnTheBeach/src/core/ToolExecutionService.ts).
* **Code Reuse / License:** MIT License (Nous Research). Permitted.
* **Architecture Design:**
  - Tool Classification: Tools are categorized into `IDEMPOTENT_TOOLS` (`read_file`, `web_search`, `port_scan`) and `MUTATING_TOOLS` (`write_file`, `git_commit`, `terminal_exec`).
  - **Stall Guard:** Tracks consecutive identical tool calls with identical arguments. If threshold $\ge 3$, execution halts with `STALL_DETECTED`.
  - **Cycle Guard:** Inspects a sliding window of the last 16 tool calls. Detects 2-to-4 call alternating periodicity (e.g. A -> B -> A -> B). If detected, execution halts with `CYCLE_LOOP_DETECTED`.
  - **Progress Reset:** Any successful mutating call in `PROGRESS_RESET_TOOLS` clears stall counters.
* **Security Implications:** Prevents resource exhaustion and denial-of-service against internal tools and external APIs.
* **Developer Laptop Resource Implications:** Eliminates runaway background tool execution and wasted API token expenditure.
* **Regression Tests:** Mock an agent calling `file_system.read` with identical args 3 times; assert the 3rd attempt is rejected with `STALL_DETECTED`.

---

### Pillar 7: Low-Resource 2D Lite Mode & Emergency WebGL Fallback
* **Why it improves Agent on the Beach:**  
  When users run Agent on the Beach on battery power, older laptops, Chromebooks, or mobile devices, rendering a full 3D Three.js beach campus with dynamic shadows and voxel characters can cause thermal throttling and battery drain.
* **Informing Reference:** `AgentSystemLabs/agent-office` (`src/client/lite.ts`, `lite.html`).
* **Existing Component to Extend:** [`public/index.html`](file:///workspaces/AgentOnTheBeach/public/index.html) and client-side HUD.
* **Code Reuse / License:** MIT License. Permitted.
* **Architecture Design:**
  - Implements a clean `/lite` or `#view-lite` mode using responsive HTML5/Tailwind cards and SVG badges.
  - Displays the full workforce: active workers, assigned tasks, duty status, live telemetry, and interactive terminal windows without initializing a WebGL context.
  - Automatic Fallback Detection: If `WebGLRenderingContext` is unavailable, disabled, or frame rates drop below 15 FPS for $> 5\text{s}$, the UI offers a 1-click toggle: *"Switch to 2D Lite Mode (Conserve Battery & Memory)"*.
* **Security Implications:** Same authentication and session controls apply across both 3D and 2D views.
* **Developer Laptop Resource Implications:** Reduces client RAM usage by $> 250\text{MB}$ and GPU utilization to 0%, enabling smooth operation even on low-spec developer machines.
* **Regression Tests:** Verify that all core UI interactions (approvals, task assignment, terminal inspection) function identically in 2D Lite mode.

---

### Pillar 8: Clean-Room Human Correction Promotion to Standing Rules
* **Why it improves Agent on the Beach:**  
  When the Boss corrects Ava or a worker agent (e.g. *"Always use kebab-case for filenames"* or *"Never use any in TypeScript definitions"*), current systems often forget the rule in subsequent tasks unless manually added to prompts.
* **Informing Reference:** Conceptually inspired by `ajsahni/agents-office` (`learn.mjs`) and `outsourc-e/hermes-workspace` (`gbrain`).
* **Existing Component to Extend:** [`src/learning/ContinuousLearningLifecycle.ts`](file:///workspaces/AgentOnTheBeach/src/learning/ContinuousLearningLifecycle.ts) and [`src/learning/ThreeLayerMemoryManager.ts`](file:///workspaces/AgentOnTheBeach/src/learning/ThreeLayerMemoryManager.ts).
* **Code Reuse / License:** **100% CLEAN-ROOM IMPLEMENTATION.** As audited in `LICENSE_AUDIT.md`, Sahni.ai code is strictly prohibited. We implement this concept natively from scratch within our own existing procedural memory architecture.
* **Architecture Design:**
  - When the Boss or QA Lead sends back a task revision with feedback, `ExperienceLearningEngine` extracts the core correction.
  - An evaluation filter assesses generality:
    - *Task-Specific (One-Off):* Stored in Episodic Memory linked to that task ID.
    - *Organizational Policy (Standing Rule):* Evaluated against the 10-dimension evaluation engine. If confidence $\ge 0.85$, promoted to Procedural Memory (`procedural_rules.json`).
  - Maximum of 10 active standing rules per role, injected dynamically during prompt compilation.
  - Boss retains 1-click eviction or editing of standing rules via the Intelligence Center modal (`#intelligence-modal`).
* **Security Implications:** Governed by `SelfUpdateGovernor` anti-poisoning sanitization (zero-width characters and prompt-injection markers stripped).
* **Developer Laptop Resource Implications:** Stored as small JSON/Markdown records; adds $< 2\text{KB}$ to prompt context.
* **Regression Tests:** Submit a revision correction; assert it is evaluated, promoted to procedural memory, and present in the worker's next prompt.

---

## 3. Developer Laptop Safety & Resource Conservation Policy

Every capability adopted in this architecture must adhere to the following **Hardware Safety Invariants**:

```
+-----------------------------------------------------------------------------------------------------------------------+
|                                        LAPTOP RESOURCE PROTECTION CONSTRAINTS                                         |
+---+-----------------------------+-------------------------------+-----------------------------------------------------+
| # | Resource Metric             | Adaptive Conservative Limit   | Dynamic Enforcement Mechanism                       |
+---+-----------------------------+-------------------------------+-----------------------------------------------------+
| 1 | Max Active Worker Leases    | Adaptive: 1–2 concurrent tasks| Dynamically governed by ResourceGovernor headroom   |
| 2 | Total Host Memory Cap       | 512 MB per container          | SecureExecutionRuntime Docker --memory quota        |
| 3 | Max Host Load Average       | CPU load < 70% of core count  | ResourceGovernor dynamic admission backpressure     |
| 4 | Max Git Worktrees           | Adaptive: 1–2 active checkouts| GitWorktreeManager dynamic slot governor            |
| 5 | Delivery Receipt Retention  | Max 1,000 / 5 MB buffer       | Ephemeral transport receipt ring buffer pruning     |
| 6 | Domain Event Storage        | Transactional SQLite WAL      | Compacted ONLY via state snapshots; WAL checkpoint  |
| 7 | Governance Audit Records    | Unlimited append-only         | IMMUTABLE: Never pruned, truncated, or evicted      |
| 8 | Subagent Recursion Depth    | Max depth = 2                 | OrgChart & TaskBoard delegation hierarchy limit     |
| 9 | Tool Stall Threshold        | 3 identical calls             | ToolExecutionService repetition stall detection     |
| 10| 3D Render Loop Throttle     | Background FPS = 15           | RequestAnimationFrame tab visibility throttling    |
+---+-----------------------------+-------------------------------+-----------------------------------------------------+
```

> [!IMPORTANT]
> **Adaptive Limits vs. Hardware Invariants:** Concurrency limits and memory budgets are treated as **adaptive ceilings** governed in real time by `ResourceGovernor`, not fixed hardware assumptions. Under constrained host memory (< 2GB free) or high CPU load (>= 80%), worker concurrency adaptively downshifts to 1, background telemetry pauses, and new checkouts queue with fail-closed backpressure.
> 
> **Isolation vs Resource Limits:** A resource limit (e.g. CPU cap or memory lease) is never a substitute for security isolation. Security isolation is independently enforced via non-root container sandboxes, read-only root filesystems, `--network=none` defaults, CIDR scope validation, and cryptographic executive signatures.
