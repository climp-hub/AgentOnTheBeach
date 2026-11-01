# Graph Report - AgentOnTheBeach  (2026-11-01)

## Corpus Check
- 200 files · ~1,029,792 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 2 file(s) not represented in the graph (top: (none) 2)

## Summary
- 2320 nodes · 5865 edges · 152 communities (117 shown, 35 thin omitted)
- Extraction: 90% EXTRACTED · 10% INFERRED · 0% AMBIGUOUS · INFERRED: 559 edges (avg confidence: 0.9)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `3c46eed8`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ProviderFactory.ts
- PhysicsWorld
- phaseE_execution.test.ts
- FirstPersonBossController
- ThreeLayerMemoryManager
- ChatManager
- MeetingRoom
- WorkdayScheduler
- IProviderAuthAdapter
- ModelRoutingService
- package.json
- compilerOptions
- server.ts
- dependencies
- devDependencies
- interactive.ts
- scripts
- FirstPersonBossController
- run.sh
- HRRecruitmentService
- CharacterManager
- docs/README.md
- CharacterAnimationStateMachine
- 🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem
- System Architecture
- VoxelCharacter
- ref_fs
- InteractionRegistry
- 1. Features & Mini-Games
- IVoxelCharacter
- CollisionManager
- 1. System Components
- 1. Capabilities
- .dispose
- phaseK_command_center_integrations.test.ts
- three
- CredentialStore
- 🏝️ Agent Office on the Beach: Master Evolution Plan
- phaseE_environment_physics.test.ts
- OfficeWebSocketManager
- IPhysicsWorld
- Modular Skill Registry Architecture
- CharacterAnimationStateMachine
- ImprovementProposal
- KnowledgeAcquisitionService
- AgentProfile
- ManagerAgent.ts
- core/types.ts
- 2. Core Architectural Patterns in Headcount
- Development Setup Guide
- Department
- OrgChart
- src/index.ts
- BaseAgent
- BaseAgent.ts
- phaseR_continuous_learning.test.ts
- ModularFurnitureFactory
- Open-Source Adoption Plan & Candidate Register
- InteractionRegistry
- VoxelCharacter
- VoxelResourceCache
- 1. Modular Furniture Component Catalog
- KinematicCharacterController
- Enterprise UI Design System Audit & Frontend Architecture Report
- Verified API Reference
- OfficeEngine
- ConversationManager
- TrustedExecutiveAuth
- 3. Subsystem Detailed Specifications
- PhysicsDebugRenderer
- Task
- 2. Implemented Subsystems & Architecture
- WorkplaceActivityStateMachine
- 2. Standardized Component Catalog
- Phase Q.1 — Skill Registry Security, Governance and Integration Audit Report
- ToolExecutionService
- Agent Office on the Beach — Character Controller Specification
- Security Model & Threat Mitigation
- TaskPersistence
- NEXT_TASK_CONTEXT.md
- 2. Department-by-Department Mapping
- Phase R Implementation Report: Continuous Learning and Governed Self-Improvement Engine
- 3. Component Specifications
- Phase R.1: Production Learning Verification Report
- 2. Design Tokens
- UI Modernization & Enterprise UX Refactoring Report
- EngagementService
- Visual Acceptance & UI Verification Report
- 2. Detailed Findings & Deficiencies
- Phase R.1 UI/UX Refinement Report
- ClaudeCodeAdapter
- 2. Detailed Category Specifications
- phaseF_workplace_behaviour.test.ts
- TaskBoard
- 2. Step-by-Step Lifecycle Tracing
- OpenCodeAdapter
- ConversationPersistence
- ScopeValidator
- Phase S.0 Implementation Report — AI Provider Account Connection & Authentication Center
- Centralized Settings Center & Navigation Modernization — Implementation Report
- 2. Runtime Specifications & Environment Integration
- ManagerAgent
- SecureExecutionRuntime
- OpenAiCompatibleProvider
- Provider Authentication Security & Credential Protection
- Centralized Settings Center — Technical Architecture
- Self-Improvement Governance and Risk Classification Policy
- ModelPersistence
- Global Command Palette — Specification & Interaction Model
- 2. Architecture & Subsystem Delivery
- Phase Q.2: Secure Execution Runtime & Trusted Executive Authorization
- SeatingManager
- HttpProbeTool
- FindingsService
- 3. Verification Categorization
- workplace/types.ts
- OrgPersistence.ts
- ExecutiveGrant
- EvidenceValidator
- ContinuousLearningLifecycle
- 3. Problems and Limitations: Detailed Technical Audit
- Implementation Spike 2: Hypothesis-Driven Security Assessment Pipeline
- InteractiveCLI
- GoogleAntigravityAdapter
- 7. Integrations Hub & Model Routing APIs (Phase K)
- WorkstationManager
- 7. Direct Answers to Final Questions
- 5. Company-Level Recommendations
- ExperienceLearningEngine
- AI Employee Workplace Consultation: DeepSeek V4.1 Flash
- 1. Current Environment Analysis
- 1. Executive Manager & Assistant APIs
- Implementation Spike 1: Proven Evidence Verification & Reconnection Sequence Telemetry
- 6.1 Five Immediate Improvements (1–2 Weeks)
- 6.2 Five Medium-Term Improvements (1–2 Months)
- 4. Recommended Improvements
- 2. Formal Engagements & Scope APIs
- Testing Strategy & Test Suite Reference
- EngagementPersistence
- FindingPersistence
- HRPersistence
- .executeSubtask
- 6.3 Three Ambitious Long-Term Capabilities (3–6 Months)
- .generateEngagementReport
- OrgPersistence
- 2. Workplace Requirements (Technical Employee Perspective)
- 7. WebSocket Streaming (`/ws`)
- 1. Feature Verification Matrix
- WebSearchTool
- Graphify & Architectural Navigation Rules

## God Nodes (most connected - your core abstractions)
1. `OfficeEngine` - 79 edges
2. `OrgChart` - 71 edges
3. `TaskBoard` - 65 edges
4. `WorkdayScheduler` - 53 edges
5. `Task` - 48 edges
6. `EngagementService` - 46 edges
7. `MeetingRoom` - 40 edges
8. `ToolExecutionService` - 40 edges
9. `Department` - 40 edges
10. `BaseAgent` - 39 edges

## Surprising Connections (you probably didn't know these)
- `2.6 Character Kinematic Animation & Seated Invariant (`src/character/animation.ts` & `public/voxel-characters.js`)` --references--> `CharacterAnimationState`  [INFERRED]
  PHASE_F_IMPLEMENTATION_REPORT.md → src/character/types.ts
- `4. Security & Governance Invariants` --references--> `CredentialVault`  [INFERRED]
  SETTINGS_CENTER_ARCHITECTURE.md → src/connection/CredentialVault.ts
- `1. AI Provider Capability Matrix` --references--> `ProviderCapabilityRegistry`  [INFERRED]
  docs/PROVIDER_CAPABILITY_MATRIX.md → src/connection/ProviderCapabilityRegistry.ts
- `5. Acceptance Criteria` --references--> `FindingsService`  [INFERRED]
  docs/OPEN_SOURCE_ADOPTION_PLAN.md → src/core/FindingsService.ts
- `2. Workplace Activity States` --references--> `MeetingRoom`  [INFERRED]
  EMPLOYEE_ACTIVITY_STATE_MACHINE.md → src/core/MeetingRoom.ts

## Import Cycles
- None detected.

## Communities (152 total, 35 thin omitted)

### Community 0 - "ProviderFactory.ts"
Cohesion: 0.17
Nodes (10): AnthropicProvider, GeminiProvider, GenerateOptions, ILlmProvider, ProviderHealth, MockProvider, OllamaProvider, execAsync (+2 more)

### Community 1 - "PhysicsWorld"
Cohesion: 0.10
Nodes (9): 1. Executive Summary, 2. Dedicated Physics Test Matrix (`tests/phaseE_environment_physics.test.ts`), 3. Frame-Rate Independence Simulation Benchmarks, 4. Full System Regression Verification, 5. Security & Isolation Controls, Agent Office on the Beach — Physics & Environmental Interaction Test Report, Automated Physics Verification, Benchmark & Stability Results, Test Execution Overview (+1 more)

### Community 2 - "phaseE_execution.test.ts"
Cohesion: 0.17
Nodes (8): CodeAuditTool, CodeVulnerability, FileSystemTool, execAsync, GitTool, ITool, ToolResult, ToolRegistry

### Community 4 - "ThreeLayerMemoryManager"
Cohesion: 0.16
Nodes (5): 2.2 Three-Layer Memory Manager (`src/learning/ThreeLayerMemoryManager.ts`), SelfUpdateGovernor, ThreeLayerMemoryManager, LearningAuditRecord, ProceduralMemoryRecord

### Community 5 - "ChatManager"
Cohesion: 0.19
Nodes (5): ChatManager, ChatMessage, CollaborationDialogueTurn, CollaborationRequest, RoutineDestination

### Community 6 - "MeetingRoom"
Cohesion: 0.16
Nodes (4): MeetingRoom, Meeting, MeetingRoomDef, MeetingTranscriptEntry

### Community 7 - "WorkdayScheduler"
Cohesion: 0.10
Nodes (10): DayPhase, ScheduleState, TimeMode, WorkdayPhase, WorkStatus, WorkdayScheduler, 2.1 1:1 Workstation Allocation Invariant, 2.2 Chair-Relative Seating Transformation (+2 more)

### Community 8 - "IProviderAuthAdapter"
Cohesion: 0.08
Nodes (12): 1. Executive Overview, 2.1 ProviderConnectionManager (`src/connection/ProviderConnectionManager.ts`), 2.2 IProviderAuthAdapter Contract (`src/connection/types.ts`), 2.3 ProviderCapabilityRegistry (`src/connection/ProviderCapabilityRegistry.ts`), 2.4 CredentialVault (`src/connection/CredentialVault.ts`), 2.5 ProviderHealthMonitor (`src/connection/ProviderHealthMonitor.ts`), 2. Core Architectural Subsystems, 3. Seven Standardized Connection States (+4 more)

### Community 9 - "ModelRoutingService"
Cohesion: 0.16
Nodes (5): 2. Architecture & Subsystem Highlights, 4.4 Atomic Concurrency Budget Reservation, ModelRoutingService, RoutingPolicy, BudgetConfig

### Community 10 - "package.json"
Cohesion: 0.10
Nodes (20): author, description, keywords, license, main, name, version, cors (+12 more)

### Community 11 - "compilerOptions"
Cohesion: 0.13
Nodes (14): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, lib, module, moduleResolution, outDir, resolveJsonModule (+6 more)

### Community 12 - "server.ts"
Cohesion: 0.21
Nodes (12): ProviderCapabilityRegistry, StoredConnectionMetadata, HealthCheckCacheEntry, ProviderHealthMonitor, InitiateAuthOptions, InitiateAuthResult, ProviderAccountInfo, ProviderCapabilities (+4 more)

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
Cohesion: 0.20
Nodes (6): PersistedHRState, HRRecruitmentService, CandidateEvaluation, CandidateProfile, HiringRequest, OnboardingPlan

### Community 21 - "docs/README.md"
Cohesion: 0.22
Nodes (5): 1. Complete Lifecycle Overview, System Data Flow Lifecycle, Agent Office on the Beach — Engineering Documentation, Documentation Index, High-Level System Overview

### Community 23 - "🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem"
Cohesion: 0.13
Nodes (14): 1. Installation, 2. Launch Interactive Office Console, 3. Direct CLI Commands, 4. Launch REST & WebSocket API Server, 🏢 Agent Office: Autonomous Multi-Tiered Agent Ecosystem, ⏰ Authoritative Real-Time Architecture (Asia/Kolkata • IST), 🔌 Connecting Open-Source LLMs (Ollama / vLLM / LM Studio), Hierarchy Roles: (+6 more)

### Community 24 - "System Architecture"
Cohesion: 0.07
Nodes (29): 10.1 Port & Host Binding in Container Runtimes, 10.2 Resilient Static Asset Delivery, 10.3 Production Administrative Security Boundaries, 10.4 Persistence & Secret Invariants for Cloud Deployments, 10. Phase N.1: Deployment Preparation & Production Readiness, 11.1 Native Skill Specification & Contracts, 11. Phase Q & Q.1: Headcount-Based Skill Registry & Governance, 12.1 Ephemeral Container Execution Sandbox (+21 more)

### Community 26 - "ref_fs"
Cohesion: 0.09
Nodes (20): ws, EngagementLookup, EvidenceValidationContext, FindingLookup, OrgLookup, PersistenceConfig, ExecutionResult, FindingReviewStatus (+12 more)

### Community 27 - "InteractionRegistry"
Cohesion: 0.13
Nodes (4): generateEmployeeAppearance(), hashString(), InteractionRegistry, WorkforceStateMapper

### Community 28 - "1. Features & Mini-Games"
Cohesion: 0.22
Nodes (8): 1. Features & Mini-Games, 2.1 Beach Volleyball Court & Physics Mini-Game, 2.2 Campfire Acoustic Guitar & Jam Session, 2.3 Interactive Tiki Bar Drink Ordering Menu, 2.4 Dynamic Weather & Time-of-Day Engine, 2. Deliverables Checklist, Objective, 🏖️ Phase 2: Beach Activities & Physical World Agency

### Community 30 - "CollisionManager"
Cohesion: 0.14
Nodes (4): CollisionManager, SpatialHashGrid, Collider, CollisionResult

### Community 31 - "1. System Components"
Cohesion: 0.25
Nodes (7): 1. System Components, 2. Deliverables Checklist, 3.1 24-Hour Circadian Workday Rhythm, 3.2 Dynamic Hiring & Procedural Desk Construction, 3.3 Persistent Vector Memory & Beach Banter, Objective, 👥 Phase 3: Autonomous Workday Schedule & HR Management

### Community 32 - "1. Capabilities"
Cohesion: 0.25
Nodes (7): 1. Capabilities, 2. Deliverables Checklist, 4.1 First-Person "Walk the Beach as the Boss" Mode, 4.2 3D Spatial Audio & Agent TTS Voices, 4.3 WebXR & Virtual Reality Support, Objective, 🎮 Phase 4: Boss Mode, Spatial Audio & VR Presence

### Community 34 - "phaseK_command_center_integrations.test.ts"
Cohesion: 0.09
Nodes (18): ModelAssignment, ModelProfileType, ClaudeCodeAdapter, execAsync, EncryptedPayload, IntegrationRegistry, OmniRouterGatewayAdapter, execAsync (+10 more)

### Community 35 - "three"
Cohesion: 0.19
Nodes (14): three, AnimationKinematicsConfig, DEFAULT_KINEMATICS, CASUAL_TOPS, DEPARTMENT_ACCENTS, HAIR_COLORS, hashString(), SHOE_COLORS (+6 more)

### Community 36 - "CredentialStore"
Cohesion: 0.14
Nodes (7): 4.1 Google Antigravity (`GoogleAntigravityAdapter`), 4.2 Claude Code (`ClaudeCodeAdapter`), 4.3 OpenCode (`OpenCodeAdapter`), 4. Provider-Specific Implementations, 3. Architecture & Subsystems, CredentialVault, CredentialStore

### Community 37 - "🏝️ Agent Office on the Beach: Master Evolution Plan"
Cohesion: 0.40
Nodes (4): 🏝️ Agent Office on the Beach: Master Evolution Plan, 🎯 Current Status, 📑 Phased Plan Documents, 🗺️ Roadmap Architecture Overview

### Community 38 - "phaseE_environment_physics.test.ts"
Cohesion: 0.10
Nodes (16): FirstPersonControllerOptions, BaseCollider, BoxCollider, CapsuleCollider, ColliderShapeType, CollisionLayer, ALL, BOUNDARY (+8 more)

### Community 39 - "OfficeWebSocketManager"
Cohesion: 0.16
Nodes (3): OfficeEvent, WebSocketHelloMessage, OfficeWebSocketManager

### Community 40 - "IPhysicsWorld"
Cohesion: 0.10
Nodes (14): 1. Executive Summary, 2.1 Delta-Time & Frame-Rate Independence, 2.2 Gravity, Vertical Kinematics & Ground Detection, 2.3 Collision Detection & Obstacle Geometry, 2.4 Movement Dynamics: Acceleration & Deceleration, 2.5 Character Animation Synchronization, 2.6 Ocean & Environmental Boundaries, 2.7 Physics Debugging & Inspection (+6 more)

### Community 41 - "Modular Skill Registry Architecture"
Cohesion: 0.33
Nodes (5): 2. Skill Definition Contract, 3. Capability Matching and Task Routing, 4. SKILL.md Markdown Compatibility, 5. Security & Governance Invariants (Phase Q.1 Hardening), Modular Skill Registry Architecture

### Community 43 - "ImprovementProposal"
Cohesion: 0.23
Nodes (3): ImprovementWorkspaceManager, SelfImprovementProposer, ImprovementProposal

### Community 44 - "KnowledgeAcquisitionService"
Cohesion: 0.24
Nodes (3): KnowledgeAcquisitionService, AcquiredKnowledgeItem, KnowledgeSource

### Community 45 - "AgentProfile"
Cohesion: 0.14
Nodes (7): generateEmployeeAppearance(), WorkforceStateMapper, AgentProfile, repoDataDir, testDataDir, repoDataDir, testDataDir

### Community 46 - "ManagerAgent.ts"
Cohesion: 0.20
Nodes (12): 1. Core Component Map, 3.1 Task Intent Categories (`TaskIntentCategory`), 3.2 Ava Assistant Response Types (`AvaAssistantResponseType`), 3. Phase J Specifications, 7. Security Invariant Review, AvaResponseValidator, ValidationOutcome, SecretRedactor (+4 more)

### Community 47 - "core/types.ts"
Cohesion: 0.10
Nodes (32): CapacityAssessmentResult, PlannedEngagementTask, TeamLeadAgent, WorkerAgent, AgentAuthority, AgentClass, AgentMood, AgentPermissions (+24 more)

### Community 48 - "2. Core Architectural Patterns in Headcount"
Cohesion: 0.20
Nodes (9): 1. Executive Summary & Provenance, 2.1 The Write-Surface Model (`docs/AGENT-SURFACES.md`), 2.2 Agent Classes & Authority Levels, 2.3 Reviewer Independence & Non-Overrulable Findings, 2.4 Skill Structure & Quality Constraints, 2. Core Architectural Patterns in Headcount, 3. REA Static Target Analysis, 4. License Compatibility & Attribution Review (+1 more)

### Community 49 - "Development Setup Guide"
Cohesion: 0.20
Nodes (10): 1. Prerequisites & Tooling, 2. Quickstart, 3. Environment Variables, 4. Graphify Knowledge Graph Setup, 5. Directory Structure Overview, 6.1 OpenCode AI CLI, 6.2 Claude Code CLI & Authentication Methods, 6.3 OmniRouter AI Gateway (+2 more)

### Community 50 - "Department"
Cohesion: 0.11
Nodes (19): 3.2 Three-Layer Memory Subsystem (`src/learning/ThreeLayerMemoryManager.ts`), 3. Vulnerability Findings & Hardening Applied, Department, EpisodicMemoryRecord, MemoryLayer, SemanticMemoryRecord, DEFAULT_SKILLS, SkillRegistry (+11 more)

### Community 51 - "OrgChart"
Cohesion: 0.18
Nodes (4): OrgChart, DepartmentDefinition, EmployeeLifecycle, RoleLevel

### Community 52 - "src/index.ts"
Cohesion: 0.20
Nodes (8): 1.2 Automated Git Branching & Pull Request Flow, 1.3 In-World 3D Holographic Code Inspector, 1. Tool Suite Capabilities, 2. Deliverables Checklist, Objective, 🛠️ Phase 1: Real Tool & Execution Expansion, dotenv, main()

### Community 53 - "BaseAgent"
Cohesion: 0.20
Nodes (3): BaseAgent, AgentRoutineState, AgentVitals

### Community 54 - "BaseAgent.ts"
Cohesion: 0.16
Nodes (10): PersistedAgentModel, AgentModelConfig, getAvailableModels(), getDefaultModelForRole(), getModelConfig(), ModelCapabilities, ProviderType, AgentActivityType (+2 more)

### Community 56 - "phaseR_continuous_learning.test.ts"
Cohesion: 0.15
Nodes (18): ExecutiveIdentityType, GrantVerificationResult, LearningAnalytics, ReviewerAssessment, WorkspaceTestResult, BenchmarkBaseline, LearningEvaluationEngine, EvaluationDimension (+10 more)

### Community 57 - "ModularFurnitureFactory"
Cohesion: 0.10
Nodes (7): ModularFurnitureFactory, 3.1 `ModularFurnitureFactory`, 3.2 `WorkstationManager`, 3.3 `SeatingManager`, 3.4 `WorkplaceActivityStateMachine`, 3.5 `MeetingCoordinationService`, 3. Modular Subsystem Design

### Community 58 - "Open-Source Adoption Plan & Candidate Register"
Cohesion: 0.07
Nodes (26): 1. Governance & Adoption Principles, 2. REA Developer Tooling Integration Status, 3. Master Candidate Register & Decision Table, 4. Key Architectural Insights & Integration Seams, 5. Selected Implementation-Spike Proposals (Phase P Candidate Spikes), 6. Phased Adoption Roadmap, Next Immediate Engineering Priorities, Open-Source Adoption Plan & Candidate Register (+18 more)

### Community 59 - "InteractionRegistry"
Cohesion: 0.15
Nodes (4): InteractableType, InteractionActionType, InteractionContext, InteractionRegistry

### Community 62 - "1. Modular Furniture Component Catalog"
Cohesion: 0.11
Nodes (18): 1.10 Storage Cabinets, 1.11 Lounge Sofas, 1.12 Coffee Tables, 1.13 Magnetic Glass Whiteboards, 1.1 Standard Office Desk, 1.2 Ergonomic Office Chair, 1.3 Computer Monitor, 1.4 Keyboard & Mouse (+10 more)

### Community 63 - "KinematicCharacterController"
Cohesion: 0.10
Nodes (11): 3. Strict Workplace Invariants, 4. Remediation Plan, KinematicCharacterController, EnvironmentBoundaryManager, CharacterKinematicsConfig, ICollisionManager, IEnvironmentBoundaryManager, IGroundDetector (+3 more)

### Community 64 - "Enterprise UI Design System Audit & Frontend Architecture Report"
Cohesion: 0.12
Nodes (17): 1. Executive Summary, 2.1 Technology Stack & Architectural Constraints, 2. Frontend Framework & Dependencies Audit, 3.1 Glassmorphism & Surface Degradation, 3.2 Typography Scale Inconsistencies, 3.3 Color Misuse & Neon Saturation, 3. CSS Architecture & Style Inconsistencies, 4. UI Component Inventory & Defect Register (+9 more)

### Community 65 - "Verified API Reference"
Cohesion: 0.20
Nodes (9): 4. Attributable Tool Execution APIs, 5. Findings & Independent QA APIs, 6. HR & Dynamic Recruitment APIs, `GET /api/findings`, `GET /api/tools`, `POST /api/findings`, `POST /api/findings/:id/review`, `POST /api/tools/execute` (+1 more)

### Community 66 - "OfficeEngine"
Cohesion: 0.10
Nodes (4): CompanyStateService, MemoryManager, OfficeEngine, AgentMemory

### Community 67 - "ConversationManager"
Cohesion: 0.21
Nodes (4): ConversationManager, PersistedConversationState, ConversationMessage, ConversationSession

### Community 69 - "3. Subsystem Detailed Specifications"
Cohesion: 0.15
Nodes (12): 1.1 The Rapier Evaluation, 1. Architectural Philosophy & Engine Evaluation, 2. Core Subsystem Architecture, 3.1 `PhysicsWorld`, 3.2 `CollisionManager` & `SpatialHashGrid`, 3.3 `GroundDetection`, 3.4 `EnvironmentBoundaryManager`, 3.5 `CharacterController` (+4 more)

### Community 70 - "PhysicsDebugRenderer"
Cohesion: 0.12
Nodes (14): 1. Executive Summary, 2. Audit Defect Resolution Matrix, 3.1 Spatial Hash Grid Broadphase, 3.2 Sliding Normal Deflection, 3.3 Dynamic Animation Frequency Scaling, 3. Subsystem Architecture, 3D Environment Physics & Character Interaction Overhaul, 4. Visual QA & Multi-Viewport Verification (+6 more)

### Community 71 - "Task"
Cohesion: 0.20
Nodes (7): 3. Tasks & Dependency DAG APIs, `GET /api/tasks`, `GET /api/tasks/:id/dependencies`, `PATCH /api/tasks/:id/status`, `POST /api/tasks`, PersistedTaskState, Task

### Community 72 - "2. Implemented Subsystems & Architecture"
Cohesion: 0.10
Nodes (18): 1. Ten Evaluation Dimensions, 2.1 Baseline Comparison, 2.2 Security Gate (Fail-Closed), 2.3 Composite Score Calculation, 2. Evaluation Process & Gate Criteria, 3. Evaluation Report Structure, 4. Regression Detection and Continuous Monitoring, Continuous Learning Evaluation Framework (+10 more)

### Community 73 - "WorkplaceActivityStateMachine"
Cohesion: 0.26
Nodes (3): 2.4 Workplace Activity State Machine (`src/workplace/WorkplaceActivityStateMachine.ts`), EmployeeWorkplaceState, WorkplaceActivityStateMachine

### Community 74 - "2. Standardized Component Catalog"
Cohesion: 0.18
Nodes (11): 1. Overview & Architectural Alignment, 2.1 Buttons (`.btn-enterprise`), 2.2 Badges & Status Indicators (`.badge-enterprise`), 2.3 Executive Metric KPI Strip (`.kpi-strip`), 2.4 Structured Decision Card (`.decision-card`), 2.5 Executive Confirmation Modal (`#confirm-hire-modal`), 2.6 Resilient Learning Telemetry Component & Error Boundary, 2. Standardized Component Catalog (+3 more)

### Community 75 - "Phase Q.1 — Skill Registry Security, Governance and Integration Audit Report"
Cohesion: 0.18
Nodes (10): 1. Audit Scope & Inspected Subsystems, 2. Threat Model & Trust Boundaries, 4. Verification & Test Execution, 5. Runtime Data Preservation Audit, 6. Visual Regression Audit, 7. Remaining Architectural Risks & Recommendations, Inspected Source Files, Phase Q.1 — Skill Registry Security, Governance and Integration Audit Report (+2 more)

### Community 76 - "ToolExecutionService"
Cohesion: 0.18
Nodes (4): PersistedToolState, ToolExecutionPersistence, ToolExecutionService, ToolExecutionRecord

### Community 77 - "Agent Office on the Beach — Character Controller Specification"
Cohesion: 0.18
Nodes (10): 1. Character Physical Properties, 2.1 Horizontal Velocity Integration, 2.2 Vertical Kinematics & Ground Snapping, 2. Mathematical Dynamics & Equations of Motion, 3. Collision Response & Normal Deflection, 4. Autonomous Agent Steering & Obstacle Avoidance, 5. Animation Synchronization & Zero Foot-Sliding, 6. First-Person Boss Mode Camera Invariants (+2 more)

### Community 78 - "Security Model & Threat Mitigation"
Cohesion: 0.18
Nodes (10): 1.1 Engagement Scoping Principles, 1.2 Passive vs. Active Testing Boundaries, 1. Scope Authorization & Testing Tiers, 3. Role-Based Access Control (RBAC), 4.1 Secret Redaction Pipeline, 4.2 CredentialStore Encrypted Persistence (Phase K & L Hardening), 4.3 Bounded Workspace Execution for CLI Runtimes, 4. Credential & Secret Protection (+2 more)

### Community 80 - "NEXT_TASK_CONTEXT.md"
Cohesion: 0.21
Nodes (7): 3. Graphify Knowledge Graph Integration, 4. Preflight Checklist for Next Coding Task, Engineering Handoff — Next Task Context, 1. State Machine Overview, 2. Workplace Activity States, Agent Office on the Beach — Employee Activity State Machine, Autonomous Workplace Behaviour, Transitions & Invariants

### Community 81 - "2. Department-by-Department Mapping"
Cohesion: 0.17
Nodes (11): 1. Architectural Alignment Principles, 2.1 Executive, 2.2 Security Operations (SecOps), 2.3 Engineering & Automation, 2.4 Research & Threat Intelligence, 2.5 Quality Assurance & Reporting (Reviewer-Class), 2.6 IT & Operations, 2.7 HR & Recruitment (+3 more)

### Community 82 - "Phase R Implementation Report: Continuous Learning and Governed Self-Improvement Engine"
Cohesion: 0.25
Nodes (7): 1. Executive Summary, 3. Core & UI Integration, 4. Verification & Test Suite Matrix, 5. Security & Governance Invariants Verification, 6. Data Preservation Audit, Phase R Implementation Report: Continuous Learning and Governed Self-Improvement Engine, TypeScript Type-Check & Build

### Community 83 - "3. Component Specifications"
Cohesion: 0.15
Nodes (12): 1. Executive Summary & Vision, 2. Architectural Blueprint & Subsystem Decomposition, 3.1 Knowledge Acquisition Subsystem (`src/learning/KnowledgeAcquisitionService.ts`), 3.3 Experience-Based Learning Engine (`src/learning/ExperienceLearningEngine.ts`), 3.4 Self-Improvement Proposer (`src/learning/SelfImprovementProposer.ts`), 3.5 Repeatable Evaluation & Validation Engine (`src/learning/LearningEvaluationEngine.ts`), 3.7 Isolated Improvement Workspace (`src/learning/ImprovementWorkspaceManager.ts`), 3.8 Continuous Learning Lifecycle & Observability (`src/learning/ContinuousLearningLifecycle.ts`) (+4 more)

### Community 84 - "Phase R.1: Production Learning Verification Report"
Cohesion: 0.12
Nodes (15): 1. Executive Summary, 2.1 Persistent Schedule Storage, 2.2 Change Detection & Duplicate Suppression, 2.3 Safe Retries & Resource Limits, 2. Continuous Operation & Persistent Scheduling Verification, 3.1 Three Memory Layers, 3.2 Atomic File Persistence, 3.3 Employee Privacy Boundary (+7 more)

### Community 85 - "2. Design Tokens"
Cohesion: 0.14
Nodes (14): 1. Design Principles, 2.1 Color Palette, 2.2 Typography Scale, 2.3 Spacing & Grid System, 2.4 Border Radius Scale, 2.5 Shadows & Elevation, 2.6 Iconography System (Lucide SVG Standard), 2. Design Tokens (+6 more)

### Community 86 - "UI Modernization & Enterprise UX Refactoring Report"
Cohesion: 0.20
Nodes (10): 1. Executive Summary, 2. Before & After Architectural Comparison, 3.1 Executive Proposals & Approvals Screen (`#proposals-modal`), 3.2 Executive Confirmation Dialog (`#confirm-hire-modal`), 3.3 Learning Telemetry Error Fix, 3. Detailed Component Refactoring, 4. Visual Verification Summary, 5. Automated Regression Test Results (+2 more)

### Community 88 - "EngagementService"
Cohesion: 0.24
Nodes (4): PersistedEngagementState, EngagementService, EngagementWorkType, SecurityEngagement

### Community 89 - "Visual Acceptance & UI Verification Report"
Cohesion: 0.14
Nodes (13): 1. Viewport Coverage & Layout Adaptability, 1. Visual Verification Overview, 2. Multi-Viewport Acceptance Matrix, 2. Obsidian 3-Pane Settings Architecture, 3. Global Command Palette (`Cmd+K`), 3. Interactive State Verification Matrix, 4.1 Comparative Analysis, 4.2 Two-Step Confirmation Gate Inspection (+5 more)

### Community 90 - "2. Detailed Findings & Deficiencies"
Cohesion: 0.20
Nodes (9): 1. Executive Summary, 2.1 Top Navigation & Header Overcrowding, 2.2 Excessive Cards, Borders, and Glass Layers, 2.3 Fragmented Modal System & Redundant Screens, 2.4 Continuous Learning & Intelligence Experience, 2.5 Progressive Disclosure & Workspace Hierarchy, 2. Detailed Findings & Deficiencies, 3. Visual & Technical Boundaries (+1 more)

### Community 91 - "Phase R.1 UI/UX Refinement Report"
Cohesion: 0.20
Nodes (9): 1. Before vs. After Navigation Architecture, 2. Dedicated Intelligence Center Modal (`#intelligence-modal`), 3. Multi-Viewport Responsiveness Audit, 4. Visual Preservation & Architectural Invariants, 5. Verification Checklist, Executive Summary, Phase R.1 UI/UX Refinement Report, The Problem (Before State) (+1 more)

### Community 93 - "2. Detailed Category Specifications"
Cohesion: 0.12
Nodes (15): 1. Category Taxonomy & Structure, 2. Detailed Category Specifications, Category 10: Memory & Learning, Category 11: Usage & Budgets, Category 12: Developer & Diagnostics, Category 1: General, Category 2: Appearance, Category 3: Workspace (+7 more)

### Community 94 - "phaseF_workplace_behaviour.test.ts"
Cohesion: 0.15
Nodes (3): GroundDetector, GroundRegion, GroundDetectionResult

### Community 95 - "TaskBoard"
Cohesion: 0.23
Nodes (4): 1. Verified Baseline State, EvidenceValidationResult, TaskBoard, EvidenceVerdict

### Community 96 - "2. Step-by-Step Lifecycle Tracing"
Cohesion: 0.25
Nodes (8): 2. Step-by-Step Lifecycle Tracing, Step 1: Intake & Secret Redaction, Step 2: Grounded Reasoning & Server-Side Validation, Step 3: Formal Intake, Engagement Creation & Delegation, Step 4b: Model Routing & Pre-Execution Budget Gating, Step 5: Independent Quality Assurance (QA), Step 6: Deliverable Compilation & Reporting, Step 7: Telemetry & State Persistence

### Community 99 - "ScopeValidator"
Cohesion: 0.27
Nodes (5): RFC-1918, RFC-5737, ScopeValidationResult, ScopeValidator, EngagementScope

### Community 100 - "Phase S.0 Implementation Report — AI Provider Account Connection & Authentication Center"
Cohesion: 0.25
Nodes (7): 1. Executive Summary, 2. Mandatory Discovery Findings, 4. Command Center UI Integration, 5. Security & Governance Implementation, 6. Automated Test Suite (`tests/phaseS0_provider_connection.test.ts`), Key Discovery Takeaways:, Phase S.0 Implementation Report — AI Provider Account Connection & Authentication Center

### Community 101 - "Centralized Settings Center & Navigation Modernization — Implementation Report"
Cohesion: 0.20
Nodes (9): 1. Executive Summary, 2. Information Architecture & Category Mapping, 3. Keyboard Shortcuts & Interaction Matrix, 4. Verification Evidence & Quality Assurance, 5. Architectural Compliance & System Invariants, Automated Test Execution Summary, Centralized Settings Center & Navigation Modernization — Implementation Report, Key Deliverables: (+1 more)

### Community 102 - "2. Runtime Specifications & Environment Integration"
Cohesion: 0.25
Nodes (7): 1. AI Provider Capability Matrix, 2.1 Google Antigravity, 2.2 Anthropic Claude Code, 2.3 SST OpenCode, 2. Runtime Specifications & Environment Integration, 3. Departmental Routing Suitability, Provider Capability Matrix & Operational Routing Register

### Community 103 - "ManagerAgent"
Cohesion: 0.19
Nodes (8): 8.1 Single State-Mapping Layer (`WorkforceStateMapper`), 8.2 Real-Time Event Sync & Stream Resilience, 8.3 In-World Employee Inspection, 8.4 Truthful Ava Operational Query Engine, 8. Phase M: Live Workforce Visualization & In-World Operations, ManagerAgent, CompanyExecutiveState, ManagerActionCommand

### Community 104 - "SecureExecutionRuntime"
Cohesion: 0.19
Nodes (5): 3.4 `CommandRunnerTool.ts` & `ToolExecutionService.ts`, ExecutionPolicy, SecureExecutionRuntime, CommandRunnerParams, CommandRunnerTool

### Community 106 - "Provider Authentication Security & Credential Protection"
Cohesion: 0.13
Nodes (13): 1. Security Threat Model, 2.1 AES-256-GCM Authenticated Encryption, 2.2 Fail-Closed Master Key Resolution, 2.3 Filesystem Permission Hardening, 2. Cryptographic Storage & Key Management, 3.1 Strict Client-Server Boundary, 3.2 Automated Diagnostic Redaction, 3. Zero-Exposure & Secret Redaction Pipeline (+5 more)

### Community 107 - "Centralized Settings Center — Technical Architecture"
Cohesion: 0.22
Nodes (8): 1. Architectural Mission & Philosophy, 2. Component Structure & Information Flow, 3.1 Local Storage Schema (`localStorage`), 3.2 Server-Side Configuration Endpoints, 3. Storage & Persistence Schema, 4. Security & Governance Invariants, Centralized Settings Center — Technical Architecture, Key Principles:

### Community 108 - "Self-Improvement Governance and Risk Classification Policy"
Cohesion: 0.13
Nodes (14): 1. Risk Tier Taxonomy & Approval Matrix, 2.1 Autonomous System Modification Prohibition, 2.2 Human Boss Grant Requirement, 2.3 Defense-in-Depth Poisoning and Injection Filters, 2.4 Anti-Overfitting Safeguards, 2. Invariants and Security Constraints, 3. Staging and Independent Review Workflow, 4.1 Memory Eviction (`memory_evict`) (+6 more)

### Community 110 - "Global Command Palette — Specification & Interaction Model"
Cohesion: 0.29
Nodes (6): 1. Overview & Objectives, 2. Keyboard Shortcuts & Triggers, 3. Command Index Taxonomy, 4. UI Layout & Accessibility (WCAG 2.2 AA), Global Command Palette — Specification & Interaction Model, Objectives:

### Community 111 - "2. Architecture & Subsystem Delivery"
Cohesion: 0.13
Nodes (14): 1. Executive Summary, 2.1 Modular 3D Furniture Factory (`src/workplace/ModularFurnitureFactory.ts`), 2.2 Workstation Allocation System (`src/workplace/WorkstationManager.ts`), 2.3 Seating Management & Transform Kinematics (`src/workplace/SeatingManager.ts`), 2.5 Meeting Coordination Service (`src/workplace/MeetingCoordinationService.ts`), 2.6 Character Kinematic Animation & Seated Invariant (`src/character/animation.ts` & `public/voxel-characters.js`), 2.7 UI & Observability, 2. Architecture & Subsystem Delivery (+6 more)

### Community 112 - "Phase Q.2: Secure Execution Runtime & Trusted Executive Authorization"
Cohesion: 0.14
Nodes (13): 1.1 Container Sandbox Invariants, 1.2 Host Filesystem & Docker Socket Containment, 1.3 Default-Deny Network Gating, 1.4 Artifact Discovery & Telemetry, 1. Secure Ephemeral Execution Runtime (`src/core/SecureExecutionRuntime.ts`), 2.1 The Vulnerability Closed, 2.2 Cryptographic HMAC-SHA256 Grant Verification, 2.3 Separation of Human Boss and Ava Stone (+5 more)

### Community 114 - "HttpProbeTool"
Cohesion: 0.21
Nodes (10): 4. Architectural Boundaries and Invariants, Step 4: Task Execution & Attributable Tool Records, 2. Defense-in-Depth SSRF & DNS Protection, Layer 1: Hostname & Prohibited Name Evaluation, Layer 2: IP Representation & Obfuscation Evasion, Layer 3: DNS Resolution Binding, Layer 4: Manual HTTP Redirect Traversal, DnsReconTool (+2 more)

### Community 115 - "FindingsService"
Cohesion: 0.32
Nodes (5): PersistedFindingState, FindingsService, FindingSeverity, FindingVerdict, SecurityFinding

### Community 116 - "3. Verification Categorization"
Cohesion: 0.40
Nodes (5): 3. Verification Categorization, A. Verified by Automated Tests (CI-Ready), B. Manually & Live Browser / CLI Verified, C. Requires Real Provider Credentials, D. Known Limitations & Security Decisions

### Community 117 - "workplace/types.ts"
Cohesion: 0.36
Nodes (6): ActiveMeetingCoordination, FurnitureBuildResult, FurnitureCollider, SeatDef, SeatType, WorkplaceActivity

### Community 118 - "OrgPersistence.ts"
Cohesion: 0.43
Nodes (5): PersistedOrgState, CompanyPolicy, DEFAULT_COMPANY_POLICY, DEFAULT_DEPARTMENTS, DEFAULT_OFFICE_AGENTS

### Community 119 - "ExecutiveGrant"
Cohesion: 0.24
Nodes (8): 3.1 `TaskBoard.ts`, 3.2 `OfficeEngine.ts`, 3.3 `server.ts` API Endpoints, 3. Integration Points, 1. Core Architectural Separation, ExecutiveGrant, TaskEvidence, TaskStatus

### Community 122 - "3. Problems and Limitations: Detailed Technical Audit"
Cohesion: 0.18
Nodes (11): 3.10 Inspection Boundaries, 3.1 The Missing ReAct Execution Loop (`src/agents/WorkerAgent.ts`), 3.2 Mocked QA Test Suite Generation (`src/agents/WorkerAgent.ts`), 3.3 Provider Catalog Invisibility & Fallback Trap (`src/core/models.ts`), 3.4 OpenCode CLI Platform Incompatibility (`src/providers/OpenCodeProvider.ts`), 3.5 Procedural Workstation Chair Omission (`public/index.html`), 3.6 Static Holographic Terminal Displays (`public/index.html`), 3.7 Keyword-Only Memory Retrieval (`src/learning/ThreeLayerMemoryManager.ts`) (+3 more)

### Community 123 - "Implementation Spike 2: Hypothesis-Driven Security Assessment Pipeline"
Cohesion: 0.18
Nodes (10): 1. Context & Motivating Gap, 2. Adapted Open-Source Patterns, 3. Touchpoints & Target Files, 4. Concrete Schema Changes (Draft), 5. Acceptance Criteria, 6. Regression Testing & Rollback Strategy, 7. Security Invariant Review, Completed Engineering Milestones (Phase P) (+2 more)

### Community 126 - "7. Integrations Hub & Model Routing APIs (Phase K)"
Cohesion: 0.22
Nodes (9): 7. Integrations Hub & Model Routing APIs (Phase K), `GET /api/integrations`, `GET /api/models/budget`, `GET /api/models/catalog`, `POST /api/agents/:id/model-assignment`, `POST /api/integrations/:id/config`, `POST /api/integrations/:id/disconnect`, `POST /api/integrations/:id/test` (+1 more)

### Community 128 - "7. Direct Answers to Final Questions"
Cohesion: 0.25
Nodes (8): 1. What is the single biggest limitation preventing you from doing better work?, 2. What is the first thing you would ask Ava (CEO) to provide?, 3. What would make your virtual workstation more useful?, 4. What do you need from other AI employees?, 5. What should the developers stop doing?, 6. What should the developers build next?, 7. Direct Answers to Final Questions, 7. If you could redesign one aspect of Agent Office, what would it be?

### Community 129 - "5. Company-Level Recommendations"
Cohesion: 0.25
Nodes (8): 5.1 Department Organization & Topology, 5.2 Recruitment & Evaluation Pipeline, 5.3 Onboarding & Workspace Provisioning, 5.4 Dynamic Manager & Lead Assignment, 5.5 Shared Knowledge & Graphify Integration, 5.6 Grounded Performance Reviews, 5.7 Workload Distribution & Backpressure Queuing, 5. Company-Level Recommendations

### Community 131 - "AI Employee Workplace Consultation: DeepSeek V4.1 Flash"
Cohesion: 0.29
Nodes (6): AI Employee Workplace Consultation: DeepSeek V4.1 Flash, Conclusion: The Ideal Workstation & Vision for Agent Office on the Beach, Employee Self-Assessment, Architectural Analysis & Workplace Consultation Report, Executive Summary, The Ideal AI Employee Workstation, Vision for the Future of Agent Office on the Beach

### Community 132 - "1. Current Environment Analysis"
Cohesion: 0.29
Nodes (7): 1.3 Communication with Ava (CEO), 1.4 Interaction with Other AI Agents, 1.5 Available Tools and Integrations, 1.6 Task Execution Lifecycle, 1.7 Information and Memory Access, 1.8 Subsystem Status Classification, 1. Current Environment Analysis

### Community 133 - "1. Executive Manager & Assistant APIs"
Cohesion: 0.29
Nodes (7): 1. Executive Manager & Assistant APIs, `GET /api/assistant/sessions`, `GET /api/assistant/sessions/:id`, `GET /api/company/state`, `GET /api/proposals`, `POST /api/assistant/sessions/:id/clear`, `POST /api/manager/interact`

### Community 134 - "Implementation Spike 1: Proven Evidence Verification & Reconnection Sequence Telemetry"
Cohesion: 0.29
Nodes (7): 1. Context & Motivating Gap, 2. Adapted Open-Source Patterns, 3. Touchpoints & Target Files, 4. Concrete Schema Changes (Draft), 5. Acceptance Criteria, 6. Regression Testing & Rollback Strategy, Implementation Spike 1: Proven Evidence Verification & Reconnection Sequence Telemetry

### Community 135 - "6.1 Five Immediate Improvements (1–2 Weeks)"
Cohesion: 0.33
Nodes (6): 1. First-Class Model Registration for DeepSeek V4.1 Flash, 2. Interactive ReAct Tool-Use Loop in Worker Agent, 3. Real QA Verification Suite Generation, 4. Linux OpenCode Execution Bugfix, 5. Procedural Ergonomic Office Chairs in 3D Workstations, 6.1 Five Immediate Improvements (1–2 Weeks)

### Community 136 - "6.2 Five Medium-Term Improvements (1–2 Months)"
Cohesion: 0.33
Nodes (6): 1. Live Streaming Terminal Billboards, 2. Vector Embeddings in ThreeLayerMemoryManager, 3. Dynamic DAG Subtask Decomposition, 4. Asynchronous Peer Code Review & PR Pipeline, 5. Computational Telemetry Vitals, 6.2 Five Medium-Term Improvements (1–2 Months)

### Community 137 - "4. Recommended Improvements"
Cohesion: 0.33
Nodes (6): 4.1 Digital Workspace Improvements, 4.2 Physical Workspace Improvements, 4.3 Intelligence & Reasoning Improvements, 4.4 Collaboration & Communication Improvements, 4.5 Autonomy & Governance Matrix, 4. Recommended Improvements

### Community 138 - "2. Formal Engagements & Scope APIs"
Cohesion: 0.33
Nodes (6): 2. Formal Engagements & Scope APIs, `GET /api/engagements`, `POST /api/engagements`, `POST /api/engagements/:id/authorize`, `POST /api/engagements/:id/delegate`, `POST /api/engagements/:id/report`

### Community 139 - "Testing Strategy & Test Suite Reference"
Cohesion: 0.33
Nodes (5): 1. Test Execution Commands, 2. Test Suite Breakdown, 3. Strict Test Data Isolation, 4. Mocking vs. Live Verification, Testing Strategy & Test Suite Reference

### Community 144 - "6.3 Three Ambitious Long-Term Capabilities (3–6 Months)"
Cohesion: 0.40
Nodes (5): 1. Autonomous Multi-Agent Incident Swarming (Dynamic War Rooms), 2. Governed Tier 4 Self-Improvement via Shadow Git Branches, 3. Spatial Interactive Terminal in Boss First-Person Mode, 6.3 Three Ambitious Long-Term Capabilities (3–6 Months), 6. Proposed Implementation Roadmap

### Community 147 - "2. Workplace Requirements (Technical Employee Perspective)"
Cohesion: 0.50
Nodes (4): 2.1 Essential Requirements, 2.2 Optional Requirements, 2.3 Unnecessary & Detrimental Requirements, 2. Workplace Requirements (Technical Employee Perspective)

### Community 148 - "7. WebSocket Streaming (`/ws`)"
Cohesion: 0.50
Nodes (4): 7. WebSocket Streaming (`/ws`), Connection Handshake, Event Streaming (`office_event`), Ping / Pong Heartbeat

### Community 149 - "1. Feature Verification Matrix"
Cohesion: 0.50
Nodes (3): 1. Feature Verification Matrix, 2. Integration Readiness Matrix (Phase L Audit), Project Implementation Status & Verification Matrix

## Knowledge Gaps
- **21 isolated node(s):** `uuid`, `@types/cors`, `@types/express`, `@types/inquirer`, `@types/node` (+16 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 742 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **35 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `1. Verified Baseline State` connect `TaskBoard` to `PhysicsWorld`, `OfficeEngine`, `ScopeValidator`, `ThreeLayerMemoryManager`, `phaseE_execution.test.ts`, `PhysicsDebugRenderer`, `ManagerAgent`, `SecureExecutionRuntime`, `ToolExecutionService`, `NEXT_TASK_CONTEXT.md`, `FindingsService`, `ExecutiveGrant`, `src/index.ts`, `.getFilePath`, `phaseF_workplace_behaviour.test.ts`, `ref_fs`, `CollisionManager`, `KinematicCharacterController`?**
  _High betweenness centrality (0.117) - this node is a cross-community bridge._
- **Are the 9 inferred relationships involving `OfficeEngine` (e.g. with `12.2 Cryptographic Executive Authorization` and `1. Core Component Map`) actually correct?**
  _`OfficeEngine` has 9 INFERRED edges - model-reasoned connections that need verification._
- **What connects `uuid`, `@types/cors`, `@types/express` to the rest of the system?**
  _21 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `PhysicsWorld` be split into smaller, more focused modules?**
  _Cohesion score 0.09881422924901186 - nodes in this community are weakly interconnected._
- **Why does `OfficeEngine` connect `OfficeEngine` to `phaseE_execution.test.ts`, `ChatManager`, `MeetingRoom`, `WorkdayScheduler`, `ModelRoutingService`, `server.ts`, `interactive.ts`, `HRRecruitmentService`, `System Architecture`, `ref_fs`, `phaseK_command_center_integrations.test.ts`, `OfficeWebSocketManager`, `AgentProfile`, `ManagerAgent.ts`, `core/types.ts`, `Department`, `OrgChart`, `src/index.ts`, `phaseR_continuous_learning.test.ts`, `ConversationManager`, `2. Implemented Subsystems & Architecture`, `ToolExecutionService`, `3. Component Specifications`, `Phase R.1: Production Learning Verification Report`, `phaseN_visual_refinement.test.ts`, `EngagementService`, `TaskBoard`, `2. Step-by-Step Lifecycle Tracing`, `FindingsService`, `ContinuousLearningLifecycle`, `InteractiveCLI`?**
  _High betweenness centrality (0.097) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `OrgChart` (e.g. with `6. HR & Dynamic Recruitment APIs` and `1. Core Component Map`) actually correct?**
  _`OrgChart` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `WorkdayScheduler` be split into smaller, more focused modules?**
  _Cohesion score 0.09523809523809523 - nodes in this community are weakly interconnected._