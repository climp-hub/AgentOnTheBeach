# Self-Evolving AI Organization — Master Architecture

**Status:** Architecture proposal (read-only initiative, 2026-11-08). No application code was changed.
**Companion documents:** [ORGANIZATIONAL_MEMORY](ORGANIZATIONAL_MEMORY.md) · [LEARNING_AND_SKILL_ENGINE](LEARNING_AND_SKILL_ENGINE.md) · [SELF_BUILDING_ENGINEERING_PIPELINE](SELF_BUILDING_ENGINEERING_PIPELINE.md) · [SELF_IMPROVEMENT_AND_EVALUATION](SELF_IMPROVEMENT_AND_EVALUATION.md) · [GOVERNANCE_AND_TRUST_BOUNDARIES](GOVERNANCE_AND_TRUST_BOUNDARIES.md) · [DYNAMIC_ORGANIZATIONAL_CAMPUS](DYNAMIC_ORGANIZATIONAL_CAMPUS.md) · [IMPLEMENTATION_ROADMAP](IMPLEMENTATION_ROADMAP.md)
**Inputs:** the application audit (`docs/application-audit/`), the Assignment 06 Phase A audit (`docs/dynamic-island/ARCHITECTURE_AUDIT.md`), existing design docs (`docs/CONTINUOUS_LEARNING_ARCHITECTURE.md`, `SELF_IMPROVEMENT_GOVERNANCE.md`, `LEARNING_EVALUATION_FRAMEWORK.md`, `SKILL_REGISTRY_ARCHITECTURE.md`), source inspection, and Graphify impact queries.

## Status legend (used in all documents)
| Mark | Meaning |
|---|---|
| ✅ Implemented | Wired into the running server or UI, with test coverage |
| 🟡 Partial | Code exists but is unwired, test-only, or missing a stated property |
| 🔵 Proposed | Designed here; not implemented |
| 🟣 Future research | Direction only; not committed to the roadmap |

---

## 1. Thesis

The product is the **organization**: agents, memory, skills, planning, engineering and evaluation. The 3D campus is its operating environment and visual representation.

"Self-evolving" is defined operationally as three closed loops. Each loop *proposes* freely and *commits* only through governance:

```mermaid
flowchart LR
  subgraph Learn["Self-Learning loop"]
    E[Experience: tasks, reviews, feedback, failures] --> X[Extract candidate knowledge / skills]
    X --> V[Verify + evaluate] --> P[Promote versioned knowledge/skill]
    P --> U[Use in future work] --> E
  end
  subgraph Build["Self-Building loop"]
    G[Capability gap] --> D[Design + plan] --> I[Implement in isolated worktree]
    I --> T[Test + security review in sandbox] --> R[Independent review] --> A[Human approval] --> M[Integrate + monitor]
  end
  subgraph Develop["Self-Development loop"]
    O[Observe metrics] --> H[Hypothesis + acceptance criteria] --> C[Controlled change]
    C --> Q[Measure before/after] --> K{Improved?}
    K -- yes --> KEEP[Keep] --> O
    K -- no --> RB[Roll back] --> O
  end
  Learn -. gaps .-> Build
  Develop -. bottlenecks .-> Build
  Build -. new skills/tools .-> Learn
```

## 2. Where the repository is today

| Capability area | Existing components | Status |
|---|---|---|
| Organization and roles | `OrgChart`, `HRRecruitmentService`, Manager / TeamLead / Worker agents, `CompanyStateService` | ✅ |
| Delegation pipeline | `OfficeEngine.executeTaskPipeline`: Manager routes, Lead plans subtasks, Workers execute, Lead review, Manager review. `TaskBoard` DAG dependencies, evidence, `EvidenceValidator`. | ✅ single pass; no replanning or retry loop (a rejection ends the task) |
| Executive (Ava) | `ManagerAgent.interactWithBoss`, `executeManagerAction` | 🟡 LLM-selected actions are executed directly; approval for high-impact actions relies on prompt instructions, not code |
| Memory | `ThreeLayerMemoryManager` (episodic / semantic / procedural, access check, consolidation, stale sweep) **and** a separate `MemoryManager` (61 "social/vector" memories used by chat, meetings, company state) | 🟡 two parallel stores; episodic file absent in live data; no strategic or engineering memory |
| Knowledge acquisition | `KnowledgeAcquisitionService` (sources, sanitization, hashing) | 🟡 13 items occupy 8.6 MB, so raw content is stored with no retention policy |
| Learning lifecycle | `ContinuousLearningLifecycle` (scheduled sweep), `ExperienceLearningEngine`, `SelfImprovementProposer` (4 tiers), `LearningEvaluationEngine`, `SelfUpdateGovernor` (promote/rollback, audit), `ImprovementWorkspaceManager` (uses `SecureExecutionRuntime`) | 🟡 Tier 1 knowledge from external sources is **auto-promoted** after automated evaluation; approvals are identified by caller-supplied IDs, and an AI agent ID is accepted for Tiers 2 and 3 |
| Skills | `SkillRegistry` (validation, versions, pinning, enable/disable, manifests), 12 default skills | 🟡 the 7 skills in `skills/` never load (`discoverLocalSkills` is only called from unwired code); declared tool names don't all exist |
| Engineering review | `EngineeringReviewService` (1,085 LOC: plan, implementation, tests, analysis, review, QA, Boss decision) | 🟡 **not wired and untested** |
| Sandbox | `SecureExecutionRuntime` (Docker; no network by default, non-root, read-only rootfs, limits) | ✅ the boundary is correct, but its policy inputs need server-side enforcement (audit BUG-007) |
| Models and budgets | `ModelRoutingService` (catalog, assignments, budget reservations, usage ledger), `ProviderFactory` telemetry | ✅ |
| Providers and credentials | `ProviderConnectionManager`, `ProviderCapabilityRegistry`, `ProviderHealthMonitor`, `CredentialVault` / `CredentialStore` | ✅ with audit findings (BUG-011, BUG-014) |
| Environment | Three.js r128 scene in `public/index.html` + `voxel-characters.js`; `AutonomousWorkplaceManager` (server) | ✅. `src/physics` and `src/workplace` are test-only (BUG-019). |
| Security baseline | Batch A: BUG-001–003 fixed (per-process session token, Origin/Host checks, terminal hardening); **BUG-004 and BUG-005 open**; Batch B not started | 🟡 |

**Duplicate or unused architecture to resolve before building on top** (detail in the companion documents):
- Two memory systems.
- Two provider-adapter stacks (`src/integrations` vs `src/connection`).
- Physics in TypeScript vs the browser.
- An unwired engineering gate.
- Unloaded local skills.
- Server and browser recreation coordinates that disagree.

## 3. Target architecture

```mermaid
flowchart TB
  Boss([Human Boss / Owner]) -->|authenticated UI + approvals| CP
  subgraph CP["Control plane (server, trusted)"]
    GOV[Governance & Approval Service] --- AUD[(Audit Log)]
    ID[Identity & Principals]
    POL[Policy Engine: permission tiers]
  end
  subgraph EXEC["Executive Intelligence"]
    AVA[Ava – Orchestrator] --> PLAN[Planning & Delegation Engine]
  end
  subgraph ORG["Organization runtime"]
    LEADS[Department Leads] --> WORK[Specialist Agents]
    SCHED[WorkdayScheduler + AutonomousWorkplaceManager]
    TB[(TaskBoard / Evidence)]
  end
  subgraph KNOW["Knowledge"]
    MEM[(Organizational Memory: episodic, semantic, procedural, strategic, engineering)]
    SK[(Skill Registry, versioned)]
    LSE[Learning & Skill Engine]
  end
  subgraph ENG["Self-Building Engineering"]
    PIPE[Engineering Pipeline] --> WT[Isolated git worktrees]
    PIPE --> SER[SecureExecutionRuntime sandbox]
  end
  subgraph EVAL["Evaluation & Self-Improvement"]
    MET[(Metrics store)] --> EXP[Experiment registry]
  end
  subgraph RES["Resource & Workforce"]
    MR[ModelRoutingService budgets] --- HR[HR / Workforce planner]
  end
  ENV[Dynamic Campus 3D view]

  PLAN --> LEADS
  WORK -->|tool calls| TOOLS[ToolExecutionService + ToolRegistry] --> SER
  WORK --> TB
  TB --> MET
  TB --> LSE --> MEM & SK
  LSE -->|proposals| GOV
  PIPE -->|change requests| GOV
  EXP -->|change proposals| GOV
  HR -->|headcount proposals| GOV
  AVA --> MEM
  PLAN --> MR
  ORG --> ENV
  HR --> ENV
```

### 3.1 Subsystem responsibilities
| Subsystem | Responsibility | Builds on | Document |
|---|---|---|---|
| Executive Intelligence | Ava: plans, delegates, coordinates, tracks decisions, monitors performance. **Proposes; never self-approves.** | `ManagerAgent`, `CompanyStateService`, `executeManagerAction` (gated) | this document §4 |
| Planning and Delegation | Goals become task DAGs; agent selection; dependency tracking; failure handling; replanning; escalation | `TaskBoard`, `TeamLeadAgent.planSubtasks`, `ManagerAgent.routeTaskByCapabilities`, `WorkdayScheduler` | this document §5, roadmap Phase 3 |
| Organizational Memory | Five memory kinds with provenance, versioning, access control and retention | `ThreeLayerMemoryManager` (+ migrate `MemoryManager`) | ORGANIZATIONAL_MEMORY |
| Learning and Skill Engine | Gap detection, then skill proposal, validation, controlled tests, approval, versioned publication and monitoring | `ExperienceLearningEngine`, `SelfImprovementProposer`, `LearningEvaluationEngine`, `SelfUpdateGovernor`, `SkillRegistry` | LEARNING_AND_SKILL_ENGINE |
| Self-Building Engineering | Research → architecture → plan → implement → test → security review → independent review → approval → integration → monitoring | `EngineeringReviewService` (wire it), `ImprovementWorkspaceManager`, `SecureExecutionRuntime` | SELF_BUILDING_ENGINEERING_PIPELINE |
| Evaluation and Self-Improvement | Metrics, experiments with acceptance criteria, before/after comparison, rollback | `LearningEvaluationEngine`, `ModelRoutingService` ledger, `TaskBoard`, `ToolExecutionService` records | SELF_IMPROVEMENT_AND_EVALUATION |
| Governance and Trust | Identity, permission tiers, approvals, audit, separation of propose / develop / test / approve / integrate | `SelfUpdateGovernor` tiers, BUG-001 access control, `CredentialVault`, `SecureExecutionRuntime` | GOVERNANCE_AND_TRUST_BOUNDARIES |
| Resource and Workforce | Agents, models, budgets, queues, capacity; justified headcount | `HRRecruitmentService`, recruitment recommendations, `ModelRoutingService` | this document §6 |
| Dynamic Campus | Districts that follow organizational structure and capacity | Assignment 06 audit | DYNAMIC_ORGANIZATIONAL_CAMPUS |

## 4. Executive Intelligence (Ava)
- **Today ✅🟡:** Ava answers the Boss, reasons over live company state, and emits a structured `action` that `executeManagerAction` executes. The offered actions include `authorize_engagement` and `approve_recruitment`.
- **Target 🔵:** Ava's actions are split into two classes:
  1. *Operational* actions (create task, schedule meeting, delegate) execute within policy.
  2. *Governed* actions (authorize engagement, approve hiring, promote skill or behavior, request a code change) become **approval requests** routed to the Governance Service. Ava can recommend; a human principal decides.
- **Decision tracking 🔵:** every executive decision is written to strategic memory with rationale, evidence links and outcome, so outcomes can later be evaluated.

## 5. Planning and Delegation (summary; phased in roadmap Phase 3)

```mermaid
stateDiagram-v2
  [*] --> Goal
  Goal --> Decomposed: Ava/Lead decomposition (DAG)
  Decomposed --> Assigned: capability + capacity matching
  Assigned --> Executing
  Executing --> Review
  Review --> Done: accepted
  Review --> Replan: rejected / failed (attempt < N)
  Executing --> Replan: tool failure / blocked
  Replan --> Assigned
  Replan --> Escalated: attempts exhausted / needs human decision
  Escalated --> Assigned: human guidance
  Escalated --> Cancelled
  Done --> [*]
```

- **Existing:** decomposition (`planSubtasks`, `planEngagementTasks`), capability routing, DAG dependencies, blockers, reviews.
- **Proposed:**
  - A bounded replanning loop (attempt budget per task).
  - Failure classification (tool error, quality rejection, blocked dependency, budget).
  - Escalation records that appear in the Boss's approval queue.
  - Plan versions stored in episodic memory.
- The `WorkdayScheduler` and workplace state machine remain the time and activity authority. Planning only changes *what* agents work on, never *how* they move.

## 6. Resource and Workforce Management
- **Principle:** headcount is a cost, not a goal. A hiring or agent-creation proposal must cite workload evidence:
  - Queue depth per department over a window.
  - Skill gaps, meaning tasks that failed or were rerouted for lack of a capability.
  - Sustained utilization.
  The Governance Service approves it, and HR executes it.
- **Model resources:** `ModelRoutingService` stays the single authority for model choice and budget reservation. The evaluation engine supplies cost-per-task and quality-per-model evidence so routing can be tuned by experiment rather than by guesswork.
- **Compute:** sandbox jobs are queued with per-department concurrency limits. Storage quotas apply per memory kind (see ORGANIZATIONAL_MEMORY retention).

## 7. Cross-cutting principles
1. **Extend, don't replace.** Every proposed component names the existing class it extends.
2. **Propose ≠ develop ≠ test ≠ approve ≠ integrate.** These are five distinct operations with distinct actors and audit records.
3. **Untrusted by default.** LLM output, external content and agent-written code are data until verified. Nothing becomes a system instruction automatically.
4. **Evidence over assertion.** Promotions, hires and architecture changes carry measurable acceptance criteria and before/after evidence.
5. **Reversible.** Knowledge, skills and behavior are versioned with rollback. Code changes are git changes integrated by humans.
6. **SecureExecutionRuntime is the only execution boundary** for agent-initiated commands. Agents never receive raw shell, filesystem, credential or production access.

## 8. Risks and trade-offs (top level)
| Risk | Impact | Mitigation |
|---|---|---|
| Building autonomy on an unfinished security baseline | Self-building would amplify open defects (BUG-004–011) | Roadmap Phase 0 is a hard prerequisite |
| Approval fatigue: too many human approvals | Humans rubber-stamp | Tiered policy; batch low-risk items; auto-approve only reversible, internally sourced, low-tier changes with sampling audits |
| Knowledge poisoning via external sources or agent hallucination | Wrong "facts" steer future work | Provenance and verification states; verified-only authority; quarantine for external content |
| Metric gaming | Agents optimize proxies | Multiple metrics, human-review sampling, holdout evaluation |
| JSON-file persistence at scale | Corruption and data loss (BUG-012), slow queries | Atomic writes now; embedded database later (decision D-3 in the roadmap) |
| Monolithic frontend | Hard to evolve the campus safely | Additive modules; tests that run production browser code |

## 9. Verdict
**ARCHITECTURE READY WITH CONDITIONS.** See [IMPLEMENTATION_ROADMAP](IMPLEMENTATION_ROADMAP.md) §1 for the conditions and the recommended first milestone.
