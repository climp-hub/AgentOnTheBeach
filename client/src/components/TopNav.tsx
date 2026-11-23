import { useEffect, useRef, type ReactNode } from 'react';
import { uiStore, useUIStore, type BudgetState, type ProviderKey } from '../store/uiStore';
import { callLegacy } from '../legacy/legacyGlobals';
import { ModeSwitchers } from './ModeSwitchers';
import { ClockWidget } from './ClockWidget';

/*
 * One control per function. The navbar used to repeat most actions: a workspace-tab row (Workspace /
 * Operations = Tasks, Workforce = Roster, Communication = Slack, Intelligence = Stream, Administration =
 * Settings, Office = the Office View camera) plus the same actions as buttons and again in More.
 * Where each function lives now:
 *   action row  Search · Talk to Ava · Tasks · Engagements · Proposals · Slack · Roster · Stream · Terminal · Dispatch
 *   status row  budget pill (budget & usage) · provider badges (integrations / provider sign-in)
 *   More        Settings · Scope Intake · Hire Specialist · Agent Memories · Tiki Bar · Island Files · Ocean Audio · Fullscreen
 */

const PROVIDERS: { key: ProviderKey; label: string; title: string; open: () => void }[] = [
  { key: 'gemini', label: '⚡ GEMINI', title: 'Gemini status — click for the Integrations Hub', open: () => callLegacy('openIntegrationsModal') },
  { key: 'antigravity', label: '⚡ ANTIGRAVITY', title: 'Google Antigravity (primary) — click to sign in', open: () => callLegacy('openAntigravityAuthModal') },
  { key: 'claude', label: '🧠 CLAUDE', title: 'Claude Code status — click to sign in', open: () => callLegacy('startProviderTerminal', 'claude_code', 'login') },
  { key: 'opencode', label: '💻 OPENCODE', title: 'OpenCode status — click for the Integrations Hub', open: () => callLegacy('openIntegrationsModal') },
  { key: 'hermes', label: '🪶 HERMES', title: 'Hermes ACP status — click for the Integrations Hub', open: () => callLegacy('openIntegrationsModal') },
  { key: 'omnirouter', label: '🌐 ROUTER', title: 'OmniRouter status — click for the Integrations Hub', open: () => callLegacy('openIntegrationsModal') }
];

/** Each More-menu entry runs its action and closes the menu. Nothing here exists elsewhere in the navbar. */
const MORE_ITEMS: { icon: string; label: string; hint?: string; run: () => void }[] = [
  { icon: '⚙️', label: 'Settings', hint: '⌘,', run: () => callLegacy('openSettingsCenter') },
  { icon: '🎯', label: 'Scope Intake', run: () => callLegacy('openEngagementIntakeModal') },
  { icon: '➕', label: 'Hire Specialist', run: () => callLegacy('openHireModal') },
  { icon: '🧠', label: 'Agent Memories', run: () => callLegacy('openMemoryModal') },
  { icon: '🥥', label: 'Tiki Bar Lounge', run: () => callLegacy('openDrinkModal') },
  { icon: '📁', label: 'Island Files', run: () => callLegacy('openWorkspaceModal') },
  { icon: '🎧', label: 'Beach Radio', run: () => uiStore.setState(s => ({ radio: { ...s.radio, open: true } })) }
];

type BudgetTier = { label: string; className: string };

function budgetTier(b: BudgetState | null): BudgetTier {
  if (!b) return { label: 'PREMIUM ACTIVE', className: 'tier-premium' };
  if (!b.allowPremium) return { label: 'FREE ONLY', className: 'tier-free' };
  if (b.spentCents >= b.monthlyCents) return { label: 'EXHAUSTED', className: 'tier-exhausted' };
  return { label: 'PREMIUM OK', className: 'tier-premium' };
}

const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;

function CountBadge({ id, count, className }: { id: string; count: number; className: string }) {
  if (count <= 0) return null;
  return <span id={id} className={`nav-count-badge ${className}`}>{count > 99 ? '99+' : count}</span>;
}

function MoreMenu() {
  const open = useUIStore(s => s.moreMenuOpen);
  const soundOn = useUIStore(s => s.soundOn);
  const isFullscreen = useUIStore(s => s.isFullscreen);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sync = () => uiStore.setState({ isFullscreen: Boolean(document.fullscreenElement) });
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) uiStore.setState({ moreMenuOpen: false });
    };
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [open]);

  const item = (key: string, icon: ReactNode, label: string, run: () => void, id?: string, hint?: string) => (
    <button key={key} id={id} role="menuitem" className="more-menu-item" onClick={() => { run(); uiStore.setState({ moreMenuOpen: false }); }}>
      <span>{icon}</span> {label}
      {hint && <kbd className="more-menu-hint">{hint}</kbd>}
    </button>
  );

  return (
    <div className="more-menu-wrapper" ref={wrapperRef}>
      <button
        className="btn btn-glass"
        id="more-menu-btn"
        title="Additional Tools & Integrations"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => uiStore.setState({ moreMenuOpen: !open })}
      >
        ⋯ More ▾
      </button>
      <div className={`more-menu-dropdown${open ? ' show' : ''}`} id="more-menu-dropdown" role="menu">
        {MORE_ITEMS.map(m => item(m.label, m.icon, m.label, m.run, undefined, m.hint))}
        <div className="more-menu-divider" role="separator" />
        {item('sound', <span id="more-sound-icon">{soundOn ? '🔊' : '🔇'}</span>, soundOn ? 'Ocean Audio: On' : 'Ocean Audio: Off', () => callLegacy('toggleOceanSound'), 'sound-btn')}
        {item('fullscreen', '⛶', isFullscreen ? 'Exit Fullscreen' : 'Fullscreen', () => callLegacy('toggleFullscreen'), 'fullscreen-btn')}
      </div>
    </div>
  );
}

/** The whole top navigation bar. Renders into the legacy `.top-nav` frame. */
export function TopNav() {
  const budget = useUIStore(s => s.budget);
  const providers = useUIStore(s => s.providers);
  const proposalsCount = useUIStore(s => s.proposalsCount);
  const slackUnread = useUIStore(s => s.slackUnread);
  const slackOpen = useUIStore(s => s.slackOpen);
  const drawers = useUIStore(s => s.drawers);
  const tier = budgetTier(budget);

  return (
    <>
      <div className="brand">
        <h1>🏖️ Agent on the Beach</h1>
        <span>3D Autonomous HQ</span>
      </div>

      <ModeSwitchers />

      <div className="schedule-widget" id="schedule-widget">
        <ClockWidget />
      </div>

      <button
        type="button"
        className="schedule-widget budget-widget"
        id="budget-widget"
        title="Monthly Spend vs Budget Cap. Click to configure budget & models."
        onClick={() => callLegacy('openBudgetModal')}
      >
        <span className="clock-display-group">
          <span className="live-clock-badge budget-pill-badge" id="budget-pill-badge">💳 BUDGET</span>
          <span className="clock-text budget-pill-amount" id="budget-pill-amount">
            {budget ? `${dollars(budget.spentCents)} / ${dollars(budget.monthlyCents)}` : '$0.00 / $25.00'}
          </span>
          <span className={`phase-badge budget-tier ${tier.className}`} id="budget-pill-tier">{tier.label}</span>
        </span>
      </button>

      <div id="provider-status-cluster" className="provider-status-cluster" title="Live Integration Statuses">
        {PROVIDERS.map(p => {
          const st = providers[p.key];
          return (
            <button
              type="button"
              key={p.key}
              id={`badge-${p.key}`}
              className={`provider-badge${st.state !== 'unknown' ? ` ${st.state}` : ''}`}
              title={st.title || p.title}
              onClick={p.open}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      <div className="nav-controls">
        <button className="btn btn-glass nav-search-btn" id="global-search-btn" title="Global Command Palette (Cmd+K / Ctrl+K)" onClick={() => callLegacy('openCommandPalette')}>
          <span>🔍</span>
          <span className="search-label">Search...</span>
          <kbd className="kbd-shortcut">⌘K</kbd>
        </button>
        <button className="btn btn-glass nav-btn-ava" id="nav-ava-btn" onClick={() => callLegacy('openManagerVoice')}>👑 Talk to Ava</button>
        <button
          className={`btn btn-glass nav-btn-slack${slackOpen ? ' active' : ''}`}
          id="slack-nav-btn"
          title="Beach Slack (Channels & DMs) — Press [C]"
          aria-pressed={slackOpen}
          onClick={() => callLegacy('toggleSlackDrawer')}
        >
          <span>💬</span>
          <span>Slack</span>
          <CountBadge id="slack-unread-badge" count={slackUnread} className="badge-slack" />
        </button>
        <button className="btn btn-glass" id="nav-tasks-btn" title="Mission Control Task Board" onClick={() => callLegacy('openTaskInspectorModal')}>📋 Tasks</button>
        <button className="btn btn-glass nav-btn-engagements" id="nav-engagements-btn" title="View and Manage Cybersecurity Engagements" onClick={() => callLegacy('openEngagementsModal')}>🛡️ Engagements</button>
        <button className="btn btn-glass nav-btn-proposals" id="proposals-nav-btn" title="Review Pending Scope & Hiring Proposals" onClick={() => callLegacy('openProposalsModal')}>
          ⚖️ Proposals <CountBadge id="proposals-badge" count={proposalsCount} className="badge-proposals" />
        </button>
        <button className={`btn btn-glass${drawers.agent ? ' active' : ''}`} id="agent-drawer-btn" title="Toggle Beach Personnel Drawer" aria-pressed={drawers.agent} onClick={() => callLegacy('toggleAgentDrawer')}>👥 Roster</button>
        <button className={`btn btn-glass${drawers.telemetry ? ' active' : ''}`} id="telemetry-drawer-btn" title="Toggle Live Telemetry Drawer" aria-pressed={drawers.telemetry} onClick={() => callLegacy('toggleTelemetryDrawer')}>⚡ Stream</button>
        <button className="btn btn-glass" id="nav-terminal-btn" title="Agent Terminal — live execution console" onClick={() => callLegacy('openAgentTerminal')}>💻 Terminal</button>
        <button className="btn btn-green" id="nav-dispatch-btn" onClick={() => callLegacy('openDispatchModal')}>🚀 Dispatch</button>
        <MoreMenu />
      </div>
    </>
  );
}
