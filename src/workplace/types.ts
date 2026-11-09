import type * as THREE from 'three';
import { CharacterAnimationState } from '../character/types';

export type WorkplaceActivity =
  | 'waiting_for_assignment'
  | 'approaching_workstation'
  | 'sitting_down'
  | 'seated_working'
  | 'typing'
  | 'using_laptop'
  | 'reading'
  | 'thinking'
  | 'standing_up'
  | 'heading_to_meeting'
  | 'in_meeting'
  | 'heading_to_break'
  | 'on_break'
  | 'returning_to_workstation'
  | 'socializing'
  | 'at_tiki_bar'
  | 'at_lounge'
  | 'playing_volleyball';

export type SeatType =
  | 'office_chair'
  | 'meeting_chair'
  | 'lounge_sofa'
  | 'bar_stool'
  | 'beach_lounger';

export interface WorkstationDef {
  id: string;
  department: string;
  zone: string;
  deskPosition: { x: number; y: number; z: number };
  deskRotation: number;
  chairPosition: { x: number; y: number; z: number };
  chairRotation: number;
  monitorPosition: { x: number; y: number; z: number };
  assignedEmployeeId?: string;
  hardwareType: 'dual_monitor' | 'ultrawide' | 'laptop_dock' | 'executive';
}

export interface SeatDef {
  id: string;
  type: SeatType;
  position: { x: number; y: number; z: number };
  orientation: number; // Yaw in radians
  cushionHeight: number;
  approachWaypoint: { x: number; y: number; z: number };
  occupantId: string | null;
  workstationId?: string;
  meetingRoomId?: string;
  seatIndex?: number;
}

export interface FurnitureCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY?: number;
  maxY?: number;
  type: string;
}

export interface EmployeeWorkplaceState {
  employeeId: string;
  activity: WorkplaceActivity;
  workstationId: string;
  currentSeatId: string | null;
  isSeated: boolean;
  targetPosition: { x: number; y: number; z: number } | null;
  targetOrientation: number | null;
  transitionTimer: number;
  pendingActivity?: WorkplaceActivity;
  assignedTaskId?: string;
  meetingId?: string;
  statusText: string;
}
