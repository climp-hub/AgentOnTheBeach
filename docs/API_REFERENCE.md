# Verified API Reference

This document provides the verified reference for all REST API endpoints and WebSocket events exposed by the backend in [`src/server/server.ts`](../src/server/server.ts) and [`src/server/ws.ts`](../src/server/ws.ts).

---

## 1. Executive Manager & Assistant APIs

### `POST /api/manager/interact`
Engages Manager Ava in multi-turn conversation or executive dispatch.
- **Request Body**:
  ```json
  {
    "query": "Review the code in auth.py for SQL injection",
    "sessionId": "boss-primary"
  }
  ```
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "speech": "I have completed a static review of auth.py. No raw string concatenations were found.",
    "fullContent": "### Static Analysis Findings\n- Parameterized queries utilized\n- Input sanitization verified",
    "reasoning": "Completed static source code audit without requiring intrusive penetration testing.",
    "assistantResponse": {
      "version": "1.0",
      "responseType": "conversational_response",
      "intentCategory": "code_security_review",
      "speech": "...",
      "fullContent": "..."
    },
    "actionExecuted": null,
    "sessionId": "boss-primary",
    "state": { /* CompanyExecutiveState */ }
  }
  ```

### `GET /api/assistant/sessions`
Lists all persisted conversation sessions.
- **Response** (`200 OK`): `ConversationSession[]`

### `GET /api/assistant/sessions/:id`
Retrieves a single conversation session with full message history.
- **Response** (`200 OK`): `ConversationSession`

### `POST /api/assistant/sessions/:id/clear`
Clears message history for a specific session.
- **Response** (`200 OK`): `{ "success": true, "session": { ... } }`

### `GET /api/company/state`
Returns aggregated firm telemetry including current IST schedule, vitals, active engagements, tasks, and proposals.
- **Response** (`200 OK`): `CompanyExecutiveState`

### `GET /api/proposals`
Returns pending executive authorization proposals awaiting Boss decision.
- **Response** (`200 OK`): `ExecutiveProposal[]`

---

## 2. Formal Engagements & Scope APIs

### `GET /api/engagements`
Lists all security testing engagements.
- **Query Params**: `?status=active|passive|pending_authorization|completed`
- **Response** (`200 OK`): `Engagement[]`

### `POST /api/engagements`
Creates a new client engagement with formal testing scope.
- **Request Body**:
  ```json
  {
    "clientName": "Acme Corp",
    "title": "Q3 Infrastructure Assessment",
    "department": "Security Operations",
    "allowedTargets": ["api.acme.corp", "198.51.100.5"],
    "excludedTargets": ["192.168.1.1", "billing.acme.corp"],
    "activeTestingApproved": false
  }
  ```
- **Response** (`201 Created`): `Engagement`

### `POST /api/engagements/:id/authorize`
Boss authorization to activate active security testing or confirm scope.
- **Request Body**:
  ```json
  {
    "activeTestingApproved": true,
    "notes": "Approved for authorized port scanning and HTTP probing."
  }
  ```
- **Response** (`200 OK`): `Engagement`

### `POST /api/engagements/:id/delegate`
Instructs the assigned Department Project Lead to decompose the engagement into tasks.
- **Response** (`200 OK`): `{ "success": true, "taskCount": 4, "tasks": [...] }`

### `POST /api/engagements/:id/report`
Compiles findings and tool execution evidence into a final deliverable report.
- **Response** (`200 OK`): `{ "success": true, "deliverablePath": "workspace/.../deliverable.md", "content": "..." }`

---

## 3. Tasks & Dependency DAG APIs

### `GET /api/tasks`
Lists tasks across the company.
- **Query Params**: `?department=...&status=...&engagementId=...`
- **Response** (`200 OK`): `Task[]`

### `POST /api/tasks`
Creates a single ad-hoc task.
- **Request Body**:
  ```json
  {
    "title": "Analyze PCAP network dump",
    "description": "Examine Wireshark capture for beaconing activity",
    "department": "Security Operations",
    "priority": "high",
    "dependsOn": []
  }
  ```
- **Response** (`201 Created`): `Task`

### `GET /api/tasks/:id/dependencies`
Evaluates dependency prerequisites for a task.
- **Response** (`200 OK`):
  ```json
  {
    "taskId": "task-492",
    "dependenciesMet": false,
    "unresolvedDependencies": ["task-490"],
    "canExecute": false
  }
  ```

### `PATCH /api/tasks/:id/status`
Updates task execution status. Valid transitions: `pending -> in_progress -> review -> completed / blocked`.
- **Request Body**: `{ "status": "completed" }`
- **Response** (`200 OK`): `Task`

---

## 4. Attributable Tool Execution APIs

### `GET /api/tools`
Lists registered tools in `ToolRegistry` with metadata, required roles, and safety flags.
- **Response** (`200 OK`): `ToolDefinition[]`

### `POST /api/tools/execute`
Executes an approved security tool with role and scope enforcement.
- **Request Body**:
  ```json
  {
    "employeeId": "lead-marcus",
    "toolName": "http_probe",
    "toolParams": { "url": "https://example.com" },
    "engagementId": "eng-101",
    "taskId": "task-202"
  }
  ```
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "executionId": "exec-91823",
    "tool": "http_probe",
    "output": "### HTTP Inspection: https://example.com [Status: 200 OK]...",
    "error": null,
    "durationMs": 142
  }
  ```
- **Error Response** (`403 Forbidden` if SSRF or out-of-scope):
  ```json
  {
    "success": false,
    "error": "Destination \"169.254.169.254\" is prohibited (link-local or cloud metadata endpoint)."
  }
  ```

---

## 5. Findings & Independent QA APIs

### `GET /api/findings`
Lists security vulnerability findings.
- **Response** (`200 OK`): `Finding[]`

### `POST /api/findings`
Drafts a new finding linked to an engagement.
- **Request Body**:
  ```json
  {
    "engagementId": "eng-101",
    "authorId": "worker-elena",
    "title": "Missing HTTP Strict-Transport-Security (HSTS)",
    "description": "The web application does not transmit the Strict-Transport-Security header.",
    "severity": "medium",
    "cvssScore": 5.3,
    "cweId": "CWE-319",
    "affectedTarget": "https://example.com",
    "evidence": "Observed via http_probe execution exec-91823"
  }
  ```
- **Response** (`201 Created`): `Finding`

### `POST /api/findings/:id/review`
Independent peer review of a finding. **Strict rule**: Author cannot review their own finding.
- **Request Body**:
  ```json
  {
    "reviewerId": "lead-marcus",
    "status": "accepted",
    "reviewNotes": "Verified evidence against probe output. Valid finding."
  }
  ```
- **Response** (`200 OK`): `Finding`
- **Error Response** (`400 Bad Request` if author reviews self):
  ```json
  {
    "error": "Independent QA violation: author cannot review own finding."
  }
  ```

---

## 6. HR & Dynamic Recruitment APIs

- `GET /api/hr/requests`: Lists hiring requisitions.
- `POST /api/hr/requests`: Opens a new hiring requisition.
- `GET /api/hr/candidates`: Lists sourced candidates.
- `POST /api/hr/candidates/:id/evaluate`: Runs technical evaluation against role criteria.
- `POST /api/hr/requests/:id/decide`: Boss decision (`approved` or `rejected`).
- `POST /api/hr/candidates/:id/hire`: Completes hire, adds agent to `OrgChart`, assigns workstation.
- `POST /api/hr/onboarding/:agentId/complete`: Finishes agent onboarding process.

---

## 7. WebSocket Streaming (`/ws`)

The WebSocket server provides real-time bi-directional messaging on the same HTTP server port.

### Connection Handshake
Upon connecting, the server transmits greeting and the last 10 events:
```json
{
  "type": "connected",
  "message": "Connected to Agent Office Real-Time Telemetry Stream",
  "recentEvents": [ /* OfficeEvent[] */ ]
}
```

### Event Streaming (`office_event`)
Broadcast whenever tasks, meetings, agent activities, or tool runs occur:
```json
{
  "type": "office_event",
  "payload": {
    "id": "evt-81273",
    "type": "tool:executed",
    "timestamp": "2026-10-09T16:15:00.000Z",
    "message": "Marcus Vance executed http_probe for task-102",
    "data": {
      "employeeId": "lead-marcus",
      "toolName": "http_probe",
      "success": true
    }
  }
}
```

### Ping / Pong Heartbeat
Clients can send:
```json
{ "type": "ping" }
```
Server responds with:
```json
{ "type": "pong", "timestamp": "2026-10-09T16:15:01.000Z" }
```

---

## 7. Integrations Hub & Model Routing APIs (Phase K)

### `GET /api/integrations`
Retrieves live health status, diagnostics, and configurations for all registered integration adapters (`opencode`, `claude_code`, `omnirouter_gateway`). Plaintext credentials are automatically masked.
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "integrations": [
      {
        "id": "opencode",
        "displayName": "OpenCode Agent Runtime",
        "health": {
          "status": "available",
          "version": "1.18.35",
          "authenticated": true,
          "authMethod": "local_cli_credentials",
          "message": "OpenCode CLI 1.18.35 ready with 4 discovered models",
          "modelCount": 4,
          "lastCheckedAt": "2026-10-09T17:30:00.000Z",
          "latencyMs": 45
        },
        "config": {
          "id": "opencode",
          "enabled": true,
          "authType": "local_daemon",
          "hasCredentials": false,
          "maskedApiKey": ""
        }
      }
    ]
  }
  ```

### `POST /api/integrations/:id/test`
Runs an end-to-end diagnostic connectivity test for a specific integration adapter.
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "result": {
      "success": true,
      "message": "OpenCode CLI 1.18.35 ready with 4 discovered models",
      "latencyMs": 42
    }
  }
  ```

### `POST /api/integrations/:id/config`
Updates configuration for an integration adapter. API keys are encrypted server-side using AES-256-GCM before storage.
- **Request Body**:
  ```json
  {
    "enabled": true,
    "endpoint": "http://127.0.0.1:20128/v1",
    "apiKey": "sk-secret-token"
  }
  ```
- **Response** (`200 OK`): `{ "success": true, "config": { ... } }`

### `POST /api/integrations/:id/disconnect`
Disconnects the integration adapter and purges all retained credentials from encrypted storage.
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "message": "Integration \"omnirouter_gateway\" disconnected and credentials cleared."
  }
  ```

### `GET /api/models/catalog`
Returns the normalized model catalog across all registered adapters and built-in models, classified into `free` vs `premium` tiers.
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "count": 6,
    "models": [
      {
        "providerId": "opencode",
        "modelId": "opencode/mimo-v2.6-flash-free",
        "displayName": "opencode/mimo-v2.6-flash-free",
        "tier": "free",
        "contextWindow": 128000,
        "capabilities": { "coding": true, "reasoning": true, "toolCalling": true, "vision": false },
        "pricing": { "isFree": true, "pricingSource": "OpenCode local open runtime" },
        "available": true,
        "lastDiscoveredAt": "2026-10-09T17:30:00.000Z"
      }
    ]
  }
  ```

### `GET /api/models/budget`
Returns the active model routing budget policy, caps, and month-to-date spend.
- **Response** (`200 OK`):
  ```json
  {
    "success": true,
    "budget": {
      "monthlyBudgetCents": 2500,
      "spentMonthToDateCents": 0,
      "perTaskCapCents": 200,
      "allowPremiumModels": true,
      "requireApprovalAboveCents": 100
    }
  }
  ```

### `POST /api/models/budget`
Updates budget limits and tier policy controls.
- **Request Body**:
  ```json
  {
    "monthlyBudgetCents": 5000,
    "perTaskCapCents": 300,
    "allowPremiumModels": true
  }
  ```
- **Response** (`200 OK`): `{ "success": true, "budget": { ... } }`

### `POST /api/agents/:id/model-assignment`
Assigns a preferred model profile or provider model to a specific employee without losing agent profile, tasks, or history.
- **Request Body**:
  ```json
  {
    "profile": "free_economy",
    "preferredModelId": "opencode-free",
    "provider": "opencode"
  }
  ```
- **Response** (`200 OK`): `{ "success": true, "assignment": { ... } }`


