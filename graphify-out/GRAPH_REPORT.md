# Graph Report - AgentOnTheBeach  (2026-10-09)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 916 nodes · 2613 edges · 39 communities (38 shown, 1 thin omitted)
- Extraction: 91% EXTRACTED · 9% INFERRED · 0% AMBIGUOUS · INFERRED: 223 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `5ab5bed5`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- BaseAgent.ts
- core/types.ts
- phaseE_execution.test.ts
- OrgChart
- MemoryManager
- ref_fs
- ManagerAgent.ts
- WorkdayScheduler
- EngagementService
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
- ModelRoutingService
- MeetingRoom
- ToolExecutionService
- 🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem
- Development Setup Guide
- docs/README.md
- Verified API Reference
- 7. Integrations Hub & Model Routing APIs (Phase K)
- 1. Features & Mini-Games
- 2. Step-by-Step Lifecycle Tracing
- 1. Tool Suite Capabilities
- 1. System Components
- 1. Capabilities
- 1. Executive Manager & Assistant APIs
- 2. Formal Engagements & Scope APIs
- Testing Strategy & Test Suite Reference
- 3. Tasks & Dependency DAG APIs
- 🏝️ Agent Office on the Beach: Master Evolution Plan
- 5. Findings & Independent QA APIs

## God Nodes (most connected - your core abstractions)
1. `OrgChart` - 67 edges
2. `OfficeEngine` - 56 edges
3. `WorkdayScheduler` - 50 edges
4. `TaskBoard` - 41 edges
5. `BaseAgent` - 39 edges
6. `MeetingRoom` - 38 edges
7. `EngagementService` - 36 edges
8. `HRRecruitmentService` - 31 edges
9. `Task` - 29 edges
10. `createServer()` - 25 edges

## Surprising Connections (you probably didn't know these)
- `4. Mocking vs. Live Verification` --references--> `MockProvider`  [INFERRED]
  docs/TESTING.md → src/providers/MockProvider.ts
- ``PATCH /api/tasks/:id/status`` --references--> `Task`  [INFERRED]
  docs/API_REFERENCE.md → src/core/types.ts
- ``POST /api/tasks`` --references--> `Task`  [INFERRED]
  docs/API_REFERENCE.md → src/core/types.ts
- ``GET /api/tools`` --references--> `ToolRegistry`  [INFERRED]
  docs/API_REFERENCE.md → src/tools/ToolRegistry.ts
- `1.1 Web Search & Live Scraper Tool` --references--> `WebSearchTool`  [INFERRED]
  plan/01-REAL-TOOLS-AND-WORKSPACE.md → src/tools/WebSearchTool.ts

## Import Cycles
- None detected.

## Communities (39 total, 1 thin omitted)

### Community 0 - "BaseAgent.ts"
Cohesion: 0.07
Nodes (28): 1. Feature Verification Matrix, 2. Verification Categorization, A. Verified by Automated Tests (CI-Ready), B. Manually Verified, C. Requires Real Provider Credentials, D. Known Limitations & Unresolved Risks, Project Implementation Status & Verification Matrix, ModelPersistence (+20 more)

### Community 1 - "core/types.ts"
Cohesion: 0.08
Nodes (30): CapacityAssessmentResult, PlannedEngagementTask, TaskBoard, PersistedTaskState, AgentMood, AgentPermissions, AgentPersonality, AgentPersonalityTraits (+22 more)

### Community 2 - "phaseE_execution.test.ts"
Cohesion: 0.07
Nodes (26): RFC-1918, RFC-5737, 4. Architectural Boundaries and Invariants, Step 4: Task Execution & Attributable Tool Records, 2. Defense-in-Depth SSRF & DNS Protection, Layer 1: Hostname & Prohibited Name Evaluation, Layer 2: IP Representation & Obfuscation Evasion, Layer 3: DNS Resolution Binding (+18 more)

### Community 3 - "OrgChart"
Cohesion: 0.07
Nodes (17): BaseAgent, TeamLeadAgent, WorkerAgent, OrgChart, OrgPersistence, PersistedOrgState, AgentProfile, AgentRoutineState (+9 more)

### Community 4 - "MemoryManager"
Cohesion: 0.12
Nodes (7): ChatManager, MemoryManager, AgentMemory, ChatMessage, CollaborationDialogueTurn, CollaborationRequest, RoutineDestination

### Community 5 - "ref_fs"
Cohesion: 0.06
Nodes (29): 1. Verified Baseline State, 2. Architecture & Subsystem Highlights, 3. Graphify Knowledge Graph Integration, 4. Preflight Checklist for Next Coding Task, Engineering Handoff — Next Task Context, 4.3 Bounded Workspace Execution for CLI Runtimes, ModelAssignment, ModelProfileType (+21 more)

### Community 6 - "ManagerAgent.ts"
Cohesion: 0.07
Nodes (28): Antigravity Project Instructions, Graphify & Architectural Navigation Rules, 1. Core Component Map, 2.1 Ava Request Lifecycle, 2.2 Task Delegation and Tool Execution Lifecycle, 2. Mermaid Diagrams, 3.1 Task Intent Categories (`TaskIntentCategory`), 3.2 Ava Assistant Response Types (`AvaAssistantResponseType`) (+20 more)

### Community 7 - "WorkdayScheduler"
Cohesion: 0.09
Nodes (7): CompanyStateService, DayPhase, ScheduleState, TimeMode, WorkdayPhase, WorkStatus, WorkdayScheduler

### Community 8 - "EngagementService"
Cohesion: 0.11
Nodes (11): PersistedEngagementState, EngagementService, FindingPersistence, PersistedFindingState, FindingsService, EngagementDeliverableRef, EngagementWorkType, FindingReviewStatus (+3 more)

### Community 9 - "OfficeEngine"
Cohesion: 0.23
Nodes (3): OfficeEngine, OfficeEvent, OfficeWebSocketManager

### Community 10 - "package.json"
Cohesion: 0.11
Nodes (17): author, description, keywords, license, main, name, version, ts-node (+9 more)

### Community 11 - "compilerOptions"
Cohesion: 0.13
Nodes (14): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, lib, module, moduleResolution, outDir, resolveJsonModule (+6 more)

### Community 12 - "InteractiveCLI"
Cohesion: 0.32
Nodes (4): dotenv, setupCommands(), InteractiveCLI, main()

### Community 13 - "dependencies"
Cohesion: 0.20
Nodes (10): dependencies, chalk, cli-table3, commander, cors, dotenv, express, inquirer (+2 more)

### Community 14 - "devDependencies"
Cohesion: 0.20
Nodes (10): devDependencies, ts-node, tsx, @types/cors, @types/express, @types/inquirer, @types/node, @types/uuid (+2 more)

### Community 15 - "interactive.ts"
Cohesion: 0.31
Nodes (7): chalk, cli-table3, commander, inquirer, BANNER, formatBadge(), formatStatus()

### Community 16 - "scripts"
Cohesion: 0.25
Nodes (8): scripts, build, cli, org, server, standup, start, test

### Community 17 - "server.ts"
Cohesion: 0.20
Nodes (6): cors, express, ws, getAvailableModels(), MODEL_CATALOG, createServer()

### Community 19 - "HRRecruitmentService"
Cohesion: 0.14
Nodes (8): HRPersistence, PersistedHRState, HRRecruitmentService, CandidateEvaluation, CandidateProfile, HireAgentRequest, HiringRequest, OnboardingPlan

### Community 20 - "ModelRoutingService"
Cohesion: 0.11
Nodes (5): EngagementPersistence, ModelRoutingService, RoutingPolicy, TaskPersistence, BudgetConfig

### Community 21 - "MeetingRoom"
Cohesion: 0.17
Nodes (4): MeetingRoom, Meeting, MeetingRoomDef, MeetingTranscriptEntry

### Community 22 - "ToolExecutionService"
Cohesion: 0.11
Nodes (13): 1.1 Engagement Scoping Principles, 1.2 Passive vs. Active Testing Boundaries, 1. Scope Authorization & Testing Tiers, 3. Role-Based Access Control (RBAC), 4.1 Secret Redaction Pipeline, 4.2 CredentialStore Encrypted Persistence (Phase K), 4. Credential & Secret Protection, 5. Threat Mitigations & Known Security Risks (+5 more)

### Community 23 - "🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem"
Cohesion: 0.13
Nodes (14): 1. Installation, 2. Launch Interactive Office Console, 3. Direct CLI Commands, 4. Launch REST & WebSocket API Server, 🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem, ⏰ Authoritative Real-Time Architecture (Asia/Kolkata • IST), 🔌 Connecting Open-Source LLMs (Ollama / vLLM / LM Studio), Hierarchy Roles: (+6 more)

### Community 24 - "Development Setup Guide"
Cohesion: 0.20
Nodes (10): 1. Prerequisites & Tooling, 2. Quickstart, 3. Environment Variables, 4. Graphify Knowledge Graph Setup, 5. Directory Structure Overview, 6.1 OpenCode AI CLI, 6.2 Claude Code CLI, 6.3 OmniRouter AI Gateway (+2 more)

### Community 25 - "docs/README.md"
Cohesion: 0.22
Nodes (5): 1. Complete Lifecycle Overview, System Data Flow Lifecycle, Agent Office on the Beach — Engineering Documentation, Documentation Index, High-Level System Overview

### Community 26 - "Verified API Reference"
Cohesion: 0.22
Nodes (9): 4. Attributable Tool Execution APIs, 6. HR & Dynamic Recruitment APIs, 7. WebSocket Streaming (`/ws`), Connection Handshake, Event Streaming (`office_event`), `GET /api/tools`, Ping / Pong Heartbeat, `POST /api/tools/execute` (+1 more)

### Community 27 - "7. Integrations Hub & Model Routing APIs (Phase K)"
Cohesion: 0.22
Nodes (9): 7. Integrations Hub & Model Routing APIs (Phase K), `GET /api/integrations`, `GET /api/models/budget`, `GET /api/models/catalog`, `POST /api/agents/:id/model-assignment`, `POST /api/integrations/:id/config`, `POST /api/integrations/:id/disconnect`, `POST /api/integrations/:id/test` (+1 more)

### Community 28 - "1. Features & Mini-Games"
Cohesion: 0.22
Nodes (8): 1. Features & Mini-Games, 2.1 Beach Volleyball Court & Physics Mini-Game, 2.2 Campfire Acoustic Guitar & Jam Session, 2.3 Interactive Tiki Bar Drink Ordering Menu, 2.4 Dynamic Weather & Time-of-Day Engine, 2. Deliverables Checklist, Objective, 🏖️ Phase 2: Beach Activities & Physical World Agency

### Community 29 - "2. Step-by-Step Lifecycle Tracing"
Cohesion: 0.25
Nodes (8): 2. Step-by-Step Lifecycle Tracing, Step 1: Intake & Secret Redaction, Step 2: Grounded Reasoning & Server-Side Validation, Step 3: Formal Intake, Engagement Creation & Delegation, Step 4b: Model Routing & Pre-Execution Budget Gating, Step 5: Independent Quality Assurance (QA), Step 6: Deliverable Compilation & Reporting, Step 7: Telemetry & State Persistence

### Community 30 - "1. Tool Suite Capabilities"
Cohesion: 0.25
Nodes (7): 1.1 Web Search & Live Scraper Tool, 1.2 Automated Git Branching & Pull Request Flow, 1.3 In-World 3D Holographic Code Inspector, 1. Tool Suite Capabilities, 2. Deliverables Checklist, Objective, 🛠️ Phase 1: Real Tool & Execution Expansion

### Community 31 - "1. System Components"
Cohesion: 0.25
Nodes (7): 1. System Components, 2. Deliverables Checklist, 3.1 24-Hour Circadian Workday Rhythm, 3.2 Dynamic Hiring & Procedural Desk Construction, 3.3 Persistent Vector Memory & Beach Banter, Objective, 👥 Phase 3: Autonomous Workday Schedule & HR Management

### Community 32 - "1. Capabilities"
Cohesion: 0.25
Nodes (7): 1. Capabilities, 2. Deliverables Checklist, 4.1 First-Person "Walk the Beach as the Boss" Mode, 4.2 3D Spatial Audio & Agent TTS Voices, 4.3 WebXR & Virtual Reality Support, Objective, 🎮 Phase 4: Boss Mode, Spatial Audio & VR Presence

### Community 33 - "1. Executive Manager & Assistant APIs"
Cohesion: 0.29
Nodes (7): 1. Executive Manager & Assistant APIs, `GET /api/assistant/sessions`, `GET /api/assistant/sessions/:id`, `GET /api/company/state`, `GET /api/proposals`, `POST /api/assistant/sessions/:id/clear`, `POST /api/manager/interact`

### Community 34 - "2. Formal Engagements & Scope APIs"
Cohesion: 0.33
Nodes (6): 2. Formal Engagements & Scope APIs, `GET /api/engagements`, `POST /api/engagements`, `POST /api/engagements/:id/authorize`, `POST /api/engagements/:id/delegate`, `POST /api/engagements/:id/report`

### Community 35 - "Testing Strategy & Test Suite Reference"
Cohesion: 0.33
Nodes (5): 1. Test Execution Commands, 2. Test Suite Breakdown, 3. Strict Test Data Isolation, 4. Mocking vs. Live Verification, Testing Strategy & Test Suite Reference

### Community 36 - "3. Tasks & Dependency DAG APIs"
Cohesion: 0.40
Nodes (5): 3. Tasks & Dependency DAG APIs, `GET /api/tasks`, `GET /api/tasks/:id/dependencies`, `PATCH /api/tasks/:id/status`, `POST /api/tasks`

### Community 37 - "🏝️ Agent Office on the Beach: Master Evolution Plan"
Cohesion: 0.40
Nodes (4): 🏝️ Agent Office on the Beach: Master Evolution Plan, 🎯 Current Status, 📑 Phased Plan Documents, 🗺️ Roadmap Architecture Overview

### Community 38 - "5. Findings & Independent QA APIs"
Cohesion: 0.50
Nodes (4): 5. Findings & Independent QA APIs, `GET /api/findings`, `POST /api/findings`, `POST /api/findings/:id/review`

## Knowledge Gaps
- **13 isolated node(s):** `ts-node`, `tsx`, `@types/cors`, `@types/express`, `@types/inquirer` (+8 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 222 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `OrgChart` connect `OrgChart` to `core/types.ts`, `phaseE_execution.test.ts`, `MemoryManager`, `ManagerAgent.ts`, `WorkdayScheduler`, `EngagementService`, `OfficeEngine`, `HRRecruitmentService`, `ModelRoutingService`, `MeetingRoom`, `ToolExecutionService`, `Verified API Reference`?**
  _High betweenness centrality (0.111) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `OrgChart` (e.g. with `6. HR & Dynamic Recruitment APIs` and `1. Core Component Map`) actually correct?**
  _`OrgChart` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `ts-node`, `tsx`, `@types/cors` to the rest of the system?**
  _13 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `BaseAgent.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06735159817351598 - nodes in this community are weakly interconnected._
- **Why does `OfficeEngine` connect `OfficeEngine` to `core/types.ts`, `phaseE_execution.test.ts`, `OrgChart`, `MemoryManager`, `ref_fs`, `ManagerAgent.ts`, `WorkdayScheduler`, `EngagementService`, `InteractiveCLI`, `interactive.ts`, `server.ts`, `HRRecruitmentService`, `MeetingRoom`, `ToolExecutionService`, `2. Step-by-Step Lifecycle Tracing`?**
  _High betweenness centrality (0.107) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `OfficeEngine` (e.g. with `1. Core Component Map` and `Step 3: Formal Intake, Engagement Creation & Delegation`) actually correct?**
  _`OfficeEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `core/types.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07964912280701754 - nodes in this community are weakly interconnected._