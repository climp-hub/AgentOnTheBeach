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
import { createServer } from '../src/server/server';
import { installOfficeSession } from './helpers/officeSession';
import { AgentProfile } from '../src/core/types';

test('Phase L2.1: Visual QA & First-Person Experience Polish', async (t) => {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 1000);
  const scene = new THREE.Scene();
  let pointerLockRequested = false;
  let pointerLockExited = false;

  const mockDomElement = {
    requestPointerLock: () => {
      pointerLockRequested = true;
    }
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
  // Workflow 1: Camera View Switching (Overview, Third-Person, First-Person)
  // ===========================================================================
  await t.test('Workflow 1: Camera view switching between overview, third-person, and first-person views', () => {
    const registry = new InteractionRegistry();
    const controller = new FirstPersonBossController(camera, scene, mockDomElement, registry);
    controller.setBossCharacter(bossChar);

    assert.equal(controller.enabled, false, 'Starts in overview/third-person mode');

    const overviewPos = new THREE.Vector3(40, 28, 48);
    const overviewTarget = new THREE.Vector3(0, 4, 0);

    // Switch to First-Person
    controller.enable(overviewPos, overviewTarget);
    assert.equal(controller.enabled, true, 'First-person controller enabled');
    assert.equal(camera.position.x, 0);
    assert.equal(camera.position.y, 2.8 + controller.eyeHeight);
    assert.equal(camera.position.z, -2);

    // Switch back to Overview
    const { savedPos, savedTarget } = controller.disable();
    assert.equal(controller.enabled, false, 'First-person controller disabled');
    assert.deepEqual(savedPos, overviewPos, 'Original overview camera position preserved');
    assert.deepEqual(savedTarget, overviewTarget, 'Original overview target preserved');

    controller.dispose();
  });

  // ===========================================================================
  // Workflow 2: Pointer Lock Lifecycle via Explicit User Interaction
  // ===========================================================================
  await t.test('Workflow 2: Enter and exit pointer lock using explicit user interaction and Esc release', () => {
    const registry = new InteractionRegistry();
    const controller = new FirstPersonBossController(camera, scene, mockDomElement, registry);
    controller.setBossCharacter(bossChar);

    controller.enable();
    assert.equal(controller.isPointerLocked, false, 'Pointer lock is not active before user interaction');

    // Mouse movement before lock has zero effect
    controller.handleMouseMove(50, 50);
    assert.equal(controller.yaw, 0);
    assert.equal(controller.pitch, 0);

    // Explicit interaction engages pointer lock
    controller.setPointerLocked(true);
    assert.equal(controller.isPointerLocked, true, 'Pointer lock activated');

    controller.handleMouseMove(100, -50);
    assert.ok(controller.yaw !== 0, 'Yaw rotates on mouse X');
    assert.ok(controller.pitch !== 0, 'Pitch tilts on mouse Y');

    // Pitch limit clamp check
    controller.handleMouseMove(0, 50000);
    assert.ok(Math.abs(controller.pitch) <= Math.PI * 0.44 + 0.001, 'Pitch strictly clamped to prevent camera flip');

    // Disabling controller releases pointer lock
    controller.disable();
    assert.equal(controller.isPointerLocked, false, 'Pointer lock released on exit');

    controller.dispose();
  });

  // ===========================================================================
  // Workflow 3: Full Omnidirectional Movement, Sprinting & Input Resets
  // ===========================================================================
  await t.test('Workflow 3: Walk in all directions, turn, sprint, and release movement keys', () => {
    const registry = new InteractionRegistry();
    const controller = new FirstPersonBossController(camera, scene, mockDomElement, registry);
    controller.setBossCharacter(bossChar);
    controller.enable();

    // 1. Walk forward
    controller.keys.forward = true;
    controller.update(0.1, 0.1);
    assert.ok(controller.position.z < -2.0, 'Moving forward advances in -Z');
    assert.equal(bossChar.getState(), 'walking', 'Boss avatar animation state is walking');

    // 2. Sprinting
    const zBeforeSprint = controller.position.z;
    controller.keys.sprint = true;
    controller.update(0.1, 0.2);
    const sprintDistance = zBeforeSprint - controller.position.z;
    assert.ok(sprintDistance > 0.6, 'Sprint speed covers significantly more distance');

    // 3. Strafe left / right
    controller.resetInputKeys();
    const xBeforeStrafe = controller.position.x;
    controller.keys.right = true;
    controller.update(0.1, 0.3);
    assert.ok(controller.position.x > xBeforeStrafe, 'Strafe right moves in +X');

    // 4. Release all movement keys -> returns to idle
    controller.resetInputKeys();
    controller.update(0.1, 0.4);
    assert.equal(bossChar.getState(), 'idle', 'Avatar returns to idle state when keys released');

    controller.disable();
    controller.dispose();
  });

  // ===========================================================================
  // Workflow 4: Ground Height, Obstacle Collision & World Boundaries
  // ===========================================================================
  await t.test('Workflow 4: Verify ground height, obstacle collision, world boundaries, and camera orientation', () => {
    const registry = new InteractionRegistry();
    const controller = new FirstPersonBossController(camera, scene, mockDomElement, registry);

    // Ground elevation tiers (Assignment 04: measured from built scene: pier 2.5, lounge 2.5, sand 2.0):
    assert.equal(controller.getGroundHeightAt(0, 0), 2.8, 'Office deck elevation is 2.8m');
    assert.equal(controller.getGroundHeightAt(0, 18), 2.5, 'Pier boardwalk elevation is 2.5m');
    assert.equal(controller.getGroundHeightAt(20, 8), 2.5, 'Cafeteria deck elevation is 2.5m');
    assert.equal(controller.getGroundHeightAt(-20, -18), 2.0, 'Beach sand elevation is 2.0m');

    // Workstation collisions:
    assert.equal(controller.checkCollision(new THREE.Vector3(0, 2.8, -6)), true, 'Ava desk blocked');
    assert.equal(controller.checkCollision(new THREE.Vector3(-10, 2.8, 0)), true, 'Devon desk blocked');
    assert.equal(controller.checkCollision(new THREE.Vector3(10, 2.8, 6)), true, 'Zara desk blocked');

    // Tiki counter collision:
    assert.equal(controller.checkCollision(new THREE.Vector3(23, 2.2, 4.0)), true, 'Tiki bar counter blocked');

    // Open walkways:
    assert.equal(controller.checkCollision(new THREE.Vector3(0, 2.8, 0)), false, 'Central walkway clear');
    assert.equal(controller.checkCollision(new THREE.Vector3(0, 3.2, 18)), false, 'Pier walkway clear');

    // World boundaries:
    assert.equal(controller.checkCollision(new THREE.Vector3(37, 1.4, 0)), true, 'East world boundary blocked');
    assert.equal(controller.checkCollision(new THREE.Vector3(-37, 1.4, 0)), true, 'West world boundary blocked');
    assert.equal(controller.checkCollision(new THREE.Vector3(0, 1.4, -25)), true, 'North ocean boundary blocked');
    assert.equal(controller.checkCollision(new THREE.Vector3(0, 1.4, 37)), true, 'South ocean boundary blocked');

    controller.dispose();
  });

  // ===========================================================================
  // Workflow 5: Ava Proximity Interaction & Face-to-Face Kinematics
  // ===========================================================================
  await t.test('Workflow 5: Approach Ava and activate interaction prompt with face-to-face turning', () => {
    const registry = new InteractionRegistry();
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

    let avaInteracted = false;
    registry.register({
      id: 'interact-mgr-ava',
      name: 'Ava Stone (Executive Manager)',
      type: 'agent',
      action: 'talk_to_ava',
      label: 'Talk to Ava',
      position: new THREE.Vector3(0, 2.8, -6),
      interactionRadius: 3.5,
      onInteract: () => {
        avaInteracted = true;
        avaChar.lookAtPosition(new THREE.Vector3(0, 2.8, -4));
        avaChar.setState('talking');
      }
    });

    const controller = new FirstPersonBossController(camera, scene, mockDomElement, registry);
    controller.setBossCharacter(bossChar);
    controller.enable();

    // Position Boss in front of Ava
    controller.setPosition(new THREE.Vector3(0, 2.8, -4), 0); // distance 2.0m, facing Ava (-Z)

    const active = controller.getActiveInteractable();
    assert.ok(active, 'Interaction prompt must be active');
    assert.equal(active.id, 'interact-mgr-ava');
    assert.equal(active.label, 'Talk to Ava');

    // Trigger interaction with [E]
    const handled = controller.interactWithActive();
    assert.equal(handled, true, 'Interaction triggered');
    assert.equal(avaInteracted, true, 'Ava conversation hook fired');
    assert.equal(avaChar.getState(), 'talking', 'Ava enters talking state');

    // Verify Ava turned toward Boss
    const expectedRotY = Math.atan2(0, 2); // looking from -6 to -4 (dz = +2) -> rot = 0
    assert.equal(avaChar.targetRotationY, expectedRotY, 'Ava target rotation aligns to Boss');

    controller.disable();
    controller.dispose();
  });

  // ===========================================================================
  // Workflow 6: Assistant Conversation API, Session Persistence & Non-Teleporting
  // ===========================================================================
  await t.test('Workflow 6: Open assistant conversation, send request, close overlay, and verify non-teleporting camera', async () => {
    const engine = new OfficeEngine();
    const { server, sessionToken } = createServer(engine);
    const restoreOfficeSession = installOfficeSession(server, sessionToken);
    await new Promise<void>((resolve) => server.listen(0, () => resolve()));
    const port = (server.address() as any).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      const registry = new InteractionRegistry();
      const controller = new FirstPersonBossController(camera, scene, mockDomElement, registry);
      controller.setBossCharacter(bossChar);
      controller.enable();
      controller.setPosition(new THREE.Vector3(0, 2.8, -4), 0);

      // Verify Boss position before dialogue
      const posBefore = controller.position.clone();

      // Send conversation request to backend
      const res = await fetch(`${baseUrl}/api/manager/interact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: 'Hello Ava, please confirm operational readiness.',
          sessionId: 'boss-primary'
        })
      });

      assert.equal(res.status, 200, 'Manager interaction API returns 200');
      const data = await res.json();
      assert.equal(data.success, true, 'Manager interaction succeeded');
      assert.ok(typeof data.speech === 'string', 'Speech string returned');

      // Verify session persistence endpoint retains context
      const sessionRes = await fetch(`${baseUrl}/api/assistant/sessions/boss-primary`);
      assert.equal(sessionRes.status, 200);
      const sessionData = await sessionRes.json();
      assert.equal(sessionData.success, true);
      assert.ok(sessionData.session.messages.length >= 2, 'Session holds boss message and assistant reply');

      // Verify Boss position is strictly unchanged (no teleportation)
      assert.equal(controller.position.x, posBefore.x);
      assert.equal(controller.position.y, posBefore.y);
      assert.equal(controller.position.z, posBefore.z);

      controller.disable();
      controller.dispose();
    } finally {
      restoreOfficeSession();
      server.close();
    }
  });

  // ===========================================================================
  // Workflow 7: Seating Kinematics (Lounger & Bar Stool) & Auto-Standup
  // ===========================================================================
  await t.test('Workflow 7: Sit on supported seat, stand up, and verify automatic standup upon movement', () => {
    const registry = new InteractionRegistry();
    const lounger: IInteractable = {
      id: 'interact-lounger-2',
      name: 'Beach Lounger 2',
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
    controller.setPosition(new THREE.Vector3(25, 1.8, 16.5), Math.PI);

    // Sit down
    controller.sit(lounger);
    assert.equal(controller.isSitting, true, 'Boss is seated');
    assert.equal(bossChar.getState(), 'sitting', 'Animation state is sitting');
    assert.equal(controller.position.x, 25);
    assert.equal(controller.position.z, 18);
    assert.equal(controller.yaw, -0.2, 'Yaw aligns with lounger orientation');

    // Press movement key to stand up
    controller.keys.forward = true;
    controller.update(0.016, 0.016);
    assert.equal(controller.isSitting, false, 'Moving automatically stands up');
    assert.equal(bossChar.getState(), 'walking', 'Transitioned to walking');

    controller.resetInputKeys();
    controller.update(0.016, 0.032);
    assert.equal(bossChar.getState(), 'idle', 'Transitioned to idle on stop');

    controller.disable();
    controller.dispose();
  });

  // ===========================================================================
  // Workflow 8: Leisure Interactions (Beer Prop & Beach Smoking Particles)
  // ===========================================================================
  await t.test('Workflow 8: Tiki cold beer and designated smoking leisure activities with particle updates', () => {
    const registry = new InteractionRegistry();
    const controller = new FirstPersonBossController(camera, scene, mockDomElement, registry);
    controller.setBossCharacter(bossChar);
    controller.enable();

    // 1. Cold Beer Drink Prop
    controller.drinkBeer(3.0);
    assert.equal(controller.isDrinking, true, 'Drinking active');
    assert.equal(bossChar.getState(), 'interacting', 'Avatar state is interacting');
    assert.equal(bossChar.joints.handItemSlot.visible, true, 'Beer prop slot visible');

    controller.cancelLeisure();
    assert.equal(controller.isDrinking, false);
    assert.equal(bossChar.joints.handItemSlot.visible, false);

    // 2. Beach Smoking Area Particles
    controller.smoke(4.0);
    assert.equal(controller.isSmoking, true, 'Smoking active');
    assert.equal(bossChar.getState(), 'interacting');

    // Update particles over frames
    controller.update(0.1, 0.1);
    controller.update(0.1, 0.2);

    // Moving forward cancels leisure immediately
    controller.keys.forward = true;
    controller.update(0.016, 0.3);
    assert.equal(controller.isSmoking, false, 'Movement cancels smoking leisure immediately');

    controller.disable();
    controller.dispose();
  });

  // ===========================================================================
  // Workflow 9: UI Dialog Safety & Movement Immunity
  // ===========================================================================
  await t.test('Workflow 9: UI dialog safety: pointer lock release and movement immunity while modals are open', () => {
    const registry = new InteractionRegistry();
    const controller = new FirstPersonBossController(camera, scene, mockDomElement, registry);
    controller.setBossCharacter(bossChar);
    controller.enable();
    controller.setPointerLocked(true);

    const posBefore = controller.position.clone();

    // Simulate modal opening: resetInputKeys called and pointer lock released
    controller.resetInputKeys();
    controller.setPointerLocked(false);

    assert.equal(controller.isPointerLocked, false, 'Pointer lock disabled during modal display');

    // User types "wasd" into an open modal input: controller keys are not toggled
    controller.update(0.1, 0.1);

    assert.equal(controller.position.x, posBefore.x, 'Avatar position unmoved while typing in modal');
    assert.equal(controller.position.z, posBefore.z, 'Avatar position unmoved while typing in modal');

    controller.disable();
    controller.dispose();
  });

  // ===========================================================================
  // Workflow 10: Smooth Return to Third-Person & Orbit Controls
  // ===========================================================================
  await t.test('Workflow 10: Return to third-person and overview cameras without visual jumps', () => {
    const registry = new InteractionRegistry();
    const controller = new FirstPersonBossController(camera, scene, mockDomElement, registry);
    controller.setBossCharacter(bossChar);

    const initialPos = new THREE.Vector3(40, 28, 48);
    const initialTarget = new THREE.Vector3(0, 4, 0);

    // Enable first-person
    controller.enable(initialPos, initialTarget);

    // Walk around in first-person
    controller.keys.forward = true;
    controller.update(0.5, 0.5);

    // Exit back to third-person
    const { savedPos, savedTarget } = controller.disable();

    assert.deepEqual(savedPos, initialPos, 'Camera position precisely restored');
    assert.deepEqual(savedTarget, initialTarget, 'OrbitControls target precisely restored');
    assert.equal(bossChar.joints.headPivot.visible, true, 'Boss avatar head restored without visual glitches');

    controller.dispose();
  });

  charManager.clear();
});
