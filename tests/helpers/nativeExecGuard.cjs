/**
 * Native child-process boundary for automated tests (M0 WS-6; hardened for review findings
 * WS6-N1 .. WS6-N6). Loaded with `--require` into every test process together with liveDataGuard.cjs.
 *
 * Every child_process launch (spawn, spawnSync, execFile, execFileSync, exec, execSync, fork) is
 * resolved to the REAL PATH of the executable it would run (identity, not name):
 *  - this Node binary (realpath === realpath(process.execPath)) runs directly; the mandatory guard
 *    `--require`s and the suite environment (suite root, HOME/XDG, TMPDIR, manual flag) are FORCED into
 *    its environment whatever the caller passed, and `--expose-internals` is refused (WS6-N4);
 *  - exactly the repository's own esbuild binary (tsx's transformer) runs directly;
 *  - every other (native) executable follows OFFICE_TEST_NATIVE_EXEC:
 *      deny    (default) a stub that exits 126 ("NATIVE EXEC DENIED") runs instead;
 *      sandbox only executables whose identity is pinned by the suite's declaration
 *              (OFFICE_TEST_NATIVE_EXEC_POLICY) run, inside bubblewrap launched exclusively by this
 *              module (sandboxArgs): read-only root, private /tmp, real CLI profiles and the host
 *              Docker socket masked, only the current suite root writable, network per declaration.
 *    Anything else (unknown mode, invalid declaration, unresolvable executable, no bubblewrap) => deny.
 *  - bubblewrap, namespace/privilege tools, shells, `env` and container CLIs can never be declared
 *    (WS6-N3); test doubles (tests/helpers/doubles) can stand in for them, e.g. docker (WS6-N2).
 *  - Shell strings (exec/execSync, shell:true) are parsed (WS6-N5): anything beyond one simple command
 *    (chains, pipes, redirections other than a trailing `< /dev/null`, substitutions, globs, variable
 *    expansion, assignments) is denied; simple commands run WITHOUT a shell, as an argument array,
 *    through the same identity/declaration checks.
 *  - Direct use of ChildProcess#spawn and process.binding('spawn_sync' | 'process_wrap'), and direct
 *    connections to the host Docker socket, are refused.
 * Processes started inside the sandbox (OFFICE_TEST_IN_SANDBOX=1, honored only where the repository is
 * really read-only) run their own children unchanged: the OS boundary already applies.
 * Manual mode (OFFICE_TEST_MANUAL=1, captured once at load and forced onto children) is required for the
 * declaration fields that allow the host Docker daemon or read-only real CLI profiles.
 * Every launch decision is appended to NATIVE_EXEC_LOG (no environment values, no command output).
 */
'use strict';

const childProcess = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const util = require('util');
const fsGuard = require('./liveDataGuard.cjs');

if (!globalThis.__OFFICE_NATIVE_EXEC_GUARD__) {
  const REPO = path.resolve(__dirname, '..', '..');
  const FS_GUARD = path.join(__dirname, 'liveDataGuard.cjs');
  const SELF = __filename;
  const REQUIRE_FLAGS = [FS_GUARD, SELF].map(g => `--require ${JSON.stringify(g)}`);
  const real = (p) => { try { return fs.realpathSync(p); } catch { return null; } };
  const REPO_REAL = real(REPO) || REPO;
  const DOUBLES_DIR = real(path.join(REPO, 'tests', 'helpers', 'doubles')) || path.join(REPO, 'tests', 'helpers', 'doubles');
  const MANUAL = process.env.OFFICE_TEST_MANUAL === '1'; // captured at load; cannot be switched on later in-process
  const original = {
    spawn: childProcess.spawn, spawnSync: childProcess.spawnSync, exec: childProcess.exec, execSync: childProcess.execSync,
    execFile: childProcess.execFile, execFileSync: childProcess.execFileSync, fork: childProcess.fork
  };
  const appendLog = fs.appendFileSync;
  const NODE_REAL = real(process.execPath);
  const ESBUILD_REAL = real(path.join(REPO, 'node_modules', '@esbuild', `${process.platform}-${process.arch}`, 'bin', 'esbuild'));
  const BWRAP = ['/usr/bin/bwrap', '/bin/bwrap', '/usr/local/bin/bwrap'].find(p => { try { return fs.statSync(p).isFile(); } catch { return false; } }) || null;
  const BWRAP_REAL = BWRAP ? real(BWRAP) : null;
  let REAL_HOME = null;
  try { REAL_HOME = os.userInfo().homedir; } catch { REAL_HOME = null; } // the account home, independent of $HOME
  const PROFILE_PATHS = (fsGuard && Array.isArray(fsGuard.profilePaths)) ? fsGuard.profilePaths.slice() : [];
  // Executables that live inside masked profile directories and must stay runnable (read-only).
  const REEXPOSE_RO = REAL_HOME ? [path.join(REAL_HOME, '.gemini', 'bin')] : [];
  const DOCKER_SOCKETS = ['/var/run/docker.sock', '/run/docker.sock'];
  const FORBIDDEN = new Set(['bwrap', 'bubblewrap', 'unshare', 'nsenter', 'sudo', 'su', 'doas', 'pkexec', 'chroot', 'setpriv', 'capsh',
    'runuser', 'setsid', 'env', 'sh', 'bash', 'dash', 'zsh', 'ksh', 'mksh', 'fish', 'csh', 'tcsh', 'busybox',
    'docker', 'dockerd', 'podman', 'nerdctl', 'ctr', 'containerd', 'runc', 'kubectl', 'socat', 'nc', 'ncat', 'curl']);
  const SUITE_ENV_KEYS = ['OFFICE_TEST_SUITE_ROOT', 'HOME', 'XDG_CONFIG_HOME', 'XDG_CACHE_HOME', 'XDG_STATE_HOME', 'XDG_DATA_HOME', 'TMPDIR'];
  const EXPOSE_INTERNALS = /--expose[-_]internals/;

  /** Only 'sandbox' widens anything; every other value (including the former 'audit') is deny. */
  const mode = () => (String(process.env.OFFICE_TEST_NATIVE_EXEC || 'deny').toLowerCase() === 'sandbox' ? 'sandbox' : 'deny');

  const log = (api, exe, applied, extra) => {
    const file = process.env.NATIVE_EXEC_LOG;
    if (!file) return;
    try { appendLog(file, JSON.stringify({ time: new Date().toISOString(), pid: process.pid, api, exe: path.basename(String(exe)), mode: applied, ...(extra || {}) }) + '\n'); } catch { /* never mask */ }
  };

  /** Resolve an executable as the OS would (path with '/', else PATH lookup) to its real path, or null. */
  const resolveExecutable = (exe, env, cwd) => {
    if (exe === undefined || exe === null || exe === '') return null;
    const s = String(exe);
    if (s.includes('/')) return real(path.resolve(cwd ? String(cwd) : process.cwd(), s));
    for (const dir of String((env && env.PATH) || process.env.PATH || '').split(path.delimiter)) {
      if (!dir) continue;
      const cand = path.resolve(cwd ? String(cwd) : process.cwd(), dir, s);
      try { fs.accessSync(cand, fs.constants.X_OK); if (fs.statSync(cand).isFile()) return real(cand); } catch { /* next */ }
    }
    return null;
  };

  const within = (c, root) => c === root || c.startsWith(root + path.sep);
  const canonical = (p) => (fsGuard && typeof fsGuard.canonicalize === 'function' ? fsGuard.canonicalize(p) : real(p));

  const resolveSuiteRoot = (raw) => {
    const r = raw ? real(raw) : null;
    if (!r || r === '/' || within(r, REPO_REAL) || within(REPO_REAL, r)) return null;
    if (!path.basename(r).startsWith('beach-test-suite-')) return null;
    return r;
  };

  // Pin the canonical suite root and captured immutable suite environment at bootstrap.
  // nativeExecGuard.suiteRoot() must never trust a mutable process.env.OFFICE_TEST_SUITE_ROOT after bootstrap.
  // guardedEnv() uses the captured immutable suite environment, not mutable process.env, as its trusted fallback.
  let pinnedSuiteRoot = null;
  const capturedSuiteEnv = {};

  const pinSuiteEnvironment = () => {
    if (pinnedSuiteRoot === null && process.env.OFFICE_TEST_SUITE_ROOT) {
      const resolved = resolveSuiteRoot(process.env.OFFICE_TEST_SUITE_ROOT);
      if (resolved) {
        pinnedSuiteRoot = resolved;
        for (const k of SUITE_ENV_KEYS) {
          if (process.env[k] !== undefined) {
            capturedSuiteEnv[k] = process.env[k];
          }
        }
      }
    }
    return pinnedSuiteRoot;
  };

  pinSuiteEnvironment();

  /** Canonical, validated current suite root, pinned at bootstrap; never trusts a mutable process.env.OFFICE_TEST_SUITE_ROOT. */
  const suiteRoot = () => {
    if (pinnedSuiteRoot === null) {
      pinSuiteEnvironment();
    }
    return pinnedSuiteRoot;
  };

  /**
   * Parsed, validated declaration with pinned executable identities, or null (=> deny).
   * executables: [{ name, real: <path> }] (identity pinned to the real path) or [{ name, double: <path> }]
   * (a test double in tests/helpers/doubles, run with this Node binary). writable: ['suite'] or [].
   */
  const policy = () => {
    let p;
    try { p = JSON.parse(String(process.env.OFFICE_TEST_NATIVE_EXEC_POLICY || '')); } catch { return null; }
    if (!p || typeof p !== 'object' || typeof p.network !== 'boolean' || typeof p.operations !== 'string' || !p.operations.trim()) return null;
    if (!Array.isArray(p.writable) || p.writable.some(w => w !== 'suite')) return null; // only the current suite root
    if (!Array.isArray(p.executables) || p.executables.length === 0) return null;
    const wantsManual = p.manual && typeof p.manual === 'object';
    if (wantsManual && !MANUAL) return null; // manual-only capabilities outside a manual run => invalid
    const manual = { hostDocker: !!(wantsManual && p.manual.hostDocker === true), realProfiles: !!(wantsManual && p.manual.realProfiles === true) };
    const entries = [];
    for (const e of p.executables) {
      if (!e || typeof e !== 'object' || typeof e.name !== 'string' || !/^[A-Za-z0-9._+-]+$/.test(e.name)) return null;
      if (typeof e.double === 'string') {
        const d = real(e.double);
        if (!d || !d.startsWith(DOUBLES_DIR + path.sep) || !d.endsWith('.cjs')) return null;
        entries.push({ name: e.name, double: d });
      } else if (typeof e.real === 'string' && path.isAbsolute(e.real)) {
        const r = real(e.real);
        if (!r) return null;
        const hostDocker = manual.hostDocker && e.name === 'docker' && path.basename(r) === 'docker';
        if ((FORBIDDEN.has(e.name) || FORBIDDEN.has(path.basename(r)) || FORBIDDEN.has(path.basename(e.real))) && !hostDocker) return null;
        if (r === NODE_REAL || (BWRAP_REAL && r === BWRAP_REAL)) return null;
        entries.push({ name: e.name, real: r });
      } else {
        return null;
      }
    }
    return { suite: String(p.suite || ''), network: p.network, operations: p.operations, writable: p.writable.slice(), entries, manual };
  };

  /** Set by the sandbox; honored only if the repository is actually read-only here (cannot be forged outside). */
  const insideSandbox = () => {
    if (process.env.OFFICE_TEST_IN_SANDBOX !== '1') return false;
    try { fs.accessSync(REPO, fs.constants.W_OK); return false; } catch (e) { return !!e && e.code === 'EROFS'; }
  };

  /** The ONLY construction of bubblewrap arguments (WS6-N3). */
  const sandboxArgs = (cwd, pol) => {
    const args = ['--die-with-parent', '--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc'];
    // WS6-N1: real CLI profiles / credentials are masked (empty tmpfs or /dev/null), unless a manual run
    // explicitly declares read-only access to them (they stay read-only through the root ro-bind).
    if (!pol.manual.realProfiles) {
      for (const p of PROFILE_PATHS) {
        const r = real(p);
        if (!r) continue;
        let st; try { st = fs.statSync(r); } catch { continue; }
        if (st.isDirectory()) args.push('--tmpfs', r); else args.push('--ro-bind', '/dev/null', r);
      }
      for (const p of REEXPOSE_RO) { const r = real(p); if (r) args.push('--ro-bind', r, r); }
    }
    // WS6-N2: the host Docker daemon is unreachable unless a manual run declares it.
    if (!pol.manual.hostDocker) {
      for (const s of DOCKER_SOCKETS) { if (real(s)) args.push('--ro-bind', '/dev/null', real(s)); }
      args.push('--unsetenv', 'DOCKER_HOST', '--unsetenv', 'DOCKER_CONTEXT', '--unsetenv', 'DOCKER_CONFIG');
    }
    // WS6-N6: private, empty /tmp; the current suite root is the only writable host location.
    args.push('--tmpfs', '/tmp');
    if (pol.writable.includes('suite')) {
      const root = suiteRoot();
      if (root) args.push('--bind', root, root);
    }
    if (pol.manual.realProfiles && REAL_HOME) {
      args.push('--setenv', 'HOME', REAL_HOME);
      for (const k of ['XDG_CONFIG_HOME', 'XDG_CACHE_HOME', 'XDG_STATE_HOME', 'XDG_DATA_HOME']) args.push('--unsetenv', k);
    }
    if (!pol.network) args.push('--unshare-net');
    args.push('--setenv', 'OFFICE_TEST_IN_SANDBOX', '1');
    args.push('--chdir', cwd ? path.resolve(String(cwd)) : process.cwd());
    return args;
  };

  const denyStub = (exe, reason) => ({
    file: process.execPath,
    args: ['-e', `process.stderr.write(${JSON.stringify(`NATIVE EXEC DENIED (tests): ${path.basename(String(exe))} - ${reason}\n`)}); process.exit(126)`]
  });

  /**
   * Child environment with the mandatory guards and the suite environment forced in (WS6-N4).
   * A child may narrow a suite location (choose a path inside the current suite root) but never point it
   * elsewhere; NODE_OPTIONS always starts with both guard --requires; manual mode is inherited, never added.
   * Uses the captured immutable suite environment, not mutable process.env, as its trusted fallback.
   */
  const guardedEnv = (baseEnv) => {
    const env = { ...(baseEnv || process.env) };
    const current = String(env.NODE_OPTIONS || '');
    const missing = REQUIRE_FLAGS.filter(f => !current.includes(f));
    env.NODE_OPTIONS = [...missing, current].filter(Boolean).join(' ');
    const root = suiteRoot();
    for (const k of SUITE_ENV_KEYS) {
      const fallback = capturedSuiteEnv[k] !== undefined ? capturedSuiteEnv[k] : process.env[k];
      if (fallback === undefined) continue;
      if (k === 'OFFICE_TEST_SUITE_ROOT') {
        env[k] = fallback;
        continue;
      }
      const v = env[k];
      const c = typeof v === 'string' && v ? canonical(path.resolve(v)) : null;
      if (!root || !c || !within(c, root)) env[k] = fallback;
    }
    if (MANUAL) env.OFFICE_TEST_MANUAL = '1'; else delete env.OFFICE_TEST_MANUAL;
    return env;
  };

  /**
   * POSIX-shell subset parser (WS6-N5). Returns { argv, stdinNull } for one simple command, or { error }.
   * Allowed: plain words, '...' quotes, "..." quotes (\" \\ \$ \` escapes; no $ or ` expansion),
   * backslash escapes, and a trailing `< /dev/null`. Every other shell construct is rejected.
   */
  const parseShell = (cmd) => {
    const s = String(cmd);
    const argv = []; let cur = ''; let has = false; let i = 0;
    const META = new Set([';', '&', '|', '<', '>', '(', ')', '$', '`', '*', '?', '[', ']', '{', '}', '\n', '\r', '\0']);
    while (i < s.length) {
      const c = s[i];
      if (c === ' ' || c === '\t') { if (has) { argv.push(cur); cur = ''; has = false; } i++; continue; }
      if (!has && (c === '#' || c === '~' || c === '!')) return { error: `shell metacharacter ${JSON.stringify(c)}` };
      if (c === "'") { const j = s.indexOf("'", i + 1); if (j < 0) return { error: 'unterminated quote' }; cur += s.slice(i + 1, j); has = true; i = j + 1; continue; }
      if (c === '"') {
        i++; has = true;
        while (i < s.length && s[i] !== '"') {
          if (s[i] === '\\' && i + 1 < s.length && '"\\$`'.includes(s[i + 1])) { cur += s[i + 1]; i += 2; continue; }
          if (s[i] === '$' || s[i] === '`' || s[i] === '\0') return { error: 'shell expansion inside double quotes' };
          cur += s[i]; i++;
        }
        if (i >= s.length) return { error: 'unterminated quote' };
        i++; continue;
      }
      if (c === '\\') { if (i + 1 >= s.length || s[i + 1] === '\n') return { error: 'dangling escape' }; cur += s[i + 1]; has = true; i += 2; continue; }
      if (c === '<' && !has && argv.length > 0 && /^<\s*\/dev\/null\s*$/.test(s.slice(i))) return { argv, stdinNull: true };
      if (META.has(c)) return { error: `shell metacharacter ${JSON.stringify(c)}` };
      cur += c; has = true; i++;
    }
    if (has) argv.push(cur);
    if (argv.length === 0) return { error: 'empty command' };
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(argv[0])) return { error: 'environment assignment' };
    return { argv, stdinNull: false };
  };

  /**
   * Decide how to run (file, args, options): returns { file, args, options, kind } with kind
   * 'node' | 'toolchain' | 'in-sandbox' | 'sandbox' | 'deny'.
   */
  const decide = (api, file, args, options) => {
    const opts = { ...(options || {}) };
    delete opts.shell;
    const env = opts.env || process.env;
    const argList = Array.isArray(args) ? args.map(String) : [];
    const resolved = resolveExecutable(file, env, opts.cwd);
    const deny = (why, extra) => {
      log(api, file, 'deny', { why, ...(extra || {}) });
      const stub = denyStub(file, why);
      return { file: stub.file, args: stub.args, options: { ...opts, env: guardedEnv(opts.env) }, kind: 'deny' };
    };
    if (resolved && resolved === NODE_REAL) {
      const childEnv = guardedEnv(opts.env);
      if (argList.some(a => EXPOSE_INTERNALS.test(a)) || EXPOSE_INTERNALS.test(String(childEnv.NODE_OPTIONS || ''))) return deny('node --expose-internals is not allowed');
      return { file, args: argList, options: { ...opts, env: childEnv }, kind: 'node' };
    }
    if (resolved && ESBUILD_REAL && resolved === ESBUILD_REAL) return { file, args: argList, options: opts, kind: 'toolchain' };
    if (insideSandbox()) { log(api, file, 'in-sandbox'); return { file, args: argList, options: opts, kind: 'in-sandbox' }; }
    if (mode() !== 'sandbox') return deny('no declaration (default deny)');
    const pol = policy();
    if (!BWRAP) return deny('bubblewrap unavailable');
    if (!pol) return deny('missing or invalid declaration');
    const requested = path.basename(String(file));
    const entry = pol.entries.find(e => e.double && e.name === requested) || (resolved ? pol.entries.find(e => e.real && e.real === resolved) : null);
    if (!entry) return deny(resolved ? 'undeclared executable identity' : 'unresolvable executable', { suite: pol.suite });
    const target = entry.double ? [NODE_REAL, entry.double] : [entry.real];
    log(api, file, 'sandbox', { suite: pol.suite, network: pol.network, writable: pol.writable, identity: entry.double || entry.real, double: !!entry.double, manual: pol.manual.hostDocker || pol.manual.realProfiles ? pol.manual : undefined });
    return { file: BWRAP, args: [...sandboxArgs(opts.cwd, pol), '--', ...target, ...argList], options: { ...opts, env: guardedEnv(opts.env) }, kind: 'sandbox' };
  };

  /** Shell command string -> argv decision (or a deny decision). */
  const decideShell = (api, command, options) => {
    const parsed = parseShell(command);
    if (parsed.error) {
      const first = String(command).trim().split(/\s+/)[0] || 'sh';
      log(api, first, 'deny', { why: `shell string rejected (${parsed.error})` });
      const stub = denyStub(first, `shell string rejected (${parsed.error})`);
      const opts = { ...(options || {}) }; delete opts.shell;
      return { file: stub.file, args: stub.args, options: { ...opts, env: guardedEnv(opts.env) }, kind: 'deny', stdinNull: false };
    }
    return { ...decide(api, parsed.argv[0], parsed.argv.slice(1), options), stdinNull: parsed.stdinNull };
  };

  // Direct ChildProcess#spawn (bypassing the wrappers) is refused outside the sandbox.
  const ChildProcess = childProcess.ChildProcess;
  const originalCpSpawn = ChildProcess && ChildProcess.prototype.spawn;
  let launching = 0;
  const viaOriginal = (fn, self, args) => { launching++; try { return fn.apply(self, args); } finally { launching--; } };
  if (originalCpSpawn) {
    ChildProcess.prototype.spawn = function (options) {
      if (launching === 0 && !insideSandbox()) {
        log('ChildProcess#spawn', options && options.file, 'deny', { why: 'direct ChildProcess#spawn' });
        throw Object.assign(new Error('NATIVE EXEC DENIED (tests): direct ChildProcess#spawn is not allowed'), { code: 'ENATIVEEXEC' });
      }
      return originalCpSpawn.call(this, options);
    };
  }
  // The raw process bindings would bypass every wrapper.
  const originalBinding = process.binding;
  if (typeof originalBinding === 'function') {
    process.binding = function (name) {
      if (name === 'spawn_sync' || name === 'process_wrap') {
        throw Object.assign(new Error(`NATIVE EXEC DENIED (tests): process.binding('${name}') is not allowed`), { code: 'ENATIVEEXEC' });
      }
      return originalBinding.apply(this, arguments);
    };
  }

  const splitArgs = (a, o) => (Array.isArray(a) ? { args: a, options: o } : { args: [], options: a });
  const shellLine = (file, args) => [file, ...(args || [])].join(' '); // shell:true => the shell would see this line

  const passThrough = () => insideSandbox();

  childProcess.spawn = function (file, a, o) {
    if (passThrough()) return viaOriginal(original.spawn, this, arguments);
    const { args, options } = splitArgs(a, o);
    const d = options && options.shell ? decideShell('spawn', shellLine(file, args), options) : decide('spawn', file, args, options);
    const child = viaOriginal(original.spawn, this, [d.file, d.args, d.options]);
    if (d.stdinNull && child && child.stdin) child.stdin.end();
    return child;
  };
  childProcess.spawnSync = function (file, a, o) {
    if (passThrough()) return original.spawnSync.apply(this, arguments);
    const { args, options } = splitArgs(a, o);
    const d = options && options.shell ? decideShell('spawnSync', shellLine(file, args), options) : decide('spawnSync', file, args, options);
    const opts = d.stdinNull ? { ...d.options, input: '' } : d.options;
    return original.spawnSync.call(this, d.file, d.args, opts);
  };
  childProcess.execFile = function (file, a, o, cb) {
    if (passThrough()) return viaOriginal(original.execFile, this, arguments);
    let args = a, options = o, callback = cb;
    if (typeof args === 'function') { callback = args; args = []; options = undefined; }
    else if (!Array.isArray(args)) { callback = options; options = args; args = []; }
    if (typeof options === 'function') { callback = options; options = undefined; }
    const d = options && options.shell ? decideShell('execFile', shellLine(file, args), options) : decide('execFile', file, args, options);
    const child = viaOriginal(original.execFile, this, [d.file, d.args, d.options || {}, callback]);
    if (d.stdinNull && child && child.stdin) child.stdin.end();
    return child;
  };
  childProcess.execFileSync = function (file, a, o) {
    if (passThrough()) return original.execFileSync.apply(this, arguments);
    const { args, options } = splitArgs(a, o);
    const d = options && options.shell ? decideShell('execFileSync', shellLine(file, args), options) : decide('execFileSync', file, args, options);
    const opts = d.stdinNull ? { ...d.options, input: '' } : d.options;
    return original.execFileSync.call(this, d.file, d.args, opts);
  };
  childProcess.exec = function (command, o, cb) {
    if (passThrough()) return viaOriginal(original.exec, this, arguments);
    let options = o, callback = cb;
    if (typeof options === 'function') { callback = options; options = undefined; }
    const d = decideShell('exec', command, options);
    const child = viaOriginal(original.execFile, this, [d.file, d.args, d.options || {}, callback]);
    if (d.stdinNull && child && child.stdin) child.stdin.end();
    return child;
  };
  childProcess.execSync = function (command, o) {
    if (passThrough()) return original.execSync.apply(this, arguments);
    const d = decideShell('execSync', command, o);
    const opts = d.stdinNull ? { ...d.options, input: '' } : d.options;
    return original.execFileSync.call(this, d.file, d.args, opts);
  };
  childProcess.fork = function (modulePath, a, o) {
    if (passThrough()) return viaOriginal(original.fork, this, arguments);
    const { args, options } = splitArgs(a, o);
    const opts = { ...(options || {}) };
    const exe = opts.execPath || process.execPath;
    const execArgv = Array.isArray(opts.execArgv) ? opts.execArgv : process.execArgv;
    let why = null;
    if (resolveExecutable(exe, opts.env, opts.cwd) !== NODE_REAL) why = 'fork execPath is not this Node binary';
    const env = guardedEnv(opts.env);
    if (!why && (execArgv.some(x => EXPOSE_INTERNALS.test(String(x))) || EXPOSE_INTERNALS.test(String(env.NODE_OPTIONS || '')))) why = 'node --expose-internals is not allowed';
    if (why) {
      log('fork', exe, 'deny', { why });
      const stub = denyStub(exe, why);
      return viaOriginal(original.spawn, this, [stub.file, stub.args, { stdio: 'pipe', env }]);
    }
    return viaOriginal(original.fork, this, [modulePath, args, { ...opts, env }]);
  };
  childProcess.exec[util.promisify.custom] = (command, options) => new Promise((resolve, reject) => {
    childProcess.exec(command, options, (err, stdout, stderr) => (err ? reject(Object.assign(err, { stdout, stderr })) : resolve({ stdout, stderr })));
  });
  childProcess.execFile[util.promisify.custom] = (file, args, options) => new Promise((resolve, reject) => {
    childProcess.execFile(file, args, options, (err, stdout, stderr) => (err ? reject(Object.assign(err, { stdout, stderr })) : resolve({ stdout, stderr })));
  });

  // WS6-N2: refuse direct connections to the host Docker socket (net.connect, http socketPath, ...).
  const DOCKER_TARGETS = new Set(DOCKER_SOCKETS.concat(DOCKER_SOCKETS.map(s => real(s)).filter(Boolean)));
  const socketPathOf = (args) => {
    let first = args[0];
    if (Array.isArray(first)) first = first[0]; // internal normalized [options, cb]
    if (typeof first === 'string' && !/^\d+$/.test(first)) return first;
    if (first && typeof first === 'object' && typeof first.path === 'string') return first.path;
    return null;
  };
  const originalConnect = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function (...args) {
    const p = socketPathOf(args);
    if (p && !insideSandbox()) {
      const abs = path.resolve(p);
      if (DOCKER_TARGETS.has(abs) || DOCKER_TARGETS.has(canonical(abs) || '')) {
        log('net.connect', p, 'deny', { why: 'host docker socket' });
        const err = Object.assign(new Error('DOCKER SOCKET DENIED (tests): connections to the host Docker daemon are not allowed'), { code: 'EDOCKERSOCKET' });
        process.nextTick(() => this.destroy(err));
        return this;
      }
    }
    return originalConnect.apply(this, args);
  };

  globalThis.__OFFICE_NATIVE_EXEC_GUARD__ = {
    bwrapPath: BWRAP, mode, policy, parseShell, resolveExecutable, manual: MANUAL, profilePaths: PROFILE_PATHS, forbidden: Array.from(FORBIDDEN),
    suiteRoot, pinSuiteEnvironment, capturedSuiteEnv
  };
}

module.exports = globalThis.__OFFICE_NATIVE_EXEC_GUARD__;
