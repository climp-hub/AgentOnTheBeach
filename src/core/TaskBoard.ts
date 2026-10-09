import { EventEmitter } from 'events';
import { Department, SubTask, Task, TaskPriority, TaskReview, TaskStatus } from './types';
import { TaskPersistence } from './TaskPersistence';

export class TaskBoard {
  private tasks: Map<string, Task> = new Map();
  private bus: EventEmitter;

  constructor(bus: EventEmitter) {
    this.bus = bus;

    const persisted = TaskPersistence.load();
    if (persisted.tasks && persisted.tasks.length > 0) {
      for (const t of persisted.tasks) {
        this.tasks.set(t.id, t);
      }
    } else {
      this.seedInitialTasks();
    }
  }

  private persist(): void {
    TaskPersistence.save({
      version: '1.0.0',
      tasks: Array.from(this.tasks.values()),
      updatedAt: new Date().toISOString()
    });
  }

  public createTask(
    title: string,
    description: string,
    department: Department = 'Security Operations',
    priority: TaskPriority = 'medium',
    createdBy: string = 'User',
    options?: {
      engagementId?: string;
      dependsOn?: string[];
      acceptanceCriteria?: string[];
      reviewers?: string[];
      assignedManagerId?: string;
      assignedLeadId?: string;
      assignedWorkerId?: string;
    }
  ): Task {
    const id = `task-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5)}`;
    const task: Task = {
      id,
      title,
      description,
      department,
      priority,
      status: 'backlog',
      createdBy,
      engagementId: options?.engagementId,
      dependsOn: options?.dependsOn || [],
      acceptanceCriteria: options?.acceptanceCriteria || [],
      evidenceRefs: [],
      reviewers: options?.reviewers || [],
      assignedManagerId: options?.assignedManagerId,
      assignedLeadId: options?.assignedLeadId,
      assignedWorkerId: options?.assignedWorkerId,
      delegationPath: options?.assignedManagerId ? [options.assignedManagerId] : [],
      subtasks: [],
      reviews: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    if (options?.assignedLeadId && !task.delegationPath.includes(options.assignedLeadId)) {
      task.delegationPath.push(options.assignedLeadId);
    }
    if (options?.assignedWorkerId && !task.delegationPath.includes(options.assignedWorkerId)) {
      task.delegationPath.push(options.assignedWorkerId);
    }

    this.tasks.set(id, task);
    this.persist();

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'task:created',
      timestamp: task.createdAt,
      taskId: id,
      message: `New office initiative logged: "${title}" [${department}] Priority: ${priority}${task.engagementId ? ` (Engagement: ${task.engagementId})` : ''}`,
      data: task
    });

    return task;
  }

  public getTask(id: string): Task | undefined {
    return this.tasks.get(id);
  }

  public getAllTasks(): Task[] {
    return Array.from(this.tasks.values());
  }

  public getTasksForEngagement(engagementId: string): Task[] {
    return Array.from(this.tasks.values()).filter(t => t.engagementId === engagementId);
  }

  public getDependentTasks(taskId: string): Task[] {
    return Array.from(this.tasks.values()).filter(t => t.dependsOn && t.dependsOn.includes(taskId));
  }

  public checkDependencies(taskId: string): { satisfied: boolean; pendingTasks: Task[]; reasons: string[] } {
    const task = this.tasks.get(taskId);
    if (!task || !task.dependsOn || task.dependsOn.length === 0) {
      return { satisfied: true, pendingTasks: [], reasons: [] };
    }

    const pendingTasks: Task[] = [];
    const reasons: string[] = [];

    for (const depId of task.dependsOn) {
      const depTask = this.tasks.get(depId);
      if (!depTask) {
        reasons.push(`Prerequisite task "${depId}" does not exist`);
      } else if (depTask.status !== 'completed') {
        pendingTasks.push(depTask);
        reasons.push(`Prerequisite task "${depTask.title}" is in status "${depTask.status}" (must be completed)`);
      }
    }

    return {
      satisfied: pendingTasks.length === 0 && reasons.length === 0,
      pendingTasks,
      reasons
    };
  }

  public updateStatus(id: string, status: TaskStatus, logMessage?: string): Task {
    const task = this.tasks.get(id);
    if (!task) throw new Error(`Task with ID ${id} not found.`);

    // Enforce dependencies if transitioning into active or completed statuses
    if (status === 'in_progress' || status === 'completed' || status === 'worker_submitted' || status === 'lead_approved') {
      const depCheck = this.checkDependencies(id);
      if (!depCheck.satisfied) {
        task.status = 'blocked';
        task.blockReason = `Cannot transition to "${status}": blocked by prerequisites: ${depCheck.pendingTasks.map(t => t.title).join(', ')}`;
        task.updatedAt = new Date().toISOString();
        this.persist();

        this.bus.emit('office_event', {
          id: Math.random().toString(36).substring(2, 9),
          type: 'task:progress',
          timestamp: task.updatedAt,
          taskId: id,
          message: `🚨 Task "${task.title}" is BLOCKED by unfinished dependencies: ${depCheck.reasons.join('; ')}`
        });

        return task;
      }
    }

    task.status = status;
    task.updatedAt = new Date().toISOString();
    if (status === 'completed') {
      task.blockReason = undefined;
      // Evaluate downstream dependent tasks for unblocking
      this.evaluateDownstreamTasks(task.id);
    }

    this.persist();

    if (logMessage) {
      this.bus.emit('office_event', {
        id: Math.random().toString(36).substring(2, 9),
        type: 'task:progress',
        timestamp: task.updatedAt,
        taskId: id,
        message: logMessage
      });
    }

    return task;
  }

  private evaluateDownstreamTasks(completedTaskId: string): void {
    const downstream = this.getDependentTasks(completedTaskId);
    for (const dep of downstream) {
      if (dep.status === 'blocked' && dep.blockReason?.includes('prerequisites')) {
        const check = this.checkDependencies(dep.id);
        if (check.satisfied) {
          dep.status = 'backlog';
          dep.blockReason = undefined;
          dep.updatedAt = new Date().toISOString();
          this.bus.emit('office_event', {
            id: Math.random().toString(36).substring(2, 9),
            type: 'task:progress',
            timestamp: dep.updatedAt,
            taskId: dep.id,
            message: `✔ All dependencies satisfied for "${dep.title}". Ready for execution.`
          });
        }
      }
    }
  }

  public addSubtask(taskId: string, title: string, description: string, workerId: string): SubTask {
    const task = this.tasks.get(taskId);
    if (!task) throw new Error(`Task ${taskId} not found.`);

    const subtask: SubTask = {
      id: `sub-${Math.random().toString(36).substring(2, 7)}`,
      title,
      description,
      assignedWorkerId: workerId,
      status: 'pending'
    };

    task.subtasks.push(subtask);
    task.updatedAt = new Date().toISOString();
    this.persist();
    return subtask;
  }

  public completeSubtask(taskId: string, subtaskId: string, result: string): void {
    const task = this.tasks.get(taskId);
    if (!task) return;

    const sub = task.subtasks.find(s => s.id === subtaskId);
    if (sub) {
      sub.status = 'completed';
      sub.result = result;
      sub.completedAt = new Date().toISOString();
    }
    task.updatedAt = new Date().toISOString();
    this.persist();
  }

  public addEvidence(taskId: string, evidenceRef: string): void {
    const task = this.tasks.get(taskId);
    if (task) {
      if (!task.evidenceRefs) task.evidenceRefs = [];
      task.evidenceRefs.push(evidenceRef);
      task.updatedAt = new Date().toISOString();
      this.persist();
    }
  }

  public addReview(taskId: string, review: TaskReview): void {
    const task = this.tasks.get(taskId);
    if (!task) return;

    task.reviews.push(review);
    task.updatedAt = new Date().toISOString();
    this.persist();
  }

  public blockTask(id: string, reason: string): Task {
    const task = this.tasks.get(id);
    if (!task) throw new Error(`Task with ID ${id} not found.`);

    task.status = 'blocked';
    task.blockReason = reason;
    task.updatedAt = new Date().toISOString();
    this.persist();

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'task:progress',
      timestamp: task.updatedAt,
      taskId: id,
      message: `🚨 Task "${task.title}" is BLOCKED: ${reason}`
    });

    return task;
  }

  public unblockTask(id: string, resumeStatus: TaskStatus = 'in_progress'): Task {
    const task = this.tasks.get(id);
    if (!task) throw new Error(`Task with ID ${id} not found.`);

    task.status = resumeStatus;
    task.blockReason = undefined;
    task.updatedAt = new Date().toISOString();
    this.persist();

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'task:progress',
      timestamp: task.updatedAt,
      taskId: id,
      message: `✔ Task "${task.title}" is unblocked and resumed (${resumeStatus}).`
    });

    return task;
  }

  public seedInitialTasks(): void {
    if (this.tasks.size > 0) return;

    const now = Date.now();

    // 1. Engineering: In Progress
    const t1: Task = {
      id: 'task-eng-101',
      title: 'Distributed Redis Lock & Lease Renewal Engine',
      description: 'Implement distributed locking algorithm with atomic token leases and automatic renewal heartbeat to guarantee high availability on island edge cluster.',
      department: 'Engineering & Automation',
      priority: 'high',
      status: 'in_progress',
      createdBy: 'Ava Stone (Manager)',
      assignedManagerId: 'mgr-ava',
      assignedLeadId: 'lead-alex',
      assignedWorkerId: 'dev-devon',
      delegationPath: ['mgr-ava', 'lead-alex', 'dev-devon'],
      dependsOn: [],
      subtasks: [
        {
          id: 'sub-eng-1',
          title: 'Design distributed lock key schema and atomic Lua script',
          description: 'Ensure atomic check-and-set semantics for acquire and release operations.',
          assignedWorkerId: 'dev-devon',
          status: 'completed',
          result: 'Implemented atomic Lua script with SHA1 caching and millisecond lease TTL.',
          completedAt: new Date(now - 3600000 * 2).toISOString()
        },
        {
          id: 'sub-eng-2',
          title: 'Benchmark lock acquisition throughput under 1,000 concurrent leases',
          description: 'Measure deadlock immunity and lease expiry recovery.',
          assignedWorkerId: 'dev-devon',
          status: 'in_progress'
        }
      ],
      reviews: [],
      createdAt: new Date(now - 3600000 * 4).toISOString(),
      updatedAt: new Date(now - 3600000 * 1.5).toISOString()
    };
    this.tasks.set(t1.id, t1);

    // 2. Security: Review
    const t2: Task = {
      id: 'task-sec-102',
      title: 'API Authentication Token Expiration & Replay Pentest',
      description: 'Probe authentication middleware for edge-case nonce replay attacks and verify token revocation propagation speed.',
      department: 'Security Operations',
      priority: 'urgent',
      status: 'review_by_lead',
      createdBy: 'Marcus Brody (QA Lead)',
      assignedManagerId: 'mgr-ava',
      assignedLeadId: 'lead-marcus',
      assignedWorkerId: 'qa-chloe',
      delegationPath: ['mgr-ava', 'lead-marcus', 'qa-chloe'],
      dependsOn: [],
      subtasks: [
        {
          id: 'sub-sec-1',
          title: 'Automated fuzz testing against authorization bearer header',
          description: 'Send malformed, expired, and duplicate tokens concurrently.',
          assignedWorkerId: 'qa-chloe',
          status: 'completed',
          result: 'Discovered token race condition under 200+ rps. Patched with distributed nonce verification.',
          completedAt: new Date(now - 3600000 * 3).toISOString()
        },
        {
          id: 'sub-sec-2',
          title: 'Draft zero-trust security audit deliverable',
          description: 'Document boundary test coverage and remediation roadmap.',
          assignedWorkerId: 'qa-chloe',
          status: 'completed',
          result: 'Completed comprehensive audit report with 100% boundary test passing.',
          completedAt: new Date(now - 3600000 * 1.8).toISOString()
        }
      ],
      reviews: [
        {
          reviewerId: 'lead-marcus',
          reviewerName: 'Marcus Brody',
          reviewerRole: 'TEAM_LEAD',
          status: 'changes_requested',
          feedback: 'Verify that token revocation propagates to island edge caching nodes within 250ms before final approval.',
          timestamp: new Date(now - 3600000 * 1.2).toISOString()
        }
      ],
      createdAt: new Date(now - 3600000 * 5).toISOString(),
      updatedAt: new Date(now - 3600000 * 1.2).toISOString()
    };
    this.tasks.set(t2.id, t2);

    // 3. Research: In Progress
    const t3: Task = {
      id: 'task-res-103',
      title: 'OpenCode Multi-Modal Precision & Latency Benchmark',
      description: 'Benchmark free OpenCode checkpoints against synthetic evaluation datasets for semantic reasoning precision and tokens/sec velocity.',
      department: 'Research & Threat Intelligence',
      priority: 'medium',
      status: 'in_progress',
      createdBy: 'Dr. Elena Rostova',
      assignedManagerId: 'mgr-ava',
      assignedLeadId: 'lead-elena',
      assignedWorkerId: 'res-zara',
      delegationPath: ['mgr-ava', 'lead-elena', 'res-zara'],
      dependsOn: [],
      subtasks: [
        {
          id: 'sub-res-1',
          title: 'Curate 150 prompt evaluation corpus across 4 cognitive domains',
          description: 'Include multi-turn memory recall and code refactoring tasks.',
          assignedWorkerId: 'res-zara',
          status: 'completed',
          result: 'Curated 150 diverse test prompts with ground-truth verification assertions.',
          completedAt: new Date(now - 3600000 * 2.5).toISOString()
        },
        {
          id: 'sub-res-2',
          title: 'Execute comparative latency benchmarks across candidate models',
          description: 'Measure time-to-first-token and throughput stability.',
          assignedWorkerId: 'res-zara',
          status: 'in_progress'
        }
      ],
      reviews: [],
      createdAt: new Date(now - 3600000 * 6).toISOString(),
      updatedAt: new Date(now - 3600000 * 2.0).toISOString()
    };
    this.tasks.set(t3.id, t3);

    this.persist();
  }
}
