# Performance Audit

**Audit date:** 2026-11-08 · **Method:** latency measured against the running dev server (read-only GETs, loopback, two samples each), CLI timing, static analysis of loops, timers and allocations. **Not measured:** browser frame time, GPU load, browser heap growth, server RSS over time. These need a real browser session and are listed as follow-ups.

## 1. Measured results

### 1.1 API latency (dev server, live data, loopback)
| Endpoint | Try 1 | Try 2 | Payload | Polled by UI |
|---|---|---|---|---|
| `GET /api/status` | 1.2 ms | 0.7 ms | 240 B | — |
| `GET /api/agents` | 0.8 ms | 0.9 ms | 24 KB | **every 3 s** per tab |
| `GET /api/models` | 2.0 ms | 1.2 ms | 2 KB | — |
| `GET /api/integrations` | **1,035 ms** | **1,186 ms** | 1.3 KB | every 30 s per tab |
| `GET /api/connections` | **11,542 ms** | **8,146 ms** | 46 KB (42 KB is the OpenCode model list) | on Settings Center open |

### 1.2 External CLI latency
| Command | Samples (ms) | Configured timeout |
|---|---|---|
| `agy models` | 2,762 · 2,649 · 2,822 · 2,803 · 2,742 | 3,500 ms (BUG-014) |

At roughly 80% of its timeout budget, any CPU contention (tests, builds, the 3D scene) pushes the probe over the limit. That causes the auth-status flapping.

### 1.3 Test suite timing (per suite, sequential)
Total wall time is about 4 minutes. The slowest suites are `phaseNative_auth` 71 s, `phaseL_integration_lifecycle` 50 s, `phaseS0_provider_connection` 37 s and `phaseK` 24 s, and they're dominated by live CLI probes and timeouts.

## 2. Backend analysis

| Area | Observation | Impact | Ref |
|---|---|---|---|
| Provider probes | Serial `exec` of CLIs per request, with no cross-request snapshot reuse during refresh | 8–11 s endpoint; a process spawn storm with several tabs | BUG-018 |
| Autonomous tick | `setInterval(3000)`: for each agent, `taskBoard.getAllTasks().filter(...)`, so O(agents × tasks) | Negligible today (12 agents); scales quadratically | — |
| Persistence | Synchronous `writeFileSync` of whole JSON documents on each mutation (`tasks.json`, `engagements.json` ≈ 148 KB, `hiring_records.json` ≈ 150 KB) | Blocks the event loop per write; grows with history and has no compaction | BUG-012 |
| Event buffers | `recentEvents` capped; WS replay buffer capped at 500 | Bounded ✔ | — |
| Terminal buffers | 100 KB per session, 5 min idle timeout | Bounded ✔ | — |
| Timers | 3 backend intervals, 2 with `unref()`; no shutdown path | Leaks only across engine instances in one process (tests) | BUG-022 |

## 3. Frontend analysis (static)

| Area | Observation | Suspected impact |
|---|---|---|
| Polling | 5 `setInterval` loops: agents 3 s, proposals 8 s, integrations and budget 30 s, terminal 1.2 s (while open), auth verify | About 20 requests/min per tab plus full DOM re-render of the roster every 3 s. Duplicates data already pushed over the WS. |
| Render loop | A single rAF; per frame it recomputes 4,225 ocean vertices plus `computeVertexNormals()` on the CPU | Probably under 1 ms per frame on desktop, more on low-end devices. A candidate for a vertex shader. |
| Renderer | `antialias: true`, `PCFSoftShadowMap`, adaptive `getOptimalPixelRatio()` | Shadow cost scales with the number of shadow-casting meshes (not measured) |
| Disposal | `index.html`: 399 `new THREE.*`, 0 `.dispose()`; `voxel-characters.js` disposes characters | Suspected GPU memory leak when desks and props are rebuilt on hire or fire |
| Listeners | 13 added, 0 removed | Mostly global, one-time listeners, so likely fine. Verify that none are added per render. |

## 4. Recommendations (ordered by value per effort)
1. Make `/api/connections` and `/api/integrations` serve a cached snapshot, probe in parallel and refresh in the background (BUG-018). Expected: about 10 s → under 50 ms for a cached response.
2. Replace the 3 s `/api/agents` poll with the existing WS event stream (vitals/status deltas), keeping a slow (60 s) reconciliation poll.
3. Make the Antigravity probe timeout adaptive, or treat a timeout as "unknown" (BUG-014).
4. Atomic, debounced persistence writes, coalescing bursts per file (BUG-012).
5. Browser profiling session (follow-up): frame-time histogram, a heap snapshot before and after 10 hire/fire cycles, and WS message rate over 10 minutes. This produces the measured baseline the brief asks for.
