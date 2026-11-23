import './helpers/testEnvironment'; // M0 WS-6: must stay the first import
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { OfficeEngine } from '../src/core/OfficeEngine';
import { CampusPositioningSystem, Vector3D } from '../src/spatial/CampusPositioningSystem';
import { EnvironmentReconstructionManager } from '../src/workplace/EnvironmentReconstructionManager';
import { WorkstationManager } from '../src/workplace/WorkstationManager';
import { AgentTerminalService } from '../src/terminal/AgentTerminalService';

test('Project SELF — Campus Physical Integrity & GPS Positioning System Acceptance Suite', async (t) => {
  let engine: OfficeEngine;
  let cps: CampusPositioningSystem;
  let wsMgr: WorkstationManager;
  let envMgr: EnvironmentReconstructionManager;

  t.beforeEach(() => {
    EnvironmentReconstructionManager.resetInstanceForTest();
    cps = CampusPositioningSystem.getInstance();
    cps.reset();
    engine = new OfficeEngine();
    wsMgr = engine.workstationManager;
    envMgr = engine.environmentReconstructionManager;
  });

  // ===========================================================================
  // 1. Unified Campus Elevation Datum Verification
  // ===========================================================================
  await t.test('1. Unified Campus Elevation Datum (heightAt in all zones)', () => {
    const vcsCode = fs.readFileSync(path.join(__dirname, '../public/voxel-characters.js'), 'utf8');

    // Extract heightAt function body and test
    const heightAtMatch = vcsCode.match(/function heightAt\(x,\s*z\)\s*\{([\s\S]*?)\n  \}/);
    assert.ok(heightAtMatch, 'voxel-characters.js must export heightAt function');

    const heightAtFn = new Function('x', 'z', 'const MEETING_TERRACES = [];\n' + heightAtMatch[1]);

    // Test High Decks (datum 2.80m)
    // Central Deck
    assert.equal(heightAtFn(0, 0), 2.80, 'Central Deck at (0, 0) must be 2.80m');
    assert.equal(heightAtFn(10, 5), 2.80, 'Central Deck at (10, 5) must be 2.80m');
    assert.equal(heightAtFn(-10, -5), 2.80, 'Central Deck at (-10, -5) must be 2.80m');

    // Zone A (Engineering Bay: x in [-28, -16], z in [4, 16])
    assert.equal(heightAtFn(-20, 10), 2.80, 'Zone A Engineering Bay at (-20, 10) must be 2.80m');
    assert.equal(heightAtFn(-26, 6), 2.80, 'Zone A Engineering Bay at (-26, 6) must be 2.80m');

    // Zone B (IT Ops: x in [-28, -16], z in [-16, -4])
    assert.equal(heightAtFn(-20, -10), 2.80, 'Zone B IT Ops at (-20, -10) must be 2.80m');

    // (20, -10) is the Executive Boardroom terrace, which the old Zone C footprint overlapped. It is covered by
    // MEETING_TERRACES (stubbed out in this harness), so it is not asserted here.

    // Zone C (Research & Threat Intel Lab: x in [23.5, 35.5], z in [-20, -8])
    assert.equal(heightAtFn(29.5, -14), 2.80, 'Zone C Research Lab at (29.5, -14) must be 2.80m');
    assert.equal(heightAtFn(34.0, -9.5), 2.80, 'Zone C lounge corner at (34, -9.5) must be 2.80m');

    // Zone E & Mission Control (North Deck: |x| <= 16, z in [-28, -12])
    assert.equal(heightAtFn(0, -15), 2.80, 'Mission Control Forecourt at (0, -15) must be 2.80m');
    assert.equal(heightAtFn(0, -22), 2.80, 'Zone E Collaboration Pavilion at (0, -22) must be 2.80m');

    // Test Mid Decks & Piers (datum 2.50m)
    // South Pier / Meeting circle (r <= 6.5 around (0, 18))
    assert.equal(heightAtFn(0, 18), 2.50, 'South Boardwalk Pier at (0, 18) must be 2.50m');
    // Zone D (QA Pavilion: x in [-12, 12], z in [14, 26])
    assert.equal(heightAtFn(6, 20), 2.50, 'Zone D QA Pavilion at (6, 20) must be 2.50m');
    // East Cafeteria Deck (x in [16, 26], z in [4, 14])
    assert.equal(heightAtFn(20, 8), 2.50, 'East Cafeteria Deck at (20, 8) must be 2.50m');

    // Test Beach Sand (datum 2.00m)
    assert.equal(heightAtFn(0, 35), 2.00, 'Island sand terrain at (0, 35) must be 2.00m');
    assert.equal(heightAtFn(35, 0), 2.00, 'Island sand terrain at (35, 0) must be 2.00m');
  });

  // ===========================================================================
  // 2. Character Collision Capsule Bounds & Geometry
  // ===========================================================================
  await t.test('2. Character Collision Capsule Bounds (0.35m radius, 1.80m height)', () => {
    const vcsCode = fs.readFileSync(path.join(__dirname, '../public/voxel-characters.js'), 'utf8');

    // Check AGENT_RADIUS = 0.35
    assert.match(vcsCode, /AGENT_RADIUS\s*=\s*0\.35/, 'AGENT_RADIUS must be defined as 0.35m');
    // Check capsule dimensions in VoxelCharacter constructor
    assert.match(vcsCode, /this\.collisionRadius\s*=\s*0\.35/, 'VoxelCharacter collisionRadius must be 0.35m');
    assert.match(vcsCode, /this\.collisionHeight\s*=\s*1\.80/, 'VoxelCharacter collisionHeight must be 1.80m');
    assert.match(vcsCode, /this\.groundContactPoint/, 'VoxelCharacter must define groundContactPoint');
  });

  // ===========================================================================
  // 3. Grounding Posture & Recovery Kinematics
  // ===========================================================================
  await t.test('3. Grounding posture enforcement and recovery kinematics', () => {
    const vcsCode = fs.readFileSync(path.join(__dirname, '../public/voxel-characters.js'), 'utf8');

    // Confirm recovery logic exists when characters have height discrepancies
    assert.match(vcsCode, /Ground recovery & non-clipping posture enforcement/, 'Must enforce ground recovery and non-clipping posture');
    assert.match(vcsCode, /const groundY = this\.heightProvider/, 'Must follow ground elevation via heightProvider');
    assert.match(vcsCode, /resolveCharacterCollisions\(minSeparation\s*=\s*0\.85\)/, 'CharacterManager must expose resolveCharacterCollisions');
  });

  // ===========================================================================
  // 4. 1:1 Workstation Assignment & Zero Coordinate Desynchronization
  // ===========================================================================
  await t.test('4. 1:1 Workstation Assignment and Zero Coordinate Desync (all 14 employees)', () => {
    const expectedEmployees = [
      'mgr-ava',
      'lead-alex',
      'dev-devon',
      'ops-mira',
      'lead-elena',
      'res-leo',
      'res-zara',
      'lead-marcus',
      'qa-chloe',
      'worker-designer',
      'arch-mason',
      'recon-kai',
      'spatial-orion',
      'qa-talia'
    ];

    assert.equal(expectedEmployees.length, 14, 'Must account for exactly 14 organizational employees');

    // Verify Marcus Brody (lead-marcus) and Chloe Bennett (qa-chloe) workstation specs in WorkstationManager
    const marcusWs = wsMgr.getWorkstation('ws-lead-marcus');
    assert.ok(marcusWs, 'Marcus Brody workstation ws-lead-marcus must exist');
    assert.equal(marcusWs.chairPosition.z, 3.15, 'Marcus chair position z must be 3.15 (not 4.8)');
    assert.equal(marcusWs.chairPosition.y, 2.80, 'Marcus chair elevation y must be 2.80');
    assert.equal(marcusWs.monitorPosition.z, 4.40, 'Marcus monitor position z must be 4.40 (not 3.6)');

    const chloeWs = wsMgr.getWorkstation('ws-qa-chloe');
    assert.ok(chloeWs, 'Chloe Bennett workstation ws-qa-chloe must exist');
    assert.equal(chloeWs.chairPosition.z, 3.15, 'Chloe chair position z must be 3.15 (not 4.8)');
    assert.equal(chloeWs.chairPosition.y, 2.80, 'Chloe chair elevation y must be 2.80');
    assert.equal(chloeWs.monitorPosition.z, 4.40, 'Chloe monitor position z must be 4.40 (not 3.6)');

    // Verify each employee has a uniquely mapped workstation and CPS registration
    const assignedWsIds = new Set<string>();
    for (const empId of expectedEmployees) {
      const empWs = wsMgr.getWorkstationForEmployee(empId);
      assert.ok(empWs, `Employee ${empId} must have an assigned workstation`);
      assert.ok(!assignedWsIds.has(empWs.id), `Workstation ${empWs.id} must be uniquely assigned`);
      assignedWsIds.add(empWs.id);

      // Verify spatial registration in CPS
      const cpsEntity = cps.getEntity(empId);
      assert.ok(cpsEntity, `CPS entity must exist for employee ${empId}`);
      assert.ok(cpsEntity.position.y >= 2.50, `CPS entity y must be on legal campus elevation (${cpsEntity.position.y})`);
      assert.ok(typeof cpsEntity.position.x === 'number', 'CPS x must be valid number');
      assert.ok(typeof cpsEntity.position.z === 'number', 'CPS z must be valid number');
    }
  });

  // ===========================================================================
  // 5. Multi-Agent RVO Collision Avoidance & Minimum Separation
  // ===========================================================================
  await t.test('5. Multi-agent reciprocal velocity collision avoidance (separation >= 0.70m)', () => {
    const agentAId = 'emp-rvo-a';
    const agentBId = 'emp-rvo-b';

    cps.registerEntity(agentAId, 'Agent A', 'Role', 'Engineering', { x: -3.0, y: 2.80, z: 0.0 });
    cps.registerEntity(agentBId, 'Agent B', 'Role', 'Engineering', { x: 3.0, y: 2.80, z: 0.0 });

    const desiredVelA: Vector3D = { x: 2.2, y: 0, z: 0 };
    const desiredVelB: Vector3D = { x: -2.2, y: 0, z: 0 };

    cps.updateEntitySpatialState(agentAId, { velocity: desiredVelA, movementState: 'navigating' });
    cps.updateEntitySpatialState(agentBId, { velocity: desiredVelB, movementState: 'navigating' });

    const avoidA = cps.computeAvoidanceVelocity(agentAId, desiredVelA, 2.2);
    const avoidB = cps.computeAvoidanceVelocity(agentBId, desiredVelB, 2.2);

    assert.ok(avoidA.isDeflected, 'Agent A must be deflected laterally to avoid head-on collision');
    assert.ok(avoidB.isDeflected, 'Agent B must be deflected laterally to avoid head-on collision');
    assert.notEqual(avoidA.avoidanceVelocity.z, 0, 'Agent A must have lateral deflection velocity');
    assert.notEqual(avoidB.avoidanceVelocity.z, 0, 'Agent B must have lateral deflection velocity');

    let posA = { x: -2.0, y: 2.80, z: 0.0 };
    let posB = { x: 2.0, y: 2.80, z: 0.0 };
    let minDistance = Infinity;

    for (let step = 0; step < 20; step++) {
      cps.updateEntitySpatialState(agentAId, { position: posA, velocity: avoidA.avoidanceVelocity });
      cps.updateEntitySpatialState(agentBId, { position: posB, velocity: avoidB.avoidanceVelocity });

      const dx = posA.x - posB.x;
      const dz = posA.z - posB.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < minDistance) minDistance = dist;

      posA.x += avoidA.avoidanceVelocity.x * 0.05;
      posA.z += avoidA.avoidanceVelocity.z * 0.05;
      posB.x += avoidB.avoidanceVelocity.x * 0.05;
      posB.z += avoidB.avoidanceVelocity.z * 0.05;
    }

    assert.ok(minDistance >= 0.70, `Reciprocal deflection must maintain >= 0.70m separation (got ${minDistance.toFixed(2)}m)`);
  });

  // ===========================================================================
  // 6. Navigation Path Tracking Across Campus
  // ===========================================================================
  await t.test('6. Cross-zone navigation waypoint tracking and elevation preservation', () => {
    // Zone A: (-22, 2.8, 10) to Mission Control: (0, 2.8, -10)
    const startPos: Vector3D = { x: -22.0, y: 2.80, z: 10.0 };
    const targetPos: Vector3D = { x: 0.0, y: 2.80, z: -10.0 };

    const waypoints: Vector3D[] = [
      { x: -16.0, y: 2.80, z: 10.0 }, // Corridor exit
      { x: -10.0, y: 2.80, z: 8.0 },  // Pylon West junction
      { x: -4.0, y: 2.80, z: 0.0 },   // Central deck crossover
      { x: 0.0, y: 2.80, z: -6.5 },   // Pylon North junction
      { x: 0.0, y: 2.80, z: -10.0 }   // Mission Control entrance
    ];

    cps.registerEntity('traveler-1', 'Cross-Campus Traveler', 'Lead', 'Operations', startPos);
    cps.updateEntitySpatialState('traveler-1', {
      movementState: 'navigating',
      activePath: waypoints,
      currentWaypointIndex: 0,
      targetDestination: { id: 'mc-console-center', type: 'workstation', position: targetPos }
    });

    const entity = cps.getEntity('traveler-1');
    assert.ok(entity, 'Traveler entity registered');
    assert.equal(entity.activePath?.length, 5, 'Must track all 5 cross-zone waypoints');

    // Simulate waypoint progression
    for (let i = 0; i < waypoints.length; i++) {
      cps.updateEntitySpatialState('traveler-1', {
        position: waypoints[i],
        currentWaypointIndex: i
      });
      assert.equal(entity.currentWaypointIndex, i, `Waypoint index updated to ${i}`);
      assert.equal(entity.position.y, 2.80, 'Must maintain authoritative 2.80m deck elevation');
    }
  });

  // ===========================================================================
  // 7. Authoritative CPS GPS Telemetry & Zone Resolution
  // ===========================================================================
  await t.test('7. CPS GPS telemetry fields and zone resolution', () => {
    // Test zone resolution across campus coordinates
    assert.equal(cps.getZoneForPosition({ x: -22.0, y: 2.80, z: 10.0 }), 'Zone A: Engineering & Spatial Recon Bay');
    assert.equal(cps.getZoneForPosition({ x: -22.0, y: 2.80, z: -10.0 }), 'Zone B: IT & Cloud Operations Centre');
    assert.equal(cps.getZoneForPosition({ x: 29.5, y: 2.80, z: -14.0 }), 'Zone C: Research & Threat Intelligence Lab');
    // (22, -10) is the Executive Boardroom terrace, not the research lab
    assert.notEqual(cps.getZoneForPosition({ x: 22.0, y: 2.80, z: -10.0 }), 'Zone C: Research & Threat Intelligence Lab');
    assert.equal(cps.getZoneForPosition({ x: 0.0, y: 2.80, z: -18.0 }), 'Zone E: Grand Collaboration Pavilion');
    assert.equal(cps.getZoneForPosition({ x: 0.0, y: 2.80, z: -10.0 }), 'Mission Control Command Complex');
    assert.equal(cps.getZoneForPosition({ x: 0.0, y: 2.80, z: 0.0 }), 'Main Campus Central Deck');
    assert.equal(cps.getZoneForPosition({ x: 0.0, y: 2.50, z: 18.0 }), 'South Pier Standup Circle');
    assert.equal(cps.getZoneForPosition({ x: 20.0, y: 2.50, z: 8.0 }), 'East Cafeteria & Tiki Lounge Deck');
    assert.equal(cps.getZoneForPosition({ x: 0.0, y: 2.00, z: 35.0 }), 'Tropical Island Beach Shoreline');

    // Test registered entity telemetry
    const ava = cps.getEntity('mgr-ava');
    assert.ok(ava, 'Ava must be registered');
    assert.equal(ava.currentZone, 'Main Campus Central Deck');
    assert.ok(typeof ava.heading === 'number', 'Heading angle must be defined');
    assert.ok(['seated', 'idle', 'moving'].includes(ava.movementState), 'Movement state must be valid');
  });

  // ===========================================================================
  // 8. Agent Terminal Overview Spatial Representation Synchronization
  // ===========================================================================
  await t.test('8. Agent Terminal overview includes synchronized spatial position', () => {
    const terminalService = AgentTerminalService.getInstance();
    const overview = terminalService.getOverview();

    assert.ok(overview.employees.length >= 14, 'Terminal overview must include all employees');

    for (const emp of overview.employees) {
      assert.ok(emp.spatialPosition, `Employee ${emp.employeeId} must have spatialPosition populated in terminal`);
      assert.ok(typeof emp.spatialPosition.x === 'number', 'x must be number');
      assert.ok(typeof emp.spatialPosition.y === 'number', 'y must be number');
      assert.ok(typeof emp.spatialPosition.z === 'number', 'z must be number');
      assert.ok(typeof emp.spatialPosition.zone === 'string' && emp.spatialPosition.zone.length > 0, 'zone must be populated');
      assert.ok(typeof emp.spatialPosition.movementState === 'string', 'movementState must be populated');
      assert.ok(typeof emp.spatialPosition.heading === 'number', 'heading must be number');

      // Verify position matches CPS entity exactly
      const cpsEntity = cps.getEntity(emp.employeeId);
      assert.ok(cpsEntity, `CPS entity must exist for ${emp.employeeId}`);
      assert.equal(emp.spatialPosition.x, cpsEntity.position.x, `x must match CPS entity`);
      assert.equal(emp.spatialPosition.y, cpsEntity.position.y, `y must match CPS entity`);
      assert.equal(emp.spatialPosition.z, cpsEntity.position.z, `z must match CPS entity`);
    }
  });

  await t.test('9. Registered workstations and CPS agree on grounding in the current runtime', () => {
    for (const { id } of engine.org.getAllProfiles()) {
      const workstation = wsMgr.getWorkstationForEmployee(id);
      const entity = cps.getEntity(id);
      assert.ok(workstation && entity, `${id} must have spatial and workstation records`);
      assert.deepEqual(entity.position, workstation.chairPosition, `${id} must spawn at its registered workstation`);
      const { x, y, z } = entity.position;
      assert.ok(Math.abs(engine.groundDetector.getGroundHeightAt(x, z) - y) <= 0.30,
        `${id} must remain near the campus ground datum`);
    }
  });
});
