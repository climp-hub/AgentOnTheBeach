import './helpers/testEnvironment'; // M0 WS-6: must stay the first import
import { allowSandboxedNativeExecution, NATIVE_BOUNDARY } from './helpers/testEnvironment';
import fs from 'fs';
import os from 'os';
import path from 'path';

// The test environment isolates HOME; Playwright's browsers live in the real user's cache. The native-exec
// guard pins executables by resolving them on PATH when the suite declares them, so add them first.
const browsersDir = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(os.userInfo().homedir, '.cache/ms-playwright');
process.env.PLAYWRIGHT_BROWSERS_PATH = browsersDir;
const browserBins = fs.existsSync(browsersDir)
  ? fs.readdirSync(browsersDir).sort().reverse().flatMap(d => [
      path.join(browsersDir, d, 'chrome-headless-shell-linux64'),
      path.join(browsersDir, d, 'chrome-linux')
    ]).filter(p => fs.existsSync(p))
  : [];
process.env.PATH = [process.env.PATH, ...browserBins].join(':');

allowSandboxedNativeExecution({
  suite: 'settings_playwright',
  executables: ['chrome-headless-shell', 'chrome'],
  operations: 'Playwright check that Settings Center changes take effect, survive reloads and reset',
  writable: ['suite'],
  network: true,
  boundary: NATIVE_BOUNDARY
});

import test from 'node:test';
import assert from 'node:assert/strict';
import type { Browser, BrowserContext, Page } from 'playwright';
import { createIsolatedDataDir } from './helpers/testDataIsolation';

// Own server over an isolated data dir: the test changes the office-wide idle-chill policy.
const testDataDir = createIsolatedDataDir('beach-settings-playwright');
process.env.AGENT_DATA_DIR = testDataDir;

import { OfficeEngine } from '../src/core/OfficeEngine';
import { createServer } from '../src/server/server';

/*
 * Settings Center runtime behaviour in a real browser (needs `npm run build:client`):
 * each change alters what the app actually does, survives a reload, and Reset to Defaults
 * restores both the stored values and the behaviour (client preferences + server policy).
 */
test('Settings Center: runtime effects, persistence and reset', async (t) => {
  const engine = new OfficeEngine();
  const { server } = createServer(engine) as any;
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()));
  const baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;

  t.after(async () => {
    await browser?.close().catch(() => {});
    server.closeAllConnections?.(); // keep-alive/WebSocket sockets would hold server.close() open
    await new Promise<void>(resolve => server.close(() => resolve()));
    engine.stop();
    // Safety net: never let a lingering handle hang the suite after it has reported
    setTimeout(() => process.exit(process.exitCode ?? 0), 3000).unref();
  });

  const { chromium } = await import('playwright');
  let browser: Browser | undefined;
  browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-shader-disk-cache']
  });
  const context: BrowserContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page: Page = await context.newPage();
  const pageErrors: string[] = [];
  page.on('pageerror', e => pageErrors.push(e.message));

  const ready = async () => {
    await page.waitForFunction(() => {
      const w = window as any;
      return w.SettingsRegistry && w.SettingsManager && w.uiStore && /\d/.test(w.uiStore.getState().clock.time);
    }, null, { timeout: 90_000, polling: 500 });
  };
  /** Change a Settings Center control the way a user does (sets it, fires its change/input event). */
  const setControl = (id: string, value: string | boolean) => page.evaluate(([id, value]) => {
    const el = document.getElementById(id as string) as HTMLInputElement;
    if (el.type === 'checkbox') el.checked = value as boolean; else el.value = String(value);
    el.dispatchEvent(new Event(el.type === 'range' ? 'input' : 'change', { bubbles: true }));
  }, [id, value] as const);
  /** What the app is actually doing right now (not just what the controls show). */
  const runtime = () => page.evaluate(() => {
    const w = window as any;
    const root = document.documentElement;
    const nav = document.querySelector('.top-nav') as HTMLElement | null;
    const clock = w.uiStore.getState().clock;
    return {
      theme: root.dataset.theme || 'dark',
      accent: getComputedStyle(root).getPropertyValue('--accent').trim(),
      density: root.dataset.density || 'comfortable',
      navZoom: nav ? getComputedStyle(nav).zoom : null,
      reduceMotionClass: root.classList.contains('reduce-motion'),
      reducedMotionFlag: Boolean(w.__reducedMotion),
      clockTime: clock.time as string,
      clockZone: clock.zone as string,
      pollMs: w.getPollIntervalMs(),
      stored: Object.keys(localStorage).filter(k => k.startsWith('beach_settings_')).sort()
    };
  });
  const serverPolicy = () => page.evaluate(async () => (await (await fetch('/api/workplace/idle-chill')).json()).policy);
  const utcHHMM = () => new Date().toISOString().slice(11, 16);

  await page.goto(baseUrl, { waitUntil: 'load', timeout: 60_000 });
  await ready();

  await t.test('defaults on a fresh browser', async () => {
    const r = await runtime();
    assert.equal(r.theme, 'dark');
    assert.equal(r.density, 'comfortable');
    assert.equal(r.reduceMotionClass, false);
    assert.equal(r.clockZone, 'IST');
    assert.match(r.clockTime, /(AM|PM)$/, '12-hour clock');
    assert.equal(r.pollMs, 10_000);
    assert.deepEqual(r.stored, []);
  });

  await t.test('changes take effect immediately', async () => {
    await page.evaluate(() => (window as any).openSettingsCenter('general'));
    await setControl('setting-opt-timezone', 'UTC');
    await setControl('setting-opt-time-format', '24h');
    await setControl('setting-opt-refresh', '30');
    await setControl('setting-opt-theme', 'sunset');
    await setControl('setting-opt-density', 'compact');
    await setControl('setting-opt-reduced-motion', true);
    await setControl('setting-opt-drawer-memory', false);
    await setControl('setting-opt-volume', '60');
    await setControl('setting-idle-chill', false);
    await page.waitForTimeout(800);

    const r = await runtime();
    assert.equal(r.theme, 'sunset');
    assert.equal(r.accent, '#fbbf24', 'theme colours applied');
    assert.equal(r.density, 'compact');
    assert.equal(r.navZoom, '0.88', 'HUD scaled');
    assert.equal(r.reduceMotionClass, true);
    assert.equal(r.reducedMotionFlag, true, '3D loop sees reduced motion');
    assert.equal(r.clockZone, 'UTC');
    assert.match(r.clockTime, /^⏰ \d\d:\d\d$/, '24-hour clock');
    const shown = r.clockTime.slice(2);
    assert.ok(Math.abs(Number(shown.slice(0, 2)) * 60 + Number(shown.slice(3)) - (Number(utcHHMM().slice(0, 2)) * 60 + Number(utcHHMM().slice(3)))) % 1440 <= 2,
      `clock shows UTC time (${shown} vs ${utcHHMM()})`);
    assert.equal(r.pollMs, 30_000, 'polling cadence follows the setting');
    assert.deepEqual(await serverPolicy(), { enabled: false, afterSeconds: 20 }, 'idle-chill saved on the server');
  });

  await t.test('settings survive a reload', async () => {
    await page.reload({ waitUntil: 'load' });
    await ready();
    const r = await runtime();
    assert.equal(r.theme, 'sunset');
    assert.equal(r.density, 'compact');
    assert.equal(r.reducedMotionFlag, true);
    assert.equal(r.clockZone, 'UTC');
    assert.match(r.clockTime, /^⏰ \d\d:\d\d$/);
    assert.equal(r.pollMs, 30_000);
    await page.evaluate(() => (window as any).openSettingsCenter('workspace'));
    // the idle-chill switch is disabled until the server's policy has been loaded
    await page.waitForFunction(() => !(document.getElementById('setting-idle-chill') as HTMLInputElement).disabled, null, { timeout: 15_000 });
    const controls = await page.evaluate(() => ({
      theme: (document.getElementById('setting-opt-theme') as HTMLSelectElement).value,
      volume: (document.getElementById('setting-opt-volume') as HTMLInputElement).value,
      drawer: (document.getElementById('setting-opt-drawer-memory') as HTMLInputElement).checked,
      idleChill: (document.getElementById('setting-idle-chill') as HTMLInputElement).checked
    }));
    assert.deepEqual(controls, { theme: 'sunset', volume: '60', drawer: false, idleChill: false }, 'controls show the saved values');
  });

  await t.test('Reset to defaults restores stored values and behaviour', async () => {
    await page.evaluate(() => (window as any).resetSettingsDefaults());
    await page.waitForTimeout(1000);
    const r = await runtime();
    assert.deepEqual(r.stored, [], 'stored preferences removed');
    assert.equal(r.theme, 'dark');
    assert.equal(r.accent, '#38bdf8');
    assert.equal(r.density, 'comfortable');
    assert.equal(r.navZoom, '1');
    assert.equal(r.reduceMotionClass, false);
    assert.equal(r.reducedMotionFlag, false);
    assert.equal(r.clockZone, 'IST');
    assert.match(r.clockTime, /(AM|PM)$/);
    assert.equal(r.pollMs, 10_000);
    assert.deepEqual(await serverPolicy(), { enabled: true, afterSeconds: 20 }, 'server policy reset');
    const theme = await page.evaluate(() => (document.getElementById('setting-opt-theme') as HTMLSelectElement).value);
    assert.equal(theme, 'dark', 'controls reset');

    await page.reload({ waitUntil: 'load' });
    await ready();
    const after = await runtime();
    assert.equal(after.theme, 'dark', 'reset survives reload');
    assert.equal(after.clockZone, 'IST');
  });

  await t.test('no page errors', () => {
    const fatal = pageErrors.filter(e => !/ReadPixels|thickness|WebGL/i.test(e));
    assert.deepEqual(fatal, []);
  });
});
