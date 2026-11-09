import { EventEmitter } from 'events';
import { 
  AgentProfile, 
  AgentStatus, 
  AgentActivityType, 
  RoutineDestination, 
  AutonomousWorkplaceLogicalState,
  OfficeEvent,
  WorkdayPhase
} from './types';
import { OrgChart } from './OrgChart';
import { TaskBoard } from './TaskBoard';
import { WorkdayScheduler } from './WorkdayScheduler';
import { MeetingRoom } from './MeetingRoom';

export interface SocialInteractionSession {
  id: string;
  initiatorId: string;
  targetId: string;
  startedAt: number; // epoch ms
  durationMs: number;
  dialogues: Array<{
    speakerId: string;
    targetId: string;
    drink?: 'beer' | 'coffee' | 'cocktail';
    message: string;
  }>;
  dialogueIndex: number;
  completed: boolean;
}

export interface RecreationSlot {
  id: string;
  zone: 'tiki_bar' | 'lounge' | 'volleyball';
  subType: 'stool' | 'stand' | 'bench' | 'campfire' | 'court_west' | 'court_east';
  position: { x: number; y: number; z: number };
  facing: number;
  occupantId: string | null;
}

export interface VolleyballMatch {
  id: string;
  state: 'forming' | 'in_progress' | 'point_celebration' | 'completed';
  teamWest: string[]; // agent IDs
  teamEast: string[]; // agent IDs
  startedAt: number;
  ralliesServed: number;
  targetRallies: number;
  score: { west: number; east: number };
  currentHitterId?: string;
  lastHitterId?: string;
}

export interface AgentWorkplaceRecord {
  agentId: string;
  currentActivity: AutonomousWorkplaceLogicalState;
  stateEnteredAt: number;
  lastBreakFinishedAt: number;
  lastSocialFinishedAt: number;
  workStartedAt: number;
  peerSocialCooldowns: Map<string, number>; // peerId -> timestamp ms
  assignedSlotId?: string;
  activeSessionId?: string;
  activeMeetingId?: string;
}

export interface AutonomousWorkplaceOverview {
  totalAgents: number;
  stateCounts: Record<AutonomousWorkplaceLogicalState, number>;
  activeSocialSessions: number;
  activeVolleyballMatch: VolleyballMatch | null;
  tikiBarOccupancy: { occupied: number; capacity: number };
  loungeOccupancy: { occupied: number; capacity: number };
  volleyballOccupancy: { occupied: number; capacity: number };
}

export class AutonomousWorkplaceManager {
  private bus: EventEmitter;
  private org: OrgChart;
  private taskBoard: TaskBoard;
  private scheduler?: WorkdayScheduler;
  private meetingRoom?: MeetingRoom;

  private agentRecords: Map<string, AgentWorkplaceRecord> = new Map();
  private socialSessions: Map<string, SocialInteractionSession> = new Map();
  private tikiSlots: RecreationSlot[] = [];
  private loungeSlots: RecreationSlot[] = [];
  private volleyballSlots: RecreationSlot[] = [];
  private activeVolleyballMatch: VolleyballMatch | null = null;

  private tickTimer: NodeJS.Timeout | null = null;
  private running: boolean = false;

  // Cooldown & timing invariants
  public static readonly MIN_WORK_DURATION_MS = 30000;      // 30s minimum work before optional break
  public static readonly BREAK_COOLDOWN_MS = 45000;         // 45s cooldown after returning from break
  public static readonly SOCIAL_COOLDOWN_MS = 30000;        // 30s cooldown before speaking to same peer
  public static readonly GLOBAL_SOCIAL_COOLDOWN_MS = 15000; // 15s before an agent starts another conversation
  public static readonly DEFAULT_SOCIAL_DURATION_MS = 15000;// 15s standard conversation
  public static readonly DEFAULT_BREAK_DURATION_MS = 35000; // 35s standard recreation visit

  constructor(
    bus: EventEmitter,
    org: OrgChart,
    taskBoard: TaskBoard,
    scheduler?: WorkdayScheduler,
    meetingRoom?: MeetingRoom
  ) {
    this.bus = bus;
    this.org = org;
    this.taskBoard = taskBoard;
    this.scheduler = scheduler;
    this.meetingRoom = meetingRoom;

    this.initializeRecreationSlots();
    this.initializeAgentRecords();
    this.registerEventListeners();
  }

  /**
   * Initializes physical recreational capacity for Tiki Bar, Lounge, and Volleyball Court.
   */
  private initializeRecreationSlots(): void {
    // 1. 🍹 Tiki Bar: 3 Bar Stools + 2 Standing Service Slots (Capacity: 5)
    this.tikiSlots = [
      { id: 'tiki-stool-1', zone: 'tiki_bar', subType: 'stool', position: { x: 14.5, y: 2.5, z: 4.8 }, facing: -Math.PI / 2, occupantId: null },
      { id: 'tiki-stool-2', zone: 'tiki_bar', subType: 'stool', position: { x: 16.0, y: 2.5, z: 4.8 }, facing: -Math.PI / 2, occupantId: null },
      { id: 'tiki-stool-3', zone: 'tiki_bar', subType: 'stool', position: { x: 17.5, y: 2.5, z: 4.8 }, facing: -Math.PI / 2, occupantId: null },
      { id: 'tiki-stand-1', zone: 'tiki_bar', subType: 'stand', position: { x: 13.5, y: 2.5, z: 3.5 }, facing: 0, occupantId: null },
      { id: 'tiki-stand-2', zone: 'tiki_bar', subType: 'stand', position: { x: 18.5, y: 2.5, z: 3.5 }, facing: 0, occupantId: null }
    ];

    // 2. 🛋️ Lounge & Campfire: 4 Picnic Benches + 6 Campfire Circle Seats (Capacity: 10)
    this.loungeSlots = [
      // 4 Picnic Benches near (16, 2.5, 7) and (16, 2.5, 11)
      { id: 'lounge-bench-1', zone: 'lounge', subType: 'bench', position: { x: 15.0, y: 2.5, z: 7.0 }, facing: Math.PI / 2, occupantId: null },
      { id: 'lounge-bench-2', zone: 'lounge', subType: 'bench', position: { x: 17.0, y: 2.5, z: 7.0 }, facing: -Math.PI / 2, occupantId: null },
      { id: 'lounge-bench-3', zone: 'lounge', subType: 'bench', position: { x: 15.0, y: 2.5, z: 11.0 }, facing: Math.PI / 2, occupantId: null },
      { id: 'lounge-bench-4', zone: 'lounge', subType: 'bench', position: { x: 17.0, y: 2.5, z: 11.0 }, facing: -Math.PI / 2, occupantId: null }
    ];

    // 6 Campfire circle seats around (19, 2.5, 13)
    const fireRadius = 2.4;
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      this.loungeSlots.push({
        id: `campfire-seat-${i + 1}`,
        zone: 'lounge',
        subType: 'campfire',
        position: {
          x: Number((19 + Math.sin(angle) * fireRadius).toFixed(2)),
          y: 2.5,
          z: Number((13 + Math.cos(angle) * fireRadius).toFixed(2))
        },
        facing: Math.atan2(19 - (19 + Math.sin(angle) * fireRadius), 13 - (13 + Math.cos(angle) * fireRadius)),
        occupantId: null
      });
    }

    // 3. 🏐 Sand Volleyball Court: 6 player positions (3 West vs 3 East, Capacity: 6)
    // Sand elevation y = 2.0m, net at x = -24
    this.volleyballSlots = [
      // Team West (x = -27.5)
      { id: 'volley-west-front', zone: 'volleyball', subType: 'court_west', position: { x: -26.0, y: 2.0, z: 22.0 }, facing: Math.PI / 2, occupantId: null },
      { id: 'volley-west-top', zone: 'volleyball', subType: 'court_west', position: { x: -28.0, y: 2.0, z: 19.5 }, facing: Math.PI / 2, occupantId: null },
      { id: 'volley-west-bottom', zone: 'volleyball', subType: 'court_west', position: { x: -28.0, y: 2.0, z: 24.5 }, facing: Math.PI / 2, occupantId: null },

      // Team East (x = -22.5 to -20.5)
      { id: 'volley-east-front', zone: 'volleyball', subType: 'court_east', position: { x: -22.0, y: 2.0, z: 22.0 }, facing: -Math.PI / 2, occupantId: null },
      { id: 'volley-east-top', zone: 'volleyball', subType: 'court_east', position: { x: -20.5, y: 2.0, z: 19.5 }, facing: -Math.PI / 2, occupantId: null },
      { id: 'volley-east-bottom', zone: 'volleyball', subType: 'court_east', position: { x: -20.5, y: 2.0, z: 24.5 }, facing: -Math.PI / 2, occupantId: null }
    ];
  }

  /**
   * Initializes internal behavioral records for all agents.
   */
  private initializeAgentRecords(): void {
    const agents = this.org.getAllAgents();
    const now = Date.now();
    for (const agent of agents) {
      if (!this.agentRecords.has(agent.profile.id)) {
        this.agentRecords.set(agent.profile.id, {
          agentId: agent.profile.id,
          currentActivity: 'IDLE',
          stateEnteredAt: now,
          lastBreakFinishedAt: 0,
          lastSocialFinishedAt: 0,
          workStartedAt: now,
          peerSocialCooldowns: new Map()
        });
      }
    }
  }

  /**
   * Registers event listeners for external task, meeting, and schedule transitions.
   */
  private registerEventListeners(): void {
    // When tasks are delegated, assigned workers are summoned to their workstations
    this.bus.on('office_event', (event: OfficeEvent) => {
      if (event.type === 'task:delegated' || event.type === 'task:created') {
        const workerId = event.data?.assignedWorkerId || event.agentId;
        if (workerId) {
          this.interruptToWork(workerId, `Urgent task assigned: ${event.data?.taskTitle || event.message}`);
        }
      } else if (event.type === 'meeting:started') {
        const meeting = event.data?.meeting;
        if (meeting && Array.isArray(meeting.participants)) {
          for (const pid of meeting.participants) {
            this.handleMeetingCalled(pid, meeting.id, meeting.roomId || 'room-exec');
          }
        }
      } else if (event.type === 'meeting:concluded') {
        const meeting = event.data?.meeting;
        if (meeting && Array.isArray(meeting.participants)) {
          for (const pid of meeting.participants) {
            this.handleMeetingConcluded(pid);
          }
        }
      }
    });
  }

  /**
   * Starts the autonomous workplace tick loop.
   */
  public start(intervalMs: number = 3000): void {
    if (this.running) return;
    this.running = true;
    this.initializeAgentRecords();

    this.tickTimer = setInterval(() => {
      this.tick();
    }, intervalMs);

    if (this.tickTimer.unref) {
      this.tickTimer.unref();
    }
  }

  /**
   * Stops the autonomous workplace tick loop.
   */
  public stop(): void {
    this.running = false;
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  /**
   * Main periodic decision evaluation loop.
   */
  public tick(currentTime: number = Date.now()): void {
    // 1. Process active social interaction sessions
    this.evolveSocialSessions(currentTime);

    // 2. Process active volleyball match rallies
    this.evolveVolleyballMatch(currentTime);

    // 3. Process active recreation durations & vitals replenishment
    this.evolveRecreationSessions(currentTime);

    // 4. Autonomous decision-making for each agent according to priority ladder
    const agents = this.org.getAllAgents();
    for (const agent of agents) {
      this.evaluateAgentDecision(agent, currentTime);
    }
  }

  /**
   * Evaluates the behavior state of a single agent against the priority ladder.
   */
  public evaluateAgentDecision(agent: any, currentTime: number = Date.now()): AutonomousWorkplaceLogicalState {
    const record = this.getOrCreateRecord(agent.profile.id, currentTime);
    const activeTasks = this.taskBoard.getAllTasks().filter(t => 
      t.status === 'in_progress' || t.status === 'assigned_to_lead' || t.status === 'delegated_to_worker'
    );
    const myTask = activeTasks.find(t => 
      t.assignedWorkerId === agent.profile.id || t.assignedLeadId === agent.profile.id
    );

    const isUrgent = Boolean(myTask && (myTask.priority === 'urgent' || myTask.priority === 'high'));
    const isMeeting = agent.profile.status === 'in_meeting' || Boolean(record.activeMeetingId);

    // Priority 1: High / Urgent Business Task
    if (isUrgent) {
      if (record.currentActivity !== 'WORKING') {
        this.transitionToWork(agent, record, `High-priority sprint on "${myTask!.title}"`, currentTime);
      }
      return 'WORKING';
    }

    // Priority 2: Scheduled Meeting in Progress
    if (isMeeting) {
      if (record.currentActivity !== 'MEETING') {
        this.transitionToMeeting(agent, record, currentTime);
      }
      return 'MEETING';
    }

    // Priority 3: Standard Assigned Task in Progress
    if (myTask && (agent.profile.status === 'busy' || agent.profile.status === 'reviewing')) {
      if (record.currentActivity !== 'WORKING') {
        this.transitionToWork(agent, record, `Working on deliverable "${myTask.title}"`, currentTime);
      }
      return 'WORKING';
    }

    // Priority 4: Committed Social Conversation
    if (record.activeSessionId && this.socialSessions.has(record.activeSessionId)) {
      return 'SOCIALIZING';
    }

    // Priority 5: Committed Recreational Activity (Volleyball, Tiki Bar, Lounge)
    if (record.currentActivity === 'PLAYING_VOLLEYBALL' || record.currentActivity === 'AT_TIKI_BAR' || record.currentActivity === 'AT_LOUNGE') {
      return record.currentActivity;
    }

    // Priority 6: Returning to Work Transition
    if (record.currentActivity === 'RETURNING_TO_WORK') {
      // Arrived at workstation: complete return
      record.currentActivity = myTask ? 'WORKING' : 'IDLE';
      record.workStartedAt = currentTime;
      agent.setStatus(myTask ? 'busy' : 'idle');
      agent.setActivity('working_at_desk', myTask ? `Executing "${myTask.title}"` : 'At assigned workstation', 'workstation');
      this.emitActivityChanged(agent.profile.id, record.currentActivity, 'Arrived at desk');
      return record.currentActivity;
    }

    // Determine schedule phase & fatigue vitals
    const currentPhase = this.scheduler ? this.scheduler.getPhase() : 'DEEP_FOCUS';
    const vitals = agent.profile.vitals || { energy: 70, stress: 30 };
    const workDuration = currentTime - (record.workStartedAt || currentTime);
    const breakCooldownElapsed = (currentTime - (record.lastBreakFinishedAt || 0)) >= AutonomousWorkplaceManager.BREAK_COOLDOWN_MS;
    const canTakeOptionalBreak = workDuration >= AutonomousWorkplaceManager.MIN_WORK_DURATION_MS && breakCooldownElapsed;

    // Priority 7: Scheduled Break Periods (LUNCH, SUNSET_LOUNGE)
    if ((currentPhase === 'LUNCH' || currentPhase === 'SUNSET_LOUNGE') && breakCooldownElapsed) {
      const preferred = agent.profile.personality?.preferredHangout;
      if (preferred === 'volleyball' && this.volleyballSlots.some(s => s.occupantId === null)) {
        if (this.joinVolleyball(agent.profile.id, currentTime)) return 'PLAYING_VOLLEYBALL';
      }
      if (preferred === 'tiki_bar' || currentPhase === 'LUNCH') {
        if (this.claimTikiBarSlot(agent.profile.id, currentTime)) return 'AT_TIKI_BAR';
      }
      if (this.claimLoungeSlot(agent.profile.id, currentTime)) return 'AT_LOUNGE';
    }

    // Priority 8: Fatigue-Driven Autonomous Break (Energy < 30 or Stress > 70)
    if ((vitals.energy < 30 || vitals.stress > 70) && canTakeOptionalBreak) {
      const preferred = agent.profile.personality?.preferredHangout;
      if (preferred === 'volleyball' && this.volleyballSlots.some(s => s.occupantId === null)) {
        if (this.joinVolleyball(agent.profile.id, currentTime)) return 'PLAYING_VOLLEYBALL';
      }
      if (preferred === 'tiki_bar' || Math.random() < 0.5) {
        if (this.claimTikiBarSlot(agent.profile.id, currentTime)) return 'AT_TIKI_BAR';
      }
      if (this.claimLoungeSlot(agent.profile.id, currentTime)) return 'AT_LOUNGE';
    }

    // Priority 9: Spontaneous Socializing between Idle Colleagues
    const sociability = agent.profile.personality?.traits?.sociability ?? 5;
    const socialCooldownElapsed = (currentTime - (record.lastSocialFinishedAt || 0)) >= AutonomousWorkplaceManager.GLOBAL_SOCIAL_COOLDOWN_MS;

    if (sociability >= 6 && socialCooldownElapsed && record.currentActivity === 'IDLE') {
      const nearbyColleague = this.findAvailableColleague(agent.profile.id, currentTime);
      if (nearbyColleague) {
        const success = this.requestSocialInteraction(agent.profile.id, nearbyColleague.profile.id, currentTime);
        if (success) return 'SOCIALIZING';
      }
    }

    // Priority 10: Default Idle at Workstation
    if (record.currentActivity !== 'IDLE') {
      record.currentActivity = 'IDLE';
      agent.setStatus('idle');
      agent.setActivity('working_at_desk', 'Standing by at workstation for next assignment', 'workstation');
      this.emitActivityChanged(agent.profile.id, 'IDLE', 'Standing by at workstation');
    }

    return 'IDLE';
  }

  // ===========================================================================
  // Social Intelligence Subsystem (Phase B)
  // ===========================================================================

  /**
   * Finds an available colleague suitable for spontaneous social interaction.
   */
  public findAvailableColleague(initiatorId: string, currentTime: number = Date.now()): any | null {
    const initiator = this.org.getAgent(initiatorId);
    if (!initiator) return null;
    const initiatorRecord = this.getOrCreateRecord(initiatorId, currentTime);

    const candidates = this.org.getAllAgents().filter(other => {
      if (other.profile.id === initiatorId) return false;
      const otherRec = this.getOrCreateRecord(other.profile.id, currentTime);

      // Must be available (not busy with task, not in meeting, not already socializing)
      if (otherRec.currentActivity !== 'IDLE' && otherRec.currentActivity !== 'AT_TIKI_BAR' && otherRec.currentActivity !== 'AT_LOUNGE') {
        return false;
      }
      if (other.profile.status === 'busy' || other.profile.status === 'reviewing' || other.profile.status === 'in_meeting') {
        return false;
      }
      if (otherRec.activeSessionId) return false;

      // Check peer-to-peer cooldown
      const lastPeerChat = initiatorRecord.peerSocialCooldowns.get(other.profile.id) || 0;
      if (currentTime - lastPeerChat < AutonomousWorkplaceManager.SOCIAL_COOLDOWN_MS) {
        return false;
      }

      // Deep focus guard (vitals focus > 85 declines spontaneous chatter)
      if (other.profile.vitals && other.profile.vitals.focus > 85) {
        return false;
      }

      return true;
    });

    if (candidates.length === 0) return null;

    // Prefer departmental teammates or closest colleagues
    const sameDept = candidates.filter(c => c.profile.department === initiator.profile.department);
    const pool = sameDept.length > 0 ? sameDept : candidates;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  /**
   * Initiates a two-party social interaction handshake.
   * Returns true if accepted and session started; false if declined.
   */
  public requestSocialInteraction(initiatorId: string, targetId: string, currentTime: number = Date.now()): boolean {
    const initiator = this.org.getAgent(initiatorId);
    const target = this.org.getAgent(targetId);
    if (!initiator || !target) return false;

    const initRec = this.getOrCreateRecord(initiatorId, currentTime);
    const targetRec = this.getOrCreateRecord(targetId, currentTime);

    // Guard: already in a conversation
    if (initRec.activeSessionId || targetRec.activeSessionId) return false;

    // Guard: target busy or in meeting
    if (target.profile.status === 'busy' || target.profile.status === 'reviewing' || target.profile.status === 'in_meeting') {
      return false;
    }

    // Guard: peer cooldown
    const cooldown = initRec.peerSocialCooldowns.get(targetId) || 0;
    if (currentTime - cooldown < AutonomousWorkplaceManager.SOCIAL_COOLDOWN_MS) {
      return false;
    }

    // Generate contextual dialogue turns based on personalities and recent work
    const dialogues = this.synthesizeContextualDialogue(initiator, target);
    const sessionId = `social-${initiatorId}-${targetId}-${currentTime}`;

    const session: SocialInteractionSession = {
      id: sessionId,
      initiatorId,
      targetId,
      startedAt: currentTime,
      durationMs: AutonomousWorkplaceManager.DEFAULT_SOCIAL_DURATION_MS,
      dialogues,
      dialogueIndex: 0,
      completed: false
    };

    this.socialSessions.set(sessionId, session);
    initRec.activeSessionId = sessionId;
    targetRec.activeSessionId = sessionId;
    initRec.currentActivity = 'SOCIALIZING';
    targetRec.currentActivity = 'SOCIALIZING';

    // Update agent profiles with target partner so characters face each other
    initiator.setStatus('chilling');
    initiator.setActivity('socializing', `Chatting with ${target.profile.name}`, 'collab_table');
    if (initiator.profile.routine) initiator.profile.routine.targetPartnerId = targetId;

    target.setStatus('chilling');
    target.setActivity('socializing', `Chatting with ${initiator.profile.name}`, 'collab_table');
    if (target.profile.routine) target.profile.routine.targetPartnerId = initiatorId;

    // Emit social started event
    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'agent:social_started',
      timestamp: new Date(currentTime).toISOString(),
      agentId: initiatorId,
      agentName: initiator.profile.name,
      targetAgentId: targetId,
      targetAgentName: target.profile.name,
      message: `💬 ${initiator.profile.name} and ${target.profile.name} started a conversation at the collaboration space.`,
      data: { sessionId, topic: dialogues[0]?.message }
    });

    // Deliver first dialogue turn immediately
    this.deliverDialogueTurn(session, currentTime);
    return true;
  }

  /**
   * Synthesizes context-aware conversation turns using profiles, vitals, drinks, and tasks.
   */
  private synthesizeContextualDialogue(initiator: any, target: any): Array<{ speakerId: string; targetId: string; drink?: 'beer' | 'coffee' | 'cocktail'; message: string }> {
    const initDrink = initiator.profile.personality?.favoriteDrink || 'coffee';
    const targetDrink = target.profile.personality?.favoriteDrink || 'beer';

    // Check recent completed tasks for topical relevance
    const completedTasks = this.taskBoard.getAllTasks().filter(t => t.status === 'completed');
    const recentTask = completedTasks.length > 0 ? completedTasks[completedTasks.length - 1] : null;

    const turns: Array<{ speakerId: string; targetId: string; drink?: 'beer' | 'coffee' | 'cocktail'; message: string }> = [];

    if (recentTask && Math.random() < 0.6) {
      turns.push({
        speakerId: initiator.profile.id,
        targetId: target.profile.id,
        drink: initDrink as any,
        message: `Hey ${target.profile.name}, saw the review on "${recentTask.title}". Excellent work landing that deliverable!`
      });
      turns.push({
        speakerId: target.profile.id,
        targetId: initiator.profile.id,
        drink: targetDrink as any,
        message: `Thanks ${initiator.profile.name}! The test coverage held up cleanly. Ready for the next sprint!`
      });
    } else {
      turns.push({
        speakerId: initiator.profile.id,
        targetId: target.profile.id,
        drink: initDrink as any,
        message: `Hey ${target.profile.name}, taking a quick break from the desks. How is your energy holding up today?`
      });
      turns.push({
        speakerId: target.profile.id,
        targetId: initiator.profile.id,
        drink: targetDrink as any,
        message: `Feeling good! Savoring a cold ${targetDrink} by the ocean. Beach office vibe makes all the difference.`
      });
    }

    return turns;
  }

  /**
   * Delivers a single dialogue speech turn into the office event stream.
   */
  private deliverDialogueTurn(session: SocialInteractionSession, currentTime: number): void {
    if (session.dialogueIndex >= session.dialogues.length) return;

    const turn = session.dialogues[session.dialogueIndex];
    session.dialogueIndex++;

    const speaker = this.org.getAgent(turn.speakerId);
    const target = this.org.getAgent(turn.targetId);

    if (speaker && target) {
      const drinkEmoji = turn.drink === 'beer' ? '🍺' : (turn.drink === 'coffee' ? '☕' : '🍹');
      this.bus.emit('office_event', {
        id: Math.random().toString(36).substring(2, 9),
        type: 'agent:chatter',
        timestamp: new Date(currentTime).toISOString(),
        agentId: speaker.profile.id,
        agentName: speaker.profile.name,
        targetAgentId: target.profile.id,
        targetAgentName: target.profile.name,
        drink: turn.drink,
        message: `${speaker.profile.name} to ${target.profile.name} (${drinkEmoji} ${turn.drink || 'water'}): "${turn.message}"`
      });
    }
  }

  /**
   * Advances and naturally concludes social sessions.
   */
  private evolveSocialSessions(currentTime: number): void {
    for (const [sessionId, session] of this.socialSessions.entries()) {
      const elapsed = currentTime - session.startedAt;

      // Deliver second turn midway through
      if (session.dialogueIndex === 1 && elapsed >= session.durationMs * 0.45) {
        this.deliverDialogueTurn(session, currentTime);
      }

      // Natural termination
      if (elapsed >= session.durationMs) {
        this.concludeSocialSession(sessionId, currentTime);
      }
    }
  }

  /**
   * Concludes a social conversation and updates cooldowns.
   */
  public concludeSocialSession(sessionId: string, currentTime: number = Date.now()): void {
    const session = this.socialSessions.get(sessionId);
    if (!session) return;

    const initRec = this.agentRecords.get(session.initiatorId);
    const targetRec = this.agentRecords.get(session.targetId);

    if (initRec) {
      initRec.activeSessionId = undefined;
      initRec.currentActivity = 'RETURNING_TO_WORK';
      initRec.lastSocialFinishedAt = currentTime;
      initRec.peerSocialCooldowns.set(session.targetId, currentTime);
    }

    if (targetRec) {
      targetRec.activeSessionId = undefined;
      targetRec.currentActivity = 'RETURNING_TO_WORK';
      targetRec.lastSocialFinishedAt = currentTime;
      targetRec.peerSocialCooldowns.set(session.initiatorId, currentTime);
    }

    const initAgent = this.org.getAgent(session.initiatorId);
    const targetAgent = this.org.getAgent(session.targetId);

    if (initAgent && initAgent.profile.routine) {
      initAgent.profile.routine.targetPartnerId = undefined;
      initAgent.setActivity('arriving', 'Returning to workstation after discussion', 'workstation');
    }
    if (targetAgent && targetAgent.profile.routine) {
      targetAgent.profile.routine.targetPartnerId = undefined;
      targetAgent.setActivity('arriving', 'Returning to workstation after discussion', 'workstation');
    }

    this.socialSessions.delete(sessionId);

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'agent:social_ended',
      timestamp: new Date(currentTime).toISOString(),
      agentId: session.initiatorId,
      targetAgentId: session.targetId,
      message: `✨ Conversation concluded between ${initAgent?.profile.name || session.initiatorId} and ${targetAgent?.profile.name || session.targetId}. Returning to responsibilities.`,
      data: { sessionId }
    });
  }

  // ===========================================================================
  // Recreational Activities: Tiki Bar & Lounge (Phase C)
  // ===========================================================================

  /**
   * Claims an available slot at the beachfront Tiki Bar (3 stools, 2 standing).
   * Gracefully falls back to Lounge if Tiki Bar is fully occupied.
   */
  public claimTikiBarSlot(agentId: string, currentTime: number = Date.now()): RecreationSlot | null {
    const record = this.getOrCreateRecord(agentId, currentTime);
    const agent = this.org.getAgent(agentId);
    if (!agent) return null;

    // Look for stool first, then standing slot
    const freeStool = this.tikiSlots.find(s => s.subType === 'stool' && s.occupantId === null);
    const freeSlot = freeStool || this.tikiSlots.find(s => s.occupantId === null);

    if (!freeSlot) {
      // Graceful fallback to Lounge
      return this.claimLoungeSlot(agentId, currentTime);
    }

    freeSlot.occupantId = agentId;
    record.assignedSlotId = freeSlot.id;
    record.currentActivity = 'AT_TIKI_BAR';
    record.stateEnteredAt = currentTime;

    const drink = agent.profile.personality?.favoriteDrink || 'cocktail';
    agent.setStatus('chilling');
    agent.setActivity('eating_lunch', `Enjoying a cold ${drink} at the Tiki Bar`, 'tiki_bar');

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'agent:recreation_joined',
      timestamp: new Date(currentTime).toISOString(),
      agentId,
      agentName: agent.profile.name,
      message: `🌴 ${agent.profile.name} claimed ${freeSlot.id} at the Tiki Bar for a beverage break.`,
      data: { zone: 'tiki_bar', slotId: freeSlot.id, drink }
    });

    return freeSlot;
  }

  /**
   * Releases Tiki Bar slot and initiates return to work.
   */
  public releaseTikiBarSlot(agentId: string, currentTime: number = Date.now()): void {
    const slot = this.tikiSlots.find(s => s.occupantId === agentId);
    if (slot) slot.occupantId = null;

    const record = this.agentRecords.get(agentId);
    if (record) {
      record.assignedSlotId = undefined;
      record.currentActivity = 'RETURNING_TO_WORK';
      record.lastBreakFinishedAt = currentTime;
    }

    const agent = this.org.getAgent(agentId);
    if (agent) {
      agent.setActivity('arriving', 'Returning to workstation from Tiki Bar', 'workstation');
      if (agent.profile.vitals) {
        agent.profile.vitals.energy = Math.min(100, agent.profile.vitals.energy + 20);
        agent.profile.vitals.stress = Math.max(0, agent.profile.vitals.stress - 25);
      }
    }

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'agent:recreation_left',
      timestamp: new Date(currentTime).toISOString(),
      agentId,
      message: `🚶 ${agent?.profile.name || agentId} finished Tiki Bar break and is returning to desk.`,
      data: { zone: 'tiki_bar' }
    });
  }

  /**
   * Claims an available seat at the Lounge or Campfire circle (Capacity: 10).
   */
  public claimLoungeSlot(agentId: string, currentTime: number = Date.now()): RecreationSlot | null {
    const record = this.getOrCreateRecord(agentId, currentTime);
    const agent = this.org.getAgent(agentId);
    if (!agent) return null;

    const freeSlot = this.loungeSlots.find(s => s.occupantId === null);
    if (!freeSlot) return null;

    freeSlot.occupantId = agentId;
    record.assignedSlotId = freeSlot.id;
    record.currentActivity = 'AT_LOUNGE';
    record.stateEnteredAt = currentTime;

    agent.setStatus('chilling');
    agent.setActivity('taking_break', `Relaxing at the ${freeSlot.subType === 'bench' ? 'Picnic Bench' : 'Campfire Lounge'}`, 'campfire');

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'agent:recreation_joined',
      timestamp: new Date(currentTime).toISOString(),
      agentId,
      agentName: agent.profile.name,
      message: `🔥 ${agent.profile.name} claimed ${freeSlot.id} at the ocean lounge.`,
      data: { zone: 'lounge', slotId: freeSlot.id }
    });

    return freeSlot;
  }

  /**
   * Releases Lounge seat and initiates return to work.
   */
  public releaseLoungeSlot(agentId: string, currentTime: number = Date.now()): void {
    const slot = this.loungeSlots.find(s => s.occupantId === agentId);
    if (slot) slot.occupantId = null;

    const record = this.agentRecords.get(agentId);
    if (record) {
      record.assignedSlotId = undefined;
      record.currentActivity = 'RETURNING_TO_WORK';
      record.lastBreakFinishedAt = currentTime;
    }

    const agent = this.org.getAgent(agentId);
    if (agent) {
      agent.setActivity('arriving', 'Returning to workstation from ocean lounge', 'workstation');
      if (agent.profile.vitals) {
        agent.profile.vitals.energy = Math.min(100, agent.profile.vitals.energy + 25);
        agent.profile.vitals.stress = Math.max(0, agent.profile.vitals.stress - 30);
      }
    }

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'agent:recreation_left',
      timestamp: new Date(currentTime).toISOString(),
      agentId,
      message: `🚶 ${agent?.profile.name || agentId} finished lounge break and is returning to desk.`,
      data: { zone: 'lounge' }
    });
  }

  /**
   * Checks expiration of ongoing Tiki Bar and Lounge breaks.
   */
  private evolveRecreationSessions(currentTime: number): void {
    for (const record of this.agentRecords.values()) {
      const elapsed = currentTime - record.stateEnteredAt;

      if (record.currentActivity === 'AT_TIKI_BAR' && elapsed >= AutonomousWorkplaceManager.DEFAULT_BREAK_DURATION_MS) {
        this.releaseTikiBarSlot(record.agentId, currentTime);
      } else if (record.currentActivity === 'AT_LOUNGE' && elapsed >= AutonomousWorkplaceManager.DEFAULT_BREAK_DURATION_MS) {
        this.releaseLoungeSlot(record.agentId, currentTime);
      }
    }
  }

  // ===========================================================================
  // Beach Volleyball Subsystem (Phase C)
  // ===========================================================================

  /**
   * Joins the active or forming beach volleyball match (2 to 6 participants).
   */
  public joinVolleyball(agentId: string, currentTime: number = Date.now()): boolean {
    const record = this.getOrCreateRecord(agentId, currentTime);
    const agent = this.org.getAgent(agentId);
    if (!agent) return false;

    // Create match if none active
    if (!this.activeVolleyballMatch || this.activeVolleyballMatch.state === 'completed') {
      this.activeVolleyballMatch = {
        id: `vball-${currentTime}`,
        state: 'forming',
        teamWest: [],
        teamEast: [],
        startedAt: currentTime,
        ralliesServed: 0,
        targetRallies: 10,
        score: { west: 0, east: 0 }
      };

      this.bus.emit('office_event', {
        id: Math.random().toString(36).substring(2, 9),
        type: 'volleyball:match_started',
        timestamp: new Date(currentTime).toISOString(),
        message: `🏐 A new beach volleyball match is forming on the sand court!`,
        data: { matchId: this.activeVolleyballMatch.id }
      });
    }

    const match = this.activeVolleyballMatch;
    const totalPlayers = match.teamWest.length + match.teamEast.length;
    if (totalPlayers >= 6) return false; // Court full

    // Balance teams: assign to West if West has fewer or equal players
    let assignedTeam: 'West' | 'East';
    let slot: RecreationSlot | undefined;

    if (match.teamWest.length <= match.teamEast.length) {
      slot = this.volleyballSlots.find(s => s.subType === 'court_west' && s.occupantId === null);
      if (!slot) return false;
      match.teamWest.push(agentId);
      assignedTeam = 'West';
    } else {
      slot = this.volleyballSlots.find(s => s.subType === 'court_east' && s.occupantId === null);
      if (!slot) return false;
      match.teamEast.push(agentId);
      assignedTeam = 'East';
    }

    slot.occupantId = agentId;
    record.assignedSlotId = slot.id;
    record.currentActivity = 'PLAYING_VOLLEYBALL';
    record.stateEnteredAt = currentTime;

    agent.setStatus('chilling');
    agent.setActivity('playing_volleyball', `Playing beach volleyball for Team ${assignedTeam}`, 'volleyball');

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'agent:recreation_joined',
      timestamp: new Date(currentTime).toISOString(),
      agentId,
      agentName: agent.profile.name,
      message: `🏐 ${agent.profile.name} joined Team ${assignedTeam} on the volleyball court!`,
      data: { zone: 'volleyball', slotId: slot.id, team: assignedTeam }
    });

    // If at least 2 players have joined, begin active match rally
    if (match.state === 'forming' && (match.teamWest.length >= 1 && match.teamEast.length >= 1)) {
      match.state = 'in_progress';
    }

    return true;
  }

  /**
   * Advances the volleyball rally by 1 step, alternating hits between teams.
   */
  public stepVolleyballRally(currentTime: number = Date.now()): { rally: number; scoringTeam?: 'West' | 'East'; completed: boolean } {
    if (!this.activeVolleyballMatch || this.activeVolleyballMatch.state !== 'in_progress') {
      return { rally: 0, completed: false };
    }

    const match = this.activeVolleyballMatch;
    match.ralliesServed++;

    // Alternating hitting teams: West on odd, East on even
    const hittingSide: 'West' | 'East' = (match.ralliesServed % 2 === 1) ? 'West' : 'East';
    const hittingTeam = hittingSide === 'West' ? match.teamWest : match.teamEast;
    const hitterId = hittingTeam[Math.floor(Math.random() * hittingTeam.length)];
    match.currentHitterId = hitterId;

    const hitter = this.org.getAgent(hitterId);
    const ballPos = hittingSide === 'West'
      ? { x: -26.0, y: 3.2, z: 22.0 }
      : { x: -22.0, y: 3.2, z: 22.0 };

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'volleyball:rally',
      timestamp: new Date(currentTime).toISOString(),
      agentId: hitterId,
      agentName: hitter?.profile.name,
      message: `🏐 [Rally ${match.ralliesServed}/${match.targetRallies}] ${hitter?.profile.name || hittingSide} spiked the ball over the net!`,
      data: { rally: match.ralliesServed, hittingSide, ballPosition: ballPos }
    });

    // Check if rally limit reached for point scoring
    if (match.ralliesServed >= match.targetRallies) {
      const scoringSide: 'West' | 'East' = Math.random() < 0.5 ? 'West' : 'East';
      if (scoringSide === 'West') match.score.west++;
      else match.score.east++;

      match.state = 'point_celebration';

      this.bus.emit('office_event', {
        id: Math.random().toString(36).substring(2, 9),
        type: 'volleyball:point_scored',
        timestamp: new Date(currentTime).toISOString(),
        message: `🎉 Point scored by Team ${scoringSide}! Score: West ${match.score.west} — East ${match.score.east}`,
        data: { scoringSide, score: match.score }
      });

      // Conclude match after point
      this.concludeVolleyballMatch(currentTime);
      return { rally: match.ralliesServed, scoringTeam: scoringSide, completed: true };
    }

    return { rally: match.ralliesServed, completed: false };
  }

  /**
   * Advances active volleyball match state.
   */
  private evolveVolleyballMatch(currentTime: number): void {
    if (!this.activeVolleyballMatch) return;
    if (this.activeVolleyballMatch.state === 'in_progress') {
      this.stepVolleyballRally(currentTime);
    }
  }

  /**
   * Concludes the volleyball match, frees court slots, and returns players to workstations.
   */
  public concludeVolleyballMatch(currentTime: number = Date.now()): void {
    if (!this.activeVolleyballMatch) return;
    const match = this.activeVolleyballMatch;
    match.state = 'completed';

    const allPlayers = [...match.teamWest, ...match.teamEast];
    for (const pid of allPlayers) {
      const slot = this.volleyballSlots.find(s => s.occupantId === pid);
      if (slot) slot.occupantId = null;

      const record = this.agentRecords.get(pid);
      if (record) {
        record.assignedSlotId = undefined;
        record.currentActivity = 'RETURNING_TO_WORK';
        record.lastBreakFinishedAt = currentTime;
      }

      const agent = this.org.getAgent(pid);
      if (agent) {
        agent.setActivity('arriving', 'Match concluded. Returning to workstation', 'workstation');
        if (agent.profile.vitals) {
          agent.profile.vitals.energy = Math.max(20, agent.profile.vitals.energy - 10);
          agent.profile.vitals.stress = Math.max(0, agent.profile.vitals.stress - 30);
        }
      }
    }

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'volleyball:match_ended',
      timestamp: new Date(currentTime).toISOString(),
      message: `🏆 Beach volleyball match concluded! Final Score: West ${match.score.west} — East ${match.score.east}. Players returning to work.`,
      data: { score: match.score, participants: allPlayers }
    });

    this.activeVolleyballMatch = null;
  }

  // ===========================================================================
  // Meeting Behavior Integration (Phase D)
  // ===========================================================================

  /**
   * Called when an agent is invited to a conference room meeting.
   * Interrupts voluntary breaks/socializing cleanly.
   */
  public handleMeetingCalled(agentId: string, meetingId: string, roomId: string, currentTime: number = Date.now()): void {
    const record = this.getOrCreateRecord(agentId, currentTime);
    const agent = this.org.getAgent(agentId);
    if (!agent) return;

    // Release any recreational or social commitments immediately
    this.releaseRecreationAndSocial(agentId, currentTime);

    record.activeMeetingId = meetingId;
    record.currentActivity = 'MEETING';
    record.stateEnteredAt = currentTime;

    agent.setStatus('in_meeting');
    agent.setActivity('collaborating', `Attending meeting in ${roomId}`, 'meeting_room');
    this.emitActivityChanged(agentId, 'MEETING', `Attending meeting ${meetingId}`);
  }

  /**
   * Called when a meeting concludes, returning participants to desks.
   */
  public handleMeetingConcluded(agentId: string, currentTime: number = Date.now()): void {
    const record = this.agentRecords.get(agentId);
    if (record) {
      record.activeMeetingId = undefined;
      record.currentActivity = 'RETURNING_TO_WORK';
      record.stateEnteredAt = currentTime;
    }

    const agent = this.org.getAgent(agentId);
    if (agent) {
      agent.setStatus('idle');
      agent.setActivity('arriving', 'Returning to workstation from meeting', 'workstation');
      this.emitActivityChanged(agentId, 'RETURNING_TO_WORK', 'Returning to workstation from meeting');
    }
  }

  // ===========================================================================
  // Helper Transitions & Invariant Guards
  // ===========================================================================

  /**
   * Interrupts any non-work activity for an urgent task.
   */
  public interruptToWork(agentId: string, reason: string, currentTime: number = Date.now()): void {
    const record = this.getOrCreateRecord(agentId, currentTime);
    const agent = this.org.getAgent(agentId);
    if (!agent) return;

    this.releaseRecreationAndSocial(agentId, currentTime);

    record.currentActivity = 'WORKING';
    record.stateEnteredAt = currentTime;
    record.workStartedAt = currentTime;

    agent.setStatus('busy');
    agent.setActivity('working_at_desk', reason, 'workstation');
    this.emitActivityChanged(agentId, 'WORKING', reason);
  }

  /**
   * Transitions agent to working state at workstation.
   */
  private transitionToWork(agent: any, record: AgentWorkplaceRecord, reason: string, currentTime: number): void {
    this.releaseRecreationAndSocial(agent.profile.id, currentTime);
    record.currentActivity = 'WORKING';
    record.stateEnteredAt = currentTime;
    record.workStartedAt = currentTime;
    agent.setStatus('busy');
    agent.setActivity('working_at_desk', reason, 'workstation');
    this.emitActivityChanged(agent.profile.id, 'WORKING', reason);
  }

  /**
   * Transitions agent to meeting state in assigned meeting room.
   */
  private transitionToMeeting(agent: any, record: AgentWorkplaceRecord, currentTime: number): void {
    this.releaseRecreationAndSocial(agent.profile.id, currentTime);
    record.currentActivity = 'MEETING';
    record.stateEnteredAt = currentTime;
    agent.setStatus('in_meeting');
    agent.setActivity('collaborating', 'Participating in meeting session', 'meeting_room');
    this.emitActivityChanged(agent.profile.id, 'MEETING', 'Attending meeting');
  }

  /**
   * Cleanly releases active recreation slot or social session.
   */
  private releaseRecreationAndSocial(agentId: string, currentTime: number): void {
    const record = this.agentRecords.get(agentId);
    if (!record) return;

    // Release social session
    if (record.activeSessionId) {
      this.concludeSocialSession(record.activeSessionId, currentTime);
    }

    // Release Tiki Bar slot
    const tikiSlot = this.tikiSlots.find(s => s.occupantId === agentId);
    if (tikiSlot) tikiSlot.occupantId = null;

    // Release Lounge slot
    const loungeSlot = this.loungeSlots.find(s => s.occupantId === agentId);
    if (loungeSlot) loungeSlot.occupantId = null;

    // Release Volleyball court slot
    const vSlot = this.volleyballSlots.find(s => s.occupantId === agentId);
    if (vSlot) vSlot.occupantId = null;

    record.assignedSlotId = undefined;
  }

  private getOrCreateRecord(agentId: string, currentTime: number): AgentWorkplaceRecord {
    let record = this.agentRecords.get(agentId);
    if (!record) {
      record = {
        agentId,
        currentActivity: 'IDLE',
        stateEnteredAt: currentTime,
        lastBreakFinishedAt: 0,
        lastSocialFinishedAt: 0,
        workStartedAt: currentTime,
        peerSocialCooldowns: new Map()
      };
      this.agentRecords.set(agentId, record);
    }
    return record;
  }

  private emitActivityChanged(agentId: string, activity: AutonomousWorkplaceLogicalState, reason: string): void {
    const agent = this.org.getAgent(agentId);
    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'agent:activity_changed',
      timestamp: new Date().toISOString(),
      agentId,
      agentName: agent?.profile.name,
      message: `🧭 ${agent?.profile.name || agentId} transitioned to ${activity}: ${reason}`,
      data: { activity, reason }
    });
  }

  /**
   * Returns a complete overview of the autonomous workplace status.
   */
  public getWorkplaceOverview(): AutonomousWorkplaceOverview {
    const stateCounts: Record<AutonomousWorkplaceLogicalState, number> = {
      WORKING: 0,
      IDLE: 0,
      SOCIALIZING: 0,
      WALKING_TO_BREAK: 0,
      AT_LOUNGE: 0,
      AT_TIKI_BAR: 0,
      PLAYING_VOLLEYBALL: 0,
      MEETING: 0,
      RETURNING_TO_WORK: 0
    };

    for (const rec of this.agentRecords.values()) {
      stateCounts[rec.currentActivity] = (stateCounts[rec.currentActivity] || 0) + 1;
    }

    const tikiOccupied = this.tikiSlots.filter(s => s.occupantId !== null).length;
    const loungeOccupied = this.loungeSlots.filter(s => s.occupantId !== null).length;
    const vOccupied = this.volleyballSlots.filter(s => s.occupantId !== null).length;

    return {
      totalAgents: this.agentRecords.size,
      stateCounts,
      activeSocialSessions: this.socialSessions.size,
      activeVolleyballMatch: this.activeVolleyballMatch,
      tikiBarOccupancy: { occupied: tikiOccupied, capacity: this.tikiSlots.length },
      loungeOccupancy: { occupied: loungeOccupied, capacity: this.loungeSlots.length },
      volleyballOccupancy: { occupied: vOccupied, capacity: this.volleyballSlots.length }
    };
  }

  public getAgentRecord(agentId: string): AgentWorkplaceRecord | undefined {
    return this.agentRecords.get(agentId);
  }

  public getTikiSlots(): RecreationSlot[] {
    return this.tikiSlots;
  }

  public getLoungeSlots(): RecreationSlot[] {
    return this.loungeSlots;
  }

  public getVolleyballSlots(): RecreationSlot[] {
    return this.volleyballSlots;
  }

  public getActiveVolleyballMatch(): VolleyballMatch | null {
    return this.activeVolleyballMatch;
  }
}
