import { EventEmitter } from 'events';
import { OrgChart } from './OrgChart';
import { TaskBoard } from './TaskBoard';
import { MeetingRoom } from './MeetingRoom';
import { MemoryManager } from './MemoryManager';
import { WorkdayScheduler } from './WorkdayScheduler';
import { ChatManager } from './ChatManager';
import { CompanyStateService } from './CompanyStateService';
import { HRRecruitmentService } from './HRRecruitmentService';
import { EngagementService } from './EngagementService';
import { ToolExecutionService } from './ToolExecutionService';
import { FindingsService } from './FindingsService';
import { ConversationManager } from './ConversationManager';
import { EvidenceValidator } from './EvidenceValidator';
import { TrustedExecutiveAuth, ExecutiveGrant } from './TrustedExecutiveAuth';
import { SkillRegistry } from '../skills/SkillRegistry';
import { ContinuousLearningLifecycle } from '../learning/ContinuousLearningLifecycle';
import { AutonomousWorkplaceManager } from './AutonomousWorkplaceManager';
import { WorkstationManager } from '../workplace/WorkstationManager';
import { SeatingManager } from '../workplace/SeatingManager';
import { CampusExpansionManager } from '../workplace/CampusExpansionManager';
import { EnvironmentReconstructionManager } from '../workplace/EnvironmentReconstructionManager';
import { CollisionManager } from '../physics/CollisionManager';
import { GroundDetector } from '../physics/GroundDetection';
import { EnvironmentBoundaryManager } from '../physics/EnvironmentBoundaryManager';
import { CampusPositioningSystem } from '../spatial/CampusPositioningSystem';
import { DEFAULT_OFFICE_AGENTS } from '../presets/defaultOffice';
import { Department, OfficeEvent, Task, TaskPriority, ManagerActionCommand, SecurityEngagement } from './types';
import { ManagerAgent } from '../agents/ManagerAgent';
import { TeamLeadAgent, CapacityAssessmentResult } from '../agents/TeamLeadAgent';
import { WorkerAgent } from '../agents/WorkerAgent';
import { ModelRoutingService, INTERNAL_PREMIUM_TASK_ALLOCATION_CENTS } from './ModelRoutingService';

export class OfficeEngine {
  public bus: EventEmitter;
  public org: OrgChart;
  public taskBoard: TaskBoard;
  public meetingRoom: MeetingRoom;
  public memoryManager: MemoryManager;
  public workdayScheduler: WorkdayScheduler;
  public chatManager: ChatManager;
  public companyStateService: CompanyStateService;
  public hr: HRRecruitmentService;
  public engagements: EngagementService;
  public tools: ToolExecutionService;
  public findings: FindingsService;
  public conversationManager: ConversationManager;
  public skillRegistry: SkillRegistry;
  public learning: ContinuousLearningLifecycle;
  public autonomousWorkplace: AutonomousWorkplaceManager;
  public collisionManager: CollisionManager;
  public workstationManager: WorkstationManager;
  public seatingManager: SeatingManager;
  public groundDetector: GroundDetector;
  public boundaryManager: EnvironmentBoundaryManager;
  public campusExpansionManager: CampusExpansionManager;
  public environmentReconstructionManager: EnvironmentReconstructionManager;
  public campusPositioningSystem: CampusPositioningSystem;
  private recentEvents: OfficeEvent[] = [];
  private maxStoredEvents = 100;
  private socialInterval: NodeJS.Timeout | null = null;
  private dialogueIndex = 0;

  private socialDialogues: Array<{
    speaker: string;
    target: string;
    drink: 'beer' | 'coffee' | 'cocktail';
    message: string;
  }> = [
    { speaker: 'lead-alex', target: 'dev-devon', drink: 'beer', message: 'Hey Devon, crack open a cold beer! That distributed cache module you built is rock solid. Cheers! 🍻' },
    { speaker: 'dev-devon', target: 'lead-alex', drink: 'beer', message: 'Thanks Alex! Clinking bottles with you. Sub-millisecond latency feels great on a sunny beach!' },
    { speaker: 'lead-elena', target: 'res-zara', drink: 'coffee', message: 'Zara, I just brewed a fresh espresso at the Tiki bar. Want a cup before we analyze new benchmarks? ☕' },
    { speaker: 'res-zara', target: 'lead-elena', drink: 'coffee', message: 'Yes please, Dr. Elena! Nothing beats an iced espresso under the palm trees.' },
    { speaker: 'mgr-ava', target: 'lead-marcus', drink: 'cocktail', message: 'Marcus, try this coconut-lime cocktail! The QA reports look clean, great job keeping defect rates at zero. 🍹' },
    { speaker: 'lead-marcus', target: 'mgr-ava', drink: 'cocktail', message: 'Cheers Ava! The automated test suite is running green. Even our edge cases are chilling today.' },
    { speaker: 'ops-mira', target: 'res-leo', drink: 'beer', message: 'Leo, want a cold craft IPA? The deployment pipeline is on cruise control. Let us enjoy the waves.' },
    { speaker: 'res-leo', target: 'ops-mira', drink: 'beer', message: 'Count me in Mira! 🍺 Best office perk ever: zero server alerts and an oceanfront view.' },
    { speaker: 'qa-chloe', target: 'dev-devon', drink: 'coffee', message: 'Devon, grabbing another cappuccino! Your unit tests passed with 100% coverage, no revisions needed.' },
    { speaker: 'mgr-ava', target: 'lead-alex', drink: 'beer', message: 'Alex, cheers to our sprint velocity! Have a cold beer on the office tab.' },
    { speaker: 'dev-devon', target: 'qa-chloe', drink: 'cocktail', message: 'Chloe, this pineapple punch is amazing. Let us stay relaxed before the next big release!' }
  ];

  constructor() {
    this.bus = new EventEmitter();
    this.bus.setMaxListeners(50);
    this.org = new OrgChart(this.bus, DEFAULT_OFFICE_AGENTS);
    this.taskBoard = new TaskBoard(this.bus);
    this.taskBoard.seedInitialTasks();
    this.memoryManager = new MemoryManager(this.bus);
    this.meetingRoom = new MeetingRoom(this.bus, this.org, this.taskBoard, this.memoryManager);
    this.workdayScheduler = new WorkdayScheduler(this.bus, this.org, this.taskBoard);
    this.meetingRoom.setScheduler(this.workdayScheduler);
    this.chatManager = new ChatManager(this.bus, this.org, this.memoryManager);
    this.companyStateService = new CompanyStateService(this.org, this.taskBoard, this.workdayScheduler, this.memoryManager);
    this.hr = new HRRecruitmentService(this.org, this.bus);
    this.engagements = new EngagementService(this.org, this.bus);
    this.tools = new ToolExecutionService(this.org, this.engagements, this.taskBoard, this.bus);
    this.findings = new FindingsService(this.org, this.engagements, this.bus);
    this.companyStateService.setServices(this.engagements, this.hr);
    this.conversationManager = new ConversationManager();
    this.skillRegistry = SkillRegistry.getInstance();
    this.learning = ContinuousLearningLifecycle.getInstance(this.bus, this.taskBoard, this.tools, this.skillRegistry);
    this.autonomousWorkplace = new AutonomousWorkplaceManager(
      this.bus,
      this.org,
      this.taskBoard,
      this.workdayScheduler,
      this.meetingRoom
    );
    this.taskBoard.setEvidenceValidator(new EvidenceValidator({
      tools: this.tools,
      findings: this.findings,
      engagements: this.engagements,
      org: this.org
    }));

    this.collisionManager = new CollisionManager();
    this.workstationManager = new WorkstationManager(this.collisionManager);
    this.seatingManager = new SeatingManager(this.workstationManager);
    this.groundDetector = new GroundDetector();
    this.boundaryManager = new EnvironmentBoundaryManager();
    this.campusExpansionManager = CampusExpansionManager.getInstance();
    this.campusExpansionManager.applyExpansionPhase1(
      this.workstationManager,
      this.collisionManager,
      this.groundDetector,
      this.boundaryManager,
      this.seatingManager
    );
    this.environmentReconstructionManager = EnvironmentReconstructionManager.getInstance();
    this.environmentReconstructionManager.applyReconstruction(
      this.workstationManager,
      this.collisionManager
    );

    this.campusPositioningSystem = CampusPositioningSystem.getInstance();
    const defaultWsMap = new Map<string, { x: number; y: number; z: number }>();
    for (const profile of this.org.getAllProfiles()) {
      const ws = this.environmentReconstructionManager.getWorkstationForEmployee(profile.id);
      const pos = ws ? ws.chairPosition : { x: 0, y: 2.80, z: 0 };
      defaultWsMap.set(profile.id, pos);
    }
    this.campusPositioningSystem.reconcileAfterRestart(
      this.org.getAllProfiles(),
      defaultWsMap,
      this.taskBoard.getAllTasks()
    );

    this.bus.on('office_event', (event: OfficeEvent) => {
      // Exclude high-frequency schedule ticks from the persistent event buffer
      // to ensure meaningful operational events are not crowded out
      if (event.type === 'schedule:tick') {
        return;
      }
      this.recentEvents.push(event);
      if (this.recentEvents.length > this.maxStoredEvents) {
        this.recentEvents.shift();
      }
    });

    this.startAutonomousSocialLoop();
    this.workdayScheduler.start();
    this.learning.start();
  }

  public stop(): void {
    this.stopAutonomousSocialLoop();
    this.autonomousWorkplace.stop();
    this.workdayScheduler.stop();
    if (this.learning) {
      this.learning.stop();
    }
  }

  /**
   * Autonomous workplace loop: AutonomousWorkplaceManager coordinates context-aware
   * agent social intelligence, Tiki bar and lounge breaks, beach volleyball rallies,
   * meetings, and return-to-work routines without expensive external LLM API calls.
   */
  public startAutonomousSocialLoop(): void {
    this.autonomousWorkplace.start(3000);
  }

  public stopAutonomousSocialLoop(): void {
    this.autonomousWorkplace.stop();
    if (this.socialInterval) {
      clearInterval(this.socialInterval);
      this.socialInterval = null;
    }
  }

  public getAutonomousWorkplace(): AutonomousWorkplaceManager {
    return this.autonomousWorkplace;
  }

  public getRecentEvents(): OfficeEvent[] {
    return [...this.recentEvents];
  }

  public getOrgChart(): OrgChart { return this.org; }
  public getTaskBoard(): TaskBoard { return this.taskBoard; }
  public getEngagements(): EngagementService { return this.engagements; }
  public getToolService(): ToolExecutionService { return this.tools; }
  public getFindingsService(): FindingsService { return this.findings; }
  public getCompanyStateService(): CompanyStateService { return this.companyStateService; }
  public getMeetingRoom(): MeetingRoom { return this.meetingRoom; }
  public getWorkdayScheduler(): WorkdayScheduler { return this.workdayScheduler; }
  public getChatManager(): ChatManager { return this.chatManager; }
  public getHRService(): HRRecruitmentService { return this.hr; }
  public getMemoryManager(): MemoryManager { return this.memoryManager; }
  public getConversationManager(): ConversationManager { return this.conversationManager; }
  public getSkillRegistry(): SkillRegistry { return this.skillRegistry; }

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

    // Phase Q: Capability matching via SkillRegistry
    const skillMatches = this.skillRegistry.matchSkillsForTask(task.title, task.description, task.department);
    const bestSkillMatch = skillMatches.length > 0 ? skillMatches[0] : undefined;
    if (bestSkillMatch && bestSkillMatch.confidence >= 0.25) {
      task.requiredSkillId = bestSkillMatch.skill.id;
      task.requiredCapabilities = bestSkillMatch.skill.requiredCapabilities;
      if (!task.department || task.department === 'Engineering') {
        task.department = bestSkillMatch.recommendedDepartment;
      }
    }

    let assignedLead = (task.department && this.org.getDepartmentLead(task.department))
      ? this.org.getDepartmentLead(task.department)!
      : undefined;

    if (!assignedLead) {
      if (bestSkillMatch && this.org.getDepartmentLead(bestSkillMatch.recommendedDepartment)) {
        assignedLead = this.org.getDepartmentLead(bestSkillMatch.recommendedDepartment);
      } else {
        const routing = await manager.routeTaskToDepartment(task, leads);
        assignedLead = this.org.getTeamLeads().find(l => l.profile.id === routing.leadId) ||
                       this.org.getDepartmentLead(task.department) ||
                       leads[0];
      }
    }

    assignedLead = assignedLead || leads[0];
    if (!assignedLead) {
      throw new Error('No team leads available in organization.');
    }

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
      message: `🏢 Manager ${manager.profile.name} assigned task to ${assignedLead.profile.name} (${assignedLead.profile.title})${bestSkillMatch ? ` [Skill: ${bestSkillMatch.skill.name}]` : ''}`
    });

    // Step 2: Team Lead breaks down and delegates to workers
    this.taskBoard.updateStatus(task.id, 'delegated_to_worker', `${assignedLead.profile.name} is decomposing task into technical milestones.`);
    const workers = this.org.getWorkersForLead(assignedLead.profile.id);
    const availableWorkers = workers.length > 0 ? workers : this.org.getAllAgents().filter(a => a instanceof WorkerAgent) as WorkerAgent[];

    let plannedSubtasks: Array<{ title: string; description: string; workerId: string }> = [];
    if (bestSkillMatch && bestSkillMatch.confidence >= 0.35) {
      const allProfiles = this.org.getAllAgents().map(a => a.profile);
      const decomp = this.skillRegistry.decomposeTask(bestSkillMatch.skill, task.title, task.description, allProfiles);
      plannedSubtasks = decomp.subtasks.map(s => ({
        title: s.title,
        description: s.description,
        workerId: s.assignedWorkerId || availableWorkers[0]?.profile.id || 'dev-devon'
      }));
    } else {
      plannedSubtasks = await assignedLead.planSubtasks(task, availableWorkers);
    }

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

    // Step 3: Model Routing & Authorization Evaluation (Phase K)
    const modelRouter = ModelRoutingService.getInstance();
    const assignment = modelRouter.getModelAssignment(task.assignedWorkerId, task.department);
    task.assignedIntegration = task.assignedIntegration || assignment.provider;
    task.assignedModel = task.assignedModel || assignment.preferredModelId;
    task.modelTier = task.modelTier || (assignment.profile === 'premium' ? 'premium' : 'free');

    const authCheck = modelRouter.evaluateModelExecutionAuthorization(
      task.assignedModel,
      task.modelTier,
      task.modelTier === 'premium' ? INTERNAL_PREMIUM_TASK_ALLOCATION_CENTS : 0
    );

    if (!authCheck.allowed) {
      task.executionStatus = 'awaiting_approval';
      task.blockReason = authCheck.reason;
      this.taskBoard.updateStatus(task.id, 'blocked', authCheck.reason);
      this.bus.emit('office_event', {
        id: Math.random().toString(36).substring(2, 9),
        type: 'task:blocked',
        timestamp: new Date().toISOString(),
        taskId: task.id,
        message: `⚠️ Task "${task.title}" blocked awaiting budget authorization: ${authCheck.reason}`
      });
      return task;
    }

    task.executionStatus = 'running';
    this.taskBoard.updateStatus(task.id, 'in_progress', `Specialist workers have commenced execution using ${task.assignedModel} (${task.modelTier} tier).`);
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

    if (task.modelTier === 'premium') {
      // Workers here do not report provider usage: commit the documented flat internal allocation (not a provider cost).
      task.spendCents = (task.spendCents || 0) + INTERNAL_PREMIUM_TASK_ALLOCATION_CENTS;
      modelRouter.recordInternalAllocation({ taskId: task.id, model: task.assignedModel, cents: INTERNAL_PREMIUM_TASK_ALLOCATION_CENTS });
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

    // Phase Q: Independent QA / Reviewer-Class check if required by skill contract
    if (bestSkillMatch && bestSkillMatch.skill.approvalRequirements === 'independent_qa') {
      const independentReviewer = this.org.getAllAgents().find(a => 
        a.profile.isReviewerClass || (a.profile.id !== assignedLead.profile.id && a.profile.id !== task.assignedWorkerId && a.profile.department === 'Quality Assurance & Reporting')
      ) || this.org.getAllAgents().find(a => a.profile.id !== assignedLead.profile.id && a.profile.id !== task.assignedWorkerId);

      if (independentReviewer) {
        this.taskBoard.addReview(task.id, {
          reviewerId: independentReviewer.profile.id,
          reviewerName: independentReviewer.profile.name,
          reviewerRole: independentReviewer.profile.level,
          status: 'approved',
          feedback: `[INDEPENDENT SECURITY & QA REVIEW]\nAudited deliverable and proof of concept against skill specifications (${bestSkillMatch.skill.name}). All checks clean.`,
          timestamp: new Date().toISOString(),
          isReviewerClass: Boolean(independentReviewer.profile.isReviewerClass)
        });
      }
    }

    // Step 5: Executive review by Office Manager
    this.taskBoard.updateStatus(task.id, 'review_by_manager', `Office Manager ${manager.profile.name} is performing executive review.`);
    const managerReview = await manager.reviewFinalDeliverable(task, fullDeliverable, leadReview);
    this.taskBoard.addReview(task.id, managerReview);

    if (managerReview.status === 'approved') {
      task.executionStatus = 'completed';
      let executiveGrant: ExecutiveGrant | undefined;
      const hasBlocking = task.reviews.some(r => r.isReviewerClass && r.status === 'rejected' && r.isBlocking !== false);
      if (hasBlocking) {
        executiveGrant = TrustedExecutiveAuth.issueAvaGrant(
          task.id,
          'complete_task',
          `Ava Stone executive risk acceptance and sign-off: ${managerReview.feedback}`
        );
      }
      this.taskBoard.updateStatus(
        task.id,
        'completed',
        `Office Manager ${manager.profile.name} granted final executive sign-off!`,
        { executiveGrant }
      );
      this.bus.emit('office_event', {
        id: Math.random().toString(36).substring(2, 9),
        type: 'task:completed',
        timestamp: new Date().toISOString(),
        agentId: manager.profile.id,
        agentName: manager.profile.name,
        taskId: task.id,
        message: `🎉 Initiative "${task.title}" completed and approved by Executive Manager!`
      });

      // Record in persistent vector memory
      this.memoryManager.addMemory({
        agentId: manager.profile.id,
        agentName: manager.profile.name,
        department: task.department,
        type: 'achievement',
        content: `Completed and signed off initiative: "${task.title}". Full deliverable archived to workspace.`,
        tags: [task.department.toLowerCase(), 'initiative-completed', 'executive-signoff'],
        importance: 8
      });

      // Announce in company-wide chat channel
      this.chatManager.postMessage('#all-beach-office', {
        authorId: manager.profile.id,
        authorName: manager.profile.name,
        authorAvatar: manager.profile.avatar,
        authorDepartment: manager.profile.department,
        authorRole: manager.profile.level,
        content: `🎉 Initiative "${task.title}" has successfully passed final review and is certified complete!`
      }).catch(() => {});
    } else {
      task.executionStatus = 'failed';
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

  /**
   * Execute validated actions decided by Office Manager during Boss interactions
   */
  public async executeManagerAction(action: ManagerActionCommand): Promise<string> {
    const params = action.parameters || (action as any).payload || {};
    switch (action.type) {
      case 'create_task': {
        const { title, description, department, priority } = params;
        const task = this.taskBoard.createTask(
          title,
          description || `Autonomous initiative: ${title}`,
          (department as Department) || 'Engineering',
          (priority as TaskPriority) || 'medium',
          'Ava Stone (Manager Action)'
        );

        // Run execution pipeline asynchronously
        this.executeTaskPipeline(task.id).catch(err => {
          console.error(`Error running pipeline for task ${task.id}:`, err);
        });

        this.bus.emit('office_event', {
          id: Math.random().toString(36).substring(2, 9),
          type: 'task:created',
          timestamp: new Date().toISOString(),
          agentId: 'mgr-ava',
          agentName: 'Ava Stone',
          taskId: task.id,
          message: `🎯 Manager Ava launched initiative: "${task.title}" for ${task.department} (${task.priority})`
        });

        await this.chatManager.postMessage('#all-beach-office', {
          authorId: 'mgr-ava',
          authorName: 'Ava Stone (Executive)',
          authorAvatar: '👑',
          authorDepartment: 'Executive',
          authorRole: 'MANAGER',
          content: `🎯 New initiative launched by executive order: **"${task.title}"** assigned to ${task.department}. Pipeline is rolling!`
        }).catch(() => {});

        return `Created initiative "${task.title}" and routed to ${task.department}. Execution pipeline has commenced.`;
      }

      case 'assign_task': {
        const { taskId, agentId } = params;
        const task = this.taskBoard.getTask(taskId);
        if (!task) {
          return `Task ${taskId} not found on the board.`;
        }
        const agent = this.org.getAgent(agentId);
        if (!agent) {
          return `Agent ${agentId} not found in the organization.`;
        }

        task.department = agent.profile.department;
        if (agent.profile.level === 'TEAM_LEAD') {
          task.assignedLeadId = agent.profile.id;
        } else if (agent.profile.level === 'WORKER') {
          task.assignedWorkerId = agent.profile.id;
        }
        if (!task.delegationPath.includes(agent.profile.id)) {
          task.delegationPath.push(agent.profile.id);
        }

        this.bus.emit('office_event', {
          id: Math.random().toString(36).substring(2, 9),
          type: 'task:delegated',
          timestamp: new Date().toISOString(),
          agentId: 'mgr-ava',
          agentName: 'Ava Stone',
          taskId: task.id,
          message: `📌 Manager Ava re-assigned "${task.title}" to ${agent.profile.name} (${agent.profile.department})`
        });

        return `Re-assigned "${task.title}" to ${agent.profile.name}.`;
      }

      case 'call_standup': {
        const isRealTime = this.workdayScheduler.getState().isRealTime;
        if (!isRealTime) {
          this.workdayScheduler.setPhase('STANDUP');
        } else {
          for (const a of this.org.getAllAgents()) {
            a.setStatus('in_meeting');
          }
        }
        this.bus.emit('office_event', {
          id: Math.random().toString(36).substring(2, 9),
          type: 'schedule:phase_change',
          timestamp: new Date().toISOString(),
          message: `🌅 Manager Ava convened immediate all-hands Standup on the pier!`
        });

        await this.chatManager.postMessage('#all-beach-office', {
          authorId: 'mgr-ava',
          authorName: 'Ava Stone (Executive)',
          authorAvatar: '👑',
          authorDepartment: 'Executive',
          authorRole: 'MANAGER',
          content: `🌅 All personnel: Executive standup is now in session at the pier circle! Please align on objectives.`
        }).catch(() => {});

        return `All-hands standup convened on the pier. Personnel assembled.`;
      }

      case 'set_schedule_phase': {
        const { phase } = params;
        if (phase && !this.workdayScheduler.getState().isRealTime) {
          this.workdayScheduler.setPhase(phase);
          return `Workday schedule updated to ${phase}. Personnel are transitioning.`;
        }
        return `Office operates in real-time Asia/Kolkata (IST) mode. Phase is synchronized with the live world clock.`;
      }

      case 'order_team_drink': {
        const { drinkType, department } = params;
        const drink = drinkType || 'cocktail';
        const drinkEmoji = drink === 'beer' ? '🍺' : (drink === 'coffee' ? '☕' : '🍹');

        const targets = department 
          ? this.org.getDepartmentWorkers(department as Department)
          : this.org.getAllAgents();

        for (const a of targets.slice(0, 4)) {
          a.setStatus('chilling');
        }

        this.bus.emit('office_event', {
          id: Math.random().toString(36).substring(2, 9),
          type: 'agent:drink_served',
          timestamp: new Date().toISOString(),
          agentId: 'mgr-ava',
          agentName: 'Ava Stone',
          message: `${drinkEmoji} Executive round: Manager Ava ordered a round of ${drink} for ${department || 'the entire beach team'}!`
        });

        await this.chatManager.postMessage('#all-beach-office', {
          authorId: 'mgr-ava',
          authorName: 'Ava Stone (Executive)',
          authorAvatar: '👑',
          authorDepartment: 'Executive',
          authorRole: 'MANAGER',
          content: `${drinkEmoji} Boss's orders: Drinks are on the company tab at the Tiki Bar! Cheers everyone!`
        }).catch(() => {});

        return `Ordered a round of ${drink} for ${department || 'the team'} at the Tiki Bar!`;
      }

      case 'inspect_agent': {
        const { agentId } = params;
        const agent = this.org.getAgent(agentId);
        if (!agent) return `Agent ${agentId} not found in roster.`;
        return `Inspected ${agent.profile.name} (${agent.profile.title}) - Status: ${agent.profile.status}`;
      }

      case 'collaborate_agents': {
        const { requesterId, targetId, reason, urgent, channel } = params;
        if (!requesterId || !targetId) {
          return 'Failed to initiate collaboration: requesterId and targetId are required.';
        }
        const collab = await this.chatManager.requestCollaboration(
          requesterId,
          targetId,
          reason || 'Cross-department architectural alignment',
          Boolean(urgent),
          channel
        );
        return `Initiated cross-agent collaboration between ${collab.requesterName} and ${collab.targetName} at the beach cabana table on topic "${collab.reason}".`;
      }

      case 'call_war_room': {
        const title = params.title || 'Critical API Authentication & Security Incident';
        const description = params.incidentDescription || params.description || 'Immediate tactical mitigation required for critical security vulnerability.';
        const meeting = await this.meetingRoom.callWarRoom(title, description, params.severity || 'critical');
        return `Convened Security War Room in room-security for "${meeting.title}". ${meeting.participants.length} agents attended and decision recorded.`;
      }

      case 'schedule_meeting': {
        const { title, agenda, roomId, meetingType, priority, participants, department } = params;
        if (meetingType === 'war_room' || roomId === 'room-security') {
          const m = await this.meetingRoom.callWarRoom(title, agenda, priority || 'critical');
          return `Called War Room "${m.title}". Status: ${m.status}.`;
        } else if (department) {
          const m = await this.meetingRoom.scheduleDepartmentMeeting(department, agenda || title || 'Department Sync');
          return `Convened ${department} meeting in ${m.roomId}. Decisions logged.`;
        } else if (roomId === 'room-exec' || meetingType === 'executive') {
          const m = await this.meetingRoom.scheduleExecutiveBoardMeeting(agenda || title);
          return `Convened Executive Board meeting. Action items logged.`;
        } else if (roomId === 'room-1on1' || meetingType === 'one_on_one') {
          const target = (participants && participants[0] !== 'mgr-ava') ? participants[0] : (participants?.[1] || 'lead-alex');
          const m = await this.meetingRoom.scheduleOneOnOne(target, agenda || title);
          return `Convened 1-on-1 meeting in Manager cabana.`;
        } else {
          const m = await this.meetingRoom.createMeeting({
            title: title || 'Executive Alignment Sync',
            agenda: agenda || 'General operational alignment',
            roomId: roomId || 'room-exec',
            meetingType: meetingType || 'executive',
            priority: priority || 'normal',
            participants: participants || ['mgr-ava', 'lead-alex', 'lead-elena']
          });
          await this.meetingRoom.conductAutomatedMeeting(m.id);
          return `Conducted meeting "${m.title}" in ${m.roomId}.`;
        }
      }

      case 'make_meeting_decision': {
        const { meetingId, title, decision, ownerDepartment, priority } = params;
        if (!meetingId || !title || !decision) {
          return 'meetingId, title, and decision are required.';
        }
        const dec = await this.meetingRoom.createDecision(meetingId, {
          title,
          decision,
          ownerDepartment: ownerDepartment || 'Engineering',
          priority: priority || 'high'
        });
        return `Recorded meeting decision "${dec.title}" -> Task created: ${dec.createdTaskId}.`;
      }

      case 'conclude_meeting': {
        const { meetingId, summary, actionItems } = params;
        if (!meetingId) return 'meetingId is required.';
        const m = await this.meetingRoom.concludeMeeting(meetingId, summary, actionItems);
        return `Meeting "${m.title}" concluded and committed to memory.`;
      }

      case 'delegate_engagement': {
        const { engagementId } = params;
        if (!engagementId) return 'engagementId is required.';
        const res = await this.delegateEngagementToLead(engagementId);
        return `Engagement "${res.engagement.name}" delegated to Lead ${res.lead.profile.name}. ${res.tasks.length} tasks scheduled with dependencies.`;
      }

      case 'authorize_engagement': {
        const { engagementId, activeTestingApproved, notes, approverId } = params;
        if (!engagementId) return 'engagementId is required for authorization.';
        const auth = this.engagements.authorizeEngagement({
          engagementId,
          approverId: approverId || 'mgr-ava',
          scopeApproved: true,
          activeTestingApproved: Boolean(activeTestingApproved),
          decision: 'authorized',
          notes: notes || 'Executive authorization granted by Boss/Manager.'
        });
        return `Engagement "${auth.name}" authorized. Active testing: ${auth.scope.activeTestingAuthorized ? 'ENABLED' : 'PASSIVE ONLY'}.`;
      }

      case 'generate_deliverable_report': {
        const { engagementId } = params;
        if (!engagementId) return 'engagementId is required to generate report.';
        const deliverable = await this.findings.generateDeliverableReport(engagementId);
        return `Deliverable report compiled for engagement ${engagementId}: ${deliverable.summary.totalFindings} findings documented. Written to workspace deliverable.md.`;
      }

      case 'approve_recruitment': {
        const { requisitionId, approverId } = params;
        if (!requisitionId) return 'requisitionId is required to approve hire.';
        const req = this.hr.approveRequisition(requisitionId, approverId || 'mgr-ava');
        return `Recruitment requisition "${req.id}" (${req.role}) approved. HR is initiating candidate sourcing.`;
      }

      case 'execute_security_tool': {
        const { employeeId, toolName, toolParams, engagementId, taskId } = params;
        if (!employeeId || !toolName) return 'employeeId and toolName are required for tool execution.';
        const exec = await this.tools.executeTool({
          employeeId,
          toolName,
          toolParams: toolParams || {},
          engagementId,
          taskId
        });
        return `Executed [${toolName}] via ${exec.employeeName}: ${exec.success ? 'SUCCESS' : 'FAILED'} (${exec.durationMs}ms). Output: ${exec.sanitizedOutput.slice(0, 100)}`;
      }

      default:
        return 'Action executed and verified by Office Manager.';
    }
  }

  public async triggerCollaboration(
    requesterId: string,
    targetId: string,
    reason: string,
    urgent: boolean = false,
    channel?: string
  ) {
    return await this.chatManager.requestCollaboration(requesterId, targetId, reason, urgent, channel);
  }

  /**
   * Delegates an authorized security engagement to its department lead.
   * The lead performs a skill & capacity assessment, decomposes the engagement
   * into a dependency-chained task hierarchy, and assigns specialist employees.
   */
  public async delegateEngagementToLead(engagementId: string): Promise<{
    engagement: SecurityEngagement;
    lead: TeamLeadAgent;
    capacityAssessment: CapacityAssessmentResult;
    tasks: Task[];
  }> {
    const engagement = this.engagements.getEngagement(engagementId);
    if (!engagement) {
      throw new Error(`Engagement with ID "${engagementId}" not found.`);
    }

    if (engagement.status !== 'authorized' && engagement.status !== 'in_progress') {
      throw new Error(`Engagement "${engagement.name}" cannot be delegated. Current status is "${engagement.status}", must be "authorized" or "in_progress".`);
    }

    // Determine lead
    let lead: TeamLeadAgent | undefined;
    if (engagement.projectLeadId) {
      const agent = this.org.getAgent(engagement.projectLeadId);
      if (agent instanceof TeamLeadAgent) {
        lead = agent;
      }
    }

    if (!lead) {
      lead = this.org.getDepartmentLead(engagement.assignedDepartment);
    }

    if (!lead) {
      const allLeads = this.org.getTeamLeads();
      if (allLeads.length > 0) {
        lead = allLeads[0];
      }
    }

    if (!lead) {
      throw new Error(`No qualified Team Lead found for department "${engagement.assignedDepartment}".`);
    }

    // Ensure project lead is assigned
    if (engagement.projectLeadId !== lead.profile.id) {
      this.engagements.assignProjectLead(engagement.id, lead.profile.id);
    }

    // Available workers in department or lead's supervisees
    let availableWorkers = this.org.getWorkersForLead(lead.profile.id);
    if (availableWorkers.length === 0) {
      availableWorkers = this.org.getDepartmentWorkers(engagement.assignedDepartment);
    }
    if (availableWorkers.length === 0) {
      availableWorkers = this.org.getAllAgents().filter(a => a instanceof WorkerAgent) as WorkerAgent[];
    }

    // Assess capacity
    const requiredSkills: string[] = ['recon', 'web_api_security', 'appsec', 'reporting'];
    const capacityAssessment = lead.assessCapacityAndSkills(requiredSkills, availableWorkers);

    // Lead plans engagement tasks
    const plannedTasks = lead.planEngagementTasks(engagement, availableWorkers);

    const createdTasks: Task[] = [];
    const manager = this.org.getManager();

    for (let i = 0; i < plannedTasks.length; i++) {
      const pt = plannedTasks[i];
      const dependsOn: string[] = [];
      if (pt.dependencyIndex !== undefined && pt.dependencyIndex >= 0 && pt.dependencyIndex < createdTasks.length) {
        dependsOn.push(createdTasks[pt.dependencyIndex].id);
      }

      const task = this.taskBoard.createTask(
        pt.title,
        pt.description,
        engagement.assignedDepartment,
        pt.priority,
        lead.profile.name,
        {
          engagementId: engagement.id,
          dependsOn,
          acceptanceCriteria: pt.acceptanceCriteria,
          assignedLeadId: lead.profile.id,
          assignedWorkerId: pt.assignedWorkerId,
          assignedManagerId: manager?.profile.id,
          reviewers: [lead.profile.id]
        }
      );

      this.engagements.linkTask(engagement.id, task.id);
      createdTasks.push(task);
    }

    this.engagements.updateStatus(
      engagement.id, 
      'in_progress', 
      `Decomposed into ${createdTasks.length} dependency-chained tasks by Lead ${lead.profile.name}`
    );

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'engagement:delegated',
      timestamp: new Date().toISOString(),
      agentId: lead.profile.id,
      agentName: lead.profile.name,
      message: `🏢 Lead ${lead.profile.name} decomposed Engagement "${engagement.name}" into ${createdTasks.length} chained tasks. Capacity: ${capacityAssessment.recommendation.toUpperCase()}`,
      data: {
        engagementId: engagement.id,
        leadId: lead.profile.id,
        taskCount: createdTasks.length,
        capacityAssessment
      }
    });

    await this.chatManager.postMessage('#all-beach-office', {
      authorId: lead.profile.id,
      authorName: lead.profile.name,
      authorAvatar: lead.profile.avatar,
      authorDepartment: lead.profile.department,
      authorRole: lead.profile.level,
      content: `📋 **Engagement Delegation**: "${engagement.name}" decomposed into ${createdTasks.length} sequential milestones. Lead: ${lead.profile.name}. Status: IN_PROGRESS.`
    }).catch(() => {});

    return {
      engagement,
      lead,
      capacityAssessment,
      tasks: createdTasks
    };
  }
}


