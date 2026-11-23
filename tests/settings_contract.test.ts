import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { FRONTEND_FILES } from './helpers/frontendSource';

/*
 * Settings Center contract: every control does something real.
 *  - each input/select in the Settings Center has a change handler;
 *  - every preference control maps to a registry setting, and every setting has a control;
 *  - every setting has a runtime effect wired in app.js (not just a stored value);
 *  - settings whose effect lives elsewhere are actually read there;
 *  - controls with no implementation (and fake status claims) stay removed;
 *  - the registry script is loaded before app.js.
 */
const ROOT = path.resolve(__dirname, '..');
const markup = fs.readFileSync(FRONTEND_FILES.markup, 'utf8');
const app = fs.readFileSync(FRONTEND_FILES.runtime, 'utf8');
const registrySrc = fs.readFileSync(path.join(ROOT, 'public/legacy/settings-registry.js'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'client/src/styles/react-shell.css'), 'utf8');

const sandbox: any = {};
vm.createContext(sandbox);
vm.runInContext(registrySrc, sandbox);
const DEFS: Array<{ key: string; control?: string }> = sandbox.SETTINGS_DEFINITIONS;

const start = markup.indexOf('id="settings-center-modal"');
const settingsMarkup = markup.slice(start, markup.indexOf('saveSettingsCenter()', start)); // up to the footer

test('every Settings Center input and select has a change handler', () => {
  assert.ok(start > 0, 'settings modal found');
  const tags = settingsMarkup.match(/<(input|select)\b[^>]*>/g) || [];
  assert.ok(tags.length >= 15, `found ${tags.length} controls`);
  const missing = tags.filter(t =>
    !/\b(onchange|oninput)=/.test(t) &&
    !/type="(text|search)"/.test(t) && // search boxes have their own handlers
    !/id="design-/.test(t)
  );
  assert.deepEqual(missing, [], 'controls without a handler');
});

test('preference controls and registry settings map one-to-one', () => {
  const used = new Set([...markup.matchAll(/applySettingChange\('([a-zA-Z]+)'/g)].map(m => m[1]));
  const keys = new Set(DEFS.map(d => d.key));
  for (const k of used) assert.ok(keys.has(k), `markup uses unknown setting "${k}"`);
  for (const d of DEFS) {
    assert.ok(used.has(d.key), `setting "${d.key}" has no control`);
    assert.ok(d.control, `setting "${d.key}" names its control`);
    const tag = (markup.match(new RegExp(`<(input|select)[^>]*id="${d.control}"[^>]*>`)) || [])[0];
    assert.ok(tag, `control #${d.control} exists`);
    assert.match(tag!, new RegExp(`applySettingChange\\('${d.key}'`), `#${d.control} saves "${d.key}"`);
  }
});

test('every setting has a runtime effect registered in app.js', () => {
  for (const d of DEFS) {
    assert.match(app, new RegExp(`S\\.onApply\\('${d.key}'`), `no apply hook for "${d.key}"`);
  }
  assert.match(app, /applyChange\(key, value\) \{[\s\S]{0,200}reg\.set\(key, value\)/, 'Settings Center saves through the registry');
  assert.match(app, /loadPreferences\(\) \{[\s\S]{0,120}syncControls\(document\)/, 'controls are synced from the registry');
});

test('settings read at the point of use are actually read there', () => {
  // Clock
  assert.match(app, /S\.get\('timezone'\)/);
  assert.match(app, /S\.get\('timeFormat'\) !== '24h'/);
  // Cadence drives polling loops
  assert.match(app, /function getPollIntervalMs\(\)[\s\S]{0,200}get\('autoRefreshIntervalSec'\)/);
  assert.ok((app.match(/cadenceLoop\(/g) || []).length >= 4, 'polling loops use the cadence');
  assert.doesNotMatch(app, /setInterval\(updateProposalsBadge, 8000\)/);
  // Alerts
  assert.match(app, /get\('soundAlerts'\)/);
  assert.match(app, /get\('desktopNotifications'\)/);
  assert.match(app, /ev\.type === 'task:completed'\) UserAlerts\.notify/);
  // Drawers / audio / voice
  assert.match(app, /if \(drawerMemoryOn\(\)\) localStorage\.setItem\('beach_roster_collapsed'/);
  assert.match(app, /setValueAtTime\(oceanGainFor\(/);
  assert.match(app, /get\('voicePersona'\)[\s\S]{0,200}utterance\.rate/);
  assert.match(app, /sr\.interimResults = [^;]*get\('liveTranscription'\)/);
  // Appearance CSS exists for every non-default value
  for (const sel of ['[data-theme="slate"]', '[data-theme="sunset"]', '[data-density="compact"]', '[data-density="spacious"]', 'html.reduce-motion']) {
    assert.ok(css.includes(sel), `CSS for ${sel}`);
  }
  assert.match(app, /updateWaves && !window\.__reducedMotion/);
});

test('reset restores client preferences and the server policy', () => {
  assert.match(app, /resetDefaults\(\) \{[\s\S]{0,120}this\.resetClient\(\)[\s\S]{0,80}setIdleChill\('reset'\)/);
  assert.match(app, /resetClient\(\) \{[\s\S]{0,120}SettingsRegistry\.reset\(\)/);
  assert.match(markup, /onclick="clearClientSettings\(\)"/, 'Clear Client Cache resets only client preferences');
  assert.match(markup, /onclick="resetSettingsDefaults\(\)"[^>]*>↺ Reset to defaults/);
});

test('controls and status claims with no implementation stay removed', () => {
  for (const gone of ['setting-opt-failover', 'Failover Fallback Policy', 'Slack Notification Bridge', 'Graphify Architecture Graph', '$25.00 USD', 'noise gating']) {
    assert.ok(!markup.includes(gone), `"${gone}" should not be in the Settings Center`);
  }
  assert.match(markup, /id="setting-opt-model-exec" onchange="SettingsManager\.setExecModel\(this\.value\)"/, "Ava's model picker is wired");
  assert.match(markup, /id="settings-budget-monthly"/);
});

test('registry loads before app.js', () => {
  const stage = fs.readFileSync(path.join(ROOT, 'client/src/legacy/LegacyStage.tsx'), 'utf8');
  const i = stage.indexOf("'/legacy/settings-registry.js'");
  assert.ok(i > 0 && i < stage.indexOf("'/legacy/app.js'"));
});
