# Security Model & Threat Mitigation

This document details the security architecture, authorization boundaries, Server-Side Request Forgery (SSRF) defenses, role-based controls, and credential handling implemented across the system.

---

## 1. Scope Authorization & Testing Tiers

### 1.1 Engagement Scoping Principles
No security tool may execute against a network endpoint without an active, signed Engagement record.
- **Allowed Targets**: Explicit list of domain hostnames, IP addresses, or CIDR blocks authorized by the client.
- **Excluded Targets**: Explicit exclusion list overriding any broader subnets.
- **Scope Verification**: Every invocation of `ToolExecutionService.executeTool()` performs an evaluation against `ScopeValidator.validateTargetInScope()`.

### 1.2 Passive vs. Active Testing Boundaries
- **Default State (Passive)**: Engagements initialize in passive reconnaissance mode (`activeTestingApproved: false`). Passive tools (WHOIS, public DNS lookups, TLS cert inspection) are permitted.
- **Active Mode Gating**: Intrusive operations (port scans, fuzzing, HTTP vulnerability probes) are blocked until explicit executive authorization is granted by the Boss via `POST /api/engagements/:id/authorize`.
- **Model Output Interception**: If an LLM recommends active testing without prior authorization, [`src/core/AvaResponseValidator.ts`](../src/core/AvaResponseValidator.ts) intercepts the action, downgrades it, and logs an executive proposal instead of executing the command.

---

## 2. Defense-in-Depth SSRF & DNS Protection

Network-reaching tools (`HttpProbeTool`, `PortScanTool`, `DnsReconTool`) implement multi-layer defenses to prevent accessing private infrastructure, loopback endpoints, or cloud provider metadata services:

### Layer 1: Hostname & Prohibited Name Evaluation
[`src/core/ScopeValidator.ts`](../src/core/ScopeValidator.ts) checks for:
- Cloud metadata domains: `metadata.google.internal`, `metadata`, `instance-data`, `localhost`, `*.localhost`.
- Wildcard DNS rebinding domain providers: `*.nip.io`, `*.sslip.io` matching private IP representations.

### Layer 2: IP Representation & Obfuscation Evasion
- **Dotted-decimal IPv4**: Blocks `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `127.0.0.0/8`, `169.254.0.0/16` (link-local), `0.0.0.0/8`, multicast (`224.0.0.0/4`), and benchmark ranges (`198.18.0.0/15`).
- **IPv6**: Blocks `::1`, link-local (`fe80::/10`), unique local (`fc00::/7`).
- **Encoded Evasion**: Decodes integer IPv4 (e.g., `2130706433`) and hexadecimal formats (e.g., `0x7f000001`) into octets and evaluates them against private CIDR boundaries.

### Layer 3: DNS Resolution Binding
- Resolves hostnames via `dns.promises.lookup()` prior to dispatch.
- If a public hostname resolves to an internal or link-local IP (e.g. DNS rebinding exploit), the request is rejected before socket connection.

### Layer 4: Manual HTTP Redirect Traversal
In [`src/tools/HttpProbeTool.ts`](../src/tools/HttpProbeTool.ts):
- Automatic fetch redirects are disabled (`redirect: 'manual'`).
- The scanner inspects `Location` headers on HTTP 301, 302, 303, 307, 308 responses.
- Each redirect destination is independently resolved and passed through `ScopeValidator` before following the hop.
- Redirection chains are capped at 5 hops.

---

## 3. Role-Based Access Control (RBAC)

The firm enforces strict operational separation across roles:

| Role Level | Permitted Operations | Restricted Operations |
|---|---|---|
| **Boss (User)** | Full executive authority, signing active testing, hiring approvals, company restructuring. | N/A |
| **Manager (Ava)** | Day-to-day operations, task delegation, executive proposals, standups, drink orders. | Cannot self-approve active penetration testing. |
| **Department Lead** | Engagement work breakdown, task assignment, QA peer review of subordinate findings, tool execution. | Cannot peer-review their own authored findings. |
| **Specialist Worker** | Task execution, drafting vulnerability findings, tool runs within assigned scope. | Cannot initiate active testing without Lead/Boss sign-off. Cannot self-review findings. |

---

## 4. Credential & Secret Protection

### 4.1 Secret Redaction Pipeline
All conversation logs, user queries, and LLM context prompts pass through [`src/core/SecretRedactor.ts`](../src/core/SecretRedactor.ts) before persistent disk storage or outbound network transmission:
- Google Gemini keys: `AIza...` -> `[REDACTED_GEMINI_KEY]`
- Anthropic Claude keys: `sk-ant-...` -> `[REDACTED_ANTHROPIC_KEY]`
- OpenAI / OpenCode keys: `sk-...` -> `[REDACTED_API_KEY]`
- Bearer tokens: `Bearer ...` -> `Bearer [REDACTED_TOKEN]`
- Private Keys: `-----BEGIN ... PRIVATE KEY-----` -> `[REDACTED_PRIVATE_KEY]`
- URL credentials: `http://user:pass@host` -> `http://[REDACTED_USER]:[REDACTED_PASS]@host`

### 4.2 CredentialStore Encrypted Persistence (Phase K)
When secrets or API keys are retained via the Integrations Hub:
- **AES-256-GCM Encryption**: Secrets are encrypted using AES-256-GCM with unique initialization vectors (`iv`) and authentication tags (`tag`) before writing to `data/credentials.enc.json`.
- **Master Key Derivation**: Derived from `INTEGRATION_SECRET_KEY` environment variable (or localized cryptographic host hash).
- **Masking & Memory Decryption**: Credentials are never serialized plaintext into API payloads, logs, or backups. Client API responses only receive masked formats (`sk-a...2345`). Plaintext keys are decrypted only in memory when dispatching authorized requests.
- **Immediate Purge**: Calling `POST /api/integrations/:id/disconnect` immediately deletes the cipher record from disk and memory.

### 4.3 Bounded Workspace Execution for CLI Runtimes
When invoking `OpenCodeAdapter` or `ClaudeCodeAdapter`:
- **Workspace Isolation**: Commands are strictly restricted to subdirectories (`workspace/<taskId>`) within the project boundary.
- **Output Capping**: Subprocess stdout/stderr streams are clamped to a strict maximum of 512KB to avoid memory exhaustion attacks.
- **Process Lifecycle & Timeouts**: Managed with `AbortController` signals; spawned processes receive `SIGTERM` followed by `SIGKILL` on timeout expiration.
- **No Blanket Permission Bypasses**: Never executed with `--dangerously-skip-permissions` or arbitrary shell bypasses.

---

## 5. Threat Mitigations & Known Security Risks

| Threat Scenario | Implemented Mitigation | Residual Risk / Operational Note |
|---|---|---|
| **Prompt Injection** | Strict JSON schema parsing; server-side validation discarding unauthorized commands; grounding prompts with real telemetry. | Highly sophisticated conversational jailbreaks may alter conversational tone, but cannot bypass server-side tool execution gates. |
| **Silent Budget Drain** | `ModelRoutingService` budget gates prevent silent fallback to paid inference. Tasks pause or block on budget exhaustion. | Tasks requiring paid inference remain blocked until authorized. |
| **DNS Rebinding TOCTOU** | DNS resolution check prior to fetch request. | True socket-level IP binding requires a custom Node.js `http.Agent` with `lookup` pinning. |
| **Data Leakage in Sessions** | `SecretRedactor` applied to all incoming and outgoing messages before storing in `conversations.json`. | Sensitive target hostnames remain visible in engagements for operational reporting. |
| **Test Fixture Contamination** | Isolated ephemeral sandbox directories (`AGENT_DATA_DIR` in tmpdir) for all test suites. | Tests cannot mutate production state. |


