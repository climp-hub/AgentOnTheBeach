/**
 * Full test runner (M0 WS-6: deterministic, isolated test data).
 *
 * - Every suite gets its own fresh temporary data directory seeded from the versioned,
 *   checksum-verified fixtures in tests/fixtures/data/v1 (never from the live data/ directory).
 * - Every suite process runs with the live-data guard preloaded (NODE_OPTIONS --require), so any
 *   attempt to read content from or mutate data/ fails and is logged.
 * - All suites run (no stop on first failure); a summary table is printed; the exit code is
 *   non-zero if any suite failed, any guard violation occurred, or live data/ metadata changed.
 * - Every suite also gets a fresh temporary workspace (AGENT_WORKSPACE_DIR) and an isolated
 *   design-decisions document (DESIGN_DECISIONS_DOC_PATH); repository docs/ and workspace/ are
 *   write-protected by the guard. Native executables are denied unless a suite opts in to the
 *   read-only sandbox (nativeExecGuard.cjs); every native launch is counted in the summary.
 * - WS6-N1/N6: every suite runs in ONE fresh per-suite root (beach-test-suite-*): fixture-seeded data/,
 *   empty workspace/, a fresh home/ (HOME and XDG_* directories: no real CLI profile is visible or
 *   writable) and tmp/ (TMPDIR). Sandboxed native processes can write only that root.
 * - Suites that need a personal, interactively authenticated CLI profile or the host Docker daemon are
 *   MANUAL suites: excluded from the default run (npm test) and run only with
 *     OFFICE_TEST_MANUAL=1 npx tsx tests/run-all-tests.ts --manual [suite paths...]
 * - Live data/, repository docs/ and workspace/ integrity is checked with file METADATA only (name, size, mtime, inode); no file
 *   contents are read, including credential and provider-connection files. Entries that change
 *   while no test is running (another process, e.g. a dev server, is writing them) are reported and
 *   excluded from that comparison; the guard still fails the run on any write by a test process.
 *
 *   The real CLI profiles (~/.claude, ~/.gemini, opencode, ~/.docker, ...) are checked the same way
 *   (top level and direct children, metadata only).
 *
 * Usage: npx tsx tests/run-all-tests.ts [suite paths...]   (default: every automated suite below)
 *        OFFICE_TEST_MANUAL=1 npx tsx tests/run-all-tests.ts --manual [suite paths...]   (manual suites)
 */
// WS6-R2: install the live-data guard in the runner process itself before any fixture is read
// (defense in depth; fixture path validation in testDataIsolation does not rely on it).
import './helpers/liveDataGuard.cjs';
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  createSuiteRoot, verifyFixtures, snapshotProtectedAreas, diffProtectedAreas, detectConcurrentProtectedWriters, ProtectedArea,
  snapshotCliProfiles, diffLiveData
} from './helpers/testDataIsolation';

const defaultSuites = [
  'tests/phaseA_org.test.ts',
  'tests/phaseB_hr.test.ts',
  'tests/phaseC_intake.test.ts',
  'tests/phaseD_delegation.test.ts',
  'tests/phaseE_execution.test.ts',
  'tests/phaseF_reporting.test.ts',
  'tests/phaseG_operations.test.ts',
  'tests/phaseH_frontend.test.ts',
  'tests/phaseI_production_readiness.test.ts',
  'tests/phaseJ_conversational_assistant.test.ts',
  'tests/phaseK_command_center_integrations.test.ts',
  'tests/phaseL_integration_lifecycle.test.ts',
  'tests/phaseL1_voxel_characters.test.ts',
  'tests/phaseL2_first_person_boss.test.ts',
  'tests/phaseL2_1_visual_qa.test.ts',
  'tests/phaseM_workforce_operations.test.ts',
  'tests/phaseM1_live_verification.test.ts',
  'tests/phaseN_visual_refinement.test.ts',
  'tests/phaseP_workflow_intelligence.test.ts',
  'tests/phaseQ_headcount_skills.test.ts',
  'tests/phaseQ1_security_governance.test.ts',
  'tests/phaseR_continuous_learning.test.ts',
  'tests/phaseR1_learning_verification.test.ts',
  'tests/phaseS0_provider_connection.test.ts',
  'tests/phaseUI_settings_center.test.ts',
  'tests/phaseE_environment_physics.test.ts',
  'tests/phaseF_workplace_behaviour.test.ts',
  'tests/phaseMovement_routine_scheduling.test.ts',
  'tests/phaseNative_auth.test.ts',
  'tests/phaseOpenSource_skills_integration.test.ts',
  'tests/phaseDesign_intelligence.test.ts',
  'tests/phaseModelRouting_claude_accounting.test.ts',
  'tests/phaseMovement_stabilization.test.ts',
  'tests/phaseEnvironment_physics_navigation.test.ts',
  'tests/phaseAutonomous_workplace.test.ts',
  'tests/phaseAuditA_BUG001_api_auth.test.ts',
  'tests/phaseAuditA_BUG002_terminal_action.test.ts',
  'tests/phaseAuditA_BUG003_terminal_broadcast.test.ts',
  'tests/phaseHermes_acp_adapter.test.ts',
  'tests/phaseInvariant_spatial_selftest.test.ts',
  'tests/phaseTool_guardrails.test.ts',
  'tests/phaseEvent_storage_contracts.test.ts',
  'tests/phaseEvent_write_gateway.test.ts',
  'tests/phaseEvent_write_gateway_safety.test.ts',
  'tests/phaseEvent_occ_sequencing.test.ts',
  'tests/phaseEvent_outbox_inbox.test.ts',
  'tests/phaseEvent_inbox_replay_safety.test.ts',
  'tests/phaseEvent_governance_ledger.test.ts',
  'tests/phaseEvent_backup_recovery.test.ts',
  'tests/phaseEvent_backup_consistency.test.ts',
  'tests/phaseEvent_stage1_all.test.ts',
  'tests/phaseM0_test_isolation.test.ts',
  'tests/autonomous_24_7_continuous_operations.test.ts',
  'tests/blocked_workforce_governance.test.ts',
  'tests/campus_physical_integrity_cps.test.ts',
  'tests/idle_chill_policy.test.ts',
  'tests/managed_openrouter.test.ts',
  'tests/settings_contract.test.ts',
  'tests/settings_registry.test.ts'
];

/**
 * Manual suites (WS6-N1/N2): they need the host Docker daemon (real containers) or a personal,
 * interactively authenticated CLI profile, which ordinary runs never expose. See
 * docs/test-isolation/IMPLEMENTATION_REPORT.md (Manual tests).
 */
const manualSuites = [
  'tests/phaseQ2_secure_runtime_auth.test.ts',
  'tests/settings_playwright.test.ts'
];

const GUARD_PATH = path.resolve(__dirname, 'helpers', 'liveDataGuard.cjs');
const NATIVE_GUARD_PATH = path.resolve(__dirname, 'helpers', 'nativeExecGuard.cjs');
const TSX_CLI = path.resolve(__dirname, '..', 'node_modules', 'tsx', 'dist', 'cli.mjs');

function parseCounts(output: string): { tests?: number; pass?: number; fail?: number } {
  const grab = (label: string) => {
    const matches = [...output.matchAll(new RegExp(`ℹ ${label} (\\d+)`, 'g'))];
    return matches.length ? Number(matches[matches.length - 1][1]) : undefined;
  };
  return { tests: grab('tests'), pass: grab('pass'), fail: grab('fail') };
}

const cliArgs = process.argv.slice(2);
const manualRun = cliArgs.includes('--manual');
const named = cliArgs.filter(a => a !== '--manual');
if (manualRun && process.env.OFFICE_TEST_MANUAL !== '1') {
  console.error('Manual suites require an explicit owner opt-in: OFFICE_TEST_MANUAL=1 npx tsx tests/run-all-tests.ts --manual');
  process.exit(2);
}
const suites = named.length > 0 ? named : (manualRun ? manualSuites : defaultSuites);

console.log(`🏖️  Running Agent Office on the Beach ${manualRun ? 'MANUAL ' : ''}test suites with isolated fixture data...`);
const { manifest } = verifyFixtures(); // fail closed: no valid fixtures, no run
console.log(`Fixtures ${manifest.fixtureVersion}: ${Object.keys(manifest.files).join(', ')}`);

const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'beach-test-guard-'));
const guardLog = path.join(logDir, 'violations.jsonl');
const nativeLog = path.join(logDir, 'native-exec.jsonl');
// Entries that change while no test runs are written by another process (e.g. a running dev server).
const AREAS: ProtectedArea[] = ['data', 'docs', 'workspace'];
const profilesWindowStart = snapshotCliProfiles();
const concurrent = detectConcurrentProtectedWriters();
const profilesConcurrent = new Set(diffLiveData(profilesWindowStart, snapshotCliProfiles()));
for (const area of AREAS) {
  if (concurrent[area].length > 0) {
    console.log(`Concurrent writers detected in ${area}/ before any test ran (excluded from the metadata comparison; test writes are still blocked by the guard): ${concurrent[area].join(', ')}`);
  }
}
const protectedBefore = snapshotProtectedAreas();
const profilesBefore = snapshotCliProfiles();
const results: Array<{ suite: string; status: number | null; ms: number; workspaceArtifacts: number; tests?: number; pass?: number; fail?: number }> = [];
// Environment the suites must not inherit from the caller (they get fresh per-suite values instead).
const inherited: NodeJS.ProcessEnv = { ...process.env };
for (const k of ['OFFICE_TEST_SUITE_ROOT', 'OFFICE_TEST_NATIVE_EXEC_POLICY', 'OFFICE_TEST_IN_SANDBOX', 'DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_CONFIG',
  'XDG_RUNTIME_DIR', 'OFFICE_TEST_MANUAL']) delete inherited[k];

for (const suite of suites) {
  console.log(`\n▶ Executing ${suite}...`);
  const label = path.basename(suite).replace(/\.test\.[cm]?[tj]s$/, '');
  const suiteRoot = createSuiteRoot(label); // fresh root: data/ (fixtures), workspace/, home/ (HOME+XDG), tmp/; removed afterwards
  const nodeOptions = `${process.env.NODE_OPTIONS ? process.env.NODE_OPTIONS + ' ' : ''}--require ${JSON.stringify(GUARD_PATH)} --require ${JSON.stringify(NATIVE_GUARD_PATH)}`;
  const started = Date.now();
  // tsx CLI launched directly with node: no npm/npx shell in between (the native-exec guard denies shells).
  const result = spawnSync(process.execPath, [TSX_CLI, suite], {
    stdio: ['inherit', 'pipe', 'pipe'],
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    env: {
      ...inherited,
      ...suiteRoot.env, // OFFICE_TEST_SUITE_ROOT, AGENT_DATA_DIR, AGENT_WORKSPACE_DIR, DESIGN_DECISIONS_DOC_PATH, HOME, XDG_*, TMPDIR
      ...(manualRun ? { OFFICE_TEST_MANUAL: '1' } : {}),
      OFFICE_TEST_NATIVE_EXEC: 'deny', // suites opt in explicitly via allowSandboxedNativeExecution()
      NATIVE_EXEC_LOG: nativeLog,
      INTEGRATION_SECRET_KEY: process.env.INTEGRATION_SECRET_KEY || 'synthetic-test-sandbox-key-2026-isolated',
      NODE_ENV: 'test',
      NODE_OPTIONS: nodeOptions,
      LIVE_DATA_GUARD_LOG: guardLog
    }
  });
  const output = `${result.stdout || ''}${result.stderr || ''}`;
  process.stdout.write(result.stdout || '');
  process.stderr.write(result.stderr || '');
  const workspaceArtifacts = fs.readdirSync(suiteRoot.workspaceDir).length; // outputs stayed in the temp workspace
  fs.rmSync(suiteRoot.root, { recursive: true, force: true });
  results.push({ suite, status: result.status, ms: Date.now() - started, workspaceArtifacts, ...parseCounts(output) });
  if (result.status !== 0) console.error(`❌ Suite ${suite} failed with exit code ${result.status}`);
}

const areaDiff = diffProtectedAreas(protectedBefore, snapshotProtectedAreas());
// Real CLI profiles: entries written by another process (e.g. the owner's running CLI sessions) in a
// quiet window before OR after the run are reported and excluded; tests cannot reach them (fs guard FULL
// roots in test processes, masked in the sandbox), and any attempt is a guard violation below.
const profilesAfterRun = snapshotCliProfiles();
const profilesWindowEnd = (() => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.max(0, Number(process.env.LIVE_DATA_DRIFT_WINDOW_MS || 6000))); return snapshotCliProfiles(); })();
for (const n of diffLiveData(profilesAfterRun, profilesWindowEnd)) profilesConcurrent.add(n);
const profileChanges = diffLiveData(profilesBefore, profilesAfterRun).filter(n => !profilesConcurrent.has(n));
const areaChanges: Record<ProtectedArea, string[]> = {
  data: areaDiff.data.filter(n => !concurrent.data.includes(n)),
  docs: areaDiff.docs.filter(n => !concurrent.docs.includes(n)),
  workspace: areaDiff.workspace.filter(n => !concurrent.workspace.includes(n))
};
const violations = fs.existsSync(guardLog) ? fs.readFileSync(guardLog, 'utf8').trim().split('\n').filter(Boolean) : [];
const nativeEvents = fs.existsSync(nativeLog) ? fs.readFileSync(nativeLog, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
fs.rmSync(logDir, { recursive: true, force: true });

console.log('\n================ Test summary ================');
console.log('Suite'.padEnd(52) + 'Exit'.padStart(5) + 'Tests'.padStart(7) + 'Pass'.padStart(6) + 'Fail'.padStart(6) + 'Time(s)'.padStart(9));
for (const r of results) {
  console.log(
    r.suite.replace(/^tests\//, '').padEnd(52) + String(r.status).padStart(5) + String(r.tests ?? '-').padStart(7) +
    String(r.pass ?? '-').padStart(6) + String(r.fail ?? '-').padStart(6) + (r.ms / 1000).toFixed(1).padStart(9)
  );
}
const failedSuites = results.filter(r => r.status !== 0);
console.log(`Suites: ${results.length - failedSuites.length}/${results.length} passed`);
const integrityLine = (label: string, area: ProtectedArea) =>
  `${label} integrity (metadata only): ${areaChanges[area].length === 0 ? 'UNCHANGED' : 'CHANGED -> ' + areaChanges[area].slice(0, 20).join(', ')}${concurrent[area].length ? ` (excluding concurrently written: ${concurrent[area].join(', ')})` : ''}`;
console.log(integrityLine('Live data/', 'data'));
console.log(integrityLine('Repository docs/', 'docs'));
console.log(integrityLine('Repository workspace/', 'workspace'));
console.log(`Real CLI profiles integrity (metadata only): ${profileChanges.length === 0 ? 'UNCHANGED' : 'CHANGED -> ' + profileChanges.slice(0, 20).join(', ')}${profilesConcurrent.size ? ` (excluding concurrently written by non-test processes: ${[...profilesConcurrent].slice(0, 20).join(', ')})` : ''}`);
const countBy = (mode: string) => nativeEvents.filter(e => e.mode === mode).length;
console.log(`Native executions: denied ${countBy('deny')}, sandboxed ${countBy('sandbox')} (test doubles ${nativeEvents.filter(e => e.mode === 'sandbox' && e.double).length})`);
console.log(`Workspace artifacts produced in temporary workspaces: ${results.reduce((n, r) => n + r.workspaceArtifacts, 0)}`);
console.log(`Live-data guard violations: ${violations.length}`);

const protectedChanged = AREAS.some(a => areaChanges[a].length > 0) || profileChanges.length > 0;
if (failedSuites.length > 0 || protectedChanged || violations.length > 0) {
  if (failedSuites.length > 0) console.error(`❌ Failed suites: ${failedSuites.map(r => r.suite).join(', ')}`);
  if (violations.length > 0) console.error(`❌ Guard violations:\n${violations.join('\n')}`);
  process.exit(1);
}
console.log(`\n✅ All ${results.length} ${manualRun ? 'manual ' : ''}test suites passed with isolated fixture data; live data/, repository docs/ and workspace/ and the real CLI profiles unchanged.`);
if (!manualRun) console.log(`Manual suites not run (need host Docker or a personal CLI profile): ${manualSuites.join(', ')}`);
process.exit(0);
