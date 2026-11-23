/**
 * ocean-worker.js — Web Worker for Ocean Wave Simulation & Normal Calculation
 * Project SELF / Agent on the Beach Architecture Optimization
 *
 * Offloads wave displacement math and surface normal generation from the main UI thread.
 * Uses zero-copy Transferable ArrayBuffers for zero GC overhead and smooth 60-120 FPS.
 */

let initialized = false;
let segsX = 64;
let segsY = 64;
let count = (segsX + 1) * (segsY + 1);
let uCoords = null;
let vCoords = null;

self.onmessage = function (e) {
  const data = e.data;
  if (!data) return;

  if (data.type === 'init') {
    segsX = data.segsX || 64;
    segsY = data.segsY || 64;
    const width = data.width || 500;
    const height = data.height || 500;
    const cols = segsX + 1;
    const rows = segsY + 1;
    count = cols * rows;

    uCoords = new Float32Array(count);
    vCoords = new Float32Array(count);

    let idx = 0;
    for (let r = 0; r < rows; r++) {
      const v = (0.5 - r / segsY) * height;
      for (let c = 0; c < cols; c++) {
        const u = (c / segsX - 0.5) * width;
        uCoords[idx] = u;
        vCoords[idx] = v;
        idx++;
      }
    }
    initialized = true;
    self.postMessage({ type: 'initialized', count: count });
    return;
  }

  if (data.type === 'compute') {
    if (!initialized || !data.posBuffer || !data.normBuffer) {
      return;
    }

    const time = data.time || 0;
    const posView = new Float32Array(data.posBuffer);
    const normView = new Float32Array(data.normBuffer);

    // Multi-harmonic ocean wave displacement & analytical normal evaluation
    for (let i = 0; i < count; i++) {
      const u = uCoords[i];
      const v = vCoords[i];

      // Wave harmonics
      const phase1 = u * 0.05 + time * 1.2;
      const phase2 = v * 0.05 + time * 0.8;
      const phase3 = (u + v) * 0.03 + time * 1.5;

      const z = Math.sin(phase1) * 0.35 + Math.cos(phase2) * 0.35 + Math.sin(phase3) * 0.12;
      posView[i * 3 + 2] = z;

      // Analytical surface normals: partial derivatives dz/du and dz/dv
      const dz_du = (Math.cos(phase1) * 0.35 * 0.05) + (Math.cos(phase3) * 0.12 * 0.03);
      const dz_dv = (-Math.sin(phase2) * 0.35 * 0.05) + (Math.cos(phase3) * 0.12 * 0.03);

      // Normal vector = (-dz/du, -dz/dv, 1) normalized
      const nx = -dz_du;
      const ny = -dz_dv;
      const nz = 1.0;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1.0;

      normView[i * 3] = nx / len;
      normView[i * 3 + 1] = ny / len;
      normView[i * 3 + 2] = nz / len;
    }

    // Zero-copy transfer back to the main thread
    self.postMessage(
      {
        type: 'result',
        time: time,
        posBuffer: data.posBuffer,
        normBuffer: data.normBuffer
      },
      [data.posBuffer, data.normBuffer]
    );
  }
};
