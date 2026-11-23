/**
 * Shared, safe QA environment for browser-based checks of the real application.
 *
 * Paid AI execution is impossible:
 *  - isolated copy of data/ (credentials.enc.json and provider_connections.json excluded),
 *    model routing premium execution disabled (allowPremiumModels=false);
 *  - PATH contains only `node` (claude / opencode / agy CLIs cannot be found);
 *  - provider API keys blanked, base URLs pointed at a closed local port (.env cannot override);
 *  - server bound to 127.0.0.1; server and Chromium run in their own process groups and are
 *    killed, with every temp directory removed, when the calling process exits.
 */
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { seedFixtureData } from './fixtureData.mjs';

export const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const require = createRequire(path.join(REPO, 'package.json'));
const WebSocket = require('ws');

const children = new Set();
const tmpDirs = new Set();
export function cleanupAll() {
  for (const c of children) { try { process.kill(-c.pid, 'SIGKILL'); } catch {} try { c.kill('SIGKILL'); } catch {} }
  children.clear();
  for (const d of tmpDirs) { try { fs.rmSync(d, { recursive: true, force: true }); } catch {} }
  tmpDirs.clear();
}
process.on('exit', cleanupAll);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { cleanupAll(); process.exit(130); });

export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const getJson = url => new Promise((res, rej) => http.get(url, r => { let b = ''; r.on('data', d => (b += d)); r.on('end', () => { try { res(JSON.parse(b)); } catch (e) { rej(e); } }); }).on('error', rej));

export function findChrome() {
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;
  const base = path.join(os.homedir(), '.cache/ms-playwright');
  return fs.readdirSync(base).filter(d => d.startsWith('chromium-')).map(d => path.join(base, d, 'chrome-linux64/chrome')).find(fs.existsSync);
}

// BUG-001: the server requires a session token for state-changing API calls; the QA server is
// started with an explicit token so QA scripts can send it (the browser UI receives it via meta tag).
const qaSessionToken = crypto.randomBytes(32).toString('base64url');
export function getQaSessionToken() { return qaSessionToken; }

export async function startSafeServer(port) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-data-')); tmpDirs.add(dataDir);
  seedFixtureData(dataDir); // M0 WS-6: versioned fixtures only, never the live data/ directory
  const routing = path.join(dataDir, 'model_routing.json');
  if (fs.existsSync(routing)) {
    const p = JSON.parse(fs.readFileSync(routing, 'utf8'));
    p.budget = { ...(p.budget || {}), allowPremiumModels: false };
    fs.writeFileSync(routing, JSON.stringify(p, null, 2));
  }
  const binDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-bin-')); tmpDirs.add(binDir);
  fs.symlinkSync(process.execPath, path.join(binDir, 'node'));
  const env = {
    PATH: binDir, HOME: os.homedir(), PORT: String(port), HOST: '127.0.0.1', AGENT_DATA_DIR: dataDir,
    // WS6-F1: workspace artifacts and the design-decisions log stay inside the temporary QA data dir.
    AGENT_WORKSPACE_DIR: path.join(dataDir, 'workspace'), DESIGN_DECISIONS_DOC_PATH: path.join(dataDir, 'DESIGN_DECISIONS.md'),
    INTEGRATION_SECRET_KEY: 'qa-isolated-key', OFFICE_SESSION_TOKEN: qaSessionToken, OPENAI_API_KEY: '', OPENAI_BASE_URL: 'http://127.0.0.1:9',
    OLLAMA_BASE_URL: 'http://127.0.0.1:9', ANTHROPIC_API_KEY: '', GEMINI_API_KEY: '', GOOGLE_API_KEY: ''
  };
  const child = spawn(process.execPath, [path.join(REPO, 'node_modules/tsx/dist/cli.mjs'), 'src/index.ts'], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  children.add(child);
  let log = '';
  child.stdout.on('data', d => (log += d)); child.stderr.on('data', d => (log += d));
  for (let i = 0; i < 120; i++) { try { await getJson(`http://127.0.0.1:${port}/api/status`); return {
    url: `http://127.0.0.1:${port}/`,
    log: () => log,
    close: () => stopChild(child)
  }; } catch { await sleep(500); } }
  throw new Error('QA server did not start:\n' + log.slice(-2000));
}

/** Starts headless Chromium (SwiftShader). Returns a factory for CDP-controlled pages. */
export async function startChrome(cdpPort, { width = 1440, height = 900 } = {}) {
  const chrome = findChrome();
  if (!chrome) throw new Error('Chromium not found (set CHROME_BIN)');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-chrome-')); tmpDirs.add(profile);
  const child = spawn(chrome, ['--headless=new', `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--window-size=${width},${height}`, '--hide-scrollbars=false',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--no-sandbox', 'about:blank'], { stdio: 'ignore', detached: true });
  children.add(child);
  let ready = false;
  for (let i = 0; i < 120; i++) {
    try {
      await getJson(`http://127.0.0.1:${cdpPort}/json/version`);
      ready = true;
      break;
    } catch {
      await sleep(250);
    }
  }
  if (!ready) throw new Error(`Chromium CDP on port ${cdpPort} did not become ready in 30s`);

  async function openPage(url) {
    const target = await new Promise((res, rej) => { const q = http.request({ host: '127.0.0.1', port: cdpPort, path: '/json/new?' + encodeURIComponent(url), method: 'PUT' }, r => { let b = ''; r.on('data', d => (b += d)); r.on('end', () => res(JSON.parse(b))); }); q.on('error', rej); q.end(); });
    const ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 512 * 1024 * 1024 });
    await new Promise(r => ws.once('open', r));
    let id = 0; const pending = new Map();
    ws.on('message', m => { const msg = JSON.parse(m); if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); } });
    const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    const evaluate = async expr => {
      const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.result?.exceptionDetails) throw new Error('Page eval failed: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 600));
      return r.result?.result?.value;
    };
    /** CSS viewport + device scale factor. Browser zoom Z at window W×H == viewport (W/Z)×(H/Z) at DSF Z. */
    const setViewport = (w, h, dsf = 1) => send('Emulation.setDeviceMetricsOverride', { width: Math.round(w), height: Math.round(h), deviceScaleFactor: dsf, mobile: false });
    const screenshot = async file => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(r.result.data, 'base64')); return file; };
    const close = () => ws.close();
    return { send, evaluate, setViewport, screenshot, close };
  }
  return { openPage, close: () => stopChild(child) };
}

function stopChild(child) {
  if (!child || !children.has(child)) return;
  try { process.kill(-child.pid, 'SIGKILL'); } catch {}
  try { child.kill('SIGKILL'); } catch {}
  children.delete(child);
}

/** Waits until the app's agents and character system are loaded. */
export async function waitForApp(page, minAgents = 6) {
  for (let i = 0; i < 120; i++) {
    const n = await page.evaluate('(window.agentMeshes && window.VoxelCharacterSystem) ? agentMeshes.size : 0').catch(() => 0);
    if (n >= minAgents) return n;
    await sleep(500);
  }
  throw new Error('App did not finish loading agents');
}
