# Graph Report - AgentOnTheBeach  (2026-10-09)

## Corpus Check
- 103 files · ~128,228 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 2)

## Summary
- 1081 nodes · 2956 edges · 47 communities (40 shown, 7 thin omitted)
- Extraction: 92% EXTRACTED · 8% INFERRED · 0% AMBIGUOUS · INFERRED: 243 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `836aba4e`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ProviderFactory.ts
- core/types.ts
- ScopeValidator
- BaseAgent
- MemoryManager
- phaseK_command_center_integrations.test.ts
- ManagerAgent.ts
- WorkdayScheduler
- FindingsService
- OfficeEngine
- package.json
- compilerOptions
- InteractiveCLI
- dependencies
- devDependencies
- interactive.ts
- scripts
- server.ts
- run.sh
- HRRecruitmentService
- VoxelCharacter
- MeetingRoom
- TaskBoard
- 🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem
- docs/README.md
- OrgChart
- 7. Integrations Hub & Model Routing APIs (Phase K)
- 3. Verification Categorization
- 1. Features & Mini-Games
- IVoxelCharacter
- 1. Tool Suite Capabilities
- 1. System Components
- 1. Capabilities
- phaseI_production_readiness.test.ts
- .getFilePath
- appearance.ts
- .getAgent
- 🏝️ Agent Office on the Beach: Master Evolution Plan
- EngagementService
- AgentProfile
- VoxelCharacter
- VoxelResourceCache
- CharacterAnimationStateMachine
- ModelPersistence
- OrgPersistence.ts
- ToolExecutionService
- 3. Tasks & Dependency DAG APIs

## God Nodes (most connected - your core abstractions)
1. `OrgChart` - 67 edges
2. `OfficeEngine` - 57 edges
3. `WorkdayScheduler` - 50 edges
4. `TaskBoard` - 41 edges
5. `BaseAgent` - 39 edges
6. `MeetingRoom` - 38 edges
7. `EngagementService` - 36 edges
8. `HRRecruitmentService` - 31 edges
9. `Task` - 29 edges
10. `VoxelCharacter` - 26 edges

## Surprising Connections (you probably didn't know these)
- `6. HR & Dynamic Recruitment APIs` --references--> `OrgChart`  [INFERRED]
  docs/API_REFERENCE.md → src/core/OrgChart.ts
- `2. Integration Readiness Matrix (Phase L Audit)` --references--> `ScopeValidator`  [INFERRED]
  docs/PROJECT_STATUS.md → src/core/ScopeValidator.ts
- ``PATCH /api/tasks/:id/status`` --references--> `Task`  [INFERRED]
  docs/API_REFERENCE.md → src/core/types.ts
- ``POST /api/tasks`` --references--> `Task`  [INFERRED]
  docs/API_REFERENCE.md → src/core/types.ts
- ``GET /api/company/state`` --references--> `CompanyExecutiveState`  [INFERRED]
  docs/API_REFERENCE.md → src/core/types.ts

## Import Cycles
- None detected.

## Communities (47 total, 7 thin omitted)

### Community 0 - "ProviderFactory.ts"
Cohesion: 0.14
Nodes (11): AnthropicProvider, GeminiProvider, GenerateOptions, ILlmProvider, ProviderHealth, MockProvider, OllamaProvider, OpenAiCompatibleProvider (+3 more)

### Community 1 - "core/types.ts"
Cohesion: 0.14
Nodes (24): AgentMood, AgentPersonalityTraits, CollaborationDialogueTurn, CollaborationStatus, Department, DepartmentSummary, EngagementApprovalRecord, EngagementAuthorizationStatus (+16 more)

### Community 2 - "ScopeValidator"
Cohesion: 0.07
Nodes (26): RFC-1918, RFC-5737, 4. Architectural Boundaries and Invariants, Step 4: Task Execution & Attributable Tool Records, 2. Defense-in-Depth SSRF & DNS Protection, Layer 1: Hostname & Prohibited Name Evaluation, Layer 2: IP Representation & Obfuscation Evasion, Layer 3: DNS Resolution Binding (+18 more)

### Community 3 - "BaseAgent"
Cohesion: 0.14
Nodes (7): BaseAgent, AgentActivityType, AgentRoutineState, AgentStatus, AgentVitals, EmployeeLifecycle, RoutineDestination

### Community 5 - "phaseK_command_center_integrations.test.ts"
Cohesion: 0.05
Nodes (31): 2. Architecture & Subsystem Highlights, 4.1 Secret Redaction Pipeline, 4.2 CredentialStore Encrypted Persistence (Phase K & L Hardening), 4.3 Bounded Workspace Execution for CLI Runtimes, 4.4 Atomic Concurrency Budget Reservation, 4. Credential & Secret Protection, ModelAssignment, ModelProfileType (+23 more)

### Community 6 - "ManagerAgent.ts"
Cohesion: 0.09
Nodes (19): Antigravity Project Instructions, Graphify & Architectural Navigation Rules, 3.1 Task Intent Categories (`TaskIntentCategory`), 3.2 Ava Assistant Response Types (`AvaAssistantResponseType`), 3. Phase J Specifications, ManagerAgent, AvaResponseValidator, ValidationOutcome (+11 more)

### Community 7 - "WorkdayScheduler"
Cohesion: 0.10
Nodes (6): DayPhase, ScheduleState, TimeMode, WorkdayPhase, WorkStatus, WorkdayScheduler

### Community 8 - "FindingsService"
Cohesion: 0.24
Nodes (5): PersistedFindingState, FindingsService, EngagementDeliverableRef, FindingSeverity, SecurityFinding

### Community 9 - "OfficeEngine"
Cohesion: 0.11
Nodes (12): 2. Step-by-Step Lifecycle Tracing, Step 1: Intake & Secret Redaction, Step 2: Grounded Reasoning & Server-Side Validation, Step 3: Formal Intake, Engagement Creation & Delegation, Step 4b: Model Routing & Pre-Execution Budget Gating, Step 5: Independent Quality Assurance (QA), Step 6: Deliverable Compilation & Reporting, Step 7: Telemetry & State Persistence (+4 more)

### Community 10 - "package.json"
Cohesion: 0.10
Nodes (20): author, description, keywords, license, main, name, version, cors (+12 more)

### Community 11 - "compilerOptions"
Cohesion: 0.13
Nodes (14): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, lib, module, moduleResolution, outDir, resolveJsonModule (+6 more)

### Community 12 - "InteractiveCLI"
Cohesion: 0.28
Nodes (5): 1. Verified Baseline State, dotenv, setupCommands(), InteractiveCLI, main()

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

### Community 17 - "server.ts"
Cohesion: 0.21
Nodes (6): getAvailableModels(), getModelConfig(), MODEL_CATALOG, ModelCapabilities, ProviderFactory, createServer()

### Community 19 - "HRRecruitmentService"
Cohesion: 0.15
Nodes (7): HRPersistence, PersistedHRState, HRRecruitmentService, CandidateEvaluation, CandidateProfile, HiringRequest, OnboardingPlan

### Community 20 - "VoxelCharacter"
Cohesion: 0.05
Nodes (6): CharacterAnimationStateMachine, CharacterManager, generateEmployeeAppearance(), hashString(), VoxelCharacter, VoxelResourceCache

### Community 21 - "MeetingRoom"
Cohesion: 0.20
Nodes (4): MeetingRoom, Meeting, MeetingRoomDef, MeetingTranscriptEntry

### Community 22 - "TaskBoard"
Cohesion: 0.17
Nodes (5): TaskBoard, PersistedTaskState, Task, TaskReview, TaskStatus

### Community 23 - "🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem"
Cohesion: 0.13
Nodes (14): 1. Installation, 2. Launch Interactive Office Console, 3. Direct CLI Commands, 4. Launch REST & WebSocket API Server, 🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem, ⏰ Authoritative Real-Time Architecture (Asia/Kolkata • IST), 🔌 Connecting Open-Source LLMs (Ollama / vLLM / LM Studio), Hierarchy Roles: (+6 more)

### Community 24 - "docs/README.md"
Cohesion: 0.05
Nodes (37): 2.1 Ava Request Lifecycle, 2.2 Task Delegation and Tool Execution Lifecycle, 2. Mermaid Diagrams, 5.1 Integration Adapters (`src/integrations/`), 5.2 Model Routing & Budget Controls (`src/core/ModelRoutingService.ts`), 5.3 Physical Meeting Rooms (`src/core/MeetingRoom.ts`), 5. Phase K: Integrations Hub, Model Routing & Budget Architecture, System Architecture (+29 more)

### Community 25 - "OrgChart"
Cohesion: 0.15
Nodes (7): CompanyStateService, getDefaultModelForRole(), OrgChart, AgentPermissions, AgentPersonality, DepartmentDefinition, RoleLevel

### Community 26 - "7. Integrations Hub & Model Routing APIs (Phase K)"
Cohesion: 0.06
Nodes (35): 1. Executive Manager & Assistant APIs, 2. Formal Engagements & Scope APIs, 4. Attributable Tool Execution APIs, 5. Findings & Independent QA APIs, 6. HR & Dynamic Recruitment APIs, 7. Integrations Hub & Model Routing APIs (Phase K), 7. WebSocket Streaming (`/ws`), Connection Handshake (+27 more)

### Community 27 - "3. Verification Categorization"
Cohesion: 0.22
Nodes (8): 1. Feature Verification Matrix, 2. Integration Readiness Matrix (Phase L Audit), 3. Verification Categorization, A. Verified by Automated Tests (CI-Ready), B. Manually & Live CLI Verified, C. Requires Real Provider Credentials, D. Known Limitations & Security Decisions, Project Implementation Status & Verification Matrix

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

### Community 34 - ".getFilePath"
Cohesion: 0.13
Nodes (4): EngagementPersistence, FindingPersistence, TaskPersistence, ToolExecutionPersistence

### Community 35 - "appearance.ts"
Cohesion: 0.20
Nodes (14): three, AnimationKinematicsConfig, DEFAULT_KINEMATICS, CASUAL_TOPS, DEPARTMENT_ACCENTS, generateEmployeeAppearance(), HAIR_COLORS, hashString() (+6 more)

### Community 36 - ".getAgent"
Cohesion: 0.20
Nodes (3): ChatManager, ChatMessage, CollaborationRequest

### Community 37 - "🏝️ Agent Office on the Beach: Master Evolution Plan"
Cohesion: 0.40
Nodes (4): 🏝️ Agent Office on the Beach: Master Evolution Plan, 🎯 Current Status, 📑 Phased Plan Documents, 🗺️ Roadmap Architecture Overview

### Community 38 - "EngagementService"
Cohesion: 0.22
Nodes (4): PersistedEngagementState, EngagementService, EngagementWorkType, SecurityEngagement

### Community 39 - "AgentProfile"
Cohesion: 0.20
Nodes (7): 1. Core Component Map, CapacityAssessmentResult, PlannedEngagementTask, TeamLeadAgent, WorkerAgent, AgentProfile, SubTask

### Community 43 - "ModelPersistence"
Cohesion: 0.23
Nodes (4): ModelPersistence, PersistedAgentModel, AgentModelConfig, ProviderType

### Community 44 - "OrgPersistence.ts"
Cohesion: 0.26
Nodes (6): OrgPersistence, PersistedOrgState, CompanyPolicy, DEFAULT_COMPANY_POLICY, DEFAULT_DEPARTMENTS, DEFAULT_OFFICE_AGENTS

### Community 45 - "ToolExecutionService"
Cohesion: 0.36
Nodes (3): PersistedToolState, ToolExecutionService, ToolExecutionRecord

### Community 46 - "3. Tasks & Dependency DAG APIs"
Cohesion: 0.40
Nodes (5): 3. Tasks & Dependency DAG APIs, `GET /api/tasks`, `GET /api/tasks/:id/dependencies`, `PATCH /api/tasks/:id/status`, `POST /api/tasks`

## Knowledge Gaps
- **14 isolated node(s):** `uuid`, `@types/cors`, `@types/express`, `@types/inquirer`, `@types/node` (+9 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 280 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `OrgChart` connect `OrgChart` to `core/types.ts`, `phaseI_production_readiness.test.ts`, `BaseAgent`, `.getAgent`, `MemoryManager`, `EngagementService`, `AgentProfile`, `FindingsService`, `OfficeEngine`, `WorkdayScheduler`, `ScopeValidator`, `OrgPersistence.ts`, `ToolExecutionService`, `HRRecruitmentService`, `MeetingRoom`, `7. Integrations Hub & Model Routing APIs (Phase K)`?**
  _High betweenness centrality (0.091) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `OrgChart` (e.g. with `6. HR & Dynamic Recruitment APIs` and `1. Core Component Map`) actually correct?**
  _`OrgChart` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `uuid`, `@types/cors`, `@types/express` to the rest of the system?**
  _14 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `ProviderFactory.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.14366998577524892 - nodes in this community are weakly interconnected._
- **Why does `OfficeEngine` connect `OfficeEngine` to `core/types.ts`, `ScopeValidator`, `MemoryManager`, `phaseK_command_center_integrations.test.ts`, `ManagerAgent.ts`, `WorkdayScheduler`, `FindingsService`, `InteractiveCLI`, `interactive.ts`, `server.ts`, `HRRecruitmentService`, `MeetingRoom`, `TaskBoard`, `OrgChart`, `phaseI_production_readiness.test.ts`, `.getAgent`, `EngagementService`, `AgentProfile`, `ToolExecutionService`?**
  _High betweenness centrality (0.080) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `OfficeEngine` (e.g. with `1. Core Component Map` and `Step 3: Formal Intake, Engagement Creation & Delegation`) actually correct?**
  _`OfficeEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `core/types.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.1365079365079365 - nodes in this community are weakly interconnected._