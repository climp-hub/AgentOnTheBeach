import { EventEmitter } from 'events';
import { AgentProfile, AgentStatus, OfficeEvent, AgentVitals } from '../core/types';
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

    // Phase 6: Initialize Agent Vitals
    this.profile.vitals = {
      energy: 95,
      focus: 90,
      stress: 15,
      mood: 'happy',
      productivity: 1.15,
      consecutiveWorkMinutes: 0,
      totalWorkMinutesToday: 0,
      totalBreakMinutesToday: 0,
      lastBreakActivity: 'Morning arrival at Beach HQ',
      ...(profile.vitals || {})
    };
  }

  public getVitals(): AgentVitals {
    return this.profile.vitals!;
  }

  public setVitals(vitals: Partial<AgentVitals>): void {
    if (!this.profile.vitals) return;
    Object.assign(this.profile.vitals, vitals);
    this.recalculateMoodAndProductivity();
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
    if (this.profile.vitals) {
      const v = this.profile.vitals;
      prompt += `\n\n[Current Agent Vitals & Cognitive Energy]:
Energy: ${Math.round(v.energy)}/100, Focus: ${Math.round(v.focus)}/100, Stress: ${Math.round(v.stress)}/100, Mood: ${v.mood.toUpperCase()}, Current Pace: ${v.productivity}x.
${v.energy < 25 ? 'You are exhausted and fatigued; reflect weariness and a desire to take a coffee or beach break.' : ''}
${v.stress > 75 ? 'You are under heavy stress; prioritize urgent essentials over extensive prose.' : ''}
${v.mood === 'ecstatic' || v.mood === 'happy' ? 'You are feeling refreshed and thriving in the beach office.' : ''}`;
    }
    return prompt;
  }

  public tickVitals(deltaMinutes: number, workdayPhase?: string): void {
    if (!this.profile.vitals) return;
    const v = this.profile.vitals;
    const status = this.profile.status;
    const p = this.profile.personality;
    const discipline = p?.traits.discipline || 7;
    const patience = p?.traits.patience || 7;

    if (status === 'busy' || status === 'reviewing') {
      v.consecutiveWorkMinutes += deltaMinutes;
      v.totalWorkMinutesToday += deltaMinutes;

      // Energy burn accelerates as consecutive work stretches
      const fatigueFactor = v.consecutiveWorkMinutes > 90 ? 1.5 : (v.consecutiveWorkMinutes > 45 ? 1.2 : 1.0);
      const energyDrain = deltaMinutes * 0.45 * fatigueFactor;
      v.energy = Math.max(0, Math.min(100, Math.round((v.energy - energyDrain) * 10) / 10));

      // Stress increases during sustained execution, moderated by patience
      const stressGrowth = deltaMinutes * 0.35 * ((11 - patience) / 6);
      v.stress = Math.max(0, Math.min(100, Math.round((v.stress + stressGrowth) * 10) / 10));

      // Focus diminishes with fatigue
      if (v.energy < 40) {
        v.focus = Math.max(10, Math.min(100, Math.round((v.focus - deltaMinutes * 0.5) * 10) / 10));
      } else {
        // High discipline preserves focus
        v.focus = Math.max(20, Math.min(100, Math.round((v.focus + (discipline - 6) * 0.08 * deltaMinutes) * 10) / 10));
      }

      // Autonomous break choice: if exhausted or overloaded, agent chooses a break
      if (v.energy <= 20 || v.stress >= 85) {
        const spot = p?.preferredHangout || 'tiki_bar';
        const drink = p?.favoriteDrink || 'coconut';
        this.setStatus('chilling');
        v.lastBreakActivity = `Break at ${spot.replace('_', ' ')} enjoying a ${drink}`;
        this.emitEvent('agent:status_changed', `🧘 ${this.profile.name} reached fatigue threshold (Energy: ${Math.round(v.energy)}%, Stress: ${Math.round(v.stress)}%) and stepped away to the ${spot.replace('_', ' ')} for a ${drink}.`, {
          vitals: { ...v },
          action: 'autonomous_break',
          spot,
          drink
        });
      }
    } else if (status === 'chilling') {
      v.totalBreakMinutesToday += deltaMinutes;
      v.consecutiveWorkMinutes = 0;

      // Beach relaxation: Rapid energy and stress recovery
      const spotBoost = (workdayPhase === 'LUNCH' || workdayPhase === 'SUNSET_LOUNGE') ? 1.4 : 1.1;
      const energyGain = deltaMinutes * 1.2 * spotBoost;
      v.energy = Math.max(0, Math.min(100, Math.round((v.energy + energyGain) * 10) / 10));

      const stressRelief = deltaMinutes * 1.6 * spotBoost;
      v.stress = Math.max(0, Math.min(100, Math.round((v.stress - stressRelief) * 10) / 10));

      // Focus refreshes
      v.focus = Math.max(20, Math.min(100, Math.round((v.focus + deltaMinutes * 0.9) * 10) / 10));

      // Autonomous recovery trigger: return to workstation when refreshed (unless scheduled lunch/sunset/night)
      if (v.energy >= 75 && v.stress <= 30 && workdayPhase !== 'LUNCH' && workdayPhase !== 'SUNSET_LOUNGE' && workdayPhase !== 'NIGHT_REST') {
        this.setStatus('idle');
        this.emitEvent('agent:status_changed', `⚡ ${this.profile.name} recharged fully (Energy: ${Math.round(v.energy)}%, Stress: ${Math.round(v.stress)}%) and returned to workstation.`, {
          vitals: { ...v },
          action: 'autonomous_resume'
        });
      }
    } else if (status === 'in_meeting') {
      v.consecutiveWorkMinutes += deltaMinutes;
      const sociability = p?.traits.sociability || 6;
      const stressDelta = (7 - sociability) * 0.15 * deltaMinutes;
      v.stress = Math.max(0, Math.min(100, Math.round((v.stress + stressDelta) * 10) / 10));
      v.energy = Math.max(0, Math.min(100, Math.round((v.energy - deltaMinutes * 0.25) * 10) / 10));
    } else {
      // Idle at desk: mild passive recovery
      v.consecutiveWorkMinutes = 0;
      v.energy = Math.max(0, Math.min(100, Math.round((v.energy + deltaMinutes * 0.2) * 10) / 10));
      v.stress = Math.max(0, Math.min(100, Math.round((v.stress - deltaMinutes * 0.25) * 10) / 10));
      v.focus = Math.max(20, Math.min(100, Math.round((v.focus + deltaMinutes * 0.15) * 10) / 10));
    }

    this.recalculateMoodAndProductivity();
  }

  public recalculateMoodAndProductivity(): void {
    if (!this.profile.vitals) return;
    const v = this.profile.vitals;
    const p = this.profile.personality;
    const discipline = p?.traits.discipline || 7;

    // Mood spectrum
    if (v.stress >= 85 || v.energy <= 15) {
      v.mood = 'burned_out';
    } else if (v.energy <= 25) {
      v.mood = 'exhausted';
    } else if (v.stress >= 70) {
      v.mood = 'stressed';
    } else if (v.energy >= 75 && v.stress <= 25) {
      v.mood = 'ecstatic';
    } else if (v.energy >= 50 && v.stress <= 45) {
      v.mood = 'happy';
    } else {
      v.mood = 'neutral';
    }

    // Productivity multiplier: combines energy, focus, low stress, and discipline
    const energyWeight = (v.energy / 100) * 0.45;
    const focusWeight = (v.focus / 100) * 0.35;
    const stressPenalty = (v.stress / 100) * 0.30;
    const disciplineFactor = (discipline / 7);

    const rawProductivity = (energyWeight + focusWeight + (0.3 - stressPenalty)) * disciplineFactor;
    v.productivity = Math.max(0.2, Math.min(1.8, Math.round(rawProductivity * 100) / 100));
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

