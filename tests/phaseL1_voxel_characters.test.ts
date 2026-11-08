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
  CharacterAnimationStateMachine,
  CharacterAnimationState
} from '../src/character';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { AgentProfile } from '../src/core/types';

test('Phase L1: Original Voxel Character System', async (t) => {

  // ===========================================================================
  // Test 1: Creating a character from employee identity and appearance
  // ===========================================================================
  await t.test('1. Creating a character from an employee identity and appearance configuration', () => {
    const agent: Partial<AgentProfile> = {
      id: 'mgr-ava',
      name: 'Ava Stone',
      department: 'Executive',
      level: 'MANAGER'
    };

    const appearance = generateEmployeeAppearance(agent);
    assert.equal(appearance.hairstyle, 'executive_bob');
    assert.equal(appearance.accessory, 'manager_tablet');
    assert.equal(appearance.departmentAccent, 0xfbbf24, 'Ava must have executive gold accent');
    assert.ok(appearance.skinTone > 0);
    assert.ok(appearance.topColor > 0);
    assert.ok(appearance.jacketColor, 'Ava must have tailored manager jacket/blazer');

    const character = new VoxelCharacter('mgr-ava', 'Ava Stone', appearance);
    assert.equal(character.id, 'mgr-ava');
    assert.equal(character.name, 'Ava Stone');
    assert.ok(character.group instanceof THREE.Group);
    assert.equal(character.group.name, 'voxel_character_mgr-ava');

    // Verify all proportionate geometric components & joint pivots
    const j = character.joints;
    assert.ok(j.pelvis instanceof THREE.Group, 'Must have pelvis joint');
    assert.ok(j.torso instanceof THREE.Group, 'Must have torso joint');
    assert.ok(j.neck instanceof THREE.Group, 'Must have neck joint');
    assert.ok(j.headPivot instanceof THREE.Group, 'Must have head joint');
    assert.ok(j.headMesh instanceof THREE.Mesh, 'Must have block-based head mesh');
    assert.ok(j.leftShoulderPivot instanceof THREE.Group, 'Must have left shoulder pivot');
    assert.ok(j.rightShoulderPivot instanceof THREE.Group, 'Must have right shoulder pivot');
    assert.ok(j.leftElbowPivot instanceof THREE.Group, 'Must have left elbow pivot');
    assert.ok(j.rightElbowPivot instanceof THREE.Group, 'Must have right elbow pivot');
    assert.ok(j.leftUpperArm instanceof THREE.Mesh, 'Must have left upper arm');
    assert.ok(j.leftLowerArm instanceof THREE.Mesh, 'Must have left lower arm');
    assert.ok(j.rightUpperArm instanceof THREE.Mesh, 'Must have right upper arm');
    assert.ok(j.rightLowerArm instanceof THREE.Mesh, 'Must have right lower arm');
    assert.ok(j.leftHipPivot instanceof THREE.Group, 'Must have left hip pivot');
    assert.ok(j.rightHipPivot instanceof THREE.Group, 'Must have right hip pivot');
    assert.ok(j.leftKneePivot instanceof THREE.Group, 'Must have left knee pivot');
    assert.ok(j.rightKneePivot instanceof THREE.Group, 'Must have right knee pivot');
    assert.ok(j.leftUpperLeg instanceof THREE.Mesh, 'Must have left upper leg');
    assert.ok(j.leftLowerLeg instanceof THREE.Mesh, 'Must have left lower leg');
    assert.ok(j.leftFoot instanceof THREE.Mesh, 'Must have left shoe/foot');
    assert.ok(j.rightFoot instanceof THREE.Mesh, 'Must have right shoe/foot');
    assert.ok(j.handItemSlot instanceof THREE.Group, 'Must have hand item slot for beverages/props');

    character.dispose();
  });

  // ===========================================================================
  // Test 2: Stable appearance generation across repeated scene initializations
  // ===========================================================================
  await t.test('2. Stable appearance generation across repeated scene initializations', () => {
    const agents: Array<Partial<AgentProfile>> = [
      { id: 'mgr-ava', department: 'Executive', level: 'MANAGER' },
      { id: 'lead-alex', department: 'Engineering & Automation', level: 'TEAM_LEAD' },
      { id: 'lead-marcus', department: 'Quality Assurance & Reporting', level: 'TEAM_LEAD' },
      { id: 'boss-user', department: 'Executive', level: 'EXECUTIVE' },
      { id: 'dev-hire-42', department: 'Engineering', level: 'WORKER' },
      { id: 'res-hire-77', department: 'Research & Threat Intelligence', level: 'WORKER' }
    ];

    for (const agent of agents) {
      const first = generateEmployeeAppearance(agent);
      for (let i = 0; i < 50; i++) {
        const next = generateEmployeeAppearance(agent);
        assert.deepEqual(
          next, 
          first, 
          `Appearance for ${agent.id} must be strictly deterministic across reloads`
        );
      }
    }
  });

  // ===========================================================================
  // Test 3: Correct mapping between employee IDs and character instances
  // ===========================================================================
  await t.test('3. Correct mapping between employee IDs and character instances', () => {
    const manager = CharacterManager.getInstance();
    manager.clear();

    const char1 = manager.createOrUpdateCharacter({ id: 'emp-1', name: 'Alice', department: 'Engineering' });
    const char2 = manager.createOrUpdateCharacter({ id: 'emp-2', name: 'Bob', department: 'Research' });
    const char3 = manager.createOrUpdateCharacter({ id: 'mgr-ava', name: 'Ava Stone', department: 'Executive' });

    assert.equal(manager.getCharacterCount(), 3);
    assert.strictEqual(manager.getCharacter('emp-1'), char1);
    assert.strictEqual(manager.getCharacter('emp-2'), char2);
    assert.strictEqual(manager.getCharacter('mgr-ava'), char3);
    assert.equal(manager.getCharacter('non-existent'), undefined);

    manager.clear();
  });

  // ===========================================================================
  // Test 4: Valid animation-state transitions
  // ===========================================================================
  await t.test('4. Valid animation-state transitions', () => {
    const character = new VoxelCharacter(
      'emp-anim-test', 
      'Tester', 
      generateEmployeeAppearance({ id: 'emp-anim-test', department: 'Engineering' })
    );

    const states: CharacterAnimationState[] = [
      'idle',
      'walking',
      'sitting',
      'typing',
      'talking',
      'collaborating',
      'meeting',
      'waiting',
      'interacting'
    ];

    for (const state of states) {
      character.setState(state);
      assert.equal(character.getState(), state);

      // Verify update doesn't throw and applies kinematics
      character.update(0.016, 1.0);

      if (state === 'sitting' || state === 'typing' || state === 'meeting') {
        assert.equal(character.isSitting, true, `State ${state} must set isSitting = true`);
        // Hips must be rotated forward (~ -1.57 rad)
        assert.ok(character.joints.leftHipPivot.rotation.x < -1.0, 'Seated hips must rotate forward');
        assert.ok(character.joints.leftKneePivot.rotation.x > 1.0, 'Seated knees must bend down');
      } else if (state === 'idle') {
        assert.equal(character.isSitting, false);
      }
    }

    character.dispose();
  });

  // ===========================================================================
  // Test 5: Correct character placement and cleanup
  // ===========================================================================
  await t.test('5. Correct character placement and cleanup', () => {
    const scene = new THREE.Scene();
    const manager = CharacterManager.getInstance();
    manager.setScene(scene);
    manager.clear();

    const spawnPos = new THREE.Vector3(12.5, 2.8, -4.2);
    const char = manager.createOrUpdateCharacter(
      { id: 'emp-place', name: 'Place Test', department: 'Executive' },
      spawnPos,
      1.57
    );

    assert.equal(scene.children.length, 1);
    assert.equal(char.group.position.x, 12.5);
    assert.equal(char.group.position.y, 2.8);
    assert.equal(char.group.position.z, -4.2);
    assert.equal(char.group.rotation.y, 1.57);

    // Verify feet rest on base deck (relative y = 0)
    assert.equal(char.group.position.y, spawnPos.y);

    // Cleanup via manager
    const removed = manager.removeCharacter('emp-place');
    assert.equal(removed, true);
    assert.equal(scene.children.length, 0, 'Disposed character must be removed from scene');
    assert.equal(manager.getCharacter('emp-place'), undefined);

    manager.clear();
  });

  // ===========================================================================
  // Test 6: Character recreation without duplicate scene objects or listeners
  // ===========================================================================
  await t.test('6. Character recreation without duplicate scene objects or listeners', () => {
    const scene = new THREE.Scene();
    const manager = CharacterManager.getInstance();
    manager.setScene(scene);
    manager.clear();

    // First creation
    manager.createOrUpdateCharacter({ id: 'emp-dup', name: 'Dup 1', department: 'Executive' });
    assert.equal(scene.children.length, 1);
    assert.equal(manager.getCharacterCount(), 1);

    // Re-creating the same ID should clean up old one and not duplicate scene children
    manager.createOrUpdateCharacter({ id: 'emp-dup', name: 'Dup 2', department: 'Engineering' });
    assert.equal(scene.children.length, 1, 'Scene child count must remain exactly 1');
    assert.equal(manager.getCharacterCount(), 1);

    manager.clear();
    assert.equal(scene.children.length, 0);
  });

  // ===========================================================================
  // Test 7: Preserving existing employee selection and workstation interactions
  // ===========================================================================
  await t.test('7. Preserving existing employee selection and workstation interactions', () => {
    const manager = CharacterManager.getInstance();
    manager.clear();

    const char1 = manager.createOrUpdateCharacter({ id: 'char-sel-1', name: 'One', department: 'Engineering' });
    const char2 = manager.createOrUpdateCharacter({ id: 'char-sel-2', name: 'Two', department: 'QA' });

    assert.equal(char1.isSelected, false);
    assert.equal(char2.isSelected, false);

    // Select character 1
    manager.selectCharacter('char-sel-1');
    assert.equal(char1.isSelected, true);
    assert.equal(char2.isSelected, false);
    assert.strictEqual(manager.getSelectedCharacter(), char1);

    // Select character 2 (clears character 1)
    manager.selectCharacter('char-sel-2');
    assert.equal(char1.isSelected, false);
    assert.equal(char2.isSelected, true);
    assert.strictEqual(manager.getSelectedCharacter(), char2);

    // Deselect
    manager.selectCharacter(null);
    assert.equal(char2.isSelected, false);
    assert.equal(manager.getSelectedCharacter(), null);

    manager.clear();
  });

  // ===========================================================================
  // Test 8: Ensuring visual animation does not mutate business task status
  // ===========================================================================
  await t.test('8. Ensuring visual animation does not mutate business task status', () => {
    const engine = new OfficeEngine();
    engine.stopAutonomousSocialLoop();

    const task = engine.taskBoard.createTask(
      'Voxel Visual Task Invariant Test',
      'Ensure cosmetic animation state never mutates business board',
      'Engineering & Automation',
      'high',
      'User',
      { assignedWorkerId: 'dev-devon' }
    );

    assert.equal(task.status, 'backlog');

    const agent = engine.org.getAgent('dev-devon');
    assert.ok(agent, 'Worker agent must exist');
    const originalSkills = [...agent.profile.skills];
    const originalRole = agent.profile.level;

    const manager = CharacterManager.getInstance();
    manager.clear();
    const voxelChar = manager.createOrUpdateCharacter(agent.profile);

    // Simulate 120 animation frames through various states
    const statesToCycle: CharacterAnimationState[] = ['idle', 'walking', 'typing', 'sitting', 'talking', 'waiting'];
    for (let f = 0; f < 120; f++) {
      const state = statesToCycle[f % statesToCycle.length];
      voxelChar.setState(state);
      voxelChar.update(0.016, f * 0.016);
    }

    // Invariant: TaskBoard status must remain untouched by cosmetic animation
    const preservedTask = engine.taskBoard.getTask(task.id);
    assert.equal(preservedTask?.status, 'backlog', 'Task status must not be modified by animation');

    // Invariant: Agent skills, permissions, role level remain untouched
    const preservedAgent = engine.org.getAgent('dev-devon');
    assert.deepEqual(preservedAgent?.profile.skills, originalSkills);
    assert.equal(preservedAgent?.profile.level, originalRole);

    manager.clear();
  });

  // ===========================================================================
  // Test 9: Maintaining compatibility with current scene and camera initialization
  // ===========================================================================
  await t.test('9. Maintaining compatibility with current scene and camera initialization', () => {
    // Read public/index.html to verify scene and camera setup are preserved
    const indexPath = path.resolve(process.cwd(), 'public/index.html');
    assert.ok(fs.existsSync(indexPath), 'public/index.html must exist');
    const html = fs.readFileSync(indexPath, 'utf-8');

    assert.ok(html.includes('new THREE.Scene()'), 'Original Three.js Scene must be preserved');
    assert.ok(html.includes('new THREE.PerspectiveCamera'), 'Original PerspectiveCamera must be preserved');
    assert.ok(html.includes('new THREE.WebGLRenderer'), 'Original WebGLRenderer must be preserved');
    assert.ok(html.includes('new THREE.OrbitControls'), 'Original OrbitControls must be preserved');
    assert.ok(html.includes('/voxel-characters.js'), 'Voxel character system script must be loaded');
    assert.ok(html.includes('window.VoxelCharacterSystem'), 'VoxelCharacterSystem must be integrated');
    assert.ok(html.includes('function animate()'), 'Existing animate loop must be preserved');
    assert.ok(html.includes('createWorkstation'), 'Workstation procedural generation must be preserved');
    assert.ok(html.includes('setCameraView'), 'Camera preset controls must be preserved');
  });

  // ===========================================================================
  // Test 10: Confirming the application does not introduce another render loop
  // ===========================================================================
  await t.test('10. Confirming the application does not introduce another render loop', () => {
    // Verify voxel character and manager do not start their own requestAnimationFrame loops
    const charSource = fs.readFileSync(path.resolve(process.cwd(), 'src/character/VoxelCharacter.ts'), 'utf-8');
    const mgrSource = fs.readFileSync(path.resolve(process.cwd(), 'src/character/CharacterManager.ts'), 'utf-8');
    const animSource = fs.readFileSync(path.resolve(process.cwd(), 'src/character/animation.ts'), 'utf-8');
    const jsSource = fs.readFileSync(path.resolve(process.cwd(), 'public/voxel-characters.js'), 'utf-8');

    assert.ok(!charSource.includes('requestAnimationFrame'), 'VoxelCharacter must not introduce requestAnimationFrame');
    assert.ok(!mgrSource.includes('requestAnimationFrame'), 'CharacterManager must not introduce requestAnimationFrame');
    assert.ok(!animSource.includes('requestAnimationFrame'), 'Animation state machine must not introduce requestAnimationFrame');
    assert.ok(!jsSource.includes('requestAnimationFrame'), 'public/voxel-characters.js must not introduce requestAnimationFrame');

    // Verify index.html still has only one animate loop
    const indexPath = path.resolve(process.cwd(), 'public/index.html');
    const html = fs.readFileSync(indexPath, 'utf-8');
    const rafMatches = html.match(/requestAnimationFrame\(animate\)/g);
    assert.equal(rafMatches?.length, 1, 'Must have exactly one primary render loop in the application');
  });

});
