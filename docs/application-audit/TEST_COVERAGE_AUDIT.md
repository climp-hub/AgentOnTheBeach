# Test Coverage Audit

**Audit date:** 2026-11-08 · **Runner:** `tsx tests/run-all-tests.ts` (node:test), 36 suites · **Coverage tooling:** none configured (no c8/istanbul), so the coverage statements below come from reference analysis, not line coverage.

## 1. Baseline results

| Run | Exit | Suites | node:test results |
|---|---|---|---|
| `npm test` | **1** | Stopped after suite 1 of 36 | — |
| Per-suite independent run | — | **34 / 36 pass** | 401 total, 396 pass, 5 fail (3 leaf failures plus 2 parent wrappers) |

| Failing test | Root cause | Category |
|---|---|---|
| `phaseA_org #3` HR department unstaffed | The runner copies live `data/`, which contains an HR hire made in the UI (BUG-015) | Non-hermetic fixture |
| `phaseNative_auth #13` catalog vs auth agreement | `agy models` 2.7 s vs 3.5 s timeout gives inconsistent consecutive answers (BUG-014) | Real product bug plus a live-CLI dependency |
| `phaseNative_auth #16` live probe error code | Same flapping: auth false in the test, then true inside `validateConnection` (BUG-014) | Real product bug plus a live-CLI dependency |

## 2. Structural problems with the test infrastructure

1. **Seeding from live data** ([tests/run-all-tests.ts:47-58](../../tests/run-all-tests.ts#L47-L58)). Results depend on what the developer last did in the UI (BUG-015).
2. **Fail-fast `break`** ([tests/run-all-tests.ts:86](../../tests/run-all-tests.ts#L86)). One failure hides the other 35 suites, and there's no summary (BUG-016).
3. **Live external dependencies.** `phaseNative_auth` calls the real `agy` / `claude` CLIs and their auth state. The slow `phaseS0` (37 s), `phaseL` (50 s) and `phaseK` (24 s) suggest the same (suspected). Results vary by machine, login state and load.
4. **Shared singletons.** `ProviderConnectionManager`, `AuthTerminalService` and others persist across test cases in a suite, which makes order dependence possible.
5. **`OfficeEngine` starts timers** in its constructor. Tests must remember to call `engine.stop()` (only `phaseAutonomous_workplace` does).
6. **No coverage measurement, and a stringly-typed frontend.** Many "frontend" tests assert that `index.html` *contains* a function name (`html.includes('function handleAuthTerminalOutput')`). That proves presence, not behavior.

## 3. Coverage gaps that matter (modules with zero test references)

The modules carrying confirmed P0/P1 defects are exactly the ones with no tests:

| Module | Defect | Test status |
|---|---|---|
| `src/providers/OpenCodeProvider.ts` | BUG-004 shell injection, BUG-013 Linux breakage | **No tests** |
| `src/tools/FileSystemTool.ts` | BUG-005 path traversal | **No tests** |
| `src/core/ChatManager.ts` (819 LOC) | BUG-010 stores raw HTML | **No tests** |
| `src/core/EngineeringReviewService.ts` (1,085 LOC, new) | Not reviewed | **No tests** |
| `src/core/EvidenceValidator.ts` | — | **No tests** |
| `src/core/{Task,Finding,ToolExecution}Persistence.ts` | BUG-012 pattern | **No tests** |
| `src/providers/{Anthropic,Gemini,Ollama,OpenAiCompatible}Provider.ts` | — | **No tests** |
| `src/agents/BaseAgent.ts` | — | Only indirectly |
| `src/tools/{GitTool,WebSearchTool}.ts`, `src/cli/*` | — | **No tests** |

Security behaviors with **no negative tests**:
- Unauthenticated access to any mutating route (there is no table-driven auth test).
- WebSocket origin and authorization.
- Terminal action allow-list over HTTP.
- Tool-parameter tampering (`isAuthorizedActiveTesting`, `allowNetwork`, `image`, `allowPrivateDestinations`).
- Engagement flags on create.
- XSS rendering.
- Persistence corruption and recovery.

Tests that cover code **not used at runtime** (BUG-019): suites targeting `src/physics/*`, `src/workplace/*` and the TS `firstPersonController`. The suites that execute `public/voxel-characters.js` in a sandbox (`phaseMovement_stabilization`, `phaseEnvironment_physics_navigation`) are the model to follow.

## 4. Recommendations
1. Make the runner hermetic: versioned fixtures, run all suites, print a summary, exit non-zero on any failure.
2. Split the suites into `test:unit` (hermetic, required) and `test:live` (CLIs and network, opt-in via `LIVE_PROVIDER_TESTS=1`).
3. Add `c8` for line and branch coverage, report it only, and set no thresholds until there's a baseline. This is a new dev dependency and needs approval.
4. Add one regression test per bug ID as part of each fix (listed per entry in [BUG_REGISTER.md](BUG_REGISTER.md)). Never weaken an existing assertion: `phaseA #3` should be fixed by fixture isolation, not by relaxing the `0`.
5. Add a table-driven authorization test that iterates the Express route table, so new routes can't ship unguarded.
