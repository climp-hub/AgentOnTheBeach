import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { EventEmitter } from 'events';
import { OrgChart } from './OrgChart';
import { TaskBoard } from './TaskBoard';
import { PersistenceConfig } from './PersistenceConfig';
import { SecretRedactor } from './SecretRedactor';
import { SecureExecutionRuntime } from './SecureExecutionRuntime';
import { SkillRegistry } from '../skills/SkillRegistry';
import { AgentProfile, TaskPriority, TaskReview } from './types';

/**
 * Phase 3: Ponytail Engineering Gate.
 *
 * Auditable review lifecycle for code deliverables, layered on the existing
 * TaskBoard (status, reviews, evidence, completion), OrgChart (identities),
 * SkillRegistry (eng:ponytail-discipline) and SecureExecutionRuntime (tests).
 *
 * Lifecycle:
 *   planning -> implementing -> submitted -> tests_executed -> (ponytail review)
 *     -> awaiting_qa -> (independent QA) -> awaiting_boss_approval? -> accepted
 *   Any review may send the gate to needs_changes / blocked; the developer
 *   remediates by resubmitting, which starts a new round.
 *
 * This service never merges, deploys, or writes to the repository.
 */

export const PONYTAIL_SKILL_ID = 'eng:ponytail-discipline';

export type EngineeringReviewDecision = 'PASS' | 'NEEDS_CHANGES' | 'BLOCKED';
export type FindingSeverity = 'critical' | 'high' | 'medium' | 'low';
export type AssessmentVerdict = 'adequate' | 'concern' | 'failing';

export type EngineeringGateStatus =
  | 'planning'
  | 'implementing'
  | 'submitted'
  | 'tests_executed'
  | 'needs_changes'
  | 'blocked'
  | 'awaiting_qa'
  | 'awaiting_boss_approval'
  | 'accepted';

export type FindingCategory =
  | 'reuse'
  | 'dependencies'
  | 'excessive-change'
  | 'yagni'
  | 'error-handling'
  | 'security'
  | 'regression-tests'
  | 'test-execution'
  | 'performance'
  | 'accessibility'
  | 'validation'
  | 'protected-boundary'
  | 'protected-evidence';

export interface EngineeringFinding {
  id: string;
  severity: FindingSeverity;
  category: FindingCategory;
  title: string;
  detail: string;
  file?: string;
  recommendation: string;
}

export interface ChangedFile {
  path: string;
  additions: number;
  deletions: number;
}

export interface ImplementationDisclosure {
  implemented: string;
  reused: string[];
  skipped: string[];
  risks: string[];
}

export interface ImplementationSubmission {
  round: number;
  authorId: string;
  submittedAt: string;
  changedFiles: ChangedFile[];
  addedDependencies: string[];
  disclosure: ImplementationDisclosure;
  protectedChangeJustification?: string;
  patchHash?: string;
}

export interface TestRunRecord {
  id: string;
  round: number;
  command: string;
  requestedBy: string;
  executedAt: string;
  success: boolean;
  exitCode: number;
  durationMs: number;
  isolated: boolean;
  containerId?: string;
  networkAllowed: boolean;
  outputExcerpt: string;
  error?: string;
}

export interface Assessment {
  verdict: AssessmentVerdict;
  summary: string;
}

export interface PonytailReview {
  reviewId: string;
  round: number;
  authorId: string;
  reviewerId: string;
  reviewerName: string;
  skillId: string;
  skillVersion: string;
  reviewedAt: string;
  changedFiles: string[];
  existingUtilitiesConsidered: string[];
  codeReuseAssessment: Assessment;
  testCoverageAssessment: Assessment;
  securityAssessment: Assessment;
  performanceAssessment: Assessment;
  complexityAssessment: Assessment;
  findings: EngineeringFinding[];
  recommendedChanges: string[];
  decision: EngineeringReviewDecision;
  testRunId?: string;
}

export interface QaReview {
  reviewId: string;
  round: number;
  reviewerId: string;
  reviewerName: string;
  decision: EngineeringReviewDecision;
  notes: string;
  reviewedAt: string;
  ponytailReviewId: string;
}

export interface AuditEntry {
  seq: number;
  at: string;
  actorId: string;
  action: string;
  fromStatus: EngineeringGateStatus | null;
  toStatus: EngineeringGateStatus;
  detail: string;
  prevHash: string;
  hash: string;
}

export interface EngineeringGateRecord {
  id: string;
  taskId: string;
  title: string;
  requestedBy: string;
  priority: TaskPriority;
  leadId: string;
  developerId: string;
  status: EngineeringGateStatus;
  discipline: {
    skillId: string;
    version: string;
    provenance: string;
    license: string;
    neverConstraints: string[];
    hydrated: boolean;
    assignedTo: string;
    assignedAt: string;
  };
  plan?: { authorId: string; summary: string; existingUtilitiesConsidered: string[]; plannedAt: string };
  submissions: ImplementationSubmission[];
  testRuns: TestRunRecord[];
  ponytailReviews: PonytailReview[];
  qaAssignment?: { reviewerId: string; reviewerName: string; assignedAt: string; round: number };
  qaReviews: QaReview[];
  requiresBossApproval: boolean;
  bossApproval?: { approverId: string; decision: 'approved' | 'rejected'; notes: string; decidedAt: string };
  auditTrail: AuditEntry[];
  createdAt: string;
  updatedAt: string;
}

type TestRuntime = Pick<SecureExecutionRuntime, 'executeCommand'>;

/** Files whose modification requires explicit justification and Human Boss approval. */
export const PROTECTED_BOUNDARIES: { pattern: RegExp; label: string }[] = [
  { pattern: /^public\/voxel-characters\.js$/, label: 'Voxel characters' },
  { pattern: /^src\/character\//, label: 'Voxel characters & animations' },
  { pattern: /^src\/physics\//, label: 'Physics / seating' },
  { pattern: /^src\/workplace\//, label: 'Workstations & seating' },
  { pattern: /^src\/core\/WorkdayScheduler\.ts$/, label: 'Workplace scheduler' },
  { pattern: /^src\/connection\/adapters\/(GoogleAntigravityAdapter|ClaudeCodeAdapter)\.ts$/, label: 'Provider authentication' },
  { pattern: /^src\/connection\/(CredentialVault|AuthTerminalService)\.ts$/, label: 'Provider authentication' },
  { pattern: /^src\/design\//, label: 'Design Intelligence Center' },
  { pattern: /^src\/core\/(SecureExecutionRuntime|ScopeValidator|EvidenceValidator|TrustedExecutiveAuth|FindingsService|EngineeringReviewService)\.ts$/, label: 'Security & review governance' }
];

/** Paths that hold evidence or runtime state and must never be modified by a code deliverable. */
const PROTECTED_EVIDENCE = /^(data\/|workspace\/|\.git\/)|(^|\/)evidence\//;

const ALLOWED_TEST_COMMANDS = ['npm test', 'npm run test', 'npm run build', 'npx tsc', 'npx tsx tests/', 'node --test'];
const SHELL_METACHARS = /[;&|`<>$\\\n\r]/;

const SEVERITY_RANK: Record<FindingSeverity, number> = { critical: 0, high: 1, medium: 2, low: 3 };

export class EngineeringReviewService {
  private org: OrgChart;
  private taskBoard: TaskBoard;
  private bus?: EventEmitter;
  private skills: SkillRegistry;
  private runtime: TestRuntime;
  private skillsDir: string;

  constructor(options: {
    org: OrgChart;
    taskBoard: TaskBoard;
    bus?: EventEmitter;
    skillRegistry?: SkillRegistry;
    runtime?: TestRuntime;
    skillsDir?: string;
  }) {
    this.org = options.org;
    this.taskBoard = options.taskBoard;
    this.bus = options.bus;
    this.skills = options.skillRegistry || SkillRegistry.getInstance();
    this.runtime = options.runtime || SecureExecutionRuntime.getInstance();
    this.skillsDir = options.skillsDir || path.resolve(process.cwd(), 'skills');
  }

  // ===========================================================================
  // Persistence
  // ===========================================================================

  private filePath(): string {
    return PersistenceConfig.getFilePath('engineering_reviews.json');
  }

  public getGates(): EngineeringGateRecord[] {
    try {
      const fp = this.filePath();
      if (fs.existsSync(fp)) {
        const parsed = JSON.parse(fs.readFileSync(fp, 'utf-8'));
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (err) {
      console.error('[EngineeringReviewService] Failed to read engineering_reviews.json:', err);
    }
    return [];
  }

  public getGate(id: string): EngineeringGateRecord | undefined {
    return this.getGates().find(g => g.id === id);
  }

  private save(gate: EngineeringGateRecord): void {
    const all = this.getGates();
    const idx = all.findIndex(g => g.id === gate.id);
    if (idx >= 0) all[idx] = gate; else all.push(gate);
    const fp = this.filePath();
    fs.mkdirSync(path.dirname(fp), { recursive: true });
    fs.writeFileSync(fp, JSON.stringify(all, null, 2), 'utf-8');
  }

  private load(id: string): EngineeringGateRecord {
    const gate = this.getGate(id);
    if (!gate) throw new Error(`Engineering review gate "${id}" not found.`);
    return gate;
  }

  // ===========================================================================
  // Audit trail (hash-chained, append-only)
  // ===========================================================================

  private static hashEntry(e: Omit<AuditEntry, 'hash'>): string {
    return crypto.createHash('sha256')
      .update([e.seq, e.at, e.actorId, e.action, e.fromStatus, e.toStatus, e.detail, e.prevHash].join('|'))
      .digest('hex');
  }

  private transition(gate: EngineeringGateRecord, actorId: string, action: string, to: EngineeringGateStatus, detail: string): void {
    const prev = gate.auditTrail[gate.auditTrail.length - 1];
    const base: Omit<AuditEntry, 'hash'> = {
      seq: gate.auditTrail.length,
      at: new Date().toISOString(),
      actorId,
      action,
      fromStatus: prev ? gate.status : null,
      toStatus: to,
      detail,
      prevHash: prev ? prev.hash : 'genesis'
    };
    gate.auditTrail.push({ ...base, hash: EngineeringReviewService.hashEntry(base) });
    gate.status = to;
    gate.updatedAt = base.at;
    this.bus?.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'task:progress',
      timestamp: base.at,
      taskId: gate.taskId,
      agentId: actorId,
      message: `🧪 Engineering Gate ${gate.id}: ${action} → ${to.toUpperCase()} (${detail})`
    });
  }

  /** Verifies the audit hash chain has not been tampered with. */
  public verifyAuditTrail(gateId: string): { valid: boolean; brokenAt?: number } {
    const gate = this.load(gateId);
    let prevHash = 'genesis';
    for (const entry of gate.auditTrail) {
      const { hash, ...rest } = entry;
      if (rest.prevHash !== prevHash || EngineeringReviewService.hashEntry(rest) !== hash) {
        return { valid: false, brokenAt: entry.seq };
      }
      prevHash = hash;
    }
    return { valid: true };
  }

  private assertStatus(gate: EngineeringGateRecord, allowed: EngineeringGateStatus[], action: string): void {
    if (!allowed.includes(gate.status)) {
      throw new Error(`Invalid Engineering Gate transition: cannot ${action} while gate is "${gate.status}" (allowed from: ${allowed.join(', ')}).`);
    }
  }

  private profile(id: string): AgentProfile {
    const agent = this.org.getAgent(id);
    if (!agent) throw new Error(`Agent "${id}" not found in organization.`);
    return agent.profile;
  }

  private assertCaller(claimedId: string, callerAuth?: { authenticatedAgentId?: string }): void {
    if (callerAuth?.authenticatedAgentId && callerAuth.authenticatedAgentId !== claimedId) {
      throw new Error(`Reviewer Impersonation Violation: Caller "${callerAuth.authenticatedAgentId}" cannot act as "${claimedId}".`);
    }
  }

  // ===========================================================================
  // 1. Human Boss assigns engineering task -> Engineering Lead receives Ponytail
  // ===========================================================================

  /** Ensures eng:ponytail-discipline is discovered and hydrated; fails closed if absent. */
  public loadPonytailDiscipline() {
    if (!this.skills.getSkill(PONYTAIL_SKILL_ID)) {
      this.skills.discoverLocalSkills(this.skillsDir);
    }
    const skill = this.skills.hydrateSkill(PONYTAIL_SKILL_ID);
    if (!skill || !skill.instructions) {
      throw new Error(`Engineering Gate failed closed: required skill "${PONYTAIL_SKILL_ID}" could not be discovered or hydrated from ${this.skillsDir}.`);
    }
    if (!this.skills.isSkillEnabled(PONYTAIL_SKILL_ID)) {
      throw new Error(`Engineering Gate failed closed: skill "${PONYTAIL_SKILL_ID}" is disabled.`);
    }
    return skill;
  }

  public assignImplementationTask(params: {
    title: string;
    description: string;
    requestedBy?: string;
    leadId?: string;
    developerId?: string;
    priority?: TaskPriority;
  }): EngineeringGateRecord {
    const title = (params.title || '').trim();
    const description = (params.description || '').trim();
    if (!title) throw new Error('Engineering task title is required.');
    if (!description) throw new Error('Engineering task description is required.');

    const requestedBy = params.requestedBy || 'boss-user';
    const leadId = params.leadId || 'lead-alex';
    const developerId = params.developerId || 'dev-devon';
    const priority: TaskPriority = params.priority || 'medium';

    const lead = this.profile(leadId);
    if (lead.department !== 'Engineering & Automation' || lead.level !== 'TEAM_LEAD') {
      throw new Error(`Agent "${lead.name}" is not an Engineering Lead (department: ${lead.department}, level: ${lead.level}).`);
    }
    const developer = this.profile(developerId);
    if (developer.id === lead.id) {
      throw new Error('Engineering Lead and Developer must be different agents so the lead can review independently.');
    }
    if (developer.isReviewerClass || developer.agentClass === 'reviewer') {
      throw new Error(`Reviewer Class Invariant: "${developer.name}" is a reviewer-class agent and cannot author code deliverables.`);
    }

    const skill = this.loadPonytailDiscipline();
    const policy = this.skills.canAgentExecuteSkill(
      { id: lead.id, role: lead.title, department: lead.department, capabilities: lead.skills },
      PONYTAIL_SKILL_ID
    );
    if (!policy.canExecute) {
      throw new Error(`Engineering Lead cannot receive ${PONYTAIL_SKILL_ID}: ${policy.reason}`);
    }
    this.skills.assignSkillToRole(PONYTAIL_SKILL_ID, lead.title);

    const task = this.taskBoard.createTask(
      title,
      `${description}\n\n[Engineering Gate] Implementation governed by ${PONYTAIL_SKILL_ID}; independent QA review required before acceptance.`,
      'Engineering & Automation',
      priority,
      requestedBy,
      { assignedLeadId: lead.id, assignedWorkerId: developer.id }
    );

    const now = new Date().toISOString();
    const gate: EngineeringGateRecord = {
      id: `eng-gate-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      taskId: task.id,
      title,
      requestedBy,
      priority,
      leadId: lead.id,
      developerId: developer.id,
      status: 'planning',
      discipline: {
        skillId: skill.id,
        version: skill.version,
        provenance: skill.provenance,
        license: skill.license,
        neverConstraints: skill.neverConstraints || [],
        hydrated: Boolean(skill.isHydrated && skill.instructions),
        assignedTo: lead.id,
        assignedAt: now
      },
      submissions: [],
      testRuns: [],
      ponytailReviews: [],
      qaReviews: [],
      requiresBossApproval: priority === 'high' || priority === 'urgent',
      auditTrail: [],
      createdAt: now,
      updatedAt: now
    };
    this.transition(gate, requestedBy, 'assign_implementation_task', 'planning',
      `Assigned to ${lead.name} with ${skill.id}@${skill.version}; developer ${developer.name}`);
    this.taskBoard.addEvidence(task.id, `engineering-gate:${gate.id}`);
    this.save(gate);
    return gate;
  }

  /** Returns the hydrated Ponytail instructions for the Engineering Lead's prompt context. */
  public getDisciplineInstructions(gateId: string): string {
    this.load(gateId);
    return this.loadPonytailDiscipline().instructions || '';
  }

  // ===========================================================================
  // 2. Engineering Lead plans implementation
  // ===========================================================================

  public submitPlan(gateId: string, params: {
    leadId: string;
    summary: string;
    existingUtilitiesConsidered: string[];
    callerAuth?: { authenticatedAgentId?: string };
  }): EngineeringGateRecord {
    const gate = this.load(gateId);
    this.assertStatus(gate, ['planning'], 'submit plan');
    this.assertCaller(params.leadId, params.callerAuth);
    if (params.leadId !== gate.leadId) {
      throw new Error(`Only the assigned Engineering Lead (${gate.leadId}) can submit the implementation plan.`);
    }
    const summary = (params.summary || '').trim();
    if (!summary) throw new Error('Implementation plan summary is required.');
    const utilities = Array.isArray(params.existingUtilitiesConsidered)
      ? params.existingUtilitiesConsidered.map(u => String(u).trim()).filter(Boolean)
      : [];

    gate.plan = { authorId: params.leadId, summary, existingUtilitiesConsidered: utilities, plannedAt: new Date().toISOString() };
    this.transition(gate, params.leadId, 'submit_plan', 'implementing', `Plan recorded; ${utilities.length} existing utilities considered`);
    this.taskBoard.updateStatus(gate.taskId, 'delegated_to_worker', `Engineering plan approved by lead; delegated to ${gate.developerId}.`);
    this.save(gate);
    return gate;
  }

  // ===========================================================================
  // 3. Developer implements changes (submission / remediation)
  // ===========================================================================

  public static parsePatch(patch: string): { files: ChangedFile[]; addedLines: Map<string, string[]> } {
    const files = new Map<string, ChangedFile>();
    const addedLines = new Map<string, string[]>();
    let current: string | null = null;
    for (const line of patch.split('\n')) {
      if (line.startsWith('+++ ')) {
        const target = line.slice(4).trim().replace(/^b\//, '');
        current = target === '/dev/null' ? null : target;
        if (current && !files.has(current)) {
          files.set(current, { path: current, additions: 0, deletions: 0 });
          addedLines.set(current, []);
        }
      } else if (line.startsWith('--- ')) {
        const source = line.slice(4).trim().replace(/^a\//, '');
        // Deleted files are tracked under their source path
        current = source === '/dev/null' ? null : source;
        if (current && !files.has(current)) {
          files.set(current, { path: current, additions: 0, deletions: 0 });
          addedLines.set(current, []);
        }
      } else if (current && line.startsWith('+')) {
        files.get(current)!.additions++;
        addedLines.get(current)!.push(line.slice(1));
      } else if (current && line.startsWith('-')) {
        files.get(current)!.deletions++;
      }
    }
    return { files: Array.from(files.values()), addedLines };
  }

  private static normalizeRepoPath(p: string): string {
    const raw = String(p || '').trim().replace(/\\/g, '/');
    if (!raw) throw new Error('Changed file path cannot be empty.');
    if (raw.startsWith('/') || /^[a-zA-Z]:/.test(raw)) {
      throw new Error(`Changed file path "${raw}" must be repository-relative.`);
    }
    const normalized = path.posix.normalize(raw);
    if (normalized === '..' || normalized.startsWith('../')) {
      throw new Error(`Changed file path "${raw}" escapes the repository root.`);
    }
    return normalized;
  }

  /** Transient per-round patch content (not persisted; only its hash is). */
  private patchCache: Map<string, Map<string, string[]>> = new Map();

  public submitImplementation(gateId: string, params: {
    authorId: string;
    patch?: string;
    changedFiles?: ChangedFile[];
    addedDependencies?: string[];
    disclosure: ImplementationDisclosure;
    protectedChangeJustification?: string;
    callerAuth?: { authenticatedAgentId?: string };
  }): EngineeringGateRecord {
    const gate = this.load(gateId);
    this.assertStatus(gate, ['implementing', 'needs_changes', 'blocked'], 'submit implementation');
    this.assertCaller(params.authorId, params.callerAuth);
    if (params.authorId !== gate.developerId) {
      throw new Error(`Only the assigned developer (${gate.developerId}) can submit the implementation.`);
    }
    if (!params.disclosure || typeof params.disclosure.implemented !== 'string' || !params.disclosure.implemented.trim()) {
      throw new Error('Ponytail mandatory disclosure requires a non-empty "implemented" summary.');
    }

    let files: ChangedFile[] = [];
    let addedLines = new Map<string, string[]>();
    if (typeof params.patch === 'string' && params.patch.trim()) {
      const parsed = EngineeringReviewService.parsePatch(params.patch);
      files = parsed.files;
      addedLines = parsed.addedLines;
    } else if (Array.isArray(params.changedFiles)) {
      files = params.changedFiles.map(f => ({
        path: f.path,
        additions: Math.max(0, Number(f.additions) || 0),
        deletions: Math.max(0, Number(f.deletions) || 0)
      }));
    }
    if (files.length === 0) {
      throw new Error('Implementation submission must include a patch or at least one changed file.');
    }
    files = files.map(f => ({ ...f, path: EngineeringReviewService.normalizeRepoPath(f.path) }));
    const normalizedAdded = new Map<string, string[]>();
    for (const [p, lines] of addedLines) normalizedAdded.set(EngineeringReviewService.normalizeRepoPath(p), lines);

    const round = gate.submissions.length + 1;
    const toList = (v: unknown) => Array.isArray(v) ? v.map(x => String(x).trim()).filter(Boolean) : [];
    gate.submissions.push({
      round,
      authorId: params.authorId,
      submittedAt: new Date().toISOString(),
      changedFiles: files,
      addedDependencies: toList(params.addedDependencies),
      disclosure: {
        implemented: params.disclosure.implemented.trim(),
        reused: toList(params.disclosure.reused),
        skipped: toList(params.disclosure.skipped),
        risks: toList(params.disclosure.risks)
      },
      protectedChangeJustification: params.protectedChangeJustification?.trim() || undefined,
      patchHash: params.patch ? crypto.createHash('sha256').update(params.patch).digest('hex') : undefined
    });
    this.patchCache.set(`${gate.id}#${round}`, normalizedAdded);

    const remediation = round > 1;
    this.transition(gate, params.authorId, remediation ? 'remediation_submitted' : 'implementation_submitted', 'submitted',
      `Round ${round}: ${files.length} file(s), +${files.reduce((s, f) => s + f.additions, 0)}/-${files.reduce((s, f) => s + f.deletions, 0)}`);
    this.taskBoard.updateStatus(gate.taskId, 'worker_submitted', `Developer submitted engineering round ${round} for review.`);
    this.save(gate);
    return gate;
  }

  // ===========================================================================
  // 4. Tests execute (SecureExecutionRuntime only)
  // ===========================================================================

  public static validateTestCommand(command: string): string {
    const cmd = String(command || '').trim();
    if (!cmd) throw new Error('Test command is required.');
    if (cmd.length > 300) throw new Error('Test command is too long.');
    if (SHELL_METACHARS.test(cmd)) {
      throw new Error('Test command rejected: shell metacharacters, chaining, redirection, and substitution are not permitted.');
    }
    if (!ALLOWED_TEST_COMMANDS.some(prefix => cmd === prefix || cmd.startsWith(prefix + ' ') || (prefix.endsWith('/') && cmd.startsWith(prefix)))) {
      throw new Error(`Test command rejected: must start with one of: ${ALLOWED_TEST_COMMANDS.join(', ')}.`);
    }
    return cmd;
  }

  public async runTests(gateId: string, params: {
    requestedBy: string;
    command: string;
    timeoutMs?: number;
    callerAuth?: { authenticatedAgentId?: string };
  }): Promise<EngineeringGateRecord> {
    const gate = this.load(gateId);
    this.assertStatus(gate, ['submitted', 'tests_executed'], 'run tests');
    this.assertCaller(params.requestedBy, params.callerAuth);
    if (params.requestedBy !== gate.developerId && params.requestedBy !== gate.leadId) {
      throw new Error('Only the assigned developer or Engineering Lead may trigger the test run.');
    }
    const command = EngineeringReviewService.validateTestCommand(params.command);
    const round = gate.submissions.length;
    const timeoutMs = Math.min(Math.max(Number(params.timeoutMs) || 120000, 1000), 600000);

    let rec: TestRunRecord;
    const base = { id: `test-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`, round, command, requestedBy: params.requestedBy, executedAt: new Date().toISOString() };
    try {
      const res = await this.runtime.executeCommand(command, {
        taskId: gate.taskId,
        employeeId: params.requestedBy,
        allowNetwork: false,
        isAuthorizedActiveTesting: false,
        timeoutMs
      });
      rec = {
        ...base,
        success: res.success,
        exitCode: res.exitCode,
        durationMs: res.durationMs,
        isolated: res.isolated,
        containerId: res.containerId,
        networkAllowed: res.policy?.networkAllowed ?? false,
        outputExcerpt: SecretRedactor.redact(String(res.output || '')).slice(-4000),
        error: res.error ? SecretRedactor.redact(res.error).slice(0, 1000) : undefined
      };
    } catch (err: any) {
      rec = {
        ...base,
        success: false,
        exitCode: -1,
        durationMs: 0,
        isolated: false,
        networkAllowed: false,
        outputExcerpt: '',
        error: SecretRedactor.redact(err?.message || 'Secure runtime refused execution.').slice(0, 1000)
      };
    }
    // Defence in depth: a run that was not isolated or had network can never count as passing evidence.
    if (!rec.isolated || rec.networkAllowed) rec.success = false;

    gate.testRuns.push(rec);
    this.transition(gate, params.requestedBy, 'tests_executed', 'tests_executed',
      `${command} → exit ${rec.exitCode} (${rec.success ? 'PASSED' : 'FAILED'}${rec.isolated ? ', sandboxed' : ', not isolated'})`);
    this.save(gate);
    return gate;
  }

  // ===========================================================================
  // 5. Ponytail engineering review (deterministic analyzer)
  // ===========================================================================

  public analyze(submission: ImplementationSubmission, addedLines: Map<string, string[]>, testRun?: TestRunRecord): EngineeringFinding[] {
    const findings: EngineeringFinding[] = [];
    let n = 0;
    const add = (f: Omit<EngineeringFinding, 'id'>) => findings.push({ id: `F-${String(++n).padStart(2, '0')}`, ...f });
    const files = submission.changedFiles;
    const isTest = (p: string) => /^tests\//.test(p) || /\.test\.[jt]s$/.test(p);
    const isSource = (p: string) => /^(src|public)\/.*\.(ts|js|html|css)$/.test(p);
    const lines = (p: string) => addedLines.get(p) || [];

    // Test execution
    if (!testRun) {
      add({ severity: 'high', category: 'test-execution', title: 'Tests were not executed for this round',
        detail: 'No SecureExecutionRuntime test run is recorded for the current submission.',
        recommendation: 'Run the regression suite through the secure runtime before requesting review.' });
    } else if (!testRun.success) {
      add({ severity: 'high', category: 'test-execution', title: 'Test run failed',
        detail: `"${testRun.command}" exited ${testRun.exitCode}${testRun.isolated ? '' : ' (execution was not isolated)'}${testRun.error ? `: ${testRun.error.slice(0, 200)}` : ''}.`,
        recommendation: 'Fix the failing tests (or the sandbox environment) and re-run before review.' });
    }

    // Regression tests
    if (files.some(f => isSource(f.path)) && !files.some(f => isTest(f.path))) {
      add({ severity: 'high', category: 'regression-tests', title: 'Missing regression tests',
        detail: 'Source files changed without any accompanying test changes in tests/.',
        recommendation: 'Add an automated regression test covering the changed behaviour.' });
    }

    // Protected evidence & boundaries
    for (const f of files) {
      if (PROTECTED_EVIDENCE.test(f.path)) {
        add({ severity: 'critical', category: 'protected-evidence', file: f.path, title: 'Protected evidence or runtime state modified',
          detail: `"${f.path}" is evidence/runtime data and cannot be changed by a code deliverable.`,
          recommendation: 'Remove changes to data/, workspace/, evidence, or .git paths from the deliverable.' });
        continue;
      }
      const boundary = PROTECTED_BOUNDARIES.find(b => b.pattern.test(f.path));
      if (boundary) {
        const justified = Boolean(submission.protectedChangeJustification);
        add({ severity: justified ? 'medium' : 'high', category: 'protected-boundary', file: f.path,
          title: `Protected boundary changed: ${boundary.label}`,
          detail: justified
            ? `Justification supplied: "${submission.protectedChangeJustification!.slice(0, 200)}". Human Boss approval required.`
            : 'Protected architectural boundary modified without explicit justification.',
          recommendation: justified ? 'Confirm the justification during Human Boss approval.' : 'Revert the protected change or supply an explicit justification.' });
      }
    }

    // Security patterns on added lines
    for (const [file, added] of addedLines) {
      for (const line of added) {
        if (/(api[_-]?key|secret|password|passwd|token)\s*[:=]\s*['"][^'"\s]{8,}['"]/i.test(line) || /\bsk-[A-Za-z0-9_-]{20,}/.test(line) || /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(line)) {
          add({ severity: 'critical', category: 'security', file, title: 'Hardcoded secret', detail: 'A credential-like literal was added.',
            recommendation: 'Remove the secret and load it from CredentialVault or environment configuration.' });
        }
        if (/\bchild_process\b|\b(execSync|spawnSync|execFile|exec|spawn)\s*\(/.test(line) && file !== 'src/core/SecureExecutionRuntime.ts' && !isTest(file)) {
          add({ severity: 'critical', category: 'security', file, title: 'Host process execution bypasses SecureExecutionRuntime',
            detail: `Added line spawns host processes: "${line.trim().slice(0, 120)}".`,
            recommendation: 'Route command execution through SecureExecutionRuntime / command_runner.' });
        }
        if (/\beval\s*\(|new\s+Function\s*\(/.test(line)) {
          add({ severity: 'high', category: 'security', file, title: 'Dynamic code evaluation', detail: 'eval/new Function introduces code-injection risk.',
            recommendation: 'Replace dynamic evaluation with explicit parsing.' });
        }
        if (/rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED|--no-verify\b/.test(line)) {
          add({ severity: 'high', category: 'security', file, title: 'Security control disabled', detail: `"${line.trim().slice(0, 120)}" weakens TLS or hook verification.`,
            recommendation: 'Do not disable TLS verification or hook checks.' });
        }
        if (/\.innerHTML\s*[+]?=\s*`[^`]*\$\{/.test(line)) {
          add({ severity: 'medium', category: 'security', file, title: 'Interpolated innerHTML', detail: 'Template interpolation into innerHTML may allow XSS.',
            recommendation: 'Escape interpolated values or use textContent.' });
        }
        if (/catch\s*(\([^)]*\))?\s*\{\s*\}/.test(line)) {
          add({ severity: 'medium', category: 'error-handling', file, title: 'Swallowed exception', detail: 'Empty catch block hides failures.',
            recommendation: 'Handle, log, or rethrow the error.' });
        }
        if (/^src\/server\//.test(file) && /\b(readFileSync|writeFileSync|execSync|spawnSync)\b/.test(line)) {
          add({ severity: 'medium', category: 'performance', file, title: 'Synchronous I/O in request path', detail: 'Blocking calls in server handlers stall the event loop.',
            recommendation: 'Use async I/O or move the work out of the request path.' });
        }
        if (/\.html$/.test(file)) {
          if (/<img\b(?![^>]*\balt=)/i.test(line)) {
            add({ severity: 'medium', category: 'accessibility', file, title: 'Image without alt text', detail: 'Added <img> lacks an alt attribute.',
              recommendation: 'Provide descriptive alt text (or alt="" for decorative images).' });
          }
          if (/outline\s*:\s*(none|0)\b/.test(line) && !/focus-visible/.test(line)) {
            add({ severity: 'medium', category: 'accessibility', file, title: 'Focus outline removed', detail: 'Removing outlines without a focus-visible replacement breaks keyboard navigation.',
              recommendation: 'Keep the 2-layer focus ring defined in DESIGN.md §5.1.' });
          }
          if (/<(div|span)\b[^>]*\bonclick=/i.test(line) && !/\brole=|tabindex=/i.test(line)) {
            add({ severity: 'low', category: 'accessibility', file, title: 'Click handler on non-interactive element', detail: 'Element is not keyboard-reachable.',
              recommendation: 'Use a <button> or add role and tabindex with key handling.' });
          }
        }
      }
      if (/^src\/server\//.test(file)) {
        const usesInput = added.some(l => /\breq\.(body|query|params)\b/.test(l));
        const validates = added.some(l => /typeof\s|Array\.isArray|Number\.isFinite|\.trim\(\)|validate|status\(400\)/.test(l));
        if (usesInput && !validates) {
          add({ severity: 'medium', category: 'validation', file, title: 'Unvalidated request input', detail: 'Request input is consumed without visible validation.',
            recommendation: 'Validate types and required fields at the API trust boundary.' });
        }
      }
    }

    // Dependencies
    const pkgAdded = (addedLines.get('package.json') || []).filter(l => /^\s*"[@a-z0-9][^"]*"\s*:\s*"[~^]?\d/.test(l)).map(l => l.trim().split('"')[1]);
    for (const dep of Array.from(new Set([...submission.addedDependencies, ...pkgAdded]))) {
      add({ severity: 'medium', category: 'dependencies', file: 'package.json', title: `New dependency: ${dep}`,
        detail: 'Ponytail discipline forbids new dependencies when built-ins or existing packages suffice.',
        recommendation: `Justify "${dep}" or replace it with an existing utility.` });
    }

    // Change size
    const churn = files.reduce((s, f) => s + f.additions + f.deletions, 0);
    if (churn > 1500 || files.length > 30) {
      add({ severity: 'high', category: 'excessive-change', title: 'Excessive change size', detail: `${files.length} files, ${churn} changed lines.`,
        recommendation: 'Split the deliverable or reduce it to the smallest complete change.' });
    } else if (churn > 600 || files.length > 15) {
      add({ severity: 'medium', category: 'excessive-change', title: 'Large change size', detail: `${files.length} files, ${churn} changed lines.`,
        recommendation: 'Confirm every change is required; prefer incremental fixes over rewrites.' });
    }

    // Disclosure (reuse / YAGNI / risks)
    if (submission.disclosure.reused.length === 0) {
      add({ severity: 'medium', category: 'reuse', title: 'No existing utilities reported as reused',
        detail: 'The Ponytail disclosure lists no reused components from src/core, src/tools, or src/connection.',
        recommendation: 'Document which existing helpers were considered and reused.' });
    }
    if (submission.disclosure.skipped.length === 0) {
      add({ severity: 'low', category: 'yagni', title: 'Missing YAGNI skip disclosure', detail: 'The deliverable does not state what was deliberately skipped.',
        recommendation: 'List the speculative features or options that were intentionally not built.' });
    }
    if (submission.disclosure.risks.length === 0) {
      add({ severity: 'low', category: 'yagni', title: 'Missing residual risk disclosure', detail: 'No residual risks or assumptions were declared.',
        recommendation: 'State residual risks and operating assumptions.' });
    }

    return findings.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
  }

  public static decide(findings: EngineeringFinding[]): EngineeringReviewDecision {
    if (findings.some(f => f.severity === 'critical')) return 'BLOCKED';
    if (findings.some(f => f.severity === 'high')) return 'NEEDS_CHANGES';
    return 'PASS';
  }

  private static assess(findings: EngineeringFinding[], cats: FindingCategory[], okText: string): Assessment {
    const hits = findings.filter(f => cats.includes(f.category));
    if (hits.length === 0) return { verdict: 'adequate', summary: okText };
    const failing = hits.some(f => f.severity === 'critical' || f.severity === 'high');
    return { verdict: failing ? 'failing' : 'concern', summary: hits.map(f => `[${f.severity.toUpperCase()}] ${f.title}`).join('; ') };
  }

  public runPonytailReview(gateId: string, params: {
    reviewerId: string;
    callerAuth?: { authenticatedAgentId?: string };
  }): EngineeringGateRecord {
    const gate = this.load(gateId);
    this.assertStatus(gate, ['submitted', 'tests_executed'], 'run Ponytail review');
    this.assertCaller(params.reviewerId, params.callerAuth);
    const submission = gate.submissions[gate.submissions.length - 1];
    if (params.reviewerId === submission.authorId) {
      throw new Error(`Independent Review Violation: Author "${submission.authorId}" cannot review their own engineering deliverable.`);
    }
    const reviewer = this.profile(params.reviewerId);
    const isEngLead = reviewer.department === 'Engineering & Automation' && (reviewer.level === 'TEAM_LEAD' || reviewer.level === 'MANAGER');
    if (!isEngLead || !reviewer.permissions?.canSignOffDeliverables) {
      throw new Error(`Agent "${reviewer.name}" is not authorized to perform Ponytail engineering reviews (requires Engineering lead with sign-off authority).`);
    }

    const skill = this.loadPonytailDiscipline();
    const testRun = [...gate.testRuns].reverse().find(t => t.round === submission.round);
    const addedLines = this.patchCache.get(`${gate.id}#${submission.round}`) || new Map<string, string[]>();
    const findings = this.analyze(submission, addedLines, testRun);
    const decision = EngineeringReviewService.decide(findings);

    const review: PonytailReview = {
      reviewId: `ponytail-rev-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      round: submission.round,
      authorId: submission.authorId,
      reviewerId: reviewer.id,
      reviewerName: reviewer.name,
      skillId: skill.id,
      skillVersion: skill.version,
      reviewedAt: new Date().toISOString(),
      changedFiles: submission.changedFiles.map(f => f.path),
      existingUtilitiesConsidered: Array.from(new Set([...(gate.plan?.existingUtilitiesConsidered || []), ...submission.disclosure.reused])),
      codeReuseAssessment: EngineeringReviewService.assess(findings, ['reuse', 'dependencies'], `Reuses: ${submission.disclosure.reused.join(', ') || 'n/a'}; no new dependencies.`),
      testCoverageAssessment: EngineeringReviewService.assess(findings, ['regression-tests', 'test-execution'], `Regression tests included; ${testRun ? `"${testRun.command}" passed in sandbox` : 'n/a'}.`),
      securityAssessment: EngineeringReviewService.assess(findings, ['security', 'protected-evidence', 'protected-boundary', 'validation', 'error-handling'], 'No security weaknesses detected by deterministic checks.'),
      performanceAssessment: EngineeringReviewService.assess(findings, ['performance'], 'No blocking I/O added to request paths.'),
      complexityAssessment: EngineeringReviewService.assess(findings, ['excessive-change', 'yagni', 'accessibility'], 'Change size proportionate; disclosures complete.'),
      findings,
      recommendedChanges: Array.from(new Set(findings.map(f => f.recommendation))),
      decision,
      testRunId: testRun?.id
    };
    gate.ponytailReviews.push(review);

    if (findings.some(f => f.category === 'protected-boundary') || submission.addedDependencies.length > 0 || findings.some(f => f.category === 'dependencies')) {
      gate.requiresBossApproval = true;
    }

    // Mirror into the existing TaskBoard review ledger and SkillRegistry execution history.
    this.taskBoard.addReview(gate.taskId, {
      reviewerId: reviewer.id,
      reviewerName: reviewer.name,
      reviewerRole: reviewer.level,
      status: decision === 'PASS' ? 'approved' : decision === 'NEEDS_CHANGES' ? 'changes_requested' : 'rejected',
      feedback: `[Ponytail ${review.reviewId}] ${decision}: ${findings.length} finding(s)`,
      timestamp: review.reviewedAt
    } as TaskReview);
    this.skills.recordExecution({
      id: '',
      skillId: skill.id,
      employeeId: reviewer.id,
      taskId: gate.taskId,
      timestamp: review.reviewedAt,
      durationMs: 0,
      status: 'success',
      allowedToolsUsed: [],
      deliverableHash: submission.patchHash,
      approvalTrail: `${review.reviewId}:${decision}`
    });

    if (decision === 'PASS') {
      const qa = this.selectQaReviewer(gate, submission.authorId, reviewer.id);
      gate.qaAssignment = { reviewerId: qa.id, reviewerName: qa.name, assignedAt: new Date().toISOString(), round: submission.round };
      this.taskBoard.addSubtask(gate.taskId, `Independent QA review (round ${submission.round})`,
        `Verify engineering deliverable ${review.reviewId} for gate ${gate.id}. Read-only review; author ${submission.authorId} cannot approve.`, qa.id);
      this.transition(gate, reviewer.id, 'ponytail_review', 'awaiting_qa', `${review.reviewId} PASS; independent QA assigned to ${qa.name}`);
      this.taskBoard.updateStatus(gate.taskId, 'lead_approved', `Ponytail review PASS by ${reviewer.name}; QA ${qa.name} assigned.`);
    } else if (decision === 'NEEDS_CHANGES') {
      this.transition(gate, reviewer.id, 'ponytail_review', 'needs_changes', `${review.reviewId} NEEDS_CHANGES (${findings.length} findings)`);
      this.taskBoard.updateStatus(gate.taskId, 'in_progress', `Ponytail review requested changes from ${submission.authorId}.`);
    } else {
      this.transition(gate, reviewer.id, 'ponytail_review', 'blocked', `${review.reviewId} BLOCKED (critical findings)`);
      this.taskBoard.blockTask(gate.taskId, `Ponytail engineering review ${review.reviewId} BLOCKED: ${findings.filter(f => f.severity === 'critical').map(f => f.title).join('; ')}`);
    }
    this.save(gate);
    return gate;
  }

  // ===========================================================================
  // 6. Independent QA review
  // ===========================================================================

  private selectQaReviewer(gate: EngineeringGateRecord, authorId: string, engReviewerId: string): AgentProfile {
    const excluded = new Set([authorId, engReviewerId, gate.leadId, gate.developerId, gate.requestedBy]);
    const candidates = this.org.getAllProfiles().filter(p =>
      !excluded.has(p.id) &&
      p.permissions?.canSignOffDeliverables &&
      (p.level === 'TEAM_LEAD' || p.isReviewerClass || p.agentClass === 'reviewer') &&
      p.department !== 'Engineering & Automation' &&
      p.lifecycleStatus !== 'terminated'
    );
    const qa = candidates.find(p => p.department === 'Quality Assurance & Reporting' || p.department === 'Quality & Testing')
      || candidates.find(p => p.id === 'lead-marcus')
      || candidates[0];
    if (!qa) throw new Error('No independent QA reviewer with sign-off authority is available outside the engineering chain.');
    return qa;
  }

  public submitQaReview(gateId: string, params: {
    reviewerId: string;
    decision: EngineeringReviewDecision;
    notes: string;
    callerAuth?: { authenticatedAgentId?: string };
  }): EngineeringGateRecord {
    const gate = this.load(gateId);
    this.assertStatus(gate, ['awaiting_qa'], 'submit QA review');
    this.assertCaller(params.reviewerId, params.callerAuth);
    if (!['PASS', 'NEEDS_CHANGES', 'BLOCKED'].includes(params.decision)) {
      throw new Error('QA decision must be PASS, NEEDS_CHANGES, or BLOCKED.');
    }
    const notes = (params.notes || '').trim();
    if (!notes) throw new Error('QA review notes are required.');
    const submission = gate.submissions[gate.submissions.length - 1];
    const lastPonytail = gate.ponytailReviews[gate.ponytailReviews.length - 1];
    if (params.reviewerId === submission.authorId || params.reviewerId === gate.developerId) {
      throw new Error(`Independent QA Violation: Author "${params.reviewerId}" cannot approve their own work.`);
    }
    if (params.reviewerId === lastPonytail.reviewerId || params.reviewerId === gate.leadId) {
      throw new Error('Independent QA Violation: The engineering reviewer/lead cannot also perform the independent QA review.');
    }
    if (!gate.qaAssignment || params.reviewerId !== gate.qaAssignment.reviewerId) {
      throw new Error(`QA review must be performed by the assigned independent reviewer (${gate.qaAssignment?.reviewerId || 'none assigned'}).`);
    }
    const reviewer = this.profile(params.reviewerId);
    if (!reviewer.permissions?.canSignOffDeliverables) {
      throw new Error(`Agent "${reviewer.name}" lacks authority to sign off QA reviews (canSignOffDeliverables: false).`);
    }

    const qa: QaReview = {
      reviewId: `qa-rev-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      round: submission.round,
      reviewerId: reviewer.id,
      reviewerName: reviewer.name,
      decision: params.decision,
      notes,
      reviewedAt: new Date().toISOString(),
      ponytailReviewId: lastPonytail.reviewId
    };
    gate.qaReviews.push(qa);
    this.taskBoard.addReview(gate.taskId, {
      reviewerId: reviewer.id,
      reviewerName: reviewer.name,
      reviewerRole: reviewer.level,
      status: qa.decision === 'PASS' ? 'approved' : qa.decision === 'NEEDS_CHANGES' ? 'changes_requested' : 'rejected',
      feedback: `[Independent QA ${qa.reviewId}] ${qa.decision}: ${notes}`,
      timestamp: qa.reviewedAt
    } as TaskReview);

    if (qa.decision === 'PASS') {
      this.taskBoard.verifyEvidence(gate.taskId, {
        verdict: 'proven',
        verifiedBy: reviewer.id,
        proofSummary: `Engineering gate ${gate.id}: Ponytail ${lastPonytail.reviewId} PASS, QA ${qa.reviewId} PASS, tests ${lastPonytail.testRunId || 'n/a'}.`
      });
      if (gate.requiresBossApproval) {
        this.transition(gate, reviewer.id, 'qa_review', 'awaiting_boss_approval', `${qa.reviewId} PASS; Human Boss approval required`);
        this.taskBoard.updateStatus(gate.taskId, 'review_by_manager', 'Independent QA PASS; awaiting Human Boss approval.');
      } else {
        this.accept(gate, reviewer.id, `${qa.reviewId} PASS; no Human Boss approval required`);
      }
    } else if (qa.decision === 'NEEDS_CHANGES') {
      this.transition(gate, reviewer.id, 'qa_review', 'needs_changes', `${qa.reviewId} NEEDS_CHANGES`);
      this.taskBoard.updateStatus(gate.taskId, 'in_progress', `Independent QA requested changes: ${notes}`);
    } else {
      this.transition(gate, reviewer.id, 'qa_review', 'blocked', `${qa.reviewId} BLOCKED`);
      this.taskBoard.blockTask(gate.taskId, `Independent QA ${qa.reviewId} BLOCKED: ${notes}`);
    }
    this.save(gate);
    return gate;
  }

  // ===========================================================================
  // 7. Human Boss approval -> Deliverable accepted
  // ===========================================================================

  public bossDecision(gateId: string, params: {
    approverId: string;
    decision: 'approved' | 'rejected';
    notes?: string;
    executiveAuth: { authenticated: boolean };
  }): EngineeringGateRecord {
    const gate = this.load(gateId);
    this.assertStatus(gate, ['awaiting_boss_approval'], 'record Human Boss decision');
    if (params.approverId !== 'boss-user' || !params.executiveAuth?.authenticated) {
      throw new Error('Human Boss approval requires an authenticated boss-user executive session.');
    }
    if (gate.submissions.some(s => s.authorId === params.approverId)) {
      throw new Error('Self-approval Violation: The approver authored this deliverable.');
    }
    const notes = (params.notes || '').trim();
    gate.bossApproval = { approverId: params.approverId, decision: params.decision, notes, decidedAt: new Date().toISOString() };
    if (params.decision === 'approved') {
      this.accept(gate, params.approverId, `Human Boss approved${notes ? `: ${notes}` : ''}`);
    } else {
      this.transition(gate, params.approverId, 'boss_decision', 'needs_changes', `Human Boss rejected${notes ? `: ${notes}` : ''}`);
      this.taskBoard.updateStatus(gate.taskId, 'in_progress', 'Human Boss returned the engineering deliverable for changes.');
    }
    this.save(gate);
    return gate;
  }

  private accept(gate: EngineeringGateRecord, actorId: string, detail: string): void {
    const qa = gate.qaReviews[gate.qaReviews.length - 1];
    const pr = gate.ponytailReviews[gate.ponytailReviews.length - 1];
    const sub = gate.submissions[gate.submissions.length - 1];
    this.taskBoard.completeTask(gate.taskId,
      `Engineering deliverable accepted via gate ${gate.id} (round ${sub.round}). Implemented: ${sub.disclosure.implemented}. Files: ${sub.changedFiles.map(f => f.path).join(', ')}.`,
      {
        reviewerId: qa.reviewerId,
        evidence: { verdict: 'proven', proofSummary: `Ponytail ${pr.reviewId} PASS by ${pr.reviewerName}; QA ${qa.reviewId} PASS by ${qa.reviewerName}${gate.bossApproval ? '; Human Boss approved' : ''}.` }
      });
    this.transition(gate, actorId, 'deliverable_accepted', 'accepted', detail);
  }

  // ===========================================================================
  // Read model for the Command Center
  // ===========================================================================

  public summarize(gate: EngineeringGateRecord) {
    const last = gate.ponytailReviews[gate.ponytailReviews.length - 1];
    const counts: Record<FindingSeverity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
    for (const f of last?.findings || []) counts[f.severity]++;
    return {
      id: gate.id,
      taskId: gate.taskId,
      title: gate.title,
      status: gate.status,
      round: gate.submissions.length,
      leadId: gate.leadId,
      developerId: gate.developerId,
      latestDecision: last?.decision,
      findingCounts: counts,
      latestTest: gate.testRuns[gate.testRuns.length - 1],
      qaReviewer: gate.qaAssignment?.reviewerName,
      requiresBossApproval: gate.requiresBossApproval,
      updatedAt: gate.updatedAt
    };
  }
}
