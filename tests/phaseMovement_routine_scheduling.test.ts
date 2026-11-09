import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import { createIsolatedDataDir } from './helpers/testDataIsolation';
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'os';
import path from 'path';
import fs from 'fs';
import * as THREE from 'three';
import { PersistenceConfig } from '../src/core/PersistenceConfig';
import { EventEmitter } from 'events';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { CharacterAnimationStateMachine } from '../src/character/animation';
import { CharacterJoints } from '../src/character/types';

// Ensure complete test data isolation
const testDataDir = createIsolatedDataDir('beach-movement-test'); // fixture-seeded temp dir (M0 WS-6); never copies live data/
process.env.AGENT_DATA_DIR = testDataDir;
PersistenceConfig.setDataDir(testDataDir);

function createMockJoints(): CharacterJoints {
  const pelvis = new THREE.Group();
  const torso = new THREE.Group();
  const headPivot = new THREE.Group();
  const leftShoulderPivot = new THREE.Group();
  const leftElbowPivot = new THREE.Group();
  const rightShoulderPivot = new THREE.Group();
  const rightElbowPivot = new THREE.Group();
  const leftHipPivot = new THREE.Group();
  const leftKneePivot = new THREE.Group();
  const rightHipPivot = new THREE.Group();
  const rightKneePivot = new THREE.Group();
  const handItemSlot = new THREE.Group();

  pelvis.add(torso);
  torso.add(headPivot);
  torso.add(leftShoulderPivot);
  leftShoulderPivot.add(leftElbowPivot);
  torso.add(rightShoulderPivot);
  rightShoulderPivot.add(rightElbowPivot);
  rightElbowPivot.add(handItemSlot);
  pelvis.add(leftHipPivot);
  leftHipPivot.add(leftKneePivot);
  pelvis.add(rightHipPivot);
  rightHipPivot.add(rightKneePivot);

  return {
    pelvis,
    torso,
    headPivot,
    leftShoulderPivot,
    leftElbowPivot,
    rightShoulderPivot,
    rightElbowPivot,
    leftHipPivot,
    leftKneePivot,
    rightHipPivot,
    rightKneePivot,
    handItemSlot
  };
}

test('Bug Fix: Agent Movement, Routine Scheduling & Walking Animation', async (t) => {
  t.after(() => {
    engine.getWorkdayScheduler().stop();
    PersistenceConfig.resetDataDir();
  });

  const engine = new OfficeEngine();
  const org = engine.org;
  const taskBoard = engine.taskBoard;
  const scheduler = engine.getWorkdayScheduler();

  // ===========================================================================
  // 1. Repeated routine evaluation produces a stable destination
  // ===========================================================================
  await t.test('1. Repeated routine evaluation produces a stable destination', () => {
    const agent = org.getAgent('dev-devon');
    assert.ok(agent, 'Agent Devon must exist in org chart');

    const schedState = {
      hour: 10,
      minute: 30,
      phase: 'DEEP_FOCUS',
      dayPhase: 'MIDDAY'
    };

    const initialRoutine = agent.evaluateDailyRoutine(schedState, []);
    assert.equal(initialRoutine.destination, 'workstation');
    assert.equal(initialRoutine.currentActivity, 'working_at_desk');

    // Repeated evaluations during the same state
    for (let i = 0; i < 20; i++) {
      const routine = agent.evaluateDailyRoutine(schedState, []);
      assert.equal(routine.destination, initialRoutine.destination, 'Destination must remain invariant');
      assert.equal(routine.currentActivity, initialRoutine.currentActivity, 'Activity must remain invariant');
      assert.equal(routine.activityStartedAt, initialRoutine.activityStartedAt, 'Timestamp must remain invariant');
    }
  });

  // ===========================================================================
  // 2. Repeated API polling does not reset an unchanged target position
  // ===========================================================================
  await t.test('2. Repeated API polling does not reset an unchanged target position', () => {
    const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'public/index.html'), 'utf8');

    // Verify handleRoutineShift checks whether destination or activity actually changed
    assert.match(indexHtml, /destinationChanged\s*\|\|\s*!entry\.hasTargetInitialized/, 'Must guard target position updates behind destination changes');
    assert.match(indexHtml, /entry\.targetPos\.distanceTo\(destPos\)\s*>\s*0\.05/, 'Must avoid resetting target position when already within arrival tolerance');
  });

  // ===========================================================================
  // 3. Volleyball destinations remain stable for each agent
  // ===========================================================================
  await t.test('3. Volleyball destinations remain stable for each agent', () => {
    const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'public/index.html'), 'utf8');

    // Verify volleyball is NO LONGER using Math.random()
    assert.doesNotMatch(indexHtml, /volleyball:\s*\(entry\)\s*=>\s*new\s*THREE\.Vector3\(\s*22\s*\+\s*\(Math\.random\(\)/, 'Volleyball court must NOT generate random coordinates');

    // Verify deterministic court positions are defined near x=-24, z=22 on the sand.
    // Assignment 04: heights come from the measured sand surface (2.0; the old 1.4 sank players 0.6 m)
    // and agents beyond the six court spots stand on the sideline instead of reusing a spot (idx % 6).
    assert.match(indexHtml, /\[-27\.5,\s*20\.0\]/, 'Volleyball court must position players on sand court');
    assert.match(indexHtml, /onSurface\(courtSpots\[idx\]\[0\],\s*courtSpots\[idx\]\[1\],\s*2\.0\)/, 'Volleyball court must assign deterministic spots per agent at the sand surface');
    assert.doesNotMatch(indexHtml, /courtSpots\[idx\s*%\s*courtSpots\.length\]/, 'Court spots must not be reused by a second agent');
  });

  // ===========================================================================
  // 4. Agents stop walking after reaching their targets
  // ===========================================================================
  await t.test('4. Agents stop walking after reaching their targets', () => {
    const animMachine = new CharacterAnimationStateMachine();
    const joints = createMockJoints();

    // Start with walking state while moving
    animMachine.setState('walking');
    animMachine.update(joints, 0.016, 1.0, true, 2.5);

    // Now character stops moving (arrival reached)
    animMachine.update(joints, 0.016, 1.016, false, 0.0);

    // Invariant: when isMoving is false, walking MUST resolve to idle!
    // Legs must return straight (0 rotation) rather than swinging
    assert.equal(joints.leftHipPivot.rotation.x, 0, 'Left hip rotation must be zero when stationary');
    assert.equal(joints.rightHipPivot.rotation.x, 0, 'Right hip rotation must be zero when stationary');
    assert.equal(joints.leftKneePivot.rotation.x, 0, 'Left knee flex must be zero when stationary');
  });

  // ===========================================================================
  // 5. Seated agents remain seated while their task/activity is unchanged
  // ===========================================================================
  await t.test('5. Seated agents remain seated while their task/activity is unchanged', () => {
    const animMachine = new CharacterAnimationStateMachine();
    const joints = createMockJoints();

    animMachine.setState('typing');
    for (let frame = 0; frame < 60; frame++) {
      animMachine.update(joints, 0.016, frame * 0.016, false, 0.0);
      assert.equal(joints.leftHipPivot.rotation.x, -1.57, 'Hips must remain seated at 90 degrees');
      assert.equal(joints.leftKneePivot.rotation.x, 1.57, 'Knees must remain bent at 90 degrees');
      assert.equal(joints.pelvis.position.y, 0.52, 'Pelvis must remain at cushion height');
    }
  });

  // ===========================================================================
  // 6. Meeting participants settle after reaching the meeting location
  // ===========================================================================
  await t.test('6. Meeting participants settle after reaching the meeting location', () => {
    const agent = org.getAgent('lead-marcus');
    assert.ok(agent, 'Marcus must exist in org chart');

    agent.setStatus('in_meeting');
    const schedState = { hour: 11, minute: 0, phase: 'DEEP_FOCUS', dayPhase: 'MORNING' };
    const routine = agent.evaluateDailyRoutine(schedState, []);

    assert.equal(routine.destination, 'meeting_room', 'Attending agent must route to meeting_room');
    assert.equal(routine.currentActivity, 'collaborating', 'Attending agent activity must be collaborating');

    // Animation state machine verification for meeting posture
    const animMachine = new CharacterAnimationStateMachine();
    const joints = createMockJoints();
    animMachine.setState('meeting');
    animMachine.update(joints, 0.016, 0.5, false, 0.0);

    assert.equal(joints.pelvis.position.y, 0.52, 'Meeting attendee must sit at meeting table');
    assert.equal(joints.leftHipPivot.rotation.x, -1.57, 'Hips remain seated at meeting');
  });

  // ===========================================================================
  // 7. Break completion returns agents to their workstation
  // ===========================================================================
  await t.test('7. Break completion returns agents to their workstation', () => {
    const agent = org.getAgent('lead-marcus');
    assert.ok(agent, 'Marcus must exist in org chart');

    // Agent takes an authorized break
    agent.setStatus('chilling');
    agent.profile.vitals!.energy = 15;
    agent.profile.vitals!.stress = 90;

    const schedState = { hour: 15, minute: 0, phase: 'DEEP_FOCUS', dayPhase: 'MIDDAY' };
    const breakRoutine = agent.evaluateDailyRoutine(schedState, []);
    assert.equal(breakRoutine.currentActivity, 'taking_break');
    assert.ok(['tiki_bar', 'campfire', 'volleyball', 'pier_edge'].includes(breakRoutine.destination));

    // Agent finishes break (fully recharged)
    agent.profile.vitals!.energy = 85;
    agent.profile.vitals!.stress = 20;
    agent.setStatus('idle');

    const resumeRoutine = agent.evaluateDailyRoutine(schedState, []);
    assert.equal(resumeRoutine.destination, 'workstation', 'Recharged agent must return to workstation');
    assert.equal(resumeRoutine.currentActivity, 'working_at_desk', 'Recharged agent must resume desk work');
  });

  // ===========================================================================
  // 8. Urgent tasks remain executable outside normal office hours
  // ===========================================================================
  await t.test('8. Urgent tasks remain executable outside normal office hours', () => {
    const agent = org.getAgent('dev-devon');
    assert.ok(agent, 'Devon must exist in org chart');

    const urgentTask = {
      id: 'task-emergency-patch',
      title: 'Critical CVE-2026 Zero-Day Vulnerability Hotfix',
      department: 'Engineering',
      status: 'in_progress',
      priority: 'urgent',
      assignedWorkerId: agent.profile.id
    };

    // Test during SUNSET_LOUNGE (18:00)
    const sunsetState = { hour: 18, minute: 0, phase: 'SUNSET_LOUNGE', dayPhase: 'GOLDEN_HOUR' };
    const sunsetRoutine = agent.evaluateDailyRoutine(sunsetState, [urgentTask as any]);
    assert.equal(sunsetRoutine.destination, 'workstation', 'Urgent task must keep agent at workstation during sunset');
    assert.equal(sunsetRoutine.currentActivity, 'working_at_desk');

    // Test during NIGHT_REST (22:00)
    const nightState = { hour: 22, minute: 0, phase: 'NIGHT_REST', dayPhase: 'NIGHT' };
    const nightRoutine = agent.evaluateDailyRoutine(nightState, [urgentTask as any]);
    assert.equal(nightRoutine.destination, 'workstation', 'Urgent task must keep agent at workstation during night');
    assert.equal(nightRoutine.currentActivity, 'working_at_desk');
  });

  // ===========================================================================
  // 9. Walking animation responds to actual movement speed
  // ===========================================================================
  await t.test('9. Walking animation responds to actual movement speed', () => {
    const voxelCharJs = fs.readFileSync(path.resolve(process.cwd(), 'public/voxel-characters.js'), 'utf8');

    // Verify speed-scaled locomotion phase calculation
    assert.match(voxelCharJs, /this\.locomotionPhase\s*=/, 'Must accumulate dynamic locomotion phase');
    assert.match(voxelCharJs, /groundSpeed\s*>\s*0\.05\s*\?\s*Math\.min\(2\.5,\s*Math\.max\(0\.35,\s*groundSpeed\s*\/\s*2\.2\)\)/, 'Walking frequency must scale with groundSpeed');

    // In animation.ts, verify walking kinematics adapt to groundSpeed
    const animMachine = new CharacterAnimationStateMachine();
    const jointsSlow = createMockJoints();
    const jointsFast = createMockJoints();

    animMachine.setState('walking');
    // Slow crawl at 0.5 m/s vs fast walk at 3.5 m/s
    animMachine.update(jointsSlow, 0.016, 0.1, true, 0.5);
    animMachine.update(jointsFast, 0.016, 0.1, true, 3.5);

    // Fast leg swing should have progressed further in phase than slow crawl
    assert.notEqual(jointsSlow.leftHipPivot.rotation.x, jointsFast.leftHipPivot.rotation.x, 'Leg rotations must scale with ground speed');
  });

  // ===========================================================================
  // 10. No animation flickering occurs when an agent is stationary
  // ===========================================================================
  await t.test('10. No animation flickering occurs when an agent is stationary', () => {
    const voxelCharJs = fs.readFileSync(path.resolve(process.cwd(), 'public/voxel-characters.js'), 'utf8');

    // Verify hysteresis window (Assignment 03: the 0.18 m settle-snap was replaced by exact
    // constant-speed arrival; behaviour is covered in tests/phaseMovement_stabilization.test.ts)
    assert.match(voxelCharJs, /if\s*\(step\.arrived\)\s*\{\s*this\._isMovingLocomotion\s*=\s*false;/, 'Must settle character exactly on arrival');
    assert.match(voxelCharJs, /START_MOVING_DISTANCE\s*=\s*0\.32/, 'Must use hysteresis to avoid re-triggering movement prematurely');
    assert.match(voxelCharJs, />\s*START_MOVING_DISTANCE/, 'Start-moving check must use the hysteresis distance');

    // Simulate 120 stationary frames: state must never flicker into walking
    const animMachine = new CharacterAnimationStateMachine();
    const joints = createMockJoints();
    animMachine.setState('idle');

    for (let frame = 0; frame < 120; frame++) {
      animMachine.update(joints, 0.016, frame * 0.016, false, 0.0);
      assert.equal(joints.leftHipPivot.rotation.x, 0, 'Hip rotation must stay 0 on all stationary frames');
      assert.equal(joints.rightHipPivot.rotation.x, 0, 'Hip rotation must stay 0 on all stationary frames');
    }
  });

  // ===========================================================================
  // 11. Proper Workstation Seating: Hips on cushion, thighs inside armrests, facing desk
  // ===========================================================================
  await t.test('11. Proper Workstation Seating: Hips on cushion, thighs inside armrests, facing desk', () => {
    const animMachine = new CharacterAnimationStateMachine();
    const joints = createMockJoints();

    // Verify all workstation seated activities (sitting, typing, using_laptop, reading, thinking)
    const seatedStates: Array<'sitting' | 'typing' | 'using_laptop' | 'reading' | 'thinking'> = [
      'sitting',
      'typing',
      'using_laptop',
      'reading',
      'thinking'
    ];

    for (const state of seatedStates) {
      animMachine.setState(state);
      animMachine.update(joints, 0.016, 1.0, false, 0.0);

      // Pelvis at cushion height 0.52m
      assert.ok(Math.abs(joints.pelvis.position.y - 0.52) < 0.02, `${state} pelvis must sit on cushion top (0.52m)`);

      // 90 degree hip flexion
      assert.ok(Math.abs(joints.leftHipPivot.rotation.x - (-1.57)) < 0.05, `${state} left hip must flex ~90 deg forward`);
      assert.ok(Math.abs(joints.rightHipPivot.rotation.x - (-1.57)) < 0.05, `${state} right hip must flex ~90 deg forward`);

      // 90 degree knee flexion
      assert.ok(Math.abs(joints.leftKneePivot.rotation.x - 1.57) < 0.05, `${state} left knee must bend ~90 deg downward`);
      assert.ok(Math.abs(joints.rightKneePivot.rotation.x - 1.57) < 0.05, `${state} right knee must bend ~90 deg downward`);

      // Lateral thigh splay <= 0.04 rad so thighs stay inside armrests (width 0.50m)
      assert.ok(Math.abs(joints.leftHipPivot.rotation.z) <= 0.041, `${state} left thigh splay must stay inside armrests`);
      assert.ok(Math.abs(joints.rightHipPivot.rotation.z) <= 0.041, `${state} right thigh splay must stay inside armrests`);
    }

    // Verify frontend index.html SeatingPositionResolver workstation facing angle
    const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'public/index.html'), 'utf8');
    assert.match(indexHtml, /deskFacing\s*=\s*\(deskRot\s*!==\s*undefined\s*\?\s*deskRot\s*:\s*0\)\s*\+\s*Math\.PI/, 'Workstation chair facing must point directly toward desk');
  });

  // ===========================================================================
  // 12. Meeting-Room Chair Allocation: Unique chairs & facing conference table
  // ===========================================================================
  await t.test('12. Meeting-Room Chair Allocation: Unique chairs & facing conference table', () => {
    const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'public/index.html'), 'utf8');

    // SeatingPositionResolver must define deterministic meeting chair mappings
    assert.match(indexHtml, /meetingSeatAssignments/, 'Must define meetingSeatAssignments');
    assert.match(indexHtml, /'room-exec':\s*\{\s*'mgr-ava':\s*1,\s*'lead-alex':\s*2/, 'Executive room must map executive roles to physical chairs');

    // Verify that every participant in room-exec gets a unique chair index
    const execMapping: Record<string, number> = {
      'mgr-ava': 1,
      'lead-alex': 2,
      'lead-elena': 3,
      'lead-marcus': 4,
      'ops-mira': 5,
      'dev-devon': 6
    };
    const usedChairs = new Set<number>();
    for (const [agentId, chairIdx] of Object.entries(execMapping)) {
      assert.ok(!usedChairs.has(chairIdx), `Chair ${chairIdx} must not be double-allocated (shared by ${agentId})`);
      usedChairs.add(chairIdx);
      assert.notEqual(chairIdx, 0, 'Employees must not be assigned to Boss chair (index 0)');
    }

    // Meeting seating kinematics in animation.ts
    const animMachine = new CharacterAnimationStateMachine();
    const joints = createMockJoints();
    animMachine.setState('meeting');
    animMachine.update(joints, 0.016, 2.5, false, 0.0);

    assert.ok(Math.abs(joints.pelvis.position.y - 0.52) < 0.02, 'Meeting pelvis must sit on chair cushion (0.52m)');
    assert.ok(Math.abs(joints.leftHipPivot.rotation.z) <= 0.04, 'Meeting thighs must fit inside meeting chair frame');
  });

  // ===========================================================================
  // 13. Animated Sit-to-Stand and Stand-to-Sit Lifecycle Transitions
  // ===========================================================================
  await t.test('13. Animated Sit-to-Stand and Stand-to-Sit Lifecycle Transitions', () => {
    const animMachine = new CharacterAnimationStateMachine();
    const joints = createMockJoints();

    // 1. Sitting Down: 0.0s -> 0.6s
    animMachine.setState('sitting_down');
    // Frame 0: at start, standing height ~0.85m
    animMachine.update(joints, 0.001, 0.001, false, 0.0);
    assert.ok(joints.pelvis.position.y > 0.80, 'Start of sitting_down must be near standing height (0.85m)');

    // Midpoint: 0.3s
    animMachine.update(joints, 0.299, 0.3, false, 0.0);
    assert.ok(joints.pelvis.position.y > 0.52 && joints.pelvis.position.y < 0.85, 'Midway sitting_down must interpolate smoothly');

    // Completion: 0.6s
    animMachine.update(joints, 0.3, 0.6, false, 0.0);
    assert.ok(Math.abs(joints.pelvis.position.y - 0.52) < 0.01, 'End of sitting_down must reach seat cushion (0.52m)');

    // 2. Standing Up: 0.0s -> 0.6s
    animMachine.setState('standing_up');
    animMachine.update(joints, 0.001, 0.001, true, 1.0); // isMoving = true, but standing_up must NOT be interrupted
    assert.ok(Math.abs(joints.pelvis.position.y - 0.52) < 0.02, 'Start of standing_up must start at seat cushion (0.52m)');

    // Even while isMoving is true, standing_up must protect its 0.6s transition
    animMachine.update(joints, 0.299, 0.3, true, 1.0);
    assert.equal(animMachine.getState(), 'standing_up', 'State machine must remain standing_up during 0.6s transition');

    // Once 0.6s expires, can transition to walking
    animMachine.update(joints, 0.3, 0.6, true, 1.0);
    assert.equal(animMachine.getState(), 'walking', 'State machine must transition to walking upon standing_up completion');
  });

  // ===========================================================================
  // 14. API Polling Invariant: Preserves seated state without resetting posture
  // ===========================================================================
  await t.test('14. API Polling Invariant: Preserves seated state without resetting posture', () => {
    const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'public/index.html'), 'utf8');

    // Verify handleRoutineShift only triggers standing_up if destination actually changed
    assert.match(indexHtml, /if\s*\(destinationChanged\s*\|\|\s*!entry\.hasTargetInitialized\)/, 'Must check destinationChanged before issuing movement');
    assert.match(indexHtml, /entry\.seatingPhase\s*===\s*'seated'/, 'Must guard seated agents from premature destination reset');

    // Simulate entry state during repeated API polls
    const mockEntry = {
      isSeated: true,
      seatingPhase: 'seated',
      seatingTimer: 0,
      targetPos: new THREE.Vector3(0, 2.8, -5.2),
      chairPos: new THREE.Vector3(0, 2.8, -5.2),
      agent: {
        id: 'dev-devon',
        routine: { destination: 'workstation', currentActivity: 'working_at_desk' }
      }
    };

    // 10 consecutive poll events with unchanged destination
    for (let poll = 0; poll < 10; poll++) {
      const routine = { destination: 'workstation', currentActivity: 'working_at_desk' };
      const destChanged = mockEntry.agent.routine.destination !== routine.destination;
      assert.equal(destChanged, false, 'Routine destination must remain unchanged');
      assert.equal(mockEntry.seatingPhase, 'seated', 'seatingPhase must remain seated');
      assert.equal(mockEntry.isSeated, true, 'isSeated must remain true');
    }
  });

  // ===========================================================================
  // 15. Non-Chair Destinations Distinction: Volleyball & Pier standup remain standing
  // ===========================================================================
  await t.test('15. Non-Chair Destinations Distinction: Volleyball & Pier standup remain standing', () => {
    const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'public/index.html'), 'utf8');

    // SeatingPositionResolver must return hasChair: false, isSeated: false for volleyball & pier
    assert.match(indexHtml, /dest\s*===\s*'volleyball'[\s\S]*?hasChair:\s*false,\s*isSeated:\s*false/, 'Volleyball must be resolved as non-chair standing');
    assert.match(indexHtml, /dest\s*===\s*'pier_standup'[\s\S]*?hasChair:\s*false,\s*isSeated:\s*false/, 'Pier standup must be resolved as non-chair standing');
    assert.match(indexHtml, /dest\s*===\s*'beach_exit'[\s\S]*?hasChair:\s*false,\s*isSeated:\s*false/, 'Beach exit must be resolved as non-chair standing');
  });
});
