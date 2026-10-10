# Graph Report - AgentOnTheBeach  (2026-10-10)

## Corpus Check
- 107 files · ~137,345 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 2)

## Summary
- 1180 nodes · 3168 edges · 43 communities (30 shown, 13 thin omitted)
- Extraction: 92% EXTRACTED · 8% INFERRED · 0% AMBIGUOUS · INFERRED: 252 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `8e51cf28`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- BaseAgent
- core/types.ts
- phaseI_production_readiness.test.ts
- FirstPersonBossController
- server.ts
- phaseJ_conversational_assistant.test.ts
- WorkdayScheduler
- EngagementService
- OfficeEngine
- package.json
- compilerOptions
- commands.ts
- dependencies
- devDependencies
- interactive.ts
- scripts
- FirstPersonBossController
- run.sh
- HRRecruitmentService
- CharacterManager
- OrgChart
- CharacterAnimationStateMachine
- 🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem
- docs/README.md
- VoxelCharacter
- 7. Integrations Hub & Model Routing APIs (Phase K)
- InteractionRegistry
- 1. Features & Mini-Games
- IVoxelCharacter
- main
- 1. System Components
- 1. Capabilities
- voxel-characters.js
- ModelRoutingService
- appearance.ts
- HRPersistence
- 🏝️ Agent Office on the Beach: Master Evolution Plan
- ToolExecutionService
- VoxelCharacter
- VoxelResourceCache
- CharacterAnimationStateMachine

## God Nodes (most connected - your core abstractions)
1. `OrgChart` - 67 edges
2. `OfficeEngine` - 59 edges
3. `WorkdayScheduler` - 50 edges
4. `TaskBoard` - 41 edges
5. `BaseAgent` - 39 edges
6. `MeetingRoom` - 38 edges
7. `EngagementService` - 36 edges
8. `FirstPersonBossController` - 32 edges
9. `HRRecruitmentService` - 31 edges
10. `Task` - 29 edges

## Surprising Connections (you probably didn't know these)
- `6. HR & Dynamic Recruitment APIs` --references--> `OrgChart`  [INFERRED]
  docs/API_REFERENCE.md → src/core/OrgChart.ts
- `2. Integration Readiness Matrix (Phase L Audit)` --references--> `ScopeValidator`  [INFERRED]
  docs/PROJECT_STATUS.md → src/core/ScopeValidator.ts
- ``PATCH /api/tasks/:id/status`` --references--> `Task`  [INFERRED]
  docs/API_REFERENCE.md → src/core/types.ts
- ``POST /api/tasks`` --references--> `Task`  [INFERRED]
  docs/API_REFERENCE.md → src/core/types.ts
- `4.2 CredentialStore Encrypted Persistence (Phase K & L Hardening)` --references--> `CredentialStore`  [INFERRED]
  docs/SECURITY_MODEL.md → src/integrations/CredentialStore.ts

## Import Cycles
- None detected.

## Communities (43 total, 13 thin omitted)

### Community 0 - "BaseAgent"
Cohesion: 0.06
Nodes (20): 1. Feature Verification Matrix, BaseAgent, ModelPersistence, PersistedAgentModel, getModelConfig(), ProviderType, AgentRoutineState, AgentVitals (+12 more)

### Community 1 - "core/types.ts"
Cohesion: 0.05
Nodes (48): CapacityAssessmentResult, PlannedEngagementTask, TeamLeadAgent, WorkerAgent, MemoryManager, AgentModelConfig, getDefaultModelForRole(), ModelCapabilities (+40 more)

### Community 2 - "phaseI_production_readiness.test.ts"
Cohesion: 0.07
Nodes (26): RFC-1918, RFC-5737, 4. Architectural Boundaries and Invariants, Step 4: Task Execution & Attributable Tool Records, 2. Defense-in-Depth SSRF & DNS Protection, Layer 1: Hostname & Prohibited Name Evaluation, Layer 2: IP Representation & Obfuscation Evasion, Layer 3: DNS Resolution Binding (+18 more)

### Community 3 - "FirstPersonBossController"
Cohesion: 0.09
Nodes (3): FirstPersonBossController, IInteractable, InteractionRegistry

### Community 5 - "server.ts"
Cohesion: 0.06
Nodes (29): 2. Architecture & Subsystem Highlights, 4. Preflight Checklist for Next Coding Task, 4.3 Bounded Workspace Execution for CLI Runtimes, ModelAssignment, ModelProfileType, getAvailableModels(), MODEL_CATALOG, PersistenceConfig (+21 more)

### Community 6 - "phaseJ_conversational_assistant.test.ts"
Cohesion: 0.07
Nodes (26): Antigravity Project Instructions, Graphify & Architectural Navigation Rules, 1. Executive Manager & Assistant APIs, `GET /api/assistant/sessions`, `GET /api/assistant/sessions/:id`, `GET /api/company/state`, `GET /api/proposals`, `POST /api/assistant/sessions/:id/clear` (+18 more)

### Community 7 - "WorkdayScheduler"
Cohesion: 0.13
Nodes (4): DayPhase, TimeMode, WorkdayPhase, WorkdayScheduler

### Community 8 - "EngagementService"
Cohesion: 0.09
Nodes (12): EngagementPersistence, PersistedEngagementState, EngagementService, FindingPersistence, PersistedFindingState, FindingsService, EngagementDeliverableRef, EngagementWorkType (+4 more)

### Community 9 - "OfficeEngine"
Cohesion: 0.10
Nodes (13): 1. Core Component Map, 2. Step-by-Step Lifecycle Tracing, Step 1: Intake & Secret Redaction, Step 2: Grounded Reasoning & Server-Side Validation, Step 3: Formal Intake, Engagement Creation & Delegation, Step 4b: Model Routing & Pre-Execution Budget Gating, Step 5: Independent Quality Assurance (QA), Step 6: Deliverable Compilation & Reporting (+5 more)

### Community 10 - "package.json"
Cohesion: 0.09
Nodes (21): author, description, keywords, license, main, name, version, cors (+13 more)

### Community 11 - "compilerOptions"
Cohesion: 0.13
Nodes (14): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, lib, module, moduleResolution, outDir, resolveJsonModule (+6 more)

### Community 12 - "commands.ts"
Cohesion: 0.26
Nodes (4): commander, dotenv, setupCommands(), InteractiveCLI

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

### Community 19 - "HRRecruitmentService"
Cohesion: 0.24
Nodes (5): PersistedHRState, HRRecruitmentService, CandidateProfile, HiringRequest, OnboardingPlan

### Community 21 - "OrgChart"
Cohesion: 0.06
Nodes (17): ChatManager, MeetingRoom, OrgChart, OrgPersistence, PersistedOrgState, AgentProfile, ChatMessage, CollaborationRequest (+9 more)

### Community 23 - "🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem"
Cohesion: 0.13
Nodes (14): 1. Installation, 2. Launch Interactive Office Console, 3. Direct CLI Commands, 4. Launch REST & WebSocket API Server, 🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem, ⏰ Authoritative Real-Time Architecture (Asia/Kolkata • IST), 🔌 Connecting Open-Source LLMs (Ollama / vLLM / LM Studio), Hierarchy Roles: (+6 more)

### Community 24 - "docs/README.md"
Cohesion: 0.04
Nodes (42): 2.1 Ava Request Lifecycle, 2.2 Task Delegation and Tool Execution Lifecycle, 2. Mermaid Diagrams, 5.1 Integration Adapters (`src/integrations/`), 5.2 Model Routing & Budget Controls (`src/core/ModelRoutingService.ts`), 5.3 Physical Meeting Rooms (`src/core/MeetingRoom.ts`), 5. Phase K: Integrations Hub, Model Routing & Budget Architecture, 6. Phase L1: Original Voxel Character System (`src/character/`) (+34 more)

### Community 26 - "7. Integrations Hub & Model Routing APIs (Phase K)"
Cohesion: 0.06
Nodes (33): 2. Formal Engagements & Scope APIs, 3. Tasks & Dependency DAG APIs, 4. Attributable Tool Execution APIs, 5. Findings & Independent QA APIs, 6. HR & Dynamic Recruitment APIs, 7. Integrations Hub & Model Routing APIs (Phase K), 7. WebSocket Streaming (`/ws`), Connection Handshake (+25 more)

### Community 28 - "1. Features & Mini-Games"
Cohesion: 0.22
Nodes (8): 1. Features & Mini-Games, 2.1 Beach Volleyball Court & Physics Mini-Game, 2.2 Campfire Acoustic Guitar & Jam Session, 2.3 Interactive Tiki Bar Drink Ordering Menu, 2.4 Dynamic Weather & Time-of-Day Engine, 2. Deliverables Checklist, Objective, 🏖️ Phase 2: Beach Activities & Physical World Agency

### Community 30 - "main"
Cohesion: 0.20
Nodes (9): 1. Verified Baseline State, 1.1 Web Search & Live Scraper Tool, 1.2 Automated Git Branching & Pull Request Flow, 1.3 In-World 3D Holographic Code Inspector, 1. Tool Suite Capabilities, 2. Deliverables Checklist, Objective, 🛠️ Phase 1: Real Tool & Execution Expansion (+1 more)

### Community 31 - "1. System Components"
Cohesion: 0.25
Nodes (7): 1. System Components, 2. Deliverables Checklist, 3.1 24-Hour Circadian Workday Rhythm, 3.2 Dynamic Hiring & Procedural Desk Construction, 3.3 Persistent Vector Memory & Beach Banter, Objective, 👥 Phase 3: Autonomous Workday Schedule & HR Management

### Community 32 - "1. Capabilities"
Cohesion: 0.25
Nodes (7): 1. Capabilities, 2. Deliverables Checklist, 4.1 First-Person "Walk the Beach as the Boss" Mode, 4.2 3D Spatial Audio & Agent TTS Voices, 4.3 WebXR & Virtual Reality Support, Objective, 🎮 Phase 4: Boss Mode, Spatial Audio & VR Presence

### Community 33 - "voxel-characters.js"
Cohesion: 0.25
Nodes (3): generateEmployeeAppearance(), hashString(), VoxelResourceCache

### Community 34 - "ModelRoutingService"
Cohesion: 0.10
Nodes (13): 1.1 Engagement Scoping Principles, 1.2 Passive vs. Active Testing Boundaries, 1. Scope Authorization & Testing Tiers, 3. Role-Based Access Control (RBAC), 4.1 Secret Redaction Pipeline, 4.2 CredentialStore Encrypted Persistence (Phase K & L Hardening), 4.4 Atomic Concurrency Budget Reservation, 4. Credential & Secret Protection (+5 more)

### Community 35 - "appearance.ts"
Cohesion: 0.14
Nodes (19): three, AnimationKinematicsConfig, DEFAULT_KINEMATICS, CASUAL_TOPS, DEPARTMENT_ACCENTS, generateEmployeeAppearance(), HAIR_COLORS, hashString() (+11 more)

### Community 37 - "🏝️ Agent Office on the Beach: Master Evolution Plan"
Cohesion: 0.40
Nodes (4): 🏝️ Agent Office on the Beach: Master Evolution Plan, 🎯 Current Status, 📑 Phased Plan Documents, 🗺️ Roadmap Architecture Overview

### Community 38 - "ToolExecutionService"
Cohesion: 0.21
Nodes (4): PersistedToolState, ToolExecutionPersistence, ToolExecutionService, ToolExecutionRecord

## Knowledge Gaps
- **14 isolated node(s):** `uuid`, `@types/cors`, `@types/express`, `@types/inquirer`, `@types/node` (+9 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 317 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **13 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `OfficeEngine` connect `OfficeEngine` to `core/types.ts`, `phaseI_production_readiness.test.ts`, `.getAllAgents`, `server.ts`, `phaseJ_conversational_assistant.test.ts`, `ToolExecutionService`, `EngagementService`, `WorkdayScheduler`, `commands.ts`, `phaseL2_first_person_boss.test.ts`, `interactive.ts`, `HRRecruitmentService`, `OrgChart`, `main`?**
  _High betweenness centrality (0.113) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `OrgChart` (e.g. with `6. HR & Dynamic Recruitment APIs` and `1. Core Component Map`) actually correct?**
  _`OrgChart` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `uuid`, `@types/cors`, `@types/express` to the rest of the system?**
  _14 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `BaseAgent` be split into smaller, more focused modules?**
  _Cohesion score 0.06260406260406261 - nodes in this community are weakly interconnected._
- **Why does `OrgChart` connect `OrgChart` to `BaseAgent`, `core/types.ts`, `phaseI_production_readiness.test.ts`, `HRPersistence`, `.getAllAgents`, `ToolExecutionService`, `WorkdayScheduler`, `EngagementService`, `OfficeEngine`, `server.ts`, `HRRecruitmentService`, `7. Integrations Hub & Model Routing APIs (Phase K)`?**
  _High betweenness centrality (0.085) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `OfficeEngine` (e.g. with `1. Core Component Map` and `Step 3: Formal Intake, Engagement Creation & Delegation`) actually correct?**
  _`OfficeEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `core/types.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05385660890248046 - nodes in this community are weakly interconnected._