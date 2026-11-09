# Implementation Roadmap — Self-Evolving AI Organization

**Status:** Proposal. Nothing here is approved for implementation. Each phase requires owner approval and independent review before it starts.

## 1. Verdict, conditions and first milestone

**ARCHITECTURE READY WITH CONDITIONS.**

Conditions before any phase beyond Phase 0 starts:
1. **Batch A complete:** BUG-004 and BUG-005 fixed with regression tests; BUG-001–003 independently reviewed (Antigravity).
2. **Security baseline:** Batch B items that governance depends on: BUG-006 (engagement authorization), BUG-007 (sandbox policy), BUG-008 (SSRF flag), BUG-009 (permission mass-assignment), BUG-011 (credential key), BUG-012 (atomic persistence), plus the `CodeAuditTool` confinement finding.
3. **Hermetic, complete test runs** (BUG-015/016) so that every later phase's acceptance evidence is reproducible.
4. **Identity-bound approvals:** the governor and executive actions stop accepting client-supplied approver IDs.

**Recommended first milestone, "M0: Trustworthy foundation":** Phase 0 deliverables 0.1–0.6. It unblocks every other phase, carries the highest risk reduction, and needs no new runtime dependency.

## 2. Phase overview

```mermaid
flowchart LR
  P0[Phase 0 Foundation & Security] --> P1[Phase 1 Organizational Memory]
  P0 --> P6[Phase 6 Dynamic Campus]
  P1 --> P2[Phase 2 Learning & Skills]
  P1 --> P3[Phase 3 Autonomous Planning]
  P2 --> P4[Phase 4 Self-Building Engineering]
  P3 --> P4
  P1 --> P5[Phase 5 Evaluation & Self-Improvement]
  P3 --> P5
  P4 --> P7[Phase 7 Mature Autonomous Organization]
  P5 --> P7
  P6 --> P7
```

Phase 5's *metrics store* can start alongside Phase 1, because every later phase needs before/after evidence. Phase 6 (Assignment 06) depends only on Phase 0 and can proceed independently once approved.

## 3. Phases

### Phase 0 — Foundation and Security
| Item | Detail |
|---|---|
| Prerequisites | None (current state) |
| Dependencies | Audit register, Batch A changesets |
| Deliverables | 0.1 Batch A completion and review · 0.2 Batch B governance-relevant fixes (BUG-006/007/008/009/011/012) · 0.3 Hermetic test runner with all-suite summary; split `test:unit` / `test:live` · 0.4 Identity-bound approval records and a unified append-only audit stream · 0.5 Ava governed actions become approval requests · 0.6 Graceful shutdown and atomic persistence helper · 0.7 Decision on the 14 unstaffed test-artifact departments and test-generated data |
| Acceptance | Every register item in scope "Fixed — verified by test"; zero routes reachable without auth (route-table test); no client-supplied approver accepted (negative tests); `npm test` reports every suite; independent review passed |
| Testing | Regression test per bug; route-table authorization test; corruption and recovery tests |
| Security risks | Regressions in BUG-001 behavior (the UI token flow); test changes that weaken assertions (forbidden) |
| Complexity | Medium–High (many small, independent changes) |

### Phase 1 — Organizational Memory
| Item | Detail |
|---|---|
| Prerequisites | Phase 0 (atomic persistence, identity) |
| Deliverables | `MemoryService` facade over `ThreeLayerMemoryManager`; `MemoryRecord` schema with provenance, status, version and access; JSONL event log; `MemoryManager` migration adapter; strategic and engineering kinds; verified-only retrieval; retention for external content; decision D-3 on embedded storage |
| Acceptance | Existing chat and meeting features unchanged (existing suites green); legacy records imported as `candidate`; unverified records never injected as facts (test); corruption → rebuild from log (test); external raw content capped |
| Testing | Unit tests per memory kind; migration dry run on a copy of live data; prompt-assembly tests for trust labelling |
| Security risks | Memory poisoning; leaking restricted records across departments |
| Complexity | Medium |

### Phase 2 — Learning and Skill Development
| Item | Detail |
|---|---|
| Prerequisites | Phases 0 and 1 |
| Deliverables | Revised tier policy (no auto-promotion of external Tier 1); gap records; skill manifest with permission-subset rule; untrusted-instruction lint; load and validate the local `skills/` packs; staged rollout and automatic disable on regression |
| Acceptance | A gap-to-published-skill flow demonstrated end to end in the test environment with human approval; a skill can't exceed its role's permissions (test); external-sourced knowledge requires a human (test); rollback restores the prior version (test) |
| Testing | Scenario suites in the sandbox; evaluation with holdout tasks |
| Security risks | Prompt injection through researched content; permission creep through skills |
| Complexity | Medium–High |

### Phase 3 — Autonomous Planning
| Item | Detail |
|---|---|
| Prerequisites | Phases 0 and 1 (plans and outcomes stored) |
| Deliverables | Goal → DAG decomposition with plan versions; capability and capacity matching; bounded replanning loop with failure classification; escalation queue in the Boss UI; strategic memory of decisions |
| Acceptance | A rejected or failed task is replanned up to N times, then escalated (test); no change to scheduler and workplace state ownership; existing pipeline suites green |
| Testing | Deterministic planner tests with the mock provider; fault-injection tests |
| Security risks | Ava escalating her own privileges through plans (blocked by Phase 0 governance) |
| Complexity | Medium |

### Phase 4 — Self-Building Engineering
| Item | Detail |
|---|---|
| Prerequisites | Phases 0, 2 and 3; BUG-005 confinement; sandbox policy server-enforced |
| Deliverables | Wire and test `EngineeringReviewService`; worktree manager (git on the trusted side); diff-size limits; dependency-change gate; security-review checklist; human approval and integration handoff (patch plus branch) |
| Acceptance | An agent-authored change travels plan → worktree → sandbox tests → analysis → independent review → human approval, producing a patch a human can apply; agents can't write outside their worktree or touch shared git refs (tests); sandbox unavailable means blocked, not host fallback (test) |
| Testing | Gate lifecycle suite; adversarial tests (sandbox breakout attempts are contained, protected paths are flagged) |
| Security risks | Generated code vulnerabilities; reviewer blind spots; governance-code modification (two approvals) |
| Complexity | High |

### Phase 5 — Evaluation and Self-Improvement
| Item | Detail |
|---|---|
| Prerequisites | Phase 0. Metrics store can start alongside Phase 1; experiments need Phases 2–3. |
| Deliverables | Metrics collector on the event bus; persisted aggregates; synthetic-data tagging; experiment registry; detectors; before/after comparison with guardrails |
| Acceptance | Metrics reproducible from raw events; an experiment with an inconclusive sample is not kept; a guardrail breach triggers rollback for reversible tiers (tests) |
| Testing | Seeded event streams with known outcomes |
| Security risks | Metric manipulation by agents (metrics are computed by `system` principals only) |
| Complexity | Medium |

### Phase 6 — Dynamic Organizational Campus (Assignment 06)
| Item | Detail |
|---|---|
| Prerequisites | Phase 0; Assignment 06 Phase A approval and its decisions |
| Deliverables | As in `docs/dynamic-island/ARCHITECTURE_AUDIT.md` §6 (Phases B–F) |
| Acceptance | Verified at 10/20/35/50/75/100 employees: no overlaps, walkability, connectivity, Boss collision, District A preserved, frame-time budget |
| Testing | Sandbox tests running production `voxel-characters.js`; visual QA output to `docs/dynamic-island/qa/` |
| Security risks | Low (new read-only route; writes go through the existing hire flow) |
| Complexity | Medium–High (monolithic frontend) |

### Phase 7 — Mature Autonomous Organization 🟣
| Item | Detail |
|---|---|
| Prerequisites | Phases 1–6 stable for a sustained period with metrics |
| Deliverables | Integrated loops (gap → skill or tool → evaluated improvement); graduated autonomy for categories with a proven track record (still human approval for Tier 3+ and integration); multi-human roles |
| Acceptance | Measured improvement in task success and cost over quarters, with human intervention per 100 tasks trending down **without** rising regression rates |
| Complexity | High; research-heavy |

## 4. Migration strategy
- Each phase adds facades over existing classes: memory over `ThreeLayerMemoryManager`, governance over `SelfUpdateGovernor`, the engineering gate over `EngineeringReviewService`.
- Data migrations run on copies first, keep the originals, and are reversible (the JSONL log is the source of truth).
- Feature flags per loop: learning sweep, autonomous proposals, engineering gate, campus expansion. A kill switch disables all autonomous proposals.

## 5. Decisions requested from the owner
| ID | Decision |
|---|---|
| D-1 | Approve the Phase 0 scope as the first milestone (M0) |
| D-2 | Approve the revised tier policy: human approval for external Tier 1, first-publication Tier 2 and all Tier 3 |
| D-3 | Storage: keep JSON + JSONL through Phase 1, then evaluate the built-in `node:sqlite` vs an approved dependency |
| D-4 | Treat Ava's governed actions as approval requests (changes current Ava behavior) |
| D-5 | Clean up or tag the test-generated data in live `data/` (departments, engagements) |
| D-6 | Resolve duplicate architecture: memory stores (merge), provider adapter stacks (pick one), TypeScript physics modules (reference only, or build the browser bundle from them) |

## 6. Top risks across the roadmap
1. Autonomy built before the security baseline (mitigated by condition 1–4 gating).
2. Human approval bottleneck (tiering, batching, graduated autonomy only with evidence).
3. Knowledge poisoning and untrusted-instruction propagation (provenance, verified-only authority, lint).
4. Non-reproducible evidence (hermetic tests, metrics from raw events).
5. Scope creep across concurrent tracks: security remediation, Assignment 06 and this initiative stay separate approvals.
