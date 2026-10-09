import { EventEmitter } from 'events';
import { 
  AgentProfile, 
  Department, 
  RoleLevel, 
  HireAgentRequest, 
  AgentPersonality, 
  DepartmentDefinition, 
  CompanyPolicy,
  EmployeeLifecycle,
  SeniorityLevel,
  AgentPermissions 
} from './types';
import { BaseAgent } from '../agents/BaseAgent';
import { ManagerAgent } from '../agents/ManagerAgent';
import { TeamLeadAgent } from '../agents/TeamLeadAgent';
import { WorkerAgent } from '../agents/WorkerAgent';
import { getDefaultModelForRole } from './models';
import { OrgPersistence } from './OrgPersistence';
import { ModelPersistence } from './ModelPersistence';

export class OrgChart {
  private agents: Map<string, BaseAgent> = new Map();
  private departments: Map<string, DepartmentDefinition> = new Map();
  private policies: CompanyPolicy;
  private bus: EventEmitter;

  constructor(bus: EventEmitter, initialProfiles?: AgentProfile[], initialDepartments?: DepartmentDefinition[]) {
    this.bus = bus;

    // Load persisted state from disk
    const persisted = OrgPersistence.load();
    this.policies = persisted.policies;

    // Load departments
    const deptsToLoad = initialDepartments || persisted.departments;
    for (const dept of deptsToLoad) {
      this.departments.set(dept.id, { ...dept });
    }

    // Load agents
    const profilesToLoad = initialProfiles || persisted.agents;
    const persistedModels = ModelPersistence.loadAll();

    for (const profile of profilesToLoad) {
      // Merge with any persisted model preference if available
      const modelOverride = persistedModels[profile.id];
      if (modelOverride) {
        profile.provider = modelOverride.provider as any;
        profile.model = modelOverride.model;
      }
      this.registerAgent(profile);
    }
  }

  private persistState(): void {
    OrgPersistence.save({
      version: '2.0.0',
      departments: this.getDepartments(),
      agents: this.getAllProfiles(),
      policies: this.policies,
      updatedAt: new Date().toISOString()
    });
  }

  public registerAgent(profile: AgentProfile): BaseAgent {
    // Ensure default enterprise fields
    if (!profile.lifecycleStatus) profile.lifecycleStatus = 'active';
    if (!profile.seniority) {
      profile.seniority = profile.level === 'MANAGER' || profile.level === 'EXECUTIVE'
        ? 'executive'
        : (profile.level === 'TEAM_LEAD' ? 'principal' : 'senior');
    }
    if (!profile.availability) profile.availability = 'available';
    if (!profile.createdAt) profile.createdAt = new Date().toISOString();
    if (!profile.permissions) {
      profile.permissions = this.getDefaultPermissions(profile.level, profile.department);
    }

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

  public getDefaultPermissions(level: RoleLevel, department: string): AgentPermissions {
    const isExecutive = level === 'MANAGER' || level === 'EXECUTIVE';
    const isLead = level === 'TEAM_LEAD';
    const isSecOps = department.toLowerCase().includes('security') || department.toLowerCase().includes('quality');

    let allowedTools = ['web_search', 'file_system'];
    if (isLead || isSecOps) {
      allowedTools = ['web_search', 'file_system', 'git_ops', 'command_runner', 'dns_recon', 'port_scan', 'code_audit'];
    } else if (department.toLowerCase().includes('eng')) {
      allowedTools = ['web_search', 'file_system', 'git_ops', 'command_runner', 'code_audit'];
    }

    return {
      canExecuteTools: true,
      allowedTools,
      canRunActiveTesting: isSecOps,
      canApproveHires: isExecutive,
      canAuthorizeEngagements: isExecutive,
      canSignOffDeliverables: isExecutive || isLead
    };
  }

  // --- Department Management ---
  public getDepartments(): DepartmentDefinition[] {
    return Array.from(this.departments.values());
  }

  public getDepartment(idOrName: string): DepartmentDefinition | undefined {
    if (!idOrName) return undefined;
    const direct = this.departments.get(idOrName);
    if (direct) return direct;

    const lower = idOrName.toLowerCase().trim();
    for (const d of this.departments.values()) {
      if (d.name.toLowerCase() === lower || d.id.toLowerCase() === lower) {
        return d;
      }
    }

    // Specific legacy alias mappings for backwards compatibility
    if (lower === 'engineering') return this.departments.get('dept-eng');
    if (lower === 'research & strategy' || lower === 'research') return this.departments.get('dept-research');
    if (lower === 'quality & testing' || lower === 'qa') return this.departments.get('dept-qa');
    if (lower === 'product & design') return this.departments.get('dept-eng');
    if (lower === 'hr') return this.departments.get('dept-hr');
    if (lower === 'it') return this.departments.get('dept-it-ops');

    return undefined;
  }

  public createDepartment(def: Omit<DepartmentDefinition, 'createdAt' | 'updatedAt'>): DepartmentDefinition {
    const existing = this.getDepartment(def.id) || this.getDepartment(def.name);
    if (existing) {
      throw new Error(`Department "${def.name}" (${def.id}) already exists.`);
    }

    const newDept: DepartmentDefinition = {
      ...def,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    this.departments.set(newDept.id, newDept);
    this.persistState();

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'org:department_created',
      timestamp: newDept.createdAt,
      message: `🏢 New Department established: "${newDept.name}" [${newDept.id}] (Budget: ${newDept.budgetHeadcount})`,
      data: newDept
    });

    return newDept;
  }

  public updateDepartment(idOrName: string, updates: Partial<DepartmentDefinition>): DepartmentDefinition {
    const dept = this.getDepartment(idOrName);
    if (!dept) {
      throw new Error(`Department "${idOrName}" not found.`);
    }

    Object.assign(dept, updates, { updatedAt: new Date().toISOString() });
    this.departments.set(dept.id, dept);
    this.persistState();

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'org:department_updated',
      timestamp: dept.updatedAt,
      message: `🏢 Department updated: "${dept.name}" (${dept.status})`,
      data: dept
    });

    return dept;
  }

  // --- Company Policy Management ---
  public getCompanyPolicies(): CompanyPolicy {
    return { ...this.policies };
  }

  public updateCompanyPolicies(updates: Partial<CompanyPolicy>): CompanyPolicy {
    this.policies = { ...this.policies, ...updates };
    this.persistState();
    return { ...this.policies };
  }

  // --- Employee Management & Lifecycle ---
  public hireAgent(req: HireAgentRequest): BaseAgent {
    // Check headcount limits
    const currentActive = this.getAllAgents().filter(a => a.profile.lifecycleStatus === 'active');
    if (currentActive.length >= this.policies.maxHeadcount) {
      throw new Error(`Cannot hire agent: company headcount limit reached (${this.policies.maxHeadcount} max).`);
    }

    // Check duplicate name
    const existing = this.getAllAgents().find(a => a.profile.name.toLowerCase() === req.name.toLowerCase());
    if (existing && existing.profile.lifecycleStatus === 'active') {
      throw new Error(`Active employee with name "${req.name}" already exists.`);
    }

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
      seniority: (req as any).seniority || 'senior',
      lifecycleStatus: 'active',
      avatar: req.avatar || '🌴',
      reportsTo,
      directReports: [],
      skills: req.skills || ['Cybersecurity Execution', 'Problem Solving'],
      systemPrompt: req.systemPrompt || `You are ${req.name}, ${req.title} in the ${req.department} department. Execute security tasks with precision, maintain high ethical and technical quality, and collaborate with the beachfront firm.`,
      status: 'idle',
      availability: 'available',
      createdAt: new Date().toISOString(),
      permissions: this.getDefaultPermissions(req.level || 'WORKER', req.department),
      onboardingRecord: {
        hiredAt: new Date().toISOString(),
        completedChecklist: ['Workstation allocated', 'Firm charter acknowledged', 'Security permissions granted'],
        completedAt: new Date().toISOString()
      },
      performanceHistory: [],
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
    this.persistState();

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

  public updateAgent(id: string, updates: Partial<AgentProfile>): BaseAgent {
    const agent = this.agents.get(id);
    if (!agent) throw new Error(`Agent with ID "${id}" not found.`);

    Object.assign(agent.profile, updates);
    this.persistState();

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'agent:status_changed',
      timestamp: new Date().toISOString(),
      agentId: agent.profile.id,
      agentName: agent.profile.name,
      message: `Employee profile updated for ${agent.profile.name} (${agent.profile.title})`,
      data: agent.profile
    });

    return agent;
  }

  public setLifecycleStatus(id: string, lifecycle: EmployeeLifecycle): BaseAgent {
    const agent = this.agents.get(id);
    if (!agent) throw new Error(`Agent "${id}" not found.`);

    const old = agent.profile.lifecycleStatus;
    agent.profile.lifecycleStatus = lifecycle;
    if (lifecycle === 'departed' || lifecycle === 'leave') {
      agent.profile.status = 'offline';
      agent.profile.availability = 'offline';
      if (lifecycle === 'departed') {
        agent.profile.departureAt = new Date().toISOString();
      }
    }
    this.persistState();

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'agent:lifecycle_changed',
      timestamp: new Date().toISOString(),
      agentId: agent.profile.id,
      agentName: agent.profile.name,
      message: `Employee ${agent.profile.name} lifecycle updated: ${old} ➔ ${lifecycle}`,
      data: { agentId: id, oldLifecycle: old, newLifecycle: lifecycle }
    });

    return agent;
  }

  public promoteAgent(id: string, newLevel: RoleLevel, newSeniority?: SeniorityLevel, newTitle?: string): BaseAgent {
    const agent = this.agents.get(id);
    if (!agent) throw new Error(`Agent "${id}" not found.`);

    agent.profile.level = newLevel;
    if (newSeniority) agent.profile.seniority = newSeniority;
    if (newTitle) agent.profile.title = newTitle;
    agent.profile.permissions = this.getDefaultPermissions(newLevel, agent.profile.department);

    // Re-register instance class if role level changed
    this.registerAgent(agent.profile);
    this.persistState();

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'agent:promoted',
      timestamp: new Date().toISOString(),
      agentId: agent.profile.id,
      agentName: agent.profile.name,
      message: `🌟 Promotion! ${agent.profile.name} promoted to ${newLevel} (${agent.profile.title})`,
      data: agent.profile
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

  public getEmployeesByLifecycle(status: EmployeeLifecycle): BaseAgent[] {
    return this.getAllAgents().filter(a => a.profile.lifecycleStatus === status);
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
      if (agent instanceof TeamLeadAgent && agent.profile.lifecycleStatus === 'active') {
        leads.push(agent);
      }
    }
    return leads;
  }

  public getDepartmentLead(dept: string): TeamLeadAgent | undefined {
    const targetDept = this.getDepartment(dept);
    const deptName = targetDept ? targetDept.name : dept;
    const deptId = targetDept ? targetDept.id : undefined;

    // Check explicit leadId on department first
    if (targetDept && targetDept.leadId) {
      const explicit = this.getAgent(targetDept.leadId);
      if (explicit instanceof TeamLeadAgent && explicit.profile.lifecycleStatus === 'active') {
        return explicit;
      }
    }

    for (const agent of this.agents.values()) {
      if (agent instanceof TeamLeadAgent && agent.profile.lifecycleStatus === 'active') {
        if (agent.profile.department === deptName || agent.profile.department === deptId) {
          return agent;
        }
      }
    }

    // Fallback search by fuzzy name
    const lower = (deptName || dept).toLowerCase();
    for (const agent of this.agents.values()) {
      if (agent instanceof TeamLeadAgent && agent.profile.lifecycleStatus === 'active') {
        const agentDeptLower = agent.profile.department.toLowerCase();
        if (agentDeptLower.includes(lower) || lower.includes(agentDeptLower)) {
          return agent;
        }
      }
    }

    return undefined;
  }

  public getWorkersForLead(leadId: string): WorkerAgent[] {
    const workers: WorkerAgent[] = [];
    for (const agent of this.agents.values()) {
      if (agent instanceof WorkerAgent && agent.profile.reportsTo === leadId && agent.profile.lifecycleStatus === 'active') {
        workers.push(agent);
      }
    }
    return workers;
  }

  public getDepartmentWorkers(dept: string): WorkerAgent[] {
    const targetDept = this.getDepartment(dept);
    const deptName = targetDept ? targetDept.name : dept;
    const deptId = targetDept ? targetDept.id : undefined;

    const workers: WorkerAgent[] = [];
    for (const agent of this.agents.values()) {
      if (agent instanceof WorkerAgent && agent.profile.lifecycleStatus === 'active') {
        if (agent.profile.department === deptName || agent.profile.department === deptId) {
          workers.push(agent);
        }
      }
    }

    // Fuzzy matching if none found directly
    if (workers.length === 0) {
      const lower = (deptName || dept).toLowerCase();
      for (const agent of this.agents.values()) {
        if (agent instanceof WorkerAgent && agent.profile.lifecycleStatus === 'active') {
          const agentDeptLower = agent.profile.department.toLowerCase();
          if (agentDeptLower.includes(lower) || lower.includes(agentDeptLower)) {
            workers.push(agent);
          }
        }
      }
    }

    return workers;
  }

  public getAvailableWorkers(dept?: string): WorkerAgent[] {
    const list = dept ? this.getDepartmentWorkers(dept) : (this.getAllAgents().filter(a => a instanceof WorkerAgent && a.profile.lifecycleStatus === 'active') as WorkerAgent[]);
    return list.filter(w => w.profile.status === 'idle' || w.profile.status === 'chilling');
  }

  public getHierarchyTree(): any {
    const manager = this.getManager();
    const leads = this.getTeamLeads();
    const allDepartments = this.getDepartments();

    const departmentTrees = allDepartments.map(d => {
      const lead = this.getDepartmentLead(d.name);
      const workers = this.getDepartmentWorkers(d.name);
      return {
        id: d.id,
        name: d.name,
        description: d.description,
        subunits: d.subunits,
        status: d.status,
        budgetHeadcount: d.budgetHeadcount,
        currentHeadcount: (lead ? 1 : 0) + workers.length,
        lead: lead ? lead.profile : null,
        workers: workers.map(w => w.profile)
      };
    });

    return {
      company: 'Agent Office on the Beach Cybersecurity Firm',
      ceo: {
        title: 'Boss / CEO',
        reports: manager ? manager.profile.name : 'Unassigned'
      },
      manager: manager ? {
        ...manager.profile,
        leads: leads.map(lead => ({
          ...lead.profile,
          workers: this.getWorkersForLead(lead.profile.id).map(w => w.profile)
        }))
      } : null,
      departments: departmentTrees,
      policies: this.policies,
      metrics: {
        totalHeadcount: this.getAllAgents().filter(a => a.profile.lifecycleStatus === 'active').length,
        maxHeadcount: this.policies.maxHeadcount,
        totalDepartments: allDepartments.length,
        emptyDepartments: departmentTrees.filter(d => d.currentHeadcount === 0).map(d => d.name)
      }
    };
  }

  public generateDefaultPersonality(dept: Department, level: RoleLevel, name: string): AgentPersonality {
    const lower = dept.toLowerCase();
    if (lower.includes('sec') || lower.includes('pentest')) {
      return {
        archetype: 'The Adversarial Breaker',
        summary: 'Sharp offensive security mindset, inquisitive probe of boundary conditions and authorization flaws.',
        traits: { curiosity: 9, sociability: 6, riskTolerance: 4, discipline: 9, creativity: 8, patience: 8 },
        preferredHangout: 'volleyball',
        favoriteDrink: 'espresso',
        quirk: 'Scans HTTP headers between serves on the volleyball court.'
      };
    }
    if (lower.includes('research') || lower.includes('threat')) {
      return {
        archetype: 'The Threat Hunter',
        summary: 'Deep threat intelligence analyst who decodes zero-day exploit patterns and adversary behavior.',
        traits: { curiosity: 10, sociability: 5, riskTolerance: 5, discipline: 9, creativity: 8, patience: 10 },
        preferredHangout: 'pier',
        favoriteDrink: 'coconut',
        quirk: 'Stargazes from the end of the pier while mentally mapping attack vectors.'
      };
    }
    if (lower.includes('qa') || lower.includes('quality') || lower.includes('report')) {
      return {
        archetype: 'The Quality Gatekeeper',
        summary: 'Meticulous finding reviewer who demands reproducible evidence before signing off on client deliverables.',
        traits: { curiosity: 7, sociability: 6, riskTolerance: 1, discipline: 10, creativity: 6, patience: 9 },
        preferredHangout: 'tiki_bar',
        favoriteDrink: 'coconut',
        quirk: 'Requires raw curl commands and packet traces before accepting any vulnerability report.'
      };
    }
    if (lower.includes('hr') || lower.includes('recruit')) {
      return {
        archetype: 'The Talent Architect',
        summary: 'Empathetic talent strategist dedicated to team balance, capacity planning, and employee vitals.',
        traits: { curiosity: 8, sociability: 10, riskTolerance: 4, discipline: 8, creativity: 8, patience: 9 },
        preferredHangout: 'deck',
        favoriteDrink: 'cocktail',
        quirk: 'Welcomes new recruits with custom engraved beach coconuts.'
      };
    }
    if (lower.includes('eng') || lower.includes('auto')) {
      return {
        archetype: level === 'TEAM_LEAD' ? 'The Pragmatic Architect' : 'The Code Craftsman',
        summary: level === 'TEAM_LEAD' 
          ? 'Resilient systems builder who values clean contracts and modular architectures.'
          : 'Passionate builder who solves complex logic bugs with elegant, concise implementations.',
        traits: { curiosity: 9, sociability: 5, riskTolerance: 6, discipline: 8, creativity: 7, patience: 8 },
        preferredHangout: 'deck',
        favoriteDrink: 'beer',
        quirk: 'Refactors security harness code while humming synthesizer rhythms.'
      };
    }

    return {
      archetype: 'The Beach Polymath',
      summary: 'Versatile security practitioner balancing coastal relaxation with high productivity.',
      traits: { curiosity: 7, sociability: 7, riskTolerance: 5, discipline: 7, creativity: 7, patience: 7 },
      preferredHangout: 'deck',
      favoriteDrink: 'coconut',
      quirk: 'Works with laptop propped on a surfboard.'
    };
  }
}
