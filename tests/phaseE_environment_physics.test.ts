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
  PhysicsDebugRenderer,
  DEFAULT_CHARACTER_KINEMATICS,
  DEFAULT_AGENT_KINEMATICS
} from '../src/physics';
import { FirstPersonBossController } from '../src/character/firstPersonController';
import { VoxelCharacter } from '../src/character/VoxelCharacter';
import { generateEmployeeAppearance } from '../src/character/appearance';
import { InteractionRegistry } from '../src/character/interaction';

test('Phase E: 3D Environment Physics & Character Interaction Overhaul', async (t) => {

  // ===========================================================================
  // 1. Multi-Tier Ground Detection & Step-Climbing
  // ===========================================================================
  await t.test('1. Multi-Tier Ground Detection and Step-Climbing', () => {
    const detector = new GroundDetector();

    // Main Office Deck
    assert.strictEqual(detector.getGroundHeightAt(0, 0), 2.8, 'Main deck should be 2.8m');
    assert.strictEqual(detector.getSurfaceTypeAt(0, 0), 'deck');

    // South Pier Boardwalk
    // Assignment 04: heights measured from the built scene by raycasting (pier top 2.5, cafeteria deck 2.5, sand 2.0)
    assert.strictEqual(detector.getGroundHeightAt(0, 20), 2.5, 'Pier boardwalk should be 2.5m');
    assert.strictEqual(detector.getSurfaceTypeAt(0, 20), 'pier');

    // East Lounge Deck
    assert.strictEqual(detector.getGroundHeightAt(20, 8), 2.5, 'Lounge deck should be 2.5m');
    assert.strictEqual(detector.getSurfaceTypeAt(20, 8), 'lounge');

    // Physical Meeting Terraces
    assert.strictEqual(detector.getGroundHeightAt(18, -12), 2.8, 'Executive Terrace should be 2.8m');
    assert.strictEqual(detector.getGroundHeightAt(-6, -11), 2.8, '1-on-1 Terrace should be 2.8m');
    assert.strictEqual(detector.getGroundHeightAt(-20, -4), 2.8, 'War Room Terrace should be 2.8m');
    assert.strictEqual(detector.getGroundHeightAt(-20, -12), 2.8, 'Engineering Terrace should be 2.8m');
    assert.strictEqual(detector.getGroundHeightAt(20, -4), 2.8, 'Research Lab Terrace should be 2.8m');
    assert.strictEqual(detector.getGroundHeightAt(0, -15), 2.8, 'Premium Review Terrace should be 2.8m');

    // Beach Sand
    assert.strictEqual(detector.getGroundHeightAt(-25, -15), 2.0, 'Beach sand should be 2.0m');
    assert.strictEqual(detector.getSurfaceTypeAt(-25, -15), 'sand');

    // Step-up evaluation: 0.2m curb is walkable, 1.4m vertical cliff is blocked
    const curbStep = detector.detectGround(new THREE.Vector3(0, 2.6, 0), 0, 0.016, 0.45);
    assert.strictEqual(curbStep.canStepUp, true, '0.2m curb should be walkable');

    const cliffStep = detector.detectGround(new THREE.Vector3(0, 1.4, 0), 0, 0.016, 0.45);
    assert.strictEqual(cliffStep.canStepUp, false, '1.4m vertical drop-off should not step up without ramp');
  });

  // ===========================================================================
  // 2. True Gravitational Acceleration & Terminal Velocity
  // ===========================================================================
  await t.test('2. True Gravitational Acceleration, Falling, and Ground Landing', () => {
    const colMgr = new CollisionManager();
    const groundDetector = new GroundDetector();
    const boundaryMgr = new EnvironmentBoundaryManager();

    // Start high in the air above beach sand (ground = 1.4m)
    const initialPos = new THREE.Vector3(-20, 12.0, 20);
    const controller = new KinematicCharacterController(
      colMgr,
      groundDetector,
      boundaryMgr,
      initialPos
    );
    controller.isGrounded = false;
    controller.isFalling = true;

    // Simulate 0.5s of free fall under gravity (g = -18 m/s^2)
    for (let i = 0; i < 30; i++) {
      controller.update(0.01667);
    }

    assert.ok(controller.velocity.y < -5.0, `Vertical velocity should accelerate downwards: ${controller.velocity.y}`);
    assert.ok(controller.position.y < 12.0, `Position should drop below initial height: ${controller.position.y}`);
    assert.strictEqual(controller.isGrounded, false, 'Should remain airborne before hitting ground');

    // Simulate falling until ground contact (sand at 2.0m, measured; previously modelled as 1.4m)
    for (let i = 0; i < 120; i++) {
      controller.update(0.01667);
    }

    assert.strictEqual(controller.position.y, 2.0, 'Should land exactly at sand ground elevation');
    assert.strictEqual(controller.velocity.y, 0, 'Vertical velocity should zero upon ground landing');
    assert.strictEqual(controller.isGrounded, true, 'Should be marked as grounded');
    assert.strictEqual(controller.isFalling, false, 'Should no longer be falling');
  });

  // ===========================================================================
  // 3. Obstacle Collision & Solid Furniture Geometry
  // ===========================================================================
  await t.test('3. Solid Furniture Obstacle Collision Detection', () => {
    const colMgr = new CollisionManager();

    // Desks
    const avaDeskHit = colMgr.checkCollision(new THREE.Vector3(0, 2.8, -6), 0.40);
    assert.strictEqual(avaDeskHit.hasCollision, true, 'Manager Ava desk must block movement');
    assert.strictEqual(avaDeskHit.collider?.id, 'desk-mgr-ava');

    const alexDeskHit = colMgr.checkCollision(new THREE.Vector3(-10, 2.8, -6), 0.40);
    assert.strictEqual(alexDeskHit.hasCollision, true, 'Alex desk must block movement');

    // Meeting Tables
    const execTableHit = colMgr.checkCollision(new THREE.Vector3(18, 2.8, -12), 0.40);
    assert.strictEqual(execTableHit.hasCollision, true, 'Executive boardroom table must block movement');

    const oneOnOneHit = colMgr.checkCollision(new THREE.Vector3(-6, 2.8, -11), 0.40);
    assert.strictEqual(oneOnOneHit.hasCollision, true, '1-on-1 meeting table must block movement');

    const warRoomHit = colMgr.checkCollision(new THREE.Vector3(-20, 2.8, -4), 0.40);
    assert.strictEqual(warRoomHit.hasCollision, true, 'Security War Room table must block movement');

    const engRoomHit = colMgr.checkCollision(new THREE.Vector3(-20, 2.8, -12), 0.40);
    assert.strictEqual(engRoomHit.hasCollision, true, 'Engineering meeting table must block movement');

    const researchHit = colMgr.checkCollision(new THREE.Vector3(20, 2.8, -4), 0.40);
    assert.strictEqual(researchHit.hasCollision, true, 'Research Lab table must block movement');

    // Premium Review Room table sits in the Zone E north-east quarter (moved off the entrance promenade at (0, -15))
    const premiumHit = colMgr.checkCollision(new THREE.Vector3(9.5, 2.8, -17), 0.40);
    assert.strictEqual(premiumHit.hasCollision, true, 'Premium review table must block movement');

    // Tiki Counter & Task Board
    const tikiHit = colMgr.checkCollision(new THREE.Vector3(23, 2.8, 4), 0.40);
    assert.strictEqual(tikiHit.hasCollision, true, 'Tiki bar counter must block movement');

    const boardHit = colMgr.checkCollision(new THREE.Vector3(0, 3.5, -10.4), 0.40);
    assert.strictEqual(boardHit.hasCollision, true, 'Task board must block movement');

    // Free Walkway
    const freeDeck = colMgr.checkCollision(new THREE.Vector3(0, 2.8, 0), 0.40);
    assert.strictEqual(freeDeck.hasCollision, false, 'Free central walkway must be unobstructed');
  });

  // ===========================================================================
  // 4. Normal-Aligned Sliding Deflection Along Obstacles
  // ===========================================================================
  await t.test('4. Smooth Tangent Sliding Deflection along Obstacle Surfaces', () => {
    const colMgr = new CollisionManager();

    // Player at (0, 2.8, -4.5) attempting to walk straight north (-Z) directly into Ava desk (Z in [-6.9, -5.1])
    const pos = new THREE.Vector3(0, 2.8, -4.5);
    const vel = new THREE.Vector3(2.0, 0, -4.0); // Moving north-east diagonally into the desk

    const slideRes = colMgr.resolveSliding(pos, vel, 0.40, 1.80, 0.05);

    assert.strictEqual(slideRes.hadCollision, true, 'Must detect obstacle collision');
    // Forward velocity (-Z) into the south surface of desk is blocked, but tangential velocity (+X) is preserved!
    assert.ok(slideRes.effectiveVelocity.x > 0, 'Tangential slide velocity must be preserved');
    assert.ok(slideRes.nextPosition.x > pos.x, 'Position must slide sideways along desk edge');
    assert.ok(slideRes.nextPosition.z > -5.2, 'Position must not penetrate desk interior');
  });

  // ===========================================================================
  // 5. Island and Coastal Boundary Enforcement
  // ===========================================================================
  await t.test('5. Island Perimeter and Coastal Boundary Clamping', () => {
    const boundaryMgr = new EnvironmentBoundaryManager();

    // Inside zone
    assert.strictEqual(boundaryMgr.isWithinNavigableZone(0, 0), true);
    assert.strictEqual(boundaryMgr.isWithinNavigableZone(20, 20), true);

    // Beyond outer perimeter
    assert.strictEqual(boundaryMgr.isWithinNavigableZone(50, 0), false, 'Beyond east border');
    assert.strictEqual(boundaryMgr.isWithinNavigableZone(-50, 0), false, 'Beyond west border');
    assert.strictEqual(boundaryMgr.isWithinNavigableZone(0, 45), false, 'Beyond south ocean');

    // Clamping
    const clampedBeyondEast = boundaryMgr.clampToBounds(new THREE.Vector3(50, 2.8, 0), 0.40);
    assert.strictEqual(clampedBeyondEast.wasClamped, true);
    assert.ok(clampedBeyondEast.position.x <= 35.6, 'X should be clamped to valid island width');
  });

  // ===========================================================================
  // 6. First-Person Boss Mode Movement & Camera Invariants
  // ===========================================================================
  await t.test('6. First-Person Boss Mode Kinematics, Sprinting, and Head-Clipping Invariant', () => {
    const camera = new THREE.PerspectiveCamera();
    const scene = new THREE.Scene();
    const mockDom = { addEventListener() {}, removeEventListener() {} };
    const registry = new InteractionRegistry();
    const controller = new FirstPersonBossController(camera, scene, mockDom, registry);

    const appearance = generateEmployeeAppearance({ id: 'boss-user', name: 'Boss' });
    const bossChar = new VoxelCharacter('boss-user', 'Boss', appearance);
    controller.setBossCharacter(bossChar);

    // Enable first person mode
    controller.enable();
    assert.strictEqual(controller.enabled, true);
    assert.strictEqual(bossChar.joints.headPivot.visible, false, 'Boss head must be hidden in FP mode to avoid camera clipping');

    // Mouse look clamping: +100 degrees clamped to ~80 degrees (PI * 0.44)
    controller.setPointerLocked(true);
    controller.handleMouseMove(0, 5000);
    assert.ok(controller.pitch <= Math.PI * 0.44 + 0.01, 'Pitch must be clamped to safe upward angle');
    controller.handleMouseMove(0, -10000);
    assert.ok(controller.pitch >= -Math.PI * 0.44 - 0.01, 'Pitch must be clamped to safe downward angle');

    // Disable first person mode
    controller.disable();
    assert.strictEqual(controller.enabled, false);
    assert.strictEqual(bossChar.joints.headPivot.visible, true, 'Boss head visibility must be restored on exit');

    controller.dispose();
  });

  // ===========================================================================
  // 7. Frame-Rate Independence Across 30, 60, and 120 FPS
  // ===========================================================================
  await t.test('7. Frame-Rate Independence Across 30, 60, and 120 FPS Simulation', () => {
    const runSimulationAtFps = (fps: number, durationSec: number): number => {
      const colMgr = new CollisionManager();
      const groundDetector = new GroundDetector();
      const boundaryMgr = new EnvironmentBoundaryManager();
      const controller = new KinematicCharacterController(
        colMgr,
        groundDetector,
        boundaryMgr,
        new THREE.Vector3(0, 2.8, 0)
      );
      // Continuous forward input (+X)
      controller.setDesiredWorldDirection(new THREE.Vector3(1, 0, 0), false);

      const dt = 1 / fps;
      const totalSteps = Math.round(fps * durationSec);
      for (let i = 0; i < totalSteps; i++) {
        controller.update(dt);
      }
      return controller.position.x;
    };

    const dist30Fps = runSimulationAtFps(30, 1.0);
    const dist60Fps = runSimulationAtFps(60, 1.0);
    const dist120Fps = runSimulationAtFps(120, 1.0);

    const maxDelta = Math.max(
      Math.abs(dist60Fps - dist30Fps),
      Math.abs(dist60Fps - dist120Fps)
    );

    // In a 1-second sprint from 0 speed, acceleration takes ~0.2s then walks at 4.5m/s. Distance is ~3.5-4.2m.
    assert.ok(dist60Fps > 3.0, `Distance at 60 FPS should be substantive: ${dist60Fps}`);
    assert.ok(
      maxDelta < 0.25,
      `Distance variation across 30, 60, and 120 FPS must be minimal (observed delta: ${maxDelta.toFixed(3)}m)`
    );
  });

  // ===========================================================================
  // 8. Character Animation Synchronization & Foot-Sliding Elimination
  // ===========================================================================
  await t.test('8. Animation Synchronization & Leg Frequency Scaling with Ground Speed', () => {
    const colMgr = new CollisionManager();
    const groundDetector = new GroundDetector();
    const boundaryMgr = new EnvironmentBoundaryManager();
    const controller = new KinematicCharacterController(
      colMgr,
      groundDetector,
      boundaryMgr,
      new THREE.Vector3(0, 2.8, 0)
    );

    // Stationary controller
    assert.strictEqual(controller.getGroundSpeed(), 0);
    assert.strictEqual(controller.getLegSwingFrequency(), 0, 'Stationary character must have 0 leg swing frequency');

    // Walking controller (accelerate for 0.5s)
    controller.setDesiredWorldDirection(new THREE.Vector3(1, 0, 0), false);
    for (let i = 0; i < 30; i++) controller.update(0.01667);

    const walkSpeed = controller.getGroundSpeed();
    assert.ok(walkSpeed > 3.0, 'Walking character should attain target speed');
    const walkFreq = controller.getLegSwingFrequency(8.0);
    assert.ok(walkFreq >= 7.0 && walkFreq <= 10.0, `Leg swing frequency should scale with speed: ${walkFreq}`);

    // Sprinting controller (accelerate with sprint)
    controller.setDesiredWorldDirection(new THREE.Vector3(1, 0, 0), true);
    for (let i = 0; i < 30; i++) controller.update(0.01667);

    const sprintSpeed = controller.getGroundSpeed();
    assert.ok(sprintSpeed > walkSpeed, 'Sprint speed must exceed walk speed');
    const sprintFreq = controller.getLegSwingFrequency(8.0);
    assert.ok(sprintFreq > walkFreq, 'Leg swing frequency must increase during sprinting');
  });

  // ===========================================================================
  // 9. Multi-Character Obstacle Avoidance & Separation Steering
  // ===========================================================================
  await t.test('9. Multi-Character Steering, Whisker Obstacle Avoidance, and Separation', () => {
    const colMgr = new CollisionManager();
    const groundDetector = new GroundDetector();
    const boundaryMgr = new EnvironmentBoundaryManager();

    // Agent A heading towards (0, 2.8, -8), which sits behind Ava desk at (0, 2.8, -6)
    const agentA = new KinematicCharacterController(
      colMgr,
      groundDetector,
      boundaryMgr,
      new THREE.Vector3(0, 2.8, -3.5),
      DEFAULT_AGENT_KINEMATICS
    );

    // Colleague Agent B standing slightly to the right at (0.4, 2.8, -4.5)
    const agentBPos = new THREE.Vector3(0.4, 2.8, -4.5);

    agentA.steerTowards(new THREE.Vector3(0, 2.8, -8), [agentBPos]);
    agentA.update(0.01667);

    // Steering should deflect away from the desk normal and away from Agent B
    assert.ok(
      Math.abs(agentA.velocity.x) > 0.05,
      `Agent A should steer horizontally away from obstacle and colleague: ${agentA.velocity.x}`
    );
  });

  // ===========================================================================
  // 10. Physics Debug Renderer Lifecycle
  // ===========================================================================
  await t.test('10. Physics Debug Renderer Visualization & Clean Disposal', () => {
    const scene = new THREE.Scene();
    const colMgr = new CollisionManager();
    const debugRenderer = new PhysicsDebugRenderer(scene, colMgr);

    assert.strictEqual(debugRenderer.enabled, false);
    debugRenderer.setEnabled(true);
    assert.strictEqual(debugRenderer.enabled, true);

    const debugGroup = scene.getObjectByName('physics_debug_group');
    assert.ok(debugGroup, 'Physics debug group must exist in scene');
    assert.strictEqual(debugGroup.visible, true);
    assert.ok(debugGroup.children.length > 5, 'Must contain wireframe segments for colliders');

    // Toggle
    debugRenderer.toggle();
    assert.strictEqual(debugRenderer.enabled, false);

    // Dispose
    debugRenderer.dispose();
    assert.strictEqual(scene.getObjectByName('physics_debug_group'), undefined, 'Debug group must be cleaned from scene');
  });

});

