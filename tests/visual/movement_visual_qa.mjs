#!/usr/bin/env node
/**
 * Visual QA for Assignment 03 (agent movement stabilization) against the REAL application.
 *
 *   node tests/visual/movement_visual_qa.mjs [outputDir]
 *
 * Safety (no paid AI execution is possible):
 *  - Server runs with an isolated copy of data/ (credentials and provider-connection files excluded)
 *    and model routing premium execution disabled (allowPremiumModels=false).
 *  - PATH contains only `node`: the claude / opencode / agy CLIs cannot be found.
 *  - OPENAI/ANTHROPIC/GEMINI keys are blanked and base URLs point at a closed local port, so values in
 *    .env cannot be used (dotenv never overrides variables that are already set).
 *  - Server binds to 127.0.0.1 on a separate port; its whole process group is killed on exit.
 *
 * Method: headless Chromium (SwiftShader software GL) renders the full scene at ~0.6 FPS, which makes
 * real-time capture meaningless. The page's own animate() loop is therefore driven by a deterministic
 * virtual clock: requestAnimationFrame and performance.now are intercepted, each step advances exactly
 * 1/30 s, and the expensive renderer.render() runs only for frames that are photographed. All movement
 * still flows through the production animate() and VoxelCharacter code.
 * Destinations are issued through the production handleRoutineShift(); the server's 3 s routine polling
 * is suppressed during scripted scenarios so it cannot override them.
 *
 * "before" = previous integrator (lerp(target, dt*4), 0.18/0.32 hysteresis) fed the previous animate()
 *            delta, measured live in this browser before virtualization;
 * "after"  = shipped code. index.html-level fixes (polling, chair-settle guard) are not reverted for
 *            "before"; tests/benchmarks/movement_benchmark.ts compares those.
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { seedFixtureData } from './lib/fixtureData.mjs';

const REPO = process.cwd();
const require = createRequire(path.join(REPO, 'package.json'));
const WebSocket = require('ws');
const OUT = path.resolve(process.argv[2] || 'docs/movement-stabilization/visual');
const PORT = 3100, CDP_PORT = 9334, FPS = 30;
const CHROME = process.env.CHROME_BIN || fs.readdirSync(path.join(os.homedir(), '.cache/ms-playwright')).filter(d => d.startsWith('chromium-')).map(d => path.join(os.homedir(), '.cache/ms-playwright', d, 'chrome-linux64/chrome')).find(fs.existsSync);
fs.mkdirSync(OUT, { recursive: true });

const children = new Set(), tmpDirs = new Set();
const cleanup = () => {
  for (const c of children) { try { process.kill(-c.pid, 'SIGKILL'); } catch {} try { c.kill('SIGKILL'); } catch {} }
  for (const d of tmpDirs) { try { fs.rmSync(d, { recursive: true, force: true }); } catch {} }
};
process.on('exit', cleanup);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { cleanup(); process.exit(130); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const getJson = url => new Promise((res, rej) => http.get(url, r => { let b = ''; r.on('data', d => (b += d)); r.on('end', () => { try { res(JSON.parse(b)); } catch (e) { rej(e); } }); }).on('error', rej));

function prepareSandbox() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'movement-qa-data-')); tmpDirs.add(dataDir);
  seedFixtureData(dataDir); // M0 WS-6: versioned fixtures only, never the live data/ directory
  const routing = path.join(dataDir, 'model_routing.json');
  if (fs.existsSync(routing)) {
    const p = JSON.parse(fs.readFileSync(routing, 'utf8'));
    p.budget = { ...(p.budget || {}), allowPremiumModels: false };
    fs.writeFileSync(routing, JSON.stringify(p, null, 2));
  }
  const binDir = fs.mkdtempSync(path.join(os.tmpdir(), 'movement-qa-bin-')); tmpDirs.add(binDir);
  fs.symlinkSync(process.execPath, path.join(binDir, 'node'));
  return { dataDir, binDir };
}

async function startServer({ dataDir, binDir }) {
  const env = {
    PATH: binDir, HOME: os.homedir(), PORT: String(PORT), HOST: '127.0.0.1', AGENT_DATA_DIR: dataDir,
    // WS6-F1: workspace artifacts and the design-decisions log stay inside the temporary QA data dir.
    AGENT_WORKSPACE_DIR: path.join(dataDir, 'workspace'), DESIGN_DECISIONS_DOC_PATH: path.join(dataDir, 'DESIGN_DECISIONS.md'),
    INTEGRATION_SECRET_KEY: 'movement-qa-isolated-key', OPENAI_API_KEY: '', OPENAI_BASE_URL: 'http://127.0.0.1:9',
    OLLAMA_BASE_URL: 'http://127.0.0.1:9', ANTHROPIC_API_KEY: '', GEMINI_API_KEY: '', GOOGLE_API_KEY: ''
  };
  // detached => own process group, so cleanup can kill tsx and its loader child together
  const child = spawn(process.execPath, [path.join(REPO, 'node_modules/tsx/dist/cli.mjs'), 'src/index.ts'], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  children.add(child);
  let log = '';
  child.stdout.on('data', d => (log += d)); child.stderr.on('data', d => (log += d));
  for (let i = 0; i < 120; i++) { try { await getJson(`http://127.0.0.1:${PORT}/api/status`); return { child, log: () => log }; } catch { await sleep(500); } }
  throw new Error('QA server did not start:\n' + log.slice(-2000));
}

async function startChrome() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'movement-qa-chrome-')); tmpDirs.add(profile);
  const child = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1280,760', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--no-sandbox', 'about:blank'], { stdio: 'ignore', detached: true });
  children.add(child);
  for (let i = 0; i < 60; i++) { try { await getJson(`http://127.0.0.1:${CDP_PORT}/json/version`); break; } catch { await sleep(250); } }
  const target = await new Promise((res, rej) => { const q = http.request({ host: '127.0.0.1', port: CDP_PORT, path: '/json/new?' + encodeURIComponent(`http://127.0.0.1:${PORT}/`), method: 'PUT' }, r => { let b = ''; r.on('data', d => (b += d)); r.on('end', () => res(JSON.parse(b))); }); q.on('error', rej); q.end(); });
  const ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false });
  await new Promise(r => ws.once('open', r));
  let id = 0; const pending = new Map();
  ws.on('message', m => { const msg = JSON.parse(m); if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); } });
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const evaluate = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error('Page eval failed: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 500));
    return r.result?.result?.value;
  };
  const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, name), Buffer.from(r.result.data, 'base64')); return name; };
  return { evaluate, shot, close: () => ws.close() };
}

/** Measures the previous animate() delta expression live (real time, before virtualization). */
const MEASURE_OLD_DELTA = `
new Promise(resolve => {
  const c = new THREE.Clock(); const samples = [];
  const f = () => { c.getElapsedTime(); samples.push(Math.min(0.1, c.getDelta())); if (samples.length < 40) requestAnimationFrame(f); else resolve(samples); };
  requestAnimationFrame(f);
}).then(s => { const v = s.slice(5); return { mean: v.reduce((a, b) => a + b, 0) / v.length, max: Math.max(...v), samples: v.length }; })`;

const PAGE_SETUP = (FPS_) => `
(() => {
  if (window.__qa) return 'already';
  const sys = window.VoxelCharacterSystem;
  const qa = window.__qa = { origHandle: window.handleRoutineShift, suppressed: 0, shippedUpdate: sys.VoxelCharacter.prototype.update, legacyDelta: 0, dt: 1 / ${FPS_} };
  window.handleRoutineShift = function () { qa.suppressed++; };
  // Deterministic virtual clock driving the real animate() loop
  qa.vnow = performance.now();
  performance.now = () => qa.vnow;
  qa.raf = [];
  window.requestAnimationFrame = cb => { qa.raf.push(cb); return qa.raf.length; };
  const realRender = renderer.render.bind(renderer);
  qa.renderNext = false;
  renderer.render = (s, c) => { if (qa.renderNext) { qa.renderNext = false; realRender(s, c); } };
  qa.legacyUpdate = function (deltaTime, elapsedTime) {
    const prevX = this.group.position.x, prevZ = this.group.position.z;
    const hDist = Math.hypot(this.targetPosition.x - this.group.position.x, this.targetPosition.z - this.group.position.z);
    if (this._isMovingLocomotion) { if (hDist <= 0.18) { this._isMovingLocomotion = false; this.group.position.x = this.targetPosition.x; this.group.position.z = this.targetPosition.z; } }
    else if (hDist > 0.32) { this._isMovingLocomotion = true; }
    const isMoving = Boolean(this._isMovingLocomotion);
    if (isMoving) {
      this.group.position.lerp(this.targetPosition, Math.min(1.0, deltaTime * 4.0));
      const dx = this.targetPosition.x - this.group.position.x, dz = this.targetPosition.z - this.group.position.z;
      let diff = Math.atan2(dx, dz) - this.group.rotation.y;
      while (diff < -Math.PI) diff += Math.PI * 2; while (diff > Math.PI) diff -= Math.PI * 2;
      this.group.rotation.y += diff * Math.min(1.0, deltaTime * 8.0);
    } else {
      let diff = this.targetRotationY - this.group.rotation.y;
      while (diff < -Math.PI) diff += Math.PI * 2; while (diff > Math.PI) diff -= Math.PI * 2;
      this.group.rotation.y += diff * Math.min(1.0, deltaTime * 6.0);
    }
    const movedDist = Math.hypot(this.group.position.x - prevX, this.group.position.z - prevZ);
    this.animStateMachine.update(this.joints, deltaTime, elapsedTime, isMoving, (deltaTime > 0 && isMoving) ? movedDist / deltaTime : 0);
    this.haloMesh.rotation.z += deltaTime * 1.5;
    this.haloMesh.position.y = 2.3 + Math.sin(elapsedTime * 3.0 + this.group.position.x) * 0.05;
  };
  qa.setMode = mode => {
    sys.VoxelCharacter.prototype.update = mode === 'before'
      ? function (_d, t) { return qa.legacyUpdate.call(this, qa.legacyDelta, t); }  // previous code received ~0 delta
      : qa.shippedUpdate;
  };
  qa.go = (id, destination) => { const e = agentMeshes.get(id); e.agent.routine = undefined; qa.origHandle(id, { destination, currentActivity: 'qa' }); return e.targetPos.toArray(); };
  qa.track = [];
  qa.trackIds = [];
  qa.frame = (render) => {
    qa.vnow += qa.dt * 1000;
    if (render) qa.renderNext = true;
    const cbs = qa.raf; qa.raf = [];
    for (const cb of cbs) { try { cb(qa.vnow); } catch (e) { console.error(e); } }
    if (qa.trackIds.length) { const f = { t: qa.vnow }; for (const id of qa.trackIds) { const p = agentMeshes.get(id).group.position; f[id] = [p.x, p.y, p.z]; } qa.track.push(f); }
  };
  qa.advance = (n) => { for (let i = 0; i < n; i++) qa.frame(false); };
  qa.metrics = () => {
    const out = {}, fr = qa.track;
    for (const id of qa.trackIds) {
      const steps = [], speeds = []; let first = -1, last = -1;
      for (let i = 1; i < fr.length; i++) {
        const a = fr[i - 1][id], b = fr[i][id], dt = (fr[i].t - fr[i - 1].t) / 1000;
        const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        steps.push(d);
        if (d > 1e-6) { speeds.push(d / dt); if (first < 0) first = i - 1; last = i; }
      }
      const mean = speeds.length ? speeds.reduce((x, y) => x + y, 0) / speeds.length : 0;
      const sd = speeds.length ? Math.sqrt(speeds.reduce((x, v) => x + (v - mean) ** 2, 0) / speeds.length) : 0;
      const e = agentMeshes.get(id);
      out[id] = {
        frames: fr.length, maxStepM: +Math.max(0, ...steps).toFixed(4), meanSpeedMps: +mean.toFixed(3), speedCv: mean ? +(sd / mean).toFixed(3) : null,
        framesOver0_5m: steps.filter(d => d > 0.5).length, movingDurationS: first >= 0 ? +((fr[last].t - fr[first].t) / 1000).toFixed(2) : 0,
        remainingToTargetM: +e.group.position.distanceTo(e.targetPos).toFixed(4), isMoving: e.voxelChar.isMoving(), animState: e.voxelChar.currentState
      };
    }
    return out;
  };
  qa.look = (pos, target) => { camera.position.set(...pos); controls.target.set(...target); controls.update(); };
  return 'ok';
})()`;

(async () => {
  if (!CHROME) throw new Error('Chromium not found');
  const sandbox = prepareSandbox();
  const server = await startServer(sandbox);
  const page = await startChrome();
  const report = { generatedAt: new Date().toISOString(), fpsVirtual: FPS, safety: { premiumModelsAllowed: false, providerClisOnPath: false, apiKeysBlanked: true, bind: `127.0.0.1:${PORT}`, dataDir: 'isolated temp copy (credentials excluded)' }, scenarios: {}, screenshots: [] };
  const ev = js => page.evaluate(`(() => { ${js} })()`);
  try {
    for (let i = 0; i < 120; i++) { const n = await page.evaluate('(window.agentMeshes && window.VoxelCharacterSystem) ? agentMeshes.size : 0').catch(() => 0); if (n >= 6) break; await sleep(500); }
    await sleep(4000);
    report.previousAnimateDeltaInBrowser = await page.evaluate(MEASURE_OLD_DELTA);
    await page.evaluate(PAGE_SETUP(FPS));
    await ev(`__qa.legacyDelta = ${report.previousAnimateDeltaInBrowser.mean};`);
    const ids = await page.evaluate('Array.from(agentMeshes.keys())');
    report.agents = ids;
    const pick = pref => pref.find(i => ids.includes(i)) || ids[0];
    const A = pick(['lead-alex']), B = pick(['res-leo']), C = pick(['lead-marcus']), D = pick(['dev-devon']);

    const resetAll = async () => {
      await ev(`__qa.setMode('after'); __qa.trackIds = [];`);
      for (const id of ids) await ev(`__qa.go(${JSON.stringify(id)}, 'workstation');`);
      await ev(`__qa.advance(${FPS * 40});`);
    };

    /** steps: [{id, dest, atS}], shots: [{atS, label}] — all in virtual seconds. */
    const scenario = async (name, mode, cam, steps, durationS, shots = []) => {
      await ev(`__qa.setMode(${JSON.stringify(mode)}); __qa.look(${JSON.stringify(cam[0])}, ${JSON.stringify(cam[1])});`);
      await ev(`__qa.track = []; __qa.trackIds = ${JSON.stringify([...new Set(steps.map(s => s.id))])};`);
      const events = [...steps.map(s => ({ ...s, kind: 'go' })), ...shots.map(s => ({ ...s, kind: 'shot' }))].sort((a, b) => (a.atS || 0) - (b.atS || 0));
      let frame = 0;
      for (const e of events) {
        const target = Math.round((e.atS || 0) * FPS);
        if (target > frame) { await ev(`__qa.advance(${target - frame});`); frame = target; }
        if (e.kind === 'go') await ev(`__qa.go(${JSON.stringify(e.id)}, ${JSON.stringify(e.dest)});`);
        else { await ev(`__qa.frame(true);`); frame++; await sleep(150); report.screenshots.push(await page.shot(`${name}-${mode}-${e.label}.png`)); }
      }
      const end = Math.round(durationS * FPS);
      if (end > frame) await ev(`__qa.advance(${end - frame});`);
      const metrics = await ev('return __qa.metrics();');
      (report.scenarios[name] ||= {})[mode] = { steps, durationS, metrics };
      await ev(`__qa.trackIds = [];`);
      return metrics;
    };

    const overview = [[28, 25, 34], [0, 3.2, 6]];
    const deskCam = [[-2, 8, 12], [-6, 3, 2]];
    const beachCam = [[-4, 14, 40], [-16, 2, 18]];

    await resetAll();
    for (const mode of ['before', 'after']) {
      await scenario('short-walk', mode, deskCam, [{ id: D, dest: 'collab_table' }], 8, [{ atS: 0.5, label: 't0.5s' }, { atS: 2, label: 't2s' }, { atS: 7.9, label: 't8s' }]);
      await scenario('long-walk', mode, beachCam, [{ id: A, dest: 'volleyball' }], 25, [{ atS: 1, label: 't1s' }, { atS: 6, label: 't6s' }, { atS: 24.9, label: 't25s' }]);
      await scenario('redirect', mode, overview, [{ id: B, dest: 'campfire' }, { id: B, dest: 'pier_standup', atS: 3 }], 25, [{ atS: 2.9, label: 'before-change' }, { atS: 6, label: 'after-change' }, { atS: 24.9, label: 'arrived' }]);
      await resetAll();
    }
    const group = ids.slice(0, Math.min(6, ids.length));
    await scenario('multi-agent', 'after', [[0, 16, 40], [0, 3, 14]], group.map(id => ({ id, dest: 'pier_standup' })), 20, [{ atS: 3, label: 'walking' }, { atS: 19.9, label: 'arrived' }]);
    await scenario('recreation-volleyball', 'after', [[-25, 10, 34], [-25, 1.4, 22]], group.map(id => ({ id, dest: 'volleyball' })), 30, [{ atS: 29.9, label: 'on-court' }]);
    await resetAll();
    await ev(`__qa.look(${JSON.stringify(deskCam[0])}, ${JSON.stringify(deskCam[1])}); __qa.frame(true);`);
    await sleep(150);
    report.screenshots.push(await page.shot('sit-stand-after-0-seated.png'));
    await scenario('sit-stand', 'after', overview, [{ id: C, dest: 'tiki_bar' }, { id: C, dest: 'workstation', atS: 20 }], 40, [{ atS: 1.5, label: '1-standing-walking' }, { atS: 19.9, label: '2-at-tiki-bar' }, { atS: 39.9, label: '3-back-at-desk' }]);
    report.scenarios['sit-stand'].after.seatCheck = await ev(`const e = agentMeshes.get(${JSON.stringify(C)}); return { distanceToOwnChairM: +e.group.position.distanceTo(e.chairPos).toFixed(4), isMoving: e.voxelChar.isMoving(), animState: e.voxelChar.currentState, isSeated: e.isSeated };`);
    const chair = await ev(`return agentMeshes.get(${JSON.stringify(C)}).chairPos.toArray();`);
    await ev(`__qa.look([${chair[0] + 2.5}, ${chair[1] + 3}, ${chair[2] + 4}], [${chair[0]}, ${chair[1]}, ${chair[2]}]); __qa.frame(true);`);
    await sleep(150);
    report.screenshots.push(await page.shot('workstation-arrival-after-closeup.png'));
    report.suppressedServerRoutineShifts = await page.evaluate('__qa.suppressed');
  } finally {
    page.close();
    report.serverLogMatches = server.log().split('\n').filter(l => /anthropic|openai|claude|gemini|provider error|fallback/i.test(l)).slice(-20);
    fs.writeFileSync(path.join(OUT, 'visual-qa-results.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ previousDelta: report.previousAnimateDeltaInBrowser, scenarios: Object.fromEntries(Object.entries(report.scenarios).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([m, r]) => [m, r.metrics || r]))])), seatCheck: report.scenarios['sit-stand']?.after?.seatCheck, screenshots: report.screenshots.length, suppressed: report.suppressedServerRoutineShifts, serverLogMatches: report.serverLogMatches }, null, 1));
  }
})()
  // Child stdio pipes keep the event loop alive, so exit explicitly; the 'exit' handler kills both
  // process groups (QA server, Chromium) and removes every temp directory.
  .then(() => process.exit(0))
  .catch(e => { console.error(e); process.exit(1); });
