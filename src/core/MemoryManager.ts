import fs from 'fs';
import path from 'path';
import { EventEmitter } from 'events';
import { AgentMemory } from './types';
import { PersistenceConfig } from './PersistenceConfig';

export class MemoryManager {
  private memories: AgentMemory[] = [];
  private filePath: string;
  private bus: EventEmitter;

  constructor(bus: EventEmitter, customPath?: string) {
    this.bus = bus;
    const dataDir = PersistenceConfig.getDataDir();
    if (!fs.existsSync(dataDir)) {
      try {
        fs.mkdirSync(dataDir, { recursive: true });
      } catch (err) {
        // directory might already exist
      }
    }
    this.filePath = customPath || PersistenceConfig.getFilePath('agent_memories.json');
    this.loadMemories();
  }

  private loadMemories(): void {
    if (fs.existsSync(this.filePath)) {
      try {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        this.memories = JSON.parse(raw);
        return;
      } catch (err) {
        console.error('Error reading memories file, re-initializing seeds:', err);
      }
    }

    // Pre-seed initial beach office lore & memories
    this.memories = [
      {
        id: 'mem-seed-1',
        agentId: 'mgr-ava',
        agentName: 'Ava Stone',
        department: 'Executive',
        timestamp: new Date(Date.now() - 86400000 * 2).toISOString(),
        type: 'achievement',
        content: 'Presided over successful deployment of high-throughput Redis distributed lock across island clusters.',
        tags: ['executive', 'redis', 'architecture', 'sprint-win'],
        importance: 9
      },
      {
        id: 'mem-seed-2',
        agentId: 'lead-alex',
        agentName: 'Alex Chen',
        department: 'Engineering',
        timestamp: new Date(Date.now() - 86400000 * 1.5).toISOString(),
        type: 'social',
        content: 'Bought a round of cold craft IPAs at the Tiki Bar for Devon and Mira after sub-millisecond benchmark passed.',
        tags: ['tiki-bar', 'beer', 'engineering', 'celebration'],
        importance: 7
      },
      {
        id: 'mem-seed-3',
        agentId: 'dev-devon',
        agentName: 'Devon Vance',
        department: 'Engineering',
        timestamp: new Date(Date.now() - 86400000).toISOString(),
        type: 'task',
        content: 'Refactored WebSocket real-time telemetry handlers to eliminate race conditions under high concurrency.',
        tags: ['code', 'websocket', 'optimization', 'typescript'],
        importance: 8
      },
      {
        id: 'mem-seed-4',
        agentId: 'lead-marcus',
        agentName: 'Marcus Brody',
        department: 'Quality & Testing',
        timestamp: new Date(Date.now() - 43200000).toISOString(),
        type: 'review',
        content: 'Approved test suite for beach weather synchronization. Stress testing under tropical storms passed with 0 defects.',
        tags: ['qa', 'stress-tests', 'zero-defects', 'review'],
        importance: 8
      },
      {
        id: 'mem-seed-5',
        agentId: 'res-zara',
        agentName: 'Zara Bloom',
        department: 'Research & Strategy',
        timestamp: new Date(Date.now() - 21600000).toISOString(),
        type: 'inside_joke',
        content: 'Reminded Leo Zhang that the campfire guitar is tuned to Open D for sunset acoustic sessions.',
        tags: ['campfire', 'guitar', 'inside_joke', 'sunset'],
        importance: 6
      }
    ];

    this.saveMemories();
  }

  private saveMemories(): void {
    try {
      fs.writeFileSync(this.filePath, JSON.stringify(this.memories, null, 2), 'utf-8');
    } catch (err) {
      console.error('Error saving agent memories to disk:', err);
    }
  }

  public addMemory(data: {
    agentId: string;
    agentName: string;
    department: string;
    type: AgentMemory['type'];
    content: string;
    tags?: string[];
    importance?: number;
  }): AgentMemory {
    const memory: AgentMemory = {
      id: `mem-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      agentId: data.agentId,
      agentName: data.agentName,
      department: data.department,
      timestamp: new Date().toISOString(),
      type: data.type,
      content: data.content,
      tags: data.tags || [],
      importance: data.importance || 5
    };

    this.memories.unshift(memory);
    if (this.memories.length > 500) {
      this.memories.pop(); // Keep bounded memory cache
    }
    this.saveMemories();

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'memory:added',
      timestamp: memory.timestamp,
      agentId: memory.agentId,
      agentName: memory.agentName,
      message: `🧠 Memory recorded for ${memory.agentName}: "${memory.content.substring(0, 70)}..."`,
      data: memory
    });

    return memory;
  }

  public getMemories(options?: {
    agentId?: string;
    department?: string;
    type?: string;
    limit?: number;
  }): AgentMemory[] {
    let list = [...this.memories];

    if (options?.agentId) {
      list = list.filter(m => m.agentId === options.agentId);
    }
    if (options?.department) {
      list = list.filter(m => m.department === options.department);
    }
    if (options?.type) {
      list = list.filter(m => m.type === options.type);
    }

    const limit = options?.limit || 50;
    return list.slice(0, limit);
  }

  /**
   * Vector-inspired semantic and token similarity retrieval
   */
  public searchMemories(query: string, options?: {
    agentId?: string;
    department?: string;
    limit?: number;
  }): Array<AgentMemory & { score: number }> {
    const terms = query.toLowerCase().split(/\W+/).filter(t => t.length > 2);
    if (terms.length === 0) {
      return this.getMemories(options).map(m => ({ ...m, score: 1 }));
    }

    let candidates = [...this.memories];
    if (options?.agentId) {
      candidates = candidates.filter(m => m.agentId === options.agentId);
    }
    if (options?.department) {
      candidates = candidates.filter(m => m.department === options.department);
    }

    const scored = candidates.map(mem => {
      const text = `${mem.content} ${mem.tags.join(' ')} ${mem.agentName} ${mem.department}`.toLowerCase();
      let matchCount = 0;
      for (const term of terms) {
        if (text.includes(term)) {
          matchCount++;
        }
      }

      // Relevance score: token coverage + importance weighting (1-10)
      const tokenScore = matchCount / terms.length;
      const importanceBoost = (mem.importance || 5) / 10 * 0.3;
      const totalScore = tokenScore > 0 ? tokenScore + importanceBoost : 0;

      return {
        ...mem,
        score: parseFloat(totalScore.toFixed(3))
      };
    });

    const results = scored.filter(s => s.score > 0);
    results.sort((a, b) => b.score - a.score);

    const limit = options?.limit || 10;
    return results.slice(0, limit);
  }

  public deleteMemory(id: string): boolean {
    const idx = this.memories.findIndex(m => m.id === id);
    if (idx !== -1) {
      this.memories.splice(idx, 1);
      this.saveMemories();
      return true;
    }
    return false;
  }
}

