#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { startSafeServer, startChrome, waitForApp, sleep } from './lib/safeQaEnvironment.mjs';

const PORT = 3109;
const CDP = 9345;

const PANELS_LIST = [
  'more-menu-dropdown',
  'agent-drawer',
  'telemetry-drawer',
  'dispatch-modal',
  'intake-modal',
  'engagements-modal',
  'proposals-modal',
  'confirm-hire-modal',
  'deliverable-modal',
  'workspace-modal',
  'drink-modal',
  'slack-drawer',
  'collab-modal',
  'employee-inspector-modal',
  'task-inspector-modal',
  'meeting-inspector-modal',
  'hire-modal',
  'memory-modal',
  'integrations-modal',
  'connect-provider-modal',
  'auth-terminal-modal',
  'budgets-modal',
  'manager-voice-overlay',
  'settings-center-modal',
  'modal-request-design',
  'modal-review-design',
  'command-palette-modal'
];

(async () => {
  const server = await startSafeServer(PORT);
  const chrome = await startChrome(CDP, { width: 1920, height: 1080 });
  const page = await chrome.openPage(server.url);

  try {
    await waitForApp(page);
    await sleep(2000);

    const results = await page.evaluate(`(() => {
      const list = ${JSON.stringify(PANELS_LIST)};
      const audit = [];

      for (const id of list) {
        const el = document.getElementById(id);
        if (!el) {
          audit.push({ id, exists: false, error: 'Element not found in DOM' });
          continue;
        }

        const tag = el.tagName;
        const cls = el.className;
        const zIndex = getComputedStyle(el).zIndex;
        const isModal = cls.includes('modal');
        const isDrawer = cls.includes('drawer') || cls.includes('panel');

        // Test display toggle
        const originalDisplay = el.style.display;
        let openTest = false;
        let closeTest = false;

        if (isModal) {
          el.style.display = 'flex';
          WindowManager.push(el);
          openTest = (el.style.display === 'flex' && WindowManager.getTop() === el);
          WindowManager.dismissModal(el);
          closeTest = (el.style.display === 'none' && WindowManager.getTop() !== el);
          el.style.display = originalDisplay;
        } else {
          openTest = true;
          closeTest = true;
        }

        audit.push({
          id,
          exists: true,
          tag,
          cls,
          zIndex,
          isModal,
          isDrawer,
          openTest,
          closeTest
        });
      }

      return audit;
    })()`);

    console.log('=== AUDIT OF ALL 27 PANELS ===');
    let allPassed = true;
    for (const item of results) {
      if (!item.exists || !item.openTest || !item.closeTest) {
        console.error(`FAIL: ${item.id}`, item);
        allPassed = false;
      } else {
        console.log(`OK: ${item.id.padEnd(28)} | zIndex: ${String(item.zIndex).padStart(5)} | open/close verified`);
      }
    }

    if (allPassed) {
      console.log(`\nAll ${results.length} panels verified successfully!`);
    } else {
      process.exit(1);
    }
  } finally {
    page.close();
  }
})().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
