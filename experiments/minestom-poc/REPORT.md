# Minestom World Backend — Feasibility Report

**Recommendation: NO-GO.** Keep the current Three.js world management. Minestom works as a standalone world service, and every completion criterion of the experiment was met. But it brings no measured benefit that the existing stack can't reach for far less cost, and it adds a second runtime, a game-protocol listener and a synchronization layer to maintain. Details and revisit conditions are in [§10](#10-recommendation).

Experiment date: 2026-11-08 · Branch: `feature/agent-office-workplace-overhaul` · Isolated under `experiments/minestom-poc/`. No production code, APIs, authentication, scheduling or rendering were changed.

---

## 1. Architecture

```
 Existing Agent Office (unchanged, authoritative)        Experimental Minestom service (POC, loopback only)
 ┌─────────────────────────────────────────────┐        ┌───────────────────────────────────────────────────┐
 │ Node backend: Ava + agents, WorkdayScheduler,│        │ JVM (Java 25)                                     │
 │ TaskBoard, auth, providers, Command Center   │  none  │  Minestom 2026.10.07-26.2                         │
 │ (no connection to the POC)                   │◄─ ─ ─ ►│   • 1 InstanceContainer (flat test world)         │
 └─────────────────────────────────────────────┘        │   • N synthetic entities, stable IDs              │
                                                         │   • 20 TPS movement task (2 waypoints)            │
 public/index.html (production scene, unchanged)         │   • lifecycle from Minestom's event bus           │
                                                         │  CoordinateMapper  (Minestom frame → AO frame)    │
                                                         │  EntityStateAdapter (read-only HTTP + SSE)       │
                                                         │   127.0.0.1:8790  /health /entities /events      │
                                                         │   127.0.0.1:25566 game-protocol listener (unused)│
                                                         └──────────────────────┬────────────────────────────┘
                                                                                │ {id, x, y, z, rotationY, activity}
                                                                                │ epoch:seq IDs, replay, resync
                                                         ┌──────────────────────▼────────────────────────────┐
                                                         │ POC Three.js client (experiments/.../client)      │
                                                         │  loads PRODUCTION /vendor/three.min.js (r128) and │
                                                         │  /voxel-characters.js read-only; drives them via  │
                                                         │  createOrUpdateCharacter / setTargetPosition /    │
                                                         │  setTargetRotation / update — no renderer changes │
                                                         └───────────────────────────────────────────────────┘
```

Responsibility split, as required: Minestom owns only world instances, entity lifecycle, IDs, positions, orientation and spatial events. It holds no agent intelligence, scheduling, tasks or enterprise data. The adapter has **no mutating endpoints**, so nothing in the POC can modify enterprise records or agent assignments.

## 2. Files created

All files are new and untracked, under `experiments/minestom-poc/`:

| File | Purpose |
|---|---|
| `server/pom.xml` | Maven build; one third-party dependency (Minestom) |
| `server/src/main/java/agentoffice/poc/PocServer.java` | World, entities, movement, lifecycle events, metrics |
| `server/src/main/java/agentoffice/poc/CoordinateMapper.java` | The only Minestom↔Agent Office frame conversion |
| `server/src/main/java/agentoffice/poc/EntityStateAdapter.java` | Loopback-only read-only HTTP + SSE adapter, replay/resync |
| `server/src/main/java/agentoffice/poc/SelfTest.java` | Dependency-free checks (21) for conversion and stable IDs |
| `client/index.html` | Independent Three.js test client (modes: `minestom`, `local`, `local&stepped=1`) |
| `bench/run-bench.mjs` | Repeatable benchmark + resilience checks (Node built-ins, repo `ws`, cached Chromium) |
| `bench/summarize.mjs` | Aggregation: median · max · CV across repetitions + anomaly scan |
| `scripts/verify_licenses.py` | Reads every resolved dependency's license from its POM |
| `run-poc.sh` | Build, self-test, start |
| `.gitignore` | Ignores `server/target/` |
| `results/benchmark-results.json` | **Raw full-benchmark output (unmodified)** |
| `results/benchmark-summary.md` / `.json` | Generated aggregates and anomaly list |
| `results/minestom-mode-n10.png`, `local-mode-n10.png`, `recovery-after-restart.png` | Full-run screenshots |
| `results/smoke-test-results.json`, `smoke-test-recovery-after-restart.png` | Earlier 1-rep/N=1/3 s smoke run, kept separately and **not used for any figure below** |

## 3. Minestom version and license verification

- **Version:** `net.minestom:minestom:2026.10.07-26.2`, the `<latest>`/`<release>` on Maven Central at test time (published 2026-10-07). Repository `Minestom/Minestom`: not archived, last push 2026-11-01.
- **Java:** Gradle module metadata declares `org.gradle.jvm.version = 25`, and the docs state "minimum Java version of 25". Host: OpenJDK 25.0.4.1 (Microsoft build), Maven 3.9.16.
- **Licenses:** all 25 resolved artifacts were read from their actual POMs (`scripts/verify_licenses.py`, which follows parent POMs):
  - **Apache-2.0:** minestom, minestom data, gson, fastutil, jctools (×2), jetbrains annotations, jspecify, error_prone_annotations, auto-service-annotations.
  - **MIT:** adventure (×10), kyori option and ansi, flare (×2), slf4j-api.
  - **No copyleft or unknown licenses.**
- **Proprietary content check:**
  - `net.minestom:data` contains 74 JSON registry files (17.7 MB uncompressed) and 2 small classes. It has no textures, sounds or game code, and its declared license is Apache-2.0. Its content is *generated from* the vanilla game's registries (block, item and entity identifiers). That is legal and widely distributed, but it is still game-derived data that Agent Office would ship for no product reason.
  - The core jar contains no image or audio assets.
  - Nothing branded, and no blocks or chunks, reach the renderer (§5).
- **Footprint:** 30 MB of runtime jars. Build tooling used only standard Apache Maven plugins (compiler, dependency).

## 4. Build and execution

```bash
# Requirements: Java 25+, Maven 3.9+. Fetches Minestom from Maven Central on first build.
cd experiments/minestom-poc
./run-poc.sh 10          # build + SelfTest (21 checks) + start with 10 synthetic agents
# open http://127.0.0.1:8790/            Minestom-driven client (production character renderer)
# curl http://127.0.0.1:8790/entities    snapshot      curl -N http://127.0.0.1:8790/events   SSE stream
# curl http://127.0.0.1:8790/metrics     JVM/process/tick metrics

# Benchmark (≈8 min; needs the cached Chromium in ~/.cache/ms-playwright or CHROME_BIN)
node bench/run-bench.mjs --counts 1,10,50 --reps 3 --window 10
node bench/summarize.mjs
```

Configuration: `POC_ENTITIES`, `POC_HTTP_PORT` (8790), `POC_GAME_PORT` (25566), `POC_BIND` (127.0.0.1; any non-loopback address is refused at startup).

## 5. Demonstration results (completion criteria)

| Criterion | Result | Evidence |
|---|---|---|
| Minestom starts independently | ✅ Ready in 2.85–2.88 s median (process start → ready) | §7 table A |
| Synthetic entity created and moved | ✅ N = 1/10/50 created in 122/144/153 ms. Moves desk ⇄ lounge at 1.37–1.39 m/s measured, with a 2 s dwell | Table A, table C walking speed |
| Stable entity ID | ✅ `poc-agent-NNN` → UUID v3 derived from the stable ID; identical across restarts (SelfTest) | Crash test: same IDs re-bound, 10 characters, 0 duplicates |
| Position and orientation | ✅ Yaw convention measured (`yaw 0 → +Z`, `yaw 90 → −X`); `rotationY = −yaw·π/180` verified against Minestom's own `Pos.direction()` (21/21 checks) | `SelfTest` |
| Structured lifecycle and movement events | ✅ `entity.spawned` / `entity.removed` from Minestom's `EntitySpawnEvent` / `RemoveEntityFromInstanceEvent`; `entity.arrived`; batched `world.tick` | SSE stream |
| State reaches the adapter | ✅ 20.0 ticks/s in every run, 0 sequence gaps, 0 ticks missing entities | Table B |
| Separate Three.js client renders smooth movement | ✅ Production characters, 0 frames with a > 0.5 m jump, speed CV 0.11–0.20 | Table C, screenshots |
| Voxel/world representation never reaches the renderer | ✅ Every tick payload in every run contained only `id, x, y, z, rotationY, activity` (allowlist check: 0 violations). The snapshot adds `worldEntityId` and `uuid` for diagnostics only | Bench allowlist check |
| Existing app could consume it without renderer changes | ✅ The client drives the unmodified production `VoxelCharacterSystem` API | `client/index.html` |

## 6. Benchmark methodology

- **Host:** 4 vCPU AMD EPYC 7763, 16 GB RAM, Linux 6.8 (Codespace). The OS was shared with VS Code; no other benchmarks ran.
- **Design:** 3 repetitions × N ∈ {1, 10, 50} × 10 s measurement windows, after a 1.5 s settle. Each repetition starts a **fresh JVM**. Raw data is in `results/benchmark-results.json`. Cells report **median · max · CV across repetitions**. Latency and per-frame figures are percentiles of the raw samples within each run.
- **Workloads are equivalent across modes:** the same waypoints, 2 s dwell, client page, production character code and render loop. Only the position source differs:
  - **C, Minestom:** positions stream from the server over SSE.
  - **D, existing:** the destination is assigned to `targetPos` in the browser, exactly as `public/index.html:6751` does.
  - **E, control:** the browser advances `targetPos` at a constant 1.4 m/s, the same movement model the POC server uses, with no server. This isolates "movement model" from "world backend".
- **Backend is measured separately from rendering:**
  - Table A is the JVM alone, read from `/proc` (CPU, RSS) and JVM metrics.
  - Table B is a raw Node SSE consumer, with no browser running.
  - Tables C–E are the browser; main-thread CPU comes from the DevTools `Performance.getMetrics` `TaskDuration`.
- **Latency:** the server stamps `serverTimeUs` from the wall clock, and the consumer compares it with its own wall clock. Both run on the same host and clock; this is local IPC latency, not network latency.
- **Rendering:** headless Chromium 156 with **SwiftShader software WebGL**. FPS and whole-Chrome CPU are dominated by software rasterization and are **not representative of a GPU desktop**; only compare them between modes.

## 7. Results (measured)

Values are median across 3 repetitions [max]. The full tables with CV are in `results/benchmark-summary.md`.

**A. Minestom server (JVM), backend only**

| Metric | N=1 | N=10 | N=50 |
|---|---|---|---|
| Process start → ready | 2873 ms [3288] | 2883 ms [2983] | 2853 ms [3254] |
| Entity creation (all N) | 122 ms [163] | 144 ms [145] | 153 ms [181] |
| CPU, steady state with 1 browser client (% of one core) | 7.3 % [7.3] | 7.2 % [7.4] | 7.4 % [8.4] |
| CPU, first window after start with 1 SSE consumer | 8.4 % [9.2] | 13.4 % [13.8] | 16.5 % [17.5] |
| RSS | 212 MB [218] | 236 MB [250] | 267 MB [284] |
| JVM heap used | 78.5 MB | 86.9 MB | 127 MB |
| Avg server tick | 1.75 ms | 1.70 ms | 1.74 ms |
| Max server tick | 90.7 ms [96.0] | 75.6 ms [82.3] | 63.7 ms [89.3] |

**B. Adapter delivery (raw SSE consumer, no rendering)**

| Metric | N=1 | N=10 | N=50 |
|---|---|---|---|
| Ticks/s | 20.0 | 20.0 | 20.0 |
| Latency p50 / p95 | 0.47 / 1.67 ms | 0.47 / 0.91 ms | 0.57 / 1.22 ms |
| Latency max | 13.4 ms [28.3] | 4.5 ms [16.1] | 40.2 ms [40.8] |
| Bandwidth | 5.1 KB/s | 21.6 KB/s | 96.1 KB/s |
| Dropped updates (sequence gaps, incomplete ticks) | 0 | 0 | 0 |

**C–E. Three.js client (same page, same production characters)**

| Metric (N=50) | C Minestom | D Existing | E Control (stepped, no server) |
|---|---|---|---|
| Renderer entity creation | 36.1 ms | 38.4 ms | 24.8 ms |
| Character update per frame (mean) | 0.53 ms | 0.54 ms | 0.47 ms |
| Main-thread CPU (% of one core) | 13.5 % | 13.0 % | 13.2 % |
| FPS (software GL) | 12.6 | 12.0 | 12.7 |
| Server → render-thread latency p50 / p95 | 0.88 / 8.38 ms | n/a (no network path) | n/a |
| Walking speed mean (CV) | 1.39 m/s (0.11) | 12.8 m/s (1.17) | 1.35 m/s (0.11) |
| Max single-frame step / frames > 0.5 m | 0.22 m / 0 | 5.77 m / 25 | 0.17 m / 0 |

At N=1 and N=10 the same pattern holds (`benchmark-summary.md` §C–E). Main-thread CPU is within about 0.6 points between modes, and the per-frame update cost is identical to two decimals.

**Resilience (N=10, single run)**
- **Resume:** reconnecting with `Last-Event-ID` after 1 s replayed 20 events with 0 gaps.
- **Stale epoch:** a resume from an old epoch produced `resync_required (epoch_mismatch)` followed by a fresh snapshot.
- **Hard failure:** `kill -9` with a browser attached. The browser made 3 reconnect attempts while the server was down. It resynchronized **543 ms after the restarted server became ready** and showed 10 characters with **0 duplicates**. The total outage of 6.6 s is mostly the deliberate 2 s wait plus about 2.9 s JVM startup.

## 8. Resource consumption

| | Existing Three.js architecture | Minestom architecture |
|---|---|---|
| Extra server processes | None: positions are computed in each browser | +1 JVM: **212–267 MB RSS** (medians per N; all 9 runs 211–284 MB), 79–127 MB heap at N=1–50 |
| Extra server CPU | None | **≈7.2–7.4 % of one core** steady state at ≤ 50 entities, 20 TPS (medians per N; all 9 runs 6.7–8.4 %) |
| Startup | n/a | **≈2.9 s** per start or restart |
| Network | No position traffic | 5 / 22 / 96 KB/s per client at N = 1 / 10 / 50 (full-state JSON at 20 Hz) |
| Browser | Baseline | Equal within measurement noise (table C vs D/E) |
| Disk / dependencies | 0 | 30 MB of jars, Java 25 + Maven toolchain, 25 artifacts to track |

## 9. Comparison and architecture/security review

### Required comparison

| Measurement | Existing Three.js | Minestom POC |
|---|---|---|
| Entity creation | Renderer: 5.6 / 12.1 / 38.4 ms (N=1/10/50), no server step | Server 122 / 144 / 153 ms + renderer 4.2 / 17.1 / 36.1 ms |
| Position update latency | No network hop: the target is set and consumed in the same browser frame. This is by construction (code path), **not measured** | 0.47–0.57 ms p50 to a raw consumer; 0.88–1.00 ms p50 and 6.0–8.4 ms p95 to the render thread |
| Entity synchronization | **None.** Each browser simulates positions independently from agent status, so two viewers can disagree (architectural fact, verified in source) | Authoritative at 20 Hz: 0 gaps, 0 incomplete ticks, replay on resume, resync on restart |
| CPU usage | Browser main thread 4.7 / 8.8 / 13.0 % | Browser 5.3 / 8.4 / 13.5 %, **plus** JVM ≈7.2–7.4 % of a core |
| Memory usage | JS heap 4.5–21.9 MB; no server | JS heap 4.3–9.7 MB **plus** JVM 212–267 MB RSS |
| Operational complexity | One Node service | Adds a Java 25 runtime, a Maven build, a second deployable, a second health and restart path, a second log/metric stream, and a game-protocol port to firewall |
| Integration complexity | n/a (current) | Requires a coordinate mapper, an ID mapping, a sync protocol and a reconciliation layer between Node business state and Minestom world state. Pathfinding and collision would require mirroring furniture as blocks (§9 review) |

The JS-heap difference at N=50 (9.7 vs 21.9 MB, CV 35 %) is a test-client artefact: local mode allocates a `Vector3` per entity per frame, and a heap snapshot depends on GC timing. **It is not a Minestom benefit.**

### Architecture and security review

- **Entity ID mapping:** this works. The stable business ID is the identity, the Minestom UUID is derived from it, and the integer `worldEntityId` is never used for identity. In production the Node backend would have to stay the only issuer of IDs.
- **Coordinate conversion:** solved by one tested class, but it is a permanent translation layer (axis/yaw sign, vertical offset 1.0 → 2.8 m). Any drift between the two frames would be a silent bug class that doesn't exist today.
- **Position ownership:** today, positions are owned by each browser and derived from business state (routines, status) owned by Node. Moving ownership into Minestom creates a **split brain**: Node decides *where* an agent should go, Minestom decides *where it is*, and every routine change needs a cross-service command plus acknowledgement.
- **Synchronization frequency:** 20 Hz full state costs 96 KB/s per client at 50 entities. That's acceptable on loopback, but a real deployment would need deltas or a lower rate. The data the renderer actually needs is a destination per routine change, roughly 0.1 Hz.
- **Event ordering:** a monotonic `seq` per epoch, with replay and resync, was verified. It mirrors the existing `ws.ts` design, which already provides the same guarantees.
- **Disconnection and reconnection:** verified (§7). The same behaviour already exists in `src/server/ws.ts`.
- **Failure and recovery:** a restart takes about 2.9 s of JVM boot. Minestom keeps no state across restarts, so positions reset to spawn unless Node re-seeds them, which is another reconciliation path.
- **Network exposure:**
  - The adapter refuses any non-loopback bind.
  - Minestom also opens a **game-protocol listener** that the POC doesn't need; it was bound to 127.0.0.1:25566 and nothing connected to it.
  - In production this port is attack surface for no benefit. It would have to be disabled or firewalled, and the POC did not test whether it can be disabled.
- **Authentication between services:** the adapter is read-only and loopback-only, so no auth was needed for the POC. A real integration needs mutating calls (spawn, move, despawn) from Node into the JVM. That means a new service credential, issuance, rotation and audit, and it would have to fit the existing executive-grant and permission model.
- **Resource overhead:** measured in §8. This is a fixed cost of about 210 MB RSS plus 7 % of a core before any feature value.
- **Is a second world engine justified?** No, as detailed in §10.

## 10. Recommendation

**NO-GO: retain the current Three.js architecture.**

**Measured evidence**
- **No renderer benefit:** with identical workloads, the Three.js client cost is the same whether positions come from Minestom (C) or from the browser (D, E): 13.5 vs 13.0 vs 13.2 % main-thread CPU, and 0.53 vs 0.54 vs 0.47 ms per-frame update at N=50.
- **The smoothness gain isn't Minestom's.** The Minestom-driven client walked smoothly (1.39 m/s, 0 jumps). The existing approach showed 24–36 frames per run with jumps over 0.5 m, up to 5.77 m. But the control mode E, a browser-only constant-speed target with no server, matches Minestom exactly (1.35 m/s, CV 0.11, 0 jumps). The gain comes from the movement model, which the existing client can adopt in a few lines.
- **Fixed overhead with no offsetting benefit:**
  - an extra 212–267 MB RSS and about 7 % of a core;
  - about 2.9 s startup per restart;
  - 5–96 KB/s per client;
  - a Java 25 toolchain and 25 more artifacts (30 MB);
  - a game-protocol listener to lock down.
- **Minestom's real strengths go unused:**
  - its block world, chunk management and block-based physics and pathfinding;
  - compatibility with game clients over its native protocol.
  - The Agent Office world is not block-based and must never be rendered as one. Collision or pathfinding would require mirroring furniture as blocks, a second representation of the world kept in sync with the first.
  - What the POC actually used (entity lifecycle, a 20 Hz tick, teleport, events) takes about 100 lines of TypeScript in the existing Node backend.
- **Synchronization is a real gap, but Minestom isn't needed to close it.** The only real capability gap the POC exposed is that the existing app has no authoritative, shared position state. The server-side `WorkplaceActivityStateMachine` already tracks `targetPosition`, and `src/server/ws.ts` already provides epoch/seq/replay/resync. Publishing destination changes over that existing channel would close the gap with no new runtime.

**Additional maintenance cost if adopted:** a second language runtime and build, a version-pinning burden (Minestom releases roughly monthly, tied to game-protocol versions), cross-service authentication, a coordinate and ID mapping layer, split-brain reconciliation, and game-derived registry data shipped in the product.

**Revisit, possibly as a CONDITIONAL GO, only if all of these become real requirements:**
1. **Concurrent viewers need one shared world state:** many simultaneous viewers must see identical, authoritative positions, and the existing Node + WebSocket approach measurably fails to provide it.
2. **Server-side spatial work becomes a measured bottleneck in Node:** server-side collision, pathfinding or spatial queries over a block-compatible representation, at hundreds of entities or more.
3. **The game-protocol listener can be disabled:** demonstrated, so the service has no game-protocol attack surface.

**Side finding, outside this POC's scope, no change made:** the existing client assigns far destinations directly to `targetPos`, and the production character uses an exponential lerp (`deltaTime × 4`). That makes agents dash at up to 12.8 m/s on average, with single-frame jumps up to 5.77 m when frames are slow (40 % of a 14.4 m walk in one clamped 0.1 s frame). On a 60 FPS GPU desktop the first-frame step on the same walk would still be about 0.96 m (by calculation, not measured). Control mode E shows that constant-speed target stepping removes this. It's worth a separate, explicitly approved production fix.

## 11. Limitations

- **Software rendering:** FPS and whole-Chrome CPU come from software rendering. GPU-desktop rendering was not measured.
- **Same-host latency:** all latency is loopback on one host; real network latency was not measured.
- **Existing-app latency and sync:** these are architectural assessments from source (`public/index.html`, `src/server/ws.ts`), not measurements. The production server was deliberately not started, because its autonomous loops could trigger paid provider calls under the current routing configuration.
- **Max tick includes warm-up:** "Max server tick" (60–96 ms) and "max movement task" (≈22–26 ms) are process-lifetime maxima that include JIT warm-up. Averages were 1.6–1.8 ms per tick; no in-window p95 tick time was captured.
- **Server CPU, first window:** includes post-start warm-up. The browser-client window figures (7.2–7.4 %) are the steady-state values.
- **Small sample:** only 3 repetitions per count, so the CVs are indicative. Some within-run maxima vary widely (e.g. SSE latency max CV 87 % at N=10).
- **Single resilience run:** the resilience checks ran once, at N=10.
- **Untested Minestom areas:** player connections, pathfinding (`EntityCreature` navigator) and chunk unloading were not exercised. Neither was disabling the game-protocol listener.
- **Possible Minestom tuning:** the JVM ran with default settings, so RSS might drop with heap tuning (not measured).
