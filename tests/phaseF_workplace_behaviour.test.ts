import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import {
  ModularFurnitureFactory,
  WorkstationManager,
  SeatingManager,
  WorkplaceActivityStateMachine,
  MeetingCoordinationService
} from '../src/workplace';
import { CollisionManager } from '../src/physics/CollisionManager';
import { GroundDetector } from '../src/physics/GroundDetection';
import { EnvironmentBoundaryManager } from '../src/physics/EnvironmentBoundaryManager';
import { KinematicCharacterController } from '../src/physics/CharacterController';
import { CharacterAnimationStateMachine } from '../src/character/animation';
import { CharacterJoints } from '../src/character/types';

// Mock joint skeleton helper for animation verification
function createMockJoints(): CharacterJoints {
  const dummy = () => new THREE.Group();
  return {
    root: dummy(),
    pelvis: dummy(),
    torso: dummy(),
    headPivot: dummy(),
    leftShoulderPivot: dummy(),
    leftElbowPivot: dummy(),
    leftHandSlot: dummy(),
    rightShoulderPivot: dummy(),
    rightElbowPivot: dummy(),
    rightHandSlot: dummy(),
    leftHipPivot: dummy(),
    leftKneePivot: dummy(),
    rightHipPivot: dummy(),
    rightKneePivot: dummy(),
    handItemSlot: dummy()
  };
}

test('Phase F: Office Furniture, Seating & Autonomous Workplace Behaviour', async (t) => {
  const collisionManager = new CollisionManager();
  const groundDetector = new GroundDetector();
  const boundaryManager = new EnvironmentBoundaryManager();

  // ===========================================================================
  // 1. Modular Furniture Factory Component Creation & Collider Extraction
  // ===========================================================================
  await t.test('1. Modular Furniture Factory Component Creation & Collider Extraction', () => {
    // Desk
    const desk = ModularFurnitureFactory.createDesk('test-1', 0, 2.8, -6);
    assert.ok(desk.group instanceof THREE.Group, 'Desk is a Three.js Group');
    assert.equal(desk.collider.type, 'desk');
    assert.equal(desk.collider.minX, -1.2);
    assert.equal(desk.collider.maxX, 1.2);

    // Ergonomic Chair
    const chair = ModularFurnitureFactory.createErgonomicChair('test-1', 0, 2.8, -5.2);
    assert.ok(chair instanceof THREE.Group, 'Ergonomic chair is a Three.js Group');

    // Conference Table
    const confTable = ModularFurnitureFactory.createConferenceTable('conf-1', 18, 2.8, -12);
    assert.equal(confTable.collider.type, 'conference_table');
    assert.ok(Math.abs((confTable.collider.maxX - confTable.collider.minX) - 4.8) < 0.001);

    // Bookshelf
    const shelf = ModularFurnitureFactory.createBookshelf('shelf-1', -13.8, 2.8, -4);
    assert.equal(shelf.collider.type, 'bookshelf');

    // Storage Cabinet
    const cab = ModularFurnitureFactory.createStorageCabinet('cab-1', -13.8, 2.8, 4);
    assert.equal(cab.collider.type, 'storage_cabinet');

    // Lounge Sofa
    const sofa = ModularFurnitureFactory.createLoungeSofa('sofa-1', 19.5, 2.2, 9.5);
    assert.equal(sofa.collider.type, 'lounge_sofa');

    // Whiteboard
    const wb = ModularFurnitureFactory.createWhiteboard('wb-1', -6.5, 2.8, -2.5);
    assert.equal(wb.collider.type, 'whiteboard');
  });

  // ===========================================================================
  // 2. Workstation Allocation & 1:1 Unique Assignment Invariant
  // ===========================================================================
  await t.test('2. Workstation Allocation & 1:1 Unique Assignment Invariant', () => {
    const wsManager = new WorkstationManager(collisionManager);
    const workstations = wsManager.getAllWorkstations();

    assert.equal(workstations.length, 9, 'Default 9 core workstations initialized');

    // Invariant check across initial default assignments
    const initialCheck = wsManager.verifyAssignmentInvariant();
    assert.equal(initialCheck.valid, true, 'Initial default assignments are 1:1 unique');
    assert.equal(initialCheck.duplicates.length, 0);

    // Lookup Ava and Devon
    const avaWs = wsManager.getWorkstationForEmployee('mgr-ava');
    assert.ok(avaWs, 'Ava has dedicated workstation');
    assert.equal(avaWs.id, 'ws-mgr-ava');
    assert.equal(avaWs.zone, 'Executive Command Suite');

    const devonWs = wsManager.getWorkstationForEmployee('dev-devon');
    assert.ok(devonWs, 'Devon has dedicated workstation');
    assert.equal(devonWs.id, 'ws-dev-devon');
    assert.equal(devonWs.department, 'Engineering');

    // Allocate dynamic workstation for new candidate
    const newHireWs = wsManager.allocateWorkstationForEmployee({
      id: 'sec-alice',
      name: 'Alice Security',
      department: 'Security Operations'
    });
    assert.ok(newHireWs, 'New hire allocated workstation');
    assert.equal(newHireWs.assignedEmployeeId, 'sec-alice');

    // Re-verify invariant after allocation
    const afterCheck = wsManager.verifyAssignmentInvariant();
    assert.equal(afterCheck.valid, true, '1:1 invariant holds after new employee allocation');
  });

  // ===========================================================================
  // 3. Seating Manager & Single Chair Occupancy Invariant
  // ===========================================================================
  await t.test('3. Seating Manager & Single Chair Occupancy Invariant', () => {
    const wsManager = new WorkstationManager(collisionManager);
    const seatManager = new SeatingManager(wsManager);

    const devonSeat = seatManager.getSeatForEmployee('dev-devon');
    assert.ok(devonSeat, 'Devon has workstation chair');
    assert.equal(devonSeat.occupantId, 'dev-devon');

    // Attempt double occupancy: Another employee tries to claim Devon's occupied chair
    const doubleClaimSuccess = seatManager.claimSeat(devonSeat.id, 'intruder-bob');
    assert.equal(doubleClaimSuccess, false, 'Occupied chair strictly rejects second occupant');
    assert.equal(devonSeat.occupantId, 'dev-devon', 'Original occupant remains intact');

    // Release seat
    const releaseSuccess = seatManager.releaseSeat(devonSeat.id, 'dev-devon');
    assert.equal(releaseSuccess, true, 'Occupant can release seat');
    assert.equal(devonSeat.occupantId, null, 'Seat is now vacant');

    // Now second employee can claim the vacant seat
    const secondClaimSuccess = seatManager.claimSeat(devonSeat.id, 'intruder-bob');
    assert.equal(secondClaimSuccess, true, 'Vacant seat successfully claimed');
    assert.equal(devonSeat.occupantId, 'intruder-bob');
  });

  // ===========================================================================
  // 4. Chair-Relative Seating Transformation & Alignment
  // ===========================================================================
  await t.test('4. Chair-Relative Seating Transformation & Alignment', () => {
    const wsManager = new WorkstationManager(collisionManager);
    const seatManager = new SeatingManager(wsManager);

    const elenaWs = wsManager.getWorkstationForEmployee('lead-elena');
    assert.ok(elenaWs);

    const chairId = `chair-${elenaWs.id}`;
    const transform = seatManager.getSeatingTransform(chairId);
    assert.ok(transform, 'Seating transform exists');

    // Validate cushion height & orientation
    assert.equal(transform.cushionHeight, 0.52, 'Cushion height matches voxel seated pelvis elevation');
    assert.equal(transform.orientation, elenaWs.chairRotation, 'Character orientation matches chair rotation');

    // Validate approach waypoint is offset from chair
    const chair = seatManager.getSeat(chairId);
    assert.ok(chair);
    const distToApproach = Math.hypot(
      chair.approachWaypoint.x - chair.position.x,
      chair.approachWaypoint.z - chair.position.z
    );
    assert.ok(distToApproach > 0.4 && distToApproach < 0.8, 'Approach waypoint is properly offset behind chair');
  });

  // ===========================================================================
  // 5. Sitting Down & Standing Up Animated Transitions
  // ===========================================================================
  await t.test('5. Sitting Down & Standing Up Animated Transitions', () => {
    const animMachine = new CharacterAnimationStateMachine();
    const joints = createMockJoints();

    // 1. Sitting down transition (0.0s to 0.6s)
    animMachine.setState('sitting_down');
    animMachine.update(joints, 0.0, 0.0, false);
    // At start (t=0): standing pelvis height ~0.85m
    assert.ok(Math.abs(joints.pelvis.position.y - 0.85) < 0.02, 'Pelvis starts at standing height (0.85m)');

    // Mid-transition at t=0.3s
    animMachine.update(joints, 0.3, 0.3, false);
    assert.ok(joints.pelvis.position.y < 0.80 && joints.pelvis.position.y > 0.55, 'Pelvis smoothly interpolates mid-transition');

    // Completed at t=0.6s
    animMachine.update(joints, 0.3, 0.6, false);
    assert.ok(Math.abs(joints.pelvis.position.y - 0.52) < 0.02, 'Pelvis settles at seated cushion height (0.52m)');

    // 2. Standing up transition
    animMachine.setState('standing_up');
    animMachine.update(joints, 0.0, 0.6, false);
    assert.ok(Math.abs(joints.pelvis.position.y - 0.52) < 0.02, 'Standing up starts at cushion height (0.52m)');

    animMachine.update(joints, 0.6, 1.2, false);
    assert.ok(Math.abs(joints.pelvis.position.y - 0.85) < 0.02, 'Standing up reaches full standing height (0.85m)');
  });

  // ===========================================================================
  // 6. Seated Invariant: Strictly Zero Velocity & No Foot-Sliding / Jogging
  // ===========================================================================
  await t.test('6. Seated Invariant: Strictly Zero Velocity & No Foot-Sliding / Jogging', () => {
    const animMachine = new CharacterAnimationStateMachine();
    const joints = createMockJoints();

    // Set seated state: typing
    animMachine.setState('typing');

    // Simulate accidental isMoving = true (e.g. slight physics drift or input glitch)
    animMachine.update(joints, 0.016, 0.5, true, 3.2);

    // Invariant: Seated states MUST NOT play walking leg swings
    assert.equal(joints.leftHipPivot.rotation.x, -1.57, 'Left leg remains bent in seated posture');
    assert.equal(joints.leftKneePivot.rotation.x, 1.57, 'Left knee remains bent 90 degrees');
    assert.equal(joints.pelvis.position.y, 0.52, 'Pelvis remains seated at cushion height, zero bobbing');

    // Test with reading and thinking
    animMachine.setState('reading');
    animMachine.update(joints, 0.016, 1.0, true, 4.5);
    assert.equal(joints.leftHipPivot.rotation.x, -1.57, 'Reading state never transitions to walking while seated');

    animMachine.setState('thinking');
    animMachine.update(joints, 0.016, 1.5, true, 4.5);
    assert.equal(joints.leftHipPivot.rotation.x, -1.57, 'Thinking state never transitions to walking while seated');
  });

  // ===========================================================================
  // 7. Autonomous Work Behavior State Machine Lifecycle
  // ===========================================================================
  await t.test('7. Autonomous Work Behavior State Machine Lifecycle', () => {
    const wsManager = new WorkstationManager(collisionManager);
    const seatManager = new SeatingManager(wsManager);
    const sm = new WorkplaceActivityStateMachine(wsManager, seatManager);

    const empId = 'dev-devon';
    const state = sm.getOrCreateEmployeeState(empId);
    assert.equal(state.activity, 'waiting_for_assignment');

    // Step 1: Assign task -> triggers movement to workstation
    sm.onTaskAssigned(empId, 'task-sec-101', 'Fix TLS Cipher Suites');
    assert.equal(state.activity, 'approaching_workstation');
    assert.ok(state.targetPosition, 'Target approach position set');

    // Step 2: Employee arrives at chair waypoint
    const chairPos = state.targetPosition!;
    sm.update(empId, { x: chairPos.x, y: 2.8, z: chairPos.z }, 0.016);
    assert.equal(state.activity, 'sitting_down', 'Arriving at waypoint initiates sitting_down');

    // Step 3: Complete sitting down transition (0.6s)
    sm.update(empId, { x: chairPos.x, y: 2.8, z: chairPos.z }, 0.65);
    assert.equal(state.isSeated, true, 'Employee is now seated');
    assert.equal(state.activity, 'typing', 'Typing animation activates at workstation');

    // Step 4: Complete task
    sm.onTaskCompleted(empId);
    assert.equal(state.activity, 'reading', 'Reviewing output after task completion');

    // Step 5: Schedule break -> stands up and walks to tiki bar
    sm.onBreakScheduled(empId, 'tiki_bar');
    assert.equal(state.activity, 'standing_up', 'Stands up from chair to take break');

    // Step 6: Complete standup transition (0.6s)
    sm.update(empId, { x: chairPos.x, y: 2.8, z: chairPos.z }, 0.65);
    assert.equal(state.isSeated, false, 'Employee stood up');
    assert.equal(state.activity, 'heading_to_break', 'Navigating to Tiki Bar');
  });

  // ===========================================================================
  // 8. Meeting Coordination & Multi-Participant Seating
  // ===========================================================================
  await t.test('8. Meeting Coordination & Multi-Participant Seating', () => {
    const wsManager = new WorkstationManager(collisionManager);
    const seatManager = new SeatingManager(wsManager);
    const sm = new WorkplaceActivityStateMachine(wsManager, seatManager);
    const coordinator = new MeetingCoordinationService(seatManager, sm);

    // Convene Security War Room meeting
    const res = coordinator.conveneMeeting({
      meetingId: 'mtg-war-room-1',
      roomId: 'room-security',
      title: 'Critical CVE Response',
      coordinatorId: 'mgr-ava',
      participantIds: ['lead-marcus', 'dev-devon']
    });

    assert.equal(res.success, true, 'War room meeting convened successfully');
    assert.ok(res.meeting);
    assert.equal(res.meeting.assignedSeats.size, 3, 'All 3 attendees assigned distinct seats');

    // Verify all 3 seats are unique (no shared chairs)
    const seatsAssigned = Array.from(res.meeting.assignedSeats.values());
    const uniqueSeats = new Set(seatsAssigned);
    assert.equal(uniqueSeats.size, 3, 'Every attendee has a distinct conference chair');

    // Verify attendee states are heading to meeting
    const devonState = sm.getOrCreateEmployeeState('dev-devon');
    assert.equal(devonState.activity, 'heading_to_meeting');

    // Conclude meeting
    const concludeRes = coordinator.concludeMeeting('mtg-war-room-1');
    assert.equal(concludeRes, true, 'Meeting concluded');

    // After conclusion, seats in conference room are released
    for (const seatId of seatsAssigned) {
      const seat = seatManager.getSeat(seatId);
      assert.equal(seat?.occupantId, null, 'Conference chair released upon meeting conclusion');
    }
  });

  // ===========================================================================
  // 9. Physics Integration & Furniture Obstacle Collision Navigation
  // ===========================================================================
  await t.test('9. Physics Integration & Furniture Obstacle Collision Navigation', () => {
    const cm = new CollisionManager();
    const wsManager = new WorkstationManager(cm);
    // WorkstationManager registers all desk colliders into CollisionManager
    const allColliders = cm.getAllColliders();
    const deskColliders = allColliders.filter(c => c.id.startsWith('desk-collider-'));
    assert.equal(deskColliders.length, 9, 'All 9 office desks registered as physical colliders');

    // Character navigates towards Devon's desk (-10, 2.8, 0)
    const controller = new KinematicCharacterController(
      cm,
      groundDetector,
      boundaryManager,
      new THREE.Vector3(-10, 2.8, 3.0),
      {
        walkSpeed: 3.2,
        sprintSpeed: 6.0,
        acceleration: 20.0,
        deceleration: 20.0,
        gravity: -18.0,
        terminalVelocity: -24.0,
        capsuleRadius: 0.45,
        capsuleHeight: 1.80,
        stepUpHeight: 0.45,
        slopeLimitDeg: 45.0
      }
    );

    // Move forward directly into the desk at Z = 0
    controller.setDesiredWorldDirection(new THREE.Vector3(0, 0, -1), false);
    for (let i = 0; i < 40; i++) {
      controller.update(0.016);
    }

    // Invariant: Character must be blocked by desk collider (desk minZ is -0.9, maxZ is +0.9)
    // Radius 0.45m means character stops at or before Z = 0.9 + 0.45 = 1.35m
    assert.ok(controller.position.z >= 1.25, `Character collision stopped forward penetration: Z=${controller.position.z}`);
  });

  // ===========================================================================
  // 10. UI & Observability: Workstation & Posture State Mapping
  // ===========================================================================
  await t.test('10. UI & Observability: Workstation & Posture State Mapping', () => {
    const wsManager = new WorkstationManager(collisionManager);
    const seatManager = new SeatingManager(wsManager);
    const sm = new WorkplaceActivityStateMachine(wsManager, seatManager);

    // Initial state: Waiting
    const uiWaiting = sm.getUIStatus('dev-devon');
    assert.equal(uiWaiting.badge, '⏳ WAITING');
    assert.equal(uiWaiting.workstationId, 'ws-dev-devon');
    assert.equal(uiWaiting.zone, 'Systems & Architecture Lab');

    // Working state
    sm.onTaskAssigned('dev-devon', 'task-1');
    const devonState = sm.getOrCreateEmployeeState('dev-devon');
    devonState.isSeated = true;
    devonState.activity = 'typing';

    const uiWorking = sm.getUIStatus('dev-devon');
    assert.equal(uiWorking.badge, '💻 WORKING');
    assert.equal(uiWorking.isSeated, true);

    // Meeting state
    devonState.activity = 'in_meeting';
    const uiMeeting = sm.getUIStatus('dev-devon');
    assert.equal(uiMeeting.badge, '👥 IN MEETING');

    // On Break state
    devonState.activity = 'on_break';
    const uiBreak = sm.getUIStatus('dev-devon');
    assert.equal(uiBreak.badge, '☕ ON BREAK');
  });
});
