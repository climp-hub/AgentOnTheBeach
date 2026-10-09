import { EventEmitter } from 'events';
import { 
  SecurityEngagement, 
  EngagementWorkType, 
  EngagementAuthorizationStatus, 
  EngagementScope, 
  EngagementApprovalRecord, 
  EngagementDeliverableRef, 
  TaskPriority, 
  Department 
} from './types';
import { EngagementPersistence } from './EngagementPersistence';
import { ScopeValidator, ScopeValidationResult } from './ScopeValidator';
import { OrgChart } from './OrgChart';

export class EngagementService {
  private engagements: Map<string, SecurityEngagement> = new Map();
  private org: OrgChart;
  private bus: EventEmitter;

  constructor(org: OrgChart, bus: EventEmitter) {
    this.org = org;
    this.bus = bus;

    const persisted = EngagementPersistence.load();
    for (const eng of persisted.engagements) {
      this.engagements.set(eng.id, eng);
    }
  }

  private persist(): void {
    EngagementPersistence.save({
      version: '1.0.0',
      engagements: Array.from(this.engagements.values()),
      updatedAt: new Date().toISOString()
    });
  }

  public createEngagement(params: {
    name: string;
    description: string;
    workType?: EngagementWorkType;
    clientName: string;
    clientContact?: string;
    targets: string[];
    exclusions?: string[];
    priority?: TaskPriority;
    deadline?: string;
    createdBy?: string;
    authorizeImmediately?: boolean;
    activeTestingAuthorized?: boolean;
  }): SecurityEngagement {
    const id = `eng-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5)}`;
    const workType: EngagementWorkType = params.workType || 'web_api_assessment';

    // Route to appropriate department based on workType
    const assignedDepartment = this.determineDepartmentForWorkType(workType);
    const lead = this.org.getDepartmentLead(assignedDepartment);

    const scope: EngagementScope = {
      targets: params.targets.map(t => ScopeValidator.normalizeTarget(t)),
      exclusions: (params.exclusions || []).map(e => {
        try {
          if (e.startsWith('http://') || e.startsWith('https://')) {
            const u = new URL(e);
            if (u.pathname && u.pathname !== '/') {
              return `${u.hostname}${u.pathname}`.toLowerCase();
            }
          }
        } catch {}
        return ScopeValidator.normalizeTarget(e);
      }),
      activeTestingAuthorized: Boolean(params.activeTestingAuthorized)
    };

    const isAuthorized = Boolean(params.authorizeImmediately);
    const initialStatus: EngagementAuthorizationStatus = isAuthorized ? 'authorized' : 'pending_authorization';

    const approvals: EngagementApprovalRecord[] = [];
    if (isAuthorized) {
      approvals.push({
        approverId: params.createdBy || 'boss-user',
        approverName: 'Boss / Executive Approver',
        role: 'BOSS',
        decision: 'authorized',
        scopeApproved: true,
        activeTestingApproved: Boolean(params.activeTestingAuthorized),
        notes: 'Engagement authorized upon creation.',
        timestamp: new Date().toISOString()
      });
    }

    const engagement: SecurityEngagement = {
      id,
      name: params.name,
      description: params.description,
      workType,
      clientName: params.clientName,
      clientContact: params.clientContact,
      scope,
      status: initialStatus,
      priority: params.priority || 'medium',
      assignedDepartment,
      projectLeadId: lead ? lead.profile.id : undefined,
      taskIds: [],
      findingIds: [],
      reportIds: [],
      deliverables: [],
      approvals,
      deadline: params.deadline,
      createdBy: params.createdBy || 'Boss User',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    this.engagements.set(id, engagement);
    this.persist();

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'engagement:created',
      timestamp: engagement.createdAt,
      message: `🎯 New Security Engagement Logged: "${engagement.name}" for client "${engagement.clientName}" [Status: ${engagement.status.toUpperCase()}, Targets: ${scope.targets.join(', ')}]`,
      data: engagement
    });

    return engagement;
  }

  public authorizeEngagement(params: {
    engagementId: string;
    approverId: string;
    approverName?: string;
    scopeApproved: boolean;
    activeTestingApproved: boolean;
    decision: 'authorized' | 'rejected' | 'revoked';
    notes?: string;
  }): SecurityEngagement {
    const eng = this.engagements.get(params.engagementId);
    if (!eng) {
      throw new Error(`Engagement "${params.engagementId}" not found.`);
    }

    // Verify approver permissions
    const approver = this.org.getAgent(params.approverId);
    const isBoss = params.approverId === 'boss-user' || params.approverId.toLowerCase().includes('boss');
    const isExecutive = approver ? (approver.profile.permissions?.canAuthorizeEngagements || approver.profile.level === 'MANAGER') : false;

    if (!isBoss && !isExecutive) {
      throw new Error(`Agent "${params.approverId}" does not have executive permissions to authorize security engagements.`);
    }

    const record: EngagementApprovalRecord = {
      approverId: params.approverId,
      approverName: params.approverName || (approver ? approver.profile.name : 'Boss'),
      role: isBoss ? 'BOSS' : (approver ? approver.profile.level : 'MANAGER'),
      decision: params.decision,
      scopeApproved: params.scopeApproved,
      activeTestingApproved: params.activeTestingApproved,
      notes: params.notes || `Engagement ${params.decision} by ${params.approverId}`,
      timestamp: new Date().toISOString()
    };

    eng.approvals.push(record);
    if (params.decision === 'authorized') {
      eng.status = 'authorized';
      eng.scope.activeTestingAuthorized = params.activeTestingApproved;
    } else if (params.decision === 'rejected') {
      eng.status = 'cancelled';
    } else {
      eng.status = 'pending_authorization';
    }
    eng.updatedAt = new Date().toISOString();

    this.persist();

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'engagement:authorized',
      timestamp: eng.updatedAt,
      message: `🛡️ Engagement "${eng.name}" ${params.decision.toUpperCase()} by ${record.approverName} (Active Testing: ${eng.scope.activeTestingAuthorized ? 'ENABLED' : 'PASSIVE ONLY'})`,
      data: { engagement: eng, approval: record }
    });

    return eng;
  }

  public assignProjectLead(engagementId: string, leadId: string): SecurityEngagement {
    const eng = this.engagements.get(engagementId);
    if (!eng) {
      throw new Error(`Engagement "${engagementId}" not found.`);
    }

    const lead = this.org.getAgent(leadId);
    if (!lead) {
      throw new Error(`Lead agent "${leadId}" not found in organization.`);
    }

    eng.projectLeadId = lead.profile.id;
    eng.updatedAt = new Date().toISOString();
    this.persist();

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'engagement:lead_assigned',
      timestamp: eng.updatedAt,
      message: `📌 Assigned Project Lead for "${eng.name}": ${lead.profile.name} (${lead.profile.title})`,
      data: { engagement: eng, lead: lead.profile }
    });

    return eng;
  }

  public updateStatus(engagementId: string, status: EngagementAuthorizationStatus, notes?: string): SecurityEngagement {
    const eng = this.engagements.get(engagementId);
    if (!eng) {
      throw new Error(`Engagement "${engagementId}" not found.`);
    }

    const old = eng.status;
    eng.status = status;
    eng.updatedAt = new Date().toISOString();
    this.persist();

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: status === 'completed' ? 'engagement:completed' : 'engagement:status_changed',
      timestamp: eng.updatedAt,
      message: `Engagement "${eng.name}" transitioned: ${old.toUpperCase()} ➔ ${status.toUpperCase()}${notes ? ` (${notes})` : ''}`,
      data: { engagement: eng, oldStatus: old, newStatus: status }
    });

    return eng;
  }

  public linkTask(engagementId: string, taskId: string): void {
    const eng = this.engagements.get(engagementId);
    if (eng && !eng.taskIds.includes(taskId)) {
      eng.taskIds.push(taskId);
      if (eng.status === 'authorized') {
        eng.status = 'in_progress';
      }
      eng.updatedAt = new Date().toISOString();
      this.persist();
    }
  }

  public linkFinding(engagementId: string, findingId: string): void {
    const eng = this.engagements.get(engagementId);
    if (eng && !eng.findingIds.includes(findingId)) {
      eng.findingIds.push(findingId);
      eng.updatedAt = new Date().toISOString();
      this.persist();
    }
  }

  public addDeliverable(engagementId: string, deliverable: EngagementDeliverableRef): void {
    const eng = this.engagements.get(engagementId);
    if (eng) {
      eng.deliverables.push(deliverable);
      eng.updatedAt = new Date().toISOString();
      this.persist();
    }
  }

  public checkTargetScope(engagementId: string, targetUrl: string, requiresActiveScan: boolean = false): ScopeValidationResult {
    const eng = this.engagements.get(engagementId);
    if (!eng) {
      return { allowed: false, reason: `Engagement "${engagementId}" not found.`, normalizedTarget: '' };
    }

    if (eng.status !== 'authorized' && eng.status !== 'in_progress') {
      return { allowed: false, reason: `Engagement is in "${eng.status}" status (must be authorized).`, normalizedTarget: ScopeValidator.normalizeTarget(targetUrl) };
    }

    return ScopeValidator.validate(targetUrl, eng.scope, requiresActiveScan);
  }

  public getAllEngagements(): SecurityEngagement[] {
    return Array.from(this.engagements.values());
  }

  public getEngagements(filter?: { status?: string; department?: string; clientName?: string }): SecurityEngagement[] {
    let list = Array.from(this.engagements.values());
    if (filter?.status) {
      list = list.filter(e => e.status === filter.status);
    }
    if (filter?.department) {
      list = list.filter(e => e.assignedDepartment.toLowerCase() === filter.department!.toLowerCase());
    }
    if (filter?.clientName) {
      list = list.filter(e => e.clientName.toLowerCase().includes(filter.clientName!.toLowerCase()));
    }
    return list;
  }

  public getEngagement(id: string): SecurityEngagement | undefined {
    return this.engagements.get(id);
  }

  private determineDepartmentForWorkType(workType: EngagementWorkType): Department {
    switch (workType) {
      case 'web_api_assessment':
      case 'network_security_assessment':
      case 'application_security_review':
      case 'source_code_review':
      case 'malware_analysis':
      case 'digital_forensics':
        return 'Security Operations';

      case 'threat_intelligence_research':
        return 'Research & Threat Intelligence';

      case 'internal_automation_project':
      case 'security_architecture_review':
        return 'Engineering & Automation';

      case 'remediation_verification':
        return 'Quality Assurance & Reporting';

      default:
        return 'Security Operations';
    }
  }
}
