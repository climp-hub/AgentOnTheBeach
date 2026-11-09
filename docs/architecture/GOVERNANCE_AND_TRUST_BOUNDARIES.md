# Governance and Trust Boundaries

**Status:** Architecture proposal. **Mandatory** for every other subsystem. Status legend as in [SELF_EVOLVING_AI_ORGANIZATION](SELF_EVOLVING_AI_ORGANIZATION.md).

## 1. Trust zones

```mermaid
flowchart TB
  subgraph Z0["Zone 0 — Human owner (trusted)"]
    H[Owner in authenticated UI]
  end
  subgraph Z1["Zone 1 — Control plane (trusted code)"]
    AC[HTTP/WS access control: session token, Origin, Host]
    GS[Governance Service: policy, approvals, audit]
    CV[CredentialVault / provider adapters]
    WT[Worktree manager / git]
  end
  subgraph Z2["Zone 2 — Organization runtime (semi-trusted orchestration)"]
    OE[OfficeEngine, TaskBoard, Scheduler, Memory, SkillRegistry]
  end
  subgraph Z3["Zone 3 — Model output (untrusted)"]
    LLM[Agent / Ava LLM responses, generated code, generated skills]
  end
  subgraph Z4["Zone 4 — Execution sandbox (contained)"]
    SER[SecureExecutionRuntime containers]
  end
  subgraph Z5["Zone 5 — External world (untrusted)"]
    EXT[Web content, targets, provider APIs]
  end
  H --> AC --> GS
  GS --> OE
  OE <--> LLM
  OE -->|tool requests checked by policy| SER
  SER -.->|network only when approved| EXT
  OE -->|ingest as data| EXT
  CV -.->|never exposed to Z3/Z4| OE
```

**Invariants:**
1. Nothing in Zone 3 or Zone 5 can directly cause a Zone 1 action. It can only create a *request* that Zone 1 evaluates.
2. Credentials (Zone 1) never enter prompts, memory, sandboxes or logs. OAuth tokens, cookies and saved credentials are never extracted or exported.
3. All agent-initiated command execution happens in Zone 4, through `SecureExecutionRuntime`. There's no host fallback.
4. External content stays labelled `external` from ingestion through retrieval.

## 2. Current state vs target

| Control | Today | Status | Target |
|---|---|---|---|
| HTTP/WS access | Per-process session token on all writes and WS; Origin, Host and fetch-metadata checks; loopback bind by default (BUG-001) | ✅ (pending independent review) | Keep; add per-principal identity (§3) |
| Interactive CLI shells via HTTP | Removed (BUG-002); terminal output no longer broadcast (BUG-003) | ✅ (pending review) | Keep |
| Provider prompt execution | OpenCode shell-string execution (BUG-004) | ❌ open | Argument-array execution |
| Agent file access | `FileSystemTool` not confined (BUG-005); `CodeAuditTool` same class | ❌ open | Confined to approved roots |
| Sandbox policy inputs | Caller-supplied network and image flags (BUG-007), SSRF flag (BUG-008) | ❌ open (Batch B) | Server-derived policy |
| Engagement authorization | Create-time flags bypass the authorize route (BUG-006) | ❌ open | Governed approval |
| Agent permission changes | Generic PATCH accepts permissions and prompts (BUG-009) | ❌ open | Audited, governed route |
| Learning approvals | Caller-supplied approver ID; AI agent accepted for Tiers 2–3; external Tier 1 auto-promoted | 🟡 | Identity-bound; human for Tier 3, external Tier 1 and first-publication Tier 2 |
| Ava executive actions | LLM-selected actions executed directly (including authorization- and approval-type actions) | 🟡 | Governed actions become approval requests |
| Audit log | Governor history, tool executions, task reviews (separate files) | 🟡 | Unified, append-only audit stream with principal, action, target, decision and evidence hashes |
| Credentials at rest | AES-256-GCM; fallback key issue when `AGENT_DATA_DIR` is set (BUG-011) | 🟡 | Fail closed |

## 3. Identity and principals 🔵
| Principal | How authenticated | Can |
|---|---|---|
| `human:owner` | Authenticated UI session (BUG-001 token) **plus** an explicit in-UI confirmation step for approvals (re-typed confirmation or a second factor for Tier 3+) | Approve, integrate, configure |
| `agent:<id>` | Assigned server-side from the executing agent context, **never taken from request bodies** | Propose, develop (in a worktree), test (through the sandbox), review |
| `system:<service>` | Code identity of control-plane services | Deterministic checks, metrics, scheduling |

Approval records = `{ principal, action, targetRef, tier, decision, evidenceRefs, timestamp, sessionId }`, appended to the audit stream. Any API that accepts an approver ID from the client is replaced by the server-side principal.

## 4. Operation policy matrix

| Operation | Proposer | Approval required | Executor | Audit |
|---|---|---|---|---|
| Production code change | Any agent | Human owner (two approvals for governance, auth or sandbox paths) | Human integration | ✅ |
| Credential access | — | Not available to agents; adapters use credentials internally | Provider adapters only | ✅ access events (never values) |
| Permission escalation (agent or skill) | Ava, lead | Human owner | Governance Service | ✅ |
| Security policy modification | Any agent (proposal) | Human owner | Human-applied code or config change | ✅ |
| Production deployment | — | Out of agent scope | Human | ✅ |
| External network access (sandbox) | Agent with an engagement | Authorized engagement (human-approved) + scope validation | `SecureExecutionRuntime` with server-derived policy | ✅ |
| Data-schema migration | Engineering pipeline | Human owner + backup verified | Human-triggered migration script | ✅ |
| Destructive filesystem operation | — | Human owner; agents limited to their worktree or workspace | Governance-mediated | ✅ |
| New executable dependency | Engineering pipeline | Human owner + dependency scan | Human integration | ✅ |
| Tier 1 knowledge (internal provenance) | Learning engine | Reviewer agent + sampling audit | Governor | ✅ |
| Tier 1 knowledge (external provenance) | Learning engine | Human owner | Governor | ✅ |
| Tier 2 skill | Learning engine | Lead agent review + human (first publication) | Governor | ✅ |
| Tier 3 behavioral (prompts, routing, responsibilities) | Ava, evaluation engine | Human owner | Governor | ✅ |
| Hire or create agent | HR / workforce planner with workload evidence | Human owner | HR service | ✅ |
| Operational actions (tasks, meetings, delegation) | Ava, leads | None (within policy) | Engine | ✅ |

## 5. The five separated operations
**Propose → Develop → Test → Approve → Integrate.** Each is a distinct state transition, with a distinct principal and an audit record. No principal may perform two consecutive transitions on the same change. Approve and Integrate are human-only.

## 6. Failure handling
- **Governance Service unavailable:** fail closed. All governed operations wait; operational work continues.
- **Audit write failure:** the governed operation is not executed.
- **Suspected compromise or poisoning:** a kill switch disables autonomous proposals, the learning sweep and the sandbox network in one action. Provenance queries identify affected records and skills for quarantine.
- **Policy conflict:** the stricter rule wins.

## 7. Verification
- A table-driven authorization test over the route table (exists for BUG-001; extend it to governed operations).
- Negative tests per matrix row (an agent principal cannot approve; client-supplied approver IDs are ignored).
- An audit completeness check: every governed state change has an audit record.
- Periodic human review of samples.

## 8. Risks and trade-offs
- A single human owner is a bottleneck and a single point of failure: allow a delegate human role later 🟣.
- The per-process session token identifies the *UI*, not a person. Fine for a single-owner local deployment; multi-user deployment requires real user authentication 🟣.
- Prompt-level instructions are not controls. Every rule above must be enforced in code.
