# System Data Flow Lifecycle

This document describes the end-to-end data flow through Agent Office on the Beach, tracking information from user intake to evidence generation and signed client deliverables.

---

## 1. Complete Lifecycle Overview

```
[Boss Prompt] 
      │
      ▼
1. INTAKE & REDACTION ────────► ConversationManager + SecretRedactor
      │
      ▼
2. REASONING & VALIDATION ────► ManagerAgent (Ava) + AvaResponseValidator
      │
      ▼
3. ENGAGEMENT & DELEGATION ───► EngagementService + OfficeEngine + TeamLeadAgent
      │
      ▼
4. TASK DEPENDENCY RESOLUTION ─► TaskBoard (DAG dependency resolution)
      │
      ▼
5. ATTRIBUTABLE EXECUTION ────► ToolExecutionService + ScopeValidator + ToolRegistry
      │
      ▼
6. INDEPENDENT QA & REVIEW ───► FindingsService (author != reviewer rule)
      │
      ▼
7. DELIVERABLE COMPILATION ───► EngagementService (Markdown signed report)
      │
      ▼
8. TELEMETRY & PERSISTENCE ───► CompanyStateService + PersistenceConfig (data/*.json)
```

---

## 2. Step-by-Step Lifecycle Tracing

### Step 1: Intake & Secret Redaction
1. **Entrypoint**: Boss sends a message via `POST /api/manager/interact` or UI conversational box.
2. **Session Allocation**: Handled by [`src/core/ConversationManager.ts`](../src/core/ConversationManager.ts). If `sessionId` is omitted, defaults to `'boss-primary'`.
3. **Secret Redaction**: [`src/core/SecretRedactor.ts`](../src/core/SecretRedactor.ts) scans the prompt for:
   - Google Gemini API keys (`AIza...`)
   - Anthropic API keys (`sk-ant-...`)
   - OpenAI / OpenCode keys (`sk-...`)
   - Bearer tokens (`Bearer ...`)
   - PEM private keys (`-----BEGIN PRIVATE KEY-----`)
   - URL-embedded credentials (`user:pass@`)
4. **History Persistence**: The redacted message is appended to the session in [`data/conversations.json`](../data/conversations.json) via [`src/core/ConversationPersistence.ts`](../src/core/ConversationPersistence.ts).

### Step 2: Grounded Reasoning & Server-Side Validation
1. **Context Grounding**: `ManagerAgent` queries [`src/core/CompanyStateService.ts`](../src/core/CompanyStateService.ts) to gather current organizational context:
   - Current IST time and workday phase (`WorkdayScheduler`)
   - Active workforce count, energy, and stress vitals
   - Active engagements and incomplete tasks
   - Pending executive proposals (`pendingApprovals`)
2. **Model Invocation**: Prompt is dispatched via [`src/providers/ProviderFactory.ts`](../src/providers/ProviderFactory.ts) to the active LLM (Gemini, Anthropic, OpenCode, or Mock).
3. **Strict Validation**: The raw model output is passed to [`src/core/AvaResponseValidator.ts`](../src/core/AvaResponseValidator.ts):
   - Validates `responseType` and `intentCategory`.
   - **Policy Gate 1**: If active testing is proposed without signed Boss authorization, the action is intercepted, converted into `approval_required_operation`, and an executive proposal is logged.
   - **Policy Gate 2**: If the proposed target contains private IP addresses, loopback, or cloud metadata endpoints (`169.254.169.254`), the request is blocked and converted to `clarification_required`.

### Step 3: Formal Intake, Engagement Creation & Delegation
1. **Intake Flow**: If the Boss requests a security assessment on an external target:
   - An engagement record is created in [`src/core/EngagementService.ts`](../src/core/EngagementService.ts).
   - Scope is initialized with `allowedTargets` and `excludedTargets`.
   - Default testing mode is **Passive** (`activeTestingApproved: false`).
2. **Executive Authorization**: Active testing requires explicit authorization via `POST /api/engagements/:id/authorize`.
3. **Delegation**: When delegated (`POST /api/engagements/:id/delegate`), `OfficeEngine` assigns a Department Project Lead (e.g. `lead-marcus` for Security Operations).
4. **Task Decomposition**: `TeamLeadAgent` assesses department capacity and splits the engagement into a directed acyclic graph (DAG) of chained tasks:
   - `Task 1`: Passive Reconnaissance (DNS, WHOIS) — `status: pending`
   - `Task 2`: Service & HTTP Inspection — `dependsOn: [Task 1]`
   - `Task 3`: Vulnerability Assessment — `dependsOn: [Task 2]`
   - `Task 4`: Deliverable Compilation — `dependsOn: [Task 3]`

### Step 4: Task Execution & Attributable Tool Records
1. **Dependency Gate**: [`src/core/TaskBoard.ts`](../src/core/TaskBoard.ts) continuously checks `areDependenciesMet(taskId)`. If prerequisites are incomplete, the task remains blocked.
2. **Assignment**: Once unlocked, a specialist agent (e.g., `worker-elena`) picks up the task (`status: in_progress`).
3. **Tool Invocation**: Specialist triggers tool execution via [`src/core/ToolExecutionService.ts`](../src/core/ToolExecutionService.ts):
   - **Role Check**: Verifies employee skills and permissions (e.g., worker vs. lead).
   - **Scope Check**: [`src/core/ScopeValidator.ts`](../src/core/ScopeValidator.ts) verifies that the target matches `allowedTargets` and is not prohibited.
   - **Destination Resolution**: DNS resolution is pinned to ensure hostname resolves to a public address (preventing DNS rebinding).
   - **Execution**: The authorized tool (`HttpProbeTool`, `DnsReconTool`, `PortScanTool`, etc.) executes.
   - **Attribution**: The tool execution record (timestamp, agentId, toolName, parameters, output hash, executionId) is linked to both the task and the engagement.

### Step 4b: Model Routing & Pre-Execution Budget Gating
1. **Model Assignment**: Prior to execution, [`src/core/ModelRoutingService.ts`](../src/core/ModelRoutingService.ts) determines the assigned model based on employee-specific override, department default, or global fallback.
2. **Tier & Spend Authorization**:
   - Free tier models execute without spending limits.
   - Premium tier models require `allowPremiumModels: true` and must fall within monthly spend cap ($25 default) and per-task spend cap ($2 default).
3. **Budget Gating**:
   - If paid inference is disallowed or caps are exceeded, the task transitions to `awaiting_approval` or `blocked` on the TaskBoard.
   - Tasks never silently fall back to paid inference.

### Step 5: Independent Quality Assurance (QA)
1. **Drafting Findings**: Security specialists log suspected vulnerabilities via [`src/core/FindingsService.ts`](../src/core/FindingsService.ts).
2. **Mandatory Metadata**: Finding includes CVSS v3.1 score, CWE identifier, affected target, evidence logs, and remediation guidance.
3. **Author-Reviewer Separation Invariant**:
   ```typescript
   if (finding.authorId === reviewerId) {
     throw new Error("Independent QA violation: author cannot review own finding.");
   }
   ```
4. **Sign-off**: An authorized QA specialist or Department Lead evaluates the finding and marks it `accepted` or `rejected`.

### Step 6: Deliverable Compilation & Reporting
1. **Compilation**: Handled by `EngagementService.generateDeliverableReport(engagementId)`.
2. **Evidence Stitching**:
   - Compiles executive summary, engagement scope, and testing window.
   - Aggregates accepted findings sorted by CVSS severity.
   - Embeds attributable tool execution logs directly as forensic evidence.
3. **Persistence**: Deliverable is written as Markdown to `workspace/<engagementId>/deliverable.md` and recorded in [`data/engagements.json`](../data/engagements.json).

### Step 7: Telemetry & State Persistence
1. **Persistence Storage**: Every subsystem syncs state to JSON documents via `src/core/*Persistence.ts`:
   - `data/company_org.json`: Department structure and employee records.
   - `data/tasks.json`: Task DAG states and dependencies.
   - `data/engagements.json`: Scopes, authorizations, and deliverable metadata.
   - `data/findings.json`: Vulnerability records and peer review notes.
   - `data/tool_executions.json`: Cryptographically traceable execution logs.
   - `data/conversations.json`: Redacted conversation transcripts.
   - `data/hiring_records.json`: Recruitment requisitions and candidates.
   - `data/credentials.enc.json`: AES-256-GCM encrypted API keys and credentials.
   - `data/integration_settings.json`: Integration adapter states and configurations.
   - `data/model_routing.json`: Model assignments, spend caps, and monthly usage tracking.
2. **Real-Time Streaming**: All state modifications trigger `OfficeEvent` emissions over WebSockets ([`src/server/ws.ts`](../src/server/ws.ts)), synchronizing the 3D office visualization in real time.

