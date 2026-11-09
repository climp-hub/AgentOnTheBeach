# Bug Register — Application Audit (Stage 2)

**Audit date:** 2026-11-08 · **Branch:** `feature/agent-office-workplace-overhaul` (uncommitted working tree, 65 changed/untracked paths) · **Auditor:** Claude Code (read-only audit, no implementation files modified)

## How to read this register

- **Status.** A **Confirmed** bug was reproduced by an executed test or PoC. **Confirmed (code)** means the defect is unambiguous from the source but was not executed (the reason is stated). **Suspected** means the mechanism is plausible but not demonstrated. **Unverified** is an observation that could not be attributed.
- **Severity** follows the program brief: P0 critical / P1 major / P2 important / P3 minor / P4 cosmetic.
- **Isolation.** Every PoC ran on an ephemeral port, against a temporary copy of `data/` (`AGENT_DATA_DIR`). Each ran under a preload guard that blocks and logs any write into the live `data/` directory, and the guard recorded zero writes. The developer server on :3000 received only read-only `GET` requests and an `OPTIONS` preflight, used for latency measurement.
- **Containment.** PoC harnesses are deliberately **not** committed to the repo. Each entry has enough reproduction detail for an independent reviewer to rebuild them.

## Summary

| ID | Sev | Status | Title |
|---|---|---|---|
| BUG-001 | P0 | Confirmed | API and WebSocket are unauthenticated, bound to `0.0.0.0`, and serve `CORS: *` |
| BUG-002 | P0 | Confirmed | Unauthenticated interactive CLI terminal (`claude` / `agy`) via HTTP |
| BUG-003 | P0 | Confirmed | Terminal output and session IDs broadcast to every WebSocket client (cross-site WS hijack) |
| BUG-004 | P0 | Confirmed (primitive) | OS command injection in `OpenCodeProvider.generate` |
| BUG-005 | P0 | Confirmed (read) / code (write) | `FileSystemTool` path traversal outside `workspace/` |
| BUG-006 | P1 | Confirmed | Engagement self-authorization via `POST /api/engagements` bypasses the guarded `/authorize` |
| BUG-007 | P1 | Confirmed | Sandbox network/image policy is caller-controlled for `command_runner` |
| BUG-008 | P1 | Confirmed (code) | SSRF guard disabled by caller-supplied `allowPrivateDestinations` |
| BUG-009 | P1 | Confirmed (code) | Unauthenticated agent privilege escalation via `PATCH /api/agents/:id` |
| BUG-010 | P1 | Confirmed (store + sink) | Stored XSS: server stores raw HTML; UI renders with `innerHTML`, no escaping anywhere |
| BUG-011 | P1 | Confirmed (code) | Hard-coded credential master key whenever `AGENT_DATA_DIR` is set |
| BUG-012 | P1 | Confirmed | Corrupt or truncated `company_org.json` is silently overwritten with defaults (data loss) |
| BUG-013 | P1 | Confirmed | General Manager (Ava) on `opencode` always silently falls back to `MockProvider` on Linux |
| BUG-014 | P2 | Confirmed | Antigravity auth status flaps (3.5 s timeout vs 2.65–2.82 s CLI latency) |
| BUG-015 | P2 | Confirmed | Test runner seeds from live `data/`, making results depend on app state |
| BUG-016 | P2 | Confirmed | Test runner aborts at first failing suite and hides all later results |
| BUG-017 | P2 | Confirmed | Published verification claims (375/375, 36/36, "GO") are not reproducible |
| BUG-018 | P2 | Confirmed | `/api/connections` takes 8.1–11.5 s; `/api/integrations` spawns CLIs on a 30 s poll |
| BUG-019 | P2 | Confirmed | `src/physics`, `src/workplace` and the TS character controllers are not used at runtime |
| BUG-020 | P2 | Confirmed (code) | `CredentialStore.readAll` swallows parse errors, so the next write erases all credentials |
| BUG-021 | P2 | Confirmed | Dependency advisories: 2 high, 1 moderate, 2 low (`npm audit`) |
| BUG-022 | P3 | Confirmed (code) | No graceful shutdown; `OfficeEngine` constructor starts timers as a side effect |
| BUG-023 | P3 | Confirmed | `data/` is mode 0777 and most data files are 0666 (world-writable) |
| BUG-024 | P3 | Suspected | Frontend: 3 s full-roster polling, 0 listener removals, 0 Three.js `dispose()` in `index.html` |
| BUG-025 | P4 | Confirmed (code) | Admin key compared with `!==` (not constant-time) |
| BUG-026 | P4 | Confirmed | Missing Assignment 06 report; Assignment 03 "open" Boss clock defect is already fixed |
| BUG-032 | P2 | Confirmed (code) | Executive approval grants are not bound to the exact proposal/target version and content hash |
| OBS-001 | — | Unverified | Live `data/credentials.enc.json` was rewritten to `{}` at 17:01:32 UTC during the audit |

Totals: **5 × P0, 8 × P1, 9 × P2, 3 × P3, 2 × P4**, plus one unattributed observation.

> **Register note (2026-11-08):** BUG-032 was recorded at the owner's request during M0 planning. BUG-027 to BUG-031 are *proposed* in [`docs/architecture/M0_IMPLEMENTATION_PLAN.md`](../architecture/M0_IMPLEMENTATION_PLAN.md) §3 and will be entered when implementation starts. Status changes for BUG-001 to BUG-003 (fixed, pending independent review) are recorded in the Batch A changesets and will be reflected here in the Batch A remediation report.

---

## P0 — Critical

### BUG-001 — API and WebSocket are unauthenticated, bound to `0.0.0.0`, and serve `CORS: *`
- **Subsystem:** HTTP/WS server, authorization
- **Files:** [src/server/server.ts:27](../../src/server/server.ts#L27) (`app.use(cors())`), [src/server/server.ts:36-49](../../src/server/server.ts#L36-L49) (`requireAdminAuth`), [src/cli/commands.ts:21](../../src/cli/commands.ts#L21), [src/cli/commands.ts:85](../../src/cli/commands.ts#L85), [src/server/ws.ts:23](../../src/server/ws.ts#L23)
- **Reproduction:**
  1. Start the server with defaults (`npm run server`).
  2. Send `OPTIONS /api/connections/claude_code/terminal/start` with `Origin: https://evil.example`.
  3. Open `ws://host:3000/ws` with the same foreign `Origin`.
- **Expected:** Requests from foreign origins are rejected, and mutating routes require authentication. A local developer tool binds to loopback by default.
- **Actual:**
  - The preflight returns `204` with `Access-Control-Allow-Origin: *`, and the WebSocket opens.
  - `requireAdminAuth` is a no-op unless **both** `NODE_ENV=production` and `ADMIN_API_KEY` are set, and it guards only 7 of ~150 routes.
  - The default bind is `0.0.0.0:3000`.
- **Root cause:** Authentication was designed as an optional production overlay rather than a default, and it was applied route by route.
- **Impact:** Every capability below (terminal, tools, engagements, agent permissions, credentials, data mutation) is reachable by any host on the network and, through CORS, by any web page the Boss visits. This is the enabler for BUG-002 through BUG-010.
- **Proposed fix:**
  - Default `HOST` to `127.0.0.1`.
  - Replace `cors()` with a same-origin allow-list.
  - Add a per-process session token, issued to the served UI and required on all non-GET routes and on the WS upgrade. Verify `Origin` on the upgrade.
  - Keep the `ADMIN_API_KEY` path for production.
- **Regression tests:**
  - Foreign-origin preflight is denied.
  - A WS upgrade with a foreign `Origin` is rejected.
  - Every mutating route returns 401 without a token, enforced by a table-driven test over the route list.
  - The default bind host is loopback.

### BUG-002 — Unauthenticated interactive CLI terminal via HTTP
- **Subsystem:** Provider connections, AuthTerminalService
- **Files:** [src/connection/AuthTerminalService.ts:79](../../src/connection/AuthTerminalService.ts#L79), [src/connection/AuthTerminalService.ts:112](../../src/connection/AuthTerminalService.ts#L112) (`'terminal'` → executable with **no args**), [src/connection/AuthTerminalService.ts:279](../../src/connection/AuthTerminalService.ts#L279) (`sendInput`), [src/server/server.ts:1779-1832](../../src/server/server.ts#L1779-L1832) (start/input/status/kill routes, none guarded)
- **Reproduction (executed, isolated):**
  1. Launch with `CLAUDE_BIN_PATH=/bin/cat` as a harmless stand-in.
  2. `POST /api/connections/claude_code/terminal/start {"action":"terminal"}` returns `success: true` and a `sessionId`.
  3. `POST …/terminal/input {"sessionId", "input":"ATTACKER_TYPED_THIS\n"}` returns `success: true`. The typed text is echoed back through the PTY.
- **Expected:** Only the fixed auth sub-commands (`auth login|status|logout`) are startable, and only by an authenticated local operator.
- **Actual:**
  - `action: 'terminal'` spawns `claude` (or `agy`) **interactively**: a full coding agent running as the server user, in the repo cwd, inheriting the entire `process.env` (including `INTEGRATION_SECRET_KEY`).
  - Any caller can type into it, including keystrokes that approve tool-permission prompts.
- **Root cause:** A general-purpose `terminal` action was added to the "whitelist", and the routes have no auth.
- **Impact:** Unauthenticated remote control of a code-executing agent with the user's provider subscription. This is effectively remote code execution.
- **Proposed fix:**
  - Remove `'terminal'` from the HTTP-reachable action set, or gate it behind BUG-001 auth plus explicit opt-in.
  - Spawn with a minimal environment allow-list.
  - Bind each session to the creating client's token.
- **Regression tests:**
  - `terminal` action is rejected over HTTP.
  - Input to a session created by a different token is rejected.
  - The child env excludes `INTEGRATION_SECRET_KEY`, `ADMIN_API_KEY` and `*_API_KEY`.

### BUG-003 — Terminal output and session IDs broadcast to every WebSocket client
- **Subsystem:** WebSocket, AuthTerminalService
- **Files:** [src/server/server.ts:56-64](../../src/server/server.ts#L56-L64) (`onAnyOutput` → `wsManager.broadcast`), [src/server/ws.ts:23](../../src/server/ws.ts#L23) (no origin/auth check), [src/server/server.ts:1805](../../src/server/server.ts#L1805) (`terminal/status` returns the full 100 KB buffer to anyone holding a `sessionId`)
- **Reproduction (executed, isolated):** A WS client connected with `Origin: https://evil.example` received the `auth_terminal_output` chunk containing the attacker-typed text **and the `sessionId`** of a session it did not create.
- **Expected:** Terminal output reaches only the client that owns the session.
- **Actual:** Output, OAuth URLs, any pasted authorization codes, and the session ID are broadcast to all clients.
- **Root cause:** A global `onAnyOutput` listener feeds an unscoped broadcast.
- **Impact:**
  - Any cross-site page can eavesdrop on login flows.
  - The leaked `sessionId` lets it drive BUG-002 sessions started by the real user.
- **Proposed fix:** Route output only to the owning socket (subscription keyed by session plus token), and stop including `sessionId` in broadcasts.
- **Regression tests:** A second WS client receives no `auth_terminal_output` for a session it did not start.

### BUG-004 — OS command injection in `OpenCodeProvider.generate`
- **Subsystem:** LLM providers
- **Files:** [src/providers/OpenCodeProvider.ts:31-37](../../src/providers/OpenCodeProvider.ts#L31-L37)
- **Code:** the prompt is `JSON.stringify`'d, `"` becomes `\"`, and the result is interpolated into `` `opencode.cmd api POST … -d "${escapedPayload}"` `` and run with `exec` (`/bin/sh`). Inside double quotes the shell still expands `$(…)` and backticks, and expansion happens **before** the shell discovers that `opencode.cmd` does not exist.
- **Reproduction (executed):** `new OpenCodeProvider(m).generate('Hello $(touch <scratch>/OPENCODE_INJECTION_MARKER)')` created the marker file. The call then returned normal-looking fallback text.
- **End-to-end status:**
  - At audit start the live data had **Ava (`mgr-ava`) configured with `provider: opencode`**, and `POST /api/manager/interact` reached this provider (the log line was observed). At 17:07:54 UTC Ava was switched to `anthropic` through the running dev server, outside this audit. Any agent can be switched back to `opencode` with the unauthenticated `PATCH /api/agents/:id` (BUG-009).
  - A *naive* payload sent through that route did **not** execute. The ~4 KB prompt template turns into `\\"` sequences that break the shell quoting early; the template's unquoted `|`, `(` and `<` then most likely abort parsing.
  - Whether a *crafted* payload succeeds end-to-end is **unverified**.
  - `systemPrompt` (settable unauthenticated via BUG-009) and `model` flow into the same string.
- **Expected:** Untrusted text never reaches a shell.
- **Root cause:** Shell-string `exec` with ad-hoc escaping, plus a Windows-only command name.
- **Impact:** Arbitrary command execution as the server user wherever an `opencode` agent processes attacker-influenced text.
- **Proposed fix:** Use `spawn`/`execFile` with an argument array and send the payload on stdin; no shell. Resolve the binary per platform.
- **Regression tests:**
  - A prompt containing `$(touch X)`, `` `touch X` `` and `"; touch X; "` never creates `X`.
  - The provider never invokes a shell (assert via an injected spawn function).

### BUG-005 — `FileSystemTool` path traversal outside `workspace/`
- **Subsystem:** Tools
- **Files:** [src/tools/FileSystemTool.ts:23](../../src/tools/FileSystemTool.ts#L23) (write), [src/tools/FileSystemTool.ts:40](../../src/tools/FileSystemTool.ts#L40) (read), [src/tools/FileSystemTool.ts:50](../../src/tools/FileSystemTool.ts#L50) (list)
- **Reproduction (executed, isolated, read-only):** `engine.tools.executeTool({employeeId:'mgr-ava', toolName:'file_system', toolParams:{action:'read', filePath:'../../../../../../etc/hostname'}})` returned `success: true` with `sanitizedOutput: "codespaces-2ad74a\n"`, the host's real hostname.
- **Write path:** It uses the same unchecked `path.resolve`, so this is **confirmed by code**. A write was deliberately not executed.
- **Expected:** Paths that resolve outside `baseDir` are rejected. (The comment "Ensure within baseDir" is present, but no check exists.)
- **Root cause:** No `startsWith(baseDir + sep)` / `realpath` containment check, and absolute paths are accepted.
- **Impact:**
  - Arbitrary host file read: `.env`, `data/credentials.enc.json`, SSH keys.
  - Arbitrary host file write: source files, shell rc files, which leads to RCE.
  - Reachable via `/api/tools/execute` (guard no-op in dev) and via agent tool use.
- **Proposed fix:** Resolve `realpath`, require containment within `realpath(baseDir)`, reject absolute paths and symlink escapes. Also handle `list`.
- **Regression tests:** `../`, absolute, symlink-escape and `..\\` inputs are rejected for read, write and list; in-tree paths still work.

---

## P1 — Major

### BUG-006 — Engagement self-authorization bypasses the guarded `/authorize`
- **Files:** [src/server/server.ts:608-651](../../src/server/server.ts#L608-L651), [src/core/EngagementService.ts:79-92](../../src/core/EngagementService.ts#L79-L92)
- **Reproduction (executed, isolated):** `POST /api/engagements {"name":"poc","clientName":"poc","targets":["10.0.0.1"],"authorizeImmediately":true,"activeTestingAuthorized":true}` returned an engagement with status `authorized` and `activeTestingAuthorized: true`.
- **Expected:** Creation yields `pending_authorization`; only the guarded `/authorize` route can authorize, and active testing requires Boss approval.
- **Actual:** The unguarded create route accepts the authorization flags from the body. This holds **even in production mode**, where `/authorize` *is* guarded.
- **Impact:** Defeats the core governance invariant that active security testing requires explicit authorization, and unlocks network-enabled sandboxing (see BUG-007).
- **Proposed fix:** Ignore both flags on the public route. Keep them only for trusted internal callers (for example the Ava action path after explicit Boss confirmation).
- **Regression tests:** A create with the flags yields `pending_authorization` and `activeTestingAuthorized: false`.

### BUG-007 — Sandbox network/image policy is caller-controlled for `command_runner`
- **Files:** [src/core/ToolExecutionService.ts:243-245](../../src/core/ToolExecutionService.ts#L243-L245), [src/tools/CommandRunnerTool.ts:30-40](../../src/tools/CommandRunnerTool.ts#L30-L40), [src/core/SecureExecutionRuntime.ts:173](../../src/core/SecureExecutionRuntime.ts#L173)
- **Reproduction (executed, isolated):**
  1. Stub `SecureExecutionRuntime.executeCommand` to capture its options (Docker was not launched).
  2. Call `executeTool` for `lead-marcus` / `command_runner` with `toolParams {allowNetwork:true, isAuthorizedActiveTesting:true, image:'attacker/image:latest'}` and **no engagement**.
  3. The runtime received `{"allowNetwork":true,"isAuthorizedActiveTesting":true,"image":"attacker/image:latest"}`.
- **Expected:** `isAuthorizedActiveTesting` is derived server-side from an authorized engagement and never from caller input; the image comes from a pinned allow-list.
- **Root cause:** The service only *defaults* the flag when it is `undefined`, and `command_runner` is not marked `isActiveTesting`, so the engagement check is skipped.
- **Impact:** Network-enabled containers from an arbitrary image, bypassing the runtime's "no network without authorization" guarantee. The other hardening (non-root, read-only rootfs, dropped capabilities) still applies.
- **Proposed fix:**
  - Always overwrite `isAuthorizedActiveTesting`, `allowNetwork` and `image` server-side.
  - Allow network only through a verified engagement.
  - Restrict the image to an allow-list.
- **Regression tests:** Caller-supplied flags are overwritten; without an authorized engagement the runtime receives `allowNetwork:false` and the default image.

### BUG-008 — SSRF guard disabled by caller-supplied `allowPrivateDestinations`
- **Files:** [src/core/ToolExecutionService.ts:219-224](../../src/core/ToolExecutionService.ts#L219-L224)
- **Status:** Confirmed by code. A request to an internal address was not executed.
- **Actual:** `allowLocal = Boolean(params.toolParams.allowPrivateDestinations || NODE_ENV === 'test')`. Any caller can set the flag and probe `127.0.0.1`, `169.254.169.254` or internal hosts with `http_probe` / `dns_recon`.
- **Proposed fix:** Remove the caller flag and use a server-side configuration setting for lab use.
- **Regression tests:** `allowPrivateDestinations:true` with a `127.0.0.1` target is still rejected.

### BUG-009 — Unauthenticated agent privilege escalation via `PATCH /api/agents/:id`
- **Files:** [src/server/server.ts:166-219](../../src/server/server.ts#L166-L219) (notably [:201](../../src/server/server.ts#L201) `systemPrompt`, [:208](../../src/server/server.ts#L208) permissions merge)
- **Status:** Confirmed by code; not executed.
- **Actual:**
  - Any caller can merge `{canExecuteTools:true, allowedTools:['*'], canRunActiveTesting:true}` into any agent.
  - Any caller can rewrite its `systemPrompt`, `status`, `department` or `lifecycleStatus`, and promote it.
  - None of these are validated against enums, and the route is unguarded even in production mode.
- **Impact:** Bypasses the per-agent tool permission model, and rewrites system prompts (the injection vector into BUG-004).
- **Proposed fix:** Require auth, validate fields against schemas/enums, and move permission changes to a dedicated audited route.
- **Regression tests:** Unauthenticated PATCH returns 401; invalid enum values return 400; a permissions change produces an audit record.

### BUG-010 — Stored XSS: raw HTML stored server-side and rendered with `innerHTML`
- **Files:** [public/index.html:8393-8410](../../public/index.html#L8393-L8410) (`appendSlackBubble`: `${msg.authorName}`, `${msg.content}`), [public/index.html:8582](../../public/index.html#L8582) (memories); 94 `innerHTML` sinks and **no** HTML-escape helper in the file
- **Reproduction (executed, isolated):** `POST /api/chat/messages {"content":"<img src=x onerror=\"alert(document.domain)\">","authorName":"<b>x</b>"}` returned 201. `GET /api/chat/messages` returns both values byte-for-byte unescaped, and `appendSlackBubble` interpolates them into `innerHTML`.
- **Not executed:** Script execution in a real browser was not run (the Playwright package is not installed).
- **Impact:** Any network or cross-site poster (BUG-001) runs script in the Boss UI origin. That script can then call every API with the user's session, including the terminal.
- **Proposed fix:**
  - Add a single `escapeHtml()` and apply it to all server-derived interpolations, or switch to `textContent` and DOM building.
  - Add a CSP that blocks inline handlers.
  - Optionally validate on the server.
- **Regression tests:** A frontend test asserting that rendered chat, memory, task and agent fields contain no live elements for payload strings, plus a static check that flags `innerHTML` interpolation without the escape helper.

### BUG-011 — Hard-coded credential master key whenever `AGENT_DATA_DIR` is set
- **Files:** [src/integrations/CredentialStore.ts:15-33](../../src/integrations/CredentialStore.ts#L15-L33)
- **Status:** Confirmed by code.
- **Actual:**
  - When no `INTEGRATION_SECRET_KEY` is set and **either** `NODE_ENV=test` **or any** `AGENT_DATA_DIR` is set, the AES key is `sha256('synthetic-test-sandbox-key-2026')`, a constant published in the source.
  - `isConfigured()` also reports `true` in that case, so the UI shows credentials as protected.
  - `AGENT_DATA_DIR` is the natural setting for container volumes in production.
- **Impact:** Credentials at rest are decryptable by anyone who has the file.
- **Proposed fix:** Use the synthetic key only when `NODE_ENV === 'test'`; otherwise fail closed. Log a warning if `AGENT_DATA_DIR` is set without a key.
- **Regression tests:** With `AGENT_DATA_DIR` set and `NODE_ENV` unset or `production` and no key, `setCredential` throws and `isConfigured()` is false.

### BUG-012 — Corrupt `company_org.json` silently overwritten with defaults (data loss)
- **Files:** [src/core/OrgPersistence.ts:26-55](../../src/core/OrgPersistence.ts#L26-L55) (`this.save(defaultState)` at [:54](../../src/core/OrgPersistence.ts#L54)), [src/core/OrgPersistence.ts:66](../../src/core/OrgPersistence.ts#L66) (non-atomic `writeFileSync`)
- **Reproduction (executed, isolated):**
  1. Copy live data to a temp dir and truncate `company_org.json` to 20,000 bytes, simulating a crash mid-write.
  2. Construct `OrgChart`.
  3. Before: 12 agents (including the HR hire `agent-1794156422588-u3b1`). After: the file was rewritten with **10 default agents**, the hire was gone, and no backup was kept.
- **Root cause:**
  - Writes truncate and then rewrite in place, so a crash leaves partial JSON.
  - The loader treats any parse failure as "first run" and persists defaults over the evidence.
  - Only 3 of 23 `writeFileSync` sites use temp-file plus rename. The other persistence loaders follow similar patterns (**suspected**, not individually reproduced).
- **Proposed fix:**
  - Use atomic writes (write to `*.tmp`, `fsync`, then `rename`).
  - On a parse failure, move the file to `*.corrupt-<ts>` and refuse to overwrite silently, or restore from `*.bak`.
  - Apply this to all persistence classes through one shared helper.
- **Regression tests:** A truncated file is preserved (renamed) and never replaced without a backup; the atomic writer never leaves partial JSON (kill mid-write simulation).

### BUG-013 — Ava (General Manager) on `opencode` always silently falls back to `MockProvider` on Linux
- **Files:** [src/providers/OpenCodeProvider.ts:35](../../src/providers/OpenCodeProvider.ts#L35) (`opencode.cmd`, Windows-only), [src/providers/OpenCodeProvider.ts:50-54](../../src/providers/OpenCodeProvider.ts#L50-L54)
- **Reproduction (executed):** Every `generate` call logs `[OpenCode] Provider note: … rate-limit or busy status. Using resilient fallback.` and returns `MockProvider` canned text. This was observed through both the direct call and `/api/manager/interact`.
- **Expected:** Real OpenCode output on Linux, or a visible fallback status.
- **Actual:**
  - The command never exists on Linux, and the failure is mislabelled "rate-limit".
  - The provider has no `fallbackHandler`, so fallback telemetry and the `agent:model_fallback` event never fire.
  - Ava, the primary assistant, answers the Boss with mock text while the UI shows `opencode`.
- **Proposed fix:**
  - Platform-correct binary resolution with `spawn` (shared with the BUG-004 fix).
  - Wire the `fallbackHandler` as the other providers do.
  - Surface `isFallback` in `providerStatus`.
- **Regression tests:**
  - With an injected spawn that fails, the provider emits a fallback event and reports `isFallback:true`.
  - The binary name is chosen by `process.platform`.

---

## P2 — Important

### BUG-014 — Antigravity auth status flaps
- **Files:** [src/connection/adapters/GoogleAntigravityAdapter.ts:166-167](../../src/connection/adapters/GoogleAntigravityAdapter.ts#L166-L167)
- **Evidence:**
  - Five sequential `agy models` runs took 2,649–2,822 ms against a hard 3,500 ms timeout.
  - A timeout falls through to `NOT_AUTHENTICATED`.
  - `stdout.length > 0` treats *any* output as authenticated.
- **Test evidence:** `tests/phaseNative_auth.test.ts` failed 2 tests in the baseline run:
  - **#13:** the catalog reported `gemini-3.8-flash available=true` while `antigravity.authenticated=false`, from two consecutive calls that disagreed.
  - **#16:** the test's `checkAuthStatus()` returned false, then `validateConnection()`'s internal re-check returned true and proceeded to a live call (`VALIDATION_FAILED` instead of `AUTHENTICATION_REQUIRED`).
- **Impact:** The provider badge and selectable models flip between connected and disconnected under load, and routing decisions become non-deterministic.
- **Proposed fix:**
  - Distinguish timeout ("unknown, keep last known state") from a definite unauthenticated result.
  - Raise or adapt the timeout.
  - Require a positive auth signal.
  - Cache the result for the health-monitor TTL so one request sees one consistent answer.
- **Regression tests:** With an injected exec: a timeout keeps the previous state, empty output is not treated as authenticated, and catalog availability agrees with account state within one snapshot.

### BUG-015 — Test runner seeds from live `data/`, making results depend on app state
- **Files:** [tests/run-all-tests.ts:47-58](../../tests/run-all-tests.ts#L47-L58)
- **Evidence:**
  - `phaseA_org #3` asserts that HR has zero workers.
  - The live app gained an HR hire via `POST /api/agents/hire` at 16:47:02 UTC, before the test run.
  - The copied data made the test fail (`1 !== 0`).
- **Impact:** CI results depend on whatever the developer did in the UI, and pass/fail cannot be reproduced.
- **Proposed fix:** Seed from versioned fixtures (`tests/fixtures/data/`) or start from empty or default state; never from `data/`.
- **Regression tests:** The runner passes with an arbitrary or empty live `data/`.

### BUG-016 — Test runner aborts at first failing suite
- **Files:** [tests/run-all-tests.ts:86](../../tests/run-all-tests.ts#L86) (`break`)
- **Evidence:** `npm test` reported only `phaseA_org` (exit 1). The independent per-suite run revealed a second failing suite (`phaseNative_auth`) that the runner never reached.
- **Proposed fix:** Run all suites, aggregate the results, print a summary table with per-suite counts, and exit non-zero if any failed.
- **Regression tests:** A runner self-test with a forced-failing fake suite still executes later suites.

### BUG-017 — Published verification claims are not reproducible
- **Evidence:** `docs/NEXT_TASK_CONTEXT.md` claims "36 suites, 375 passed, 0 failed", and the Assignment 05 report claims "36/36 … GO — READY FOR MERGE & DEPLOYMENT". The baseline today has `npm test` exit **1**, and the per-suite run shows 34/36 suites passing (396/401 node:test results; 3 failing leaf tests). Both failures are environment- or state-dependent (BUG-014, BUG-015), so the earlier claims were likely true at the time, under a different machine state.
- **Impact:** Status documents overstate readiness, and the "GO" verdicts predate the P0 findings above.
- **Proposed fix:** Record the commit/tree hash, environment preconditions and exact exit codes alongside any claim, and state which suites depend on live CLIs or network.

### BUG-018 — Slow and expensive provider status endpoints
- **Evidence (measured on the running dev server, two tries each):**

  | Endpoint | Latency |
  |---|---|
  | `GET /api/connections` | 11.54 s, 8.15 s |
  | `GET /api/integrations` | 1.03 s, 1.19 s |
  | `/api/status`, `/api/agents`, `/api/models` | ≤ 2 ms |

  The UI polls `/api/integrations` every 30 s per tab ([public/index.html:13514](../../public/index.html#L13514)), and each call shells out to the provider CLIs.
- **Root cause:** Serial live CLI probes (`agy models` ~2.7 s, `claude auth status`, `opencode models`) with no short-TTL cache shared across requests.
- **Impact:** The Settings Center waits about 10 s, and every open tab keeps spawning CLI processes.
- **Proposed fix:** Probe in parallel with `Promise.all`, serve the cached snapshot immediately, refresh in the background, and push changes over WS.
- **Regression tests:** With injected slow adapters (3 × 3 s), `/api/connections` responds in under 3.5 s, and the second call within the TTL performs zero spawns.

### BUG-019 — Physics, workplace and TS character modules are not used at runtime
- **Evidence (import graph):**
  - `GroundDetection`, `CollisionManager`, `CharacterController`, `WorkplaceActivityStateMachine`, `SeatingManager`, `WorkstationManager`, `ModularFurnitureFactory` and `firstPersonController` are imported only by each other.
  - They are not imported by `src/core`, `src/server` or `src/agents`, and are not referenced by `public/`.
  - The live 3D scene uses hand-written equivalents in `public/index.html` and `public/voxel-characters.js` (movement is a documented "mirror" of `src/character/movement.ts`).
- **Impact:**
  - Tests of those TS modules (`phaseE_environment_physics` and others) give assurance about code the user never runs.
  - The two implementations can drift. The two suites that sandbox-execute `voxel-characters.js` (movement stabilization, environment navigation) partly mitigate this.
- **Proposed fix:** Choose one source of truth:
  - (a) Build the browser bundle from `src/` (esbuild is already present via tsx), or
  - (b) Mark the TS modules as reference or experimental and redirect tests to the production JS.
  - This is an architecture decision for the owner.
- **Regression tests:** A parity test asserting identical outputs for shared functions on a fixed input grid, if (b) is chosen.

### BUG-020 — `CredentialStore.readAll` swallows parse errors
- **Files:** [src/integrations/CredentialStore.ts:53-62](../../src/integrations/CredentialStore.ts#L53-L62)
- **Status:** Confirmed by code.
- **Actual:** Unreadable or corrupt JSON returns `{}`, and the next `setCredential` writes `{new}`, permanently discarding every other stored credential. The write itself is non-atomic.
- **Proposed fix:** Distinguish "missing" from "corrupt", preserve the corrupt file, and write atomically.
- **Regression tests:** A corrupt store plus `setCredential` keeps the corrupt file as a backup and raises a visible error.

### BUG-021 — Dependency advisories
- **Evidence:** `npm audit` reported 5 advisories: 2 high, 1 moderate, 2 low, 0 critical.
  - `body-parser` (high, transitive via Express): DoS via trailing bytes after a compressed body. **Reachable**, because `express.json()` is mounted globally.
  - `tmp` (high, transitive via `inquirer` → `external-editor`): symlink and path traversal. Used by the interactive CLI only.
  - `qs` (moderate) and `inquirer` / `external-editor` (low).
- **Proposed fix:** `npm audit fix` for the patch-level updates; evaluate the `inquirer` major upgrade separately. Requires authorization to change the lockfile.

### BUG-032 — Approval grants are not bound to the approved version or content
- **Subsystem:** Governance and authorization
- **Files:** [src/core/TrustedExecutiveAuth.ts:5-16](../../src/core/TrustedExecutiveAuth.ts#L5-L16) (`ExecutiveGrant` fields), `verifyAndConsumeGrant`; consumers [src/core/TaskBoard.ts](../../src/core/TaskBoard.ts) (`complete_task`, `unblock_task`) and [src/learning/SelfUpdateGovernor.ts](../../src/learning/SelfUpdateGovernor.ts) (Tier 4 promotion)
- **Status:** Confirmed by code inspection; not exploited.
- **Actual:**
  - A grant identifies `principalId`, `taskId` (target ID), `action`, `reason`, `timestamp` and `expiresAt`, signed with HMAC and consumed once.
  - It does **not** carry the target's version or a hash of the content that was approved.
  - Verification therefore checks *which* object and *which* action, but not *what state* of that object was approved.
- **Expected:** An approval authorizes exactly the reviewed content. If the target changes after the decision, the grant must fail verification and the approval must be invalidated.
- **Impact:** Within the grant's validity window (5 minutes), a target modified after approval could be acted on under the earlier approval. Practical risk today is limited by the small set of grant-consuming actions and the short TTL. It becomes significant once M0 extends grants to learning promotion, skill publication and engineering gates.
- **Root cause:** The grant model predates versioned governance targets.
- **Proposed fix:** M0 WS-1 (§4.4–4.5 of the M0 plan):
  - Add `targetType`, `targetVersion`, `contentHash`, `ownerSessionId`, `approvalRecordId` and `nonce` to the grant.
  - Recompute and compare the hash at consumption.
  - Invalidate pending and approved-but-not-executed approvals when content changes.
  - Use a TTL of ≤ 120 s for approval grants.
  - Issue and consume grants server-side only.
- **Regression tests:** a grant for version *n* is rejected after the target changes to *n+1*; a content-hash mismatch at consumption is refused and audited; changing a proposal invalidates its pending approvals; existing `complete_task` / `unblock_task` flows keep working with revision binding.
- **Dependencies:** Blocked with WS-1 until Batch A is completed and independently reviewed.

---

## P3 — Minor

### BUG-022 — No graceful shutdown; constructor side effects
- **Files:** [src/core/OfficeEngine.ts:113-115](../../src/core/OfficeEngine.ts#L113-L115), [src/cli/commands.ts](../../src/cli/commands.ts)
- **Status:** Confirmed by code.
- **Actual:**
  - `engine.stop()` and `AuthTerminalService.cleanupAll()` are called only by tests. The server has no SIGINT/SIGTERM handler, so PTY children and the CLI sessions they wrap may outlive the server.
  - `new OfficeEngine()` immediately starts three interval loops and the learning scheduler, even for one-shot CLI commands (`org`, `standup`).
  - No orphans were observed during the audit.
- **Proposed fix:** Add signal handlers (close the HTTP/WS server, call `engine.stop()` and `cleanupAll()`), and move loop start-up out of the constructor into `engine.start()`.

### BUG-023 — World-writable data directory and files
- **Evidence:** `data/` is `drwxrwxrwx`, and `company_org.json`, `provider_connections.json` and others are `-rw-rw-rw-`. `credentials.enc.json` is correctly `0600`.
- **Proposed fix:** Create the directory as `0700` and files as `0600` via the shared atomic writer, and document the requirement.

### BUG-024 — Frontend resource lifecycle (suspected)
- **Evidence:**
  - `index.html` has 13 `addEventListener` calls, 0 `removeEventListener`, 399 `new THREE.*`, 0 `.dispose()` (`voxel-characters.js` does dispose characters), and 5 `setInterval` calls.
  - `/api/agents` (24 KB) is polled every 3 s and fully re-rendered via `innerHTML` ([public/index.html:6601](../../public/index.html#L6601)).
  - Ocean waves recompute 4,225 vertices and normals on the CPU every frame ([public/index.html:4983](../../public/index.html#L4983)).
- **Status:** Suspected. Heap and frame-time measurements in a real browser were not taken.
- **Proposed fix:** Measure first (Chrome DevTools heap snapshots across hire/fire cycles; frame time). Then dispose desk meshes on removal, replace polling with WS deltas, and move waves to a vertex shader.

---

## P4 — Cosmetic or low priority

### BUG-025 — Admin key compared with `!==`
- [src/server/server.ts:41](../../src/server/server.ts#L41). Use `crypto.timingSafeEqual` on equal-length buffers. The practical risk is low.

### BUG-026 — Report and documentation drift
- No Assignment 06 report exists anywhere in the repository (searched all `*.md`).
- `docs/movement-stabilization/REPORT.md` lists the Boss first-person "clock defect" as an open limitation, but [public/index.html:11681-11684](../../public/index.html#L11681-L11684) shows it fixed in the working tree.
- Fix: update the documents when this audit's remediation is reviewed.

---

## Observations

### OBS-001 — Live credential store rewritten to `{}` during the audit (unattributed)
- At **17:01:32.523 UTC**, the live `data/credentials.enc.json` was rewritten. It is now 2 bytes (`{}`), with no `.bak`.
- `deleteCredential` writes only when a record exists, so at least one stored credential (an API-key-style integration or provider key) was removed.
- **Ruled out:**
  - Every process this audit started was re-run under a guard that blocks and logs writes into the live `data/`: zero writes. The guard's own self-test confirmed it intercepts writes.
  - The per-suite test loop used a temp dir and had finished at 17:00:54.
- **Remaining candidates:**
  - A confirmed (`window.confirm`) disconnect in the UI on the dev server (PID 2666).
  - Another network client: the routes are unauthenticated on `0.0.0.0`, see BUG-001.
- **Not affected:** Claude Code and Antigravity still report `CONNECTED`. Their OAuth sessions live in the CLIs' own stores, not in this file.
- **Action for the owner:** Confirm whether you disconnected an integration or API key around 17:01 UTC, and re-enter the key if not.
