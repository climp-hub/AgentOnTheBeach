import { EventEmitter } from 'events';
import { OrgChart } from './OrgChart';
import { TaskBoard } from './TaskBoard';
import { ScheduleState, WorkdayPhase, DayPhase, WorkStatus, TimeMode } from './types';

export interface ZonedTimeComponents {
  timestamp: number;
  timeZone: string;
  timeZoneLabel: string;
  year: number;
  month: string;
  day: number;
  dayString: string;
  weekdayShort: string;
  weekdayFull: string;
  dateString: string;
  hour: number;
  minute: number;
  second: number;
  timeDecimal: number;
  timeString: string;
  timeStringShort: string;
}

export class WorkdayScheduler {
  private bus: EventEmitter;
  private org: OrgChart;
  private taskBoard?: TaskBoard;

  private timezone: string = 'Asia/Kolkata';
  private timezoneLabel: string = 'IST';
  private isRealTime: boolean = true;
  private simulatedHour = 9; // Fallback hour
  private simulatedMinute = 0;
  private simulatedSecond = 0;
  private simulatedDate: Date = new Date();
  private lastRolloverDateString: string = '';
  private speedMultiplier = 1; // 1x = 1 simulated minute per second (test harnesses only)
  private isPaused = false;
  private currentPhase: WorkdayPhase = 'STANDUP';
  private currentDayPhase: DayPhase = 'MORNING';
  private timer: NodeJS.Timeout | null = null;
  private tickIntervalMs = 1000;

  private phaseDetails: Record<WorkdayPhase, { title: string; emoji: string; desc: string; defaultStart: [number, number] }> = {
    STANDUP: {
      title: 'Morning Standup on the Pier',
      emoji: '🌅',
      desc: 'All personnel gather on the ocean pier circle, review sprint velocity, and align daily objectives.',
      defaultStart: [9, 0]
    },
    DEEP_FOCUS: {
      title: 'Deep Focus Sprint',
      emoji: '💻',
      desc: 'Intense technical execution at workstations: architecture drafting, core algorithms, and test scripts.',
      defaultStart: [9, 30]
    },
    LUNCH: {
      title: 'Beach Lunch Hour',
      emoji: '🌴',
      desc: 'Break time! Personnel migrate to the Tiki Bar, picnic tables, and beach volleyball court for lunch & drinks.',
      defaultStart: [13, 0]
    },
    REVIEW_QA: {
      title: 'Review & QA Cabana Session',
      emoji: '🔍',
      desc: 'Supervisory review chain active: Team leads inspect pull requests, while Marcus & Chloe stress-test deliverables.',
      defaultStart: [14, 0]
    },
    SUNSET_LOUNGE: {
      title: 'Golden Hour Operations',
      emoji: '🌇',
      desc: 'Golden hour at Beach HQ. Autonomous operations continue 24/7 while available teammates socialize nearby.',
      defaultStart: [17, 0]
    },
    NIGHT_REST: {
      title: 'Continuous 24/7 Operations',
      emoji: '🌌',
      desc: '24/7 continuous autonomous operations at Beach HQ under tropical stars. All teams remain active and available.',
      defaultStart: [19, 0]
    }
  };

  private dayPhaseTitles: Record<DayPhase, string> = {
    DAWN: 'Dawn',
    MORNING: 'Morning',
    MIDDAY: 'Midday',
    GOLDEN_HOUR: 'Golden Hour',
    SUNSET_DUSK: 'Sunset & Dusk',
    NIGHT: 'Night',
    LATE_NIGHT: 'Late Night'
  };

  constructor(bus: EventEmitter, org: OrgChart, taskBoard?: TaskBoard, initialRealTime: boolean = true) {
    this.bus = bus;
    this.org = org;
    this.taskBoard = taskBoard;
    this.isRealTime = initialRealTime;

    if (this.isRealTime) {
      const now = new Date();
      const zoned = WorkdayScheduler.getZonedTimeComponents(now, this.timezone);
      this.simulatedHour = zoned.hour;
      this.simulatedMinute = zoned.minute;
      this.simulatedSecond = zoned.second;
      this.simulatedDate = now;
      this.lastRolloverDateString = zoned.dateString;
    } else {
      const zoned = WorkdayScheduler.getZonedTimeComponents(this.simulatedDate, this.timezone);
      this.lastRolloverDateString = zoned.dateString;
    }

    this.currentPhase = this.calculatePhase(this.simulatedHour, this.simulatedMinute);
    this.currentDayPhase = this.calculateDayPhase(this.simulatedHour, this.simulatedMinute);
  }

  /**
   * Authoritative timezone extractor using Intl.DateTimeFormat (no timer drift)
   */
  public static getZonedTimeComponents(date: Date = new Date(), timeZone: string = 'Asia/Kolkata'): ZonedTimeComponents {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
    const parts = formatter.formatToParts(date);
    const partMap: Record<string, string> = {};
    for (const p of parts) {
      partMap[p.type] = p.value;
    }

    const year = parseInt(partMap.year, 10);
    const month = partMap.month || 'Oct';
    const day = parseInt(partMap.day, 10);
    const weekdayShort = (partMap.weekday || '').toUpperCase();
    const hour = parseInt(partMap.hour, 10);
    const minute = parseInt(partMap.minute, 10);
    const second = parseInt(partMap.second, 10);

    const fullWeekdayFormatter = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'long' });
    const weekdayFull = fullWeekdayFormatter.format(date);

    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    const dayString = pad(day);
    const dateString = `${weekdayShort} • ${dayString} ${month.toUpperCase()} ${year}`;

    const period = hour >= 12 ? 'PM' : 'AM';
    let displayHour = hour % 12;
    if (displayHour === 0) displayHour = 12;
    const hourPadded = pad(displayHour);
    const timeStringShort = `${hourPadded}:${pad(minute)} ${period}`;
    const timeString = `${hourPadded}:${pad(minute)}:${pad(second)} ${period}`;
    const timeDecimal = Number((hour + minute / 60 + second / 3600).toFixed(4));

    return {
      timestamp: date.getTime(),
      timeZone,
      timeZoneLabel: 'IST',
      year,
      month,
      day,
      dayString,
      weekdayShort,
      weekdayFull,
      dateString,
      hour,
      minute,
      second,
      timeDecimal,
      timeString,
      timeStringShort
    };
  }

  public setTaskBoard(taskBoard: TaskBoard): void {
    this.taskBoard = taskBoard;
  }

  public start(): void {
    if (this.timer) return;

    this.timer = setInterval(() => {
      if (!this.isPaused) {
        this.advanceTime();
      }
    }, this.tickIntervalMs);

    // Unref timer so node process does not hang on CLI exit
    this.timer.unref();
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public tick(): void {
    this.advanceTime();
  }

  private advanceTime(): void {
    let currentDateString = '';

    if (this.isRealTime) {
      // Wall-clock derivation via Intl.DateTimeFormat (Asia/Kolkata): Zero timer drift
      const now = new Date();
      const zoned = WorkdayScheduler.getZonedTimeComponents(now, this.timezone);
      this.simulatedHour = zoned.hour;
      this.simulatedMinute = zoned.minute;
      this.simulatedSecond = zoned.second;
      this.simulatedDate = now;
      currentDateString = zoned.dateString;
    } else {
      // Simulation mode: advance by speedMultiplier simulated minutes per second
      const minutesToAdd = Math.max(1, Math.floor(this.speedMultiplier));
      this.simulatedMinute += minutesToAdd;
      if (this.simulatedMinute >= 60) {
        const addedHours = Math.floor(this.simulatedMinute / 60);
        this.simulatedMinute %= 60;
        const prevHour = this.simulatedHour;
        this.simulatedHour = (this.simulatedHour + addedHours) % 24;
        if (prevHour + addedHours >= 24) {
          const addedDays = Math.floor((prevHour + addedHours) / 24);
          this.simulatedDate.setDate(this.simulatedDate.getDate() + addedDays);
        }
      }
      this.simulatedSecond = (this.simulatedSecond + 15) % 60;
      const zoned = WorkdayScheduler.getZonedTimeComponents(this.simulatedDate, this.timezone);
      currentDateString = zoned.dateString;
    }

    // Idempotent Midnight Rollover Check (fires exactly once on calendar day transition)
    if (this.lastRolloverDateString && this.lastRolloverDateString !== currentDateString) {
      this.handleMidnightRollover(currentDateString);
    }
    this.lastRolloverDateString = currentDateString;

    const newPhase = this.calculatePhase(this.simulatedHour, this.simulatedMinute);
    const newDayPhase = this.calculateDayPhase(this.simulatedHour, this.simulatedMinute);

    if (newPhase !== this.currentPhase || newDayPhase !== this.currentDayPhase) {
      const prevPhase = this.currentPhase;
      this.currentPhase = newPhase;
      this.currentDayPhase = newDayPhase;
      if (newPhase !== prevPhase) {
        this.handlePhaseTransition(prevPhase, newPhase);
      }
    }

    // Phase 6: Evolve internal Agent Vitals
    const elapsedMinutes = this.isRealTime ? 0.05 : Math.max(1, Math.floor(this.speedMultiplier));
    const allAgents = this.org.getAllAgents();
    for (const agent of allAgents) {
      agent.tickVitals(elapsedMinutes, this.currentPhase);
    }

    // Phase 7: Evaluate Autonomous Daily Routines based on Schedule, Priority, Energy & Tasks
    const activeTasks = this.taskBoard ? this.taskBoard.getAllTasks().filter(t => t.status !== 'completed') : [];
    const schedState = {
      hour: this.simulatedHour,
      minute: this.simulatedMinute,
      phase: this.currentPhase,
      dayPhase: this.currentDayPhase
    };
    for (const agent of allAgents) {
      agent.evaluateDailyRoutine(schedState, activeTasks as any);
    }

    // Emit clock tick on every second so frontend clock display updates reliably
    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'schedule:tick',
      timestamp: new Date().toISOString(),
      message: `⏰ Workday Clock: ${this.formatTimeString()} [${this.timezoneLabel} • ${this.dayPhaseTitles[this.currentDayPhase].toUpperCase()}]`,
      data: this.getState()
    });
  }

  private handleMidnightRollover(newDateString: string): void {
    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'schedule:midnight_rollover',
      timestamp: new Date().toISOString(),
      message: `🌙 Midnight Rollover (${this.timezoneLabel}): A new calendar day begins — ${newDateString}. Resetting routine cycles.`,
      data: {
        dateString: newDateString,
        state: this.getState()
      }
    });
  }

  public calculatePhase(hour: number, minute: number): WorkdayPhase {
    const totalMinutes = hour * 60 + minute;

    if (totalMinutes >= 9 * 60 && totalMinutes < 9 * 60 + 30) {
      return 'STANDUP';
    } else if (totalMinutes >= 9 * 60 + 30 && totalMinutes < 13 * 60) {
      return 'DEEP_FOCUS';
    } else if (totalMinutes >= 13 * 60 && totalMinutes < 14 * 60) {
      return 'LUNCH';
    } else if (totalMinutes >= 14 * 60 && totalMinutes < 17 * 60) {
      return 'REVIEW_QA';
    } else if (totalMinutes >= 17 * 60 && totalMinutes < 19 * 60) {
      return 'SUNSET_LOUNGE';
    } else {
      // 24/7 Continuous Operations: night & early morning hours operate continuously without REST/office closure
      return 'DEEP_FOCUS';
    }
  }

  public calculateDayPhase(hour: number, minute: number): DayPhase {
    const totalMinutes = hour * 60 + minute;

    if (totalMinutes >= 5 * 60 && totalMinutes < 7 * 60) {
      return 'DAWN';
    } else if (totalMinutes >= 7 * 60 && totalMinutes < 10 * 60) {
      return 'MORNING';
    } else if (totalMinutes >= 10 * 60 && totalMinutes < 16 * 60) {
      return 'MIDDAY';
    } else if (totalMinutes >= 16 * 60 && totalMinutes < 18 * 60 + 30) {
      return 'GOLDEN_HOUR';
    } else if (totalMinutes >= 18 * 60 + 30 && totalMinutes < 20 * 60) {
      return 'SUNSET_DUSK';
    } else if (totalMinutes >= 20 * 60 && totalMinutes < 24 * 60) {
      return 'NIGHT';
    } else {
      return 'LATE_NIGHT';
    }
  }

  public calculateWorkStatus(_hour: number): WorkStatus {
    // 24/7 continuous autonomous organization: office never closes for after-hours
    return 'WORKDAY ACTIVE';
  }

  private handlePhaseTransition(prev: WorkdayPhase, next: WorkdayPhase): void {
    const normalizedNext: WorkdayPhase = next === 'NIGHT_REST' ? 'DEEP_FOCUS' : next;
    const info = this.phaseDetails[normalizedNext];
    
    // Coordinate Agent physical/work statuses (never interrupt active tasks, never force automatic night rest)
    const allAgents = this.org.getAllAgents();
    const activeTasks = this.taskBoard ? this.taskBoard.getAllTasks().filter(t => t.status !== 'completed' && t.status !== 'rejected' && (t as any).executionStatus !== 'failed') : [];

    for (const agent of allAgents) {
      // 1. Invariant: Never interrupt an agent who has an active authorized assignment or is actively working
      const hasActiveTask = activeTasks.some(t =>
        (t.assignedWorkerId === agent.profile.id || t.assignedLeadId === agent.profile.id || (agent.profile.level === 'MANAGER' && (t as any).assignedManagerId === agent.profile.id)) &&
        (t.status === 'in_progress' || t.status === 'assigned_to_lead' || t.status === 'delegated_to_worker' || t.status === 'worker_submitted' || t.status === 'review_by_lead' || t.status === 'review_by_manager' || t.status === 'blocked' || (t as any).executionStatus === 'running' || t.priority === 'urgent' || t.priority === 'high')
      );
      if (agent.profile.status === 'busy' || agent.profile.status === 'reviewing' || agent.profile.status === 'waiting_approval' || hasActiveTask) {
        continue;
      }

      // 2. Invariant: Do not interrupt an active authorized meeting
      if (agent.profile.status === 'in_meeting' && normalizedNext !== 'STANDUP') {
        continue;
      }

      if (normalizedNext === 'STANDUP') {
        agent.setStatus('in_meeting');
      } else if (normalizedNext === 'REVIEW_QA') {
        if (agent.profile.level === 'TEAM_LEAD' || agent.profile.department === 'Quality & Testing') {
          agent.setStatus('reviewing');
        } else {
          agent.setStatus('idle');
        }
      } else {
        // DEEP_FOCUS, LUNCH, SUNSET_LOUNGE: unassigned agents stay available/idle 24/7 unless already on an explicit break
        if (agent.profile.status === 'in_meeting') {
          agent.setStatus('idle');
        }
      }
    }

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'schedule:phase_change',
      timestamp: new Date().toISOString(),
      message: `${info.emoji} Workday Phase Shift: ${info.title} (${this.formatTimeString()}) — ${info.desc}`,
      data: {
        prevPhase: prev,
        newPhase: normalizedNext,
        dayPhase: this.currentDayPhase,
        state: this.getState()
      }
    });
  }

  // =========================================================================
  // Test Harness Clock Methods (@internal — Automated Testing Only)
  // In production, the application operates exclusively on real-world Asia/Kolkata (IST) time.
  // =========================================================================

  /**
   * @internal Test Harness Helper — NOT FOR PRODUCTION USE.
   * Freezes or sets mock time for unit and regression testing.
   */
  public setTestMockTime(hour: number, minute: number = 0, second: number = 0): void {
    this.isRealTime = false;
    this.simulatedHour = Math.max(0, Math.min(23, hour));
    this.simulatedMinute = Math.max(0, Math.min(59, minute));
    this.simulatedSecond = Math.max(0, Math.min(59, second));

    const newPhase = this.calculatePhase(this.simulatedHour, this.simulatedMinute);
    const newDayPhase = this.calculateDayPhase(this.simulatedHour, this.simulatedMinute);
    const prev = this.currentPhase;
    this.currentPhase = newPhase;
    this.currentDayPhase = newDayPhase;
    if (prev !== newPhase) {
      this.handlePhaseTransition(prev, newPhase);
    }
  }

  /**
   * @internal Restores production real-time Asia/Kolkata (IST) synchronization.
   */
  public clearTestMockTime(): void {
    this.setRealTime(true);
  }

  /**
   * @internal For automated testing only.
   */
  public setPhase(phase: WorkdayPhase): void {
    // 24/7 Continuous Operations: disallow entering NIGHT_REST
    const normalizedPhase: WorkdayPhase = phase === 'NIGHT_REST' ? 'DEEP_FOCUS' : phase;
    const info = this.phaseDetails[normalizedPhase];
    if (!info) return;

    this.isRealTime = false;
    this.simulatedHour = info.defaultStart[0];
    this.simulatedMinute = info.defaultStart[1];
    this.simulatedSecond = 0;
    const prev = this.currentPhase;
    this.currentPhase = normalizedPhase;
    this.currentDayPhase = this.calculateDayPhase(this.simulatedHour, this.simulatedMinute);
    this.handlePhaseTransition(prev, normalizedPhase);
  }

  /**
   * @internal For automated testing only.
   */
  public setTime(hour: number, minute: number): void {
    this.isRealTime = false;
    this.simulatedHour = Math.max(0, Math.min(23, hour));
    this.simulatedMinute = Math.max(0, Math.min(59, minute));
    this.simulatedSecond = 0;

    const newPhase = this.calculatePhase(this.simulatedHour, this.simulatedMinute);
    const newDayPhase = this.calculateDayPhase(this.simulatedHour, this.simulatedMinute);
    const prev = this.currentPhase;
    this.currentPhase = newPhase;
    this.currentDayPhase = newDayPhase;
    this.handlePhaseTransition(prev, newPhase);
  }

  /**
   * @internal For automated testing / mode switching.
   */
  public setRealTime(enabled: boolean): void {
    this.isRealTime = enabled;
    if (enabled) {
      const now = new Date();
      const zoned = WorkdayScheduler.getZonedTimeComponents(now, this.timezone);
      this.simulatedHour = zoned.hour;
      this.simulatedMinute = zoned.minute;
      this.simulatedSecond = zoned.second;
      this.simulatedDate = now;
      this.lastRolloverDateString = zoned.dateString;
      const prev = this.currentPhase;
      this.currentPhase = this.calculatePhase(this.simulatedHour, this.simulatedMinute);
      this.currentDayPhase = this.calculateDayPhase(this.simulatedHour, this.simulatedMinute);
      if (prev !== this.currentPhase) {
        this.handlePhaseTransition(prev, this.currentPhase);
      }
    }
  }

  /**
   * @internal For automated testing only.
   */
  public setMode(mode: TimeMode): void {
    this.setRealTime(mode === 'REAL_TIME');
  }

  public getMode(): TimeMode {
    return this.isRealTime ? 'REAL_TIME' : 'SIMULATION';
  }

  public getTimezone(): string {
    return this.timezone;
  }

  public getTimezoneLabel(): string {
    return this.timezoneLabel;
  }

  public setTimezone(tz: string, label: string = 'IST'): void {
    this.timezone = tz;
    this.timezoneLabel = label;
    if (this.isRealTime) {
      this.setRealTime(true);
    }
  }

  /**
   * @internal For automated testing only.
   */
  public setSpeed(multiplier: number): void {
    this.speedMultiplier = Math.max(0.1, Math.min(120, multiplier));
  }

  /**
   * @internal For automated testing only.
   */
  public togglePause(): boolean {
    this.isPaused = !this.isPaused;
    return this.isPaused;
  }

  // Query Methods
  public getCurrentHour(): number {
    return this.simulatedHour;
  }

  public getCurrentMinute(): number {
    return this.simulatedMinute;
  }

  public getCurrentSecond(): number {
    return this.simulatedSecond;
  }

  public getCurrentPhase(): WorkdayPhase {
    return this.currentPhase;
  }

  public getPhase(): WorkdayPhase {
    return this.currentPhase;
  }

  public getDayPhase(): DayPhase {
    return this.currentDayPhase;
  }

  public isWorkHours(): boolean {
    // 24/7 Continuous Operations: office is active at all hours
    return true;
  }

  public isAfterHours(): boolean {
    // 24/7 Continuous Operations: never after-hours closed
    return false;
  }

  public getDateString(): string {
    if (this.isRealTime) {
      return WorkdayScheduler.getZonedTimeComponents(new Date(), this.timezone).dateString;
    }
    return WorkdayScheduler.getZonedTimeComponents(this.simulatedDate, this.timezone).dateString;
  }

  public formatTimeString(withSeconds: boolean = false): string {
    const period = this.simulatedHour >= 12 ? 'PM' : 'AM';
    let displayHour = this.simulatedHour % 12;
    if (displayHour === 0) displayHour = 12;
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    const hourStr = pad(displayHour);
    const minStr = pad(this.simulatedMinute);
    if (withSeconds) {
      const secStr = pad(this.simulatedSecond);
      return `${hourStr}:${minStr}:${secStr} ${period}`;
    }
    return `${hourStr}:${minStr} ${period}`;
  }

  public getState(): ScheduleState {
    const activePhase: WorkdayPhase = this.currentPhase === 'NIGHT_REST' ? 'DEEP_FOCUS' : this.currentPhase;
    const info = this.phaseDetails[activePhase];
    const timeDecimal = Number((this.simulatedHour + this.simulatedMinute / 60 + this.simulatedSecond / 3600).toFixed(4));
    const isWorkHours = true;
    const isAfterHours = false;

    const dateComponents = this.isRealTime 
      ? WorkdayScheduler.getZonedTimeComponents(new Date(), this.timezone)
      : WorkdayScheduler.getZonedTimeComponents(this.simulatedDate, this.timezone);

    return {
      mode: this.isRealTime ? 'REAL_TIME' : 'SIMULATION',
      timestamp: this.isRealTime ? dateComponents.timestamp : Date.now(),
      timezone: this.timezone,
      timezoneLabel: this.timezoneLabel,
      year: dateComponents.year,
      month: dateComponents.month,
      day: dateComponents.day,
      dayOfWeek: new Date(dateComponents.timestamp).getDay(),
      weekdayName: dateComponents.weekdayFull,
      dateString: dateComponents.dateString,
      hour: this.simulatedHour,
      minute: this.simulatedMinute,
      second: this.simulatedSecond,
      timeDecimal,
      timeString: this.formatTimeString(),
      timeStringShort: this.formatTimeString(false),
      dayPhase: this.currentDayPhase,
      dayPhaseTitle: this.dayPhaseTitles[this.currentDayPhase],
      workStatus: this.calculateWorkStatus(this.simulatedHour),
      isWorkHours,
      isAfterHours,
      phase: activePhase,
      phaseTitle: info.title,
      phaseDescription: info.desc,
      speedMultiplier: this.speedMultiplier,
      isPaused: this.isPaused,
      isRealTime: this.isRealTime
    };
  }
}

