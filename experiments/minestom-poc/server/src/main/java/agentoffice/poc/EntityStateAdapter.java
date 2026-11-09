package agentoffice.poc;

import com.google.gson.Gson;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.OutputStream;
import java.lang.management.ManagementFactory;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayDeque;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Supplier;

/**
 * Read-only, loopback-only HTTP + Server-Sent Events adapter.
 *
 * Publishes ONLY Agent Office frame entity state (stable id, position, rotationY, activity).
 * No blocks, chunks, entity types, protocol IDs or other world-engine internals are serialized.
 * Event stream semantics mirror the production WebSocket (src/server/ws.ts): an epoch per process
 * start, a monotonic seq, a bounded replay buffer and an explicit resync when replay is impossible.
 * There are no mutating endpoints: nothing here can modify enterprise records or agent assignments.
 */
public final class EntityStateAdapter {
    private static final Gson GSON = new Gson();
    private static final int REPLAY_CAPACITY = 512;
    private static final int CLIENT_QUEUE_CAPACITY = 1024;

    private final String epoch;
    private final AtomicLong seq = new AtomicLong();
    private final ArrayDeque<String[]> replay = new ArrayDeque<>(); // [seq, sseFrame]
    private final Set<BlockingQueue<String>> clients = ConcurrentHashMap.newKeySet();
    private final AtomicLong droppedClients = new AtomicLong();
    private final AtomicLong eventsPublished = new AtomicLong();
    private final Supplier<Map<String, Object>> snapshotSupplier;
    private final Supplier<Map<String, Object>> worldMetricsSupplier;
    private final Path repoRoot;
    private HttpServer http;

    public EntityStateAdapter(String epoch, Path repoRoot,
                              Supplier<Map<String, Object>> snapshotSupplier,
                              Supplier<Map<String, Object>> worldMetricsSupplier) {
        this.epoch = epoch;
        this.repoRoot = repoRoot;
        this.snapshotSupplier = snapshotSupplier;
        this.worldMetricsSupplier = worldMetricsSupplier;
    }

    public void start(String bindHost, int port) throws IOException {
        InetAddress addr = InetAddress.getByName(bindHost);
        if (!addr.isLoopbackAddress()) {
            throw new IllegalArgumentException("Refusing to bind adapter to non-loopback address " + bindHost);
        }
        http = HttpServer.create(new InetSocketAddress(addr, port), 64);
        http.setExecutor(Executors.newCachedThreadPool(r -> {
            Thread t = new Thread(r, "poc-adapter");
            t.setDaemon(true);
            return t;
        }));
        http.createContext("/health", ex -> json(ex, 200, Map.of("status", "ok", "epoch", epoch, "seq", seq.get())));
        http.createContext("/entities", ex -> json(ex, 200, snapshot()));
        http.createContext("/metrics", ex -> json(ex, 200, metrics()));
        http.createContext("/events", this::handleEvents);
        http.createContext("/", this::handleStatic);
        http.start();
    }

    public void stop() {
        if (http != null) http.stop(0);
    }

    public String epoch() {
        return epoch;
    }

    /** Publishes one event to every SSE client and the replay buffer. Called from the world tick thread. */
    public long publish(String type, Map<String, Object> payload) {
        long s = seq.incrementAndGet();
        Map<String, Object> msg = new LinkedHashMap<>();
        msg.put("type", type);
        msg.put("epoch", epoch);
        msg.put("seq", s);
        msg.putAll(payload);
        String frame = "id: " + epoch + ":" + s + "\nevent: " + type + "\ndata: " + GSON.toJson(msg) + "\n\n";
        synchronized (replay) {
            replay.addLast(new String[]{Long.toString(s), frame});
            while (replay.size() > REPLAY_CAPACITY) replay.removeFirst();
        }
        for (BlockingQueue<String> q : clients) {
            // Back-pressure policy: a client that cannot keep up is disconnected and must resync.
            if (!q.offer(frame)) {
                clients.remove(q);
                q.clear();
                q.offer("__CLOSE__");
                droppedClients.incrementAndGet();
            }
        }
        eventsPublished.incrementAndGet();
        return s;
    }

    private Map<String, Object> snapshot() {
        Map<String, Object> snap = new LinkedHashMap<>();
        snap.put("type", "snapshot");
        snap.put("epoch", epoch);
        snap.put("seq", seq.get());
        snap.putAll(snapshotSupplier.get());
        return snap;
    }

    private void handleEvents(HttpExchange ex) throws IOException {
        if (!"GET".equals(ex.getRequestMethod())) {
            json(ex, 405, Map.of("error", "method not allowed"));
            return;
        }
        BlockingQueue<String> q = new ArrayBlockingQueue<>(CLIENT_QUEUE_CAPACITY);
        // Resumption: Last-Event-ID header (EventSource reconnect) or ?lastEventId= query
        String last = ex.getRequestHeaders().getFirst("Last-Event-ID");
        String query = ex.getRequestURI().getQuery();
        if (last == null && query != null) {
            for (String kv : query.split("&")) {
                if (kv.startsWith("lastEventId=")) last = java.net.URLDecoder.decode(kv.substring(12), StandardCharsets.UTF_8);
            }
        }
        List<String> initial = new java.util.ArrayList<>();
        synchronized (replay) {
            boolean replayed = false;
            if (last != null && last.contains(":")) {
                String[] parts = last.split(":", 2);
                long from = parseLong(parts[1]);
                long oldest = replay.isEmpty() ? seq.get() + 1 : Long.parseLong(replay.peekFirst()[0]);
                if (parts[0].equals(epoch) && from >= oldest - 1 && from <= seq.get()) {
                    for (String[] e : replay) if (Long.parseLong(e[0]) > from) initial.add(e[1]);
                    initial.add(sse("resumed", Map.of("type", "resumed", "epoch", epoch, "resumedFrom", from, "replayedCount", initial.size())));
                    replayed = true;
                } else {
                    String reason = parts[0].equals(epoch) ? "buffer_overflow" : "epoch_mismatch";
                    initial.add(sse("resync_required", Map.of("type", "resync_required", "reason", reason, "serverEpoch", epoch)));
                }
            }
            if (!replayed) initial.add(sse("snapshot", snapshot()));
            clients.add(q); // registered under the replay lock: no event can fall between snapshot and stream
        }

        ex.getResponseHeaders().add("Content-Type", "text/event-stream; charset=utf-8");
        ex.getResponseHeaders().add("Cache-Control", "no-store");
        ex.getResponseHeaders().add("X-Content-Type-Options", "nosniff");
        ex.sendResponseHeaders(200, 0);
        try (OutputStream out = ex.getResponseBody()) {
            out.write("retry: 1000\n\n".getBytes(StandardCharsets.UTF_8));
            for (String f : initial) out.write(f.getBytes(StandardCharsets.UTF_8));
            out.flush();
            while (true) {
                String frame = q.poll(15, TimeUnit.SECONDS);
                if (frame == null) frame = ": keepalive\n\n";
                if ("__CLOSE__".equals(frame)) break;
                out.write(frame.getBytes(StandardCharsets.UTF_8));
                out.flush();
            }
        } catch (IOException | InterruptedException ignored) {
            // client went away
        } finally {
            clients.remove(q);
        }
    }

    private String sse(String event, Object payload) {
        return "event: " + event + "\ndata: " + GSON.toJson(payload) + "\n\n";
    }

    private Map<String, Object> metrics() {
        Map<String, Object> m = new LinkedHashMap<>();
        Runtime rt = Runtime.getRuntime();
        m.put("epoch", epoch);
        m.put("heapUsedBytes", rt.totalMemory() - rt.freeMemory());
        m.put("heapCommittedBytes", rt.totalMemory());
        m.put("rssBytes", readRssBytes());
        m.put("processCpuNanos", processCpuNanos());
        m.put("availableProcessors", rt.availableProcessors());
        m.put("uptimeMs", ManagementFactory.getRuntimeMXBean().getUptime());
        m.put("sseClients", clients.size());
        m.put("droppedClients", droppedClients.get());
        m.put("eventsPublished", eventsPublished.get());
        m.putAll(worldMetricsSupplier.get());
        return m;
    }

    static long readRssBytes() {
        try {
            for (String line : Files.readAllLines(Path.of("/proc/self/status"))) {
                if (line.startsWith("VmRSS:")) return Long.parseLong(line.replaceAll("[^0-9]", "")) * 1024L;
            }
        } catch (IOException | NumberFormatException ignored) {}
        return -1;
    }

    static long processCpuNanos() {
        var os = ManagementFactory.getOperatingSystemMXBean();
        if (os instanceof com.sun.management.OperatingSystemMXBean sun) return sun.getProcessCpuTime();
        return -1;
    }

    /** Fixed allowlist: the POC client plus the production renderer files, read-only. No path input is used. */
    private void handleStatic(HttpExchange ex) throws IOException {
        Path file;
        String type;
        switch (ex.getRequestURI().getPath()) {
            case "/", "/client", "/client/" -> { file = repoRoot.resolve("experiments/minestom-poc/client/index.html"); type = "text/html; charset=utf-8"; }
            case "/vendor/three.min.js" -> { file = repoRoot.resolve("public/vendor/three.min.js"); type = "text/javascript; charset=utf-8"; }
            case "/voxel-characters.js" -> { file = repoRoot.resolve("public/voxel-characters.js"); type = "text/javascript; charset=utf-8"; }
            default -> { json(ex, 404, Map.of("error", "not found")); return; }
        }
        byte[] body = Files.readAllBytes(file);
        ex.getResponseHeaders().add("Content-Type", type);
        ex.getResponseHeaders().add("Cache-Control", "no-store");
        ex.sendResponseHeaders(200, body.length);
        try (OutputStream out = ex.getResponseBody()) { out.write(body); }
    }

    private static void json(HttpExchange ex, int status, Object payload) throws IOException {
        byte[] body = GSON.toJson(payload).getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().add("Content-Type", "application/json; charset=utf-8");
        ex.getResponseHeaders().add("Cache-Control", "no-store");
        ex.sendResponseHeaders(status, body.length);
        try (OutputStream out = ex.getResponseBody()) { out.write(body); }
    }

    private static long parseLong(String s) {
        try { return Long.parseLong(s); } catch (NumberFormatException e) { return -1; }
    }
}
