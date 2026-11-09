#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { startSafeServer, startChrome, waitForApp, sleep } from './lib/safeQaEnvironment.mjs';

const PORT = 3105;
const CDP = 9338;

const VIEWPORTS = [
  { width: 2560, height: 1440, zoom: 1.0, label: '2560x1440-100' },
  { width: 1920, height: 1080, zoom: 1.0, label: '1920x1080-100' },
  { width: 1440, height: 900,  zoom: 1.0, label: '1440x900-100' },
  { width: 1280, height: 800,  zoom: 1.0, label: '1280x800-100' },
  { width: 1024, height: 768,  zoom: 1.0, label: '1024x768-100' },
  { width: 1920, height: 1080, zoom: 1.25, label: '1920x1080-125' },
  { width: 1440, height: 900,  zoom: 1.25, label: '1440x900-125' },
  { width: 1280, height: 800,  zoom: 1.25, label: '1280x800-125' },
  { width: 1920, height: 1080, zoom: 0.9, label: '1920x1080-90' },
  { width: 1920, height: 1080, zoom: 0.8, label: '1920x1080-80' },
];

(async () => {
  const server = await startSafeServer(PORT);
  const chrome = await startChrome(CDP, { width: 1920, height: 1080 });
  const page = await chrome.openPage(server.url);

  try {
    await waitForApp(page);
    await sleep(2000);

    const results = [];

    for (const vp of VIEWPORTS) {
      // Zoom in browser: effective CSS width = width / zoom, height = height / zoom, deviceScaleFactor = zoom
      const cssW = Math.round(vp.width / vp.zoom);
      const cssH = Math.round(vp.height / vp.zoom);
      await page.setViewport(cssW, cssH, vp.zoom);
      await sleep(500);

      const measurement = await page.evaluate(`(() => {
        const nav = document.querySelector('.top-nav');
        if (!nav) return { error: 'top-nav not found' };

        const navRect = nav.getBoundingClientRect();
        const navCS = window.getComputedStyle(nav);

        const children = Array.from(nav.children).map(child => {
          const r = child.getBoundingClientRect();
          const cs = window.getComputedStyle(child);
          return {
            id: child.id || '',
            className: child.className || '',
            tagName: child.tagName,
            rect: {
              left: Math.round(r.left),
              right: Math.round(r.right),
              top: Math.round(r.top),
              bottom: Math.round(r.bottom),
              width: Math.round(r.width),
              height: Math.round(r.height)
            },
            scrollWidth: child.scrollWidth,
            clientWidth: child.clientWidth,
            computed: {
              display: cs.display,
              flex: cs.flex,
              flexShrink: cs.flexShrink,
              flexGrow: cs.flexGrow,
              flexBasis: cs.flexBasis,
              minWidth: cs.minWidth,
              maxWidth: cs.maxWidth,
              width: cs.width,
              whiteSpace: cs.whiteSpace,
              overflow: cs.overflow,
              overflowX: cs.overflowX
            }
          };
        });

        // Details of nav-controls children (buttons)
        const navControls = document.querySelector('.nav-controls');
        let navControlsChildren = [];
        if (navControls) {
          navControlsChildren = Array.from(navControls.children).map(c => {
            const r = c.getBoundingClientRect();
            return {
              id: c.id || '',
              text: (c.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 20),
              width: Math.round(r.width),
              left: Math.round(r.left),
              right: Math.round(r.right)
            };
          });
        }

        // Sum of child widths + gaps
        const totalChildrenWidth = children.reduce((sum, c) => sum + c.rect.width, 0);
        const gapVal = parseFloat(navCS.gap) || 0;
        const totalWithGaps = totalChildrenWidth + (children.length - 1) * gapVal;

        const isOverflowing = nav.scrollWidth > nav.clientWidth || navRect.right > window.innerWidth;

        return {
          windowWidth: window.innerWidth,
          windowHeight: window.innerHeight,
          nav: {
            rect: {
              left: Math.round(navRect.left),
              right: Math.round(navRect.right),
              top: Math.round(navRect.top),
              bottom: Math.round(navRect.bottom),
              width: Math.round(navRect.width),
              height: Math.round(navRect.height)
            },
            scrollWidth: nav.scrollWidth,
            clientWidth: nav.clientWidth,
            offsetWidth: nav.offsetWidth,
            flexWrap: navCS.flexWrap,
            gap: navCS.gap,
            padding: navCS.padding,
            isOverflowing,
            overflowDiff: nav.scrollWidth - nav.clientWidth,
            totalChildrenWidth,
            totalWithGaps
          },
          children,
          navControls: {
            scrollWidth: navControls ? navControls.scrollWidth : 0,
            clientWidth: navControls ? navControls.clientWidth : 0,
            buttons: navControlsChildren
          }
        };
      })()`);

      results.push({ viewport: vp, measurement });
    }

    const outPath = path.resolve('docs/environment-ui-stabilization/qa/header_measurements.json');
    fs.writeFileSync(outPath, JSON.stringify(results, null, 2));

    console.log("\n=== HEADER MEASUREMENT SUMMARY TABLE ===");
    console.log("Viewport".padEnd(18) + " | " + "WindowW".padStart(7) + " | " + "NavClientW".padStart(10) + " | " + "NavScrollW".padStart(10) + " | " + "Overflow".padStart(8) + " | " + "NavControlsW".padStart(12) + " | " + "Wrap");
    console.log("-".repeat(85));
    for (const r of results) {
      const v = r.viewport;
      const m = r.measurement;
      const n = m.nav;
      const ctrl = m.children.find(c => c.className.includes('nav-controls'));
      const ctrlW = ctrl ? Math.round(ctrl.rect.width) : 0;
      console.log(v.label.padEnd(18) + " | " + String(m.windowWidth).padStart(7) + " | " + String(n.clientWidth).padStart(10) + " | " + String(n.scrollWidth).padStart(10) + " | " + String(n.overflowDiff).padStart(8) + " | " + String(ctrlW).padStart(12) + " | " + n.flexWrap);
    }
  } finally {
    page.close();
  }
})().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
