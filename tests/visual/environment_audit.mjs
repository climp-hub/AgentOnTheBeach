#!/usr/bin/env node
/**
 * Environment geometry audit of the REAL scene (Assignment 04, Part A/B).
 *
 *   node tests/visual/environment_audit.mjs [outputFile]
 *
 * Runs in the safe QA environment (see lib/safeQaEnvironment.mjs: no paid AI is possible).
 * Measures, by raycasting the live Three.js scene (characters excluded):
 *  - true walkable surface height on a 1 m grid vs the ground model used by the Boss controller;
 *  - every agent anchor (chair, desk, approach, lounge seat) and every routine destination vs the
 *    real surface below it;
 *  - vertical gap between each mesh's bottom and the surface below it (floating / sunk candidates).
 */
import fs from 'node:fs';
import path from 'node:path';
import { startSafeServer, startChrome, waitForApp, sleep, REPO } from './lib/safeQaEnvironment.mjs';

const OUT = path.resolve(process.argv[2] || path.join(REPO, 'docs/environment-ui-stabilization/qa/environment-audit.json'));
const PORT = 3101, CDP = 9335;

const AUDIT = `
(() => {
  const chars = new Set();
  agentMeshes.forEach(e => e.group.traverse(o => chars.add(o)));
  if (typeof fpController !== 'undefined' && fpController && fpController.bossCharacter) fpController.bossCharacter.group.traverse(o => chars.add(o));
  const solids = [];
  scene.traverse(o => {
    if (!o.isMesh || chars.has(o) || !o.visible) return;
    const g = o.geometry; if (!g) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (m && (m.transparent && m.opacity < 0.3)) return;          // skip glows, halos, faint glass
    if (g.type === 'PlaneGeometry' && g.parameters && g.parameters.width >= 400) return; // ocean
    solids.push(o);
  });
  let hidden = false; let parentVisible = (o) => { while (o) { if (!o.visible) return false; o = o.parent; } return true; };
  const pickable = solids.filter(parentVisible);
  // Floor meshes: broad, thin horizontal surfaces (decks, walkway, pier, terraces, court) and the island sand.
  const fb = new THREE.Box3();
  const floors = pickable.filter(o => { fb.setFromObject(o); const s = fb.getSize(new THREE.Vector3()); return (s.y <= 1.2 && s.x >= 3 && s.z >= 3 && !(o.geometry.type === 'CylinderGeometry' && o.geometry.parameters && o.geometry.parameters.radiusTop <= 3)) || s.x > 40; });
  const ray = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  const label = o => {
    const p = new THREE.Vector3(); o.getWorldPosition(p);
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    return (o.name || o.parent && o.parent.name || o.geometry.type) + '@' + p.x.toFixed(1) + ',' + p.y.toFixed(2) + ',' + p.z.toFixed(1) + (m && m.color ? '#' + m.color.getHexString() : '');
  };
  // Highest upward-facing surface below (x, fromY, z), optionally ignoring one object
  const surfaceAt = (x, z, fromY = 60, ignore, targets = pickable) => {
    ray.set(new THREE.Vector3(x, fromY, z), down); ray.far = 200;
    const hits = ray.intersectObjects(targets, false);
    for (const h of hits) {
      if (ignore && (h.object === ignore)) continue;
      const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : null;
      if (n && n.y < 0.6) continue;
      return { y: +h.point.y.toFixed(3), what: label(h.object) };
    }
    return null;
  };
  // 1. Grid: real surface vs Boss ground model
  const grid = [];
  const mismatch = [];
  for (let x = -40; x <= 40; x += 1) for (let z = -30; z <= 44; z += 1) {
    const s = surfaceAt(x, z, 60, null, floors); if (!s) continue;
    const model = fpController.getGroundHeightAt(x, z);
    grid.push([x, z, s.y]);
    if (Math.abs(model - s.y) > 0.05) mismatch.push({ x, z, surface: s.y, model, what: s.what });
  }
  // Summarise mismatches by (model, surface) pair
  const groups = {};
  for (const m of mismatch) { const k = 'model ' + m.model + ' vs surface ' + m.surface.toFixed(2); (groups[k] ||= { count: 0, example: m }).count++; }
  // 2. Anchors and destinations vs surface
  const anchors = [];
  const v = p => p ? [ +p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3) ] : null;
  agentMeshes.forEach((e, id) => {
    for (const k of ['chairPos', 'deskPos', 'approachPos', 'chillPos']) {
      const p = e[k]; if (!p) continue;
      const s = surfaceAt(p.x, p.z, p.y + 3);
      const f = surfaceAt(p.x, p.z, p.y + 3, null, floors);
      anchors.push({ agent: id, anchor: k, pos: v(p), surface: s && s.y, gap: s ? +(p.y - s.y).toFixed(3) : null, what: s && s.what, floor: f && f.y, floorGap: f ? +(p.y - f.y).toFixed(3) : null, floorWhat: f && f.what });
    }
  });
  const destinations = [];
  const destNames = Object.keys(routineDestinations);
  agentMeshes.forEach((e, id) => {
    for (const d of destNames) {
      let p; try { p = routineDestinations[d](e); } catch (err) { destinations.push({ agent: id, destination: d, error: String(err) }); continue; }
      if (!p) continue;
      const s = surfaceAt(p.x, p.z, p.y + 3);
      const f = surfaceAt(p.x, p.z, p.y + 3, null, floors);
      destinations.push({ agent: id, destination: d, pos: v(p), surface: s && s.y, gap: s ? +(p.y - s.y).toFixed(3) : null, what: s && s.what, floor: f && f.y, floorGap: f ? +(p.y - f.y).toFixed(3) : null, floorWhat: f && f.what });
    }
  });
  // Shared destination positions (agent overlap)
  const byPos = {};
  for (const d of destinations) { if (!d.pos) continue; const k = d.destination + ':' + d.pos.map(n => n.toFixed(2)).join(','); (byPos[k] ||= []).push(d.agent); }
  const overlaps = Object.entries(byPos).filter(([, a]) => a.length > 1).map(([k, a]) => ({ slot: k, agents: a }));
  // 3. Object bottom vs surface below (floating / sunk candidates)
  const objects = [];
  const box = new THREE.Box3();
  for (const o of pickable) {
    box.setFromObject(o);
    if (!isFinite(box.min.y)) continue;
    const size = box.getSize(new THREE.Vector3());
    if (size.x > 40 || size.z > 40) continue;                      // terrain-scale meshes
    const c = box.getCenter(new THREE.Vector3());
    const below = surfaceAt(c.x, c.z, box.min.y - 0.002, o);
    if (!below) continue;
    const gap = box.min.y - below.y;
    objects.push({ what: label(o), bottomY: +box.min.y.toFixed(3), size: [ +size.x.toFixed(2), +size.y.toFixed(2), +size.z.toFixed(2) ], surfaceBelow: below.y, below: below.what, gap: +gap.toFixed(3) });
  }
  const floating = objects.filter(o => o.gap > 0.05 && o.gap < 1.5).sort((a, b) => b.gap - a.gap);
  // 4. Navigation (present after Assignment 04): scene-derived obstacles and real routes chair -> destination
  let navigation = null;
  const nav = window.VoxelCharacterSystem && window.VoxelCharacterSystem.world;
  if (nav && nav.ready) {
    const blockedCells = nav.blocked.reduce((a, b) => a + b, 0);
    const routes = []; let failures = 0, unwalkableWaypoints = 0;
    agentMeshes.forEach((e, id) => {
      for (const d of destNames) {
        let goal; try { goal = routineDestinations[d](e); } catch { continue; }
        if (!goal) continue;
        const pts = nav.findPath(e.chairPos || e.group.position, goal);
        const last = pts[pts.length - 1];
        const ok = Math.hypot(last.x - goal.x, last.z - goal.z) < 1e-6;
        const bad = pts.slice(0, -1).filter(p => !nav.isWalkable(p.x, p.z)).length;
        if (!ok) failures++;
        unwalkableWaypoints += bad;
        routes.push({ agent: id, destination: d, waypoints: pts.length, reachesGoal: ok, unwalkableWaypoints: bad });
      }
    });
    navigation = { obstacles: nav.obstacles.length, gridCells: nav.blocked.length, blockedCells, routes: routes.length, routeFailures: failures, unwalkableWaypoints, sample: routes.filter(r => r.waypoints > 1).slice(0, 12) };
  }
  return {
    navigation,
    meshesConsidered: pickable.length, gridPoints: grid.length,
    groundModelMismatchPoints: mismatch.length, groundModelMismatchGroups: groups,
    anchors, destinations, overlaps, floatingCandidates: floating.slice(0, 80), objectsMeasured: objects.length,
    floorMeshes: floors.length,
    agentsNow: Array.from(agentMeshes.entries()).map(([id, e]) => { const p = e.group.position; const f = surfaceAt(p.x, p.z, p.y + 3, null, floors); return { id, pos: v(p), floor: f && f.y, floorGap: f ? +(p.y - f.y).toFixed(3) : null, floorWhat: f && f.what }; })
  };
})()`;

(async () => {
  const server = await startSafeServer(PORT);
  const chrome = await startChrome(CDP, { width: 1440, height: 900 });
  const page = await chrome.openPage(server.url);
  try {
    await waitForApp(page);
    await sleep(6000);
    const result = await page.evaluate(AUDIT);
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), ...result }, null, 2));
    const s = { meshes: result.meshesConsidered, grid: result.gridPoints, mismatchPoints: result.groundModelMismatchPoints, groups: result.groundModelMismatchGroups, overlaps: result.overlaps.length, floating: result.floatingCandidates.length };
    console.log(JSON.stringify(s, null, 1));
  } finally {
    page.close();
  }
})().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
