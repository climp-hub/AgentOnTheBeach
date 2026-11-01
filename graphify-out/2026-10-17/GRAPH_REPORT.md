# Graph Report - AgentOnTheBeach  (2026-10-17)

## Corpus Check
- 116 files · ~166,334 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 2)

## Summary
- 1323 nodes · 3541 edges · 76 communities (52 shown, 24 thin omitted)
- Extraction: 92% EXTRACTED · 8% INFERRED · 0% AMBIGUOUS · INFERRED: 286 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `3c46eed8`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- BaseAgent.ts
- phaseK_command_center_integrations.test.ts
- phaseE_execution.test.ts
- FirstPersonBossController
- InteractionRegistry
- Security Model & Threat Mitigation
- MeetingRoom
- WorkdayScheduler
- TaskBoard
- ModelRoutingService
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
- docs/README.md
- CharacterAnimationStateMachine
- 🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem
- System Architecture
- VoxelCharacter
- Verified API Reference
- InteractionRegistry
- 1. Features & Mini-Games
- IVoxelCharacter
- src/index.ts
- 1. System Components
- 1. Capabilities
- .dispose
- IntegrationRegistry
- CharacterManager.ts
- 2. Step-by-Step Lifecycle Tracing
- 🏝️ Agent Office on the Beach: Master Evolution Plan
- Task
- OfficeEngine
- VoxelCharacter
- CharacterAnimationStateMachine
- ConversationManager
- CredentialStore
- phaseL2_1_visual_qa.test.ts
- Testing Strategy & Test Suite Reference
- core/types.ts
- ref_fs
- Development Setup Guide
- ClaudeCodeAdapter
- HRRecruitmentService
- EngagementService
- .delegateEngagementToLead
- BaseAgent
- Implementation Spike 1: Proven Evidence Verification & Reconnection Sequence Telemetry
- .constructor
- OrgChart.ts
- OfficeEngine.ts
- OmniRouterGatewayAdapter
- 1. Core Component Map
- ToolExecutionService
- 7. Integrations Hub & Model Routing APIs (Phase K)
- .registerAgent
- 1. Executive Manager & Assistant APIs
- 2. Formal Engagements & Scope APIs
- CompanyStateService
- HRPersistence
- 3. Tasks & Dependency DAG APIs
- ConversationPersistence
- OrgPersistence
- TaskPersistence
- 5. Findings & Independent QA APIs
- 1. Verified Baseline State
- TimeMode

## God Nodes (most connected - your core abstractions)
1. `OrgChart` - 67 edges
2. `OfficeEngine` - 64 edges
3. `WorkdayScheduler` - 50 edges
4. `TaskBoard` - 48 edges
5. `Task` - 45 edges
6. `EngagementService` - 44 edges
7. `BaseAgent` - 39 edges
8. `MeetingRoom` - 38 edges
9. `FirstPersonBossController` - 33 edges
10. `HRRecruitmentService` - 31 edges

## Surprising Connections (you probably didn't know these)
- `6. HR & Dynamic Recruitment APIs` --references--> `OrgChart`  [INFERRED]
  docs/API_REFERENCE.md → src/core/OrgChart.ts
- `2. Integration Readiness Matrix (Phase L Audit)` --references--> `ScopeValidator`  [INFERRED]
  docs/PROJECT_STATUS.md → src/core/ScopeValidator.ts
- `Layer 4: Manual HTTP Redirect Traversal` --references--> `ScopeValidator`  [INFERRED]
  docs/SECURITY_MODEL.md → src/core/ScopeValidator.ts
- `8.3 In-World Employee Inspection` --references--> `SecretRedactor`  [INFERRED]
  docs/ARCHITECTURE.md → src/core/SecretRedactor.ts
- `1. Hermes Virtual Office (`JuniorXcoder/hermes-virtual-office`)` --references--> `EvidenceVerdict`  [INFERRED]
  docs/REPO_LANDSCAPE.md → src/core/types.ts

## Import Cycles
- None detected.

## Communities (76 total, 24 thin omitted)

### Community 0 - "BaseAgent.ts"
Cohesion: 0.06
Nodes (29): 1. Feature Verification Matrix, 2. Integration Readiness Matrix (Phase L Audit), 3. Verification Categorization, A. Verified by Automated Tests (CI-Ready), B. Manually & Live Browser / CLI Verified, C. Requires Real Provider Credentials, D. Known Limitations & Security Decisions, Project Implementation Status & Verification Matrix (+21 more)

### Community 1 - "phaseK_command_center_integrations.test.ts"
Cohesion: 0.21
Nodes (11): ModelAssignment, ModelProfileType, EncryptedPayload, execAsync, OpenCodeAdapter, DiscoveredModel, ExecutionOptions, ExecutionResult (+3 more)

### Community 2 - "phaseE_execution.test.ts"
Cohesion: 0.09
Nodes (21): 4. Architectural Boundaries and Invariants, Step 4: Task Execution & Attributable Tool Records, 2. Defense-in-Depth SSRF & DNS Protection, Layer 1: Hostname & Prohibited Name Evaluation, Layer 2: IP Representation & Obfuscation Evasion, Layer 3: DNS Resolution Binding, Layer 4: Manual HTTP Redirect Traversal, CodeAuditTool (+13 more)

### Community 4 - "InteractionRegistry"
Cohesion: 0.12
Nodes (6): BoxObstacle, FirstPersonControllerOptions, InteractableType, InteractionActionType, InteractionContext, InteractionRegistry

### Community 5 - "Security Model & Threat Mitigation"
Cohesion: 0.18
Nodes (10): 1.1 Engagement Scoping Principles, 1.2 Passive vs. Active Testing Boundaries, 1. Scope Authorization & Testing Tiers, 3. Role-Based Access Control (RBAC), 4.1 Secret Redaction Pipeline, 4.2 CredentialStore Encrypted Persistence (Phase K & L Hardening), 4.3 Bounded Workspace Execution for CLI Runtimes, 4. Credential & Secret Protection (+2 more)

### Community 6 - "MeetingRoom"
Cohesion: 0.08
Nodes (11): ChatManager, MeetingRoom, MemoryManager, AgentMemory, ChatMessage, CollaborationDialogueTurn, CollaborationRequest, Meeting (+3 more)

### Community 7 - "WorkdayScheduler"
Cohesion: 0.12
Nodes (5): DayPhase, ScheduleState, WorkdayPhase, WorkStatus, WorkdayScheduler

### Community 8 - "TaskBoard"
Cohesion: 0.14
Nodes (4): EvidenceValidationResult, TaskBoard, EvidenceVerdict, TaskStatus

### Community 9 - "ModelRoutingService"
Cohesion: 0.15
Nodes (4): 4.4 Atomic Concurrency Budget Reservation, ModelRoutingService, RoutingPolicy, BudgetConfig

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

### Community 19 - "OrgChart"
Cohesion: 0.22
Nodes (9): OrgChart, PersistedOrgState, AgentProfile, CompanyPolicy, DepartmentDefinition, EmployeeLifecycle, DEFAULT_COMPANY_POLICY, DEFAULT_DEPARTMENTS (+1 more)

### Community 21 - "docs/README.md"
Cohesion: 0.22
Nodes (5): 1. Complete Lifecycle Overview, System Data Flow Lifecycle, Agent Office on the Beach — Engineering Documentation, Documentation Index, High-Level System Overview

### Community 23 - "🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem"
Cohesion: 0.13
Nodes (14): 1. Installation, 2. Launch Interactive Office Console, 3. Direct CLI Commands, 4. Launch REST & WebSocket API Server, 🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem, ⏰ Authoritative Real-Time Architecture (Asia/Kolkata • IST), 🔌 Connecting Open-Source LLMs (Ollama / vLLM / LM Studio), Hierarchy Roles: (+6 more)

### Community 24 - "System Architecture"
Cohesion: 0.07
Nodes (29): 10.1 Port & Host Binding in Container Runtimes, 10.2 Resilient Static Asset Delivery, 10.3 Production Administrative Security Boundaries, 10.4 Persistence & Secret Invariants for Cloud Deployments, 10. Phase N.1: Deployment Preparation & Production Readiness, 2.1 Ava Request Lifecycle, 2.2 Task Delegation and Tool Execution Lifecycle, 2. Mermaid Diagrams (+21 more)

### Community 26 - "Verified API Reference"
Cohesion: 0.22
Nodes (9): 4. Attributable Tool Execution APIs, 6. HR & Dynamic Recruitment APIs, 7. WebSocket Streaming (`/ws`), Connection Handshake, Event Streaming (`office_event`), `GET /api/tools`, Ping / Pong Heartbeat, `POST /api/tools/execute` (+1 more)

### Community 27 - "InteractionRegistry"
Cohesion: 0.13
Nodes (4): generateEmployeeAppearance(), hashString(), InteractionRegistry, WorkforceStateMapper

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

### Community 34 - "IntegrationRegistry"
Cohesion: 0.19
Nodes (4): IntegrationRegistry, IIntegrationAdapter, IntegrationConfig, IntegrationId

### Community 35 - "CharacterManager.ts"
Cohesion: 0.19
Nodes (15): three, AnimationKinematicsConfig, DEFAULT_KINEMATICS, CASUAL_TOPS, DEPARTMENT_ACCENTS, HAIR_COLORS, hashString(), SHOE_COLORS (+7 more)

### Community 36 - "2. Step-by-Step Lifecycle Tracing"
Cohesion: 0.29
Nodes (7): 2. Step-by-Step Lifecycle Tracing, Step 1: Intake & Secret Redaction, Step 2: Grounded Reasoning & Server-Side Validation, Step 3: Formal Intake, Engagement Creation & Delegation, Step 4b: Model Routing & Pre-Execution Budget Gating, Step 5: Independent Quality Assurance (QA), Step 6: Deliverable Compilation & Reporting

### Community 37 - "🏝️ Agent Office on the Beach: Master Evolution Plan"
Cohesion: 0.40
Nodes (4): 🏝️ Agent Office on the Beach: Master Evolution Plan, 🎯 Current Status, 📑 Phased Plan Documents, 🗺️ Roadmap Architecture Overview

### Community 38 - "Task"
Cohesion: 0.10
Nodes (15): Antigravity Project Instructions, Graphify & Architectural Navigation Rules, 4. Preflight Checklist for Next Coding Task, 7. Security Invariant Review, WorkforceStateMapper, AvaResponseValidator, SecretRedactor, PersistedTaskState (+7 more)

### Community 39 - "OfficeEngine"
Cohesion: 0.12
Nodes (4): Step 7: Telemetry & State Persistence, OfficeEngine, OfficeEvent, OfficeWebSocketManager

### Community 43 - "ConversationManager"
Cohesion: 0.17
Nodes (9): 3.1 Task Intent Categories (`TaskIntentCategory`), 3.2 Ava Assistant Response Types (`AvaAssistantResponseType`), 3. Phase J Specifications, ConversationManager, PersistedConversationState, AvaAssistantResponseType, ConversationMessage, ConversationSession (+1 more)

### Community 46 - "Testing Strategy & Test Suite Reference"
Cohesion: 0.33
Nodes (5): 1. Test Execution Commands, 2. Test Suite Breakdown, 3. Strict Test Data Isolation, 4. Mocking vs. Live Verification, Testing Strategy & Test Suite Reference

### Community 47 - "core/types.ts"
Cohesion: 0.09
Nodes (25): ws, AgentMood, AgentPermissions, AgentPersonality, AgentPersonalityTraits, CollaborationStatus, DepartmentSummary, EngagementApprovalRecord (+17 more)

### Community 48 - "ref_fs"
Cohesion: 0.16
Nodes (9): EngagementLookup, EvidenceValidationContext, OrgLookup, PersistenceConfig, repoDataDir, testDataDir, repoDataDir, testDataDir (+1 more)

### Community 49 - "Development Setup Guide"
Cohesion: 0.20
Nodes (10): 1. Prerequisites & Tooling, 2. Quickstart, 3. Environment Variables, 4. Graphify Knowledge Graph Setup, 5. Directory Structure Overview, 6.1 OpenCode AI CLI, 6.2 Claude Code CLI & Authentication Methods, 6.3 OmniRouter AI Gateway (+2 more)

### Community 51 - "HRRecruitmentService"
Cohesion: 0.21
Nodes (6): PersistedHRState, HRRecruitmentService, CandidateEvaluation, CandidateProfile, HiringRequest, OnboardingPlan

### Community 52 - "EngagementService"
Cohesion: 0.06
Nodes (27): 1. Context & Motivating Gap, 2. Adapted Open-Source Patterns, 3. Touchpoints & Target Files, 4. Concrete Schema Changes (Draft), 5. Acceptance Criteria, 6. Phased Adoption Roadmap, 6. Regression Testing & Rollback Strategy, 7. Security Invariant Review (+19 more)

### Community 53 - ".delegateEngagementToLead"
Cohesion: 0.20
Nodes (3): TeamLeadAgent, WorkerAgent, HireAgentRequest

### Community 54 - "BaseAgent"
Cohesion: 0.20
Nodes (3): BaseAgent, AgentRoutineState, AgentVitals

### Community 55 - "Implementation Spike 1: Proven Evidence Verification & Reconnection Sequence Telemetry"
Cohesion: 0.06
Nodes (31): 1. Context & Motivating Gap, 1. Governance & Adoption Principles, 2. Adapted Open-Source Patterns, 2. REA Developer Tooling Integration Status, 3. Master Candidate Register & Decision Table, 3. Touchpoints & Target Files, 4. Concrete Schema Changes (Draft), 4. Key Architectural Insights & Integration Seams (+23 more)

### Community 56 - ".constructor"
Cohesion: 0.14
Nodes (4): EvidenceValidator, ExecutionLookup, FindingLookup, TaskEvidence

### Community 57 - "OrgChart.ts"
Cohesion: 0.37
Nodes (4): RFC-1918, RFC-5737, ScopeValidationResult, ScopeValidator

### Community 58 - "OfficeEngine.ts"
Cohesion: 0.23
Nodes (7): CapacityAssessmentResult, PlannedEngagementTask, getAvailableModels(), MODEL_CATALOG, SubTask, TaskPriority, createServer()

### Community 60 - "1. Core Component Map"
Cohesion: 0.23
Nodes (7): 1. Core Component Map, 2. Architecture & Subsystem Highlights, ManagerAgent, ValidationOutcome, AvaAssistantResponse, CompanyExecutiveState, ManagerActionCommand

### Community 61 - "ToolExecutionService"
Cohesion: 0.22
Nodes (4): PersistedToolState, ToolExecutionPersistence, ToolExecutionService, ToolExecutionRecord

### Community 62 - "7. Integrations Hub & Model Routing APIs (Phase K)"
Cohesion: 0.22
Nodes (9): 7. Integrations Hub & Model Routing APIs (Phase K), `GET /api/integrations`, `GET /api/models/budget`, `GET /api/models/catalog`, `POST /api/agents/:id/model-assignment`, `POST /api/integrations/:id/config`, `POST /api/integrations/:id/disconnect`, `POST /api/integrations/:id/test` (+1 more)

### Community 64 - "1. Executive Manager & Assistant APIs"
Cohesion: 0.29
Nodes (7): 1. Executive Manager & Assistant APIs, `GET /api/assistant/sessions`, `GET /api/assistant/sessions/:id`, `GET /api/company/state`, `GET /api/proposals`, `POST /api/assistant/sessions/:id/clear`, `POST /api/manager/interact`

### Community 65 - "2. Formal Engagements & Scope APIs"
Cohesion: 0.33
Nodes (6): 2. Formal Engagements & Scope APIs, `GET /api/engagements`, `POST /api/engagements`, `POST /api/engagements/:id/authorize`, `POST /api/engagements/:id/delegate`, `POST /api/engagements/:id/report`

### Community 69 - "3. Tasks & Dependency DAG APIs"
Cohesion: 0.40
Nodes (5): 3. Tasks & Dependency DAG APIs, `GET /api/tasks`, `GET /api/tasks/:id/dependencies`, `PATCH /api/tasks/:id/status`, `POST /api/tasks`

### Community 73 - "5. Findings & Independent QA APIs"
Cohesion: 0.50
Nodes (4): 5. Findings & Independent QA APIs, `GET /api/findings`, `POST /api/findings`, `POST /api/findings/:id/review`

### Community 74 - "1. Verified Baseline State"
Cohesion: 0.50
Nodes (3): 1. Verified Baseline State, 3. Graphify Knowledge Graph Integration, Engineering Handoff — Next Task Context

## Knowledge Gaps
- **14 isolated node(s):** `uuid`, `@types/cors`, `@types/express`, `@types/inquirer`, `@types/node` (+9 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 375 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **24 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `OfficeEngine` connect `OfficeEngine` to `phaseK_command_center_integrations.test.ts`, `phaseE_execution.test.ts`, `MeetingRoom`, `WorkdayScheduler`, `TaskBoard`, `InteractiveCLI`, `interactive.ts`, `OrgChart`, `src/index.ts`, `2. Step-by-Step Lifecycle Tracing`, `Task`, `ConversationManager`, `phaseL2_1_visual_qa.test.ts`, `core/types.ts`, `ref_fs`, `HRRecruitmentService`, `EngagementService`, `.delegateEngagementToLead`, `.constructor`, `OrgChart.ts`, `OfficeEngine.ts`, `1. Core Component Map`, `ToolExecutionService`, `CompanyStateService`, `phaseN_visual_refinement.test.ts`?**
  _High betweenness centrality (0.091) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `OrgChart` (e.g. with `6. HR & Dynamic Recruitment APIs` and `1. Core Component Map`) actually correct?**
  _`OrgChart` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `uuid`, `@types/cors`, `@types/express` to the rest of the system?**
  _14 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `BaseAgent.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0640503517215846 - nodes in this community are weakly interconnected._
- **Why does `OrgChart` connect `OrgChart` to `CompanyStateService`, `HRPersistence`, `OfficeEngine.ts`, `phaseE_execution.test.ts`, `MeetingRoom`, `OfficeEngine`, `WorkdayScheduler`, `core/types.ts`, `HRRecruitmentService`, `EngagementService`, `.delegateEngagementToLead`, `BaseAgent`, `.constructor`, `OrgChart.ts`, `Verified API Reference`, `1. Core Component Map`, `ToolExecutionService`, `.registerAgent`?**
  _High betweenness centrality (0.054) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `OfficeEngine` (e.g. with `1. Core Component Map` and `Step 3: Formal Intake, Engagement Creation & Delegation`) actually correct?**
  _`OfficeEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `phaseE_execution.test.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0861952861952862 - nodes in this community are weakly interconnected._