/**
 * Campus Positioning System (CPS) & Multi-Agent Collision Avoidance
 * Project SELF — Phase 3 Amendment
 *
 * Authoritative campus positioning, atomic workstation reservation,
 * and dynamic multi-agent reciprocal velocity collision avoidance (RVO).
 */

export interface Vector3D {
  x: number;
  y: number;
  z: number;
}

export type MovementState = 'idle' | 'navigating' | 'arriving' | 'seated' | 'blocked' | 'in_meeting';
export type DestinationType = 'workstation' | 'meeting_seat' | 'collab_table' | 'waypoint';

export interface CPSEntityState {
  employeeId: string;
  name: string;
  role: string;
  department: string;
  position: Vector3D;
  heading: number; // yaw in radians
  velocity: Vector3D;
  speed: number; // m/s
  movementState: MovementState;
  targetDestination?: {
    id: string;
    type: DestinationType;
    position: Vector3D;
  };
  activePath?: Vector3D[];
  currentWaypointIndex?: number;
  collisionRadius: number; // meters, default 0.35
  collisionHeight: number; // meters, default 1.8
  reservedDestinationId?: string;
  occupiedWorkstationId?: string;
  proximityWarning?: boolean;
  isDeflected?: boolean;
  currentZone?: string;
  lastUpdated: number;
}

export interface WorkstationReservation {
  reservationId: string;
  destinationId: string;
  destinationType: DestinationType;
  employeeId: string;
  state: 'reserved' | 'occupied' | 'released' | 'expired';
  reservedAt: number;
  leaseExpiresAt: number;
  approachPosition: Vector3D;
  finalPosition: Vector3D;
}

export interface AvoidanceResult {
  avoidanceVelocity: Vector3D;
  isDeflected: boolean;
  deflectionAngle: number;
  nearestNeighborDistance: number;
  inCollision: boolean;
  proximityWarning: boolean;
  suggestedSpeed: number;
}

export interface CollisionWarning {
  entityA: string;
  entityB: string;
  distance: number;
  minSeparation: number;
  severity: 'warning' | 'critical';
  timestamp: number;
}

export class CampusPositioningSystem {
  private static instance: CampusPositioningSystem;

  private entities: Map<string, CPSEntityState> = new Map();
  private reservations: Map<string, WorkstationReservation> = new Map(); // reservationId -> reservation
  private destinationIndex: Map<string, string> = new Map(); // destinationId -> active reservationId
  private employeeReservations: Map<string, string> = new Map(); // employeeId -> active reservationId

  // Spatial configuration constants
  public static readonly DEFAULT_COLLISION_RADIUS = 0.35; // meters (0.7m diameter body capsule)
  public static readonly DEFAULT_COLLISION_HEIGHT = 1.80; // meters
  public static readonly SAFE_STOPPING_DISTANCE = 0.80;   // meters minimum separation between centers
  public static readonly INTERACTION_HORIZON = 8.0;       // meters
  public static readonly DEFAULT_WALK_SPEED = 2.2;        // meters/sec
  public static readonly DEFAULT_LEASE_DURATION_MS = 60000; // 60 seconds lease
  public static readonly CAMPUS_DECK_Y = 2.80;            // Authoritative campus deck elevation

  private constructor() {}

  public static getInstance(): CampusPositioningSystem {
    if (!CampusPositioningSystem.instance) {
      CampusPositioningSystem.instance = new CampusPositioningSystem();
    }
    return CampusPositioningSystem.instance;
  }

  /**
   * Authoritative entity registration or update.
   */
  public registerEntity(
    employeeId: string,
    name: string,
    role: string,
    department: string,
    initialPos: Vector3D,
    heading: number = 0,
    radius: number = CampusPositioningSystem.DEFAULT_COLLISION_RADIUS
  ): CPSEntityState {
    const existing = this.entities.get(employeeId);
    if (existing) {
      existing.name = name;
      existing.role = role;
      existing.department = department;
      return existing;
    }

    const state: CPSEntityState = {
      employeeId,
      name,
      role,
      department,
      position: { x: initialPos.x, y: initialPos.y ?? CampusPositioningSystem.CAMPUS_DECK_Y, z: initialPos.z },
      heading,
      velocity: { x: 0, y: 0, z: 0 },
      speed: 0,
      movementState: 'idle',
      collisionRadius: radius,
      collisionHeight: CampusPositioningSystem.DEFAULT_COLLISION_HEIGHT,
      currentZone: this.getZoneForPosition(initialPos),
      lastUpdated: Date.now()
    };
    this.entities.set(employeeId, state);
    return state;
  }

  /**
   * Resolves authoritative human-readable campus zone and building for any 3D coordinate.
   */
  public getZoneForPosition(pos: Vector3D): string {
    const { x, z } = pos;
    // 1. Zone A: Engineering & Spatial Reconstruction Bay
    if (x >= -28.0 && x <= -16.0 && z >= 4.0 && z <= 16.0) {
      return 'Zone A: Engineering & Spatial Recon Bay';
    }
    // 2. Zone B: IT & Cloud Operations Centre
    if (x >= -28.0 && x <= -18.0 && z >= -10.0 && z <= 0.0) {
      return 'Zone B: IT & Cloud Operations Centre';
    }
    // 3. Zone C: Research & Threat Intelligence Laboratory
    if (x >= 23.5 && x <= 35.5 && z >= -20.0 && z <= -8.0) {
      return 'Zone C: Research & Threat Intelligence Lab';
    }
    // 4. Zone E: Grand Collaboration Pavilion (North Oceanview Plateau Extension)
    if (x >= -14.0 && x <= 14.0 && z >= -32.0 && z <= -14.0) {
      return 'Zone E: Grand Collaboration Pavilion';
    }
    // 5. Mission Control Operational Command Complex
    if (x >= -12.0 && x <= 12.0 && z >= -14.0 && z <= -6.0) {
      return 'Mission Control Command Complex';
    }
    // 6. South Pier Standup Circle & Boardwalk Pier Walkway
    if (x * x + (z - 18.0) * (z - 18.0) <= 36.0) {
      return 'South Pier Standup Circle';
    }
    if (Math.abs(x) <= 2.5 && z >= 9.0 && z <= 17.5) {
      return 'South Boardwalk Pier Walkway';
    }
    // 7. Zone D: QA & Security Operations Pavilion (South Pier Terrace)
    if (x >= -12.0 && x <= 12.0 && z >= 14.0 && z <= 26.0) {
      return 'Zone D: QA & Security Operations Pavilion';
    }
    // 8. East Cafeteria & Tiki Lounge Deck
    if (x >= 13.0 && x <= 29.0 && z >= 1.0 && z <= 15.0) {
      return 'East Cafeteria & Tiki Lounge Deck';
    }
    // 9. Main Central Deck & Executive Meeting Terraces
    if (Math.abs(x) <= 16.5 && Math.abs(z) <= 12.5) {
      return 'Main Campus Central Deck';
    }
    // 10. Dedicated Beach Buggy Garage & Speed Shop Depot Slab
    if (x >= -24.0 && x <= -12.0 && z >= -30.0 && z <= -21.0) {
      return 'Beach Buggy Garage & Speed Shop Depot';
    }
    // 11. Relocated Southwest Beach Volleyball Sand Court Flat
    if (x >= -38.0 && x <= -18.0 && z >= 28.0 && z <= 44.0) {
      return 'Southwest Beach Volleyball Sand Court';
    }
    // 12. Island Sand & Shoreline
    const r = Math.hypot(x, z);
    if (r <= 65.0) {
      return 'Tropical Island Beach Shoreline';
    }
    return 'Coastal Ocean Perimeter';
  }

  public getEntity(employeeId: string): CPSEntityState | undefined {
    return this.entities.get(employeeId);
  }

  public getAllEntities(): CPSEntityState[] {
    return Array.from(this.entities.values());
  }

  /**
   * Update entity physical telemetry (position, velocity, heading, movement state).
   */
  public updateEntitySpatialState(
    employeeId: string,
    update: {
      position?: Vector3D;
      heading?: number;
      velocity?: Vector3D;
      speed?: number;
      movementState?: MovementState;
      activePath?: Vector3D[];
      currentWaypointIndex?: number;
      targetDestination?: { id: string; type: DestinationType; position: Vector3D };
    }
  ): CPSEntityState | undefined {
    const entity = this.entities.get(employeeId);
    if (!entity) return undefined;

    if (update.position) {
      entity.position = { ...update.position };
    }
    if (update.heading !== undefined) {
      entity.heading = update.heading;
    }
    if (update.velocity) {
      entity.velocity = { ...update.velocity };
    }
    if (update.speed !== undefined) {
      entity.speed = update.speed;
    }
    if (update.movementState) {
      entity.movementState = update.movementState;
    }
    if (update.activePath) {
      entity.activePath = update.activePath;
    }
    if (update.currentWaypointIndex !== undefined) {
      entity.currentWaypointIndex = update.currentWaypointIndex;
    }
    if (update.targetDestination !== undefined) {
      entity.targetDestination = update.targetDestination;
    }
    entity.currentZone = this.getZoneForPosition(entity.position);
    entity.lastUpdated = Date.now();
    return entity;
  }

  // =========================================================================
  // Section 3: Atomic Workstation and Destination Reservations
  // =========================================================================

  /**
   * Atomically reserve a workstation or meeting seat.
   * Ensures mutual exclusion: only one employee may hold an active lease.
   */
  public reserveDestination(
    employeeId: string,
    destinationType: DestinationType,
    destinationId: string,
    approachPosition: Vector3D,
    finalPosition: Vector3D,
    leaseDurationMs: number = CampusPositioningSystem.DEFAULT_LEASE_DURATION_MS
  ): { success: boolean; reservation?: WorkstationReservation; reason?: string } {
    this.cleanupExpiredReservations();

    const now = Date.now();
    const existingActiveResId = this.destinationIndex.get(destinationId);

    if (existingActiveResId) {
      const activeRes = this.reservations.get(existingActiveResId);
      if (activeRes && (activeRes.state === 'reserved' || activeRes.state === 'occupied')) {
        // If the same employee already holds it, extend/renew lease
        if (activeRes.employeeId === employeeId) {
          activeRes.leaseExpiresAt = now + leaseDurationMs;
          return { success: true, reservation: activeRes };
        }
        return {
          success: false,
          reason: `Destination ${destinationId} is already ${activeRes.state} by ${activeRes.employeeId}`
        };
      }
    }

    // Release any previous active reservation held by this employee if reserving a different one
    const prevResId = this.employeeReservations.get(employeeId);
    if (prevResId && prevResId !== existingActiveResId) {
      this.releaseReservation(employeeId, false);
    }

    const reservationId = `res-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const reservation: WorkstationReservation = {
      reservationId,
      destinationId,
      destinationType,
      employeeId,
      state: 'reserved',
      reservedAt: now,
      leaseExpiresAt: now + leaseDurationMs,
      approachPosition,
      finalPosition
    };

    this.reservations.set(reservationId, reservation);
    this.destinationIndex.set(destinationId, reservationId);
    this.employeeReservations.set(employeeId, reservationId);

    const entity = this.entities.get(employeeId);
    if (entity) {
      entity.reservedDestinationId = destinationId;
      entity.movementState = 'navigating';
      entity.targetDestination = {
        id: destinationId,
        type: destinationType,
        position: approachPosition
      };
    }

    return { success: true, reservation };
  }

  /**
   * Confirm arrival at workstation / seat within acceptable tolerance (default <= 0.35m).
   */
  public confirmArrival(
    employeeId: string,
    destinationId: string,
    tolerance: number = 0.35
  ): { success: boolean; reason?: string } {
    const resId = this.employeeReservations.get(employeeId);
    if (!resId) {
      return { success: false, reason: `No active reservation for employee ${employeeId}` };
    }

    const reservation = this.reservations.get(resId);
    if (!reservation || reservation.destinationId !== destinationId) {
      return { success: false, reason: `Active reservation does not match destination ${destinationId}` };
    }

    const entity = this.entities.get(employeeId);
    if (entity) {
      const target = reservation.finalPosition || reservation.approachPosition;
      const dist = Math.hypot(entity.position.x - target.x, entity.position.z - target.z);
      if (dist > tolerance) {
        return {
          success: false,
          reason: `Employee ${employeeId} is ${dist.toFixed(2)}m from target, exceeding tolerance ${tolerance}m`
        };
      }
      entity.movementState = 'seated';
      entity.occupiedWorkstationId = destinationId;
      entity.speed = 0;
      entity.velocity = { x: 0, y: 0, z: 0 };
    }

    reservation.state = 'occupied';
    return { success: true };
  }

  /**
   * Release reservation held by an employee.
   */
  public releaseReservation(employeeId: string, clearOccupied: boolean = true): boolean {
    const resId = this.employeeReservations.get(employeeId);
    if (!resId) return false;

    const reservation = this.reservations.get(resId);
    if (reservation) {
      reservation.state = 'released';
      this.destinationIndex.delete(reservation.destinationId);
    }

    this.employeeReservations.delete(employeeId);

    const entity = this.entities.get(employeeId);
    if (entity) {
      entity.reservedDestinationId = undefined;
      if (clearOccupied) {
        entity.occupiedWorkstationId = undefined;
        if (entity.movementState === 'seated') {
          entity.movementState = 'idle';
        }
      }
    }
    return true;
  }

  /**
   * Check whether a specific destination is available.
   */
  public isDestinationAvailable(destinationId: string): boolean {
    this.cleanupExpiredReservations();
    const resId = this.destinationIndex.get(destinationId);
    if (!resId) return true;
    const res = this.reservations.get(resId);
    if (!res) return true;
    return res.state !== 'reserved' && res.state !== 'occupied';
  }

  /**
   * Get active reservation for a destination.
   */
  public getReservationForDestination(destinationId: string): WorkstationReservation | undefined {
    this.cleanupExpiredReservations();
    const resId = this.destinationIndex.get(destinationId);
    if (!resId) return undefined;
    return this.reservations.get(resId);
  }

  public getActiveReservations(): WorkstationReservation[] {
    this.cleanupExpiredReservations();
    return Array.from(this.reservations.values()).filter(
      r => r.state === 'reserved' || r.state === 'occupied'
    );
  }

  /**
   * Purge expired reservations where lease timeout has elapsed.
   */
  public cleanupExpiredReservations(now: number = Date.now()): number {
    let purged = 0;
    for (const [resId, res] of this.reservations.entries()) {
      if (res.state === 'reserved' && now > res.leaseExpiresAt) {
        res.state = 'expired';
        this.destinationIndex.delete(res.destinationId);
        if (this.employeeReservations.get(res.employeeId) === resId) {
          this.employeeReservations.delete(res.employeeId);
          const entity = this.entities.get(res.employeeId);
          if (entity && entity.reservedDestinationId === res.destinationId) {
            entity.reservedDestinationId = undefined;
            if (entity.movementState === 'navigating') {
              entity.movementState = 'idle';
            }
          }
        }
        purged++;
      }
    }
    return purged;
  }

  // =========================================================================
  // Section 2: Reciprocal Velocity Obstacle (RVO) Multi-Agent Collision Avoidance
  // =========================================================================

  /**
   * Computes collision-free avoidance velocity using Reciprocal Velocity Obstacles (RVO)
   * with narrow-corridor anti-oscillation (pedestrian right-hand passing bias)
   * and safe stopping distance enforcement.
   */
  public computeAvoidanceVelocity(
    agentId: string,
    desiredVelocity: Vector3D,
    maxSpeed: number = CampusPositioningSystem.DEFAULT_WALK_SPEED
  ): AvoidanceResult {
    const agent = this.entities.get(agentId);
    if (!agent) {
      return {
        avoidanceVelocity: desiredVelocity,
        isDeflected: false,
        deflectionAngle: 0,
        nearestNeighborDistance: Infinity,
        inCollision: false,
        proximityWarning: false,
        suggestedSpeed: Math.hypot(desiredVelocity.x, desiredVelocity.z)
      };
    }

    const posA = agent.position;
    const radA = agent.collisionRadius;
    const prefVx = desiredVelocity.x;
    const prefVz = desiredVelocity.z;
    const prefSpeed = Math.hypot(prefVx, prefVz);

    if (prefSpeed < 1e-4) {
      return {
        avoidanceVelocity: { x: 0, y: 0, z: 0 },
        isDeflected: false,
        deflectionAngle: 0,
        nearestNeighborDistance: Infinity,
        inCollision: false,
        proximityWarning: false,
        suggestedSpeed: 0
      };
    }

    let nearestDist = Infinity;
    let proximityWarning = false;
    let inCollision = false;

    let totalCorrectionX = 0;
    let totalCorrectionZ = 0;
    let maxBrakingFactor = 1.0;

    for (const [otherId, other] of this.entities.entries()) {
      if (otherId === agentId) continue;

      const posB = other.position;
      const radB = other.collisionRadius;
      const combinedRadius = radA + radB; // typically 0.70m

      const dx = posB.x - posA.x;
      const dz = posB.z - posA.z;
      const dist = Math.hypot(dx, dz);

      if (dist < nearestDist) {
        nearestDist = dist;
      }

      // If overlapping or in critical collision contact (< 0.70m)
      if (dist < combinedRadius) {
        inCollision = true;
        proximityWarning = true;
      } else if (dist < CampusPositioningSystem.SAFE_STOPPING_DISTANCE) {
        proximityWarning = true;
      }

      // Check within interaction horizon (4.0m)
      if (dist > CampusPositioningSystem.INTERACTION_HORIZON || dist < 1e-4) {
        continue;
      }

      // Relative velocity: V_AB = V_A - V_B
      const relVx = prefVx - other.velocity.x;
      const relVz = prefVz - other.velocity.z;

      // Check if agents are moving towards each other
      const dotProduct = relVx * dx + relVz * dz;
      if (dotProduct <= 0) {
        // Moving away from each other, no collision cone
        continue;
      }

      // Projected time to collision: tc = (dx*relVx + dz*relVz) / (relV^2)
      const relSpeedSq = relVx * relVx + relVz * relVz;
      if (relSpeedSq < 1e-6) continue;

      const tc = dotProduct / relSpeedSq;
      if (tc < 0 || tc > 3.0) {
        // Collision not within 3-second horizon
        continue;
      }

      // Distance of closest approach at time tc
      const closeDx = dx - relVx * tc;
      const closeDz = dz - relVz * tc;
      const closeDist = Math.hypot(closeDx, closeDz);

      if (closeDist < combinedRadius + 0.15) {
        // Potential collision detected!
        proximityWarning = true;

        // RVO Avoidance vector:
        // Calculate lateral evasion normal vector.
        // Anti-oscillation rule: biased right-hand pedestrian rule (pass on the right)
        // Normal relative to relative position vector (dx, dz):
        // Right normal: (-dz, dx) normalized
        const rightNx = -dz / dist;
        const rightNz = dx / dist;

        // Determine if left or right evasion is closer, but apply strong right-hand bias in corridors
        const leftNx = dz / dist;
        const leftNz = -dx / dist;

        const rightDot = prefVx * rightNx + prefVz * rightNz;
        const leftDot = prefVx * leftNx + prefVz * leftNz;

        // Right-hand bias: prefer right unless heavily oriented left
        const useRight = rightDot >= leftDot - 0.2;
        const chosenNx = useRight ? rightNx : leftNx;
        const chosenNz = useRight ? rightNz : leftNz;

        // Strength of lateral evasion increases as tc decreases and dist decreases
        const urgency = Math.min(2.5, Math.max(0.5, (CampusPositioningSystem.INTERACTION_HORIZON - dist) / 1.5));

        // Under RVO, each agent assumes 50% reciprocal responsibility
        const reciprocalFactor = 0.5;
        totalCorrectionX += chosenNx * prefSpeed * urgency * reciprocalFactor;
        totalCorrectionZ += chosenNz * prefSpeed * urgency * reciprocalFactor;

        // Safe stopping distance deceleration: if very close, slow down
        if (dist < combinedRadius + 0.35) {
          const brake = Math.max(0.15, (dist - combinedRadius) / 0.35);
          if (brake < maxBrakingFactor) {
            maxBrakingFactor = brake;
          }
        }
      }
    }

    // Apply combined corrections
    let newVx = (prefVx + totalCorrectionX);
    let newVz = (prefVz + totalCorrectionZ);
    const newSpeedRaw = Math.hypot(newVx, newVz);

    // Apply speed clamp & safe braking factor
    const targetSpeed = Math.min(prefSpeed, maxSpeed) * maxBrakingFactor;
    if (newSpeedRaw > 1e-4) {
      newVx = (newVx / newSpeedRaw) * targetSpeed;
      newVz = (newVz / newSpeedRaw) * targetSpeed;
    } else {
      newVx = 0;
      newVz = 0;
    }

    const isDeflected = Math.abs(totalCorrectionX) > 0.05 || Math.abs(totalCorrectionZ) > 0.05 || maxBrakingFactor < 0.95;

    // Calculate deflection angle in radians between pref and new velocity
    let deflectionAngle = 0;
    if (isDeflected && prefSpeed > 1e-3 && targetSpeed > 1e-3) {
      const dot = (prefVx * newVx + prefVz * newVz) / (prefSpeed * targetSpeed);
      deflectionAngle = Math.acos(Math.max(-1.0, Math.min(1.0, dot)));
    }

    agent.proximityWarning = proximityWarning;
    agent.isDeflected = isDeflected;

    return {
      avoidanceVelocity: { x: newVx, y: desiredVelocity.y ?? 0, z: newVz },
      isDeflected,
      deflectionAngle,
      nearestNeighborDistance: nearestDist,
      inCollision,
      proximityWarning,
      suggestedSpeed: targetSpeed
    };
  }

  /**
   * Diagnostic proximity & collision checks across all registered agents.
   */
  public detectCollisions(): CollisionWarning[] {
    const warnings: CollisionWarning[] = [];
    const entityList = Array.from(this.entities.values());
    const now = Date.now();

    for (let i = 0; i < entityList.length; i++) {
      for (let j = i + 1; j < entityList.length; j++) {
        const a = entityList[i];
        const b = entityList[j];
        const dist = Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);
        const combinedRadius = a.collisionRadius + b.collisionRadius;

        if (dist < combinedRadius) {
          warnings.push({
            entityA: a.employeeId,
            entityB: b.employeeId,
            distance: dist,
            minSeparation: combinedRadius,
            severity: 'critical',
            timestamp: now
          });
        } else if (dist < CampusPositioningSystem.SAFE_STOPPING_DISTANCE) {
          warnings.push({
            entityA: a.employeeId,
            entityB: b.employeeId,
            distance: dist,
            minSeparation: combinedRadius,
            severity: 'warning',
            timestamp: now
          });
        }
      }
    }

    return warnings;
  }

  /**
   * Recovery after service restart: reconcile active tasks with workstations.
   */
  public reconcileAfterRestart(
    employeeRoster: Array<{ id: string; name: string; role?: string; title?: string; department: string }>,
    defaultWorkstations: Map<string, { x: number; y: number; z: number }>,
    activeTasks: Array<{ assignedWorkerId?: string; status: string; id: string }>
  ): { restoredEntities: number; restoredReservations: number } {
    let restoredEntities = 0;
    let restoredReservations = 0;

    for (const emp of employeeRoster) {
      const defaultWs = defaultWorkstations.get(emp.id) || { x: 0, y: CampusPositioningSystem.CAMPUS_DECK_Y, z: 0 };
      const role = emp.role || emp.title || 'Specialist';
      const entity = this.registerEntity(
        emp.id,
        emp.name,
        role,
        emp.department,
        defaultWs,
        0,
        CampusPositioningSystem.DEFAULT_COLLISION_RADIUS
      );
      entity.position = { ...defaultWs };
      restoredEntities++;

      // Check if employee has an active in-progress task
      const activeTask = activeTasks.find(
        t => t.assignedWorkerId === emp.id && (t.status === 'in_progress' || t.status === 'worker_submitted' || t.status === 'review_by_lead')
      );

      if (activeTask) {
        const destId = `ws-${emp.id}`;
        this.reserveDestination(
          emp.id,
          'workstation',
          destId,
          { x: defaultWs.x, y: defaultWs.y, z: defaultWs.z + 0.7 },
          defaultWs,
          120000 // 2 minutes lease on recovery
        );
        this.confirmArrival(emp.id, destId, 1.0); // Allow snap on recovery
        restoredReservations++;
      }
    }

    return { restoredEntities, restoredReservations };
  }

  /**
   * Reset all data (for testing suites).
   */
  public reset(): void {
    this.entities.clear();
    this.reservations.clear();
    this.destinationIndex.clear();
    this.employeeReservations.clear();
  }
}
