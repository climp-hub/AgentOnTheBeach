/**
 * Isolated, fixture-seeded test data directories (M0 WS-6; manifest validation per review finding WS6-R2).
 *
 * Every call creates a fresh temporary directory under the OS temp dir, seeds it from the
 * versioned fixtures after verifying their checksums, and registers it for removal at exit.
 * There is no fallback to the live `data/` directory: missing or tampered fixtures, or a
 * temporary directory that cannot be created, throw.
 */
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { buildFixtureFiles, buildManifest } from '../fixtures/data/generate';

const REPO_ROOT = path.resolve(__dirname, '..', '..');
/** The application's live data directory. Tests must never read from or write to it. */
export const LIVE_DATA_DIR = path.join(REPO_ROOT, 'data');
export const FIXTURE_VERSION = 'v1';
export const FIXTURE_DIR = path.join(REPO_ROOT, 'tests', 'fixtures', 'data', FIXTURE_VERSION);

interface Manifest {
  fixtureVersion: string;
  files: Record<string, { sha256: string; bytes: number }>;
}

export interface VerifiedFixtures {
  manifest: Manifest;
  /** Validated fixture name -> canonical source path inside the canonical fixture directory. */
  files: Record<string, string>;
}

/** A fixture file name must be a plain `*.json` base name: no separators, no `..`, not absolute. */
const FIXTURE_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]*\.json$/;
const SHA256_HEX = /^[0-9a-f]{64}$/;

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;

function insideDir(candidate: string, dir: string): boolean {
  return candidate === dir || candidate.startsWith(dir + path.sep);
}

/** Regular, non-symlink file whose canonical path is inside canonicalDir; returns the canonical path. */
function containedRegularFile(dir: string, canonicalDir: string, name: string, what: string): string {
  const candidate = path.join(dir, name);
  let st: fs.Stats;
  try { st = fs.lstatSync(candidate); } catch { throw new Error(`Test fixture ${what} is missing (${name}). Refusing to fall back to live data.`); }
  if (st.isSymbolicLink()) throw new Error(`Test fixture ${what} ${name} is a symlink; fixtures must be regular files inside the fixture directory.`);
  if (!st.isFile()) throw new Error(`Test fixture ${what} ${name} is not a regular file.`);
  const canonical = fs.realpathSync(candidate);
  if (!insideDir(canonical, canonicalDir) || canonical === canonicalDir) {
    throw new Error(`Test fixture ${what} ${name} resolves outside the fixture directory.`);
  }
  return canonical;
}

/**
 * Structural and semantic validation of a parsed manifest, WITHOUT touching any fixture file.
 * The manifest must describe exactly the fixture set generated from code defaults.
 */
export function validateManifest(raw: unknown): Manifest {
  if (!isPlainObject(raw)) throw new Error('Malformed fixture manifest: not an object.');
  if (raw.fixtureVersion !== FIXTURE_VERSION) throw new Error(`Test fixture version mismatch: expected ${FIXTURE_VERSION}, found ${String(raw.fixtureVersion)}.`);
  if (!isPlainObject(raw.files)) throw new Error('Malformed fixture manifest: "files" must be an object.');
  const files = raw.files as Record<string, unknown>;
  for (const name of Object.keys(files)) {
    if (!FIXTURE_NAME.test(name) || name.includes('..') || path.isAbsolute(name) || path.basename(name) !== name) {
      throw new Error(`Malformed fixture manifest: illegal fixture name ${JSON.stringify(name)}.`);
    }
    const entry = files[name];
    if (!isPlainObject(entry) || Object.keys(entry).sort().join(',') !== 'bytes,sha256'
      || typeof entry.sha256 !== 'string' || !SHA256_HEX.test(entry.sha256)
      || typeof entry.bytes !== 'number' || !Number.isSafeInteger(entry.bytes) || entry.bytes < 0) {
      throw new Error(`Malformed fixture manifest entry for ${name}.`);
    }
  }
  const expected = buildManifest(buildFixtureFiles());
  const expectedNames = Object.keys(expected.files).sort();
  const actualNames = Object.keys(files).sort();
  const unexpected = actualNames.filter(n => !expectedNames.includes(n));
  const missing = expectedNames.filter(n => !actualNames.includes(n));
  if (unexpected.length > 0) throw new Error(`Fixture manifest lists unexpected file(s): ${unexpected.join(', ')}.`);
  if (missing.length > 0) throw new Error(`Fixture manifest is missing expected file(s): ${missing.join(', ')}.`);
  for (const name of expectedNames) {
    const entry = files[name] as { sha256: string; bytes: number };
    if (entry.sha256 !== expected.files[name].sha256 || entry.bytes !== expected.files[name].bytes) {
      throw new Error(`Fixture manifest entry for ${name} does not match the fixture generated from code defaults.`);
    }
  }
  return { fixtureVersion: FIXTURE_VERSION, files: expected.files };
}

const created = new Set<string>();
let cleanupRegistered = false;

function realOrResolved(p: string): string {
  try { return fs.realpathSync(p); } catch { return path.resolve(p); }
}

/** True if `p` is the live data directory or anything inside it. */
export function isLiveDataPath(p: string): boolean {
  const target = realOrResolved(p);
  const live = realOrResolved(LIVE_DATA_DIR);
  return target === live || target.startsWith(live + path.sep);
}

/**
 * Verifies the fixture directory and returns the validated manifest plus canonical source paths.
 * Order (WS6-R2): canonical directory → manifest is a contained regular file → manifest structure,
 * names and hashes validated against the code-default fixture set → each fixture is a contained,
 * regular, non-symlink file → only then is its content read and hashed. Throws on any problem;
 * never falls back to live data.
 */
export function verifyFixtures(dir: string = FIXTURE_DIR): VerifiedFixtures {
  let canonicalDir: string;
  try {
    if (!fs.lstatSync(dir).isDirectory()) throw new Error('not a directory');
    canonicalDir = fs.realpathSync(dir);
  } catch {
    throw new Error(`Test fixtures unavailable: ${dir} is not a fixture directory. Refusing to fall back to live data.`);
  }
  let manifestPath: string;
  try {
    manifestPath = containedRegularFile(dir, canonicalDir, 'MANIFEST.json', 'manifest');
  } catch (err: any) {
    if (/is missing/.test(String(err?.message))) {
      throw new Error(`Test fixtures unavailable: ${path.join(dir, 'MANIFEST.json')} is missing. Refusing to fall back to live data.`);
    }
    throw err;
  }
  let parsed: unknown;
  try { parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); } catch { throw new Error('Malformed fixture manifest: not valid JSON.'); }
  const manifest = validateManifest(parsed); // no fixture file has been touched yet

  const files: Record<string, string> = {};
  for (const [name, meta] of Object.entries(manifest.files)) {
    const source = containedRegularFile(dir, canonicalDir, name, 'file');
    const content = fs.readFileSync(source);
    const digest = crypto.createHash('sha256').update(content).digest('hex');
    if (digest !== meta.sha256 || content.length !== meta.bytes) {
      throw new Error(`Test fixture ${name} failed checksum verification (expected ${meta.sha256}).`);
    }
    files[name] = source;
  }
  return { manifest, files };
}

/**
 * Creates a fresh temporary data directory seeded from the verified fixtures.
 * @param label short identifier included in the directory name (for diagnostics)
 */
export function createIsolatedDataDir(label: string): string {
  const { files } = verifyFixtures();
  const safeLabel = label.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 8) || 'suite';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `beach-test-${safeLabel}-`));
  if (isLiveDataPath(dir)) {
    throw new Error('Refusing to use the live data directory as test storage.');
  }
  for (const [name, source] of Object.entries(files)) {
    // `name` passed validateManifest (plain base name); `source` is the canonical, contained, regular file.
    fs.copyFileSync(source, path.join(dir, name));
  }
  registerForRemoval(dir);
  return dir;
}

export type LiveDataSnapshot = Record<string, { size: number; mtimeMs: number; ino: number }>;

/** Metadata-only snapshot of the live data directory (name, size, mtime, inode). Never reads file contents. */
export function snapshotLiveData(): LiveDataSnapshot {
  const snap: LiveDataSnapshot = {};
  if (!fs.existsSync(LIVE_DATA_DIR)) return snap;
  for (const name of fs.readdirSync(LIVE_DATA_DIR).sort()) {
    const st = fs.lstatSync(path.join(LIVE_DATA_DIR, name));
    snap[name] = { size: st.size, mtimeMs: st.mtimeMs, ino: st.ino };
  }
  return snap;
}

/** Names of live data entries that were added, removed or modified between two snapshots. */
export function diffLiveData(before: LiveDataSnapshot, after: LiveDataSnapshot): string[] {
  const changed: string[] = [];
  for (const name of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const a = before[name], b = after[name];
    if (!a || !b || a.size !== b.size || a.mtimeMs !== b.mtimeMs || a.ino !== b.ino) changed.push(name);
  }
  return changed.sort();
}

/**
 * Observes live data/ while NO test is running and returns the entries that change anyway: they are
 * being written by another process (for example a running development server). Such entries are
 * reported and excluded from metadata comparisons; any write by a test process is still caught by
 * the live-data guard, which fails the run independently of this comparison.
 */
export function detectConcurrentLiveWriters(windowMs: number = Number(process.env.LIVE_DATA_DRIFT_WINDOW_MS || 6000)): string[] {
  const before = snapshotLiveData();
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.max(0, windowMs));
  return diffLiveData(before, snapshotLiveData());
}

/** Protected repository areas checked (metadata only) around test runs. */
export type ProtectedArea = 'data' | 'docs' | 'workspace';
export type ProtectedSnapshot = Record<ProtectedArea, LiveDataSnapshot>;

/** Metadata-only snapshot of a directory tree (relative path -> size, mtime, inode). Never reads contents. */
export function snapshotTree(root: string, recursive: boolean): LiveDataSnapshot {
  const snap: LiveDataSnapshot = {};
  if (!fs.existsSync(root)) return snap;
  const walk = (dir: string) => {
    for (const name of fs.readdirSync(dir).sort()) {
      const full = path.join(dir, name);
      const st = fs.lstatSync(full);
      snap[path.relative(root, full)] = { size: st.size, mtimeMs: st.mtimeMs, ino: st.ino };
      if (recursive && st.isDirectory() && !st.isSymbolicLink()) walk(full);
    }
  };
  walk(root);
  return snap;
}

export function snapshotProtectedAreas(): ProtectedSnapshot {
  return {
    data: snapshotTree(path.join(REPO_ROOT, 'data'), false),
    docs: snapshotTree(path.join(REPO_ROOT, 'docs'), true),
    workspace: snapshotTree(path.join(REPO_ROOT, 'workspace'), true)
  };
}

export function diffProtectedAreas(before: ProtectedSnapshot, after: ProtectedSnapshot): Record<ProtectedArea, string[]> {
  return {
    data: diffLiveData(before.data, after.data),
    docs: diffLiveData(before.docs, after.docs),
    workspace: diffLiveData(before.workspace, after.workspace)
  };
}

/** Entries in protected areas that change while NO test runs (written by another process, e.g. a dev server). */
export function detectConcurrentProtectedWriters(windowMs: number = Number(process.env.LIVE_DATA_DRIFT_WINDOW_MS || 6000)): Record<ProtectedArea, string[]> {
  const before = snapshotProtectedAreas();
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.max(0, windowMs));
  return diffProtectedAreas(before, snapshotProtectedAreas());
}

/** Repository directories tests must never write to (persistent documents and generated artifacts). */
export const REPO_DOCS_DIR = path.join(REPO_ROOT, 'docs');
export const REPO_WORKSPACE_DIR = path.join(REPO_ROOT, 'workspace');

/** Fresh, empty temporary workspace directory for one suite (removed at exit). */
export function createIsolatedWorkspaceDir(label: string): string {
  const safeLabel = label.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 8) || 'suite';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `beach-test-ws-${safeLabel}-`));
  registerForRemoval(dir);
  return dir;
}

// ---------------------------------------------------------------------------------------------
// WS6-N6: symlink-safe validation. Paths are resolved with the guard's canonicalize() (every existing
// component, symlinks followed including dangling ones; nonexistent tails joined to the nearest existing
// canonical ancestor; null = cannot be established => reject), so nonexistent nested paths below a
// symlinked ancestor are attributed to where they would really land.
// ---------------------------------------------------------------------------------------------
// eslint-disable-next-line @typescript-eslint/no-var-requires
const guardApi: { canonicalize: (p: string) => string | null } = require('./liveDataGuard.cjs');

/** Canonical location of `p` (nearest-existing-ancestor resolution); throws if it cannot be established. */
export function canonicalPath(p: string, what = 'path'): string {
  const c = guardApi.canonicalize(path.resolve(p));
  if (!c) throw new Error(`Test ${what} (${p}) cannot be resolved safely (symlink loop, permission or depth). Refusing to run tests.`);
  return c;
}

const within = (candidate: string, root: string) => candidate === root || candidate.startsWith(root + path.sep);

/** Prefix of every per-suite root directory (one per suite, created by the runner or the bootstrap). */
export const SUITE_ROOT_PREFIX = 'beach-test-suite-';

/**
 * The directory test storage must live in: the current suite root (OFFICE_TEST_SUITE_ROOT, validated)
 * when set, otherwise the OS temp directory (standalone tools / visual QA before a suite root exists).
 */
export function isolationRoot(): { root: string; label: string } {
  const suite = process.env.OFFICE_TEST_SUITE_ROOT;
  if (suite) return { root: assertSuiteRoot(suite), label: 'current suite root' };
  return { root: canonicalPath(os.tmpdir(), 'OS temporary directory'), label: 'OS temporary directory' };
}

/** Throws unless `root` is a valid suite root: an existing `beach-test-suite-*` directory outside the repository. */
export function assertSuiteRoot(root: string): string {
  const c = canonicalPath(root, 'suite root');
  const repo = realOrResolved(REPO_ROOT);
  if (c === '/' || within(c, repo) || within(repo, c)) throw new Error(`Suite root (${root}) is inside the repository or an ancestor of it. Refusing to run tests.`);
  if (!path.basename(c).startsWith(SUITE_ROOT_PREFIX)) throw new Error(`Suite root (${root}) is not a ${SUITE_ROOT_PREFIX}* directory. Refusing to run tests.`);
  let st: fs.Stats;
  try { st = fs.lstatSync(c); } catch { throw new Error(`Suite root (${root}) does not exist.`); }
  if (!st.isDirectory()) throw new Error(`Suite root (${root}) is not a directory.`);
  return c;
}

/** Throws unless `p` (file or directory, may not exist yet) resolves inside the isolation root and outside the repository. */
export function assertIsolatedPath(p: string | undefined, what: string): string {
  if (!p) throw new Error(`No isolated test ${what} configured.`);
  const target = canonicalPath(p, what);
  const repo = realOrResolved(REPO_ROOT);
  if (within(target, repo)) throw new Error(`Test ${what} (${p}) is inside the repository. Refusing to run tests.`);
  const { root, label } = isolationRoot();
  if (!target.startsWith(root + path.sep)) {
    throw new Error(`Test ${what} (${p}) is not inside the ${label}${label === 'OS temporary directory' ? '' : ` (${root})`}. Refusing to run tests.`);
  }
  return target;
}

/** Throws unless `dir` is a usable isolated directory (exists, inside the isolation root, not live data). */
export function assertIsolatedDataDir(dir: string | undefined): string {
  if (!dir) throw new Error('No isolated test data directory configured (AGENT_DATA_DIR is empty).');
  if (isLiveDataPath(dir)) throw new Error(`AGENT_DATA_DIR points at the live data directory (${dir}). Refusing to run tests.`);
  const target = canonicalPath(dir, 'data directory');
  if (isLiveDataPath(target)) throw new Error(`AGENT_DATA_DIR points at the live data directory (${dir}). Refusing to run tests.`);
  const { root, label } = isolationRoot();
  if (!target.startsWith(root + path.sep)) {
    throw new Error(`AGENT_DATA_DIR (${dir}) is not inside the ${label}. Refusing to run tests.`);
  }
  if (!fs.existsSync(target)) throw new Error(`AGENT_DATA_DIR (${dir}) does not exist.`);
  return target;
}

export interface SuiteRoot {
  /** Canonical suite root: the ONLY host location a sandboxed native process of this suite may write. */
  root: string;
  dataDir: string;
  workspaceDir: string;
  /** Fresh HOME with empty XDG config/cache/data/state directories (no real CLI profiles). */
  homeDir: string;
  tmpDir: string;
  /** Environment that points every per-suite location into the root. */
  env: Record<string, string>;
}

/**
 * WS6-N1 / WS6-N6: creates one fresh per-suite root under `parent` (default: the OS temp directory):
 *   <root>/data       fixture-seeded AGENT_DATA_DIR
 *   <root>/workspace  empty AGENT_WORKSPACE_DIR
 *   <root>/home       fresh HOME (+ .config, .cache, .local/share, .local/state for XDG_*)
 *   <root>/tmp        TMPDIR
 * The real home directory and real CLI profiles are never used.
 */
export function createSuiteRoot(label: string, parent: string = os.tmpdir(), options: { removeAtExit?: boolean } = {}): SuiteRoot {
  const { files } = verifyFixtures();
  const safeLabel = label.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 6) || 'suite';
  const root = fs.realpathSync(fs.mkdtempSync(path.join(parent, `${SUITE_ROOT_PREFIX}${safeLabel}-`)));
  const repo = realOrResolved(REPO_ROOT);
  if (within(root, repo)) throw new Error('Refusing to create a suite root inside the repository.');
  const dataDir = path.join(root, 'data');
  const workspaceDir = path.join(root, 'workspace');
  const homeDir = path.join(root, 'home');
  const tmpDir = path.join(root, 'tmp');
  const xdg = {
    XDG_CONFIG_HOME: path.join(homeDir, '.config'),
    XDG_CACHE_HOME: path.join(homeDir, '.cache'),
    XDG_DATA_HOME: path.join(homeDir, '.local', 'share'),
    XDG_STATE_HOME: path.join(homeDir, '.local', 'state')
  };
  for (const d of [dataDir, workspaceDir, homeDir, tmpDir, ...Object.values(xdg)]) fs.mkdirSync(d, { recursive: true, mode: 0o700 });
  for (const [name, source] of Object.entries(files)) fs.copyFileSync(source, path.join(dataDir, name));
  if (options.removeAtExit !== false) registerForRemoval(root);
  return {
    root, dataDir, workspaceDir, homeDir, tmpDir,
    env: {
      OFFICE_TEST_SUITE_ROOT: root,
      AGENT_DATA_DIR: dataDir,
      AGENT_WORKSPACE_DIR: workspaceDir,
      DESIGN_DECISIONS_DOC_PATH: path.join(dataDir, 'DESIGN_DECISIONS.md'),
      HOME: homeDir,
      ...xdg,
      TMPDIR: tmpDir
    }
  };
}

function registerForRemoval(dir: string): void {
  created.add(dir);
  if (!cleanupRegistered) {
    cleanupRegistered = true;
    process.on('exit', () => {
      for (const d of created) {
        try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* best effort */ }
      }
    });
  }
}

/**
 * WS6-N1: metadata-only snapshot (lstat: size, mtime, inode) of the real account's CLI profile locations
 * (the fs guard's FULL profile roots) and their direct children. Never opens or reads any file.
 */
export function snapshotCliProfiles(): LiveDataSnapshot {
  const snap: LiveDataSnapshot = {};
  const home = os.userInfo().homedir;
  const profiles: string[] = guardProfiles();
  for (const p of profiles) {
    let st: fs.Stats;
    try { st = fs.lstatSync(p); } catch { continue; }
    const key = path.relative(home, p);
    if (key.startsWith('.cache/opencode') || key.startsWith('.local/share/opencode') || key.startsWith('.local/state/opencode')) continue; // background agent IDE runtime state, not CLI auth
    snap[key] = { size: st.size, mtimeMs: st.mtimeMs, ino: st.ino };
    let isDir = false;
    try { isDir = fs.statSync(p).isDirectory(); } catch { isDir = false; }
    if (!isDir) continue;
    let names: string[] = [];
    try { names = fs.readdirSync(p).sort(); } catch { continue; }
    for (const name of names) {
      if (key === '.gemini' && (name === 'antigravity' || name === 'antigravity-cli')) continue; // agent IDE data directory, not CLI auth
      try {
        const s = fs.lstatSync(path.join(p, name));
        snap[path.join(key, name)] = { size: s.size, mtimeMs: s.mtimeMs, ino: s.ino };
      } catch { /* vanished */ }
    }
  }
  return snap;
}

function guardProfiles(): string[] {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const g: { profilePaths?: string[] } = require('./liveDataGuard.cjs');
  return Array.isArray(g.profilePaths) ? g.profilePaths : [];
}
