# Hermes Agent & REA Architecture Investigation Report

**Date:** 2026-11-09  
**Upstream Reference:** [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent)  
**Cloned Reference Commit:** `a5664060c17d85c0cea322d1eaed6bae28f65097`  
**Upstream Branch:** `main` (Sparse checkout: `README.md`, `LICENSE`, `acp_adapter/`, `agent/`, `hermes_cli/`, `tools/`, `plugins/`, `cron/`)  
**Retrieval Timestamp:** 2026-11-09T20:34:39Z  
**Hermes Base Version:** `0.0.0` (Package / Git derived: `1.0.0`)  
**License:** MIT License, Copyright (c) 2025 Nous Research  
**Investigation Tools:** REA (`morluto/rea` MCP Server v6.5.0) & Direct AST/Source Inspection  

---

## 1. REA Investigation & Tooling Verification

### 1.1 REA MCP Environment Verification
The REA reverse-engineering agent framework (`morluto/rea`) was verified active and accessible within this Codespace via the MCP protocol:
* **Binary Runtime Inspection (`open_binary` / `binary_overview` / `close_binary`):**
  - Analyzed target Python interpreter `/usr/bin/python3`:
    - Format: ELF 64-bit LSB executable
    - Kind: `executable`
    - Target Architecture: `x86_64`
    - SHA-256 Digest: `e50d468e8b0adfb05733f5b87b3cff34829c4a8c1aea50c865aa8bdfe4bb150f`
    - Session lifecycle verified: cleanly closed via `close_binary`.
* **Investigation Methodology:**
  - REA MCP tools were utilized for binary runtime target validation and environment verification.
  - Direct Python source inspection and AST tracing were used for Python architecture analysis across `acp_adapter`, `agent`, `tools`, `cron`, and `plugins`.

---

## 2. Hermes Component Architecture

### 2.1 Agent Client Protocol (ACP) Integration
Hermes implements the Agent Client Protocol (ACP) over standard input/output (`acp_adapter/entry.py` and `acp_adapter/server.py`), exposing full autonomous capabilities via JSON-RPC 2.0 without requiring a browser or desktop UI.

```mermaid
sequenceDiagram
    participant Host as Office Runtime (Node.js)
    participant Entry as acp_adapter.entry
    participant Server as HermesACPAgent (server.py)
    participant Agent as AIAgent (Thread Pool)
    participant Gov as Office Governance / Approval

    Host->>Entry: spawn("python3", ["-m", "acp_adapter.entry"], stdio=['pipe','pipe','pipe'])
    Entry->>Server: Initialize Server (logging to stderr)
    Host->>Server: JSON-RPC initialize(protocolVersion, clientInfo)
    Server-->>Host: InitializeResponse(agentCapabilities, authMethods)
    Host->>Server: session/new(cwd, mcpServers)
    Server-->>Host: NewSessionResponse(sessionId, models, modes)
    Host->>Server: session/prompt(sessionId, promptBlocks)
    Server->>Agent: run_in_executor(_run_agent_turn)
    loop Stream Deltas & Tool Progress
        Agent-->>Server: Thought, Text, or Tool Call
        Server-->>Host: session/update (agent_thought_chunk / agent_message_chunk / tool_call)
    end
    opt Tool Execution Requires Approval
        Agent->>Server: approval_callback(command / tool)
        Server->>Gov: Route Approval to Office Governance
        Gov-->>Server: Approve / Reject Decision
        Server-->>Agent: Decision Delivered
    end
    Agent-->>Server: Final Result
    Server-->>Host: PromptResponse(stopReason="end_turn")
```

#### Key ACP Lifecycle Traces:
1. **Entry Point (`acp_adapter/entry.py`):**
   - Routes all application logging to `stderr` with `RedactingFormatter` so `stdout` remains pristine JSON-RPC stream.
   - Loads `.env` from `HERMES_HOME` (`~/.hermes/.env`).
   - Supports CLI flags: `--version`, `--check`, `--setup`, `--setup-browser`.
   - Starts `acp.run_agent(agent, use_unstable_protocol=True)` on an `asyncio` event loop.
2. **Server Protocol Implementation (`acp_adapter/server.py`):**
   - Implements `HermesACPAgent(acp.Agent)`:
     - `initialize()`: Advertises capabilities (`load_session`, `prompt_capabilities.image`, `session_capabilities.fork`, `list`, `resume`).
     - `new_session(cwd, mcp_servers)`: Asynchronously creates `SessionState` via `SessionManager.create_session(cwd)`.
     - `prompt(prompt_blocks, session_id)`: Dispatches turn to synchronous `AIAgent` on a dedicated `ThreadPoolExecutor(max_workers=4)`. Streams tokens, thoughts (`session/update`), and tool execution status in real time.
     - `cancel(session_id)`: Requests hard interrupt (`request_hard_interrupt`) on the running turn while preserving background subagents.
     - `session/fork`, `session/load`, `session/resume`: History replay via `_history_replay_updates`.
3. **Approval Interception:**
   - Permissions are wired per-turn via `tools.approval` context variables (`make_approval_callback` and `set_edit_approval_requester`). Approvals are thread-local and session-isolated.

---

### 2.2 Execution Environments & Hardening
Hermes provides a pluggable execution environment framework (`agent/terminal_env_registry.py`, `tools/terminal_tool_backends.py`, `tools/environments/docker.py`):

1. **Backend Registry (`BUILTIN_BACKEND_NAMES`):**
   - Builtin backends: `local`, `docker`, `modal`, `managed_modal`, `daytona`, `vercel_sandbox`, `ssh`.
   - Custom plugin providers are registered via `ProviderRegistry` with strict builtin name collision rejection.
2. **Docker Isolation & Resource Limits (`tools/environments/docker.py`):**
   - **Capabilities & Privileges:** `--cap-drop ALL`, `--security-opt no-new-privileges`.
   - **CPU Controls:** `--cpus <limit>` (cgroup v2 verified via runtime probe).
   - **Memory Controls:** `--memory <limit>m`, `--shm-size 1g` (lazy allocation counting against memory cap).
   - **Process Caps:** `--pids-limit 128` (prevents fork bombs).
   - **Disk Quotas:** `--storage-opt size=<limit>m` (supported on overlay2 + pquota).
   - **Container Lifetime & Reaping:** `reap_orphan_containers()` automatically removes exited stale containers based on label metadata and timestamps.
3. **Credential & Secret Stripping (`tools/environments/local_env_policy.py`):**
   - **Tier-1 Secrets (Always Stripped):** `GH_TOKEN`, `GITHUB_TOKEN`, bot tokens (`TELEGRAM_BOT_TOKEN`, `DISCORD_BOT_TOKEN`, `SLACK_BOT_TOKEN`), dashboard secrets, and remote compute keys (`MODAL_TOKEN_*`, `DAYTONA_API_KEY`).
   - **Tier-2 Secrets:** Provider API keys (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`), stripped from sandboxed environments unless explicit pass-through is configured.
   - **Profile Gates:** Strips gateway authorization gates (`GATEWAY_ALLOWED_USERS`, etc.) from child environments.

---

### 2.3 Autonomous Agent Architecture & Guardrails

1. **Loop Guardrails & Stall Prevention (`agent/tool_guardrails.py`):**
   - Categorizes tools into `IDEMPOTENT_TOOL_NAMES` (e.g. `read_file`, `web_search`) vs `MUTATING_TOOL_NAMES` (e.g. `write_file`, `terminal`, `execute_code`).
   - **Stall Detection:** Tracks consecutive identical calls (`STALL_GUARD_IDENTICAL_CALL_THRESHOLD = 3`).
   - **Cycle Detection:** Detects alternating 2-to-4 tool call loops (`_STALL_GUARD_MAX_CYCLE_PERIOD = 4`) over a 64-call history window.
   - **Progress Resets:** Any successful mutating call in `PROGRESS_RESET_TOOL_NAMES` resets failure counters.
   - **Per-Turn Runaway Caps:** Limits `web_search` and `subagents` per turn (`_DEFAULT_MAX_SUBAGENTS_PER_TURN = 50`).
2. **Subagent Lifecycle & Delegation (`agent/subagent_lifecycle.py` & `tools/delegate_tool.py`):**
   - Immutable contracts: `SubagentLaunchRequest`, `SubagentHandle`, `SubagentStatus`, `SubagentTerminalState`.
   - Depth limiting: `max_spawn_depth` prevents recursive delegation loops.
   - Concurrency limits: Managed via `DaemonThreadPoolExecutor(max_workers=batch.max_children)`.
   - Workspace isolation: Optional subagent worktrees (`tools/subagent_worktree.py`) prevent filesystem collision with the parent agent.
3. **Periodic Scheduling & Cron (`cron/scheduler.py`, `cron/jobs.py`):**
   - Persistent cron jobs with occurrence calculation and multi-channel delivery.
   - Detached workers executed off-band with dedicated execution ledgers (`cron/executions.py`).
   - Quota and dispatch holds to manage rate limits and system resource pressure.

---

## 3. Architecture Adoption Matrix for Agent Office

| Hermes Component | Native Agent Office Mapping | Proposed Office Enhancement |
|---|---|---|
| **ACP Stdio Transport** | `src/integrations/HermesACPAdapter.ts` | Complete JSON-RPC stdio adapter for Hermes agent runtime with streaming and session correlation. |
| **Auth & Provider Detection** | `src/connection/adapters/HermesAdapter.ts` | `IProviderAuthAdapter` for Hermes in Provider Connection Center. |
| **Terminal Env Registry & Docker Hardening** | `src/core/SecureExecutionRuntime.ts` | Adopt cgroup limits (`maxCpu`, `maxMemory`, `pidsLimit`) and Tier-1 credential stripping. |
| **Loop Guardrails (Cycle & Stall Detection)** | `src/execution/ToolExecutionService.ts` | Adopt cycle detection and identical-call streak limits to prevent runaway tool loops. |
| **Subagent Lifecycle Contracts** | `src/core/WorkerAgent.ts` & Department Hierarchy | Immutable launch/handle contracts and max spawn depth enforcement. |
| **Execution Resource Limits** | `src/core/ResourceGovernor.ts` | Host CPU, RAM, swap, and disk monitoring with backpressure and workload admission control. |

---

## 4. Governance & Security Boundary Summary

1. **Dedicated Office Profile:** Hermes is executed with an isolated home directory (`~/.hermes/agent-office` or temporary per-suite root) to ensure real personal CLI profiles are never exposed.
2. **Non-Self-Approval Invariant:** Neither Hermes nor Ava can approve privileged actions. Destructive operations, deployments, and security policy modifications strictly require human authorization.
3. **Audit Trail Correlation:** Every Hermes turn logs attributable telemetry linking `employeeId`, `taskId`, `hermesSessionId`, and execution outcome.
