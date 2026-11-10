/**
 * Live-data guard for automated tests (M0 WS-6, revised for review finding WS6-R1).
 *
 * Loaded with `--require` into every test process (via NODE_OPTIONS), by the test bootstrap and by
 * the runner. Any attempt to read file *content* from, or to create / modify / delete anything under,
 * a protected data directory throws `ELIVEDATA` and is logged. Metadata-only calls (stat, lstat,
 * readdir, exists) stay allowed so that integrity checks can compare sizes and timestamps without
 * opening files.
 *
 * Protected roots:
 *  - FULL (content reads and mutations blocked): the live `data/` directory, plus
 *    LIVE_DATA_GUARD_EXTRA_ROOTS;
 *  - WRITE (mutations blocked, reads allowed): the repository's `docs/` and `workspace/`
 *    directories (persistent project documents and generated artifacts), plus
 *    LIVE_DATA_GUARD_EXTRA_WRITE_ROOTS.
 *  - FULL as well (WS6-N1): the real account's CLI profile and credential locations (~/.claude,
 *    ~/.claude.json, ~/.gemini, opencode config/state/data/cache, ~/.docker, ~/.ssh, ...), derived from
 *    the account's home directory (os.userInfo()), never from $HOME, which tests override;
 *  - WRITE as well (WS6-N4): the Node binary and the repository's esbuild binary, the only executables
 *    the native-exec guard runs without a sandbox;
 *  - cross-suite (WS6-N6): when OFFICE_TEST_SUITE_ROOT is set, any other `beach-test-suite-*` root next
 *    to it is treated as FULL (no reads, no mutations).
 * Extra roots (path-delimiter separated) can only ADD protection; they exist so regression tests can
 * exercise this guard against harmless temporary repository-shaped fixtures instead of the real tree.
 *
 * Path resolution is symlink-safe:
 *  - existing paths are compared by their canonical (realpath) location;
 *  - for paths that do not exist yet, every existing component is walked from the filesystem root
 *    and each symlink (including dangling ones) is followed to its target, so a new file or
 *    directory created through a symlinked parent is attributed to where it would really land;
 *  - symlink operations check both the link location and the link target (resolved relative to the
 *    link's directory);
 *  - resolution that cannot be established safely (loops, permission errors, excessive depth)
 *    fails closed: the operation is blocked.
 *
 * Violations are appended to LIVE_DATA_GUARD_LOG (if set) using unpatched fs functions. File
 * contents are never read or logged by this module.
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const MAX_LINK_DEPTH = 40;
const SUITE_ROOT_PREFIX = 'beach-test-suite-';
/** Real-account CLI profile and credential locations (relative to the account home). */
const PROFILE_RELATIVE = ['.claude', '.claude.json', '.gemini', '.config/opencode', '.local/share/opencode',
  '.local/state/opencode', '.cache/opencode', '.docker', '.ssh', '.git-credentials', '.netrc', '.npmrc', '.config/gh'];

function installGuard() {
  // Unpatched primitives used for resolution and logging.
  const lstat = fs.lstatSync;
  const readlink = fs.readlinkSync;
  const realpath = fs.realpathSync;
  const appendLog = fs.appendFileSync;
  const origRmSync = fs.rmSync;
  const origMkdtempSync = fs.mkdtempSync;

  const canonicalRoot = (dir) => {
    const abs = path.resolve(dir);
    try { return realpath(abs); } catch { return abs; }
  };

  const REPO = path.resolve(__dirname, '..', '..');
  // 'full': content reads AND mutations blocked (live data). 'write': mutations blocked, reads allowed
  // (repository docs/ and workspace/, persistent project documents and artifacts).
  const fullRoots = new Set();
  const writeRoots = new Set();
  const addRoot = (set, dir) => { if (dir && dir.trim()) { set.add(canonicalRoot(dir.trim())); set.add(path.resolve(dir.trim())); } };
  addRoot(fullRoots, path.join(REPO, 'data'));
  addRoot(writeRoots, path.join(REPO, 'docs'));
  addRoot(writeRoots, path.join(REPO, 'workspace'));
  for (const extra of String(process.env.LIVE_DATA_GUARD_EXTRA_ROOTS || '').split(path.delimiter)) addRoot(fullRoots, extra);
  for (const extra of String(process.env.LIVE_DATA_GUARD_EXTRA_WRITE_ROOTS || '').split(path.delimiter)) addRoot(writeRoots, extra);
  // WS6-N1: real CLI profiles / credentials of the account (not $HOME, which tests point at a fresh home).
  let realHome = null;
  try { realHome = os.userInfo().homedir; } catch { realHome = null; }
  const profilePaths = realHome ? PROFILE_RELATIVE.map(p => path.join(realHome, p)) : [];
  for (const p of profilePaths) addRoot(fullRoots, p);
  // WS6-N4: executables the native-exec guard trusts by identity must not be replaceable by tests.
  addRoot(writeRoots, process.execPath);
  addRoot(writeRoots, path.join(REPO, 'node_modules', '@esbuild', `${process.platform}-${process.arch}`, 'bin', 'esbuild'));
  const roots = new Set([...fullRoots, ...writeRoots]); // any protected root (used for mutations)

  // WS6-N6: the current suite's root, bound once (first value seen), and its sibling suite roots.
  let boundSuiteRoot = null;
  const currentSuiteRoot = () => {
    if (boundSuiteRoot === null && process.env.OFFICE_TEST_SUITE_ROOT) boundSuiteRoot = canonicalRoot(process.env.OFFICE_TEST_SUITE_ROOT);
    return boundSuiteRoot;
  };
  /** True if `canonical` lies inside another suite's root (a sibling `beach-test-suite-*` of ours). */
  const inForeignSuite = (canonical) => {
    const own = currentSuiteRoot();
    if (!own) return false;
    const parent = path.dirname(own);
    if (!canonical.startsWith(parent + path.sep)) return false;
    const first = canonical.slice(parent.length + 1).split(path.sep)[0];
    return first.startsWith(SUITE_ROOT_PREFIX) && first !== path.basename(own);
  };

  const toPath = (p) => {
    if (typeof p === 'string') return p;
    if (Buffer.isBuffer(p)) return p.toString('utf8');
    if (p instanceof URL) return p.protocol === 'file:' ? decodeURIComponent(p.pathname) : null;
    return null; // file descriptors / handles carry no path; their open() was already checked
  };

  /**
   * Canonical location of `abs` (an absolute path), following every symlink component, including
   * dangling ones. Returns null when resolution cannot be established safely.
   */
  const canonicalize = (abs, depth) => {
    if (depth > MAX_LINK_DEPTH) return null;
    try {
      return realpath(abs); // fast path: the full path exists
    } catch (err) {
      if (!err || (err.code !== 'ENOENT' && err.code !== 'ENOTDIR')) return null;
    }
    const { root } = path.parse(abs);
    const parts = abs.slice(root.length).split(path.sep).filter(Boolean);
    let current = root;
    for (let i = 0; i < parts.length; i++) {
      const next = path.join(current, parts[i]);
      let st;
      try {
        st = lstat(next);
      } catch (err) {
        if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR')) {
          // Nothing from here on exists (or `current` is a regular file, so the call cannot succeed);
          // `current` is canonical because every earlier symlink was followed.
          return path.join(current, ...parts.slice(i));
        }
        return null; // EACCES, ELOOP, ... : ambiguous, fail closed
      }
      if (st.isSymbolicLink()) {
        let target;
        try { target = readlink(next); } catch { return null; }
        const resolvedTarget = path.resolve(current, target);
        return canonicalize(path.join(resolvedTarget, ...parts.slice(i + 1)), depth + 1);
      }
      current = next;
    }
    return current;
  };

  const insideAny = (candidate, set) => {
    for (const r of set) if (candidate === r || candidate.startsWith(r + path.sep)) return true;
    return false;
  };

  /**
   * True if `p` is (or would land) inside a protected root of the given set, or if that cannot be
   * determined (fail closed). `set` defaults to every protected root.
   */
  const isProtected = (p, base, set = roots) => {
    const raw = toPath(p);
    if (raw === null) return false;
    const abs = base ? path.resolve(base, raw) : path.resolve(raw);
    if (insideAny(abs, set)) return true;
    const canonical = canonicalize(abs, 0);
    if (canonical === null) return true; // fail closed
    return insideAny(canonical, set) || inForeignSuite(abs) || inForeignSuite(canonical);
  };

  // open()/openSync()/promises.open(): read-only flags are reads, anything else mutates.
  const O = fs.constants;
  const opensForWrite = (flags) => {
    if (flags === undefined || flags === null) return false; // default 'r'
    if (typeof flags === 'number') return (flags & (O.O_WRONLY | O.O_RDWR | O.O_CREAT | O.O_TRUNC | O.O_APPEND)) !== 0;
    return /[wa+]/.test(String(flags));
  };

  const describe = (p, base) => {
    const raw = toPath(p);
    return raw === null ? String(p) : (base ? path.resolve(base, raw) : path.resolve(raw));
  };

  const violation = (op, target) => {
    const message = `LIVE DATA GUARD: blocked ${op} on protected data path ${target}`;
    const logFile = process.env.LIVE_DATA_GUARD_LOG;
    if (logFile) {
      try {
        appendLog(logFile, JSON.stringify({ time: new Date().toISOString(), pid: process.pid, op, target }) + '\n');
      } catch { /* logging must never mask the violation */ }
    }
    const err = new Error(message);
    err.code = 'ELIVEDATA';
    return err;
  };

  /**
   * Checks for one call. Each check is [argIndex, kind]:
   *   'mut'        path that is created/modified/deleted     -> blocked under ANY protected root
   *   'read'       path whose content is read                 -> blocked under 'full' roots only
   *   'open'       open(path, flags): 'mut' if flags write, else 'read'
   *   'linkTarget' target of symlink(target, linkPath), resolved relative to linkPath's directory -> any root
   */
  const firstViolation = (name, args, checks) => {
    for (const [i, kind] of checks) {
      if (args.length <= i) continue;
      if (kind === 'linkTarget') {
        const linkPath = toPath(args[1]);
        const base = linkPath === null ? undefined : path.dirname(path.resolve(linkPath));
        if (isProtected(args[i], base, roots)) return describe(args[i], base);
        continue;
      }
      let effective = kind;
      if (kind === 'open') effective = opensForWrite(args[1]) ? 'mut' : 'read';
      const set = effective === 'read' ? fullRoots : roots;
      if (isProtected(args[i], undefined, set)) return describe(args[i]);
    }
    return null;
  };

  const M = (...idx) => idx.map(i => [i, 'mut']);
  const R = (i) => [[i, 'read']];
  const OPEN = [[0, 'open']];
  const COPY = [[0, 'read'], [1, 'mut']];        // copy FROM docs/workspace is a read; INTO any root is a mutation
  const SYMLINK = [[1, 'mut'], [0, 'linkTarget']];
  const SYNC = {
    readFileSync: R(0), writeFileSync: M(0), appendFileSync: M(0), openSync: OPEN, renameSync: M(0, 1),
    copyFileSync: COPY, cpSync: COPY, unlinkSync: M(0), rmSync: M(0), rmdirSync: M(0), mkdirSync: M(0),
    mkdtempSync: M(0), truncateSync: M(0), chmodSync: M(0), lchmodSync: M(0), chownSync: M(0), lchownSync: M(0),
    utimesSync: M(0), lutimesSync: M(0), linkSync: M(0, 1), symlinkSync: SYMLINK,
    createReadStream: R(0), createWriteStream: M(0)
  };
  const ASYNC = {
    readFile: R(0), writeFile: M(0), appendFile: M(0), open: OPEN, rename: M(0, 1), copyFile: COPY,
    cp: COPY, unlink: M(0), rm: M(0), rmdir: M(0), mkdir: M(0), mkdtemp: M(0), truncate: M(0),
    chmod: M(0), lchmod: M(0), chown: M(0), lchown: M(0), utimes: M(0), lutimes: M(0), link: M(0, 1),
    symlink: SYMLINK
  };

  const wrap = (target, name, checks, kind) => {
    const original = target[name];
    if (typeof original !== 'function') return;
    target[name] = function guarded(...args) {
      const hit = firstViolation(name, args, checks);
      if (hit !== null) {
        const err = violation(`${kind}${name}`, hit);
        if (kind === 'promises.') return Promise.reject(err);
        if (kind === 'callback.' && typeof args[args.length - 1] === 'function') {
          const cb = args[args.length - 1];
          process.nextTick(() => cb(err));
          return undefined;
        }
        throw err;
      }
      return original.apply(this, args);
    };
  };

  for (const [name, checks] of Object.entries(SYNC)) wrap(fs, name, checks, '');
  for (const [name, checks] of Object.entries(ASYNC)) wrap(fs, name, checks, 'callback.');
  if (fs.promises) for (const [name, checks] of Object.entries(ASYNC)) wrap(fs.promises, name, checks, 'promises.');

  return {
    liveDataDir: path.join(REPO, 'data'),
    roots: Array.from(roots),
    fullRoots: Array.from(fullRoots),
    writeRoots: Array.from(writeRoots),
    /** True if content access to `p` is blocked (inside a full root such as live data/). */
    isLive: (p) => isProtected(p, undefined, fullRoots),
    /** True if mutating `p` is blocked (inside any protected root, including docs/ and workspace/). */
    isWriteProtected: (p) => isProtected(p, undefined, roots),
    /** Real-account CLI profile locations protected as FULL roots (WS6-N1). */
    profilePaths,
    /** Symlink-safe canonical location of an absolute path (nearest existing ancestor; null = unsafe). */
    canonicalize: (p) => canonicalize(path.resolve(p), 0),
    /** The suite root this process is bound to (WS6-N6), or null. */
    suiteRoot: () => currentSuiteRoot(),
    /** Unpatched primitives for harness setup/cleanup of sibling test fixtures. */
    unpatchedRmSync: (p, opts) => origRmSync(p, opts),
    unpatchedMkdtempSync: (prefix, opts) => origMkdtempSync(prefix, opts)
  };
}

if (!globalThis.__OFFICE_LIVE_DATA_GUARD__) {
  globalThis.__OFFICE_LIVE_DATA_GUARD__ = installGuard();
}

module.exports = globalThis.__OFFICE_LIVE_DATA_GUARD__;
