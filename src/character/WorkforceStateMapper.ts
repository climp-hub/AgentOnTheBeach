import { AgentProfile, EvidenceVerdict, Task } from '../core/types';
import { CharacterAnimationState } from './types';

export interface EmployeeVisualState {
  employeeId: string;
  employeeName: string;
  department: string;
  role: string;
  model: string;
  animationState: CharacterAnimationState;
  haloColor: number;
  haloHexStr: string;
  statusBadge: string;
  isMoving: boolean;
  isSitting: boolean;
  handItemVisible: boolean;
  activeTaskId?: string;
  activeTaskTitle?: string;
  taskStatus?: string;
  executionStatus?: string;
  blockReason?: string;
  progressPercent?: number;
  recentActivity?: string;
  deliverableSnippet?: string;
  evidenceVerdict?: EvidenceVerdict; // Phase P: Evidence verification verdict
}

export class WorkforceStateMapper {
  /**
   * Evaluates if a task's prerequisite dependencies are fully met.
   */
  public static arePrerequisitesMet(task: Task, allTasks: Task[] = []): boolean {
    if (!task.dependsOn || task.dependsOn.length === 0) return true;
    const taskMap = new Map<string, Task>(allTasks.map(t => [t.id, t]));
    for (const depId of task.dependsOn) {
      const dep = taskMap.get(depId);
      if (!dep || dep.status !== 'completed') {
        return false;
      }
    }
    return true;
  }

  /**
   * Selects the single authoritative active task for an employee from a list of tasks.
   * Priority:
   * 1. In-progress / actively executing tasks
   * 2. Blocked or rejected tasks
   * 3. Review / awaiting approval tasks
   * 4. Queued / delegated tasks
   * 5. Recently completed tasks
   */
  public static resolveActiveTaskForEmployee(employeeId: string, tasks: Task[] = []): Task | undefined {
    const assignedTasks = tasks.filter(t => 
      t.assignedWorkerId === employeeId || 
      (t.assignedLeadId === employeeId && !t.assignedWorkerId)
    );

    if (assignedTasks.length === 0) return undefined;

    // 1. In-progress / Running
    const inProgress = assignedTasks.find(t => 
      t.status === 'in_progress' || 
      t.executionStatus === 'running'
    );
    if (inProgress) return inProgress;

    // 2. Blocked / Rejected / Failed
    const blocked = assignedTasks.find(t => 
      t.status === 'blocked' || 
      t.status === 'rejected' || 
      t.executionStatus === 'blocked' || 
      t.executionStatus === 'failed' || 
      Boolean(t.blockReason)
    );
    if (blocked) return blocked;

    // 3. Awaiting Review / Approval / Provider
    const review = assignedTasks.find(t => 
      t.status === 'review_by_lead' || 
      t.status === 'review_by_manager' || 
      t.status === 'worker_submitted' || 
      t.executionStatus === 'awaiting_approval' || 
      t.executionStatus === 'waiting_on_provider'
    );
    if (review) return review;

    // 4. Delegated / Queued
    const queued = assignedTasks.find(t => 
      t.status === 'delegated_to_worker' || 
      t.status === 'assigned_to_lead' || 
      t.status === 'backlog' || 
      t.executionStatus === 'queued'
    );
    if (queued) return queued;

    // 5. Recently completed
    const completed = assignedTasks.find(t => 
      t.status === 'completed' || 
      t.executionStatus === 'completed'
    );
    return completed || assignedTasks[0];
  }

  /**
   * Deterministically maps backend employee profile and task records into
   * a single cohesive visual state according to the authoritative hierarchy.
   */
  public static computeVisualState(params: {
    agent: Partial<AgentProfile>;
    activeTask?: Task;
    allTasks?: Task[];
    meetingActive?: boolean;
    collabActive?: boolean;
    isMoving?: boolean;
    recentActivity?: string;
  }): EmployeeVisualState {
    const {
      agent,
      activeTask,
      allTasks = [],
      meetingActive = false,
      collabActive = false,
      isMoving = false,
      recentActivity
    } = params;

    const employeeId = agent.id || 'unknown';
    const employeeName = agent.name || 'Agent';
    const department = agent.department || 'General';
    const role = agent.title || agent.level || 'Specialist';
    const model = agent.model || agent.provider || 'default-model';

    // Calculate subtask progress if available
    let progressPercent: number | undefined = undefined;
    if (activeTask && activeTask.subtasks && activeTask.subtasks.length > 0) {
      const completed = activeTask.subtasks.filter(s => s.status === 'completed').length;
      progressPercent = Math.round((completed / activeTask.subtasks.length) * 100);
    } else if (activeTask && activeTask.status === 'completed') {
      progressPercent = 100;
    } else if (activeTask && activeTask.status === 'in_progress') {
      progressPercent = 50;
    }

    const prereqsMet = activeTask ? this.arePrerequisitesMet(activeTask, allTasks) : true;

    // 1. Physical Translation Hierarchy: If character is translating in space,
    // they must be walking, regardless of assigned task.
    if (isMoving) {
      let haloColor = 0x38bdf8;
      let haloHexStr = '#38bdf8';
      let statusBadge = '🚶 WALKING';

      if (activeTask && (activeTask.status === 'blocked' || activeTask.status === 'rejected' || activeTask.blockReason)) {
        haloColor = 0xef4444;
        haloHexStr = '#ef4444';
        statusBadge = '🚶 WALKING (BLOCKED)';
      } else if (meetingActive) {
        haloColor = 0xc084fc;
        haloHexStr = '#c084fc';
        statusBadge = '🚶 HEADING TO MEETING';
      }

      return {
        employeeId,
        employeeName,
        department,
        role,
        model,
        animationState: 'walking',
        haloColor,
        haloHexStr,
        statusBadge,
        isMoving: true,
        isSitting: false,
        handItemVisible: false,
        activeTaskId: activeTask?.id,
        activeTaskTitle: activeTask?.title,
        taskStatus: activeTask?.status,
        executionStatus: activeTask?.executionStatus,
        blockReason: activeTask?.blockReason,
        progressPercent,
        recentActivity,
        deliverableSnippet: activeTask?.deliverable?.slice(0, 160)
      };
    }

    // 2. Active Meeting / Group Collaboration
    if (meetingActive || agent.status === 'in_meeting') {
      return {
        employeeId,
        employeeName,
        department,
        role,
        model,
        animationState: 'meeting',
        haloColor: 0xc084fc, // Purple
        haloHexStr: '#c084fc',
        statusBadge: '● MEETING',
        isMoving: false,
        isSitting: true,
        handItemVisible: false,
        activeTaskId: activeTask?.id,
        activeTaskTitle: activeTask?.title,
        taskStatus: activeTask?.status,
        executionStatus: activeTask?.executionStatus,
        blockReason: activeTask?.blockReason,
        progressPercent,
        recentActivity: recentActivity || 'Participating in team meeting alignment',
        deliverableSnippet: activeTask?.deliverable?.slice(0, 160)
      };
    }

    if (collabActive) {
      return {
        employeeId,
        employeeName,
        department,
        role,
        model,
        animationState: 'collaborating',
        haloColor: 0xc084fc, // Purple
        haloHexStr: '#c084fc',
        statusBadge: '● COLLABORATING',
        isMoving: false,
        isSitting: false,
        handItemVisible: false,
        activeTaskId: activeTask?.id,
        activeTaskTitle: activeTask?.title,
        taskStatus: activeTask?.status,
        executionStatus: activeTask?.executionStatus,
        blockReason: activeTask?.blockReason,
        progressPercent,
        recentActivity: recentActivity || 'Cross-functional collaboration in progress',
        deliverableSnippet: activeTask?.deliverable?.slice(0, 160)
      };
    }

    // 3. Blocked / Rejected / Execution Failure
    if (
      activeTask && (
        activeTask.status === 'blocked' ||
        activeTask.status === 'rejected' ||
        activeTask.executionStatus === 'blocked' ||
        activeTask.executionStatus === 'failed' ||
        Boolean(activeTask.blockReason)
      )
    ) {
      const reason = activeTask.blockReason || 'Execution blocked by dependency or validation rejection';
      return {
        employeeId,
        employeeName,
        department,
        role,
        model,
        animationState: 'waiting',
        haloColor: 0xef4444, // Red
        haloHexStr: '#ef4444',
        statusBadge: '🛑 BLOCKED',
        isMoving: false,
        isSitting: true,
        handItemVisible: false,
        activeTaskId: activeTask.id,
        activeTaskTitle: activeTask.title,
        taskStatus: activeTask.status,
        executionStatus: activeTask.executionStatus,
        blockReason: reason,
        progressPercent,
        recentActivity: recentActivity || `Blocked: ${reason}`,
        deliverableSnippet: activeTask.deliverable?.slice(0, 160)
      };
    }

    // 4. Waiting for Approval or Prerequisites
    if (
      activeTask && (
        !prereqsMet ||
        activeTask.status === 'review_by_lead' ||
        activeTask.status === 'review_by_manager' ||
        activeTask.status === 'worker_submitted' ||
        activeTask.status === 'lead_approved' ||
        activeTask.status === 'delegated_to_worker' ||
        activeTask.status === 'assigned_to_lead' ||
        activeTask.executionStatus === 'awaiting_approval' ||
        activeTask.executionStatus === 'waiting_on_provider'
      )
    ) {
      const badge = !prereqsMet
        ? '⏳ WAITING PREREQUISITE'
        : (activeTask.executionStatus === 'waiting_on_provider' ? '⏳ WAITING PROVIDER' : '⏳ WAITING APPROVAL');

      return {
        employeeId,
        employeeName,
        department,
        role,
        model,
        animationState: 'waiting',
        haloColor: 0xfbbf24, // Amber
        haloHexStr: '#fbbf24',
        statusBadge: badge,
        isMoving: false,
        isSitting: true,
        handItemVisible: false,
        activeTaskId: activeTask.id,
        activeTaskTitle: activeTask.title,
        taskStatus: activeTask.status,
        executionStatus: activeTask.executionStatus,
        blockReason: !prereqsMet ? `Waiting on dependencies: ${activeTask.dependsOn?.join(', ')}` : undefined,
        progressPercent,
        recentActivity: recentActivity || `Pending: ${badge}`,
        deliverableSnippet: activeTask.deliverable?.slice(0, 160)
      };
    }

    // 5. Completed and available for reassignment
    if (
      activeTask && (
        activeTask.status === 'completed' ||
        activeTask.executionStatus === 'completed'
      )
    ) {
      let verdict = activeTask.evidence?.verdict || activeTask.evidenceVerdict;

      const hasSubstantiveDeliverable = Boolean(
        activeTask.deliverable && 
        activeTask.deliverable.trim().length > 10 && 
        !/^(done|completed|ok|finished|exit 0)\s*$/i.test(activeTask.deliverable.trim())
      );

      // If deliverable was subsequently supplied on an unproven task created without deliverable
      if (hasSubstantiveDeliverable && verdict === 'unproven' && activeTask.evidence?.proofSummary?.includes('without verified deliverable')) {
        verdict = 'proven';
      }

      let haloColor = 0x4ade80; // Green default
      let haloHexStr = '#4ade80';
      let statusBadge = '✓ COMPLETED (READY)';

      if (verdict === 'proven') {
        haloColor = 0x4ade80;
        haloHexStr = '#4ade80';
        statusBadge = '✓ COMPLETED (PROVEN)';
      } else if (verdict === 'unproven') {
        haloColor = 0xfbbf24; // Amber warning
        haloHexStr = '#fbbf24';
        statusBadge = '⚠️ COMPLETED (UNPROVEN)';
      } else if (verdict === 'open') {
        haloColor = 0x38bdf8; // Cyan / Verifying
        haloHexStr = '#38bdf8';
        statusBadge = '⏳ COMPLETED (VERIFYING)';
      } else {
        // Legacy completed task without explicit evidence record
        haloColor = 0x4ade80;
        haloHexStr = '#4ade80';
        statusBadge = '✓ COMPLETED (READY)';
      }

      return {
        employeeId,
        employeeName,
        department,
        role,
        model,
        animationState: 'idle',
        haloColor,
        haloHexStr,
        statusBadge,
        isMoving: false,
        isSitting: false,
        handItemVisible: false,
        activeTaskId: activeTask.id,
        activeTaskTitle: activeTask.title,
        taskStatus: 'completed',
        executionStatus: 'completed',
        blockReason: undefined,
        progressPercent: 100,
        recentActivity: recentActivity || `Delivered ${activeTask.title}`,
        deliverableSnippet: activeTask.deliverable?.slice(0, 160),
        evidenceVerdict: verdict
      };
    }

    // 6. Working on Assigned Task
    if (
      (activeTask && (activeTask.status === 'in_progress' || activeTask.executionStatus === 'running')) ||
      (!activeTask && (agent.status === 'busy' || agent.status === 'reviewing'))
    ) {
      return {
        employeeId,
        employeeName,
        department,
        role,
        model,
        animationState: 'typing',
        haloColor: 0x38bdf8, // Cyan
        haloHexStr: '#38bdf8',
        statusBadge: '▲ WORKING',
        isMoving: false,
        isSitting: true,
        handItemVisible: false,
        activeTaskId: activeTask?.id,
        activeTaskTitle: activeTask?.title,
        taskStatus: activeTask?.status || 'in_progress',
        executionStatus: activeTask?.executionStatus || 'running',
        blockReason: undefined,
        progressPercent: progressPercent ?? 50,
        recentActivity: recentActivity || (activeTask ? `Executing ${activeTask.title}` : 'Working on initiative'),
        deliverableSnippet: activeTask?.deliverable?.slice(0, 160)
      };
    }

    // 7. Chilling / Rest break
    if (agent.status === 'chilling') {
      return {
        employeeId,
        employeeName,
        department,
        role,
        model,
        animationState: 'sitting',
        haloColor: 0x4ade80, // Green
        haloHexStr: '#4ade80',
        statusBadge: '● CHILLING',
        isMoving: false,
        isSitting: true,
        handItemVisible: true,
        activeTaskId: undefined,
        activeTaskTitle: undefined,
        taskStatus: undefined,
        executionStatus: undefined,
        blockReason: undefined,
        progressPercent: undefined,
        recentActivity: 'Taking a coastal rest break',
        deliverableSnippet: undefined
      };
    }

    // 8. Available / Idle default
    return {
      employeeId,
      employeeName,
      department,
      role,
      model,
      animationState: 'idle',
      haloColor: 0x4ade80, // Green
      haloHexStr: '#4ade80',
      statusBadge: '● AVAILABLE',
      isMoving: false,
      isSitting: false,
      handItemVisible: false,
      activeTaskId: undefined,
      activeTaskTitle: undefined,
      taskStatus: undefined,
      executionStatus: undefined,
      blockReason: undefined,
      progressPercent: undefined,
      recentActivity: 'Standby for assignment',
      deliverableSnippet: undefined
    };
  }
}
