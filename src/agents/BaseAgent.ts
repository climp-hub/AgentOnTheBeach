import { EventEmitter } from 'events';
import { AgentProfile, AgentStatus, OfficeEvent, AgentVitals, AgentRoutineState, AgentActivityType, RoutineDestination } from '../core/types';
import { ILlmProvider } from '../providers/ILlmProvider';
import { ProviderFactory } from '../providers/ProviderFactory';
import { ModelRoutingService } from '../core/ModelRoutingService';
import { ProviderType, AgentModelConfig, getModelConfig } from '../core/models';
import { ModelPersistence } from '../core/ModelPersistence';
import { ManagedOpenRouter } from '../core/ManagedOpenRouter';
import { getConversationModelRole } from '../core/OpenRouterModelRegistry';

export abstract class BaseAgent {
  public profile: AgentProfile;
  protected provider: ILlmProvider;
  protected bus: EventEmitter;
  private stateRevision: number = 0;
  private activeTaskLock: string | null = null;
  /** Set by AutonomousWorkplaceManager while the agent chills for lack of work (idle-chill policy). */
  private idleChilling = false;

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

    // Phase 7: Initialize Autonomous Daily Routine (sanitize legacy night-rest snapshots for 24/7 ops)
    const normalizedRoutine: AgentRoutineState = {
      currentActivity: 'working_at_desk',
      activityReason: 'Standing by at workstation for 24/7 continuous operations',
      destination: 'workstation',
      activityStartedAt: new Date().toISOString(),
      ...(profile.routine || {})
    };
    if (normalizedRoutine.currentActivity === 'resting_night') {
      normalizedRoutine.currentActivity = 'working_at_desk';
      normalizedRoutine.destination = 'workstation';
      normalizedRoutine.activityReason = 'Standing by at workstation for 24/7 continuous operations';
      if (this.profile.status === 'chilling') {
        this.profile.status = 'idle';
      }
    }
    this.profile.routine = normalizedRoutine;
  }

  public getVitals(): AgentVitals {
    return this.profile.vitals!;
  }

  public setVitals(vitals: Partial<AgentVitals>): void {
    if (!this.profile.vitals) return;
    Object.assign(this.profile.vitals, vitals);
    this.recalculateMoodAndProductivity();
  }

  public getStateRevision(): number {
    return this.stateRevision;
  }

  public setIdleChilling(on: boolean): void {
    this.idleChilling = on;
  }

  public isIdleChilling(): boolean {
    return this.idleChilling;
  }

  public bindActiveTask(taskId: string | null): void {
    this.activeTaskLock = taskId;
  }

  public hasActiveTaskBinding(): boolean {
    return this.activeTaskLock !== null;
  }

  public getRoutine(): AgentRoutineState {
    return this.profile.routine!;
  }

  public setRoutine(routine: Partial<AgentRoutineState> | AgentRoutineState): void {
    const incoming: Partial<AgentRoutineState> = { ...routine };
    // 24/7 Continuous Operations Invariant: never enter resting_night or automatic night rest
    if (incoming.currentActivity === 'resting_night') {
      incoming.currentActivity = 'working_at_desk';
      incoming.destination = 'workstation';
      incoming.activityReason = 'Standing by at workstation for 24/7 continuous operations';
    }

    // Active-task ownership guard: never let leisure/break routines overwrite an active worker/reviewer
    const isWorkingState = this.profile.status === 'busy' || this.profile.status === 'reviewing' || this.activeTaskLock !== null;
    const isLeisureRoutine =
      incoming.currentActivity === 'taking_break' ||
      incoming.currentActivity === 'eating_lunch' ||
      incoming.currentActivity === 'playing_volleyball' ||
      incoming.currentActivity === 'socializing' ||
      incoming.destination === 'tiki_bar' ||
      incoming.destination === 'campfire' ||
      incoming.destination === 'volleyball' ||
      incoming.destination === 'pier_edge';
    if (isWorkingState && isLeisureRoutine) {
      return;
    }

    const prev = this.profile.routine ? { ...this.profile.routine } : null;
    if (!this.profile.routine) {
      this.profile.routine = incoming as AgentRoutineState;
    } else {
      Object.assign(this.profile.routine, incoming);
    }
    const r = this.profile.routine;

    // Invariant A & E: No-op suppression and Idempotency
    if (prev && prev.currentActivity === r.currentActivity && prev.destination === r.destination) {
      return;
    }

    this.stateRevision++;
    this.emitEvent('agent:status_changed', `🧭 ${this.profile.name} routine: ${r.currentActivity.replace('_', ' ').toUpperCase()} -> ${r.destination.replace('_', ' ').toUpperCase()} (${r.activityReason})`, {
      routine: r,
      revision: this.stateRevision,
      action: 'routine_shift',
      destination: r.destination,
      activity: r.currentActivity
    });
  }

  public setActivity(activity: AgentActivityType, reason: string, destination: RoutineDestination): void {
    const isUnchanged = this.profile.routine &&
      this.profile.routine.currentActivity === activity &&
      this.profile.routine.destination === destination;

    this.setRoutine({
      currentActivity: activity,
      activityReason: reason,
      destination,
      activityStartedAt: isUnchanged && this.profile.routine?.activityStartedAt
        ? this.profile.routine.activityStartedAt
        : new Date().toISOString()
    });
  }

  public setStatus(status: AgentStatus, customMessage?: string, extraData?: any): void {
    const prev = this.profile.status;
    if (prev === status) {
      return; // Invariant A: No-op suppression
    }
    // Active-task ownership guard: never downgrade busy/reviewing or task-bound employees into chilling mid-task
    if (
      status === 'chilling' &&
      !extraData?.forceOverride &&
      (prev === 'busy' || prev === 'reviewing' || prev === 'waiting_approval' || this.activeTaskLock !== null)
    ) {
      return;
    }
    if (status === 'idle' && this.activeTaskLock !== null && !extraData?.forceOverride) {
      // Allow explicit idle release only after clearing lock OR clear lock when worker completes
      this.activeTaskLock = null;
    }
    this.profile.status = status;
    this.stateRevision++;
    const msg = customMessage || `${this.profile.name} (${this.profile.title}) changed status from ${prev} to ${status}`;
    this.emitEvent('agent:status_changed', msg, {
      status,
      prev,
      revision: this.stateRevision,
      ...(extraData || {})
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

  public getProvider(): ILlmProvider {
    return this.provider;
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

      // Active tasks ALWAYS take priority: do not auto-switch busy/reviewing agents to chilling on vitals threshold

    } else if (status === 'chilling') {
      v.totalBreakMinutesToday += deltaMinutes;
      v.consecutiveWorkMinutes = 0;

      // Beach relaxation: Rapid energy and stress recovery
      const spotBoost = workdayPhase === 'LUNCH' ? 1.4 : 1.1;
      const energyGain = deltaMinutes * 1.2 * spotBoost;
      v.energy = Math.max(0, Math.min(100, Math.round((v.energy + energyGain) * 100) / 100));

      const stressRelief = deltaMinutes * 1.6 * spotBoost;
      v.stress = Math.max(0, Math.min(100, Math.round((v.stress - stressRelief) * 100) / 100));

      // Focus refreshes
      v.focus = Math.max(20, Math.min(100, Math.round((v.focus + deltaMinutes * 0.9) * 100) / 100));

      // 24/7 availability: once refreshed, immediately return to idle/standby regardless of hour.
      // Not for idle-chill: those agents chill because there is no work, not to recover - they stay until
      // AutonomousWorkplaceManager pulls them back for a task/meeting/blocker.
      if (!this.idleChilling && v.energy >= 75 && v.stress <= 30) {
        this.setStatus('idle', `⚡ ${this.profile.name} recharged fully (Energy: ${Math.round(v.energy)}%, Stress: ${Math.round(v.stress)}%) and returned to workstation.`, {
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
    activeTasks: Array<{ id: string; title: string; department: string; status: string; priority: string; assignedWorkerId?: string; assignedLeadId?: string; assignedManagerId?: string; executionStatus?: string }> = []
  ): AgentRoutineState {
    const v = this.profile.vitals!;
    const p = this.profile.personality;
    const dept = this.profile.department;
    const isLead = this.profile.level === 'TEAM_LEAD';
    const isManager = this.profile.level === 'MANAGER' || this.profile.level === 'EXECUTIVE';

    // Check personal active task assignment
    const myActiveTask = activeTasks.find(t =>
      t.status !== 'completed' &&
      t.status !== 'failed' &&
      t.status !== 'rejected' && (
        t.assignedWorkerId === this.profile.id ||
        (t.assignedLeadId === this.profile.id && (
          t.status === 'assigned_to_lead' ||
          t.status === 'delegated_to_worker' ||
          t.status === 'worker_submitted' ||
          t.status === 'review_by_lead' ||
          t.status === 'in_progress' ||
          t.status === 'blocked'
        )) ||
        t.assignedManagerId === this.profile.id ||
        (isManager && t.status === 'review_by_manager') ||
        (isLead && t.department === dept && (t.executionStatus === 'running' || t.status === 'review_by_lead' || t.status === 'worker_submitted'))
      )
    );

    if (myActiveTask) {
      this.activeTaskLock = myActiveTask.id;
    } else if (activeTasks.length > 0 || (this.profile.status !== 'busy' && this.profile.status !== 'reviewing')) {
      this.activeTaskLock = null;
    }

    const isInMeeting = this.profile.status === 'in_meeting';
    const isAuthorizedBreak = this.profile.status === 'chilling';

    let nextActivity: AgentActivityType = 'working_at_desk';
    let destination: RoutineDestination = 'workstation';
    let reason = 'Executing workstation responsibilities';

    // =========================================================================
    // Behaviour Model Priority Evaluation (24/7 Continuous Operations Invariant)
    // 1. Active meeting or required interaction
    // 2. Blocked or waiting approval task
    // 3. Authorized active assignment (preempts any routine/break at any hour)
    // 4. Active social conversation
    // 5. Active volleyball match
    // 6. Explicit authorized break (unassigned chilling agents only)
    // 7. Continuous 24/7 workstation readiness / standup / QA
    // =========================================================================

    // 1. Attending an active meeting: remain in meeting room, stationary / seated
    if (isInMeeting) {
      nextActivity = 'collaborating';
      destination = 'meeting_room';
      reason = 'Attending authorized project review or team consultation in meeting room';
    }
    // 2. Blocked task: remain at workstation in waiting state
    else if (myActiveTask && (myActiveTask.status === 'blocked' || Boolean((myActiveTask as any).blockReason))) {
      nextActivity = 'working_at_desk';
      destination = 'workstation';
      reason = (myActiveTask as any).blockReason || `Initiative "${myActiveTask.title}" is blocked`;
      if (this.profile.status !== 'waiting_approval') {
        this.setStatus('waiting_approval');
      }
    }
    // 3. Authorized active assignment: takes precedence over chilling and visual routines 24/7
    else if (myActiveTask) {
      nextActivity = 'working_at_desk';
      destination = 'workstation';
      reason = `Priority execution on initiative "${myActiveTask.title}"`;
      const targetStatus = (myActiveTask.status === 'review_by_lead' || myActiveTask.status === 'worker_submitted' || myActiveTask.status === 'review_by_manager') ? 'reviewing' : 'busy';
      if (this.profile.status !== targetStatus) {
        this.setStatus(targetStatus);
      }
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
    // 6. Explicit authorized break (unassigned chilling agents only; never forced night/campfire rest)
    else if (isAuthorizedBreak) {
      const preferred = p?.preferredHangout;
      const defaultSpot: RoutineDestination = (preferred === 'volleyball' ? 'volleyball' : (preferred === 'pier' ? 'pier_edge' : 'tiki_bar'));
      const prevDest = this.profile.routine?.destination;
      const isBreakDest = prevDest === 'tiki_bar' || prevDest === 'volleyball' || prevDest === 'pier_edge';
      destination = (isBreakDest && this.profile.routine?.currentActivity === 'taking_break') ? prevDest : defaultSpot;
      nextActivity = 'taking_break';
      reason = `Refreshing at ${destination.replace('_', ' ')} (Energy: ${Math.round(v.energy)}%, Stress: ${Math.round(v.stress)}%)`;
    }
    // 7. Continuous 24/7 Autonomous Operations Schedule (unassigned agents)
    else {
      if (scheduleState.phase === 'STANDUP') {
        nextActivity = 'collaborating';
        destination = 'pier_standup';
        reason = 'Attending morning all-hands standup on ocean pier circle';
      } else if (scheduleState.phase === 'REVIEW_QA' && (dept === 'Quality & Testing' || isLead)) {
        nextActivity = 'reviewing_deliverable';
        destination = 'collab_table';
        reason = 'Supervisory review and automated test audit session at the cabana table';
      } else {
        // All hours (day, evening, midnight, pre-dawn): remain available at workstation 24/7
        nextActivity = 'working_at_desk';
        destination = 'workstation';
        reason = 'Available at workstation for 24/7 continuous autonomous operations';
      }
    }

    const isUnchanged = this.profile.routine &&
      this.profile.routine.currentActivity === nextActivity &&
      this.profile.routine.destination === destination;

    const updatedRoutine: AgentRoutineState = {
      currentActivity: nextActivity,
      activityReason: reason,
      destination,
      activityStartedAt: isUnchanged
        ? (this.profile.routine!.activityStartedAt || new Date().toISOString())
        : new Date().toISOString()
    };

    if (!isUnchanged) {
      this.profile.routine = updatedRoutine;
      this.stateRevision++;
      this.emitEvent('agent:status_changed', `🧭 ${this.profile.name} routine: ${nextActivity.replace('_', ' ').toUpperCase()} -> ${destination.replace('_', ' ').toUpperCase()} (${reason})`, {
        routine: updatedRoutine,
        revision: this.stateRevision,
        action: 'routine_shift',
        destination,
        activity: nextActivity
      });
    } else if (this.profile.routine) {
      this.profile.routine.activityReason = reason;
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
    try {
      const managed = ManagedOpenRouter.getInstance();
      if (managed.enabled) {
        try {
          const response = await managed.execute({
            employeeId: this.profile.id,
            role: getConversationModelRole(this.profile.id, this.profile.department),
            prompt: this.getEffectiveSystemPrompt() + '\n\n' + prompt,
          });
          return response.text;
        } catch {
          return 'My managed model is currently unavailable. I have no model-generated update.';
        }
      }
      return await this.provider.generate(prompt, { systemPrompt: this.getEffectiveSystemPrompt() });
    } finally {
      this.setStatus('idle');
    }
  }
}

