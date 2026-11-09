#!/usr/bin/env node
/**
 * Visual QA verification for Assignment 05 (Autonomous Workplace Behavior).
 * Stages and captures autonomous workplace behaviors across multiple viewports:
 * - Workstations & deep focus
 * - Inter-colleague social dialogue & facing orientation
 * - Tiki Bar recreation & beverages
 * - Ocean Lounge & campfire gathering
 * - Beach volleyball match & court positioning
 * - Conference room meeting assembly
 * - Multi-viewport responsiveness (Desktop, Laptop, Tablet)
 */
import path from 'node:path';
import fs from 'node:fs';
import { startSafeServer, startChrome, waitForApp, sleep, REPO } from './lib/safeQaEnvironment.mjs';

const OUT_DIR = path.resolve(REPO, 'docs/autonomous-workplace/qa');
if (!fs.existsSync(OUT_DIR)) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

const PORT = 3108;
const CDP = 9342;

(async () => {
  console.log('🚀 Starting safe QA server on port', PORT);
  const server = await startSafeServer(PORT);
  console.log('🌐 Starting Chrome headless CDP on port', CDP);
  const chrome = await startChrome(CDP, { width: 1920, height: 1080 });
  const page = await chrome.openPage(server.url);

  try {
    await page.setViewport(1920, 1080, 1);
    await waitForApp(page);
    await sleep(6000);

    // Suppress background polling resets during staging
    await page.evaluate(`(() => {
      window.__suppressShift = true;
      return true;
    })()`);

    // =========================================================================
    // Capture 1: Desktop Working at Desks (1920x1080)
    // =========================================================================
    console.log('📸 Capturing Scene 1: Desktop Working at Desks...');
    await page.evaluate(`(() => {
      agentMeshes.forEach(entry => {
        const chair = entry.chairPos || entry.deskPos;
        if (chair) {
          entry.group.position.copy(chair);
          entry.targetPos.copy(chair);
          entry.agent.status = 'busy';
          const targetFacing = entry.deskRot !== undefined ? entry.deskRot + Math.PI : Math.PI;
          entry.group.rotation.y = targetFacing;
          if (entry.voxelChar) {
            entry.voxelChar.setTargetPosition(chair);
            entry.voxelChar.setTargetRotation(targetFacing);
            entry.voxelChar.setState('typing');
            entry.voxelChar.setHandItemVisible(false);
          }
        }
      });
      camera.position.set(0, 8.5, 14);
      controls.target.set(0, 2.8, 0);
      controls.update();
      return true;
    })()`);
    await sleep(4000);
    await page.screenshot(path.join(OUT_DIR, '01_desktop_working_at_desks.png'));

    // =========================================================================
    // Capture 2: Desktop Socializing Dialogue & Facing (1920x1080)
    // =========================================================================
    console.log('📸 Capturing Scene 2: Desktop Socializing Dialogue...');
    await page.evaluate(`(() => {
      const devon = agentMeshes.get('dev-devon');
      const chloe = agentMeshes.get('qa-chloe');
      if (devon && chloe) {
        devon.group.position.set(-0.8, 2.8, 3.8);
        chloe.group.position.set(0.8, 2.8, 3.8);
        devon.targetPos.copy(devon.group.position);
        chloe.targetPos.copy(chloe.group.position);

        devon.group.lookAt(chloe.group.position.x, devon.group.position.y, chloe.group.position.z);
        chloe.group.lookAt(devon.group.position.x, chloe.group.position.y, devon.group.position.z);

        if (devon.voxelChar) {
          devon.voxelChar.setState('talking');
          devon.voxelChar.setHandItemVisible(true);
        }
        if (chloe.voxelChar) {
          chloe.voxelChar.setState('talking');
          chloe.voxelChar.setHandItemVisible(true);
        }

        showSpeechBubble('Devon Vance ☕', 'Hey Chloe! Test coverage on the cache module hit 100%. Ready for the release!', devon.group.position);
      }
      camera.position.set(0, 4.8, 8.2);
      controls.target.set(0, 2.8, 3.8);
      controls.update();
      return true;
    })()`);
    await sleep(4000);
    await page.screenshot(path.join(OUT_DIR, '02_desktop_socializing_dialogue.png'));

    // =========================================================================
    // Capture 3: Desktop Tiki Bar Recreation & Beverages (1920x1080)
    // =========================================================================
    console.log('📸 Capturing Scene 3: Desktop Tiki Bar Recreation...');
    await page.evaluate(`(() => {
      const alex = agentMeshes.get('lead-alex');
      const marcus = agentMeshes.get('lead-marcus');
      const mira = agentMeshes.get('ops-mira');

      if (alex) {
        alex.group.position.set(14.5, 2.5, 4.8);
        alex.targetPos.copy(alex.group.position);
        alex.group.rotation.y = -Math.PI / 2;
        if (alex.voxelChar) { alex.voxelChar.setState('coffee_break'); alex.voxelChar.setHandItemVisible(true); }
      }
      if (marcus) {
        marcus.group.position.set(16.0, 2.5, 4.8);
        marcus.targetPos.copy(marcus.group.position);
        marcus.group.rotation.y = -Math.PI / 2;
        if (marcus.voxelChar) { marcus.voxelChar.setState('coffee_break'); marcus.voxelChar.setHandItemVisible(true); }
      }
      if (mira) {
        mira.group.position.set(13.5, 2.5, 3.5);
        mira.targetPos.copy(mira.group.position);
        mira.group.rotation.y = 0;
        if (mira.voxelChar) { mira.voxelChar.setState('idle'); mira.voxelChar.setHandItemVisible(true); }
      }

      showSpeechBubble('Alex Chen 🍺', 'Chilling at the Tiki bar with a cold craft IPA!', alex.group.position);
      camera.position.set(22, 5.8, 11);
      controls.target.set(16, 2.5, 4.8);
      controls.update();
      return true;
    })()`);
    await sleep(4000);
    await page.screenshot(path.join(OUT_DIR, '03_desktop_tiki_bar_recreation.png'));

    // =========================================================================
    // Capture 4: Desktop Lounge & Campfire Gathering (1920x1080)
    // =========================================================================
    console.log('📸 Capturing Scene 4: Desktop Lounge & Campfire Gathering...');
    await page.evaluate(`(() => {
      const elena = agentMeshes.get('lead-elena');
      const leo = agentMeshes.get('res-leo');
      const zara = agentMeshes.get('res-zara');

      if (elena) {
        elena.group.position.set(17.3, 2.5, 14.7);
        elena.targetPos.copy(elena.group.position);
        elena.group.lookAt(19, 2.5, 13);
        if (elena.voxelChar) { elena.voxelChar.setState('coffee_break'); elena.voxelChar.setHandItemVisible(true); }
      }
      if (leo) {
        leo.group.position.set(20.7, 2.5, 14.7);
        leo.targetPos.copy(leo.group.position);
        leo.group.lookAt(19, 2.5, 13);
        if (leo.voxelChar) { leo.voxelChar.setState('idle'); leo.voxelChar.setHandItemVisible(true); }
      }
      if (zara) {
        zara.group.position.set(19.0, 2.5, 10.6);
        zara.targetPos.copy(zara.group.position);
        zara.group.lookAt(19, 2.5, 13);
        if (zara.voxelChar) { zara.voxelChar.setState('coffee_break'); zara.voxelChar.setHandItemVisible(true); }
      }

      camera.position.set(13, 6.2, 19);
      controls.target.set(19, 2.5, 13);
      controls.update();
      return true;
    })()`);
    await sleep(4000);
    await page.screenshot(path.join(OUT_DIR, '04_desktop_lounge_campfire.png'));

    // =========================================================================
    // Capture 5: Desktop Beach Volleyball Match (1920x1080)
    // =========================================================================
    console.log('📸 Capturing Scene 5: Desktop Beach Volleyball Match...');
    await page.evaluate(`(() => {
      const pWest1 = agentMeshes.get('dev-devon');
      const pWest2 = agentMeshes.get('ops-mira');
      const pEast1 = agentMeshes.get('worker-designer');
      const pEast2 = agentMeshes.get('qa-chloe');

      if (pWest1) {
        pWest1.group.position.set(-26.0, 2.0, 21.0);
        pWest1.group.lookAt(-24, 2.0, 21.0);
        if (pWest1.voxelChar) pWest1.voxelChar.setState('idle');
      }
      if (pWest2) {
        pWest2.group.position.set(-28.0, 2.0, 23.5);
        pWest2.group.lookAt(-24, 2.0, 23.5);
        if (pWest2.voxelChar) pWest2.voxelChar.setState('idle');
      }
      if (pEast1) {
        pEast1.group.position.set(-22.0, 2.0, 21.0);
        pEast1.group.lookAt(-24, 2.0, 21.0);
        if (pEast1.voxelChar) pEast1.voxelChar.setState('idle');
      }
      if (pEast2) {
        pEast2.group.position.set(-20.5, 2.0, 23.5);
        pEast2.group.lookAt(-24, 2.0, 23.5);
        if (pEast2.voxelChar) pEast2.voxelChar.setState('idle');
      }

      if (typeof vBall !== 'undefined' && vBall) {
        vBall.position.set(-24.0, 3.8, 22.0); // Ball high over net
      }

      showSpeechBubble('Team West 🏐', 'Spike incoming!', pWest1.group.position);
      camera.position.set(-24, 6.5, 34);
      controls.target.set(-24, 2.0, 22);
      controls.update();
      return true;
    })()`);
    await sleep(4000);
    await page.screenshot(path.join(OUT_DIR, '05_desktop_beach_volleyball.png'));

    // =========================================================================
    // Capture 6: Desktop Executive Boardroom Meeting (1920x1080)
    // =========================================================================
    console.log('📸 Capturing Scene 6: Desktop Executive Boardroom Meeting...');
    await page.evaluate(`(() => {
      const ava = agentMeshes.get('mgr-ava');
      const alex = agentMeshes.get('lead-alex');
      const elena = agentMeshes.get('lead-elena');
      const marcus = agentMeshes.get('lead-marcus');

      if (ava) {
        ava.group.position.set(18, 2.8, -9.8);
        ava.group.rotation.y = Math.PI;
        if (ava.voxelChar) ava.voxelChar.setState('meeting');
      }
      if (alex) {
        alex.group.position.set(16.2, 2.8, -12.8);
        alex.group.rotation.y = Math.PI / 2;
        if (alex.voxelChar) alex.voxelChar.setState('meeting');
      }
      if (elena) {
        elena.group.position.set(19.8, 2.8, -12.8);
        elena.group.rotation.y = -Math.PI / 2;
        if (elena.voxelChar) elena.voxelChar.setState('meeting');
      }
      if (marcus) {
        marcus.group.position.set(16.2, 2.8, -11.2);
        marcus.group.rotation.y = Math.PI / 2;
        if (marcus.voxelChar) marcus.voxelChar.setState('meeting');
      }

      showSpeechBubble('Ava Stone 👔', 'Welcome team. Reviewing quarterly goals and autonomous workplace velocity.', ava.group.position);
      camera.position.set(18, 5.8, -5.5);
      controls.target.set(18, 2.8, -12);
      controls.update();
      return true;
    })()`);
    await sleep(4000);
    await page.screenshot(path.join(OUT_DIR, '06_desktop_boardroom_meeting.png'));

    // =========================================================================
    // Capture 7: Laptop Full Workplace Overview (1280x800)
    // =========================================================================
    console.log('📸 Capturing Scene 7: Laptop Full Workplace Overview (1280x800)...');
    await page.setViewport(1280, 800, 1);
    await page.evaluate(`(() => {
      camera.position.set(38, 24, 42);
      controls.target.set(0, 2.8, 0);
      controls.update();
      return true;
    })()`);
    await sleep(4000);
    await page.screenshot(path.join(OUT_DIR, '07_laptop_workplace_overview.png'));

    // =========================================================================
    // Capture 8: Tablet Workplace Activity Roster (768x1024)
    // =========================================================================
    console.log('📸 Capturing Scene 8: Tablet Workplace Activity Roster (768x1024)...');
    await page.setViewport(768, 1024, 1);
    await page.evaluate(`(() => {
      const roster = document.getElementById('agent-drawer');
      if (roster) {
        roster.style.visibility = 'visible';
        roster.style.display = 'block';
      }
      return true;
    })()`);
    await sleep(3500);
    await page.screenshot(path.join(OUT_DIR, '08_tablet_workplace_roster.png'));

    console.log('✅ All 8 visual QA scenes successfully captured in', OUT_DIR);
  } finally {
    page.close();
  }
})().then(() => process.exit(0)).catch(e => { console.error('Visual QA error:', e); process.exit(1); });
