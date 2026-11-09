#!/usr/bin/env node
/**
 * Repeatable benchmark for the Minestom world-backend POC.
 *
 * For each entity count N (default 1, 10, 50) and repetition:
 *   A. Minestom POC: start the JVM with POC_ENTITIES=N, then
 *      A1. raw SSE consumer (Node) for WINDOW_S: delivery latency, tick rate, bytes/s,
 *          sync completeness (entities per tick == N), seq gaps, payload-key allowlist;
 *      A2. headless Chromium on the POC client (mode=minestom) for WINDOW_S: renderer-side
 *          creation time, latency, frame/update cost, JS heap, main-thread CPU, smoothness;
 *      server CPU (from /proc) and RSS / JVM heap sampled during both windows.
 *   B. Existing approach: the same client page in mode=local&n=N (positions owned in the browser,
 *      exactly as public/index.html), served by a Node static server. Same browser metrics.
 * Then resilience checks (N=10): SSE resume via Last-Event-ID, stale-epoch resync, and
 * kill -9 + restart recovery observed by the browser.
 *
 * Usage: node bench/run-bench.mjs [--counts 1,10,50] [--reps 3] [--window 10]
 * No dependencies beyond Node built-ins, the repo's existing `ws` package and the cached Chromium.
 */
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const POC = path.resolve(here, '..');
const REPO = path.resolve(POC, '../..');
const require = createRequire(path.join(REPO, 'package.json'));
const WebSocket = require('ws');

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[i + 1]]] : a), []));
const COUNTS = (args.counts || '1,10,50').split(',').map(Number);
const REPS = Number(args.reps || 3);
const WINDOW_S = Number(args.window || 10);
const HTTP_PORT = 8790, STATIC_PORT = 8791, CDP_PORT = 9333;
const CHROME = process.env.CHROME_BIN || fs.readdirSync(path.join(os.homedir(), '.cache/ms-playwright')).filter(d => d.startsWith('chromium-')).map(d => path.join(os.homedir(), '.cache/ms-playwright', d, 'chrome-linux64/chrome')).find(fs.existsSync);
const CLK_TCK = Number(execFileSync('getconf', ['CLK_TCK']).toString().trim());
const RESULTS = path.join(POC, 'results');
fs.mkdirSync(RESULTS, { recursive: true });

// Every spawned JVM / Chromium is tracked and killed if the harness exits for any reason.
const CHILDREN = new Set();
const PROFILES = new Set();
function cleanupChildren() {
  for (const c of CHILDREN) { try { c.kill('SIGKILL'); } catch {} }
  for (const p of PROFILES) { try { fs.rmSync(p, { recursive: true, force: true }); } catch {} }
}
process.on('exit', cleanupChildren);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { cleanupChildren(); process.exit(130); });

const sleep = ms => new Promise(r => setTimeout(r, ms));
const nowEpochMs = () => performance.timeOrigin + performance.now();
const pct = (arr, p) => { if (!arr.length) return null; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]; };
const mean = arr => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
const r3 = v => (v === null || v === undefined || Number.isNaN(v) ? null : Math.round(v * 1000) / 1000);
const ALLOWED_TICK_KEYS = ['id', 'x', 'y', 'z', 'rotationY', 'activity'];

// ---------- process metrics from /proc ----------
function procCpuTicks(pid) {
  const f = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
  const parts = f.slice(f.lastIndexOf(')') + 2).split(' ');
  return Number(parts[11]) + Number(parts[12]); // utime + stime
}
function procRssMb(pid) {
  const line = fs.readFileSync(`/proc/${pid}/status`, 'utf8').split('\n').find(l => l.startsWith('VmRSS:'));
  return line ? Number(line.replace(/[^0-9]/g, '')) / 1024 : null;
}
function chromePids(marker) {
  return fs.readdirSync('/proc').filter(d => /^\d+$/.test(d)).filter(pid => {
    try { return fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes(marker); } catch { return false; }
  }).map(Number);
}
function sumTicks(pids) { let t = 0; for (const p of pids) { try { t += procCpuTicks(p); } catch {} } return t; }
function sumRss(pids) { let t = 0; for (const p of pids) { try { t += procRssMb(p) || 0; } catch {} } return t; }

// ---------- Minestom POC process ----------
async function startPoc(n) {
  const child = spawn('java', ['-cp', 'target/classes:target/lib/*', 'agentoffice.poc.PocServer'], {
    cwd: path.join(POC, 'server'), env: { ...process.env, POC_ENTITIES: String(n), POC_HTTP_PORT: String(HTTP_PORT) }, stdio: ['ignore', 'pipe', 'pipe']
  });
  CHILDREN.add(child);
  child.once('exit', () => CHILDREN.delete(child));
  const started = Date.now();
  const ready = await new Promise((resolve, reject) => {
    let buf = '';
    const timer = setTimeout(() => reject(new Error('POC did not become ready in 60s')), 60000);
    child.stdout.on('data', d => {
      buf += d.toString();
      // Only complete lines: the ready line can arrive split across chunks.
      const lines = buf.split('\n');
      buf = lines.pop();
      const line = lines.find(l => l.includes('"poc.ready"'));
      if (line) { clearTimeout(timer); resolve(JSON.parse(line)); }
    });
    child.on('exit', c => reject(new Error('POC exited early with code ' + c)));
  });
  ready.processStartToReadyMs = Date.now() - started;
  return { child, ready };
}
async function stopPoc(p, signal = 'SIGTERM') {
  if (!p || p.child.exitCode !== null) return;
  p.child.kill(signal);
  await new Promise(r => p.child.once('exit', r));
}
const getJson = url => new Promise((resolve, reject) => http.get(url, res => { let b = ''; res.on('data', d => (b += d)); res.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { reject(e); } }); }).on('error', reject));

// ---------- raw SSE consumer ----------
function sseConsume({ seconds, lastEventId, onEvent }) {
  return new Promise((resolve, reject) => {
    const headers = lastEventId ? { 'Last-Event-ID': lastEventId } : {};
    const req = http.get({ host: '127.0.0.1', port: HTTP_PORT, path: '/events', headers }, res => {
      let buf = '', bytes = 0, lastId = null;
      const events = [];
      res.on('data', chunk => {
        bytes += chunk.length;
        buf += chunk.toString();
        let idx;
        while ((idx = buf.indexOf('\n\n')) >= 0) {
          const frame = buf.slice(0, idx); buf = buf.slice(idx + 2);
          const ev = { recvMs: nowEpochMs() };
          for (const line of frame.split('\n')) {
            if (line.startsWith('id: ')) { ev.id = line.slice(4); lastId = ev.id; }
            else if (line.startsWith('event: ')) ev.event = line.slice(7);
            else if (line.startsWith('data: ')) ev.data = JSON.parse(line.slice(6));
          }
          if (ev.event) { events.push(ev); onEvent && onEvent(ev); }
        }
      });
      const done = () => resolve({ events, bytes, lastId });
      setTimeout(() => { req.destroy(); done(); }, seconds * 1000);
      res.on('error', () => {});
    });
    req.on('error', e => (e.code === 'ECONNRESET' ? null : reject(e)));
  });
}

function analyzeSse(r, n, seconds) {
  const ticks = r.events.filter(e => e.event === 'world.tick');
  const lat = ticks.map(e => e.recvMs - e.data.serverTimeUs / 1000);
  let gaps = 0, prev = null, badKeys = new Set(), incomplete = 0;
  for (const e of r.events) {
    if (typeof e.data?.seq === 'number' && e.event !== 'snapshot') {
      if (prev !== null && e.data.seq !== prev + 1) gaps++;
      prev = e.data.seq;
    }
  }
  for (const t of ticks) {
    if (t.data.entities.length !== n) incomplete++;
    for (const s of t.data.entities) for (const k of Object.keys(s)) if (!ALLOWED_TICK_KEYS.includes(k)) badKeys.add(k);
  }
  return {
    ticksPerSecond: r3(ticks.length / seconds), latencyMsP50: r3(pct(lat, 50)), latencyMsP95: r3(pct(lat, 95)), latencyMsMax: r3(Math.max(...lat)),
    bytesPerSecond: Math.round(r.bytes / seconds), avgTickPayloadBytes: ticks.length ? Math.round(r.bytes / ticks.length) : null,
    ticksWithIncompleteEntitySet: incomplete, seqGaps: gaps, nonAllowlistedPayloadKeys: [...badKeys], lifecycleEventsSeen: [...new Set(r.events.map(e => e.event))]
  };
}

// ---------- static server for the existing (local) mode ----------
function startStatic() {
  const map = {
    '/': [path.join(POC, 'client/index.html'), 'text/html'],
    '/vendor/three.min.js': [path.join(REPO, 'public/vendor/three.min.js'), 'text/javascript'],
    '/voxel-characters.js': [path.join(REPO, 'public/voxel-characters.js'), 'text/javascript']
  };
  const srv = http.createServer((req, res) => {
    const hit = map[new URL(req.url, 'http://x').pathname];
    if (!hit) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': hit[1] }); fs.createReadStream(hit[0]).pipe(res);
  });
  return new Promise(r => srv.listen(STATIC_PORT, '127.0.0.1', () => r(srv)));
}

// ---------- Chromium over the DevTools protocol ----------
async function startChrome() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'poc-chrome-'));
  PROFILES.add(profile);
  const child = spawn(CHROME, [
    '--headless=new', `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1280,720', '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding', '--no-sandbox', 'about:blank'
  ], { stdio: 'ignore' });
  CHILDREN.add(child);
  child.once('exit', () => CHILDREN.delete(child));
  for (let i = 0; i < 60; i++) { try { await getJson(`http://127.0.0.1:${CDP_PORT}/json/version`); break; } catch { await sleep(250); } }
  return { child, profile };
}
async function stopChrome(c) {
  c.child.kill('SIGTERM');
  await new Promise(r => c.child.once('exit', r));
  fs.rmSync(c.profile, { recursive: true, force: true });
}
async function openPage(url) {
  const target = await new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: CDP_PORT, path: '/json/new?' + encodeURIComponent(url), method: 'PUT' }, res => { let b = ''; res.on('data', d => (b += d)); res.on('end', () => resolve(JSON.parse(b))); });
    req.on('error', reject); req.end();
  });
  const ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false });
  await new Promise(r => ws.once('open', r));
  let id = 0; const pending = new Map();
  ws.on('message', m => { const msg = JSON.parse(m); if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); } });
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Performance.enable');
  const evaluate = async expr => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
  const metrics = async () => Object.fromEntries((await send('Performance.getMetrics')).result.metrics.map(m => [m.name, m.value]));
  const screenshot = async file => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(file, Buffer.from(r.result.data, 'base64')); };
  const close = async () => { ws.close(); await new Promise(r => http.get(`http://127.0.0.1:${CDP_PORT}/json/close/${target.id}`, res => { res.resume(); res.on('end', r); }).on('error', r)); };
  return { evaluate, metrics, screenshot, close };
}

/** Per-frame smoothness while walking: step-size stats of the first character's rendered position. */
function smoothness(track) {
  const steps = [];
  for (let i = 1; i < track.length; i++) {
    const dt = track[i][0] - track[i - 1][0];
    const d = Math.hypot(track[i][1] - track[i - 1][1], track[i][2] - track[i - 1][2]);
    if (d > 1e-4 && dt > 0) steps.push({ d, v: d / (dt / 1000) });
  }
  const speeds = steps.map(s => s.v);
  const m = mean(speeds);
  const sd = speeds.length ? Math.sqrt(mean(speeds.map(v => (v - m) ** 2))) : null;
  // A "teleport" is a single-frame jump > 0.5 m; smooth interpolation should produce none.
  return { movingFrames: steps.length, maxStepM: r3(Math.max(0, ...steps.map(s => s.d))), meanSpeedMps: r3(m), speedCv: m ? r3(sd / m) : null, jumpsOver0_5m: steps.filter(s => s.d > 0.5).length };
}

async function browserWindow(url, seconds, chrome, shotFile) {
  const page = await openPage(url);
  await sleep(1500);
  const m0 = await page.metrics(); const t0 = Date.now(); const pids = chromePids(chrome.profile); const c0 = sumTicks(pids);
  await sleep(seconds * 1000);
  const m1 = await page.metrics(); const wall = (Date.now() - t0) / 1000; const c1 = sumTicks(pids);
  const b = await page.evaluate('JSON.stringify(window.__bench)').then(JSON.parse);
  if (shotFile) await page.screenshot(shotFile);
  await page.close();
  const frames = b.frameMs.slice(-Math.round(seconds * 30));
  return {
    entitiesRendered: b.created.count, rendererEntityCreationMs: r3(b.created.ms),
    fps: r3(frames.length ? 1000 / mean(frames) : null), frameMsP95: r3(pct(frames, 95)),
    characterUpdateMsMean: r3(mean(b.updateMs)), characterUpdateMsP95: r3(pct(b.updateMs, 95)),
    deliveryLatencyMsP50: r3(pct(b.latencyMs, 50)), deliveryLatencyMsP95: r3(pct(b.latencyMs, 95)),
    seqGaps: b.seqGaps, payloadKeysSeen: Object.keys(b.payloadKeys),
    jsHeapUsedMb: r3(m1.JSHeapUsedSize / 1048576), mainThreadCpuPct: r3(((m1.TaskDuration - m0.TaskDuration) / wall) * 100),
    allChromeProcessesCpuPct: r3(((c1 - c0) / CLK_TCK / wall) * 100), allChromeProcessesRssMb: r3(sumRss(pids)),
    smoothness: smoothness(b.track)
  };
}

// ---------- resilience (N=10) ----------
async function resilience(chrome) {
  const out = {};
  let poc = await startPoc(10);
  await sleep(1500);
  // 1. Resume with Last-Event-ID after a 1 s disconnection: expect replay, no gaps.
  const first = await sseConsume({ seconds: 1 });
  await sleep(1000);
  const resumed = await sseConsume({ seconds: 1, lastEventId: first.lastId });
  const resumedMsg = resumed.events.find(e => e.event === 'resumed');
  const seqs = [first, resumed].flatMap(r => r.events).filter(e => typeof e.data?.seq === 'number' && e.event !== 'snapshot').map(e => e.data.seq);
  const uniq = [...new Set(seqs)].sort((a, b) => a - b);
  let gaps = 0; for (let i = 1; i < uniq.length; i++) if (uniq[i] !== uniq[i - 1] + 1) gaps++;
  out.sseResume = { replayedCount: resumedMsg?.data.replayedCount ?? null, snapshotSentInsteadOfReplay: resumed.events.some(e => e.event === 'snapshot'), seqGapsAcrossReconnect: gaps };
  // 2. Stale epoch: expect resync_required + fresh snapshot.
  const stale = await sseConsume({ seconds: 1, lastEventId: 'epoch-stale:5' });
  out.staleEpoch = { resyncReason: stale.events.find(e => e.event === 'resync_required')?.data.reason ?? null, snapshotDelivered: stale.events.some(e => e.event === 'snapshot') };
  // 3. Hard failure: kill -9 while a browser is connected, restart, measure recovery as seen by the browser.
  const page = await openPage(`http://127.0.0.1:${HTTP_PORT}/?mode=minestom`);
  await sleep(2000);
  const before = await page.evaluate('JSON.stringify({epoch: __bench.epoch, count: __bench.created.count})').then(JSON.parse);
  const killedAt = Date.now();
  await stopPoc(poc, 'SIGKILL');
  await sleep(2000);
  const during = await page.evaluate('JSON.stringify({reconnects: __bench.reconnects})').then(JSON.parse);
  poc = await startPoc(10);
  const restartedReadyAt = Date.now();
  let recoveredAt = null, after = null;
  for (let i = 0; i < 100; i++) {
    after = await page.evaluate('JSON.stringify({epoch: __bench.epoch, count: __bench.created.count, ticks: __bench.ticksReceived})').then(JSON.parse);
    if (after.epoch && after.epoch !== before.epoch) { recoveredAt = Date.now(); break; }
    await sleep(50);
  }
  await sleep(1000);
  const final = await page.evaluate('JSON.stringify({count: __bench.created.count, rendered: window.VoxelCharacterSystem.manager.characters.size})').then(JSON.parse);
  await page.screenshot(path.join(RESULTS, 'recovery-after-restart.png'));
  await page.close();
  out.crashRecovery = {
    epochBefore: before.epoch, epochAfter: after?.epoch, entitiesBefore: before.count, renderedCharactersAfter: final.rendered,
    browserReconnectAttemptsWhileDown: during.reconnects, downtimeMs: restartedReadyAt - killedAt,
    browserResyncAfterServerReadyMs: recoveredAt ? recoveredAt - restartedReadyAt : null,
    duplicateCharacters: final.rendered > 10
  };
  await stopPoc(poc);
  return out;
}

// ---------- main ----------
(async () => {
  if (!CHROME) throw new Error('Chromium not found; set CHROME_BIN');
  const meta = {
    startedAt: new Date().toISOString(), host: { cpus: os.cpus().length, cpuModel: os.cpus()[0].model, totalMemMb: Math.round(os.totalmem() / 1048576), platform: `${os.platform()} ${os.release()}` },
    java: execFileSync('java', ['-version'], { stdio: ['ignore', 'pipe', 'pipe'] }).toString() || 'see stderr',
    chrome: execFileSync(CHROME, ['--version']).toString().trim(), node: process.version, counts: COUNTS, reps: REPS, windowSeconds: WINDOW_S,
    renderer: 'Headless Chromium with SwiftShader (software WebGL): frame rates are CPU-rendered and NOT representative of GPU desktops; compare modes relative to each other only.'
  };
  try { meta.java = execFileSync('bash', ['-c', 'java -version 2>&1 | head -1']).toString().trim(); } catch {}
  const staticSrv = await startStatic();
  const chrome = await startChrome();
  const runs = [];
  try {
    for (let rep = 1; rep <= REPS; rep++) {
      for (const n of COUNTS) {
        console.log(`rep ${rep} N=${n}: Minestom`);
        const poc = await startPoc(n);
        await sleep(1500);
        const metricsAtReady = await getJson(`http://127.0.0.1:${HTTP_PORT}/metrics`);
        const sc0 = procCpuTicks(poc.child.pid), st0 = Date.now();
        const sse = analyzeSse(await sseConsume({ seconds: WINDOW_S }), n, WINDOW_S);
        const sseServerCpuPct = ((procCpuTicks(poc.child.pid) - sc0) / CLK_TCK / ((Date.now() - st0) / 1000)) * 100;
        const bc0 = procCpuTicks(poc.child.pid), bt0 = Date.now();
        const shot = rep === 1 && n === 10 ? path.join(RESULTS, 'minestom-mode-n10.png') : null;
        const browser = await browserWindow(`http://127.0.0.1:${HTTP_PORT}/?mode=minestom`, WINDOW_S, chrome, shot);
        const browserServerCpuPct = ((procCpuTicks(poc.child.pid) - bc0) / CLK_TCK / ((Date.now() - bt0) / 1000)) * 100;
        const m = await getJson(`http://127.0.0.1:${HTTP_PORT}/metrics`);
        const server = {
          bootMs: poc.ready.bootMs, processStartToReadyMs: poc.ready.processStartToReadyMs, entityCreationMs: poc.ready.entityCreationMs,
          cpuPctWithSseConsumer: r3(sseServerCpuPct), cpuPctWithBrowserClient: r3(browserServerCpuPct),
          rssMb: r3(procRssMb(poc.child.pid)), heapUsedMb: r3(m.heapUsedBytes / 1048576), heapCommittedMb: r3(m.heapCommittedBytes / 1048576),
          avgServerTickMs: r3(m.avgServerTickMs), maxServerTickMs: r3(m.maxServerTickMs), maxMovementTaskMs: r3(m.maxMovementTaskMs), rssMbAtReady: r3(metricsAtReady.rssBytes / 1048576), droppedClients: m.droppedClients
        };
        await stopPoc(poc);
        console.log(`rep ${rep} N=${n}: existing (local)`);
        const lshot = rep === 1 && n === 10 ? path.join(RESULTS, 'local-mode-n10.png') : null;
        const existing = await browserWindow(`http://127.0.0.1:${STATIC_PORT}/?mode=local&n=${n}`, WINDOW_S, chrome, lshot);
        console.log(`rep ${rep} N=${n}: existing + constant-speed stepping (control)`);
        const stepped = await browserWindow(`http://127.0.0.1:${STATIC_PORT}/?mode=local&stepped=1&n=${n}`, WINDOW_S, chrome, null);
        runs.push({ rep, n, minestom: { server, sse, browser }, existing: { browser: existing }, existingSteppedControl: { browser: stepped } });
      }
    }
    console.log('resilience checks (N=10)');
    const resil = await resilience(chrome);
    const out = { meta, runs, resilience: resil };
    fs.writeFileSync(path.join(RESULTS, 'benchmark-results.json'), JSON.stringify(out, null, 2));
    console.log('wrote', path.join(RESULTS, 'benchmark-results.json'));
  } finally {
    await stopChrome(chrome);
    staticSrv.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
