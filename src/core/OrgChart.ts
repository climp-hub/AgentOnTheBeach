import { EventEmitter } from 'events';
import { AgentProfile, Department, RoleLevel } from './types';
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

