import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import fs from 'fs';
import path from 'path';

import { 
  VoxelCharacter, 
  CharacterManager, 
  generateEmployeeAppearance, 
  VoxelResourceCache,
  InteractionRegistry,
  IInteractable,
  FirstPersonBossController
} from '../src/character';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { AgentProfile } from '../src/core/types';

test('Phase L2: First-Person Boss Mode & Interactive Beach Office', async (t) => {

  // Setup common mock Three.js environment
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 1000);
  const scene = new THREE.Scene();
  const mockDomElement = {
    requestPointerLock: () => {}
  };

  const charManager = CharacterManager.getInstance();
  charManager.setScene(scene);

  const bossProfile: Partial<AgentProfile> = {
    id: 'boss-user',
    name: 'Executive Boss',
    department: 'Executive',
    level: 'EXECUTIVE'
  };

  const bossChar = charManager.createOrUpdateCharacter(
    bossProfile,
    new THREE.Vector3(0, 2.8, -2),
    0
  );

  // ===========================================================================
  // Test 1: First-Person mode entry, exit lifecycle, and camera restoration
  // ===========================================================================
  await t.test('1. First-Person mode entry, exit lifecycle, and camera restoration', () => {
    const registry = new InteractionRegistry();
    const controller = new FirstPersonBossController(camera, scene, mockDomElement, registry);
    controller.setBossCharacter(bossChar);

    assert.equal(controller.enabled, false, 'Controller must start disabled');

    const initialCameraPos = new THREE.Vector3(40, 28, 48);
    const initialCameraTarget = new THREE.Vector3(0, 4, 0);

    // Enter First-Person
    controller.enable(initialCameraPos, initialCameraTarget);
    assert.equal(controller.enabled, true, 'Controller must be enabled');

    // Camera must match Boss position + eyeHeight
    assert.equal(camera.position.x, 0);
    assert.equal(camera.position.y, 2.8 + controller.eyeHeight);
    assert.equal(camera.position.z, -2);

    // Exit First-Person
    const { savedPos, savedTarget } = controller.disable();
    assert.equal(controller.enabled, false, 'Controller must be disabled');
    assert.deepEqual(savedPos, initialCameraPos, 'Saved camera position must be returned for restoration');
    assert.deepEqual(savedTarget, initialCameraTarget, 'Saved camera target must be returned for restoration');

    controller.dispose();
  });

  // ===========================================================================
  // Test 2: Pointer lock lifecycle and mouse-look orientation
  // ===========================================================================
  await t.test('2. Pointer lock lifecycle and mouse-look orientation', () => {
    const registry = new InteractionRegistry();
    const controller = new FirstPersonBossController(camera, scene, mockDomElement, registry);
    controller.setBossCharacter(bossChar);
    controller.enable();

    assert.equal(controller.isPointerLocked, false, 'Pointer lock must be false until user interaction');

    // Mouse move should be ignored when pointer lock is not active
    controller.handleMouseMove(100, 50);
    assert.equal(controller.yaw, 0);
    assert.equal(controller.pitch, 0);

    // Explicit user activation enables pointer lock
    controller.setPointerLocked(true);
    assert.equal(controller.isPointerLocked, true);

    controller.handleMouseMove(50, 25);
    assert.ok(controller.yaw !== 0, 'Yaw must update on mouse X movement');
    assert.ok(controller.pitch !== 0, 'Pitch must update on mouse Y movement');

    // Pitch clamping test: extreme mouse up/down movement must be clamped to avoid inversion
    controller.handleMouseMove(0, 10000);
    const maxPitch = Math.PI * 0.44;
    assert.ok(controller.pitch >= -maxPitch && controller.pitch <= maxPitch, 'Pitch must be clamped to safe vertical limits');

    // Look direction vector should be normalized and point in 3D direction
    const lookDir = controller.getLookDirection();
    assert.ok(Math.abs(lookDir.length() - 1.0) < 0.001, 'Look direction must be a unit vector');

    controller.disable();
    controller.dispose();
  });

  // ===========================================================================
  // Test 3: Keyboard movement, sprinting speed limits, and input resets
  // ===========================================================================
  await t.test('3. Keyboard movement, sprinting speed limits, and input resets', () => {
    const registry = new InteractionRegistry();
    const controller = new FirstPersonBossController(camera, scene, mockDomElement, registry);
    controller.setBossCharacter(bossChar);
    controller.enable();

    // Walking forward
    controller.keys.forward = true;
    controller.yaw = 0; // Facing negative Z
    const startZ = controller.position.z;

    controller.update(0.1, 0.1); // 100ms
    const walkedDistance = startZ - controller.position.z;
    assert.ok(walkedDistance > 0, 'Moving forward must advance player in look direction');

    // Sprinting with Shift
    controller.keys.sprint = true;
    const preSprintZ = controller.position.z;
    controller.update(0.1, 0.2);
    const sprintDistance = preSprintZ - controller.position.z;
    assert.ok(sprintDistance > walkedDistance * 1.3, 'Sprint speed must exceed walk speed');

    // Verify resetInputKeys
    controller.resetInputKeys();
    assert.equal(controller.keys.forward, false);
    assert.equal(controller.keys.backward, false);
    assert.equal(controller.keys.left, false);
    assert.equal(controller.keys.right, false);
    assert.equal(controller.keys.sprint, false);

    controller.disable();
    controller.dispose();
  });

  // ===========================================================================
  // Test 4: Ground height detection and obstacle collision boundaries
  // ===========================================================================
  await t.test('4. Ground height detection and obstacle collision boundaries', () => {
    const registry = new InteractionRegistry();
    const controller = new FirstPersonBossController(camera, scene, mockDomElement, registry);

    // Deck height
    assert.equal(controller.getGroundHeightAt(0, 0), 2.8, 'Main deck ground height must be 2.8');
    // Pier height (Assignment 04: measured 2.5 from built scene)
    assert.equal(controller.getGroundHeightAt(0, 20), 2.5, 'Pier ground height must be 2.5');
    // Cafeteria deck height (Assignment 04: measured 2.5 from built scene)
    assert.equal(controller.getGroundHeightAt(20, 8), 2.5, 'Cafeteria deck ground height must be 2.5');
    // Beach sand height (Assignment 04: measured 2.0 from built scene)
    assert.equal(controller.getGroundHeightAt(-25, -15), 2.0, 'Beach sand ground height must be 2.0');

    // Island boundaries
    assert.equal(controller.checkCollision(new THREE.Vector3(50, 2.8, 0)), true, 'Beyond east island boundary must collide');
    assert.equal(controller.checkCollision(new THREE.Vector3(-50, 2.8, 0)), true, 'Beyond west island boundary must collide');

    // Desk obstacle check (e.g. Ava desk at (0, -6))
    const avaDeskHit = controller.checkCollision(new THREE.Vector3(0, 2.8, -6));
    assert.equal(avaDeskHit, true, 'Walking inside desk bounding box must trigger collision');

    // Free deck walkway
    const freeDeckWalk = controller.checkCollision(new THREE.Vector3(0, 2.8, 0));
    assert.equal(freeDeckWalk, false, 'Free deck space must have zero collision');

    controller.dispose();
  });

  // ===========================================================================
  // Test 5: Boss avatar player identity and head clipping prevention
  // ===========================================================================
  await t.test('5. Boss avatar player identity and head clipping prevention', () => {
    const registry = new InteractionRegistry();
    const controller = new FirstPersonBossController(camera, scene, mockDomElement, registry);
    controller.setBossCharacter(bossChar);

    assert.equal(controller.getBossCharacter()?.id, 'boss-user', 'Boss character must be player avatar');
    assert.ok(bossChar.joints.headPivot.visible, 'Head pivot mesh must initially be visible');

    // Enabling First-Person mode must hide head pivot to prevent inside-mesh clipping
    controller.enable();
    assert.equal(bossChar.joints.headPivot.visible, false, 'Head pivot mesh must be hidden in First-Person mode');

    // Disabling First-Person mode must restore head visibility
    controller.disable();
    assert.equal(bossChar.joints.headPivot.visible, true, 'Head pivot mesh visibility must be restored on exit');

    controller.dispose();
  });

  // ===========================================================================
  // Test 6: Typed interaction registry, proximity checking, and look gating
  // ===========================================================================
  await t.test('6. Typed interaction registry, proximity checking, and look gating', () => {
    const registry = new InteractionRegistry();
    registry.clear();

    const chair: IInteractable = {
      id: 'test-chair',
      name: 'Deck Chair',
      type: 'chair',
      action: 'sit',
      label: 'Sit Down',
      position: new THREE.Vector3(0, 2.8, -4),
      interactionRadius: 3.0
    };

    registry.register(chair);
    assert.equal(registry.getCount(), 1);
    assert.equal(registry.get('test-chair')?.name, 'Deck Chair');

    // Player standing at (0, 2.8, -2) looking forward towards (0, 2.8, -4) -> Distance = 2.0m (< 3.0m)
    const playerPos = new THREE.Vector3(0, 2.8, -2);
    const lookForward = new THREE.Vector3(0, 0, -1);
    const bestForward = registry.findBestInteractable(playerPos, lookForward, 3.5);
    assert.ok(bestForward, 'Interactable directly in front within radius must be found');
    assert.equal(bestForward.id, 'test-chair');

    // Player facing backward away from chair (lookDir = (0, 0, 1))
    const lookBackward = new THREE.Vector3(0, 0, 1);
    const bestBackward = registry.findBestInteractable(playerPos, lookBackward, 3.5);
    assert.equal(bestBackward, null, 'Interactable behind player must be rejected');

    // Player standing too far away (> 3.5m)
    const playerFar = new THREE.Vector3(0, 2.8, 10);
    const bestFar = registry.findBestInteractable(playerFar, lookForward, 3.5);
    assert.equal(bestFar, null, 'Interactable beyond max distance must be rejected');
  });

  // ===========================================================================
  // Test 7: Manager Ava 3D conversation trigger and camera retention
  // ===========================================================================
  await t.test('7. Manager Ava 3D conversation trigger and camera retention', () => {
    const registry = new InteractionRegistry();
    let avaTalkTriggered = false;

    // Ava character
    const avaProfile: Partial<AgentProfile> = {
      id: 'mgr-ava',
      name: 'Ava Stone',
      department: 'Executive',
      level: 'MANAGER'
    };
    const avaChar = charManager.createOrUpdateCharacter(
      avaProfile,
      new THREE.Vector3(0, 2.8, -6),
      0
    );

    registry.register({
      id: 'interact-mgr-ava',
      name: 'Ava Stone (Executive Manager)',
      type: 'agent',
      action: 'talk_to_ava',
      label: 'Talk to Ava',
      position: new THREE.Vector3(0, 2.8, -6),
      interactionRadius: 3.5,
      onInteract: () => {
        avaTalkTriggered = true;
        avaChar.setState('talking');
      }
    });

    const controller = new FirstPersonBossController(camera, scene, mockDomElement, registry);
    controller.setBossCharacter(bossChar);
    controller.enable();
    controller.setPosition(new THREE.Vector3(0, 2.8, -4), 0); // In front of Ava (distance 2.0m)

    const active = controller.getActiveInteractable();
    assert.ok(active);
    assert.equal(active.id, 'interact-mgr-ava');
    assert.equal(active.label, 'Talk to Ava');

    // Execute interaction with E
    const executed = controller.interactWithActive();
    assert.equal(executed, true);
    assert.equal(avaTalkTriggered, true, 'Ava conversation hook must be triggered');
    assert.equal(avaChar.getState(), 'talking', 'Ava must enter talking animation state');

    // Player position must not teleport or jump during dialogue
    assert.equal(controller.position.x, 0);
    assert.equal(controller.position.y, 2.8);
    assert.equal(controller.position.z, -4);

    controller.disable();
    controller.dispose();
  });

  // ===========================================================================
  // Test 8: Chair and beach lounger seating mechanics and standing up
  // ===========================================================================
  await t.test('8. Chair and beach lounger seating mechanics and standing up', () => {
    const registry = new InteractionRegistry();
    const lounger: IInteractable = {
      id: 'test-lounger',
      name: 'Beach Lounger',
      type: 'chair',
      action: 'sit',
      label: 'Sit on Beach Lounger',
      position: new THREE.Vector3(25, 1.8, 18),
      orientation: -0.2,
      interactionRadius: 3.0
    };
    registry.register(lounger);

    const controller = new FirstPersonBossController(camera, scene, mockDomElement, registry);
    controller.setBossCharacter(bossChar);
    controller.enable();
    controller.setPosition(new THREE.Vector3(25, 1.8, 16.5), Math.PI); // Facing positive Z towards lounger at z=18

    // Execute sit
    controller.interactWithActive();
    assert.equal(controller.isSitting, true, 'Boss must be seated');
    assert.equal(bossChar.getState(), 'sitting', 'Boss avatar animation state must be sitting');
    assert.equal(controller.position.x, 25);
    assert.equal(controller.position.z, 18);
    assert.equal(controller.yaw, -0.2, 'Boss yaw must align to chair orientation');

    // Pressing WASD movement triggers stand up and starts walking
    controller.keys.forward = true;
    controller.update(0.016, 0.016);
    assert.equal(controller.isSitting, false, 'Moving must automatically stand up');
    assert.equal(bossChar.getState(), 'walking', 'Moving must transition avatar to walking state');

    // Stopping movement restores idle state
    controller.resetInputKeys();
    controller.update(0.016, 0.032);
    assert.equal(bossChar.getState(), 'idle', 'Stopping movement must return avatar to idle state');

    controller.disable();
    controller.dispose();
  });

  // ===========================================================================
  // Test 9: Tiki bar cold beer and designated smoking leisure interactions
  // ===========================================================================
  await t.test('9. Tiki bar cold beer and designated smoking leisure interactions', () => {
    const registry = new InteractionRegistry();
    const controller = new FirstPersonBossController(camera, scene, mockDomElement, registry);
    controller.setBossCharacter(bossChar);
    controller.enable();

    // 1. Beer Interaction
    controller.drinkBeer(4.0);
    assert.equal(controller.isDrinking, true, 'Drinking state must be active');
    assert.equal(bossChar.getState(), 'interacting', 'Avatar state must be interacting');
    assert.ok(bossChar.joints.handItemSlot.visible, 'Hand item slot must be visible with drink prop');

    // Cancelling leisure (or moving) immediately restores normal posture
    controller.cancelLeisure();
    assert.equal(controller.isDrinking, false);
    assert.equal(bossChar.joints.handItemSlot.visible, false);

    // 2. Smoking Interaction
    controller.smoke(6.0);
    assert.equal(controller.isSmoking, true, 'Smoking state must be active');
    assert.equal(bossChar.getState(), 'interacting');

    // Moving forward cancels smoking
    controller.keys.forward = true;
    controller.update(0.016, 0.016);
    assert.equal(controller.isSmoking, false, 'Movement must immediately cancel smoking leisure state');

    controller.disable();
    controller.dispose();
  });

  // ===========================================================================
  // Test 10: Invariant: First-person & leisure interactions never mutate business state
  // ===========================================================================
  await t.test('10. Strict invariant: First-person mode and leisure interactions never mutate business state', () => {
    const engine = new OfficeEngine();
    engine.stopAutonomousSocialLoop();
    const tasksBefore = engine.taskBoard.getAllTasks().map(t => ({ id: t.id, status: t.status }));
    const taskCountBefore = tasksBefore.length;

    // Perform multiple first-person actions, seating, drinking, smoking
    const registry = new InteractionRegistry();
    const controller = new FirstPersonBossController(camera, scene, mockDomElement, registry);
    controller.setBossCharacter(bossChar);
    controller.enable();

    controller.drinkBeer(2.0);
    controller.update(0.1, 0.1);
    controller.cancelLeisure();

    controller.smoke(2.0);
    controller.update(0.1, 0.2);
    controller.cancelLeisure();

    controller.sit({
      id: 'chair',
      name: 'Chair',
      type: 'chair',
      action: 'sit',
      label: 'Sit',
      position: new THREE.Vector3(0, 2.8, 0),
      interactionRadius: 3.0
    });
    controller.standUp();

    controller.disable();
    controller.dispose();

    const tasksAfter = engine.taskBoard.getAllTasks().map(t => ({ id: t.id, status: t.status }));
    assert.equal(tasksAfter.length, taskCountBefore, 'Task count must remain unchanged');
    assert.deepEqual(tasksAfter, tasksBefore, 'Task statuses must remain completely unchanged by cosmetic leisure actions');
  });

  charManager.clear();
});
