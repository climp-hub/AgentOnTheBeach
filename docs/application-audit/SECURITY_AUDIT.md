# Security Audit

**Audit date:** 2026-11-08 · **Method:** manual source review, isolated PoCs (ephemeral port, temp data copy, a guard blocking writes to live `data/`), `npm audit` · **Not performed:** browser-based exploitation, Docker-launched exploitation, network scanning, fuzzing, authenticated production-mode testing.

> **Scope of claims.** This audit finds specific, reproducible weaknesses. It does **not** establish that the application is otherwise secure, and no automated scan here certifies production readiness.

---

## 1. Threat model used

| Actor | Access | Realistic? |
|---|---|---|
| **A1** A web page open in the Boss's browser | Can send cross-origin `fetch` and WebSocket requests to `localhost:3000` / LAN IP | Yes: CORS is `*`, there's no WS origin check, and no auth |
| **A2** A host on the same network, or anyone with access to a forwarded port | Direct HTTP/WS to `0.0.0.0:3000` | Yes: the default bind is all interfaces |
| **A3** Untrusted content processed by agents (chat, task text, fetched pages) | Influences LLM prompts and tool parameters | Yes |
| **A4** A local user who can read the repo | Reads `data/` and the source | Partly: `data/` is world-writable |

---

## 2. Findings by category

| Category | Findings | Worst severity |
|---|---|---|
| Authentication / authorization | BUG-001 (no auth, CORS `*`, `0.0.0.0`), BUG-006 (engagement self-authorization), BUG-009 (permission and system-prompt mass-assignment), BUG-025 (non-constant-time key compare) | P0 |
| Unsafe command execution | BUG-002 (interactive `claude` / `agy` terminal over HTTP), BUG-004 (shell injection in `OpenCodeProvider`) | P0 |
| WebSocket authorization | BUG-003 (cross-origin WS, terminal output and session IDs broadcast to all clients) | P0 |
| Path traversal | BUG-005 (`FileSystemTool` read confirmed, write by code) | P0 |
| Sandbox isolation | BUG-007 (caller controls `allowNetwork`, `isAuthorizedActiveTesting`, `image`) | P1 |
| SSRF | BUG-008 (caller flag disables the private-destination guard) | P1 |
| Cross-site scripting | BUG-010 (stored raw, 94 `innerHTML` sinks, no escaping) | P1 |
| Secrets at rest | BUG-011 (hard-coded key under `AGENT_DATA_DIR`), BUG-020 (credential store erased on parse error), BUG-023 (world-writable `data/`) | P1 |
| Dependencies | BUG-021 (2 high, 1 moderate, 2 low) | P2 |

### 2.1 Attack chain demonstrated (all steps executed in isolation)

The chain needs no credentials and no user interaction beyond visiting a page (A1) or network reachability (A2):

1. A cross-origin preflight returns `Access-Control-Allow-Origin: *`.
2. A cross-origin WebSocket opens and receives `auth_terminal_output` for sessions created by others, including their `sessionId`.
3. `POST /api/connections/claude_code/terminal/start {"action":"terminal"}` starts an interactive CLI session (demonstrated with `/bin/cat` standing in for `claude`).
4. `POST …/terminal/input` types into it, and the typed text came back over the WS.
5. `POST /api/engagements {authorizeImmediately:true, activeTestingAuthorized:true}` produces an authorized active-testing engagement.

Separately:
- Direct provider-level shell injection (`$(touch MARKER)`) was executed.
- `file_system` read `/etc/hostname` through `../` traversal.
- `command_runner` delivered caller-chosen `allowNetwork:true`, `isAuthorizedActiveTesting:true` and `image` to the runtime.
- A raw `<img onerror>` payload was stored and returned unescaped.

### 2.2 What was checked and found sound
- **Claude CLI model argument.** `validateClaudeModelSelection` uses `^[a-z0-9][a-z0-9.-]{0,63}$`, so it can't inject into `--model`.
- **Workspace file download route.** `/api/workspace/:taskId/:fileName` applies `basename` plus a prefix check, so it's not traversable.
- **Engagement report route.** It reads a fixed filename under `workspace/<engagementId>/`; the engagement must exist.
- **Tool-name lookup.** Lower-cased, regex-checked and guarded against prototype keys.
- **Reviewer-class invariants.** Enforced in `ToolExecutionService`, but bypassable by flipping `isReviewerClass` / `agentClass` through BUG-009.
- **Docker runtime flags.** `--network=none` by default, non-root user, `cap-drop`, `no-new-privileges`, read-only rootfs, PID/CPU/memory limits, and `realpath` validation of the workspace mount.
- **Credential crypto.** AES-256-GCM with a 96-bit random IV and auth tag; key derived from a high-entropy env secret. File mode is 0600.
- **Secret redaction.** Applied to Ava prompts and history (API keys, bearer tokens, PEM keys, URL credentials).
- **`MockProvider`** contains `spawnSync('ping', …)` only inside a template string of canned text. It is never executed (false positive in the initial sweep).
- **`GitTool`** runs fixed command strings only.

### 2.3 Not covered (recommended follow-ups)
- `EngineeringReviewService` (1,085 LOC, new, untested), the learning and self-update governor, and `KnowledgeAcquisitionService` (fetches external sources). These need a dedicated review for SSRF and prompt injection.
- `pty_bridge.py` signal and FD handling under abuse.
- Prompt injection from tool output into agent actions (`executeManagerAction` executes LLM-chosen actions, including `authorize_engagement`). The instructions tell the model "never self-approve", but **nothing enforces it in code**. This is a suspected issue that needs its own test.
- Production mode with `ADMIN_API_KEY` set. Behavior was inferred from code only.
- Supply chain of the vendored submodule `vendor/references/minecraft-agent-harness` (staged, not reviewed).

## 3. Priority recommendation
Contain BUG-001 through BUG-005 first. Making the server loopback-only, same-origin and token-authenticated removes the remote reachability of almost every other finding in one change, and the specific fixes (terminal action, shell injection, traversal) should follow. See [REMEDIATION_PLAN.md](REMEDIATION_PLAN.md).

**Interim mitigation until fixes land (no code change):**
- Run the dev server with `HOST=127.0.0.1`.
- Avoid browsing untrusted sites while it runs.
- Keep every agent off the `opencode` provider. Ava was switched to `anthropic` at 17:07:54 UTC during the audit; the other agents should be checked too.
- Don't expose port 3000 publicly through Codespaces port forwarding.
