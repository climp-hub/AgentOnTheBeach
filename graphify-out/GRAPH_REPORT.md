# Graph Report - AgentOnTheBeach  (2026-10-10)

## Corpus Check
- 108 files · ~139,664 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 2)

## Summary
- 1185 nodes · 3198 edges · 70 communities (47 shown, 23 thin omitted)
- Extraction: 92% EXTRACTED · 8% INFERRED · 0% AMBIGUOUS · INFERRED: 252 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `9ed99dc6`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ProviderFactory.ts
- OfficeEngine.ts
- ScopeValidator
- FirstPersonBossController
- ref_fs
- phaseK_command_center_integrations.test.ts
- ManagerAgent.ts
- WorkdayScheduler
- OfficeEngine
- server.ts
- package.json
- compilerOptions
- InteractiveCLI
- dependencies
- devDependencies
- interactive.ts
- scripts
- FirstPersonBossController
- run.sh
- HRRecruitmentService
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
- voxel-characters.js
- ModelRoutingService
- AgentProfile
- IntegrationRegistry
- 🏝️ Agent Office on the Beach: Master Evolution Plan
- CredentialStore
- 2. Step-by-Step Lifecycle Tracing
- TaskBoard
- VoxelCharacter
- CharacterAnimationStateMachine
- Testing Strategy & Test Suite Reference
- Development Setup Guide
- 3. Verification Categorization
- phaseL2_1_visual_qa.test.ts
- OrgChart
- Security Model & Threat Mitigation
- core/types.ts
- OmniRouterGatewayAdapter
- BaseAgent
- FindingsService
- ChatManager
- models.ts
- InteractionRegistry
- ClaudeCodeAdapter
- createServer
- MemoryManager
- docs/README.md
- ToolExecutionPersistence
- 3. Tasks & Dependency DAG APIs
- EngagementPersistence
- HRPersistence
- TaskPersistence
- 5. Phase K: Integrations Hub, Model Routing & Budget Architecture
- OllamaProvider
- .addTranscriptEntry

## God Nodes (most connected - your core abstractions)
1. `OrgChart` - 67 edges
2. `OfficeEngine` - 60 edges
3. `WorkdayScheduler` - 50 edges
4. `TaskBoard` - 41 edges
5. `BaseAgent` - 39 edges
6. `MeetingRoom` - 38 edges
7. `EngagementService` - 36 edges
8. `FirstPersonBossController` - 33 edges
9. `HRRecruitmentService` - 31 edges
10. `VoxelCharacter` - 30 edges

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

## Communities (70 total, 23 thin omitted)

### Community 0 - "ProviderFactory.ts"
Cohesion: 0.17
Nodes (10): AnthropicProvider, GeminiProvider, GenerateOptions, ILlmProvider, ProviderHealth, MockProvider, OpenAiCompatibleProvider, execAsync (+2 more)

### Community 1 - "OfficeEngine.ts"
Cohesion: 0.19
Nodes (7): CapacityAssessmentResult, PlannedEngagementTask, TeamLeadAgent, WorkerAgent, Department, SubTask, TaskPriority

### Community 2 - "ScopeValidator"
Cohesion: 0.07
Nodes (26): RFC-1918, RFC-5737, 4. Architectural Boundaries and Invariants, Step 4: Task Execution & Attributable Tool Records, 2. Defense-in-Depth SSRF & DNS Protection, Layer 1: Hostname & Prohibited Name Evaluation, Layer 2: IP Representation & Obfuscation Evasion, Layer 3: DNS Resolution Binding (+18 more)

### Community 4 - "ref_fs"
Cohesion: 0.17
Nodes (10): 1. Verified Baseline State, 3. Graphify Knowledge Graph Integration, 4. Preflight Checklist for Next Coding Task, Engineering Handoff — Next Task Context, ModelAssignment, ModelProfileType, PersistenceConfig, repoDataDir (+2 more)

### Community 5 - "phaseK_command_center_integrations.test.ts"
Cohesion: 0.22
Nodes (9): EncryptedPayload, execAsync, OpenCodeAdapter, DiscoveredModel, ExecutionOptions, ExecutionResult, IntegrationHealthResult, IntegrationStatus (+1 more)

### Community 6 - "ManagerAgent.ts"
Cohesion: 0.09
Nodes (20): Antigravity Project Instructions, Graphify & Architectural Navigation Rules, 3.1 Task Intent Categories (`TaskIntentCategory`), 3.2 Ava Assistant Response Types (`AvaAssistantResponseType`), 3. Phase J Specifications, ManagerAgent, AvaResponseValidator, ValidationOutcome (+12 more)

### Community 7 - "WorkdayScheduler"
Cohesion: 0.11
Nodes (4): DayPhase, TimeMode, WorkdayPhase, WorkdayScheduler

### Community 8 - "OfficeEngine"
Cohesion: 0.13
Nodes (11): 1. Core Component Map, CompanyStateService, PersistedEngagementState, EngagementService, OfficeEngine, PersistedToolState, ToolExecutionService, EngagementAuthorizationStatus (+3 more)

### Community 9 - "server.ts"
Cohesion: 0.17
Nodes (6): Step 7: Telemetry & State Persistence, cors, express, ws, OfficeEvent, OfficeWebSocketManager

### Community 10 - "package.json"
Cohesion: 0.11
Nodes (18): author, description, keywords, license, main, name, version, ts-node (+10 more)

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

### Community 19 - "HRRecruitmentService"
Cohesion: 0.16
Nodes (9): PersistedHRState, HRRecruitmentService, CandidateEvaluation, CandidateProfile, HireAgentRequest, HiringRequest, OnboardingPlan, RoleLevel (+1 more)

### Community 21 - "MeetingRoom"
Cohesion: 0.19
Nodes (3): MeetingRoom, Meeting, MeetingRoomDef

### Community 23 - "🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem"
Cohesion: 0.13
Nodes (14): 1. Installation, 2. Launch Interactive Office Console, 3. Direct CLI Commands, 4. Launch REST & WebSocket API Server, 🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem, ⏰ Authoritative Real-Time Architecture (Asia/Kolkata • IST), 🔌 Connecting Open-Source LLMs (Ollama / vLLM / LM Studio), Hierarchy Roles: (+6 more)

### Community 24 - "System Architecture"
Cohesion: 0.18
Nodes (10): 2.1 Ava Request Lifecycle, 2.2 Task Delegation and Tool Execution Lifecycle, 2. Mermaid Diagrams, 6. Phase L1: Original Voxel Character System (`src/character/`), 7.1 True First-Person Boss Controller, 7.2 Typed Reusable Interaction System, 7.3 Manager Ava 3D Conversation & Beach Office Interactions, 7.4 First-Person Experience Polish & Visual QA (Phase L2.1) (+2 more)

### Community 26 - "7. Integrations Hub & Model Routing APIs (Phase K)"
Cohesion: 0.06
Nodes (35): 1. Executive Manager & Assistant APIs, 2. Formal Engagements & Scope APIs, 4. Attributable Tool Execution APIs, 5. Findings & Independent QA APIs, 6. HR & Dynamic Recruitment APIs, 7. Integrations Hub & Model Routing APIs (Phase K), 7. WebSocket Streaming (`/ws`), Connection Handshake (+27 more)

### Community 28 - "1. Features & Mini-Games"
Cohesion: 0.22
Nodes (8): 1. Features & Mini-Games, 2.1 Beach Volleyball Court & Physics Mini-Game, 2.2 Campfire Acoustic Guitar & Jam Session, 2.3 Interactive Tiki Bar Drink Ordering Menu, 2.4 Dynamic Weather & Time-of-Day Engine, 2. Deliverables Checklist, Objective, 🏖️ Phase 2: Beach Activities & Physical World Agency

### Community 30 - "src/index.ts"
Cohesion: 0.18
Nodes (9): 1.1 Web Search & Live Scraper Tool, 1.2 Automated Git Branching & Pull Request Flow, 1.3 In-World 3D Holographic Code Inspector, 1. Tool Suite Capabilities, 2. Deliverables Checklist, Objective, 🛠️ Phase 1: Real Tool & Execution Expansion, dotenv (+1 more)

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
Cohesion: 0.14
Nodes (5): 2. Architecture & Subsystem Highlights, 4.4 Atomic Concurrency Budget Reservation, ModelRoutingService, RoutingPolicy, BudgetConfig

### Community 35 - "AgentProfile"
Cohesion: 0.14
Nodes (17): three, CASUAL_TOPS, DEPARTMENT_ACCENTS, HAIR_COLORS, hashString(), SHOE_COLORS, SKIN_TONES, TROUSER_COLORS (+9 more)

### Community 36 - "IntegrationRegistry"
Cohesion: 0.20
Nodes (4): IntegrationRegistry, IIntegrationAdapter, IntegrationConfig, IntegrationId

### Community 37 - "🏝️ Agent Office on the Beach: Master Evolution Plan"
Cohesion: 0.40
Nodes (4): 🏝️ Agent Office on the Beach: Master Evolution Plan, 🎯 Current Status, 📑 Phased Plan Documents, 🗺️ Roadmap Architecture Overview

### Community 39 - "2. Step-by-Step Lifecycle Tracing"
Cohesion: 0.20
Nodes (9): 1. Complete Lifecycle Overview, 2. Step-by-Step Lifecycle Tracing, Step 1: Intake & Secret Redaction, Step 2: Grounded Reasoning & Server-Side Validation, Step 3: Formal Intake, Engagement Creation & Delegation, Step 4b: Model Routing & Pre-Execution Budget Gating, Step 5: Independent Quality Assurance (QA), Step 6: Deliverable Compilation & Reporting (+1 more)

### Community 40 - "TaskBoard"
Cohesion: 0.16
Nodes (5): TaskBoard, PersistedTaskState, Task, TaskReview, TaskStatus

### Community 42 - "CharacterAnimationStateMachine"
Cohesion: 0.19
Nodes (5): AnimationKinematicsConfig, CharacterAnimationStateMachine, DEFAULT_KINEMATICS, CharacterAnimationState, CharacterJoints

### Community 43 - "Testing Strategy & Test Suite Reference"
Cohesion: 0.33
Nodes (5): 1. Test Execution Commands, 2. Test Suite Breakdown, 3. Strict Test Data Isolation, 4. Mocking vs. Live Verification, Testing Strategy & Test Suite Reference

### Community 44 - "Development Setup Guide"
Cohesion: 0.20
Nodes (10): 1. Prerequisites & Tooling, 2. Quickstart, 3. Environment Variables, 4. Graphify Knowledge Graph Setup, 5. Directory Structure Overview, 6.1 OpenCode AI CLI, 6.2 Claude Code CLI & Authentication Methods, 6.3 OmniRouter AI Gateway (+2 more)

### Community 45 - "3. Verification Categorization"
Cohesion: 0.22
Nodes (8): 1. Feature Verification Matrix, 2. Integration Readiness Matrix (Phase L Audit), 3. Verification Categorization, A. Verified by Automated Tests (CI-Ready), B. Manually & Live CLI Verified, C. Requires Real Provider Credentials, D. Known Limitations & Security Decisions, Project Implementation Status & Verification Matrix

### Community 47 - "OrgChart"
Cohesion: 0.14
Nodes (9): OrgChart, OrgPersistence, PersistedOrgState, CompanyPolicy, DepartmentDefinition, EmployeeLifecycle, DEFAULT_COMPANY_POLICY, DEFAULT_DEPARTMENTS (+1 more)

### Community 48 - "Security Model & Threat Mitigation"
Cohesion: 0.29
Nodes (6): 1.1 Engagement Scoping Principles, 1.2 Passive vs. Active Testing Boundaries, 1. Scope Authorization & Testing Tiers, 3. Role-Based Access Control (RBAC), 5. Threat Mitigations & Known Security Risks, Security Model & Threat Mitigation

### Community 49 - "core/types.ts"
Cohesion: 0.10
Nodes (22): AgentMood, AgentPermissions, AgentPersonality, AgentPersonalityTraits, CollaborationDialogueTurn, CollaborationStatus, EngagementApprovalRecord, FindingReviewStatus (+14 more)

### Community 51 - "BaseAgent"
Cohesion: 0.17
Nodes (6): BaseAgent, AgentActivityType, AgentRoutineState, AgentStatus, AgentVitals, RoutineDestination

### Community 52 - "FindingsService"
Cohesion: 0.18
Nodes (6): FindingPersistence, PersistedFindingState, FindingsService, EngagementDeliverableRef, FindingSeverity, SecurityFinding

### Community 53 - "ChatManager"
Cohesion: 0.19
Nodes (3): ChatManager, ChatMessage, CollaborationRequest

### Community 54 - "models.ts"
Cohesion: 0.16
Nodes (8): ModelPersistence, PersistedAgentModel, AgentModelConfig, getAvailableModels(), getDefaultModelForRole(), MODEL_CATALOG, ModelCapabilities, ProviderType

### Community 57 - "ClaudeCodeAdapter"
Cohesion: 0.28
Nodes (6): 4.1 Secret Redaction Pipeline, 4.2 CredentialStore Encrypted Persistence (Phase K & L Hardening), 4.3 Bounded Workspace Execution for CLI Runtimes, 4. Credential & Secret Protection, ClaudeCodeAdapter, execAsync

### Community 58 - "createServer"
Cohesion: 0.42
Nodes (3): getModelConfig(), ProviderFactory, createServer()

### Community 60 - "docs/README.md"
Cohesion: 0.33
Nodes (3): Agent Office on the Beach — Engineering Documentation, Documentation Index, High-Level System Overview

### Community 62 - "3. Tasks & Dependency DAG APIs"
Cohesion: 0.40
Nodes (5): 3. Tasks & Dependency DAG APIs, `GET /api/tasks`, `GET /api/tasks/:id/dependencies`, `PATCH /api/tasks/:id/status`, `POST /api/tasks`

### Community 67 - "5. Phase K: Integrations Hub, Model Routing & Budget Architecture"
Cohesion: 0.50
Nodes (4): 5.1 Integration Adapters (`src/integrations/`), 5.2 Model Routing & Budget Controls (`src/core/ModelRoutingService.ts`), 5.3 Physical Meeting Rooms (`src/core/MeetingRoom.ts`), 5. Phase K: Integrations Hub, Model Routing & Budget Architecture

## Knowledge Gaps
- **14 isolated node(s):** `uuid`, `@types/cors`, `@types/express`, `@types/inquirer`, `@types/node` (+9 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 318 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **23 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `OfficeEngine` connect `OfficeEngine` to `OfficeEngine.ts`, `ref_fs`, `phaseK_command_center_integrations.test.ts`, `ManagerAgent.ts`, `WorkdayScheduler`, `server.ts`, `InteractiveCLI`, `interactive.ts`, `HRRecruitmentService`, `MeetingRoom`, `src/index.ts`, `ModelRoutingService`, `2. Step-by-Step Lifecycle Tracing`, `TaskBoard`, `phaseL2_1_visual_qa.test.ts`, `OrgChart`, `FindingsService`, `ChatManager`, `.delegateEngagementToLead`, `MemoryManager`?**
  _High betweenness centrality (0.119) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `OrgChart` (e.g. with `6. HR & Dynamic Recruitment APIs` and `1. Core Component Map`) actually correct?**
  _`OrgChart` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `uuid`, `@types/cors`, `@types/express` to the rest of the system?**
  _14 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `ScopeValidator` be split into smaller, more focused modules?**
  _Cohesion score 0.07307692307692308 - nodes in this community are weakly interconnected._
- **Why does `OrgChart` connect `OrgChart` to `OfficeEngine.ts`, `WorkdayScheduler`, `OfficeEngine`, `core/types.ts`, `HRRecruitmentService`, `FindingsService`, `ChatManager`, `MeetingRoom`, `BaseAgent`, `.delegateEngagementToLead`, `7. Integrations Hub & Model Routing APIs (Phase K)`?**
  _High betweenness centrality (0.086) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `OfficeEngine` (e.g. with `1. Core Component Map` and `Step 3: Formal Intake, Engagement Creation & Delegation`) actually correct?**
  _`OfficeEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `ManagerAgent.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08653061224489796 - nodes in this community are weakly interconnected._