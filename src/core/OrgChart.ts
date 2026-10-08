import { EventEmitter } from 'events';
import { AgentProfile, Department, RoleLevel, HireAgentRequest, AgentPersonality } from './types';
import { BaseAgent } from '../agents/BaseAgent';
import { ManagerAgent } from '../agents/ManagerAgent';
import { TeamLeadAgent } from '../agents/TeamLeadAgent';
import { WorkerAgent } from '../agents/WorkerAgent';
import { getDefaultModelForRole } from './models';

export class OrgChart {
  private agents: Map<string, BaseAgent> = new Map();
  private bus: EventEmitter;

  constructor(bus: EventEmitter, initialProfiles: AgentProfile[]) {
    this.bus = bus;
    for (const profile of initialProfiles) {
      this.registerAgent(profile);
    }
  }

  public registerAgent(profile: AgentProfile): BaseAgent {
    let agent: BaseAgent;
    switch (profile.level) {
      case 'MANAGER':
      case 'EXECUTIVE':
        agent = new ManagerAgent(profile, this.bus);
        break;
      case 'TEAM_LEAD':
        agent = new TeamLeadAgent(profile, this.bus);
        break;
      case 'WORKER':
      default:
        agent = new WorkerAgent(profile, this.bus);
        break;
    }

    this.agents.set(profile.id, agent);
    return agent;
  }

  public hireAgent(req: HireAgentRequest): BaseAgent {
    const id = `agent-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

    // Determine reporting line
    let reportsTo = req.reportsTo;
    if (!reportsTo) {
      if (req.level === 'TEAM_LEAD') {
        const mgr = this.getManager();
        if (mgr) reportsTo = mgr.profile.id;
      } else {
        const deptLead = this.getDepartmentLead(req.department);
        if (deptLead) {
          reportsTo = deptLead.profile.id;
        } else {
          const mgr = this.getManager();
          if (mgr) reportsTo = mgr.profile.id;
        }
      }
    }

    const defaultPersonality = this.generateDefaultPersonality(req.department, req.level || 'WORKER', req.name);
    const personality = {
      ...defaultPersonality,
      ...(req.personality || {}),
      traits: {
        ...defaultPersonality.traits,
        ...((req.personality && req.personality.traits) || {})
      }
    };

    const defaultModel = getDefaultModelForRole(req.level || 'WORKER', req.department, req.skills || []);

    const profile: AgentProfile = {
      id,
      name: req.name,
      title: req.title,
      department: req.department,
      level: req.level || 'WORKER',
      avatar: req.avatar || '🌴',
      reportsTo,
      directReports: [],
      skills: req.skills || ['Autonomous Execution', 'Problem Solving'],
      systemPrompt: req.systemPrompt || `You are ${req.name}, ${req.title} in the ${req.department} department. Execute tasks with precision, maintain high code quality, and enjoy the beachfront work culture.`,
      status: 'idle',
      provider: req.provider || defaultModel.provider,
      model: req.model || defaultModel.model,
      personality,
      vitals: {
        energy: 100,
        focus: 95,
        stress: 10,
        mood: 'ecstatic',
        productivity: 1.2,
        consecutiveWorkMinutes: 0,
        totalWorkMinutesToday: 0,
        totalBreakMinutesToday: 0,
        lastBreakActivity: 'First day onboarding welcome',
        ...(req.vitals || {})
      },
      routine: {
        currentActivity: 'arriving',
        activityReason: 'New team member joining the Beach HQ roster',
        destination: 'workstation',
        activityStartedAt: new Date().toISOString()
      }
    };

    if (reportsTo) {
      const supervisor = this.getAgent(reportsTo);
      if (supervisor && !supervisor.profile.directReports.includes(id)) {
        supervisor.profile.directReports.push(id);
      }
    }

    const agent = this.registerAgent(profile);

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'agent:hired',
      timestamp: new Date().toISOString(),
      agentId: profile.id,
      agentName: profile.name,
      message: `🎉 Welcome to Beach HQ! New agent hired: ${profile.name} — ${profile.title} [${profile.department}]`,
      data: profile
    });

    return agent;
  }

  public getAgent(id: string): BaseAgent | undefined {
    return this.agents.get(id);
  }

  public getAllAgents(): BaseAgent[] {
    return Array.from(this.agents.values());
  }

  public getAllProfiles(): AgentProfile[] {
    return Array.from(this.agents.values()).map(a => a.profile);
  }

  public getManager(): ManagerAgent | undefined {
    for (const agent of this.agents.values()) {
      if (agent instanceof ManagerAgent) {
        return agent;
      }
    }
    return undefined;
  }

  public getTeamLeads(): TeamLeadAgent[] {
    const leads: TeamLeadAgent[] = [];
    for (const agent of this.agents.values()) {
      if (agent instanceof TeamLeadAgent) {
        leads.push(agent);
      }
    }
    return leads;
  }

  public getDepartmentLead(dept: Department): TeamLeadAgent | undefined {
    for (const agent of this.agents.values()) {
      if (agent instanceof TeamLeadAgent && agent.profile.department === dept) {
        return agent;
      }
    }
    return undefined;
  }

  public getWorkersForLead(leadId: string): WorkerAgent[] {
    const workers: WorkerAgent[] = [];
    for (const agent of this.agents.values()) {
      if (agent instanceof WorkerAgent && agent.profile.reportsTo === leadId) {
        workers.push(agent);
      }
    }
    return workers;
  }

  public getDepartmentWorkers(dept: Department): WorkerAgent[] {
    const workers: WorkerAgent[] = [];
    for (const agent of this.agents.values()) {
      if (agent instanceof WorkerAgent && agent.profile.department === dept) {
        workers.push(agent);
      }
    }
    return workers;
  }

  public getHierarchyTree(): any {
    const manager = this.getManager();
    if (!manager) return null;

    const leads = this.getTeamLeads();
    return {
      manager: {
        ...manager.profile,
        leads: leads.map(lead => ({
          ...lead.profile,
          workers: this.getWorkersForLead(lead.profile.id).map(w => w.profile)
        }))
      }
    };
  }

  public generateDefaultPersonality(dept: Department, level: RoleLevel, name: string): AgentPersonality {
    switch (dept) {
      case 'Executive':
        return {
          archetype: 'The Decisive Commander',
          summary: 'High-level strategic vision with an eye for execution speed and organizational clarity.',
          traits: { curiosity: 7, sociability: 8, riskTolerance: 6, discipline: 9, creativity: 8, patience: 7 },
          preferredHangout: 'pier',
          favoriteDrink: 'espresso',
          quirk: 'Reviews pull requests while gazing out at the open sea'
        };
      case 'Engineering':
        return {
          archetype: level === 'TEAM_LEAD' ? 'The Pragmatic Architect' : 'The Code Craftsman',
          summary: level === 'TEAM_LEAD' 
            ? 'Resilient systems builder who values clean contracts and modular architectures.'
            : 'Passionate builder who solves complex logic bugs with elegant, concise implementations.',
          traits: { curiosity: 9, sociability: 5, riskTolerance: 6, discipline: 8, creativity: 7, patience: 8 },
          preferredHangout: 'deck',
          favoriteDrink: 'coconut',
          quirk: 'Refactors code while humming synthesizer rhythms'
        };
      case 'Research & Strategy':
        return {
          archetype: 'The Deep Thinker',
          summary: 'Inquisitive data analyst who connects subtle dots and synthesizes strategic foresight.',
          traits: { curiosity: 10, sociability: 4, riskTolerance: 7, discipline: 8, creativity: 9, patience: 9 },
          preferredHangout: 'pier',
          favoriteDrink: 'coconut',
          quirk: 'Quotes maritime philosophy during sprint retrospectives'
        };
      case 'Quality & Testing':
        return {
          archetype: 'The Vigilant Sentinel',
          summary: 'Tenacious gatekeeper who relentlessly tracks edge cases and guarantees regression zero-tolerance.',
          traits: { curiosity: 8, sociability: 6, riskTolerance: 2, discipline: 10, creativity: 5, patience: 9 },
          preferredHangout: 'tiki_bar',
          favoriteDrink: 'beer',
          quirk: 'Celebrates catching race conditions with a cold brew'
        };
      case 'Product & Design':
        return {
          archetype: 'The Visionary Stylist',
          summary: 'Aesthetic purist obsessed with micro-interactions, ergonomics, and seamless user joy.',
          traits: { curiosity: 9, sociability: 9, riskTolerance: 7, discipline: 6, creativity: 10, patience: 6 },
          preferredHangout: 'campfire',
          favoriteDrink: 'cocktail',
          quirk: 'Sketching UI wireframes in the wet sand with a driftwood stick'
        };
      default:
        return {
          archetype: 'The Beach Polymath',
          summary: 'Versatile agent balancing coastal relaxation with high productivity.',
          traits: { curiosity: 7, sociability: 7, riskTolerance: 5, discipline: 7, creativity: 7, patience: 7 },
          preferredHangout: 'deck',
          favoriteDrink: 'coconut',
          quirk: 'Works with laptop propped on a surfboard'
        };
    }
  }
}

