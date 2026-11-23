import { memo } from 'react';
import { useUIStore, type RosterAgent, type StatusOverride } from '../store/uiStore';
import { callLegacy } from '../legacy/legacyGlobals';

interface StatusBadge { className: string; label: string }

/** Authoritative 24/7 organizational status (no night-rest shutdown). Mirrors the server's states. */
export function deriveRosterStatus(a: RosterAgent): StatusBadge {
  const status = (a.status || 'available').toLowerCase();
  const badge = a.visualState?.statusBadge || '';
  const act = a.routine?.currentActivity || '';
  const dest = a.routine?.destination || '';
  if (status === 'blocked' || badge.includes('BLOCKED')) return { className: 'status-blocked', label: '🛑 BLOCKED' };
  if (status.includes('meeting') || badge.includes('MEETING') || badge.includes('STANDUP')) return { className: 'status-meeting', label: '● MEETING' };
  if (status === 'reviewing' || badge.includes('REVIEWING')) return { className: 'status-reviewing', label: '🔍 REVIEWING' };
  if (badge.includes('RESEARCHING')) return { className: 'status-researching', label: '🔬 RESEARCHING' };
  if (status === 'working' || status === 'busy' || badge.includes('WORKING')) return { className: 'status-working', label: '▲ WORKING' };
  if (status === 'chilling' || act === 'eating_lunch' || dest === 'tiki_bar' || dest === 'volleyball') return { className: 'status-break', label: '🌴 ON BREAK' };
  return { className: 'status-idle', label: '● IDLE' };
}

function vitalsSummary(a: RosterAgent): string {
  const v = a.vitals;
  if (v && typeof v.energy === 'number' && !Number.isNaN(v.energy)) {
    return `⚡ ${Math.round(v.energy)}% • ${v.mood || 'Normal'}`;
  }
  const model = (callLegacy('getModelDisplayName', a.model, a.provider) as string | undefined) || a.model || 'N/A';
  return `⚡ N/A • ${model}`;
}

interface CardProps { agent: RosterAgent; statusOverride?: StatusOverride; selected: boolean }

/** Everything a card displays. Polls deliver fresh objects every time, so cards compare by content. */
function cardSignature(a: RosterAgent): string {
  return [a.name, a.title, a.avatar, a.level, a.department, a.status, a.model, a.provider, a.activeTaskTitle,
    a.vitals?.energy, a.vitals?.mood, a.visualState?.statusBadge, a.visualState?.activeTaskTitle,
    a.routine?.currentActivity, a.routine?.destination].join('\u0001');
}

const sameCard = (prev: CardProps, next: CardProps) =>
  prev.selected === next.selected && prev.statusOverride === next.statusOverride &&
  (prev.agent === next.agent || cardSignature(prev.agent) === cardSignature(next.agent));

const RosterCard = memo(function RosterCard({ agent: a, statusOverride, selected }: CardProps) {
  const status = deriveRosterStatus(a);
  const activeTitle = a.activeTaskTitle || a.visualState?.activeTaskTitle;
  const level = a.level || 'STAFF';
  return (
    <div
      className={`agent-card compact-roster-card${selected ? ' active-selected' : ''}`}
      data-agent-id={a.id}
      role="button"
      tabIndex={0}
      title="Click to focus in 3D & view full employee dossier"
      onClick={() => callLegacy('selectRosterAgent', a.id)}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); callLegacy('selectRosterAgent', a.id); } }}
    >
      <div className="agent-row roster-row">
        <div className="roster-identity">
          <span className="roster-avatar">{a.avatar || '🧑‍💻'}</span>
          <div className="roster-names">
            <div className="roster-name">{a.name}</div>
            <div className="roster-title">{a.title}</div>
          </div>
        </div>
        <div className="roster-badges">
          <span className={`agent-badge badge-${(a.level || 'specialist').toLowerCase().replace('_', '')}`}>{level}</span>
          <span
            className={`roster-status-pill ${status.className}`}
            id={`status-${a.id}`}
            style={statusOverride?.color ? { color: statusOverride.color } : undefined}
          >
            {statusOverride?.text ?? status.label}
          </span>
        </div>
      </div>
      {activeTitle && (
        <div className="roster-task">
          <span className="roster-task-pin">📌</span> <span className="roster-task-title" title={activeTitle}>{activeTitle}</span>
        </div>
      )}
      <div className="roster-footer">
        <span className="roster-dept">{a.department}</span>
        <span className="roster-vitals">{vitalsSummary(a)}</span>
      </div>
    </div>
  );
}, sameCard);

/** Left drawer: beach personnel roster. Renders into #agent-drawer; the drawer frame stays legacy-owned. */
export function RosterPanel() {
  const agents = useUIStore(s => s.agents);
  const overrides = useUIStore(s => s.rosterStatusText);
  const selectedId = useUIStore(s => s.selectedAgentId);

  return (
    <>
      <div className="panel-header">
        <div className="panel-header-title">
          <span>🌴 BEACH PERSONNEL</span>
          <span id="agent-count-badge" className="panel-header-live">● Online{agents.length ? ` (${agents.length})` : ''}</span>
        </div>
        <button className="btn btn-glass drawer-close-btn" title="Collapse Personnel Panel" onClick={() => callLegacy('toggleAgentDrawer')}>✕</button>
      </div>
      <div className="agent-list" id="agent-list">
        {agents.map(a => (
          <RosterCard key={a.id} agent={a} statusOverride={overrides[a.id]} selected={a.id === selectedId} />
        ))}
      </div>
    </>
  );
}
