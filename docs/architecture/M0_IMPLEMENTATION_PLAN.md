# M0 — Trustworthy Foundation: Implementation Plan (Revision 4)

**Status:** PLAN. Revision 3 was independently reviewed by Antigravity: **APPROVED WITH CONDITIONS** (5 findings). Revision 4 addresses all five (§18) and awaits ChatGPT approval and Antigravity confirmation. No application source or tests were changed to produce it.

**Implementation authorization (owner, 2026-11-08):**
- **Authorized now:** WS-6 (test isolation, versioned fixtures), WS-7 (safe-write helper, incremental migration), WS-6e (historical test-data classification), WS-8 (documentation-only consolidation plans).
- **Blocked until their security prerequisites are satisfied (§17):** WS-1 (approval and identity), WS-2 (Ava governed actions), WS-3 (learning promotion), WS-4a and WS-4b (skill controls and publication), WS-5 (engineering-gate integration).
**Date:** 2026-11-08 · **Branch:** `feature/agent-office-workplace-overhaul` (uncommitted working tree; Batch A changesets in `docs/application-audit/batch-a-changesets/`)
**Evidence basis:** source inspection (file and line references below), Graphify (TypeScript symbols only), and read-only counts of live `data/` files. `credentials.enc.json` and `provider_connections.json` were not opened.

### Change log
| Rev | Change |
|---|---|
| 4 | **Independent review corrections (Antigravity, APPROVED WITH CONDITIONS)**, details in §18:
  - **SEC-01:** security holds enforced centrally in `ToolRegistry` for every execution path. The 4 paths found in the code are inventoried, with path regression tests. The `WorkerAgent` direct-call bypass is proposed as BUG-033.
  - **SEC-02:** baseline skill definitions are deep-frozen clones; accessors return frozen views; runtime state moves to registry-side maps; `assignSkillToRole` joins the freeze.
  - **SEC-03:** audit and grant records store `ownerSessionHash` (server-side SHA-256), never the raw session ID; a log-scan test is added.
  - **ARCH-01:** dependency invalidation is driven by the security-hold table and review status, not by hashing tool source.
  - **ARCH-02:** `EngineeringReviewService` tests mock `loadPonytailDiscipline` / the skill registry until WS-4b publishes `eng:ponytail-discipline`. |
| 3 | **Final built-in-skill decision:**
  - All 12 shipped skills stay operational, marked `UNVERIFIED`, with lifecycle `UNVERIFIED → SECURITY_REVIEW → TESTED → APPROVED → VERIFIED`.
  - Security holds deny sensitive operations whose dependencies have open findings.
  - Skill invocation and outcome are audited.
  - Skill updates and new publication are frozen until WS-4b exists.
  - The UI and registry show verification state; successful loading is never treated as security evidence.
  - WS-4 is split into WS-4a (unverified-baseline controls) and WS-4b (publication workflow).
  - BUG-032 is **recorded** in the register.
  - The authorization status of each workstream is added. |
| 2 | Owner decisions incorporated. **D-1:** server-verified owner authentication, per-action step-up confirmation, immutable hash-chained approval records, grants bound to action + proposal version + content hash, invalidation on change. **D-2:** escalation rule for `make_meeting_decision`. **D-3:** versioned deterministic fixtures, per-suite temporary storage, no live data in tests, live-data immutability test. **D-4:** 12-skill inventory with grandfathering only after review. New §17 final implementation dependency matrix. Former open questions Q1–Q4 resolved. |
| 1 | Initial plan (WS-0 to WS-8) |

### Binding constraints (from owner approvals)
- Preserve and extend `TrustedExecutiveAuth`.
- Preserve the existing learning stack.
- Integrate `EngineeringReviewService` rather than replace it.
- Authorization is server-side; client-supplied identity claims are never trusted.
- Do not delete historical test-generated data.
- Preserve all existing changes and credentials.
- **Batch A (BUG-004, BUG-005) must be completed and independently reviewed before dependent M0 workstreams begin** (see §17).

---

## 1. Scope summary

| WS | Workstream | Owner decision | Type |
|---|---|---|---|
| WS-0 | Prerequisites: Batch A completion and review; governance-relevant Batch B | Conditions | Fixes |
| WS-1 | Owner authentication, approval identity, grants bound to versions, immutable records | D-1 | Extend `TrustedExecutiveAuth` + new `OwnerAuthService`, `ApprovalService` |
| WS-2 | Ava governed actions → approval requests, including the meeting-decision escalation rule | D-2, #4 | Change |
| WS-3 | Learning promotion workflow (provenance-gated) | #2 | Extend learning stack |
| WS-4a | Unverified-baseline controls for the 12 shipped skills: verification state, security holds, invocation audit, update and publication freeze, UI and registry distinction | D-4 (rev 3) | Extend `SkillRegistry` + `ToolExecutionService` |
| WS-4b | Skill verification lifecycle and publication workflow | D-4, #2 | Extend `SkillRegistry` |
| WS-5 | Engineering review integration (wire, characterize, identity-bind; no agent autonomy) | — | Integrate |
| WS-6 | Test isolation: versioned fixtures, per-suite temp storage, immutability test; data classification report (no cleanup) | D-3, #5 | Test infrastructure + report |
| WS-7 | Persistence integrity (atomic JSON store; `node:sqlite` evaluation criteria) | #3 | Shared helper |
| WS-8 | Duplicate-component audit and consolidation plans (documents only) | #6 | Plans |

**Out of scope for M0:** Assignment 06; memory or provider-stack merges; Phase 1+ features; `node:sqlite` adoption; deleting or modifying user or historical data; any change to `CredentialVault` / `credentials.enc.json`.

---

## 2. Existing components to reuse (inspected)

| Component | File | Reused for | Gaps found |
|---|---|---|---|
| Session-token access control (BUG-001) | `src/server/security.ts`, `server.ts` | Transport-level protection (Host, Origin, CSRF token). **Not** human identity (D-1). | Identifies the UI session, not a person |
| `TrustedExecutiveAuth` | `src/core/TrustedExecutiveAuth.ts` | Signed (HMAC), single-use (replay cache), 5-minute grants; principal type `HUMAN_BOSS` / `AI_EXECUTIVE_MANAGER`; consumed by `TaskBoard` (complete/unblock) and `SelfUpdateGovernor` Tier 4 | **G-1:** hard-coded fallback signing secret and admin key (L27–30, L71). **G-2:** action enum limited to `complete_task` / `unblock_task`. **G-3:** routes accept client-supplied `grant` objects and treat `NODE_ENV === 'test'` as admin-authenticated (`server.ts` ~L916–930 and the status route). **G-13:** grants are not bound to a target version or content. |
| `SelfUpdateGovernor` | `src/learning/SelfUpdateGovernor.ts` | Tiered promotion, rollback, audit (`learning_history.json`) | **G-4:** caller-supplied `approverId`; `mgr-ava` accepted for Tiers 2–3; the promote route reads `approverId` from the body (defaults to `mgr-ava`) |
| `ContinuousLearningLifecycle` | `src/learning/ContinuousLearningLifecycle.ts` L287–290 | Sweep and evaluation | **G-5:** auto-promotes passing Tier 1 regardless of provenance |
| Rest of the learning stack | `src/learning/*` | Kept unchanged as the core of WS-3 | No evidence of inadequacy. **Extended, not rebuilt.** |
| `SkillRegistry` + `DEFAULT_SKILLS` | `src/skills/SkillRegistry.ts` (constructor registers the 12 defaults), `defaultSkills.ts` | Validation, versions, pins, enable/disable, role assignment; schema already has `provenance`, `version`, `riskClassification`, `approvalRequirements`, `allowedTools`, `license` | **G-6:** no publication state, permission-subset check, `contentHash` or `dependencies`; `discoverLocalSkills` never called at runtime |
| `EngineeringReviewService` | `src/core/EngineeringReviewService.ts` (1,085 LOC) | Entire gate lifecycle; sandbox-only tests; diff analysis; reviewer ≠ author; never merges | **G-7:** not constructed anywhere; no tests. **G-8:** `bossDecision` trusts caller-supplied `executiveAuth: { authenticated }` (L1022–1031). **G-9:** non-atomic persistence (L271). |
| `OfficeEngine.executeManagerAction` | `src/core/OfficeEngine.ts` | Ava action execution | **G-10:** `authorize_engagement`, `approve_recruitment` and `execute_security_tool` run directly; approver comes from model output or defaults to `mgr-ava`. **G-14:** `make_meeting_decision` takes free text only (title, decision, department, priority) with no category, and always creates a task. |
| `PersistenceConfig` + 21 data writers | `src/core/*Persistence.ts` and others | Data-directory resolution | **G-11:** 18 of 21 writers non-atomic; corrupt-file default overwrite (BUG-012) |
| Test runner + suites | `tests/run-all-tests.ts` | Temporary `AGENT_DATA_DIR` | **G-12:** seeds from live `data/`; one shared temp dir for all suites; stops at first failure; HR-filter workaround; 4 suites (M1, R, Q2, P) copy from live `data/` themselves |

---

## 3. WS-0 — Prerequisites and Batch dependencies

| Item | Status | Gates |
|---|---|---|
| BUG-001/002/003 | Fixed; independent review pending | WS-1 (transport layer under owner auth) |
| BUG-004 (OpenCode shell execution) | **Open.** May be implemented outside this session (repeated automated-filter interruptions here). | All WS-1 to WS-5 code |
| BUG-005 (`FileSystemTool` confinement) | **Open** | All WS-1 to WS-5 code; hold H-005 and lifecycle exit for 11 of 12 skills (§7.2, §7.5; rev 2 said 9, corrected) |
| BUG-027 (`CodeAuditTool` confinement, new) | Open | Hold H-027 and lifecycle exit for 6 skills; WS-5 analysis |
| BUG-006 (engagement create-time authorization) | Open (Batch B) | WS-2 engagement approvals |
| BUG-007/008 (sandbox flags, SSRF flag) | Open (Batch B) | WS-2 `execute_security_tool`; holds H-007/H-008 and lifecycle exit for 4 skills (rev 2 said 5, corrected) |
| BUG-009 (permission and prompt mass-assignment) | Open (Batch B) | WS-1 (permission escalation is governed) |
| BUG-011 (credential key fallback) | Open (Batch B) | WS-1a (same class as G-1) |
| BUG-012/020 (persistence integrity) | Open | Delivered by WS-7 |
| BUG-015/016 (runner) | Open | Delivered by WS-6 |

**Register additions** (entered at implementation start):
- **BUG-027:** `CodeAuditTool` confinement.
- **BUG-028:** default grant secret and admin key (G-1).
- **BUG-029:** client-supplied approver identity and grants; test-mode admin shortcut (G-3/G-4).
- **BUG-030:** Ava governed actions executed without human approval (G-10, G-14).
- **BUG-031:** external Tier 1 auto-promotion (G-5).
- **BUG-033:** `WorkerAgent` executes tools via `ToolRegistry.execute` without `ToolExecutionService` governance (9 call sites, §7.6). Added in revision 4 from review finding SEC-01.

**Recorded:** BUG-032 (grants not bound to the exact proposal version and content hash, G-13) was entered in `docs/application-audit/BUG_REGISTER.md` on 2026-11-08 as a separate P2 finding, confirmed by code.

---

## 4. WS-1 — Owner authentication, approvals and grants (D-1)

### 4.1 Principals
| Principal | Established by | Never established by |
|---|---|---|
| `human:owner` | **Server-verified owner authentication** (§4.2) plus per-action step-up (§4.3) | Session token alone, request-body fields, UI state |
| `agent:<id>` | Server-side execution context | Request bodies, LLM output |
| `system:<service>` | Code path | — |

### 4.2 Server-verified owner authentication (new `OwnerAuthService`, no new dependency)
- **Enrollment** happens only through a local CLI command (`npm run owner:enroll`), never over HTTP, so possessing the host shell is the enrollment proof.
  - It stores `data/owner_auth.json` (mode `0600`, atomic store): `{ ownerId, passphraseHash (scrypt, per-owner salt, parameters recorded), createdAt, rotatedAt }`.
  - Optional **TOTP** second factor (RFC 6238 over Node `crypto` HMAC; no dependency) can be enabled at enrollment.
  - `owner_auth.json` is separate from `credentials.enc.json`; `CredentialVault` is not touched.
- **Login:** `POST /api/owner/login` (behind BUG-001 transport checks) with passphrase (+ TOTP) creates a server-side session record:
  - A 256-bit random ID, with idle expiry of 30 minutes and an absolute expiry of 8 hours.
  - Delivered as a cookie `office_owner` that is `HttpOnly`, `SameSite=Strict`, `Path=/api`, and `Secure` under HTTPS.
  - The session store is in memory and server-side, so a server restart logs the owner out.
- **Brute-force protection:** per-IP and global failure counters with exponential backoff and lockout. Every attempt is written to the audit stream (never the passphrase).
- **Logout and rotation:** `POST /api/owner/logout`. Re-enrollment through the CLI invalidates all sessions and pending approvals (audited).
- The BUG-001 session token stays mandatory on every request (defense in depth). Owner identity is an *additional* requirement for governed decisions.

### 4.3 Per-action confirmation (step-up)
`POST /api/approvals/:id/decide` requires all of:
1. The BUG-001 transport token.
2. A valid owner session cookie.
3. A body containing `{ decision, proposalVersion, contentHash, confirmation }`, where `confirmation` is a fresh passphrase re-entry (or a TOTP code when enrolled).

The step-up is verified for **this one decision only** and never cached. The confirmation dialog shows the exact action, target, version and a human-readable content summary.

### 4.4 Grants bound to exact action and proposal version (extending `TrustedExecutiveAuth`)
- **Extended `ExecutiveGrant` fields (additive):**
  - `targetType`, `targetId`, `targetVersion`, `contentHash` (SHA-256 of the canonical decision-relevant content), `ownerSessionHash` (SEC-03, §4.6), `approvalRecordId`, `nonce`.
  - Action enum: `promote_knowledge`, `publish_skill`, `approve_behavior_change`, `authorize_engagement`, `approve_recruitment`, `execute_active_tool`, `approve_engineering_gate`, `approve_meeting_decision`.
  - Existing `complete_task` / `unblock_task` keep working, bound to the task's current revision.
- **TTL** is 120 seconds for approval grants (existing task grants keep 5 minutes). Single use stays enforced by the existing consumed-grant cache.
- **Issuance and consumption are server-side within the decide request.** Grants never leave the server. Routes stop accepting `req.body.grant`, `req.body.approverId` and the `NODE_ENV === 'test'` admin shortcut (BUG-029).
- **At consumption** the target operation recomputes the content hash and compares version and hash. Any mismatch → refuse, audit, and invalidate the request.
- **Secrets (BUG-028):** no hard-coded fallbacks. Signing uses `INTEGRATION_SECRET_KEY` if configured, else a random per-process secret (grants are short-lived and never persisted). `issueBossGrant`'s admin-key path accepts only a configured `ADMIN_API_KEY`.

### 4.5 Proposal versioning and invalidation
- Each governed target carries `version` (an integer) and `contentHash` over canonical JSON of the fields that determine the effect. Targets: improvement proposals, skill publications, engagement authorization requests, recruitment requisitions, engineering gates, meeting decisions.
- Any change that alters `contentHash` increments `version`. All approval requests for older versions in `pending` **or approved-but-not-executed** state move to `invalidated` (audited), and a new request is required.
- Execution is atomic with consumption. Approve → issue grant → execute happens in one server request; if execution fails, the grant is consumed and the request is marked `failed` (re-approval required).

### 4.6 Immutable approval records
- **`governance_audit.jsonl`:**
  - Append-only (opened with `O_APPEND`, mode `0600`).
  - Each record is `{ seq, timestamp, principal, action, targetType, targetId, targetVersion, contentHash, decision, reason, ownerSessionHash?, prevHash, recordHash }`.
- **Session-token masking (SEC-03):**
  - The owner session ID is a bearer credential. It is **never persisted or logged**: not in audit records, grants, approval caches, application logs or error messages.
  - Records carry `ownerSessionHash = SHA-256("office-owner-session:v1:" + sessionId)`, hex-encoded and computed on the server at the moment of recording. The domain prefix keeps the hash from being reused across other contexts.
  - Because the session ID is 256 bits of randomness, its hash can't be reversed or used to authenticate. The server compares raw cookies against its in-memory session store and never against hashes.
  - The hash keeps correlation useful: every decision from one login shares the same `ownerSessionHash`.
  - The same masking rule covers the BUG-001 transport token. Step-up passphrases and TOTP codes are never recorded in any form.
  - `recordHash = SHA-256(canonical record without recordHash)`, chained through `prevHash`.
  - Records are never rewritten; corrections are new records.
- **`approval_requests.json`** is a rebuildable cache derived from the log (atomic store). `verifyAuditChain()` runs at startup; a broken chain puts governance in fail-closed mode and alerts the owner.
- **Optional anchor:** the head hash is shown in the UI and can be exported for out-of-band comparison.

### 4.7 Authorization rules (server-enforced)
1. Only `human:owner` with a valid step-up may decide human-tier requests.
2. A requester can never decide its own request. `agent:mgr-ava` (Ava) can never be an approver for any tier.
3. Expired, invalidated or already-decided requests can't be decided.
4. Decisions must name the exact `proposalVersion` and `contentHash` displayed to the owner.

### 4.8 Tier mapping (who may approve)
| Action | Approver |
|---|---|
| Tier 1 knowledge, internal provenance | `system:evaluator` (unchanged) + sampling list for owner review |
| Tier 1 knowledge, **external** or legacy provenance | `human:owner` |
| Tier 2 skill, **first publication** | `human:owner` (after lead-agent review) |
| Tier 2 skill, minor version with identical permissions | Lead agent review (recorded) |
| Tier 3 behavioral (prompts, routing, responsibilities, permissions) | `human:owner` |
| Tier 4 system | `human:owner` |
| Engagement authorization, active testing, recruitment, escalated meeting decisions, engineering gate | `human:owner` |

---

## 5. WS-2 — Ava governed actions (decision #4, D-2)

| Class | Actions | M0 behavior |
|---|---|---|
| Operational | `create_task`, `assign_task`, `call_standup`, `set_schedule_phase`, `order_team_drink`, `inspect_agent`, `collaborate_agents`, `call_war_room`, `schedule_meeting`, `conclude_meeting`, `delegate_engagement`, `generate_deliverable_report` | Unchanged; audited |
| **Conditional (D-2)** | `make_meeting_decision` | Operational only when the escalation rule below passes; otherwise it becomes an approval request |
| **Governed** | `authorize_engagement`, `approve_recruitment`, `execute_security_tool` | Always an approval request (`requester = agent:mgr-ava`); any model-supplied `approverId` is ignored; executes only with an owner grant |

### 5.1 Meeting-decision escalation rule (D-2)
- **Required structured field.** Ava's action schema gains `category`. The operational categories are `routine_scheduling`, `coordination` and `task_followup`. All other values (`security`, `permissions`, `resources`, `employment`, `external_commitment`, `other`) escalate.
- **Fail closed.** A missing or unknown category escalates.
- **Deterministic content screen.** It runs on `title` and `decision` regardless of the declared category, and any match escalates:

  | Sensitive class | Indicative terms (configurable, versioned list) |
  |---|---|
  | Security | authorize, pentest, scan, exploit, vulnerability, incident, active testing |
  | Permissions | permission, access, role, privilege, credential, API key, admin |
  | Significant resources | budget, spend, purchase, cost, premium model, any currency amount, headcount |
  | Employment | hire, fire, terminate, promote, demote, salary, recruit, onboard, offboard |
  | External commitments | client, customer, contract, vendor, deadline commitment, publish, release, deploy |

- **Escalated decisions** are recorded with status `pending_approval`. **No task is created** until an owner approves (`approve_meeting_decision`, bound to the decision's version and hash).
- **Visibility:** operational decisions behave exactly as today (decision recorded, follow-up task created), and are audited with their category and screen result.
- Ava's prompt is updated to describe categories and pending approvals. Enforcement is in code; the prompt only explains it.

---

## 6. WS-3 — Learning promotion workflow
- Add `provenance: 'internal' | 'external' | 'human'` (plus `version` and `contentHash`, §4.5) to `ImprovementProposal`, set where proposals are created. Content from `KnowledgeAcquisitionService` is `external`. **Legacy proposals without provenance are treated as external.**
- `ContinuousLearningLifecycle` (L287–290) auto-promotes **only** internal-provenance Tier 1. Every other passing proposal becomes an approval request.
- `SelfUpdateGovernor.promoteProposal` takes `{ principal, grant }` from `ApprovalService` (or the `system:` principal for internal Tier 1). The `approverId` string parameter is removed. Rollback of skills or behavior is a Tier 3 governed action.
- The HTTP promote route becomes "request promotion". Direct promotion over HTTP is removed.
- Evaluation, workspace verification, pattern extraction and acquisition logic are unchanged.

## 7. WS-4a / WS-4b — Built-in skill controls, verification lifecycle and publication (D-4)

### 7.1 Publication workflow (WS-4b)
- **States:** `draft → validated → awaiting_approval → published | rejected`, plus `inactive` / `unverified` for inventory outcomes. Versions and pins are preserved.
- **`validateSkill` extensions:**
  - Every `allowedTools` entry exists in `ToolRegistry`.
  - Declared permissions ⊆ the target role's permissions.
  - An untrusted-instruction lint for external-provenance text.
  - A computed `contentHash` and `dependencies` (tools, capabilities, other skills).
- **First publication** needs `human:owner`. **Minor version, same permissions:** lead review. **Any permission change:** Tier 3.
- **Local packs (`skills/`, 7):** `discoverLocalSkills` is wired at startup in **report-only mode**. Packs are registered as `draft` and disabled, with a validation report. They are never auto-trusted.

### 7.2 Twelve-skill baseline inventory (performed read-only for this plan; completed at implementation)
All 12 are registered automatically by the `SkillRegistry` constructor from `DEFAULT_SKILLS`, are version `1.0.0`, have provenance "Native Agent Office implementation…", and **every declared tool exists in `ToolRegistry`** (9 tools registered).

| Skill | Risk | Approval req. | Tools | Tools with open findings | Proposed baseline status |
|---|---|---|---|---|---|
| `secops:threat-modeling` | medium | independent_qa | file_system, code_audit, web_search | BUG-005, BUG-027 | Conditional |
| `secops:web-vapt` | high | independent_qa | http_probe, file_system, web_search | BUG-005, BUG-008 | Conditional |
| `secops:network-pentest` | high | independent_qa | dns_recon, http_probe, port_scan | BUG-007/008 (active testing) | Conditional |
| `secops:active-directory-audit` | high | independent_qa | file_system, code_audit | BUG-005, BUG-027 | Conditional |
| `secops:vulnerability-management` | medium | lead_approval | file_system, code_audit, web_search | BUG-005, BUG-027 | Conditional |
| `secops:pcap-forensics` | medium | independent_qa | file_system, web_search | BUG-005 | Conditional |
| `secops:drone-forensics` | medium | independent_qa | file_system, web_search | BUG-005 | Conditional |
| `secops:malware-analysis` | high | independent_qa | file_system, code_audit, web_search | BUG-005, BUG-027 | Conditional |
| `eng:backend-systems` | low | lead_approval | file_system, command_runner, git_ops | BUG-005, BUG-007 | Conditional |
| `eng:code-review-verification` | low | none | file_system, code_audit, git_ops | BUG-005, BUG-027 | Conditional |
| `research:ai-evaluation` | medium | lead_approval | file_system, code_audit, web_search | BUG-005, BUG-027 | Conditional |
| `itops:deployment-security` | medium | lead_approval | file_system, command_runner, git_ops | BUG-005, BUG-007 | Conditional |

**Inventory procedure (at implementation):**
1. For each skill, record `id`, `version`, `provenance`, `contentHash` (SHA-256 of the canonical definition), `allowedTools`, `requiredCapabilities`, derived `dependencies`, `riskClassification`, `approvalRequirements`, loadability (registers without error), role assignments, and validation status (all §7.1 checks).
2. **Owner review** of the inventory report.
3. **Grandfathering rule:** a skill becomes `published` (preinstalled baseline) only if it passes validation **and** the owner approves it in review **and** every tool it depends on has no open P0/P1 finding.

**Owner decision (rev 3):** all 12 shipped skills **remain operational**, with existing functionality and permissions preserved, and are marked **`UNVERIFIED`**. They are not globally disabled. The "Conditional" column above is superseded by the lifecycle in §7.3. **Successful loading or registration is not evidence of security** and is never reported as such.

### 7.3 Skill verification lifecycle

```mermaid
stateDiagram-v2
  [*] --> UNVERIFIED: shipped / loaded
  UNVERIFIED --> SECURITY_REVIEW: all dependency findings fixed + independently reviewed
  SECURITY_REVIEW --> TESTED: review passed (instructions, permissions ⊆ role, risk class, constraints)
  TESTED --> APPROVED: owner approval (WS-1) bound to version + contentHash
  APPROVED --> VERIFIED: monitoring window passed
  SECURITY_REVIEW --> UNVERIFIED: review failed (findings recorded)
  TESTED --> UNVERIFIED: tests failed
  APPROVED --> UNVERIFIED: content changed / new finding on a dependency
  VERIFIED --> UNVERIFIED: content changed / new finding / regression
```

| State | Entry criteria | Exit criteria | Evidence recorded |
|---|---|---|---|
| `UNVERIFIED` | Shipped skill loaded, **or** a regression from a later state | Every tool and dependency the skill relies on has no open P0/P1/P2 finding, and the fixes are independently reviewed | Inventory record (§7.2 fields), current holds |
| `SECURITY_REVIEW` | As above | Reviewer (agent or human, not the author) checks: instructions free of untrusted directives; `allowedTools` ⊆ role permissions; `riskClassification` and `approvalRequirements` appropriate; `neverConstraints` present for high-risk skills | Review record with reviewer principal and findings |
| `TESTED` | Review passed | Skill-specific hermetic scenarios pass (mock provider, `SecureExecutionRuntime` stub or sandbox), **including negative tests** that the skill can't exceed its tools or bypass holds | Test run IDs, exit codes, counts |
| `APPROVED` | Tests passed | `human:owner` approval through `ApprovalService`, bound to `version` + `contentHash` (BUG-032 fix). **Not reachable until WS-1 exists.** | Immutable approval record |
| `VERIFIED` | Approved | Monitoring window (for example ≥ 14 days **and** ≥ N invocations) with no regressions, audit anomalies or hold violations | Usage and outcome metrics |

**Rules:**
- Each skill is verified **independently**, as its own dependencies are remediated. There is no batch promotion.
- Any change to a skill's `contentHash`, or a new finding affecting a dependency, returns it to `UNVERIFIED` automatically (audited).
- **How dependency status is tracked (ARCH-01).**
  - A skill's `contentHash` covers **only the skill definition** (§7.2 fields). It does not hash tool source code.
  - Tool-level remediation is tracked through the **security-hold table (§7.5)** together with the **register status and independent-review record** of each finding.
  - Adding a hold for a new finding returns every skill that depends on the affected tool to `UNVERIFIED`. Lifting a hold, which happens only after the fix is independently reviewed, makes those skills *eligible* for `SECURITY_REVIEW`; it never promotes them.
  - Dynamic AST or source hashing of tool files is deliberately **not** used: it would flag benign refactors and could miss semantic changes, while the hold table records a reviewed security decision.
  - Changes to tool source go through normal code review. Any security-relevant change must add or adjust a hold entry, and that is part of the review checklist.
- Until WS-1 lands, the furthest any skill can reach is `TESTED`.

### 7.4 Unverified-baseline controls (WS-4a): owner requirements → design

| # | Owner requirement | Control | Enforcement point |
|---|---|---|---|
| 1 | Preserve functionality and permissions; don't expand them | No change to `allowedTools`, role assignments or agent permissions. The verification state is a new field only. | `SkillRegistry` (schema addition) |
| 2 | Deny sensitive operations whose dependencies have unresolved findings | **Security-hold table** (versioned config, §7.5), evaluated before **every** tool execution. A matching operation is denied with the hold ID, and the denial is audited. | **Central (SEC-01):** inside `ToolRegistry`, so the check runs for `ToolRegistry.execute(toolName, params)` **and** for any tool obtained through `ToolRegistry.get()`. Sandbox-level holds are enforced again inside `SecureExecutionRuntime.executeCommand`. Execution-path inventory and design in §7.6. |
| 3 | No new credential, filesystem, execution or production permissions | Holds only *deny*; nothing grants. A static test asserts the 12 skill definitions and role permission sets are byte-identical to the inventory baseline (`contentHash`). | Test + registry hash check |
| 4 | Audit skill invocation and outcomes | Append-only events: `skill_selected` (when `executeTaskPipeline` sets `task.requiredSkillId`, `OfficeEngine` ~L194–199), `skill_tool_call` (tool, allowed or denied, hold ID), `skill_outcome` (task completed, rejected or failed). Each carries `skillId`, `version`, `contentHash`, `verificationState`, `agentId`, `taskId`. | `skill_audit.jsonl` via the WS-7 `appendJsonl` |
| 5 | Freeze skill updates and new publication | **Publication freeze:**<ul><li>`registerSkill` rejects new IDs and changed `contentHash` for existing IDs.</li><li>`pinVersion` changes are rejected.</li><li>`enableSkill` of skills not already enabled is rejected.</li><li>**`assignSkillToRole` is rejected (SEC-02).**</li><li>`discoverLocalSkills` is not run.</li></ul>The only runtime mutation path today, Tier 2 promotion via `SelfUpdateGovernor.registerSkill` (L136), therefore fails closed with an audited "publication frozen" result. **Disabling** a skill stays allowed (it reduces risk). **Immutability (SEC-02):** baseline definitions are deep-frozen and never exposed as mutable references (§7.7). | `SkillRegistry` |
| 6 | Verify each skill independently | Per-skill lifecycle state (§7.3); holds are lifted per finding, not per skill batch | Registry + hold table |
| 7 | Distinguish unverified skills in the UI and registry | Registry field `verificationState` exposed by read APIs. UI shows an "UNVERIFIED" badge on skill lists, task skill tags and agent capability views, visually distinct from `APPROVED` / `VERIFIED`. | `SkillRegistry` read APIs; `public/index.html` (additive) |
| 8 | Don't claim that loading establishes security | No status text, API field or report equates "loaded" or "registered" with "verified". The inventory reports `loadable` and `verificationState` as separate fields. A test asserts no shipped skill reports beyond `UNVERIFIED` without the required evidence records. | Test + documentation |

**Test impact.** The publication freeze will make existing tests that register or promote Tier 2 skills fail by design (for example `phaseR_continuous_learning`, `phaseR1_learning_verification`, `phaseQ_headcount_skills`). Their updates will assert the freeze (a stricter expectation, shown as before/after assertion diffs). The freeze is lifted only by the WS-4b governed publication path, never by a test-mode bypass.

### 7.5 Initial security-hold table (derived from open findings)
| Hold | Finding | Denied operation (until the finding is verified fixed) | Affected skills |
|---|---|---|---|
| H-005 | BUG-005 | `file_system` read, write or list whose canonical target is outside the workspace root, or whose path is absolute | 11 of 12 (all except `network-pentest`) |
| H-027 | BUG-027 | `code_audit` with a `filePath` resolving outside the workspace root (inline `sourceCode` still allowed) | 6 skills using `code_audit` |
| H-007 | BUG-007 | `command_runner` with caller-supplied `allowNetwork`, `isAuthorizedActiveTesting` or `image` (forced to server defaults) | `eng:backend-systems`, `itops:deployment-security` |
| H-008 | BUG-008 | Any tool call carrying a caller-supplied `allowPrivateDestinations` | `web-vapt`, `network-pentest` (`http_probe`, `dns_recon`, `port_scan`) |
| H-006 | BUG-006 | Active testing (`port_scan`, active probes) against engagements authorized at creation time rather than through the authorize route | `network-pentest`, `web-vapt` |

Holds H-005 and H-027 implement the same containment check as the eventual fixes. Each hold is removed only when its finding is fixed **and** independently reviewed, and every hold's lifting is audited. Holds deny only operations that are already outside intended policy, so legitimate in-workspace and in-scope work is unaffected (requirement 1).

### 7.6 Central tool enforcement (SEC-01)

**Execution-path inventory** (source inspection, 2026-11-08):

| # | Path | Call sites | Governance today | Covered by the hold check after WS-4a |
|---|---|---|---|---|
| P1 | `ToolExecutionService.executeTool` → `ToolRegistry.get()` → `tool.execute` | `/api/tools/execute`, Ava `execute_security_tool`, tool-calling agents | Agent permissions, skill allowed-tools, engagement scope, SSRF check, execution record | Yes: `get()` returns the guarded tool |
| P2 | **`WorkerAgent` → `ToolRegistry.execute(toolName, params)` directly** | `src/agents/WorkerAgent.ts` L22 (`web_search`), L80 (`git_ops`), L89 (`dns_recon`), L96 (`http_probe`), L102 (`code_audit`), L124/L138/L163 (`file_system` write), L170 (`command_runner`) | **None**: bypasses permissions, skill boundary, scope checks and execution records | Yes: central check in `ToolRegistry.execute` |
| P3 | `DesignIntelligenceService` → `new UiUxSearchTool()` → `execute` | `src/design/DesignIntelligenceService.ts` L188 | None (outside the registry) | Yes, after the change: the service obtains the tool from `ToolRegistry` (constructor injection kept for tests) |
| P4 | Direct `SecureExecutionRuntime.executeCommand` | `CommandRunnerTool` L30; `ImprovementWorkspaceManager` L75 (no network flags, so defaults); `EngineeringReviewService` L638 (`allowNetwork: false`) | Runtime validates the workspace mount; network/image policy trusted from the caller (BUG-007) | Yes: sandbox holds (H-007) enforced inside `executeCommand` |
| P5 | `ToolRegistry.register(tool)` (public static) | Static initializer only, today | A tool could be replaced under an existing name at runtime | Registry is **sealed** after its static initializer; later `register` calls throw (audited) |

**Proposed register entry, BUG-033 (to be entered at implementation start):** `WorkerAgent` executes tools through `ToolRegistry.execute` without `ToolExecutionService`. Agent permissions, the skill tool boundary, engagement scope validation and execution records are skipped for 9 call sites. Severity is to be assigned at registration; P1 is proposed because the calls include `file_system` writes and `command_runner`.

**Design (layered, central first):**
1. **Guarded registry (catch-all).**
   - `ToolRegistry.register` wraps each tool in a `GuardedTool` whose `execute(params, ctx?)` evaluates the security-hold policy before delegating.
   - `ToolRegistry.get()` and `getAll()` return only guarded instances; raw tool instances aren't exposed outside `src/tools/`.
   - `ToolRegistry.execute(toolName, params, ctx?)` uses the same wrapper.
   - `ctx = { principal, taskId?, skillId? }`. Calls without context are attributed to `unattributed:direct`, audited and reported, but holds still apply.
2. **Sandbox self-enforcement.** `SecureExecutionRuntime.executeCommand` derives network and image policy server-side (H-007), whatever the caller passed, so P4 callers can't bypass it.
3. **Authorization (unchanged location).** Permissions, skill boundary, scope and SSRF checks stay in `ToolExecutionService`.
4. **Migrating P2 to `ToolExecutionService`** is a separate changeset (BUG-033). It starts with a per-call inventory of which workers make each call and whether their `allowedTools` permit it, so the effect of enforcement is known before it's enabled. Until that lands, P2 is covered by layer 1 (holds) and the audit trail.

**Regression tests (one per path; added to `phaseM0_skill_baseline_controls.test.ts` or a dedicated `phaseM0_tool_enforcement.test.ts`):**
- Each hold H-005, H-027, H-007, H-008 and H-006 is denied through:
  - **P1** `ToolExecutionService.executeTool`.
  - **P2** `ToolRegistry.execute`, and through `WorkerAgent.executeSubtask` / `executeDirectTask` with a mock provider that produces the held parameters.
  - **P2′** `ToolRegistry.get(name).execute`.
  - **P3** the `DesignIntelligenceService` search path (guard and audit present, no hold triggered).
  - **P4** a direct `SecureExecutionRuntime.executeCommand` with network and image flags, using a stub Docker runner (policy forced to defaults, denial audited).
- **P5:** `ToolRegistry.register` after sealing throws, and the original tool stays in place.
- **Static checks:**
  - No `new <XTool>(` in `src/` outside `src/tools/ToolRegistry.ts` (tests may still construct tools for unit tests).
  - No `.execute(` on tool objects in `src/` outside `ToolRegistry` / `GuardedTool`.
  - `executeCommand(` callers in `src/` limited to the allow-list `CommandRunnerTool`, `ImprovementWorkspaceManager` and `EngineeringReviewService`.
- **Legitimate operations** stay functional on every path (in-workspace file writes, inline code audit, in-scope probes).

### 7.7 Skill immutability (SEC-02)
**Current behavior** (source inspection):
- `SkillRegistry` stores definitions by reference: `registerSkill` stores the caller's object, including the shared module-level `DEFAULT_SKILLS` entries.
- It mutates them in place: `enabled` / `isHydrated` (L131–132), `instructions` / `neverConstraints` / `isHydrated` during `hydrateSkill` (L222–230), `filePath` (L259), `pinnedVersion` (L285), `enabled` (L297, L305).
- `getSkill`, `getAllSkills`, `getSkillsByDepartment`, `findSkillsByCapability` and `matchSkillsForTask` results all hand out these live references.

**Design:**
1. **Deep-frozen baseline.** On registration, the registry stores a **structured clone** of the definition and deep-freezes it recursively (`Object.freeze` on every nested object and array: `allowedTools`, `requiredCapabilities`, `triggers`, `outputContract`, `authorities`, `neverConstraints`, `inputContract`, and so on). The exported `DEFAULT_SKILLS` constant is deep-frozen too, so it can't be mutated before registration.
2. **Runtime state out of definitions.** `enabled`, `pinnedVersion`, `isHydrated`, hydrated `instructions` / `neverConstraints`, `filePath` and `verificationState` move into registry-side maps. Some already exist: `disabledSkills`, `pinnedVersions`, `roleAssignments`. New ones: `hydrationCache` and `verificationStates`. `hydrateSkill` returns a new frozen *view* instead of writing into the definition.
3. **Read-only accessors.** Every accessor (including match results' `.skill` and `decomposeTask` inputs) returns a deep-frozen view: the frozen definition merged with the current runtime state, frozen. These views are cached and rebuilt only when state changes. Callers can read every field as today; writes throw in strict mode and are no-ops otherwise. Tests assert the definition is unchanged either way.
4. **Freeze scope.** `assignSkillToRole` and the other mutators in §7.4 row 5 are rejected while publication is frozen. `disableSkill` stays allowed and updates only the `disabledSkills` map.
5. **No test mode.** The same rules apply to every `SkillRegistry` instance, including ones tests construct directly.

**Regression tests (`phaseM0_skill_immutability.test.ts`):**
- Top-level mutation (`skill.allowedTools = [...]`, `skill.version = '9'`) and nested mutation (`skill.allowedTools.push('command_runner')`, `skill.outputContract.x = 1`, `skill.triggers[0] = 'x'`) through every accessor leave the stored definition and its `contentHash` unchanged.
- `DEFAULT_SKILLS` itself can't be mutated.
- `assignSkillToRole`, `pinVersion`, `registerSkill` (changed hash) and `enableSkill` (of a disabled skill) are rejected and audited.
- `disableSkill` works.
- **Legitimate read-only access is preserved:** routing (`matchSkillsForTask`), decomposition, the `ToolExecutionService` skill-boundary check and the engineering service's reads behave as before.

**Existing suites that mutate skills** (`phaseOpenSource_skills_integration`, `phaseQ_headcount_skills`, `phaseQ1_security_governance`) receive approved, stricter updates asserting the freeze, shown as before/after diffs.

## 8. WS-5 — Engineering review integration (integrate, don't replace)
1. **Characterization suite first:** lifecycle states, reviewer ≠ author, sandbox-only test execution with a stub runtime, analysis findings, and persistence.
   - **Skill dependency (ARCH-02).** `loadPonytailDiscipline()` (L352) requires `eng:ponytail-discipline`. When the skill is missing it calls `discoverLocalSkills(skillsDir)`, then `hydrateSkill`, and fails closed if the skill can't be found or is disabled. Its callers also call `assignSkillToRole` (L404).
   - Under the WS-4a freeze, local packs aren't loaded and role assignment is rejected. So until **WS-4b formally publishes `eng:ponytail-discipline`**, `EngineeringReviewService` tests **mock** the skill dependency. They inject a test double through the existing `options.skillRegistry` constructor parameter, or stub `loadPonytailDiscipline`, returning a fixed, frozen ponytail definition.
   - The production registry is never unfrozen for tests, and no test-mode branch is added to production code.
   - In production, before WS-4b, the gate fails closed with "required skill not published". That is the expected, tested behavior.
2. Construct the service in `OfficeEngine` with no automatic triggers. Read routes and human-initiated transition routes go behind BUG-001 and owner auth.
3. `bossDecision` consumes an `approve_engineering_gate` grant bound to the gate's submission version and patch hash (§4.4). The caller-supplied boolean is removed (G-8).
4. Atomic persistence (WS-7).
5. Agent-initiated gates and worktrees remain Phase 4.

## 9. WS-6 — Test isolation (D-3) and data classification (#5)

### 9.1 Versioned deterministic fixtures
- `tests/fixtures/data/v1/` is **generated** by `tests/fixtures/generate.ts` from code defaults (`DEFAULT_OFFICE_AGENTS`, departments, policies), with fixed IDs and timestamps, plus a `MANIFEST.json` (fixture version and SHA-256 per file).
- **No live data is ever copied into test environments.** Credentials and provider-connection fixtures are synthetic and empty.
- The runner creates a **fresh temporary directory per suite** (not one shared directory), seeds it from the fixture version, and removes it afterwards. The HR-filter workaround is removed. The four self-seeding suites (M1, R, Q2, P) switch to the same fixture helper.
- **Run everything:** all suites run, a per-suite summary table is printed, and the exit code is non-zero if any suite failed.
- **`test:unit`** (hermetic, default) and **`test:live`** (CLI and network, opt-in) are separated. BUG-014 tests are reclassified unchanged.

### 9.2 Proof that tests can't mutate live data
- **Live-data guard preload** (`tests/helpers/liveDataGuard.cjs`): any write, rename, unlink or truncate under the real `data/` throws and is logged. Read-copies from `data/` are also blocked in tests, which enforces "no live data in tests".
- **`tests/phaseM0_live_data_immutability.test.ts`:**
  - Before the run: build a manifest of every file under `data/`. Use SHA-256 for ordinary files and **metadata only** (size, mtime, inode) for `credentials.enc.json` and `provider_connections.json`, so their contents are never read.
  - Run the full unit runner in a child process.
  - After the run: recompute and assert the manifest is identical **and** the guard log is empty.
- **Static check test:** no file under `tests/` references the live data directory (patterns such as `cwd()` + `'data'` or a literal `data/` path), except an allow-list containing only the immutability test.

### 9.3 Data classification (historical data preserved)
- **Deliverable:** `docs/architecture/DATA_CLASSIFICATION_REPORT.md` plus `docs/architecture/data-classification.json`. The manifest lists record IDs per class (`fixture-matched`, `unattributed`, `user`, `default-seed`) and the evidence rule used.
- **Current read-only findings:**

  | Data | Count | Evidence |
  |---|---|---|
  | Engagements | 81 of 136 | Fixture-matched |
  | Departments | 14 of 21 | Fixture-matched |
  | Tasks, findings and hiring records | Fixture-repeated | Names exist only in tests |
  | Hired agents | 3 | User data |

  All fixture-matched records were written 2026-10-09 13:50–14:35 UTC, before test isolation existed.
- **Historical test-generated data is not deleted.** Any future handling (for example filtering it from metrics) uses the manifest, not data mutation.

## 10. WS-7 — Persistence integrity
- **`src/core/persistence/AtomicJsonStore.ts`:**
  - `readJson`: a missing file returns the default; a corrupt file is copied to `<file>.corrupt-<ts>` and the error is surfaced, so defaults never overwrite data.
  - `writeJson`: temp file, `fsync`, then `rename`; mode `0600`, directory `0700`; optional `.bak`.
  - `appendJsonl` for audit streams.
- **Migration order** (one changeset each, regression test first): `OrgPersistence` → `CredentialStore` read and write *semantics* only (corrupt ≠ empty; **contents never inspected**; no key changes) → HR → Engagement → Task → Finding → ToolExecution → Conversation → governor and proposer → Model / ModelRouting → `ProviderConnectionManager` (metadata) → `IntegrationRegistry` → `MemoryManager` → `DesignIntelligenceService` → `EngineeringReviewService`.
- **`node:sqlite` evaluation (criteria only):**
  - Is it available and stable on Node v24.21.0?
  - Does it support WAL and transactions?
  - What is the migration and rollback path from JSON + JSONL?
  - Does it pass kill-during-write and corruption tests?
  - Performance at 10× volume.
  Report only.

## 11. WS-8 — Duplicate components (documents only)
**Deliverable:** `docs/architecture/CONSOLIDATION_PLANS.md`, one plan per item covering consumers, target, steps, data migration, tests, rollback and risks. No merges in M0.
- Memory stores: `MemoryManager` vs `ThreeLayerMemoryManager`.
- Provider stacks: `IntegrationRegistry` → `src/integrations/*` vs `ProviderConnectionManager` → `src/connection/adapters/*`; two classes named `ClaudeCodeAdapter`.
- TypeScript physics and workplace modules (test-only) vs the production browser code.
- Server vs browser recreation coordinates.
- Local skills (frozen by WS-4a; report-only loading arrives with WS-4b).

## 12. Security boundaries enforced in M0
1. Human identity = server-verified owner authentication + per-action step-up. The session token is transport protection only.
2. Grants are server-issued, server-consumed, single-use, ≤ 120 s for approvals, bound to action + target + version + content hash, with no default secrets.
3. Approvals are invalidated by any change to the approved content.
4. Approval records are append-only and hash-chained; a broken chain means fail closed.
5. Ava proposes and never approves. Governed and escalated actions require the owner.
6. External knowledge and first skill publications require the owner. Skills can't widen permissions.
7. `SecureExecutionRuntime` remains the only execution boundary. The engineering gate is human-initiated only.
8. Persistence never silently replaces data.
9. Tests can't read from or write to live data (guard + immutability test + static check).
10. Shipped skills run as `UNVERIFIED`. Security holds deny operations that depend on open findings. Skill updates and publication are frozen. Every skill invocation and outcome is audited. No skill is reported as secure because it loaded.

## 13. Sequencing
See the §17 dependency matrix for gating.

**Authorized now (no Batch A dependency):**
1. WS-6a guard preload + all-suite runner.
2. WS-6b fixtures + per-suite temp storage + switch the self-seeding suites.
3. WS-6c immutability and static tests.
4. WS-6d unit/live split.
5. WS-7a `AtomicJsonStore` (including `appendJsonl`).
6. WS-7b… per-writer migrations.
7. WS-6e historical test-data classification report and manifest.
8. WS-8 consolidation plans (documents).

**Blocked until Batch A (BUG-004, BUG-005) is completed and independently reviewed, then:**

9. WS-4a unverified-baseline controls: verification state, **central security holds in `ToolRegistry` and `SecureExecutionRuntime` (SEC-01)**, registry sealing, **deep-frozen skill definitions and read-only accessors (SEC-02)**, invocation audit, publication freeze (including `assignSkillToRole`), UI badge. It does not depend on WS-1, so it is the first item after the gate: it reduces risk without adding any approval capability. Changesets in order: 9a guarded registry + sealing; 9b runtime self-enforcement; 9c skill immutability; 9d freeze + audit; 9e UI badge.
9f. BUG-033: migrate `WorkerAgent`'s direct tool calls to `ToolExecutionService`, after the per-call permission inventory (§7.6, design item 4).
10. WS-1a `TrustedExecutiveAuth`: secrets, action enum, version and content binding (BUG-028, BUG-032).
11. WS-1b `OwnerAuthService` + CLI enrollment.
12. WS-1c `ApprovalService` + audit chain + decide API + UI.
13. WS-1d remove client-supplied grants, approvers and the test shortcut (BUG-029).
14. WS-3 learning promotion.
15. WS-4b verification lifecycle transitions beyond `TESTED`, and governed publication (lifts the freeze only through the governed path).
16. WS-5 engineering gate (after BUG-027 and BUG-007/008).
17. WS-2 Ava governed actions (after BUG-006 and BUG-007/008).

## 14. Acceptance criteria and regression tests
| WS | Tests (written first; must fail before the change) | Acceptance |
|---|---|---|
| WS-1 | `phaseM0_owner_auth.test.ts`: enrollment only through the CLI (no HTTP route); login success and failure; lockout; cookie flags; session expiry; logout; re-enrollment invalidates sessions and pending approvals. `phaseM0_approvals.test.ts`: decide requires transport token + owner session + fresh step-up; Ava and any agent principal rejected; requester ≠ approver; client-supplied `approverId` / `grant` ignored; grant single-use, ≤ 120 s, bound to action, target, version and hash; **content change invalidates pending and approved-not-executed requests**; consumption mismatch refused; no default secret; audit chain verifies and a tampered chain fails closed | All pass; route-table auth test extended to `/api/owner/*`, `/api/approvals/*` |
| WS-2 | `phaseM0_ava_governed_actions.test.ts`: governed actions create requests and change nothing until approved; model-supplied approver ignored; meeting decisions: each operational category passes; each sensitive class escalates via category **and** via content screen; missing category escalates; escalated decisions create no task until approved | All pass |
| WS-3 | `phaseM0_learning_promotion.test.ts`: internal Tier 1 auto-promotes; external and legacy create requests; Tier 3 owner-only; approval invalidated when the proposal changes; rollback governed | All pass |
| WS-4a | `phaseM0_skill_baseline_controls.test.ts`:
<ul><li>All 12 shipped skills load with `verificationState = UNVERIFIED`.</li><li>Their definitions and role permissions match the baseline `contentHash` (no permission change).</li><li>Each hold H-005, H-027, H-007, H-008 and H-006 denies its operation, with an audited hold ID.</li><li>The same tools still work for in-workspace and in-scope operations.</li><li>`skill_selected`, `skill_tool_call` and `skill_outcome` audit events are emitted with the required fields.</li><li>`registerSkill` (new ID or changed hash), `pinVersion` and enabling a disabled skill are rejected while frozen; disabling still works.</li><li>Tier 2 promotion fails closed with an audited "publication frozen" result.</li><li>Read APIs expose `verificationState`.</li><li>No API or report returns a state beyond `UNVERIFIED` without evidence records.</li></ul> `phaseM0_skill_inventory.test.ts`: inventory records every §7.2 field, with `loadable` and `verificationState` kept separate | All pass; owner-reviewed inventory report; UI shows the UNVERIFIED badge (visual QA capture) |
| WS-4b | `phaseM0_skill_lifecycle.test.ts`: transitions only with the required evidence; content change or a new dependency finding returns the skill to `UNVERIFIED`; `APPROVED` only through an owner grant bound to version and hash; per-skill independence. `phaseM0_skill_publication.test.ts`: unknown tool rejected; permission widening rejected; first publication needs the owner; minor version → lead review; lint blocks; local packs load as disabled drafts; the freeze is lifted only through the governed path | All pass |
| WS-5 | `phaseM0_engineering_gate.test.ts`: characterization first, with the ponytail skill **mocked** through the injected registry (ARCH-02); Boss decision requires a grant bound to the submission hash; caller boolean rejected; sandbox unavailable blocks; with the real frozen registry and the skill unpublished, the gate fails closed | All pass |
| SEC-01 | `phaseM0_tool_enforcement.test.ts`: every hold denied on paths P1, P2, P2′, P3 and P4; registry sealed (P5); static path checks; legitimate operations work on every path | All pass |
| SEC-02 | `phaseM0_skill_immutability.test.ts`: top-level and nested mutation through every accessor has no effect; `DEFAULT_SKILLS` frozen; mutators (including `assignSkillToRole`) rejected; `disableSkill` works; read-only consumers unchanged | All pass |
| SEC-03 | `phaseM0_audit_secret_masking.test.ts`: after login, step-up decisions and logout, scan `governance_audit.jsonl`, `skill_audit.jsonl`, `approval_requests.json`, captured console output and error responses for the raw owner session ID, the BUG-001 transport token, the passphrase and TOTP codes. None present. `ownerSessionHash` matches the server's SHA-256 of the domain-prefixed ID and is stable within one session. Presenting the hash as a cookie fails authentication. | All pass |
| WS-6 | Runner self-test (forced-failing suite: later suites still run, exit ≠ 0); guard test; **live-data immutability test**; static no-live-data test; suites pass with an empty `data/` | `npm test` reports every suite; manifest unchanged |
| WS-7 | Per writer: truncated file quarantined, never replaced; kill-during-write leaves valid JSON | All migrated writers covered |
| Global | `tsc --noEmit` exit 0; per-suite and aggregate results; BUG-014 confined to `test:live` | Independent review GO |

**Existing tests requiring approved, stricter updates** (before/after assertion diffs in each changeset):
- **Approver IDs:** `phaseB_hr`, `phaseC_intake`, `phaseD_delegation`, `phaseI_production_readiness`, `phaseR_continuous_learning`, `phaseR1_learning_verification`.
- **Grant APIs:** `phaseQ_headcount_skills`, `phaseQ1_security_governance`, `phaseQ2_secure_runtime_auth`.
- **Direct governed actions:** `phaseG_operations`, `phaseJ_conversational_assistant`, `phaseI_production_readiness`, `phaseM1_live_verification`.
- **Runner and self-seeding:** `run-all-tests.ts`, M1, R, Q2, P.

## 15. Resolved decisions and remaining risks
| Item | Resolution |
|---|---|
| Q1 human identity | **D-1:** server-verified owner authentication + step-up + immutable records (§4) |
| Q2 meeting decisions | **D-2:** operational within policy; escalation rule (§5.1) |
| Q3 runner workaround | **D-3:** replaced by fixtures and per-suite temp storage; immutability test (§9) |
| Q4 built-in skills | **D-4 (final, rev 3):** all 12 operational and marked `UNVERIFIED`; holds deny sensitive operations with open findings; audit invocation and outcome; freeze updates and publication; per-skill lifecycle `UNVERIFIED → SECURITY_REVIEW → TESTED → APPROVED → VERIFIED`; loading ≠ security (§7.2–7.5) |

| Risk | Handling |
|---|---|
| Passphrase loss | Local CLI re-enrollment (audited; invalidates sessions and pending approvals) |
| Single owner = single point of approval | Accepted for M0; delegate roles are future work |
| Step-up friction | Only for human-tier decisions; batch view for review, but each decision is still confirmed individually |
| Content-screen false positives in meeting decisions | Escalation is safe by default; the term list is versioned and owner-tunable |
| Large test churn (13+ suites) | One changeset per group; assertion diffs reviewed |
| Batch A completion outside this session | Hard gate in §17 |

## 16. M0 exit criteria
1. Batch A fixed and independently reviewed; Batch B items in §3 fixed.
2. WS-1 to WS-7 acceptance tests pass; `tsc` exit 0; aggregate and per-suite results reported; live-provider failures isolated and explained.
3. Live-data immutability test passes; guard log empty.
4. Inventory, data classification and consolidation reports delivered; no historical data modified or deleted.
5. Register updated (BUG-027 to BUG-032) with final statuses.
6. Independent Antigravity review: **GO**.

---

## 17. Final implementation dependency matrix

**Legend:** ● hard prerequisite (cannot start before it is done and reviewed) · ◐ needed before the workstream's *exit* (may start earlier) · — none.

| Workstream ↓ / Prerequisite → | Authorized now? | Batch A review (BUG-001–003) | BUG-004 | BUG-005 | BUG-027 | BUG-006 | BUG-007/008 | BUG-009 | BUG-011 | BUG-032 | WS-6 (fixtures/guard) | WS-7 (atomic store) | WS-1 (owner/approvals) | WS-3 | WS-4a | WS-4b |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **WS-6** Test isolation + fixtures | ✅ yes | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — |
| **WS-6e** Historical data classification | ✅ yes | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — |
| **WS-7** Safe-write helper + migration | ✅ yes | — | — | — | — | — | — | — | — | — | ◐ | — | — | — | — | — |
| **WS-8** Consolidation plans (docs) | ✅ yes | — | — | — | — | — | — | — | — | — | — | — | — | — | — | — |
| **WS-4a** Unverified-baseline skill controls | ⛔ blocked | ● | ● | ● | ◐ | ◐ | ◐ | — | — | — | ● | ● | — | — | — | — |
| **WS-1** Owner auth + approvals + grant binding | ⛔ blocked | ● | ● | ● | — | — | — | ◐ | ◐ | (delivers) | ● | ● | — | — | — | — |
| **WS-3** Learning promotion | ⛔ blocked | ● | ● | ● | — | — | — | — | — | ● | ● | ● | ● | — | — | — |
| **WS-4b** Skill lifecycle + publication | ⛔ blocked | ● | ● | ● | ◐ | — | ◐ | ◐ | — | ● | ● | ● | ● | ◐ | ● | — |
| **WS-5** Engineering-gate integration | ⛔ blocked | ● | ● | ● | ● | — | ● | — | — | ● | ● | ● | ● | — | ● | ◐ (tests mock the ponytail skill; **production gate operation requires WS-4b publication of `eng:ponytail-discipline`**, ARCH-02) |
| **WS-2** Ava governed actions | ⛔ blocked | ● | ● | ● | — | ● | ● | ◐ | — | ● | ● | ● | ● | — | ● | — |

For WS-4a, ◐ on BUG-027, BUG-006 and BUG-007/008 means the matching holds (H-027, H-006, H-007/H-008) are implemented *as part of* WS-4a and lifted only when those findings are verified fixed.

**Readings:**
- **Authorized and startable now:** WS-6, WS-6e, WS-7, WS-8 (test infrastructure, persistence helper, data classification report, documentation). None depends on Batch A.
- **Blocked until Batch A (BUG-004, BUG-005) is completed and independently reviewed, per owner instruction:** WS-4a, WS-1, WS-3, WS-4b, WS-5, WS-2.
- **First after the gate: WS-4a.** It only restricts (holds, freeze, audit, labels), needs no approval capability, and protects the 12 operational `UNVERIFIED` skills while the remaining findings are open.
- **Additional Batch B gates:**
  - WS-2 needs BUG-006 and BUG-007/008.
  - WS-5 needs BUG-027 and BUG-007/008.
  - The per-skill lifecycle exit from `UNVERIFIED` (WS-4b) depends on the specific findings each skill's tools are held for (§7.5).
- **BUG-032** is delivered by WS-1 (§4.4–4.5). Every workstream that consumes approvals (WS-3, WS-4b, WS-5, WS-2) requires it.
- **Critical path:** Batch A completion and review → WS-4a → WS-1 (including BUG-032) → (WS-3 ∥ WS-4b) → WS-5, with WS-2 after BUG-006 and BUG-007/008. WS-6 and WS-7 should land first because every later workstream relies on hermetic tests and atomic persistence.
- **BUG-033** (`WorkerAgent` direct tool execution) is covered by WS-4a's central holds and audit from changeset 9a onward. Its full fix (9f, migration to `ToolExecutionService`) has the same Batch A gate as WS-4a and should land before WS-5, which relies on governed tool execution.
- **WS-5 production operation** also requires WS-4b's publication of `eng:ponytail-discipline` (ARCH-02). Until then, its tests use a mocked skill dependency and the production gate fails closed.

---

## 18. Independent review findings and resolution status

**Review:** Antigravity, independent review of revision 3, verdict **APPROVED WITH CONDITIONS**. Resolution status reflects *planning* only. Every item is implemented and verified later, in the stated workstream, after the Batch A gate.

| ID | Finding (summary) | Verification against the code (rev 4) | Resolution in plan | Sections changed | Status |
|---|---|---|---|---|---|
| SEC-01 | Security holds must be enforced centrally at `ToolRegistry.execute(toolName, params)`; `WorkerAgent` must not bypass them; audit all direct invocation paths; regression tests per path | **Confirmed and extended.** `WorkerAgent` calls `ToolRegistry.execute` directly at 9 sites (bypassing permissions, skill boundary, scope and execution records). Also found: direct `UiUxSearchTool` instantiation in `DesignIntelligenceService`; 3 direct `SecureExecutionRuntime.executeCommand` callers; public `ToolRegistry.register` allows runtime replacement. | Guarded registry (holds on every path, including `get()`), registry sealing, sandbox self-enforcement, `DesignIntelligenceService` routed through the registry, BUG-033 migration of `WorkerAgent` to `ToolExecutionService`; per-path dynamic tests plus static path checks | §7.4 row 2, **§7.6 (new)**, §13 (9a/9b/9f), §14 (SEC-01 row), §3 (BUG-033), §17 readings | **Addressed in plan**; awaiting Antigravity confirmation |
| SEC-02 | Recursively freeze baseline `SkillDefinition` objects; `getSkill` must not expose mutable references; include `assignSkillToRole` in the freeze; test top-level and nested mutation; keep read-only access | **Confirmed.** Definitions stored and returned by reference (including shared `DEFAULT_SKILLS`); in-place mutation at L131–132, L222–230, L259, L285, L297, L305; `assignSkillToRole` not in the rev 3 freeze list. | Deep-frozen structured clones; `DEFAULT_SKILLS` frozen; runtime state moved to registry maps; frozen views from all accessors; `assignSkillToRole` and other mutators rejected while frozen; `disableSkill` allowed; no test mode | §7.4 row 5, **§7.7 (new)**, §13 (9c), §14 (SEC-02 row) | **Addressed in plan**; awaiting Antigravity confirmation |
| SEC-03 | Replace `ownerSessionId` in audit records with `ownerSessionHash` (server-side SHA-256); never persist the raw bearer token; verify logs reveal no reusable credentials; keep session correlation | Applies to the rev 3 design (§4.4 grant fields, §4.6 audit records), not to existing code | `ownerSessionHash = SHA-256("office-owner-session:v1:" + id)` in audit records and grants; raw session ID, transport token, passphrase and TOTP never persisted or logged; hash is non-authenticating; log-scan test | §4.4, §4.6, §14 (SEC-03 row) | **Addressed in plan**; awaiting Antigravity confirmation |
| ARCH-01 | Clarify that tool-level remediation is tracked through the security-hold table and independent review status, not dynamic AST hashing | Clarification of the rev 3 lifecycle rule ("new finding affecting a dependency") | Skill `contentHash` covers definitions only; holds plus register and review records drive invalidation and eligibility; adding a hold demotes, lifting a hold makes a skill eligible (never promotes); AST hashing explicitly rejected, with rationale | §7.3 rules | **Addressed in plan**; awaiting Antigravity confirmation |
| ARCH-02 | `EngineeringReviewService` tests must mock `loadPonytailDiscipline` until WS-4b publishes `eng:ponytail-discipline` | **Confirmed.** `loadPonytailDiscipline` (L352) calls `discoverLocalSkills` and `hydrateSkill`; callers use `assignSkillToRole` (L404). Both are frozen under WS-4a and SEC-02. | Tests inject a frozen ponytail definition through the existing `options.skillRegistry` (or stub the loader); the production registry is never unfrozen; the production gate fails closed until WS-4b; dependency recorded in the matrix | §8 item 1, §14 (WS-5 row), §17 (WS-5 row and readings) | **Addressed in plan**; awaiting Antigravity confirmation |

**Unchanged by this revision:** the authorization boundary (WS-6, WS-6e, WS-7 and WS-8 authorized; all others blocked behind Batch A), the owner decisions D-1 to D-4, and the exit criteria (§16), which now also include the five tests above via §14.
