# Graph Report - AgentOnTheBeach  (2026-10-09)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 655 nodes · 2077 edges · 19 communities (18 shown, 1 thin omitted)
- Extraction: 93% EXTRACTED · 7% INFERRED · 0% AMBIGUOUS · INFERRED: 138 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `6805dfac`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18

## God Nodes (most connected - your core abstractions)
1. `OrgChart` - 65 edges
2. `OfficeEngine` - 52 edges
3. `WorkdayScheduler` - 48 edges
4. `TaskBoard` - 40 edges
5. `BaseAgent` - 39 edges
6. `MeetingRoom` - 38 edges
7. `EngagementService` - 35 edges
8. `HRRecruitmentService` - 30 edges
9. `Task` - 27 edges
10. `ILlmProvider` - 23 edges

## Surprising Connections (you probably didn't know these)
- `BaseAgent` --references--> `AgentProfile`  [EXTRACTED]
  src/agents/BaseAgent.ts → src/core/types.ts
- `ManagerAgent` --inherits--> `BaseAgent`  [EXTRACTED]
  src/agents/ManagerAgent.ts → src/agents/BaseAgent.ts
- `TeamLeadAgent` --inherits--> `BaseAgent`  [EXTRACTED]
  src/agents/TeamLeadAgent.ts → src/agents/BaseAgent.ts
- `WorkerAgent` --inherits--> `BaseAgent`  [EXTRACTED]
  src/agents/WorkerAgent.ts → src/agents/BaseAgent.ts
- `OrgChart` --references--> `BaseAgent`  [EXTRACTED]
  src/core/OrgChart.ts → src/agents/BaseAgent.ts

## Import Cycles
- None detected.

## Communities (19 total, 1 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.06
Nodes (26): BaseAgent, ModelPersistence, PersistedAgentModel, AgentModelConfig, getAvailableModels(), getDefaultModelForRole(), getModelConfig(), MODEL_CATALOG (+18 more)

### Community 1 - "Community 1"
Cohesion: 0.07
Nodes (33): CapacityAssessmentResult, PlannedEngagementTask, TeamLeadAgent, WorkerAgent, TaskBoard, PersistedTaskState, TaskPersistence, AgentMood (+25 more)

### Community 2 - "Community 2"
Cohesion: 0.07
Nodes (22): RFC-1918, RFC-5737, ScopeValidationResult, ScopeValidator, PersistedToolState, ToolExecutionService, EngagementScope, ToolExecutionRecord (+14 more)

### Community 3 - "Community 3"
Cohesion: 0.08
Nodes (16): CompanyStateService, HRPersistence, PersistedHRState, HRRecruitmentService, OrgChart, PersistedOrgState, AgentProfile, CandidateEvaluation (+8 more)

### Community 4 - "Community 4"
Cohesion: 0.08
Nodes (11): ChatManager, MeetingRoom, MemoryManager, AgentMemory, ChatMessage, CollaborationDialogueTurn, CollaborationRequest, Meeting (+3 more)

### Community 5 - "Community 5"
Cohesion: 0.09
Nodes (11): EngagementPersistence, OrgPersistence, PersistenceConfig, ToolExecutionPersistence, DEFAULT_COMPANY_POLICY, DEFAULT_DEPARTMENTS, DEFAULT_OFFICE_AGENTS, createServer() (+3 more)

### Community 6 - "Community 6"
Cohesion: 0.10
Nodes (15): ManagerAgent, AvaResponseValidator, ValidationOutcome, ConversationManager, ConversationPersistence, PersistedConversationState, SecretRedactor, AvaAssistantResponse (+7 more)

### Community 7 - "Community 7"
Cohesion: 0.10
Nodes (6): DayPhase, ScheduleState, TimeMode, WorkdayPhase, WorkStatus, WorkdayScheduler

### Community 8 - "Community 8"
Cohesion: 0.12
Nodes (11): PersistedEngagementState, EngagementService, FindingPersistence, PersistedFindingState, FindingsService, EngagementDeliverableRef, EngagementWorkType, FindingReviewStatus (+3 more)

### Community 9 - "Community 9"
Cohesion: 0.15
Nodes (3): OfficeEngine, OfficeEvent, OfficeWebSocketManager

### Community 10 - "Community 10"
Cohesion: 0.11
Nodes (17): author, description, keywords, license, main, name, version, ts-node (+9 more)

### Community 11 - "Community 11"
Cohesion: 0.13
Nodes (14): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, lib, module, moduleResolution, outDir, resolveJsonModule (+6 more)

### Community 12 - "Community 12"
Cohesion: 0.32
Nodes (4): dotenv, setupCommands(), InteractiveCLI, main()

### Community 13 - "Community 13"
Cohesion: 0.20
Nodes (10): dependencies, chalk, cli-table3, commander, cors, dotenv, express, inquirer (+2 more)

### Community 14 - "Community 14"
Cohesion: 0.20
Nodes (10): devDependencies, ts-node, tsx, @types/cors, @types/express, @types/inquirer, @types/node, @types/uuid (+2 more)

### Community 15 - "Community 15"
Cohesion: 0.31
Nodes (7): chalk, cli-table3, commander, inquirer, BANNER, formatBadge(), formatStatus()

### Community 16 - "Community 16"
Cohesion: 0.25
Nodes (8): scripts, build, cli, org, server, standup, start, test

### Community 17 - "Community 17"
Cohesion: 0.33
Nodes (3): cors, express, ws

## Knowledge Gaps
- **13 isolated node(s):** `ts-node`, `tsx`, `@types/cors`, `@types/express`, `@types/inquirer` (+8 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 114 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `OfficeEngine` connect `Community 9` to `Community 1`, `Community 2`, `Community 3`, `Community 4`, `Community 5`, `Community 6`, `Community 7`, `Community 8`, `Community 12`, `Community 15`, `Community 17`?**
  _High betweenness centrality (0.112) - this node is a cross-community bridge._
- **What connects `ts-node`, `tsx`, `@types/cors` to the rest of the system?**
  _13 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.058002735978112174 - nodes in this community are weakly interconnected._
- **Why does `OrgChart` connect `Community 3` to `Community 0`, `Community 1`, `Community 2`, `Community 4`, `Community 5`, `Community 7`, `Community 8`, `Community 9`?**
  _High betweenness centrality (0.104) - this node is a cross-community bridge._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.06859806859806859 - nodes in this community are weakly interconnected._
- **Why does `WorkdayScheduler` connect `Community 7` to `Community 1`, `Community 3`, `Community 4`, `Community 9`?**
  _High betweenness centrality (0.074) - this node is a cross-community bridge._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.07219548315438726 - nodes in this community are weakly interconnected._