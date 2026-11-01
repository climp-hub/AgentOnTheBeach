import { SeatingManager } from './SeatingManager';
import { WorkplaceActivityStateMachine } from './WorkplaceActivityStateMachine';
import { SeatDef } from './types';

export interface ActiveMeetingCoordination {
  meetingId: string;
  roomId: string;
  title: string;
  coordinatorId: string;
  participantIds: string[];
  assignedSeats: Map<string, string>; // employeeId -> seatId
  startTime: number;
  status: 'routing_to_room' | 'in_progress' | 'concluding' | 'completed';
}

export class MeetingCoordinationService {
  private seatingManager: SeatingManager;
  private stateMachine: WorkplaceActivityStateMachine;
  private activeMeetings: Map<string, ActiveMeetingCoordination> = new Map();

  constructor(seatingManager: SeatingManager, stateMachine: WorkplaceActivityStateMachine) {
    this.seatingManager = seatingManager;
    this.stateMachine = stateMachine;
  }

  /**
   * Convenes a meeting with selected participants in a target conference room.
   */
  public conveneMeeting(params: {
    meetingId: string;
    roomId: string;
    title: string;
    coordinatorId: string;
    participantIds: string[];
  }): { success: boolean; reason?: string; meeting?: ActiveMeetingCoordination } {
    const { meetingId, roomId, title, coordinatorId, participantIds } = params;

    const allAttendees = Array.from(new Set([coordinatorId, ...participantIds]));
    const availableSeats = this.seatingManager.getAvailableSeatsInRoom(roomId);

    if (availableSeats.length < allAttendees.length) {
      return {
        success: false,
        reason: `Room ${roomId} has capacity for ${availableSeats.length} attendees, but ${allAttendees.length} were requested.`
      };
    }

    const assignedSeats = new Map<string, string>();

    // Assign chairs and dispatch attendees
    for (let i = 0; i < allAttendees.length; i++) {
      const attendeeId = allAttendees[i];
      const seat = availableSeats[i];
      this.seatingManager.claimSeat(seat.id, attendeeId);
      assignedSeats.set(attendeeId, seat.id);

      // Trigger state machine transition for employee
      this.stateMachine.onMeetingCalled(attendeeId, roomId, title);
    }

    const meeting: ActiveMeetingCoordination = {
      meetingId,
      roomId,
      title,
      coordinatorId,
      participantIds: allAttendees,
      assignedSeats,
      startTime: Date.now(),
      status: 'routing_to_room'
    };

    this.activeMeetings.set(meetingId, meeting);
    return { success: true, meeting };
  }

  /**
   * Concludes the meeting, transitioning all attendees to stand up and return to their desks.
   */
  public concludeMeeting(meetingId: string): boolean {
    const meeting = this.activeMeetings.get(meetingId);
    if (!meeting) return false;

    meeting.status = 'concluding';

    for (const attendeeId of meeting.participantIds) {
      const seatId = meeting.assignedSeats.get(attendeeId);
      if (seatId) {
        this.seatingManager.releaseSeat(seatId, attendeeId);
      }
      this.stateMachine.onMeetingConcluded(attendeeId);
    }

    meeting.status = 'completed';
    this.activeMeetings.delete(meetingId);
    return true;
  }

  public getActiveMeeting(meetingId: string): ActiveMeetingCoordination | undefined {
    return this.activeMeetings.get(meetingId);
  }

  public getAllActiveMeetings(): ActiveMeetingCoordination[] {
    return Array.from(this.activeMeetings.values());
  }
}

