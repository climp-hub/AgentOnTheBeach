# System Architecture

Agent Office on the Beach is structured as a multi-tier, modular TypeScript application where an autonomous AI workforce operates within an organizational hierarchy (Executive, Team Leads, Specialists) backed by real tool execution, persistent file state, and a Three.js 3D beach environment.

---

## 1. Core Component Map

| Layer | Component | Source Path | Primary Responsibility |
|---|---|---|---|
| **Executive / Assistant** | `ManagerAgent` (Ava) | [`src/agents/ManagerAgent.ts`](../src/agents/ManagerAgent.ts) | Conversational assistant, Boss request interpretation, grounding with company telemetry, and executive orchestration. |
| | `AvaResponseValidator` | [`src/core/AvaResponseValidator.ts`](../src/core/AvaResponseValidator.ts) | Server-side validation of LLM output: sanitization, tool whitelisting, SSRF gating, and active-testing authorization barriers. |
| | `ConversationManager` | [`src/core/ConversationManager.ts`](../src/core/ConversationManager.ts) | Multi-turn conversational session tracking, context window preparation, and conversation history indexing. |
| | `SecretRedactor` | [`src/core/SecretRedactor.ts`](../src/core/SecretRedactor.ts) | Regex-based redaction of API keys, bearer tokens, private keys, and credentials from all prompts and logs. |
| **Orchestration & State** | `OfficeEngine` | [`src/core/OfficeEngine.ts`](../src/core/OfficeEngine.ts) | Central facade coordinating OrgChart, TaskBoard, EngagementService, ToolExecutionService, and Real-Time IST Scheduler. |
| | `CompanyStateService` | [`src/core/CompanyStateService.ts`](../src/core/CompanyStateService.ts) | Aggregate view of firm telemetry (workforce vitals, pending proposals, active engagements, and task progress). |
| | `WorkdayScheduler` | [`src/core/WorkdayScheduler.ts`](../src/core/WorkdayScheduler.ts) | Real-world Indian Standard Time (IST, UTC+5:30) workday lifecycle (Standup, Core Hours, Lunch, Review, After Hours). |
| **Organization & HR** | `OrgChart` | [`src/core/OrgChart.ts`](../src/core/OrgChart.ts) | Company tree representation: departments, reporting lines, agent profiles, skills, and status tracking. |
| | `HRRecruitmentService`| [`src/core/HRRecruitmentService.ts`](../src/core/HRRecruitmentService.ts) | Requisitions, candidate sourcing, technical evaluations, Boss hiring approvals, and workstation allocation. |
| **Task Management** | `TaskBoard` | [`src/core/TaskBoard.ts`](../src/core/TaskBoard.ts) | Task creation, status state machine, DAG dependency resolution, blocker tracking, and task-to-engagement linkages. |
| | `TeamLeadAgent` | [`src/agents/TeamLeadAgent.ts`](../src/agents/TeamLeadAgent.ts) | Department capacity planning, skill-based task delegation, and work breakdown structures. |
| | `WorkerAgent` | [`src/agents/WorkerAgent.ts`](../src/agents/WorkerAgent.ts) | Task execution, energy/focus consumption, tool invocation requests, and artifact production. |
| **Security & Tooling** | `ScopeValidator` | [`src/core/ScopeValidator.ts`](../src/core/ScopeValidator.ts) | Formal engagement scope boundaries, IP/CIDR matching, SSRF defense, and DNS rebinding protections. |
| | `ToolRegistry` | [`src/tools/ToolRegistry.ts`](../src/tools/ToolRegistry.ts) | Whitelist of executable security tools (`dns_lookup`, `whois`, `http_probe`, `tls_inspect`, `port_scan`, `code_audit`, `git_tool`, etc.). |
| | `ToolExecutionService`| [`src/core/ToolExecutionService.ts`](../src/core/ToolExecutionService.ts) | Attributable tool runner enforcing role permissions, engagement authorization, and linking output to tasks. |
| **Quality & Deliverables**| `FindingsService` | [`src/core/FindingsService.ts`](../src/core/FindingsService.ts) | Vulnerability finding lifecycle (draft -> peer review -> accepted), CVSS/CWE tracking, and independent QA enforcement. |
| | `EngagementService` | [`src/core/EngagementService.ts`](../src/core/EngagementService.ts) | Formal security engagement intake, executive authorization mode (passive vs. active), and markdown deliverable generation. |
| **Persistence** | `PersistenceConfig` | [`src/core/PersistenceConfig.ts`](../src/core/PersistenceConfig.ts) | Centralized directory resolver (`data/` in prod, isolated tmp dirs in test via `AGENT_DATA_DIR`). |
| | Persistence Classes | `src/core/*Persistence.ts` | JSON file serialization for org, tasks, engagements, findings, tools, hr, and conversations. |
| **LLM Providers** | `ProviderFactory` | [`src/providers/ProviderFactory.ts`](../src/providers/ProviderFactory.ts) | Factory managing Gemini, Anthropic, OpenCode, Ollama, and Mock providers with automatic fallbacks and health monitoring. |
| **API & Networking** | `Express Server` | [`src/server/server.ts`](../src/server/server.ts) | REST API exposing endpoints for company administration, security workflows, and assistant chat. |
| | `WebSocket Server` | [`src/server/ws.ts`](../src/server/ws.ts) | Bi-directional streaming for real-time telemetry, agent status changes, and audio speech events. |

---

## 2. Mermaid Diagrams

### 2.1 Ava Request Lifecycle

The diagram below traces a user prompt submitted through the Boss interface to Manager Ava, illustrating LLM reasoning, response validation, policy enforcement, and execution dispatch:

```mermaid
sequenceDiagram
    autonumber
    actor Boss as Boss (User / UI)
    participant Server as REST API (/api/manager/interact)
    participant ConvMgr as ConversationManager
    participant Ava as ManagerAgent (Ava)
    participant LLM as ILlmProvider (ProviderFactory)
    participant Validator as AvaResponseValidator
    participant Scope as ScopeValidator
    participant Engine as OfficeEngine

    Boss->>Server: POST /api/manager/interact { query, sessionId }
    Server->>ConvMgr: addMessage(role: "boss", content) [Redacted]
    Server->>Ava: interactWithBoss(query, state)
    Ava->>Ava: sanitize input & redact secrets
    Ava->>Ava: synthesize ground context (telemetry, schedule, pendingApprovals)
    Ava->>LLM: generate(prompt with JSON Schema & ground state)
    LLM-->>Ava: JSON response string

    Ava->>Validator: AvaResponseValidator.validate(parsed, activeTestingAuthorized)
    activate Validator
    Validator->>Validator: Validate responseType & intentCategory
    Validator->>Scope: Check SSRF on targetHost / delegation scope
    Scope-->>Validator: isProhibitedOrPrivateDestination result
    alt Prohibited Destination (SSRF / Loopback)
        Validator->>Validator: Strip target, convert to clarification_required
    else Active Testing Proposed without Boss Authorization
        Validator->>Validator: Convert to approval_required_operation, strip active tool
    end
    Validator-->>Ava: ValidationOutcome (sanitizedResponse)
    deactivate Validator

    Ava-->>Server: ManagerInteractionResponse
    alt Action is create_task / delegate_engagement / tool_action
        Server->>Engine: executeAction(action)
        Engine-->>Server: Execution result
    end
    Server->>ConvMgr: addMessage(role: "assistant", speech, structuredResponse)
    Server-->>Boss: JSON { speech, fullContent, assistantResponse, actionExecuted }
```

### 2.2 Task Delegation and Tool Execution Lifecycle

The diagram below details how an authorized security engagement is delegated to specialists, decomposed into tasks with dependency chains, executed with safety controls, and compiled into deliverables:

```mermaid
sequenceDiagram
    autonumber
    actor Boss as Boss (Executive Authorization)
    participant Engine as OfficeEngine
    participant EngSvc as EngagementService
    participant Lead as TeamLeadAgent (e.g., lead-marcus)
    participant Board as TaskBoard
    participant Worker as WorkerAgent (e.g., worker-elena)
    participant ToolSvc as ToolExecutionService
    participant Scope as ScopeValidator
    participant Registry as ToolRegistry

    Boss->>Engine: authorizeEngagement(engagementId, activeTestingApproved: true)
    Engine->>EngSvc: authorizeEngagement() -> status: "active"
    Boss->>Engine: delegateEngagement(engagementId)
    Engine->>Lead: assessCapacityAndSkills() & decompose into chained tasks
    Lead->>Board: createTask(recon), createTask(vuln_scan, dependsOn: recon), createTask(report)
    
    loop Workday Execution Cycle
        Board->>Board: areDependenciesMet(task)
        alt Dependencies incomplete
            Board->>Board: Keep status: "pending" / "blocked"
        else Dependencies satisfied
            Board->>Worker: Assign task & transition status: "in_progress"
            Worker->>ToolSvc: executeTool(toolName, params, engagementId, taskId)
            ToolSvc->>ToolSvc: Check Employee Role Permissions (Worker permissions)
            ToolSvc->>Scope: validateTargetInScope(target, engagementScope, isActiveTesting)
            Scope-->>ToolSvc: Scope validation result (allowed: true/false)
            alt In-Scope & Permitted
                ToolSvc->>Registry: getTool(name).execute(params)
                Registry-->>ToolSvc: ToolResult { success, output, data }
                ToolSvc->>Board: Record Attributable Evidence to Task
                Worker->>Board: updateTaskStatus(taskId, "review")
            else Out-of-Scope or SSRF Prohibited
                ToolSvc-->>Worker: Blocked with Error (downstream tasks remain blocked)
            end
        end
    end
```

---

## 3. Phase J Specifications

### 3.1 Task Intent Categories (`TaskIntentCategory`)

Introduced in Phase J to allow Ava to function as a multipurpose assistant with deep cybersecurity focus:

| Category | Description | Primary Department | Gating Requirement |
|---|---|---|---|
| `bug_bounty_pentest` | Authorized penetration testing, bounty scopes, web application testing | Security Operations | Requires signed Engagement Scope & explicit Boss active testing authorization |
| `recon_vuln_analysis`| OSINT, passive recon, DNS enumeration, security posture analysis | Security Operations | Passive by default; target validation enforced |
| `code_security_review`| Static code analysis, reviewing vulnerability patterns, hardcoded secrets | Application Security | Safe / Non-destructive; runs in-process or via `code_audit` |
| `ctf_learning` | Explaining security concepts, writeups, Hack The Box guidance | Research & Threat Intel | Educational; direct conversational advice without engagement creation |
| `reverse_eng_malware`| Binary analysis, unpacking, triage notes | Reverse Engineering | Sandboxed analysis only |
| `digital_forensics` | PCAP inspection, drone log forensics, memory artifact triage | Security Operations | Evidence preservation doctrine |
| `research_writing` | Security advisories, documentation, whitepapers | Research & Threat Intel | Non-destructive; directly answers or creates non-security tasks |
| `personal_assistant` | Personal schedule, notes, reminders, organizational queries | IT & Operations | Immediate conversational response |
| `executive_coordination`| Company operations, scheduling meetings, standups, HR hiring, drink orders | Executive / Management | Dispatches legacy executive commands |

### 3.2 Ava Assistant Response Types (`AvaAssistantResponseType`)

Structured response schemas returned by Ava and validated by `AvaResponseValidator`:

1. `conversational_response`: Direct answers, technical explanations, or status answers without creating tasks or engagements.
2. `clarification_required`: Missing parameters, unspecified targets, or ambiguous scope that must be clarified before execution.
3. `proposed_task_plan`: Multi-step plan articulated to the Boss for confirmation prior to executing complex work.
4. `delegation_request`: Safe work delegated as a standard task to a department without initiating an intrusive security engagement.
5. `tool_action_request`: Request to execute a specific authorized security tool.
6. `approval_required_operation`: Action strictly requiring executive sign-off (e.g. active scanning, target scope changes, hiring candidate).
7. `completed_task_summary`: Synthesis of completed engagement deliverables, findings, and peer reviews.

---

## 4. Architectural Boundaries and Invariants

1. **Test Data Isolation Invariant**: `PersistenceConfig` ensures that when `AGENT_DATA_DIR` is set (e.g., during test runs), data read and write operations are routed to a temporary directory. Production `data/*.json` files are never touched or mutated by test suites.
2. **Independent QA Invariant**: A security finding author is mathematically blocked from peer-reviewing or accepting their own finding (`finding.authorId !== reviewerId`).
3. **SSRF Defense Boundary**: All network requests initiated by tools (`HttpProbeTool`, `PortScanTool`, etc.) pass through `ScopeValidator`, which enforces IPv4/IPv6 private ranges, cloud metadata hostnames (`metadata.google.internal`, `169.254.169.254`), wildcard rebinding domains (`nip.io`, `sslip.io`), and hex/decimal IP encoding evasions.
4. **Time Invariant**: Workday schedules operate strictly in real-world Indian Standard Time (`Asia/Kolkata`, UTC+5:30). Accelerated or simulated production time is strictly forbidden.
5. **No Silent Fallback to Paid Models**: When free or local models are exhausted or fail, tasks never fall back silently to paid models. They pause, block, or await explicit Boss executive approval.

---

## 5. Phase K: Integrations Hub, Model Routing & Budget Architecture

### 5.1 Integration Adapters (`src/integrations/`)

```
src/integrations/
├── types.ts                     # IIntegrationAdapter, ModelTier, IntegrationConfig, ExecutionOptions
├── CredentialStore.ts           # AES-256-GCM encrypted persistence (credentials.enc.json) & masking
├── OpenCodeAdapter.ts           # SST OpenCode CLI adapter, dynamic models discovery, bounded workspaces
├── ClaudeCodeAdapter.ts         # Anthropic Claude Code agentic adapter, claude doctor diagnostics
├── OmniRouterGatewayAdapter.ts  # Loopback OpenAI-compatible multi-LLM router connector
└── IntegrationRegistry.ts       # Central adapter coordination, health reporting, and configuration
```

### 5.2 Model Routing & Budget Controls (`src/core/ModelRoutingService.ts`)

- **Normalized Model Catalog**: Merges discovered CLI models (`opencode models`), gateway models (`/models`), and built-in provider configurations into a uniform schema with capabilities (`coding`, `reasoning`, `toolCalling`, `vision`), context windows, and tier flags.
- **Tier Enforcement**:
  - `free`: Zero-cost local, CLI, and mock models. Always allowed.
  - `premium`: Paid/cloud inference (Claude Opus, Sonnet, Gemini Pro). Requires `budget.allowPremiumModels === true`.
- **Budget Caps**:
  - `monthlyBudgetCents`: Hard ceiling for monthly firm token spend (default $25.00).
  - `perTaskCapCents`: Maximum spend per individual task before triggering `requiresBossApproval` (default $2.00).
- **Employee Model Allocation**: Maps individual agents or entire departments to specific reasoning engines without mutating agent personality, history, or task board states.

### 5.3 Physical Meeting Rooms (`src/core/MeetingRoom.ts`)

Added **💎 Premium Review Room** (`room-premium-review`) on the beach deck:
- Dedicated 4-person executive space for high-tier model review.
- Tagged with `isBudgetControlled: true`.
- Monitored by Boss executive authority and budget limits before convening automated sessions.

---

## 6. Phase L1: Original Voxel Character System (`src/character/`)

```
src/character/
├── types.ts              # IVoxelCharacter, VoxelAppearance, CharacterJoints, CharacterAnimationState
├── appearance.ts         # Deterministic appearance generator from employee ID and department profile
├── materials.ts          # VoxelResourceCache geometry & material pooling cache
├── animation.ts          # CharacterAnimationStateMachine with 9 discrete kinematics states
├── VoxelCharacter.ts     # Complete Three.js block character assembly with explicit joint pivots
├── CharacterManager.ts   # Coordinator singleton, selection manager, and raycasting hit-tester
└── index.ts              # Unified public exports
```

---

## 7. Phase L2: First-Person Boss Mode & Interactive Beach Office (`src/character/`)

```
src/character/
├── interaction.ts            # Typed interaction registry, proximity checking & view-direction gating
├── firstPersonController.ts  # FirstPersonBossController: WASD, mouse-look, collision, seating & leisure
├── VoxelCharacter.ts         # Articulated block characters with joint pivots and hand item slot
├── CharacterManager.ts       # Central manager and Boss avatar binding
└── index.ts                  # Module exports
```

### 7.1 True First-Person Boss Controller
- **Player Avatar Binding**: Direct coupling with the voxel Boss avatar (`boss-user`). Uses eye-height camera offset (`1.5m` above avatar base) and synchronizes avatar position and yaw rotation with player controls.
- **Visual Clipping Prevention**: When first-person mode is enabled, the Boss avatar's `headPivot` joint is hidden (`visible = false`), eliminating internal camera geometry clipping through the avatar's own head, hat, and sunglasses, while keeping torso, arms, and legs visible when looking down. Visibility is cleanly restored upon exit.
- **Kinematics & Movement**:
  - WASD directional movement relative to player yaw orientation.
  - Shift key sprint acceleration with strict speed boundaries (`walkSpeed: 4.5 m/s`, `sprintSpeed: 7.5 m/s`).
  - Pitch (-80° to +80°) and yaw mouse-look orientation.
  - Pointer lock lifecycle initiated strictly through explicit user gestures (clicking toggle or canvas); released via Escape key or modal openings.
  - Input suppression: Movement keys and mouse capture are immediately suspended whenever conversation overlays, text inputs, or modals are active.
- **Environment Ground Elevation & Obstacle Collision**:
  - Automatic ground height detection: Main office deck (`y = 2.8`), Boardwalk pier (`y = 3.2`), Cafeteria deck (`y = 2.2`), Beach sand (`y = 1.4`).
  - Axis-separated bounding-box collision detection preventing movement through office desks, holographic boards, and the tiki bar counter.
  - Island boundary clamping preventing the player from walking off the island (`x: [-36, 36], z: [-24, 36]`).
- **Single Render Loop**: Controller updates execute cleanly inside the primary Three.js `animate()` loop (`requestAnimationFrame`). Zero secondary or competing render loops.

### 7.2 Typed Reusable Interaction System
- **Registry & Spatial Gating**: `InteractionRegistry` indexes typed interactable objects (`agent`, `chair`, `tiki_bar`, `smoking_area`, `desk`).
- **Proximity & Dot-Product Scoring**: Filters eligible targets by distance (`<= 3.5m`) and view direction (horizontal dot product `>= 0.25`), preventing interaction through obstacles or behind the player.
- **HUD Telemetry**:
  - `#fp-crosshair`: Subtle center-screen crosshair overlay.
  - `#fp-interaction-hud`: Contextual action pill displaying prompt (e.g. `[E] Talk to Ava`, `[E] Sit on Beach Lounger`, `[E] Have a Cold Beer`, `[E] Take a Smoke Break`).
  - `#fp-exit-hud`: Mode status bar with keybinding guidance and one-click exit button.

### 7.3 Manager Ava 3D Conversation & Beach Office Interactions
- **Manager Ava Face-to-Face**:
  - Approaching Ava (`mgr-ava`) displays prompt `[E] Talk to Ava`.
  - Ava smoothly turns to face the Boss avatar and enters the `'talking'` animation state.
  - Opens the authoritative Assistant Voice UI (`/api/manager/interact`), preserving session ID, history, and live model provider telemetry.
  - Closing conversation restores first-person control without teleporting the player or snapping the camera away.
- **Seating Mechanics**:
  - Functional seating on beach loungers and tiki bar stools.
  - Aligns player coordinates and yaw to chair orientation and sets Boss avatar state to `'sitting'`.
  - Pressing any movement key or interact stands up automatically.
- **Tiki Bar Cold Beer**:
  - Non-branded 3D beer glass prop attaches to the avatar's `handItemSlot`.
  - Plays sipping gesture with arm pivots; fully cancellable upon movement.
- **Designated Smoking Area**:
  - 3D stand prop located at beach patio corner `(18.5, 2.2, 16.5)`.
  - Initiates hand gesture and activates lightweight smoke particle effect with 12 recycled particles; cancellable upon movement.
- **State Decoupling Invariant**: All first-person and leisure actions are purely cosmetic client-side avatar behaviors; they never mutate backend tasks, security scopes, employee permissions, or workday schedules.

### 7.4 First-Person Experience Polish & Visual QA (Phase L2.1)
- **Interaction Prompt Hysteresis**: Added sticky weighting (`+0.08` bias) for currently active targets in `InteractionRegistry.findBestInteractable`, eliminating rapid HUD prompt flickering between adjacent objects (e.g. bar stools).
- **Continuous Face-to-Face Kinematics**: Manager Ava continuously computes orientation relative to the Boss during active conversation (`VoxelCharacter.lookAtPosition`), preventing camera desynchronization or snapping back to desk angle until the modal is closed.
- **Universal Modal Pointer Lock Safety**: Proactive `MutationObserver` on modal and drawer DOM elements instantly releases pointer lock and halts avatar movement when any UI element opens. Universal `Escape` listener dismisses open dialogs, frees the cursor, and prevents stuck keyboard movement.
- **Zero-Snap Camera Restoration**: `controls.update()` is called immediately following `savedPos`/`savedTarget` restoration on first-person exit and camera preset switches, preventing OrbitControls spherical desynchronization.
- **Persistent Session Integration**: Ava voice overlay syncs with `/api/assistant/sessions/boss-primary`, restoring multi-turn dialog history seamlessly across sessions.

---

## 8. Phase M: Live Workforce Visualization & In-World Operations

```
src/
├── character/
│   ├── WorkforceStateMapper.ts # Single authoritative state mapper for employee task and visual status
│   ├── CharacterManager.ts     # Synchronizes visual states, halo rings, and interaction targets
│   ├── VoxelCharacter.ts       # Block character assembly, joint pivots, and halo ring rendering
│   └── index.ts                # Module exports
├── core/
│   ├── CompanyStateService.ts  # Enriched telemetry: available personnel, active tasks, deliverable refs
│   └── types.ts                # Expanded CompanyExecutiveState and ActiveTaskSummary contracts
├── agents/
│   └── ManagerAgent.ts         # Grounded operational query routing (blockers, deliverables, personnel)
└── public/
    ├── index.html              # Employee Inspector modal, desk interactables, WebSocket stream handler
    └── voxel-characters.js     # Client-side WorkforceStateMapper and visual state synchronization
```

### 8.1 Single State-Mapping Layer (`WorkforceStateMapper`)
`WorkforceStateMapper.computeVisualState()` maps real backend employee assignments and TaskBoard statuses into deterministic visual presentation states with strict priority ordering:
1. **Walking**: Strictly gated by physical translation (`isTranslating === true`). Characters never play walking animations when stationary at desks or leisure spots.
2. **Blocked / Execution Failure**: Blocked (`'blocked'`) or execution failure (`'failed'`) tasks trigger the `'waiting'` animation state, red halo (`0xef4444`), and `🛑 BLOCKED` badge.
3. **Waiting for Approval / Prerequisites**: Tasks pending approval (`'awaiting_approval'`) or waiting on prerequisite DAG tasks trigger the `'waiting'` animation state, amber halo (`0xfbbf24`), and `⏳ WAITING APPROVAL` badge.
4. **Completed / Ready for Reassignment**: Tasks in `'completed'` status trigger `'idle'` animation, green halo (`0x4ade80`), and `✓ COMPLETED (READY)` badge.
5. **Meeting / Collaboration**: Multi-agent collaborative tasks or executive sessions trigger `'meeting'` / `'collaborating'` animation and purple halo (`0xc084fc`).
6. **Typing / Active Work**: In-progress tasks (`'assigned_to_lead'`, `'delegated_to_worker'`, `'review_by_lead'`, `'review_by_manager'`, `'in_progress'`) trigger `'typing'` animation, cyan halo (`0x38bdf8`), and `⚡ WORKING` badge.
7. **Break / Chilling**: Idle employees at the beach patio or tiki bar display `'sitting'` animation, green halo (`0x4ade80`), and `☕ ON BREAK` badge with beverage prop.

### 8.2 Real-Time Event Sync & Stream Resilience
- **WebSocket Synchronization (`/ws`)**: Subscribes to real-time TaskBoard and employee status events (`task:assigned`, `task:started`, `task:blocked`, `task:completed`, `agent:status`). Updates visual state and halo colors targeting the affected employee without destroying meshes or restarting render loops.
- **Resilient API Polling Fallback**: Automatically activates periodic polling (`/api/company/state`) if the WebSocket connection drops, cleanly reconnecting when the server becomes reachable.

### 8.3 In-World Employee Inspection
- **Dual Access Modes**:
  - **Third-Person & Overview**: Direct raycasting click on any voxel character opens the `#employee-inspector-modal`.
  - **First-Person Mode**: Approaching an employee workstation surfaces a contextual prompt `[E] Inspect <Employee Name>'s Workstation`.
- **Sanitized Telemetry Grid**:
  - Displays employee ID, role, department, current visual status badge, and assigned model profile.
  - Active task details: task ID, title, status, progress bar, blocker reason, and deliverable/evidence links.
  - Attributable activity log with timestamps.
  - Directly opens the TaskBoard drawer (`viewTaskInTaskBoard`) for deep inspection.
- **Security & Decoupling Invariants**:
  - All displayed metadata is sanitized via `SecretRedactor` to prevent accidental credential or API key leakage.
  - Opening or closing the inspector modal is strictly read-only and never modifies employee assignments or business state.

### 8.4 Truthful Ava Operational Query Engine
Manager Ava's query pipeline (`ManagerAgent.computeGroundedResponse`) answers live executive questions directly grounded in backend telemetry:
- **Workforce Status**: *"What is everyone working on?"* returns full personnel breakdown with assigned tasks.
- **Blockers & Impediments**: *"Which tasks are blocked?"* returns explicit blocked tasks with root causes.
- **Resource Availability**: *"Who is available?"* reports idle personnel ready for assignment.
- **Task Lifecycle History**: *"What happened to task-XXX?"* retrieves specific task progress, delegation path, and review history.
- **Deliverables & Evidence**: *"Show latest result/evidence for task-XXX"* returns deliverables and evidence refs.
- **Truthful 404 Invariant**: Inquiries regarding unknown or non-existent tasks return an explicit, truthful statement that the task is not found, without hallucinations.

---

## 9. Phase N: Command Center Visual Refinement & 3D Workspace Readability

```
public/
├── index.html              # Closer default office camera, telemetry filter pills, compact roster cards, More dropdown
└── voxel-characters.js     # Character and environment synchronization
src/
└── core/
    └── OfficeEngine.ts     # Excludes schedule:tick from recentEvents buffer
```

### 9.1 3D Workspace Framing & Atmosphere Contrast
- **Closer Office Default Camera**: Initial camera sets position `(22, 16, 26)` targeting `(0, 3.5, 0)` (~36.8m distance), improving character and workstation visibility by ~2x compared to the distant overhead view (~67.1m) without perspective distortion.
- **Dedicated Full Island Preset**: Preset `'overview'` is preserved at `(40, 28, 48)` targeting `(0, 4, 0)` with all existing departmental presets (`mission_control`, `manager`, `engineering`, `research`, `qa`, etc.) intact.
- **Enhanced Nocturnal Lighting Contrast**: Calibrated `EnvironmentManager.keyframes` night values (`hemiSky: 0x243552`, `officeInt: 1.20`, `tikiInt: 1.15`) illuminating character silhouettes, deck furniture, and computer monitors with crisp contrast while preserving the tropical night atmosphere.

### 9.2 Noise-Free Telemetry Feed & Categorization
- **High-Frequency Tick Noise Elimination**: `src/core/WorkdayScheduler.ts` emits `schedule:tick` every second to drive the real-time IST clock. `OfficeEngine.ts` filters out `schedule:tick` from `recentEvents` so meaningful operational activity is never crowded out. In `public/index.html`, `ws.onmessage` updates `SimulationClock` on tick and early-returns, completely silencing 1-second feed spam.
- **Category Filter Pills**: Five interactive category filters (`All`, `Tasks`, `Approvals`, `Alerts`, `Chatter`) allowing executive filtering.
- **Deduplication & Bounded Buffer**: Consecutive identical messages within the buffer are deduplicated, and client memory is bounded to at most 100 historical events.

### 9.3 Two-Level Personnel Roster Hierarchy
- **Compact Roster Cards**: The left drawer (`#agent-drawer`) displays a clean directory of compact cards (avatar, name, level badge, department, role, truthful status pill).
- **Deep Inspector Modal Delegation**: Clicking any card highlights the employee, focuses the 3D camera (`focusAgent`), and opens `#employee-inspector-modal` with physiological vitals (energy, focus, stress gauges, pace, mood), routine activity/destination, persona quirks, active task progress, and attributable logs.
- **Persistent Preferences**: Roster and telemetry drawer collapse preferences persist across sessions via `localStorage` (`beach_roster_collapsed`, `beach_telemetry_collapsed`).

### 9.4 Navigation Bar Hierarchy & First-Person Cleanliness
- **Primary vs. Utility Grouping**: Top navigation bar groups essential actions (`👑 Talk to Ava`, `📋 Tasks`, `🛡️ Engagements`, `⚖️ Proposals`, `👥 Roster`, `⚡ Stream`, `🚀 Dispatch`) directly in the header, while secondary tools (Integrations, Budgets, Scope Intake, Hire, Slack, Memories, Tiki Bar, Files, Sound, Fullscreen) are organized into a responsive `⋯ More ▾` glass dropdown menu.
- **Clean First-Person Boss Mode**: Entering First-Person Boss Mode automatically collapses open drawers and hides the camera bar for an immersive walk experience. Exiting first-person mode seamlessly restores the previous drawer state and camera switcher.

---

## 10. Phase N.1: Deployment Preparation & Production Readiness

```
src/
├── cli/
│   └── commands.ts         # Honors PORT, HOST, and autostarts in non-interactive / container runtimes
└── server/
    └── server.ts           # Resilient static asset path fallback and requireAdminAuth production middleware
```

### 10.1 Port & Host Binding in Container Runtimes
- **Dynamic Port & Host**: In [`src/cli/commands.ts`](../src/cli/commands.ts), the default CLI action and `server` command check `process.env.PORT || '3000'` and `process.env.HOST || '0.0.0.0'`. This allows dynamic port binding in Google Cloud Run, AI Studio container environments, and PaaS hosts without hardcoded `localhost:3000`.
- **Non-Interactive Autostart**: If `process.env.PORT` is set, `NODE_ENV === 'production'`, or `!process.stdin.isTTY`, the CLI avoids starting an interactive prompt and instead automatically starts the HTTP and WebSocket server.

### 10.2 Resilient Static Asset Delivery
- **Fallback Resolution**: In [`src/server/server.ts`](../src/server/server.ts), static asset directory resolution checks `path.join(process.cwd(), 'public')` first, falling back to `path.resolve(__dirname, '../../public')` if the current working directory differs from the repository root (e.g., when launched from nested directories or container entrypoints).
- **Dynamic Origin WebSocket**: Frontend client (`public/index.html`) derives WebSocket URL from `window.location.host` (`ws://${window.location.host}/ws` or `wss://${window.location.host}/ws`), eliminating hardcoded loopback addresses.

### 10.3 Production Administrative Security Boundaries
- **Production Guard (`requireAdminAuth`)**: In [`src/server/server.ts`](../src/server/server.ts), sensitive endpoints (`/api/tools/execute`, `/api/engagements/:id/authorize`, `/api/integrations/:id/config`) require an authorized `ADMIN_API_KEY` passed via `Authorization: Bearer <key>` or `X-Admin-Key: <key>` when `NODE_ENV === 'production'` and `ADMIN_API_KEY` is configured.
- **Local Dev & CI Compatibility**: In test suites and local development (`NODE_ENV !== 'production'` or when `ADMIN_API_KEY` is unset), endpoints execute without mandatory bearer tokens, preserving automated test isolation.

### 10.4 Persistence & Secret Invariants for Cloud Deployments
- **State Isolation & Storage**: Persistent company records (`tasks.json`, `org.json`, `engagements.json`, `credentials.enc.json`) reside in `data/` by default or under the directory specified by `AGENT_DATA_DIR`. In ephemeral container sandboxes (e.g., Cloud Run), `AGENT_DATA_DIR` must point to a mounted persistent volume or Cloud Storage fuse mount to survive instance restarts.
- **Master Encryption Key**: Encrypted credentials in `data/credentials.enc.json` require `INTEGRATION_SECRET_KEY` or `AGENT_CREDENTIAL_KEY` set in the environment to unlock integration credentials upon restart. If unset, it falls back to the deterministic local dev key.

---

## 11. Phase Q & Q.1: Headcount-Based Skill Registry & Governance

```
src/skills/
├── types.ts              # SkillDefinition, SkillTrigger, ParameterSchema, SkillEvaluationResult
├── SkillRegistry.ts      # Singleton registry, trigger scoring, subtask decomposition & boundary guards
├── defaultSkills.ts      # 12 foundational company skills across Security, Engineering, Research & QA
└── parser.ts             # Markdown SKILL.md specification parser
```

### 11.1 Native Skill Specification & Contracts
- **Standardized Schema**: Native company skills define `id`, `name`, `department`, `description` (>= 80 chars), `triggers` (intent, keywords, regex patterns), `parameters`, `allowedTools`, `riskLevel`, `outputContract`, and `subtasks`.
- **Reviewer-Class Invariants**: Reviewer-class agents are strictly read-only and prohibited from executing active testing tools, running shell commands (`command_runner`), or performing mutating filesystem/git operations.
- **Independence Enforcement**: Task creators and assigned workers are prohibited from peer-reviewing or certifying their own deliverables.

---

## 12. Phase Q.2: Secure Ephemeral Execution Runtime & Trusted Executive Authorization

```
src/core/
├── SecureExecutionRuntime.ts  # Ephemeral Docker container isolation, capability dropping & resource limits
└── TrustedExecutiveAuth.ts    # HMAC-SHA256 signed executive grants, replay protection & identity separation
```

### 12.1 Ephemeral Container Execution Sandbox
- **Non-Root & Dropped Capabilities**: Shell commands executed via `CommandRunnerTool` run in ephemeral containers (`alpine:latest`, `node:20-alpine`) with `--user 1000:1000`, `--cap-drop=ALL`, and `--security-opt=no-new-privileges`.
- **Read-Only Root Filesystem**: Rootfs is read-only (`--read-only`), with memory-backed tmpfs (`/tmp:rw,noexec,nosuid,size=64m`).
- **Resource Quotas**: Hard limits of `--cpus=1.0`, `--memory=512m`, `--pids-limit=64`, and execution timeouts with immediate container cleanup (`--rm`, `--stop-timeout=1`, and forced SIGKILL).
- **Default-Deny Network Gating**: Network access is disabled by default (`--network=none`). Escalation to `--network=bridge` is strictly conditioned on both `allowNetwork === true` and `isAuthorizedActiveTesting === true`.
- **Workspace Boundary Enforcement**: Filesystem mounts are confined to task-specific workspaces under `workspace/task-<id>`. Direct mounts to host root directories, repository root (`process.cwd()`), or `/var/run/docker.sock` throw immediate security violations.

### 12.2 Cryptographic Executive Authorization
- **HMAC-SHA256 Signed Grants**: Resolving blocking reviewer findings requires a cryptographically signed `ExecutiveGrant` bound to the exact `taskId` and `action` (`complete_task` or `unblock_task`).
- **Untrusted Caller String Rejection**: Plain string tokens (e.g. `verifiedBy: 'mgr-ava'`) or unverified caller objects are completely rejected.
- **Anti-Replay Nonce Cache**: In-memory nonce cache ensures grants cannot be replayed or reused.
- **Separation of Principals**:
  - `HUMAN_BOSS` (`boss-user`): Requires authenticated admin API credentials (`x-admin-key`).
  - `AI_EXECUTIVE_MANAGER` (`mgr-ava`): Minted during autonomous executive review in `OfficeEngine`.


