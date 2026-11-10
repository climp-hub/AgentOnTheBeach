/**
 * Test bootstrap (M0 WS-6). Must be the FIRST import of every test suite.
 *
 * - Installs the filesystem guard (live data/ and the real CLI profiles fully protected; repository
 *   docs/ and workspace/ write-protected; other suites' roots off limits) and the native child-process
 *   guard in this process and in every child process (NODE_OPTIONS).
 * - Every suite runs inside ONE per-suite root (WS6-N1/N6), created by the runner (OFFICE_TEST_SUITE_ROOT)
 *   or, when a suite is run directly, by this bootstrap:
 *     data/ (fixture-seeded AGENT_DATA_DIR), workspace/ (AGENT_WORKSPACE_DIR), home/ (fresh HOME and
 *     XDG_CONFIG/CACHE/DATA/STATE_HOME; no real CLI profiles), tmp/ (TMPDIR).
 *   Every location is validated (symlink-safe) to be inside that root and outside the repository; there
 *   is never a fallback to live data, repository docs, the repository workspace or the real home.
 * - Native executables are DENIED by default (OFFICE_TEST_NATIVE_EXEC=deny); a suite that needs them
 *   must call allowSandboxedNativeExecution(declaration), which pins each executable's identity.
 * - Applies the same NODE_ENV / INTEGRATION_SECRET_KEY defaults the runner uses.
 */
import fs from 'fs';
import path from 'path';
import {
  assertIsolatedDataDir, assertIsolatedPath, assertSuiteRoot, createSuiteRoot
} from './testDataIsolation';

process.env.NODE_ENV = process.env.NODE_ENV || 'test';
process.env.INTEGRATION_SECRET_KEY = process.env.INTEGRATION_SECRET_KEY || 'synthetic-test-sandbox-key-2026-isolated';
process.env.OFFICE_TEST_NATIVE_EXEC = process.env.OFFICE_TEST_NATIVE_EXEC || 'deny';

const label = path.basename(process.argv[1] || 'standalone').replace(/\.test\.ts$/, '');
const SUITE_KEYS = ['AGENT_DATA_DIR', 'AGENT_WORKSPACE_DIR', 'DESIGN_DECISIONS_DOC_PATH', 'HOME',
  'XDG_CONFIG_HOME', 'XDG_CACHE_HOME', 'XDG_DATA_HOME', 'XDG_STATE_HOME', 'TMPDIR'] as const;

if (process.env.OFFICE_TEST_SUITE_ROOT) {
  // Provided by the runner: validate the root, then every location inside it.
  process.env.OFFICE_TEST_SUITE_ROOT = assertSuiteRoot(process.env.OFFICE_TEST_SUITE_ROOT);
  for (const k of SUITE_KEYS) {
    if (!process.env[k]) throw new Error(`Suite root is set but ${k} is not. Refusing to run tests.`);
  }
} else {
  // Run directly (no runner): one fresh suite root for this process.
  const suite = createSuiteRoot(label);
  Object.assign(process.env, suite.env);
}
process.env.AGENT_DATA_DIR = assertIsolatedDataDir(process.env.AGENT_DATA_DIR);
for (const k of ['AGENT_WORKSPACE_DIR', 'HOME', 'XDG_CONFIG_HOME', 'XDG_CACHE_HOME', 'XDG_DATA_HOME', 'XDG_STATE_HOME', 'TMPDIR'] as const) {
  process.env[k] = assertIsolatedPath(process.env[k], k);
  fs.mkdirSync(String(process.env[k]), { recursive: true });
}
process.env.DESIGN_DECISIONS_DOC_PATH = assertIsolatedPath(process.env.DESIGN_DECISIONS_DOC_PATH, 'design decisions document');

const guards = [path.resolve(__dirname, 'liveDataGuard.cjs'), path.resolve(__dirname, 'nativeExecGuard.cjs')];
for (const g of guards) {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  require(g);
  if (!(process.env.NODE_OPTIONS || '').includes(g)) {
    process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS ? process.env.NODE_OPTIONS + ' ' : ''}--require ${JSON.stringify(g)}`;
  }
}
// eslint-disable-next-line @typescript-eslint/no-var-requires
const nativeGuard: {
  resolveExecutable: (exe: string, env?: NodeJS.ProcessEnv, cwd?: string) => string | null;
  forbidden: string[];
  manual: boolean;
  suiteRoot?: () => string | null;
  pinSuiteEnvironment?: () => string | null;
  capturedSuiteEnv?: Record<string, string>;
} = require('./nativeExecGuard.cjs');
if (typeof nativeGuard.pinSuiteEnvironment === 'function') {
  nativeGuard.pinSuiteEnvironment();
}

export const TEST_SUITE_ROOT: string = String(process.env.OFFICE_TEST_SUITE_ROOT);
export const TEST_DATA_DIR: string = String(process.env.AGENT_DATA_DIR);
export const TEST_WORKSPACE_DIR: string = String(process.env.AGENT_WORKSPACE_DIR);
export const TEST_DESIGN_DECISIONS_DOC: string = String(process.env.DESIGN_DECISIONS_DOC_PATH);
export const TEST_HOME: string = String(process.env.HOME);

export const NATIVE_BOUNDARY = 'bubblewrap: read-only root filesystem (including the repository), private /tmp, real CLI profiles and the host Docker socket masked; only the current suite root is mounted read-write' as const;

/** A suite's explicit, minimal declaration of the native execution it needs. No wildcards. */
export interface NativeExecutionDeclaration {
  /** Suite identifier (recorded with every launch). */
  suite: string;
  /**
   * Executables allowed to run, by name; each is resolved NOW (PATH lookup) and pinned to its real path,
   * so only that exact binary runs. Shells, env, bubblewrap, namespace/privilege tools and container CLIs
   * cannot be declared. Anything undeclared is denied.
   */
  executables: string[];
  /** Test doubles standing in for an executable name (files in tests/helpers/doubles, run with Node), e.g. { docker: 'docker.cjs' }. */
  doubles?: Record<string, string>;
  /** What those executables are permitted to do, in plain words (recorded with every launch). */
  operations: string;
  /** The ONLY writable host location: [] or ['suite'] (the current suite root). */
  writable: Array<'suite'>;
  /** Network access; false runs the sandbox with an unshared (empty) network namespace. */
  network: boolean;
  /** Isolation boundary (fixed). */
  boundary: typeof NATIVE_BOUNDARY;
  /** Manual-only capabilities (honored only in a manual run, OFFICE_TEST_MANUAL=1; otherwise the declaration is rejected). */
  manual?: { hostDocker?: boolean; realProfiles?: boolean };
}

/**
 * Explicit opt-in for a suite that must run native executables (provider CLIs, Python, git).
 * Only the declared executables (pinned by identity) run, inside a bubblewrap sandbox where the whole
 * filesystem, including the repository, is read-only, /tmp is private, the real CLI profiles and the
 * Docker socket are masked, and only the suite root is writable. The guard re-validates everything.
 */
export function allowSandboxedNativeExecution(decl: NativeExecutionDeclaration): void {
  if (!decl || !decl.suite || !decl.operations || !decl.operations.trim()) throw new Error('Native execution declaration requires suite and operations.');
  const names = Array.isArray(decl.executables) ? decl.executables : [];
  const doubles = decl.doubles || {};
  if (names.length + Object.keys(doubles).length === 0 || names.some(e => !/^[A-Za-z0-9._+-]+$/.test(e))) {
    throw new Error('Native execution declaration requires explicit executable names (no wildcards).');
  }
  if (typeof decl.network !== 'boolean' || !Array.isArray(decl.writable) || decl.writable.some(w => w !== 'suite')) {
    throw new Error("Native execution declaration requires network and writable ([] or ['suite'] only).");
  }
  if (decl.manual && !nativeGuard.manual) {
    throw new Error('Native execution declaration requests manual-only capabilities outside a manual run (OFFICE_TEST_MANUAL=1).');
  }
  const executables: Array<{ name: string; real?: string; double?: string }> = [];
  for (const name of names) {
    const allowHostDocker = name === 'docker' && !!decl.manual?.hostDocker && nativeGuard.manual;
    if (nativeGuard.forbidden.includes(name) && !allowHostDocker) throw new Error(`Native execution declaration may not include ${name}.`);
    const real = nativeGuard.resolveExecutable(name, process.env, process.cwd());
    if (!real) continue; // not installed: stays denied (unresolvable)
    if (nativeGuard.forbidden.includes(path.basename(real)) && !allowHostDocker) throw new Error(`Native execution declaration may not include ${name} (${path.basename(real)}).`);
    executables.push({ name, real });
  }
  for (const [name, file] of Object.entries(doubles)) {
    executables.push({ name, double: path.resolve(__dirname, 'doubles', file) });
  }
  process.env.OFFICE_TEST_NATIVE_EXEC = 'sandbox';
  process.env.OFFICE_TEST_NATIVE_EXEC_POLICY = JSON.stringify({
    suite: decl.suite, executables, operations: decl.operations, writable: decl.writable, network: decl.network,
    ...(decl.manual ? { manual: decl.manual } : {})
  });
}
