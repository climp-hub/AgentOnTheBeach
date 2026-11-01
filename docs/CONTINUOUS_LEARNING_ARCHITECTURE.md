# Continuous Learning and Governed Self-Improvement Engine Architecture (Phase R)

**Document**: Architectural Specification & Implementation Proposal  
**Version**: 1.0.0  
**Status**: Proposal & Design  
**Date**: November 2026  
**Target Systems**: Agent Office on the Beach Autonomous Platform  

---

## 1. Executive Summary & Vision

Agent Office on the Beach operates with real-time cybersecurity analysis, workforce state machines, independent QA, and ephemeral Docker sandbox execution. However, operational intelligence must not remain static after deployment.

**Phase R** introduces the **Continuous Learning and Governed Self-Improvement Engine**, enabling the office to:
1. **Observe**: Ingest authoritative external knowledge (framework releases, CVEs, documentation, model advances) through a controlled, rate-limited, and prompt-injection-shielded pipeline.
2. **Remember**: Structure organizational memory into three distinct tiers: **Episodic** (experiences, tool outcomes, reviewer findings), **Semantic** (verified concepts, docs, security intelligence), and **Procedural** (skills, troubleshooting playbooks, validated workflows).
3. **Analyze**: Identify systemic failure patterns, tool bottlenecks, and capability gaps without overgeneralizing from isolated results.
4. **Propose**: Generate structured improvement proposals across four distinct risk tiers.
5. **Evaluate**: Quantitatively validate proposed changes against versioned benchmarks, ensuring zero regressions on accuracy, security compliance, or system stability.
6. **Govern**: Enforce a strict authorization boundary where Tier 1 (Knowledge) and Tier 2 (Skills) update safely in-place, while Tier 3 (Behavioral) and Tier 4 (System/Code) require rigorous staged evaluation, independent reviewer review, and **mandatory Human Boss authorization**.
7. **Isolate**: Conduct code-level development and testing within isolated ephemeral workspaces before human signoff.

---

## 2. Architectural Blueprint & Subsystem Decomposition

```
                                  ┌──────────────────────────────────────────────┐
                                  │      Continuous External Information         │
                                  │   (Docs, Releases, CVEs, Tech Advisories)   │
                                  └──────────────────────┬───────────────────────┘
                                                         │
                                                         ▼
                                       ┌──────────────────────────────────┐
                                       │   KnowledgeAcquisitionService    │
                                       │  - Source Registry & Provenance  │
                                       │  - SHA-256 Change Detection      │
                                       │  - Rate Limiting & Access Policy │
                                       │  - Prompt Injection Defense      │
                                       └─────────────────┬────────────────┘
                                                         │ Ingests Verified Knowledge
                                                         ▼
┌────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                    Three-Layer Memory Architecture                                     │
├───────────────────────────────┬────────────────────────────────────────┬───────────────────────────────┤
│       Episodic Memory         │            Semantic Memory             │       Procedural Memory       │
│  - Task Outcomes (Pass/Fail)  │  - Verified Tech Documentation         │  - Native Skills (SKILL.md)   │
│  - Tool Calls & Latency       │  - Architecture Concepts & Specs       │  - Troubleshooting Playbooks  │
│  - Reviewer Rejection Reasons │  - Security Advisories (CVEs)          │  - Testing & Benchmark Suites │
│  - User Corrections           │  - Stale Knowledge Eviction (TTL)      │  - Reusable Tool Workflows    │
└───────────────┬───────────────┴───────────────────┬────────────────────┴───────────────┬───────────────┘
                │                                   │                                    │
                │ Query History                     │ Domain Knowledge                   │ Current Skills
                ▼                                   ▼                                    ▼
┌────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                       ExperienceLearningEngine                                         │
│  - Failure Pattern & Error Clustering         - Tool Bottleneck & Latency Analysis                     │
│  - Capability Gap Identification              - Statistical Significance Thresholds (Anti-Overfitting) │
└───────────────────────────────────────────────────┬────────────────────────────────────────────────────┘
                                                    │
                                                    ▼
┌────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                 SelfImprovementProposer (Ava Stone)                                    │
│  - Problem Statement & Root Cause Evidence    - Quantifiable Evaluation Criteria                       │
│  - Risk Tier Classification (Tier 1 to 4)     - Concrete Rollback Strategy                             │
└───────────────────────────────────────────────────┬────────────────────────────────────────────────────┘
                                                    │
                                                    ▼
┌────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                      LearningEvaluationEngine                                          │
│  - Multi-Dimensional Benchmark Suite          - Baseline Comparison vs Known-Good State                │
│  - Regression Detection & Quality Scoring     - Hard Security Boundary Verification                    │
└───────────────────────────────────────────────────┬────────────────────────────────────────────────────┘
                                                    │
                                                    ▼
┌────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                        SelfUpdateGovernor                                              │
│  ┌───────────────────────┬───────────────────────┬───────────────────────┬──────────────────────────┐  │
│  │ Tier 1: Knowledge     │ Tier 2: Skills        │ Tier 3: Behavioral    │ Tier 4: System / Code    │  │
│  │ Auto-promoted once    │ Staged validation,    │ Prompt/routing update │ Isolated workspace diff, │  │
│  │ validated in Semantic │ Lead/Ava publication  │ Ava signoff +         │ Independent review +     │  │
│  │ memory. Zero restart. │ policy signoff.       │ regression gate.      │ HUMAN BOSS AUTHORIZATION │  │
│  └───────────────────────┴───────────────────────┴───────────────────────┴──────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Component Specifications

### 3.1 Knowledge Acquisition Subsystem (`src/learning/KnowledgeAcquisitionService.ts`)
- **Source Registry**: Configurable, persistent directory of authoritative sources (`data/knowledge_sources.json`).
  - Fields: `id`, `name`, `type` (`tech_docs`, `github_releases`, `framework_updates`, `security_advisories`, `vulnerability_dbs`, `model_updates`, `user_documents`), `url`, `pollIntervalMinutes`, `lastPolledAt`, `lastContentHash`, `license`, `trusted`, `rateLimitPerMinute`.
- **Change Detection**: SHA-256 hash comparison ensures identical content is not reprocessed or stored redundantly.
- **Prompt Injection Defense & Poisoning Shield**:
  - External documentation cannot be trusted implicitly.
  - Sanitization pipeline strips dangerous directives (`SYSTEM:`, `<|im_start|>`, prompt override headers, invisible characters, markdown script payloads).
  - Flags any document attempting to command agent behavior or modify permissions.
- **Passive Data Invariant**: External content is ingested **strictly as passive knowledge data** and can never directly trigger shell executions or escalate agent privileges.

### 3.2 Three-Layer Memory Subsystem (`src/learning/ThreeLayerMemoryManager.ts`)
Extends and coordinates existing memory mechanisms ([`src/core/MemoryManager.ts`](file:///workspaces/AgentOnTheBeach/src/core/MemoryManager.ts)):
1. **Episodic Memory**: Captures runtime execution records:
   - Tasks completed, blocked, or failed.
   - Tool execution outcomes (exit codes, errors, execution durations).
   - Reviewer findings (Marcus rejections, missing criteria).
   - User corrections and explicit directives from chat sessions.
2. **Semantic Memory**: Captures verified knowledge:
   - Architecture patterns, CVE definitions, technology updates.
   - Includes confidence score (0.0 to 1.0), provenance URL, verification status (`unverified`, `verified`, `deprecated`), and expiration policy (`expiresAt`).
3. **Procedural Memory**: Captures reusable operational capabilities:
   - Skill specifications (`SkillDefinition`), troubleshooting recipes, testing workflows.
   - Synchronized with [`SkillRegistry`](file:///workspaces/AgentOnTheBeach/src/skills/SkillRegistry.ts).
4. **Lifecycle Maintenance**:
   - Deduplication: Semantic content hashing prevents log bloat.
   - Stale Knowledge Detection: Prunes or flags deprecated records past review window.
   - Consolidation: Generalizes repeated episodic failures into semantic lessons.

### 3.3 Experience-Based Learning Engine (`src/learning/ExperienceLearningEngine.ts`)
- **Telemetry Ingestion**: Scans actual task records in [`TaskBoard`](file:///workspaces/AgentOnTheBeach/src/core/TaskBoard.ts), tool telemetry in [`ToolExecutionService`](file:///workspaces/AgentOnTheBeach/src/core/ToolExecutionService.ts), and review history.
- **Pattern Mining**:
  - Tool Failure Rate: Detects tools that consistently fail on specific parameter shapes.
  - Reviewer Rejection Clustering: Detects repeated security oversights (e.g., missing input sanitization or unverified evidence).
  - Missing Capability Detection: Identifies recurring user requests or task goals that do not match existing skills.
- **Statistical Significance (Anti-Overfitting)**:
  - Requires a minimum threshold of observations (default: 2+ occurrences) before formulating a learning hypothesis. A single failure or success is never treated as universal truth.

### 3.4 Self-Improvement Proposer (`src/learning/SelfImprovementProposer.ts`)
Operates under the direct coordination of Executive Manager Ava Stone (`mgr-ava`):
- Produces structured, auditable `ImprovementProposal` records:
  - `id`: Unique identifier (`prop-<timestamp>-<hash>`).
  - `tier`: Risk tier (`TIER_1_KNOWLEDGE`, `TIER_2_SKILL`, `TIER_3_BEHAVIORAL`, `TIER_4_SYSTEM`).
  - `category`: Proposal category (new skill, skill improvement, prompt tuning, task routing, code engineering).
  - `title`, `problemStatement`, `evidence` (concrete task IDs, execution logs, source URLs).
  - `expectedBenefit`: Measurable improvement thesis.
  - `affectedAgents` and `affectedWorkflows`.
  - `proposedModifications`: Concrete structured changes (diff, skill schema, or semantic record).
  - `evaluationCriteria`: Explicit automated pass/fail criteria.
  - `rollbackStrategy`: Deterministic instructions to revert the change.
  - `status`: `draft`, `evaluating`, `validated`, `approved`, `promoted`, `rejected`, `rolled_back`.

### 3.5 Repeatable Evaluation & Validation Engine (`src/learning/LearningEvaluationEngine.ts`)
- Evaluates proposed changes across 10 distinct quality dimensions:
  1. Task Completion Accuracy
  2. Output Correctness
  3. Code Quality / Syntax Validity
  4. Test Pass Rate
  5. Security Compliance (Zero boundary violations, zero unauthorized tools)
  6. Skill Selection Accuracy
  7. Tool Selection Accuracy
  8. Knowledge Freshness
  9. Execution Cost
  10. Response Latency & Regression Impact
- **Baseline Comparison**: Compares metrics against the previous known-good version.
- **Fail-Closed Principle**: Any proposal that lowers security boundaries, introduces test regressions, or fails contract validation is immediately marked `rejected`.

### 3.6 Governed Self-Update Mechanism (`src/learning/SelfUpdateGovernor.ts`)
Enforces the 4-tier risk hierarchy:
- **Tier 1 (Knowledge Updates)**: Safe semantic memory updates are validated and promoted automatically with zero application restart.
- **Tier 2 (Skill Updates)**: New or revised skills are staged, validated against `SkillRegistry.validateSkill`, and promoted under Lead/Manager Ava publication policy.
- **Tier 3 (Behavioral Updates)**: Prompt or routing revisions undergo regression testing on historical conversations before Ava executive signoff.
- **Tier 4 (System Updates)**: Source code, core dependencies, tool permissions, and security policies **strictly require explicit Human Boss authorization** via [`TrustedExecutiveAuth.issueBossGrant`](file:///workspaces/AgentOnTheBeach/src/core/TrustedExecutiveAuth.ts) and admin API authentication (`x-admin-key`).

### 3.7 Isolated Improvement Workspace (`src/learning/ImprovementWorkspaceManager.ts`)
- When a Tier 4 (code-level) improvement is evaluated:
  1. Creates an isolated workspace directory (`workspace/improvements/<proposalId>/`) outside the repository root.
  2. Generates standard unified diff / patch files.
  3. Executes `npm test` and build checks within ephemeral Docker containers via [`SecureExecutionRuntime`](file:///workspaces/AgentOnTheBeach/src/core/SecureExecutionRuntime.ts).
  4. Requires independent reviewer assessment (`rev-marcus`).
  5. Prepares a reviewable proposal package for the Human Boss (`boss-user`).
  6. Enforces automatic rollback if any post-merge regression is observed.

### 3.8 Continuous Learning Lifecycle & Observability (`src/learning/ContinuousLearningLifecycle.ts`)
- Integrates cleanly with [`OfficeEngine`](file:///workspaces/AgentOnTheBeach/src/core/OfficeEngine.ts) and [`WorkdayScheduler`](file:///workspaces/AgentOnTheBeach/src/core/WorkdayScheduler.ts).
- Background scheduled sweep (configurable, default: 30 minutes in production, tick-driven in testing).
- Persistent audit ledger: `data/learning_history.json`.
- UI telemetry: Adds a dedicated "🧠 Learning & Governance" section to `#proposals-modal` using existing design tokens and glass styling.

---

## 4. Strict Security & Non-Negotiable Invariants

1. **Self-Modification Boundary**: The system cannot grant itself new tools, disable independent QA/reviewer checks, or weaken `ScopeValidator` or `EvidenceValidator`.
2. **Immutable Audit Trail**: Learning history, proposal outcomes, and memory logs are strictly append-only.
3. **No Blind Accumulation**: Episodic memory uses deduplication, importance weighting, and bounded retention (max 1000 items) to prevent memory saturation.
4. **Design Freeze Preservation**: Zero changes to Three.js canvas, materials, lighting, cameras, or CSS tokens.
5. **Data Preservation**: Zero mutation of existing records in `data/tasks.json` or other stores during tests or operations.

---

## 5. Implementation Roadmap & Verification Strategy

1. **Step 1 — Core Learning Types & Contracts** (`src/learning/types.ts`): Define structured interfaces for sources, three memory layers, proposals, evaluations, and update tiers.
2. **Step 2 — Knowledge Acquisition Service** (`src/learning/KnowledgeAcquisitionService.ts`): Implement source registry, polling, hash deduplication, and prompt-injection sanitization.
3. **Step 3 — Three-Layer Memory Subsystem** (`src/learning/ThreeLayerMemoryManager.ts`): Implement Episodic, Semantic, and Procedural layers with deduplication, stale eviction, and consolidation.
4. **Step 4 — Experience Learning Engine** (`src/learning/ExperienceLearningEngine.ts`): Implement task/tool/review telemetry mining with statistical significance thresholds.
5. **Step 5 — Self-Improvement Proposer** (`src/learning/SelfImprovementProposer.ts`): Implement proposal generation across Tiers 1–4 with rollback strategies.
6. **Step 6 — Learning Evaluation Engine** (`src/learning/LearningEvaluationEngine.ts`): Implement 10-dimension evaluation and baseline comparison against known-good states.
7. **Step 7 — Self-Update Governor & Boss Authorization** (`src/learning/SelfUpdateGovernor.ts`): Implement risk-tiered promotion, rollback execution, and Boss grant enforcement for Tier 4.
8. **Step 8 — Isolated Improvement Workspace** (`src/learning/ImprovementWorkspaceManager.ts`): Implement workspace isolation, patch generation, and sandboxed test execution.
9. **Step 9 — Lifecycle Coordinator & Engine Integration** (`src/learning/ContinuousLearningLifecycle.ts`): Wire coordinator into `OfficeEngine`, `WorkdayScheduler`, and `server.ts`.
10. **Step 10 — UI Telemetry Integration** (`public/index.html`): Embed learning status and proposal controls into `#proposals-modal` preserving existing visual styling.
11. **Step 11 — Comprehensive Test Suite** (`tests/phaseR_continuous_learning.test.ts`): Build negative and positive tests covering all 12 validation requirements.
12. **Step 12 — Documentation & Graphify**: Author required governance and evaluation guides, update project status, and run `graphify update .`.

