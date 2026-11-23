/* =============================================================================
   Scene memory optimizer.

   The campus is built from thousands of small meshes, almost every one constructing its own
   `new THREE.BoxGeometry(...)` etc. — 3,640 parametric meshes but only ~717 distinct shapes. Each
   duplicate costs JS objects + typed arrays + separate GPU vertex/index buffers. shareGeometries()
   points meshes with identical (type, parameters) at a single geometry and disposes the duplicates.

   Safe because campus code transforms meshes and mutates materials, but never edits the vertex data of
   these parametric geometries — the one exception (the animated ocean surface) is passed in `skip`.
   Disposing a geometry only releases its GPU buffers; three.js re-uploads on demand if it is ever drawn
   again, so a stale reference elsewhere cannot break rendering.

   Loaded before app.js by client/src/legacy/LegacyStage.tsx.
   ============================================================================= */
(function () {
  'use strict';

  const SHAREABLE = new Set([
    'BoxGeometry', 'BoxBufferGeometry', 'CylinderGeometry', 'CylinderBufferGeometry', 'SphereGeometry',
    'SphereBufferGeometry', 'ConeGeometry', 'ConeBufferGeometry', 'TorusGeometry', 'TorusBufferGeometry',
    'PlaneGeometry', 'PlaneBufferGeometry', 'CircleGeometry', 'CircleBufferGeometry', 'RingGeometry',
    'RingBufferGeometry', 'IcosahedronGeometry', 'OctahedronGeometry', 'DodecahedronGeometry',
    'TetrahedronGeometry', 'CapsuleGeometry'
  ]);

  function keyOf(g) {
    let params;
    try { params = JSON.stringify(g.parameters); } catch (e) { return null; }
    return g.type + '|' + params;
  }

  /**
   * Share identical parametric geometries under `root`.
   * @param {THREE.Object3D} root
   * @param {{ skip?: Set<THREE.BufferGeometry> }} [opts]
   * @returns {{ shared: number, distinct: number }}
   */
  function shareGeometries(root, opts) {
    const skip = (opts && opts.skip) || new Set();
    const cache = new Map();
    let shared = 0;
    root.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.geometry) return;
      const g = o.geometry;
      if (!g.parameters || !SHAREABLE.has(g.type) || skip.has(g)) return;
      if (g.userData && g.userData.dynamic) return;
      if (g.morphAttributes && Object.keys(g.morphAttributes).length) return;
      const key = keyOf(g);
      if (!key) return;
      const canonical = cache.get(key);
      if (!canonical) { cache.set(key, g); return; }
      if (canonical === g) return;
      o.geometry = canonical;
      g.dispose();
      shared++;
    });
    return { shared, distinct: cache.size };
  }

  /**
   * Z-fighting fix. Many campus surfaces were built in exactly the same plane as another (duplicate deck slabs,
   * the stand-up circle disc on the Zone D deck, rugs/mats/rings on floors, screens flush against walls). The
   * GPU cannot order coplanar fragments consistently, so they shimmer as the camera moves.
   *
   * For every visible, outward-facing axis-aligned face that is coplanar (within 3 mm) with another mesh's
   * face and overlaps it, the smaller surface (the overlay) gets a polygon offset that pulls it toward the
   * camera in depth only - nothing moves, walk heights and shadows are unchanged. Equal-size duplicates
   * resolve in creation order. Stacks (deck < disc < ring) get increasing levels. Affected materials are
   * cloned per level so meshes sharing them elsewhere are untouched.
   *
   * @returns {{ pairs: number, meshesOffset: number }}
   */
  function resolveCoplanarSurfaces(root, opts) {
    const exclude = (opts && opts.exclude) || new Set();
    const EPS = 0.003, MIN_OVERLAP = 0.02;
    const box = new THREE.Box3(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const faces = [];
    let order = 0;

    const quarter = a => { const r = Math.abs(a) % (Math.PI / 2); return r < 0.01 || Math.PI / 2 - r < 0.01; };
    // 'level' = top stays horizontal (any spin around the vertical axis, e.g. beach mats turned on the sand);
    // 'aligned' = every face is axis-aligned (needed for the vertical-face checks).
    const orientation = o => {
      o.getWorldQuaternion(q); e.setFromQuaternion(q);
      const level = quarter(e.x) && quarter(e.z);
      return { level, aligned: level && quarter(e.y) };
    };

    root.updateMatrixWorld(true);
    root.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry || exclude.has(o)) return;
      for (let p = o; p; p = p.parent) { if (!p.visible || exclude.has(p)) return; }
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || m.visible === false || (m.transparent && m.opacity < 0.2)) return;
      const orient = orientation(o);
      if (!orient.level) return;
      box.setFromObject(o);
      if (!isFinite(box.min.x)) return;
      const id = order++;
      const t = o.geometry.type;
      const solid = /Box/.test(t);
      const dx = box.max.x - box.min.x, dy = box.max.y - box.min.y, dz = box.max.z - box.min.z;
      const push = (axis, at, a0, a1, b0, b1, dir) => faces.push({ o, id, axis, at, a0, a1, b0, b1, dir, area: (a1 - a0) * (b1 - b0) });
      // Up-facing tops (floors, rugs, discs, table tops) - the surfaces people actually see
      if (solid || /Cylinder|Circle|Ring|Plane/.test(t) && dy < 0.01 || /Cylinder/.test(t)) push('y', box.max.y, box.min.x, box.max.x, box.min.z, box.max.z, 1);
      // Vertical faces (walls, screens flush on walls, signs) - only for fully axis-aligned meshes
      if (!orient.aligned) return;
      if (solid || dx < 0.01) { push('x', box.max.x, box.min.z, box.max.z, box.min.y, box.max.y, 1); if (solid) push('x', box.min.x, box.min.z, box.max.z, box.min.y, box.max.y, -1); }
      if (solid || dz < 0.01) { push('z', box.max.z, box.min.x, box.max.x, box.min.y, box.max.y, 1); if (solid) push('z', box.min.z, box.min.x, box.max.x, box.min.y, box.max.y, -1); }
    });

    // Level per mesh = how many larger coplanar surfaces it sits on (so stacks order correctly)
    const level = new Map();
    let pairs = 0;
    for (const axis of ['x', 'y', 'z']) {
      const list = faces.filter(f => f.axis === axis).sort((a, b) => a.at - b.at);
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length && list[j].at - list[i].at < EPS; j++) {
          const A = list[i], B = list[j];
          if (A.o === B.o) continue;
          // Thin planes (screens/decals) have no inherent facing in this test; boxes must face the same way.
          const thinA = !/Box/.test(A.o.geometry.type), thinB = !/Box/.test(B.o.geometry.type);
          if (!thinA && !thinB && A.dir !== B.dir) continue;
          const overlap = Math.max(0, Math.min(A.a1, B.a1) - Math.max(A.a0, B.a0)) * Math.max(0, Math.min(A.b1, B.b1) - Math.max(A.b0, B.b0));
          if (overlap < MIN_OVERLAP) continue;
          pairs++;
          // Overlay = smaller surface; equal sizes -> the later-created mesh draws on top
          const overlay = Math.abs(A.area - B.area) < 0.02 * Math.max(A.area, B.area) ? (A.id > B.id ? A : B) : (A.area < B.area ? A : B);
          level.set(overlay.o, (level.get(overlay.o) || 0) + 1);
        }
      }
    }

    const clones = new Map();
    level.forEach((lvl, mesh) => {
      if (mesh.userData.__zfixLevel === lvl) return; // already resolved by an earlier pass
      mesh.userData.__zfixLevel = lvl;
      const apply = mat => {
        const key = mat.uuid + ':' + lvl;
        let c = clones.get(key);
        if (!c) {
          c = mat.clone();
          c.polygonOffset = true;
          c.polygonOffsetFactor = -1 * lvl;
          c.polygonOffsetUnits = -4 * lvl;
          clones.set(key, c);
        }
        return c;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(apply) : apply(mesh.material);
    });
    return { pairs, meshesOffset: level.size };
  }

  /** Snapshot of what the scene holds, for diagnostics (window.SceneOptimizer.stats(scene, renderer)). */
  function stats(scene, renderer) {
    const geos = new Set(), mats = new Set();
    let meshes = 0;
    scene.traverse(o => {
      if (!o.isMesh && !o.isLine && !o.isPoints) return;
      meshes++;
      if (o.geometry) geos.add(o.geometry);
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m && mats.add(m));
    });
    return {
      meshes,
      geometries: geos.size,
      materials: mats.size,
      gpu: renderer ? { geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, calls: renderer.info.render.calls } : null,
      jsHeapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null
    };
  }

  window.SceneOptimizer = { shareGeometries, resolveCoplanarSurfaces, stats };
})();
