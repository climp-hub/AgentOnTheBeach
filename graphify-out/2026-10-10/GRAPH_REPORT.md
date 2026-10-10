# Graph Report - AgentOnTheBeach  (2026-10-10)

## Corpus Check
- 110 files · ~146,213 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 2)

## Summary
- 1201 nodes · 3251 edges · 64 communities (44 shown, 20 thin omitted)
- Extraction: 92% EXTRACTED · 8% INFERRED · 0% AMBIGUOUS · INFERRED: 252 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `7033be17`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- BaseAgent
- VoxelCharacter
- ScopeValidator
- FirstPersonBossController
- run-all-tests.ts
- phaseL_integration_lifecycle.test.ts
- ManagerAgent.ts
- WorkdayScheduler
- ToolExecutionService
- createServer
- package.json
- compilerOptions
- InteractiveCLI
- dependencies
- devDependencies
- interactive.ts
- scripts
- FirstPersonBossController
- run.sh
- OfficeEngine
- CharacterManager
- MeetingRoom
- CharacterAnimationStateMachine
- 🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem
- System Architecture
- VoxelCharacter
- 7. Integrations Hub & Model Routing APIs (Phase K)
- InteractionRegistry
- 1. Features & Mini-Games
- IVoxelCharacter
- src/index.ts
- 1. System Components
- 1. Capabilities
- .dispose
- ModelRoutingService
- AgentProfile
- IntegrationRegistry
- 🏝️ Agent Office on the Beach: Master Evolution Plan
- CredentialStore
- 2. Step-by-Step Lifecycle Tracing
- TaskBoard
- VoxelResourceCache
- CharacterAnimationStateMachine
- Testing Strategy & Test Suite Reference
- Development Setup Guide
- 3. Verification Categorization
- phaseL2_1_visual_qa.test.ts
- core/types.ts
- Security Model & Threat Mitigation
- .getFilePath
- OmniRouterGatewayAdapter
- firstPersonController.ts
- FindingsService
- ChatManager
- server.ts
- .delegateEngagementToLead
- 7. Phase L2: First-Person Boss Mode & Interactive Beach Office (`src/character/`)
- ClaudeCodeAdapter
- MemoryManager
- docs/README.md
- 3. Tasks & Dependency DAG APIs
- EngagementService
- HRPersistence
- TaskPersistence

## God Nodes (most connected - your core abstractions)
1. `OrgChart` - 67 edges
2. `OfficeEngine` - 61 edges
3. `WorkdayScheduler` - 50 edges
4. `TaskBoard` - 41 edges
5. `BaseAgent` - 39 edges
6. `MeetingRoom` - 38 edges
7. `EngagementService` - 36 edges
8. `Task` - 34 edges
9. `FirstPersonBossController` - 33 edges
10. `HRRecruitmentService` - 31 edges

## Surprising Connections (you probably didn't know these)
- `6. HR & Dynamic Recruitment APIs` --references--> `OrgChart`  [INFERRED]
  docs/API_REFERENCE.md → src/core/OrgChart.ts
- `2. Integration Readiness Matrix (Phase L Audit)` --references--> `ScopeValidator`  [INFERRED]
  docs/PROJECT_STATUS.md → src/core/ScopeValidator.ts
- ``PATCH /api/tasks/:id/status`` --references--> `Task`  [INFERRED]
  docs/API_REFERENCE.md → src/core/types.ts
- ``POST /api/tasks`` --references--> `Task`  [INFERRED]
  docs/API_REFERENCE.md → src/core/types.ts
- `Step 7: Telemetry & State Persistence` --references--> `OfficeEvent`  [INFERRED]
  docs/DATA_FLOW.md → src/core/types.ts

## Import Cycles
- None detected.

## Communities (64 total, 20 thin omitted)

### Community 0 - "BaseAgent"
Cohesion: 0.06
Nodes (23): 1. Feature Verification Matrix, BaseAgent, ModelPersistence, PersistedAgentModel, AgentModelConfig, getModelConfig(), ProviderType, AgentActivityType (+15 more)

### Community 2 - "ScopeValidator"
Cohesion: 0.07
Nodes (26): RFC-1918, RFC-5737, 4. Architectural Boundaries and Invariants, Step 4: Task Execution & Attributable Tool Records, 2. Defense-in-Depth SSRF & DNS Protection, Layer 1: Hostname & Prohibited Name Evaluation, Layer 2: IP Representation & Obfuscation Evasion, Layer 3: DNS Resolution Binding (+18 more)

### Community 4 - "run-all-tests.ts"
Cohesion: 0.40
Nodes (3): repoDataDir, testDataDir, testSuites

### Community 5 - "phaseL_integration_lifecycle.test.ts"
Cohesion: 0.23
Nodes (9): EncryptedPayload, execAsync, OpenCodeAdapter, DiscoveredModel, ExecutionOptions, ExecutionResult, IntegrationHealthResult, IntegrationStatus (+1 more)

### Community 6 - "ManagerAgent.ts"
Cohesion: 0.07
Nodes (26): Antigravity Project Instructions, Graphify & Architectural Navigation Rules, 1. Executive Manager & Assistant APIs, `GET /api/assistant/sessions`, `GET /api/assistant/sessions/:id`, `GET /api/company/state`, `GET /api/proposals`, `POST /api/assistant/sessions/:id/clear` (+18 more)

### Community 7 - "WorkdayScheduler"
Cohesion: 0.11
Nodes (4): DayPhase, TimeMode, WorkdayPhase, WorkdayScheduler

### Community 8 - "ToolExecutionService"
Cohesion: 0.21
Nodes (4): PersistedToolState, ToolExecutionPersistence, ToolExecutionService, ToolExecutionRecord

### Community 9 - "createServer"
Cohesion: 0.26
Nodes (4): ws, OfficeEvent, createServer(), OfficeWebSocketManager

### Community 10 - "package.json"
Cohesion: 0.10
Nodes (20): author, description, keywords, license, main, name, version, cors (+12 more)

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
Cohesion: 0.31
Nodes (7): chalk, cli-table3, commander, inquirer, BANNER, formatBadge(), formatStatus()

### Community 16 - "scripts"
Cohesion: 0.25
Nodes (8): scripts, build, cli, org, server, standup, start, test

### Community 19 - "OfficeEngine"
Cohesion: 0.13
Nodes (8): 1. Core Component Map, CompanyStateService, PersistedHRState, HRRecruitmentService, OfficeEngine, CandidateProfile, HiringRequest, OnboardingPlan

### Community 21 - "MeetingRoom"
Cohesion: 0.19
Nodes (4): MeetingRoom, Meeting, MeetingRoomDef, MeetingTranscriptEntry

### Community 23 - "🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem"
Cohesion: 0.13
Nodes (14): 1. Installation, 2. Launch Interactive Office Console, 3. Direct CLI Commands, 4. Launch REST & WebSocket API Server, 🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem, ⏰ Authoritative Real-Time Architecture (Asia/Kolkata • IST), 🔌 Connecting Open-Source LLMs (Ollama / vLLM / LM Studio), Hierarchy Roles: (+6 more)

### Community 24 - "System Architecture"
Cohesion: 0.20
Nodes (9): 2.1 Ava Request Lifecycle, 2.2 Task Delegation and Tool Execution Lifecycle, 2. Mermaid Diagrams, 5.1 Integration Adapters (`src/integrations/`), 5.2 Model Routing & Budget Controls (`src/core/ModelRoutingService.ts`), 5.3 Physical Meeting Rooms (`src/core/MeetingRoom.ts`), 5. Phase K: Integrations Hub, Model Routing & Budget Architecture, 6. Phase L1: Original Voxel Character System (`src/character/`) (+1 more)

### Community 26 - "7. Integrations Hub & Model Routing APIs (Phase K)"
Cohesion: 0.07
Nodes (28): 2. Formal Engagements & Scope APIs, 4. Attributable Tool Execution APIs, 5. Findings & Independent QA APIs, 6. HR & Dynamic Recruitment APIs, 7. Integrations Hub & Model Routing APIs (Phase K), 7. WebSocket Streaming (`/ws`), Connection Handshake, Event Streaming (`office_event`) (+20 more)

### Community 27 - "InteractionRegistry"
Cohesion: 0.13
Nodes (4): generateEmployeeAppearance(), hashString(), InteractionRegistry, WorkforceStateMapper

### Community 28 - "1. Features & Mini-Games"
Cohesion: 0.22
Nodes (8): 1. Features & Mini-Games, 2.1 Beach Volleyball Court & Physics Mini-Game, 2.2 Campfire Acoustic Guitar & Jam Session, 2.3 Interactive Tiki Bar Drink Ordering Menu, 2.4 Dynamic Weather & Time-of-Day Engine, 2. Deliverables Checklist, Objective, 🏖️ Phase 2: Beach Activities & Physical World Agency

### Community 30 - "src/index.ts"
Cohesion: 0.17
Nodes (10): 1. Verified Baseline State, 1.1 Web Search & Live Scraper Tool, 1.2 Automated Git Branching & Pull Request Flow, 1.3 In-World 3D Holographic Code Inspector, 1. Tool Suite Capabilities, 2. Deliverables Checklist, Objective, 🛠️ Phase 1: Real Tool & Execution Expansion (+2 more)

### Community 31 - "1. System Components"
Cohesion: 0.25
Nodes (7): 1. System Components, 2. Deliverables Checklist, 3.1 24-Hour Circadian Workday Rhythm, 3.2 Dynamic Hiring & Procedural Desk Construction, 3.3 Persistent Vector Memory & Beach Banter, Objective, 👥 Phase 3: Autonomous Workday Schedule & HR Management

### Community 32 - "1. Capabilities"
Cohesion: 0.25
Nodes (7): 1. Capabilities, 2. Deliverables Checklist, 4.1 First-Person "Walk the Beach as the Boss" Mode, 4.2 3D Spatial Audio & Agent TTS Voices, 4.3 WebXR & Virtual Reality Support, Objective, 🎮 Phase 4: Boss Mode, Spatial Audio & VR Presence

### Community 34 - "ModelRoutingService"
Cohesion: 0.14
Nodes (5): 2. Architecture & Subsystem Highlights, 4.4 Atomic Concurrency Budget Reservation, ModelRoutingService, RoutingPolicy, BudgetConfig

### Community 35 - "AgentProfile"
Cohesion: 0.21
Nodes (15): three, AnimationKinematicsConfig, DEFAULT_KINEMATICS, CASUAL_TOPS, DEPARTMENT_ACCENTS, HAIR_COLORS, SHOE_COLORS, SKIN_TONES (+7 more)

### Community 36 - "IntegrationRegistry"
Cohesion: 0.19
Nodes (4): IntegrationRegistry, IIntegrationAdapter, IntegrationConfig, IntegrationId

### Community 37 - "🏝️ Agent Office on the Beach: Master Evolution Plan"
Cohesion: 0.40
Nodes (4): 🏝️ Agent Office on the Beach: Master Evolution Plan, 🎯 Current Status, 📑 Phased Plan Documents, 🗺️ Roadmap Architecture Overview

### Community 39 - "2. Step-by-Step Lifecycle Tracing"
Cohesion: 0.18
Nodes (10): 1. Complete Lifecycle Overview, 2. Step-by-Step Lifecycle Tracing, Step 1: Intake & Secret Redaction, Step 2: Grounded Reasoning & Server-Side Validation, Step 3: Formal Intake, Engagement Creation & Delegation, Step 4b: Model Routing & Pre-Execution Budget Gating, Step 5: Independent Quality Assurance (QA), Step 6: Deliverable Compilation & Reporting (+2 more)

### Community 40 - "TaskBoard"
Cohesion: 0.14
Nodes (5): WorkforceStateMapper, TaskBoard, PersistedTaskState, Task, TaskReview

### Community 43 - "Testing Strategy & Test Suite Reference"
Cohesion: 0.33
Nodes (5): 1. Test Execution Commands, 2. Test Suite Breakdown, 3. Strict Test Data Isolation, 4. Mocking vs. Live Verification, Testing Strategy & Test Suite Reference

### Community 44 - "Development Setup Guide"
Cohesion: 0.20
Nodes (10): 1. Prerequisites & Tooling, 2. Quickstart, 3. Environment Variables, 4. Graphify Knowledge Graph Setup, 5. Directory Structure Overview, 6.1 OpenCode AI CLI, 6.2 Claude Code CLI & Authentication Methods, 6.3 OmniRouter AI Gateway (+2 more)

### Community 45 - "3. Verification Categorization"
Cohesion: 0.25
Nodes (7): 2. Integration Readiness Matrix (Phase L Audit), 3. Verification Categorization, A. Verified by Automated Tests (CI-Ready), B. Manually & Live CLI Verified, C. Requires Real Provider Credentials, D. Known Limitations & Security Decisions, Project Implementation Status & Verification Matrix

### Community 47 - "core/types.ts"
Cohesion: 0.06
Nodes (48): CapacityAssessmentResult, PlannedEngagementTask, PersistedEngagementState, OrgChart, OrgPersistence, PersistedOrgState, PersistenceConfig, AgentMood (+40 more)

### Community 48 - "Security Model & Threat Mitigation"
Cohesion: 0.29
Nodes (6): 1.1 Engagement Scoping Principles, 1.2 Passive vs. Active Testing Boundaries, 1. Scope Authorization & Testing Tiers, 3. Role-Based Access Control (RBAC), 5. Threat Mitigations & Known Security Risks, Security Model & Threat Mitigation

### Community 51 - "firstPersonController.ts"
Cohesion: 0.29
Nodes (6): BoxObstacle, FirstPersonControllerOptions, IInteractable, InteractableType, InteractionActionType, InteractionContext

### Community 52 - "FindingsService"
Cohesion: 0.27
Nodes (5): PersistedFindingState, FindingsService, EngagementDeliverableRef, FindingSeverity, SecurityFinding

### Community 53 - "ChatManager"
Cohesion: 0.23
Nodes (3): ChatManager, ChatMessage, CollaborationRequest

### Community 54 - "server.ts"
Cohesion: 0.26
Nodes (5): ModelAssignment, ModelProfileType, getAvailableModels(), MODEL_CATALOG, ModelCapabilities

### Community 55 - ".delegateEngagementToLead"
Cohesion: 0.14
Nodes (3): TeamLeadAgent, WorkerAgent, getDefaultModelForRole()

### Community 56 - "7. Phase L2: First-Person Boss Mode & Interactive Beach Office (`src/character/`)"
Cohesion: 0.40
Nodes (5): 7.1 True First-Person Boss Controller, 7.2 Typed Reusable Interaction System, 7.3 Manager Ava 3D Conversation & Beach Office Interactions, 7.4 First-Person Experience Polish & Visual QA (Phase L2.1), 7. Phase L2: First-Person Boss Mode & Interactive Beach Office (`src/character/`)

### Community 57 - "ClaudeCodeAdapter"
Cohesion: 0.28
Nodes (6): 4.1 Secret Redaction Pipeline, 4.2 CredentialStore Encrypted Persistence (Phase K & L Hardening), 4.3 Bounded Workspace Execution for CLI Runtimes, 4. Credential & Secret Protection, ClaudeCodeAdapter, execAsync

### Community 60 - "docs/README.md"
Cohesion: 0.22
Nodes (6): 3. Graphify Knowledge Graph Integration, 4. Preflight Checklist for Next Coding Task, Engineering Handoff — Next Task Context, Agent Office on the Beach — Engineering Documentation, Documentation Index, High-Level System Overview

### Community 62 - "3. Tasks & Dependency DAG APIs"
Cohesion: 0.40
Nodes (5): 3. Tasks & Dependency DAG APIs, `GET /api/tasks`, `GET /api/tasks/:id/dependencies`, `PATCH /api/tasks/:id/status`, `POST /api/tasks`

## Knowledge Gaps
- **14 isolated node(s):** `uuid`, `@types/cors`, `@types/express`, `@types/inquirer`, `@types/node` (+9 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 320 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **20 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `OfficeEngine` connect `OfficeEngine` to `ScopeValidator`, `phaseL_integration_lifecycle.test.ts`, `ManagerAgent.ts`, `WorkdayScheduler`, `ToolExecutionService`, `createServer`, `InteractiveCLI`, `interactive.ts`, `MeetingRoom`, `src/index.ts`, `ModelRoutingService`, `2. Step-by-Step Lifecycle Tracing`, `TaskBoard`, `phaseL2_1_visual_qa.test.ts`, `core/types.ts`, `FindingsService`, `ChatManager`, `server.ts`, `.delegateEngagementToLead`, `MemoryManager`, `EngagementService`?**
  _High betweenness centrality (0.096) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `OrgChart` (e.g. with `6. HR & Dynamic Recruitment APIs` and `1. Core Component Map`) actually correct?**
  _`OrgChart` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `uuid`, `@types/cors`, `@types/express` to the rest of the system?**
  _14 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `BaseAgent` be split into smaller, more focused modules?**
  _Cohesion score 0.06265432098765432 - nodes in this community are weakly interconnected._
- **Why does `OrgChart` connect `core/types.ts` to `BaseAgent`, `HRPersistence`, `ScopeValidator`, `WorkdayScheduler`, `ToolExecutionService`, `.getFilePath`, `OfficeEngine`, `FindingsService`, `ChatManager`, `MeetingRoom`, `.delegateEngagementToLead`, `7. Integrations Hub & Model Routing APIs (Phase K)`, `MemoryManager`, `EngagementService`?**
  _High betweenness centrality (0.076) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `OfficeEngine` (e.g. with `1. Core Component Map` and `Step 3: Formal Intake, Engagement Creation & Delegation`) actually correct?**
  _`OfficeEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `ScopeValidator` be split into smaller, more focused modules?**
  _Cohesion score 0.07243195785776997 - nodes in this community are weakly interconnected._