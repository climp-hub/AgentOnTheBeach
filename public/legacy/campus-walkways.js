/* =============================================================================
   Campus walkways.

   Two jobs:
   1. Designed walkways — the Research Lab Boardwalk (cafeteria deck -> Zone C entrance), replacing a
      1 m invisible "garden walkway" strip.
   2. Deck infill — every cell the walkable-surface model (VoxelCharacterSystem.heightAt) treats as deck but
      had no floor mesh under it gets a matching slab, so nobody walks on air. INFILL is generated from the
      campus walk map (scripts: walkmap audit) and merged into rectangles; regenerate it if decks change.

   Mirrors: public/voxel-characters.js heightAt() and src/physics/GroundDetection.ts ('walkway-east-garden').
   Loaded before app.js by client/src/legacy/LegacyStage.tsx; app.js calls window.buildCampusWalkways(ctx).
   ============================================================================= */
(function () {
  'use strict';

  /** [minX, maxX, minZ, maxZ, topY] — walkable deck cells that had no floor mesh (generated). */
  const INFILL = [
    [-14.5, 14.5, -32.5, -32, 2.8],
    [-14.5, -14, -32, -12, 2.8],
    [14, 14.5, -32, -16, 2.8],
    [-21, -14.5, -17, -16, 2.8],
    [-16, -14.5, -16, -12, 2.8],
    [-14, -13, -14, -12, 2.8],
    [-12, -9, -14, -12, 2.8],
    [3, 12, -14, -12, 2.8],
    [-13, -12, -12.5, -12, 2.8],
    [12, 13, -12.5, -12, 2.8],
    [-29, -24, -11, -10, 2.8],
    [-29, -28, -10, 1, 2.8],
    [-28, -17, 0, 1, 2.8],
    [-16.5, -16, 0, 3, 2.8],
    [16, 16.5, 0, 12.5, 2.8],
    [-24.5, -21.5, 1, 3, 2.8],
    [-16, 16, 12, 12.5, 2.8],
    [-16, -12, 18, 19, 2.5],
    [12, 13, 18, 19, 2.5],
    [-18, -15, 19, 22, 2.5],
    [15, 16, 20, 22, 2.5],
    [28, 31, 20, 21.5, 2.5],
    [16, 28, 20.5, 21.5, 2.5],
    [-15, -12, 21, 22, 2.5],
    [12, 15, 21, 22, 2.5]
  ];

  window.buildCampusWalkways = function buildCampusWalkways(ctx) {
    const { THREE, parent, mats } = ctx;
    const group = new THREE.Group();
    group.name = 'campus-walkways';

    const plankMat = mats.teak;
    const lowDeckMat = mats.pierWood || mats.teak;
    const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    const ledMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xfbbf24, emissiveIntensity: 0.9 });
    const seamMat = new THREE.MeshStandardMaterial({ color: 0x4a2c16, roughness: 0.9 });

    /* 1. Research Lab Boardwalk: x [24.0, 26.4], z [-8.0, 0.0], top y = 2.80 */
    const BW = { minX: 24.0, maxX: 26.4, minZ: -8.0, maxZ: 0.0, y: 2.8 };
    const bwW = BW.maxX - BW.minX, bwD = BW.maxZ - BW.minZ, bwCx = (BW.minX + BW.maxX) / 2, bwCz = (BW.minZ + BW.maxZ) / 2;
    const deck = box(bwW, 0.3, bwD, plankMat);
    deck.position.set(bwCx, BW.y - 0.15, bwCz);
    deck.castShadow = true;
    deck.receiveShadow = true;
    group.add(deck);

    // Plank seams (one instanced mesh)
    const seams = new THREE.InstancedMesh(new THREE.BoxGeometry(bwW - 0.06, 0.012, 0.025), seamMat, Math.floor(bwD / 0.4));
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < seams.count; i++) {
      m4.makeTranslation(bwCx, BW.y + 0.002, BW.minZ + 0.2 + i * 0.4);
      seams.setMatrixAt(i, m4);
    }
    seams.instanceMatrix.needsUpdate = true;
    group.add(seams);

    // Stilts
    [[24.2, -7.6], [26.2, -7.6], [24.2, -4.0], [26.2, -4.0], [24.2, -0.6], [26.2, -0.6]].forEach(([x, z]) => {
      const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, BW.y - 0.3, 8), mats.darkWood || mats.steel);
      stilt.position.set(x, (BW.y - 0.3) / 2, z);
      group.add(stilt);
    });

    // East railing (the west side opens onto the research meeting terrace at the same level)
    const railLen = 7.4, railCz = -4.3, railX = 26.5;
    const glass = box(0.05, 0.95, railLen, mats.glassRail);
    glass.position.set(railX, BW.y + 0.5, railCz);
    group.add(glass);
    const topRail = box(0.09, 0.06, railLen, mats.steel);
    topRail.position.set(railX, BW.y + 1.0, railCz);
    group.add(topRail);

    // Low bollard lights along the east edge (instanced)
    const bollards = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.07, 0.42, 10), ledMat, 4);
    [-7.0, -5.0, -3.0, -1.0].forEach((z, i) => {
      m4.makeTranslation(26.15, BW.y + 0.21, z);
      bollards.setMatrixAt(i, m4);
    });
    bollards.instanceMatrix.needsUpdate = true;
    group.add(bollards);

    // Two-tread step down onto the cafeteria deck (y 2.5) at the south end
    [[2.70, -0.25], [2.60, 0.1]].forEach(([top, z]) => {
      const tread = box(bwW, top - 2.5, 0.35, lowDeckMat);
      tread.position.set(bwCx, 2.5 + (top - 2.5) / 2, z);
      tread.receiveShadow = true;
      group.add(tread);
    });

    /* 2. Deck infill for walkable-but-unbuilt cells */
    INFILL.forEach(([minX, maxX, minZ, maxZ, y]) => {
      const slab = box(maxX - minX, 0.3, maxZ - minZ, y >= 2.75 ? plankMat : lowDeckMat);
      slab.position.set((minX + maxX) / 2, y - 0.15, (minZ + maxZ) / 2);
      slab.receiveShadow = true;
      group.add(slab);
    });

    parent.add(group);
    return { group, infillCount: INFILL.length };
  };
})();
