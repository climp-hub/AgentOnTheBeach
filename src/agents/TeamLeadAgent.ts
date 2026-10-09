import { EventEmitter } from 'events';
import { BaseAgent } from './BaseAgent';
import { 
  AgentProfile, 
  SubTask, 
  Task, 
  TaskReview, 
  SecurityEngagement, 
  TaskPriority 
} from '../core/types';
import { WorkerAgent } from './WorkerAgent';

export interface PlannedEngagementTask {
  title: string;
  description: string;
  priority: TaskPriority;
  assignedWorkerId: string;
  dependencyIndex?: number; // index of prerequisite task in this plan
  acceptanceCriteria: string[];
}

export interface CapacityAssessmentResult {
  hasSufficientCapacity: boolean;
  qualifiedWorkerIds: string[];
  missingSkills: string[];
  recommendation: 'proceed' | 'request_cross_department_support' | 'recommend_recruitment';
  notes: string;
}

export class TeamLeadAgent extends BaseAgent {
  constructor(profile: AgentProfile, bus: EventEmitter) {
    super(profile, bus);
  }

  public assessCapacityAndSkills(requiredSkills: string[], availableWorkers: WorkerAgent[]): CapacityAssessmentResult {
    const qualified: string[] = [];
    const missing: string[] = [];

    for (const skill of requiredSkills) {
      const match = availableWorkers.find(w => 
        w.profile.skills.some(s => s.toLowerCase().includes(skill.toLowerCase()) || skill.toLowerCase().includes(s.toLowerCase()))
      );
      if (match) {
        if (!qualified.includes(match.profile.id)) qualified.push(match.profile.id);
      } else {
        if (!missing.includes(skill)) missing.push(skill);
      }
    }

    if (missing.length === 0 && availableWorkers.length > 0) {
      return {
        hasSufficientCapacity: true,
        qualifiedWorkerIds: qualified,
        missingSkills: [],
        recommendation: 'proceed',
        notes: `Department has sufficient qualified specialist capacity across: ${requiredSkills.join(', ')}.`
      };
    }

    if (availableWorkers.length === 0) {
      return {
        hasSufficientCapacity: false,
        qualifiedWorkerIds: [],
        missingSkills: requiredSkills,
        recommendation: 'recommend_recruitment',
        notes: `Zero available specialist workers in ${this.profile.department}. Recruitment recommended immediately.`
      };
    }

    return {
      hasSufficientCapacity: false,
      qualifiedWorkerIds: qualified,
      missingSkills: missing,
      recommendation: 'request_cross_department_support',
      notes: `Specialist skill gap detected in ${missing.join(', ')}. Recommend cross-department delegation or targeted recruitment.`
    };
  }

  public planEngagementTasks(engagement: SecurityEngagement, availableWorkers: WorkerAgent[]): PlannedEngagementTask[] {
    const defaultWorker = availableWorkers[0]?.profile.id || 'worker-unassigned';
    const targetsSummary = engagement.scope.targets.join(', ');

    return [
      {
        title: `Reconnaissance & Asset Mapping: ${engagement.name}`,
        description: `Perform passive discovery, DNS/TLS metadata enumeration, and verify in-scope asset boundaries for [${targetsSummary}]. Exclude: [${engagement.scope.exclusions.join(', ') || 'None'}].`,
        priority: engagement.priority,
        assignedWorkerId: availableWorkers[0]?.profile.id || defaultWorker,
        acceptanceCriteria: [
          'All reachable in-scope hosts verified against scope targets',
          'Passive DNS and TLS metadata collected without active probes',
          'Zero requests sent to excluded domains'
        ]
      },
      {
        title: `Web & API Security Assessment: ${engagement.name}`,
        description: `Map endpoints, inspect authentication boundaries, evaluate parameter validation, and analyze API logic on verified assets.`,
        priority: engagement.priority,
        assignedWorkerId: availableWorkers[1]?.profile.id || availableWorkers[0]?.profile.id || defaultWorker,
        dependencyIndex: 0, // Depends on Task 0 (Recon)
        acceptanceCriteria: [
          'Endpoint inventory mapped from recon assets',
          'Authentication token expiry and boundary checks executed',
          'Reproducible evidence recorded with HTTP requests/responses'
        ]
      },
      {
        title: `Independent QA & Severity Validation: ${engagement.name}`,
        description: `Independently validate candidate findings, verify CVSS score calculation, test reproducibility, and audit false positives.`,
        priority: engagement.priority,
        assignedWorkerId: availableWorkers[2]?.profile.id || availableWorkers[0]?.profile.id || defaultWorker,
        dependencyIndex: 1, // Depends on Task 1 (Security Assessment)
        acceptanceCriteria: [
          'Finding author is NOT the reviewer (independent peer review enforced)',
          'CVSS severity scoring matches reproducible evidence',
          'Technical remediation recommendations verified'
        ]
      },
      {
        title: `Executive Client Deliverable & Remediation Report: ${engagement.name}`,
        description: `Compile comprehensive evidence-backed cybersecurity report, Executive Summary, Technical Findings with proof-of-concept, and actionable remediation roadmap.`,
        priority: engagement.priority,
        assignedWorkerId: this.profile.id, // Lead coordinates deliverable
        dependencyIndex: 2, // Depends on Task 2 (QA Validation)
        acceptanceCriteria: [
          'Executive Summary clearly describes risk posture',
          'Technical findings include raw verifiable proof-of-concept evidence',
          'Remediation guide ready for client CISO presentation'
        ]
      }
    ];
  }

  public async planSubtasks(task: Task, availableWorkers: WorkerAgent[]): Promise<Array<{ title: string; description: string; workerId: string }>> {
    this.setStatus('busy');
    this.emitEvent('agent:thought', `${this.profile.name} (Team Lead) is breaking down task "${task.title}" for department ${this.profile.department}`, undefined, task.id);

    const workerListText = availableWorkers
      .map(w => `- ID: ${w.profile.id}, Name: ${w.profile.name}, Title: ${w.profile.title}, Skills: ${w.profile.skills.join(', ')}`)
      .join('\n');

    const prompt = `As the Team Lead for ${this.profile.department}, decompose the following task into 2 targeted subtasks for your team.

Task: ${task.title}
Description: ${task.description}

Available Workers:
${workerListText}

Return a valid JSON array of objects with fields:
- "title": concise subtask title
- "description": specific instructions for the worker
- "workerId": ID of the best worker for this subtask (must match one of the available worker IDs above)

Do not include any extra markdown formatting or prose, just the JSON array.`;

    try {
      const response = await this.provider.generate(prompt, {
        systemPrompt: this.getEffectiveSystemPrompt()
      });

      const jsonMatch = response.match(/\[\s*\{[\s\S]*\}\s*\]/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        this.setStatus('idle');
        return parsed;
      }
    } catch (e) {
      // Fallback
    }

    this.setStatus('idle');
    const primaryWorker = availableWorkers[0];
    const secondaryWorker = availableWorkers[1] || availableWorkers[0];

    return [
      {
        title: `Core Tactical Execution: ${task.title}`,
        description: `Execute the primary security logic, tooling scans, and evidence collection for ${task.title}.`,
        workerId: primaryWorker ? primaryWorker.profile.id : 'worker-1'
      },
      {
        title: `Validation & Proof Verification: ${task.title}`,
        description: `Verify technical findings, ensure zero false positives, and document reproducible evidence for ${task.title}.`,
        workerId: secondaryWorker ? secondaryWorker.profile.id : (primaryWorker ? primaryWorker.profile.id : 'worker-1')
      }
    ];
  }

  public async reviewDeliverable(task: Task, deliverableContent: string): Promise<TaskReview> {
    this.setStatus('reviewing');
    this.emitEvent('task:reviewed', `${this.profile.name} (Team Lead) is reviewing deliverable for task: "${task.title}"`, undefined, task.id);

    const prompt = `You are reviewing work submitted by specialist workers for task "${task.title}".
Deliverable Content:
${deliverableContent.slice(0, 1500)}

Evaluate:
1. Technical correctness and reproducibility of evidence.
2. Scope compliance and zero-defect quality.
3. Readiness for Manager signoff.

Provide your review verdict. Format:
Verdict: [APPROVED or CHANGES_REQUESTED]
Feedback: [Your actionable feedback and recommendations]`;

    const response = await this.provider.generate(prompt, {
      systemPrompt: this.getEffectiveSystemPrompt()
    });

    const isApproved = !response.toLowerCase().includes('changes_requested') && !response.toLowerCase().includes('verdict: rejected');

    const review: TaskReview = {
      reviewerId: this.profile.id,
      reviewerName: this.profile.name,
      reviewerRole: 'TEAM_LEAD',
      status: isApproved ? 'approved' : 'changes_requested',
      feedback: response,
      timestamp: new Date().toISOString()
    };

    this.setStatus('idle');
    return review;
  }
}
