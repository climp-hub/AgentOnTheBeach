import { EventEmitter } from 'events';
import { OrgChart } from './OrgChart';
import { TaskBoard } from './TaskBoard';
import { ScheduleState, WorkdayPhase, DayPhase, WorkStatus } from './types';

export class WorkdayScheduler {
  private bus: EventEmitter;
  private org: OrgChart;
  private taskBoard?: TaskBoard;

  private simulatedHour = 9; // Start at 9:00 AM (Standup)
  private simulatedMinute = 0;
  private simulatedSecond = 0;
  private speedMultiplier = 1; // 1x = 1 simulated minute per second by default in simulation mode
  private isPaused = false;
  private isRealTime = false;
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
      title: 'Golden Hour Sunset Lounge',
      emoji: '🔥',
      desc: 'Campfire gathering with cold beers, acoustic guitar strums, and blue-sky visioning as the sun sinks below the waves.',
      defaultStart: [17, 0]
    },
    NIGHT_REST: {
      title: 'Night Camp & Stargazing',
      emoji: '🌌',
      desc: 'Warm campfire glowing under tropical stars with gentle ocean surf. Systems run background health checks.',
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

  constructor(bus: EventEmitter, org: OrgChart, taskBoard?: TaskBoard) {
    this.bus = bus;
    this.org = org;
    this.taskBoard = taskBoard;
    this.currentPhase = this.calculatePhase(this.simulatedHour, this.simulatedMinute);
    this.currentDayPhase = this.calculateDayPhase(this.simulatedHour, this.simulatedMinute);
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

  private advanceTime(): void {
    if (this.isRealTime) {
      const now = new Date();
      this.simulatedHour = now.getHours();
      this.simulatedMinute = now.getMinutes();
      this.simulatedSecond = now.getSeconds();
    } else {
      // Simulation mode: advance by speedMultiplier simulated minutes per second (or fractional seconds)
      // If speedMultiplier is 1, each real second advances 1 simulated minute
      const minutesToAdd = Math.max(1, Math.floor(this.speedMultiplier));
      this.simulatedMinute += minutesToAdd;
      if (this.simulatedMinute >= 60) {
        const addedHours = Math.floor(this.simulatedMinute / 60);
        this.simulatedMinute %= 60;
        this.simulatedHour = (this.simulatedHour + addedHours) % 24;
      }
      this.simulatedSecond = (this.simulatedSecond + 15) % 60;
    }

    const newPhase = this.calculatePhase(this.simulatedHour, this.simulatedMinute);
    const newDayPhase = this.calculateDayPhase(this.simulatedHour, this.simulatedMinute);

    if (newPhase !== this.currentPhase || newDayPhase !== this.currentDayPhase) {
      const prevPhase = this.currentPhase;
      this.currentPhase = newPhase;
      this.currentDayPhase = newDayPhase;
      this.handlePhaseTransition(prevPhase, newPhase);
    }

    // Phase 6: Evolve internal Agent Vitals (Energy, Focus, Stress, Mood, Productivity)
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
      message: `⏰ Workday Clock: ${this.formatTimeString()} [${this.dayPhaseTitles[this.currentDayPhase]}]`,
      data: this.getState()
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
      return 'NIGHT_REST';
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

  public calculateWorkStatus(hour: number): WorkStatus {
    return (hour >= 9 && hour < 18) ? 'WORKDAY ACTIVE' : 'AFTER HOURS';
  }

  private handlePhaseTransition(prev: WorkdayPhase, next: WorkdayPhase): void {
    const info = this.phaseDetails[next];
    
    // Coordinate Agent physical/work statuses
    const allAgents = this.org.getAllAgents();
    for (const agent of allAgents) {
      // Don't interrupt actively busy agents executing high priority tasks unless moving to lunch or sunset
      if (agent.profile.status === 'busy' && (next === 'DEEP_FOCUS' || next === 'REVIEW_QA')) {
        continue;
      }

      if (next === 'STANDUP') {
        agent.setStatus('in_meeting');
      } else if (next === 'DEEP_FOCUS') {
        agent.setStatus('idle');
      } else if (next === 'LUNCH' || next === 'SUNSET_LOUNGE') {
        agent.setStatus('chilling');
      } else if (next === 'REVIEW_QA') {
        if (agent.profile.level === 'TEAM_LEAD' || agent.profile.department === 'Quality & Testing') {
          agent.setStatus('reviewing');
        } else {
          agent.setStatus('idle');
        }
      } else if (next === 'NIGHT_REST') {
        agent.setStatus('chilling');
      }
    }

    this.bus.emit('office_event', {
      id: Math.random().toString(36).substring(2, 9),
      type: 'schedule:phase_change',
      timestamp: new Date().toISOString(),
      message: `${info.emoji} Workday Phase Shift: ${info.title} (${this.formatTimeString()}) — ${info.desc}`,
      data: {
        prevPhase: prev,
        newPhase: next,
        dayPhase: this.currentDayPhase,
        state: this.getState()
      }
    });
  }

  // Clock Control Methods
  public setPhase(phase: WorkdayPhase): void {
    const info = this.phaseDetails[phase];
    if (!info) return;

    this.isRealTime = false;
    this.simulatedHour = info.defaultStart[0];
    this.simulatedMinute = info.defaultStart[1];
    this.simulatedSecond = 0;
    const prev = this.currentPhase;
    this.currentPhase = phase;
    this.currentDayPhase = this.calculateDayPhase(this.simulatedHour, this.simulatedMinute);
    this.handlePhaseTransition(prev, phase);
  }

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

  public setRealTime(enabled: boolean): void {
    this.isRealTime = enabled;
    if (enabled) {
      const now = new Date();
      this.simulatedHour = now.getHours();
      this.simulatedMinute = now.getMinutes();
      this.simulatedSecond = now.getSeconds();
      this.currentPhase = this.calculatePhase(this.simulatedHour, this.simulatedMinute);
      this.currentDayPhase = this.calculateDayPhase(this.simulatedHour, this.simulatedMinute);
    }
  }

  public setSpeed(multiplier: number): void {
    this.speedMultiplier = Math.max(0.1, Math.min(120, multiplier));
  }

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

  public getDayPhase(): DayPhase {
    return this.currentDayPhase;
  }

  public isWorkHours(): boolean {
    return this.simulatedHour >= 9 && this.simulatedHour < 18;
  }

  public isAfterHours(): boolean {
    return !this.isWorkHours();
  }

  public formatTimeString(): string {
    const period = this.simulatedHour >= 12 ? 'PM' : 'AM';
    let displayHour = this.simulatedHour % 12;
    if (displayHour === 0) displayHour = 12;
    const displayMin = this.simulatedMinute < 10 ? `0${this.simulatedMinute}` : `${this.simulatedMinute}`;
    return `${displayHour}:${displayMin} ${period}`;
  }

  public getState(): ScheduleState {
    const info = this.phaseDetails[this.currentPhase];
    const timeDecimal = Number((this.simulatedHour + this.simulatedMinute / 60 + this.simulatedSecond / 3600).toFixed(4));
    return {
      hour: this.simulatedHour,
      minute: this.simulatedMinute,
      second: this.simulatedSecond,
      timeDecimal,
      timeString: this.formatTimeString(),
      dayPhase: this.currentDayPhase,
      dayPhaseTitle: this.dayPhaseTitles[this.currentDayPhase],
      workStatus: this.calculateWorkStatus(this.simulatedHour),
      phase: this.currentPhase,
      phaseTitle: info.title,
      phaseDescription: info.desc,
      speedMultiplier: this.speedMultiplier,
      isPaused: this.isPaused,
      isRealTime: this.isRealTime
    };
  }
}
