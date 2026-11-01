# Modular Skill Registry Architecture

## 1. Core Architectural Separation

A fundamental design requirement is maintaining a strict separation between instructions, agent definitions, live runtime execution, and persistent evidence records:

```mermaid
flowchart TD
    SD["Skill Definition (Static & Modular)<br/>• ID, department, capabilities<br/>• Allowed tools, contracts, evidence rules<br/>• Instructions & 'Never' constraints"]
    AD["Agent Definition (Org Profile)<br/>• ID, name, role level, department<br/>• Static skills array, permissions"]
    AR["Agent Runtime Instance<br/>• In-memory agent loop, vitals<br/>• Active task execution, timeouts"]
    TE["Task & Evidence Records (Persistent)<br/>• Task, subtasks, deliverables<br/>• ToolExecutionRecords, TaskEvidence"]
    
    SD -->|"Matched & loaded for"| AR
    AD -->|"Instantiated as"| AR
    AR -->|"Executes & produces"| TE
```

| Component | Responsibility | Mutability | Lifecycle |
|---|---|---|---|
| **Skill Definition** (`SkillDefinition`) | Declarative specification of how a capability is executed, its allowed tools, input/output contracts, and evidence thresholds. | Immutable | Version-controlled in code or `SKILL.md` files. |
| **Agent Definition** (`AgentProfile`) | Represents an employee persona, department affiliation, seniority, role level, and capability endorsements. | Persistent | Stored in `data/company_org.json`. |
| **Agent Runtime Instance** (`WorkerAgent`) | Live execution process assigned to execute a task using allowed tools, subject to timeouts and budgets. | Ephemeral | Active only during task execution. |
| **Task & Evidence Records** (`Task`, `TaskEvidence`) | Ground-truth historical records of initiatives, deliverables, tool logs, and independent review sign-offs. | Persistent | Stored in `data/tasks.json` and `data/tool_executions.json`. |

---

## 2. Skill Definition Contract

Every skill registered in the system adheres to a typed, verifiable contract (`SkillDefinition`):

```typescript
export interface SkillAuthority {
  name: string;
  url: string;
  authorityFor: string;
  licenseNotice: string;
}

export interface SkillOutputContract {
  format: 'markdown' | 'json' | 'code' | 'raw';
  requiredSections: string[];
}

export type SkillRiskClassification = 'low' | 'medium' | 'high' | 'critical';
export type SkillApprovalRequirement = 'none' | 'lead_approval' | 'executive_approval' | 'independent_qa';
export type SkillEvidenceType = 'artifact' | 'execution' | 'qa_approval' | 'none';

export interface SkillDefinition {
  id: string; // Lowercase-hyphenated, e.g. 'secops:threat-modeling'
  name: string;
  description: string; // Comprehensive description (>80 chars) for trigger matching
  department: Department;
  role: string; // Specialist role title
  triggers: string[]; // Keyword and pattern triggers
  requiredCapabilities: string[]; // Capability tags for workforce matching
  allowedTools: string[]; // Strictly bounded tool permissions
  inputContract?: Record<string, any>;
  outputContract: SkillOutputContract;
  requiredEvidence: SkillEvidenceType;
  riskClassification: SkillRiskClassification;
  approvalRequirements: SkillApprovalRequirement;
  version: string;
  provenance: string;
  license: string;
  attribution: string;
  authorities?: SkillAuthority[];
  instructions?: string;
  neverConstraints?: string[];
}
```

---

## 3. Capability Matching and Task Routing

When a request arrives (e.g. from the user or Ava), task routing is conducted through `SkillRegistry`:

1. **Deterministic Trigger & Capability Match**:
   - `SkillRegistry.matchSkillsForTask(title, description, department?)`:
   - Computes confidence scores based on keyword presence, department alignment, and capability tags.
   - Detects ambiguous tasks when multiple departments claim overlapping keywords.
2. **Specialist Selection**:
   - Matches the winning skill's `requiredCapabilities` against the employee roster in `OrgChart`.
   - Selects the specialist worker best qualified for the task.
3. **Execution Gating & Tool Enforcement**:
   - Restricts tool invocations in `ToolExecutionService` to `skill.allowedTools`. Any attempt by an agent to execute unauthorized tools is rejected.
4. **Evidence & Review Invariants**:
   - If `skill.approvalRequirements === 'independent_qa'`, the deliverable cannot reach `proven` status without review sign-off by a designated independent reviewer (`author !== reviewer`).

---

## 4. SKILL.md Markdown Compatibility

The architecture supports both programmatic TypeScript definitions and standard Markdown `SKILL.md` files:
- Parsed via `SkillRegistry.loadFromMarkdown(content, defaultDept)`:
  - Extracts YAML frontmatter (`name`, `description`).
  - Validates lowercase-hyphenated format.
  - Validates description length (minimum 80 characters).
  - Extracts `# Instructions`, `## Scoping`, and `## Never` sections.
  - Frontmatter cannot declare active testing tools, command execution (`command_runner`), or wildcard `*`.

---

## 5. Security & Governance Invariants (Phase Q.1 Hardening)

1. **Reviewer-Class Restrictions**:
   - Strictly read-only: permanently blocked from active security testing tools (`port_scan`), shell execution (`command_runner`), and mutating file/git operations (`file_system` write/delete, `git_ops` branch/commit).
   - Restricted to explicit read-only tools whitelist: `['file_system', 'code_audit', 'dns_recon', 'web_search', 'git_ops', 'read_file', 'grep_search', 'file_search', 'architecture_query']`.
   - Cannot author security findings (`FindingsService.createFinding` rejects reviewer authors).
   - Cannot authorize engagements (`EngagementService.authorizeEngagement` rejects reviewer approvers).
   - Reviewer identity anti-impersonation: callers cannot submit reviews claiming another reviewer's identity.

2. **Skill Tool Permission Boundaries & Fail-Closed**:
   - Bounded tools: when a task requires a skill, `ToolExecutionService` verifies that the invoked tool is explicitly declared in `skill.allowedTools`.
   - Fail-closed: if `task.requiredSkillId` references an unknown/unregistered skill, tool execution is blocked with `Unknown Skill: Required skill ... is not registered in SkillRegistry. Execution failed closed.`
   - No wildcards: skills cannot specify `*` in `allowedTools`. Concrete approved tools must be declared.
   - Canonical normalization: tool names are normalized (`.trim().toLowerCase()`) and checked against prototype pollution and unapproved aliases.

3. **Operational Authorization vs. Independent QA**:
   - Active testing tools (`port_scan`, active probes) strictly require an authorized engagement (`status === 'authorized'` and `activeTestingAuthorized === true`).
   - Active testing cannot be executed standalone without an authorized engagement.
   - Independent QA review verifies evidence after execution and cannot grant operational authorization.
   - Critical malware analysis (`secops:malware-analysis`) is restricted to static analysis tools (`file_system`, `code_audit`, `web_search`) and blocked from executing live binaries via shell commands.

4. **Executive Escalation & Anti-Spoofing**:
   - Non-overrulable blocking reviewer findings: rejected reviews transition tasks to `blocked` status and prevent worker/lead completion.
   - Resolving blocking findings requires exact Chief Executive identity (`verifiedBy === 'mgr-ava'`). Substring matches (e.g. `fake-mgr-ava`) are strictly rejected.
   - Unauthenticated or spoofed callers cannot resolve blocking findings.
   - Unblocking a blocked task via `unblockTask` requires Chief Executive authorization if unresolved blocking reviewer findings exist.


