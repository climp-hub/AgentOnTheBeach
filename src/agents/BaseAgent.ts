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

  public getEffectiveSystemPrompt(): string {
    let prompt = this.profile.systemPrompt;
    if (this.profile.personality) {
      const p = this.profile.personality;
      prompt += `\n\n[Personality & Behavioral Traits]:
Archetype: ${p.archetype}
Summary: ${p.summary}
Trait Spectrum (1-10): Curiosity=${p.traits.curiosity}/10, Sociability=${p.traits.sociability}/10, Risk-Tolerance=${p.traits.riskTolerance}/10, Discipline=${p.traits.discipline}/10, Creativity=${p.traits.creativity}/10, Patience=${p.traits.patience}/10.
Personal Quirk: ${p.quirk}
Preferred Spot: ${p.preferredHangout} (enjoys ${p.favoriteDrink}).
Naturally reflect these behavioral traits and tone in your thinking, recommendations, problem solving, and work execution.`;
    }
    return prompt;
  }

  public async think(prompt: string): Promise<string> {
    this.emitEvent('agent:thought', `${this.profile.name} is thinking: "${prompt.slice(0, 100)}..."`);
    return await this.provider.generate(prompt, {
      systemPrompt: this.getEffectiveSystemPrompt()
    });
  }

  public async speakInMeeting(meetingContext: string): Promise<string> {
    this.setStatus('in_meeting');
    const prompt = `You are attending an office meeting. Meeting context and agenda:\n${meetingContext}\n\nProvide your concise update or feedback according to your role (${this.profile.title}) in the ${this.profile.department} department. Keep it professional, crisp, and under 3 sentences.`;
    const response = await this.provider.generate(prompt, {
      systemPrompt: this.getEffectiveSystemPrompt()
    });
    this.setStatus('idle');
    return response;
  }
}

