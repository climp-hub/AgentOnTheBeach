import { useSyncExternalStore } from 'react';

/*
 * Shared UI store: the single source of truth for every piece of UI React owns.
 * The legacy runtime (public/legacy/app.js) writes to it through window.uiStore; React components
 * subscribe with useUIStore(selector) and re-render only when their selected slice changes.
 */

export type UIMode = 'CAMPUS_EXPLORATION' | 'OFFICE' | 'DRIVING';
export type PerfProfile = 'ECO' | 'BALANCED' | 'HIGH' | 'DRIVING';
export type TelemetryCategory = 'all' | 'tasks' | 'approvals' | 'alerts' | 'chatter' | 'general';

export interface ClockState {
  date: string;
  time: string;
  dayPhase: string;
  workStatus: string;
  /** Short zone name for the viewer's clock timezone setting (IST, UTC, EDT…). */
  zone?: string;
  zoneId?: string;
}

/** Raw agent record as delivered by /api/agents and the WebSocket stream (fields used by the UI). */
export interface RosterAgent {
  id: string;
  name: string;
  title?: string;
  avatar?: string;
  level?: string;
  department?: string;
  status?: string;
  model?: string;
  provider?: string;
  activeTaskTitle?: string;
  vitals?: { energy?: number; mood?: string } | null;
  visualState?: { statusBadge?: string; activeTaskTitle?: string } | null;
  routine?: { currentActivity?: string; destination?: string } | null;
}

/** Task as delivered by /api/tasks (fields the task board reads). */
export interface BoardTask {
  id: string;
  title: string;
  description?: string;
  department?: string;
  priority?: string;
  status: string;
  blockReason?: string;
  assignedWorkerId?: string;
  engagementId?: string;
  dependencies?: string[];
  subtasks?: { id?: string; title: string; status?: string }[];
  toolExecutions?: { id?: string; toolName?: string; status?: string }[];
}

export interface TelemetryEvent {
  id: number;
  time: string;
  msg: string;
  highlight: boolean;
  category: TelemetryCategory;
}

export interface StatusOverride { text: string; color?: string }

export type ProviderKey = 'gemini' | 'antigravity' | 'claude' | 'opencode' | 'hermes' | 'omnirouter';
export type ProviderHealth = 'ready' | 'warning' | 'offline' | 'unknown';
export interface ProviderBadgeState { state: ProviderHealth; title?: string }

export interface RadioState {
  open: boolean;
  station: string;
  playing: boolean;
  ready: boolean;
  /** Current song (from YouTube) */
  title: string;
  author: string;
  playlistUrl: string;
  isPlaylist: boolean;
  /** Songs in a pasted song queue (0 when a YouTube playlist is used) */
  queueLength: number;
  index: number;
  count: number;
  volume: number;
  spatial: boolean;
  listeners: number;
  youNear: boolean;
  elapsedSec: number;
  durationSec: number;
  error: string;
}

export interface BudgetState { spentCents: number; monthlyCents: number; allowPremium: boolean }


export interface UIState {
  uiMode: UIMode;
  perfProfile: PerfProfile;
  isFullscreen: boolean;
  locationLabel: string;
  locationPreset: string;
  clock: ClockState;
  agents: RosterAgent[];
  /** Transient status badge set by legacy event handlers until the agent's next real status change. */
  rosterStatusText: Record<string, StatusOverride>;
  wsStatus: { text: string; color: string };
  selectedAgentId: string | null;
  telemetry: TelemetryEvent[];
  telemetryFilter: TelemetryCategory;
  // Navbar
  soundOn: boolean;
  budget: BudgetState | null;
  providers: Record<ProviderKey, ProviderBadgeState>;
  proposalsCount: number;
  slackUnread: number;
  slackOpen: boolean;
  drawers: { agent: boolean; telemetry: boolean };
  moreMenuOpen: boolean;
  /** Department names from /api/org/departments (dispatch form). */
  departments: string[];
  /** Bumped to make the Proposals modal refetch (legacy loadProposalsData()). */
  proposalsReload: number;
  /** Latest task list (legacy cachedTasks; also drives the 3D task board). */
  tasks: BoardTask[];
  /** Request to focus the task inspector on a task / search; `seq` makes repeated requests distinct. */
  taskInspectorFocus: { seq: number; taskId?: string; search?: string };
  /** Beach Radio (DJ stage) - published by public/legacy/beach-radio.js */
  radio: RadioState;
}

export const TELEMETRY_BUFFER = 100;

type Listener = () => void;

function createStore(initial: UIState) {
  let state = initial;
  const listeners = new Set<Listener>();
  return {
    getState: () => state,
    setState(patch: Partial<UIState> | ((s: UIState) => Partial<UIState>)) {
      const next = typeof patch === 'function' ? patch(state) : patch;
      let changed = false;
      for (const key of Object.keys(next) as (keyof UIState)[]) {
        if (!Object.is(state[key], next[key])) { changed = true; break; }
      }
      if (!changed) return;
      state = { ...state, ...next };
      listeners.forEach(l => l());
    },
    subscribe(listener: Listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    }
  };
}

export const uiStore = createStore({
  uiMode: 'CAMPUS_EXPLORATION',
  perfProfile: 'BALANCED',
  isFullscreen: false,
  locationLabel: 'Campus Locations',
  locationPreset: 'office',
  clock: { date: '', time: '⏰ --:--', dayPhase: '☀️ Morning', workStatus: 'WORKDAY ACTIVE' },
  agents: [],
  rosterStatusText: {},
  wsStatus: { text: '● Connecting…', color: '#94a3b8' },
  selectedAgentId: null,
  telemetry: [{ id: 0, time: 'System', msg: 'Initializing 3D Beach Office Environment & WebSocket Stream...', highlight: false, category: 'general' }],
  telemetryFilter: 'all',
  soundOn: false,
  budget: null,
  providers: {
    gemini: { state: 'unknown' },
    antigravity: { state: 'ready' },
    claude: { state: 'unknown' },
    opencode: { state: 'unknown' },
    hermes: { state: 'unknown' },
    omnirouter: { state: 'unknown' }
  },
  proposalsCount: 0,
  slackUnread: 0,
  slackOpen: false,
  drawers: { agent: false, telemetry: false },
  moreMenuOpen: false,
  departments: [],
  proposalsReload: 0,
  tasks: [],
  taskInspectorFocus: { seq: 0 },
  radio: {
    open: false, station: 'BEACH SOUNDS FM', playing: false, ready: false, title: '', author: '', playlistUrl: '',
    isPlaylist: false, queueLength: 0, index: 0, count: 0, volume: 0.7, spatial: true, listeners: 0, youNear: false,
    elapsedSec: 0, durationSec: 0, error: ''
  }
});

export type UIStore = typeof uiStore;

export function useUIStore<T>(selector: (s: UIState) => T): T {
  return useSyncExternalStore(uiStore.subscribe, () => selector(uiStore.getState()));
}

let telemetrySeq = 1;

/** Append one telemetry event (bounded ring buffer, consecutive duplicates dropped). */
export function pushTelemetry(time: string, msg: string, highlight: boolean, category: TelemetryCategory) {
  uiStore.setState(s => {
    const last = s.telemetry[s.telemetry.length - 1];
    if (last && last.msg === msg) return {};
    const next = s.telemetry.length >= TELEMETRY_BUFFER ? s.telemetry.slice(1 - TELEMETRY_BUFFER) : s.telemetry.slice();
    next.push({ id: telemetrySeq++, time, msg, highlight, category });
    return { telemetry: next };
  });
}

/**
 * Bridge exposed to the legacy runtime. Keeping the surface small and explicit makes it obvious which
 * legacy code paths now feed React, and is the seam future migrations extend.
 */
export const legacyBridge = {
  getState: uiStore.getState,
  setState: uiStore.setState,
  subscribe: uiStore.subscribe,
  pushTelemetry,
  /** Update one provider readiness badge; `title` is kept when omitted. */
  setProviderBadge(key: ProviderKey, state: ProviderHealth, title?: string) {
    uiStore.setState(s => {
      const cur = s.providers[key];
      const nextTitle = title ?? cur?.title;
      if (cur && cur.state === state && cur.title === nextTitle) return {};
      return { providers: { ...s.providers, [key]: { state, title: nextTitle } } };
    });
  },
  setDrawers(agent: boolean, telemetry: boolean) {
    uiStore.setState(s => (s.drawers.agent === agent && s.drawers.telemetry === telemetry) ? {} : { drawers: { agent, telemetry } });
  },
  setRosterStatusText(agentId: string, text: string, color?: string) {
    uiStore.setState(s => {
      const cur = s.rosterStatusText[agentId];
      if (cur && cur.text === text && cur.color === color) return {};
      return { rosterStatusText: { ...s.rosterStatusText, [agentId]: { text, color } } };
    });
  }
};

declare global {
  interface Window {
    uiStore: typeof legacyBridge;
  }
}
