import { useEffect, useMemo, useState } from 'react';
import { useUIStore, type BoardTask, type RosterAgent } from '../../store/uiStore';
import { callLegacy } from '../../legacy/legacyGlobals';
import { useLegacyModalOpen } from '../../legacy/useLegacyModalOpen';

const FALLBACK_DEPARTMENTS = ['Engineering', 'Quality & Testing', 'Research & Strategy', 'Product & Design'];

const PRIORITIES = [
  { value: 'urgent', label: '🚨 Critical' },
  { value: 'high', label: '🔶 High' },
  { value: 'medium', label: '🟡 Medium' },
  { value: 'low', label: '🔹 Low' }
];

const STATUSES = [
  { value: 'backlog', label: 'Backlog' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'review', label: 'In Review' },
  { value: 'completed', label: 'Completed' },
  { value: 'blocked', label: 'Blocked' }
];

const REVIEW_STATUSES = new Set(['review', 'review_by_lead', 'review_by_manager', 'testing']);
const READY_STATUSES = new Set(['ready', 'assigned', 'assigned_to_lead', 'assigned_to_worker']);

const PAGE_SIZE = 200;

interface Filters { dept: string; priority: string; status: string; search: string }
const NO_FILTERS: Filters = { dept: 'ALL', priority: 'ALL', status: 'ALL', search: '' };

const TERMINAL_STATUSES = new Set(['completed', 'rejected', 'cancelled']);
/** Blocked = status blocked, or an open task carrying a block reason (finished tasks keep stale reasons). */
const isBlocked = (t: BoardTask) => t.status === 'blocked' || (Boolean(t.blockReason) && !TERMINAL_STATUSES.has(t.status));

function matches(t: BoardTask, f: Filters): boolean {
  if (f.dept !== 'ALL' && t.department !== f.dept) return false;
  if (f.priority !== 'ALL' && t.priority !== f.priority) return false;
  if (f.status !== 'ALL') {
    if (f.status === 'blocked') { if (!isBlocked(t)) return false; }
    else if (f.status === 'review') { if (!REVIEW_STATUSES.has(t.status)) return false; }
    else if (f.status === 'ready') { if (!READY_STATUSES.has(t.status)) return false; }
    else if (t.status !== f.status) return false;
  }
  const q = f.search.toLowerCase().trim();
  if (q) {
    const hay = [t.title, t.description, t.assignedWorkerId, t.department, t.id].map(v => (v || '').toLowerCase());
    if (!hay.some(v => v.includes(q))) return false;
  }
  return true;
}

function StatusPill({ task, large = false }: { task: BoardTask; large?: boolean }) {
  const blocked = isBlocked(task);
  return (
    <span className={`task-status-pill${blocked ? ' blocked' : ''}${large ? ' large' : ''}`}>
      {blocked ? '⚠️ BLOCKED' : task.status.toUpperCase()}
    </span>
  );
}

function PriorityBadge({ priority }: { priority?: string }) {
  return <span className={`agent-badge priority-badge-${priority || 'medium'}`}>{(priority || 'MED').toUpperCase()}</span>;
}

function workerLabel(task: BoardTask, agents: Map<string, RosterAgent>): string {
  const a = task.assignedWorkerId ? agents.get(task.assignedWorkerId) : undefined;
  if (a) return `${a.avatar || '👤'} ${a.name}`;
  return task.assignedWorkerId ? `👤 ${task.assignedWorkerId}` : '⚪ Unassigned';
}

function TaskCard({ task, selected, agents, onSelect }: { task: BoardTask; selected: boolean; agents: Map<string, RosterAgent>; onSelect: () => void }) {
  return (
    <button type="button" className={`inspector-task-card${selected ? ' active' : ''}`} aria-pressed={selected} onClick={onSelect}>
      <div className="task-card-top">
        <span className="task-card-dept">{task.department || 'GENERAL'}</span>
        <div className="task-card-badges">
          <PriorityBadge priority={task.priority} />
          <StatusPill task={task} />
        </div>
      </div>
      <div className="task-card-title">{task.title}</div>
      <div className="task-card-meta">
        <span>{workerLabel(task, agents)}</span>
        <span className="task-card-id">{task.id}</span>
      </div>
      {isBlocked(task) && <div className="task-card-blocked">⚠️ {task.blockReason || 'Blocked'}</div>}
    </button>
  );
}

function TaskDetail({ task, agents }: { task: BoardTask; agents: Map<string, RosterAgent> }) {
  const blocked = isBlocked(task);
  const agent = task.assignedWorkerId ? agents.get(task.assignedWorkerId) : undefined;
  const subtasks = task.subtasks || [];
  const done = subtasks.filter(s => s.status === 'completed').length;
  const model = agent ? (callLegacy('getModelDisplayName', agent.model, agent.provider) as string | undefined) || agent.model : null;

  return (
    <>
      <div className="task-detail-header">
        <div>
          <div className="task-detail-kicker">{task.department} • <span className="mono">{task.id}</span></div>
          <h3 className="task-detail-title">{task.title}</h3>
        </div>
        <div className="task-card-badges">
          <PriorityBadge priority={task.priority} />
          <StatusPill task={task} large />
        </div>
      </div>

      <div className="task-detail-desc">{task.description || 'No detailed scope description provided.'}</div>

      {blocked ? (
        <div className="task-blocked-banner">
          <div>
            <div className="task-blocked-title">⚠️ Task Blocked</div>
            <div className="task-blocked-reason">Reason: <b>{task.blockReason || 'General blockage'}</b></div>
          </div>
          <button className="btn btn-green btn-compact" onClick={() => callLegacy('toggleTaskBlockFromInspector', task.id, true)}>✅ Unblock Task</button>
        </div>
      ) : (
        <div className="task-block-row">
          <button className="btn btn-glass btn-compact btn-danger-outline" onClick={() => callLegacy('toggleTaskBlockFromInspector', task.id, false)}>⚠️ Mark as Blocked</button>
        </div>
      )}

      <div className="task-panel">
        <div className="task-panel-title">Assigned Personnel</div>
        {agent ? (
          <div className="task-assignee">
            <div className="task-assignee-id">
              <span className="task-assignee-avatar">{agent.avatar || '👤'}</span>
              <div>
                <div className="task-assignee-name">{agent.name}</div>
                <div className="task-assignee-role">{agent.title} ({agent.department})</div>
                <div className="task-assignee-model">⚡ Reasoning Engine: <b>{model}</b></div>
              </div>
            </div>
            <button className="btn btn-blue task-locate-btn" onClick={() => callLegacy('locateAgentFromTask', agent.id, task.id)}>
              <span>📍</span> Locate Agent in 3D
            </button>
          </div>
        ) : (
          <div className="task-panel-empty">No agent currently assigned. Ava Stone or autonomous scheduler will assign upon pipeline trigger.</div>
        )}
      </div>

      {task.engagementId && (
        <div className="task-engagement">
          <span>🛡️ Linked Security Engagement: <b>{task.engagementId}</b></span>
          <button className="btn btn-glass btn-compact" onClick={() => { callLegacy('openEngagementsModal'); callLegacy('closeTaskInspectorModal'); }}>View Engagements</button>
        </div>
      )}

      {task.dependencies && task.dependencies.length > 0 && (
        <div className="task-panel">
          <div className="task-panel-title light">Task Dependencies ({task.dependencies.length})</div>
          {task.dependencies.map(d => <div key={d} className="task-dep">↳ Upstream Dependency: <b>{d}</b></div>)}
        </div>
      )}

      {task.toolExecutions && task.toolExecutions.length > 0 && (
        <div className="task-panel">
          <div className="task-panel-title evidence">Attributable Tool Evidence ({task.toolExecutions.length})</div>
          {task.toolExecutions.map((e, i) => (
            <div key={e.id || i} className="task-evidence">⚡ {e.toolName || 'tool'} • {e.status || 'completed'} ({e.id})</div>
          ))}
        </div>
      )}

      {subtasks.length > 0 && (
        <div className="task-subtasks">
          <div className="task-panel-title light">Pipeline Subtasks ({done}/{subtasks.length})</div>
          {subtasks.map((s, i) => (
            <div key={s.id || i} className={`task-subtask${s.status === 'completed' ? ' done' : ''}`}>
              <span>{s.status === 'completed' ? '✓' : '○'} {s.title}</span>
              <span className="task-subtask-status">[{(s.status || '').toUpperCase()}]</span>
            </div>
          ))}
        </div>
      )}

      <div className="task-detail-actions">
        <button className="btn btn-glass" onClick={() => callLegacy('closeTaskInspectorModal')}>Close</button>
        <button className="btn btn-green task-execute-btn" onClick={() => callLegacy('executeTaskFromInspector', task.id)}>
          <span>🚀</span> Execute / Progress Initiative
        </button>
      </div>
    </>
  );
}

/** Mission Control task board. Content of the legacy #task-inspector-modal frame. */
export function TaskInspectorModal() {
  const open = useLegacyModalOpen('task-inspector-modal');
  const tasks = useUIStore(s => s.tasks);
  const agentList = useUIStore(s => s.agents);
  const storeDepartments = useUIStore(s => s.departments);
  const focus = useUIStore(s => s.taskInspectorFocus);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const agents = useMemo(() => new Map(agentList.map(a => [a.id, a])), [agentList]);
  const departments = storeDepartments.length ? storeDepartments : FALLBACK_DEPARTMENTS;

  // "Show this task" requests from the employee inspector / agent terminal (legacy focusTaskInInspector()).
  useEffect(() => {
    if (!focus.seq) return;
    if (focus.search !== undefined) setFilters({ ...NO_FILTERS, search: focus.search });
    if (focus.taskId) setSelectedId(focus.taskId);
  }, [focus]);

  const filtered = useMemo(() => tasks.filter(t => matches(t, filters)), [tasks, filters]);
  // Keep the selection when it is still visible; otherwise fall back to the first match.
  const selected = filtered.find(t => t.id === selectedId) ?? filtered[0] ?? null;

  // The board can hold thousands of tasks; render them in pages so opening the modal stays instant.
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  useEffect(() => setVisibleCount(PAGE_SIZE), [filters]);
  const shown = useMemo(() => {
    const page = filtered.slice(0, visibleCount);
    // A focused task beyond the first page is still listed (at the end) so its card shows as selected.
    if (selected && !page.includes(selected)) page.push(selected);
    return page;
  }, [filtered, visibleCount, selected]);

  const setFilter = (key: keyof Filters) => (value: string) => setFilters(f => ({ ...f, [key]: value }));

  return (
    <div className="modal-box task-inspector-box">
      <div className="task-inspector-header">
        <div className="task-inspector-heading">
          <span className="task-inspector-icon">📋</span>
          <div>
            <h2 className="task-inspector-title">Company Mission Control — Live Task Board</h2>
            <div className="task-inspector-subtitle">Authoritative Task Telemetry • Real Workplace State</div>
          </div>
        </div>
        <div className="task-inspector-actions">
          <button className="btn btn-green btn-compact" onClick={() => callLegacy('openDispatchFromInspector')}>+ New Initiative</button>
          <button className="btn btn-glass btn-icon" onClick={() => callLegacy('closeTaskInspectorModal')} aria-label="Close task board">✕</button>
        </div>
      </div>

      <div className="task-filter-row">
        <label className="task-filter">
          <span>Dept:</span>
          <select id="task-filter-dept" className="phase-select" value={filters.dept} onChange={e => setFilter('dept')(e.target.value)}>
            <option value="ALL">All Departments</option>
            {departments.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
        </label>
        <label className="task-filter">
          <span>Priority:</span>
          <select id="task-filter-priority" className="phase-select" value={filters.priority} onChange={e => setFilter('priority')(e.target.value)}>
            <option value="ALL">All Priorities</option>
            {PRIORITIES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </label>
        <label className="task-filter">
          <span>Status:</span>
          <select id="task-filter-status" className="phase-select" value={filters.status} onChange={e => setFilter('status')(e.target.value)}>
            <option value="ALL">All Statuses</option>
            {STATUSES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
        <input
          type="search"
          id="task-filter-search"
          className="task-filter-search"
          placeholder="Search initiatives..."
          aria-label="Search initiatives"
          value={filters.search}
          onChange={e => setFilter('search')(e.target.value)}
        />
      </div>

      <div className="task-inspector-layout">
        <div className="task-list-pane" id="inspector-task-list">
          {filtered.length === 0 ? (
            <div className="task-empty">{tasks.length === 0 && open ? 'Loading initiatives…' : 'No initiatives match selected filters.'}</div>
          ) : (
            <>
              <div className="task-count">{filtered.length === tasks.length ? `${tasks.length} initiatives` : `${filtered.length} of ${tasks.length} initiatives`}</div>
              {shown.map(t => (
                <TaskCard key={t.id} task={t} selected={t.id === selected?.id} agents={agents} onSelect={() => setSelectedId(t.id)} />
              ))}
              {filtered.length > visibleCount && (
                <button type="button" className="btn btn-glass task-show-more" onClick={() => setVisibleCount(c => c + PAGE_SIZE)}>
                  Show {Math.min(PAGE_SIZE, filtered.length - visibleCount)} more ({filtered.length - visibleCount} hidden)
                </button>
              )}
            </>
          )}
        </div>
        <div className="task-detail-pane" id="inspector-task-detail">
          {selected ? <TaskDetail task={selected} agents={agents} /> : <div className="task-detail-empty">Select an initiative from the list to view details.</div>}
        </div>
      </div>
    </div>
  );
}
