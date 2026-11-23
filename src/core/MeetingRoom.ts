import { EventEmitter } from 'events';
import { 
  Meeting, 
  MeetingTranscriptEntry, 
  MeetingRoomDef, 
  MeetingSeat, 
  MeetingDecision, 
  MeetingType, 
  MeetingPriority, 
  MeetingStatus,
  Department,
  TaskPriority
} from './types';
import { OrgChart } from './OrgChart';
import { TaskBoard } from './TaskBoard';
import { MemoryManager } from './MemoryManager';
import { WorkdayScheduler } from './WorkdayScheduler';

export class MeetingRoom {
  private meetings: Map<string, Meeting> = new Map();
  private rooms: Map<string, MeetingRoomDef> = new Map();
  private bus: EventEmitter;
  private org: OrgChart;
  private taskBoard?: TaskBoard;
  private memoryManager?: MemoryManager;
  private scheduler?: WorkdayScheduler;

  constructor(bus: EventEmitter, org: OrgChart, taskBoard?: TaskBoard, memoryManager?: MemoryManager, scheduler?: WorkdayScheduler) {
    this.bus = bus;
    this.org = org;
    this.taskBoard = taskBoard;
    this.memoryManager = memoryManager;
    this.scheduler = scheduler;

    this.initializeRooms();
  }

  public setTaskBoard(taskBoard: TaskBoard): void {
    this.taskBoard = taskBoard;
  }

  public setMemoryManager(memoryManager: MemoryManager): void {
    this.memoryManager = memoryManager;
  }

  public setScheduler(scheduler: WorkdayScheduler): void {
    this.scheduler = scheduler;
  }

  /**
   * Predefined 3D physical meeting rooms in the Beach Office
   */
  private initializeRooms(): void {
    // 1. 🏛️ Executive Boardroom
    const execRoom: MeetingRoomDef = {
      id: 'room-exec',
      name: '🏛️ Executive Boardroom',
      type: 'executive',
      department: 'All Hands',
      center: { x: 18, y: 2.8, z: -12 },
      tableCenter: { x: 18, y: 2.8, z: -12 },
      screenPos: { x: 18, y: 5.0, z: -15.8 },
      capacity: 7,
      colorTheme: '#f59e0b',
      seats: [
        { seatIndex: 0, label: '👑 Boss Chair', x: 18, y: 2.8, z: -14.2, facingAngle: 0, roleType: 'boss' },
        { seatIndex: 1, label: '👔 Manager Ava', x: 18, y: 2.8, z: -9.8, facingAngle: Math.PI, roleType: 'manager' },
        { seatIndex: 2, label: '💻 Alex Chen (CTO/Eng Lead)', x: 16.2, y: 2.8, z: -12.8, facingAngle: Math.PI / 2, roleType: 'lead' },
        { seatIndex: 3, label: '🧪 Dr. Elena Rostova (Research Lead)', x: 19.8, y: 2.8, z: -12.8, facingAngle: -Math.PI / 2, roleType: 'lead' },
        { seatIndex: 4, label: '🛡️ Marcus Vance (QA Lead)', x: 16.2, y: 2.8, z: -11.2, facingAngle: Math.PI / 2, roleType: 'lead' },
        { seatIndex: 5, label: '⚙️ Operations / Mira Patel', x: 19.8, y: 2.8, z: -11.2, facingAngle: -Math.PI / 2, roleType: 'worker' },
        { seatIndex: 6, label: '💻 Devon Vance (Eng Specialist)', x: 18, y: 2.8, z: -10.5, facingAngle: Math.PI, roleType: 'worker' }
      ]
    };

    // 2. 👔 Manager 1-on-1 Room
    const oneOnOneRoom: MeetingRoomDef = {
      id: 'room-1on1',
      name: '👔 Manager 1-on-1 Room',
      type: 'one_on_one',
      department: 'Executive',
      center: { x: -6, y: 2.8, z: -11 },
      tableCenter: { x: -6, y: 2.8, z: -11 },
      screenPos: { x: -6, y: 4.4, z: -12.8 },
      capacity: 2,
      colorTheme: '#38bdf8',
      seats: [
        { seatIndex: 0, label: '👔 Manager Ava', x: -6, y: 2.8, z: -10.2, facingAngle: Math.PI, roleType: 'manager' },
        { seatIndex: 1, label: '👑 Direct Report / Boss', x: -6, y: 2.8, z: -11.8, facingAngle: 0, roleType: 'boss' }
      ]
    };

    // 3. 🛡️ Security War Room
    const securityWarRoom: MeetingRoomDef = {
      id: 'room-security',
      name: '🛡️ Security War Room',
      type: 'war_room',
      department: 'Engineering',
      center: { x: -20, y: 2.8, z: -4 },
      tableCenter: { x: -20, y: 2.8, z: -4 },
      screenPos: { x: -22.8, y: 4.8, z: -4 },
      capacity: 5,
      colorTheme: '#ef4444',
      seats: [
        { seatIndex: 0, label: '👑 Boss Chair', x: -20, y: 2.8, z: -2.4, facingAngle: Math.PI, roleType: 'boss' },
        { seatIndex: 1, label: '👔 Manager Ava', x: -20, y: 2.8, z: -5.6, facingAngle: 0, roleType: 'manager' },
        { seatIndex: 2, label: '🛡️ Security / Alex Chen', x: -21.6, y: 2.8, z: -4, facingAngle: Math.PI / 2, roleType: 'lead' },
        { seatIndex: 3, label: '💻 Devon Vance (Security Patch)', x: -18.4, y: 2.8, z: -4, facingAngle: -Math.PI / 2, roleType: 'worker' },
        { seatIndex: 4, label: '🔍 Chloe Bennett (Security QA)', x: -18.4, y: 2.8, z: -5.2, facingAngle: -Math.PI / 2, roleType: 'worker' }
      ]
    };

    // 4. 💻 Engineering Meeting Room
    const engRoom: MeetingRoomDef = {
      id: 'room-eng',
      name: '💻 Engineering Meeting Room',
      type: 'department',
      department: 'Engineering',
      center: { x: -20, y: 2.8, z: -12 },
      tableCenter: { x: -20, y: 2.8, z: -12 },
      screenPos: { x: -20, y: 5.0, z: -15.8 },
      capacity: 5,
      colorTheme: '#06b6d4',
      seats: [
        { seatIndex: 0, label: '👑 Boss Chair', x: -20, y: 2.8, z: -14.2, facingAngle: 0, roleType: 'boss' },
        { seatIndex: 1, label: '💻 Alex Chen (Lead)', x: -20, y: 2.8, z: -9.8, facingAngle: Math.PI, roleType: 'lead' },
        { seatIndex: 2, label: '⚙️ Devon Vance', x: -21.6, y: 2.8, z: -12.8, facingAngle: Math.PI / 2, roleType: 'worker' },
        { seatIndex: 3, label: '🌐 Mira Patel (Ops)', x: -18.4, y: 2.8, z: -12.8, facingAngle: -Math.PI / 2, roleType: 'worker' },
        { seatIndex: 4, label: '🔍 Marcus Vance (QA Guest)', x: -18.4, y: 2.8, z: -11.2, facingAngle: -Math.PI / 2, roleType: 'guest' }
      ]
    };

    // 5. 🧪 Research & Strategy Lab
    const researchRoom: MeetingRoomDef = {
      id: 'room-research',
      name: '🧪 Research & Strategy Lab',
      type: 'department',
      department: 'Research & Strategy',
      center: { x: 20, y: 2.8, z: -4 },
      tableCenter: { x: 20, y: 2.8, z: -4 },
      screenPos: { x: 22.8, y: 4.8, z: -4 },
      capacity: 5,
      colorTheme: '#a855f7',
      seats: [
        { seatIndex: 0, label: '👑 Boss Chair', x: 20, y: 2.8, z: -2.4, facingAngle: Math.PI, roleType: 'boss' },
        { seatIndex: 1, label: '🧪 Dr. Elena Rostova (Lead)', x: 20, y: 2.8, z: -5.6, facingAngle: 0, roleType: 'lead' },
        { seatIndex: 2, label: '📊 Leo Sterling', x: 18.4, y: 2.8, z: -4, facingAngle: Math.PI / 2, roleType: 'worker' },
        { seatIndex: 3, label: '💡 Zara Bloom', x: 21.6, y: 2.8, z: -4, facingAngle: -Math.PI / 2, roleType: 'worker' },
        { seatIndex: 4, label: '👔 Manager Ava', x: 18.4, y: 2.8, z: -5.2, facingAngle: Math.PI / 2, roleType: 'manager' }
      ]
    };

    // 6. 💎 Premium Review Room (Budget-Controlled)
    const premiumReviewRoom: MeetingRoomDef = {
      id: 'room-premium-review',
      name: '💎 Premium Review Room (Budget-Controlled)',
      type: 'executive',
      department: 'All Hands',
      // Zone E north-east quarter (was (0, -15), on the entrance promenade); mirrors public/legacy/app.js
      center: { x: 9.5, y: 2.8, z: -17 },
      tableCenter: { x: 9.5, y: 2.8, z: -17 },
      screenPos: { x: 12.7, y: 4.8, z: -17 },
      capacity: 4,
      colorTheme: '#8b5cf6',
      isBudgetControlled: true,
      seats: [
        { seatIndex: 0, label: '👑 Boss Chair', x: 9.5, y: 2.8, z: -18.5, facingAngle: 0, roleType: 'boss' },
        { seatIndex: 1, label: '👔 Manager Ava', x: 9.5, y: 2.8, z: -15.5, facingAngle: Math.PI, roleType: 'manager' },
        { seatIndex: 2, label: '🛡️ Lead Marcus (Reviewer)', x: 8.0, y: 2.8, z: -17, facingAngle: Math.PI / 2, roleType: 'lead' },
        { seatIndex: 3, label: '🧪 Chloe Bennett (Specialist)', x: 11.0, y: 2.8, z: -17, facingAngle: -Math.PI / 2, roleType: 'worker' }
      ]
    };

    this.rooms.set(execRoom.id, execRoom);
    this.rooms.set(oneOnOneRoom.id, oneOnOneRoom);
    this.rooms.set(securityWarRoom.id, securityWarRoom);
    this.rooms.set(engRoom.id, engRoom);
    this.rooms.set(researchRoom.id, researchRoom);
    this.rooms.set(premiumReviewRoom.id, premiumReviewRoom);
  }

  public getRooms(): MeetingRoomDef[] {
    return Array.from(this.rooms.values());
  }

  public getRoom(id: string): MeetingRoomDef | undefined {
    return this.rooms.get(id);
  }

  public getMeeting(id: string): Meeting | undefined {
    return this.meetings.get(id);
  }

  public getAllMeetings(): Meeting[] {
    return Array.from(this.meetings.values());
  }

  public getActiveMeetingInRoom(roomId: string): Meeting | undefined {
    const room = this.rooms.get(roomId);
    if (!room || !room.currentMeetingId) return undefined;
    return this.meetings.get(room.currentMeetingId);
  }

  public getMeetingsByRoom(roomId: string): Meeting[] {
    return Array.from(this.meetings.values()).filter(m => m.roomId === roomId);
  }

  public getRecentDecisions(): MeetingDecision[] {
    const allDecisions: MeetingDecision[] = [];
    for (const m of this.meetings.values()) {
      if (m.decisions && m.decisions.length > 0) {
        allDecisions.push(...m.decisions);
      }
    }
    return allDecisions.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  /**
   * Create and schedule a physical meeting in a room
   */
  public async createMeeting(params: {
    title: string;
    agenda: string;
    roomId: string;
    meetingType?: MeetingType;
    priority?: MeetingPriority;
    organizerId?: string;
    participants: string[];
    relatedTaskIds?: string[];
    relatedIncidentIds?: string[];
  }): Promise<Meeting> {
    const room = this.rooms.get(params.roomId);
    if (!room) {
      throw new Error(`Room with ID "${params.roomId}" not found.`);
    }

    const meetingId = `meet-${Date.now().toString().slice(-6)}`;
    const organizer = params.organizerId ? this.org.getAgent(params.organizerId) : this.org.getManager();
    const organizerName = organizer ? organizer.profile.name : 'Executive Ava Stone';

    // Deduplicate participants and ensure organizer is present
    const participantSet = new Set<string>(params.participants);
    if (organizer) participantSet.add(organizer.profile.id);
    const participantIds = Array.from(participantSet);

    const meeting: Meeting = {
      id: meetingId,
      title: params.title,
      agenda: params.agenda,
      roomId: room.id,
      meetingType: params.meetingType || room.type,
      priority: params.priority || (params.meetingType === 'war_room' ? 'critical' : 'normal'),
      organizerId: organizer ? organizer.profile.id : 'mgr-ava',
      organizerName,
      department: room.department,
      participants: participantIds,
      status: 'ASSEMBLING',
      transcript: [],
      decisions: [],
      actionItems: [],
      relatedTaskIds: params.relatedTaskIds || [],
      relatedIncidentIds: params.relatedIncidentIds || [],
      bossPresent: Boolean(room.bossPresent),
      createdAt: new Date().toISOString(),
      startedAt: new Date().toISOString()
    };

    this.meetings.set(meetingId, meeting);
    room.currentMeetingId = meetingId;

    // Allocate seats deterministically to participants
    this.assignSeatsForMeeting(room, meeting);

    // Emit created and invited events
    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'meeting:created',
      timestamp: meeting.createdAt,
      meetingId,
      message: `📅 Meeting scheduled: "${meeting.title}" in ${room.name}`,
      data: { meeting, room }
    });

    // Notify participants and route their routines toward their assigned seats
    for (const agentId of participantIds) {
      const agent = this.org.getAgent(agentId);
      if (agent) {
        agent.setStatus('in_meeting');
        // Update physical destination to meeting room seat
        const seat = room.seats.find(s => s.occupantId === agentId);
        if (seat) {
          agent.setActivity(
            'collaborating',
            `Attending "${meeting.title}" at ${room.name}`,
            'meeting_room'
          );
        }

        this.bus.emit('office_event', {
          id: Math.random().toString(36).substring(2, 9),
          type: 'meeting:invited',
          timestamp: new Date().toISOString(),
          agentId,
          agentName: agent.profile.name,
          meetingId,
          message: `📣 ${agent.profile.name} invited to "${meeting.title}" (${room.name})`,
          data: { seat, meetingId, roomId: room.id }
        });

        this.bus.emit('office_event', {
          id: Math.random().toString(36).substring(2, 9),
          type: 'meeting:participant_heading',
          timestamp: new Date().toISOString(),
          agentId,
          agentName: agent.profile.name,
          meetingId,
          message: `🚶 ${agent.profile.name} heading to seat in ${room.name}`,
          data: { seat }
        });
      }
    }

    return meeting;
  }

  /**
   * Assigns room seats to meeting participants
   */
  private assignSeatsForMeeting(room: MeetingRoomDef, meeting: Meeting): void {
    // Clear previous occupants in this room
    room.seats.forEach(s => { s.occupantId = null; });

    const unassignedAgents = [...meeting.participants];

    // Priority 1: Manager Ava
    if (unassignedAgents.includes('mgr-ava')) {
      const mgrSeat = room.seats.find(s => s.roleType === 'manager') || room.seats[1] || room.seats[0];
      if (mgrSeat) {
        mgrSeat.occupantId = 'mgr-ava';
        unassignedAgents.splice(unassignedAgents.indexOf('mgr-ava'), 1);
      }
    }

    // Priority 2: Team Leads
    const leads = unassignedAgents.filter(id => {
      const a = this.org.getAgent(id);
      return a && a.profile.level === 'TEAM_LEAD';
    });
    for (const leadId of leads) {
      const leadSeat = room.seats.find(s => s.roleType === 'lead' && !s.occupantId);
      if (leadSeat) {
        leadSeat.occupantId = leadId;
        unassignedAgents.splice(unassignedAgents.indexOf(leadId), 1);
      }
    }

    // Priority 3: Workers and Specialists
    for (const workerId of [...unassignedAgents]) {
      const seat = room.seats.find(s => !s.occupantId && s.roleType !== 'boss');
      if (seat) {
        seat.occupantId = workerId;
        unassignedAgents.splice(unassignedAgents.indexOf(workerId), 1);
      }
    }

    // If seats remain full, assign to any available seat
    for (const remainingId of unassignedAgents) {
      const seat = room.seats.find(s => !s.occupantId);
      if (seat) {
        seat.occupantId = remainingId;
      }
    }
  }

  /**
   * Start the active meeting (sets state to IN_PROGRESS and lights the room)
   */
  public async startMeeting(meetingId: string): Promise<Meeting> {
    const meeting = this.meetings.get(meetingId);
    if (!meeting) throw new Error(`Meeting "${meetingId}" not found.`);

    meeting.status = 'IN_PROGRESS';
    meeting.startedAt = new Date().toISOString();

    const room = meeting.roomId ? this.rooms.get(meeting.roomId) : undefined;

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'meeting:started',
      timestamp: meeting.startedAt,
      meetingId,
      message: `🔔 Meeting in session: "${meeting.title}" (${room ? room.name : 'Meeting Room'})`,
      data: { meeting, room }
    });

    return meeting;
  }

  /**
   * Appends speech to the live meeting transcript and broadcasts it
   */
  public addTranscriptEntry(meetingId: string, entry: {
    speakerId: string;
    speakerName: string;
    speakerTitle: string;
    role: any;
    content: string;
    isBoss?: boolean;
  }): MeetingTranscriptEntry {
    const meeting = this.meetings.get(meetingId);
    if (!meeting) throw new Error(`Meeting "${meetingId}" not found.`);

    const transcriptEntry: MeetingTranscriptEntry = {
      speakerId: entry.speakerId,
      speakerName: entry.speakerName,
      speakerTitle: entry.speakerTitle,
      role: entry.role,
      content: entry.content,
      timestamp: new Date().toISOString(),
      isBoss: Boolean(entry.isBoss)
    };

    meeting.transcript.push(transcriptEntry);

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'meeting:speech',
      timestamp: transcriptEntry.timestamp,
      agentId: entry.speakerId,
      agentName: entry.speakerName,
      meetingId,
      message: `${entry.speakerName} (${entry.speakerTitle}): "${entry.content}"`,
      data: { transcriptEntry, meetingId, roomId: meeting.roomId }
    });

    return transcriptEntry;
  }

  /**
   * Records a structured decision in the meeting, creates/unblocks a Task on TaskBoard
   */
  public async createDecision(meetingId: string, decisionData: {
    title: string;
    decision: string;
    ownerDepartment: Department | string;
    ownerAgentId?: string;
    reviewerDepartment?: Department | string;
    validationDepartment?: Department | string;
    priority?: TaskPriority;
    relatedTaskId?: string;
  }): Promise<MeetingDecision> {
    const meeting = this.meetings.get(meetingId);
    if (!meeting) throw new Error(`Meeting "${meetingId}" not found.`);

    const decisionId = `dec-${Date.now().toString().slice(-6)}`;
    const priority = decisionData.priority || 'high';

    const decision: MeetingDecision = {
      id: decisionId,
      meetingId,
      title: decisionData.title,
      decision: decisionData.decision,
      ownerDepartment: decisionData.ownerDepartment,
      ownerAgentId: decisionData.ownerAgentId,
      reviewerDepartment: decisionData.reviewerDepartment,
      validationDepartment: decisionData.validationDepartment,
      priority,
      status: 'approved',
      createdAt: new Date().toISOString()
    };

    // Phase 9 Integration: Create authoritative Task on TaskBoard
    if (this.taskBoard) {
      if (decisionData.relatedTaskId) {
        // Unblock or link existing task
        const existingTask = this.taskBoard.getTask(decisionData.relatedTaskId);
        if (existingTask) {
          if (existingTask.status === 'blocked') {
            this.taskBoard.unblockTask(existingTask.id, 'in_progress');
          }
          decision.createdTaskId = existingTask.id;
        }
      }

      if (!decision.createdTaskId) {
        // Create new actionable task from decision
        const createdTask = this.taskBoard.createTask(
          `[DECISION] ${decisionData.title}`,
          `${decisionData.decision} (Origin: Meeting "${meeting.title}")`,
          decisionData.ownerDepartment as Department,
          priority as TaskPriority,
          'Meeting Room'
        );

        decision.createdTaskId = createdTask.id;
        if (decisionData.ownerAgentId) {
          createdTask.assignedWorkerId = decisionData.ownerAgentId;
          createdTask.delegationPath.push(decisionData.ownerAgentId);
        }
        if (!meeting.relatedTaskIds) meeting.relatedTaskIds = [];
        meeting.relatedTaskIds.push(createdTask.id);
      }
    }

    if (!meeting.decisions) meeting.decisions = [];
    meeting.decisions.push(decision);

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'meeting:decision',
      timestamp: decision.createdAt,
      meetingId,
      message: `⚖️ Meeting Decision Recorded: "${decision.title}" -> ${decision.decision} (Assigned: ${decision.ownerDepartment})`,
      data: { decision, meetingId, roomId: meeting.roomId }
    });

    return decision;
  }

  /**
   * Conclude a meeting, persist to MemoryManager, and release agent seats
   */
  public async concludeMeeting(meetingId: string, summary?: string, actionItems?: string[]): Promise<Meeting> {
    const meeting = this.meetings.get(meetingId);
    if (!meeting) throw new Error(`Meeting "${meetingId}" not found.`);

    meeting.status = 'COMPLETED';
    meeting.concludedAt = new Date().toISOString();
    meeting.summary = summary || `Meeting concluded with ${meeting.transcript.length} speech turns and ${meeting.decisions?.length || 0} approved decisions.`;
    if (actionItems && actionItems.length > 0) {
      meeting.actionItems = actionItems;
    } else if (!meeting.actionItems || meeting.actionItems.length === 0) {
      meeting.actionItems = (meeting.decisions || []).map(d => `[${d.ownerDepartment}] ${d.title}: ${d.decision}`);
    }

    const room = meeting.roomId ? this.rooms.get(meeting.roomId) : undefined;
    if (room && room.currentMeetingId === meetingId) {
      room.currentMeetingId = null;
      // Free seats
      room.seats.forEach(s => { s.occupantId = null; });
    }

    // Release agents back to default workstation status
    for (const agentId of meeting.participants) {
      const agent = this.org.getAgent(agentId);
      if (agent && agent.profile.status === 'in_meeting') {
        agent.setStatus('idle');
        agent.setActivity('working_at_desk', 'Returning to workstation from meeting', 'workstation');
      }
    }

    // Persist meeting outcome to MemoryManager
    if (this.memoryManager) {
      const memoryContent = `[MEETING SUMMARY: ${meeting.title}]
Room: ${room ? room.name : 'Executive Area'} | Priority: ${meeting.priority}
Summary: ${meeting.summary}
Decisions: ${(meeting.decisions || []).map(d => `${d.title} (${d.ownerDepartment}): ${d.decision}`).join('; ')}
Action Items: ${meeting.actionItems.join('; ')}`;

      const tags = ['meeting', 'decision', meeting.roomId || 'general', meeting.meetingType || 'executive'];
      if (meeting.department) tags.push(meeting.department.toLowerCase());

      this.memoryManager.addMemory({
        agentId: meeting.organizerId || 'mgr-ava',
        agentName: 'Ava Stone',
        department: 'Executive',
        type: 'achievement',
        content: memoryContent,
        tags,
        importance: meeting.priority === 'critical' ? 10 : 8
      });
    }

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'meeting:concluded',
      timestamp: meeting.concludedAt,
      meetingId,
      message: `✅ Meeting Adjourned: "${meeting.title}". Decisions & action items committed to company memory.`,
      data: { meeting, room }
    });

    return meeting;
  }

  /**
   * Conducts full automated grounded multi-turn meeting dialogue
   */
  public async conductAutomatedMeeting(meetingId: string): Promise<Meeting> {
    const meeting = this.meetings.get(meetingId);
    if (!meeting) throw new Error(`Meeting "${meetingId}" not found.`);

    await this.startMeeting(meetingId);

    const manager = this.org.getManager();
    const room = meeting.roomId ? this.rooms.get(meeting.roomId) : undefined;

    // 1. Organizer / Manager Opening
    const openingPrompt = `You are opening the physical meeting "${meeting.title}" in the ${room ? room.name : 'Meeting Room'}.
Agenda: ${meeting.agenda}
Priority: ${meeting.priority}
Participants: ${meeting.participants.map(id => this.org.getAgent(id)?.profile.name || id).join(', ')}
${meeting.bossPresent ? 'NOTE: The Boss is physically present in the room.' : ''}
Open the meeting clearly, state the key objective, and call upon the primary team lead for the report.`;

    let openingText = `Team, let's begin. We are assembled for "${meeting.title}". Our agenda is: ${meeting.agenda}. Let's get right into the facts.`;
    if (manager) {
      openingText = await manager.speakInMeeting(openingPrompt);
    }
    this.addTranscriptEntry(meetingId, {
      speakerId: manager ? manager.profile.id : 'mgr-ava',
      speakerName: manager ? manager.profile.name : 'Ava Stone',
      speakerTitle: manager ? manager.profile.title : 'Office Manager',
      role: 'MANAGER',
      content: openingText
    });

    // 2. Department Leads and Specialists report and deliberate
    const nonManagerParticipants = meeting.participants.filter(id => id !== 'mgr-ava');
    for (const agentId of nonManagerParticipants) {
      const agent = this.org.getAgent(agentId);
      if (!agent) continue;

      const activeTasks = this.taskBoard 
        ? this.taskBoard.getAllTasks().filter(t => t.department === agent.profile.department)
        : [];
      const blocker = activeTasks.find(t => t.status === 'blocked');

      const context = `Meeting "${meeting.title}". Agenda: ${meeting.agenda}.
Your Department: ${agent.profile.department}.
Active Tasks: ${activeTasks.map(t => `${t.title} [${t.status}]`).join(', ')}.
${blocker ? `Current Blocker: ${blocker.title} (${blocker.blockReason})` : 'Status: No critical blockers.'}
Provide your grounded perspective, root cause analysis, or technical action plan in 2 crisp sentences.`;

      const speech = await agent.speakInMeeting(context);
      this.addTranscriptEntry(meetingId, {
        speakerId: agent.profile.id,
        speakerName: agent.profile.name,
        speakerTitle: agent.profile.title,
        role: agent.profile.level,
        content: speech
      });
    }

    // 3. Boss Acknowledgment if Boss is present
    if (meeting.bossPresent) {
      this.addTranscriptEntry(meetingId, {
        speakerId: 'boss-user',
        speakerName: 'Boss (Executive)',
        speakerTitle: 'Executive Chairman',
        role: 'BOSS',
        content: 'I agree with the technical assessment. Make sure we patch this with zero downtime and have QA run full regression tests.',
        isBoss: true
      });
    }

    // 4. Formulate structured decision based on meeting agenda
    let decisionTitle = `Resolution for ${meeting.title}`;
    let decisionContent = `Execute immediate resolution for ${meeting.agenda} with cross-department validation.`;
    let ownerDept = meeting.department === 'All Hands' ? 'Engineering' : (meeting.department || 'Engineering');

    if (meeting.meetingType === 'war_room') {
      decisionTitle = `Emergency Patch & Remediation`;
      decisionContent = `Patch vulnerability immediately in Engineering, deploy staging hotfix, and have QA run automated penetration suites before production release.`;
      ownerDept = 'Engineering';
    } else if (meeting.meetingType === 'department') {
      decisionTitle = `${ownerDept} Sprint Alignment`;
      decisionContent = `Prioritize high-impact deliverables and address cross-team PR review requests within 2 hours.`;
    }

    await this.createDecision(meetingId, {
      title: decisionTitle,
      decision: decisionContent,
      ownerDepartment: ownerDept as Department,
      reviewerDepartment: 'Quality & Testing',
      validationDepartment: 'Quality & Testing',
      priority: meeting.priority === 'critical' ? 'urgent' : 'high'
    });

    // 5. Manager Wrap-Up & Adjournment
    const closingText = manager
      ? await manager.speakInMeeting(`Summarize the conclusion for "${meeting.title}", confirm the approved decision "${decisionTitle}", and adjourn the meeting.`)
      : `Decisions recorded and tasks assigned. Let's execute immediately. Meeting adjourned.`;

    this.addTranscriptEntry(meetingId, {
      speakerId: manager ? manager.profile.id : 'mgr-ava',
      speakerName: manager ? manager.profile.name : 'Ava Stone',
      speakerTitle: manager ? manager.profile.title : 'Office Manager',
      role: 'MANAGER',
      content: closingText
    });

    await this.concludeMeeting(meetingId);

    return meeting;
  }

  /**
   * Convenience: Security War Room Trigger
   */
  public async callWarRoom(
    title: string = 'Critical Security Vulnerability Remediation',
    incidentDescription: string = 'Unauthorized API authentication token replay vulnerability detected.',
    severity: 'critical' | 'high' = 'critical'
  ): Promise<Meeting> {
    const meeting = await this.createMeeting({
      title: `🛡️ WAR ROOM: ${title}`,
      agenda: incidentDescription,
      roomId: 'room-security',
      meetingType: 'war_room',
      priority: 'critical',
      participants: ['mgr-ava', 'lead-alex', 'dev-devon', 'lead-marcus', 'qa-chloe']
    });

    // Run dialogue
    await this.conductAutomatedMeeting(meeting.id);
    return meeting;
  }

  /**
   * Convenience: Department Meeting Trigger
   */
  public async scheduleDepartmentMeeting(department: Department, agenda: string): Promise<Meeting> {
    const roomId = department === 'Research & Strategy' ? 'room-research' : 'room-eng';
    const participants = this.org.getDepartmentWorkers(department).map(a => a.profile.id);
    const lead = this.org.getDepartmentLead(department);
    if (lead) participants.unshift(lead.profile.id);
    participants.unshift('mgr-ava');

    const meeting = await this.createMeeting({
      title: `${department} Architecture & Sprint Sync`,
      agenda,
      roomId,
      meetingType: 'department',
      priority: 'normal',
      participants
    });

    await this.conductAutomatedMeeting(meeting.id);
    return meeting;
  }

  /**
   * Convenience: Executive Board Meeting
   */
  public async scheduleExecutiveBoardMeeting(agenda: string = 'Company Strategy, Quarterly Velocity & Resource Allocation'): Promise<Meeting> {
    const leads = this.org.getTeamLeads().map(l => l.profile.id);
    const meeting = await this.createMeeting({
      title: '🏛️ Executive Board Strategic Alignment',
      agenda,
      roomId: 'room-exec',
      meetingType: 'executive',
      priority: 'urgent',
      participants: ['mgr-ava', ...leads]
    });

    await this.conductAutomatedMeeting(meeting.id);
    return meeting;
  }

  /**
   * Convenience: Manager 1-on-1 Meeting
   */
  public async scheduleOneOnOne(agentId: string, agenda: string = 'Career Growth, Vitals Check & Sprint Feedback'): Promise<Meeting> {
    const agent = this.org.getAgent(agentId);
    const agentName = agent ? agent.profile.name : agentId;

    const meeting = await this.createMeeting({
      title: `👔 1-on-1: Ava Stone & ${agentName}`,
      agenda,
      roomId: 'room-1on1',
      meetingType: 'one_on_one',
      priority: 'normal',
      participants: ['mgr-ava', agentId]
    });

    await this.conductAutomatedMeeting(meeting.id);
    return meeting;
  }

  /**
   * Boss interaction in a physical meeting room
   */
  public setBossPresent(roomId: string, isPresent: boolean): void {
    const room = this.rooms.get(roomId);
    if (!room) return;

    room.bossPresent = isPresent;
    if (room.currentMeetingId) {
      const meeting = this.meetings.get(room.currentMeetingId);
      if (meeting) {
        meeting.bossPresent = isPresent;
      }
    }

    if (isPresent) {
      this.bus.emit('office_event', {
        id: Math.random().toString(36).substring(2, 9),
        type: 'agent:status_changed',
        timestamp: new Date().toISOString(),
        message: `👑 Boss entered ${room.name}! Meeting participants acknowledging leadership presence.`
      });
    }
  }

  public async bossSpeak(meetingId: string, content: string): Promise<MeetingTranscriptEntry> {
    const meeting = this.meetings.get(meetingId);
    if (!meeting) throw new Error(`Meeting "${meetingId}" not found.`);

    const entry = this.addTranscriptEntry(meetingId, {
      speakerId: 'boss-user',
      speakerName: 'Boss',
      speakerTitle: 'Executive Chairman',
      role: 'BOSS',
      content,
      isBoss: true
    });

    // Manager acknowledges Boss directive
    const manager = this.org.getManager();
    if (manager) {
      const ack = await manager.speakInMeeting(`The Boss just instructed: "${content}". Acknowledge the direction clearly and confirm team execution.`);
      this.addTranscriptEntry(meetingId, {
        speakerId: manager.profile.id,
        speakerName: manager.profile.name,
        speakerTitle: manager.profile.title,
        role: 'MANAGER',
        content: ack
      });
    }

    return entry;
  }

  public async bossMakeDecision(meetingId: string, decisionData: {
    title: string;
    decision: string;
    ownerDepartment: Department | string;
    ownerAgentId?: string;
    priority?: TaskPriority;
  }): Promise<MeetingDecision> {
    return await this.createDecision(meetingId, decisionData);
  }

  /**
   * Preserves existing Standup implementation for backward compatibility
   */
  public async conductStandup(agenda: string = 'Daily Office Alignment & Blockers'): Promise<Meeting> {
    const meetingId = `meet-${Date.now().toString().slice(-6)}`;
    const manager = this.org.getManager();
    const leads = this.org.getTeamLeads();

    const meeting: Meeting = {
      id: meetingId,
      title: 'Company-Wide Morning Standup',
      agenda,
      roomId: 'room-exec',
      department: 'All Hands',
      participants: [
        ...(manager ? [manager.profile.id] : []),
        ...leads.map(l => l.profile.id)
      ],
      status: 'in_progress',
      transcript: [],
      decisions: [],
      actionItems: [],
      startedAt: new Date().toISOString()
    };

    this.meetings.set(meetingId, meeting);
    const execRoom = this.rooms.get('room-exec');
    if (execRoom) {
      execRoom.currentMeetingId = meetingId;
      this.assignSeatsForMeeting(execRoom, meeting);
    }

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'meeting:started',
      timestamp: meeting.startedAt,
      meetingId,
      message: `🔔 Office Standup commenced: "${meeting.title}"`
    });

    // 1. Manager opens the meeting
    if (manager) {
      const opening = await manager.speakInMeeting(`Agenda: ${agenda}. Open the standup meeting, set the tone, and ask each department lead for their update.`);
      const entry: MeetingTranscriptEntry = {
        speakerId: manager.profile.id,
        speakerName: manager.profile.name,
        speakerTitle: manager.profile.title,
        role: manager.profile.level,
        content: opening,
        timestamp: new Date().toISOString()
      };
      meeting.transcript.push(entry);
      this.bus.emit('office_event', {
        id: Math.random().toString(36).substring(2, 9),
        type: 'meeting:speech',
        timestamp: entry.timestamp,
        agentId: manager.profile.id,
        agentName: manager.profile.name,
        meetingId,
        message: `${manager.profile.name} (Manager): "${opening}"`
      });
    }

    // 2. Each Team Lead speaks
    const updates: Array<{ department: string; update: string }> = [];
    for (const lead of leads) {
      const workers = this.org.getWorkersForLead(lead.profile.id);
      const update = await lead.speakInMeeting(`Report your department's status, ongoing tasks, and team readiness. Your workers: ${workers.map(w => w.profile.name).join(', ')}.`);
      const entry: MeetingTranscriptEntry = {
        speakerId: lead.profile.id,
        speakerName: lead.profile.name,
        speakerTitle: lead.profile.title,
        role: lead.profile.level,
        content: update,
        timestamp: new Date().toISOString()
      };
      meeting.transcript.push(entry);
      updates.push({ department: lead.profile.department, update });

      this.bus.emit('office_event', {
        id: Math.random().toString(36).substring(2, 9),
        type: 'meeting:speech',
        timestamp: entry.timestamp,
        agentId: lead.profile.id,
        agentName: lead.profile.name,
        meetingId,
        message: `${lead.profile.name} (${lead.profile.department} Lead): "${update}"`
      });
    }

    // 3. Manager wraps up
    if (manager) {
      const closing = await manager.conductStandupSpeech(agenda, updates);
      const entry: MeetingTranscriptEntry = {
        speakerId: manager.profile.id,
        speakerName: manager.profile.name,
        speakerTitle: manager.profile.title,
        role: manager.profile.level,
        content: closing,
        timestamp: new Date().toISOString()
      };
      meeting.transcript.push(entry);
      this.bus.emit('office_event', {
        id: Math.random().toString(36).substring(2, 9),
        type: 'meeting:speech',
        timestamp: entry.timestamp,
        agentId: manager.profile.id,
        agentName: manager.profile.name,
        meetingId,
        message: `${manager.profile.name} (Manager): "${closing}"`
      });
    }

    meeting.status = 'concluded';
    meeting.concludedAt = new Date().toISOString();
    meeting.summary = `Standup concluded with updates from ${leads.length} departments. All systems operational.`;
    meeting.actionItems = [
      'Maintain sprint velocity across all assigned tasks',
      'Address cross-department pull request reviews within 2 hours',
      'Ensure worker agent telemetry stays green'
    ];

    if (execRoom && execRoom.currentMeetingId === meetingId) {
      execRoom.currentMeetingId = null;
      execRoom.seats.forEach(s => { s.occupantId = null; });
    }

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'meeting:concluded',
      timestamp: meeting.concludedAt,
      meetingId,
      message: `✅ Office Standup adjourned. Action items logged.`
    });

    return meeting;
  }
}
