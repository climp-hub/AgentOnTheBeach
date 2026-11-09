#!/usr/bin/env node
/**
 * Environment screenshots of the REAL scene (Assignment 04), safe QA environment (no paid AI possible).
 *
 *   node tests/visual/environment_shots.mjs <label> [outputDir]
 *
 * Agents are staged by placing them at the production routineDestinations (target and position set
 * together, server routine polling suppressed) so each area is shown with agents where the app sends
 * them. Each shot waits for real frames to render (software GL, ~1 FPS).
 */
import path from 'node:path';
import { startSafeServer, startChrome, waitForApp, sleep, REPO } from './lib/safeQaEnvironment.mjs';

const LABEL = process.argv[2] || 'before';
const OUT = path.resolve(process.argv[3] || path.join(REPO, 'docs/environment-ui-stabilization/qa/environment'));
const PORT = 3102, CDP = 9336;

const SHOTS = [
  { name: 'volleyball', dest: 'volleyball', cam: [[-24, 7, 34], [-24, 2, 22]] },
  { name: 'campfire', dest: 'campfire', cam: [[12, 7, 22], [19, 2.2, 13]] },
  { name: 'pier-standup', dest: 'pier_standup', cam: [[10, 8, 26], [0, 2.5, 18]] },
  { name: 'pier-edge', dest: 'pier_edge', cam: [[9, 7, 32], [0, 2.5, 26]] },
  { name: 'collab-table', dest: 'collab_table', cam: [[0, 7, 13], [0, 2.8, 3.8]] },
  { name: 'tiki-bar-lounge', dest: 'tiki_bar', cam: [[30, 9, 26], [22, 2.5, 12]] },
  { name: 'beach-exit', dest: 'beach_exit', cam: [[8, 6, 42], [0, 2, 35]] },
  { name: 'workstations', dest: 'workstation', cam: [[0, 10, 16], [0, 2.8, 0]] },
  { name: 'designer-desk', dest: 'workstation', cam: [[17, 7, 12], [20, 2.8, 3]] }
];

(async () => {
  const server = await startSafeServer(PORT);
  const chrome = await startChrome(CDP, { width: 1280, height: 760 });
  const page = await chrome.openPage(server.url);
  try {
    await page.setViewport(1280, 760, 1);
    await waitForApp(page);
    await sleep(5000);
    // Hide side panels for an unobstructed world view; suppress server routine shifts while staging.
    await page.evaluate(`(() => {
      window.handleRoutineShift = function () {};
      for (const sel of ['#agent-drawer', '#telemetry-drawer']) document.querySelectorAll(sel).forEach(el => el.style.visibility = 'hidden');
      return true;
    })()`);
    for (const s of SHOTS) {
      await page.evaluate(`(() => {
        agentMeshes.forEach(e => {
          const p = routineDestinations[${JSON.stringify(s.dest)}](e);
          if (!p) return;
          e.targetPos.copy(p); e.group.position.copy(p);
          if (e.voxelChar) { e.voxelChar.setTargetPosition(p); e.voxelChar._isMovingLocomotion = false; }
        });
        camera.position.set(...${JSON.stringify(s.cam[0])}); controls.target.set(...${JSON.stringify(s.cam[1])}); controls.update();
        return true;
      })()`);
      await sleep(4500);
      await page.screenshot(path.join(OUT, `${s.name}-${LABEL}.png`));
      console.log('captured', s.name);
    }
  } finally {
    page.close();
  }
})().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
