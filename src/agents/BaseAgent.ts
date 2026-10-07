import { EventEmitter } from 'events';
import { AgentProfile, AgentStatus, OfficeEvent } from '../core/types';
import { ILlmProvider } from '../providers/ILlmProvider';
import { ProviderFactory } from '../providers/ProviderFactory';

export abstract class BaseAgent {
  public profile: AgentProfile;
  protected provider: ILlmProvider;
  protected bus: EventEmitter;

  constructor(profile: AgentProfile, bus: EventEmitter) {
    this.profile = profile;
    this.bus = bus;
    this.provider = ProviderFactory.getProvider(profile.provider, profile.model);
  }

  public setStatus(status: AgentStatus): void {
    const prev = this.profile.status;
    this.profile.status = status;
    this.emitEvent('agent:status_changed', `${this.profile.name} (${this.profile.title}) changed status from ${prev} to ${status}`, {
      status,
      prev
    });
  }

  public setModel(providerType: 'mock' | 'ollama' | 'openai' | 'opencode', modelName: string): void {
    this.profile.provider = providerType;
    this.profile.model = modelName;
    this.provider = ProviderFactory.getProvider(providerType, modelName);
  }

  protected emitEvent(type: OfficeEvent['type'], message: string, data?: any, taskId?: string): void {
    const event: OfficeEvent = {
      id: Math.random().toString(36).substring(2, 9),
      type,
      timestamp: new Date().toISOString(),
      agentId: this.profile.id,
      agentName: this.profile.name,
      taskId,
      message,
      data
    };
    this.bus.emit('office_event', event);
  }

  public async think(prompt: string): Promise<string> {
    this.emitEvent('agent:thought', `${this.profile.name} is thinking: "${prompt.slice(0, 100)}..."`);
    return await this.provider.generate(prompt, {
      systemPrompt: this.profile.systemPrompt
    });
  }

  public async speakInMeeting(meetingContext: string): Promise<string> {
    this.setStatus('in_meeting');
    const prompt = `You are attending an office meeting. Meeting context and agenda:\n${meetingContext}\n\nProvide your concise update or feedback according to your role (${this.profile.title}) in the ${this.profile.department} department. Keep it professional, crisp, and under 3 sentences.`;
    const response = await this.provider.generate(prompt, {
      systemPrompt: this.profile.systemPrompt
    });
    this.setStatus('idle');
    return response;
  }
}

