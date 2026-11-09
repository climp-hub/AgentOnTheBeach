package agentoffice.poc;

import net.minestom.server.coordinate.Pos;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

/** Dependency-free checks for coordinate conversion and stable identity. Run: java -cp ... agentoffice.poc.SelfTest */
public final class SelfTest {
    private static int passed;

    public static void main(String[] args) {
        // Yaw convention: Minestom yaw 0 -> +Z, 90 -> -X. Three.js rotationY 0 -> +Z, +PI/2 -> +X.
        near("yaw 0 -> rotationY 0", CoordinateMapper.rotationYFromYaw(0f), 0);
        near("yaw 90 (-X) -> rotationY -PI/2", CoordinateMapper.rotationYFromYaw(90f), -Math.PI / 2);
        near("yaw -90 (+X) -> rotationY +PI/2", CoordinateMapper.rotationYFromYaw(-90f), Math.PI / 2);
        near("yaw 180 -> |rotationY| PI", Math.abs(CoordinateMapper.rotationYFromYaw(180f)), Math.PI);

        // Direction agreement: the facing published to the renderer equals Minestom's own direction vector.
        for (double ry : new double[]{0, 0.7, Math.PI / 2, 2.5, -1.2}) {
            Pos p = new Pos(0, 0, 0, CoordinateMapper.yawFromRotationY(ry), 0);
            near("direction.x for rotationY " + ry, p.direction().x(), Math.sin(ry));
            near("direction.z for rotationY " + ry, p.direction().z(), Math.cos(ry));
        }

        // Round trip of position and vertical offset.
        Pos ms = CoordinateMapper.toMinestom(-6.0, CoordinateMapper.AO_FLOOR_Y, 2.0, 1.0);
        near("floor maps to Minestom floor top", ms.y(), CoordinateMapper.FLOOR_TOP_Y);
        CoordinateMapper.AoPoint back = CoordinateMapper.toAgentOffice(ms);
        near("round trip x", back.x(), -6.0);
        near("round trip y", back.y(), CoordinateMapper.AO_FLOOR_Y);
        near("round trip z", back.z(), 2.0);
        near("round trip rotation", CoordinateMapper.rotationYFromYaw(ms.yaw()), 1.0);

        // Stable identity: the same stable ID always yields the same UUID across restarts.
        UUID a = UUID.nameUUIDFromBytes("poc-agent-001".getBytes(StandardCharsets.UTF_8));
        UUID b = UUID.nameUUIDFromBytes("poc-agent-001".getBytes(StandardCharsets.UTF_8));
        check("stable UUID for stable ID", a.equals(b));
        check("distinct UUIDs for distinct IDs", !a.equals(UUID.nameUUIDFromBytes("poc-agent-002".getBytes(StandardCharsets.UTF_8))));

        System.out.println("SelfTest: " + passed + " checks passed");
    }

    private static void near(String name, double actual, double expected) {
        check(name + " (got " + actual + ", expected " + expected + ")", Math.abs(actual - expected) < 1e-4);
    }

    private static void check(String name, boolean ok) {
        if (!ok) {
            System.err.println("FAIL: " + name);
            System.exit(1);
        }
        passed++;
    }
}
