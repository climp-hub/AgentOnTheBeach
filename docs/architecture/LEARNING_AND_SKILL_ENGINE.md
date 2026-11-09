# Learning and Skill Development Engine

**Status:** Architecture proposal. Status legend as in [SELF_EVOLVING_AI_ORGANIZATION](SELF_EVOLVING_AI_ORGANIZATION.md). Extends the existing designs in `docs/CONTINUOUS_LEARNING_ARCHITECTURE.md`, `docs/SELF_IMPROVEMENT_GOVERNANCE.md`, `docs/LEARNING_EVALUATION_FRAMEWORK.md` and `docs/SKILL_REGISTRY_ARCHITECTURE.md` rather than replacing them.

## 1. Current state

| Component | What it does today | Status |
|---|---|---|
| `ContinuousLearningLifecycle` | Interval scheduler; polls knowledge sources; runs the learning sweep: evaluate proposals, then **auto-promote passing Tier 1 proposals** | ✅ running in the server process |
| `KnowledgeAcquisitionService` | Registers sources, sanitizes external content, hashes, ingests | ✅ (retention gap, see ORGANIZATIONAL_MEMORY) |
| `ExperienceLearningEngine` | Finds recurring patterns over experiences, with a minimum observation threshold | ✅ |
| `SelfImprovementProposer` | Creates proposals in 4 tiers: knowledge, skill, behavioral, system | ✅ |
| `LearningEvaluationEngine` | Baseline and proposal evaluation | ✅ |
| `ImprovementWorkspaceManager` | Staging workspace; isolated verification through `SecureExecutionRuntime`; reviewer assessment | ✅ |
| `SelfUpdateGovernor` | Tier-based promotion and rollback, audit history | 🟡 approver is a caller-supplied ID; `mgr-ava` (an AI agent) is accepted for Tier 2 and Tier 3 |
| `SkillRegistry` | Validation, versions, pinning, enable/disable, per-role assignment, manifests | ✅ 12 default skills |
| Local skill packs (`skills/`, 7 folders) | Loaded by `discoverLocalSkills` | 🟡 **never called at runtime**; several declare tool names absent from `ToolRegistry` |

Phase R / R1 tests cover the lifecycle (`phaseR_continuous_learning`, `phaseR1_learning_verification`).

## 2. Target lifecycle

```mermaid
flowchart TD
  G1[1. Gap identified] --> G2[2. Research]
  G2 --> G3[3. Skill proposal]
  G3 --> G4[4. Implementation draft]
  G4 --> G5[5. Static validation]
  G5 --> G6[6. Controlled tests in sandbox]
  G6 --> G7[7. Evaluation vs baseline]
  G7 -->|tier requires| G8[8. Approval by authorized principal]
  G7 -->|fails| X[Rejected + lessons → engineering memory]
  G8 --> G9[9. Publish versioned skill, staged rollout]
  G9 --> G10[10. Monitor; auto-disable on regression]
  G10 -->|regression| RB[Rollback to pinned prior version]
```

| Step | Owner | Inputs → outputs | Existing hook |
|---|---|---|---|
| 1 Gap | Learning engine (automatic) | Failed or rerouted tasks, "no capable agent" routing results, repeated human corrections → `GapRecord` with evidence | `ExperienceLearningEngine`, `ManagerAgent.routeTaskByCapabilities` |
| 2 Research | Research department agents | Gap → research notes (episodic, `external` trust for web material) | `KnowledgeAcquisitionService`, `web_search` |
| 3 Proposal | Proposer | Notes → `SkillProposal` (manifest + rationale + acceptance criteria) | `SelfImprovementProposer.proposeSkillCreation` |
| 4 Draft | Skill author agent | Proposal → skill package (instructions, procedure, required tools, examples) | — 🔵 |
| 5 Validate | Deterministic | Schema, tool existence, permission diff, secret scan, untrusted-instruction lint | `SkillRegistry.validateSkill` (extend) |
| 6 Test | Sandbox | Scenario tasks run in `SecureExecutionRuntime` / mock providers | `ImprovementWorkspaceManager.runIsolatedVerification` |
| 7 Evaluate | Evaluator | Results vs baseline and acceptance criteria → `EvaluationReport` | `LearningEvaluationEngine` |
| 8 Approve | Governance | Tier policy (see §4) | `SelfUpdateGovernor` (rebind to identities) |
| 9 Publish | Registry | New version, pinned; rollout to one department first | `SkillRegistry.pinVersion`, `assignSkillToRole` |
| 10 Monitor | Evaluation engine | Success rate, cost and failures per skill version; automatic disable on regression thresholds | `SkillRegistry.disableSkill` |

## 3. Skill package (manifest)

```yaml
id: secops:log-triage            # department-prefixed
version: 1.2.0
owner: department:security-operations
description: ...
instructions: |                  # treated as procedure text, never as system policy
  ...
requiredTools: [file_system, code_audit]   # must exist in ToolRegistry
permissions:                     # must be ⊆ the role's existing permissions
  canExecuteTools: true
  activeTesting: false
  network: none
dependencies: [org:report-writing@^1]
acceptanceCriteria:
  - metric: task_success_rate
    comparator: ">="
    baselineDelta: +5%
provenance: { proposalId, evidenceRefs[], sourcesTrust: [internal, external] }
```

**Rules:**
- A skill can never *grant* permissions. It may only declare a subset of what its assigned role already has. Granting more is a separate governed operation (Tier 3).
- **Untrusted-instruction lint:** any text derived from `external` sources is checked for imperative or system-like directives (for example "ignore previous", "you are now", or tool-invocation syntax). Matches block publication until a human reviews them. Instructions found during research are never copied verbatim into system prompts.
- Executable code inside a skill (scripts) is **not** published through this engine. It's routed to the Self-Building Engineering Pipeline as a code change.

## 4. Tier policy (proposed revision of the existing tiers)

| Tier | Change | Today | Proposed approval |
|---|---|---|---|
| 1 Knowledge | Semantic or procedural facts | Auto-promoted after automated evaluation | **Internal provenance:** reviewer-agent verification plus sampling audit. **External provenance:** human approval. |
| 2 Skill | New or updated declarative skill | `mgr-ava` or a lead ID | Department-lead agent review **and** human approval for the first publication; minor versions within the same permissions can go to a reviewer agent plus monitoring |
| 3 Behavioral | Prompts, routing, responsibilities, permission changes | `mgr-ava` or `boss-user` string | **Human principal only** |
| 4 System | Code, configuration, dependencies | — | Engineering pipeline plus human integration (never through this engine) |

Approvals must be bound to authenticated principals (GOVERNANCE_AND_TRUST_BOUNDARIES §3). An approval is a signed or recorded action by an identity, not a string parameter.

## 5. Data flow

```mermaid
sequenceDiagram
  participant TB as TaskBoard / Tools
  participant EL as ExperienceLearningEngine
  participant SP as SelfImprovementProposer
  participant WS as ImprovementWorkspace (sandbox)
  participant EV as LearningEvaluationEngine
  participant GV as Governance (SelfUpdateGovernor)
  participant SR as SkillRegistry
  TB->>EL: episodic records (failures, corrections)
  EL->>SP: GapRecord + evidence
  SP->>WS: draft package
  WS->>EV: test results
  EV->>GV: EvaluationReport (pass/fail vs criteria)
  GV-->>GV: tier policy → approval request (human if required)
  GV->>SR: publish vX (pinned, staged rollout)
  SR-->>TB: skill available to roles
  TB->>EV: post-release metrics → keep / auto-disable
```

## 6. Failure handling
- **Test or evaluation failure:** the proposal is rejected with reasons stored in engineering memory, so the same gap isn't retried blindly. Retries are budgeted per gap.
- **Regression after publication:** the skill is auto-disabled and the previous pinned version is restored. An incident is recorded and a human is notified.
- **Approver unavailable:** the proposal waits in the queue. There is no timeout-based auto-approval.
- **Registry corruption:** recover from the versioned manifest store and the audit log.

## 7. Evaluation criteria
- Proposals per accepted skill (efficiency).
- Post-release success-rate delta per skill.
- Regression and rollback rate.
- Share of gaps closed within N days.
- Human review time per proposal.

## 8. Immediate gaps to close (feeds roadmap Phases 0–2)
1. Bind governor approvals to identities. Stop accepting AI agent IDs for Tier 2 and Tier 3 human gates.
2. Stop auto-promoting externally sourced Tier 1 knowledge.
3. Wire `discoverLocalSkills` at startup, behind validation, so the existing `skills/` packs either load or are reported as invalid. Reconcile declared tools with `ToolRegistry`.
4. Add the untrusted-instruction lint to `validateSkill`.
5. Retention for acquired external content.

## 9. Risks
- Skill proliferation (require usage evidence to keep a skill; archive unused ones).
- Evaluation sets too small to detect regressions (minimum sample sizes; holdout tasks).
- Human bottleneck at Tier 2 (batch reviews; graduate low-risk categories after a track record).
