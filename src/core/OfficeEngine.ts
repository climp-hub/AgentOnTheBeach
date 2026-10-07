import { EventEmitter } from 'events';
import { OrgChart } from './OrgChart';
import { TaskBoard } from './TaskBoard';
import { MeetingRoom } from './MeetingRoom';
import { DEFAULT_OFFICE_AGENTS } from '../presets/defaultOffice';
import { Department, OfficeEvent, Task, TaskPriority } from './types';
import { ManagerAgent } from '../agents/ManagerAgent';
import { TeamLeadAgent } from '../agents/TeamLeadAgent';
import { WorkerAgent } from '../agents/WorkerAgent';

export class OfficeEngine {
  public bus: EventEmitter;
  public org: OrgChart;
  public taskBoard: TaskBoard;
  public meetingRoom: MeetingRoom;
  private recentEvents: OfficeEvent[] = [];
  private maxStoredEvents = 100;

  constructor() {
    this.bus = new EventEmitter();
    this.bus.setMaxListeners(50);
    this.org = new OrgChart(this.bus, DEFAULT_OFFICE_AGENTS);
    this.taskBoard = new TaskBoard(this.bus);
    this.meetingRoom = new MeetingRoom(this.bus, this.org);

    this.bus.on('office_event', (event: OfficeEvent) => {
      this.recentEvents.push(event);
      if (this.recentEvents.length > this.maxStoredEvents) {
        this.recentEvents.shift();
      }
    });
  }

  public getRecentEvents(): OfficeEvent[] {
    return [...this.recentEvents];
  }

  public onEvent(callback: (event: OfficeEvent) => void): () => void {
    this.bus.on('office_event', callback);
    return () => this.bus.off('office_event', callback);
  }

  /**
   * Run the full multi-tiered autonomous office pipeline:
   * 1. Office Manager analyzes initiative and assigns to Team Lead
   * 2. Team Lead decomposes into subtasks and delegates to Worker agents
   * 3. Worker agents execute tasks and generate deliverables
   * 4. Team Lead reviews deliverable & approves
   * 5. Office Manager conducts executive review & signs off
   */
  public async executeTaskPipeline(taskId: string): Promise<Task> {
    const task = this.taskBoard.getTask(taskId);
    if (!task) throw new Error(`Task ${taskId} not found.`);

    const manager = this.org.getManager();
    const leads = this.org.getTeamLeads();

    if (!manager) throw new Error('No Office Manager found in OrgChart.');
    if (leads.length === 0) throw new Error('No Team Leads found in OrgChart.');

    // Step 1: Office Manager routing
    task.assignedManagerId = manager.profile.id;
    task.delegationPath.push(manager.profile.id);
    this.taskBoard.updateStatus(task.id, 'assigned_to_lead', `Manager ${manager.profile.name} is evaluating initiative for delegation.`);

    const routing = await manager.routeTaskToDepartment(task, leads);
    let assignedLead = this.org.getTeamLeads().find(l => l.profile.id === routing.leadId) ||
                       this.org.getDepartmentLead(task.department) ||
                       leads[0];

    task.assignedLeadId = assignedLead.profile.id;
    task.department = assignedLead.profile.department;
    task.delegationPath.push(assignedLead.profile.id);

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'task:delegated',
      timestamp: new Date().toISOString(),
      agentId: manager.profile.id,
      agentName: manager.profile.name,
      taskId: task.id,
      message: `🏢 Manager ${manager.profile.name} assigned task to ${assignedLead.profile.name} (${assignedLead.profile.title})`
    });

    // Step 2: Team Lead breaks down and delegates to workers
    this.taskBoard.updateStatus(task.id, 'delegated_to_worker', `${assignedLead.profile.name} is decomposing task into technical milestones.`);
    const workers = this.org.getWorkersForLead(assignedLead.profile.id);
    const availableWorkers = workers.length > 0 ? workers : this.org.getAllAgents().filter(a => a instanceof WorkerAgent) as WorkerAgent[];

    const plannedSubtasks = await assignedLead.planSubtasks(task, availableWorkers);

    const subtaskInstances = [];
    for (const plan of plannedSubtasks) {
      const sub = this.taskBoard.addSubtask(task.id, plan.title, plan.description, plan.workerId);
      subtaskInstances.push({ sub, plan });
      const assignedWorker = this.org.getAgent(plan.workerId) || availableWorkers[0];
      
      this.bus.emit('office_event', {
        id: Math.random().toString(36).substring(2, 9),
        type: 'task:delegated',
        timestamp: new Date().toISOString(),
        agentId: assignedLead.profile.id,
        agentName: assignedLead.profile.name,
        taskId: task.id,
        message: `📋 Lead ${assignedLead.profile.name} delegated "${plan.title}" to ${assignedWorker.profile.name} (${assignedWorker.profile.title})`
      });
    }

    // Step 3: Workers execute subtasks
    this.taskBoard.updateStatus(task.id, 'in_progress', `Specialist workers have commenced execution.`);
    const workerOutputs: string[] = [];

    for (const { sub, plan } of subtaskInstances) {
      let worker = this.org.getAgent(plan.workerId);
      if (!(worker instanceof WorkerAgent)) {
        worker = availableWorkers[0];
      }

      if (worker instanceof WorkerAgent) {
        if (!task.delegationPath.includes(worker.profile.id)) {
          task.delegationPath.push(worker.profile.id);
        }
        task.assignedWorkerId = worker.profile.id;

        const output = await worker.executeSubtask(task, sub);
        this.taskBoard.completeSubtask(task.id, sub.id, output);
        workerOutputs.push(`### Subtask: ${sub.title}\n**Engineer:** ${worker.profile.name} (${worker.profile.title})\n\n${output}`);
      }
    }

    // Consolidate deliverable
    const fullDeliverable = `# Deliverable: ${task.title}\n\n**Department:** ${task.department}\n**Date:** ${new Date().toLocaleDateString()}\n\n` +
      workerOutputs.join('\n\n---\n\n');
    task.deliverable = fullDeliverable;
    this.taskBoard.updateStatus(task.id, 'worker_submitted', `Workers submitted deliverables. Ready for Lead review.`);

    // Step 4: Lead review
    this.taskBoard.updateStatus(task.id, 'review_by_lead', `Lead ${assignedLead.profile.name} is inspecting code & deliverables.`);
    const leadReview = await assignedLead.reviewDeliverable(task, fullDeliverable);
    this.taskBoard.addReview(task.id, leadReview);
    this.taskBoard.updateStatus(task.id, 'lead_approved', `Lead ${assignedLead.profile.name} approved deliverable. Escalating to Office Manager.`);

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'task:approved',
      timestamp: new Date().toISOString(),
      agentId: assignedLead.profile.id,
      agentName: assignedLead.profile.name,
      taskId: task.id,
      message: `👍 Team Lead ${assignedLead.profile.name} approved deliverable for "${task.title}"`
    });

    // Step 5: Executive review by Office Manager
    this.taskBoard.updateStatus(task.id, 'review_by_manager', `Office Manager ${manager.profile.name} is performing executive review.`);
    const managerReview = await manager.reviewFinalDeliverable(task, fullDeliverable, leadReview);
    this.taskBoard.addReview(task.id, managerReview);

    if (managerReview.status === 'approved') {
      this.taskBoard.updateStatus(task.id, 'completed', `Office Manager ${manager.profile.name} granted final executive sign-off!`);
      this.bus.emit('office_event', {
        id: Math.random().toString(36).substring(2, 9),
        type: 'task:completed',
        timestamp: new Date().toISOString(),
        agentId: manager.profile.id,
        agentName: manager.profile.name,
        taskId: task.id,
        message: `🎉 Initiative "${task.title}" completed and approved by Executive Manager!`
      });
    } else {
      this.taskBoard.updateStatus(task.id, 'rejected', `Office Manager requested revisions.`);
      this.bus.emit('office_event', {
        id: Math.random().toString(36).substring(2, 9),
        type: 'task:rejected',
        timestamp: new Date().toISOString(),
        agentId: manager.profile.id,
        agentName: manager.profile.name,
        taskId: task.id,
        message: `⚠️ Office Manager requested revisions on "${task.title}"`
      });
    }

    return task;
  }
}
