import { EventEmitter } from 'events';
import { AgentProfile, AgentStatus, OfficeEvent, AgentVitals, AgentRoutineState, AgentActivityType, RoutineDestination } from '../core/types';
import { ILlmProvider } from '../providers/ILlmProvider';
import { ProviderFactory } from '../providers/ProviderFactory';
import { ProviderType, AgentModelConfig, getModelConfig } from '../core/models';
import { ModelPersistence } from '../core/ModelPersistence';

export abstract class BaseAgent {
  public profile: AgentProfile;
  protected provider: ILlmProvider;
  protected bus: EventEmitter;

  constructor(profile: AgentProfile, bus: EventEmitter) {
    this.profile = profile;
    this.bus = bus;

    // Restore persisted model choice if available
    const persisted = ModelPersistence.get(profile.id);
    if (persisted) {
      this.profile.provider = persisted.provider;
      this.profile.model = persisted.model;
    }

    this.provider = ProviderFactory.getProvider(this.profile.provider, this.profile.model, undefined, this.bus);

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

    // Phase 7: Initialize Autonomous Daily Routine
    this.profile.routine = {
      currentActivity: 'working_at_desk',
      activityReason: 'Standard morning workstation shift',
      destination: 'workstation',
      activityStartedAt: new Date().toISOString(),
      ...(profile.routine || {})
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

  public getRoutine(): AgentRoutineState {
    return this.profile.routine!;
  }

  public setRoutine(routine: Partial<AgentRoutineState> | AgentRoutineState): void {
    if (!this.profile.routine) {
      this.profile.routine = routine as AgentRoutineState;
    } else {
      Object.assign(this.profile.routine, routine);
    }
    const r = this.profile.routine;
    this.emitEvent('agent:status_changed', `🧭 ${this.profile.name} routine: ${r.currentActivity.replace('_', ' ').toUpperCase()} -> ${r.destination.replace('_', ' ').toUpperCase()} (${r.activityReason})`, {
      routine: r,
      action: 'routine_shift',
      destination: r.destination,
      activity: r.currentActivity
    });
  }

  public setActivity(activity: AgentActivityType, reason: string, destination: RoutineDestination): void {
    this.setRoutine({
      currentActivity: activity,
      activityReason: reason,
      destination,
      activityStartedAt: new Date().toISOString()
    });
  }

  public setStatus(status: AgentStatus): void {
    const prev = this.profile.status;
    this.profile.status = status;
    this.emitEvent('agent:status_changed', `${this.profile.name} (${this.profile.title}) changed status from ${prev} to ${status}`, {
      status,
      prev
    });
  }

  public setModel(providerType: ProviderType, modelName: string): void {
    const prevProvider = this.profile.provider;
    const prevModel = this.profile.model;
    this.profile.provider = providerType;
    this.profile.model = modelName;
    this.provider = ProviderFactory.getProvider(providerType, modelName, undefined, this.bus);

    // Persist choice to disk
    ModelPersistence.save(this.profile.id, providerType, modelName);

    const config = getModelConfig(modelName);

    // Emit live event stream and WebSocket notification
    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'agent:model_changed',
      timestamp: new Date().toISOString(),
      agentId: this.profile.id,
      message: `🧠 ${this.profile.name} (${this.profile.title}) switched reasoning model to ${config.displayName} [${providerType.toUpperCase()}]`,
      data: {
        agentId: this.profile.id,
        agentName: this.profile.name,
        prevProvider,
        prevModel,
        provider: providerType,
        model: modelName,
        displayName: config.displayName,
        badge: config.badge,
        timestamp: new Date().toISOString()
      }
    });

    this.bus.emit('agent:model_changed', {
      agentId: this.profile.id,
      agentName: this.profile.name,
      provider: providerType,
      model: modelName,
      displayName: config.displayName,
      badge: config.badge,
      timestamp: new Date().toISOString()
    });
  }

  public setCustomProvider(provider: ILlmProvider): void {
    this.provider = provider;
  }

  public setProvider(provider: ILlmProvider): void {
    this.provider = provider;
  }

  public getModelConfig(): AgentModelConfig {
    return getModelConfig(this.profile.model);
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
      v.energy = Math.max(0, Math.min(100, Math.round((v.energy - energyDrain) * 100) / 100));

      // Stress increases during sustained execution, moderated by patience
      const stressGrowth = deltaMinutes * 0.35 * ((11 - patience) / 6);
      v.stress = Math.max(0, Math.min(100, Math.round((v.stress + stressGrowth) * 100) / 100));

      // Focus diminishes with fatigue
      if (v.energy < 40) {
        v.focus = Math.max(10, Math.min(100, Math.round((v.focus - deltaMinutes * 0.5) * 100) / 100));
      } else {
        // High discipline preserves focus
        v.focus = Math.max(20, Math.min(100, Math.round((v.focus + (discipline - 6) * 0.08 * deltaMinutes) * 100) / 100));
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
      v.energy = Math.max(0, Math.min(100, Math.round((v.energy + energyGain) * 100) / 100));

      const stressRelief = deltaMinutes * 1.6 * spotBoost;
      v.stress = Math.max(0, Math.min(100, Math.round((v.stress - stressRelief) * 100) / 100));

      // Focus refreshes
      v.focus = Math.max(20, Math.min(100, Math.round((v.focus + deltaMinutes * 0.9) * 100) / 100));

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
      v.stress = Math.max(0, Math.min(100, Math.round((v.stress + stressDelta) * 100) / 100));
      v.energy = Math.max(0, Math.min(100, Math.round((v.energy - deltaMinutes * 0.25) * 100) / 100));
    } else {
      // Idle at desk: mild passive recovery
      v.consecutiveWorkMinutes = 0;
      v.energy = Math.max(0, Math.min(100, Math.round((v.energy + deltaMinutes * 0.2) * 100) / 100));
      v.stress = Math.max(0, Math.min(100, Math.round((v.stress - deltaMinutes * 0.25) * 100) / 100));
      v.focus = Math.max(20, Math.min(100, Math.round((v.focus + deltaMinutes * 0.15) * 100) / 100));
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

  public evaluateDailyRoutine(
    scheduleState: { hour: number; minute: number; phase: string; dayPhase: string },
    activeTasks: Array<{ id: string; title: string; department: string; status: string; priority: string; assignedWorkerId?: string; assignedLeadId?: string }> = []
  ): AgentRoutineState {
    const v = this.profile.vitals!;
    const p = this.profile.personality;
    const dept = this.profile.department;
    const isLead = this.profile.level === 'TEAM_LEAD';
    const isManager = this.profile.level === 'MANAGER' || this.profile.level === 'EXECUTIVE';

    // Check personal active task assignment
    const myActiveTask = activeTasks.find(t => 
      t.status !== 'completed' && (
        t.assignedWorkerId === this.profile.id || 
        t.assignedLeadId === this.profile.id ||
        (isManager && t.status === 'review_by_manager') ||
        (isLead && t.department === dept)
      )
    );

    const hasUrgentTask = Boolean(myActiveTask && (myActiveTask.priority === 'urgent' || myActiveTask.priority === 'high'));
    const isActivelyWorking = this.profile.status === 'busy' || this.profile.status === 'reviewing';
    const isInMeeting = this.profile.status === 'in_meeting';
    const isAuthorizedBreak = this.profile.status === 'chilling';

    let nextActivity: AgentActivityType = 'working_at_desk';
    let destination: RoutineDestination = 'workstation';
    let reason = 'Executing workstation responsibilities';

    // =========================================================================
    // Behaviour Model Priority Evaluation
    // =========================================================================

    // 1. Attending an active meeting: remain in meeting room, stationary / seated
    if (isInMeeting) {
      nextActivity = 'collaborating';
      destination = 'meeting_room';
      reason = 'Attending authorized project review or team consultation in meeting room';
    }
    // 2. Urgent / High-priority task: continue working at workstation even outside normal hours
    else if (hasUrgentTask) {
      nextActivity = 'working_at_desk';
      destination = 'workstation';
      reason = `Priority execution on initiative "${myActiveTask!.title}"`;
    }
    // 3. Actively working on an active task: stay at assigned workstation and sit
    else if (isActivelyWorking && myActiveTask) {
      nextActivity = 'working_at_desk';
      destination = 'workstation';
      reason = `Executing active task "${myActiveTask.title}" at workstation`;
    }
    // 4. Active social conversation with colleague: maintain conversation
    else if (this.profile.routine?.currentActivity === 'socializing' && this.profile.routine?.targetPartnerId) {
      nextActivity = 'socializing';
      destination = this.profile.routine.destination || 'collab_table';
      reason = this.profile.routine.activityReason || 'Engaging in collaborative discussion with colleague';
    }
    // 5. Active volleyball match: maintain position on court
    else if (this.profile.routine?.currentActivity === 'playing_volleyball' || (this.profile.routine?.destination === 'volleyball' && this.profile.status === 'chilling')) {
      nextActivity = this.profile.routine?.currentActivity === 'playing_volleyball' ? 'playing_volleyball' : 'taking_break';
      destination = 'volleyball';
      reason = this.profile.routine?.activityReason || 'Participating in beach volleyball match';
    }
    // 6. Authorized break or vital fatigue/overload: walk to break location and settle
    else if (isAuthorizedBreak || v.energy <= 20 || v.stress >= 85) {
      const preferred = p?.preferredHangout;
      const defaultSpot: RoutineDestination = (preferred === 'volleyball' ? 'volleyball' : (preferred === 'campfire' ? 'campfire' : (preferred === 'pier' ? 'pier_edge' : 'tiki_bar')));
      // Preserve current break destination if already on break to prevent hopping between spots
      const prevDest = this.profile.routine?.destination;
      const isBreakDest = prevDest === 'tiki_bar' || prevDest === 'campfire' || prevDest === 'volleyball' || prevDest === 'pier_edge';
      destination = (isBreakDest && this.profile.routine?.currentActivity === 'taking_break') ? prevDest : defaultSpot;
      nextActivity = 'taking_break';
      reason = `Fatigue recharge (Energy: ${Math.round(v.energy)}%, Stress: ${Math.round(v.stress)}%). Resting at ${destination.replace('_', ' ')}`;
    }
    // 5. Normal Workday Schedule Transitions (when available / waiting for tasks)
    else {
      const totalMinutes = scheduleState.hour * 60 + scheduleState.minute;

      if (scheduleState.phase === 'STANDUP') {
        nextActivity = 'collaborating';
        destination = 'pier_standup';
        reason = 'Attending morning all-hands standup on ocean pier circle';
      } else if (scheduleState.phase === 'LUNCH') {
        nextActivity = 'eating_lunch';
        destination = (p?.preferredHangout === 'volleyball' ? 'volleyball' : 'tiki_bar');
        reason = 'Lunch hour break at the beachfront Tiki Bar & picnic tables';
      } else if (scheduleState.phase === 'SUNSET_LOUNGE') {
        nextActivity = 'socializing';
        destination = 'campfire';
        reason = `Golden hour sunset lounge at the campfire with ${p?.favoriteDrink || 'cold drinks'}`;
      } else if (scheduleState.phase === 'NIGHT_REST') {
        if (totalMinutes >= 5 * 60 && totalMinutes < 9 * 60) {
          nextActivity = 'arriving';
          destination = 'workstation';
          reason = 'Arrived at Beach HQ via morning ocean shuttle, setting up workstation';
        } else {
          nextActivity = 'resting_night';
          destination = 'campfire';
          reason = 'Office closed for night rest. Stargazing by the quiet campfire';
        }
      } else if (totalMinutes < 9 * 60) {
        // Dawn arrival before official workday
        nextActivity = 'arriving';
        destination = 'workstation';
        reason = 'Arrived at Beach HQ via morning ocean shuttle, setting up workstation';
      } else if (scheduleState.phase === 'REVIEW_QA') {
        if (dept === 'Quality & Testing' || isLead) {
          nextActivity = 'reviewing_deliverable';
          destination = 'collab_table';
          reason = 'Supervisory review and automated test audit session at the cabana table';
        } else if (myActiveTask) {
          nextActivity = 'working_at_desk';
          destination = 'workstation';
          reason = `Refining implementation specs for "${myActiveTask.title}"`;
        } else {
          // Waiting for review / next task: remain at workstation seated
          nextActivity = 'working_at_desk';
          destination = 'workstation';
          reason = 'Available at workstation for code review sign-off and next sprint tasks';
        }
      } else {
        // DEEP_FOCUS / Standard Workday sprint:
        // Working on active task, waiting for execution, or task completed: stay at assigned workstation
        nextActivity = 'working_at_desk';
        destination = 'workstation';
        reason = myActiveTask
          ? `Deep focus sprint on initiative "${myActiveTask.title}"`
          : 'At assigned workstation preparing deliverables and monitoring systems';
      }
    }

    const updatedRoutine: AgentRoutineState = {
      currentActivity: nextActivity,
      activityReason: reason,
      destination,
      activityStartedAt: (this.profile.routine?.currentActivity === nextActivity && this.profile.routine?.destination === destination)
        ? (this.profile.routine.activityStartedAt || new Date().toISOString())
        : new Date().toISOString()
    };

    if (this.profile.routine?.currentActivity !== nextActivity || this.profile.routine?.destination !== destination) {
      this.profile.routine = updatedRoutine;
      this.emitEvent('agent:status_changed', `🧭 ${this.profile.name} routine: ${nextActivity.replace('_', ' ').toUpperCase()} -> ${destination.replace('_', ' ').toUpperCase()} (${reason})`, {
        routine: updatedRoutine,
        action: 'routine_shift',
        destination,
        activity: nextActivity
      });
    } else {
      this.profile.routine = updatedRoutine;
    }

    return updatedRoutine;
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

