import { EmployeeWorkplaceState, WorkplaceActivity } from './types';
import { WorkstationManager } from './WorkstationManager';
import { SeatingManager } from './SeatingManager';
import { CharacterAnimationState } from '../character/types';

export class WorkplaceActivityStateMachine {
  private employeeStates: Map<string, EmployeeWorkplaceState> = new Map();
  private workstationManager: WorkstationManager;
  private seatingManager: SeatingManager;

  constructor(workstationManager: WorkstationManager, seatingManager: SeatingManager) {
    this.workstationManager = workstationManager;
    this.seatingManager = seatingManager;
  }

  /**
   * Initializes or retrieves workplace state for an employee.
   */
  public getOrCreateEmployeeState(employeeId: string): EmployeeWorkplaceState {
    let state = this.employeeStates.get(employeeId);
    if (!state) {
      const ws = this.workstationManager.getWorkstationForEmployee(employeeId);
      const wsId = ws ? ws.id : `ws-${employeeId}`;
      const chair = ws ? this.seatingManager.getSeat(`chair-${ws.id}`) : undefined;

      state = {
        employeeId,
        activity: 'waiting_for_assignment',
        workstationId: wsId,
        currentSeatId: null,
        isSeated: false,
        targetPosition: chair ? { ...chair.approachWaypoint } : null,
        targetOrientation: chair ? chair.orientation : null,
        transitionTimer: 0,
        statusText: 'Waiting for work assignment'
      };
      this.employeeStates.set(employeeId, state);
    }
    return state;
  }

  /**
   * Assigns a business task to the employee, initiating movement to workstation.
   */
  public onTaskAssigned(employeeId: string, taskId: string, taskTitle?: string): void {
    const state = this.getOrCreateEmployeeState(employeeId);
    state.assignedTaskId = taskId;

    const ws = this.workstationManager.getWorkstationForEmployee(employeeId);
    if (!ws) return;

    const chair = this.seatingManager.getSeat(`chair-${ws.id}`);
    if (!chair) return;

    if (state.isSeated && state.currentSeatId === chair.id) {
      // Already seated at workstation: start working immediately
      state.activity = 'typing';
      state.statusText = taskTitle ? `Working on: ${taskTitle}` : 'Working on assigned task';
    } else {
      // Navigate to workstation chair
      state.activity = 'approaching_workstation';
      state.targetPosition = { ...chair.approachWaypoint };
      state.targetOrientation = chair.orientation;
      state.statusText = 'Approaching assigned workstation';
    }
  }

  /**
   * Marks assigned task as complete.
   */
  public onTaskCompleted(employeeId: string): void {
    const state = this.getOrCreateEmployeeState(employeeId);
    state.assignedTaskId = undefined;
    if (state.isSeated) {
      // Relax in chair, review documentation
      state.activity = 'reading';
      state.statusText = 'Task completed. Reviewing outputs';
    } else {
      state.activity = 'waiting_for_assignment';
      state.statusText = 'Standing by for next assignment';
    }
  }

  /**
   * Invites employee to a meeting in a specific room.
   */
  public onMeetingCalled(employeeId: string, roomId: string, meetingTitle?: string): void {
    const state = this.getOrCreateEmployeeState(employeeId);
    state.meetingId = roomId;

    const availableSeats = this.seatingManager.getAvailableSeatsInRoom(roomId);
    if (availableSeats.length === 0) return;

    // Reserve first available seat in room
    const targetSeat = availableSeats[0];
    this.seatingManager.claimSeat(targetSeat.id, employeeId);

    if (state.isSeated) {
      // Must stand up first
      state.activity = 'standing_up';
      state.transitionTimer = 0.6;
      state.pendingActivity = 'heading_to_meeting';
      state.targetPosition = { ...targetSeat.approachWaypoint };
      state.targetOrientation = targetSeat.orientation;
      state.statusText = 'Standing up to attend meeting';
    } else {
      state.activity = 'heading_to_meeting';
      state.targetPosition = { ...targetSeat.approachWaypoint };
      state.targetOrientation = targetSeat.orientation;
      state.statusText = meetingTitle ? `Heading to meeting: ${meetingTitle}` : 'Heading to conference room';
    }
  }

  /**
   * Concludes meeting, returning participants to their workstations.
   */
  public onMeetingConcluded(employeeId: string): void {
    const state = this.getOrCreateEmployeeState(employeeId);
    state.meetingId = undefined;

    if (state.isSeated) {
      state.activity = 'standing_up';
      state.transitionTimer = 0.6;
      state.statusText = 'Meeting finished. Standing up';
    } else {
      this.routeToWorkstation(state);
    }
  }

  /**
   * Dispatches employee on a scheduled break to the lounge or tiki bar.
   */
  public onBreakScheduled(employeeId: string, breakLocation: 'tiki_bar' | 'lounge' = 'tiki_bar'): void {
    const state = this.getOrCreateEmployeeState(employeeId);

    // Find available break seat
    const allSeats = this.seatingManager.getAllSeats();
    const breakSeats = allSeats.filter(s =>
      breakLocation === 'tiki_bar' ? s.type === 'bar_stool' : s.type === 'lounge_sofa'
    );
    const available = breakSeats.find(s => s.occupantId === null);
    if (!available) return;

    this.seatingManager.claimSeat(available.id, employeeId);

    if (state.isSeated) {
      state.activity = 'standing_up';
      state.transitionTimer = 0.6;
      state.pendingActivity = 'heading_to_break';
      state.targetPosition = { ...available.approachWaypoint };
      state.targetOrientation = available.orientation;
      state.statusText = 'Taking a quick break';
    } else {
      state.activity = 'heading_to_break';
      state.targetPosition = { ...available.approachWaypoint };
      state.targetOrientation = available.orientation;
      state.statusText = breakLocation === 'tiki_bar' ? 'Heading to Tiki Bar' : 'Heading to Lounge Sofa';
    }
  }

  /**
   * Returns employee back to assigned workstation.
   */
  private routeToWorkstation(state: EmployeeWorkplaceState): void {
    const ws = this.workstationManager.getWorkstationForEmployee(state.employeeId);
    if (!ws) return;

    const chair = this.seatingManager.getSeat(`chair-${ws.id}`);
    if (!chair) return;

    this.seatingManager.claimSeat(chair.id, state.employeeId);
    state.activity = 'returning_to_workstation';
    state.targetPosition = { ...chair.approachWaypoint };
    state.targetOrientation = chair.orientation;
    state.statusText = 'Returning to workstation';
  }

  /**
   * Per-frame state machine update loop.
   * Manages physical transitions (approaching, sitting down, standing up).
   */
  public update(employeeId: string, currentPos: { x: number; y: number; z: number }, deltaTime: number): void {
    const state = this.getOrCreateEmployeeState(employeeId);

    switch (state.activity) {
      case 'approaching_workstation':
      case 'returning_to_workstation': {
        if (!state.targetPosition) break;
        const dist = Math.hypot(
          currentPos.x - state.targetPosition.x,
          currentPos.z - state.targetPosition.z
        );
        if (dist < 0.25) {
          // Arrived at chair waypoint -> start sitting down transition
          state.activity = 'sitting_down';
          state.transitionTimer = 0.6;
          state.statusText = 'Sitting down at desk';
        }
        break;
      }

      case 'heading_to_meeting': {
        if (!state.targetPosition) break;
        const dist = Math.hypot(
          currentPos.x - state.targetPosition.x,
          currentPos.z - state.targetPosition.z
        );
        if (dist < 0.25) {
          state.activity = 'sitting_down';
          state.transitionTimer = 0.6;
          state.statusText = 'Taking seat in conference room';
        }
        break;
      }

      case 'heading_to_break': {
        if (!state.targetPosition) break;
        const dist = Math.hypot(
          currentPos.x - state.targetPosition.x,
          currentPos.z - state.targetPosition.z
        );
        if (dist < 0.25) {
          state.activity = 'sitting_down';
          state.transitionTimer = 0.6;
          state.statusText = 'Sitting down to relax';
        }
        break;
      }

      case 'sitting_down': {
        state.transitionTimer -= deltaTime;
        if (state.transitionTimer <= 0) {
          state.isSeated = true;
          const seat = this.seatingManager.getSeatForEmployee(employeeId);
          if (seat) {
            state.currentSeatId = seat.id;
          }
          if (state.meetingId) {
            state.activity = 'in_meeting';
            state.statusText = 'Participating in meeting';
          } else if (!state.assignedTaskId) {
            state.activity = 'on_break';
            state.statusText = 'Enjoying coffee break at the lounge';
          } else {
            state.activity = 'typing';
            state.statusText = 'Actively working at desk';
          }
        }
        break;
      }

      case 'standing_up': {
        state.transitionTimer -= deltaTime;
        if (state.transitionTimer <= 0) {
          state.isSeated = false;
          // Release current seat
          if (state.currentSeatId) {
            this.seatingManager.releaseSeat(state.currentSeatId, employeeId);
            state.currentSeatId = null;
          }

          if (state.pendingActivity) {
            state.activity = state.pendingActivity;
            state.pendingActivity = undefined;
            if (state.activity === 'heading_to_meeting') {
              state.statusText = 'Heading to meeting';
            } else if (state.activity === 'heading_to_break') {
              state.statusText = 'Heading to break';
            }
          } else if (state.meetingId) {
            const seats = this.seatingManager.getAvailableSeatsInRoom(state.meetingId);
            if (seats.length > 0) {
              this.seatingManager.claimSeat(seats[0].id, employeeId);
              state.activity = 'heading_to_meeting';
              state.targetPosition = { ...seats[0].approachWaypoint };
              state.targetOrientation = seats[0].orientation;
              state.statusText = 'Heading to meeting';
            }
          } else {
            this.routeToWorkstation(state);
          }
        }
        break;
      }

      case 'typing':
      case 'using_laptop':
      case 'reading':
      case 'thinking':
      case 'seated_working': {
        // Invariant: Seated characters strictly maintain zero velocity
        // Periodically vary seated activity for realism
        if (Math.random() < 0.002) {
          const variants: WorkplaceActivity[] = ['typing', 'typing', 'reading', 'thinking', 'using_laptop'];
          const next = variants[Math.floor(Math.random() * variants.length)];
          state.activity = next;
        }
        break;
      }

      case 'in_meeting':
      case 'on_break':
      case 'waiting_for_assignment':
      default:
        break;
    }
  }

  /**
   * Maps current workplace activity to character animation state.
   */
  public getAnimationState(employeeId: string): CharacterAnimationState {
    const state = this.getOrCreateEmployeeState(employeeId);
    switch (state.activity) {
      case 'approaching_workstation':
      case 'heading_to_meeting':
      case 'heading_to_break':
      case 'returning_to_workstation':
        return 'walking';

      case 'sitting_down':
        return 'sitting_down';

      case 'standing_up':
        return 'standing_up';

      case 'typing':
        return 'typing';

      case 'using_laptop':
        return 'using_laptop';

      case 'reading':
        return 'reading';

      case 'thinking':
        return 'thinking';

      case 'seated_working':
        return 'typing';

      case 'in_meeting':
        return 'meeting';

      case 'on_break':
        return 'coffee_break';

      case 'waiting_for_assignment':
      default:
        return 'waiting';
    }
  }

  /**
   * Returns UI status information for the employee inspector panel.
   */
  public getUIStatus(employeeId: string): {
    badge: string;
    activityText: string;
    isSeated: boolean;
    workstationId: string;
    zone: string;
  } {
    const state = this.getOrCreateEmployeeState(employeeId);
    const ws = this.workstationManager.getWorkstationForEmployee(employeeId);

    let badge = '⏳ WAITING';
    if (state.activity === 'typing' || state.activity === 'using_laptop' || state.activity === 'seated_working') {
      badge = '💻 WORKING';
    } else if (state.activity === 'reading' || state.activity === 'thinking') {
      badge = '📖 REVIEWING';
    } else if (state.activity === 'in_meeting') {
      badge = '👥 IN MEETING';
    } else if (state.activity === 'on_break') {
      badge = '☕ ON BREAK';
    } else if (
      state.activity === 'approaching_workstation' ||
      state.activity === 'heading_to_meeting' ||
      state.activity === 'returning_to_workstation' ||
      state.activity === 'heading_to_break'
    ) {
      badge = '🚶 WALKING';
    } else if (state.isSeated) {
      badge = '🪑 SEATED';
    }

    return {
      badge,
      activityText: state.statusText,
      isSeated: state.isSeated,
      workstationId: ws ? ws.id : state.workstationId,
      zone: ws ? ws.zone : 'General Deck'
    };
  }
}
