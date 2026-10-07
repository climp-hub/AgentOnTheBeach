import { EventEmitter } from 'events';
import { AgentProfile, Department, RoleLevel, HireAgentRequest } from './types';
import { BaseAgent } from '../agents/BaseAgent';
import { ManagerAgent } from '../agents/ManagerAgent';
import { TeamLeadAgent } from '../agents/TeamLeadAgent';
import { WorkerAgent } from '../agents/WorkerAgent';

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
      provider: req.provider || 'opencode',
      model: req.model || 'muse-spark-1.3-contributor-free'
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
}

