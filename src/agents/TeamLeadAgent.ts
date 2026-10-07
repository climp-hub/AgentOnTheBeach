import { EventEmitter } from 'events';
import { BaseAgent } from './BaseAgent';
import { AgentProfile, SubTask, Task, TaskReview } from '../core/types';
import { WorkerAgent } from './WorkerAgent';

export class TeamLeadAgent extends BaseAgent {
  constructor(profile: AgentProfile, bus: EventEmitter) {
    super(profile, bus);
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

      // Attempt to parse JSON from response
      const jsonMatch = response.match(/\[\s*\{[\s\S]*\}\s*\]/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        this.setStatus('idle');
        return parsed;
      }
    } catch (e) {
      // Fallback if model did not return exact JSON
    }

    // Default robust breakdown fallback
    this.setStatus('idle');
    const primaryWorker = availableWorkers[0];
    const secondaryWorker = availableWorkers[1] || availableWorkers[0];

    return [
      {
        title: `Core Architecture & Implementation: ${task.title}`,
        description: `Implement the primary logic, functional specifications, and core deliverable for ${task.title}.`,
        workerId: primaryWorker ? primaryWorker.profile.id : 'worker-1'
      },
      {
        title: `Validation, Documentation & Quality Assurance: ${task.title}`,
        description: `Verify correctness, write tests, and document edge cases and operational procedures for ${task.title}.`,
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
1. Technical correctness and completeness.
2. Adherence to best practices.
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

