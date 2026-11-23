import { useCallback, useEffect, useRef, useState } from 'react';
import { getJson } from '../../api';
import { uiStore, useUIStore } from '../../store/uiStore';
import { callLegacy } from '../../legacy/legacyGlobals';
import { useLegacyModalOpen } from '../../legacy/useLegacyModalOpen';
import { Icon } from '../Icon';

/* ---- API shapes (only the fields this view reads) ---- */

interface PendingApproval {
  id?: string;
  requisitionId?: string;
  type?: string;
  roleTitle?: string;
  title?: string;
  department?: string;
  seniority?: string;
  justification?: string;
  reason?: string;
  requiredSkills?: string[] | string;
}
interface DraftEngagement {
  id: string;
  name: string;
  clientName?: string;
  workType?: string;
  priority?: string;
  scope?: { targets?: string[] };
}
interface LearningStatus {
  isRunning: boolean;
  sourcesCount: number;
  patternsCount: number;
  proposalsCount: number;
  promotedProposalsCount: number;
  schedule?: { nextSweepAt?: string; lastSweepAt?: string; sweepIntervalMinutes?: number };
}

interface HireCard extends PendingApproval { key: string; isRec: boolean }

interface ProposalsData {
  scopes: DraftEngagement[];
  hires: HireCard[];
  kpis: { scope: number; hires: number; activeEngagements: number; headcount: number | null };
}

type Load<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error'; message: string };

const DEFAULT_SKILLS = ['Security Recon', 'Vulnerability Assessment', 'Audit'];

function roleOf(h: PendingApproval) { return h.roleTitle || h.title || 'Specialist'; }

function safeTime(ts?: string): string | null {
  if (!ts) return null;
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

async function fetchProposals(signal: AbortSignal): Promise<ProposalsData> {
  const [prop, comp, eng] = await Promise.all([
    getJson<{ pendingApprovals?: PendingApproval[]; recruitmentRecommendations?: PendingApproval[] }>('/api/proposals', signal),
    getJson<{ state?: { engagementsSummary?: { inProgress?: number }; metrics?: { totalAgents?: number } } }>('/api/company/state', signal),
    getJson<{ engagements?: DraftEngagement[] }>('/api/engagements?status=draft', signal)
  ]);
  const approvals = prop.pendingApprovals || [];
  const recs = prop.recruitmentRecommendations || [];
  const scopes = eng.engagements || [];
  const requisitions = approvals.filter(a => a.type === 'hiring_requisition');
  const hires: HireCard[] = [
    ...recs.map(r => ({ ...r, isRec: true })),
    ...requisitions.map(r => ({ ...r, isRec: false }))
  ].map((h, idx) => ({ ...h, key: h.id || h.requisitionId || `req-${idx}` }));

  return {
    scopes,
    hires,
    kpis: {
      scope: scopes.length + approvals.filter(a => a.type === 'scope_authorization').length,
      hires: recs.length + requisitions.length,
      activeEngagements: comp.state?.engagementsSummary?.inProgress || 0,
      headcount: comp.state?.metrics?.totalAgents ?? null
    }
  };
}

/* ---- Pieces ---- */

function EmptyCard({ title, body }: { title: string; body: string }) {
  return (
    <div className="decision-card decision-card-empty">
      <Icon name="checkCircle" size={20} style={{ color: '#34d399' }} />
      <div className="decision-empty-title">{title}</div>
      <div className="decision-empty-body">{body}</div>
    </div>
  );
}

function SectionTitle({ icon, children }: { icon: 'shield' | 'users' | 'activity'; children: string }) {
  return (
    <div className="proposals-section-title">
      <Icon name={icon} /> {children}
    </div>
  );
}

function ScopeCard({ eng, busy, onAuthorize }: { eng: DraftEngagement; busy: boolean; onAuthorize: (active: boolean) => void }) {
  return (
    <div className="decision-card decision-card-scope">
      <div className="decision-card-header">
        <div className="decision-card-title-group">
          <div className="decision-badges">
            <span className="badge-enterprise badge-warning">Scope Authorization</span>
            <span className="badge-enterprise badge-default">{(eng.priority || 'HIGH').toUpperCase()} PRIORITY</span>
          </div>
          <h3 className="decision-card-title">{eng.name}</h3>
          <div className="decision-card-meta">
            <span>Client: <b>{eng.clientName}</b></span>
            <span>Work Type: <b>{eng.workType}</b></span>
          </div>
        </div>
      </div>
      <div className="decision-card-body">
        <div className="decision-justification">
          <span className="decision-label">In-Scope Targets:</span> {(eng.scope?.targets || []).join(', ')}
        </div>
      </div>
      <div className="decision-card-actions">
        <button className="btn-enterprise btn-outline" disabled={busy} onClick={() => onAuthorize(false)}>Passive Scope Only</button>
        <button className="btn-enterprise btn-primary" disabled={busy} onClick={() => onAuthorize(true)}>
          <Icon name="check" /> Authorize Active Testing
        </button>
      </div>
    </div>
  );
}

function HireCardView({ hire }: { hire: HireCard }) {
  const role = roleOf(hire);
  const department = hire.department || 'Security Operations';
  const seniority = hire.seniority || 'SENIOR';
  const skills = Array.isArray(hire.requiredSkills) ? hire.requiredSkills : hire.requiredSkills ? [hire.requiredSkills] : DEFAULT_SKILLS;
  return (
    <div className="decision-card decision-card-hire">
      <div className="decision-card-header">
        <div className="decision-card-title-group">
          <div className="decision-badges">
            <span className="badge-enterprise badge-purple">{hire.isRec ? 'RECRUITMENT RECOMMENDATION' : 'HIRING REQUISITION'}</span>
            <span className="badge-enterprise badge-default">SENIORITY: {seniority}</span>
          </div>
          <h3 className="decision-card-title">{role}</h3>
          <div className="decision-card-meta">
            <span>Department: <b className="decision-dept">{department}</b></span>
          </div>
        </div>
        <span className="badge-enterprise badge-warning">+1 Headcount</span>
      </div>
      <div className="decision-card-body">
        <div className="decision-justification">
          <span className="decision-label">Operational Need:</span>{' '}
          {hire.justification || hire.reason || 'Capacity demand exceeds current department headcount.'}
        </div>
        <div className="decision-skills">
          <span className="decision-label">Core Competencies:</span>
          <div className="decision-skills-row">
            {skills.map((s, i) => <span key={`${s}-${i}`} className="badge-enterprise badge-default">{s}</span>)}
          </div>
        </div>
        <div className="decision-consequences-box">
          <Icon name="alertTriangle" size={14} />
          <div>
            <b>Operational Impact:</b> Approval provisions a workstation on the beach deck, allocates background LLM inference
            capacity, and increments organizational headcount by 1 seat.
          </div>
        </div>
      </div>
      <div className="decision-card-actions">
        <button className="btn-enterprise btn-outline" onClick={() => callLegacy('deferRecruitmentProposal', hire.key, role)}>
          <Icon name="clock" size={12} /> Defer / Review Later
        </button>
        {/* Opens the legacy confirmation dialog; on confirm the runtime hires and asks this view to reload. */}
        <button className="btn-enterprise btn-primary" onClick={() => callLegacy('initiateHireConfirmation', hire.key, department, role, seniority)}>
          <Icon name="check" /> Approve Hire & Provision Workstation
        </button>
      </div>
    </div>
  );
}

function LearningTelemetry({ reloadToken }: { reloadToken: number }) {
  const [state, setState] = useState<Load<LearningStatus>>({ status: 'loading' });
  const [retry, setRetry] = useState(0);
  const [correlationId] = useState(() => `ERR-TEL-${Date.now().toString(36).toUpperCase().slice(-6)}`);

  useEffect(() => {
    const ctrl = new AbortController();
    getJson<{ success: boolean; status?: LearningStatus }>('/api/learning/status', ctrl.signal)
      .then(d => {
        if (!d.success || !d.status) throw new Error('Invalid status payload');
        setState({ status: 'ready', data: d.status });
      })
      .catch(err => { if (!ctrl.signal.aborted) setState({ status: 'error', message: String(err?.message || err) }); });
    return () => ctrl.abort();
  }, [reloadToken, retry]);

  if (state.status === 'loading') return <div className="proposals-loading">Loading learning telemetry…</div>;
  if (state.status === 'error') {
    return (
      <div className="enterprise-error-banner" role="alert">
        <div className="proposals-error-row">
          <Icon name="alertCircle" size={16} style={{ color: '#fbbf24', marginTop: 2 }} />
          <div style={{ flex: 1 }}>
            <div className="proposals-error-title">Learning Telemetry Stream Degraded</div>
            <div className="proposals-error-body">Autonomous learning engine running in local cached mode. Background scheduled sweeps remain active.</div>
            <div className="proposals-error-id">Diagnostic Correlation ID: {correlationId}</div>
          </div>
          <button className="btn-enterprise btn-outline btn-compact" onClick={() => { setState({ status: 'loading' }); setRetry(r => r + 1); }}>
            <Icon name="refresh" size={12} /> Retry
          </button>
        </div>
      </div>
    );
  }

  const st = state.data;
  const stats: [string, number, string][] = [
    ['Sources', st.sourcesCount, '#38bdf8'],
    ['Patterns', st.patternsCount, '#fbbf24'],
    ['Proposals', st.proposalsCount, '#c084fc'],
    ['Promoted', st.promotedProposalsCount, '#34d399']
  ];
  return (
    <div className="decision-card learning-card">
      <div className="learning-header">
        <div className="learning-status">
          <span className={`badge-enterprise ${st.isRunning ? 'badge-success' : 'badge-warning'}`}>
            {st.isRunning ? '● ACTIVE SWEEP ENGINE' : '○ ENGINE IDLE'}
          </span>
          <span className="learning-cycle">Cycle: <b>{st.schedule?.sweepIntervalMinutes || 30}m</b></span>
        </div>
        <span className="learning-times">
          Last: {safeTime(st.schedule?.lastSweepAt) ?? 'Recently'} • Next: {safeTime(st.schedule?.nextSweepAt) ?? '30m'}
        </span>
      </div>
      <div className="learning-stats">
        {stats.map(([label, value, color]) => (
          <div key={label} className="learning-stat">
            <div className="learning-stat-label">{label}</div>
            <div className="learning-stat-value" style={{ color }}>{value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---- Modal ---- */

/** Executive Proposals & Approvals. Content of the legacy #proposals-modal frame. */
export function ProposalsModal() {
  const open = useLegacyModalOpen('proposals-modal');
  const reloadToken = useUIStore(s => s.proposalsReload);
  const rosterSize = useUIStore(s => s.agents.length);
  const [state, setState] = useState<Load<ProposalsData>>({ status: 'loading' });
  const [busyScope, setBusyScope] = useState<string | null>(null);
  const hasData = useRef(false);

  const load = useCallback((signal: AbortSignal) => {
    // Keep showing the previous data while refreshing; only the first load shows placeholders.
    if (!hasData.current) setState({ status: 'loading' });
    fetchProposals(signal)
      .then(data => {
        hasData.current = true;
        setState({ status: 'ready', data });
        uiStore.setState({ proposalsCount: data.kpis.scope + data.kpis.hires });
      })
      .catch(err => { if (!signal.aborted) setState({ status: 'error', message: String(err?.message || err) }); });
  }, []);

  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    load(ctrl.signal);
    return () => ctrl.abort();
  }, [open, reloadToken, load]);

  const authorize = async (engId: string, active: boolean) => {
    setBusyScope(engId);
    try {
      await callLegacy('authorizeEngagementScope', engId, active);
    } finally {
      setBusyScope(null);
      uiStore.setState(s => ({ proposalsReload: s.proposalsReload + 1 }));
    }
  };

  const data = state.status === 'ready' ? state.data : null;
  const kpis: [string, string, string, string][] = [
    ['Pending Scope', data ? String(data.kpis.scope) : '–', '#fbbf24', 'Authorizations required'],
    ['Recruitment Req', data ? String(data.kpis.hires) : '–', '#c084fc', 'Requisitions in queue'],
    ['Active Engagements', data ? String(data.kpis.activeEngagements) : '–', '#38bdf8', 'In security testing'],
    ['Active Headcount', data ? String(data.kpis.headcount ?? rosterSize) : '–', '#34d399', 'Voxel agents active']
  ];

  return (
    <div className="modal-box proposals-box">
      <div className="proposals-header">
        <div className="modal-breadcrumb">Executive Governance & Workforce Operations</div>
        <div className="proposals-header-row">
          <div className="proposals-heading">
            <Icon name="scale" size={18} className="text-primary" />
            <div>
              <h2 id="proposals-modal-title" className="proposals-title">Executive Proposals & Approvals</h2>
              <div className="proposals-subtitle">Autonomous Workforce Governance • Scope Approvals & Recruitment Decisions</div>
            </div>
          </div>
          <div className="proposals-header-actions">
            <button className="btn-enterprise btn-outline btn-compact" onClick={() => uiStore.setState(s => ({ proposalsReload: s.proposalsReload + 1 }))}>
              <Icon name="refresh" size={12} /> Sync Queue
            </button>
            <button className="btn-enterprise btn-ghost btn-icon" onClick={() => callLegacy('closeProposalsModal')} aria-label="Close dialog">
              <Icon name="x" size={16} />
            </button>
          </div>
        </div>
      </div>

      <div id="proposals-kpi-bar" className="enterprise-kpi-grid">
        {kpis.map(([label, value, color, hint]) => (
          <div key={label} className="kpi-card">
            <div className="kpi-label">{label}</div>
            <div className="kpi-value" style={{ color }}>{value}</div>
            <div className="kpi-hint">{hint}</div>
          </div>
        ))}
      </div>

      <div className="proposals-body">
        {state.status === 'error' && (
          <div className="enterprise-error-banner" role="alert">Could not load proposals: {state.message}</div>
        )}

        <section>
          <SectionTitle icon="shield">Pending Engagement Scope Authorizations</SectionTitle>
          <div className="proposals-list">
            {!data ? (
              state.status === 'loading' && <div className="proposals-loading">Checking pending scope authorizations...</div>
            ) : data.scopes.length === 0 ? (
              <EmptyCard title="All Scopes Fully Authorized" body="No pending client engagement scopes require executive approval." />
            ) : (
              data.scopes.map(eng => (
                <ScopeCard key={eng.id} eng={eng} busy={busyScope === eng.id} onAuthorize={active => authorize(eng.id, active)} />
              ))
            )}
          </div>
        </section>

        <section>
          <SectionTitle icon="users">Staffing Requisitions & Recruitment Recommendations</SectionTitle>
          <div className="proposals-list proposals-list-wide">
            {!data ? (
              state.status === 'loading' && <div className="proposals-loading">Checking hiring requisitions...</div>
            ) : data.hires.length === 0 ? (
              <EmptyCard title="Department Staffing Balanced" body="No active recruitment requisitions pending executive sign-off." />
            ) : (
              data.hires.map(h => <HireCardView key={h.key} hire={h} />)
            )}
          </div>
        </section>

        <section>
          <SectionTitle icon="activity">Continuous Learning & Workforce Adaptation Telemetry</SectionTitle>
          {open && <LearningTelemetry reloadToken={reloadToken} />}
        </section>
      </div>
    </div>
  );
}
