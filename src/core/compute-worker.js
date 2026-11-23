/**
 * compute-worker.js — Node.js Worker Thread Script
 * Project SELF / Agent on the Beach Architecture Optimization
 *
 * Runs CPU-heavy tasks in parallel worker threads off the main Node.js event loop:
 * - State delta computation
 * - Deep object comparison and diffing
 * - Regex and security audit scanning
 * - Spatial distance and graph calculations
 */

const { parentPort } = require('worker_threads');

if (parentPort) {
  parentPort.on('message', async (job) => {
    const { id, type, payload } = job;
    try {
      let result = null;

      switch (type) {
        case 'COMPUTE_STATE_DELTA': {
          // Computes delta changes between previous and current state snapshots
          const { prev, current } = payload;
          const diff = {};
          if (!prev) {
            result = current;
          } else {
            for (const key of Object.keys(current || {})) {
              if (JSON.stringify(prev[key]) !== JSON.stringify(current[key])) {
                diff[key] = current[key];
              }
            }
            result = diff;
          }
          break;
        }

        case 'REGEX_AUDIT_SCAN': {
          // Parallel pattern scanning across text buffers
          const { text, patterns } = payload;
          const matches = [];
          if (text && Array.isArray(patterns)) {
            for (const p of patterns) {
              const regex = new RegExp(p.pattern, p.flags || 'g');
              let match;
              while ((match = regex.exec(text)) !== null) {
                matches.push({
                  patternName: p.name,
                  index: match.index,
                  match: match[0]
                });
                if (!regex.global) break;
              }
            }
          }
          result = matches;
          break;
        }

        case 'SPATIAL_CLUSTER_ANALYSIS': {
          // Analyzes agent density clusters and proximity graphs
          const { points, threshold } = payload;
          const distThresh = threshold || 3.0;
          const clusters = [];
          const visited = new Set();

          for (let i = 0; i < (points || []).length; i++) {
            if (visited.has(i)) continue;
            const cluster = [points[i].id];
            visited.add(i);

            for (let j = i + 1; j < points.length; j++) {
              if (visited.has(j)) continue;
              const dx = points[i].x - points[j].x;
              const dz = points[i].z - points[j].z;
              if (Math.hypot(dx, dz) <= distThresh) {
                visited.add(j);
                cluster.push(points[j].id);
              }
            }
            if (cluster.length > 1) {
              clusters.push(cluster);
            }
          }
          result = clusters;
          break;
        }

        default:
          throw new Error(`Unknown compute task type: ${type}`);
      }

      parentPort.postMessage({ id, success: true, result });
    } catch (err) {
      parentPort.postMessage({ id, success: false, error: err.message || String(err) });
    }
  });
}
