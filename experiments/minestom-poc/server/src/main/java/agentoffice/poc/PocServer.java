package agentoffice.poc;

import net.minestom.server.MinecraftServer;
import net.minestom.server.coordinate.Pos;
import net.minestom.server.entity.Entity;
import net.minestom.server.entity.EntityType;
import net.minestom.server.event.GlobalEventHandler;
import net.minestom.server.event.entity.EntitySpawnEvent;
import net.minestom.server.event.instance.RemoveEntityFromInstanceEvent;
import net.minestom.server.event.server.ServerTickMonitorEvent;
import net.minestom.server.instance.InstanceContainer;
import net.minestom.server.instance.block.Block;
import net.minestom.server.timer.TaskSchedule;

import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Minestom world-backend feasibility POC.
 *
 * Owns ONLY world mechanics for synthetic entities: one isolated world instance, entity lifecycle,
 * stable IDs, positions/orientation and two-waypoint movement. It holds no agent intelligence,
 * scheduling, tasks or enterprise data, and exposes no mutating API.
 *
 * Configuration (env): POC_ENTITIES (default 1), POC_HTTP_PORT (8790), POC_GAME_PORT (25566),
 * POC_BIND (127.0.0.1; non-loopback is refused), POC_REPO_ROOT (default ../../.. from server/).
 */
public final class PocServer {
    static final double WALK_SPEED_MPS = 1.4;   // metres per second
    static final long DWELL_MS = 2000;          // pause at each waypoint
    static final int TPS = 20;

    /** Agent Office frame waypoints: a desk approach point and a lounge point (metres). */
    static final double[] WAYPOINT_A = {-6.0, CoordinateMapper.AO_FLOOR_Y, 2.0};
    static final double[] WAYPOINT_B = {6.0, CoordinateMapper.AO_FLOOR_Y, 10.0};
    static final double LANE_SPACING = 1.2;

    static final class SyntheticAgent {
        final String stableId;
        final UUID uuid;
        final Entity entity;
        final double[][] waypoints;
        int targetIndex = 1;
        String activity = "working";
        long dwellUntilMs;

        SyntheticAgent(String stableId, Entity entity, double[][] waypoints) {
            this.stableId = stableId;
            this.uuid = entity.getUuid();
            this.entity = entity;
            this.waypoints = waypoints;
        }
    }

    private static final Map<UUID, SyntheticAgent> AGENTS = new ConcurrentHashMap<>();
    private static volatile double lastTickMs, maxTickMs, lastMovementTaskMs, maxMovementTaskMs;
    private static volatile double entityCreationMs = -1;
    private static volatile long ticks;
    private static volatile double tickTimeSumMs;
    private static volatile long tickSamples;

    public static void main(String[] args) throws Exception {
        int count = Integer.parseInt(System.getenv().getOrDefault("POC_ENTITIES", "1"));
        int httpPort = Integer.parseInt(System.getenv().getOrDefault("POC_HTTP_PORT", "8790"));
        int gamePort = Integer.parseInt(System.getenv().getOrDefault("POC_GAME_PORT", "25566"));
        String bind = System.getenv().getOrDefault("POC_BIND", "127.0.0.1");
        Path repoRoot = Path.of(System.getenv().getOrDefault("POC_REPO_ROOT", "../../..")).toAbsolutePath().normalize();
        String epoch = "epoch-" + Long.toString(System.currentTimeMillis(), 36);

        long bootStart = System.nanoTime();
        MinecraftServer server = MinecraftServer.init();

        // 1. One isolated test world: a flat floor, chunks preloaded around the route.
        InstanceContainer world = MinecraftServer.getInstanceManager().createInstanceContainer();
        world.setGenerator(unit -> unit.modifier().fillHeight(0, (int) CoordinateMapper.FLOOR_TOP_Y, Block.STONE));
        List<CompletableFuture<?>> chunkLoads = new ArrayList<>();
        for (int cx = -2; cx <= 2; cx++) for (int cz = -2; cz <= 4; cz++) chunkLoads.add(world.loadChunk(cx, cz));
        CompletableFuture.allOf(chunkLoads.toArray(CompletableFuture[]::new)).join();

        EntityStateAdapter adapter = new EntityStateAdapter(epoch, repoRoot, PocServer::snapshot, PocServer::worldMetrics);

        // 2. Lifecycle events come from Minestom's own event bus, not from our bookkeeping.
        GlobalEventHandler events = MinecraftServer.getGlobalEventHandler();
        events.addListener(EntitySpawnEvent.class, e -> {
            SyntheticAgent a = AGENTS.get(e.getEntity().getUuid());
            if (a != null) adapter.publish("entity.spawned", Map.of("serverTimeUs", nowMicros(), "entity", state(a)));
        });
        events.addListener(RemoveEntityFromInstanceEvent.class, e -> {
            SyntheticAgent a = AGENTS.get(e.getEntity().getUuid());
            if (a != null) adapter.publish("entity.removed", Map.of("serverTimeUs", nowMicros(), "id", a.stableId));
        });
        events.addListener(ServerTickMonitorEvent.class, e -> {
            lastTickMs = e.getTickMonitor().getTickTime();
            if (lastTickMs > maxTickMs) maxTickMs = lastTickMs;
            tickTimeSumMs += lastTickMs;
            tickSamples++;
        });

        adapter.start(bind, httpPort);
        server.start(bind, gamePort);

        // 3. Create N synthetic agents with stable IDs (UUID derived from the stable ID).
        long createStart = System.nanoTime();
        List<CompletableFuture<Void>> spawns = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            String stableId = String.format("poc-agent-%03d", i + 1);
            UUID uuid = UUID.nameUUIDFromBytes(stableId.getBytes(StandardCharsets.UTF_8));
            Entity entity = new Entity(EntityType.ARMOR_STAND, uuid);
            entity.setNoGravity(true);
            double lane = (i - (count - 1) / 2.0) * LANE_SPACING;
            double[][] wps = {
                {WAYPOINT_A[0] + lane, WAYPOINT_A[1], WAYPOINT_A[2]},
                {WAYPOINT_B[0] + lane, WAYPOINT_B[1], WAYPOINT_B[2]}
            };
            AGENTS.put(uuid, new SyntheticAgent(stableId, entity, wps));
            Pos spawn = CoordinateMapper.toMinestom(wps[0][0], wps[0][1], wps[0][2], 0);
            spawns.add(entity.setInstance(world, spawn));
        }
        CompletableFuture.allOf(spawns.toArray(CompletableFuture[]::new)).join();
        entityCreationMs = (System.nanoTime() - createStart) / 1e6;

        // 4. Movement: one batched world tick event per server tick (20 TPS) with every entity's state.
        MinecraftServer.getSchedulerManager().buildTask(() -> {
            long t0 = System.nanoTime();
            long nowMs = System.currentTimeMillis();
            List<Map<String, Object>> states = new ArrayList<>(AGENTS.size());
            for (SyntheticAgent a : AGENTS.values()) {
                step(a, nowMs, adapter);
                states.add(state(a));
            }
            ticks++;
            lastMovementTaskMs = (System.nanoTime() - t0) / 1e6;
            if (lastMovementTaskMs > maxMovementTaskMs) maxMovementTaskMs = lastMovementTaskMs;
            if (!states.isEmpty()) adapter.publish("world.tick", Map.of("tick", ticks, "serverTimeUs", nowMicros(), "entities", states));
        }).repeat(TaskSchedule.tick(1)).schedule();

        System.out.printf("{\"event\":\"poc.ready\",\"epoch\":\"%s\",\"entities\":%d,\"entityCreationMs\":%.3f,\"bootMs\":%.1f,\"http\":\"http://%s:%d\",\"gamePort\":%d}%n",
            epoch, count, entityCreationMs, (System.nanoTime() - bootStart) / 1e6, bind, httpPort, gamePort);

        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            adapter.stop();
            MinecraftServer.stopCleanly();
        }));
    }

    /** Moves one agent toward its waypoint at WALK_SPEED_MPS; dwells at each end. Runs on the tick thread. */
    private static void step(SyntheticAgent a, long nowMs, EntityStateAdapter adapter) {
        if (nowMs < a.dwellUntilMs) return;
        double[] target = a.waypoints[a.targetIndex];
        CoordinateMapper.AoPoint cur = CoordinateMapper.toAgentOffice(a.entity.getPosition());
        double dx = target[0] - cur.x();
        double dz = target[2] - cur.z();
        double dist = Math.hypot(dx, dz);
        double stepLen = WALK_SPEED_MPS / TPS;
        if (dist <= stepLen) {
            a.entity.teleport(CoordinateMapper.toMinestom(target[0], target[1], target[2], Math.atan2(dx, dz)));
            a.activity = a.targetIndex == 0 ? "working" : "coffee_break";
            a.dwellUntilMs = nowMs + DWELL_MS;
            adapter.publish("entity.arrived", Map.of("serverTimeUs", nowMicros(), "id", a.stableId, "waypoint", a.targetIndex == 0 ? "desk" : "lounge"));
            a.targetIndex = 1 - a.targetIndex;
            return;
        }
        a.activity = "walking";
        double nx = cur.x() + dx / dist * stepLen;
        double nz = cur.z() + dz / dist * stepLen;
        a.entity.teleport(CoordinateMapper.toMinestom(nx, target[1], nz, Math.atan2(dx, dz)));
    }

    /** Agent Office frame state only. No Minestom types, blocks or protocol identifiers leave this method. */
    private static Map<String, Object> state(SyntheticAgent a) {
        Pos p = a.entity.getPosition();
        CoordinateMapper.AoPoint ao = CoordinateMapper.toAgentOffice(p);
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("id", a.stableId);
        s.put("x", round(ao.x()));
        s.put("y", round(ao.y()));
        s.put("z", round(ao.z()));
        s.put("rotationY", round(CoordinateMapper.rotationYFromYaw(p.yaw())));
        s.put("activity", a.activity);
        return s;
    }

    private static Map<String, Object> snapshot() {
        List<Map<String, Object>> list = new ArrayList<>();
        for (SyntheticAgent a : AGENTS.values()) {
            Map<String, Object> s = state(a);
            s.put("worldEntityId", a.entity.getEntityId()); // diagnostic mapping only; never used for identity
            s.put("uuid", a.uuid.toString());
            list.add(s);
        }
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("serverTimeUs", nowMicros());
        m.put("entities", list);
        return m;
    }

    private static Map<String, Object> worldMetrics() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("entities", AGENTS.size());
        m.put("ticks", ticks);
        m.put("entityCreationMs", entityCreationMs);
        m.put("lastServerTickMs", lastTickMs);
        m.put("maxServerTickMs", maxTickMs);
        m.put("avgServerTickMs", tickSamples > 0 ? tickTimeSumMs / tickSamples : -1);
        m.put("lastMovementTaskMs", lastMovementTaskMs);
        m.put("maxMovementTaskMs", maxMovementTaskMs);
        return m;
    }

    static long nowMicros() {
        Instant i = Instant.now();
        return i.getEpochSecond() * 1_000_000L + i.getNano() / 1_000;
    }

    private static double round(double v) {
        return Math.round(v * 1000.0) / 1000.0;
    }
}
