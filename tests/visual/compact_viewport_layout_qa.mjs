#!/usr/bin/env node
/**
 * Compact Viewport Layout QA — Responsive Overlay / HUD Collision Audit.
 *
 * Measures the real rendered geometry of every persistent campus surface (header, roster,
 * telemetry stream, chat, camera controls, proximity dock, first-person HUD, vitals inspector)
 * at 320px / 768px / 1280px (plus a short-landscape stress case), and reports:
 *   - per-surface rect, visibility, z-index, pointer-events
 *   - pairwise overlap area between surfaces that are simultaneously visible
 *   - out-of-viewport / clipped surfaces
 *   - pointer capture probes (what element actually receives the click at each sample point)
 *   - design-token presence for the z-index + spacing scale
 *
 * Usage:
 *   node tests/visual/compact_viewport_layout_qa.mjs --label before --out docs/compact-viewport-layout/qa/before
 *   node tests/visual/compact_viewport_layout_qa.mjs --label after  --out docs/compact-viewport-layout/qa/after
 *
 * Exit code 0 always (measurement tool); pass/fail gating lives in tests/phaseResponsive_panel_layout.test.ts.
 */
import fs from 'node:fs';
import path from 'node:path';
import { startSafeServer, startChrome, waitForApp, sleep } from './lib/safeQaEnvironment.mjs';

const PORT = Number(process.env.QA_PORT || 3110);
const CDP = Number(process.env.QA_CDP || 9350);

const argv = process.argv.slice(2);
const readArg = (name, fallback) => {
  const i = argv.indexOf(name);
  return i !== -1 && argv[i + 1] ? argv[i + 1] : fallback;
};
const LABEL = readArg('--label', 'current');
const OUT = path.resolve(readArg('--out', `docs/compact-viewport-layout/qa/${LABEL}`));

const VIEWPORTS = [
  { w: 320, h: 568, name: '320', role: 'compact-phone' },
  { w: 768, h: 1024, name: '768', role: 'tablet-breakpoint' },
  { w: 1280, h: 800, name: '1280', role: 'desktop-small' },
  { w: 640, h: 360, name: '640-short', role: 'short-landscape-stress' }
];

const SURFACES = [
  { key: 'top-nav', sel: '.top-nav', role: 'controls/header' },
  { key: 'agent-drawer', sel: '#agent-drawer', role: 'roster' },
  { key: 'telemetry-drawer', sel: '#telemetry-drawer', role: 'stream' },
  { key: 'slack-drawer', sel: '#slack-drawer', role: 'chat' },
  { key: 'camera-bar', sel: '.camera-bar', role: 'controls/camera' },
  { key: 'proximity-dock', sel: '#proximity-hints-dock', role: 'context-hints' },
  { key: 'speech-bubble', sel: '#speech-bubble', role: 'speech' },
  { key: 'fp-exit-hud', sel: '#fp-exit-hud', role: 'fp-hud' },
  { key: 'fp-interaction-hud', sel: '#fp-interaction-hud', role: 'fp-hud' },
  { key: 'fp-crosshair', sel: '#fp-crosshair', role: 'fp-hud' },
  { key: 'more-menu', sel: '#more-menu-dropdown', role: 'dropdown' },
  { key: 'employee-inspector', sel: '#employee-inspector-modal', role: 'vitals-inspector' },
  { key: 'task-inspector', sel: '#task-inspector-modal', role: 'task-board' },
  { key: 'command-palette', sel: '#command-palette-modal', role: 'command-palette' },
  { key: 'settings-center', sel: '#settings-center-modal', role: 'settings' }
];

const AUDIT_FN = `(() => {
  const SURFACES = ${JSON.stringify(SURFACES)};
  const vw = window.innerWidth, vh = window.innerHeight;
  const overlapArea = (a, b) => {
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return w > 0 && h > 0 ? Math.round(w * h) : 0;
  };
  const surfaces = [];
  for (const s of SURFACES) {
    const el = document.querySelector(s.sel);
    if (!el) { surfaces.push({ key: s.key, role: s.role, exists: false }); continue; }
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const rect = { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
    const onScreen = rect.right > 0 && rect.left < vw && rect.bottom > 0 && rect.top < vh;
    const painted = cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity || '1') > 0.05;
    const intercepts = painted && cs.pointerEvents !== 'none' && rect.width > 0 && rect.height > 0;
    surfaces.push({
      key: s.key, role: s.role, exists: true, rect,
      display: cs.display, visibility: cs.visibility, opacity: Number(cs.opacity),
      pointerEvents: cs.pointerEvents, zIndex: cs.zIndex, position: cs.position,
      classes: el.className && typeof el.className === 'string' ? el.className : '',
      painted, onScreen, intercepts,
      visible: painted && onScreen && intercepts
    });
  }
  const vis = surfaces.filter(s => s.visible);
  const pairs = [];
  for (let i = 0; i < vis.length; i++) {
    for (let j = i + 1; j < vis.length; j++) {
      const area = overlapArea(vis[i].rect, vis[j].rect);
      if (area > 0) {
        const covering = (parseInt(vis[j].zIndex) || 0) >= (parseInt(vis[i].zIndex) || 0) ? vis[j].key : vis[i].key;
        pairs.push({ a: vis[i].key, b: vis[j].key, areaPx: area, covering });
      }
    }
  }
  // Out-of-viewport surfaces (clipped / overflowing)
  const outOfBounds = vis.filter(s => s.rect.left < -1 || s.rect.right > vw + 1 || s.rect.top < -1 || s.rect.bottom > vh + 1)
    .map(s => ({ key: s.key, rect: s.rect }));

  // Pointer capture probes: elementFromPoint across a 5x4 grid (canvas click-through proof)
  const probes = [];
  const rows = 4, cols = 5;
  for (let ry = 0; ry < rows; ry++) {
    for (let cx = 0; cx < cols; cx++) {
      const x = Math.round((cx + 0.5) * vw / cols);
      const y = Math.round((ry + 0.5) * vh / rows);
      const el = document.elementFromPoint(x, y);
      let id = '', cls = '';
      if (el) {
        id = el.id || '';
        cls = typeof el.className === 'string' ? el.className : '';
      }
      const owner = (() => {
        let n = el;
        while (n && n !== document.body) {
          if (n.id && SURFACES.some(s => '#' + n.id === s.sel)) return '#' + n.id;
          if (typeof n.className === 'string') {
            if (n.classList.contains('top-nav')) return '.top-nav';
            if (n.classList.contains('camera-bar')) return '.camera-bar';
            if (n.classList.contains('modal')) return '.modal';
            if (n.classList.contains('slack-drawer')) return '#slack-drawer';
            if (n.classList.contains('side-panel')) return '#agent-drawer';
            if (n.classList.contains('right-panel')) return '#telemetry-drawer';
          }
          if (n.id === 'canvas-container') return '#canvas-container';
          n = n.parentElement;
        }
        return el ? (el.tagName || 'none') : 'none';
      })();
      probes.push({ x, y, owner, id, cls: cls.slice(0, 60) });
    }
  }

  const navEl = document.querySelector('.top-nav');
  const navRect = navEl ? navEl.getBoundingClientRect() : null;
  const navVar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-height')) || 0;
  const rootStyles = getComputedStyle(document.documentElement);
  const tokenNames = ['--z-canvas','--z-hud','--z-panel','--z-drawer','--z-popover','--z-modal','--z-toast','--space-1','--space-2','--space-3','--space-4','--panel-inset','--sheet-max-h','--compact-bp','--short-bp'];
  const tokens = {};
  for (const t of tokenNames) tokens[t] = rootStyles.getPropertyValue(t).trim();

  return {
    viewport: { w: vw, h: vh },
    nav: navRect ? { height: Math.round(navRect.height), navVar: Math.round(navVar), delta: Math.round(Math.abs(navRect.height - navVar)) } : null,
    surfaces, pairs, outOfBounds, probes, tokens,
    horizontalOverflow: document.documentElement.scrollWidth > vw + 1,
    docWidth: document.documentElement.scrollWidth
  };
})()`;

function summarize(audit) {
  const visible = audit.surfaces.filter(s => s.visible).map(s => s.key);
  const significant = audit.pairs.filter(p => p.areaPx > 24);
  const owners = new Set(audit.probes.map(p => p.owner));
  return {
    viewport: audit.viewport.name,
    visible,
    overlapPairs: significant,
    outOfBounds: audit.outOfBounds,
    navDelta: audit.nav ? audit.nav.delta : null,
    canvasProbeHits: [...owners].filter(o => o === '#canvas-container').length,
    probeOwners: [...owners],
    horizontalOverflow: audit.horizontalOverflow
  };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = await startSafeServer(PORT);
  const chrome = await startChrome(CDP, { width: 1280, height: 800 });
  const page = await chrome.openPage(server.url);

  const report = { label: LABEL, generatedAt: new Date().toISOString(), viewports: [], scenarios: [] };

  try {
    await waitForApp(page);
    await sleep(2500);

    for (const vp of VIEWPORTS) {
      await page.setViewport(vp.w, vp.h, 1.0);
      await sleep(900);

      // --- Scenario A: default load state -------------------------------------------------
      const defaultAudit = JSON.parse(await page.evaluate(`JSON.stringify(${AUDIT_FN})`));
      defaultAudit.viewport = { ...defaultAudit.viewport, name: vp.name, role: vp.role };
      const shotA = path.join(OUT, `${LABEL}-${vp.name}-default.png`);
      await page.screenshot(shotA);
      report.scenarios.push({ viewport: vp.name, scenario: 'default', screenshot: shotA, audit: defaultAudit, summary: summarize(defaultAudit) });

      // --- Scenario B: roster + chat both requested (compact mutual-exclusion stress) -----
      await page.evaluate(`(() => {
        try {
          if (typeof agentDrawerOpen !== 'undefined' && !agentDrawerOpen) toggleAgentDrawer();
        } catch (e) {}
        try { if (typeof isSlackOpen !== 'undefined' && !isSlackOpen) toggleSlackDrawer(); } catch (e) {}
      })()`);
      await sleep(700);
      const stressAudit = JSON.parse(await page.evaluate(`JSON.stringify(${AUDIT_FN})`));
      stressAudit.viewport = { ...stressAudit.viewport, name: vp.name, role: vp.role };
      const shotB = path.join(OUT, `${LABEL}-${vp.name}-roster-chat.png`);
      await page.screenshot(shotB);
      report.scenarios.push({ viewport: vp.name, scenario: 'roster+chat', screenshot: shotB, audit: stressAudit, summary: summarize(stressAudit) });

      // --- Scenario C: vitals inspector (employee dossier) open --------------------------
      await page.evaluate(`(() => {
        try { if (typeof isSlackOpen !== 'undefined' && isSlackOpen) toggleSlackDrawer(); } catch (e) {}
        const ids = Array.from(agentMeshes ? agentMeshes.keys() : []);
        if (ids.length && typeof openEmployeeInspector === 'function') openEmployeeInspector(ids[0]);
      })()`);
      await sleep(700);
      const vitalsAudit = JSON.parse(await page.evaluate(`JSON.stringify(${AUDIT_FN})`));
      vitalsAudit.viewport = { ...vitalsAudit.viewport, name: vp.name, role: vp.role };
      const shotC = path.join(OUT, `${LABEL}-${vp.name}-vitals.png`);
      await page.screenshot(shotC);
      report.scenarios.push({ viewport: vp.name, scenario: 'vitals', screenshot: shotC, audit: vitalsAudit, summary: summarize(vitalsAudit) });

      // --- Reset to a clean state before the next viewport -------------------------------
      await page.evaluate(`(() => {
        try { const m = document.getElementById('employee-inspector-modal'); if (m) m.style.display = 'none'; } catch (e) {}
        try { if (typeof isSlackOpen !== 'undefined' && isSlackOpen) toggleSlackDrawer(); } catch (e) {}
        try { if (typeof agentDrawerOpen !== 'undefined' && agentDrawerOpen) toggleAgentDrawer(); } catch (e) {}
      })()`);
      await sleep(300);
    }
  } finally {
    const jsonPath = path.join(OUT, `${LABEL}-report.json`);
    fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2));
    console.log(`Report: ${jsonPath}`);
    for (const s of report.scenarios) {
      console.log(`[${s.viewport} / ${s.scenario}] visible=${s.summary.visible.join(',') || '(none)'}`);
      if (s.summary.overlapPairs.length) console.log(`   overlaps: ${JSON.stringify(s.summary.overlapPairs)}`);
      if (s.summary.outOfBounds.length) console.log(`   outOfBounds: ${JSON.stringify(s.summary.outOfBounds.map(o => o.key))}`);
      console.log(`   navDelta=${s.summary.navDelta} overflowX=${s.summary.horizontalOverflow} probeOwners=${s.summary.probeOwners.join('|')}`);
    }
    try { page.close(); } catch {}
    try { chrome.close?.(); } catch {}
    try { server.close?.(); } catch {}
    process.exit(0);
  }
})();
