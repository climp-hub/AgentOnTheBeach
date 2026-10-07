import { EventEmitter } from 'events';
import { OrgChart } from './OrgChart';
import { MemoryManager } from './MemoryManager';
import { ChatMessage, CollaborationRequest, CollaborationDialogueTurn, RoutineDestination } from './types';

export class ChatManager {
  private bus: EventEmitter;
  private org: OrgChart;
  private memoryManager: MemoryManager;

  private canonicalChannels: string[] = [
    '#general',
    '#engineering',
    '#security',
    '#qa',
    '#research',
    '#management',
    '#watercooler-tiki'
  ];

  // Map containing message histories for channels and DMs
  private messageHistory: Map<string, ChatMessage[]> = new Map();

  // Active and historical collaborations
  private activeCollaborations: Map<string, CollaborationRequest> = new Map();
  private collaborationHistory: CollaborationRequest[] = [];

  constructor(bus: EventEmitter, org: OrgChart, memoryManager: MemoryManager) {
    this.bus = bus;
    this.org = org;
    this.memoryManager = memoryManager;

    // Initialize all canonical channels + legacy aliases
    for (const ch of this.canonicalChannels) {
      this.messageHistory.set(ch, []);
    }
    this.messageHistory.set('#all-beach-office', []);
    this.messageHistory.set('#research-lab', []);

    this.seedChannelMessages();
  }

  private seedChannelMessages(): void {
    const now = Date.now();

    const generalSeeds: ChatMessage[] = [
      {
        id: 'msg-seed-gen-1',
        channel: '#general',
        authorId: 'mgr-ava',
        authorName: 'Ava Stone',
        authorAvatar: '👔',
        authorDepartment: 'Executive',
        authorRole: 'MANAGER',
        content: 'Good morning everyone! Welcome to another productive day at Beach HQ. Let us maintain high sprint velocity while enjoying the ocean breeze.',
        timestamp: new Date(now - 3600000 * 3.5).toISOString()
      },
      {
        id: 'msg-seed-gen-2',
        channel: '#general',
        authorId: 'lead-alex',
        authorName: 'Alex Chen',
        authorAvatar: '💻',
        authorDepartment: 'Engineering',
        authorRole: 'TEAM_LEAD',
        content: 'Engineering is aligned. Sub-millisecond latency benchmarks are locked in and test suites are passing across all services.',
        timestamp: new Date(now - 3600000 * 3.0).toISOString()
      },
      {
        id: 'msg-seed-gen-3',
        channel: '#general',
        authorId: 'lead-marcus',
        authorName: 'Marcus Brody',
        authorAvatar: '🛡️',
        authorDepartment: 'Quality & Testing',
        authorRole: 'TEAM_LEAD',
        content: 'QA verification and security pentest sweeps are scheduled for midday. Zero regressions tolerated before release.',
        timestamp: new Date(now - 3600000 * 2.5).toISOString()
      }
    ];

    this.messageHistory.set('#general', [...generalSeeds]);
    // Mirror into legacy alias
    this.messageHistory.set('#all-beach-office', [...generalSeeds]);

    this.messageHistory.set('#engineering', [
      {
        id: 'msg-seed-eng-1',
        channel: '#engineering',
        authorId: 'lead-alex',
        authorName: 'Alex Chen',
        authorAvatar: '💻',
        authorDepartment: 'Engineering',
        authorRole: 'TEAM_LEAD',
        content: 'Heads up: PR #42 for Redis distributed locks is ready for final review. Devon, nice work on the token lease renewal logic.',
        timestamp: new Date(now - 3600000 * 2.8).toISOString()
      },
      {
        id: 'msg-seed-eng-2',
        channel: '#engineering',
        authorId: 'dev-devon',
        authorName: 'Devon Vance',
        authorAvatar: '⚡',
        authorDepartment: 'Engineering',
        authorRole: 'WORKER',
        content: 'Thanks Alex! Verified with 1,000 concurrent lock acquisitions. Zero deadlocks detected under high load.',
        timestamp: new Date(now - 3600000 * 2.2).toISOString()
      },
      {
        id: 'msg-seed-eng-3',
        channel: '#engineering',
        authorId: 'ops-mira',
        authorName: 'Mira Lin',
        authorAvatar: '🐳',
        authorDepartment: 'Engineering',
        authorRole: 'WORKER',
        content: 'Docker container images deployed smoothly to island edge nodes. Memory footprint dropped 18% with Alpine base layers.',
        timestamp: new Date(now - 3600000 * 1.6).toISOString()
      }
    ]);

    this.messageHistory.set('#security', [
      {
        id: 'msg-seed-sec-1',
        channel: '#security',
        authorId: 'qa-chloe',
        authorName: 'Chloe Bennett',
        authorAvatar: '🧪',
        authorDepartment: 'Quality & Testing',
        authorRole: 'WORKER',
        content: 'Completed automated API fuzzing on the authorization middleware. Found a potential token expiration race condition under high concurrency.',
        timestamp: new Date(now - 3600000 * 2.6).toISOString()
      },
      {
        id: 'msg-seed-sec-2',
        channel: '#security',
        authorId: 'lead-marcus',
        authorName: 'Marcus Brody',
        authorAvatar: '🛡️',
        authorDepartment: 'Quality & Testing',
        authorRole: 'TEAM_LEAD',
        content: 'Critical find, Chloe. Let us coordinate directly with Alex Chen and Devon Vance to patch the token validation boundary.',
        timestamp: new Date(now - 3600000 * 2.1).toISOString()
      },
      {
        id: 'msg-seed-sec-3',
        channel: '#security',
        authorId: 'lead-alex',
        authorName: 'Alex Chen',
        authorAvatar: '💻',
        authorDepartment: 'Engineering',
        authorRole: 'TEAM_LEAD',
        content: 'Engineering is on it. Adding atomic nonce checking to prevent any replay attacks.',
        timestamp: new Date(now - 3600000 * 1.5).toISOString()
      }
    ]);

    this.messageHistory.set('#qa', [
      {
        id: 'msg-seed-qa-1',
        channel: '#qa',
        authorId: 'lead-marcus',
        authorName: 'Marcus Brody',
        authorAvatar: '🛡️',
        authorDepartment: 'Quality & Testing',
        authorRole: 'TEAM_LEAD',
        content: 'Automated test suite health check: 100% test pass rate across 28 unit and integration test suites. Boundary coverage is solid.',
        timestamp: new Date(now - 3600000 * 2.4).toISOString()
      },
      {
        id: 'msg-seed-qa-2',
        channel: '#qa',
        authorId: 'qa-chloe',
        authorName: 'Chloe Bennett',
        authorAvatar: '🧪',
        authorDepartment: 'Quality & Testing',
        authorRole: 'WORKER',
        content: 'Added regression tests for simulation clock fast-forwarding at 60x speed. No state desynchronization observed.',
        timestamp: new Date(now - 3600000 * 1.7).toISOString()
      }
    ]);

    const researchSeeds: ChatMessage[] = [
      {
        id: 'msg-seed-res-1',
        channel: '#research',
        authorId: 'lead-elena',
        authorName: 'Dr. Elena Rostova',
        authorAvatar: '🔬',
        authorDepartment: 'Research & Strategy',
        authorRole: 'TEAM_LEAD',
        content: 'Benchmarking the new OpenCode multi-modal checkpoints against our knowledge retrieval corpus. Semantic precision scores look very promising.',
        timestamp: new Date(now - 3600000 * 2.7).toISOString()
      },
      {
        id: 'msg-seed-res-2',
        channel: '#research',
        authorId: 'res-zara',
        authorName: 'Zara Bloom',
        authorAvatar: '🧠',
        authorDepartment: 'Research & Strategy',
        authorRole: 'WORKER',
        content: 'Drafted the synthetic evaluation dataset under the beach pergola. Vector similarity matches our empirical testing criteria.',
        timestamp: new Date(now - 3600000 * 1.9).toISOString()
      },
      {
        id: 'msg-seed-res-3',
        channel: '#research',
        authorId: 'res-leo',
        authorName: 'Leo Zhang',
        authorAvatar: '📊',
        authorDepartment: 'Research & Strategy',
        authorRole: 'WORKER',
        content: 'Market intelligence report on autonomous developer agents is compiled. The ocean view definitely improved my regression analysis velocity.',
        timestamp: new Date(now - 3600000 * 1.3).toISOString()
      }
    ];

    this.messageHistory.set('#research', [...researchSeeds]);
    this.messageHistory.set('#research-lab', [...researchSeeds]);

    this.messageHistory.set('#management', [
      {
        id: 'msg-seed-mgmt-1',
        channel: '#management',
        authorId: 'mgr-ava',
        authorName: 'Ava Stone',
        authorAvatar: '👔',
        authorDepartment: 'Executive',
        authorRole: 'MANAGER',
        content: 'Executive Sync: Q3 roadmap milestones are tracking ahead of schedule. Engineering, QA, and Research are executing with exceptional precision.',
        timestamp: new Date(now - 3600000 * 3.1).toISOString()
      },
      {
        id: 'msg-seed-mgmt-2',
        channel: '#management',
        authorId: 'lead-alex',
        authorName: 'Alex Chen',
        authorAvatar: '💻',
        authorDepartment: 'Engineering',
        authorRole: 'TEAM_LEAD',
        content: 'Engineering bandwidth is healthy. We have capacity to onboard additional deliverables without risking sprint velocity.',
        timestamp: new Date(now - 3600000 * 2.3).toISOString()
      },
      {
        id: 'msg-seed-mgmt-3',
        channel: '#management',
        authorId: 'lead-elena',
        authorName: 'Dr. Elena Rostova',
        authorAvatar: '🔬',
        authorDepartment: 'Research & Strategy',
        authorRole: 'TEAM_LEAD',
        content: 'Research team is prepared to support architectural exploration for new autonomous agent capabilities.',
        timestamp: new Date(now - 3600000 * 1.8).toISOString()
      }
    ]);

    this.messageHistory.set('#watercooler-tiki', [
      {
        id: 'msg-seed-wc-1',
        channel: '#watercooler-tiki',
        authorId: 'qa-chloe',
        authorName: 'Chloe Bennett',
        authorAvatar: '🧪',
        authorDepartment: 'Quality & Testing',
        authorRole: 'WORKER',
        content: 'Who wants to start a quick volleyball doubles game before the afternoon review session? 🏐',
        timestamp: new Date(now - 3600000 * 1.5).toISOString()
      },
      {
        id: 'msg-seed-wc-2',
        channel: '#watercooler-tiki',
        authorId: 'res-leo',
        authorName: 'Leo Zhang',
        authorAvatar: '📊',
        authorDepartment: 'Research & Strategy',
        authorRole: 'WORKER',
        content: 'I am down! Just finishing this iced coconut latte at the bar.',
        timestamp: new Date(now - 3600000 * 1.1).toISOString()
      },
      {
        id: 'msg-seed-wc-3',
        channel: '#watercooler-tiki',
        authorId: 'lead-marcus',
        authorName: 'Marcus Brody',
        authorAvatar: '🛡️',
        authorDepartment: 'Quality & Testing',
        authorRole: 'TEAM_LEAD',
        content: 'I will referee the volleyball net! Strict adherence to out-of-bounds rules guaranteed. 😄',
        timestamp: new Date(now - 3600000 * 0.9).toISOString()
      }
    ]);
  }

  public getChannels(): Array<{ id: string; name: string; messageCount: number; topic: string; department?: string }> {
    const topics: Record<string, string> = {
      '#general': 'Company-wide announcements & executive memos',
      '#all-beach-office': 'All-hands office broadcast channel',
      '#engineering': 'Technical architecture, code reviews, PR notifications, low-latency benchmarks',
      '#security': 'Security audits, vulnerability pentesting, zero-trust token verification',
      '#qa': 'Quality assurance, test automation suites, boundary verification, regression alerts',
      '#research': 'AI benchmark studies, model fine-tuning, knowledge retrieval',
      '#research-lab': 'Research laboratory & prototype testbed',
      '#management': 'Executive roadmap alignment, deadlines, cross-team resource routing',
      '#watercooler-tiki': 'Beach vibes, Tiki bar drink toasts, volleyball banter'
    };

    const channelOrder = [
      '#general',
      '#engineering',
      '#security',
      '#qa',
      '#research',
      '#management',
      '#watercooler-tiki'
    ];

    return channelOrder.map(ch => ({
      id: ch,
      name: ch,
      messageCount: this.messageHistory.get(ch)?.length || 0,
      topic: topics[ch] || 'Department communication'
    }));
  }

  public getMessages(channelOrDm: string, limit = 50): ChatMessage[] {
    const canonicalKey = this.resolveChannelKey(channelOrDm);
    const list = this.messageHistory.get(canonicalKey) || [];
    return list.slice(-limit);
  }

  private resolveChannelKey(key: string): string {
    if (key === '#all-beach-office') return '#general';
    if (key === '#research-lab') return '#research';
    return key;
  }

  public static getDmKey(agentA: string, agentB: string): string {
    const sorted = [agentA, agentB].sort();
    return `dm:${sorted[0]}:${sorted[1]}`;
  }

  public async postMessage(
    channelOrDm: string,
    message: {
      authorId: string;
      authorName: string;
      authorAvatar: string;
      authorDepartment?: string;
      authorRole?: any;
      recipientId?: string;
      recipientName?: string;
      content: string;
      collaborationId?: string;
    }
  ): Promise<ChatMessage> {
    const channel = this.resolveChannelKey(channelOrDm);

    if (!this.messageHistory.has(channel)) {
      this.messageHistory.set(channel, []);
    }

    const newMsg: ChatMessage = {
      id: `chat-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      channel,
      authorId: message.authorId,
      authorName: message.authorName,
      authorAvatar: message.authorAvatar,
      authorDepartment: message.authorDepartment,
      authorRole: message.authorRole,
      recipientId: message.recipientId,
      recipientName: message.recipientName,
      content: message.content,
      timestamp: new Date().toISOString(),
      collaborationId: message.collaborationId
    };

    const history = this.messageHistory.get(channel)!;
    history.push(newMsg);
    if (history.length > 250) history.shift();

    // If channel is #general, also mirror to #all-beach-office for legacy clients
    if (channel === '#general') {
      const legacyHistory = this.messageHistory.get('#all-beach-office');
      if (legacyHistory) {
        legacyHistory.push({ ...newMsg, channel: '#all-beach-office' });
        if (legacyHistory.length > 250) legacyHistory.shift();
      }
    } else if (channel === '#research') {
      const legacyHistory = this.messageHistory.get('#research-lab');
      if (legacyHistory) {
        legacyHistory.push({ ...newMsg, channel: '#research-lab' });
        if (legacyHistory.length > 250) legacyHistory.shift();
      }
    }

    // Broadcast over WebSocket via office_event
    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'chat:message',
      timestamp: newMsg.timestamp,
      agentId: newMsg.authorId,
      agentName: newMsg.authorName,
      message: `[${channel}] ${newMsg.authorName}: ${newMsg.content}`,
      data: newMsg
    });

    // Check if the author is a user/boss: trigger autonomous agent reply
    if (message.authorId === 'boss-user' || message.authorId === 'user') {
      setTimeout(() => {
        if (channel.startsWith('dm:')) {
          this.triggerDmReply(channel, message.recipientId || '', newMsg.content);
        } else {
          this.triggerAgentReply(channel, newMsg.content);
        }
      }, 1000);
    }

    return newMsg;
  }

  /**
   * Send a direct message between two agents or user and agent
   */
  public async postDirectMessage(
    senderId: string,
    recipientId: string,
    content: string,
    senderName?: string,
    senderAvatar?: string
  ): Promise<ChatMessage> {
    const dmKey = ChatManager.getDmKey(senderId, recipientId);
    const senderAgent = this.org.getAgent(senderId);
    const recipientAgent = this.org.getAgent(recipientId);

    const authorName = senderName || (senderAgent ? senderAgent.profile.name : 'Boss User');
    const authorAvatar = senderAvatar || (senderAgent ? senderAgent.profile.avatar : '👑');
    const recipientName = recipientAgent ? recipientAgent.profile.name : recipientId;

    return await this.postMessage(dmKey, {
      authorId: senderId,
      authorName,
      authorAvatar,
      authorDepartment: senderAgent?.profile.department || 'Executive',
      authorRole: senderAgent?.profile.level || 'MANAGER',
      recipientId,
      recipientName,
      content
    });
  }

  /**
   * Autonomous agent reply in direct message
   */
  private async triggerDmReply(dmChannel: string, recipientId: string, userText: string): Promise<void> {
    const agent = this.org.getAgent(recipientId);
    if (!agent) return;

    let reply = '';
    try {
      const prompt = `You are ${agent.profile.name} (${agent.profile.title}) in the ${agent.profile.department} department at this beachfront AI office.\nThe Boss just sent you a direct message:\n"${userText}"\nRespond directly and constructively in 1 to 2 sentences matching your persona, skills, and current beach environment.`;
      reply = await agent.think(prompt);
      reply = reply.replace(/^["']|["']$/g, '').trim();
    } catch {
      reply = `Understood! Reviewing this immediately. Looking sharp on our beach deliverables!`;
    }

    await this.postMessage(dmChannel, {
      authorId: agent.profile.id,
      authorName: agent.profile.name,
      authorAvatar: agent.profile.avatar,
      authorDepartment: agent.profile.department,
      authorRole: agent.profile.level,
      recipientId: 'boss-user',
      recipientName: 'Boss Ava / User',
      content: reply
    });
  }

  /**
   * Autonomous agent reply in the relevant channel
   */
  private async triggerAgentReply(channel: string, promptText: string): Promise<void> {
    let replyingAgentId = 'mgr-ava';
    if (channel === '#engineering') {
      const candidates = ['lead-alex', 'dev-devon', 'ops-mira'];
      replyingAgentId = candidates[Math.floor(Math.random() * candidates.length)];
    } else if (channel === '#security') {
      replyingAgentId = Math.random() > 0.5 ? 'qa-chloe' : 'lead-marcus';
    } else if (channel === '#qa') {
      replyingAgentId = Math.random() > 0.5 ? 'lead-marcus' : 'qa-chloe';
    } else if (channel === '#research' || channel === '#research-lab') {
      const candidates = ['lead-elena', 'res-zara', 'res-leo'];
      replyingAgentId = candidates[Math.floor(Math.random() * candidates.length)];
    } else if (channel === '#management') {
      replyingAgentId = 'mgr-ava';
    } else if (channel === '#watercooler-tiki') {
      const candidates = ['dev-devon', 'ops-mira', 'res-leo', 'qa-chloe', 'lead-marcus'];
      replyingAgentId = candidates[Math.floor(Math.random() * candidates.length)];
    } else {
      replyingAgentId = 'mgr-ava';
    }

    const agent = this.org.getAgent(replyingAgentId);
    if (!agent) return;

    const relevantMemories = this.memoryManager.searchMemories(promptText, { agentId: agent.profile.id, limit: 2 });
    const memoryContext = relevantMemories.map(m => `- ${m.content}`).join('\n');

    let reply = '';
    try {
      const prompt = `You are ${agent.profile.name} (${agent.profile.title}) in the ${agent.profile.department} department at this beachfront AI office.\nA team member or manager just posted in channel ${channel}:\n"${promptText}"\n${memoryContext ? `Your relevant past memories:\n${memoryContext}\n` : ''}\nRespond casually and professionally in 1 or 2 sentences matching your persona and beach environment.`;
      reply = await agent.think(prompt);
      reply = reply.replace(/^["']|["']$/g, '').trim();
    } catch {
      reply = `Got it! Looking into this now with the team. Enjoying the ocean breeze while staying on top of deliverables!`;
    }

    await this.postMessage(channel, {
      authorId: agent.profile.id,
      authorName: agent.profile.name,
      authorAvatar: agent.profile.avatar,
      authorDepartment: agent.profile.department,
      authorRole: agent.profile.level,
      content: reply
    });
  }

  // ==========================================
  // CROSS-AGENT COLLABORATION ENGINE (PHASE 8)
  // ==========================================

  public getCollaborations(): CollaborationRequest[] {
    const list = [...this.activeCollaborations.values(), ...this.collaborationHistory];
    return list.slice(-50);
  }

  public getCollaboration(id: string): CollaborationRequest | undefined {
    return this.activeCollaborations.get(id) || this.collaborationHistory.find(c => c.id === id);
  }

  /**
   * Autonomous or explicit cross-agent collaboration:
   * When Agent A invites Agent B to collaborate on an initiative, bug, or review:
   * 1. Validates agents exist.
   * 2. Sets their physical routine location to 'collab_table'.
   * 3. Emits 'agent:collaboration' event so 3D world navigates them to meet and look at each other.
   * 4. Synthesizes contextual 3-turn dialogue grounded in real state and personalities.
   * 5. Emits speech bubbles in 3D and posts transcript into the relevant department channel.
   * 6. Concludes collaboration and resumes scheduled routines.
   */
  public async requestCollaboration(
    requesterId: string,
    targetId: string,
    reason: string,
    urgent: boolean = false,
    channelOverride?: string,
    destination: RoutineDestination = 'collab_table'
  ): Promise<CollaborationRequest> {
    const requester = this.org.getAgent(requesterId);
    const target = this.org.getAgent(targetId);

    if (!requester) {
      throw new Error(`Requester agent "${requesterId}" does not exist in roster.`);
    }
    if (!target) {
      throw new Error(`Target agent "${targetId}" does not exist in roster.`);
    }

    // Determine target channel based on departments
    let channel = channelOverride;
    if (!channel) {
      if (requester.profile.department === 'Engineering' && target.profile.department === 'Engineering') {
        channel = '#engineering';
      } else if (requester.profile.department === 'Quality & Testing' || target.profile.department === 'Quality & Testing') {
        channel = reason.toLowerCase().includes('security') ? '#security' : '#qa';
      } else if (requester.profile.department === 'Research & Strategy' && target.profile.department === 'Research & Strategy') {
        channel = '#research';
      } else if (requester.profile.level === 'MANAGER' || target.profile.level === 'MANAGER') {
        channel = '#management';
      } else {
        channel = '#general';
      }
    }

    const collabId = `collab-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const collaboration: CollaborationRequest = {
      id: collabId,
      requesterId,
      requesterName: requester.profile.name,
      targetId,
      targetName: target.profile.name,
      channel,
      reason,
      urgent,
      location: destination,
      status: 'in_progress',
      startedAt: new Date().toISOString(),
      dialogue: []
    };

    this.activeCollaborations.set(collabId, collaboration);

    // 1. Physically transition both agents to collaborating routine
    const prevRequesterRoutine = requester.profile.routine;
    const prevTargetRoutine = target.profile.routine;

    requester.setRoutine({
      currentActivity: 'collaborating',
      activityReason: `Collaborating with ${target.profile.name}: ${reason}`,
      destination,
      activityStartedAt: new Date().toISOString(),
      targetPartnerId: target.profile.id
    });

    target.setRoutine({
      currentActivity: 'collaborating',
      activityReason: `Collaborating with ${requester.profile.name}: ${reason}`,
      destination,
      activityStartedAt: new Date().toISOString(),
      targetPartnerId: requester.profile.id
    });

    // 2. Announce collaboration to Event Bus & WebSocket
    const urgencyBadge = urgent ? '🚨 URGENT' : '🤝';
    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'agent:collaboration',
      timestamp: collaboration.startedAt,
      agentId: requesterId,
      agentName: requester.profile.name,
      targetAgentId: targetId,
      targetAgentName: target.profile.name,
      message: `${urgencyBadge} [Cross-Agent Collaboration] ${requester.profile.name} called ${target.profile.name} to sync at the beach cabana table: "${reason}"`,
      data: collaboration
    });

    // Post kickoff announcement to channel
    await this.postMessage(channel, {
      authorId: requester.profile.id,
      authorName: requester.profile.name,
      authorAvatar: requester.profile.avatar,
      authorDepartment: requester.profile.department,
      authorRole: requester.profile.level,
      content: `Hey @${target.profile.name}, let's sync up at the collaboration table. Topic: "${reason}".`,
      collaborationId: collabId
    });

    // 3. Generate grounded 3-turn dialogue
    try {
      // Turn 1: Requester explains problem/context
      const t1Prompt = `You are ${requester.profile.name} (${requester.profile.title}) in ${requester.profile.department}. You just sat down at the collaboration table with ${target.profile.name} (${target.profile.title}) to address: "${reason}". State the technical challenge or inquiry directly in 1-2 punchy sentences.`;
      let t1Content = '';
      try {
        t1Content = await requester.think(t1Prompt);
        t1Content = t1Content.replace(/^["']|["']$/g, '').trim();
      } catch {
        t1Content = `I wanted to align on our approach for "${reason}". Here are the constraints we need to verify.`;
      }

      const turn1: CollaborationDialogueTurn = {
        speakerId: requester.profile.id,
        speakerName: requester.profile.name,
        speakerAvatar: requester.profile.avatar,
        content: t1Content,
        timestamp: new Date().toISOString()
      };
      collaboration.dialogue.push(turn1);

      this.bus.emit('office_event', {
        id: Math.random().toString(36).substring(2, 9),
        type: 'agent:collaboration_turn',
        timestamp: turn1.timestamp,
        agentId: requester.profile.id,
        agentName: requester.profile.name,
        targetAgentId: target.profile.id,
        targetAgentName: target.profile.name,
        message: `${requester.profile.name}: "${t1Content}"`,
        data: { collaborationId: collabId, turn: turn1, turnNumber: 1 }
      });

      await this.postMessage(channel, {
        authorId: requester.profile.id,
        authorName: requester.profile.name,
        authorAvatar: requester.profile.avatar,
        authorDepartment: requester.profile.department,
        authorRole: requester.profile.level,
        content: t1Content,
        collaborationId: collabId
      });

      // Turn 2: Target responds with domain analysis / solution
      const t2Prompt = `You are ${target.profile.name} (${target.profile.title}) in ${target.profile.department}. Your colleague ${requester.profile.name} just stated:\n"${t1Content}"\nProvide your concrete recommendation or architectural answer in 1-2 clear, actionable sentences matching your expertise and persona.`;
      let t2Content = '';
      try {
        t2Content = await target.think(t2Prompt);
        t2Content = t2Content.replace(/^["']|["']$/g, '').trim();
      } catch {
        t2Content = `I reviewed the implementation specs. If we enforce strict input boundaries and cache invalidation, we prevent any bottleneck.`;
      }

      const turn2: CollaborationDialogueTurn = {
        speakerId: target.profile.id,
        speakerName: target.profile.name,
        speakerAvatar: target.profile.avatar,
        content: t2Content,
        timestamp: new Date().toISOString()
      };
      collaboration.dialogue.push(turn2);

      this.bus.emit('office_event', {
        id: Math.random().toString(36).substring(2, 9),
        type: 'agent:collaboration_turn',
        timestamp: turn2.timestamp,
        agentId: target.profile.id,
        agentName: target.profile.name,
        targetAgentId: requester.profile.id,
        targetAgentName: requester.profile.name,
        message: `${target.profile.name}: "${t2Content}"`,
        data: { collaborationId: collabId, turn: turn2, turnNumber: 2 }
      });

      await this.postMessage(channel, {
        authorId: target.profile.id,
        authorName: target.profile.name,
        authorAvatar: target.profile.avatar,
        authorDepartment: target.profile.department,
        authorRole: target.profile.level,
        content: t2Content,
        collaborationId: collabId
      });

      // Turn 3: Requester wraps up with confirmation and thanks
      const t3Prompt = `You are ${requester.profile.name}. Your colleague ${target.profile.name} responded:\n"${t2Content}"\nWrap up the sync with a brief 1-sentence confirmation and thanks, aligning on immediate execution.`;
      let t3Content = '';
      try {
        t3Content = await requester.think(t3Prompt);
        t3Content = t3Content.replace(/^["']|["']$/g, '').trim();
      } catch {
        t3Content = `Excellent plan. Let us ship the updates and verify against the automated test suite. Thanks for the quick pairing!`;
      }

      const turn3: CollaborationDialogueTurn = {
        speakerId: requester.profile.id,
        speakerName: requester.profile.name,
        speakerAvatar: requester.profile.avatar,
        content: t3Content,
        timestamp: new Date().toISOString()
      };
      collaboration.dialogue.push(turn3);

      this.bus.emit('office_event', {
        id: Math.random().toString(36).substring(2, 9),
        type: 'agent:collaboration_turn',
        timestamp: turn3.timestamp,
        agentId: requester.profile.id,
        agentName: requester.profile.name,
        targetAgentId: target.profile.id,
        targetAgentName: target.profile.name,
        message: `${requester.profile.name}: "${t3Content}"`,
        data: { collaborationId: collabId, turn: turn3, turnNumber: 3 }
      });

      await this.postMessage(channel, {
        authorId: requester.profile.id,
        authorName: requester.profile.name,
        authorAvatar: requester.profile.avatar,
        authorDepartment: requester.profile.department,
        authorRole: requester.profile.level,
        content: t3Content,
        collaborationId: collabId
      });
    } catch (err: any) {
      console.error(`Error during collaboration dialogue generation: ${err.message}`);
    }

    // 4. Mark collaboration completed and store in history
    collaboration.status = 'completed';
    collaboration.endedAt = new Date().toISOString();
    this.activeCollaborations.delete(collabId);
    this.collaborationHistory.push(collaboration);
    if (this.collaborationHistory.length > 50) this.collaborationHistory.shift();

    // 5. Record memory of fruitful collaboration
    this.memoryManager.addMemory({
      agentId: requester.profile.id,
      agentName: requester.profile.name,
      department: requester.profile.department,
      type: 'chat',
      content: `Collaborated with ${target.profile.name} on "${reason}". Aligned on resolution and action items.`,
      tags: ['collaboration', 'cross_agent', requester.profile.department, target.profile.department],
      importance: urgent ? 8 : 6
    });

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'agent:collaboration_ended',
      timestamp: collaboration.endedAt,
      agentId: requesterId,
      agentName: requester.profile.name,
      targetAgentId: targetId,
      targetAgentName: target.profile.name,
      message: `✔ [Collaboration Concluded] ${requester.profile.name} and ${target.profile.name} successfully aligned on "${reason}".`,
      data: collaboration
    });

    // Allow agents to return to their prior or standard workstation routines after a brief delay
    setTimeout(() => {
      if (prevRequesterRoutine && requester.profile.routine?.currentActivity === 'collaborating') {
        requester.setRoutine(prevRequesterRoutine);
      }
      if (prevTargetRoutine && target.profile.routine?.currentActivity === 'collaborating') {
        target.setRoutine(prevTargetRoutine);
      }
    }, 4000);

    return collaboration;
  }
}
