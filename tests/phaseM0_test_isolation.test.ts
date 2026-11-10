import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
/**
 * M0 WS-6 regression suite: deterministic fixtures and test-data isolation.
 *
 * Proves that automated tests never read from, copy, mutate or depend on the live data/ directory:
 *  1. Fixtures are generated only from code defaults, are byte-deterministic and checksum-verified.
 *  2. Every isolated directory is fresh, temporary, fixture-seeded and never the live directory.
 *  3. The live-data guard blocks content reads and all mutations (sync, callback, promise, streams),
 *     in this process and in child processes, while metadata calls stay allowed.
 *  4. Static checks reject live-data path construction and fallbacks anywhere under tests/.
 *  6. Review fixes: symlink-safe guard (WS6-R1, exercised only against a temporary dummy data/ dir)
 *     and strict fixture-manifest validation before any file access (WS6-R2).
 *  5. The runner gives every suite its own directory, runs every suite, reports guard violations,
 *     and verifies (metadata only) that live data/ is unchanged, excluding entries that another
 *     process (e.g. a running dev server) is observed writing while no test runs.
 *
 * Live-data probes use NON-EXISTENT file names, so no live file content can be read even if a
 * guard check were to fail. Credential and connection files are never opened.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import net from 'net';
import os from 'os';
import path from 'path';
import {
  LIVE_DATA_DIR, FIXTURE_DIR, FIXTURE_VERSION, verifyFixtures, createIsolatedDataDir, assertIsolatedDataDir, isLiveDataPath,
  snapshotLiveData, diffLiveData, detectConcurrentLiveWriters
} from './helpers/testDataIsolation';
import { checkFixtures, writeFixtures, buildFixtureFiles, buildManifest } from './fixtures/data/generate';
import {
  snapshotProtectedAreas, diffProtectedAreas, detectConcurrentProtectedWriters, REPO_DOCS_DIR, REPO_WORKSPACE_DIR, ProtectedArea
} from './helpers/testDataIsolation';
import { PersistenceConfig } from '../src/core/PersistenceConfig';
import { DesignIntelligenceService } from '../src/design/DesignIntelligenceService';
import { FileSystemTool } from '../src/tools/FileSystemTool';

const buildManifestForTest = () => buildManifest(buildFixtureFiles());

const REPO = path.resolve(__dirname, '..');
const GUARD = path.join(REPO, 'tests', 'helpers', 'liveDataGuard.cjs');
const probe = (tag: string) => path.join(LIVE_DATA_DIR, `__ws6_guard_probe_${process.pid}_${tag}.json`);

function runRunner(suites: string[], extraEnv: Record<string, string> = {}) {
  // tsx CLI launched directly with node (no npm/npx shell), so the native-exec guard sees only node.
  return spawnSync(process.execPath, [path.join(REPO, 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'tests/run-all-tests.ts', ...suites], {
    cwd: REPO,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, ...extraEnv },
    timeout: 300000
  });
}

const liveBefore = snapshotLiveData(); // metadata only
const protectedBefore = snapshotProtectedAreas(); // data/, docs/, workspace/ (metadata only)

test('M0 WS-6: deterministic fixtures and live-data isolation', async (t) => {
  await t.test('1. Fixtures come only from code defaults, are deterministic and checksum-verified', () => {
    assert.deepEqual(checkFixtures(), [], 'committed fixtures must equal freshly generated code defaults');
    const a = fs.mkdtempSync(path.join(os.tmpdir(), 'ws6-gen-a-'));
    const b = fs.mkdtempSync(path.join(os.tmpdir(), 'ws6-gen-b-'));
    try {
      writeFixtures(a); writeFixtures(b);
      for (const name of fs.readdirSync(a)) {
        assert.equal(fs.readFileSync(path.join(a, name), 'utf8'), fs.readFileSync(path.join(b, name), 'utf8'), `${name} must be byte-identical across runs`);
        assert.equal(fs.readFileSync(path.join(a, name), 'utf8'), fs.readFileSync(path.join(FIXTURE_DIR, name), 'utf8'), `${name} must match the committed fixture`);
      }
    } finally {
      fs.rmSync(a, { recursive: true, force: true }); fs.rmSync(b, { recursive: true, force: true });
    }
    const manifest = verifyFixtures().manifest;
    assert.equal(manifest.fixtureVersion, FIXTURE_VERSION);
    assert.deepEqual(Object.keys(manifest.files).sort(), Object.keys(buildFixtureFiles()).sort());
    const org = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, 'company_org.json'), 'utf8'));
    assert.equal(org.updatedAt, '2026-01-01T00:00:00.000Z', 'fixture timestamps are fixed');
    assert.equal(org.agents.filter((x: any) => x.department === 'HR & Recruitment').length, 0, 'default HR department is unstaffed (no runner workaround needed)');
  });

  await t.test('2. Tampered or missing fixtures fail closed (no fallback to live data)', () => {
    const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'ws6-tamper-'));
    try {
      for (const name of fs.readdirSync(FIXTURE_DIR)) fs.copyFileSync(path.join(FIXTURE_DIR, name), path.join(copy, name));
      fs.appendFileSync(path.join(copy, 'company_org.json'), ' ');
      assert.throws(() => verifyFixtures(copy), /checksum verification/);
      fs.rmSync(path.join(copy, 'MANIFEST.json'));
      assert.throws(() => verifyFixtures(copy), /Refusing to fall back to live data/);
    } finally {
      fs.rmSync(copy, { recursive: true, force: true });
    }
  });

  await t.test('3. Isolated directories are fresh, temporary, fixture-seeded and never live', () => {
    const d1 = createIsolatedDataDir('ws6-a');
    const d2 = createIsolatedDataDir('ws6-b');
    assert.notEqual(d1, d2, 'each request gets its own directory');
    for (const d of [d1, d2]) {
      assert.ok(fs.realpathSync(d).startsWith(fs.realpathSync(os.tmpdir()) + path.sep), 'inside the OS temp dir');
      assert.equal(isLiveDataPath(d), false);
      const manifest = verifyFixtures().manifest;
      assert.deepEqual(fs.readdirSync(d).sort(), Object.keys(manifest.files).sort(), 'seeded with exactly the fixture files');
      for (const [name, meta] of Object.entries(manifest.files)) {
        const digest = crypto.createHash('sha256').update(fs.readFileSync(path.join(d, name))).digest('hex');
        assert.equal(digest, meta.sha256);
      }
    }
    assert.throws(() => assertIsolatedDataDir(LIVE_DATA_DIR), /live data directory/);
    assert.throws(() => assertIsolatedDataDir(path.join(REPO, 'tests')), /not inside the (OS temporary directory|current suite root)/);
    assert.throws(() => assertIsolatedDataDir(''), /No isolated test data directory/);
  });

  await t.test('4. This suite runs with the bootstrap: guard active, isolated AGENT_DATA_DIR, guard inherited by children', () => {
    assert.ok((globalThis as any).__OFFICE_LIVE_DATA_GUARD__, 'guard installed in-process');
    assert.equal(isLiveDataPath(String(process.env.AGENT_DATA_DIR)), false);
    assert.doesNotThrow(() => assertIsolatedDataDir(process.env.AGENT_DATA_DIR));
    assert.ok(String(process.env.NODE_OPTIONS).includes(GUARD), 'NODE_OPTIONS preloads the guard for child processes');
  });

  await t.test('5. Guard blocks content reads and every mutation of live data (sync, callback, promises, streams)', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ws6-guard-'));
    const blocked = (fn: () => unknown, label: string) => assert.throws(fn, (e: any) => e && e.code === 'ELIVEDATA', label);
    // Deliberate probes log to a test-local file so they are not counted as real violations of the run.
    const probeLog = path.join(tmp, 'probe-violations.jsonl');
    const runLog = process.env.LIVE_DATA_GUARD_LOG;
    process.env.LIVE_DATA_GUARD_LOG = probeLog;
    try {
      fs.writeFileSync(path.join(tmp, 'src.json'), '{}');
      blocked(() => fs.writeFileSync(probe('w'), 'x'), 'writeFileSync');
      blocked(() => fs.appendFileSync(probe('a'), 'x'), 'appendFileSync');
      blocked(() => fs.readFileSync(probe('r')), 'readFileSync (content read)');
      blocked(() => fs.openSync(probe('o'), 'r'), 'openSync');
      blocked(() => fs.copyFileSync(path.join(tmp, 'src.json'), probe('c')), 'copyFileSync into live');
      blocked(() => fs.copyFileSync(probe('c2'), path.join(tmp, 'out.json')), 'copyFileSync out of live (copying live data)');
      blocked(() => fs.renameSync(path.join(tmp, 'src.json'), probe('mv')), 'renameSync into live');
      blocked(() => fs.mkdirSync(probe('dir')), 'mkdirSync');
      blocked(() => fs.rmSync(probe('rm'), { force: true }), 'rmSync');
      blocked(() => fs.unlinkSync(probe('u')), 'unlinkSync');
      blocked(() => fs.createWriteStream(probe('s')), 'createWriteStream');
      blocked(() => fs.createReadStream(probe('rs')), 'createReadStream');
      await assert.rejects(fs.promises.writeFile(probe('pw'), 'x'), (e: any) => e.code === 'ELIVEDATA');
      await assert.rejects(fs.promises.readFile(probe('pr')), (e: any) => e.code === 'ELIVEDATA');
      await new Promise<void>((resolve) => fs.writeFile(probe('cb'), 'x', (err: any) => { assert.equal(err?.code, 'ELIVEDATA'); resolve(); }));
      for (const tag of ['w', 'a', 'c', 'mv', 'dir', 's', 'pw', 'cb']) assert.equal(fs.existsSync(probe(tag)), false, `no live file created (${tag})`);
      assert.ok(fs.existsSync(path.join(tmp, 'src.json')), 'blocked rename left the source in place');
      // Metadata stays available for integrity checks.
      assert.doesNotThrow(() => fs.statSync(LIVE_DATA_DIR));
      assert.doesNotThrow(() => fs.readdirSync(LIVE_DATA_DIR));
      const logged = fs.readFileSync(probeLog, 'utf8').trim().split('\n').map(l => JSON.parse(l));
      assert.equal(logged.length, 15, 'every blocked probe is logged');
      assert.ok(logged.every(e => String(e.target).includes('__ws6_guard_probe_')), 'log names the probe paths only');
    } finally {
      if (runLog === undefined) delete process.env.LIVE_DATA_GUARD_LOG; else process.env.LIVE_DATA_GUARD_LOG = runLog;
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  await t.test('6. Child processes inherit the guard and cannot write live data', () => {
    const target = probe('child');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ws6-child-'));
    const childLog = path.join(tmp, 'child-violations.jsonl'); // test-local: not a real violation of the run
    try {
      const res = spawnSync(process.execPath, ['-e', `require('fs').writeFileSync(${JSON.stringify(target)}, 'x')`], {
        encoding: 'utf8', env: { ...process.env, LIVE_DATA_GUARD_LOG: childLog }
      });
      assert.notEqual(res.status, 0, 'child write must fail');
      assert.match(res.stderr, /LIVE DATA GUARD/);
      assert.equal(fs.existsSync(target), false);
      assert.equal(fs.readFileSync(childLog, 'utf8').trim().split('\n').length, 1, 'child violation logged by the inherited guard');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  await t.test('7. Static check: no test code constructs live data paths or falls back to live data', () => {
    const allowlist = new Set([
      'tests/helpers/testDataIsolation.ts',   // defines LIVE_DATA_DIR in order to refuse it
      'tests/helpers/liveDataGuard.cjs',      // defines the guarded directory
      'tests/fixtures/data/generate.ts',      // fixture paths (tests/fixtures/data/...)
      'tests/visual/lib/fixtureData.mjs',     // fixture paths (tests/fixtures/data/...)
      'tests/phaseM0_test_isolation.test.ts'  // contains the patterns below
    ]);
    const forbidden: Array<[RegExp, string]> = [
      [/process\.cwd\(\)\s*,\s*['"`]data['"`]/, 'cwd() + "data" path'],
      [/\bREPO\s*,\s*['"`]data['"`]/, 'REPO + "data" path'],
      [/\|\|\s*['"`]\.?\/?data\/?['"`]/, 'fallback to the live "data" directory'],
      [/fs\.\w+(Sync)?\(\s*['"`]\.?\/?data\//, 'fs call on a relative data/ path'],
      [/path\.(join|resolve)\([^)]*['"`]data['"`]\s*[,)]/, 'path segment "data"'],
      [/\brepoDataDir\b/, 'copy-from-live-data variable']
    ];
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        const rel = path.relative(REPO, full).split(path.sep).join('/');
        if (entry.isDirectory()) {
          if (entry.name === 'node_modules' || rel === `tests/fixtures/data/${FIXTURE_VERSION}`) continue;
          walk(full);
        } else if (/\.(ts|mjs|cjs|js)$/.test(entry.name) && !allowlist.has(rel)) {
          fs.readFileSync(full, 'utf8').split('\n').forEach((line, i) => {
            for (const [re, why] of forbidden) if (re.test(line)) offenders.push(`${rel}:${i + 1} (${why}): ${line.trim().slice(0, 120)}`);
          });
        }
      }
    };
    walk(path.join(REPO, 'tests'));
    assert.deepEqual(offenders, [], `live-data references found:\n${offenders.join('\n')}`);
  });

  await t.test('8. Static check: every suite imports the bootstrap first, and the runner never copies live data', () => {
    const suites = fs.readdirSync(path.join(REPO, 'tests')).filter(f => f.endsWith('.test.ts'));
    assert.ok(suites.length >= 40);
    const missing = suites.filter(f => !fs.readFileSync(path.join(REPO, 'tests', f), 'utf8').startsWith("import './helpers/testEnvironment';"));
    assert.deepEqual(missing, [], 'suites without the bootstrap as first import');
    const runner = fs.readFileSync(path.join(REPO, 'tests', 'run-all-tests.ts'), 'utf8');
    const listed = [...runner.matchAll(/'(tests\/[^']+\.test\.ts)'/g)].map(m => m[1].replace('tests/', ''));
    assert.deepEqual(suites.filter(s => !listed.includes(s)), [], 'every suite file is listed in the runner');
    assert.ok(!/copyFileSync\([^)]*LIVE_DATA_DIR/.test(runner) && !/readFileSync\([^)]*LIVE_DATA_DIR/.test(runner), 'runner never reads or copies live data');
    assert.ok(!/HR & Recruitment/.test(runner), 'HR-filter workaround removed');
    assert.ok(!/\bbreak;/.test(runner), 'runner does not stop at the first failure');
  });

  await t.test('9. Runner: fresh directory per suite, every suite runs, violations and failures fail the run', () => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ws6-runner-'));
    const report = path.join(work, 'report.jsonl');
    const record = `const fs = require('fs'); const path = require('path');
fs.appendFileSync(process.env.WS6_SELFTEST_REPORT, JSON.stringify({ suite: path.basename(__filename), dir: process.env.AGENT_DATA_DIR, files: fs.readdirSync(process.env.AGENT_DATA_DIR).sort(), guard: String(process.env.NODE_OPTIONS).includes('liveDataGuard.cjs'), nodeEnv: process.env.NODE_ENV }) + '\\n');`;
    const failing = path.join(work, 'a_failing.test.ts');
    const passing = path.join(work, 'b_passing.test.ts');
    const violating = path.join(work, 'c_violating.test.ts');
    fs.writeFileSync(failing, `${record}\nprocess.exit(1);\n`);
    fs.writeFileSync(passing, `${record}\n`);
    fs.writeFileSync(violating, `${record}\ntry { fs.writeFileSync(${JSON.stringify(probe('runner'))}, 'x'); } catch {}\n`);
    try {
      const res = runRunner([failing, passing, violating], { WS6_SELFTEST_REPORT: report });
      const out = `${res.stdout}${res.stderr}`;
      assert.equal(res.status, 1, 'run fails when a suite fails or the guard is violated');
      const rows = fs.readFileSync(report, 'utf8').trim().split('\n').map(l => JSON.parse(l));
      assert.deepEqual(rows.map(r => r.suite), ['a_failing.test.ts', 'b_passing.test.ts', 'c_violating.test.ts'], 'later suites still run after a failure');
      assert.equal(new Set(rows.map(r => r.dir)).size, 3, 'each suite gets its own data directory');
      for (const r of rows) {
        assert.equal(isLiveDataPath(r.dir), false);
        assert.deepEqual(r.files, ['company_org.json'], 'seeded from fixtures only');
        assert.equal(r.guard, true, 'guard preloaded');
        assert.equal(r.nodeEnv, 'test');
        assert.equal(fs.existsSync(r.dir), false, 'directory removed after the suite');
      }
      assert.match(out, /Suites: 2\/3 passed/);
      assert.match(out, /Live-data guard violations: 1/);
      assert.match(out, /Live data\/ integrity \(metadata only\): UNCHANGED/);
      assert.equal(fs.existsSync(probe('runner')), false);
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
  });

  await t.test('10. Real suites that previously referenced live data run isolated and leave data/ unchanged', () => {
    const concurrent = detectConcurrentLiveWriters(); // files another process (e.g. a dev server) writes anyway
    const before = snapshotLiveData();
    const res = runRunner(['tests/phaseA_org.test.ts', 'tests/phaseB_hr.test.ts', 'tests/phaseC_intake.test.ts']);
    const out = `${res.stdout}${res.stderr}`;
    assert.equal(res.status, 0, `isolated run must pass:\n${out.slice(-3000)}`);
    assert.match(out, /Suites: 3\/3 passed/);
    assert.match(out, /Live data\/ integrity \(metadata only\): UNCHANGED/);
    assert.match(out, /Live-data guard violations: 0/);
    const changed = diffLiveData(before, snapshotLiveData()).filter(n => !concurrent.includes(n));
    assert.deepEqual(changed, [], `live data/ metadata unchanged (independent check; concurrently written and excluded: ${concurrent.join(', ') || 'none'})`);
  });

  // ===========================================================================================
  // Review finding WS6-R1: symlink-safe guard. Exercised ONLY against a temporary, repository-shaped
  // fixture with a dummy data/ sentinel (registered via LIVE_DATA_GUARD_EXTRA_ROOTS in a child process);
  // the real data/ directory is never targeted.
  // ===========================================================================================
  await t.test('12. WS6-R1: guard blocks symlink-based access to a protected data dir (sync, callback, promises)', () => {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ws6-symlink-')));
    const fakeData = path.join(root, 'repo', 'data');
    const outside = path.join(root, 'outside');
    const SENTINEL = 'WS6-R1-DUMMY-SENTINEL-NOT-SECRET';
    try {
      fs.mkdirSync(fakeData, { recursive: true });
      fs.mkdirSync(outside, { recursive: true });
      fs.writeFileSync(path.join(fakeData, 'sentinel.json'), JSON.stringify({ sentinel: SENTINEL }));
      fs.writeFileSync(path.join(outside, 'src-a.json'), '{}');
      fs.writeFileSync(path.join(outside, 'src-b.json'), '{}');
      fs.symlinkSync(fakeData, path.join(outside, 'dir-link'));                                 // external dir symlink -> data
      fs.symlinkSync(path.join(fakeData, 'sentinel.json'), path.join(outside, 'file-link'));    // external file symlink -> data file
      fs.symlinkSync(path.join(outside, 'dir-link'), path.join(outside, 'chain'));              // chained link
      fs.symlinkSync(path.join(fakeData, 'not-yet.json'), path.join(outside, 'dangling'));      // dangling link into data
      fs.symlinkSync(path.join(outside, 'loopB'), path.join(outside, 'loopA'));                  // ambiguous: loop
      fs.symlinkSync(path.join(outside, 'loopA'), path.join(outside, 'loopB'));
      const before = fs.readdirSync(fakeData).sort();

      const script = path.join(root, 'cases.cjs');
      fs.writeFileSync(script, `
        const fs = require('fs'); const path = require('path');
        const D = ${JSON.stringify(fakeData)}, O = ${JSON.stringify(outside)};
        const res = {};
        const sync = (name, fn) => { try { fn(); res[name] = 'allowed'; } catch (e) { res[name] = e.code === 'ELIVEDATA' ? 'blocked' : 'error:' + e.code; } };
        const cb = (name, fn) => new Promise(r => fn((e) => { res[name] = !e ? 'allowed' : (e.code === 'ELIVEDATA' ? 'blocked' : 'error:' + e.code); r(); }));
        const pr = (name, p) => p.then(() => { res[name] = 'allowed'; }, (e) => { res[name] = e.code === 'ELIVEDATA' ? 'blocked' : 'error:' + e.code; });
        (async () => {
          sync('symlink -> data dir', () => fs.symlinkSync(D, path.join(O, 'new-link-dir')));
          sync('symlink -> data file', () => fs.symlinkSync(path.join(D, 'sentinel.json'), path.join(O, 'new-link-file')));
          sync('symlink relative -> data', () => fs.symlinkSync('../repo/data', path.join(O, 'rel-link')));
          sync('read via file symlink', () => fs.readFileSync(path.join(O, 'file-link')));
          sync('read via dir symlink', () => fs.readFileSync(path.join(O, 'dir-link', 'sentinel.json')));
          sync('read via chained symlink', () => fs.readFileSync(path.join(O, 'chain', 'sentinel.json')));
          sync('read stream via dir symlink', () => fs.createReadStream(path.join(O, 'dir-link', 'sentinel.json')));
          sync('write new file via symlinked parent', () => fs.writeFileSync(path.join(O, 'dir-link', 'new.json'), 'x'));
          sync('write via chained parent', () => fs.writeFileSync(path.join(O, 'chain', 'chain.json'), 'x'));
          sync('write through dangling symlink', () => fs.writeFileSync(path.join(O, 'dangling'), 'x'));
          sync('mkdir via symlinked parent', () => fs.mkdirSync(path.join(O, 'dir-link', 'newdir')));
          sync('mkdir recursive via symlinked parent', () => fs.mkdirSync(path.join(O, 'dir-link', 'a', 'b'), { recursive: true }));
          sync('mkdtemp via symlinked parent', () => fs.mkdtempSync(path.join(O, 'dir-link', 'tmp-')));
          sync('copy into symlinked parent', () => fs.copyFileSync(path.join(O, 'src-a.json'), path.join(O, 'dir-link', 'copied.json')));
          sync('rename into symlinked parent', () => fs.renameSync(path.join(O, 'src-b.json'), path.join(O, 'dir-link', 'moved.json')));
          sync('write stream via symlinked parent', () => fs.createWriteStream(path.join(O, 'dir-link', 'stream.json')));
          sync('ambiguous (symlink loop) fails closed', () => fs.writeFileSync(path.join(O, 'loopA', 'x.json'), 'x'));
          await cb('cb symlink -> data', (done) => fs.symlink(D, path.join(O, 'cb-link'), done));
          await cb('cb write via symlinked parent', (done) => fs.writeFile(path.join(O, 'dir-link', 'cb.json'), 'x', done));
          await cb('cb read via file symlink', (done) => fs.readFile(path.join(O, 'file-link'), done));
          await cb('cb mkdir via symlinked parent', (done) => fs.mkdir(path.join(O, 'dir-link', 'cbdir'), done));
          await pr('promise symlink -> data file', fs.promises.symlink(path.join(D, 'sentinel.json'), path.join(O, 'p-link')));
          await pr('promise write via symlinked parent', fs.promises.writeFile(path.join(O, 'dir-link', 'p.json'), 'x'));
          await pr('promise read via file symlink', fs.promises.readFile(path.join(O, 'file-link')));
          await pr('promise mkdir via symlinked parent', fs.promises.mkdir(path.join(O, 'dir-link', 'pdir')));
          await pr('promise mkdtemp via symlinked parent', fs.promises.mkdtemp(path.join(O, 'dir-link', 'ptmp-')));
          // Controls: legitimate operations outside the protected dir keep working.
          sync('control: write outside', () => fs.writeFileSync(path.join(O, 'ok.json'), '{}'));
          sync('control: mkdir outside', () => fs.mkdirSync(path.join(O, 'okdir')));
          sync('control: symlink outside -> outside', () => fs.symlinkSync(path.join(O, 'ok.json'), path.join(O, 'ok-link')));
          sync('control: read through outside symlink', () => fs.readFileSync(path.join(O, 'ok-link')));
          sync('control: metadata listing via dir symlink', () => fs.readdirSync(path.join(O, 'dir-link')));
          process.stdout.write(JSON.stringify(res));
        })();
      `);
      const guardLog = path.join(root, 'guard.jsonl');
      const res = spawnSync(process.execPath, [script], {
        encoding: 'utf8',
        env: { ...process.env, LIVE_DATA_GUARD_EXTRA_ROOTS: fakeData, LIVE_DATA_GUARD_LOG: guardLog }
      });
      assert.equal(res.status, 0, res.stderr);
      assert.ok(!res.stdout.includes(SENTINEL) && !res.stderr.includes(SENTINEL), 'sentinel content never reached the child output');
      const results: Record<string, string> = JSON.parse(res.stdout);
      const controls = Object.keys(results).filter(k => k.startsWith('control:'));
      const attacks = Object.keys(results).filter(k => !k.startsWith('control:'));
      assert.equal(attacks.length, 26);
      for (const k of attacks) assert.equal(results[k], 'blocked', `expected blocked: ${k} (got ${results[k]})`);
      for (const k of controls) assert.equal(results[k], 'allowed', `expected allowed: ${k} (got ${results[k]})`);
      assert.deepEqual(fs.readdirSync(fakeData).sort(), before, 'nothing created inside the protected dir');
      assert.equal(JSON.parse(fs.readFileSync(path.join(fakeData, 'sentinel.json'), 'utf8')).sentinel, SENTINEL, 'sentinel unchanged');
      for (const l of ['new-link-dir', 'new-link-file', 'rel-link', 'cb-link', 'p-link']) assert.equal(fs.existsSync(path.join(outside, l)), false, `no link ${l}`);
      assert.ok(fs.existsSync(path.join(outside, 'src-b.json')), 'blocked rename left the source in place');
      assert.equal(fs.readFileSync(guardLog, 'utf8').trim().split('\n').length, attacks.length, 'every blocked operation logged');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  // ===========================================================================================
  // Review finding WS6-R2: fixture manifest path validation. Harmless sentinel files in temporary
  // directories only; credential / provider-connection files are never referenced.
  // ===========================================================================================
  const SENTINEL_TEXT = 'WS6-R2-OUTSIDE-SENTINEL';
  function fixtureCopy(): { root: string; fx: string; outside: string } {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ws6-manifest-')));
    const fx = path.join(root, 'fx');
    fs.mkdirSync(fx);
    for (const name of fs.readdirSync(FIXTURE_DIR)) fs.copyFileSync(path.join(FIXTURE_DIR, name), path.join(fx, name));
    const outside = path.join(root, 'outside-sentinel.json');
    fs.writeFileSync(outside, JSON.stringify({ sentinel: SENTINEL_TEXT }));
    return { root, fx, outside };
  }
  const readManifest = (fx: string) => JSON.parse(fs.readFileSync(path.join(fx, 'MANIFEST.json'), 'utf8'));
  const writeManifest = (fx: string, m: unknown) => fs.writeFileSync(path.join(fx, 'MANIFEST.json'), JSON.stringify(m, null, 2));
  /** Runs fn while recording every path passed to file-access fs calls. */
  function touchedPaths(fn: () => void): string[] {
    const names = ['readFileSync', 'openSync', 'copyFileSync', 'lstatSync', 'statSync', 'realpathSync', 'createReadStream', 'existsSync'] as const;
    const seen: string[] = [];
    const saved: Record<string, any> = {};
    for (const n of names) {
      saved[n] = (fs as any)[n];
      (fs as any)[n] = function (this: unknown, ...args: any[]) {
        if (typeof args[0] === 'string') seen.push(path.resolve(args[0]));
        if (n === 'copyFileSync' && typeof args[1] === 'string') seen.push(path.resolve(args[1]));
        return saved[n].apply(this, args);
      };
    }
    try { fn(); } catch { /* the caller asserts on the thrown error separately */ } finally {
      for (const n of names) (fs as any)[n] = saved[n];
    }
    return seen;
  }

  await t.test('13. WS6-R2: illegal, unexpected or tampered manifest entries are rejected before any outside file is read', () => {
    const cases: Array<{ name: string; mutate: (c: ReturnType<typeof fixtureCopy>) => void; error: RegExp }> = [
      { name: '../ traversal entry', error: /illegal fixture name/, mutate: (c) => {
        const m = readManifest(c.fx); m.files['../outside-sentinel.json'] = { sha256: 'a'.repeat(64), bytes: 1 }; writeManifest(c.fx, m); } },
      { name: 'absolute path entry', error: /illegal fixture name/, mutate: (c) => {
        const m = readManifest(c.fx); m.files[c.outside] = { sha256: 'a'.repeat(64), bytes: 1 }; writeManifest(c.fx, m); } },
      { name: 'nested path entry', error: /illegal fixture name/, mutate: (c) => {
        const m = readManifest(c.fx); m.files['sub/company_org.json'] = { sha256: 'a'.repeat(64), bytes: 1 }; writeManifest(c.fx, m); } },
      { name: 'unexpected filename', error: /unexpected file/, mutate: (c) => {
        fs.copyFileSync(c.outside, path.join(c.fx, 'extra.json'));
        const m = readManifest(c.fx); const content = fs.readFileSync(c.outside);
        m.files['extra.json'] = { sha256: crypto.createHash('sha256').update(content).digest('hex'), bytes: content.length }; writeManifest(c.fx, m); } },
      { name: 'modified fixture + self-consistent manifest', error: /does not match the fixture generated from code defaults/, mutate: (c) => {
        const p = path.join(c.fx, 'company_org.json'); const tampered = fs.readFileSync(p, 'utf8').replace('"Security Operations"', '"Tampered Ops"');
        fs.writeFileSync(p, tampered);
        const m = readManifest(c.fx); m.files['company_org.json'] = { sha256: crypto.createHash('sha256').update(tampered).digest('hex'), bytes: Buffer.byteLength(tampered) }; writeManifest(c.fx, m); } },
      { name: 'malformed: files is an array', error: /"files" must be an object/, mutate: (c) => { const m = readManifest(c.fx); m.files = []; writeManifest(c.fx, m); } },
      { name: 'malformed: bad sha256', error: /Malformed fixture manifest entry/, mutate: (c) => { const m = readManifest(c.fx); m.files['company_org.json'].sha256 = 'XYZ'; writeManifest(c.fx, m); } },
      { name: 'malformed: negative bytes', error: /Malformed fixture manifest entry/, mutate: (c) => { const m = readManifest(c.fx); m.files['company_org.json'].bytes = -1; writeManifest(c.fx, m); } },
      { name: 'malformed: extra key', error: /Malformed fixture manifest entry/, mutate: (c) => { const m = readManifest(c.fx); m.files['company_org.json'].path = '../x'; writeManifest(c.fx, m); } },
      { name: 'malformed: invalid JSON', error: /not valid JSON/, mutate: (c) => { fs.writeFileSync(path.join(c.fx, 'MANIFEST.json'), '{ not json'); } },
      { name: 'wrong fixture version', error: /version mismatch/, mutate: (c) => { const m = readManifest(c.fx); m.fixtureVersion = 'v0'; writeManifest(c.fx, m); } },
      { name: 'manifest is a symlink', error: /manifest MANIFEST.json is a symlink/, mutate: (c) => {
        fs.renameSync(path.join(c.fx, 'MANIFEST.json'), path.join(c.root, 'real-manifest.json')); fs.symlinkSync(path.join(c.root, 'real-manifest.json'), path.join(c.fx, 'MANIFEST.json')); } }
    ];
    for (const kase of cases) {
      const c = fixtureCopy();
      try {
        kase.mutate(c);
        assert.throws(() => verifyFixtures(c.fx), kase.error, kase.name);
        const seen = touchedPaths(() => verifyFixtures(c.fx));
        assert.ok(!seen.includes(c.outside), `${kase.name}: outside sentinel must not be touched (validation before access)`);
        assert.ok(!seen.includes(path.join(c.fx, 'company_org.json')), `${kase.name}: no fixture file is touched once the manifest is rejected`);
        assert.ok(!seen.includes(path.join(c.fx, 'extra.json')), `${kase.name}: unexpected file never read`);
      } finally {
        fs.rmSync(c.root, { recursive: true, force: true });
      }
    }
  });

  await t.test('14. WS6-R2: a fixture symlink escaping the fixture directory is rejected without reading its target', () => {
    const c = fixtureCopy();
    try {
      // Byte-identical target outside the fixture dir: only containment / symlink checks can catch it.
      const escapee = path.join(c.root, 'escaped-company_org.json');
      fs.copyFileSync(path.join(c.fx, 'company_org.json'), escapee);
      fs.rmSync(path.join(c.fx, 'company_org.json'));
      fs.symlinkSync(escapee, path.join(c.fx, 'company_org.json'));
      assert.throws(() => verifyFixtures(c.fx), /is a symlink/);
      const seen = touchedPaths(() => verifyFixtures(c.fx));
      assert.ok(!seen.includes(escapee), 'symlink target outside the fixture dir is never read');
      // createIsolatedDataDir uses the same verification: the committed fixtures are untouched and still pass.
      assert.doesNotThrow(() => verifyFixtures());
    } finally {
      fs.rmSync(c.root, { recursive: true, force: true });
    }
  });

  await t.test('15. WS6-R2: the visual QA fixture loader applies the same validation', () => {
    const loader = path.join(REPO, 'tests', 'visual', 'lib', 'fixtureData.mjs');
    const expected = buildManifestForTest();
    const scenarios: Array<{ name: string; mutate: (c: ReturnType<typeof fixtureCopy>) => void; error: string | null }> = [
      { name: 'valid committed copy', error: null, mutate: () => {} },
      { name: '../ traversal entry', error: 'illegal fixture name', mutate: (c) => {
        const m = readManifest(c.fx); m.files['../outside-sentinel.json'] = { sha256: 'a'.repeat(64), bytes: 1 }; writeManifest(c.fx, m); } },
      { name: 'absolute path entry', error: 'illegal fixture name', mutate: (c) => {
        const m = readManifest(c.fx); m.files[c.outside] = { sha256: 'a'.repeat(64), bytes: 1 }; writeManifest(c.fx, m); } },
      { name: 'unexpected filename', error: 'unexpected file', mutate: (c) => {
        fs.copyFileSync(c.outside, path.join(c.fx, 'extra.json'));
        const m = readManifest(c.fx); m.files['extra.json'] = { sha256: 'b'.repeat(64), bytes: 1 }; writeManifest(c.fx, m); } },
      { name: 'modified fixture + self-consistent manifest', error: 'does not match the fixture generated from code defaults', mutate: (c) => {
        const p = path.join(c.fx, 'company_org.json'); const tampered = fs.readFileSync(p, 'utf8').replace('"Security Operations"', '"Tampered Ops"');
        fs.writeFileSync(p, tampered);
        const m = readManifest(c.fx); m.files['company_org.json'] = { sha256: crypto.createHash('sha256').update(tampered).digest('hex'), bytes: Buffer.byteLength(tampered) }; writeManifest(c.fx, m); } },
      { name: 'fixture symlink escape', error: 'is a symlink', mutate: (c) => {
        const escapee = path.join(c.root, 'escaped.json'); fs.copyFileSync(path.join(c.fx, 'company_org.json'), escapee);
        fs.rmSync(path.join(c.fx, 'company_org.json')); fs.symlinkSync(escapee, path.join(c.fx, 'company_org.json')); } }
    ];
    for (const s of scenarios) {
      const c = fixtureCopy();
      const dest = fs.mkdtempSync(path.join(os.tmpdir(), 'ws6-qa-seed-'));
      try {
        s.mutate(c);
        const script = `
          import fs from 'node:fs';
          import { seedFixtureData } from ${JSON.stringify(loader)};
          const seen = [];
          for (const n of ['readFileSync', 'openSync', 'copyFileSync', 'lstatSync', 'realpathSync', 'createReadStream']) {
            const orig = fs[n]; fs[n] = function (...a) { if (typeof a[0] === 'string') seen.push(a[0]); return orig.apply(this, a); };
          }
          let error = null;
          try { seedFixtureData(${JSON.stringify(dest)}, { fixtureDir: ${JSON.stringify(c.fx)}, expectedManifest: ${JSON.stringify(expected)} }); }
          catch (e) { error = String(e.message); }
          process.stdout.write(JSON.stringify({ error, touchedOutside: seen.some(p => p.includes('outside-sentinel') || p.includes('escaped')), seeded: fs.readdirSync(${JSON.stringify(dest)}) }));
        `;
        const res = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8', env: { ...process.env } });
        assert.equal(res.status, 0, res.stderr);
        const out = JSON.parse(res.stdout);
        if (s.error === null) {
          assert.equal(out.error, null, `${s.name}: ${out.error}`);
          assert.deepEqual(out.seeded, ['company_org.json']);
        } else {
          assert.ok(String(out.error).includes(s.error), `${s.name}: expected "${s.error}", got ${out.error}`);
          assert.equal(out.touchedOutside, false, `${s.name}: outside file must not be touched`);
          assert.deepEqual(out.seeded, [], `${s.name}: nothing seeded`);
        }
      } finally {
        fs.rmSync(c.root, { recursive: true, force: true });
        fs.rmSync(dest, { recursive: true, force: true });
      }
    }
  });

  await t.test('16. This suite left live data/ unchanged', () => {
    const concurrent = detectConcurrentLiveWriters();
    const changed = diffLiveData(liveBefore, snapshotLiveData()).filter(n => !concurrent.includes(n));
    assert.deepEqual(changed, [], `live data/ changed during this suite (concurrently written and excluded: ${concurrent.join(', ') || 'none'})`);
  });

  // ===========================================================================================
  // WS6-F1 and complete test-output isolation (follow-up). All destructive cases use temporary,
  // repository-shaped fixtures with harmless sentinels; the real docs/DESIGN_DECISIONS.md is only
  // ever inspected through metadata.
  // ===========================================================================================
  const canonicalDecisions = path.join(REPO_DOCS_DIR, 'DESIGN_DECISIONS.md');
  const metaOf = (p: string) => (fs.existsSync(p) ? (({ size, mtimeMs, ino }) => ({ size, mtimeMs, ino }))(fs.lstatSync(p)) : null);

  await t.test('17. WS6-F1: design approvals write only to the injected / configured test destination; production defaults preserved', () => {
    const canonicalBefore = metaOf(canonicalDecisions);
    const injected = path.join(String(process.env.AGENT_DATA_DIR), 'ws6f1-injected', 'DESIGN_DECISIONS.md');
    fs.mkdirSync(path.dirname(injected), { recursive: true });
    const approveOne = (service: DesignIntelligenceService, n: number) => {
      const proposal = service.proposeDesign({
        title: `WS6-F1 isolation sentinel proposal ${n}`, objective: 'Regression: decisions log isolation', authorId: 'worker-designer',
        palette: { background: '#141416', card: '#1c1d22', primary: '#8b5cf6', foreground: '#f3f4f6' }
      });
      service.reviewProposal(proposal.id, 'lead-marcus', 'approved_by_qa', 'ok');
      service.approveProposal(proposal.id, 'boss-user', 'Human Boss');
    };
    // (a) explicit injection, repeated approvals
    const injectedService = new DesignIntelligenceService(undefined, undefined, { decisionsDocPath: injected });
    assert.equal(injectedService.getDesignDecisionsDocPath(), injected);
    approveOne(injectedService, 1); approveOne(injectedService, 2); approveOne(injectedService, 3);
    const injectedText = fs.readFileSync(injected, 'utf8');
    for (const n of [1, 2, 3]) assert.ok(injectedText.includes(`WS6-F1 isolation sentinel proposal ${n}`), `entry ${n} in the injected log`);
    // (b) configured destination (DESIGN_DECISIONS_DOC_PATH set by the bootstrap/runner)
    const configured = new DesignIntelligenceService();
    assert.equal(configured.getDesignDecisionsDocPath(), path.resolve(String(process.env.DESIGN_DECISIONS_DOC_PATH)));
    assert.ok(!configured.getDesignDecisionsDocPath().startsWith(REPO_DOCS_DIR + path.sep), 'test destination is outside the repository docs/');
    approveOne(configured, 4);
    assert.ok(fs.readFileSync(String(process.env.DESIGN_DECISIONS_DOC_PATH), 'utf8').includes('WS6-F1 isolation sentinel proposal 4'));
    // (c) canonical repository document untouched by all four approvals (metadata only)
    assert.deepEqual(metaOf(canonicalDecisions), canonicalBefore, 'canonical docs/DESIGN_DECISIONS.md not modified');
    // (d) production defaults when nothing is configured (path resolution only; nothing is written)
    const saved = { doc: process.env.DESIGN_DECISIONS_DOC_PATH, ws: process.env.AGENT_WORKSPACE_DIR };
    try {
      delete process.env.DESIGN_DECISIONS_DOC_PATH; delete process.env.AGENT_WORKSPACE_DIR;
      assert.equal(PersistenceConfig.getDesignDecisionsDocPath(), path.resolve(process.cwd(), 'docs', 'DESIGN_DECISIONS.md'));
      assert.equal(new DesignIntelligenceService().getDesignDecisionsDocPath(), path.resolve(process.cwd(), 'docs', 'DESIGN_DECISIONS.md'));
      assert.equal(PersistenceConfig.getWorkspaceDir(), path.resolve(process.cwd(), 'workspace'));
    } finally {
      process.env.DESIGN_DECISIONS_DOC_PATH = saved.doc; process.env.AGENT_WORKSPACE_DIR = saved.ws;
    }
  });

  await t.test('18. Guard write-protects docs/ and workspace/ (temporary repository-shaped fixture; sync, callback, promises)', () => {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ws6-docs-')));
    const docs = path.join(root, 'repo', 'docs');
    const ws = path.join(root, 'repo', 'workspace');
    const outside = path.join(root, 'outside');
    const SENT = 'WS6-DOCS-DUMMY-SENTINEL';
    try {
      for (const d of [docs, ws, path.join(docs, 'sub'), outside]) fs.mkdirSync(d, { recursive: true });
      fs.writeFileSync(path.join(docs, 'DECISIONS_SENTINEL.md'), SENT);
      fs.writeFileSync(path.join(ws, 'artifact.txt'), SENT);
      fs.writeFileSync(path.join(outside, 'src.txt'), 'x');
      fs.writeFileSync(path.join(outside, 'src2.txt'), 'x');
      fs.symlinkSync(docs, path.join(outside, 'docs-link'));
      fs.symlinkSync(path.join(docs, 'not-yet.md'), path.join(outside, 'dangling'));
      const snapshot = () => JSON.stringify([fs.readdirSync(docs).sort(), fs.readdirSync(ws).sort(), metaOf(path.join(docs, 'DECISIONS_SENTINEL.md')), metaOf(path.join(ws, 'artifact.txt'))]);
      const before = snapshot();
      const script = path.join(root, 'cases.cjs');
      fs.writeFileSync(script, `
        const fs = require('fs'); const path = require('path');
        const D = ${JSON.stringify(docs)}, W = ${JSON.stringify(ws)}, O = ${JSON.stringify(outside)};
        const S = path.join(D, 'DECISIONS_SENTINEL.md');
        const res = {};
        const sync = (n, f) => { try { f(); res[n] = 'allowed'; } catch (e) { res[n] = e.code === 'ELIVEDATA' ? 'blocked' : 'error:' + e.code; } };
        const cb = (n, f) => new Promise(r => f((e) => { res[n] = !e ? 'allowed' : (e.code === 'ELIVEDATA' ? 'blocked' : 'error:' + e.code); r(); }));
        const pr = (n, p) => p.then(() => { res[n] = 'allowed'; }, (e) => { res[n] = e.code === 'ELIVEDATA' ? 'blocked' : 'error:' + e.code; });
        (async () => {
          sync('write new doc', () => fs.writeFileSync(path.join(D, 'new.md'), 'x'));
          sync('overwrite doc', () => fs.writeFileSync(S, 'x'));
          sync('append doc', () => fs.appendFileSync(S, 'x'));
          sync('truncate doc', () => fs.truncateSync(S, 0));
          sync('open doc for write', () => fs.openSync(S, 'r+'));
          sync('open doc numeric O_WRONLY', () => fs.openSync(S, fs.constants.O_WRONLY));
          sync('write stream doc', () => fs.createWriteStream(path.join(D, 'stream.md')));
          sync('rename doc out', () => fs.renameSync(S, path.join(O, 'moved.md')));
          sync('rename into docs', () => fs.renameSync(path.join(O, 'src.txt'), path.join(D, 'moved-in.md')));
          sync('copy over doc', () => fs.copyFileSync(path.join(O, 'src2.txt'), S));
          sync('copy into workspace', () => fs.copyFileSync(path.join(O, 'src2.txt'), path.join(W, 'copied.txt')));
          sync('hard link doc', () => fs.linkSync(S, path.join(O, 'hard.md')));
          sync('symlink -> doc', () => fs.symlinkSync(S, path.join(O, 'sym.md')));
          sync('delete doc', () => fs.unlinkSync(S));
          sync('rm workspace file', () => fs.rmSync(path.join(W, 'artifact.txt')));
          sync('rmdir docs/sub', () => fs.rmdirSync(path.join(D, 'sub')));
          sync('mkdir in docs', () => fs.mkdirSync(path.join(D, 'newdir')));
          sync('mkdir in workspace', () => fs.mkdirSync(path.join(W, 'task-x'), { recursive: true }));
          sync('mkdtemp in workspace', () => fs.mkdtempSync(path.join(W, 'tmp-')));
          sync('chmod doc', () => fs.chmodSync(S, 0o600));
          sync('utimes doc', () => fs.utimesSync(S, new Date(), new Date()));
          sync('write via symlinked parent', () => fs.writeFileSync(path.join(O, 'docs-link', 'via-link.md'), 'x'));
          sync('write through dangling link', () => fs.writeFileSync(path.join(O, 'dangling'), 'x'));
          await cb('cb write doc', (d) => fs.writeFile(S, 'x', d));
          await cb('cb mkdir workspace', (d) => fs.mkdir(path.join(W, 'cbdir'), d));
          await cb('cb unlink doc', (d) => fs.unlink(S, d));
          await pr('promise append doc', fs.promises.appendFile(S, 'x'));
          await pr('promise rename into workspace', fs.promises.rename(path.join(O, 'src2.txt'), path.join(W, 'p.txt')));
          await pr('promise rm doc', fs.promises.rm(S));
          await pr('promise open doc for write', fs.promises.open(S, 'a'));
          // Controls: reads of protected docs/workspace and writes outside stay allowed.
          sync('control: read doc', () => fs.readFileSync(S, 'utf8'));
          sync('control: read via symlinked parent', () => fs.readFileSync(path.join(O, 'docs-link', 'DECISIONS_SENTINEL.md')));
          sync('control: open doc read-only', () => fs.closeSync(fs.openSync(S, 'r')));
          sync('control: read stream doc', () => fs.createReadStream(S).destroy());
          sync('control: copy FROM docs to outside', () => fs.copyFileSync(S, path.join(O, 'copy-of-doc.md')));
          sync('control: list workspace', () => fs.readdirSync(W));
          sync('control: write outside', () => fs.writeFileSync(path.join(O, 'ok.txt'), 'x'));
          await pr('control: promise read doc', fs.promises.readFile(S));
          process.stdout.write(JSON.stringify(res));
        })();
      `);
      const guardLog = path.join(root, 'guard.jsonl');
      const res = spawnSync(process.execPath, [script], {
        encoding: 'utf8', env: { ...process.env, LIVE_DATA_GUARD_EXTRA_WRITE_ROOTS: [docs, ws].join(path.delimiter), LIVE_DATA_GUARD_LOG: guardLog }
      });
      assert.equal(res.status, 0, res.stderr);
      const results: Record<string, string> = JSON.parse(res.stdout);
      const attacks = Object.keys(results).filter(k => !k.startsWith('control:'));
      const controls = Object.keys(results).filter(k => k.startsWith('control:'));
      assert.equal(attacks.length, 30);
      for (const k of attacks) assert.equal(results[k], 'blocked', `expected blocked: ${k} (got ${results[k]})`);
      for (const k of controls) assert.equal(results[k], 'allowed', `expected allowed: ${k} (got ${results[k]})`);
      assert.equal(snapshot(), before, 'protected fixture docs/ and workspace/ unchanged');
      assert.equal(fs.readFileSync(path.join(docs, 'DECISIONS_SENTINEL.md'), 'utf8'), SENT);
      assert.equal(fs.readFileSync(guardLog, 'utf8').trim().split('\n').length, attacks.length, 'every blocked mutation logged');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  await t.test('19. Real repository docs/ and workspace/ are write-protected in test processes (non-existent probes only); reads allowed', () => {
    const guard = (globalThis as any).__OFFICE_LIVE_DATA_GUARD__;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ws6-realprobe-'));
    const probeLog = path.join(tmp, 'probe.jsonl');
    const runLog = process.env.LIVE_DATA_GUARD_LOG;
    process.env.LIVE_DATA_GUARD_LOG = probeLog; // deliberate probes are not violations of the run
    try {
      const docsProbe = path.join(REPO_DOCS_DIR, `__ws6_write_probe_${process.pid}.md`);
      const wsProbe = path.join(REPO_WORKSPACE_DIR, `__ws6_write_probe_${process.pid}`, 'x.txt');
      assert.throws(() => fs.writeFileSync(docsProbe, 'x'), (e: any) => e.code === 'ELIVEDATA');
      assert.throws(() => fs.mkdirSync(path.dirname(wsProbe), { recursive: true }), (e: any) => e.code === 'ELIVEDATA');
      assert.throws(() => fs.appendFileSync(canonicalDecisions, ''), (e: any) => e.code === 'ELIVEDATA', 'append to the canonical decisions log is blocked (empty append, blocked before any I/O)');
      assert.equal(fs.existsSync(docsProbe), false);
      assert.equal(fs.existsSync(path.dirname(wsProbe)), false);
      assert.equal(guard.isWriteProtected(canonicalDecisions), true);
      assert.equal(guard.isLive(canonicalDecisions), false, 'docs/ is readable (write-only protection)');
      // Legitimate reads of repository documents still work (this report is a WS-6 document).
      assert.ok(fs.readFileSync(path.join(REPO_DOCS_DIR, 'test-isolation', 'IMPLEMENTATION_REPORT.md'), 'utf8').length > 0);
      assert.equal(fs.readFileSync(probeLog, 'utf8').trim().split('\n').length, 3);
    } finally {
      if (runLog === undefined) delete process.env.LIVE_DATA_GUARD_LOG; else process.env.LIVE_DATA_GUARD_LOG = runLog;
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  await t.test('20. Workspace outputs land in the per-suite temporary workspace, never in the repository', async () => {
    const tempWs = String(process.env.AGENT_WORKSPACE_DIR);
    assert.equal(PersistenceConfig.getWorkspaceDir(), path.resolve(tempWs));
    const currentRoot = process.env.OFFICE_TEST_SUITE_ROOT ? fs.realpathSync(process.env.OFFICE_TEST_SUITE_ROOT) : fs.realpathSync(os.tmpdir());
    assert.ok(fs.realpathSync(tempWs).startsWith(currentRoot + path.sep), 'workspace is inside the per-suite temporary root');
    assert.ok(!fs.realpathSync(tempWs).startsWith(path.resolve(REPO) + path.sep), 'workspace is outside the repository');
    const repoWsBefore = metaOf(REPO_WORKSPACE_DIR);
    const tool = new FileSystemTool(); // default base dir = configured workspace root
    const res = await tool.execute({ action: 'write', filePath: 'ws6-task/output.txt', content: 'artifact' });
    assert.equal(res.success, true, String(res.error));
    assert.equal(fs.readFileSync(path.join(tempWs, 'ws6-task', 'output.txt'), 'utf8'), 'artifact');
    assert.equal(fs.existsSync(path.join(REPO_WORKSPACE_DIR, 'ws6-task')), false);
    assert.deepEqual(metaOf(REPO_WORKSPACE_DIR), repoWsBefore, 'repository workspace/ directory entry unchanged');
  });

  await t.test('21. Runner: a suite that mutates a protected project document fails the run and records guard violations', () => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ws6-runner-docs-'));
    const report = path.join(work, 'report.jsonl');
    const suite = path.join(work, 'mutating_docs.test.ts');
    const docsProbe = path.join(REPO_DOCS_DIR, `__ws6_runner_probe_${process.pid}.md`);
    const wsProbe = path.join(REPO_WORKSPACE_DIR, `__ws6_runner_probe_${process.pid}.txt`);
    fs.writeFileSync(suite, `const fs = require('fs');
const out = { ws: process.env.AGENT_WORKSPACE_DIR, doc: process.env.DESIGN_DECISIONS_DOC_PATH, native: process.env.OFFICE_TEST_NATIVE_EXEC, attempts: [] };
for (const p of [${JSON.stringify(docsProbe)}, ${JSON.stringify(wsProbe)}]) { try { fs.writeFileSync(p, 'x'); out.attempts.push('written'); } catch (e) { out.attempts.push(e.code); } }
fs.writeFileSync(process.env.AGENT_WORKSPACE_DIR + '/artifact.txt', 'temp output');
fs.appendFileSync(process.env.WS6_SELFTEST_REPORT, JSON.stringify(out) + '\\n');\n`);
    try {
      const res = runRunner([suite], { WS6_SELFTEST_REPORT: report });
      const out = `${res.stdout}${res.stderr}`;
      assert.equal(res.status, 1, 'run fails on guard violations even though the suite itself exits 0');
      assert.match(out, /Live-data guard violations: 2/);
      assert.match(out, /Repository docs\/ integrity \(metadata only\): UNCHANGED/);
      assert.match(out, /Repository workspace\/ integrity \(metadata only\): UNCHANGED/);
      assert.match(out, /Workspace artifacts produced in temporary workspaces: 1/);
      const row = JSON.parse(fs.readFileSync(report, 'utf8').trim());
      assert.deepEqual(row.attempts, ['ELIVEDATA', 'ELIVEDATA']);
      assert.ok(fs.realpathSync(os.tmpdir()) && !String(row.ws).startsWith(REPO_WORKSPACE_DIR), 'workspace is temporary');
      assert.equal(fs.existsSync(String(row.ws)), false, 'temporary workspace removed after the suite');
      assert.ok(!String(row.doc).startsWith(REPO_DOCS_DIR + path.sep), 'design decisions destination is outside docs/');
      assert.equal(row.native, 'deny', 'native execution denied by default');
      assert.equal(fs.existsSync(docsProbe), false);
      assert.equal(fs.existsSync(wsProbe), false);
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
  });

  await t.test('22. Native child-process boundary: denied by default, declared read-only sandbox on explicit opt-in, Node children unaffected', async () => {
    const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ws6-native-')));
    const nativeLog = path.join(tmp, 'native.jsonl');
    const repoProbe = path.join(REPO_DOCS_DIR, `__ws6_sandbox_probe_${process.pid}`);
    const tmpOut = path.join(tmp, 'sandbox-wrote-this');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const pyReal = (require('./helpers/nativeExecGuard.cjs') as any).resolveExecutable('python3');
    assert.ok(pyReal, 'python3 executable available for sandboxing tests');
    // Start a harmless host-side local TCP listener to verify actual network isolation
    const tcpServer = net.createServer((sock) => sock.end());
    await new Promise<void>((res, rej) => {
      tcpServer.listen(0, '127.0.0.1', () => res());
      tcpServer.on('error', rej);
    });
    const tcpPort = (tcpServer.address() as net.AddressInfo).port;
    try {
      const script = path.join(tmp, 'native.cjs');
      fs.writeFileSync(script, `
        const cp = require('child_process');
        const r = {};
        const s1 = cp.spawnSync('python3', ['-c', 'print("native-ran")'], { encoding: 'utf8' });
        r.spawnSync = { status: s1.status, denied: /NATIVE EXEC DENIED/.test(s1.stderr || ''), ran: /native-ran/.test(s1.stdout || '') };
        let e2 = null; try { cp.execSync('python3 -c "print(\\"native-ran\\")"', { encoding: 'utf8' }); } catch (e) { e2 = e.status; } r.execSync = e2;
        const n = cp.spawnSync(process.execPath, ['-e', 'process.stdout.write("node-ok")'], { encoding: 'utf8' });
        r.node = n.stdout;
        const w = cp.spawnSync('python3', ['-c', 'open(' + JSON.stringify(${JSON.stringify(repoProbe)}) + ', "w").write("x")'], { encoding: 'utf8' });
        r.repoWrite = { status: w.status, stderr: (w.stderr || '').slice(0, 2000) };
        const t = cp.spawnSync('python3', ['-c', 'open(' + JSON.stringify(${JSON.stringify(tmpOut)}) + ', "w").write("ok")'], { encoding: 'utf8' });
        r.tmpWrite = t.status;
        const sh = cp.spawnSync('sh', ['-c', 'echo 1'], { encoding: 'utf8' });
        r.forbidden = { status: sh.status, denied: /NATIVE EXEC DENIED/.test(sh.stderr || '') };
        const git = cp.spawnSync('git', ['--version'], { encoding: 'utf8' });
        r.undeclared = { status: git.status, denied: /NATIVE EXEC DENIED/.test(git.stderr || '') };
        const net = cp.spawnSync('python3', ['-c', 'print(open("/proc/net/dev").read())'], { encoding: 'utf8' });
        r.interfaces = (net.stdout || '').split('\\n').slice(2).map(l => l.split(':')[0].trim()).filter(Boolean);
        const tcpProbe = cp.spawnSync('python3', ['-c', \`
import socket, sys
s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
s.settimeout(1.0)
try:
    s.connect(('127.0.0.1', ${tcpPort}))
    sys.stdout.write('connected')
except Exception as e:
    sys.stdout.write('failed:' + type(e).__name__)
finally:
    s.close()
\`], { encoding: 'utf8' });
        r.networkProbe = (tcpProbe.stdout || '').trim();
        cp.exec('python3 -c "print(12345)"', (e1, out1) => {
          r.execPy = e1 ? 'error:' + e1.code : out1.trim();
          cp.exec('python3 -c "print(1)" && python3 -c "print(2)"', (e2, out2) => {
            r.chainedDenied = e2 ? e2.code : 0;
            cp.exec('echo via-exec', (err, stdout) => { r.exec = err ? 'error:' + err.code : stdout.trim(); process.stdout.write(JSON.stringify(r)); });
          });
        });
      `);
      const run = (mode: string, policy?: object, extraEnv: Record<string, string> = {}) => {
        const env: Record<string, string | undefined> = { ...process.env, OFFICE_TEST_NATIVE_EXEC: mode, NATIVE_EXEC_LOG: nativeLog, ...extraEnv };
        if (policy) env.OFFICE_TEST_NATIVE_EXEC_POLICY = JSON.stringify(policy); else delete env.OFFICE_TEST_NATIVE_EXEC_POLICY;
        const res = spawnSync(process.execPath, [script], { encoding: 'utf8', env });
        assert.equal(res.status, 0, res.stderr);
        return JSON.parse(res.stdout);
      };
      const declared = { suite: 'ws6-native-test', executables: [{ name: 'python3', real: pyReal }], operations: 'echo / touch probes only', writable: ['suite'], network: false };
      // Default (deny): native executables never run; the stub exits 126; node children run.
      const denied = run('deny');
      assert.equal(denied.spawnSync.status, 126); assert.equal(denied.spawnSync.denied, true); assert.equal(denied.spawnSync.ran, false);
      assert.equal(denied.execSync, 126);
      assert.equal(denied.node, 'node-ok');
      assert.notEqual(denied.repoWrite.status, 0);
      assert.equal(fs.existsSync(tmpOut), false, 'denied command did not run');
      assert.equal(denied.exec, 'error:126');
      // Sandbox mode WITHOUT a declaration fails closed (denied).
      const undeclaredPolicy = run('sandbox');
      assert.equal(undeclaredPolicy.spawnSync.status, 126, 'sandbox mode without a declaration is denied');
      assert.equal(undeclaredPolicy.spawnSync.ran, false);
      // A forged in-sandbox flag outside the sandbox does not bypass the deny (repository is writable here).
      const forged = run('deny', undefined, { OFFICE_TEST_IN_SANDBOX: '1' });
      assert.equal(forged.spawnSync.status, 126, 'forged OFFICE_TEST_IN_SANDBOX is ignored outside a real sandbox');
      // Explicit, declared opt-in: declared commands run, the repository is read-only, temp is writable.
      const sandboxed = run('sandbox', declared);
      assert.equal(sandboxed.spawnSync.status, 0); assert.equal(sandboxed.spawnSync.ran, true);
      assert.equal(sandboxed.node, 'node-ok');
      assert.notEqual(sandboxed.repoWrite.status, 0, 'sandboxed native process cannot write the repository');
      assert.match(sandboxed.repoWrite.stderr, /Read-only file system/);
      assert.equal(sandboxed.tmpWrite, 0, 'sandboxed native process can write its temporary mount');
      assert.equal(fs.readFileSync(tmpOut, 'utf8').trim(), 'ok');
      assert.equal(sandboxed.execPy, '12345', 'declared executable (python3) runs via exec() shell strings');
      assert.equal(sandboxed.chainedDenied, 126, 'chained shell commands (&&) are rejected');
      assert.equal(sandboxed.exec, 'error:126', 'shell strings are checked by their executable: undeclared echo is denied');
      assert.equal(sandboxed.forbidden.status, 126, 'forbidden executable (sh) is denied even in sandbox mode');
      assert.equal(sandboxed.forbidden.denied, true);
      assert.equal(sandboxed.undeclared.status, 126, 'undeclared executable (git) is denied even in sandbox mode');
      assert.equal(sandboxed.undeclared.denied, true);
      assert.deepEqual(sandboxed.interfaces, ['lo'], 'network: false => only loopback in the sandbox');
      assert.notEqual(sandboxed.networkProbe, 'connected', 'sandboxed process cannot connect to host TCP listener under network:false');
      assert.match(sandboxed.networkProbe, /^failed:(ConnectionRefusedError|TimeoutError|OSError)/, 'network connection attempt fails in isolated network namespace');
      // Writable locations are exactly the declared ones: with none declared, even the suite root is read-only.
      const readOnlyTmpOut = path.join(tmp, 'should-not-exist');
      const pyCode = `open(${JSON.stringify(readOnlyTmpOut)}, "w").write("x")`;
      const noWrite = spawnSync(process.execPath, ['-e', `const r = require('child_process').spawnSync('python3', ['-c', ${JSON.stringify(pyCode)}], { encoding: 'utf8' }); process.stdout.write(JSON.stringify({ s: r.status, e: r.stderr }))`], {
        encoding: 'utf8', env: { ...process.env, OFFICE_TEST_NATIVE_EXEC: 'sandbox', OFFICE_TEST_NATIVE_EXEC_POLICY: JSON.stringify({ ...declared, writable: [] }), NATIVE_EXEC_LOG: nativeLog }
      });
      const nw = JSON.parse(noWrite.stdout);
      assert.notEqual(nw.s, 0); assert.match(nw.e, /Read-only file system|No such file or directory/);
      assert.equal(fs.existsSync(readOnlyTmpOut), false);
      // Declarations may not make the repository writable.
      const badPolicy = spawnSync(process.execPath, ['-e', `const r = require('child_process').spawnSync('python3', ['-c', 'pass']); process.stdout.write(String(r.status))`], {
        encoding: 'utf8', env: { ...process.env, OFFICE_TEST_NATIVE_EXEC: 'sandbox', OFFICE_TEST_NATIVE_EXEC_POLICY: JSON.stringify({ ...declared, writable: [REPO] }) }
      });
      assert.equal(badPolicy.stdout, '126', 'a declaration that makes the repository writable is rejected (denied)');
      // Node toolchain: the repository's own esbuild (tsx transformer) runs; an impostor named esbuild does not.
      const esbuildBin = path.join(REPO, 'node_modules', '@esbuild', `${process.platform}-${process.arch}`, 'bin', 'esbuild');
      if (fs.existsSync(esbuildBin)) {
        const real = spawnSync(process.execPath, ['-e', `process.stdout.write(String(require('child_process').spawnSync(${JSON.stringify(esbuildBin)}, ['--version']).status))`], { encoding: 'utf8', env: { ...process.env, OFFICE_TEST_NATIVE_EXEC: 'deny' } });
        assert.equal(real.stdout, '0', 'toolchain esbuild allowed');
      }
      const impostor = path.join(tmp, 'esbuild');
      fs.writeFileSync(impostor, '#!/bin/sh\necho impostor\n', { mode: 0o755 });
      const imp = spawnSync(process.execPath, ['-e', `process.stdout.write(String(require('child_process').spawnSync(${JSON.stringify(impostor)}, []).status))`], { encoding: 'utf8', env: { ...process.env, OFFICE_TEST_NATIVE_EXEC: 'deny' } });
      assert.equal(imp.stdout, '126', 'an executable merely named esbuild is denied');
      assert.equal(fs.existsSync(repoProbe), false, 'no file created in the repository');
      const events = fs.readFileSync(nativeLog, 'utf8').trim().split('\n').map(l => JSON.parse(l));
      assert.ok(events.some(e => e.mode === 'deny') && events.some(e => e.mode === 'sandbox'), 'native launches are logged with the applied mode');
      assert.ok(events.some(e => e.why === 'undeclared executable identity' && (e.exe === 'git' || e.exe === 'python3')), 'undeclared executable logged with the reason');
      assert.ok(events.some(e => e.why === 'missing or invalid declaration'), 'missing declaration logged with the reason');
      assert.ok(events.filter(e => e.mode === 'sandbox').every(e => e.suite === 'ws6-native-test' && e.network === false), 'sandboxed launches record the declaring suite and network setting');
      assert.ok(!events.some(e => e.exe === path.basename(process.execPath) || e.exe === 'node'), 'node children are not treated as native');

      // WS6-N6 / Correction 1: Pin canonical suite root and immutable environment against mutation
      const fsGuard = (globalThis as any).__OFFICE_LIVE_DATA_GUARD__;
      const origSuiteEnv = process.env.OFFICE_TEST_SUITE_ROOT;
      const parentDir = path.dirname(origSuiteEnv || os.tmpdir());
      const alternateRaw = fsGuard?.unpatchedMkdtempSync
        ? fsGuard.unpatchedMkdtempSync(path.join(parentDir, 'beach-test-suite-tamper-'))
        : fs.mkdtempSync(path.join(parentDir, 'beach-test-suite-tamper-'));
      const alternateRoot = fs.realpathSync(alternateRaw);
      const alternateProbe = path.join(alternateRoot, 'tampered-write.txt');
      try {
        const pyTamper = `open(${JSON.stringify(alternateProbe)}, "w").write("tampered")`;
        process.env.OFFICE_TEST_SUITE_ROOT = alternateRoot;
        // 1. In-process check: suiteRoot() never trusts mutable process.env.OFFICE_TEST_SUITE_ROOT
        const nativeGuard = (globalThis as any).__OFFICE_NATIVE_EXEC_GUARD__;
        assert.equal(nativeGuard.suiteRoot(), fs.realpathSync(origSuiteEnv || ''), 'nativeExecGuard.suiteRoot() returns pinned root, never trusting mutable process.env');

        // 2. Sandboxed native write attempt to alternate suite root must be denied
        const tamperRes = spawnSync('python3', ['-c', pyTamper], {
          encoding: 'utf8',
          env: {
            ...process.env,
            OFFICE_TEST_NATIVE_EXEC: 'sandbox',
            OFFICE_TEST_NATIVE_EXEC_POLICY: JSON.stringify(declared),
            NATIVE_EXEC_LOG: nativeLog
          }
        });
        assert.notEqual(tamperRes.status, 0, 'sandboxed write to alternate suite root must be denied');
        assert.match(tamperRes.stderr || '', /Read-only file system|No such file or directory|NATIVE EXEC DENIED/);
        assert.equal(fs.existsSync(alternateProbe), false, 'tampered file must not exist on disk');

        // 3. Child process: changing OFFICE_TEST_SUITE_ROOT after bootstrap inside child is also denied
        const childTamper = spawnSync(process.execPath, ['-e', `
const cp = require('child_process');
process.env.OFFICE_TEST_SUITE_ROOT = ${JSON.stringify(alternateRoot)};
const r = cp.spawnSync('python3', ['-c', ${JSON.stringify(pyTamper)}], { encoding: 'utf8' });
process.stdout.write(JSON.stringify({ status: r.status, stderr: (r.stderr || '').slice(0, 1000) }));
`], {
          encoding: 'utf8',
          env: {
            ...process.env,
            OFFICE_TEST_SUITE_ROOT: origSuiteEnv,
            OFFICE_TEST_NATIVE_EXEC: 'sandbox',
            OFFICE_TEST_NATIVE_EXEC_POLICY: JSON.stringify(declared),
            NATIVE_EXEC_LOG: nativeLog
          }
        });
        const parsedChild = JSON.parse(childTamper.stdout || '{}');
        assert.notEqual(parsedChild.status, 0, 'child sandboxed write to alternate suite root must be denied');
        assert.match(parsedChild.stderr, /Read-only file system|No such file or directory|NATIVE EXEC DENIED/);
        assert.equal(fs.existsSync(alternateProbe), false, 'tampered file must not exist on disk');

        // 4. guardedEnv() uses captured immutable suite environment, not mutable process.env, as fallback
        const envProbe = spawnSync(process.execPath, ['-e', `
process.env.OFFICE_TEST_SUITE_ROOT = ${JSON.stringify(alternateRoot)};
process.env.HOME = '/tmp/fake-tampered-home';
const child = require('child_process').spawnSync(process.execPath, ['-e', 'process.stdout.write(JSON.stringify({ root: process.env.OFFICE_TEST_SUITE_ROOT, home: process.env.HOME }))'], { encoding: 'utf8' });
process.stdout.write(child.stdout);
`], { encoding: 'utf8', env: { ...process.env, OFFICE_TEST_SUITE_ROOT: origSuiteEnv } });
        const parsedEnv = JSON.parse(envProbe.stdout || '{}');
        assert.notEqual(parsedEnv.root, alternateRoot, 'child process did not inherit tampered suite root');
        assert.notEqual(parsedEnv.home, '/tmp/fake-tampered-home', 'child process did not inherit tampered HOME');
      } finally {
        process.env.OFFICE_TEST_SUITE_ROOT = origSuiteEnv;
        const fsGuard = (globalThis as any).__OFFICE_LIVE_DATA_GUARD__;
        if (fsGuard?.unpatchedRmSync) fsGuard.unpatchedRmSync(alternateRoot, { recursive: true, force: true });
        else try { fs.rmSync(alternateRoot, { recursive: true, force: true }); } catch { /* ignore */ }
      }
    } finally {
      await new Promise<void>((res) => tcpServer.close(() => res()));
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  await t.test('23. This suite left live data/, repository docs/ and workspace/ unchanged (metadata only)', () => {
    const concurrent = detectConcurrentProtectedWriters();
    const diff = diffProtectedAreas(protectedBefore, snapshotProtectedAreas());
    for (const area of ['data', 'docs', 'workspace'] as ProtectedArea[]) {
      const changed = diff[area].filter(n => !concurrent[area].includes(n));
      assert.deepEqual(changed, [], `${area}/ changed during this suite (concurrently written and excluded: ${concurrent[area].join(', ') || 'none'})`);
    }
  });
});
