# AI Provider Account Connection Architecture

**Agent Office on the Beach — Unified Multi-Provider Authentication & Runtime Infrastructure**  
*Phase S.0 Architectural Specification*  
*Date: November 1, 2026*  
*Status: Verified & Operational*

---

## 1. Executive Overview

Agent Office on the Beach requires a production-grade, provider-neutral architecture for connecting, authenticating, inspecting, validating, and disconnecting AI runtimes. 

Prior to Phase S.0, model providers were configured through static environment variables or fragmented CLI checks. Phase S.0 introduces the **Unified AI Provider Account Connection & Authentication Center**, establishing a standardized, secure foundation for multi-provider workforce orchestration across **Google Antigravity**, **Anthropic Claude Code**, and **SST OpenCode**.

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                                    THE HUMAN BOSS                                      │
│               (Command Center Admin / Integrations UI & REST APIs)                     │
└───────────────────────────────────────────┬────────────────────────────────────────────┘
                                            │
                                            ▼
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                              ProviderConnectionManager                                 │
│  - Central Singleton Orchestrator                                                      │
│  - Persistent Metadata & Validation Ledger (`data/provider_connections.json`)          │
│  - Lifecycle Coordination: Connect, Validate, Health Check, Disconnect                 │
└───────┬───────────────────────────────┬────────────────────────────────┬───────────────┘
        │                               │                                │
        ▼                               ▼                                ▼
┌──────────────────────┐    ┌──────────────────────┐    ┌────────────────────────────────┐
│   CredentialVault    │    │ ProviderCapability   │    │     ProviderHealthMonitor      │
│  - AES-256-GCM Store │    │       Registry       │    │  - Latency Measurement         │
│  - Secret Redaction  │    │  - Capability Matrix │    │  - Reachability Verification   │
│  - Confirmation Gate │    │  - Routing Checker   │    │  - 30s Health Check Caching    │
└──────────────────────┘    └──────────────────────┘    └────────────────────────────────┘
        │                               │                                │
        └───────────────────────┬───────┴────────────────────────────────┘
                                │
                                ▼
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                        IProviderAuthAdapter Polymorphic Core                           │
├───────────────────────────────┬────────────────────────────────┬───────────────────────┤
│    GoogleAntigravityAdapter   │       ClaudeCodeAdapter        │    OpenCodeAdapter    │
│  - agy CLI binary discovery   │  - claude CLI binary discovery │  - opencode CLI runtime  │
│  - Gemini OAuth / API Key     │  - Claude Subscription / Key   │  - Free-tier auto-auth   │
│  - Gemini 3.8/2.5 discovery   │  - Sonnet/Opus model catalog   │  - SST model catalog (48)│
│  - Subagent runner capability │  - Headless execution probe    │  - Live execution probe  │
└───────────────────────────────┴────────────────────────────────┴───────────────────────┘
```

---

## 2. Core Architectural Subsystems

### 2.1 ProviderConnectionManager (`src/connection/ProviderConnectionManager.ts`)
The `ProviderConnectionManager` is the central control point for all AI provider integrations:
- **Registry Management**: Holds instances of all registered `IProviderAuthAdapter` implementations.
- **Account Summary Aggregation**: Calls each adapter's `getAccountInfo()` to compile unified status, version, account identifier, model count, and capabilities.
- **Persistent Validation Ledger**: Records connection validation results (timestamp, latency, target model ID, provider identity) to `data/provider_connections.json` via `PersistenceConfig`.
- **Cache Invalidation**: Automatically clears health check caches upon credential updates or explicit disconnects.

### 2.2 IProviderAuthAdapter Contract (`src/connection/types.ts`)
Every supported AI runtime implements a strict, typed contract:
```typescript
export interface IProviderAuthAdapter {
  readonly id: ProviderId;
  readonly displayName: string;
  readonly description: string;
  readonly supportedAuthTypes: ('api_key' | 'oauth_cli' | 'local_runtime' | 'environment')[];

  detectInstallation(): Promise<{ installed: boolean; version?: string; path?: string }>;
  checkAuthStatus(): Promise<{ authenticated: boolean; authMethod?: string; accountIdentifier?: string; message?: string }>;
  initiateAuth(options?: InitiateAuthOptions): Promise<InitiateAuthResult>;
  retrieveAvailableModels(): Promise<DiscoveredModel[]>;
  retrieveCapabilities(): ProviderCapabilities;
  validateConnection(options?: { live?: boolean; timeoutMs?: number }): Promise<ProviderValidationResult>;
  disconnect(options?: { confirmRevoke?: boolean }): Promise<{ success: boolean; message: string }>;
  getAccountInfo(): Promise<ProviderAccountInfo>;
}
```

### 2.3 ProviderCapabilityRegistry (`src/connection/ProviderCapabilityRegistry.ts`)
Maintains an immutable capability matrix for each AI runtime across eight standardized dimensions:
1. `coding`: Multi-file codebase modification and AST transformations.
2. `reasoning`: Multi-step architectural analysis and deep problem decomposition.
3. `toolCalling`: Structured JSON tool definitions, execution, and output assimilation.
4. `subagentExecution`: Spawning, monitoring, and delegating to child agents.
5. `vision`: Processing visual artifacts (screenshots, UI diagrams, architectural schemas).
6. `streaming`: Real-time token streaming and incremental output generation.
7. `structuredOutput`: Schema enforcement (JSON Schema / Zod constraint output).
8. `costAccounting`: Explicit per-request token metrics and USD expenditure tracking.

### 2.4 CredentialVault (`src/connection/CredentialVault.ts`)
A hardened security layer sitting in front of `CredentialStore`:
- **Format Validation**: Rejects malformed keys before they can reach filesystem storage (e.g. enforcing `sk-ant-` prefix and length minimums for Anthropic).
- **Zero-Exposure Masking**: Returns only redacted representations (`sk-ant-...90`) to UI callers.
- **Confirmation Enforcement**: Prevents accidental credential wipeout by requiring `{ confirmRevoke: true }` on disconnect.
- **Diagnostic Sanitization**: Applies `SecretRedactor` to strip all tokens, passwords, and private headers from diagnostic output.

### 2.5 ProviderHealthMonitor (`src/connection/ProviderHealthMonitor.ts`)
- Manages lightweight ping and health checks without triggering rate limits or billing costs.
- Implements a 30-second TTL cache to prevent denial-of-service against external provider CLIs.
- Measures round-trip execution latency for operational observability.

---

## 3. Seven Standardized Connection States

Each provider account resolves deterministically to one of seven formal lifecycle states:

| Status | Definition | Transition Condition |
| :--- | :--- | :--- |
| `not_installed` | CLI executable is absent from the host filesystem. | `detectInstallation().installed === false` |
| `not_connected` | CLI is installed but no account has been linked or configured. | Executable present, zero credentials found. |
| `auth_required` | CLI is installed but requires explicit user authentication. | `checkAuthStatus().authenticated === false` |
| `connecting` | Authentication or credential verification is actively in flight. | Transient state during connection initiation. |
| `connected` | Valid credentials or active session verified and operational. | `checkAuthStatus().authenticated === true` |
| `connection_failed` | Validation request failed or runtime returned an execution error. | Validation probe rejected or threw an exception. |
| `unavailable` | Runtime is installed but offline, locked, or unresponsive. | Execution timeout or host daemon offline. |

---

## 4. Provider-Specific Implementations

### 4.1 Google Antigravity (`GoogleAntigravityAdapter`)
- **Binary Discovery**: Inspects `process.env.AGY_BIN_PATH`, `/home/codespace/.gemini/bin/agy`, `~/.gemini/bin/agy`, and `$PATH`. Discovered version: `1.4.12`.
- **Authentication**: Supports OAuth 2.0 interactive terminal login (`agy`) and programmatic Gemini API keys via `CredentialVault`.
- **Honest OAuth Handling**: Never extracts private browser session cookies or manipulates undocumented session files. Returns structured terminal OAuth instructions when unauthenticated.
- **Model Catalog**: Discovers `gemini-3.8-flash`, `gemini-2.5-pro`, and `gemini-2.5-flash`.
- **Subagents**: Full native subagent orchestration supported (`--agent`, `--effort`, `--mode`).

### 4.2 Claude Code (`ClaudeCodeAdapter`)
- **Binary Discovery**: Inspects `process.env.CLAUDE_BIN_PATH`, `/home/codespace/nvm/current/bin/claude`, and `$PATH`. Discovered version: `2.1.295`.
- **Authentication**: Supports Anthropic subscription login (`claude auth login`) and API keys (`ANTHROPIC_API_KEY` via `CredentialVault`).
- **Validation**: Executes headless verification probe with `--permission-prompts none`.
- **Model Catalog**: Discovers `claude-3-5-sonnet-20241022`, `claude-3-5-haiku-20241022`, and `claude-3-opus-20240229`.
- **Telemetry**: Full token usage and USD cost accounting supported in execution results.

### 4.3 OpenCode (`OpenCodeAdapter`)
- **Binary Discovery**: Inspects `process.env.OPENCODE_BIN_PATH`, `/home/codespace/nvm/current/bin/opencode`, and `$PATH`. Discovered version: `1.18.35`.
- **Runtime vs. Provider Separation**: Distinguishes the local SST OpenCode CLI runtime from the model providers (OpenCode Free Tier vs. GitHub Copilot vs. OpenAI).
- **Out-of-the-Box Connection**: OpenCode free tier (`opencode/mimo-v2.6-flash-free`) connects immediately without mandatory paid credentials.
- **Model Catalog**: Discovers 48 local and remote models via `opencode models`.

---

## 5. Future Orchestration Compatibility

The Phase S.0 connection architecture exposes foundational hooks for upcoming workforce phases:
1. **Ava Executive Leasing**: Ava CEO can query `ProviderConnectionManager.getAllProviderAccounts()` to verify runtime availability before assigning high-stakes client engagements.
2. **Intelligent Model Router**: Uses `ProviderCapabilityRegistry.satisfiesRequirements()` to dynamically select the optimal provider (e.g., routing subagent-heavy tasks to Antigravity or Claude Code, and budget-constrained tasks to OpenCode Free Tier).
3. **Department Manager Specialization**: Allows SecOps leads to bind to Claude Code Sonnet while QA Cabana runs automated regression suites against OpenCode Mimo Free Tier.

