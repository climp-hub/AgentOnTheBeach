# Self-Improvement and Evaluation Engine

**Status:** Architecture proposal. Status legend as in [SELF_EVOLVING_AI_ORGANIZATION](SELF_EVOLVING_AI_ORGANIZATION.md).

## 1. Existing measurement sources

| Source | Data available today | Status |
|---|---|---|
| `TaskBoard` (`tasks.json`, 178 tasks in live data) | Status history, priority, department, assignee, subtasks, reviews, evidence, timestamps | ✅ raw data; no metric aggregation |
| `ToolExecutionService` (`tool_executions.json`, 35) | Tool, employee, success, duration, engagement or task | ✅ |
| `ModelRoutingService` | Budget reservations, usage ledger, spend per model | ✅ (internal accounting; a subscription `total_cost_usd` is an estimate, not a charge) |
| `ProviderFactory` telemetry | Requests, latency, errors, fallbacks per model | ✅ in-memory only (lost on restart) |
| `LearningEvaluationEngine` | Baseline plus proposal evaluation | ✅ for learning proposals only |
| `CompanyStateService` | Live vitals (energy, stress), workload, blockers | ✅ simulation metrics |
| `SelfUpdateGovernor` audit (`learning_history.json`, 80) | Promotions and rollbacks | ✅ |

**Gap:** there's no persisted metrics store, no experiment registry, no before/after comparison outside learning proposals, and fallbacks that hide failures (for example the OpenCode silent fallback, audit BUG-013) corrupt quality metrics.

## 2. Metrics (definitions)

| Metric | Definition | Source |
|---|---|---|
| Task success rate | Tasks `completed` and accepted at final review ÷ tasks closed, per window, department, model and skill version | TaskBoard |
| Failure rate | `rejected` + `failed` + cancelled-after-start ÷ closed | TaskBoard |
| Time to completion | Median and p90 of assigned → completed | TaskBoard timestamps |
| Cost per task | Settled reservations attributed to the task | ModelRoutingService ledger |
| Model utilization | Requests, tokens and cost by model; fallback rate | ProviderFactory + ledger (persist) |
| Regression frequency | Post-change metric drops beyond threshold; reverted changes | Experiment registry, git |
| Skill effectiveness | Success-rate delta for tasks using skill version X vs matched tasks without it | TaskBoard + skill usage events |
| Human intervention frequency | Escalations, approvals, overrides and corrections per 100 tasks | Governance audit |
| Memory quality | Retrieved-verified precision (sampled), contradictions | ORGANIZATIONAL_MEMORY §9 |

**Integrity rules:**
- Fallback responses are tagged and excluded from "real" model quality metrics.
- Test and simulation data are tagged `synthetic` and excluded from production metrics. (Live data today contains many test-generated engagements and departments. A cleanup decision is needed.)

## 3. Architecture

```mermaid
flowchart LR
  EV[Domain events: task, tool, model, review, approval] --> COL[Metrics collector]
  COL --> MS[(Metrics store: daily aggregates + raw event refs)]
  MS --> DET[Detectors: bottlenecks, recurring failures, skill gaps, model drift]
  DET --> HYP[Improvement hypothesis]
  HYP --> EXR[(Experiment registry)]
  EXR --> CH[Change via governed path: skill, routing, behavior, code]
  CH --> MS
  EXR --> CMP[Before/after comparison] --> DEC{Meets acceptance criteria?}
  DEC -- yes --> KEEP[Keep + record in strategic/engineering memory]
  DEC -- no --> RB[Rollback through owning subsystem]
```

- **Metrics collector 🔵:** subscribes to the existing `OfficeEngine` event bus. No new event source is needed.
- **Metrics store 🔵:** daily aggregate documents, using the same persistence approach as memory (atomic JSON first; embedded database later per decision D-3).
- **Experiment registry 🔵:** each experiment is `{ id, hypothesis, changeRef (proposalId | gateId | routingPolicyVersion), primaryMetric, guardrailMetrics[], baselineWindow, treatmentWindow, minSamples, decisionRule, decision, decidedBy }`.

## 4. Experiment protocol
1. **Hypothesis** with a primary metric and guardrails. For example: "Routing QA tasks to model B improves success rate ≥ 5 % without raising cost per task > 10 %."
2. **Baseline window** with minimum samples, or **A/B assignment** when traffic allows: deterministic assignment by task ID, with a holdout group.
3. **Change** applied through its owning governed path. The evaluation engine never applies changes directly.
4. **Treatment window**, then comparison, using a simple, explainable statistic (difference of proportions with a confidence interval). If samples are insufficient, the result is "inconclusive" and the change is not kept by default for Tier 3+.
5. **Decision** recorded with evidence. Rollback goes through the owning subsystem (skill version pin, routing policy version, git revert).

## 5. Self-development detectors 🔵
| Detector | Signal | Output |
|---|---|---|
| Bottleneck | Queue age per department, blocked-dependency chains | Workforce or planning proposal |
| Recurring failure | Clusters of failure reasons (tool error type, review rejection reasons) | Gap record → Learning engine, or bug → Engineering pipeline |
| Missing skill | Routing "no capable agent", reroutes | Gap record |
| Model performance | Success and cost per model per task type; fallback spikes | Routing experiment proposal |
| Allocation | Utilization imbalance between agents and departments | Delegation tuning proposal |

## 6. Failure handling
- **Metric pipeline failure:** experiments pause. A decision is never made on partial data.
- **Data contamination** (synthetic mixed in): affected windows are invalidated and recomputed.
- **Guardrail breach during treatment:** stop early, auto-rollback for reversible Tier 1–2 changes, and alert a human for others.

## 7. Evaluation of the evaluator
- Periodic human audit of a sample of decisions.
- Track "kept changes later reverted".
- Compare detector findings against human-reported problems.

## 8. Risks
Small samples in a small organization (prefer longer windows; accept "inconclusive"). Goodhart effects (guardrails plus human sampling). Simulation metrics (energy and stress) mistaken for productivity (excluded from improvement decisions unless explicitly chosen).
