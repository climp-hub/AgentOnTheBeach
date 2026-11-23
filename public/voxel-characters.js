/**
 * Voxel Character System for Agent on the Beach
 * Phase L1 Visual Architecture
 * Polished, custom-designed block characters with explicit joint pivots,
 * deterministic appearance generation, and rich animation state machine.
 */
(function(window) {
  'use strict';

  if (!window.THREE) {
    console.warn('VoxelCharacterSystem: THREE is not defined on window.');
    return;
  }

  const THREE = window.THREE;

  // Constant-speed locomotion model. Mirror of src/character/movement.ts (kept identical;
  // verified by tests/phaseMovement_stabilization.test.ts).
  const WALK_SPEED_MPS = 2.2;          // matches the animation's nominal cadence (groundSpeed / 2.2)
  const MAX_FRAME_DT_S = 0.1;          // stalled frames are clamped: max 0.22 m per frame
  const START_MOVING_DISTANCE = 0.32;  // hysteresis: ignore smaller target nudges while stationary
  const ARRIVAL_EPSILON = 0.001;

  function stepTowards(pos, target, speed, deltaTime) {
    const dt = Math.min(Math.max(Number.isFinite(deltaTime) ? deltaTime : 0, 0), MAX_FRAME_DT_S);
    const dx = target.x - pos.x;
    const dy = target.y - pos.y;
    const dz = target.z - pos.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const heading = Math.hypot(dx, dz) > 1e-6 ? Math.atan2(dx, dz) : null;
    const maxStep = Math.max(0, speed) * dt;

    if (dist <= Math.max(maxStep, ARRIVAL_EPSILON)) {
      return { x: target.x, y: target.y, z: target.z, stepTaken: dist, remaining: 0, arrived: true, heading };
    }
    const k = maxStep / dist;
    return {
      x: pos.x + dx * k,
      y: pos.y + dy * k,
      z: pos.z + dz * k,
      stepTaken: maxStep,
      remaining: dist - maxStep,
      arrived: false,
      heading
    };
  }

  function shouldStartMoving(pos, target) {
    return Math.hypot(target.x - pos.x, target.z - pos.z) > START_MOVING_DISTANCE;
  }

  // ===========================================================================
  // World model (Assignment 04): walkable surface heights and agent navigation.
  // Heights were measured by raycasting the built scene (tests/visual/environment_audit.mjs):
  // main deck & meeting terraces 2.8, pier/walkway/cafeteria deck 2.5, island sand 2.0 (r <= 45,
  // sloping to the water at r = 55). There is no physics engine: this is a kinematic model with
  // static axis-aligned obstacles derived from scene meshes and grid A* navigation.
  // ===========================================================================
  const VERTICAL_SPEED_MPS = 3.0;   // bounded rate for level changes (deck edges have no stairs)
  const AGENT_RADIUS = 0.35;         // Authoritative CPS collision capsule radius (0.7m diameter)
  const NAV_CELL = 0.5;
  const SAND_COST = 3;               // A* step-cost multiplier on open sand: agents prefer boardwalks
  const NAV_BOUNDS = { minX: -46, maxX: 46, minZ: -34, maxZ: 46 };
  const MEETING_TERRACES = [
    { minX: 13, maxX: 23, minZ: -16, maxZ: -8 }, { minX: -9, maxX: -3, minZ: -14, maxZ: -8 },
    { minX: -24, maxX: -16, minZ: -8, maxZ: 0 }, { minX: -24, maxX: -16, minZ: -16, maxZ: -8 },
    { minX: 16, maxX: 24, minZ: -8, maxZ: 0 }, { minX: -4, maxX: 4, minZ: -19, maxZ: -11 }
  ];

  /** Top surface height of the walkable environment at (x, z), or null over open water.
   * Project SELF: Unified Campus Physical Integrity & CPS Elevation Datum
   * Decks Datum: y = 2.80m (Zone A, Central Deck, Mission Control, Zone E, Terraces, Walkways & Skybridges)
   * Boardwalks & Cafeteria Datum: y = 2.50m (South Pier, Zone D, East Cafeteria, South Beach Boardwalks)
   * Dedicated Buggy Garage Slab: y = 2.05m
   * Island Sand Datum: y = 2.00m (Terrain r <= 45m, sloping to water at r = 55m)
   */
  function heightAt(x, z) {
    // 1. Zone A: Engineering & Automation Bay (Expanded Coastal Terrace 16m x 16m) & Connector
    if (x >= -32.0 && x <= -16.0 && z >= 3.0 && z <= 19.0) return 2.8;
    if (x >= -18.0 && x <= -14.0 && z >= 6.8 && z <= 9.2) return 2.8;

    // 2. Zone B: IT & Cloud Operations Centre (Expanded 12m x 12m) & Walkway Connector
    if (x >= -29.0 && x <= -17.0 && z >= -11.0 && z <= 1.0) return 2.8;
    if (x >= -19.0 && x <= -17.0 && z >= -6.0 && z <= -4.0) return 2.8;

    // 3. West Inter-Zone Promenade: Direct connection between Zone A (Eng Bay) and Zone B (IT Ops)
    if (x >= -24.5 && x <= -21.5 && z >= 0.0 && z <= 4.0) return 2.8;

    // 4. Zone C: Research & Threat Intelligence Lab (relocated east of the Executive Boardroom terrace;
    //    entered from the East Flank Garden Walkway at x 23.5–26.0)
    if (x >= 23.5 && x <= 35.5 && z >= -20.0 && z <= -8.0) return 2.8;

    // 5. Northwest Coastal Skybridge: Connects Zone B (IT Ops) to Zone E (Grand Collaboration Pavilion)
    if (x >= -21.0 && x <= -13.0 && z >= -17.0 && z <= -10.0) return 2.8;

    // 6. (Removed) "Northeast Research Skybridge" x [13, 19] z [-18, -15]: it was walkable but never built
    //    (agents walked on air) and led into the old, boardroom-overlapping Zone C footprint.

    // 7. Research Lab Boardwalk (East Flank): cafeteria deck (z >= 0, y 2.5) -> Zone C entrance (z = -8).
    //    Built in public/legacy/campus-walkways.js; flush with the research terrace to its west.
    if (x >= 24.0 && x <= 26.4 && z >= -8.0 && z <= 0.0) return 2.8;

    // 8. Mission Control Operational Command Complex & Forecourt
    if (x >= -12.0 && x <= 12.0 && z >= -24.0 && z <= -6.0) return 2.8;
    if (x >= -3.5 && x <= 3.5 && z >= -9.5 && z <= -5.5) return 2.8;

    // 9. Zone E: Grand Collaboration Pavilion (North Oceanview Plateau Extension) & Connector
    if (x >= -14.5 && x <= 14.5 && z >= -32.5 && z <= -14.0) return 2.8;
    if (x >= -3.5 && x <= 3.5 && z >= -14.0 && z <= -11.5) return 2.8;

    // 10. Main Central Deck & Executive Meeting Terraces
    if (Math.abs(x) <= 16.5 && Math.abs(z) <= 12.5) return 2.8;
    for (const t of MEETING_TERRACES) {
      if (x >= t.minX && x <= t.maxX && z >= t.minZ && z <= t.maxZ) return 2.8;
    }

    // 11. Zone D: QA & Security Operations Pavilion (South Pier Terrace)
    if (x >= -12.0 && x <= 12.0 && z >= 14.0 && z <= 26.0) return 2.5;

    // 12. South Coast Beachfront Boardwalks
    if (x >= -18.0 && x <= -11.0 && z >= 18.0 && z <= 22.0) return 2.5;
    if (x >= 11.0 && x <= 16.0 && z >= 18.0 && z <= 22.0) return 2.5;

    // 13. South Boardwalk Pier & Standup Circle
    if (Math.abs(x) <= 2.5 && z >= 9.0 && z <= 17.5) {
      // Smooth 2.8m -> 2.5m ramp transition at deck junction
      if (z <= 12.5) return 2.8 - 0.3 * Math.max(0, (z - 11.5));
      return 2.5;
    }
    if (x * x + (z - 18.0) * (z - 18.0) <= 36.0) return 2.5;

    // 14. East Cafeteria & Tiki Lounge Deck
    if (x >= 13.0 && x <= 31.0 && z >= 0.0 && z <= 21.4) {
      // Smooth 2.8m -> 2.5m ramp transition at deck junction
      if (x <= 14.5 && z <= 12.5) return 2.8 - 0.3 * Math.max(0, (x - 13.0) / 1.5);
      return 2.5;
    }

    // 15. Dedicated Beach Buggy Garage & Speed Shop Depot Slab
    if (x >= -24.0 && x <= -12.0 && z >= -30.0 && z <= -21.0) return 2.05;

    // 16. Relocated Southwest Beach Volleyball Sand Court Flat
    if (x >= -38.0 && x <= -18.0 && z >= 28.0 && z <= 44.0) return 2.0;

    // 17. Island Sand Terrain
    const r = Math.hypot(x, z);
    if (r <= 45.0) return 2.0;
    if (r <= 55.0) return 2.0 - 6.0 * (r - 45.0) / 10.0;
    return null;
  }

  // Master Registry of Immutable Rigid Obstacles across Campus (Structures, Balustrades, Walls, Furniture)
  const CAMPUS_RIGID_OBSTACLES = [
    // 1. Core Workstation Desks
    { id: 'desk-mgr-ava', minX: -1.3, maxX: 1.3, minZ: -6.9, maxZ: -5.1 },
    { id: 'desk-lead-alex', minX: -11.3, maxX: -8.7, minZ: -6.9, maxZ: -5.1 },
    { id: 'desk-dev-devon', minX: -11.3, maxX: -8.7, minZ: -0.9, maxZ: 0.9 },
    { id: 'desk-ops-mira', minX: -11.3, maxX: -8.7, minZ: 5.1, maxZ: 6.9 },
    { id: 'desk-lead-elena', minX: 8.7, maxX: 11.3, minZ: -6.9, maxZ: -5.1 },
    { id: 'desk-res-leo', minX: 8.7, maxX: 11.3, minZ: -0.9, maxZ: 0.9 },
    { id: 'desk-res-zara', minX: 8.7, maxX: 11.3, minZ: 5.1, maxZ: 6.9 },
    { id: 'desk-lead-marcus', minX: -5.3, maxX: -2.7, minZ: 3.1, maxZ: 4.9 },
    { id: 'desk-qa-chloe', minX: 2.7, maxX: 5.3, minZ: 3.1, maxZ: 4.9 },

    // 2. Central Deck Task Board & Glass Back Railing
    { id: 'obstacle-task-board', minX: -5.6, maxX: 5.6, minZ: -11.2, maxZ: -9.8 },
    { id: 'railing-back-deck', minX: -16.0, maxX: 16.0, minZ: -12.1, maxZ: -11.7 },

    // 3. Meeting Room Tables & Railings
    { id: 'table-room-exec', minX: 18 - 1.8, maxX: 18 + 1.8, minZ: -12 - 0.8, maxZ: -12 + 0.8 },
    { id: 'table-room-1on1', minX: -6 - 0.9, maxX: -6 + 0.9, minZ: -11 - 0.9, maxZ: -11 + 0.9 },
    { id: 'table-room-security', minX: -20 - 0.8, maxX: -20 + 0.8, minZ: -4 - 1.6, maxZ: -4 + 1.6 },
    { id: 'table-room-eng', minX: -20 - 1.7, maxX: -20 + 1.7, minZ: -12 - 0.8, maxZ: -12 + 0.8 },
    { id: 'table-room-research', minX: 20 - 1.4, maxX: 20 + 1.4, minZ: -4 - 1.4, maxZ: -4 + 1.4 },
    { id: 'table-room-premium-review', minX: 9.5 - 1.3, maxX: 9.5 + 1.3, minZ: -17 - 1.3, maxZ: -17 + 1.3 },

    // 4. Dedicated Northwest Beach Buggy Garage Workshop (x=-18, z=-25)
    { id: 'obstacle-garage-back-wall', minX: -23.5, maxX: -14.5, minZ: -29.4, maxZ: -28.4 },
    { id: 'obstacle-garage-west-wall', minX: -23.5, maxX: -22.3, minZ: -29.4, maxZ: -21.6 },
    { id: 'obstacle-garage-lift', minX: -19.2, maxX: -16.8, minZ: -26.5, maxZ: -23.5 },
    { id: 'obstacle-garage-workbench', minX: -22.5, maxX: -19.5, minZ: -28.6, maxZ: -27.0 },
    { id: 'obstacle-garage-tire-rack', minX: -22.5, maxX: -21.0, minZ: -26.0, maxZ: -23.0 },
    { id: 'obstacle-garage-drums', minX: -22.5, maxX: -20.5, minZ: -23.0, maxZ: -21.6 },
    { id: 'obstacle-garage-drums-east', minX: -16.8, maxX: -15.3, minZ: -22.6, maxZ: -21.3 },
    { id: 'obstacle-garage-tire-rack-east', minX: -15.9, maxX: -14.7, minZ: -28.6, maxZ: -25.4 },

    // 5. Zone A (Engineering Bay 16m x 16m) Perimeter Balustrades & Equipment
    { id: 'balustrade-eng-west', minX: -32.3, maxX: -31.7, minZ: 2.8, maxZ: 19.2 },
    { id: 'balustrade-eng-north', minX: -32.2, maxX: -15.8, minZ: 2.7, maxZ: 3.3 },
    { id: 'balustrade-eng-south', minX: -32.2, maxX: -15.8, minZ: 18.7, maxZ: 19.3 },
    { id: 'table-eng-workbench', minX: -25.75, maxX: -22.25, minZ: 9.25, maxZ: 12.75 },
    { id: 'ws-eng-mason', minX: -27.2, maxX: -24.8, minZ: 5.4, maxZ: 6.6 },
    { id: 'ws-eng-orion', minX: -20.7, maxX: -18.3, minZ: 5.4, maxZ: 6.6 },
    { id: 'ws-eng-kai', minX: -27.2, maxX: -24.8, minZ: 15.4, maxZ: 16.6 },
    { id: 'ws-eng-talia', minX: -20.7, maxX: -18.3, minZ: 15.9, maxZ: 17.1 },
    { id: 'ws-eng-liam', minX: -20.2, maxX: -17.8, minZ: 12.4, maxZ: 13.6 },
    { id: 'obstacle-eng-server', minX: -31.9, maxX: -30.9, minZ: 15.4, maxZ: 16.6 },
    { id: 'obstacle-eng-optics-1', minX: -31.9, maxX: -30.9, minZ: 5.4, maxZ: 6.6 },
    { id: 'obstacle-eng-optics-2', minX: -31.9, maxX: -30.9, minZ: 10.4, maxZ: 11.6 },

    // 6. Zone B (IT & Cloud Ops 12m x 12m) Perimeter Balustrades
    { id: 'balustrade-ops-west', minX: -29.3, maxX: -28.7, minZ: -11.2, maxZ: 1.2 },
    { id: 'balustrade-ops-north', minX: -29.2, maxX: -21.0, minZ: -11.3, maxZ: -10.7 },
    { id: 'balustrade-ops-south', minX: -29.2, maxX: -24.5, minZ: 0.7, maxZ: 1.3 },
    { id: 'obstacle-ops-servers', minX: -28.6, maxX: -27.0, minZ: -9.5, maxZ: -1.5 },

    // 7. Skybridges & Inter-Zone Walkways Handrails
    { id: 'railing-west-link-west', minX: -24.6, maxX: -24.2, minZ: 0.0, maxZ: 4.0 },
    { id: 'railing-west-link-east', minX: -21.8, maxX: -21.4, minZ: 0.0, maxZ: 4.0 },
    { id: 'railing-lab-boardwalk-east', minX: 26.4, maxX: 26.7, minZ: -8.0, maxZ: -0.6 },
    { id: 'railing-nw-skybridge', minX: -21.2, maxX: -13.0, minZ: -17.2, maxZ: -10.0 },

    // 7b. Zone C Research & Threat Intelligence Lab (x [23.5, 35.5], z [-20, -8]) — see public/legacy/research-lab.js
    { id: 'res-lab-rail-north', minX: 23.5, maxX: 35.5, minZ: -20.0, maxZ: -19.6 },
    { id: 'res-lab-rail-east', minX: 35.1, maxX: 35.5, minZ: -20.0, maxZ: -8.0 },
    { id: 'res-lab-rail-south', minX: 26.0, maxX: 35.5, minZ: -8.4, maxZ: -8.0 },
    { id: 'res-lab-rail-west-n', minX: 23.5, maxX: 23.9, minZ: -20.0, maxZ: -18.5 },
    { id: 'res-lab-rail-west-s', minX: 23.5, maxX: 23.9, minZ: -9.5, maxZ: -8.5 },
    { id: 'res-lab-intel-wall', minX: 23.85, maxX: 24.7, minZ: -18.5, maxZ: -9.5 },
    { id: 'res-lab-bench', minX: 24.85, maxX: 34.35, minZ: -19.3, maxZ: -18.25 },
    { id: 'res-lab-hex-table', minX: 28.0, maxX: 31.0, minZ: -15.5, maxZ: -12.5 },
    { id: 'res-lab-bookshelf', minX: 34.7, maxX: 35.3, minZ: -17.0, maxZ: -13.2 },
    { id: 'res-lab-sofa-east', minX: 34.2, maxX: 35.2, minZ: -12.8, maxZ: -8.7 },
    { id: 'res-lab-sofa-south', minX: 30.8, maxX: 34.3, minZ: -9.4, maxZ: -8.3 },
    { id: 'res-lab-coffee-table', minX: 32.4, maxX: 33.6, minZ: -11.4, maxZ: -10.2 },
    { id: 'res-lab-whiteboard', minX: 28.5, maxX: 30.9, minZ: -8.75, maxZ: -8.35 },
    { id: 'res-lab-planter-ne', minX: 34.45, maxX: 35.25, minZ: -19.65, maxZ: -16.95 },
    { id: 'res-lab-planter-sw', minX: 24.15, maxX: 24.95, minZ: -10.25, maxZ: -9.45 },

    // 8. Zone E (Grand Collaboration Pavilion) Balustrades & Furniture
    { id: 'balustrade-collab-north', minX: -14.6, maxX: 14.6, minZ: -32.6, maxZ: -32.0 },
    { id: 'balustrade-collab-west', minX: -14.6, maxX: -14.0, minZ: -32.4, maxZ: -14.0 },
    { id: 'balustrade-collab-east', minX: 14.0, maxX: 14.6, minZ: -32.4, maxZ: -14.0 },
    { id: 'table-collab-grand', minX: -2.4, maxX: 2.4, minZ: -21.4, maxZ: -16.6 },
    { id: 'screen-collab-display', minX: -2.4, maxX: 2.4, minZ: -22.8, maxZ: -22.2 },
    { id: 'wall-mission-control', minX: -5.8, maxX: 5.8, minZ: -10.8, maxZ: -10.0 },
    { id: 'consoles-mission-control', minX: -7.0, maxX: 7.0, minZ: -10.8, maxZ: -8.8 },

    // 9. Chilling Area & Beach Social Oasis
    { id: 'obstacle-tiki-counter', minX: 19.5, maxX: 26.5, minZ: 3.0, maxZ: 5.5 },
    { id: 'obstacle-tiki-back', minX: 20.0, maxX: 26.0, minZ: 1.0, maxZ: 2.2 },
    { id: 'obstacle-dj-booth', minX: 24.5, maxX: 28.5, minZ: 10.5, maxZ: 14.5 },
    { id: 'obstacle-fire-pit-hearth', minX: 17.6, maxX: 20.4, minZ: 11.6, maxZ: 14.4 },
    { id: 'obstacle-firewood-cradle', minX: 21.2, maxX: 22.6, minZ: 13.8, maxZ: 15.2 },
    { id: 'obstacle-surfboard-rack', minX: 23.0, maxX: 24.2, minZ: 21.5, maxZ: 23.0 },
    { id: 'obstacle-lounger-1', minX: 24.2, maxX: 26.8, minZ: 23.2, maxZ: 25.8 },
    { id: 'obstacle-lounger-2', minX: 27.7, maxX: 30.3, minZ: 22.2, maxZ: 24.8 },
    { id: 'obstacle-lounger-3', minX: 31.2, maxX: 33.8, minZ: 20.7, maxZ: 23.3 },
    { id: 'obstacle-dining-tables', minX: 13.5, maxX: 17.5, minZ: 6.5, maxZ: 10.5 },

    // 10. Relocated Beach Volleyball Court (x=-28, z=36)
    { id: 'obstacle-volleyball-net', minX: -28.4, maxX: -27.6, minZ: 30.4, maxZ: 41.6 },
    { id: 'obstacle-volleyball-referee', minX: -28.8, maxX: -27.2, minZ: 28.8, maxZ: 30.5 },
    { id: 'obstacle-volleyball-bleachers', minX: -32.5, maxX: -23.5, minZ: 41.8, maxZ: 43.8 }
  ];

  class WorldNavigation {
    constructor() {
      this.obstacles = [];
      this.cols = Math.round((NAV_BOUNDS.maxX - NAV_BOUNDS.minX) / NAV_CELL) + 1;
      this.rows = Math.round((NAV_BOUNDS.maxZ - NAV_BOUNDS.minZ) / NAV_CELL) + 1;
      this.blocked = null;
      this.ready = false;
    }

    heightAt(x, z) { return heightAt(x, z); }

    /** Walkable for agents: on land, inside the island (away from the slope) and clear of obstacles. */
    isWalkable(x, z) {
      const h = heightAt(x, z);
      if (h === null || (h <= 2.0 && Math.hypot(x, z) > 44 && !(x >= -38.0 && x <= -18.0 && z >= 28.0 && z <= 44.0))) return false;
      if (!this.blocked) return true;
      const c = this.cell(x, z);
      return c !== null && !this.blocked[c];
    }

    setObstacles(list) {
      this.obstacles = list.slice();
      this.rebuild();
    }

    /**
     * Derives obstacles from scene meshes that occupy the body band [floor + 0.15, floor + 1.7] at their
     * location (desks, chairs, tables, counters, posts, trunks, railings, net). Floors, canopies, roofs,
     * screens above head height, tiny props and excluded objects (characters, moving props) are ignored.
     */
    buildFromScene(scene, exclude = new Set(), extra = []) {
      const box = new THREE.Box3();
      const size = new THREE.Vector3();
      const list = extra.slice();
      scene.traverse(o => {
        if (!o.isMesh || exclude.has(o) || !o.geometry) return;
        let p = o; let visible = true;
        while (p) { if (!p.visible || exclude.has(p)) { visible = false; break; } p = p.parent; }
        if (!visible) return;
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        if (m && m.transparent && m.opacity < 0.15) return;
        box.setFromObject(o);
        if (!isFinite(box.min.x)) return;
        box.getSize(size);
        if (size.x > 14 && size.z > 14) return;                         // floors, decks, terrain, ocean
        if (Math.max(size.x, size.z) < 0.25) return;                    // mugs, bottles, small props
        const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
        const floor = heightAt(cx, cz);
        if (floor === null) return;
        if (size.y <= 0.35 && size.x >= 3 && size.z >= 3) return;        // thin broad surfaces = floors
        if (box.max.y < floor + 0.15 || box.min.y > floor + 1.7) return; // below feet / above heads
        list.push({ minX: box.min.x, maxX: box.max.x, minZ: box.min.z, maxZ: box.max.z });
      });
      this.setObstacles(list);
      return list.length;
    }

    cell(x, z) {
      const i = Math.round((x - NAV_BOUNDS.minX) / NAV_CELL), j = Math.round((z - NAV_BOUNDS.minZ) / NAV_CELL);
      if (i < 0 || j < 0 || i >= this.cols || j >= this.rows) return null;
      return j * this.cols + i;
    }
    cellCenter(c) { return { x: NAV_BOUNDS.minX + (c % this.cols) * NAV_CELL, z: NAV_BOUNDS.minZ + Math.floor(c / this.cols) * NAV_CELL }; }

    rebuild() {
      const blocked = new Uint8Array(this.cols * this.rows);
      const sand = new Uint8Array(this.cols * this.rows);
      for (let c = 0; c < blocked.length; c++) {
        const p = this.cellCenter(c);
        const h = heightAt(p.x, p.z);
        if (h === null || (h <= 2.0 && Math.hypot(p.x, p.z) > 44)) blocked[c] = 1;
        else if (h <= 2.05) sand[c] = 1;
      }
      this.sand = sand;
      const r = AGENT_RADIUS;
      for (const o of this.obstacles) {
        for (let x = o.minX - r; x <= o.maxX + r + 1e-9; x += NAV_CELL / 2) {
          for (let z = o.minZ - r; z <= o.maxZ + r + 1e-9; z += NAV_CELL / 2) {
            const c = this.cell(x, z); if (c !== null) blocked[c] = 1;
          }
        }
      }
      this.blocked = blocked;
      this.ready = true;
    }

    nearestFree(x, z, maxRadius = 4) {
      const c0 = this.cell(x, z);
      if (c0 !== null && !this.blocked[c0]) return c0;
      let best = null, bestD = Infinity;
      const steps = Math.ceil(maxRadius / NAV_CELL);
      for (let dj = -steps; dj <= steps; dj++) for (let di = -steps; di <= steps; di++) {
        const c = this.cell(x + di * NAV_CELL, z + dj * NAV_CELL);
        if (c === null || this.blocked[c]) continue;
        const p = this.cellCenter(c), d = Math.hypot(p.x - x, p.z - z);
        if (d < bestD) { bestD = d; best = c; }
      }
      return best;
    }

    lineOfSight(a, b, allowSand = true) {
      const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(d / (NAV_CELL / 2)));
      for (let k = 0; k <= n; k++) {
        const c = this.cell(a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n);
        if (c === null || this.blocked[c]) return false;
        if (!allowSand && this.sand && this.sand[c]) return false;
      }
      return true;
    }

    /** True when (x, z) is open beach sand rather than a deck/boardwalk. */
    onSand(x, z) {
      const c = this.cell(x, z);
      return c !== null && Boolean(this.sand && this.sand[c]);
    }

    /**
     * Obstacle-avoiding route from `from` to `to` (Vector3-like). Returns waypoints ending exactly at
     * `to`. A start or goal inside an obstacle's clearance (e.g. a chair beside a desk) is connected by
     * a short straight entry/exit segment from the nearest free cell. Intermediate waypoints carry the
     * walkable surface height; the last keeps the requested height (e.g. a seat).
     */
    findPath(from, to) {
      const goal = { x: to.x, y: to.y, z: to.z };
      if (!this.ready) return [goal];
      // Short hops (settling into a chair from its approach point, re-targeting nearby) stay direct;
      // otherwise a seated agent inside its desk clearance would be routed out and back.
      if (Math.hypot(to.x - from.x, to.z - from.z) <= 1.2) return [goal];
      // Deck-to-deck trips stay on the boardwalk network: no straight shortcut across the beach
      // (which also meant stepping 0.8 m straight up a deck edge). Trips to/from the sand are unaffected.
      const allowSand = this.onSand(from.x, from.z) || this.onSand(to.x, to.z);
      const direct = this.lineOfSight(from, to, allowSand);
      if (direct) return [goal];
      const s = this.nearestFree(from.x, from.z), g = this.nearestFree(to.x, to.z);
      if (s === null || g === null) return [goal];
      const cols = this.cols, N = this.blocked.length;
      const gScore = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
      const gp = this.cellCenter(g);
      const hfn = c => { const p = this.cellCenter(c); const dx = Math.abs(p.x - gp.x), dz = Math.abs(p.z - gp.z); return (Math.max(dx, dz) + 0.41421356 * Math.min(dx, dz)); };
      const open = [[hfn(s), s]]; gScore[s] = 0;
      const push = (f, c) => { open.push([f, c]); let i = open.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (open[p][0] <= open[i][0]) break; [open[p], open[i]] = [open[i], open[p]]; i = p; } };
      const pop = () => { const top = open[0]; const last = open.pop(); if (open.length) { open[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < open.length && open[l][0] < open[m][0]) m = l; if (r < open.length && open[r][0] < open[m][0]) m = r; if (m === i) break; [open[m], open[i]] = [open[i], open[m]]; i = m; } } return top; };
      let found = false, expanded = 0;
      while (open.length && expanded < 60000) {
        const [, c] = pop();
        if (closed[c]) continue;
        closed[c] = 1; expanded++;
        if (c === g) { found = true; break; }
        const ci = c % cols, cj = Math.floor(c / cols);
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const ni = ci + di, nj = cj + dj;
          if (ni < 0 || nj < 0 || ni >= cols || nj >= this.rows) continue;
          const n = nj * cols + ni;
          if (this.blocked[n] || closed[n]) continue;
          if (di && dj && (this.blocked[cj * cols + ni] || this.blocked[nj * cols + ci])) continue; // no corner cutting
          // Sand costs SAND_COST x a boardwalk step, so routes follow walkways unless the detour is huge.
          const cost = gScore[c] + (di && dj ? 1.41421356 : 1) * NAV_CELL * (this.sand && this.sand[n] ? SAND_COST : 1);
          if (cost < gScore[n]) { gScore[n] = cost; came[n] = c; push(cost + hfn(n) * 1.0001, n); }
        }
      }
      if (!found) return [goal];
      const cells = [];
      for (let c = g; c !== -1; c = came[c]) cells.push(this.cellCenter(c));
      cells.reverse();
      // String-pulling: keep only the waypoints needed for line of sight
      const pts = [{ x: from.x, z: from.z }, ...cells, { x: to.x, z: to.z }];
      const out = [];
      let anchor = pts[0], k = 1;
      while (k < pts.length) {
        let far = k;
        while (far + 1 < pts.length && this.lineOfSight(anchor, pts[far + 1], allowSand)) far++;
        out.push(pts[far]);
        anchor = pts[far];
        k = far + 1;
      }
      return out.map((p, idx) => idx === out.length - 1 ? goal : { x: p.x, y: heightAt(p.x, p.z) ?? goal.y, z: p.z });
    }
  }
  const worldNavigation = new WorldNavigation();

  // Natural diverse skin tones (hex)
  const SKIN_TONES = [
    0xfde2c8, 0xfad2b1, 0xe8b896, 0xd99b70, 0xbb7846, 0x8d5524, 0x5c3818, 0xc68642
  ];

  // Natural and stylish hair colors (hex)
  const HAIR_COLORS = [
    0x171717, 0x2b1e16, 0x4a2c1b, 0x6e3b21, 0x9c6d3d, 0xdfba76, 0xd1d5db, 0x1e293b
  ];

  // Department accent colors matching organizational palette
  const DEPARTMENT_ACCENTS = {
    'executive': 0xfbbf24,
    'security operations': 0xef4444,
    'engineering & automation': 0x38bdf8,
    'engineering': 0x38bdf8,
    'research & threat intelligence': 0xc084fc,
    'research & strategy': 0xc084fc,
    'quality assurance & reporting': 0x4ade80,
    'quality & testing': 0x4ade80,
    'hr & recruitment': 0xf43f5e,
    'it & operations': 0x06b6d4,
    'environment reconstruction & spatial engineering': 0x06b6d4,
    'environment reconstruction': 0x06b6d4,
    'product & design': 0xf59e0b
  };

  const CASUAL_TOPS = [
    0x1e293b, 0x334155, 0x0284c7, 0x059669, 0xd97706, 0x475569, 0xf8fafc, 0x7c3aed
  ];

  const TROUSER_COLORS = [
    0x1e293b, 0x0f172a, 0x334155, 0x475569, 0x64748b, 0xd4d4d8, 0x18181b
  ];

  const SHOE_COLORS = [
    0x0f172a, 0x451a03, 0xf8fafc, 0x78350f, 0x1e293b
  ];

  function hashString(str) {
    let hash = 2166136261;
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return Math.abs(hash);
  }

  /**
   * Deterministic appearance configuration generator
   */
  function generateEmployeeAppearance(agent) {
    const id = agent.id || 'employee-unknown';
    const deptKey = (agent.department || '').toLowerCase().trim();
    const level = agent.level || 'WORKER';

    // 1. Manager Ava Stone (`mgr-ava`) - Recognizable executive manager
    if (id === 'mgr-ava') {
      return {
        skinTone: 0xfad2b1,
        hairColor: 0x4a2c1b,
        hairstyle: 'executive_bob',
        eyeColor: 0x0284c7,
        topColor: 0xf8fafc,
        jacketColor: 0x1e293b,
        trousersColor: 0x1e293b,
        shoeColor: 0x0f172a,
        departmentAccent: 0xfbbf24,
        accessory: 'manager_tablet',
        proportions: { heightScale: 1.0, widthScale: 0.98, headScale: 1.0 }
      };
    }

    // 2. The Boss (`boss-user`, `boss`)
    if (id === 'boss-user' || id === 'boss' || id.toLowerCase().includes('boss')) {
      return {
        skinTone: 0xe8b896,
        hairColor: 0xd1d5db,
        hairstyle: 'panama_hat',
        eyeColor: 0x0f172a,
        topColor: 0x0284c7,
        jacketColor: 0xf8fafc,
        trousersColor: 0xd4d4d8,
        shoeColor: 0x451a03,
        departmentAccent: 0xf59e0b,
        accessory: 'sunglasses',
        proportions: { heightScale: 1.04, widthScale: 1.05, headScale: 1.02 }
      };
    }

    // 3. Known Office Characters
    if (id === 'lead-marcus') {
      return {
        skinTone: 0xd99b70,
        hairColor: 0x171717,
        hairstyle: 'tech_crop',
        eyeColor: 0x1e293b,
        topColor: 0x1e293b,
        jacketColor: 0x334155,
        trousersColor: 0x0f172a,
        shoeColor: 0x0f172a,
        departmentAccent: 0x4ade80,
        accessory: 'security_badge',
        proportions: { heightScale: 1.02, widthScale: 1.03, headScale: 1.0 }
      };
    }

    if (id === 'lead-alex') {
      return {
        skinTone: 0xe8b896,
        hairColor: 0x2b1e16,
        hairstyle: 'short_parted',
        eyeColor: 0x0284c7,
        topColor: 0x0284c7,
        jacketColor: 0x1e293b,
        trousersColor: 0x1e293b,
        shoeColor: 0xf8fafc,
        departmentAccent: 0x38bdf8,
        accessory: 'headset',
        proportions: { heightScale: 1.0, widthScale: 1.0, headScale: 1.0 }
      };
    }

    if (id === 'lead-elena') {
      return {
        skinTone: 0xfde2c8,
        hairColor: 0x6e3b21,
        hairstyle: 'sleek_bun',
        eyeColor: 0x059669,
        topColor: 0xf8fafc,
        jacketColor: 0x581c87,
        trousersColor: 0x334155,
        shoeColor: 0x0f172a,
        departmentAccent: 0xc084fc,
        accessory: 'glasses',
        proportions: { heightScale: 0.99, widthScale: 0.97, headScale: 1.0 }
      };
    }

    if (id === 'dev-devon') {
      return {
        skinTone: 0xbb7846,
        hairColor: 0x171717,
        hairstyle: 'casual_spiky',
        eyeColor: 0x3b82f6,
        topColor: 0x0f766e,
        trousersColor: 0x18181b,
        shoeColor: 0xf8fafc,
        departmentAccent: 0x38bdf8,
        accessory: 'smartwatch',
        proportions: { heightScale: 1.01, widthScale: 1.0, headScale: 0.99 }
      };
    }

    if (id === 'ops-mira') {
      return {
        skinTone: 0xc68642,
        hairColor: 0x171717,
        hairstyle: 'wavy_shoulder',
        eyeColor: 0x06b6d4,
        topColor: 0x0891b2,
        trousersColor: 0x1e293b,
        shoeColor: 0x0f172a,
        departmentAccent: 0x06b6d4,
        accessory: 'glasses',
        proportions: { heightScale: 0.98, widthScale: 0.97, headScale: 1.0 }
      };
    }

    if (id === 'res-leo') {
      return {
        skinTone: 0x8d5524,
        hairColor: 0x171717,
        hairstyle: 'curly_fade',
        eyeColor: 0x475569,
        topColor: 0x4c1d95,
        trousersColor: 0x475569,
        shoeColor: 0x1e293b,
        departmentAccent: 0xc084fc,
        accessory: 'smartwatch',
        proportions: { heightScale: 1.03, widthScale: 1.01, headScale: 1.0 }
      };
    }

    if (id === 'res-zara') {
      return {
        skinTone: 0xfad2b1,
        hairColor: 0x1e293b,
        hairstyle: 'wavy_shoulder',
        eyeColor: 0x8b5cf6,
        topColor: 0x7c3aed,
        trousersColor: 0xd4d4d8,
        shoeColor: 0xf8fafc,
        departmentAccent: 0xc084fc,
        accessory: 'glasses',
        proportions: { heightScale: 0.98, widthScale: 0.96, headScale: 1.0 }
      };
    }

    if (id === 'qa-chloe') {
      return {
        skinTone: 0xfde2c8,
        hairColor: 0xdfba76,
        hairstyle: 'short_parted',
        eyeColor: 0x10b981,
        topColor: 0x065f46,
        jacketColor: 0x047857,
        trousersColor: 0x334155,
        shoeColor: 0x1e293b,
        departmentAccent: 0x4ade80,
        accessory: 'lab_clipboard',
        proportions: { heightScale: 0.99, widthScale: 0.97, headScale: 1.0 }
      };
    }

    // 4. Deterministic Procedural Appearance
    const h = hashString(id);
    const skinTone = SKIN_TONES[h % SKIN_TONES.length];
    const hairColor = HAIR_COLORS[(h >> 3) % HAIR_COLORS.length];
    const hairstyles = ['short_parted', 'curly_fade', 'tech_crop', 'casual_spiky', 'wavy_shoulder', 'sleek_bun', 'buzz'];
    const hairstyle = hairstyles[(h >> 6) % hairstyles.length];
    const eyeColors = [0x1e293b, 0x0284c7, 0x059669, 0x7c3aed, 0x451a03];
    const eyeColor = eyeColors[(h >> 9) % eyeColors.length];
    const topColor = CASUAL_TOPS[(h >> 12) % CASUAL_TOPS.length];
    const hasJacket = ((h >> 15) % 3) === 0 || level === 'TEAM_LEAD' || level === 'MANAGER';
    const jacketColor = hasJacket ? (CASUAL_TOPS[(h >> 17) % CASUAL_TOPS.length]) : undefined;
    const trousersColor = TROUSER_COLORS[(h >> 19) % TROUSER_COLORS.length];
    const shoeColor = SHOE_COLORS[(h >> 21) % SHOE_COLORS.length];

    let departmentAccent = 0x38bdf8;
    for (const [deptName, color] of Object.entries(DEPARTMENT_ACCENTS)) {
      if (deptKey.includes(deptName)) {
        departmentAccent = color;
        break;
      }
    }

    const accessories = ['none', 'glasses', 'sunglasses', 'headset', 'security_badge', 'smartwatch'];
    const accessory = accessories[(h >> 23) % accessories.length];
    const heightVar = 0.96 + (((h >> 25) % 9) * 0.01);
    const widthVar = 0.96 + (((h >> 27) % 9) * 0.01);

    return {
      skinTone,
      hairColor,
      hairstyle,
      eyeColor,
      topColor,
      jacketColor,
      trousersColor,
      shoeColor,
      departmentAccent,
      accessory,
      proportions: {
        heightScale: Number(heightVar.toFixed(2)),
        widthScale: Number(widthVar.toFixed(2)),
        headScale: 1.0
      }
    };
  }

  /**
   * Geometry & Material Cache for browser runtime
   */
  class VoxelResourceCache {
    constructor() {
      this.geometryCache = new Map();
      this.materialCache = new Map();
      this.basicMaterialCache = new Map();
    }

    getBoxGeometry(w, h, d) {
      const key = `${w.toFixed(3)}_${h.toFixed(3)}_${d.toFixed(3)}`;
      let geo = this.geometryCache.get(key);
      if (!geo) {
        geo = new THREE.BoxGeometry(w, h, d);
        this.geometryCache.set(key, geo);
      }
      return geo;
    }

    getStandardMaterial(color, roughness = 0.6, metalness = 0.1, transparent = false, opacity = 1.0) {
      const key = `${color.toString(16)}_${roughness.toFixed(2)}_${metalness.toFixed(2)}_${transparent ? opacity.toFixed(2) : 'solid'}`;
      let mat = this.materialCache.get(key);
      if (!mat) {
        mat = new THREE.MeshStandardMaterial({ color, roughness, metalness, transparent, opacity });
        this.materialCache.set(key, mat);
      }
      return mat;
    }

    getBasicMaterial(color, transparent = false, opacity = 1.0) {
      const key = `basic_${color.toString(16)}_${transparent ? opacity.toFixed(2) : 'solid'}`;
      let mat = this.basicMaterialCache.get(key);
      if (!mat) {
        mat = new THREE.MeshBasicMaterial({ color, transparent, opacity });
        this.basicMaterialCache.set(key, mat);
      }
      return mat;
    }

    clear() {
      for (const geo of this.geometryCache.values()) geo.dispose();
      this.geometryCache.clear();
      for (const mat of this.materialCache.values()) mat.dispose();
      this.materialCache.clear();
      for (const mat of this.basicMaterialCache.values()) mat.dispose();
      this.basicMaterialCache.clear();
    }
  }

  const globalCache = new VoxelResourceCache();

  /**
   * Character Animation State Machine
   */
  class CharacterAnimationStateMachine {
    constructor() {
      this.currentState = 'idle';
      this.isSpeaking = false;
      this.voiceState = 'SPEAKING';
      this.walkSpeed = 8.0;
      this.typingSpeed = 14.0;
      this.locomotionPhase = 0;
    }

    setState(state) {
      this.currentState = state;
    }

    getState() {
      return this.currentState;
    }

    update(joints, deltaTime, elapsedTime, isMoving, groundSpeed = 0) {
      if (this.currentState === 'sitting_down' || this.currentState === 'standing_up') {
        this.transitionTimer = (this.transitionTimer || 0) + deltaTime;
      } else {
        this.transitionTimer = 0;
      }

      // Seated and sit/stand transition states must NEVER auto-transition to walking prematurely
      const isSeatedState = (
        this.currentState === 'sitting' ||
        this.currentState === 'typing' ||
        this.currentState === 'using_laptop' ||
        this.currentState === 'reading' ||
        this.currentState === 'thinking' ||
        this.currentState === 'sitting_down' ||
        this.currentState === 'meeting' ||
        this.currentState === 'coffee_break' ||
        (this.currentState === 'standing_up' && (this.transitionTimer || 0) < 0.6)
      );
      
      let effectiveState = this.currentState;
      if (this.currentState === 'standing_up' && (this.transitionTimer || 0) >= 0.6) {
        effectiveState = isMoving ? 'walking' : 'idle';
        this.currentState = effectiveState;
      } else if (isMoving && !isSeatedState) {
        effectiveState = (this.currentState === 'running') ? 'running' : 'walking';
      } else if (!isMoving && (this.currentState === 'walking' || this.currentState === 'running')) {
        // Invariant: When stationary, characters must stop walking/running and settle into idle
        effectiveState = 'idle';
      }

      // Dynamic phase accumulation: walking/running frequency directly corresponds to actual ground speed
      if (isMoving && (effectiveState === 'walking' || effectiveState === 'running')) {
        const baseSpeed = effectiveState === 'running' ? 12.0 : this.walkSpeed;
        const speedScale = groundSpeed > 0.05 ? Math.min(2.5, Math.max(0.35, groundSpeed / 2.2)) : 1.0;
        this.locomotionPhase = (this.locomotionPhase || 0) + deltaTime * baseSpeed * speedScale;
      }

      switch (effectiveState) {
        case 'running':
          this.applyRunning(joints, this.locomotionPhase, groundSpeed);
          break;
        case 'walking':
          this.applyWalking(joints, this.locomotionPhase, groundSpeed);
          break;
        case 'sitting':
          this.applySitting(joints, elapsedTime);
          break;
        case 'sitting_down':
          this.applySittingDown(joints, this.transitionTimer);
          break;
        case 'standing_up':
          this.applyStandingUp(joints, this.transitionTimer);
          break;
        case 'typing':
          this.applyTyping(joints, elapsedTime);
          break;
        case 'using_laptop':
          this.applyUsingLaptop(joints, elapsedTime);
          break;
        case 'reading':
          this.applyReading(joints, elapsedTime);
          break;
        case 'thinking':
          this.applyThinking(joints, elapsedTime);
          break;
        case 'talking':
          this.applyTalking(joints, elapsedTime);
          break;
        case 'collaborating':
          this.applyCollaborating(joints, elapsedTime);
          break;
        case 'meeting':
          this.applyMeeting(joints, elapsedTime);
          break;
        case 'coffee_break':
          this.applyCoffeeBreak(joints, elapsedTime);
          break;
        case 'waiting':
          this.applyWaiting(joints, elapsedTime);
          break;
        case 'interacting':
          this.applyInteracting(joints, elapsedTime);
          break;
        case 'idle':
        default:
          this.applyIdle(joints, elapsedTime);
          break;
      }

      if (this.isSpeaking && effectiveState !== 'walking' && effectiveState !== 'running') {
        this.applySpeakingOverlay(joints, elapsedTime);
      }
    }

    applyIdle(joints, t) {
      const breath = Math.sin(t * 2.2) * 0.02;
      joints.pelvis.position.y = 0.85 + breath;
      joints.pelvis.rotation.set(0, 0, 0);
      joints.torso.rotation.set(breath * 0.5, 0, 0);
      joints.headPivot.rotation.set(Math.sin(t * 1.2) * 0.03, Math.sin(t * 0.7) * 0.04, 0);

      joints.leftShoulderPivot.rotation.set(Math.sin(t * 2.2) * 0.05, 0, 0.05);
      joints.leftElbowPivot.rotation.set(0.1, 0, 0);
      joints.rightShoulderPivot.rotation.set(-Math.sin(t * 2.2) * 0.05, 0, -0.05);
      joints.rightElbowPivot.rotation.set(0.1, 0, 0);

      joints.leftHipPivot.rotation.set(0, 0, 0);
      joints.leftKneePivot.rotation.set(0, 0, 0);
      joints.rightHipPivot.rotation.set(0, 0, 0);
      joints.rightKneePivot.rotation.set(0, 0, 0);
    }

    applyWalking(joints, phase, groundSpeed = 0) {
      const legSwing = Math.sin(phase) * 0.65;
      const armSwing = Math.sin(phase) * 0.65;
      const bob = Math.abs(Math.sin(phase)) * 0.12;

      joints.pelvis.position.y = 0.85 + bob;
      joints.pelvis.rotation.y = Math.sin(phase) * 0.06;
      joints.torso.rotation.set(0.08, 0, 0);
      joints.headPivot.rotation.set(-0.04, 0, 0);

      joints.leftShoulderPivot.rotation.set(armSwing, 0, 0.05);
      joints.leftElbowPivot.rotation.set(Math.max(0.1, -armSwing * 0.4), 0, 0);
      joints.rightShoulderPivot.rotation.set(-armSwing, 0, -0.05);
      joints.rightElbowPivot.rotation.set(Math.max(0.1, armSwing * 0.4), 0, 0);

      joints.leftHipPivot.rotation.set(-legSwing, 0, 0);
      joints.leftKneePivot.rotation.set(legSwing < 0 ? -legSwing * 0.85 : 0.05, 0, 0);
      joints.rightHipPivot.rotation.set(legSwing, 0, 0);
      joints.rightKneePivot.rotation.set(legSwing > 0 ? legSwing * 0.85 : 0.05, 0, 0);
    }

    applyRunning(joints, phase, groundSpeed = 0) {
      const legSwing = Math.sin(phase) * 1.1;
      const armSwing = Math.sin(phase) * 1.0;
      const bob = Math.abs(Math.sin(phase)) * 0.18;

      joints.pelvis.position.y = 0.85 + bob;
      joints.pelvis.rotation.y = Math.sin(phase) * 0.12;
      joints.torso.rotation.set(0.22, 0, 0);
      joints.headPivot.rotation.set(-0.12, 0, 0);

      joints.leftShoulderPivot.rotation.set(armSwing * 1.1, 0, 0.08);
      joints.leftElbowPivot.rotation.set(1.4, 0, 0);
      joints.rightShoulderPivot.rotation.set(-armSwing * 1.1, 0, -0.08);
      joints.rightElbowPivot.rotation.set(1.4, 0, 0);

      joints.leftHipPivot.rotation.set(-legSwing, 0, 0);
      joints.leftKneePivot.rotation.set(legSwing < 0 ? -legSwing * 1.25 : 0.1, 0, 0);
      joints.rightHipPivot.rotation.set(legSwing, 0, 0);
      joints.rightKneePivot.rotation.set(legSwing > 0 ? legSwing * 1.25 : 0.1, 0, 0);
    }

    applySitting(joints, t) {
      const breath = Math.sin(t * 2.0) * 0.015;
      joints.pelvis.position.y = 0.52 + breath;
      joints.pelvis.rotation.set(0, 0, 0);
      joints.torso.rotation.set(-0.05, 0, 0);
      joints.headPivot.rotation.set(0.05, Math.sin(t * 0.8) * 0.05, 0);

      joints.leftShoulderPivot.rotation.set(-0.55, 0, 0.1);
      joints.leftElbowPivot.rotation.set(0.95, 0, 0);
      joints.rightShoulderPivot.rotation.set(-0.55, 0, -0.1);
      joints.rightElbowPivot.rotation.set(0.95, 0, 0);

      joints.leftHipPivot.rotation.set(-1.57, 0, 0.04);
      joints.leftKneePivot.rotation.set(1.57, 0, 0);
      joints.rightHipPivot.rotation.set(-1.57, 0, -0.04);
      joints.rightKneePivot.rotation.set(1.57, 0, 0);
    }

    applySittingDown(joints, stateTime) {
      const progress = Math.min(1.0, Math.max(0.0, stateTime / 0.6));
      const smooth = progress * progress * (3 - 2 * progress);
      joints.pelvis.position.y = 0.85 - (0.85 - 0.52) * smooth;
      joints.pelvis.rotation.set(0, 0, 0);
      joints.torso.rotation.set(0.18 * Math.sin(smooth * Math.PI), 0, 0);
      joints.headPivot.rotation.set(0.05, 0, 0);

      joints.leftShoulderPivot.rotation.set(-0.55 * smooth, 0, 0.1);
      joints.leftElbowPivot.rotation.set(0.95 * smooth, 0, 0);
      joints.rightShoulderPivot.rotation.set(-0.55 * smooth, 0, -0.1);
      joints.rightElbowPivot.rotation.set(0.95 * smooth, 0, 0);

      joints.leftHipPivot.rotation.set(-1.57 * smooth, 0, 0.04 * smooth);
      joints.leftKneePivot.rotation.set(1.57 * smooth, 0, 0);
      joints.rightHipPivot.rotation.set(-1.57 * smooth, 0, -0.04 * smooth);
      joints.rightKneePivot.rotation.set(1.57 * smooth, 0, 0);
    }

    applyStandingUp(joints, stateTime) {
      const progress = Math.min(1.0, Math.max(0.0, stateTime / 0.6));
      const smooth = progress * progress * (3 - 2 * progress);
      const inv = 1.0 - smooth;
      joints.pelvis.position.y = 0.52 + (0.85 - 0.52) * smooth;
      joints.pelvis.rotation.set(0, 0, 0);
      joints.torso.rotation.set(0.20 * Math.sin(inv * Math.PI), 0, 0);
      joints.headPivot.rotation.set(0.02, 0, 0);

      joints.leftShoulderPivot.rotation.set(-0.55 * inv, 0, 0.05);
      joints.leftElbowPivot.rotation.set(0.95 * inv, 0, 0);
      joints.rightShoulderPivot.rotation.set(-0.55 * inv, 0, -0.05);
      joints.rightElbowPivot.rotation.set(0.95 * inv, 0, 0);

      joints.leftHipPivot.rotation.set(-1.57 * inv, 0, 0.04 * inv);
      joints.leftKneePivot.rotation.set(1.57 * inv, 0, 0);
      joints.rightHipPivot.rotation.set(-1.57 * inv, 0, -0.04 * inv);
      joints.rightKneePivot.rotation.set(1.57 * inv, 0, 0);
    }

    applyTyping(joints, t) {
      joints.pelvis.position.y = 0.52;
      joints.pelvis.rotation.set(0, 0, 0);
      joints.torso.rotation.set(0.1, 0, 0);
      joints.headPivot.rotation.set(0.22, Math.sin(t * 1.5) * 0.04, 0);

      const typeL = Math.sin(t * this.typingSpeed) * 0.06;
      const typeR = Math.cos(t * this.typingSpeed) * 0.06;

      joints.leftShoulderPivot.rotation.set(-0.82 + typeL, 0.1, 0.12);
      joints.leftElbowPivot.rotation.set(1.1 + typeL, 0, 0);
      joints.rightShoulderPivot.rotation.set(-0.82 + typeR, -0.1, -0.12);
      joints.rightElbowPivot.rotation.set(1.1 + typeR, 0, 0);

      joints.leftHipPivot.rotation.set(-1.57, 0, 0.03);
      joints.leftKneePivot.rotation.set(1.57, 0, 0);
      joints.rightHipPivot.rotation.set(-1.57, 0, -0.03);
      joints.rightKneePivot.rotation.set(1.57, 0, 0);
    }

    applyUsingLaptop(joints, t) {
      joints.pelvis.position.y = 0.52;
      joints.pelvis.rotation.set(0, 0, 0);
      joints.torso.rotation.set(0.14, 0, 0);
      joints.headPivot.rotation.set(0.26, Math.sin(t * 1.8) * 0.03, 0);

      const tapL = Math.sin(t * (this.typingSpeed * 0.9)) * 0.05;
      const tapR = Math.cos(t * (this.typingSpeed * 0.9)) * 0.05;

      joints.leftShoulderPivot.rotation.set(-0.72 + tapL, 0.22, 0.08);
      joints.leftElbowPivot.rotation.set(1.25 + tapL, 0, 0);
      joints.rightShoulderPivot.rotation.set(-0.72 + tapR, -0.22, -0.08);
      joints.rightElbowPivot.rotation.set(1.25 + tapR, 0, 0);

      joints.leftHipPivot.rotation.set(-1.57, 0, 0.03);
      joints.leftKneePivot.rotation.set(1.57, 0, 0);
      joints.rightHipPivot.rotation.set(-1.57, 0, -0.03);
      joints.rightKneePivot.rotation.set(1.57, 0, 0);
    }

    applyReading(joints, t) {
      joints.pelvis.position.y = 0.52;
      joints.pelvis.rotation.set(0, 0, 0);
      joints.torso.rotation.set(-0.04, 0, 0);
      const scan = Math.sin(t * 0.8) * 0.12;
      joints.headPivot.rotation.set(0.24, scan, 0);

      joints.leftShoulderPivot.rotation.set(-0.45, 0.1, 0.1);
      joints.leftElbowPivot.rotation.set(0.85, 0, 0);
      joints.rightShoulderPivot.rotation.set(-0.48, -0.08, -0.1);
      joints.rightElbowPivot.rotation.set(0.9, 0, 0);

      joints.leftHipPivot.rotation.set(-1.57, 0, 0.03);
      joints.leftKneePivot.rotation.set(1.57, 0, 0);
      joints.rightHipPivot.rotation.set(-1.57, 0, -0.03);
      joints.rightKneePivot.rotation.set(1.57, 0, 0);
    }

    applyThinking(joints, t) {
      joints.pelvis.position.y = 0.52;
      joints.pelvis.rotation.set(0, 0, 0);
      joints.torso.rotation.set(-0.06, Math.sin(t * 0.5) * 0.04, 0);
      joints.headPivot.rotation.set(-0.14, 0.16 + Math.sin(t * 0.7) * 0.05, 0.08);

      joints.rightShoulderPivot.rotation.set(-1.15, -0.25, -0.2);
      joints.rightElbowPivot.rotation.set(1.65, 0, 0);
      joints.leftShoulderPivot.rotation.set(-0.4, 0.3, 0.15);
      joints.leftElbowPivot.rotation.set(1.1, 0, 0);

      joints.leftHipPivot.rotation.set(-1.57, 0, 0.03);
      joints.leftKneePivot.rotation.set(1.57, 0, 0);
      joints.rightHipPivot.rotation.set(-1.57, 0, -0.03);
      joints.rightKneePivot.rotation.set(1.57, 0, 0);
    }

    applyCoffeeBreak(joints, t) {
      joints.pelvis.position.y = 0.52;
      joints.pelvis.rotation.set(0, 0, 0);
      joints.torso.rotation.set(-0.08, 0, 0);
      joints.headPivot.rotation.set(0.02, Math.sin(t * 0.6) * 0.12, 0);

      const sipCycle = Math.sin(t * 1.2);
      if (sipCycle > 0.4) {
        const sipT = (sipCycle - 0.4) / 0.6;
        joints.rightShoulderPivot.rotation.set(-0.8 - sipT * 0.4, 0.1, -0.15);
        joints.rightElbowPivot.rotation.set(1.2 + sipT * 0.4, 0, 0);
      } else {
        joints.rightShoulderPivot.rotation.set(-0.5, 0, -0.12);
        joints.rightElbowPivot.rotation.set(0.9, 0, 0);
      }

      joints.leftShoulderPivot.rotation.set(-0.35, 0, 0.15);
      joints.leftElbowPivot.rotation.set(0.7, 0, 0);

      joints.leftHipPivot.rotation.set(-1.57, 0, 0.04);
      joints.leftKneePivot.rotation.set(1.57, 0, 0);
      joints.rightHipPivot.rotation.set(-1.57, 0, -0.04);
      joints.rightKneePivot.rotation.set(1.57, 0, 0);
    }

    applyTalking(joints, t) {
      const nod = Math.sin(t * 5.0) * 0.08;
      const sway = Math.sin(t * 2.5) * 0.06;
      joints.pelvis.position.y = 0.85;
      joints.torso.rotation.set(0.04, sway * 0.4, 0);
      joints.headPivot.rotation.set(nod, sway, 0);

      const gesture = Math.sin(t * 3.5) * 0.2;
      joints.rightShoulderPivot.rotation.set(-0.65 + gesture, 0.15, -0.2);
      joints.rightElbowPivot.rotation.set(0.95 + gesture * 0.5, 0, 0);
      joints.leftShoulderPivot.rotation.set(-0.25, 0, 0.1);
      joints.leftElbowPivot.rotation.set(0.35, 0, 0);

      joints.leftHipPivot.rotation.set(0, 0, 0);
      joints.leftKneePivot.rotation.set(0, 0, 0);
      joints.rightHipPivot.rotation.set(0, 0, 0);
      joints.rightKneePivot.rotation.set(0, 0, 0);
    }

    applyCollaborating(joints, t) {
      const nod = Math.sin(t * 4.0) * 0.06;
      joints.pelvis.position.y = 0.85;
      joints.torso.rotation.set(0.12, 0, 0);
      joints.headPivot.rotation.set(-0.06 + nod, Math.sin(t * 2.0) * 0.08, 0);

      joints.rightShoulderPivot.rotation.set(-1.05 + Math.sin(t * 3.0) * 0.12, 0.2, -0.15);
      joints.rightElbowPivot.rotation.set(0.5, 0, 0);
      joints.leftShoulderPivot.rotation.set(-0.4, 0, 0.15);
      joints.leftElbowPivot.rotation.set(0.8, 0, 0);

      joints.leftHipPivot.rotation.set(0.05, 0, 0);
      joints.leftKneePivot.rotation.set(0, 0, 0);
      joints.rightHipPivot.rotation.set(-0.05, 0, 0);
      joints.rightKneePivot.rotation.set(0, 0, 0);
    }

    applyMeeting(joints, t) {
      joints.pelvis.position.y = 0.52;
      joints.pelvis.rotation.set(0, 0, 0);
      joints.torso.rotation.set(0.02, 0, 0);
      joints.headPivot.rotation.set(Math.sin(t * 1.5) * 0.04, Math.sin(t * 0.8) * 0.12, 0);

      joints.leftShoulderPivot.rotation.set(-0.7, 0.1, 0.12);
      joints.leftElbowPivot.rotation.set(1.2, 0, 0);
      joints.rightShoulderPivot.rotation.set(-0.7, -0.1, -0.12);
      joints.rightElbowPivot.rotation.set(1.2, 0, 0);

      joints.leftHipPivot.rotation.set(-1.57, 0, 0.03);
      joints.leftKneePivot.rotation.set(1.57, 0, 0);
      joints.rightHipPivot.rotation.set(-1.57, 0, -0.03);
      joints.rightKneePivot.rotation.set(1.57, 0, 0);
    }

    applyWaiting(joints, t) {
      const sway = Math.sin(t * 1.2) * 0.03;
      joints.pelvis.position.y = 0.85;
      joints.pelvis.rotation.z = sway;
      joints.torso.rotation.set(-0.02, 0, -sway * 0.5);
      joints.headPivot.rotation.set(0.04, sway * 2.0, 0.05);

      joints.leftShoulderPivot.rotation.set(-0.75, 0.35, 0.4);
      joints.leftElbowPivot.rotation.set(1.5, 0, 0);
      joints.rightShoulderPivot.rotation.set(-0.75, -0.35, -0.4);
      joints.rightElbowPivot.rotation.set(1.5, 0, 0);

      joints.leftHipPivot.rotation.set(0, 0, sway * 0.5);
      joints.leftKneePivot.rotation.set(0, 0, 0);
      joints.rightHipPivot.rotation.set(0, 0, -sway * 0.5);
      joints.rightKneePivot.rotation.set(0, 0, 0);
    }

    applyInteracting(joints, t) {
      joints.pelvis.position.y = 0.85;
      joints.torso.rotation.set(0.05, 0, 0);
      joints.headPivot.rotation.set(0, Math.sin(t * 2.0) * 0.05, 0);

      joints.rightShoulderPivot.rotation.set(-1.3 + Math.sin(t * 4.0) * 0.1, 0, -0.1);
      joints.rightElbowPivot.rotation.set(0.3, 0, 0);
      joints.leftShoulderPivot.rotation.set(0.1, 0, 0.05);
      joints.leftElbowPivot.rotation.set(0.1, 0, 0);

      joints.leftHipPivot.rotation.set(0, 0, 0);
      joints.leftKneePivot.rotation.set(0, 0, 0);
      joints.rightHipPivot.rotation.set(0, 0, 0);
      joints.rightKneePivot.rotation.set(0, 0, 0);
    }

    applySpeakingOverlay(joints, t) {
      if (this.voiceState === 'SPEAKING') {
        joints.headPivot.rotation.x += Math.sin(t * 6.5) * 0.1;
        joints.headPivot.rotation.y += Math.sin(t * 3.2) * 0.08;
      } else if (this.voiceState === 'LISTENING') {
        joints.headPivot.rotation.x = 0.05;
        joints.headPivot.rotation.z = 0.08;
      } else if (this.voiceState === 'THINKING') {
        joints.headPivot.rotation.x = -0.12;
        joints.headPivot.rotation.y = Math.sin(t * 2.0) * 0.1;
      }
    }
  }

  /**
   * VoxelCharacter Class
   */
  class VoxelCharacter {
    constructor(id, name, appearance, cache = globalCache) {
      this.id = id;
      this.name = name;
      this.appearance = appearance;
      this.cache = cache;
      this.animStateMachine = new CharacterAnimationStateMachine();
      this.currentState = 'idle';
      this.targetPosition = new THREE.Vector3();
      this.targetRotationY = 0;
      this.walkSpeedMps = WALK_SPEED_MPS;
      this.heightProvider = null; // (x, z) => walkable surface height; set by CharacterManager
      this._isMovingLocomotion = false;
      this.lastStep = null;
      this.isSelected = false;
      this.isSitting = false;
      this.collisionRadius = 0.35; // Authoritative CPS collision capsule radius (0.7m diameter)
      this.collisionHeight = 1.80; // Standard character physical height
      this.groundContactPoint = new THREE.Vector3(0, 0, 0); // Reference point at soles of feet

      this.group = new THREE.Group();
      this.group.name = `voxel_char_${id}`;

      this.joints = this.buildVoxelBody();
      this.group.add(this.joints.pelvis);

      // Status Halo
      this.haloMaterial = new THREE.MeshStandardMaterial({
        color: 0x4ade80,
        emissive: 0x4ade80,
        emissiveIntensity: 0.8
      });
      const haloGeo = new THREE.TorusGeometry(0.38, 0.04, 8, 20);
      this.haloMesh = new THREE.Mesh(haloGeo, this.haloMaterial);
      this.haloMesh.rotation.x = Math.PI / 2;
      this.haloMesh.position.y = 2.3;
      this.group.add(this.haloMesh);

      // Selection Ring
      const ringGeo = new THREE.RingGeometry(0.55, 0.65, 32);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.0
      });
      this.selectionRing = new THREE.Mesh(ringGeo, ringMat);
      this.selectionRing.rotation.x = -Math.PI / 2;
      this.selectionRing.position.y = 0.02;
      this.group.add(this.selectionRing);

      this.group.userData = {
        agentId: this.id,
        characterId: this.id,
        character: this
      };

      const p = this.appearance.proportions;
      this.group.scale.set(p.widthScale, p.heightScale, p.widthScale);
    }

    buildVoxelBody() {
      const { skinTone, hairColor, topColor, jacketColor, trousersColor, shoeColor, departmentAccent } = this.appearance;

      const skinMat = this.cache.getStandardMaterial(skinTone, 0.65, 0.05);
      const hairMat = this.cache.getStandardMaterial(hairColor, 0.7, 0.05);
      const topMat = this.cache.getStandardMaterial(topColor, 0.6, 0.1);
      const jacketMat = jacketColor ? this.cache.getStandardMaterial(jacketColor, 0.55, 0.15) : topMat;
      const trouserMat = this.cache.getStandardMaterial(trousersColor, 0.7, 0.1);
      const shoeMat = this.cache.getStandardMaterial(shoeColor, 0.5, 0.2);
      const accentMat = this.cache.getStandardMaterial(departmentAccent, 0.4, 0.3);

      // 1. Pelvis
      const pelvis = new THREE.Group();
      pelvis.position.y = 0.85;

      const waistGeo = this.cache.getBoxGeometry(0.48, 0.14, 0.28);
      const waistMesh = new THREE.Mesh(waistGeo, trouserMat);
      waistMesh.position.y = 0.07;
      waistMesh.castShadow = true;
      pelvis.add(waistMesh);

      // 2. Torso
      const torso = new THREE.Group();
      torso.position.y = 0.14;

      const chestGeo = this.cache.getBoxGeometry(0.52, 0.55, 0.3);
      const chestMesh = new THREE.Mesh(chestGeo, jacketColor ? jacketMat : topMat);
      chestMesh.position.y = 0.275;
      chestMesh.castShadow = true;
      torso.add(chestMesh);

      const collarGeo = this.cache.getBoxGeometry(0.24, 0.2, 0.02);
      const collarMesh = new THREE.Mesh(collarGeo, topMat);
      collarMesh.position.set(0, 0.44, 0.155);
      torso.add(collarMesh);

      const badgeGeo = this.cache.getBoxGeometry(0.08, 0.1, 0.02);
      const badgeMesh = new THREE.Mesh(badgeGeo, accentMat);
      badgeMesh.position.set(-0.16, 0.42, 0.155);
      torso.add(badgeMesh);

      pelvis.add(torso);

      // 3. Neck & Head
      const neck = new THREE.Group();
      neck.position.y = 0.55;
      const neckGeo = this.cache.getBoxGeometry(0.18, 0.1, 0.18);
      const neckMesh = new THREE.Mesh(neckGeo, skinMat);
      neckMesh.position.y = 0.05;
      neck.add(neckMesh);
      torso.add(neck);

      const headPivot = new THREE.Group();
      headPivot.position.y = 0.1;
      neck.add(headPivot);

      const headGeo = this.cache.getBoxGeometry(0.48, 0.48, 0.48);
      const headMesh = new THREE.Mesh(headGeo, skinMat);
      headMesh.position.y = 0.24;
      headMesh.castShadow = true;
      headPivot.add(headMesh);

      this.buildFaceFeatures(headPivot, hairMat);
      this.buildHairstyle(headPivot, hairMat);
      this.buildAccessory(headPivot, torso);

      // 4. Arms
      const leftShoulderPivot = new THREE.Group();
      leftShoulderPivot.position.set(-0.35, 0.48, 0);

      const armUpperGeo = this.cache.getBoxGeometry(0.18, 0.35, 0.2);
      const leftUpperArm = new THREE.Mesh(armUpperGeo, jacketMat);
      leftUpperArm.position.y = -0.175;
      leftUpperArm.castShadow = true;
      leftShoulderPivot.add(leftUpperArm);

      const leftElbowPivot = new THREE.Group();
      leftElbowPivot.position.y = -0.35;
      leftShoulderPivot.add(leftElbowPivot);

      const armLowerGeo = this.cache.getBoxGeometry(0.16, 0.32, 0.18);
      const leftLowerArm = new THREE.Mesh(armLowerGeo, jacketColor ? jacketMat : skinMat);
      leftLowerArm.position.y = -0.16;
      leftLowerArm.castShadow = true;
      leftElbowPivot.add(leftLowerArm);

      const handGeo = this.cache.getBoxGeometry(0.14, 0.14, 0.14);
      const leftHand = new THREE.Mesh(handGeo, skinMat);
      leftHand.position.y = -0.34;
      leftHand.castShadow = true;
      leftElbowPivot.add(leftHand);

      torso.add(leftShoulderPivot);

      const rightShoulderPivot = new THREE.Group();
      rightShoulderPivot.position.set(0.35, 0.48, 0);

      const rightUpperArm = new THREE.Mesh(armUpperGeo, jacketMat);
      rightUpperArm.position.y = -0.175;
      rightUpperArm.castShadow = true;
      rightShoulderPivot.add(rightUpperArm);

      const rightElbowPivot = new THREE.Group();
      rightElbowPivot.position.y = -0.35;
      rightShoulderPivot.add(rightElbowPivot);

      const rightLowerArm = new THREE.Mesh(armLowerGeo, jacketColor ? jacketMat : skinMat);
      rightLowerArm.position.y = -0.16;
      rightLowerArm.castShadow = true;
      rightElbowPivot.add(rightLowerArm);

      const rightHand = new THREE.Mesh(handGeo, skinMat);
      rightHand.position.y = -0.34;
      rightHand.castShadow = true;
      rightElbowPivot.add(rightHand);

      const handItemSlot = new THREE.Group();
      handItemSlot.position.set(0, -0.07, 0.12);
      rightHand.add(handItemSlot);
      this.buildHandDrink(handItemSlot);

      torso.add(rightShoulderPivot);

      // 5. Legs
      const leftHipPivot = new THREE.Group();
      leftHipPivot.position.set(-0.14, 0, 0);

      const legUpperGeo = this.cache.getBoxGeometry(0.19, 0.42, 0.22);
      const leftUpperLeg = new THREE.Mesh(legUpperGeo, trouserMat);
      leftUpperLeg.position.y = -0.21;
      leftUpperLeg.castShadow = true;
      leftHipPivot.add(leftUpperLeg);

      const leftKneePivot = new THREE.Group();
      leftKneePivot.position.y = -0.42;
      leftHipPivot.add(leftKneePivot);

      const legLowerGeo = this.cache.getBoxGeometry(0.18, 0.34, 0.2);
      const leftLowerLeg = new THREE.Mesh(legLowerGeo, trouserMat);
      leftLowerLeg.position.y = -0.17;
      leftLowerLeg.castShadow = true;
      leftKneePivot.add(leftLowerLeg);

      const shoeGeo = this.cache.getBoxGeometry(0.19, 0.12, 0.28);
      const leftFoot = new THREE.Mesh(shoeGeo, shoeMat);
      leftFoot.position.set(0, -0.37, 0.04);
      leftFoot.castShadow = true;
      leftKneePivot.add(leftFoot);

      pelvis.add(leftHipPivot);

      const rightHipPivot = new THREE.Group();
      rightHipPivot.position.set(0.14, 0, 0);

      const rightUpperLeg = new THREE.Mesh(legUpperGeo, trouserMat);
      rightUpperLeg.position.y = -0.21;
      rightUpperLeg.castShadow = true;
      rightHipPivot.add(rightUpperLeg);

      const rightKneePivot = new THREE.Group();
      rightKneePivot.position.y = -0.42;
      rightHipPivot.add(rightKneePivot);

      const rightLowerLeg = new THREE.Mesh(legLowerGeo, trouserMat);
      rightLowerLeg.position.y = -0.17;
      rightLowerLeg.castShadow = true;
      rightKneePivot.add(rightLowerLeg);

      const rightFoot = new THREE.Mesh(shoeGeo, shoeMat);
      rightFoot.position.set(0, -0.37, 0.04);
      rightFoot.castShadow = true;
      rightKneePivot.add(rightFoot);

      pelvis.add(rightHipPivot);

      return {
        pelvis,
        torso,
        neck,
        headPivot,
        headMesh,
        leftShoulderPivot,
        leftUpperArm,
        leftElbowPivot,
        leftLowerArm,
        leftHand,
        rightShoulderPivot,
        rightUpperArm,
        rightElbowPivot,
        rightLowerArm,
        rightHand,
        leftHipPivot,
        leftUpperLeg,
        leftKneePivot,
        leftLowerLeg,
        leftFoot,
        rightHipPivot,
        rightUpperLeg,
        rightKneePivot,
        rightLowerLeg,
        rightFoot,
        handItemSlot
      };
    }

    buildFaceFeatures(headPivot, hairMat) {
      const eyeWhiteMat = this.cache.getBasicMaterial(0xffffff);
      const pupilMat = this.cache.getBasicMaterial(this.appearance.eyeColor);
      const mouthMat = this.cache.getBasicMaterial(0x881337);

      const eyeGeo = this.cache.getBoxGeometry(0.08, 0.08, 0.02);
      const pupilGeo = this.cache.getBoxGeometry(0.04, 0.06, 0.022);

      const leftEyeWhite = new THREE.Mesh(eyeGeo, eyeWhiteMat);
      leftEyeWhite.position.set(-0.11, 0.24, 0.242);
      headPivot.add(leftEyeWhite);

      const leftPupil = new THREE.Mesh(pupilGeo, pupilMat);
      leftPupil.position.set(-0.10, 0.24, 0.244);
      headPivot.add(leftPupil);

      const rightEyeWhite = new THREE.Mesh(eyeGeo, eyeWhiteMat);
      rightEyeWhite.position.set(0.11, 0.24, 0.242);
      headPivot.add(rightEyeWhite);

      const rightPupil = new THREE.Mesh(pupilGeo, pupilMat);
      rightPupil.position.set(0.10, 0.24, 0.244);
      headPivot.add(rightPupil);

      const browGeo = this.cache.getBoxGeometry(0.1, 0.03, 0.02);
      const leftBrow = new THREE.Mesh(browGeo, hairMat);
      leftBrow.position.set(-0.11, 0.31, 0.243);
      headPivot.add(leftBrow);

      const rightBrow = new THREE.Mesh(browGeo, hairMat);
      rightBrow.position.set(0.11, 0.31, 0.243);
      headPivot.add(rightBrow);

      const mouthGeo = this.cache.getBoxGeometry(0.1, 0.03, 0.02);
      const mouthMesh = new THREE.Mesh(mouthGeo, mouthMat);
      mouthMesh.position.set(0, 0.12, 0.242);
      headPivot.add(mouthMesh);
    }

    buildHairstyle(headPivot, hairMat) {
      const style = this.appearance.hairstyle;

      const capGeo = this.cache.getBoxGeometry(0.52, 0.16, 0.52);
      const cap = new THREE.Mesh(capGeo, hairMat);
      cap.position.set(0, 0.42, 0);
      headPivot.add(cap);

      const backGeo = this.cache.getBoxGeometry(0.5, 0.36, 0.06);
      const back = new THREE.Mesh(backGeo, hairMat);
      back.position.set(0, 0.24, -0.23);
      headPivot.add(back);

      if (style === 'executive_bob') {
        const sideGeo = this.cache.getBoxGeometry(0.06, 0.35, 0.48);
        const leftBob = new THREE.Mesh(sideGeo, hairMat);
        leftBob.position.set(-0.25, 0.22, 0);
        headPivot.add(leftBob);

        const rightBob = new THREE.Mesh(sideGeo, hairMat);
        rightBob.position.set(0.25, 0.22, 0);
        headPivot.add(rightBob);

        const fringeGeo = this.cache.getBoxGeometry(0.38, 0.08, 0.06);
        const fringe = new THREE.Mesh(fringeGeo, hairMat);
        fringe.position.set(-0.04, 0.38, 0.23);
        headPivot.add(fringe);
      } else if (style === 'panama_hat') {
        const strawMat = this.cache.getStandardMaterial(0xfef08a, 0.8, 0.0);
        const bandMat = this.cache.getStandardMaterial(0x1e293b, 0.5, 0.2);

        const brimGeo = this.cache.getBoxGeometry(0.74, 0.05, 0.74);
        const brim = new THREE.Mesh(brimGeo, strawMat);
        brim.position.set(0, 0.42, 0);
        headPivot.add(brim);

        const crownGeo = this.cache.getBoxGeometry(0.46, 0.22, 0.46);
        const crown = new THREE.Mesh(crownGeo, strawMat);
        crown.position.set(0, 0.54, 0);
        headPivot.add(crown);

        const ribbonGeo = this.cache.getBoxGeometry(0.48, 0.05, 0.48);
        const ribbon = new THREE.Mesh(ribbonGeo, bandMat);
        ribbon.position.set(0, 0.46, 0);
        headPivot.add(ribbon);
      } else if (style === 'curly_fade') {
        for (let ox of [-0.15, 0, 0.15]) {
          for (let oz of [-0.15, 0, 0.15]) {
            const curlGeo = this.cache.getBoxGeometry(0.12, 0.08, 0.12);
            const curl = new THREE.Mesh(curlGeo, hairMat);
            curl.position.set(ox, 0.52, oz);
            headPivot.add(curl);
          }
        }
      } else if (style === 'sleek_bun') {
        const bunGeo = this.cache.getBoxGeometry(0.2, 0.2, 0.18);
        const bun = new THREE.Mesh(bunGeo, hairMat);
        bun.position.set(0, 0.44, -0.28);
        headPivot.add(bun);
      } else if (style === 'wavy_shoulder') {
        const lockGeo = this.cache.getBoxGeometry(0.06, 0.48, 0.42);
        const leftLock = new THREE.Mesh(lockGeo, hairMat);
        leftLock.position.set(-0.25, 0.14, 0);
        headPivot.add(leftLock);

        const rightLock = new THREE.Mesh(lockGeo, hairMat);
        rightLock.position.set(0.25, 0.14, 0);
        headPivot.add(rightLock);
      } else if (style === 'casual_spiky') {
        const spikeGeo = this.cache.getBoxGeometry(0.14, 0.1, 0.14);
        const spike = new THREE.Mesh(spikeGeo, hairMat);
        spike.position.set(0, 0.52, 0.12);
        headPivot.add(spike);
      }
    }

    buildAccessory(headPivot, torso) {
      const acc = this.appearance.accessory;
      if (acc === 'none') return;

      if (acc === 'glasses' || acc === 'sunglasses') {
        const isSun = acc === 'sunglasses';
        const frameMat = this.cache.getStandardMaterial(isSun ? 0x0f172a : 0x334155, 0.3, 0.5);
        const lensMat = this.cache.getStandardMaterial(
          isSun ? 0x090d16 : 0x38bdf8,
          0.1,
          0.8,
          true,
          isSun ? 0.95 : 0.45
        );

        const frameGeo = this.cache.getBoxGeometry(0.44, 0.12, 0.03);
        const frame = new THREE.Mesh(frameGeo, frameMat);
        frame.position.set(0, 0.24, 0.255);
        headPivot.add(frame);

        const lensGeo = this.cache.getBoxGeometry(0.14, 0.08, 0.032);
        const leftLens = new THREE.Mesh(lensGeo, lensMat);
        leftLens.position.set(-0.11, 0.24, 0.256);
        headPivot.add(leftLens);

        const rightLens = new THREE.Mesh(lensGeo, lensMat);
        rightLens.position.set(0.11, 0.24, 0.256);
        headPivot.add(rightLens);
      } else if (acc === 'headset') {
        const headsetMat = this.cache.getStandardMaterial(0x1e293b, 0.4, 0.6);
        const earMat = this.cache.getStandardMaterial(0x38bdf8, 0.4, 0.4);

        const bandGeo = this.cache.getBoxGeometry(0.54, 0.04, 0.1);
        const band = new THREE.Mesh(bandGeo, headsetMat);
        band.position.set(0, 0.49, 0);
        headPivot.add(band);

        const cupGeo = this.cache.getBoxGeometry(0.06, 0.14, 0.14);
        const leftCup = new THREE.Mesh(cupGeo, earMat);
        leftCup.position.set(-0.26, 0.24, 0);
        headPivot.add(leftCup);

        const rightCup = new THREE.Mesh(cupGeo, earMat);
        rightCup.position.set(0.26, 0.24, 0);
        headPivot.add(rightCup);
      } else if (acc === 'manager_tablet') {
        const tabMat = this.cache.getStandardMaterial(0x0f172a, 0.2, 0.8);
        const scrMat = this.cache.getStandardMaterial(0x38bdf8, 0.2, 0.2);

        const tabGeo = this.cache.getBoxGeometry(0.24, 0.32, 0.02);
        const tab = new THREE.Mesh(tabGeo, tabMat);
        tab.position.set(0.26, 0.18, 0.18);
        tab.rotation.set(-0.2, -0.4, 0);
        torso.add(tab);

        const scrGeo = this.cache.getBoxGeometry(0.2, 0.28, 0.022);
        const scr = new THREE.Mesh(scrGeo, scrMat);
        scr.position.set(0.26, 0.18, 0.181);
        scr.rotation.set(-0.2, -0.4, 0);
        torso.add(scr);
      }
    }

    buildHandDrink(slot) {
      const glassMat = this.cache.getStandardMaterial(0xfef08a, 0.2, 0.1, true, 0.85);
      const foamMat = this.cache.getStandardMaterial(0xffffff, 0.8, 0.0);

      const glassGeo = this.cache.getBoxGeometry(0.12, 0.18, 0.12);
      const glass = new THREE.Mesh(glassGeo, glassMat);
      glass.castShadow = true;
      slot.add(glass);

      const foamGeo = this.cache.getBoxGeometry(0.13, 0.04, 0.13);
      const foam = new THREE.Mesh(foamGeo, foamMat);
      foam.position.y = 0.09;
      slot.add(foam);
      slot.visible = false;
    }

    setState(state) {
      this.currentState = state;
      this.animStateMachine.setState(state);
      this.isSitting = (state === 'sitting' || state === 'typing' || state === 'meeting');
    }

    getState() {
      return this.currentState;
    }

    setTargetPosition(pos) {
      this.targetPosition.copy(pos);
    }

    /** True while the character is walking toward its target (constant-speed locomotion). */
    isMoving() {
      return Boolean(this._isMovingLocomotion);
    }

    /** Snapshot of the movement model: position, target, speed, heading, remaining distance, arrival, activity. */
    getMovementState() {
      const p = this.group.position;
      const t = this.targetPosition;
      const remaining = Math.sqrt((t.x - p.x) ** 2 + (t.y - p.y) ** 2 + (t.z - p.z) ** 2);
      return {
        position: { x: p.x, y: p.y, z: p.z },
        target: { x: t.x, y: t.y, z: t.z },
        speedMps: this.walkSpeedMps,
        heading: this.group.rotation.y,
        remaining,
        arrived: !this._isMovingLocomotion,
        activity: this.currentState
      };
    }

    setTargetRotation(rotY) {
      this.targetRotationY = rotY;
    }

    lookAtPosition(pos) {
      const dx = pos.x - this.group.position.x;
      const dz = pos.z - this.group.position.z;
      const rotY = Math.atan2(dx, dz);
      this.group.rotation.y = rotY;
      this.targetRotationY = rotY;
    }

    setSelected(selected) {
      this.isSelected = selected;
      if (this.selectionRing && this.selectionRing.material) {
        this.selectionRing.material.opacity = selected ? 0.85 : 0.0;
      }
    }

    setSpeaking(speaking, voiceState) {
      this.animStateMachine.isSpeaking = speaking;
      if (voiceState) this.animStateMachine.voiceState = voiceState;
      if (speaking && this.currentState === 'idle') {
        this.animStateMachine.setState('talking');
      } else if (!speaking && this.currentState === 'talking') {
        this.animStateMachine.setState('idle');
      }
    }

    setHandItemVisible(visible) {
      if (this.joints.handItemSlot) {
        this.joints.handItemSlot.visible = visible;
      }
    }

    setHaloColor(color, emissiveIntensity = 0.8) {
      this.haloMaterial.color.set(color);
      this.haloMaterial.emissive.set(color);
      this.haloMaterial.emissiveIntensity = emissiveIntensity;
    }

    update(deltaTime, elapsedTime) {
      const prevX = this.group.position.x;
      const prevZ = this.group.position.z;

      // Hysteresis: start walking only when the target is beyond START_MOVING_DISTANCE (no flicker
      // on tiny target nudges); once walking, continue at constant speed until exactly on target.
      if (!this._isMovingLocomotion && shouldStartMoving(this.group.position, this.targetPosition)) {
        this._isMovingLocomotion = true;
      }

      const isMoving = Boolean(this._isMovingLocomotion);

      if (isMoving) {
        // Constant world-space speed with clamped delta time (replaces lerp(target, dt * 4), whose
        // speed scaled with remaining distance and produced multi-metre single-frame jumps).
        let step;
        if (this.heightProvider) {
          // Ground-following: horizontal constant speed; height tracks the walkable surface, switching
          // to the target height (e.g. a seat) on the final approach. Vertical rate is bounded.
          const p = this.group.position, t = this.targetPosition;
          step = stepTowards({ x: p.x, y: 0, z: p.z }, { x: t.x, y: 0, z: t.z }, this.walkSpeedMps, deltaTime);
          // Rigid material collision boundary: prevent stepping or sliding inside obstacles
          if (this.worldNav && this.worldNav.ready && !this.worldNav.isWalkable(step.x, step.z)) {
            if (this.worldNav.isWalkable(step.x, p.z)) {
              step.z = p.z;
            } else if (this.worldNav.isWalkable(p.x, step.z)) {
              step.x = p.x;
            } else {
              step.x = p.x;
              step.z = p.z;
            }
          }
          const ground = this.heightProvider(step.x, step.z);
          const desiredY = (step.arrived || step.remaining < 0.6 || ground === null) ? t.y : ground;
          const maxDy = VERTICAL_SPEED_MPS * Math.min(Math.max(deltaTime || 0, 0), MAX_FRAME_DT_S);
          const y = p.y + Math.max(-maxDy, Math.min(maxDy, desiredY - p.y));
          step = { ...step, y };
          // Arrival requires both horizontal arrival and settled height.
          if (step.arrived && Math.abs(t.y - y) > 1e-3) step.arrived = false;
        } else {
          step = stepTowards(this.group.position, this.targetPosition, this.walkSpeedMps, deltaTime);
        }
        this.group.position.set(step.x, step.y, step.z);
        this.lastStep = step;
        if (step.arrived) {
          this._isMovingLocomotion = false;
        }
        if (step.heading !== null) {
          let diff = step.heading - this.group.rotation.y;
          while (diff < -Math.PI) diff += Math.PI * 2;
          while (diff > Math.PI) diff -= Math.PI * 2;
          this.group.rotation.y += diff * Math.min(1.0, deltaTime * 8.0);
        }
      } else {
        let diff = this.targetRotationY - this.group.rotation.y;
        while (diff < -Math.PI) diff += Math.PI * 2;
        while (diff > Math.PI) diff -= Math.PI * 2;
        this.group.rotation.y += diff * Math.min(1.0, deltaTime * 6.0);

        // Ground recovery & non-clipping posture enforcement:
        if (this.heightProvider && !this.isSitting) {
          const groundY = this.heightProvider(this.group.position.x, this.group.position.z);
          if (groundY !== null && Math.abs(this.group.position.y - groundY) > 0.04) {
            const maxDy = VERTICAL_SPEED_MPS * Math.min(Math.max(deltaTime || 0, 0), MAX_FRAME_DT_S);
            this.group.position.y += Math.max(-maxDy, Math.min(maxDy, groundY - this.group.position.y));
          }
        }
      }

      // Safe recovery mechanism for invalid or off-island coordinates
      if (!Number.isFinite(this.group.position.x) || !Number.isFinite(this.group.position.y) || !Number.isFinite(this.group.position.z) || Math.hypot(this.group.position.x, this.group.position.z) > 55) {
        console.warn(`[VoxelCharacter] Safe recovery triggered for entity "${this.id}": restoring to valid campus deck coordinates.`);
        this.group.position.set(0, 2.80, 0);
        this.targetPosition.set(0, 2.80, 0);
        this._isMovingLocomotion = false;
      }

      const movedDist = Math.hypot(this.group.position.x - prevX, this.group.position.z - prevZ);
      const actualSpeed = (deltaTime > 0 && isMoving) ? (movedDist / deltaTime) : 0;

      this.animStateMachine.update(this.joints, deltaTime, elapsedTime, isMoving, actualSpeed);

      this.haloMesh.rotation.z += deltaTime * 1.5;
      this.haloMesh.position.y = 2.3 + Math.sin(elapsedTime * 3.0 + this.group.position.x) * 0.05;

      if (this.isSelected && this.selectionRing) {
        this.selectionRing.material.opacity = 0.65 + Math.sin(elapsedTime * 4.0) * 0.2;
      }
    }

    getInteractionProximity(sourcePosition, maxDistance = 3.5) {
      return this.group.position.distanceTo(sourcePosition) <= maxDistance;
    }

    dispose() {
      if (this.group.parent) {
        this.group.parent.remove(this.group);
      }
      this.haloMaterial.dispose();
      this.selectionRing.material.dispose();
      this.group.userData = {};
    }
  }

  /**
   * Single workforce state mapper layer mirroring backend truth.
   */
  class WorkforceStateMapper {
    static arePrerequisitesMet(task, allTasks = []) {
      if (!task.dependsOn || task.dependsOn.length === 0) return true;
      const taskMap = new Map(allTasks.map(t => [t.id, t]));
      for (const depId of task.dependsOn) {
        const dep = taskMap.get(depId);
        if (!dep || dep.status !== 'completed') {
          return false;
        }
      }
      return true;
    }

    static resolveActiveTaskForEmployee(employeeId, tasks = []) {
      const assignedTasks = tasks.filter(t => 
        t.assignedWorkerId === employeeId || 
        (t.assignedLeadId === employeeId && !t.assignedWorkerId)
      );
      if (assignedTasks.length === 0) return undefined;

      const inProgress = assignedTasks.find(t => 
        t.status === 'in_progress' || 
        t.executionStatus === 'running'
      );
      if (inProgress) return inProgress;

      const blocked = assignedTasks.find(t => 
        t.status === 'blocked' || 
        t.status === 'rejected' || 
        t.executionStatus === 'blocked' || 
        t.executionStatus === 'failed' || 
        Boolean(t.blockReason)
      );
      if (blocked) return blocked;

      const review = assignedTasks.find(t => 
        t.status === 'review' || 
        t.executionStatus === 'awaiting_approval' || 
        t.executionStatus === 'waiting_on_provider'
      );
      if (review) return review;

      const queued = assignedTasks.find(t => 
        t.status === 'delegated' || 
        t.status === 'backlog' || 
        t.executionStatus === 'queued'
      );
      if (queued) return queued;

      const completed = assignedTasks.find(t => 
        t.status === 'completed' || 
        t.executionStatus === 'completed'
      );
      return completed || assignedTasks[0];
    }

    static computeVisualState(params) {
      const {
        agent = {},
        activeTask,
        allTasks = [],
        meetingActive = false,
        collabActive = false,
        isMoving = false,
        recentActivity
      } = params;

      const employeeId = agent.id || 'unknown';
      const employeeName = agent.name || 'Agent';
      const department = agent.department || 'General';
      const role = agent.title || agent.level || 'Specialist';
      const model = agent.model || agent.provider || 'default-model';

      let progressPercent = undefined;
      if (activeTask && activeTask.subtasks && activeTask.subtasks.length > 0) {
        const completed = activeTask.subtasks.filter(s => s.status === 'completed').length;
        progressPercent = Math.round((completed / activeTask.subtasks.length) * 100);
      } else if (activeTask && activeTask.status === 'completed') {
        progressPercent = 100;
      } else if (activeTask && activeTask.status === 'in_progress') {
        progressPercent = 50;
      }

      const prereqsMet = activeTask ? this.arePrerequisitesMet(activeTask, allTasks) : true;

      if (isMoving) {
        let haloColor = 0x38bdf8;
        let haloHexStr = '#38bdf8';
        let statusBadge = '🚶 WALKING';

        if (activeTask && (activeTask.status === 'blocked' || activeTask.status === 'rejected' || activeTask.blockReason)) {
          haloColor = 0xef4444;
          haloHexStr = '#ef4444';
          statusBadge = '🚶 WALKING (BLOCKED)';
        } else if (meetingActive) {
          haloColor = 0xc084fc;
          haloHexStr = '#c084fc';
          statusBadge = '🚶 HEADING TO MEETING';
        }

        return {
          employeeId,
          employeeName,
          department,
          role,
          model,
          animationState: 'walking',
          haloColor,
          haloHexStr,
          statusBadge,
          isMoving: true,
          isSitting: false,
          handItemVisible: false,
          activeTaskId: activeTask ? activeTask.id : undefined,
          activeTaskTitle: activeTask ? activeTask.title : undefined,
          taskStatus: activeTask ? activeTask.status : undefined,
          executionStatus: activeTask ? activeTask.executionStatus : undefined,
          blockReason: activeTask ? activeTask.blockReason : undefined,
          progressPercent,
          recentActivity,
          deliverableSnippet: activeTask && activeTask.deliverable ? activeTask.deliverable.slice(0, 160) : undefined
        };
      }

      if (meetingActive || agent.status === 'in_meeting') {
        return {
          employeeId,
          employeeName,
          department,
          role,
          model,
          animationState: 'meeting',
          haloColor: 0xc084fc,
          haloHexStr: '#c084fc',
          statusBadge: '● MEETING',
          isMoving: false,
          isSitting: true,
          handItemVisible: false,
          activeTaskId: activeTask ? activeTask.id : undefined,
          activeTaskTitle: activeTask ? activeTask.title : undefined,
          taskStatus: activeTask ? activeTask.status : undefined,
          executionStatus: activeTask ? activeTask.executionStatus : undefined,
          blockReason: activeTask ? activeTask.blockReason : undefined,
          progressPercent,
          recentActivity: recentActivity || 'Participating in team meeting alignment',
          deliverableSnippet: activeTask && activeTask.deliverable ? activeTask.deliverable.slice(0, 160) : undefined
        };
      }

      if (collabActive) {
        return {
          employeeId,
          employeeName,
          department,
          role,
          model,
          animationState: 'collaborating',
          haloColor: 0xc084fc,
          haloHexStr: '#c084fc',
          statusBadge: '● COLLABORATING',
          isMoving: false,
          isSitting: false,
          handItemVisible: false,
          activeTaskId: activeTask ? activeTask.id : undefined,
          activeTaskTitle: activeTask ? activeTask.title : undefined,
          taskStatus: activeTask ? activeTask.status : undefined,
          executionStatus: activeTask ? activeTask.executionStatus : undefined,
          blockReason: activeTask ? activeTask.blockReason : undefined,
          progressPercent,
          recentActivity: recentActivity || 'Cross-functional collaboration in progress',
          deliverableSnippet: activeTask && activeTask.deliverable ? activeTask.deliverable.slice(0, 160) : undefined
        };
      }

      if (
        activeTask && (
          activeTask.status === 'blocked' ||
          activeTask.status === 'rejected' ||
          activeTask.executionStatus === 'blocked' ||
          activeTask.executionStatus === 'failed' ||
          Boolean(activeTask.blockReason)
        )
      ) {
        const reason = activeTask.blockReason || 'Execution blocked by dependency or validation rejection';
        return {
          employeeId,
          employeeName,
          department,
          role,
          model,
          animationState: 'waiting',
          haloColor: 0xef4444,
          haloHexStr: '#ef4444',
          statusBadge: '🛑 BLOCKED',
          isMoving: false,
          isSitting: true,
          handItemVisible: false,
          activeTaskId: activeTask.id,
          activeTaskTitle: activeTask.title,
          taskStatus: activeTask.status,
          executionStatus: activeTask.executionStatus,
          blockReason: reason,
          progressPercent,
          recentActivity: recentActivity || `Blocked: ${reason}`,
          deliverableSnippet: activeTask.deliverable ? activeTask.deliverable.slice(0, 160) : undefined
        };
      }

      if (
        activeTask && (
          !prereqsMet ||
          activeTask.status === 'review' ||
          activeTask.status === 'delegated' ||
          activeTask.executionStatus === 'awaiting_approval' ||
          activeTask.executionStatus === 'waiting_on_provider'
        )
      ) {
        const badge = !prereqsMet
          ? '⏳ WAITING PREREQUISITE'
          : (activeTask.executionStatus === 'waiting_on_provider' ? '⏳ WAITING PROVIDER' : '⏳ WAITING APPROVAL');

        return {
          employeeId,
          employeeName,
          department,
          role,
          model,
          animationState: 'waiting',
          haloColor: 0xfbbf24,
          haloHexStr: '#fbbf24',
          statusBadge: badge,
          isMoving: false,
          isSitting: true,
          handItemVisible: false,
          activeTaskId: activeTask.id,
          activeTaskTitle: activeTask.title,
          taskStatus: activeTask.status,
          executionStatus: activeTask.executionStatus,
          blockReason: !prereqsMet ? `Waiting on dependencies: ${(activeTask.dependsOn || []).join(', ')}` : undefined,
          progressPercent,
          recentActivity: recentActivity || `Pending: ${badge}`,
          deliverableSnippet: activeTask.deliverable ? activeTask.deliverable.slice(0, 160) : undefined
        };
      }

      if (
        activeTask && (
          activeTask.status === 'completed' ||
          activeTask.executionStatus === 'completed'
        )
      ) {
        return {
          employeeId,
          employeeName,
          department,
          role,
          model,
          animationState: 'idle',
          haloColor: 0x4ade80,
          haloHexStr: '#4ade80',
          statusBadge: '✓ COMPLETED (READY)',
          isMoving: false,
          isSitting: false,
          handItemVisible: false,
          activeTaskId: activeTask.id,
          activeTaskTitle: activeTask.title,
          taskStatus: 'completed',
          executionStatus: 'completed',
          blockReason: undefined,
          progressPercent: 100,
          recentActivity: recentActivity || `Delivered ${activeTask.title}`,
          deliverableSnippet: activeTask.deliverable ? activeTask.deliverable.slice(0, 160) : undefined
        };
      }

      if (
        (activeTask && (activeTask.status === 'in_progress' || activeTask.executionStatus === 'running')) ||
        (!activeTask && (agent.status === 'busy' || agent.status === 'reviewing'))
      ) {
        return {
          employeeId,
          employeeName,
          department,
          role,
          model,
          animationState: 'typing',
          haloColor: 0x38bdf8,
          haloHexStr: '#38bdf8',
          statusBadge: '▲ WORKING',
          isMoving: false,
          isSitting: true,
          handItemVisible: false,
          activeTaskId: activeTask ? activeTask.id : undefined,
          activeTaskTitle: activeTask ? activeTask.title : undefined,
          taskStatus: activeTask ? activeTask.status : 'in_progress',
          executionStatus: activeTask ? activeTask.executionStatus : 'running',
          blockReason: undefined,
          progressPercent: progressPercent !== undefined ? progressPercent : 50,
          recentActivity: recentActivity || (activeTask ? `Executing ${activeTask.title}` : 'Working on initiative'),
          deliverableSnippet: activeTask && activeTask.deliverable ? activeTask.deliverable.slice(0, 160) : undefined
        };
      }

      if (agent.status === 'chilling') {
        return {
          employeeId,
          employeeName,
          department,
          role,
          model,
          animationState: 'sitting',
          haloColor: 0x4ade80,
          haloHexStr: '#4ade80',
          statusBadge: '● CHILLING',
          isMoving: false,
          isSitting: true,
          handItemVisible: true,
          activeTaskId: undefined,
          activeTaskTitle: undefined,
          taskStatus: undefined,
          executionStatus: undefined,
          blockReason: undefined,
          progressPercent: undefined,
          recentActivity: 'Taking a coastal rest break',
          deliverableSnippet: undefined
        };
      }

      return {
        employeeId,
        employeeName,
        department,
        role,
        model,
        animationState: 'idle',
        haloColor: 0x4ade80,
        haloHexStr: '#4ade80',
        statusBadge: '● AVAILABLE',
        isMoving: false,
        isSitting: false,
        handItemVisible: false,
        activeTaskId: undefined,
        activeTaskTitle: undefined,
        taskStatus: undefined,
        executionStatus: undefined,
        blockReason: undefined,
        progressPercent: undefined,
        recentActivity: 'Standby for assignment',
        deliverableSnippet: undefined
      };
    }
  }

  /**
   * Character Manager Singleton for browser runtime
   */
  class CharacterManager {
    constructor() {
      this.characters = new Map();
      this.scene = null;
      this.selectedCharacterId = null;
      this.bossCharacterId = 'boss-user';
    }

    setScene(scene) {
      this.scene = scene;
    }

    getScene() {
      return this.scene;
    }

    getCharacter(id) {
      return this.characters.get(id);
    }

    getAllCharacters() {
      return Array.from(this.characters.values());
    }

    getCharacterCount() {
      return this.characters.size;
    }

    createOrUpdateCharacter(agent, spawnPosition, initialRotationY = 0, customAppearance) {
      const id = agent.id || `agent-${Date.now()}`;
      const name = agent.name || 'Agent';

      if (this.characters.has(id)) {
        this.removeCharacter(id);
      }

      const appearance = customAppearance || generateEmployeeAppearance(agent);
      const character = new VoxelCharacter(id, name, appearance, globalCache);
      character.heightProvider = heightAt; // agents follow the measured walkable surface
      character.worldNav = worldNavigation;

      if (spawnPosition) {
        character.group.position.copy(spawnPosition);
        character.setTargetPosition(spawnPosition);
      }
      character.setTargetRotation(initialRotationY);
      character.group.rotation.y = initialRotationY;

      if (this.scene) {
        this.scene.add(character.group);
      }

      this.characters.set(id, character);
      return character;
    }

    removeCharacter(id) {
      const char = this.characters.get(id);
      if (!char) return false;
      char.dispose();
      this.characters.delete(id);
      if (this.selectedCharacterId === id) {
        this.selectedCharacterId = null;
      }
      return true;
    }

    selectCharacter(id) {
      if (this.selectedCharacterId && this.characters.has(this.selectedCharacterId)) {
        this.characters.get(this.selectedCharacterId).setSelected(false);
      }
      this.selectedCharacterId = id;
      if (id && this.characters.has(id)) {
        const char = this.characters.get(id);
        char.setSelected(true);
        return char;
      }
      return null;
    }

    getSelectedCharacter() {
      if (!this.selectedCharacterId) return null;
      return this.characters.get(this.selectedCharacterId) || null;
    }

    raycastCharacter(raycaster) {
      for (const char of this.characters.values()) {
        const hits = raycaster.intersectObjects(char.group.children, true);
        if (hits.length > 0) {
          return char;
        }
      }
      return null;
    }

    syncAgentStatus(agentId, status, hasBlockedTask = false, isInMeeting = false, isInCollab = false) {
      const char = this.characters.get(agentId);
      if (!char) return;

      if (hasBlockedTask) {
        char.setState('waiting');
        if (typeof char.setHaloColor === 'function') char.setHaloColor(0xef4444);
        char.setHandItemVisible(false);
        return;
      }

      if (isInMeeting) {
        char.setState('meeting');
        if (typeof char.setHaloColor === 'function') char.setHaloColor(0xc084fc);
        char.setHandItemVisible(false);
        return;
      }

      if (isInCollab) {
        char.setState('collaborating');
        if (typeof char.setHaloColor === 'function') char.setHaloColor(0xc084fc);
        char.setHandItemVisible(false);
        return;
      }

      if (status === 'working' || status === 'busy') {
        char.setState('typing');
        if (typeof char.setHaloColor === 'function') char.setHaloColor(0x38bdf8);
        char.setHandItemVisible(false);
      } else if (status === 'chilling') {
        char.setState('sitting');
        if (typeof char.setHaloColor === 'function') char.setHaloColor(0x4ade80);
        char.setHandItemVisible(true);
      } else {
        char.setState('idle');
        if (typeof char.setHaloColor === 'function') char.setHaloColor(0x4ade80);
        char.setHandItemVisible(false);
      }
    }

    applyEmployeeVisualState(state) {
      if (!state || !state.employeeId) return;
      const char = this.characters.get(state.employeeId);
      if (!char) return;

      char.setState(state.animationState);
      if (typeof char.setHaloColor === 'function') {
        char.setHaloColor(state.haloColor);
      }
      char.setHandItemVisible(state.handItemVisible);
    }

    update(deltaTime, elapsedTime) {
      for (const char of this.characters.values()) {
        char.update(deltaTime, elapsedTime);
      }
      this.resolveCharacterCollisions();
    }

    /**
     * Resolves character-to-character collisions and prevents overlapping/clipping
     * in the 3D scene (adapted from hermes-office NavigationSystem & CharacterController).
     */
    resolveCharacterCollisions(minSeparation = 0.85) {
      const chars = Array.from(this.characters.values());
      const n = chars.length;
      if (n < 2) return;

      for (let i = 0; i < n; i++) {
        const c1 = chars[i];
        if (!c1 || !c1.group) continue;
        const p1 = c1.group.position;
        const isMoving1 = Boolean(c1._isMovingLocomotion);

        for (let j = i + 1; j < n; j++) {
          const c2 = chars[j];
          if (!c2 || !c2.group) continue;
          const p2 = c2.group.position;
          const isMoving2 = Boolean(c2._isMovingLocomotion);

          let dx = p1.x - p2.x;
          let dz = p1.z - p2.z;
          let d = Math.hypot(dx, dz);

          if (d < minSeparation) {
            if (d < 1e-4) {
              // Deterministic dispersal along golden angle to avoid zero-vector lock
              const angle = (i * 2.399963) % (2 * Math.PI);
              dx = Math.cos(angle) * 0.05;
              dz = Math.sin(angle) * 0.05;
              d = 0.05;
            }

            const overlap = minSeparation - d;
            const normX = dx / d;
            const normZ = dz / d;

            // If one character is stationary (e.g. seated at a desk), deflect only the moving character
            if (isMoving1 && !isMoving2) {
              p1.x += normX * overlap;
              p1.z += normZ * overlap;
            } else if (!isMoving1 && isMoving2) {
              p2.x -= normX * overlap;
              p2.z -= normZ * overlap;
            } else {
              // Both moving or both stationary: share the separation nudge equally
              const half = overlap * 0.5;
              p1.x += normX * half;
              p1.z += normZ * half;
              p2.x -= normX * half;
              p2.z -= normZ * half;
            }

            // World boundary clamping: island navigable perimeter
            if (p1.x < -36.0) p1.x = -36.0;
            if (p1.x > 36.0) p1.x = 36.0;
            if (p1.z < -30.0) p1.z = -30.0;
            if (p1.z > 36.0) p1.z = 36.0;

            if (p2.x < -36.0) p2.x = -36.0;
            if (p2.x > 36.0) p2.x = 36.0;
            if (p2.z < -30.0) p2.z = -30.0;
            if (p2.z > 36.0) p2.z = 36.0;
          }
        }
      }
    }

    clear() {
      for (const char of this.characters.values()) {
        char.dispose();
      }
      this.characters.clear();
      this.selectedCharacterId = null;
    }
  }

  class InteractionRegistry {
    constructor() {
      this.interactables = new Map();
    }

    register(interactable) {
      this.interactables.set(interactable.id, interactable);
    }

    unregister(id) {
      return this.interactables.delete(id);
    }

    get(id) {
      return this.interactables.get(id);
    }

    getAll() {
      return Array.from(this.interactables.values());
    }

    getCount() {
      return this.interactables.size;
    }

    findBestInteractable(playerPos, playerLookDir, maxDistance = 3.5, minDot = 0.25, preferredId = null) {
      let bestInteractable = null;
      let highestScore = -Infinity;

      const lookHoriz = new THREE.Vector3(playerLookDir.x, 0, playerLookDir.z);
      if (lookHoriz.lengthSq() > 0.0001) {
        lookHoriz.normalize();
      } else {
        lookHoriz.set(0, 0, -1);
      }

      for (const item of this.interactables.values()) {
        const radius = item.interactionRadius || maxDistance;
        const effectiveMaxDist = Math.min(radius, maxDistance);

        const dx = item.position.x - playerPos.x;
        const dz = item.position.z - playerPos.z;
        const distHoriz = Math.sqrt(dx * dx + dz * dz);

        if (distHoriz > effectiveMaxDist) continue;

        const dy = Math.abs(item.position.y - playerPos.y);
        if (dy > 3.0) continue;

        let dot = 1.0;
        if (distHoriz > 0.1) {
          const dirToItem = new THREE.Vector3(dx, 0, dz).normalize();
          dot = lookHoriz.dot(dirToItem);
        }

        if (dot < minDot) continue;

        const distanceWeight = 1.0 - (distHoriz / effectiveMaxDist);
        const hysteresisBonus = (preferredId && item.id === preferredId) ? 0.08 : 0.0;
        const score = (distanceWeight * 0.5) + (dot * 0.5) + hysteresisBonus;

        if (score > highestScore) {
          highestScore = score;
          bestInteractable = item;
        }
      }

      return bestInteractable;
    }

    clear() {
      this.interactables.clear();
    }
  }

  class FirstPersonBossController {
    constructor(camera, scene, domElement, interactionRegistry, options) {
      this.camera = camera;
      this.scene = scene;
      this.domElement = domElement;
      this.interactionRegistry = interactionRegistry || new InteractionRegistry();

      this.walkSpeed = (options && options.walkSpeed) || 4.5;
      this.sprintSpeed = (options && options.sprintSpeed) || 7.5;
      this.eyeHeight = (options && options.eyeHeight) || 1.5;
      this.playerRadius = (options && options.playerRadius) || 0.45;
      this.interactionDistance = (options && options.interactionDistance) || 3.5;

      this.bossCharacter = null;
      this.enabled = false;
      this.isPointerLocked = false;
      this.isSitting = false;
      this.isDrinking = false;
      this.isSmoking = false;
      this.currentSeat = null;

      this.position = new THREE.Vector3(0, 2.8, -2);
      this.velocity = new THREE.Vector3();
      this.pitch = 0;
      this.yaw = 0;

      this.keys = {
        forward: false,
        backward: false,
        left: false,
        right: false,
        sprint: false
      };

      this.obstacles = [];
      this.savedCameraPos = new THREE.Vector3(40, 28, 48);
      this.savedCameraTarget = new THREE.Vector3(0, 4, 0);

      this.smokeParticles = null;
      this.smokeLifetimes = null;
      this.leisureTimer = 0;
      this.lastActiveInteractableId = null;

      this.initDefaultObstacles();
    }

    setBossCharacter(char) {
      this.bossCharacter = char;
      if (char) {
        this.position.copy(char.group.position);
        this.yaw = char.group.rotation.y;
        if (this.enabled && char.joints && char.joints.headPivot) {
          char.joints.headPivot.visible = false;
        }
      }
    }

    getBossCharacter() {
      return this.bossCharacter;
    }

    initDefaultObstacles() {
      // Ingest all master campus rigid obstacles (desks, walls, balustrades, tables, barriers)
      for (const obs of CAMPUS_RIGID_OBSTACLES) {
        this.obstacles.push(obs);
      }
    }

    addObstacle(obstacle) {
      this.obstacles.push(obstacle);
    }

    clearObstacles() {
      this.obstacles = [];
    }

    setPosition(pos, yaw) {
      this.position.copy(pos);
      if (yaw !== undefined) {
        this.yaw = yaw;
      }
      if (this.bossCharacter) {
        this.bossCharacter.group.position.copy(pos);
        if (yaw !== undefined) {
          this.bossCharacter.group.rotation.y = yaw;
        }
      }
      this.updateCameraTransform();
    }

    enable(savedCamPos, savedCamTarget) {
      if (this.enabled) return;
      this.enabled = true;

      if (savedCamPos) this.savedCameraPos.copy(savedCamPos);
      if (savedCamTarget) this.savedCameraTarget.copy(savedCamTarget);

      if (this.bossCharacter) {
        this.position.copy(this.bossCharacter.group.position);
        this.yaw = this.bossCharacter.group.rotation.y;
        if (this.bossCharacter.joints && this.bossCharacter.joints.headPivot) {
          this.bossCharacter.joints.headPivot.visible = false;
        }
      }

      this.updateCameraTransform();
    }

    disable() {
      if (!this.enabled) {
        return { savedPos: this.savedCameraPos, savedTarget: this.savedCameraTarget };
      }

      this.enabled = false;
      this.isPointerLocked = false;
      this.resetInputKeys();

      if (this.isSitting) {
        this.standUp();
      }
      this.cancelLeisure();

      if (this.bossCharacter && this.bossCharacter.joints && this.bossCharacter.joints.headPivot) {
        this.bossCharacter.joints.headPivot.visible = true;
      }

      return {
        savedPos: this.savedCameraPos.clone(),
        savedTarget: this.savedCameraTarget.clone()
      };
    }

    setPointerLocked(locked) {
      this.isPointerLocked = locked;
    }

    handleMouseMove(movementX, movementY, sensitivity = 0.0022) {
      if (!this.enabled || !this.isPointerLocked) return;

      this.yaw -= movementX * sensitivity;
      this.pitch -= movementY * sensitivity;

      const maxPitch = Math.PI * 0.44;
      this.pitch = Math.max(-maxPitch, Math.min(maxPitch, this.pitch));
    }

    resetInputKeys() {
      this.keys.forward = false;
      this.keys.backward = false;
      this.keys.left = false;
      this.keys.right = false;
      this.keys.sprint = false;
    }

    getLookDirection(target = new THREE.Vector3()) {
      target.set(
        -Math.sin(this.yaw) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        -Math.cos(this.yaw) * Math.cos(this.pitch)
      ).normalize();
      return target;
    }

    getGroundHeightAt(x, z) {
      // Shared measured world model (previously sand 1.4, pier 3.2, cafeteria deck 2.2, which did not
      // match the built geometry: 2.0, 2.5 and 2.5). Decks and meeting terraces remain 2.8.
      const h = heightAt(x, z);
      return h === null ? 2.0 : h;
    }

    checkCollision(testPos) {
      const r = this.playerRadius;
      if (testPos.x < -38.0 || testPos.x > 38.0 || testPos.z < -34.0 || testPos.z > 46.0) {
        return true;
      }
      for (const obs of this.obstacles) {
        if (
          testPos.x + r > obs.minX &&
          testPos.x - r < obs.maxX &&
          testPos.z + r > obs.minZ &&
          testPos.z - r < obs.maxZ
        ) {
          return true;
        }
      }
      return false;
    }

    getActiveInteractable() {
      if (!this.enabled) return null;
      const lookDir = this.getLookDirection();
      const best = this.interactionRegistry.findBestInteractable(
        this.position,
        lookDir,
        this.interactionDistance,
        0.25,
        this.lastActiveInteractableId
      );
      this.lastActiveInteractableId = best ? best.id : null;
      return best;
    }

    interactWithActive() {
      if (!this.enabled) return false;

      if (this.isSitting) {
        this.standUp();
        return true;
      }

      if (this.isDrinking || this.isSmoking) {
        this.cancelLeisure();
        return true;
      }

      const interactable = this.getActiveInteractable();
      if (!interactable) return false;

      switch (interactable.action) {
        case 'sit':
          this.sit(interactable);
          return true;

        case 'stand':
          this.standUp();
          return true;

        case 'drink_beer':
          this.drinkBeer();
          return true;

        case 'smoke':
          this.smoke();
          return true;

        default:
          if (interactable.onInteract) {
            interactable.onInteract({
              playerPos: this.position.clone(),
              playerLookDir: this.getLookDirection(),
              interactable,
              controller: this
            });
            return true;
          }
          return false;
      }
    }

    sit(seat) {
      this.isSitting = true;
      this.currentSeat = seat;
      this.cancelLeisure();

      this.position.set(seat.position.x, seat.position.y, seat.position.z);
      if (seat.orientation !== undefined) {
        this.yaw = seat.orientation;
      }

      if (this.bossCharacter) {
        this.bossCharacter.group.position.copy(this.position);
        this.bossCharacter.group.rotation.y = this.yaw;
        this.bossCharacter.setState('sitting');
      }
    }

    standUp() {
      if (!this.isSitting) return;
      this.isSitting = false;
      this.currentSeat = null;

      if (this.bossCharacter) {
        this.bossCharacter.setState('idle');
      }
    }

    drinkBeer(durationSec = 4.0) {
      this.cancelLeisure();
      this.isDrinking = true;
      this.leisureTimer = durationSec;

      if (this.bossCharacter) {
        this.bossCharacter.setState('interacting');
        this.bossCharacter.setHandItemVisible(true);
        if (this.bossCharacter.joints && this.bossCharacter.joints.rightShoulderPivot) {
          this.bossCharacter.joints.rightShoulderPivot.rotation.x = -1.2;
        }
        if (this.bossCharacter.joints && this.bossCharacter.joints.rightElbowPivot) {
          this.bossCharacter.joints.rightElbowPivot.rotation.x = -0.9;
        }
      }
    }

    smoke(durationSec = 6.0) {
      this.cancelLeisure();
      this.isSmoking = true;
      this.leisureTimer = durationSec;

      if (this.bossCharacter) {
        this.bossCharacter.setState('interacting');
        if (this.bossCharacter.joints && this.bossCharacter.joints.rightShoulderPivot) {
          this.bossCharacter.joints.rightShoulderPivot.rotation.x = -1.1;
        }
      }

      this.createOrActivateSmokeParticles();
    }

    cancelLeisure() {
      this.isDrinking = false;
      this.isSmoking = false;
      this.leisureTimer = 0;

      if (this.bossCharacter) {
        this.bossCharacter.setHandItemVisible(false);
        if (!this.isSitting) {
          this.bossCharacter.setState('idle');
        } else {
          this.bossCharacter.setState('sitting');
        }
        if (this.bossCharacter.joints && this.bossCharacter.joints.rightShoulderPivot) {
          this.bossCharacter.joints.rightShoulderPivot.rotation.set(0, 0, 0);
        }
        if (this.bossCharacter.joints && this.bossCharacter.joints.rightElbowPivot) {
          this.bossCharacter.joints.rightElbowPivot.rotation.set(0, 0, 0);
        }
      }

      if (this.smokeParticles) {
        this.smokeParticles.visible = false;
      }
    }

    createOrActivateSmokeParticles() {
      if (!this.smokeParticles) {
        const particleCount = 12;
        const geo = new THREE.BufferGeometry();
        const posArr = new Float32Array(particleCount * 3);
        this.smokeLifetimes = new Float32Array(particleCount);

        for (let i = 0; i < particleCount; i++) {
          posArr[i * 3 + 0] = 0;
          posArr[i * 3 + 1] = 0;
          posArr[i * 3 + 2] = 0;
          this.smokeLifetimes[i] = (i / particleCount) * 1.5;
        }

        geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));

        const mat = new THREE.PointsMaterial({
          color: 0xd1d5db,
          size: 0.22,
          transparent: true,
          opacity: 0.65,
          depthWrite: false
        });

        this.smokeParticles = new THREE.Points(geo, mat);
        this.scene.add(this.smokeParticles);
      }

      this.smokeParticles.visible = true;
      this.smokeParticles.position.set(
        this.position.x,
        this.position.y + this.eyeHeight - 0.2,
        this.position.z
      );
    }

    updateSmokeParticles(delta) {
      if (!this.smokeParticles || !this.smokeParticles.visible || !this.smokeLifetimes) return;

      const posAttr = this.smokeParticles.geometry.getAttribute('position');
      const posArr = posAttr.array;
      const count = posArr.length / 3;

      for (let i = 0; i < count; i++) {
        this.smokeLifetimes[i] += delta;
        if (this.smokeLifetimes[i] > 1.5) {
          this.smokeLifetimes[i] = 0;
          posArr[i * 3 + 0] = (Math.random() - 0.5) * 0.1;
          posArr[i * 3 + 1] = 0;
          posArr[i * 3 + 2] = -0.3 + (Math.random() - 0.5) * 0.1;
        } else {
          posArr[i * 3 + 0] += (Math.random() - 0.45) * 0.05 * delta;
          posArr[i * 3 + 1] += 0.65 * delta;
          posArr[i * 3 + 2] += (Math.random() - 0.5) * 0.05 * delta;
        }
      }

      posAttr.needsUpdate = true;
    }

    update(deltaTime, elapsedTime) {
      if (!this.enabled) return;

      if (this.isDrinking || this.isSmoking) {
        this.leisureTimer -= deltaTime;
        if (this.isSmoking) {
          this.updateSmokeParticles(deltaTime);
        }
        if (this.leisureTimer <= 0) {
          this.cancelLeisure();
        }
      }

      if (this.isSitting) {
        if (this.keys.forward || this.keys.backward || this.keys.left || this.keys.right) {
          this.standUp();
        } else {
          this.updateCameraTransform();
          return;
        }
      }

      const moveX = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
      const moveZ = (this.keys.backward ? 1 : 0) - (this.keys.forward ? 1 : 0);
      const isMoving = moveX !== 0 || moveZ !== 0;

      if (isMoving) {
        if (this.isDrinking || this.isSmoking) {
          this.cancelLeisure();
        }

        const speed = this.keys.sprint ? this.sprintSpeed : this.walkSpeed;
        const angle = this.yaw;

        const fwdX = -Math.sin(angle);
        const fwdZ = -Math.cos(angle);
        const rightX = Math.cos(angle);
        const rightZ = -Math.sin(angle);

        let deltaX = (fwdX * (-moveZ) + rightX * moveX);
        let deltaZ = (fwdZ * (-moveZ) + rightZ * moveX);

        const len = Math.sqrt(deltaX * deltaX + deltaZ * deltaZ);
        if (len > 0.0001) {
          deltaX = (deltaX / len) * speed * deltaTime;
          deltaZ = (deltaZ / len) * speed * deltaTime;
        }

        const nextPosX = new THREE.Vector3(this.position.x + deltaX, this.position.y, this.position.z);
        if (!this.checkCollision(nextPosX)) {
          this.position.x += deltaX;
        }

        const nextPosZ = new THREE.Vector3(this.position.x, this.position.y, this.position.z + deltaZ);
        if (!this.checkCollision(nextPosZ)) {
          this.position.z += deltaZ;
        }

        const targetGroundY = this.getGroundHeightAt(this.position.x, this.position.z);
        this.position.y += (targetGroundY - this.position.y) * Math.min(1.0, deltaTime * 12.0);

        if (this.bossCharacter) {
          this.bossCharacter.group.position.copy(this.position);
          this.bossCharacter.group.rotation.y = this.yaw;
          this.bossCharacter.setState('walking');
        }
      } else {
        if (this.bossCharacter && !this.isDrinking && !this.isSmoking) {
          this.bossCharacter.setState('idle');
        }
      }

      this.updateCameraTransform();
    }

    updateCameraTransform() {
      this.camera.position.set(
        this.position.x,
        this.position.y + this.eyeHeight,
        this.position.z
      );
      this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    }

    dispose() {
      this.disable();
      if (this.smokeParticles) {
        if (this.smokeParticles.geometry) this.smokeParticles.geometry.dispose();
        if (this.smokeParticles.material) this.smokeParticles.material.dispose();
        this.scene.remove(this.smokeParticles);
        this.smokeParticles = null;
      }
    }
  }

  const managerInstance = new CharacterManager();
  const interactionRegistryInstance = new InteractionRegistry();

  // Export to window
  window.VoxelCharacterSystem = {
    Movement: { WALK_SPEED_MPS, MAX_FRAME_DT_S, START_MOVING_DISTANCE, ARRIVAL_EPSILON, VERTICAL_SPEED_MPS, AGENT_RADIUS, stepTowards, shouldStartMoving },
    WorldNavigation,
    world: worldNavigation,
    heightAt,
    CAMPUS_RIGID_OBSTACLES,
    SKIN_TONES,
    HAIR_COLORS,
    DEPARTMENT_ACCENTS,
    CASUAL_TOPS,
    TROUSER_COLORS,
    SHOE_COLORS,
    hashString,
    generateEmployeeAppearance,
    VoxelResourceCache,
    globalCache,
    CharacterAnimationStateMachine,
    VoxelCharacter,
    CharacterManager,
    manager: managerInstance,
    InteractionRegistry,
    interactionRegistry: interactionRegistryInstance,
    FirstPersonBossController,
    WorkforceStateMapper
  };

})(window);

