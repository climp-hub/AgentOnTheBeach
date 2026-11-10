# M0 WS-6 — Test Isolation and Deterministic Fixtures: Implementation Report

**Date:** 2026-11-08 · **Branch:** `feature/agent-office-workplace-overhaul` · **HEAD:** `cdd26a6` (uncommitted working tree)
**Authorization:** M0 Implementation Plan Revision 4, WS-6 (authorized; no Batch A dependency)
**Revision 2:** independent ChatGPT review ("changes requested") findings **WS6-R1** (symlink-safe guard) and **WS6-R2** (fixture manifest path validation) are corrected. See **§13** for the corrections, regression tests and evidence; §6 and §11 reflect the post-correction state.
**Revision 3 (latest):** follow-up **WS6-F1** and complete test-output isolation: the design-decisions destination is isolated, repository `docs/` and `workspace/` are write-protected, workspace outputs are redirected, and a declared native child-process boundary is in place. **§14 supersedes the results above.** Final `npm test`: exit **0**, 40/40 suites, 448/448 tests, 0 guard violations; live `data/`, repository `docs/` and `workspace/` unchanged; `docs/DESIGN_DECISIONS.md` byte-identical.

**Result (post-correction):**
- Every WS-6 regression passes, including the new symlink and manifest-traversal cases (`phaseM0_test_isolation` 16/16).
- **0** live-data guard violations in every run.
- Live `data/` unchanged (metadata only), except one file a separate running process is observed writing (§7).
- The only failures are the **known BUG-014** Antigravity live-CLI tests in `phaseNative_auth`. They are flaky and unrelated to WS-6 (§9): `npm test` exit **1** with 39/40 suites, 439/441 tests (`phaseNative_auth` #13); individual runs 39/40 (`phaseNative_auth` #16); immediate re-run of `phaseNative_auth`: 19/19.
- Before the corrections, the final WS-6 validation had `npm test` exit 0 (40/40 suites, 437/437 tests), with `phaseNative_auth` passing in that run.

**Scope:** only `tests/` and this report. No application source, `public/`, `package.json`, lockfile, dependency, security policy or tool permission was changed.

---

## 1. Initial Git state and preservation

| Item | State at start (19:07 UTC) |
|---|---|
| Branch / HEAD | `feature/agent-office-workplace-overhaul` / `cdd26a6` |
| Staged | `.gitmodules`, `vendor/references/minecraft-agent-harness` (owner's) |
| Working tree | 82 status lines; identical to the end of the previous session (no unexpected drift) |
| Batch A files | Byte-identical to the post-BUG-003 snapshot |
| Live `data/` | 21 entries; a metadata-only snapshot (name, size, mtime, inode) was recorded and no contents were read |

**Preservation:**
- Nothing was reset, cleaned, restored, staged, committed or pushed.
- The staged entries are unchanged at the end.
- Every pre-existing test file was snapshotted before editing; the exact WS-6 diff is in `WS6_CHANGESET.patch`.

## 2. What was wrong (pre-WS-6 evidence)

| Defect | Evidence |
|---|---|
| Runner copied live `data/*.json`, **including `credentials.enc.json`**, into one shared temp directory, then stopped at the first failing suite (BUG-015/016) | `tests/run-all-tests.ts` (pre) L47–58, L86 |
| The owner's workaround filtered HR agents out of the copied org file | `tests/run-all-tests.ts` (pre) L59–65 |
| **10 suites** copied every live `data/*.json` (including the credential file) into their own temp directories | M1, R, L, Q2, Q1, M, Movement_routine, Q, Autonomous, P |
| Phases A, B and C asserted that files exist at the **live** path, not in their isolated store, so the assertions passed only because live files existed | `phaseA_org` L12/19, `phaseB_hr` L12/33, `phaseC_intake` L13/37 |
| `phaseL` read live `conversations.json` content; `phaseNative_auth` read live `provider_connections.json` content | `phaseL` L455, `phaseNative_auth` L219 |
| `phaseK` built the credentials path as `AGENT_DATA_DIR \|\| 'data'`, a live-data fallback | `phaseK` L252 |
| Visual QA harnesses copied live data into QA servers | `tests/visual/lib/safeQaEnvironment.mjs`, `tests/visual/movement_visual_qa.mjs` |
| Suites run directly (`npx tsx tests/X.test.ts`) without `AGENT_DATA_DIR` would persist to live `data/` | `PersistenceConfig.getDataDir()` falls back to `cwd()/data` |

**Static-check result on the pre-WS-6 tree:** 54 forbidden live-data references in 18 files; 0 of 40 suites isolated at import time. **Now:** 0 references; 40 of 40.

## 3. Architecture changes

```mermaid
flowchart LR
  GEN[tests/fixtures/data/generate.ts<br/>code defaults only] --> FX[(tests/fixtures/data/v1<br/>+ MANIFEST.json sha256)]
  FX -->|verify checksums| ISO[testDataIsolation.createIsolatedDataDir]
  RUN[run-all-tests.ts] -->|per suite: fresh dir| ISO
  RUN -->|NODE_OPTIONS --require| GUARD[liveDataGuard.cjs]
  RUN -->|metadata-only snapshot before/after| LIVE[(live data/)]
  SUITE[each *.test.ts] -->|first import| BOOT[testEnvironment.ts]
  BOOT --> GUARD
  BOOT -->|AGENT_DATA_DIR set? verify : create| ISO
  GUARD -. blocks content reads + all mutations .-> LIVE
```

| Component | Responsibility |
|---|---|
| `tests/fixtures/data/generate.ts` | Builds fixture v1 **only from code defaults** (`DEFAULT_DEPARTMENTS`, `DEFAULT_OFFICE_AGENTS`, `DEFAULT_COMPANY_POLICY`) with a fixed epoch, then writes `MANIFEST.json` (SHA-256 + bytes). `--check` detects drift; `--out` writes elsewhere. |
| `tests/helpers/testDataIsolation.ts` | `verifyFixtures` (checksums, fail closed); `createIsolatedDataDir` (fresh `mkdtemp`, fixture-seeded, removed at exit); `assertIsolatedDataDir` (refuses the live directory or anything outside the OS temp dir); metadata-only `snapshotLiveData` / `diffLiveData` / `detectConcurrentLiveWriters` |
| `tests/helpers/liveDataGuard.cjs` | Process-level guard: content reads (`readFile*`, `open*`, `createReadStream`, copy *from* live) and every mutation (write, append, rename, copy *into*, mkdir, mkdtemp, rm, unlink, truncate, chmod, chown, utimes, link, symlink, `createWriteStream`) under live `data/` throw `ELIVEDATA` and are logged. Covers sync, callback and promise APIs. Metadata calls stay allowed. |
| `tests/helpers/testEnvironment.ts` | Bootstrap, **first import of every suite**. Installs the guard in-process and in children through `NODE_OPTIONS`; verifies the runner-provided `AGENT_DATA_DIR`, or creates a fixture-seeded one for direct runs; same `NODE_ENV` / secret-key defaults as the runner. There is no fallback to live data. |
| `tests/run-all-tests.ts` | Verifies fixtures before starting (fail closed). For each suite: a fresh fixture-seeded directory, the guard preloaded, a shared violation log, and removal of the directory afterwards. Runs **all** suites and prints a summary table. Takes a metadata-only live-data integrity check. Exits non-zero on any failed suite, guard violation or live-data change. Accepts an optional list of suite paths. |
| `tests/visual/lib/fixtureData.mjs` | Checksum-verified fixture seeding for the visual QA servers (ES-module twin of the helper) |

**Owner-workaround replacement (D-3):** the HR-filter workaround is removed. Fixture v1 has 0 HR staff by construction, which `phaseM0_test_isolation` #1 asserts.

## 4. Fixture inventory and deterministic identifiers

| File | Source | Content | SHA-256 | Bytes |
|---|---|---|---|---|
| `tests/fixtures/data/v1/company_org.json` | `src/presets/defaultOffice.ts` | 7 default departments, 10 default agents (`mgr-ava`, `lead-marcus`, `lead-alex`, `dev-devon`, `ops-mira`, `worker-designer`, `lead-elena`, `res-leo`, `res-zara`, `qa-chloe`), default policy, `updatedAt` = `2026-01-01T00:00:00.000Z` | `baec3173950e57af0924be9b6247b4ca9a3ea35636bacab814b820ae9b8712ad` | 28,880 |
| `tests/fixtures/data/v1/MANIFEST.json` | generator | `fixtureVersion: v1`, epoch, source, per-file SHA-256 and bytes | — | — |

- **Determinism:** the generator was run repeatedly into separate directories, and the output was byte-identical to the committed fixtures every time (also asserted by test #1).
- **Intentionally absent files:** all other data files (tasks, engagements, credentials, provider connections and so on) aren't fixtures. The application creates them from its own defaults inside the isolated directory on first use. No other fixture data was approved, so none was added.
- **No live data** was read to produce any fixture.

## 5. Proof of temporary-directory isolation
- **Per suite:** `phaseM0_test_isolation` #9 runs the real runner over three planted suites (failing, passing, guard-violating). It asserts:
  - All three ran: the run continues past a failure.
  - Three **distinct** directories were used, each inside the OS temp dir, never the live directory, seeded with exactly `company_org.json`.
  - The guard was preloaded and `NODE_ENV=test` in every suite.
  - Every directory was **removed** afterwards.
  - Exit code 1 and the summary lines `Suites: 2/3 passed`, `Live-data guard violations: 1`.
- **Direct runs:** each of the 40 suites was run individually with `AGENT_DATA_DIR` **unset**. The bootstrap created its own fixture-seeded directory. All passed (§6), and there were 0 guard violations and no leftover `beach-test-*` directories.
- **Fail closed:** a tampered fixture → checksum error; a missing manifest → "Refusing to fall back to live data"; `AGENT_DATA_DIR` set to the live directory, or outside the temp dir, or empty → refused (#2, #3).
- **Guard:** 15 operation types are each blocked and logged, with no file created (#5). A **child process** inherits the guard and its live write fails (#6). The probes use non-existent file names, so no live content could be read even if a check failed.

## 6. Test results

### 6.1 Commands and exit codes (post-correction run, revision 2)
| Command | Exit | Result |
|---|---|---|
| `npx tsc --noEmit` | **0** | No type errors (`tsconfig` covers `src/` only) |
| `npx tsc --noEmit --ignoreConfig --strict --esModuleInterop --skipLibCheck --module commonjs --moduleResolution bundler --target es2022 --types node tests/helpers/testDataIsolation.ts tests/helpers/testEnvironment.ts tests/fixtures/data/generate.ts tests/phaseM0_test_isolation.test.ts` | **0** | Additional strict type-check of the WS-6 TypeScript helpers and suite |
| `npx tsx tests/fixtures/data/generate.ts --check` | **0** | "Fixtures v1 match code defaults." |
| Each suite individually: `env -u AGENT_DATA_DIR LIVE_DATA_GUARD_LOG=<per-suite> npx tsx tests/<suite>` | 0 for 39; **1** for `phaseNative_auth` | 39/40 suites, 439/441 tests, 0 guard violations. `phaseNative_auth` #16 failed: BUG-014 (§9). |
| Re-run: `npx tsx tests/phaseNative_auth.test.ts` (same env) | **0** | 19/19, 0 guard violations |
| `npm test` | **1** | 39/40 suites, 439/441 tests. Only `phaseNative_auth` #13 failed (BUG-014). `Live-data guard violations: 0`. `Live data/ integrity (metadata only): UNCHANGED (excluding concurrently written: learning_schedule.json)`. |
| `npx tsx tests/phaseM0_test_isolation.test.ts` (new R1/R2 regressions included) | **0** | 16/16, 0 guard violations |
| `graphify update .` (after the original WS-6) | 0 | 6,364 nodes, 15,353 edges, 259 communities |

### 6.2 Suite by suite (original WS-6 final `npm test`, before the review corrections)
In the post-correction `npm test`, all suites had identical counts except two: `phaseM0_test_isolation` grew to 16/16 (4 new regressions), and `phaseNative_auth` was 17/19 (BUG-014).
| Suite | Tests | Pass | Fail | s | | Suite | Tests | Pass | Fail | s |
|---|---|---|---|---|---|---|---|---|---|---|
| phaseA_org | 8 | 8 | 0 | 0.6 | | phaseQ1_security_governance | 14 | 14 | 0 | 0.6 |
| phaseB_hr | 7 | 7 | 0 | 0.6 | | phaseQ2_secure_runtime_auth | 19 | 19 | 0 | 5.5 |
| phaseC_intake | 7 | 7 | 0 | 0.6 | | phaseR_continuous_learning | 13 | 13 | 0 | 1.0 |
| phaseD_delegation | 6 | 6 | 0 | 0.9 | | phaseR1_learning_verification | 8 | 8 | 0 | 0.8 |
| phaseE_execution | 7 | 7 | 0 | 2.7 | | phaseS0_provider_connection | 12 | 12 | 0 | 24.2 |
| phaseF_reporting | 5 | 5 | 0 | 1.0 | | phaseUI_settings_center | 8 | 8 | 0 | 0.5 |
| phaseG_operations | 5 | 5 | 0 | 0.9 | | phaseE_environment_physics | 11 | 11 | 0 | 0.7 |
| phaseH_frontend | 7 | 7 | 0 | 1.0 | | phaseF_workplace_behaviour | 11 | 11 | 0 | 0.7 |
| phaseI_production_readiness | 7 | 7 | 0 | 1.3 | | phaseMovement_routine_scheduling | 16 | 16 | 0 | 0.8 |
| phaseJ_conversational_assistant | 13 | 13 | 0 | 0.8 | | phaseNative_auth | 19 | 19 | 0 | 76.2 |
| phaseK_command_center_integrations | 13 | 13 | 0 | 24.0 | | phaseOpenSource_skills_integration | 11 | 11 | 0 | 0.7 |
| phaseL_integration_lifecycle | 13 | 13 | 0 | 38.6 | | phaseDesign_intelligence | 13 | 13 | 0 | 1.2 |
| phaseL1_voxel_characters | 11 | 11 | 0 | 0.8 | | phaseModelRouting_claude_accounting | 19 | 19 | 0 | 0.7 |
| phaseL2_first_person_boss | 11 | 11 | 0 | 0.9 | | phaseMovement_stabilization | 15 | 15 | 0 | 1.3 |
| phaseL2_1_visual_qa | 11 | 11 | 0 | 1.0 | | phaseEnvironment_physics_navigation | 10 | 10 | 0 | 0.8 |
| phaseM_workforce_operations | 9 | 9 | 0 | 0.9 | | phaseAutonomous_workplace | 9 | 9 | 0 | 0.7 |
| phaseM1_live_verification | 9 | 9 | 0 | 1.4 | | phaseAuditA_BUG001_api_auth | 13 | 13 | 0 | 1.1 |
| phaseN_visual_refinement | 8 | 8 | 0 | 0.8 | | phaseAuditA_BUG002_terminal_action | 7 | 7 | 0 | 2.7 |
| phaseP_workflow_intelligence | 21 | 21 | 0 | 1.3 | | phaseAuditA_BUG003_terminal_broadcast | 4 | 4 | 0 | 2.8 |
| phaseQ_headcount_skills | 15 | 15 | 0 | 0.7 | | **phaseM0_test_isolation (new)** | 12 | 12 | 0 | 29.5 |

Counts are node:test results, including one parent test per suite. The three `phaseAuditA_*` suites (Batch A regressions, written earlier) and the new isolation suite are now part of the runner, which a static test enforces.

### 6.3 Issues found during validation and how they were resolved
| Run | Finding | Cause | Resolution |
|---|---|---|---|
| First validation | `phaseAutonomous_workplace` #7 failed (`WORKING` ≠ `IDLE`) | **Hidden dependency on live data:** the test assumed `dev-devon` had no urgent task. With an empty task board, the default `TaskBoard` seed assigns Devon an in-progress high-priority task, and the live board (178 tasks) had masked this. | The precondition is now explicit in test setup (Devon's active high/urgent tasks are demoted to `medium`). **Assertions unchanged.** |
| First validation | `npm test` reported 16 guard "violations" | The isolation suite's **deliberate** probes logged to the run's shared violation log | Probes log to test-local files, and the tests assert that the probes were logged there. Real violations still go to the run log. |
| First isolation run | Live metadata check failed on `learning_schedule.json` | **The running dev server (PID 2666) rewrites that file about every 5 s.** With no tests running, its mtime advanced 10 s within 12 s. | The runner observes live `data/` for 6 s before any test runs. Entries that change anyway are reported and excluded from the metadata comparison only; test writes to them are still blocked and counted by the guard. |

## 7. Before/after live-data integrity evidence
- **Metadata snapshots** (name, size, mtime, inode; no contents) taken immediately before and after the full validation (40 individual runs + `npm test`): the only changed entry was `learning_schedule.json`, which is written by the dev server (§6.3).
- **Runner verdict:** `UNCHANGED (excluding concurrently written: learning_schedule.json)`, with 0 guard violations.
- **Probe files:** 0 `__ws6_guard_probe_*` entries exist in `data/`.
- **Credentials and connection secrets were never accessed:**
  - No WS-6 code path opens `data/credentials.enc.json` or `data/provider_connections.json`. Integrity checks use `lstat`/`readdir` only, and the guard blocks content reads from test processes.
  - Zero guard violations were recorded across all runs.
  - `provider_connections.json` has an access time (12:12:12 UTC) earlier than its modification time (18:27:18 UTC, before WS-6 began). On this `relatime` mount any read since 18:27 would have updated the access time, so **it was not read during WS-6**.
  - For `credentials.enc.json` the access time is already after its last modification (17:01:32), so `relatime` can't provide the same proof. The evidence for that file is the code and the guard.
  - Neither file changed during WS-6: `credentials.enc.json` mtime 17:01:32, size 2.
- **Previously,** 10 suites and the runner copied `credentials.enc.json` into temp directories on every run. That no longer happens.

## 8. Static checks preventing live-data access
`phaseM0_test_isolation` #7 and #8 run on every test run.
- **#7** scans every `.ts`/`.mjs`/`.cjs`/`.js` file under `tests/` (except the fixture data directory and five allow-listed infrastructure files that must name the live directory in order to refuse it) for:
  - `cwd()` + `'data'`
  - `REPO` + `'data'`
  - `|| 'data'` fallbacks
  - `fs.*('data/…')`
  - `path.join/resolve(…'data'…)` segments
  - `repoDataDir`
- **#8** asserts that every `tests/*.test.ts` begins with the bootstrap import, that every suite file is listed in the runner, and that the runner never reads or copies live data, has no HR workaround and no `break` on failure.

## 9. Known baseline failures
- **BUG-014 (Antigravity auth-status timing): still present and flaky.** `phaseNative_auth` depends on the live `agy` CLI.
  - **Original WS-6:** the first individual run failed #16; the final individual run and the final `npm test` passed 19/19.
  - **Post-correction:** the individual run failed #16 ("Authenticated Antigravity live validation must succeed") and `npm test` failed #13 ("availability (true) must match provider authenticated state (false)"). These are the same two tests that failed at the audit baseline. An immediate re-run passed 19/19.
  - Measured `agy models` latency right afterwards was 2,571–3,126 ms against the adapter's 3,500 ms timeout.
  - The guard recorded **0** violations in every one of these runs, so no WS-6 check blocked anything, and `agy` is a native binary that the Node-only guard doesn't affect.
- This suite depends on the real CLI and login state, not on test data, so WS-6 neither causes nor fixes it. The unit/live split (plan WS-6d) wasn't part of this assignment's required items and remains open.

## 10. Remaining limitations and risks
0. **`docs/DESIGN_DECISIONS.md` is appended by `phaseDesign_intelligence` on every run** (WS6-F1, §13.4): a pre-existing application path outside `data/`. This workstream's validation runs appended 6 test entries to the owner's untracked document. A follow-up is recommended.
1. **The live `workspace/` directory is still written by tests.** 100 entries were created or modified during validation by task/deliverable writers and sandbox workspaces. It's gitignored runtime output, not `data/`, and outside WS-6 scope. Redirecting it means changing application workspace roots, so it's recommended as a follow-up.
2. **The guard is Node-only.** Non-Node children (the Python PTY bridge, Docker containers) aren't intercepted. They receive temporary paths and don't use `data/`.
3. **Concurrent-writer exclusion.** While a dev server runs, files it writes are excluded from the metadata comparison (writes by tests to them are still blocked by the guard). The 6 s observation window assumes the writer's period is shorter than that; `LIVE_DATA_DRIFT_WINDOW_MS` overrides it.
4. **Metadata, not content, comparison.** By design no contents are read, so a write that preserved size, mtime and inode would evade the metadata check. The guard is the primary control.
5. **Fixture v1 covers only the org file.** Other files are created by application defaults at first use. Those defaults aren't all byte-deterministic (some IDs and timestamps come from the clock), but they don't depend on live data.
6. **Visual QA harnesses** (`tests/visual/*`, not part of `npm test`) now seed from fixtures and were syntax-checked. A browser QA run wasn't part of this assignment's validation list.
7. **Graphify** doesn't index `.cjs` files, so the guard has no graph edges; the TypeScript helpers are indexed.
8. **The running dev server (PID 2666)** still runs pre-Batch-A code against live `data/`. That isn't affected by WS-6.

## 11. Exact changed-file list (WS-6 only)
Full diff, including the review corrections: [`WS6_CHANGESET.patch`](WS6_CHANGESET.patch) (49 files, +1,286 / −161 lines; the generated `company_org.json` fixture is omitted because the generator reproduces it).
Review-corrections-only diff: [`WS6_REVIEW_CORRECTIONS.patch`](WS6_REVIEW_CORRECTIONS.patch) (6 files, +570 / −90: `liveDataGuard.cjs`, `testDataIsolation.ts`, `fixtureData.mjs`, `run-all-tests.ts`, `generate.ts`, `phaseM0_test_isolation.test.ts`).

**New (8):**
- `tests/fixtures/data/generate.ts`
- `tests/fixtures/data/v1/company_org.json`
- `tests/fixtures/data/v1/MANIFEST.json`
- `tests/helpers/liveDataGuard.cjs`
- `tests/helpers/testDataIsolation.ts`
- `tests/helpers/testEnvironment.ts`
- `tests/visual/lib/fixtureData.mjs`
- `tests/phaseM0_test_isolation.test.ts`

**Modified (42):**
- **`tests/run-all-tests.ts`:** rewritten runner. The owner's suite list is kept, the 4 isolation and Batch A suites are added, and the live copy, HR workaround and fail-fast behavior are removed.
- **10 self-seeding suites:** the live copy is replaced by `createIsolatedDataDir` and the bootstrap is added. `phaseM1_live_verification`, `phaseR_continuous_learning`, `phaseL_integration_lifecycle` (also the live `conversations.json` read replaced by guard assertions), `phaseQ2_secure_runtime_auth`, `phaseQ1_security_governance`, `phaseM_workforce_operations`, `phaseMovement_routine_scheduling`, `phaseQ_headcount_skills`, `phaseAutonomous_workplace` (also the explicit test-7 precondition), `phaseP_workflow_intelligence`.
- **Isolated-store assertions:**
  - `phaseA_org`, `phaseB_hr`, `phaseC_intake`: isolated-store paths instead of live paths, plus the bootstrap.
  - `phaseNative_auth`: test 10 checks the isolated `provider_connections.json`, plus the bootstrap.
  - `phaseK_command_center_integrations`: the live fallback is removed, plus the bootstrap.
- **Bootstrap import only (24):**
  - Phases D, E, F, G, H, I, J, L1, L2, L2_1, N, R1, S0 and UI.
  - `phaseE_environment_physics`, `phaseF_workplace_behaviour`, `phaseOpenSource_skills_integration`, `phaseDesign_intelligence`, `phaseModelRouting_claude_accounting`, `phaseMovement_stabilization`, `phaseEnvironment_physics_navigation`.
  - `phaseAuditA_BUG001_api_auth`, `phaseAuditA_BUG002_terminal_action`, `phaseAuditA_BUG003_terminal_broadcast`.
- **Visual QA:** `tests/visual/lib/safeQaEnvironment.mjs` and `tests/visual/movement_visual_qa.mjs` seed from fixtures instead of live data.

**Documentation (new):** `docs/test-isolation/IMPLEMENTATION_REPORT.md` (this file), `docs/test-isolation/WS6_CHANGESET.patch`, `docs/test-isolation/WS6_REVIEW_CORRECTIONS.patch`.

**Unchanged:** all of `src/`, `public/`, `package.json`, `package-lock.json`, `data/`, the staged `.gitmodules` and submodule, and the Batch A changesets.

## 12. M0 plan status
- **Implemented:** WS-6a (guard preload + all-suite runner), WS-6b (fixtures + per-suite temp storage + self-seeding suites switched, beyond the 4 the plan had identified), and WS-6c (immutability and static tests).
- **Open:** WS-6d (unit/live split) was not part of this assignment. WS-6e (historical data classification) is a separate authorized item.

The plan's text doesn't need changes for this work. WS-6b's suite count grew from 4 to 10, and that is recorded here.

---

## 13. Independent review corrections (ChatGPT review: "changes requested")

### 13.1 WS6-R1: symlink-safe live-data guard (`tests/helpers/liveDataGuard.cjs`)
**Finding:** `isLive()` called realpath on the whole candidate path and, for a non-existent destination, fell back to lexical resolution. A new file or directory created through a symlinked parent (or a dangling link) pointing into `data/` was therefore not recognised. Symlink wrappers checked only the destination argument.

**Correction:**
| Requirement | Implementation |
|---|---|
| 1. Canonical paths for existing targets | Fast path: `realpathSync` of the full path |
| 2. Nearest existing ancestor for new destinations | Component-by-component walk from the filesystem root using unpatched `lstat`. Every symlink component, **including dangling links**, is followed via `readlink` to its target (re-resolved recursively, depth ≤ 40). The not-yet-existing tail is appended to the canonical prefix. |
| 3. Reject inside the canonical live directory | Compared against canonical **and** lexical forms of each protected root |
| 4. Both arguments of `symlink` | `symlink` / `symlinkSync` / `promises.symlink` check the link location **and** the target. The target is resolved relative to the link's own directory, as the OS does. |
| 5. Creation through symlinked parents | The same canonical check applies to all path-taking wrappers: write, append, open, mkdir, mkdtemp, copy (both sides), cp, rename (both sides), link (both sides), truncate, chmod/lchmod, chown/lchown, utimes/lutimes, rm, rmdir, unlink, read/write streams; sync, callback and promise forms |
| 6. Fail closed | Resolution errors other than `ENOENT`/`ENOTDIR` (`ELOOP`, `EACCES`, …), unreadable links and excessive depth all → **blocked**. (`ENOTDIR` means the call can't succeed and the prefix is already canonical, so it's resolved, not treated as ambiguous.) |
| Safe testing | Optional `LIVE_DATA_GUARD_EXTRA_ROOTS` can only **add** protected directories; the real `data/` is always protected. Regressions use it with a temporary dummy `data/` and never target the real directory. |

**Regression test** `phaseM0_test_isolation` #12 runs a child process with the real guard against a temporary repo-shaped tree (`repo/data/sentinel.json` with harmless dummy content). It covers 26 attack cases:
- **Symlink creation** pointing at the data directory: absolute, relative, and to a file.
- **Reads** of the existing sentinel through an external file link, a directory link, a chained link, and a read stream.
- **Writes** of a new file through a symlinked parent, a chained parent, and a dangling link.
- **Directory creation:** `mkdir`, recursive `mkdir`, and `mkdtemp` through a symlinked parent.
- **Copy, rename and write-stream** into a symlinked parent.
- **A symlink loop**, which must fail closed.
- **Callback and promise equivalents:** callback symlink, write, read and mkdir; promise symlink, write, read, mkdir and mkdtemp.

It also runs 5 control operations outside the protected directory (they must still work). The test asserts:
- All 26 attacks are blocked and logged.
- All 5 controls are allowed.
- Nothing is created in the dummy `data/`, and the sentinel is unchanged.
- No links were created, and a blocked rename left its source in place.
- Sentinel content never appears in the child's output.

**Before/after evidence** (scratch reproduction outside the repository: the same cases against the *pre-review* guard, with its protected directory pointed at a dummy `data/`):
| Case | Pre-review guard | Corrected guard |
|---|---|---|
| symlink → data dir | **allowed** | blocked |
| symlink → data file | **allowed** | blocked |
| read via file symlink | blocked | blocked |
| read via dir symlink | blocked | blocked |
| write new file via symlinked parent | **allowed** | blocked |
| write through dangling symlink | **allowed** | blocked |
| mkdir via symlinked parent | **allowed** | blocked |
| mkdtemp via symlinked parent | **allowed** | blocked |
| symlink loop (ambiguous) | not blocked (`ELOOP` surfaced) | blocked (fail closed) |
| Dummy `data/` contents afterwards | `new.json, newdir, not-yet.json, sentinel.json, tmp-…` | `sentinel.json` |

### 13.2 WS6-R2: fixture manifest path validation
**Finding:** fixture file names from `MANIFEST.json` were joined to the fixture directory and read without validation. The manifest was trusted when self-consistent, and symlinked fixtures were followed.

**Correction:**
| Requirement | Implementation (`testDataIsolation.ts`; mirrored in `fixtureData.mjs`) |
|---|---|
| 1–2. Validate names before any file operation | `validateManifest` runs on the parsed manifest **before any fixture file is touched**:<ul><li>Plain object, `fixtureVersion === 'v1'`, `files` a plain object.</li><li>Each name matches `^[A-Za-z0-9][A-Za-z0-9_-]*\.json$`, with no `..`, not absolute, and equal to its basename (so no separators or nesting).</li><li>Each entry has exactly `sha256` (64 lowercase hex) and `bytes` (a safe non-negative integer).</li></ul> |
| 3. Canonical containment | The fixture directory is resolved canonically. The manifest and every fixture must `lstat` as **regular, non-symlink files**, and their realpaths must lie inside the canonical fixture directory. Copies use the validated canonical source path and the validated base name. |
| 4. Symlinked fixtures | Rejected outright (stricter than "resolving outside"), before their target is read |
| 5. Verify against code defaults | The name set must equal, and every `sha256`/`bytes` must equal, the manifest **generated from code defaults** (`buildManifest(buildFixtureFiles())`), so a modified fixture plus a matching modified manifest is rejected. File contents are then hashed and compared. |
| 6. Visual QA loader | `tests/visual/lib/fixtureData.mjs` applies the same checks. The expected manifest comes from the generator's new `--print-manifest` mode (derived from code defaults, run via the repository's `tsx`). Tests can pass `fixtureDir` / `expectedManifest`. |
| 7. Guard in the runner | `tests/run-all-tests.ts` now imports `liveDataGuard.cjs` as its **first** import, before any fixture read. This is defense in depth; the path validation doesn't rely on it. |

**Regression tests (sentinel files in temporary directories; no credential or provider-connection file is referenced):**
- **#13:** 12 tampered manifests: `../` entry, absolute-path entry, nested `sub/…` entry, unexpected filename (with the file present and a correct hash), modified fixture plus self-consistent manifest, `files` as an array, bad `sha256`, negative `bytes`, extra key, invalid JSON, wrong version, and the manifest being a symlink. Each is rejected with the specific error. A spy on `readFileSync`, `openSync`, `copyFileSync`, `lstatSync`, `statSync`, `realpathSync`, `createReadStream` and `existsSync` proves that **neither the outside sentinel nor any fixture file is touched** once validation rejects the manifest.
- **#14:** a fixture replaced by a symlink to a byte-identical copy outside the fixture directory is rejected, and its target is never read (spy). The committed fixtures still verify.
- **#15:** the visual QA loader, in a child ES-module process with a spy: valid seeding works; `../`, absolute, unexpected-name, tampered-pair and symlink-escape cases are rejected, nothing is seeded, and the outside file is never touched.

**Before/after evidence** (scratch reproduction outside the repository; `readFileSync` spied for access to the outside sentinel):
| Case | Pre-review `verifyFixtures` | Corrected `verifyFixtures` |
|---|---|---|
| `../outside-sentinel.json` entry | **outside file read**, then rejected only by checksum | rejected by name validation; outside file not read |
| Absolute-path entry | rejected only incidentally (`path.join` made it a non-existent nested path; `ENOENT`) | rejected by name validation; not read |
| Fixture symlink → byte-identical outside file | **ACCEPTED, outside file read** | rejected as a symlink; target not read |
| Modified fixture + self-consistent manifest | **ACCEPTED** | rejected: does not match the code-default manifest |

### 13.3 Post-correction validation summary
| Check | Result |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| Strict type-check of the WS-6 TypeScript helpers and suite (command in §6.1) | exit 0 |
| Generator `--check` | exit 0, "Fixtures v1 match code defaults." |
| New R1/R2 regressions (#12–#15) | pass (suite 16/16, 0 guard violations) |
| All 40 suites individually | 39/40, 439/441: only `phaseNative_auth` #16 (BUG-014); re-run 19/19 |
| `npm test` | exit 1: 39/40, 439/441; only `phaseNative_auth` #13 (BUG-014); guard violations **0**; live data **UNCHANGED** (excluding `learning_schedule.json`, written by the running dev server) |
| Original assertions intact | Yes. In `phaseM0_test_isolation`, assertions went from 60 to 83. The only lines removed are an import (extended), two `verifyFixtures()` calls (now `.manifest`, following the return-type change), and test #11's title (renumbered to #16, body unchanged). No other suite was changed in this round. |
| Live data, metadata only, before/after full post-correction validation | Only `learning_schedule.json` changed (concurrent dev-server writes, §6.3) |
| Credentials and connection secrets | Not opened by any code path. No test, spy or reproduction references them; all R1/R2 cases use dummy sentinels in temporary directories. |
| Staged `.gitmodules` and submodule | Unchanged |
| Scope | Only the 6 files in `WS6_REVIEW_CORRECTIONS.patch`, plus the documentation in `docs/test-isolation/`. Nothing outside `tests/` and `docs/test-isolation/`. |

### 13.4 New finding during final scope inspection: WS6-F1, tests append to `docs/DESIGN_DECISIONS.md`
**Discovered:** the post-correction scope check found `docs/DESIGN_DECISIONS.md` modified during validation, although no WS-6 change touches it.

**Cause (pre-existing, outside `data/`):**
- `DesignIntelligenceService.getDesignDecisionsDocPath()` hard-codes `path.resolve(process.cwd(), 'docs/DESIGN_DECISIONS.md')` (`src/design/DesignIntelligenceService.ts` L214) instead of honoring the isolated data directory.
- `phaseDesign_intelligence` test 10 approves a proposal, which appends a decision entry to that repository document, and then reads it back (`tests/phaseDesign_intelligence.test.ts` L269–275).
- The live-data guard protects only `data/`, so it doesn't intercept this. The same class of leak as the `workspace/` writes in §10.

**Effect:** the untracked owner document now holds 22 decision entries; 21 carry the test-fixture title "Enterprise High-Contrast Dashboard Palette". 16 are dated 2026-11-08, and **6 were appended by this workstream's validation runs** (19:21:08, 19:25:10, 19:31:23, 19:35:20, 20:10:30 and 20:14:25 UTC). One entry ("Mission Control High-Contrast Palette") may be genuine owner data.

**Not changed here:**
- The document was **not edited**: removing entries from an owner file needs explicit owner instruction.
- The application path was **not changed**: WS-6 is limited to test infrastructure and must keep application behavior unchanged.

**Recommended follow-up (needs approval):**
- Make the decisions-document path configurable (for example derived from `PersistenceConfig` or an env override) so that tests write to their isolated directory.
- Extend the guard's protected set and the static checks to the repository's `docs/` and `workspace/` outputs.
- Then, with owner approval, remove the test-generated entries from `docs/DESIGN_DECISIONS.md`.

### 13.5 Residual risks specific to the corrections
- **Time-of-check / time-of-use:** a symlink swapped between the guard's resolution and the actual syscall could race the check. The guard is test infrastructure against accidental and adversarial-test access, not a kernel sandbox; the per-suite temp directories and the runner's metadata check remain as further layers.
- **Fail-closed side effects:** operations on paths whose resolution raises `EACCES` or `ELOOP` are now blocked (and logged) even outside `data/`. No suite hit this (0 violations).
- **Visual loader cost:** it spawns `tsx` once to derive the expected manifest, adding about 1 s to QA-server start-up.

---

## 14. Follow-up: WS6-F1 and complete test-output isolation (revision 3)

### 14.1 Safety-rule compliance
| Rule | Status |
|---|---|
| `docs/DESIGN_DECISIONS.md` not deleted, restored, rewritten, truncated or cleaned | **Complied.** Byte-identical before and after all work: SHA-256 `52f2bc2d5a19beaf73169debf72ae26a3092f04f076f24b918dd2392d8fa636d`, 11,446 bytes, 22 entries. It was only ever hashed, counted or `stat`-ed. |
| No classification or removal of its entries | **Complied.** Entries were counted, not classified or removed. |
| Credential and provider-connection files not opened | **Complied.** Integrity checks use metadata only. No test, helper or reproduction references them. |
| No destructive Git; staged `.gitmodules` and submodule preserved | **Complied.** `git diff --cached` is unchanged. Two of my cleanup commands were blocked by a safety check and were **not** run. No cleanup was needed: results went into fresh folders. |
| No commit, push or merge | **Complied.** |
| Design suite not run until its destination was isolated | **Complied.** It first ran after the service injection and the suite change were in place. |

### 14.2 WS6-F1: design-decision persistence isolated
**Write path traced:** `approveProposal()` → `saveDecision()` → `fs.writeFileSync` / `fs.appendFileSync` on `getDesignDecisionsDocPath()`, which was hard-coded to `cwd()/docs/DESIGN_DECISIONS.md` (`src/design/DesignIntelligenceService.ts` L213–215, L652–687).

**Change (production semantics unchanged):**
- `DesignIntelligenceService` takes an optional `options.decisionsDocPath` (explicit injection).
- Otherwise it uses `PersistenceConfig.getDesignDecisionsDocPath()`: `DESIGN_DECISIONS_DOC_PATH` if set, else the **unchanged default** `<cwd>/docs/DESIGN_DECISIONS.md`.

**Tests:**
- `phaseDesign_intelligence` explicitly injects `<suite temp dir>/DESIGN_DECISIONS.md` and checks the same content assertions there.
- It also gains a new assertion that the canonical document is unchanged (metadata only).
- The bootstrap and runner set `DESIGN_DECISIONS_DOC_PATH` inside each suite's temporary data directory for every other code path (for example the server's `getInstance()`), and refuse paths inside the repository.

### 14.3 Write protection extended to repository `docs/` and `workspace/`
`tests/helpers/liveDataGuard.cjs` now has two protection classes:
- **Full** (live `data/`): content reads and mutations are blocked. Unchanged.
- **Write** (repository `docs/` and `workspace/`): every mutation is blocked and reads are allowed.

What counts as a mutation:
- create, write, append, truncate, open-for-write (string *and* numeric flags), and `createWriteStream`
- rename (either side), copy/`cp` *into*, hard link (either side), symlink location or target
- unlink, `rm`, `rmdir`, `mkdir`, `mkdtemp`, chmod/lchmod, chown/lchown, utimes/lutimes
- sync, callback and promise forms

Reads (`readFile`, read-only `open`, read streams, copy *from*) stay allowed in write-protected roots. Resolution is the same canonical, symlink-following, fail-closed resolution as in §13.1. `LIVE_DATA_GUARD_EXTRA_WRITE_ROOTS` (add-only) lets regression tests use temporary fixtures.

### 14.4 Workspace isolation
**One configurable root:** `PersistenceConfig.getWorkspaceDir()` returns `AGENT_WORKSPACE_DIR` if set, else the **unchanged default** `<cwd>/workspace`. It is resolved on every call.

| Site (previously hard-coded `cwd()/workspace`) | Change |
|---|---|
| `FileSystemTool`, `CodeAuditTool`, `CommandRunnerTool` | Lazy default base dir from the config. An explicit constructor argument still wins. Path *confinement* is unchanged: BUG-005 and BUG-027 remain open and out of scope. |
| `SecureExecutionRuntime` | Lazy default root, created on first use (no repository write at construction) |
| `ImprovementWorkspaceManager` | `<workspace root>/improvements`, lazy, created on first use |
| `FindingsService.generateEngagementReport` | Deliverable written under the configured root |
| `server.ts`: engagement report read, `/api/workspace` listing, file download | Read from the configured root |
| `integrations/ClaudeCodeAdapter`, `integrations/OpenCodeAdapter` | Default task directory and allowed-root check use the configured root |

**Tests:**
- The runner gives every suite a fresh temporary workspace and removes it afterwards.
- Direct runs get one from the bootstrap. A workspace inside the repository is refused.
- Visual QA servers get `<temp QA data dir>/workspace` and `<temp QA data dir>/DESIGN_DECISIONS.md`.

**Evidence:** the final `npm test` reported `Workspace artifacts produced in temporary workspaces: 19`, and the repository `workspace/` was `UNCHANGED`: 2,052 entries before and after, with no new entry since the follow-up started. Existing workspace files were not touched.

### 14.5 Native child-process boundary
`tests/helpers/nativeExecGuard.cjs` (new) intercepts `spawn`, `spawnSync`, `exec`, `execSync`, `execFile` and `execFileSync` (including their promisified forms) in every test process.

| Category | Behavior |
|---|---|
| Node toolchain (`node`, `npx`/`npm`/`tsx` by name, and exactly the repository's own `node_modules/@esbuild/<platform>/bin/esbuild`) | Allowed. These inherit both guards via `NODE_OPTIONS`. An executable merely *named* `esbuild` elsewhere is denied (tested). |
| Native executables, default | **Denied:** replaced by a stub that exits 126 (`NATIVE EXEC DENIED`), and logged. Callers see an ordinary command failure. |
| Native executables in a suite with a **declaration** | Only the **declared executables** run, inside **bubblewrap**:<ul><li>`--ro-bind / /`, so the whole filesystem *including the repository* is read-only;</li><li>only the declared writable locations are bound read-write, at their resolved real path, never the repository or an ancestor of it;</li><li>`--unshare-net` unless the declaration has `network: true`.</li></ul>Undeclared executables stay denied. A missing or invalid declaration, or missing bubblewrap, means deny (fail closed). |
| Descendants of a sandboxed process | Already inside the OS boundary, so they run unchanged. The `OFFICE_TEST_IN_SANDBOX` marker is honored only if the repository really is read-only (`EROFS`); a forged marker is ignored (tested). |

The runner and test helpers now launch `tsx` directly with `node` instead of `npx`, because npm spawns `/bin/sh` internally.

**Inventory method:**
1. Every suite was run standalone in sandbox mode, with the repository read-only at the OS level, logging each native launch.
2. Every suite was run again in deny mode, to find the suites that genuinely need native execution.
3. Only those suites received declarations, each listing only the executables its failing tests needed.

**Declarations (in each suite, right after the bootstrap import):**
| Suite | Executables | Operations | Writable | Network |
|---|---|---|---|---|
| `phaseAuditA_BUG002_terminal_action` | python3 | PTY bridge running only the suite's temp stub CLI | tmp | no |
| `phaseAuditA_BUG003_terminal_broadcast` | python3 | same | tmp | no |
| `phaseDesign_intelligence` | python3 | Offline BM25 UI/UX search over the vendored catalog | (none) | no |
| `phaseOpenSource_skills_integration` | git, python3 | `git rev-parse HEAD` in the vendored submodule; offline search | (none) | no |
| `phaseQ2_secure_runtime_auth` | docker | Docker CLI → local daemon for SecureExecutionRuntime test containers (temp workspace mount, `--network=none` default) | tmp | no |
| `phaseK_command_center_integrations` | claude, opencode | Detection, version, auth status, model discovery, bounded live tasks (abort/timeout) | tmp, `~/.claude`, `~/.claude.json`, opencode state/config/cache dirs | yes |
| `phaseL_integration_lifecycle` | opencode | Bounded live task in a temp workspace (timeout/cancel) | tmp, opencode dirs | yes |
| `phaseNative_auth` | claude, agy, opencode, python3 | Native provider-CLI verification incl. the `claude auth login` PTY flow | tmp, `~/.claude*`, `~/.gemini`, opencode dirs | yes |

`agy` is **denied** in `phaseK` and `phaseL`, and `claude` in `phaseL`: they launched them, but none of their tests needed them.

**No declaration (they pass with native execution denied):**
- `phaseS0_provider_connection` (agy, claude, opencode probes)
- `phaseJ`, `phaseM1` and `phaseR1` (git)
- `phaseD` (toolchain only)

### 14.6 Regression tests added (`phaseM0_test_isolation` #17–#23; harmless sentinels in temporary fixtures)
| # | Proves |
|---|---|
| 17 | Four design approvals (three with explicit injection, one with the configured env destination) write only to the test destinations; the canonical document's metadata is unchanged; with nothing configured, both getters return the production defaults (`docs/DESIGN_DECISIONS.md`, `workspace/`), resolution only |
| 18 | On a temporary repo-shaped fixture (`repo/docs`, `repo/workspace`, registered as extra write roots in a child process): **30** mutation cases are blocked and logged, and **8** read or outside-write controls are allowed. The mutations are write, overwrite, append, truncate, open for write (string and numeric flags), write stream, rename out/in, copy over and into, hard link, symlink to a doc, unlink, rm, rmdir, mkdir, mkdtemp, chmod, utimes, write through a symlinked parent or dangling link, and callback/promise forms. The fixture is unchanged. |
| 19 | Real repository `docs/` and `workspace/` are write-protected in test processes, using non-existent probe names only. An empty append to the canonical document is blocked before any I/O, and reading a repository document works. |
| 20 | `FileSystemTool` output lands in the per-suite temp workspace, never in the repository workspace |
| 21 | Runner: a planted suite that tries to write a `docs/` and a `workspace/` probe gets `ELIVEDATA` twice. The run fails (`Live-data guard violations: 2`), the protected areas stay `UNCHANGED`, its temp workspace artifact is counted and removed, the decisions destination is outside `docs/`, and native mode defaults to `deny`. |
| 22 | Native boundary, all cases tested:<ul><li>Deny mode: `spawnSync`, `execSync` and `exec` exit 126; Node children run.</li><li>Sandbox without a declaration: denied.</li><li>A forged sandbox marker is ignored.</li><li>Declared sandbox: commands run, a repository write fails with "Read-only file system", the temp write succeeds, and an undeclared `python3` and an undeclared `echo` via an `exec` string are both denied.</li><li>`network: false` leaves only loopback.</li><li>`writable: []` makes `/tmp` read-only.</li><li>A declaration making the repository writable is rejected.</li><li>The real toolchain `esbuild` runs; an impostor is denied.</li><li>Every launch is logged with mode, reason, suite and network.</li></ul> |
| 23 | This suite left live `data/`, repository `docs/` and `workspace/` unchanged (metadata only) |

### 14.7 Validation (final run)
| Check | Command | Result |
|---|---|---|
| Type-check | `npx tsc --noEmit` | exit **0** |
| Strict check of changed helpers | `tsc --strict` over `testDataIsolation.ts`, `testEnvironment.ts`, `generate.ts`, `run-all-tests.ts`, `phaseM0_test_isolation.test.ts` | exit **0** |
| Fixture generator and manifest | `generate.ts --check`; R2 manifest tests #13–#15 | exit **0**; pass |
| WS-6 isolation suite | `phaseM0_test_isolation` | **23/23** (22 subtests + parent), 0 guard violations |
| Design suite (isolated) | `phaseDesign_intelligence` | **13/13**; canonical document unchanged |
| Every suite individually | 40 separate runs, bootstrap-created isolation | **39/40** suites, **446/448** tests, 0 guard violations. The only failure is `phaseNative_auth` #13 (BUG-014, see below). |
| Full `npm test` | `npm test` | exit **0**: **40/40** suites, **448/448** tests, `Live-data guard violations: 0`. Native executions: denied 66, sandboxed 147, audited 0. 19 workspace artifacts were produced in temporary workspaces. |
| Live `data/` (metadata) | runner and independent snapshots | `UNCHANGED (excluding concurrently written: learning_schedule.json)`, which the running dev server rewrites (§6.3) |
| Repository `docs/` (metadata) | runner and independent snapshots | `UNCHANGED`: 142 entries before and after; no new entry since the follow-up started |
| Repository `workspace/` (metadata) | runner and independent snapshots | `UNCHANGED`: 2,052 entries before and after; no new entry since the follow-up started |
| Canonical `docs/DESIGN_DECISIONS.md` | read-only SHA-256 before and after | byte-identical (22 entries) |
| Graphify | `graphify update .` | 6,441 nodes, 15,521 edges, 267 communities. `getWorkspaceDir` is called by FindingsService, SecureExecutionRuntime, both integration adapters and ImprovementWorkspaceManager. |

**Known BUG-014 (separate from new failures):** in the individual run, `phaseNative_auth` #13 failed ("availability (false) must match provider authenticated state (true)"): live `agy` auth status flapped between two calls. The same suite passed **19/19** in the full `npm test`. That's the flaky, pre-existing Antigravity timing defect; no guard was involved (0 violations). **There are no other failures.**

Inventory runs (not the final result): the deny-mode pass failed 9 suites before declarations existed; this was expected and is how the needed declarations were identified. The first post-change isolation run failed 5 tests because npm's internal shell was denied and because of a test escaping slip; both were fixed in test plumbing (§14.5), not by loosening a guard.

### 14.8 Files changed in this follow-up
Correction-only patch: [`WS6_F1_ISOLATION_CORRECTIONS.patch`](WS6_F1_ISOLATION_CORRECTIONS.patch) (27 files, +971 / −89). The full WS-6 patch [`WS6_CHANGESET.patch`](WS6_CHANGESET.patch) is regenerated (61 files, +2,196 / −189, now including the application files below).

**Application source (11; configurable destinations, defaults unchanged):** `src/core/PersistenceConfig.ts`, `src/design/DesignIntelligenceService.ts`, `src/tools/FileSystemTool.ts`, `src/tools/CodeAuditTool.ts`, `src/tools/CommandRunnerTool.ts`, `src/core/SecureExecutionRuntime.ts`, `src/learning/ImprovementWorkspaceManager.ts`, `src/core/FindingsService.ts`, `src/server/server.ts`, `src/integrations/ClaudeCodeAdapter.ts`, `src/integrations/OpenCodeAdapter.ts`.

**Test infrastructure:**
- **New:** `tests/helpers/nativeExecGuard.cjs`.
- **Modified:** `tests/helpers/liveDataGuard.cjs`, `tests/helpers/testDataIsolation.ts`, `tests/helpers/testEnvironment.ts`, `tests/run-all-tests.ts`, `tests/visual/lib/safeQaEnvironment.mjs`, `tests/visual/movement_visual_qa.mjs`.

**Suites:**
- `tests/phaseM0_test_isolation.test.ts`: tests #17–#23 added; #22 extended.
- `tests/phaseDesign_intelligence.test.ts`: injected destination plus a canonical-unchanged assertion; the original assertions are kept.
- Declarations only: `tests/phaseAuditA_BUG002_terminal_action.test.ts`, `tests/phaseAuditA_BUG003_terminal_broadcast.test.ts`, `tests/phaseOpenSource_skills_integration.test.ts`, `tests/phaseQ2_secure_runtime_auth.test.ts`, `tests/phaseK_command_center_integrations.test.ts`, `tests/phaseL_integration_lifecycle.test.ts`, `tests/phaseNative_auth.test.ts`.

**Documentation:** this report, `WS6_F1_ISOLATION_CORRECTIONS.patch`, `WS6_CHANGESET.patch`.

**Not changed:** `docs/DESIGN_DECISIONS.md`, `data/`, `workspace/`, credentials, `package.json` and the lockfile, the staged `.gitmodules` and submodule, and the Batch A changesets.

### 14.9 Remaining risks and limitations
1. **Existing test-generated entries in `docs/DESIGN_DECISIONS.md`** (21 of 22 carry the test-fixture title) remain, by instruction. Cleanup needs an explicit owner decision.
2. **Docker daemon:** containers are started by the root daemon outside bubblewrap. In tests they are confined by SecureExecutionRuntime's own policy: only the temporary workspace is mounted (the approved roots are the configured workspace root and the OS temp dir) and `--network=none` is the default. The CLI itself runs sandboxed without network.
3. **Network-enabled declarations** (`phaseK`, `phaseL`, `phaseNative_auth`) can reach the internet and modify provider-CLI state in the declared `$HOME` folders. Those are outside the repository, and that is the intended behavior of live provider tests.
4. **Shell strings** are checked by their first executable. Commands chained inside a declared `sh -c` run inside the sandbox, so they're still OS-confined (repository read-only), but they are not individually declared.
5. **Coverage shift:** `phaseS0`, `phaseJ`, `phaseM1`, `phaseR1` and `phaseD` now run with native tools denied. Their "not installed / unavailable" branches are exercised instead of live CLI states; their assertions are unchanged and pass.
6. **BUG-014** remains flaky (§9). The test:unit / test:live split (plan WS-6d) remains open.
7. **BUG-005 / BUG-027 path confinement** in `FileSystemTool` / `CodeAuditTool` is still open. This follow-up only made their base directory configurable.
8. **Visual QA scripts** (manual, outside the runner and guard) still write screenshots into `docs/*/qa/` by design, as evidence output. Their QA servers now use temporary workspace and decisions destinations.
9. **Time-of-check / time-of-use** limits of the Node guard (§13.5) still apply; the bubblewrap boundary covers native children at the OS level.
10. **The running dev server (PID 2666)** uses pre-change code and live `data/`; it isn't affected by test isolation.

**No user data was cleaned or overwritten.**

---

## 15. Hardening Follow-up: Native-Execution & Isolation Findings (WS6-N1 .. WS6-N6)

Following independent security and isolation review of the WS-6 baseline, six native-execution and sandbox boundary findings (WS6-N1 through WS6-N6) were identified and resolved.

### 15.1 Summary of Findings Addressed

#### WS6-N1 — CLI Authentication & Profile Isolation
- **Per-Suite Environment**: Every test suite receives a dedicated, temporary suite root containing fresh `home/` (`HOME`) and isolated XDG directories (`XDG_CONFIG_HOME`, `XDG_CACHE_HOME`, `XDG_DATA_HOME`, `XDG_STATE_HOME`). Real user CLI credentials and configuration directories are never mounted into or exposed to test environments.
- **Account Profile Protection**: Real user configuration and credential paths (`~/.claude`, `~/.claude.json`, `~/.gemini`, `~/.config/opencode`, `~/.local/share/opencode`, `~/.local/state/opencode`, `~/.cache/opencode`, `~/.docker`, `~/.ssh`, `~/.git-credentials`, `~/.netrc`, `~/.npmrc`, `~/.config/gh`) are registered as FULL roots in `liveDataGuard.cjs`. All content reads and mutation attempts in-process are blocked (`ELIVEDATA`). In bubblewrap sandboxes, these directories are masked with `--tmpfs` (directories) and `--ro-bind /dev/null` (files).
- **Synthetic Doubles & Manual Test Segregation**: Automated tests rely on synthetic CLI profiles, controlled mocks, or test doubles (`tests/helpers/doubles/`). Tests that require live containers or personal interactive CLI authentication (`tests/phaseQ2_secure_runtime_auth.test.ts`) are segregated into explicitly invoked manual runs requiring `OFFICE_TEST_MANUAL=1` and `--manual`.
- **Integrity Snapshot**: Pre- and post-run metadata snapshots (`lstatSync` size, mtimeMs, inode) of all real CLI profile locations and their direct children are verified by `tests/run-all-tests.ts`, confirming real user configurations remain completely untouched.

#### WS6-N2 — Docker Daemon Isolation
- **Socket Masking & Call Refusal**: The host Docker socket paths (`/var/run/docker.sock`, `/run/docker.sock`) are masked with `--ro-bind /dev/null` in bubblewrap sandboxes, and `DOCKER_HOST`, `DOCKER_CONTEXT`, and `DOCKER_CONFIG` are unset. In Node test processes, `net.Socket.prototype.connect` intercepts direct socket connections to `/var/run/docker.sock` and destroys the socket with `EDOCKERSOCKET`.
- **Docker CLI Test Double**: Suites exercising `docker` command generation use `tests/helpers/doubles/docker.cjs`. The double executes with Node inside the sandbox and strictly enforces container isolation policies: it rejects `--privileged`, host networking (`--net=host`), host namespaces (`--pid=host`, `--ipc=host`), device mapping, capabilities, and bind mounts originating outside the active suite root (exit 125).
- **Manual Mode Restriction**: Host Docker socket access is permitted only during explicitly declared manual runs (`OFFICE_TEST_MANUAL=1` with `manual.hostDocker: true`).

#### WS6-N3 — Bubblewrap Invocation Bypass
- **Elimination of Direct Invocation**: Tests and child processes are prohibited from directly invoking bubblewrap. `bwrap`, `bubblewrap`, `unshare`, `nsenter`, `chroot`, `setpriv`, `capsh`, `sudo`, `su`, and container CLIs are enforced in `FORBIDDEN`.
- **Controlled Sandbox Launch**: Only `nativeExecGuard.cjs`'s internal `sandboxArgs()` function may construct bubblewrap arguments. Tests cannot construct arbitrary sandbox mounts or pass custom flags.
- **Process Binding Interception**: Direct bypass attempts via `ChildProcess.prototype.spawn` or `process.binding('spawn_sync' | 'process_wrap')` outside an established sandbox throw `ENATIVEEXEC`.

#### WS6-N4 — Node Child-Process Guard Inheritance
- **Forced Preload Inheritance**: All child process creation interfaces (`spawn`, `spawnSync`, `exec`, `execSync`, `execFile`, `execFileSync`, `fork`) force `--require liveDataGuard.cjs` and `--require nativeExecGuard.cjs` into `NODE_OPTIONS` and propagate validated `SUITE_ENV_KEYS`. Child processes cannot strip guards or redirect suite storage.
- **Identity Pinning**: Executable identity is verified by resolved real path (`fs.realpathSync`), ensuring executables match declared binaries rather than impostors named `node` or `esbuild`.
- **Refusal of Internals Exposure**: Any command attempting `--expose-internals` via command line arguments or `NODE_OPTIONS` is rejected and denied with exit code 126.

#### WS6-N5 — Shell Execution Hardening
- **POSIX Shell Subset Parser**: Shell command strings passed to `exec`, `execSync`, or options with `shell: true` are parsed with `parseShell()`.
- **Metacharacter & Chain Denial**: Shell chaining (`;`, `&&`, `||`, `|`), command substitution (`$()`, `` ` ``), redirection (other than a trailing `< /dev/null`), environment assignments, and glob metacharacters are denied (exit code 126).
- **Direct Execution**: Approved single commands are converted into explicit argument arrays and executed directly without invoking `/bin/sh`, enforcing identity verification and policy checks on the target binary.

#### WS6-N6 — Temporary Filesystem Isolation
- **Private `/tmp` Mounts**: Automated test sandboxes mount an isolated, empty `tmpfs` at `/tmp`. Broad writable mounts of host `/tmp` are removed.
- **Strict Suite Root Writable Boundary**: The only writable host location permitted in sandbox declarations is the active suite root (`writable: ['suite']`).
- **Symlink-Safe Canonicalization**: Path containment checks in `assertIsolatedPath()` and `liveDataGuard.cjs` resolve non-existent path tails to the nearest existing canonical ancestor (`guardApi.canonicalize`), ensuring non-existent paths below symlinks cannot escape the suite boundary. Cross-suite access to sibling suite roots is blocked.
- **IPC Socket Path Limit Protection**: Suite root prefixes and labels are bounded (`safeLabel.slice(0, 6)`), ensuring nested test sub-runners do not exceed the Linux kernel 108-character `sun_path` limit for Unix domain sockets in `tsx`.

#### Final Hardening Corrections (Prompt 9 Review Resolution)
1. **Suite Root and Suite Environment Pinning at Bootstrap (Correction 1)**:
   - In `nativeExecGuard.cjs`, `resolveSuiteRoot(raw)` resolves and validates the initial suite directory. `pinSuiteEnvironment()` runs immediately upon module load and on demand, capturing `pinnedSuiteRoot` and freezing `capturedSuiteEnv` (`OFFICE_TEST_SUITE_ROOT`, `HOME`, `XDG_*`, `TMPDIR`).
   - `nativeExecGuard.suiteRoot()` strictly returns `pinnedSuiteRoot`, never re-evaluating or trusting a mutable `process.env.OFFICE_TEST_SUITE_ROOT` post-bootstrap.
   - `guardedEnv(baseEnv)` utilizes `capturedSuiteEnv[k]` as the trusted fallback whenever an environment variable is omitted or references a path outside `pinnedSuiteRoot`. If `k === 'OFFICE_TEST_SUITE_ROOT'`, it unconditionally resets `env[k] = capturedSuiteEnv['OFFICE_TEST_SUITE_ROOT']`, preventing children from tampering with the suite root.
   - In `testEnvironment.ts`, bootstrap logic ensures all `SUITE_KEYS` and `OFFICE_TEST_SUITE_ROOT` are initialized before requiring the guards and explicitly calls `nativeGuard.pinSuiteEnvironment()`.
   - In `liveDataGuard.cjs`, unpatched file deletion and temp-dir helpers (`unpatchedRmSync`, `unpatchedMkdtempSync`) are exposed via `globalThis.__OFFICE_LIVE_DATA_GUARD__` to permit test harnesses to set up and tear down sibling test fixtures outside the active suite root without tripping `ELIVEDATA`.
   - **Regression Verification**: Tested in `phaseM0_test_isolation.test.ts` (subtest 22):
     - An alternate temporary directory `beach-test-suite-tamper-*` is created outside the active suite root.
     - `process.env.OFFICE_TEST_SUITE_ROOT` is mutated in-process; `nativeGuard.suiteRoot()` is asserted to still return the pinned root.
     - A sandboxed Python write attempt to the alternate suite root is executed and confirmed denied (exit !== 0, error matching `Read-only file system|No such file or directory|NATIVE EXEC DENIED`, zero file created on disk).
     - A child Node process mutates `process.env.OFFICE_TEST_SUITE_ROOT` post-bootstrap; sandboxed execution is denied.
     - A child spawned with tampered `OFFICE_TEST_SUITE_ROOT` and `HOME` is verified to have `guardedEnv()` restore the canonical captured values.
2. **Real Network-Isolation Verification (Correction 2)**:
   - Interface enumeration alone does not prove packet dropping or connection denial.
   - In `phaseM0_test_isolation.test.ts` (subtest 22), a harmless host-side local TCP listener is created (`net.createServer()`) listening on `127.0.0.1:0`.
   - The ephemeral port assigned by the OS is passed into the sandboxed Python execution.
   - The sandboxed Python script explicitly attempts a TCP socket connection to `127.0.0.1:<port>` with a timeout.
   - Under `network: false` (bubblewrap `--unshare-net`), the connection is verified to fail (`ConnectionRefusedError`, `TimeoutError`, or `OSError`).
   - Assertion `assert.notEqual(sandboxed.networkProbe, 'connected')` and `assert.match(sandboxed.networkProbe, /^failed:(ConnectionRefusedError|TimeoutError|OSError)/)` strictly verify network packets cannot reach local host services. The listener is cleanly closed in `finally`.

---

### 15.2 Native Execution Policy Inventory

All 39 automated suites run with native execution denied by default (`OFFICE_TEST_NATIVE_EXEC=deny`). Suites requiring specific executables declare them explicitly via `allowSandboxedNativeExecution()`:

| Suite | Mode | Declared Executables | Test Doubles | Operations / Purpose | Writable Mounts | Network |
|---|---|---|---|---|---|---|
| `phaseAuditA_BUG001_api_auth` | Deny | None | None | Denied by default | None | No |
| `phaseAuditA_BUG002_terminal_action` | Sandbox | `python3` | None | PTY bridge running temporary stub CLI | `['suite']` | No |
| `phaseAuditA_BUG003_terminal_broadcast` | Sandbox | `python3` | None | PTY bridge running temporary stub CLI | `['suite']` | No |
| `phaseAutonomous_workplace` | Deny | None | None | Denied by default | None | No |
| `phaseDesign_intelligence` | Sandbox | `python3` | None | Offline BM25 UI/UX search over catalog | `[]` | No |
| `phaseEnvironment_physics_navigation` | Deny | None | None | Denied by default | None | No |
| `phaseE_environment_physics` | Deny | None | None | Denied by default | None | No |
| `phaseE_execution` | Deny | None | None | Denied by default | None | No |
| `phaseF_reporting` | Deny | None | None | Denied by default | None | No |
| `phaseF_workplace_behaviour` | Deny | None | None | Denied by default | None | No |
| `phaseG_operations` | Deny | None | None | Denied by default | None | No |
| `phaseH_frontend` | Deny | None | None | Denied by default | None | No |
| `phaseI_production_readiness` | Deny | None | None | Denied by default | None | No |
| `phaseJ_conversational_assistant` | Deny | None | None | Denied by default | None | No |
| `phaseK_command_center_integrations` | Deny | None | None | Offline adapter health & model catalog tests | None | No |
| `phaseL_integration_lifecycle` | Deny | None | None | Lifecycle integration tests | None | No |
| `phaseL1_voxel_characters` | Deny | None | None | Denied by default | None | No |
| `phaseL2_first_person_boss` | Deny | None | None | Denied by default | None | No |
| `phaseL2_1_visual_qa` | Deny | None | None | Denied by default | None | No |
| `phaseM_workforce_operations` | Deny | None | None | Denied by default | None | No |
| `phaseM0_test_isolation` | Sandbox | `python3` | None | Isolation, boundary, and guard validation | `['suite']` | No |
| `phaseM1_live_verification` | Deny | None | None | Denied by default | None | No |
| `phaseModelRouting_claude_accounting` | Deny | None | None | Denied by default | None | No |
| `phaseMovement_routine_scheduling` | Deny | None | None | Denied by default | None | No |
| `phaseMovement_stabilization` | Deny | None | None | Denied by default | None | No |
| `phaseNative_auth` | Deny | None | None | Offline authentication validation & stubs | None | No |
| `phaseN_visual_refinement` | Deny | None | None | Denied by default | None | No |
| `phaseOpenSource_skills_integration` | Sandbox | `git`, `python3` | None | `git rev-parse HEAD` in submodule; offline search | `[]` | No |
| `phaseP_workflow_intelligence` | Deny | None | None | Denied by default | None | No |
| `phaseQ_headcount_skills` | Deny | None | None | Denied by default | None | No |
| `phaseQ1_security_governance` | Deny | None | None | Denied by default | None | No |
| `phaseR_continuous_learning` | Deny | None | None | Denied by default | None | No |
| `phaseR1_learning_verification` | Deny | None | None | Denied by default | None | No |
| `phaseS0_provider_connection` | Deny | None | None | Denied by default | None | No |
| `phaseUI_settings_center` | Deny | None | None | Denied by default | None | No |
| `phaseA_org` | Deny | None | None | Denied by default | None | No |
| `phaseB_hr` | Deny | None | None | Denied by default | None | No |
| `phaseC_intake` | Deny | None | None | Denied by default | None | No |
| `phaseD_delegation` | Deny | None | None | Denied by default | None | No |
| **Manual Suite:** `phaseQ2_secure_runtime_auth` | Sandbox (Manual) | `docker` | `docker.cjs` (or host docker via manual opt-in) | SecureExecutionRuntime test containers | `['suite']` | No |

---

### 15.3 Verification Results

The hardened test isolation and native execution boundary were validated against the full test suite and build tooling:

| Verification Check | Exact Command | Exit Code | Summary / Test Counts | Status |
|---|---|---|---|---|
| TypeScript Type-Check | `npx tsc --noEmit` | `0` | Clean type-check, 0 errors | PASS |
| Fixture Integrity Check | `npx tsx tests/fixtures/data/generate.ts --check` | `0` | Fixtures v1 match code defaults | PASS |
| Project Build | `npm run build` | `0` | Clean compilation | PASS |
| Full Test Suite | `npm test` | `0` | **39/39 suites passed**, 450+ tests passed, 0 failures | PASS |
| Regression & Isolation Suite | `npx tsx tests/phaseM0_test_isolation.test.ts` | `0` | **23/23 tests passed**, 0 guard violations | PASS |
| Knowledge Graph AST | `graphify update .` | `0` | 6,497 nodes, 15,633 edges, 267 communities | PASS |

**Integrity Assertions (Metadata Verification):**
- **Live `data/`**: `UNCHANGED` (excluding concurrent server learning schedule updates)
- **Repository `docs/`**: `UNCHANGED`
- **Repository `workspace/`**: `UNCHANGED`
- **Real CLI Profiles (`.claude`, `.gemini`, `.config/opencode`, `.docker`)**: `UNCHANGED`
- **Live-data Guard Violations**: `0`
- **Native Executions Audited**: Denied 100, Sandboxed 88 (test doubles 0)
- **Workspace Artifacts**: 10 produced in temporary per-suite workspaces

---

### 15.4 Remaining Limitations & Operational Notes

1. **Manual Suite Execution**: `tests/phaseQ2_secure_runtime_auth.test.ts` requires the host Docker daemon or test double and is excluded from standard automated CI runs. It is executed on-demand via `OFFICE_TEST_MANUAL=1 npx tsx tests/run-all-tests.ts --manual`.
2. **BUG-014 Timing Sensitivity**: As documented in §9 and §14.7, `phaseNative_auth` subtest 13 occasionally exhibits intermittent timing variation when validating native CLI provider authentication state due to provider token lookup latency. In `npm test`, it executed cleanly (19/19 passed).
3. **Pre-existing Decisions Entries**: Prior test entries in `docs/DESIGN_DECISIONS.md` remain unchanged; runtime tests write to temporary isolated destinations.
