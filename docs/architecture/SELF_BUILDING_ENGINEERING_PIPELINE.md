# Self-Building Engineering Pipeline

**Status:** Architecture proposal. Status legend as in [SELF_EVOLVING_AI_ORGANIZATION](SELF_EVOLVING_AI_ORGANIZATION.md).

## 1. Existing foundations

| Component | Capability | Status |
|---|---|---|
| `EngineeringReviewService` ("Ponytail Engineering Gate", 1,085 LOC) | Gate lifecycle: planning → implementing → submitted → tests_executed → engineering review → independent QA → (Boss approval) → accepted. `needs_changes` rounds. Tests run **only** through `SecureExecutionRuntime`. Static analysis of added lines (host-process execution outside the runtime, changes to `data/` / `workspace/` / `.git`, sensitive-area labels). Reviewer ≠ author and ≠ developer. Audit-trail verification. **Never merges, deploys or writes to the repository.** | 🟡 complete design, **not wired** into `OfficeEngine` or `server.ts`, **no tests** |
| `ImprovementWorkspaceManager` | Staging workspace per proposal; isolated verification through the sandbox; reviewer assessment; cleanup | ✅ (learning stack) |
| `SecureExecutionRuntime` | Docker sandbox: no network by default, non-root, capabilities dropped, read-only rootfs, resource limits, workspace mount validation | ✅ (policy inputs must be enforced server-side, audit BUG-007; mount containment to be re-reviewed) |
| `TaskBoard` + `EvidenceValidator` | Evidence-linked completion; author ≠ reviewer invariant for QA | ✅ |
| `GitTool` | Read-only git status and log; branch creation is simulated | ✅ (intentionally limited) |
| `CodeAuditTool` | Pattern-based code audit | 🟡 its path confinement is an open finding; fix before pipeline use |

## 2. Pipeline

```mermaid
flowchart LR
  R[Research] --> A[Architecture / ADR] --> P[Plan + acceptance criteria]
  P --> I[Implement in isolated worktree]
  I --> T[Build + tests in sandbox]
  T --> S[Static analysis + dependency scan + security review]
  S --> IR[Independent review agent ≠ author]
  IR --> H{Human approval}
  H -- approve --> INT[Human-performed integration: merge/cherry-pick]
  H -- changes --> I
  INT --> MON[Post-integration monitoring]
  MON -- regression --> RB[Revert commit]
```

| Stage | Actor | Artifact (stored as gate evidence) | Mechanism |
|---|---|---|---|
| Research | Research agents | Notes with sources (external trust) | Knowledge acquisition |
| Architecture | Architect agent | ADR draft → engineering memory (candidate) | Template |
| Plan | Developer agent | Plan with files, tests and acceptance criteria | `submitPlan` |
| Implement | Developer agent | **Patch** produced in an isolated git worktree | 🔵 Worktree manager (§3) |
| Test | Sandbox | `tsc`, unit suites (hermetic subset), logs, exit codes | `runTests` through `SecureExecutionRuntime`, `--network=none` |
| Static analysis | Deterministic | `analyze()` findings, lint, secret scan, dependency diff and `npm audit` results (no installs inside the sandbox without approval) | `analyze` + extensions |
| Security review | Security reviewer agent | Findings against a checklist (auth, injection, traversal, sandbox bypass, secrets) | `runPonytailReview` + checklist |
| Independent review | QA agent (≠ author, ≠ developer) | Review verdict | `submitQaReview` |
| Approval | **Human principal** | Approval record bound to identity | `bossDecision` (rebind to identities) |
| Integration | **Human** (or a human-triggered, scripted merge outside agent control) | Commit on a feature branch, then the normal review/merge process | Outside agent permissions |
| Monitoring | Evaluation engine | Post-merge metrics and test trend | SELF_IMPROVEMENT_AND_EVALUATION |

## 3. Workspace and branch isolation 🔵
- **Worktree manager** (new, small, server-side; runs git only on the trusted side):
  - Creates `workspace/eng/<gateId>/` as a `git worktree` on branch `agent/<gateId>`, based on a pinned commit.
  - Agents edit files **only** inside that worktree, through `file_system` confined to it (requires the BUG-005 fix).
  - The diff is computed by the trusted service, not reported by the agent.
- The sandbox mounts the worktree read-write for builds and tests, and never mounts the main working tree, `.git` internals, `data/` or credentials.
- Agents have **no** git write permission on shared refs: no push, merge, reset or branch deletion. The gate exports a patch file and a branch for humans.
- Dependencies: a change to `package.json` or the lockfile is flagged critical and requires explicit human approval. Installs happen only in a dedicated sandbox step, with network enabled for the registry only, after approval.

## 4. Separation of operations

| Operation | Allowed actor | Forbidden for |
|---|---|---|
| Propose change | Any agent, Ava, evaluation engine | — |
| Develop change | Assigned developer agent (worktree only) | Reviewers, approvers |
| Test change | Sandbox (triggered by the gate) | Direct host execution |
| Approve change | Human principal | All AI agents, including Ava |
| Integrate change | Human (or a human-triggered script) | All AI agents |
| Deploy | Out of scope; human-operated | All AI agents |

## 5. Failure handling and rollback
- **Test failures:** the gate returns to `needs_changes` with logs. Rounds are bounded (for example 3), after which it escalates to a human.
- **Sandbox unavailable** (Docker down): the gate blocks. There is **no** host-execution fallback.
- **Flaky tests:** quarantined by a human decision, recorded in engineering memory, never auto-skipped.
- **Rollback:** integration produces normal commits, so rollback is `git revert` by a human. The gate keeps the patch and evidence for audit.
- **Abandoned gates:** worktrees are garbage-collected after N days; the evidence is kept.

## 6. Evaluation criteria
- First-pass gate acceptance rate.
- Rounds per gate.
- Post-merge regression rate within 14 days.
- Security findings per KLOC that reviewers caught vs those found later.
- Human review minutes per gate.
- Share of agent-authored changes later reverted.

## 7. Prerequisites (roadmap Phase 0 and Phase 4)
1. Batch A complete (BUG-004 shell injection, BUG-005 path confinement) and independently reviewed.
2. BUG-007 (sandbox policy server-enforced), plus the `CodeAuditTool` confinement finding.
3. Hermetic test runner (BUG-015/016), so gate test results are reproducible.
4. Identity-bound approvals (GOVERNANCE §3).
5. Wire and test `EngineeringReviewService` with its own suite before connecting agents to it.

## 8. Risks and trade-offs
| Risk | Mitigation |
|---|---|
| Agent-written code introduces subtle vulnerabilities | Static analysis, security reviewer agent, **human approval**, small diffs (enforce a maximum diff size per gate) |
| Review-agent collusion or shared blind spots (same model family) | Reviewer uses a different model or provider where available; human sampling |
| Sandbox escape attempts in generated tests | Hardened runtime, no network, no secrets mounted, resource limits; treat test code as untrusted |
| Cost blow-up from retries | Round and budget limits per gate through `ModelRoutingService` reservations |
| Pipeline used to change governance code | Paths for governance, auth and the sandbox are labelled sensitive (already in `analyze`). Changes to them need two human approvals. |
