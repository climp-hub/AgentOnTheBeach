# Graph Report - AgentOnTheBeach  (2026-10-15)

## Corpus Check
- 112 files · ~151,992 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 2)

## Summary
- 1220 nodes · 3307 edges · 52 communities (39 shown, 13 thin omitted)
- Extraction: 92% EXTRACTED · 8% INFERRED · 0% AMBIGUOUS · INFERRED: 255 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `38614799`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- BaseAgent
- VoxelCharacter
- ScopeValidator
- FirstPersonBossController
- ManagerAgent.ts
- ModelRoutingService
- ConversationManager
- WorkdayScheduler
- IntegrationRegistry
- OfficeEngine
- package.json
- compilerOptions
- InteractiveCLI
- dependencies
- devDependencies
- interactive.ts
- scripts
- FirstPersonBossController
- run.sh
- OrgChart
- CharacterManager
- MeetingRoom
- CharacterAnimationStateMachine
- 🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem
- 1. Core Component Map
- VoxelCharacter
- 7. Integrations Hub & Model Routing APIs (Phase K)
- InteractionRegistry
- 1. Features & Mini-Games
- IVoxelCharacter
- 1. Tool Suite Capabilities
- 1. System Components
- 1. Capabilities
- .dispose
- ClaudeCodeAdapter.ts
- CharacterManager.ts
- CredentialStore
- 🏝️ Agent Office on the Beach: Master Evolution Plan
- OpenCodeAdapter
- 2. Step-by-Step Lifecycle Tracing
- TaskBoard
- VoxelResourceCache
- CharacterAnimationStateMachine
- OmniRouterGatewayAdapter
- 4. Preflight Checklist for Next Coding Task
- ref_path
- core/types.ts
- run-all-tests.ts
- EngagementService
- ref_fs
- AgentProfile

## God Nodes (most connected - your core abstractions)
1. `OrgChart` - 67 edges
2. `OfficeEngine` - 63 edges
3. `WorkdayScheduler` - 50 edges
4. `TaskBoard` - 41 edges
5. `BaseAgent` - 39 edges
6. `MeetingRoom` - 38 edges
7. `EngagementService` - 36 edges
8. `Task` - 35 edges
9. `FirstPersonBossController` - 33 edges
10. `HRRecruitmentService` - 31 edges

## Surprising Connections (you probably didn't know these)
- `6. HR & Dynamic Recruitment APIs` --references--> `OrgChart`  [INFERRED]
  docs/API_REFERENCE.md → src/core/OrgChart.ts
- `2. Integration Readiness Matrix (Phase L Audit)` --references--> `ScopeValidator`  [INFERRED]
  docs/PROJECT_STATUS.md → src/core/ScopeValidator.ts
- `8.3 In-World Employee Inspection` --references--> `SecretRedactor`  [INFERRED]
  docs/ARCHITECTURE.md → src/core/SecretRedactor.ts
- `Step 7: Telemetry & State Persistence` --references--> `OfficeEvent`  [INFERRED]
  docs/DATA_FLOW.md → src/core/types.ts
- ``GET /api/company/state`` --references--> `CompanyExecutiveState`  [INFERRED]
  docs/API_REFERENCE.md → src/core/types.ts

## Import Cycles
- None detected.

## Communities (52 total, 13 thin omitted)

### Community 0 - "BaseAgent"
Cohesion: 0.06
Nodes (25): 1. Feature Verification Matrix, BaseAgent, ModelPersistence, PersistedAgentModel, AgentModelConfig, getModelConfig(), MODEL_CATALOG, ModelCapabilities (+17 more)

### Community 2 - "ScopeValidator"
Cohesion: 0.07
Nodes (28): Antigravity Project Instructions, Graphify & Architectural Navigation Rules, RFC-1918, RFC-5737, 4. Architectural Boundaries and Invariants, Step 4: Task Execution & Attributable Tool Records, 2. Defense-in-Depth SSRF & DNS Protection, Layer 1: Hostname & Prohibited Name Evaluation (+20 more)

### Community 3 - "FirstPersonBossController"
Cohesion: 0.10
Nodes (3): FirstPersonBossController, IInteractable, InteractionRegistry

### Community 4 - "ManagerAgent.ts"
Cohesion: 0.20
Nodes (11): 3.1 Task Intent Categories (`TaskIntentCategory`), 3.2 Ava Assistant Response Types (`AvaAssistantResponseType`), 3. Phase J Specifications, ManagerAgent, AvaResponseValidator, ValidationOutcome, AvaAssistantResponse, AvaAssistantResponseType (+3 more)

### Community 5 - "ModelRoutingService"
Cohesion: 0.14
Nodes (5): 2. Architecture & Subsystem Highlights, 4.4 Atomic Concurrency Budget Reservation, ModelRoutingService, RoutingPolicy, BudgetConfig

### Community 6 - "ConversationManager"
Cohesion: 0.16
Nodes (5): ConversationManager, ConversationPersistence, PersistedConversationState, ConversationMessage, ConversationSession

### Community 7 - "WorkdayScheduler"
Cohesion: 0.10
Nodes (6): DayPhase, ScheduleState, TimeMode, WorkdayPhase, WorkStatus, WorkdayScheduler

### Community 8 - "IntegrationRegistry"
Cohesion: 0.20
Nodes (4): IntegrationRegistry, IIntegrationAdapter, IntegrationConfig, IntegrationId

### Community 9 - "OfficeEngine"
Cohesion: 0.17
Nodes (7): Step 3: Formal Intake, Engagement Creation & Delegation, ws, getAvailableModels(), OfficeEngine, OfficeEvent, main(), OfficeWebSocketManager

### Community 10 - "package.json"
Cohesion: 0.09
Nodes (22): author, description, keywords, license, main, name, version, commander (+14 more)

### Community 11 - "compilerOptions"
Cohesion: 0.13
Nodes (14): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, lib, module, moduleResolution, outDir, resolveJsonModule (+6 more)

### Community 13 - "dependencies"
Cohesion: 0.20
Nodes (10): dependencies, chalk, cli-table3, commander, cors, dotenv, express, inquirer (+2 more)

### Community 14 - "devDependencies"
Cohesion: 0.17
Nodes (12): devDependencies, three, ts-node, tsx, @types/cors, @types/express, @types/inquirer, @types/node (+4 more)

### Community 15 - "interactive.ts"
Cohesion: 0.39
Nodes (6): chalk, cli-table3, inquirer, BANNER, formatBadge(), formatStatus()

### Community 16 - "scripts"
Cohesion: 0.25
Nodes (8): scripts, build, cli, org, server, standup, start, test

### Community 19 - "OrgChart"
Cohesion: 0.06
Nodes (20): CompanyStateService, HRPersistence, PersistedHRState, HRRecruitmentService, getDefaultModelForRole(), OrgChart, OrgPersistence, PersistedOrgState (+12 more)

### Community 21 - "MeetingRoom"
Cohesion: 0.07
Nodes (11): ChatManager, MeetingRoom, MemoryManager, AgentMemory, ChatMessage, CollaborationDialogueTurn, CollaborationRequest, Meeting (+3 more)

### Community 23 - "🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem"
Cohesion: 0.13
Nodes (14): 1. Installation, 2. Launch Interactive Office Console, 3. Direct CLI Commands, 4. Launch REST & WebSocket API Server, 🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem, ⏰ Authoritative Real-Time Architecture (Asia/Kolkata • IST), 🔌 Connecting Open-Source LLMs (Ollama / vLLM / LM Studio), Hierarchy Roles: (+6 more)

### Community 24 - "1. Core Component Map"
Cohesion: 0.08
Nodes (25): 1. Core Component Map, 2.1 Ava Request Lifecycle, 2.2 Task Delegation and Tool Execution Lifecycle, 2. Mermaid Diagrams, 5.1 Integration Adapters (`src/integrations/`), 5.2 Model Routing & Budget Controls (`src/core/ModelRoutingService.ts`), 5.3 Physical Meeting Rooms (`src/core/MeetingRoom.ts`), 5. Phase K: Integrations Hub, Model Routing & Budget Architecture (+17 more)

### Community 26 - "7. Integrations Hub & Model Routing APIs (Phase K)"
Cohesion: 0.06
Nodes (35): 1. Executive Manager & Assistant APIs, 2. Formal Engagements & Scope APIs, 4. Attributable Tool Execution APIs, 5. Findings & Independent QA APIs, 6. HR & Dynamic Recruitment APIs, 7. Integrations Hub & Model Routing APIs (Phase K), 7. WebSocket Streaming (`/ws`), Connection Handshake (+27 more)

### Community 27 - "InteractionRegistry"
Cohesion: 0.13
Nodes (4): generateEmployeeAppearance(), hashString(), InteractionRegistry, WorkforceStateMapper

### Community 28 - "1. Features & Mini-Games"
Cohesion: 0.22
Nodes (8): 1. Features & Mini-Games, 2.1 Beach Volleyball Court & Physics Mini-Game, 2.2 Campfire Acoustic Guitar & Jam Session, 2.3 Interactive Tiki Bar Drink Ordering Menu, 2.4 Dynamic Weather & Time-of-Day Engine, 2. Deliverables Checklist, Objective, 🏖️ Phase 2: Beach Activities & Physical World Agency

### Community 30 - "1. Tool Suite Capabilities"
Cohesion: 0.25
Nodes (7): 1.1 Web Search & Live Scraper Tool, 1.2 Automated Git Branching & Pull Request Flow, 1.3 In-World 3D Holographic Code Inspector, 1. Tool Suite Capabilities, 2. Deliverables Checklist, Objective, 🛠️ Phase 1: Real Tool & Execution Expansion

### Community 31 - "1. System Components"
Cohesion: 0.25
Nodes (7): 1. System Components, 2. Deliverables Checklist, 3.1 24-Hour Circadian Workday Rhythm, 3.2 Dynamic Hiring & Procedural Desk Construction, 3.3 Persistent Vector Memory & Beach Banter, Objective, 👥 Phase 3: Autonomous Workday Schedule & HR Management

### Community 32 - "1. Capabilities"
Cohesion: 0.25
Nodes (7): 1. Capabilities, 2. Deliverables Checklist, 4.1 First-Person "Walk the Beach as the Boss" Mode, 4.2 3D Spatial Audio & Agent TTS Voices, 4.3 WebXR & Virtual Reality Support, Objective, 🎮 Phase 4: Boss Mode, Spatial Audio & VR Presence

### Community 34 - "ClaudeCodeAdapter.ts"
Cohesion: 0.24
Nodes (8): ClaudeCodeAdapter, execAsync, DiscoveredModel, ExecutionOptions, ExecutionResult, IntegrationHealthResult, IntegrationStatus, ModelTier

### Community 35 - "CharacterManager.ts"
Cohesion: 0.15
Nodes (18): three, CASUAL_TOPS, DEPARTMENT_ACCENTS, generateEmployeeAppearance(), HAIR_COLORS, hashString(), SHOE_COLORS, SKIN_TONES (+10 more)

### Community 37 - "🏝️ Agent Office on the Beach: Master Evolution Plan"
Cohesion: 0.40
Nodes (4): 🏝️ Agent Office on the Beach: Master Evolution Plan, 🎯 Current Status, 📑 Phased Plan Documents, 🗺️ Roadmap Architecture Overview

### Community 38 - "OpenCodeAdapter"
Cohesion: 0.31
Nodes (6): 4.1 Secret Redaction Pipeline, 4.2 CredentialStore Encrypted Persistence (Phase K & L Hardening), 4.3 Bounded Workspace Execution for CLI Runtimes, 4. Credential & Secret Protection, execAsync, OpenCodeAdapter

### Community 39 - "2. Step-by-Step Lifecycle Tracing"
Cohesion: 0.04
Nodes (40): 1. Complete Lifecycle Overview, 2. Step-by-Step Lifecycle Tracing, Step 1: Intake & Secret Redaction, Step 2: Grounded Reasoning & Server-Side Validation, Step 4b: Model Routing & Pre-Execution Budget Gating, Step 5: Independent Quality Assurance (QA), Step 6: Deliverable Compilation & Reporting, Step 7: Telemetry & State Persistence (+32 more)

### Community 40 - "TaskBoard"
Cohesion: 0.07
Nodes (15): 3. Tasks & Dependency DAG APIs, `GET /api/tasks`, `GET /api/tasks/:id/dependencies`, `PATCH /api/tasks/:id/status`, `POST /api/tasks`, WorkforceStateMapper, TaskBoard, PersistedTaskState (+7 more)

### Community 42 - "CharacterAnimationStateMachine"
Cohesion: 0.27
Nodes (4): AnimationKinematicsConfig, CharacterAnimationStateMachine, DEFAULT_KINEMATICS, CharacterJoints

### Community 45 - "4. Preflight Checklist for Next Coding Task"
Cohesion: 0.50
Nodes (4): 1. Verified Baseline State, 3. Graphify Knowledge Graph Integration, 4. Preflight Checklist for Next Coding Task, Engineering Handoff — Next Task Context

### Community 46 - "ref_path"
Cohesion: 0.15
Nodes (4): SecretRedactor, createServer(), repoDataDir, testDataDir

### Community 47 - "core/types.ts"
Cohesion: 0.14
Nodes (22): AgentMood, AgentPermissions, AgentPersonality, AgentPersonalityTraits, CollaborationStatus, Department, DepartmentSummary, EngagementApprovalRecord (+14 more)

### Community 48 - "run-all-tests.ts"
Cohesion: 0.50
Nodes (3): repoDataDir, testDataDir, testSuites

### Community 52 - "EngagementService"
Cohesion: 0.09
Nodes (13): EngagementPersistence, PersistedEngagementState, EngagementService, FindingPersistence, PersistedFindingState, FindingsService, EngagementAuthorizationStatus, EngagementDeliverableRef (+5 more)

### Community 53 - "ref_fs"
Cohesion: 0.26
Nodes (4): ModelAssignment, ModelProfileType, PersistenceConfig, EncryptedPayload

### Community 55 - "AgentProfile"
Cohesion: 0.18
Nodes (7): CapacityAssessmentResult, PlannedEngagementTask, TeamLeadAgent, WorkerAgent, AgentProfile, SubTask, TaskReview

## Knowledge Gaps
- **14 isolated node(s):** `uuid`, `@types/cors`, `@types/express`, `@types/inquirer`, `@types/node` (+9 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 331 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **13 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `OfficeEngine` connect `OfficeEngine` to `ScopeValidator`, `ManagerAgent.ts`, `ModelRoutingService`, `ConversationManager`, `WorkdayScheduler`, `TaskBoard`, `InteractiveCLI`, `phaseN_visual_refinement.test.ts`, `ref_path`, `core/types.ts`, `interactive.ts`, `OrgChart`, `EngagementService`, `MeetingRoom`, `ref_fs`, `AgentProfile`, `1. Core Component Map`?**
  _High betweenness centrality (0.101) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `OrgChart` (e.g. with `6. HR & Dynamic Recruitment APIs` and `1. Core Component Map`) actually correct?**
  _`OrgChart` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `uuid`, `@types/cors`, `@types/express` to the rest of the system?**
  _14 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `BaseAgent` be split into smaller, more focused modules?**
  _Cohesion score 0.059370725034199726 - nodes in this community are weakly interconnected._
- **Why does `OrgChart` connect `OrgChart` to `BaseAgent`, `ScopeValidator`, `WorkdayScheduler`, `TaskBoard`, `OfficeEngine`, `ref_path`, `core/types.ts`, `EngagementService`, `MeetingRoom`, `AgentProfile`, `1. Core Component Map`, `7. Integrations Hub & Model Routing APIs (Phase K)`?**
  _High betweenness centrality (0.074) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `OfficeEngine` (e.g. with `1. Core Component Map` and `Step 3: Formal Intake, Engagement Creation & Delegation`) actually correct?**
  _`OfficeEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `ScopeValidator` be split into smaller, more focused modules?**
  _Cohesion score 0.0676056338028169 - nodes in this community are weakly interconnected._