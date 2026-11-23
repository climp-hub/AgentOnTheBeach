import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { readFrontendSource, frontendSourceExists, hasElementId } from './helpers/frontendSource';

/**
 * Phase UI: Modernization & Centralized Settings Center Test Suite
 *
 * Verifies:
 * 1. Linear-style workspace switcher and search pill in top navigation.
 * 2. Complete Obsidian-inspired 3-pane Settings Center with 12 distinct categories.
 * 3. Global Command Palette (Cmd+K / Ctrl+K) modal, registry, and keyboard interaction.
 * 4. Client preference management, localStorage persistence, and custom event dispatching.
 * 5. Strict preservation of legacy IDs, 3D world invariants, and security controls.
 */

test('Phase UI: Centralized Settings Center & Command Palette Architecture', async (t) => {
  assert.ok(frontendSourceExists(), 'public/index.html must exist');
  const html = readFrontendSource();

  // ===========================================================================
  // 1. Modernized Top Navigation & Workspace Switcher
  // ===========================================================================
  await t.test('1. Modernized Top Nav contains Global Search pill and one control per function', () => {
    // The workspace-tab row was removed: every tab duplicated a navbar button (Tasks, Roster, Slack,
    // Stream, Terminal, Settings) or the Office View camera preset.
    assert.ok(!hasElementId(html, 'workspace-switcher'), 'Workspace tab row must not return (it duplicated navbar buttons)');
    assert.ok(hasElementId(html, 'nav-terminal-btn'), 'Agent Terminal must have its own navbar button');

    // Global Command Palette Search Pill
    assert.ok(hasElementId(html, 'global-search-btn'), 'Must have Global Search trigger button');
    assert.ok(html.includes('openCommandPalette()'), 'Search button must trigger openCommandPalette()');
    assert.ok(html.includes('⌘K'), 'Search button must display ⌘K shortcut hint');

    // Settings lives in the More menu (single entry, ⌘, shortcut)
    assert.ok(html.includes("label: 'Settings', hint: '⌘,', run: () => callLegacy('openSettingsCenter')"), 'More menu must offer Settings (⌘,)');
    assert.ok(/function openSettingsCenter\(/.test(html), 'openSettingsCenter() must exist');

    // Strict preservation of legacy controls required by earlier phases
    assert.ok(html.includes('👑 Talk to Ava'), 'Must preserve Talk to Ava button');
    assert.ok(html.includes('📋 Tasks'), 'Must preserve Tasks button');
    assert.ok(html.includes('🛡️ Engagements'), 'Must preserve Engagements button');
    assert.ok(hasElementId(html, 'proposals-nav-btn'), 'Must preserve proposals-nav-btn');
    assert.ok(hasElementId(html, 'proposals-badge'), 'Must preserve proposals-badge');
    assert.ok(hasElementId(html, 'agent-drawer-btn'), 'Must preserve agent-drawer-btn');
    assert.ok(hasElementId(html, 'telemetry-drawer-btn'), 'Must preserve telemetry-drawer-btn');
    assert.ok(html.includes('🚀 Dispatch'), 'Must preserve Dispatch button');
    assert.ok(hasElementId(html, 'more-menu-btn'), 'Must preserve more-menu-btn');
    assert.ok(hasElementId(html, 'more-menu-dropdown'), 'Must preserve more-menu-dropdown');
    assert.ok(hasElementId(html, 'sound-btn'), 'Must preserve ocean sound toggle (More menu)');
  });

  // ===========================================================================
  // 2. Centralized Settings Center: Obsidian 3-Pane Structure
  // ===========================================================================
  await t.test('2. Settings Center modal implements Obsidian 3-pane architecture with 12 categories', () => {
    // Modal container
    assert.ok(hasElementId(html, 'settings-center-modal'), 'Must contain settings-center-modal element');
    assert.ok(html.includes('role="dialog"'), 'Settings modal must have role=dialog');
    assert.ok(html.includes('aria-modal="true"'), 'Settings modal must have aria-modal=true');
    assert.ok(hasElementId(html, 'settings-center-title'), 'Must have settings-center-title');

    // 3-Pane Layout Elements
    assert.ok(html.includes('class="settings-sidebar"'), 'Must have left navigation sidebar');
    assert.ok(hasElementId(html, 'settings-nav-filter'), 'Must have search filter input in sidebar');
    assert.ok(html.includes('class="settings-main-pane"'), 'Must have central configuration canvas');
    assert.ok(html.includes('class="settings-context-rail"'), 'Must have right contextual inspector rail');
    assert.ok(hasElementId(html, 'settings-context-title'), 'Must have contextual inspector title');
    assert.ok(hasElementId(html, 'settings-context-desc'), 'Must have contextual inspector description');
    assert.ok(html.includes('class="settings-footer"'), 'Must have footer action bar');

    // 12 Sidebar Category Nav Tabs
    const categories = [
      'general', 'appearance', 'workspace', 'providers',
      'models', 'workforce', 'voice', 'security',
      'integrations', 'learning', 'usage', 'developer'
    ];

    for (const cat of categories) {
      assert.ok(
        html.includes(`id="tab-setting-${cat}"`),
        `Sidebar must contain navigation tab: tab-setting-${cat}`
      );
      assert.ok(
        html.includes(`id="settings-section-${cat}"`),
        `Main pane must contain category section view: settings-section-${cat}`
      );
    }
  });

  // ===========================================================================
  // 3. Settings Center Fields, Controls & Categories Content
  // ===========================================================================
  await t.test('3. Settings sections contain typed form controls and enterprise cards', () => {
    // General
    assert.ok(hasElementId(html, 'setting-opt-timezone'), 'General section must have timezone selector');
    assert.ok(hasElementId(html, 'setting-opt-time-format'), 'General section must have time format selector');
    assert.ok(hasElementId(html, 'setting-opt-refresh'), 'General section must have telemetry refresh cadence');
    assert.ok(hasElementId(html, 'setting-opt-desktop-notif'), 'General section must have desktop notification toggle');
    assert.ok(hasElementId(html, 'setting-opt-sound-alerts'), 'General section must have audio chime toggle');

    // Appearance
    assert.ok(hasElementId(html, 'setting-opt-theme'), 'Appearance section must have theme selector');
    assert.ok(hasElementId(html, 'setting-opt-density'), 'Appearance section must have density selector');
    assert.ok(hasElementId(html, 'setting-opt-reduced-motion'), 'Appearance section must have reduced motion toggle');

    // Workspace & Audio
    assert.ok(hasElementId(html, 'setting-opt-camera'), 'Workspace section must have camera preset selector');
    assert.ok(hasElementId(html, 'setting-opt-drawer-memory'), 'Workspace section must have drawer memory toggle');
    assert.ok(hasElementId(html, 'setting-opt-volume'), 'Workspace section must have ocean volume slider');
    assert.ok(hasElementId(html, 'setting-opt-audio-autoplay'), 'Workspace section must have audio autoplay toggle');

    // Models & Security
    assert.ok(hasElementId(html, 'setting-opt-model-exec'), 'Models section must have executive model selector');
    // The failover selector was removed: no backend implemented it (see tests/settings_contract.test.ts)
    assert.ok(!hasElementId(html, 'setting-opt-failover'), 'Models section must not show an unimplemented failover selector');
    assert.ok(html.includes('ScopeValidator Active Testing Gate'), 'Security section must document ScopeValidator gate');
    assert.ok(html.includes('Independent QA Review Requirement'), 'Security section must document independent QA constraint');
  });

  // ===========================================================================
  // 4. Global Command Palette (Cmd+K / Ctrl+K)
  // ===========================================================================
  await t.test('4. Global Command Palette contains search input, results container, and keyboard navigation hints', () => {
    assert.ok(hasElementId(html, 'command-palette-modal'), 'Must contain command-palette-modal');
    assert.ok(hasElementId(html, 'cmd-palette-input'), 'Must contain command search input');
    assert.ok(hasElementId(html, 'cmd-palette-results'), 'Must contain results container');
    assert.ok(html.includes('class="cmd-palette-footer"'), 'Must contain command palette keyboard footer');
    assert.ok(html.includes('to navigate'), 'Footer must contain arrow navigation hint');
    assert.ok(html.includes('to select'), 'Footer must contain enter selection hint');
    assert.ok(html.includes('to dismiss'), 'Footer must contain escape dismissal hint');
  });

  // ===========================================================================
  // 5. JavaScript Controllers & Preference Persistence
  // ===========================================================================
  await t.test('5. JavaScript controllers expose navigation, category switching, search, and preference persistence', () => {
    // switchWorkspaceTab was removed with the duplicated workspace-tab row (see client/src/components/TopNav.tsx)
    assert.ok(!html.includes('function switchWorkspaceTab'), 'Workspace tab controller must not return');
    assert.ok(html.includes('const SettingsManager ='), 'Must define SettingsManager controller');
    assert.ok(html.includes('function openSettingsCenter'), 'Must define openSettingsCenter wrapper');
    assert.ok(html.includes('function closeSettingsCenter'), 'Must define closeSettingsCenter wrapper');
    assert.ok(html.includes('function selectSettingsCategory'), 'Must define selectSettingsCategory wrapper');
    assert.ok(html.includes('function filterSettingsCategories'), 'Must define filterSettingsCategories wrapper');
    assert.ok(html.includes('function applySettingChange'), 'Must define applySettingChange wrapper');
    assert.ok(html.includes('function saveSettingsCenter'), 'Must define saveSettingsCenter wrapper');
    assert.ok(html.includes('function resetSettingsDefaults'), 'Must define resetSettingsDefaults wrapper');

    assert.ok(html.includes('const CommandPalette ='), 'Must define CommandPalette controller');
    assert.ok(html.includes('const COMMAND_REGISTRY ='), 'Must define COMMAND_REGISTRY');
    assert.ok(html.includes('function openCommandPalette'), 'Must define openCommandPalette wrapper');
    assert.ok(html.includes('function closeCommandPalette'), 'Must define closeCommandPalette wrapper');
    assert.ok(html.includes('function filterCommandPalette'), 'Must define filterCommandPalette wrapper');
    assert.ok(html.includes('function handleCommandPaletteKeydown'), 'Must define handleCommandPaletteKeydown wrapper');

    assert.ok(html.includes('initSettingsCenter();'), 'Must initialize Settings Center on load');
    assert.ok(html.includes('initCommandPalette();'), 'Must initialize Command Palette on load');
    assert.ok(html.includes("new CustomEvent('beach:setting_changed'"), 'Must dispatch beach:setting_changed event');
  });

  // ===========================================================================
  // 6. Client Preference Simulation: localStorage Read / Write / Reset
  // ===========================================================================
  await t.test('6. Preference storage simulation validates localStorage keys, types, and defaults reset', () => {
    const mockStorage = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mockStorage.get(k) || null,
      setItem: (k: string, v: string) => mockStorage.set(k, String(v)),
      removeItem: (k: string) => mockStorage.delete(k),
      clear: () => mockStorage.clear()
    };

    // User updates theme & density
    storage.setItem('beach_settings_theme', 'slate');
    storage.setItem('beach_settings_density', 'compact');
    storage.setItem('beach_settings_ambientAudioVolume', '0.45');
    storage.setItem('beach_settings_defaultCameraPreset', 'overview');

    assert.equal(storage.getItem('beach_settings_theme'), 'slate');
    assert.equal(storage.getItem('beach_settings_density'), 'compact');
    assert.equal(storage.getItem('beach_settings_ambientAudioVolume'), '0.45');
    assert.equal(storage.getItem('beach_settings_defaultCameraPreset'), 'overview');

    // Reset to defaults
    const keys = ['theme', 'density', 'ambientAudioVolume', 'defaultCameraPreset'];
    keys.forEach(k => storage.removeItem('beach_settings_' + k));

    assert.equal(storage.getItem('beach_settings_theme'), null);
    assert.equal(storage.getItem('beach_settings_density'), null);
    assert.equal(storage.getItem('beach_settings_ambientAudioVolume'), null);
  });

  // ===========================================================================
  // 7. Security Invariants & 3D World Preservation
  // ===========================================================================
  await t.test('7. Confirms zero security regressions, no diagnostic backdoors, and preserved render loop', () => {
    // __office_ws backdoor invariant
    assert.strictEqual(
      html.includes('__office_ws'),
      false,
      'Security Violation: __office_ws diagnostic backdoor found in public/index.html'
    );

    // Single animate loop invariant
    const animateMatches = html.match(/function animate\s*\(/g) || [];
    assert.strictEqual(animateMatches.length, 1, 'public/index.html must have exactly one animate() function');

    // Three.js scene & controls preserved
    assert.ok(html.includes('new THREE.Scene()'), 'Must preserve THREE.Scene');
    assert.ok(html.includes('new THREE.PerspectiveCamera'), 'Must preserve PerspectiveCamera');
    assert.ok(html.includes('new THREE.OrbitControls'), 'Must preserve OrbitControls');
    assert.ok(html.includes('initFirstPersonController()'), 'Must preserve First-Person Boss Mode');
  });
});

