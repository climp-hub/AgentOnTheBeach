import { EventEmitter } from 'events';
import { BaseAgent } from './BaseAgent';
import { AgentProfile, Department, Task, TaskReview } from '../core/types';
import { TeamLeadAgent } from './TeamLeadAgent';

export class ManagerAgent extends BaseAgent {
  constructor(profile: AgentProfile, bus: EventEmitter) {
    super(profile, bus);
  }

  public async routeTaskToDepartment(task: Task, availableLeads: TeamLeadAgent[]): Promise<{ department: Department; leadId: string }> {
    this.setStatus('busy');
    this.emitEvent('agent:thought', `${this.profile.name} (Office Manager) is analyzing initiative "${task.title}" to assign department lead`, undefined, task.id);

    const prompt = `You are the General Manager / Executive in charge of the agent office.
New Task / Initiative: "${task.title}"
Description: "${task.description}"

Available Team Leads and Departments:
${availableLeads.map(l => `- Department: "${l.profile.department}", Lead: ${l.profile.name} (ID: ${l.profile.id})`).join('\n')}

Determine the single most appropriate department and lead to head this initiative.
Reply with JSON format:
{
  "department": "<department name>",
  "leadId": "<lead ID>"
}
Do not include extra markdown.`;

    try {
      const response = await this.provider.generate(prompt, {
        systemPrompt: this.profile.systemPrompt
      });
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (parsed.department && parsed.leadId) {
          this.setStatus('idle');
          return parsed;
        }
      }
    } catch (e) {
      // Fallback
    }

    this.setStatus('idle');
    // Default fallback to first lead
    const fallbackLead = availableLeads[0];
    return {
      department: fallbackLead ? fallbackLead.profile.department : 'Engineering',
      leadId: fallbackLead ? fallbackLead.profile.id : 'lead-eng'
    };
  }

  public async reviewFinalDeliverable(task: Task, fullDeliverable: string, leadReview: TaskReview): Promise<TaskReview> {
    this.setStatus('reviewing');
    this.emitEvent('task:reviewed', `${this.profile.name} (Office Manager) is conducting executive sign-off for task: "${task.title}"`, undefined, task.id);

    const prompt = `As the Office General Manager, you are reviewing the final deliverable for:
Task: ${task.title}
Department: ${task.department}
Team Lead Review: ${leadReview.feedback}

Deliverable:
${fullDeliverable.slice(0, 2000)}

Provide your executive assessment and sign-off decision:
Verdict: [APPROVED or REJECTED]
Executive Notes: [High-level synthesis and business value impact]`;

    const response = await this.provider.generate(prompt, {
      systemPrompt: this.profile.systemPrompt
    });

    const isApproved = !response.toLowerCase().includes('verdict: rejected');

    const review: TaskReview = {
      reviewerId: this.profile.id,
      reviewerName: this.profile.name,
      reviewerRole: 'MANAGER',
      status: isApproved ? 'approved' : 'rejected',
      feedback: response,
      timestamp: new Date().toISOString()
    };

    this.setStatus('idle');
    return review;
  }

  public async conductStandupSpeech(agenda: string, departmentUpdates: Array<{ department: string; update: string }>): Promise<string> {
    const prompt = `You are the Office Manager leading the office standup.
Agenda: ${agenda}
Updates from team leads:
${departmentUpdates.map(u => `[${u.department}]: ${u.update}`).join('\n')}

Deliver a concise closing message to the company (2-3 sentences), summarizing team focus and congratulating high performers.`;

    return await this.provider.generate(prompt, {
      systemPrompt: this.profile.systemPrompt
    });
  }
}

