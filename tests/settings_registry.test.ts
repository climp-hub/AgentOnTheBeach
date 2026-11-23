import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import vm from 'vm';

/*
 * Settings registry (public/legacy/settings-registry.js): the client preference store behind the
 * Settings Center. Loads the real browser file in a vm and checks persistence, validation, runtime
 * hooks and Reset to Defaults.
 */
const SOURCE = fs.readFileSync(path.resolve(__dirname, '../public/legacy/settings-registry.js'), 'utf8');

type Registry = any;

function loadFactory(): (env: any) => Registry {
  const sandbox: any = {};
  vm.createContext(sandbox);
  vm.runInContext(SOURCE, sandbox);
  assert.equal(typeof sandbox.createSettingsRegistry, 'function', 'exposes createSettingsRegistry under Node');
  return sandbox.createSettingsRegistry;
}

/** Minimal localStorage: a page reload is a new registry over the same storage. */
function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => { map.set(k, String(v)); },
    removeItem: (k: string) => { map.delete(k); }
  };
}

const create = loadFactory();

test('defaults apply when nothing is stored', () => {
  const reg = create({ storage: memoryStorage() });
  assert.equal(reg.get('timezone'), 'Asia/Kolkata');
  assert.equal(reg.get('timeFormat'), '12h');
  assert.equal(reg.get('autoRefreshIntervalSec'), 10);
  assert.equal(reg.get('theme'), 'dark');
  assert.equal(reg.get('density'), 'comfortable');
  assert.equal(reg.get('drawerMemory'), true);
  assert.equal(reg.get('ambientAudioVolume'), 0.35);
  assert.equal(reg.get('reducedMotion'), false, 'follows prefers-reduced-motion (off here)');
  assert.equal(create({ storage: memoryStorage(), prefersReducedMotion: () => true }).get('reducedMotion'), true);
});

test('changes persist and survive a reload (new registry, same storage)', () => {
  const storage = memoryStorage();
  const reg = create({ storage });
  assert.equal(reg.set('timeFormat', '24h'), '24h');
  assert.equal(reg.set('autoRefreshIntervalSec', '30'), 30, 'select values arrive as strings');
  assert.equal(reg.set('drawerMemory', false), false);
  assert.equal(reg.set('ambientAudioVolume', 0.8), 0.8);
  assert.equal(storage.getItem('beach_settings_timeFormat'), '24h');

  const reloaded = create({ storage });
  assert.equal(reloaded.get('timeFormat'), '24h');
  assert.equal(reloaded.get('autoRefreshIntervalSec'), 30);
  assert.equal(reloaded.get('drawerMemory'), false);
  assert.equal(reloaded.get('ambientAudioVolume'), 0.8);
});

test('invalid values are rejected and corrupt stored values fall back to defaults', () => {
  const storage = memoryStorage({
    beach_settings_theme: 'neon',
    beach_settings_autoRefreshIntervalSec: 'abc',
    beach_settings_drawerMemory: 'maybe'
  });
  const reg = create({ storage });
  assert.equal(reg.get('theme'), 'dark');
  assert.equal(reg.get('autoRefreshIntervalSec'), 10);
  assert.equal(reg.get('drawerMemory'), true);

  assert.equal(reg.set('timezone', 'Mars/Olympus'), undefined, 'unknown timezone rejected');
  assert.equal(reg.get('timezone'), 'Asia/Kolkata');
  assert.equal(reg.set('autoRefreshIntervalSec', 7), undefined, 'only offered cadences');
  assert.equal(reg.set('nope', 1), undefined, 'unknown key rejected');
  assert.equal(reg.set('ambientAudioVolume', 5), 1, 'volume clamps to 0..1');
});

test('Design page theme names map to the Appearance themes', () => {
  const reg = create({ storage: memoryStorage() });
  assert.equal(reg.set('theme', 'claude'), 'sunset');
  assert.equal(reg.set('theme', 'midnight'), 'slate');
  assert.equal(reg.set('theme', 'obsidian'), 'dark');
});

test('runtime hooks run on boot, on change and on reset', () => {
  const storage = memoryStorage({ beach_settings_theme: 'slate' });
  const reg = create({ storage });
  const calls: Array<[any, string]> = [];
  reg.onApply('theme', (v: any, ctx: any) => calls.push([v, ctx.reason]), true);
  reg.set('theme', 'sunset');
  reg.set('theme', 'bogus'); // rejected: no hook call
  reg.reset();
  assert.deepEqual(calls, [['slate', 'boot'], ['sunset', 'change'], ['dark', 'reset']]);
  assert.throws(() => reg.onApply('unknownKey', () => {}), /Unknown setting/);
});

test('a failing hook does not break persistence or other settings', () => {
  const errors: string[] = [];
  const storage = memoryStorage();
  const reg = create({ storage, onError: (k: string) => errors.push(k) });
  reg.onApply('density', () => { throw new Error('boom'); });
  assert.equal(reg.set('density', 'compact'), 'compact');
  assert.equal(storage.getItem('beach_settings_density'), 'compact');
  assert.deepEqual(errors, ['density']);
});

test('reset removes every stored value and restores default behaviour', () => {
  const storage = memoryStorage();
  const reg = create({ storage });
  const applied: Record<string, any> = {};
  reg.keys().forEach((k: string) => reg.onApply(k, (v: any) => { applied[k] = v; }));
  reg.set('theme', 'sunset');
  reg.set('density', 'spacious');
  reg.set('timezone', 'UTC');
  reg.set('reducedMotion', true);
  reg.reset();
  const stored = [...storage.map.keys()].filter(k => k.startsWith('beach_settings_'));
  assert.deepEqual(stored, [], 'no stored preferences left');
  for (const k of reg.keys()) {
    assert.deepEqual(reg.get(k), reg.defaultOf(k), `${k} back to default`);
    assert.deepEqual(applied[k], reg.defaultOf(k), `${k} default behaviour re-applied`);
  }
  assert.equal(create({ storage }).get('theme'), 'dark', 'reset survives reload');
});

test('controls reflect values (range inputs scaled) and read back', () => {
  const reg = create({ storage: memoryStorage() });
  reg.set('ambientAudioVolume', 0.6);
  reg.set('drawerMemory', false);
  const els: Record<string, any> = {
    'setting-opt-volume': { type: 'range', value: '35' },
    'setting-opt-drawer-memory': { type: 'checkbox', checked: true },
    'setting-opt-theme': { type: 'select-one', value: 'dark' }
  };
  reg.syncControls({ getElementById: (id: string) => els[id] || null });
  assert.equal(els['setting-opt-volume'].value, '60');
  assert.equal(els['setting-opt-drawer-memory'].checked, false);
  assert.equal(els['setting-opt-theme'].value, 'dark');
  assert.equal(reg.fromControl('ambientAudioVolume', { type: 'range', value: '25' }), 0.25);
});
