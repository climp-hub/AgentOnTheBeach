# Graph Report - AgentOnTheBeach  (2026-10-09)

## Corpus Check
- 95 files · ~118,925 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 2)

## Summary
- 931 nodes · 2662 edges · 36 communities (35 shown, 1 thin omitted)
- Extraction: 92% EXTRACTED · 8% INFERRED · 0% AMBIGUOUS · INFERRED: 226 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `836aba4e`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- BaseAgent.ts
- core/types.ts
- ScopeValidator
- BaseAgent
- MemoryManager
- phaseK_command_center_integrations.test.ts
- phaseJ_conversational_assistant.test.ts
- WorkdayScheduler
- FindingsService
- OfficeEngine
- package.json
- compilerOptions
- commands.ts
- dependencies
- devDependencies
- interactive.ts
- scripts
- server.ts
- run.sh
- HRRecruitmentService
- System Architecture
- OrgChart
- TaskBoard
- 🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem
- Development Setup Guide
- docs/README.md
- 7. Integrations Hub & Model Routing APIs (Phase K)
- 3. Verification Categorization
- 1. Features & Mini-Games
- Security Model & Threat Mitigation
- 1. Tool Suite Capabilities
- 1. System Components
- 1. Capabilities
- 4. Preflight Checklist for Next Coding Task
- Testing Strategy & Test Suite Reference
- 🏝️ Agent Office on the Beach: Master Evolution Plan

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
10. `ScopeValidator` - 25 edges

## Surprising Connections (you probably didn't know these)
- `6. HR & Dynamic Recruitment APIs` --references--> `OrgChart`  [INFERRED]
  docs/API_REFERENCE.md → src/core/OrgChart.ts
- `2. Integration Readiness Matrix (Phase L Audit)` --references--> `ScopeValidator`  [INFERRED]
  docs/PROJECT_STATUS.md → src/core/ScopeValidator.ts
- `1.2 Automated Git Branching & Pull Request Flow` --references--> `main()`  [INFERRED]
  plan/01-REAL-TOOLS-AND-WORKSPACE.md → src/index.ts
- `6.3 OmniRouter AI Gateway` --references--> `OmniRouterGatewayAdapter`  [INFERRED]
  docs/DEVELOPMENT_SETUP.md → src/integrations/OmniRouterGatewayAdapter.ts
- `4. Mocking vs. Live Verification` --references--> `MockProvider`  [INFERRED]
  docs/TESTING.md → src/providers/MockProvider.ts

## Import Cycles
- None detected.

## Communities (36 total, 1 thin omitted)

### Community 0 - "BaseAgent.ts"
Cohesion: 0.08
Nodes (22): 1. Feature Verification Matrix, ModelPersistence, PersistedAgentModel, AgentModelConfig, getAvailableModels(), getDefaultModelForRole(), getModelConfig(), MODEL_CATALOG (+14 more)

### Community 1 - "core/types.ts"
Cohesion: 0.08
Nodes (39): RFC-1918, RFC-5737, PlannedEngagementTask, EngagementService, PersistedOrgState, PersistenceConfig, ScopeValidationResult, AgentMood (+31 more)

### Community 2 - "ScopeValidator"
Cohesion: 0.08
Nodes (23): 4. Architectural Boundaries and Invariants, Step 4: Task Execution & Attributable Tool Records, 2. Defense-in-Depth SSRF & DNS Protection, Layer 1: Hostname & Prohibited Name Evaluation, Layer 2: IP Representation & Obfuscation Evasion, Layer 3: DNS Resolution Binding, Layer 4: Manual HTTP Redirect Traversal, ScopeValidator (+15 more)

### Community 3 - "BaseAgent"
Cohesion: 0.07
Nodes (16): 1. Core Component Map, BaseAgent, ManagerAgent, CapacityAssessmentResult, TeamLeadAgent, WorkerAgent, PersistedEngagementState, AgentActivityType (+8 more)

### Community 4 - "MemoryManager"
Cohesion: 0.14
Nodes (4): EngagementPersistence, MemoryManager, OrgPersistence, AgentMemory

### Community 5 - "phaseK_command_center_integrations.test.ts"
Cohesion: 0.05
Nodes (28): 2. Architecture & Subsystem Highlights, 4.1 Secret Redaction Pipeline, 4.2 CredentialStore Encrypted Persistence (Phase K & L Hardening), 4.3 Bounded Workspace Execution for CLI Runtimes, 4.4 Atomic Concurrency Budget Reservation, 4. Credential & Secret Protection, ModelAssignment, ModelProfileType (+20 more)

### Community 6 - "phaseJ_conversational_assistant.test.ts"
Cohesion: 0.07
Nodes (25): Antigravity Project Instructions, Graphify & Architectural Navigation Rules, 1. Executive Manager & Assistant APIs, `GET /api/assistant/sessions`, `GET /api/assistant/sessions/:id`, `GET /api/company/state`, `GET /api/proposals`, `POST /api/assistant/sessions/:id/clear` (+17 more)

### Community 7 - "WorkdayScheduler"
Cohesion: 0.09
Nodes (7): CompanyStateService, DayPhase, ScheduleState, TimeMode, WorkdayPhase, WorkStatus, WorkdayScheduler

### Community 8 - "FindingsService"
Cohesion: 0.13
Nodes (7): FindingPersistence, PersistedFindingState, FindingsService, EngagementAuthorizationStatus, EngagementDeliverableRef, FindingSeverity, SecurityFinding

### Community 9 - "OfficeEngine"
Cohesion: 0.11
Nodes (10): 2. Step-by-Step Lifecycle Tracing, Step 1: Intake & Secret Redaction, Step 2: Grounded Reasoning & Server-Side Validation, Step 3: Formal Intake, Engagement Creation & Delegation, Step 4b: Model Routing & Pre-Execution Budget Gating, Step 5: Independent Quality Assurance (QA), Step 6: Deliverable Compilation & Reporting, Step 7: Telemetry & State Persistence (+2 more)

### Community 10 - "package.json"
Cohesion: 0.09
Nodes (21): author, description, keywords, license, main, name, version, commander (+13 more)

### Community 11 - "compilerOptions"
Cohesion: 0.13
Nodes (14): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, lib, module, moduleResolution, outDir, resolveJsonModule (+6 more)

### Community 12 - "commands.ts"
Cohesion: 0.31
Nodes (4): 1. Verified Baseline State, setupCommands(), InteractiveCLI, main()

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

### Community 17 - "server.ts"
Cohesion: 0.22
Nodes (4): cors, express, ws, OfficeWebSocketManager

### Community 19 - "HRRecruitmentService"
Cohesion: 0.15
Nodes (9): HRPersistence, PersistedHRState, HRRecruitmentService, CandidateEvaluation, CandidateProfile, HiringRequest, OnboardingPlan, RoleLevel (+1 more)

### Community 20 - "System Architecture"
Cohesion: 0.22
Nodes (8): 2.1 Ava Request Lifecycle, 2.2 Task Delegation and Tool Execution Lifecycle, 2. Mermaid Diagrams, 5.1 Integration Adapters (`src/integrations/`), 5.2 Model Routing & Budget Controls (`src/core/ModelRoutingService.ts`), 5.3 Physical Meeting Rooms (`src/core/MeetingRoom.ts`), 5. Phase K: Integrations Hub, Model Routing & Budget Architecture, System Architecture

### Community 21 - "OrgChart"
Cohesion: 0.08
Nodes (11): ChatManager, MeetingRoom, OrgChart, ChatMessage, CollaborationDialogueTurn, CollaborationRequest, DepartmentDefinition, EmployeeLifecycle (+3 more)

### Community 22 - "TaskBoard"
Cohesion: 0.08
Nodes (14): 3. Tasks & Dependency DAG APIs, `GET /api/tasks`, `GET /api/tasks/:id/dependencies`, `PATCH /api/tasks/:id/status`, `POST /api/tasks`, TaskBoard, PersistedTaskState, TaskPersistence (+6 more)

### Community 23 - "🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem"
Cohesion: 0.13
Nodes (14): 1. Installation, 2. Launch Interactive Office Console, 3. Direct CLI Commands, 4. Launch REST & WebSocket API Server, 🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem, ⏰ Authoritative Real-Time Architecture (Asia/Kolkata • IST), 🔌 Connecting Open-Source LLMs (Ollama / vLLM / LM Studio), Hierarchy Roles: (+6 more)

### Community 24 - "Development Setup Guide"
Cohesion: 0.20
Nodes (10): 1. Prerequisites & Tooling, 2. Quickstart, 3. Environment Variables, 4. Graphify Knowledge Graph Setup, 5. Directory Structure Overview, 6.1 OpenCode AI CLI, 6.2 Claude Code CLI & Authentication Methods, 6.3 OmniRouter AI Gateway (+2 more)

### Community 25 - "docs/README.md"
Cohesion: 0.25
Nodes (5): 1. Complete Lifecycle Overview, System Data Flow Lifecycle, Agent Office on the Beach — Engineering Documentation, Documentation Index, High-Level System Overview

### Community 26 - "7. Integrations Hub & Model Routing APIs (Phase K)"
Cohesion: 0.07
Nodes (28): 2. Formal Engagements & Scope APIs, 4. Attributable Tool Execution APIs, 5. Findings & Independent QA APIs, 6. HR & Dynamic Recruitment APIs, 7. Integrations Hub & Model Routing APIs (Phase K), 7. WebSocket Streaming (`/ws`), Connection Handshake, Event Streaming (`office_event`) (+20 more)

### Community 27 - "3. Verification Categorization"
Cohesion: 0.25
Nodes (7): 2. Integration Readiness Matrix (Phase L Audit), 3. Verification Categorization, A. Verified by Automated Tests (CI-Ready), B. Manually & Live CLI Verified, C. Requires Real Provider Credentials, D. Known Limitations & Security Decisions, Project Implementation Status & Verification Matrix

### Community 28 - "1. Features & Mini-Games"
Cohesion: 0.22
Nodes (8): 1. Features & Mini-Games, 2.1 Beach Volleyball Court & Physics Mini-Game, 2.2 Campfire Acoustic Guitar & Jam Session, 2.3 Interactive Tiki Bar Drink Ordering Menu, 2.4 Dynamic Weather & Time-of-Day Engine, 2. Deliverables Checklist, Objective, 🏖️ Phase 2: Beach Activities & Physical World Agency

### Community 29 - "Security Model & Threat Mitigation"
Cohesion: 0.29
Nodes (6): 1.1 Engagement Scoping Principles, 1.2 Passive vs. Active Testing Boundaries, 1. Scope Authorization & Testing Tiers, 3. Role-Based Access Control (RBAC), 5. Threat Mitigations & Known Security Risks, Security Model & Threat Mitigation

### Community 30 - "1. Tool Suite Capabilities"
Cohesion: 0.25
Nodes (7): 1.1 Web Search & Live Scraper Tool, 1.2 Automated Git Branching & Pull Request Flow, 1.3 In-World 3D Holographic Code Inspector, 1. Tool Suite Capabilities, 2. Deliverables Checklist, Objective, 🛠️ Phase 1: Real Tool & Execution Expansion

### Community 31 - "1. System Components"
Cohesion: 0.25
Nodes (7): 1. System Components, 2. Deliverables Checklist, 3.1 24-Hour Circadian Workday Rhythm, 3.2 Dynamic Hiring & Procedural Desk Construction, 3.3 Persistent Vector Memory & Beach Banter, Objective, 👥 Phase 3: Autonomous Workday Schedule & HR Management

### Community 32 - "1. Capabilities"
Cohesion: 0.25
Nodes (7): 1. Capabilities, 2. Deliverables Checklist, 4.1 First-Person "Walk the Beach as the Boss" Mode, 4.2 3D Spatial Audio & Agent TTS Voices, 4.3 WebXR & Virtual Reality Support, Objective, 🎮 Phase 4: Boss Mode, Spatial Audio & VR Presence

### Community 33 - "4. Preflight Checklist for Next Coding Task"
Cohesion: 0.50
Nodes (3): 3. Graphify Knowledge Graph Integration, 4. Preflight Checklist for Next Coding Task, Engineering Handoff — Next Task Context

### Community 35 - "Testing Strategy & Test Suite Reference"
Cohesion: 0.33
Nodes (5): 1. Test Execution Commands, 2. Test Suite Breakdown, 3. Strict Test Data Isolation, 4. Mocking vs. Live Verification, Testing Strategy & Test Suite Reference

### Community 37 - "🏝️ Agent Office on the Beach: Master Evolution Plan"
Cohesion: 0.40
Nodes (4): 🏝️ Agent Office on the Beach: Master Evolution Plan, 🎯 Current Status, 📑 Phased Plan Documents, 🗺️ Roadmap Architecture Overview

## Knowledge Gaps
- **15 isolated node(s):** `uuid`, `@types/cors`, `@types/express`, `@types/inquirer`, `@types/node` (+10 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 227 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `OrgChart` connect `OrgChart` to `core/types.ts`, `ScopeValidator`, `BaseAgent`, `MemoryManager`, `WorkdayScheduler`, `FindingsService`, `OfficeEngine`, `HRRecruitmentService`, `TaskBoard`, `7. Integrations Hub & Model Routing APIs (Phase K)`?**
  _High betweenness centrality (0.110) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `OrgChart` (e.g. with `6. HR & Dynamic Recruitment APIs` and `1. Core Component Map`) actually correct?**
  _`OrgChart` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `uuid`, `@types/cors`, `@types/express` to the rest of the system?**
  _15 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `BaseAgent.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07884615384615384 - nodes in this community are weakly interconnected._
- **Why does `OfficeEngine` connect `OfficeEngine` to `core/types.ts`, `ScopeValidator`, `BaseAgent`, `MemoryManager`, `phaseK_command_center_integrations.test.ts`, `phaseJ_conversational_assistant.test.ts`, `WorkdayScheduler`, `FindingsService`, `commands.ts`, `interactive.ts`, `server.ts`, `HRRecruitmentService`, `OrgChart`, `TaskBoard`?**
  _High betweenness centrality (0.109) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `OfficeEngine` (e.g. with `1. Core Component Map` and `Step 3: Formal Intake, Engagement Creation & Delegation`) actually correct?**
  _`OfficeEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `core/types.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07716580608146874 - nodes in this community are weakly interconnected._