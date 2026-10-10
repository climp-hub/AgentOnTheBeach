import { OrgChart } from './OrgChart';
import { TaskBoard } from './TaskBoard';
import { WorkdayScheduler } from './WorkdayScheduler';
import { MemoryManager } from './MemoryManager';
import { CompanyExecutiveState, Department, DepartmentSummary, Task } from './types';
import { getModelConfig } from './models';

import { EngagementService } from './EngagementService';
import { HRRecruitmentService } from './HRRecruitmentService';

export class CompanyStateService {
  private org: OrgChart;
  private taskBoard: TaskBoard;
  private scheduler: WorkdayScheduler;
  private memoryManager: MemoryManager;
  private engagements?: EngagementService;
  private hr?: HRRecruitmentService;

  constructor(
    org: OrgChart, 
    taskBoard: TaskBoard, 
    scheduler: WorkdayScheduler, 
    memoryManager: MemoryManager,
    engagements?: EngagementService,
    hr?: HRRecruitmentService
  ) {
    this.org = org;
    this.taskBoard = taskBoard;
    this.scheduler = scheduler;
    this.memoryManager = memoryManager;
    this.engagements = engagements;
    this.hr = hr;
  }

  public setServices(engagements: EngagementService, hr: HRRecruitmentService): void {
    this.engagements = engagements;
    this.hr = hr;
  }

  public getExecutiveState(): CompanyExecutiveState {
    return this.getLiveState();
  }

  public getLiveState(): CompanyExecutiveState {
    const agents = this.org.getAllProfiles();
    const tasks = this.taskBoard.getAllTasks();
    const scheduleState = this.scheduler.getState();

    // 1. Calculate Agent Status & Vital Metrics
    let workingCount = 0;
    let idleCount = 0;
    let reviewingCount = 0;
    let inMeetingCount = 0;
    let chillingCount = 0;
    let totalEnergy = 0;
    let totalStress = 0;
    let exhaustedCount = 0;

    for (const a of agents) {
      if (a.status === 'busy') workingCount++;
      else if (a.status === 'reviewing') reviewingCount++;
      else if (a.status === 'in_meeting') inMeetingCount++;
      else if (a.status === 'chilling') chillingCount++;
      else idleCount++;

      if (a.vitals) {
        totalEnergy += a.vitals.energy;
        totalStress += a.vitals.stress;
        if (a.vitals.energy < 25 || a.vitals.stress > 75 || a.vitals.mood === 'exhausted' || a.vitals.mood === 'burned_out') {
          exhaustedCount++;
        }
      } else {
        totalEnergy += 90;
        totalStress += 20;
      }
    }

    const avgEnergy = agents.length > 0 ? Math.round(totalEnergy / agents.length) : 100;
    const avgStress = agents.length > 0 ? Math.round(totalStress / agents.length) : 0;

    // 2. Calculate Task Metrics & Blockers
    const activeTasksList: Task[] = [];
    let criticalTasksCount = 0;
    let completedTasksCount = 0;
    const blockers: Array<{ taskId: string; title: string; department: Department; reason: string }> = [];

    for (const t of tasks) {
      if (t.status === 'completed') {
        completedTasksCount++;
      } else {
        activeTasksList.push(t);
        if (t.priority === 'urgent' || t.priority === 'high') {
          criticalTasksCount++;
        }
        if (t.status === 'rejected' || t.status === 'blocked') {
          const lastReview = t.reviews.slice(-1)[0];
          blockers.push({
            taskId: t.id,
            title: t.title,
            department: t.department,
            reason: t.blockReason || (lastReview ? lastReview.feedback.slice(0, 120) : 'Dependencies or revisions blocking execution')
          });
        }
      }
    }

    // 3. Department Breakdown
    const orgDepartments = this.org.getDepartments();
    const departments: DepartmentSummary[] = orgDepartments.map(d => {
      const dept = d.name;
      const lead = this.org.getDepartmentLead(dept);
      const workers = this.org.getDepartmentWorkers(dept);
      const deptTasks = activeTasksList.filter(t => t.department === dept || t.department === d.id);
      const deptBlockers = blockers.filter(b => b.department === dept || b.department === d.id);

      let health: 'healthy' | 'busy' | 'blocked' = 'healthy';
      if (deptBlockers.length > 0) {
        health = 'blocked';
      } else if (deptTasks.length > 2 || (lead && lead.profile.status === 'busy')) {
        health = 'busy';
      }

      const activeTaskTitle = deptTasks[0] ? `Initiative "${deptTasks[0].title}"` : (d.status === 'forming' ? 'Forming / Awaiting staffing' : 'Standby / Threat monitoring');

      return {
        name: dept,
        leadName: lead ? lead.profile.name : 'Unassigned',
        leadStatus: lead ? lead.profile.status : 'idle',
        workerCount: workers.length,
        activeTaskCount: deptTasks.length,
        health,
        currentFocus: activeTaskTitle
      };
    });

    // 4. Formulate Recommended Focus
    let recommendedFocus = 'Maintain current sprint velocity and monitor beachfront team alignment.';
    if (blockers.length > 0) {
      recommendedFocus = `Attention needed on blocker in ${blockers[0].department}: "${blockers[0].title}".`;
    } else if (criticalTasksCount > 0) {
      recommendedFocus = `Oversee high-priority delivery: "${activeTasksList[0]?.title}".`;
    } else if (scheduleState.phase === 'STANDUP') {
      recommendedFocus = 'Convene standup on the pier to align department sprint goals.';
    } else if (scheduleState.phase === 'LUNCH' || scheduleState.phase === 'SUNSET_LOUNGE') {
      recommendedFocus = 'Team is currently taking a beach break. Excellent time to review backlog or order drinks at the Tiki Bar.';
    }

    // 5. Recent Milestones & Memories
    const completedTasks = tasks.filter(t => t.status === 'completed').slice(-3);
    const recentMilestones = completedTasks.map(t => `Completed "${t.title}" [${t.department}]`);
    const recentMemories = this.memoryManager.getMemories({ limit: 10 }).map(m => `[${m.agentName}]: ${m.content.slice(0, 260)}`);
    const agentModels = agents.map(a => {
      const config = getModelConfig(a.model || a.provider);
      return {
        agentId: a.id,
        agentName: a.name,
        provider: config.provider,
        model: config.model,
        modelDisplayName: config.displayName
      };
    });

    // 6. Security Engagements & Pending Executive Approvals
    let engagementsSummary = undefined;
    const pendingApprovals: Array<{
      type: 'hiring' | 'engagement_scope' | 'active_testing';
      id: string;
      title: string;
      requestedBy: string;
      details: string;
    }> = [];
    const recruitmentRecommendations: Array<{
      department: Department | string;
      role: string;
      reason: string;
      urgency: 'high' | 'medium' | 'low';
    }> = [];

    if (this.engagements) {
      const allEng = this.engagements.getEngagements();
      const activeEng = allEng.filter(e => e.status === 'in_progress' || e.status === 'authorized');
      const pendingAuthEng = allEng.filter(e => e.status === 'pending_authorization');
      const completedEng = allEng.filter(e => e.status === 'completed');

      engagementsSummary = {
        total: allEng.length,
        active: activeEng.length,
        pendingAuthorization: pendingAuthEng.length,
        completed: completedEng.length
      };

      for (const p of pendingAuthEng) {
        pendingApprovals.push({
          type: 'engagement_scope',
          id: p.id,
          title: `Authorize Engagement Scope: "${p.name}"`,
          requestedBy: p.createdBy,
          details: `Client: ${p.clientName}, Targets: ${p.scope.targets.join(', ')}`
        });
      }
    }

    if (this.hr) {
      const allReqs = this.hr.getHiringRequests();
      const pendingReqs = allReqs.filter(r => r.status === 'pending_approval' || r.status === 'sourcing');
      for (const req of pendingReqs) {
        pendingApprovals.push({
          type: 'hiring',
          id: req.id,
          title: `Approve Candidate Hire: ${req.role} in ${req.department}`,
          requestedBy: req.requestedBy,
          details: `Justification: ${req.justification}`
        });
      }
    }

    // Capacity analysis: check for understaffed or forming departments
    for (const d of orgDepartments) {
      const workers = this.org.getDepartmentWorkers(d.name);
      const deptTasks = activeTasksList.filter(t => t.department === d.name);
      if (d.status === 'forming' && workers.length === 0) {
        recruitmentRecommendations.push({
          department: d.name,
          role: `${d.name} Lead Specialist`,
          reason: `Department "${d.name}" is currently forming with 0 active specialists.`,
          urgency: 'medium'
        });
      } else if (deptTasks.length > 0 && workers.length === 0) {
        recruitmentRecommendations.push({
          department: d.name,
          role: `${d.name} Specialist`,
          reason: `Department has ${deptTasks.length} active initiatives but 0 assigned workers.`,
          urgency: 'high'
        });
      }
    }

    return {
      timestamp: new Date().toISOString(),
      schedule: {
        time: scheduleState.timeString,
        timeStringShort: scheduleState.timeStringShort || scheduleState.timeString,
        phase: scheduleState.phase,
        phaseTitle: scheduleState.phaseTitle,
        dayPhase: scheduleState.dayPhase,
        dayPhaseTitle: scheduleState.dayPhaseTitle,
        workStatus: scheduleState.workStatus,
        timeDecimal: scheduleState.timeDecimal,
        isPaused: scheduleState.isPaused,
        mode: scheduleState.mode,
        timezone: scheduleState.timezone,
        timezoneLabel: scheduleState.timezoneLabel,
        dateString: scheduleState.dateString,
        isWorkHours: scheduleState.isWorkHours,
        isAfterHours: scheduleState.isAfterHours
      },
      metrics: {
        totalAgents: agents.length,
        working: workingCount,
        idle: idleCount,
        reviewing: reviewingCount,
        inMeeting: inMeetingCount,
        chilling: chillingCount,
        activeTasks: activeTasksList.length,
        criticalTasks: criticalTasksCount,
        completedTasks: completedTasksCount,
        blockedTasks: blockers.length,
        avgEnergy,
        avgStress,
        exhaustedCount
      },
      departments,
      activeTasks: activeTasksList.map(t => {
        const lead = t.assignedLeadId ? this.org.getAgent(t.assignedLeadId) : undefined;
        const worker = t.assignedWorkerId ? this.org.getAgent(t.assignedWorkerId) : undefined;
        const assignee = worker ? worker.profile.name : (lead ? lead.profile.name : 'Unassigned');
        return {
          id: t.id,
          title: t.title,
          department: t.department,
          priority: t.priority,
          status: t.status,
          assignedLeadName: lead ? lead.profile.name : undefined,
          assignedWorkerName: worker ? worker.profile.name : undefined,
          assignedWorkerId: t.assignedWorkerId,
          assignedLeadId: t.assignedLeadId,
          assigneeName: assignee,
          subtaskCount: t.subtasks.length,
          completedSubtasks: t.subtasks.filter(s => s.status === 'completed').length,
          blockReason: t.blockReason,
          deliverable: t.deliverable,
          executionStatus: t.executionStatus,
          evidenceRefs: t.evidenceRefs
        };
      }),
      availablePersonnel: agents
        .filter(a => a.status === 'idle' || a.status === 'chilling' || !activeTasksList.some(t => (t.assignedWorkerId === a.id || t.assignedLeadId === a.id) && (t.status === 'in_progress' || t.status === 'blocked')))
        .map(a => ({
          id: a.id,
          name: a.name,
          department: a.department,
          role: a.title || a.level,
          status: a.status,
          energy: a.vitals ? a.vitals.energy : 100,
          model: a.model
        })),
      completedTasksList: tasks
        .filter(t => t.status === 'completed')
        .slice(-10)
        .map(t => {
          const worker = t.assignedWorkerId ? this.org.getAgent(t.assignedWorkerId) : undefined;
          return {
            id: t.id,
            title: t.title,
            department: t.department,
            assignedWorkerName: worker ? worker.profile.name : undefined,
            deliverable: t.deliverable,
            completedAt: t.updatedAt
          };
        }),
      blockers,
      recentMilestones,
      recentMemories,
      recommendedFocus,
      agentModels,
      engagementsSummary,
      pendingApprovals,
      recruitmentRecommendations
    };
  }
}

