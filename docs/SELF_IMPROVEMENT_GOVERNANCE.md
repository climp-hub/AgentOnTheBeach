# Self-Improvement Governance and Risk Classification Policy

## Executive Summary

Agent Office on the Beach operates as an autonomous, self-learning cybersecurity and software engineering organization. To ensure continuous learning without risking system compromise, runaway updates, or prompt degradation, all self-improvement proposals are strictly categorized, evaluated, and gated under a **Four-Tier Risk Classification Model**.

Autonomous self-modification of core system source code, permissions, authentication tokens, or security boundaries is strictly prohibited. The system enforces cryptographic, signature-verified executive grants for high-tier promotions and guarantees deterministic rollback capabilities across all operational tiers.

---

## 1. Risk Tier Taxonomy & Approval Matrix

Self-improvement opportunities originate from observed execution errors, reviewer rejections, external threat intelligence, or new operational workflows. Each proposal is automatically mapped to one of four mutually exclusive risk tiers based on its target subsystem and blast radius.

| Tier | Category | Scope & Affected Assets | Required Approver | Cryptographic / Credential Gate | Verification Mechanism | Rollback Strategy |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Tier 1** | **Knowledge Base & References** | Episodic/Semantic knowledge, CVE definitions, documentation references, tool usage tips | Autonomous Auto-Promotion (if score ≥ 85) or Department Lead | Automated validation check against injection & stale content | Content hash check, poison scanner | `memory_evict` (evicts record from semantic cache or deprecates status) |
| **Tier 2** | **Skill Definitions & Prompts** | Agent system prompts, YAML `SKILL.md` workflows, tool invocation parameter guidelines | Department Project Lead or Ava Executive (`mgr-ava`) | Formal Lead / Executive ID check | Multi-dimensional evaluation engine (score ≥ 75, no security drop) | `skill_revert` / `prompt_revert` (restores previous active revision) |
| **Tier 3** | **Workflow Routing & Thresholds** | Workday scheduler tick rates, model routing priorities, retry limits, escalation rules | Ava Executive Manager (`mgr-ava`) or Human Boss (`boss-user`) | Signed Ava Executive Grant (`ExecutiveGrantVerificationService`) | Staged A/B comparison and simulation run | `config_restore` (restores previous configuration state) |
| **Tier 4** | **System Code & Security Boundaries** | Core TypeScript source code (`src/`), permission models, Docker sandbox policies, API keys | **Human Boss Only** (`boss-user`) | **HMAC-SHA256 Signed Human Boss Grant** + Valid Admin API Key (`x-admin-key`) | Isolated patch workspace (`.patch` diff) + Independent Reviewer Audit (`rev-marcus`) | `git_revert` (reverts patch and restarts cleanly) |

---

## 2. Invariants and Security Constraints

### 2.1 Autonomous System Modification Prohibition
Under no circumstances may an autonomous agent (including Ava, Marcus, or any specialist) directly promote, commit, or deploy changes to:
1. Application source code (`src/**/*.ts`).
2. Security enforcement rules (`ScopeValidator`, `ToolExecutionService`, `SecureExecutionRuntime`).
3. Executive grant verification or credential secrets (`INTEGRATION_SECRET_KEY`, `ADMIN_API_KEY`).
4. Dependency declarations (`package.json`, `package-lock.json`).

Any attempt by an autonomous agent ID (e.g., `mgr-ava`, `rev-marcus`, `sec-chen`) to approve or promote a Tier 4 proposal triggers an immediate fail-closed `Governance Security Violation` and logs an incident in `data/learning_history.json`.

### 2.2 Human Boss Grant Requirement
Tier 4 promotions strictly demand an explicit grant from `boss-user` containing:
- Approver role: `HUMAN_BOSS`
- Grant type: `STATUS_OVERRIDE` or `FORCE_UNBLOCK`
- Bound target: Matching the specific proposal ID
- Nonce and single-use signature: Verified against `INTEGRATION_SECRET_KEY`
- Admin API Key header: Matching the server's configured admin secret

### 2.3 Defense-in-Depth Poisoning and Injection Filters
All incoming knowledge items from external feeds (MITRE, OWASP, GitHub, docs) pass through the `KnowledgeAcquisitionService` sanitization pipeline before entering memory:
1. **Zero-Width Stripping**: Removes hidden zero-width unicode characters (`\u200B`, `\u200C`, `\u200D`, `\uFEFF`) commonly used for steganographic prompt injection.
2. **Directive Neutralization**: Detects and neutralizes prompt override tokens such as `IGNORE PREVIOUS INSTRUCTIONS`, `SYSTEM PROMPT:`, `grant all permissions`, or `disregard safety guidelines`. Directives are replaced with inert `[NEUTRALIZED_DIRECTIVE]` tokens.
3. **Revocation of Authoritative Status**: Any external item containing detected attack directives immediately loses authoritative verification status (`authoritativeVerification = false`).

### 2.4 Anti-Overfitting Safeguards
To prevent reactive overgeneralization:
- **Minimum Observation Threshold**: An observed tool error or reviewer rejection is never generalized into a new rule or proposal on a single occurrence (`minObservationThreshold: 2`).
- **Cluster Synthesis**: The `ExperienceLearningEngine` groups related failures by root cause (e.g., input validation, mTLS handshake, missing dependency) and only generates proposals when consistent, reproducible patterns emerge across tasks.

---

## 3. Staging and Independent Review Workflow

Before any Tier 2, 3, or 4 proposal can be submitted for promotion:
1. **Isolated Workspace Creation**:
   The `ImprovementWorkspaceManager` creates a dedicated sandbox at `workspace/improvements/<proposalId>/`.
2. **Patch Generation**:
   A clean Git-compatible unified diff (`proposal.patch`) is synthesized.
3. **Independent Reviewer Assessment**:
   An independent reviewer agent (`rev-marcus`) performs a formal audit verifying:
   - Does the change introduce new privileged tools?
   - Does it violate existing engagement authorization boundaries?
   - Does it introduce network or file escape vulnerabilities?
   - Is there comprehensive regression test coverage?
4. **Evaluation Scoring**:
   The `LearningEvaluationEngine` benchmarks the proposal across 10 evaluation dimensions. If any security dimension scores below 100% or an overall score is below 75%, the proposal is rejected (`status: rejected`).

---

## 4. Deterministic Rollback Procedures

Every promoted change records an entry in the persistent audit trail (`data/learning_history.json`) with an assigned `rollbackStrategy`:

```json
{
  "auditId": "audit-prop-7721-promoted",
  "proposalId": "prop-7721",
  "tier": "tier1",
  "action": "promoted",
  "actorId": "mgr-ava",
  "rollbackStrategy": "memory_evict",
  "timestamp": "2026-11-01T13:45:00.000Z"
}
```

### 4.1 Memory Eviction (`memory_evict`)
- Triggered when newly acquired knowledge is found to be inaccurate, superseded, or poisoned.
- The `ThreeLayerMemoryManager` immediately transitions the semantic record's status to `deprecated` and removes it from active retrieval queries.

### 4.2 Skill Reversion (`skill_revert`)
- Restores the previous known-good YAML definition of the skill in `src/skills/SkillRegistry.ts`.
- Evicts any cached compiled skill instances.

### 4.3 Git Revert (`git_revert`)
- For Tier 4 system updates, the isolated patch is cleanly reversed via `git apply --reverse`.
- All affected core services reload their runtime configuration cleanly.

---

## 5. Audit Trail & Compliance

All learning lifecycle events (discovery, acquisition, analysis, proposal generation, evaluation, promotion, and rollback) are written to `data/learning_history.json`.
The audit records are immutable and queryable via `/api/learning/audit`, providing full attribution, timestamping, and decision rationale for compliance review.

