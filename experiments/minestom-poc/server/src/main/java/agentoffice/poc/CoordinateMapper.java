package agentoffice.poc;

import net.minestom.server.coordinate.Pos;

/**
 * Converts between the Minestom world frame and the Agent Office (Three.js) frame.
 * This is the ONLY place Minestom coordinates are interpreted; the adapter publishes
 * Agent Office frame values exclusively.
 *
 * Verified conventions (YawProbe against Minestom 2026.10.07-26.2):
 *   Minestom yaw 0 -> facing +Z, yaw 90 -> facing -X  (degrees, clockwise seen from above)
 *   Agent Office VoxelCharacter: rotation.y = atan2(dx, dz)  (0 -> +Z, +PI/2 -> +X)
 *   => rotationY = -toRadians(yaw)
 *
 * Axes and units are 1:1 (1 block = 1 metre). Vertical: the POC floor top is Minestom y = FLOOR_TOP_Y,
 * mapped to the Agent Office deck walking height AO_FLOOR_Y (2.8 m, the approach height used in public/index.html).
 */
public final class CoordinateMapper {
    public static final double FLOOR_TOP_Y = 1.0;
    public static final double AO_FLOOR_Y = 2.8;

    private CoordinateMapper() {}

    public record AoPoint(double x, double y, double z) {}

    public static AoPoint toAgentOffice(Pos p) {
        return new AoPoint(p.x(), p.y() - FLOOR_TOP_Y + AO_FLOOR_Y, p.z());
    }

    public static Pos toMinestom(double aoX, double aoY, double aoZ, double rotationY) {
        return new Pos(aoX, aoY - AO_FLOOR_Y + FLOOR_TOP_Y, aoZ, yawFromRotationY(rotationY), 0f);
    }

    public static double rotationYFromYaw(float yawDegrees) {
        return normalizeRadians(-Math.toRadians(yawDegrees));
    }

    public static float yawFromRotationY(double rotationY) {
        return (float) Math.toDegrees(-rotationY);
    }

    /** Facing angle for travelling (dx, dz) in Minestom yaw degrees. */
    public static float yawForDirection(double dx, double dz) {
        return yawFromRotationY(Math.atan2(dx, dz));
    }

    static double normalizeRadians(double r) {
        double v = r % (Math.PI * 2);
        if (v > Math.PI) v -= Math.PI * 2;
        if (v <= -Math.PI) v += Math.PI * 2;
        return v;
    }
}
