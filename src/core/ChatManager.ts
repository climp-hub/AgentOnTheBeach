import { EventEmitter } from 'events';
import { OrgChart } from './OrgChart';
import { MemoryManager } from './MemoryManager';
import { ChatMessage } from './types';

export class ChatManager {
  private bus: EventEmitter;
  private org: OrgChart;
  private memoryManager: MemoryManager;

  private channels: string[] = [
    '#all-beach-office',
    '#engineering',
    '#research-lab',
    '#watercooler-tiki'
  ];

  private messageHistory: Map<string, ChatMessage[]> = new Map();

  constructor(bus: EventEmitter, org: OrgChart, memoryManager: MemoryManager) {
    this.bus = bus;
    this.org = org;
    this.memoryManager = memoryManager;

    for (const ch of this.channels) {
      this.messageHistory.set(ch, []);
    }

    this.seedChannelMessages();
  }

  private seedChannelMessages(): void {
    const now = Date.now();

    this.messageHistory.set('#all-beach-office', [
      {
        id: 'msg-seed-1',
        channel: '#all-beach-office',
        authorId: 'mgr-ava',
        authorName: 'Ava Stone',
        authorAvatar: '👔',
        authorDepartment: 'Executive',
        authorRole: 'MANAGER',
        content: 'Good morning everyone! Welcome to another glorious day at the Beach HQ. Let us maintain high sprint velocity while enjoying the ocean breeze.',
        timestamp: new Date(now - 3600000 * 3).toISOString()
      },
      {
        id: 'msg-seed-2',
        channel: '#all-beach-office',
        authorId: 'lead-alex',
        authorName: 'Alex Chen',
        authorAvatar: '💻',
        authorDepartment: 'Engineering',
        authorRole: 'TEAM_LEAD',
        content: 'Engineering is aligned. Sub-millisecond latency benchmarks are locked in and test suites are passing.',
        timestamp: new Date(now - 3600000 * 2.5).toISOString()
      }
    ]);

    this.messageHistory.set('#engineering', [
      {
        id: 'msg-seed-3',
        channel: '#engineering',
        authorId: 'lead-alex',
        authorName: 'Alex Chen',
        authorAvatar: '💻',
        authorDepartment: 'Engineering',
        authorRole: 'TEAM_LEAD',
        content: 'Heads up: PR #42 for Redis distributed locks is ready for final review. Devon, nice work on the token lease renewal logic.',
        timestamp: new Date(now - 3600000 * 2).toISOString()
      },
      {
        id: 'msg-seed-4',
        channel: '#engineering',
        authorId: 'dev-devon',
        authorName: 'Devon Vance',
        authorAvatar: '⚡',
        authorDepartment: 'Engineering',
        authorRole: 'WORKER',
        content: 'Thanks Alex! Verified with 1,000 concurrent lock acquisitions. Zero deadlocks detected.',
        timestamp: new Date(now - 3600000 * 1.8).toISOString()
      },
      {
        id: 'msg-seed-5',
        channel: '#engineering',
        authorId: 'ops-mira',
        authorName: 'Mira Lin',
        authorAvatar: '🐳',
        authorDepartment: 'Engineering',
        authorRole: 'WORKER',
        content: 'Docker container images deployed smoothly to island edge nodes. Memory footprint dropped 18%.',
        timestamp: new Date(now - 3600000 * 1.5).toISOString()
      }
    ]);

    this.messageHistory.set('#research-lab', [
      {
        id: 'msg-seed-6',
        channel: '#research-lab',
        authorId: 'lead-elena',
        authorName: 'Dr. Elena Rostova',
        authorAvatar: '🔬',
        authorDepartment: 'Research & Strategy',
        authorRole: 'TEAM_LEAD',
        content: 'Benchmarking the new OpenCode multi-modal checkpoints against our knowledge retrieval corpus. Semantic precision looks promising.',
        timestamp: new Date(now - 3600000 * 2).toISOString()
      },
      {
        id: 'msg-seed-7',
        channel: '#research-lab',
        authorId: 'res-zara',
        authorName: 'Zara Bloom',
        authorAvatar: '🧠',
        authorDepartment: 'Research & Strategy',
        authorRole: 'WORKER',
        content: 'Drafted the synthetic evaluation dataset under the pergola. Vector similarity matches our empirical tests.',
        timestamp: new Date(now - 3600000 * 1.2).toISOString()
      }
    ]);

    this.messageHistory.set('#watercooler-tiki', [
      {
        id: 'msg-seed-8',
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
        id: 'msg-seed-9',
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
        id: 'msg-seed-10',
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

  public getChannels(): Array<{ id: string; name: string; messageCount: number; topic: string }> {
    const topics: Record<string, string> = {
      '#all-beach-office': 'Company-wide announcements & executive memos',
      '#engineering': 'Technical architecture, code reviews, PR notifications',
      '#research-lab': 'AI benchmark studies, model fine-tuning, knowledge bases',
      '#watercooler-tiki': 'Beach vibes, Tiki bar drink toasts, volleyball banter'
    };

    return this.channels.map(ch => ({
      id: ch,
      name: ch,
      messageCount: this.messageHistory.get(ch)?.length || 0,
      topic: topics[ch] || 'Department communication'
    }));
  }

  public getMessages(channel: string, limit = 50): ChatMessage[] {
    const list = this.messageHistory.get(channel) || [];
    return list.slice(-limit);
  }

  public async postMessage(
    channel: string,
    message: {
      authorId: string;
      authorName: string;
      authorAvatar: string;
      authorDepartment?: string;
      authorRole?: any;
      content: string;
    }
  ): Promise<ChatMessage> {
    if (!this.messageHistory.has(channel)) {
      this.channels.push(channel);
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
      content: message.content,
      timestamp: new Date().toISOString()
    };

    const history = this.messageHistory.get(channel)!;
    history.push(newMsg);
    if (history.length > 200) history.shift();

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

    // Check if the author is a user/boss: if so, trigger autonomous agent reply in that channel!
    if (message.authorId === 'boss-user' || message.authorId === 'user') {
      setTimeout(() => {
        this.triggerAgentReply(channel, newMsg.content);
      }, 1200);
    }

    return newMsg;
  }

  /**
   * Autonomous agent reply in the relevant channel
   */
  private async triggerAgentReply(channel: string, promptText: string): Promise<void> {
    // Determine which agent should reply based on channel
    let replyingAgentId = 'mgr-ava';
    if (channel === '#engineering') {
      replyingAgentId = Math.random() > 0.5 ? 'lead-alex' : 'dev-devon';
    } else if (channel === '#research-lab') {
      replyingAgentId = Math.random() > 0.5 ? 'lead-elena' : 'res-zara';
    } else if (channel === '#watercooler-tiki') {
      const candidates = ['dev-devon', 'ops-mira', 'res-leo', 'qa-chloe', 'lead-marcus'];
      replyingAgentId = candidates[Math.floor(Math.random() * candidates.length)];
    } else {
      replyingAgentId = 'mgr-ava';
    }

    const agent = this.org.getAgent(replyingAgentId);
    if (!agent) return;

    // Search relevant memory for context
    const relevantMemories = this.memoryManager.searchMemories(promptText, { agentId: agent.profile.id, limit: 2 });
    const memoryContext = relevantMemories.map(m => `- ${m.content}`).join('\n');

    let reply = '';
    try {
      const prompt = `You are ${agent.profile.name} (${agent.profile.title}) in the ${agent.profile.department} department at this beachfront AI office.\nA team member or manager just posted in channel ${channel}:\n"${promptText}"\n${memoryContext ? `Your relevant past memories:\n${memoryContext}\n` : ''}\nRespond casually and professionally in 1 or 2 sentences matching your persona and beach environment.`;
      reply = await agent.think(prompt);
      // Clean up markdown quotes if any
      reply = reply.replace(/^["']|["']$/g, '').trim();
    } catch (err) {
      // Fallback response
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
}

