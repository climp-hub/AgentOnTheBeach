/* =============================================================================
   Settings registry — the single source of truth for per-viewer (client) preferences.

   Each setting declares its default, allowed values and the control that edits it. The registry:
   - validates and normalises values (unknown / corrupt stored values fall back to the default),
   - persists them in localStorage ('beach_settings_<key>', same keys the old code used),
   - runs the setting's runtime effect (an "apply" hook registered by the app) on boot, on change
     and on reset — so a setting is never just a displayed value,
   - keeps the Settings Center controls in sync, and resets stored values AND behaviour together.

   Office-wide policies (idle-chill, Ava's model) are not here: they live on the server
   (see SettingsManager in app.js). Loaded before app.js; works under Node's vm for tests.
   ============================================================================= */
(function (root) {
  'use strict';

  const PREFIX = 'beach_settings_';

  /** @type {Array<{key:string, type:'string'|'number'|'boolean', def:any, choices?:any[], min?:number, max?:number, aliases?:Object, control?:string, controlScale?:number, label:string}>} */
  const DEFINITIONS = [
    // General
    { key: 'timezone', type: 'string', def: 'Asia/Kolkata', choices: ['Asia/Kolkata', 'UTC', 'America/New_York', 'America/Los_Angeles'], control: 'setting-opt-timezone', label: 'Clock timezone' },
    { key: 'timeFormat', type: 'string', def: '12h', choices: ['12h', '24h'], control: 'setting-opt-time-format', label: 'Time format' },
    { key: 'autoRefreshIntervalSec', type: 'number', def: 10, choices: [5, 10, 30, 60], control: 'setting-opt-refresh', label: 'Background refresh cadence' },
    { key: 'desktopNotifications', type: 'boolean', def: false, control: 'setting-opt-desktop-notif', label: 'Desktop notifications' },
    { key: 'soundAlerts', type: 'boolean', def: true, control: 'setting-opt-sound-alerts', label: 'Audio chimes' },
    // Appearance (theme aliases come from the Design Intelligence theme cards)
    { key: 'theme', type: 'string', def: 'dark', choices: ['dark', 'slate', 'sunset'], aliases: { obsidian: 'dark', midnight: 'slate', claude: 'sunset' }, control: 'setting-opt-theme', label: 'Color theme' },
    { key: 'density', type: 'string', def: 'comfortable', choices: ['compact', 'comfortable', 'spacious'], control: 'setting-opt-density', label: 'Interface density' },
    { key: 'reducedMotion', type: 'boolean', def: 'system', control: 'setting-opt-reduced-motion', label: 'Reduced motion' },
    // Workspace
    { key: 'defaultCameraPreset', type: 'string', def: 'office', choices: ['office', 'overview', 'mission_control'], control: 'setting-opt-camera', label: 'Default camera view' },
    { key: 'drawerMemory', type: 'boolean', def: true, control: 'setting-opt-drawer-memory', label: 'Remember drawer state' },
    { key: 'ambientAudioVolume', type: 'number', def: 0.35, min: 0, max: 1, control: 'setting-opt-volume', controlScale: 100, label: 'Ocean audio volume' },
    { key: 'ambientAudioAutoPlay', type: 'boolean', def: false, control: 'setting-opt-audio-autoplay', label: 'Start ocean audio automatically' },
    // Voice
    { key: 'voicePersona', type: 'string', def: 'ava_executive', choices: ['ava_executive', 'ava_warm'], control: 'setting-opt-voice-persona', label: 'Ava voice persona' },
    { key: 'liveTranscription', type: 'boolean', def: true, control: 'setting-opt-voice-transcript', label: 'Live speech transcription' }
  ];

  function createSettingsRegistry(env) {
    const storage = env && env.storage;
    const prefersReducedMotion = (env && env.prefersReducedMotion) || (() => false);
    const defs = new Map(DEFINITIONS.map(d => [d.key, d]));
    const hooks = new Map();         // key -> apply(value, { reason })
    const listeners = new Set();
    const values = new Map();

    const defaultOf = d => (d.def === 'system' ? Boolean(prefersReducedMotion()) : d.def);

    /** Coerce + validate; returns undefined when the value is not acceptable. */
    function normalise(d, raw) {
      if (raw === null || raw === undefined) return undefined;
      let v = raw;
      if (d.type === 'boolean') {
        if (v === true || v === 'true') v = true; else if (v === false || v === 'false') v = false; else return undefined;
      } else if (d.type === 'number') {
        v = typeof v === 'number' ? v : parseFloat(String(v));
        if (!Number.isFinite(v)) return undefined;
        if (d.min !== undefined) v = Math.max(d.min, v);
        if (d.max !== undefined) v = Math.min(d.max, v);
        if (d.choices && !d.choices.includes(v)) return undefined;
      } else {
        v = String(v);
        if (d.aliases && d.aliases[v]) v = d.aliases[v];
        if (d.choices && !d.choices.includes(v)) return undefined;
      }
      return v;
    }

    function read(d) {
      let stored = null;
      try { stored = storage ? storage.getItem(PREFIX + d.key) : null; } catch (e) { /* storage unavailable */ }
      const v = normalise(d, stored);
      return v === undefined ? defaultOf(d) : v;
    }

    function runHook(key, value, reason) {
      const fn = hooks.get(key);
      if (!fn) return;
      try { fn(value, { reason }); } catch (e) { if (env && env.onError) env.onError(key, e); }
    }

    DEFINITIONS.forEach(d => values.set(d.key, read(d)));

    const api = {
      definitions: DEFINITIONS,
      keys: () => DEFINITIONS.map(d => d.key),
      get(key) { return values.get(key); },
      defaultOf(key) { const d = defs.get(key); return d ? defaultOf(d) : undefined; },
      isStored(key) { try { return storage ? storage.getItem(PREFIX + key) !== null : false; } catch (e) { return false; } },

      /** Register the runtime effect for a setting. `applyNow` runs it with the current value (boot). */
      onApply(key, fn, applyNow) {
        if (!defs.has(key)) throw new Error(`Unknown setting: ${key}`);
        hooks.set(key, fn);
        if (applyNow) runHook(key, values.get(key), 'boot');
      },

      /** Validate, persist and apply. Returns the stored value, or undefined if rejected. */
      set(key, raw) {
        const d = defs.get(key);
        if (!d) return undefined;
        const v = normalise(d, raw);
        if (v === undefined) return undefined;
        values.set(key, v);
        try { if (storage) storage.setItem(PREFIX + key, String(v)); } catch (e) { /* storage full/unavailable */ }
        runHook(key, v, 'change');
        listeners.forEach(fn => fn(key, v));
        return v;
      },

      /** Restore every setting to its default: removes stored values and re-applies default behaviour. */
      reset() {
        DEFINITIONS.forEach(d => {
          try { if (storage) storage.removeItem(PREFIX + d.key); } catch (e) { /* ignore */ }
          const v = defaultOf(d);
          values.set(d.key, v);
          runHook(d.key, v, 'reset');
          listeners.forEach(fn => fn(d.key, v));
        });
      },

      /** Reflect current values in the Settings Center controls. */
      syncControls(doc) {
        DEFINITIONS.forEach(d => {
          const el = d.control && doc.getElementById(d.control);
          if (!el) return;
          const v = values.get(d.key);
          if (el.type === 'checkbox') el.checked = Boolean(v);
          else el.value = d.controlScale ? String(Math.round(v * d.controlScale)) : String(v);
        });
      },

      /** Value coming from a control (range inputs are scaled, e.g. 0-100 -> 0-1). */
      fromControl(key, el) {
        const d = defs.get(key);
        if (!d) return undefined;
        if (el.type === 'checkbox') return el.checked;
        return d.controlScale ? Number(el.value) / d.controlScale : el.value;
      },

      subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
    };
    return api;
  }

  root.createSettingsRegistry = createSettingsRegistry;
  root.SETTINGS_DEFINITIONS = DEFINITIONS;
  if (typeof window !== 'undefined' && root === window) {
    let storage = null;
    try { storage = window.localStorage; } catch (e) { /* private mode */ }
    window.SettingsRegistry = createSettingsRegistry({
      storage,
      prefersReducedMotion: () => Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches),
      onError: (key, e) => console.warn(`[Settings] applying "${key}" failed:`, e)
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);
