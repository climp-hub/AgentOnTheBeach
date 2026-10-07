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
}

