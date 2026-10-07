import { EventEmitter } from 'events';
import { BaseAgent } from './BaseAgent';
import { AgentProfile, SubTask, Task } from '../core/types';

export class WorkerAgent extends BaseAgent {
  constructor(profile: AgentProfile, bus: EventEmitter) {
    super(profile, bus);
  }

  public async executeSubtask(task: Task, subtask: SubTask): Promise<string> {
    this.setStatus('busy');
    this.emitEvent('task:progress', `${this.profile.name} started working on subtask: "${subtask.title}"`, { subtaskId: subtask.id }, task.id);

    const prompt = `You are assigned a specific subtask within project: "${task.title}".
Department: ${task.department}
Subtask Title: ${subtask.title}
Subtask Instructions: ${subtask.description}
Parent Task Description: ${task.description}

Provide your detailed, production-quality implementation, findings, or test results. Include code, structured data, or reports where relevant.`;

    const result = await this.provider.generate(prompt, {
      systemPrompt: this.profile.systemPrompt
    });

    this.emitEvent('task:progress', `${this.profile.name} completed subtask: "${subtask.title}"`, { subtaskId: subtask.id }, task.id);
    this.setStatus('idle');
    return result;
  }

  public async executeDirectTask(task: Task): Promise<string> {
    this.setStatus('busy');
    this.emitEvent('task:progress', `${this.profile.name} is executing task: "${task.title}"`, undefined, task.id);

    const prompt = `Task: ${task.title}
Department: ${task.department}
Priority: ${task.priority}
Description: ${task.description}

As a specialist ${this.profile.title}, carry out this task thoroughly and generate the complete deliverable.`;

    const deliverable = await this.provider.generate(prompt, {
      systemPrompt: this.profile.systemPrompt
    });

    this.setStatus('idle');
    return deliverable;
  }
}

