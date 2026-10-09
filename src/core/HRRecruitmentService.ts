import { EventEmitter } from 'events';
import { 
  HiringRequest, 
  CandidateProfile, 
  CandidateEvaluation, 
  OnboardingPlan, 
  Department, 
  RoleLevel, 
  SeniorityLevel, 
  HireAgentRequest 
} from './types';
import { OrgChart } from './OrgChart';
import { HRPersistence } from './HRPersistence';
import { BaseAgent } from '../agents/BaseAgent';

export class HRRecruitmentService {
  private requests: Map<string, HiringRequest> = new Map();
  private candidates: Map<string, CandidateProfile> = new Map();
  private onboardingPlans: Map<string, OnboardingPlan> = new Map();
  private org: OrgChart;
  private bus: EventEmitter;

  constructor(org: OrgChart, bus: EventEmitter) {
    this.org = org;
    this.bus = bus;

    const persisted = HRPersistence.load();
    for (const req of persisted.requests) {
      this.requests.set(req.id, req);
    }
    for (const cand of persisted.candidates) {
      this.candidates.set(cand.id, cand);
    }
    for (const plan of persisted.onboardingPlans) {
      this.onboardingPlans.set(plan.agentId, plan);
    }
  }

  private persist(): void {
    HRPersistence.save({
      version: '1.0.0',
      requests: Array.from(this.requests.values()),
      candidates: Array.from(this.candidates.values()),
      onboardingPlans: Array.from(this.onboardingPlans.values()),
      updatedAt: new Date().toISOString()
    });
  }

  // --- Step 1: Hiring Requests ---
  public createHiringRequest(params: {
    role: string;
    department: Department;
    level?: RoleLevel;
    seniority?: SeniorityLevel;
    requiredSkills: string[];
    justification: string;
    requestedBy?: string;
  }): HiringRequest {
    // Check department existence
    const dept = this.org.getDepartment(params.department);
    if (!dept) {
      throw new Error(`Department "${params.department}" does not exist in the organization.`);
    }

    // Check policies
    const policies = this.org.getCompanyPolicies();
    const activeHeadcount = this.org.getAllAgents().filter(a => a.profile.lifecycleStatus === 'active').length;
    if (activeHeadcount >= policies.maxHeadcount) {
      throw new Error(`Cannot open requisition: maximum company headcount (${policies.maxHeadcount}) reached.`);
    }

    const id = `req-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5)}`;
    const request: HiringRequest = {
      id,
      role: params.role,
      department: dept.name,
      level: params.level || 'WORKER',
      seniority: params.seniority || 'senior',
      requiredSkills: params.requiredSkills,
      justification: params.justification,
      requestedBy: params.requestedBy || 'mgr-ava',
      status: 'sourcing',
      candidateIds: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    this.requests.set(id, request);
    this.persist();

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'hr:request_created',
      timestamp: request.createdAt,
      message: `📋 New Hiring Requisition: ${request.role} for ${request.department} (${request.seniority}) — Justification: "${request.justification}"`,
      data: request
    });

    return request;
  }

  public getHiringRequests(filter?: { status?: string; department?: string }): HiringRequest[] {
    let list = Array.from(this.requests.values());
    if (filter?.status) {
      list = list.filter(r => r.status === filter.status);
    }
    if (filter?.department) {
      list = list.filter(r => r.department.toLowerCase() === filter.department!.toLowerCase());
    }
    return list;
  }

  public getHiringRequest(id: string): HiringRequest | undefined {
    return this.requests.get(id);
  }

  // --- Step 2: Candidate Sourcing ---
  public sourceCandidate(hiringRequestId: string, profile: {
    name: string;
    skills?: string[];
    bio?: string;
    experienceYears?: number;
    expectedWorkload?: string;
  }): CandidateProfile {
    const req = this.requests.get(hiringRequestId);
    if (!req) {
      throw new Error(`Hiring request "${hiringRequestId}" not found.`);
    }

    // Prevent duplicate name with existing active staff
    const duplicate = this.org.getAllAgents().find(a => a.profile.name.toLowerCase() === profile.name.toLowerCase());
    if (duplicate && duplicate.profile.lifecycleStatus === 'active') {
      throw new Error(`Candidate name "${profile.name}" conflicts with active employee.`);
    }

    const id = `cand-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 5)}`;
    const candidate: CandidateProfile = {
      id,
      name: profile.name,
      title: req.role,
      department: req.department,
      level: req.level,
      seniority: req.seniority,
      skills: profile.skills || [...req.requiredSkills],
      bio: profile.bio || `Specialist security candidate with expertise in ${req.requiredSkills.join(', ')}.`,
      experienceYears: profile.experienceYears || 5,
      expectedWorkload: profile.expectedWorkload || 'Full-time offensive security operations',
      evaluations: [],
      hiringRequestId,
      status: 'candidate',
      createdAt: new Date().toISOString()
    };

    this.candidates.set(id, candidate);
    req.candidateIds.push(id);
    req.status = 'evaluation';
    req.updatedAt = new Date().toISOString();
    this.persist();

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'hr:candidate_sourced',
      timestamp: candidate.createdAt,
      message: `👤 Candidate Sourced for ${req.role}: ${candidate.name} (${candidate.skills.slice(0, 3).join(', ')})`,
      data: candidate
    });

    return candidate;
  }

  public getCandidate(id: string): CandidateProfile | undefined {
    return this.candidates.get(id);
  }

  public getCandidates(filter?: { department?: string; status?: string }): CandidateProfile[] {
    let list = Array.from(this.candidates.values());
    if (filter?.department) {
      list = list.filter(c => c.department.toLowerCase() === filter.department!.toLowerCase());
    }
    if (filter?.status) {
      list = list.filter(c => c.status === filter.status);
    }
    return list;
  }

  // --- Step 3 & 4: Candidate Evaluation & Lead Review ---
  public evaluateCandidate(params: {
    candidateId: string;
    evaluatorId: string;
    evaluatorName: string;
    evaluatorRole: RoleLevel | 'HR' | 'LEAD' | 'BOSS';
    criteria: {
      technicalProficiency: number;
      securityRigor: number;
      collaboration: number;
      adaptability: number;
    };
    notes: string;
    verdict?: 'recommend' | 'reject';
  }): CandidateEvaluation {
    const candidate = this.candidates.get(params.candidateId);
    if (!candidate) {
      throw new Error(`Candidate "${params.candidateId}" not found.`);
    }

    const c = params.criteria;
    const avgScore = Math.round(((c.technicalProficiency + c.securityRigor + c.collaboration + c.adaptability) / 4) * 10);
    const verdict = params.verdict || (avgScore >= 70 ? 'recommend' : 'reject');

    const evaluation: CandidateEvaluation = {
      evaluatorId: params.evaluatorId,
      evaluatorName: params.evaluatorName,
      evaluatorRole: params.evaluatorRole,
      criteria: c,
      score: avgScore,
      notes: params.notes,
      verdict,
      timestamp: new Date().toISOString()
    };

    candidate.evaluations.push(evaluation);
    candidate.overallScore = Math.round(
      candidate.evaluations.reduce((sum, e) => sum + e.score, 0) / candidate.evaluations.length
    );
    candidate.technicalRecommendation = candidate.overallScore >= 85
      ? 'strong_hire'
      : (candidate.overallScore >= 70 ? 'hire' : (candidate.overallScore >= 55 ? 'borderline' : 'reject'));
    candidate.status = 'evaluation';

    // Update parent requisition status
    if (candidate.hiringRequestId) {
      const req = this.requests.get(candidate.hiringRequestId);
      if (req) {
        req.selectedCandidateId = candidate.id;
        req.status = 'pending_approval';
        req.updatedAt = new Date().toISOString();
      }
    }

    this.persist();

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'hr:candidate_evaluated',
      timestamp: evaluation.timestamp,
      message: `📝 Candidate Evaluated: ${candidate.name} received score ${evaluation.score}/100 from ${params.evaluatorName} [Verdict: ${verdict.toUpperCase()}]`,
      data: { candidate, evaluation }
    });

    return evaluation;
  }

  // --- Step 5: Approval Policy Decision ---
  public approveRequisition(hiringRequestId: string, approverId: string, notes?: string): HiringRequest {
    return this.decideApproval({
      hiringRequestId,
      approverId,
      decision: 'approved',
      notes: notes || `Requisition approved by ${approverId}`
    });
  }

  public decideApproval(params: {
    hiringRequestId: string;
    candidateId?: string;
    decision: 'approved' | 'rejected';
    approverId: string;
    notes?: string;
  }): HiringRequest {
    const req = this.requests.get(params.hiringRequestId);
    if (!req) {
      throw new Error(`Hiring request "${params.hiringRequestId}" not found.`);
    }

    const candidateId = params.candidateId || req.selectedCandidateId || req.candidateIds[0];
    const candidate = candidateId ? this.candidates.get(candidateId) : undefined;

    req.approverId = params.approverId;
    req.approverDecision = params.decision;
    req.approverNotes = params.notes || `Decision registered by ${params.approverId}`;
    req.status = params.decision === 'approved' ? 'approved' : 'rejected';
    req.updatedAt = new Date().toISOString();

    if (candidate) {
      candidate.status = params.decision === 'approved' ? 'approved' : 'rejected';
    }

    this.persist();

    const eventType = params.decision === 'approved' ? 'hr:hiring_approved' : 'hr:hiring_rejected';
    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: eventType,
      timestamp: req.updatedAt,
      message: `${params.decision === 'approved' ? '✅' : '❌'} Hiring Requisition for ${req.role} ${params.decision.toUpperCase()} by ${params.approverId}: "${req.approverNotes}"`,
      data: { request: req, candidate }
    });

    return req;
  }

  // --- Step 6, 7 & 8: Employee Creation, Workstation Allocation, and Onboarding ---
  public hireCandidate(candidateId: string, options?: {
    provider?: 'gemini' | 'anthropic' | 'mock' | 'ollama' | 'openai' | 'opencode';
    model?: string;
    avatar?: string;
    reportsTo?: string;
  }): { agent: BaseAgent; onboarding: OnboardingPlan } {
    const candidate = this.candidates.get(candidateId);
    if (!candidate) {
      throw new Error(`Candidate "${candidateId}" not found.`);
    }

    if (candidate.status === 'hired') {
      throw new Error(`Candidate "${candidate.name}" has already been hired.`);
    }

    // Allocate 3D Workstation Coordinates based on Department Zone
    const workstation = this.allocateWorkstation(candidate.department);

    // Create authoritative agent profile in OrgChart
    const agent = this.org.hireAgent({
      name: candidate.name,
      title: candidate.title,
      department: candidate.department,
      level: candidate.level,
      seniority: candidate.seniority,
      avatar: options?.avatar || this.getDefaultAvatarForDept(candidate.department),
      skills: candidate.skills,
      systemPrompt: `You are ${candidate.name}, ${candidate.title} in the ${candidate.department} department at Agent Office on the Beach. You execute cybersecurity engagements with rigorous methodology and produce reproducible technical evidence.`,
      provider: options?.provider || 'gemini',
      model: options?.model || 'gemini-3.8-flash',
      reportsTo: options?.reportsTo,
      candidateId: candidate.id
    });

    // Create Onboarding Plan
    const onboarding: OnboardingPlan = {
      id: `onboard-${agent.profile.id}`,
      agentId: agent.profile.id,
      agentName: agent.profile.name,
      status: 'in_progress',
      checklist: [
        { item: 'Beachfront workstation & holographic monitor provisioned', completed: true, completedAt: new Date().toISOString() },
        { item: 'Offensive tool permissions & scope constraints acknowledged', completed: true, completedAt: new Date().toISOString() },
        { item: 'Peer introduction with Team Lead & Manager Ava', completed: true, completedAt: new Date().toISOString() },
        { item: 'Initial cybersecurity deliverable verification', completed: false }
      ],
      workstationAssigned: workstation,
      startedAt: new Date().toISOString()
    };

    // Update candidate and requisition status
    candidate.status = 'hired';
    if (candidate.hiringRequestId) {
      const req = this.requests.get(candidate.hiringRequestId);
      if (req) {
        req.status = 'fulfilled';
        req.hiredAgentId = agent.profile.id;
        req.updatedAt = new Date().toISOString();
      }
    }

    this.onboardingPlans.set(agent.profile.id, onboarding);
    this.persist();

    // Emit onboarding event
    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'agent:onboarding',
      timestamp: new Date().toISOString(),
      agentId: agent.profile.id,
      agentName: agent.profile.name,
      message: `🚀 Onboarding commenced for ${agent.profile.name}! Allocated workstation at Zone "${workstation.zone}" (${workstation.x.toFixed(1)}, ${workstation.z.toFixed(1)}).`,
      data: { agent: agent.profile, onboarding }
    });

    return { agent, onboarding };
  }

  public completeOnboarding(agentId: string): OnboardingPlan {
    const plan = this.onboardingPlans.get(agentId);
    if (!plan) {
      throw new Error(`Onboarding plan for agent "${agentId}" not found.`);
    }

    plan.status = 'completed';
    plan.checklist.forEach(item => {
      item.completed = true;
      if (!item.completedAt) item.completedAt = new Date().toISOString();
    });
    plan.completedAt = new Date().toISOString();

    const agent = this.org.getAgent(agentId);
    if (agent) {
      agent.profile.lifecycleStatus = 'active';
      agent.profile.availability = 'available';
      if (agent.profile.onboardingRecord) {
        agent.profile.onboardingRecord.completedAt = plan.completedAt;
      }
      this.org.updateAgent(agent.profile.id, {});
    }

    this.persist();

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'agent:onboarding_completed',
      timestamp: plan.completedAt,
      agentId,
      agentName: plan.agentName,
      message: `🎉 Onboarding certified complete! ${plan.agentName} is fully active on the cybersecurity roster and available for tasks.`,
      data: plan
    });

    return plan;
  }

  public getOnboardingPlan(agentId: string): OnboardingPlan | undefined {
    return this.onboardingPlans.get(agentId);
  }

  // --- Workstation Positioning Logic ---
  private allocateWorkstation(department: string): { deskId: string; x: number; z: number; zone: string } {
    const lower = department.toLowerCase();
    const existingCount = this.org.getAllAgents().length;
    const deskId = `desk-${existingCount + 1}`;

    if (lower.includes('sec') || lower.includes('pentest')) {
      // South Central & East Security Zone
      const col = existingCount % 3;
      const row = Math.floor(existingCount / 3);
      return { deskId, x: -3 + col * 3.5, z: 8 + row * 3.5, zone: 'Security Operations Red-Team Enclave' };
    } else if (lower.includes('research') || lower.includes('threat')) {
      // East Deck Threat Intel Pier
      const col = existingCount % 2;
      return { deskId, x: 12 + col * 3.5, z: 2 + (existingCount % 4) * 3, zone: 'Threat Intelligence East Wing' };
    } else if (lower.includes('hr') || lower.includes('recruit')) {
      // South Boardwalk Cabana
      return { deskId, x: 8, z: 12, zone: 'People & Culture Cabana' };
    } else {
      // West Deck Engineering & Automation Lab
      const col = existingCount % 2;
      return { deskId, x: -12 - col * 3.5, z: 2 + (existingCount % 4) * 3, zone: 'Automation & Systems Lab' };
    }
  }

  private getDefaultAvatarForDept(department: string): string {
    const lower = department.toLowerCase();
    if (lower.includes('sec')) return '🛡️';
    if (lower.includes('threat') || lower.includes('research')) return '🔬';
    if (lower.includes('eng')) return '⚡';
    if (lower.includes('hr')) return '🌴';
    if (lower.includes('qa')) return '🧪';
    return '💻';
  }
}
