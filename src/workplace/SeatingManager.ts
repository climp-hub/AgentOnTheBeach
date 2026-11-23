import { SeatDef, SeatType } from './types';
import { WorkstationManager } from './WorkstationManager';

export class SeatingManager {
  private seats: Map<string, SeatDef> = new Map();
  private employeeToSeat: Map<string, string> = new Map();

  constructor(workstationManager?: WorkstationManager) {
    if (workstationManager) {
      this.importWorkstationChairs(workstationManager);
    }
    this.initMeetingRoomSeats();
    this.initLoungeAndTikiSeats();
  }

  /**
   * Imports office desk chairs directly from WorkstationManager.
   */
  public importWorkstationChairs(workstationManager: WorkstationManager): void {
    const workstations = workstationManager.getAllWorkstations();
    for (const ws of workstations) {
      const chairId = `chair-${ws.id}`;
      // Approach waypoint is slightly behind the chair
      const approachDist = 0.6;
      const approachWaypoint = {
        x: ws.chairPosition.x + Math.sin(ws.chairRotation) * approachDist,
        y: ws.chairPosition.y,
        z: ws.chairPosition.z + Math.cos(ws.chairRotation) * approachDist
      };

      const seat: SeatDef = {
        id: chairId,
        type: 'office_chair',
        position: { ...ws.chairPosition },
        orientation: ws.chairRotation,
        cushionHeight: 0.52,
        approachWaypoint,
        occupantId: ws.assignedEmployeeId || null,
        workstationId: ws.id
      };

      this.seats.set(chairId, seat);
      if (ws.assignedEmployeeId) {
        this.employeeToSeat.set(ws.assignedEmployeeId, chairId);
      }
    }
  }

  /**
   * Registers physical chairs across all 6 meeting rooms.
   */
  private initMeetingRoomSeats(): void {
    // Meeting Room seat definitions (matching MeetingRoom.ts geometry)
    const roomDefs = [
      {
        roomId: 'room-exec',
        seats: [
          { index: 0, x: 18, y: 2.8, z: -14.2, rot: 0 },
          { index: 1, x: 18, y: 2.8, z: -9.8, rot: Math.PI },
          { index: 2, x: 16.2, y: 2.8, z: -12.8, rot: Math.PI / 2 },
          { index: 3, x: 19.8, y: 2.8, z: -12.8, rot: -Math.PI / 2 },
          { index: 4, x: 16.2, y: 2.8, z: -11.2, rot: Math.PI / 2 },
          { index: 5, x: 19.8, y: 2.8, z: -11.2, rot: -Math.PI / 2 },
          { index: 6, x: 18, y: 2.8, z: -10.5, rot: Math.PI }
        ]
      },
      {
        roomId: 'room-1on1',
        seats: [
          { index: 0, x: -6, y: 2.8, z: -10.2, rot: Math.PI },
          { index: 1, x: -6, y: 2.8, z: -11.8, rot: 0 }
        ]
      },
      {
        roomId: 'room-security',
        seats: [
          { index: 0, x: -20, y: 2.8, z: -2.4, rot: Math.PI },
          { index: 1, x: -20, y: 2.8, z: -5.6, rot: 0 },
          { index: 2, x: -21.6, y: 2.8, z: -4, rot: Math.PI / 2 },
          { index: 3, x: -18.4, y: 2.8, z: -4, rot: -Math.PI / 2 },
          { index: 4, x: -18.4, y: 2.8, z: -5.2, rot: -Math.PI / 2 }
        ]
      },
      {
        roomId: 'room-eng',
        seats: [
          { index: 0, x: -20, y: 2.8, z: -14.2, rot: 0 },
          { index: 1, x: -20, y: 2.8, z: -9.8, rot: Math.PI },
          { index: 2, x: -21.6, y: 2.8, z: -12.8, rot: Math.PI / 2 },
          { index: 3, x: -18.4, y: 2.8, z: -12.8, rot: -Math.PI / 2 },
          { index: 4, x: -18.4, y: 2.8, z: -11.2, rot: -Math.PI / 2 }
        ]
      },
      {
        roomId: 'room-research',
        seats: [
          { index: 0, x: 20, y: 2.8, z: -2.4, rot: Math.PI },
          { index: 1, x: 20, y: 2.8, z: -5.6, rot: 0 },
          { index: 2, x: 18.4, y: 2.8, z: -4, rot: Math.PI / 2 },
          { index: 3, x: 21.6, y: 2.8, z: -4, rot: -Math.PI / 2 },
          { index: 4, x: 18.4, y: 2.8, z: -5.2, rot: Math.PI / 2 }
        ]
      },
      {
        roomId: 'room-premium-review',
        seats: [
          { index: 0, x: 9.5, y: 2.8, z: -18.5, rot: 0 },
          { index: 1, x: 9.5, y: 2.8, z: -15.5, rot: Math.PI },
          { index: 2, x: 7.9, y: 2.8, z: -17, rot: Math.PI / 2 },
          { index: 3, x: 11.1, y: 2.8, z: -17, rot: -Math.PI / 2 }
        ]
      }
    ];

    for (const room of roomDefs) {
      for (const s of room.seats) {
        const seatId = `seat-${room.roomId}-${s.index}`;
        const approachWaypoint = {
          x: s.x + Math.sin(s.rot) * 0.5,
          y: s.y,
          z: s.z + Math.cos(s.rot) * 0.5
        };

        this.seats.set(seatId, {
          id: seatId,
          type: 'meeting_chair',
          position: { x: s.x, y: s.y, z: s.z },
          orientation: s.rot,
          cushionHeight: 0.52,
          approachWaypoint,
          occupantId: null,
          meetingRoomId: room.roomId,
          seatIndex: s.index
        });
      }
    }
  }

  /**
   * Initializes lounge sofas and tiki bar seats.
   */
  private initLoungeAndTikiSeats(): void {
    // Lounge Sofas in beachfront terrace
    const sofaSeats = [
      { id: 'sofa-lounge-1-left', x: 19.5, y: 2.2, z: 9.0, rot: -Math.PI / 2 },
      { id: 'sofa-lounge-1-mid', x: 19.5, y: 2.2, z: 9.6, rot: -Math.PI / 2 },
      { id: 'sofa-lounge-1-right', x: 19.5, y: 2.2, z: 10.2, rot: -Math.PI / 2 },
      { id: 'sofa-lounge-2-left', x: 23.0, y: 2.2, z: 14.0, rot: 0 },
      { id: 'sofa-lounge-2-mid', x: 23.6, y: 2.2, z: 14.0, rot: 0 },
      { id: 'sofa-lounge-2-right', x: 24.2, y: 2.2, z: 14.0, rot: 0 }
    ];

    for (const s of sofaSeats) {
      this.seats.set(s.id, {
        id: s.id,
        type: 'lounge_sofa',
        position: { x: s.x, y: s.y, z: s.z },
        orientation: s.rot,
        cushionHeight: 0.44,
        approachWaypoint: {
          x: s.x + Math.sin(s.rot) * 0.6,
          y: s.y,
          z: s.z + Math.cos(s.rot) * 0.6
        },
        occupantId: null
      });
    }

    // Tiki Bar Stools
    for (let i = 0; i < 3; i++) {
      const bx = 21 + i * 2;
      const id = `tiki-stool-${i + 1}`;
      this.seats.set(id, {
        id,
        type: 'bar_stool',
        position: { x: bx, y: 2.9, z: 5.6 },
        orientation: Math.PI,
        cushionHeight: 0.8,
        approachWaypoint: { x: bx, y: 2.9, z: 6.3 },
        occupantId: null
      });
    }
  }

  public getSeat(seatId: string): SeatDef | undefined {
    return this.seats.get(seatId);
  }

  public getSeatForEmployee(employeeId: string): SeatDef | undefined {
    const seatId = this.employeeToSeat.get(employeeId);
    return seatId ? this.seats.get(seatId) : undefined;
  }

  public registerSeat(seat: SeatDef): void {
    this.seats.set(seat.id, seat);
    if (seat.occupantId) {
      this.employeeToSeat.set(seat.occupantId, seat.id);
    }
  }

  public getAllSeats(): SeatDef[] {
    return Array.from(this.seats.values());
  }

  public getAvailableSeatsInRoom(roomId: string): SeatDef[] {
    return Array.from(this.seats.values()).filter(
      s => s.meetingRoomId === roomId && s.occupantId === null
    );
  }

  /**
   * Claims a seat for an employee.
   * Strictly enforces single occupancy (fails if already occupied by another employee).
   */
  public claimSeat(seatId: string, employeeId: string): boolean {
    const seat = this.seats.get(seatId);
    if (!seat) return false;

    // If already occupied by another employee, reject
    if (seat.occupantId && seat.occupantId !== employeeId) {
      return false;
    }

    // If employee was in another seat, release it first
    const currentSeatId = this.employeeToSeat.get(employeeId);
    if (currentSeatId && currentSeatId !== seatId) {
      const oldSeat = this.seats.get(currentSeatId);
      if (oldSeat && oldSeat.occupantId === employeeId) {
        oldSeat.occupantId = null;
      }
    }

    seat.occupantId = employeeId;
    this.employeeToSeat.set(employeeId, seatId);
    return true;
  }

  /**
   * Releases a seat occupied by an employee.
   */
  public releaseSeat(seatId: string, employeeId: string): boolean {
    const seat = this.seats.get(seatId);
    if (!seat || seat.occupantId !== employeeId) return false;

    seat.occupantId = null;
    this.employeeToSeat.delete(employeeId);
    return true;
  }

  /**
   * Computes exact seating transform for an occupant.
   */
  public getSeatingTransform(seatId: string): {
    position: { x: number; y: number; z: number };
    orientation: number;
    cushionHeight: number;
  } | undefined {
    const seat = this.seats.get(seatId);
    if (!seat) return undefined;
    return {
      position: { ...seat.position },
      orientation: seat.orientation,
      cushionHeight: seat.cushionHeight
    };
  }
}

