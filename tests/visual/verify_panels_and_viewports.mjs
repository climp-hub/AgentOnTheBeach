#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { startSafeServer, startChrome, waitForApp, sleep } from './lib/safeQaEnvironment.mjs';

const PORT = 3108;
const CDP = 9342;
const UI_DIR = path.resolve('docs/environment-ui-stabilization/qa/ui');

if (!fs.existsSync(UI_DIR)) {
  fs.mkdirSync(UI_DIR, { recursive: true });
}

(async () => {
  const server = await startSafeServer(PORT);
  const chrome = await startChrome(CDP, { width: 1920, height: 1080 });
  const page = await chrome.openPage(server.url);

  const testReport = {
    viewportsTested: [],
    stackedModalsTest: null,
    backdropDismissalTest: null,
    drawerMutualExclusionTest: null,
    focusTrappingTest: null,
    screenshots: []
  };

  try {
    await waitForApp(page);
    await sleep(2000);

    // 1. Capture Header & UI across viewports
    const viewports = [
      { w: 2560, h: 1440, name: '2560x1440' },
      { w: 1920, h: 1080, name: '1920x1080' },
      { w: 1440, h: 900,  name: '1440x900' },
      { w: 1280, h: 800,  name: '1280x800' },
      { w: 1024, h: 768,  name: '1024x768' }
    ];

    for (const vp of viewports) {
      await page.setViewport(vp.w, vp.h, 1.0);
      await sleep(600);
      const shotPath = path.join(UI_DIR, `header-${vp.name}-after.png`);
      await page.screenshot(shotPath);
      testReport.viewportsTested.push(vp.name);
      testReport.screenshots.push(shotPath);
    }

    // Reset to 1920x1080 for interaction tests
    await page.setViewport(1920, 1080, 1.0);
    await sleep(500);

    // 2. Test Drawer Mutual Exclusion (Condition 6)
    console.log('Testing Drawer Mutual Exclusion...');
    const drawerResult = await page.evaluate(`(() => {
      // Open telemetry
      toggleTelemetryDrawer();
      const telOpen1 = telemetryDrawerOpen;
      const slackOpen1 = isSlackOpen;

      // Open slack
      toggleSlackDrawer();
      const telOpen2 = telemetryDrawerOpen;
      const slackOpen2 = isSlackOpen;

      // Re-open telemetry
      toggleTelemetryDrawer();
      const telOpen3 = telemetryDrawerOpen;
      const slackOpen3 = isSlackOpen;

      // Clean up
      if (telemetryDrawerOpen) toggleTelemetryDrawer();
      if (isSlackOpen) toggleSlackDrawer();

      return {
        step1_telOpen: telOpen1, step1_slackOpen: slackOpen1,
        step2_telOpen: telOpen2, step2_slackOpen: slackOpen2,
        step3_telOpen: telOpen3, step3_slackOpen: slackOpen3,
        passed: (telOpen1 && !slackOpen1) && (!telOpen2 && slackOpen2) && (telOpen3 && !slackOpen3)
      };
    })()`);
    testReport.drawerMutualExclusionTest = drawerResult;
    console.log('Drawer Mutual Exclusion:', drawerResult);

    // 3. Test Stacked Modals & Escape Popping (Condition 4)
    console.log('Testing Stacked Modals & Escape Popping...');
    const stackResult = await page.evaluate(`(async () => {
      const delay = ms => new Promise(r => setTimeout(r, ms));
      const waitForCondition = async (predicate, timeoutMs = 2000) => {
        const start = Date.now();
        while (Date.now() - start < timeoutMs) {
          if (predicate()) return true;
          await delay(25);
        }
        return predicate();
      };

      // Step 1: Open Settings Center (parent modal)
      openSettingsCenter();
      await waitForCondition(() => WindowManager.stack.length === 1 && WindowManager.getTop()?.id === 'settings-center-modal');
      const step1StackLen = WindowManager.stack.length;
      const step1TopId = WindowManager.getTop() ? WindowManager.getTop().id : null;
      const settingsVisibleStep1 = document.getElementById('settings-center-modal').style.display;

      // Step 2: Open Request Design Modal on top (nested sub-modal)
      openRequestDesignModal();
      await waitForCondition(() => WindowManager.stack.length === 2 && WindowManager.getTop()?.id === 'modal-request-design');
      const step2StackLen = WindowManager.stack.length;
      const step2TopId = WindowManager.getTop() ? WindowManager.getTop().id : null;
      const reqDesignVisibleStep2 = document.getElementById('modal-request-design').style.display;

      // Step 3: Trigger Escape key event once -> should pop only child modal
      const escHandled1 = WindowManager.handleEscapeKey();
      await waitForCondition(() => WindowManager.stack.length === 1 && WindowManager.getTop()?.id === 'settings-center-modal');
      const step3StackLen = WindowManager.stack.length;
      const step3TopId = WindowManager.getTop() ? WindowManager.getTop().id : null;
      const reqDesignVisibleAfterEsc1 = document.getElementById('modal-request-design').style.display;
      const settingsVisibleAfterEsc1 = document.getElementById('settings-center-modal').style.display;

      // Step 4: Trigger Escape key event second time -> should pop parent modal
      const escHandled2 = WindowManager.handleEscapeKey();
      await waitForCondition(() => WindowManager.stack.length === 0);
      const step4StackLen = WindowManager.stack.length;
      const step4TopId = WindowManager.getTop() ? WindowManager.getTop().id : null;
      const settingsVisibleAfterEsc2 = document.getElementById('settings-center-modal').style.display;
      const reqDesignVisibleAfterEsc2 = document.getElementById('modal-request-design').style.display;

      // Step 5: Check for any orphaned modal or stale stack entries
      const openModalsRemaining = Array.from(document.querySelectorAll('.modal')).filter(m => m.style.display === 'flex').map(m => m.id);

      return {
        step1StackLen, step1TopId, settingsVisibleStep1,
        step2StackLen, step2TopId, reqDesignVisibleStep2,
        escHandled1,
        step3StackLen, step3TopId,
        reqDesignVisibleAfterEsc1,
        settingsVisibleAfterEsc1,
        escHandled2,
        step4StackLen, step4TopId,
        settingsVisibleAfterEsc2,
        reqDesignVisibleAfterEsc2,
        openModalsRemaining,
        passed: (step1StackLen === 1 && step1TopId === 'settings-center-modal' && settingsVisibleStep1 === 'flex') &&
                (step2StackLen === 2 && step2TopId === 'modal-request-design' && reqDesignVisibleStep2 === 'flex') &&
                (escHandled1 === true && step3StackLen === 1 && step3TopId === 'settings-center-modal' && reqDesignVisibleAfterEsc1 === 'none' && settingsVisibleAfterEsc1 === 'flex') &&
                (escHandled2 === true && step4StackLen === 0 && step4TopId === null && settingsVisibleAfterEsc2 === 'none' && reqDesignVisibleAfterEsc2 === 'none' && openModalsRemaining.length === 0)
      };
    })()`);
    testReport.stackedModalsTest = stackResult;
    console.log('Stacked Modals & Escape Popping:', stackResult);

    // 4. Test Safe Backdrop Dismissal & Auth Protection (Condition 5)
    console.log('Testing Safe Backdrop Dismissal...');
    const backdropResult = await page.evaluate(`(() => {
      // Step 1: Open standard modal (Employee Inspector) and simulate backdrop click
      const empModal = document.getElementById('employee-inspector-modal');
      empModal.style.display = 'flex';
      WindowManager.push(empModal);
      const openBeforeClick = empModal.style.display;

      // Simulate mousedown directly on modal backdrop
      WindowManager.handleBackdropClick(empModal);
      const closedAfterClick = empModal.style.display;

      // Step 2: Open auth terminal modal and test that backdrop click does NOT dismiss it
      const authModal = document.getElementById('auth-terminal-modal');
      authModal.style.display = 'flex';
      WindowManager.push(authModal);
      const authBeforeClick = authModal.style.display;

      WindowManager.handleBackdropClick(authModal);
      const authAfterClick = authModal.style.display; // should remain 'flex'

      // Clean up auth modal
      WindowManager.dismissModal(authModal);

      return {
        openBeforeClick,
        closedAfterClick,
        authBeforeClick,
        authAfterClick,
        passed: (openBeforeClick === 'flex' && closedAfterClick === 'none') &&
                (authBeforeClick === 'flex' && authAfterClick === 'flex')
      };
    })()`);
    testReport.backdropDismissalTest = backdropResult;
    console.log('Backdrop Dismissal Test:', backdropResult);

    // 5. Test Focus Trapping (Condition 7)
    console.log('Testing Focus Trapping...');
    const focusResult = await page.evaluate(`(() => {
      const modal = document.getElementById('budgets-modal');
      modal.style.display = 'flex';
      WindowManager.push(modal);

      const focusable = Array.from(modal.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled])')).filter(el => el.offsetParent !== null);
      if (focusable.length < 2) return { error: 'Not enough focusable elements', count: focusable.length };

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      // Focus last element and press Tab (without Shift) -> should wrap to first
      last.focus();
      const tabEvent = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
      const handledForward = WindowManager.handleTabKey(tabEvent);
      const activeAfterForward = document.activeElement === first;

      // Focus first element and press Shift+Tab -> should wrap to last
      first.focus();
      const shiftTabEvent = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
      const handledBackward = WindowManager.handleTabKey(shiftTabEvent);
      const activeAfterBackward = document.activeElement === last;

      WindowManager.dismissModal(modal);

      return {
        focusableCount: focusable.length,
        handledForward,
        activeAfterForward,
        handledBackward,
        activeAfterBackward,
        passed: handledForward && activeAfterForward && handledBackward && activeAfterBackward
      };
    })()`);
    testReport.focusTrappingTest = focusResult;
    console.log('Focus Trapping Test:', focusResult);

    // 6. Capture Key Panel Screenshots
    // Settings Center
    await page.evaluate(`openSettingsCenter('providers');`);
    await sleep(400);
    const settingsShot = path.join(UI_DIR, 'panel-settings-center.png');
    await page.screenshot(settingsShot);
    testReport.screenshots.push(settingsShot);

    // Stacked Design Sub-Modal on top of Settings Center
    await page.evaluate(`openRequestDesignModal();`);
    await sleep(400);
    const stackedShot = path.join(UI_DIR, 'panel-stacked-design-request.png');
    await page.screenshot(stackedShot);
    testReport.screenshots.push(stackedShot);

    // Close both via Escape
    await page.evaluate(`WindowManager.handleEscapeKey(); WindowManager.handleEscapeKey();`);
    await sleep(200);

    // Command Center / Integrations
    await page.evaluate(`openIntegrationsModal();`);
    await sleep(400);
    const integrationsShot = path.join(UI_DIR, 'panel-command-center.png');
    await page.screenshot(integrationsShot);
    testReport.screenshots.push(integrationsShot);
    await page.evaluate(`closeIntegrationsModal();`);

    // Auth Terminal Modal
    await page.evaluate(`startProviderTerminal('google_antigravity', 'login');`);
    await sleep(500);
    const authShot = path.join(UI_DIR, 'panel-auth-terminal.png');
    await page.screenshot(authShot);
    testReport.screenshots.push(authShot);
    await page.evaluate(`closeAuthTerminalModal();`);

    // Write full test report
    const reportPath = path.resolve('docs/environment-ui-stabilization/qa/interaction_tests.json');
    fs.writeFileSync(reportPath, JSON.stringify(testReport, null, 2));
    console.log(`\nTest report saved to ${reportPath}`);
    console.log('All automated panel & viewport interaction tests completed successfully.');
  } finally {
    page.close();
  }
})().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
