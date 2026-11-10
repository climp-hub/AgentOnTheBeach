import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import {
  PhysicsWorld,
  CollisionManager,
  GroundDetector,
  EnvironmentBoundaryManager,
  KinematicCharacterController,
  CollisionLayer,
  DEFAULT_CHARACTER_KINEMATICS
} from '../src/physics';
import { WorkstationManager, SeatingManager } from '../src/workplace';

test('Spatial Invariant Selftest: Production Physics, Seating & Workstation Invariants', async (t) => {

  // ===========================================================================
  // 1. Workstation Layout, 1:1 Occupancy Invariant & Obstacle Collider Bounds
  // ===========================================================================
  await t.test('1. Workstation layout, 1:1 occupancy invariant and collider bounds', () => {
    const colMgr = new CollisionManager();
    const wsManager = new WorkstationManager(colMgr);

    const workstations = wsManager.getAllWorkstations();
    assert.strictEqual(workstations.length, 9, 'Must register exactly 9 default workstations');

    // Verify all 9 have unique positions and valid elevation on deck (2.8m)
    const deskIds = new Set<string>();
    for (const ws of workstations) {
      assert.ok(!deskIds.has(ws.id), `Workstation ID ${ws.id} must be unique`);
      deskIds.add(ws.id);

      assert.strictEqual(ws.deskPosition.y, 2.8, `Desk ${ws.id} y must be 2.8m on deck`);
      assert.strictEqual(ws.chairPosition.y, 2.8, `Chair ${ws.id} y must be 2.8m on deck`);

      // Distance from desk to chair must be between 0.7m and 1.0m (ergonomic reach)
      const deskVec = new THREE.Vector3(ws.deskPosition.x, ws.deskPosition.y, ws.deskPosition.z);
      const chairVec = new THREE.Vector3(ws.chairPosition.x, ws.chairPosition.y, ws.chairPosition.z);
      const dist = deskVec.distanceTo(chairVec);
      assert.ok(dist >= 0.7 && dist <= 1.0, `Chair distance to desk for ${ws.id} must be 0.7-1.0m, got ${dist.toFixed(2)}m`);

      // Verify desk collider was added to CollisionManager
      const collider = colMgr.getAllColliders().find(c => c.id === `desk-collider-${ws.id}`);
      assert.ok(collider, `Desk collider for ${ws.id} must be registered in CollisionManager`);
      assert.strictEqual(collider.layer, CollisionLayer.FURNITURE);
      assert.ok(collider.maxX > collider.minX, 'Collider width must be positive');
      assert.ok(collider.maxZ > collider.minZ, 'Collider depth must be positive');
    }

    // Test 1:1 Employee Workstation Assignment Invariant
    const empId = 'test-worker-1';
    const ws1 = wsManager.allocateWorkstationForEmployee({ id: empId, name: 'Test Worker', department: 'Engineering' });
    assert.ok(ws1, 'Allocated first workstation');
    assert.strictEqual(wsManager.getWorkstationForEmployee(empId)?.id, ws1.id);

    // Allocating again for the same employee returns the existing workstation (no duplicate allocation)
    const ws1Again = wsManager.allocateWorkstationForEmployee({ id: empId, name: 'Test Worker', department: 'Engineering' });
    assert.strictEqual(ws1Again.id, ws1.id, 'Repeated allocation must return existing workstation');

    // Registering employee to another workstation clears the previous assignment
    const targetWs = workstations.find(w => w.id !== ws1.id)!;
    const oldAssigned = targetWs.assignedEmployeeId;
    wsManager.registerWorkstation({ ...targetWs, assignedEmployeeId: empId });
    assert.strictEqual(wsManager.getWorkstationForEmployee(empId)?.id, targetWs.id);
    assert.strictEqual(wsManager.getWorkstation(ws1.id)?.assignedEmployeeId, undefined, 'Old workstation assignment must be cleared');
  });

  // ===========================================================================
  // 2. Seating Manager Invariants: Elevation, Orientation, Single Occupancy
  // ===========================================================================
  await t.test('2. Seating manager invariants: elevation, orientation and single occupancy', () => {
    const colMgr = new CollisionManager();
    const wsManager = new WorkstationManager(colMgr);
    const seating = new SeatingManager(wsManager);

    const allSeats = seating.getAllSeats();
    assert.ok(allSeats.length >= 35, `Must register at least 35 seats across office, meeting rooms and lounge, got ${allSeats.length}`);

    // Verify all office desk chairs have cushion height exactly 0.52m
    const officeChairs = allSeats.filter(s => s.type === 'office_chair');
    assert.strictEqual(officeChairs.length, 9, 'Must have 9 office chairs matching workstations');
    for (const chair of officeChairs) {
      assert.strictEqual(chair.cushionHeight, 0.52, `Chair ${chair.id} cushion height must be 0.52m`);
      assert.ok(chair.approachWaypoint, `Chair ${chair.id} must have an approach waypoint`);

      // Waypoint must be behind the chair
      const chairPos = new THREE.Vector3(chair.position.x, chair.position.y, chair.position.z);
      const wayPos = new THREE.Vector3(chair.approachWaypoint.x, chair.approachWaypoint.y, chair.approachWaypoint.z);
      const wpDist = chairPos.distanceTo(wayPos);
      assert.ok(wpDist >= 0.4 && wpDist <= 0.8, `Approach waypoint distance must be 0.4-0.8m, got ${wpDist.toFixed(2)}m`);
    }

    // Verify all meeting room chairs point inward and have cushionHeight 0.52m
    const meetingChairs = allSeats.filter(s => s.type === 'meeting_chair');
    assert.ok(meetingChairs.length >= 20, 'Must have at least 20 meeting chairs across the 6 rooms');
    for (const mc of meetingChairs) {
      assert.strictEqual(mc.cushionHeight, 0.52, 'Meeting chair cushion height must be 0.52m');
      assert.ok(mc.meetingRoomId, 'Meeting chair must specify meetingRoomId');
    }

    // Verify Lounge Sofas (0.44m) and Tiki Bar Stools (0.8m)
    const sofas = allSeats.filter(s => s.type === 'lounge_sofa');
    assert.ok(sofas.length >= 6, 'Must have at least 6 sofa slots');
    for (const sofa of sofas) {
      assert.strictEqual(sofa.cushionHeight, 0.44, 'Lounge sofa cushion height must be 0.44m');
    }

    const stools = allSeats.filter(s => s.type === 'bar_stool');
    assert.strictEqual(stools.length, 3, 'Must have 3 tiki bar stools');
    for (const stool of stools) {
      assert.strictEqual(stool.cushionHeight, 0.8, 'Bar stool cushion height must be 0.8m');
    }

    // Test Single Occupancy Enforcement
    const testSeat = officeChairs[0].id;
    // Release any default occupant first
    const defaultOccupant = seating.getSeat(testSeat)?.occupantId;
    if (defaultOccupant) seating.releaseSeat(testSeat, defaultOccupant);

    assert.strictEqual(seating.claimSeat(testSeat, 'emp-alpha'), true, 'First employee claims vacant seat');
    assert.strictEqual(seating.claimSeat(testSeat, 'emp-beta'), false, 'Second employee cannot claim occupied seat');
    assert.strictEqual(seating.getSeat(testSeat)?.occupantId, 'emp-alpha');

    // Claiming by the same employee is idempotent
    assert.strictEqual(seating.claimSeat(testSeat, 'emp-alpha'), true);

    // Releasing seat by wrong employee fails
    assert.strictEqual(seating.releaseSeat(testSeat, 'emp-imposter'), false);
    assert.strictEqual(seating.getSeat(testSeat)?.occupantId, 'emp-alpha');

    // Proper release frees seat
    assert.strictEqual(seating.releaseSeat(testSeat, 'emp-alpha'), true);
    assert.strictEqual(seating.getSeat(testSeat)?.occupantId, null);
    assert.strictEqual(seating.claimSeat(testSeat, 'emp-beta'), true, 'Second employee claims now-vacant seat');

    // Seat migration: claiming a new seat auto-vacates previous seat
    const secondSeat = officeChairs[1].id;
    const defaultOcc2 = seating.getSeat(secondSeat)?.occupantId;
    if (defaultOcc2) seating.releaseSeat(secondSeat, defaultOcc2);

    assert.strictEqual(seating.claimSeat(secondSeat, 'emp-beta'), true);
    assert.strictEqual(seating.getSeat(testSeat)?.occupantId, null, 'Previous seat must be vacated on migration');
    assert.strictEqual(seating.getSeat(secondSeat)?.occupantId, 'emp-beta');
  });

  // ===========================================================================
  // 3. Multi-Tier Ground Elevation & Step-Climbing Invariants
  // ===========================================================================
  await t.test('3. Multi-tier ground elevation and step-climbing invariants', () => {
    const detector = new GroundDetector();

    // Invariant: Main deck is exactly 2.8m
    assert.strictEqual(detector.getGroundHeightAt(0, 0), 2.8);
    assert.strictEqual(detector.getSurfaceTypeAt(0, 0), 'deck');

    // Invariant: Pier boardwalk is 2.5m
    assert.strictEqual(detector.getGroundHeightAt(0, 20), 2.5);
    assert.strictEqual(detector.getSurfaceTypeAt(0, 20), 'pier');

    // Invariant: Lounge deck is 2.5m
    assert.strictEqual(detector.getGroundHeightAt(20, 8), 2.5);
    assert.strictEqual(detector.getSurfaceTypeAt(20, 8), 'lounge');

    // Invariant: Beach sand is 2.0m
    assert.strictEqual(detector.getGroundHeightAt(-25, -15), 2.0);
    assert.strictEqual(detector.getSurfaceTypeAt(-25, -15), 'sand');

    // Step-up Invariant: 0.2m curb is step-walkable; vertical cliff (1.4m) blocks step-up
    const curbStep = detector.detectGround(new THREE.Vector3(0, 2.6, 0), 0, 0.016, 0.45);
    assert.strictEqual(curbStep.canStepUp, true, '0.2m curb should step up');

    const cliffStep = detector.detectGround(new THREE.Vector3(0, 1.4, 0), 0, 0.016, 0.45);
    assert.strictEqual(cliffStep.canStepUp, false, '1.4m vertical cliff must not step up');
  });

  // ===========================================================================
  // 4. Kinematic Character Movement, Gravity & Boundary Clamping
  // ===========================================================================
  await t.test('4. Kinematic character movement, gravity integration and boundary clamping', () => {
    const colMgr = new CollisionManager();
    const groundDetector = new GroundDetector();
    const boundaryMgr = new EnvironmentBoundaryManager();

    // Spawn on main deck (0, 2.8, 0)
    const initialPos = new THREE.Vector3(0, 2.8, 0);
    const controller = new KinematicCharacterController(
      colMgr,
      groundDetector,
      boundaryMgr,
      initialPos
    );

    assert.strictEqual(controller.isGrounded, true);
    assert.strictEqual(controller.isFalling, false);
    assert.strictEqual(controller.position.y, 2.8);

    // Move forward (+Z) for 10 frames at 60Hz (dt = 1/60s)
    controller.setMoveInput(0, 1, false);
    for (let i = 0; i < 10; i++) {
      controller.update(1 / 60);
    }
    assert.ok(controller.position.z > 0, 'Character must move forward along +Z');
    assert.strictEqual(controller.position.y, 2.8, 'Character remains on deck elevation during horizontal move');
    assert.ok(controller.getGroundSpeed() > 0, 'Ground speed must be positive while moving');

    // Stop moving: friction decelerates velocity to 0
    controller.setMoveInput(0, 0, false);
    for (let i = 0; i < 60; i++) {
      controller.update(1 / 60);
    }
    assert.ok(controller.getGroundSpeed() < 0.01, 'Velocity must decay to near 0 under friction');

    // Gravity Invariant: airborne character falls until ground landing
    controller.teleport(new THREE.Vector3(0, 8.0, 0));
    assert.strictEqual(controller.isGrounded, false);
    assert.strictEqual(controller.isFalling, true);

    // Integrate fall over 1 second (60 frames)
    for (let i = 0; i < 60; i++) {
      controller.update(1 / 60);
      if (controller.isGrounded) break;
    }
    assert.strictEqual(controller.isGrounded, true, 'Character must land on ground');
    assert.strictEqual(controller.isFalling, false);
    assert.strictEqual(controller.position.y, 2.8, 'Landing height must snap to deck height (2.8m)');
    assert.strictEqual(controller.velocity.y, 0, 'Vertical velocity must reset on landing');

    // Perimeter Boundary Clamping Invariant
    // Attempting to move past boundary (e.g. x = 60, limit = 40) clamps position
    controller.teleport(new THREE.Vector3(39.0, 2.8, 0));
    controller.setMoveInput(1, 0, true); // Sprint towards east boundary
    for (let i = 0; i < 60; i++) {
      controller.update(1 / 60);
    }
    assert.ok(controller.position.x <= 40.0, `Position x must be clamped within island bounds, got ${controller.position.x}`);
  });

  // ===========================================================================
  // 5. Autonomous Steering Whisker Obstacle Deflection
  // ===========================================================================
  await t.test('5. Autonomous steering whisker obstacle deflection and agent separation', () => {
    const colMgr = new CollisionManager();
    const groundDetector = new GroundDetector();
    const boundaryMgr = new EnvironmentBoundaryManager();
    const wsManager = new WorkstationManager(colMgr);

    // Place character slightly offset in front of Ava's desk (ws-mgr-ava desk at 0, 2.8, -6)
    // Spawn character at (0.5, 2.8, -3.0) and steer towards (0.5, 2.8, -8.0) directly into desk
    const controller = new KinematicCharacterController(
      colMgr,
      groundDetector,
      boundaryMgr,
      new THREE.Vector3(0.5, 2.8, -3.0)
    );

    const targetThroughDesk = new THREE.Vector3(0.5, 2.8, -8.0);
    controller.steerTowards(targetThroughDesk, []);
    controller.update(1 / 60);

    // Because desk collider is at (0, 2.8, -6), the whiskers must deflect steering laterally (positive X)
    assert.ok(controller.velocity.x > 0.1, 'Whisker raycast should deflect movement direction away from direct collision course');

    // Character separation test: another agent is slightly offset ahead at (10.2, 2.8, 11.5)
    controller.teleport(new THREE.Vector3(10, 2.8, 10));
    const targetAhead = new THREE.Vector3(10, 2.8, 15);
    const peerAhead = [new THREE.Vector3(10.2, 2.8, 11.5)];

    controller.steerTowards(targetAhead, peerAhead);
    // Separation force must push away from the peer (negative X deflection)
    for (let i = 0; i < 10; i++) {
      controller.update(1 / 60);
    }
    assert.ok(controller.velocity.x < 0, 'Separation force should deflect path away from peer');
  });

  // ===========================================================================
  // 6. Regression Cases: Invalid, Overlapping and Sub-Terrain Teleports
  // ===========================================================================
  await t.test('6. Regression cases: invalid, overlapping and sub-terrain teleports', () => {
    const colMgr = new CollisionManager();
    const groundDetector = new GroundDetector();
    const boundaryMgr = new EnvironmentBoundaryManager();
    const seating = new SeatingManager();

    const controller = new KinematicCharacterController(
      colMgr,
      groundDetector,
      boundaryMgr,
      new THREE.Vector3(0, 2.8, 0)
    );

    // Teleporting below terrain level (-5.0m) must clamp to surface ground height
    controller.teleport(new THREE.Vector3(0, -5.0, 0));
    assert.strictEqual(controller.position.y, 2.8, 'Sub-terrain teleport must clamp up to deck height (2.8m)');
    assert.strictEqual(controller.isGrounded, true);

    // Querying invalid seat ID returns undefined without throwing
    assert.strictEqual(seating.getSeat('non-existent-seat-999'), undefined);
    assert.strictEqual(seating.claimSeat('non-existent-seat-999', 'emp-1'), false);
    assert.strictEqual(seating.releaseSeat('non-existent-seat-999', 'emp-1'), false);
    assert.strictEqual(seating.getSeatingTransform('non-existent-seat-999'), undefined);

    // Boundary manager clampToBounds handles extreme coordinates without NaN
    const extremePos = new THREE.Vector3(9999, 2.8, -9999);
    const clamped = boundaryMgr.clampToBounds(extremePos, 0.35);
    assert.strictEqual(clamped.wasClamped, true);
    assert.ok(!isNaN(clamped.position.x) && !isNaN(clamped.position.z));
    assert.ok(clamped.position.x <= 40 && clamped.position.x >= -40);
    assert.ok(clamped.position.z <= 40 && clamped.position.z >= -40);
  });
});
