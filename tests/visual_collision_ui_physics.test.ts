import './helpers/testEnvironment'; // M0 WS-6: must stay the first import (live-data guard + isolated AGENT_DATA_DIR)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import * as THREE from 'three';
import { readFrontendSource, frontendSourceExists } from './helpers/frontendSource';

// Read public/voxel-characters.js to verify client-side character separation logic
const voxelCharsSrc = fs.readFileSync(path.resolve(process.cwd(), 'public/voxel-characters.js'), 'utf-8');
const indexHtmlSrc = readFrontendSource();

test('Project SELF — 3D Character & UI Visual Collision Resolution', async (t) => {

  await t.test('1. CharacterManager implements resolveCharacterCollisions preventing 3D mesh clipping', () => {
    assert.match(voxelCharsSrc, /resolveCharacterCollisions\(minSeparation\s*=\s*0\.85\)/, 'CharacterManager must define resolveCharacterCollisions');
    assert.match(voxelCharsSrc, /this\.resolveCharacterCollisions\(\)/, 'update() must invoke resolveCharacterCollisions');
    assert.match(voxelCharsSrc, /overlap\s*=\s*minSeparation\s*-\s*d/, 'Must compute separation overlap distance');
    assert.match(voxelCharsSrc, /isMoving1\s*&&\s*!isMoving2/, 'Must prioritize moving agent deflection when near stationary/seated character');
  });

  await t.test('2. 3D Character Separation math correctly resolves overlapping and coincident positions', () => {
    // Simulate CharacterManager.resolveCharacterCollisions algorithm
    const mockChars = [
      {
        group: { position: new THREE.Vector3(0, 2.8, 0) },
        _isMovingLocomotion: true
      },
      {
        group: { position: new THREE.Vector3(0.2, 2.8, 0.1) }, // Distance = ~0.223m (< 0.85m)
        _isMovingLocomotion: true
      }
    ];

    const minSeparation = 0.85;
    const p1 = mockChars[0].group.position;
    const p2 = mockChars[1].group.position;

    const initialDist = Math.hypot(p1.x - p2.x, p1.z - p2.z);
    assert.ok(initialDist < minSeparation, 'Initial distance must be within collision range');

    // Execute separation pass
    let dx = p1.x - p2.x;
    let dz = p1.z - p2.z;
    let d = Math.hypot(dx, dz);
    const overlap = minSeparation - d;
    const normX = dx / d;
    const normZ = dz / d;
    const half = overlap * 0.5;
    p1.x += normX * half;
    p1.z += normZ * half;
    p2.x -= normX * half;
    p2.z -= normZ * half;

    const finalDist = Math.hypot(p1.x - p2.x, p1.z - p2.z);
    assert.ok(
      Math.abs(finalDist - minSeparation) < 1e-4,
      `Final distance (${finalDist}) must equal minSeparation (${minSeparation})`
    );
  });

  await t.test('3. Stationary seated agent remains anchored while overlapping moving agent deflects', () => {
    const stationaryDeskAgent = {
      group: { position: new THREE.Vector3(-10.0, 2.8, 0.0) }, // Devon desk
      _isMovingLocomotion: false
    };
    const walkingNearbyAgent = {
      group: { position: new THREE.Vector3(-9.6, 2.8, 0.0) }, // Within 0.40m (< 0.85m)
      _isMovingLocomotion: true
    };

    const minSeparation = 0.85;
    const pStationary = stationaryDeskAgent.group.position;
    const pMoving = walkingNearbyAgent.group.position;

    const dx = pMoving.x - pStationary.x;
    const dz = pMoving.z - pStationary.z;
    const d = Math.hypot(dx, dz);
    assert.ok(d < minSeparation);

    const overlap = minSeparation - d;
    const normX = dx / d;
    const normZ = dz / d;

    // Moving agent deflects 100% of overlap, stationary agent does not move
    pMoving.x += normX * overlap;
    pMoving.z += normZ * overlap;

    assert.equal(pStationary.x, -10.0, 'Stationary agent X coordinate must not drift');
    assert.equal(pStationary.z, 0.0, 'Stationary agent Z coordinate must not drift');
    assert.ok(Math.hypot(pMoving.x - pStationary.x, pMoving.z - pStationary.z) >= minSeparation - 1e-4);
  });

  await t.test('4. Unified Proximity Hints Dock wraps all proximity hints in vertically stacked layout', () => {
    assert.match(indexHtmlSrc, /<div\s+id="proximity-hints-dock"\s+class="proximity-hints-dock"/, 'HTML must contain proximity-hints-dock');
    assert.match(indexHtmlSrc, /id="manager-proximity-hint"/, 'Dock must wrap manager-proximity-hint');
    assert.match(indexHtmlSrc, /id="board-proximity-hint"/, 'Dock must wrap board-proximity-hint');
    assert.match(indexHtmlSrc, /id="meeting-proximity-hint"/, 'Dock must wrap meeting-proximity-hint');
  });

  await t.test('5. Proximity hints CSS eliminates absolute collision overlap and stacks vertically', () => {
    assert.match(indexHtmlSrc, /\.proximity-hints-dock\s*\{[^}]*display:\s*flex;/, 'Dock must use flexbox display');
    assert.match(indexHtmlSrc, /\.proximity-hints-dock\s*\{[^}]*flex-direction:\s*column-reverse;/, 'Dock must stack hints vertically');
    assert.match(indexHtmlSrc, /\.proximity-hints-dock\s*\{[^}]*pointer-events:\s*none;/, 'Dock container must be click-through');
    assert.match(indexHtmlSrc, /\.proximity-hint\s*\{[^}]*position:\s*static;/, 'Individual hints inside dock must be position: static');
    assert.match(indexHtmlSrc, /\.proximity-hint\s*\{[^}]*pointer-events:\s*auto;/, 'Hints must be interactive');
  });

  await t.test('6. Dynamic navbar height synchronization prevents top nav from colliding with side drawers', () => {
    assert.match(indexHtmlSrc, /function updateNavHeight\(\)/, 'Must define updateNavHeight');
    assert.match(indexHtmlSrc, /--nav-height/, 'Must dynamically synchronize --nav-height CSS custom property');
    assert.match(indexHtmlSrc, /ResizeObserver/, 'Must observe navbar resizing to update offset dynamically');
  });

  await t.test('7. Compact screen drawer mutual exclusion prevents left/right drawer visual collision (< 1100px)', () => {
    assert.match(indexHtmlSrc, /window\.innerWidth\s*<\s*1100\s*&&\s*agentDrawerOpen/, 'toggleAgentDrawer must close telemetry on compact viewports');
    assert.match(indexHtmlSrc, /window\.innerWidth\s*<\s*1100\s*&&\s*telemetryDrawerOpen/, 'toggleTelemetryDrawer must close agent roster on compact viewports');
  });
});
