# Remediation Plan

**Status:** PROPOSED. Awaiting owner approval. No implementation files have been changed.
**Principles (from the program brief):**
- Priority order.
- The smallest safe change per bug.
- One bug (or one tightly coupled group) per changeset.
- A regression test per fix.
- Never weaken existing assertions.
- No new dependencies without approval.
- Keep the Three.js architecture.
- Never bypass SecureExecutionRuntime.
- No commits or pushes without authorization.

## 0. Decisions required before Stage 4

| # | Decision | Recommendation | Why it matters |
|---|---|---|---|
| D1 | Default network exposure | **Bind `127.0.0.1` by default.** Allow `HOST=0.0.0.0` only together with a configured token. | Removes A2 (network) reachability for all findings in one line |
| D2 | Authentication model for the local UI | **A per-process random session token.** The server injects it into the served `index.html` (or a same-origin bootstrap endpoint); every non-GET request sends `X-Office-Token`; the WS upgrade checks the token and `Origin`. `ADMIN_API_KEY` stays as the production path. | Requires frontend `fetch` changes (one wrapper). This is the most invasive change in the plan. |
| D3 | Interactive `terminal` action | **Remove it from the HTTP surface**, keeping `login`, `status` and `logout`. If a full in-UI CLI is wanted, keep it behind D2 plus an explicit env opt-in. | It is a remote agent shell (BUG-002) |
| D4 | Physics source of truth (BUG-019) | Defer to a separate architecture task. In the short term, label the `src/physics` and `src/workplace` tests as "reference implementation". | Large scope; not a stability bug by itself |
| D5 | Dependency updates (BUG-021) | Allow `npm audit fix` (non-major only) as its own changeset | Changes `package-lock.json` |
| D6 | Test tooling | Approve splitting `test:unit` and `test:live`. Optionally approve `c8` as a dev dependency. | Changes `package.json` scripts |

## 1. Batches

Each batch is independently reviewable. Within a batch, each bug gets its own diff and regression test.

### Batch A — P0 containment (security)
| Order | Bug | Change (smallest safe) | Files | Regression test |
|---|---|---|---|---|
| A1 | BUG-001 | Loopback default bind; same-origin CORS; token middleware on mutating routes; WS `verifyClient` (origin plus token) | `src/cli/commands.ts`, `src/cli/interactive.ts`, `src/server/server.ts`, `src/server/ws.ts`, one fetch wrapper in `public/index.html` | New `tests/phaseAudit_authz.test.ts`: iterate the route table and assert 401 without a token; reject a foreign-origin WS; default host is loopback |
| A2 | BUG-002 | Drop `'terminal'` from the HTTP-accepted actions; minimal child env allow-list; bind sessions to the creator | `src/connection/AuthTerminalService.ts`, `src/server/server.ts` | `terminal` action returns 400; child env lacks secrets; a cross-session input is rejected |
| A3 | BUG-003 | Per-session subscription instead of `onAnyOutput` broadcast; omit `sessionId` from broadcasts | `src/server/server.ts`, `src/server/ws.ts`, `public/index.html` (subscribe message) | A second WS client receives no foreign terminal output |
| A4 | BUG-004 and BUG-013 | `spawn` / `execFile` with an argument array and stdin payload; platform-correct binary; wire `fallbackHandler`; report `isFallback` | `src/providers/OpenCodeProvider.ts`, `src/providers/ProviderFactory.ts` | Injection markers are never created; injected spawn asserts no shell; a fallback event is emitted |
| A5 | BUG-005 | `realpath` containment check for read, write and list; reject absolute paths and symlink escapes | `src/tools/FileSystemTool.ts` | Traversal matrix rejected; in-tree paths still work |

### Batch B — P1 governance, data integrity, secrets
| Order | Bug | Change | Files | Regression test |
|---|---|---|---|---|
| B1 | BUG-006 | Public create ignores `authorizeImmediately` / `activeTestingAuthorized` | `src/server/server.ts` | Create with flags returns `pending_authorization` |
| B2 | BUG-007 | Server-side overwrite of `isAuthorizedActiveTesting`, `allowNetwork` and `image`; network only through an authorized engagement; image allow-list | `src/core/ToolExecutionService.ts`, `src/tools/CommandRunnerTool.ts` | Captured runtime options ignore tampered params |
| B3 | BUG-008 | Remove the caller `allowPrivateDestinations`; replace with a server config flag | `src/core/ToolExecutionService.ts` | Private target still rejected with the flag set |
| B4 | BUG-009 | Validate PATCH fields (enums and types); move permission changes to an audited route | `src/server/server.ts` | 400 on invalid input; permissions not settable through the generic PATCH |
| B5 | BUG-010 | Add `escapeHtml()` and apply it at every server-data interpolation, starting with chat, memory, task, agent and proposal renderers. Add a CSP header. | `public/index.html`, `src/server/server.ts` (header) | jsdom-free string test of the renderers (extract to `voxel`-style module or test via sandbox) plus a static sink check |
| B6 | BUG-011 | Synthetic key only when `NODE_ENV==='test'`; fail closed otherwise | `src/integrations/CredentialStore.ts` | `AGENT_DATA_DIR` without a key makes `isConfigured()` false and `setCredential` throw |
| B7 | BUG-012 and BUG-020 | A shared `atomicWriteJson()` (tmp, fsync, rename) and `safeReadJson()` (corrupt file → quarantine copy, never silently replaced); adopt it in Org and Credential persistence first, then the others | new `src/core/AtomicJson.ts`, persistence classes | Truncated file is quarantined, not replaced; no partial writes |

### Batch C — P2 reliability, test infrastructure, performance
| Order | Bug | Change |
|---|---|---|
| C1 | BUG-015, BUG-016 | Hermetic fixtures, run all suites, summary table, correct exit code |
| C2 | BUG-014 | Treat a timeout as "unknown, keep last state"; require a positive auth signal; one cached snapshot per request |
| C3 | BUG-018 | Parallel probes, cached snapshot plus background refresh |
| C4 | BUG-021 | `npm audit fix` (non-major), if D5 is approved |
| C5 | BUG-017, BUG-026 | Correct the status documents with reproducible evidence (commit hash, exit codes, environment) |
| C6 | BUG-019 | Per D4 |

### Batch D — P3/P4
BUG-022 (signal handlers, `engine.start()`), BUG-023 (0700/0600 through the atomic writer), BUG-024 (measure first, then dispose and replace polling with WS), BUG-025 (`timingSafeEqual`).

## 2. Per-fix procedure (applies to every row)
1. Re-read the code and run Graphify impact analysis (`graphify affected "<symbol>"`; refresh with `graphify update .` after structural changes).
2. Write the regression test first and confirm it **fails** on the current code.
3. Implement the minimal change and confirm the test **passes**.
4. Run the focused suite, then all suites (per-suite runner until C1 lands), then `tsc`.
5. Review `git diff` for scope creep.
6. Update the bug register status (Fixed — verified by `<test>`), plus a docs note if behavior changed.
7. Hand off to independent review (Stage 5).

## 3. Stage 5 handoff package (per batch, for Antigravity)
- Changed files and bug IDs.
- Before/after behavior with the exact reproduction commands.
- Test names, exit codes and counts.
- Known limitations.
- The reviewer should independently re-run the reproduction from [BUG_REGISTER.md](BUG_REGISTER.md) against the fixed tree, not re-read Claude's conclusions.

## 4. Risks of the remediation itself
| Risk | Mitigation |
|---|---|
| D2 token breaks existing UI calls or visual QA scripts | A single fetch wrapper; the token is served same-origin; tests cover every route; visual QA scripts read the token from the bootstrap endpoint |
| Loopback default breaks Codespaces port forwarding | Codespaces forwards from inside the container to `127.0.0.1`, so it is expected to work. Verify after A1. |
| Escaping changes visible text (for example agents' markdown) | Escape by default; render markdown through an allow-listed renderer only where it's already intended |
| Atomic writes change file modes | Intended (BUG-023); document it |

## 5. Estimated size
- Batch A: about 5 changesets, roughly 300–450 changed lines including tests.
- Batch B: about 7 changesets, roughly 350–500 lines.
- Batch C: about 5 changesets.
- Batch D: small.

Recommended stopping point for the first review: **after Batch A**.
