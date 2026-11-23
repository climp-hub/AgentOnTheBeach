/**
 * agent-physics-worker.js — Web Worker for Multi-Agent RVO Physics & Spatial Partitioning
 * Project SELF / Agent on the Beach Architecture Optimization
 *
 * Runs Reciprocal Velocity Obstacle (RVO) avoidance and spatial hashing off the main thread.
 * Eliminates O(N^2) loops from the 60-120 FPS animation cycle.
 */

// Spatial Hash Grid parameters
const CELL_SIZE = 4.0;

function hashKey(x, z) {
  const cx = Math.floor(x / CELL_SIZE);
  const cz = Math.floor(z / CELL_SIZE);
  return `${cx}_${cz}`;
}

self.onmessage = function (e) {
  const data = e.data;
  if (!data || data.type !== 'step' || !Array.isArray(data.agents)) {
    return;
  }

  const agents = data.agents;
  const n = agents.length;
  if (n === 0) {
    self.postMessage({ type: 'step_result', results: [] });
    return;
  }

  // 1. Build Spatial Hash Grid for O(1) neighbor lookups
  const grid = new Map();
  for (let i = 0; i < n; i++) {
    const a = agents[i];
    const key = hashKey(a.x, a.z);
    let cell = grid.get(key);
    if (!cell) {
      cell = [];
      grid.set(key, cell);
    }
    cell.push(i);
  }

  // 2. Perform RVO Collision Avoidance for all active agents
  const results = [];

  for (let i = 0; i < n; i++) {
    const me = agents[i];
    let steerX = me.targetX;
    let steerZ = me.targetZ;
    let isAvoidanceDeflected = false;
    let proximityWarning = false;

    if (me.isMoving) {
      const desiredDx = me.targetX - me.x;
      const desiredDz = me.targetZ - me.z;
      const desiredDist = Math.hypot(desiredDx, desiredDz);

      if (desiredDist > 0.08) {
        const mySpeed = me.speed || 2.2;
        const myVx = (desiredDx / desiredDist) * mySpeed;
        const myVz = (desiredDz / desiredDist) * mySpeed;

        let avoidOffsetX = 0;
        let avoidOffsetZ = 0;

        // Query neighbor cells in 3x3 grid
        const cx = Math.floor(me.x / CELL_SIZE);
        const cz = Math.floor(me.z / CELL_SIZE);

        for (let ox = -1; ox <= 1; ox++) {
          for (let oz = -1; oz <= 1; oz++) {
            const key = `${cx + ox}_${cz + oz}`;
            const cell = grid.get(key);
            if (!cell) continue;

            for (let k = 0; k < cell.length; k++) {
              const otherIdx = cell[k];
              if (otherIdx === i) continue;
              const other = agents[otherIdx];

              const dx = other.x - me.x;
              const dz = other.z - me.z;
              const dist = Math.hypot(dx, dz);

              if (dist < 0.85) {
                proximityWarning = true;
              }

              if (dist > 4.0 || dist < 1e-4) continue;

              // Compute other agent velocity
              let otherVx = 0;
              let otherVz = 0;
              if (other.isMoving) {
                const oDx = other.targetX - other.x;
                const oDz = other.targetZ - other.z;
                const oDist = Math.hypot(oDx, oDz);
                if (oDist > 0.05) {
                  const oSpeed = other.speed || 2.2;
                  otherVx = (oDx / oDist) * oSpeed;
                  otherVz = (oDz / oDist) * oSpeed;
                }
              }

              // Relative velocity
              const relVx = myVx - otherVx;
              const relVz = myVz - otherVz;
              const dot = relVx * dx + relVz * dz;

              if (dot > 0) {
                const relSpeedSq = relVx * relVx + relVz * relVz;
                const tc = relSpeedSq > 1e-4 ? dot / relSpeedSq : 0;
                if (tc > 0 && tc < 2.5) {
                  const closeDist = Math.hypot(dx - relVx * tc, dz - relVz * tc);
                  if (closeDist < 0.85) {
                    proximityWarning = true;
                    isAvoidanceDeflected = true;
                    // Right-hand passing bias normal (-dz, dx) normalized
                    const rightNx = -dz / dist;
                    const rightNz = dx / dist;
                    const urgency = Math.min(2.0, (4.0 - dist) / 1.5);
                    avoidOffsetX += rightNx * 0.65 * urgency;
                    avoidOffsetZ += rightNz * 0.65 * urgency;
                  }
                }
              }
            }
          }
        }

        if (isAvoidanceDeflected) {
          steerX += avoidOffsetX;
          steerZ += avoidOffsetZ;
        }
      }
    }

    results.push({
      id: me.id,
      steerX: steerX,
      steerZ: steerZ,
      isAvoidanceDeflected: isAvoidanceDeflected,
      proximityWarning: proximityWarning
    });
  }

  self.postMessage({
    type: 'step_result',
    results: results
  });
};
