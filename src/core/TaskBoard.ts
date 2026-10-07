import { EventEmitter } from 'events';
import { Department, SubTask, Task, TaskPriority, TaskReview, TaskStatus } from './types';

export class TaskBoard {
  private tasks: Map<string, Task> = new Map();
  private bus: EventEmitter;

  constructor(bus: EventEmitter) {
    this.bus = bus;
  }

  public createTask(
    title: string,
    description: string,
    department: Department = 'Engineering',
    priority: TaskPriority = 'medium',
    createdBy: string = 'User'
  ): Task {
    const id = `task-${Date.now().toString().slice(-6)}`;
    const task: Task = {
      id,
      title,
      description,
      department,
      priority,
      status: 'backlog',
      createdBy,
      delegationPath: [],
      subtasks: [],
      reviews: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    this.tasks.set(id, task);
    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'task:created',
      timestamp: task.createdAt,
      taskId: id,
      message: `New office initiative logged: "${title}" [${department}] Priority: ${priority}`
    });

    return task;
  }

  public getTask(id: string): Task | undefined {
    return this.tasks.get(id);
  }

  public getAllTasks(): Task[] {
    return Array.from(this.tasks.values());
  }

  public updateStatus(id: string, status: TaskStatus, logMessage?: string): Task {
    const task = this.tasks.get(id);
    if (!task) throw new Error(`Task with ID ${id} not found.`);

    task.status = status;
    task.updatedAt = new Date().toISOString();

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
  }

  public addReview(taskId: string, review: TaskReview): void {
    const task = this.tasks.get(taskId);
    if (!task) return;

    task.reviews.push(review);
    task.updatedAt = new Date().toISOString();
  }

  public blockTask(id: string, reason: string): Task {
    const task = this.tasks.get(id);
    if (!task) throw new Error(`Task with ID ${id} not found.`);

    task.status = 'blocked';
    task.blockReason = reason;
    task.updatedAt = new Date().toISOString();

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
      department: 'Engineering',
      priority: 'high',
      status: 'in_progress',
      createdBy: 'Ava Stone (Manager)',
      assignedManagerId: 'mgr-ava',
      assignedLeadId: 'lead-alex',
      assignedWorkerId: 'dev-devon',
      delegationPath: ['mgr-ava', 'lead-alex', 'dev-devon'],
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
      department: 'Quality & Testing',
      priority: 'urgent',
      status: 'review_by_lead',
      createdBy: 'Marcus Brody (QA Lead)',
      assignedManagerId: 'mgr-ava',
      assignedLeadId: 'lead-marcus',
      assignedWorkerId: 'qa-chloe',
      delegationPath: ['mgr-ava', 'lead-marcus', 'qa-chloe'],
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
      department: 'Research & Strategy',
      priority: 'medium',
      status: 'in_progress',
      createdBy: 'Dr. Elena Rostova',
      assignedManagerId: 'mgr-ava',
      assignedLeadId: 'lead-elena',
      assignedWorkerId: 'res-zara',
      delegationPath: ['mgr-ava', 'lead-elena', 'res-zara'],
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

    // 4. Engineering / DevOps: Completed
    const t4: Task = {
      id: 'task-ops-104',
      title: 'Island Edge Node Alpine Container Image Optimization',
      description: 'Strip unnecessary binaries from deployment container images to decrease pull latency and drop memory footprint on beach edge nodes.',
      department: 'Engineering',
      priority: 'low',
      status: 'completed',
      createdBy: 'Ava Stone (Manager)',
      assignedManagerId: 'mgr-ava',
      assignedLeadId: 'lead-alex',
      assignedWorkerId: 'ops-mira',
      delegationPath: ['mgr-ava', 'lead-alex', 'ops-mira'],
      subtasks: [
        {
          id: 'sub-ops-1',
          title: 'Migrate base images from Ubuntu to minimal Alpine Linux',
          description: 'Verify all required native compilation dependencies are preserved.',
          assignedWorkerId: 'ops-mira',
          status: 'completed',
          result: 'Image size dropped from 840MB to 112MB with zero dependency breakage.',
          completedAt: new Date(now - 3600000 * 5).toISOString()
        }
      ],
      deliverable: '# Container Optimization Report\nSuccessfully reduced image pull time by 74% across all edge nodes.',
      reviews: [
        {
          reviewerId: 'lead-alex',
          reviewerName: 'Alex Chen',
          reviewerRole: 'TEAM_LEAD',
          status: 'approved',
          feedback: 'Verified build stability and fast cold start latency.',
          timestamp: new Date(now - 3600000 * 4.5).toISOString()
        },
        {
          reviewerId: 'mgr-ava',
          reviewerName: 'Ava Stone',
          reviewerRole: 'MANAGER',
          status: 'approved',
          feedback: 'Executive sign-off granted. Excellent cost and latency savings.',
          timestamp: new Date(now - 3600000 * 4.2).toISOString()
        }
      ],
      createdAt: new Date(now - 3600000 * 8).toISOString(),
      updatedAt: new Date(now - 3600000 * 4.2).toISOString()
    };
    this.tasks.set(t4.id, t4);

    // 5. Research & Strategy: Backlog
    const t5: Task = {
      id: 'task-res-105',
      title: 'Autonomous Multi-Agent Enterprise Taxonomy & Protocol',
      description: 'Draft technical RFC for standardized inter-agent communication protocols and state synchronization over WebSockets.',
      department: 'Research & Strategy',
      priority: 'medium',
      status: 'backlog',
      createdBy: 'Dr. Elena Rostova',
      assignedManagerId: 'mgr-ava',
      assignedLeadId: 'lead-elena',
      delegationPath: ['mgr-ava', 'lead-elena'],
      subtasks: [],
      reviews: [],
      createdAt: new Date(now - 3600000 * 10).toISOString(),
      updatedAt: new Date(now - 3600000 * 10).toISOString()
    };
    this.tasks.set(t5.id, t5);

    // 6. Quality & Testing: Ready / Assigned to Lead
    const t6: Task = {
      id: 'task-qa-106',
      title: 'Zero-Trust Authorization Gateway Boundary Specification',
      description: 'Define comprehensive boundary test matrix for the upcoming gateway release.',
      department: 'Quality & Testing',
      priority: 'high',
      status: 'assigned_to_lead',
      createdBy: 'Ava Stone (Manager)',
      assignedManagerId: 'mgr-ava',
      assignedLeadId: 'lead-marcus',
      delegationPath: ['mgr-ava', 'lead-marcus'],
      subtasks: [],
      reviews: [],
      createdAt: new Date(now - 3600000 * 3.5).toISOString(),
      updatedAt: new Date(now - 3600000 * 3.5).toISOString()
    };
    this.tasks.set(t6.id, t6);
  }
}

