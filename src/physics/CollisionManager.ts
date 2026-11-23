import * as THREE from 'three';
import {
  Collider,
  BoxCollider,
  CylinderCollider,
  CapsuleCollider,
  CollisionLayer,
  CollisionResult,
  ICollisionManager
} from './types';

export class SpatialHashGrid {
  private cellSize: number;
  private grid: Map<string, Collider[]> = new Map();

  constructor(cellSize: number = 4.0) {
    this.cellSize = cellSize;
  }

  private getKey(cx: number, cz: number): string {
    return `${cx}:${cz}`;
  }

  private getCellCoords(x: number, z: number): [number, number] {
    return [Math.floor(x / this.cellSize), Math.floor(z / this.cellSize)];
  }

  public insert(collider: Collider): void {
    const bounds = this.getColliderBounds(collider);
    const [minCx, minCz] = this.getCellCoords(bounds.minX, bounds.minZ);
    const [maxCx, maxCz] = this.getCellCoords(bounds.maxX, bounds.maxZ);

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const key = this.getKey(cx, cz);
        let list = this.grid.get(key);
        if (!list) {
          list = [];
          this.grid.set(key, list);
        }
        if (!list.includes(collider)) {
          list.push(collider);
        }
      }
    }
  }

  public query(minX: number, maxX: number, minZ: number, maxZ: number): Collider[] {
    const [minCx, minCz] = this.getCellCoords(minX, minZ);
    const [maxCx, maxCz] = this.getCellCoords(maxX, maxZ);
    const results: Set<Collider> = new Set();

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const key = this.getKey(cx, cz);
        const list = this.grid.get(key);
        if (list) {
          for (const item of list) {
            results.add(item);
          }
        }
      }
    }

    return Array.from(results);
  }

  public clear(): void {
    this.grid.clear();
  }

  private getColliderBounds(c: Collider): { minX: number; maxX: number; minZ: number; maxZ: number } {
    switch (c.shape) {
      case 'box':
        return { minX: c.minX, maxX: c.maxX, minZ: c.minZ, maxZ: c.maxZ };
      case 'cylinder':
        return {
          minX: c.centerX - c.radius,
          maxX: c.centerX + c.radius,
          minZ: c.centerZ - c.radius,
          maxZ: c.centerZ + c.radius
        };
      case 'capsule':
        return {
          minX: c.position.x - c.radius,
          maxX: c.position.x + c.radius,
          minZ: c.position.z - c.radius,
          maxZ: c.position.z + c.radius
        };
    }
  }
}

export class CollisionManager implements ICollisionManager {
  private colliders: Map<string, Collider> = new Map();
  private grid: SpatialHashGrid;

  constructor(cellSize: number = 4.0) {
    this.grid = new SpatialHashGrid(cellSize);
    this.initDefaultEnvironmentObstacles();
  }

  public addCollider(collider: Collider): void {
    this.colliders.set(collider.id, collider);
    this.grid.insert(collider);
  }

  public removeCollider(id: string): boolean {
    const deleted = this.colliders.delete(id);
    if (deleted) {
      this.rebuildGrid();
    }
    return deleted;
  }

  public clearColliders(): void {
    this.colliders.clear();
    this.grid.clear();
  }

  public getAllColliders(): Collider[] {
    return Array.from(this.colliders.values());
  }

  private rebuildGrid(): void {
    this.grid.clear();
    for (const c of this.colliders.values()) {
      this.grid.insert(c);
    }
  }

  private initDefaultEnvironmentObstacles(): void {
    // 1. Standard Workstation Desks (Ava, Leads, Workers)
    const deskPositions = [
      { id: 'desk-mgr-ava', x: 0, z: -6 },
      { id: 'desk-lead-alex', x: -10, z: -6 },
      { id: 'desk-dev-devon', x: -10, z: 0 },
      { id: 'desk-ops-mira', x: -10, z: 6 },
      { id: 'desk-lead-elena', x: 10, z: -6 },
      { id: 'desk-res-leo', x: 10, z: 0 },
      { id: 'desk-res-zara', x: 10, z: 6 },
      { id: 'desk-lead-marcus', x: -4, z: 4 },
      { id: 'desk-qa-chloe', x: 4, z: 4 }
    ];

    for (const d of deskPositions) {
      this.addCollider({
        id: d.id,
        name: `Workstation: ${d.id}`,
        shape: 'box',
        layer: CollisionLayer.FURNITURE,
        minX: d.x - 1.3,
        maxX: d.x + 1.3,
        minY: 2.8,
        maxY: 4.2,
        minZ: d.z - 0.9,
        maxZ: d.z + 0.9
      });
    }

    // 2. Physical Meeting Room Tables
    // Executive Boardroom Table
    this.addCollider({
      id: 'table-room-exec',
      name: 'Executive Boardroom Table',
      shape: 'box',
      layer: CollisionLayer.FURNITURE,
      minX: 18 - 1.8,
      maxX: 18 + 1.8,
      minY: 2.8,
      maxY: 3.6,
      minZ: -12 - 0.8,
      maxZ: -12 + 0.8
    });

    // 1-on-1 Intimate Meeting Table (Cylinder radius 0.9m)
    this.addCollider({
      id: 'table-room-1on1',
      name: '1-on-1 Meeting Table',
      shape: 'cylinder',
      layer: CollisionLayer.FURNITURE,
      centerX: -6,
      centerZ: -11,
      radius: 0.9,
      minY: 2.8,
      maxY: 3.6
    });

    // Security War Room Table
    this.addCollider({
      id: 'table-room-security',
      name: 'Security War Room Table',
      shape: 'box',
      layer: CollisionLayer.FURNITURE,
      minX: -20 - 0.8,
      maxX: -20 + 0.8,
      minY: 2.8,
      maxY: 3.6,
      minZ: -4 - 1.6,
      maxZ: -4 + 1.6
    });

    // Engineering Room Table
    this.addCollider({
      id: 'table-room-eng',
      name: 'Engineering Meeting Table',
      shape: 'box',
      layer: CollisionLayer.FURNITURE,
      minX: -20 - 1.7,
      maxX: -20 + 1.7,
      minY: 2.8,
      maxY: 3.6,
      minZ: -12 - 0.8,
      maxZ: -12 + 0.8
    });

    // Research Lab Table (Cylinder radius 1.4m)
    this.addCollider({
      id: 'table-room-research',
      name: 'Research Lab Table',
      shape: 'cylinder',
      layer: CollisionLayer.FURNITURE,
      centerX: 20,
      centerZ: -4,
      radius: 1.4,
      minY: 2.8,
      maxY: 3.6
    });

    // Premium Review Room Table (Cylinder radius 1.3m)
    this.addCollider({
      id: 'table-room-premium-review',
      name: 'Premium Review Table',
      shape: 'cylinder',
      layer: CollisionLayer.FURNITURE,
      centerX: 9.5,
      centerZ: -17,
      radius: 1.3,
      minY: 2.8,
      maxY: 3.6
    });

    // 3. Tiki Juice & Coffee Bar Counter
    this.addCollider({
      id: 'obstacle-tiki-counter',
      name: 'Tiki Juice & Coffee Counter',
      shape: 'box',
      layer: CollisionLayer.FURNITURE,
      minX: 19.5,
      maxX: 26.5,
      minY: 2.2,
      maxY: 4.4,
      minZ: 3.0,
      maxZ: 5.0
    });

    // 4. Holographic Task Board Screen & Backing
    this.addCollider({
      id: 'obstacle-task-board',
      name: 'Holographic Task Board',
      shape: 'box',
      layer: CollisionLayer.INTERACTIVE,
      minX: -5.6,
      maxX: 5.6,
      minY: 2.8,
      maxY: 8.0,
      minZ: -11.2,
      maxZ: -9.8
    });

    // 5. Back Perimeter Glass Railing along Main Deck
    this.addCollider({
      id: 'railing-back-deck',
      name: 'Back Glass Railing',
      shape: 'box',
      layer: CollisionLayer.BOUNDARY,
      minX: -16.0,
      maxX: 16.0,
      minY: 2.8,
      maxY: 4.2,
      minZ: -12.1,
      maxZ: -11.7
    });

    // 6. Volleyball Court Net & Posts on Beach (Relocated to x=-28, z=36)
    this.addCollider({
      id: 'obstacle-volleyball-net',
      name: 'Volleyball Court Net',
      shape: 'box',
      layer: CollisionLayer.INTERACTIVE,
      minX: -28.3,
      maxX: -27.7,
      minY: 0.4,
      maxY: 2.6,
      minZ: 30.6,
      maxZ: 41.4
    });

    // 6b. Dedicated Beach Buggy Garage Structure & Equipment (x=-18, z=-25)
    this.addCollider({
      id: 'obstacle-garage-back-wall',
      name: 'Buggy Garage Back Wall & Tool Benches',
      shape: 'box',
      layer: CollisionLayer.BOUNDARY,
      minX: -23.2,
      maxX: -14.6, // east frame line moved off the Zone E balustrade (public/beach-buggy.js)
      minY: 2.0,
      maxY: 5.5,
      minZ: -29.2,
      maxZ: -28.4
    });
    this.addCollider({
      id: 'obstacle-garage-west-wall',
      name: 'Buggy Garage West Wall & Tire Racks',
      shape: 'box',
      layer: CollisionLayer.BOUNDARY,
      minX: -23.2,
      maxX: -22.4,
      minY: 2.0,
      maxY: 5.5,
      minZ: -29.0,
      maxZ: -21.5
    });

    // =========================================================================
    // Project SELF: Beach Campus Expansion — Phase 1 Pavilion Furniture Colliders
    // =========================================================================
    // 7. Zone A: Collaborative Engineering Workbench
    this.addCollider({
      id: 'table-eng-workbench',
      name: 'Collaborative Engineering Workbench',
      shape: 'box',
      layer: CollisionLayer.FURNITURE,
      minX: -23.5,
      maxX: -20.5,
      minY: 2.8,
      maxY: 3.8,
      minZ: 9.0,
      maxZ: 11.0
    });

    // 8. Zone C: Shared Hexagonal Research Analysis Table
    this.addCollider({
      id: 'table-res-analysis',
      name: 'Hexagonal Intelligence Synthesis Table',
      shape: 'cylinder',
      layer: CollisionLayer.FURNITURE,
      centerX: 29.5,
      centerZ: -14.0,
      radius: 1.5,
      minY: 2.8,
      maxY: 3.8
    });

    // 9. Zone D: Central QA & SecOps Audit Bench
    this.addCollider({
      id: 'table-qa-audit',
      name: 'QA & Security Review Bench',
      shape: 'box',
      layer: CollisionLayer.FURNITURE,
      minX: 4.0,
      maxX: 8.0,
      minY: 2.5,
      maxY: 3.5,
      minZ: 17.0,
      maxZ: 19.0
    });

    // 10. Zone E: The Grand Collaboration Pavilion Table
    this.addCollider({
      id: 'table-collab-grand',
      name: 'Grand Collaboration Conference Table',
      shape: 'cylinder',
      layer: CollisionLayer.FURNITURE,
      centerX: 0.0,
      centerZ: -19.0,
      radius: 2.2,
      minY: 2.8,
      maxY: 3.8
    });

    // 11. Zone E: Presentation Display Wall Collider
    this.addCollider({
      id: 'screen-collab-display',
      name: 'Grand Presentation Screen',
      shape: 'box',
      layer: CollisionLayer.INTERACTIVE,
      minX: -2.4,
      maxX: 2.4,
      minY: 2.8,
      maxY: 7.0,
      minZ: -22.7,
      maxZ: -22.3
    });

    // 12. Buggy Garage Hydraulic Lift & Workshop Equipment
    this.addCollider({
      id: 'obstacle-garage-lift',
      name: 'Buggy Hydraulic 2-Post Lift Structure',
      shape: 'box',
      layer: CollisionLayer.BOUNDARY,
      minX: -19.2,
      maxX: -16.8,
      minY: 2.0,
      maxY: 5.5,
      minZ: -26.5,
      maxZ: -23.5
    });

    // 13. Zone A (Engineering Bay) Perimeter Balustrades
    this.addCollider({
      id: 'balustrade-eng-west',
      name: 'Zone A West Tempered Glass Balustrade',
      shape: 'box',
      layer: CollisionLayer.BOUNDARY,
      minX: -32.3,
      maxX: -31.7,
      minY: 2.8,
      maxY: 4.2,
      minZ: 2.8,
      maxZ: 19.2
    });
    this.addCollider({
      id: 'balustrade-eng-north',
      name: 'Zone A North Tempered Glass Balustrade',
      shape: 'box',
      layer: CollisionLayer.BOUNDARY,
      minX: -32.2,
      maxX: -15.8,
      minY: 2.8,
      maxY: 4.2,
      minZ: 2.7,
      maxZ: 3.3
    });
    this.addCollider({
      id: 'balustrade-eng-south',
      name: 'Zone A South Tempered Glass Balustrade',
      shape: 'box',
      layer: CollisionLayer.BOUNDARY,
      minX: -32.2,
      maxX: -15.8,
      minY: 2.8,
      maxY: 4.2,
      minZ: 18.7,
      maxZ: 19.3
    });

    // 14. Zone E (Grand Collaboration Pavilion) Perimeter Ocean Balustrades
    this.addCollider({
      id: 'balustrade-collab-north',
      name: 'Zone E North Oceanview Tempered Glass Balustrade',
      shape: 'box',
      layer: CollisionLayer.BOUNDARY,
      minX: -14.6,
      maxX: 14.6,
      minY: 2.8,
      maxY: 4.2,
      minZ: -32.6,
      maxZ: -32.0
    });
    this.addCollider({
      id: 'balustrade-collab-west',
      name: 'Zone E West Oceanview Tempered Glass Balustrade',
      shape: 'box',
      layer: CollisionLayer.BOUNDARY,
      minX: -14.6,
      maxX: -14.0,
      minY: 2.8,
      maxY: 4.2,
      minZ: -32.4,
      maxZ: -14.0
    });
    this.addCollider({
      id: 'balustrade-collab-east',
      name: 'Zone E East Oceanview Tempered Glass Balustrade',
      shape: 'box',
      layer: CollisionLayer.BOUNDARY,
      minX: 14.0,
      maxX: 14.6,
      minY: 2.8,
      maxY: 4.2,
      minZ: -32.4,
      maxZ: -14.0
    });

    // 15. Beachside Social Oasis & DJ Stage
    this.addCollider({
      id: 'obstacle-dj-booth',
      name: 'DJ Booth Soundstage & Console',
      shape: 'box',
      layer: CollisionLayer.FURNITURE,
      minX: 24.5,
      maxX: 28.5,
      minY: 2.5,
      maxY: 4.5,
      minZ: 10.5,
      maxZ: 14.5
    });
    this.addCollider({
      id: 'obstacle-surfboard-rack',
      name: 'Hawaiian Surfboard Stand',
      shape: 'box',
      layer: CollisionLayer.FURNITURE,
      minX: 23.0,
      maxX: 24.2,
      minY: 2.0,
      maxY: 4.8,
      minZ: 21.5,
      maxZ: 23.0
    });
    this.addCollider({
      id: 'obstacle-firewood-cradle',
      name: 'Firewood Log Cradle',
      shape: 'box',
      layer: CollisionLayer.FURNITURE,
      minX: 21.2,
      maxX: 22.6,
      minY: 2.5,
      maxY: 3.8,
      minZ: 13.8,
      maxZ: 15.2
    });
  }

  public checkCollision(
    position: THREE.Vector3,
    radius: number = 0.40,
    height: number = 1.80,
    mask: number = CollisionLayer.ALL
  ): CollisionResult {
    const minQueryX = position.x - radius;
    const maxQueryX = position.x + radius;
    const minQueryZ = position.z - radius;
    const maxQueryZ = position.z + radius;

    const candidates = this.grid.query(minQueryX, maxQueryX, minQueryZ, maxQueryZ);
    return this.checkCollisionAtCandidates(position, radius, height, mask, candidates);
  }

  private checkCollisionAtCandidates(
    position: THREE.Vector3,
    radius: number,
    height: number,
    mask: number,
    candidates: Collider[]
  ): CollisionResult {
    for (const c of candidates) {
      if ((c.layer & mask) === 0) continue;

      if (c.shape === 'box') {
        const testRes = this.testCapsuleVsBox(position, radius, height, c);
        if (testRes.hasCollision) return testRes;
      } else if (c.shape === 'cylinder') {
        const testRes = this.testCapsuleVsCylinder(position, radius, height, c);
        if (testRes.hasCollision) return testRes;
      }
    }

    return { hasCollision: false };
  }

  /**
   * Swept continuous collision detection between start and end positions.
   * Prevents tunneling through thin colliders (desks, railings, walls).
   */
  public checkSweptCollision(
    start: THREE.Vector3,
    end: THREE.Vector3,
    radius: number = 0.40,
    height: number = 1.80,
    mask: number = CollisionLayer.ALL
  ): CollisionResult {
    const minX = Math.min(start.x, end.x) - radius;
    const maxX = Math.max(start.x, end.x) + radius;
    const minZ = Math.min(start.z, end.z) - radius;
    const maxZ = Math.max(start.z, end.z) + radius;

    const candidates = this.grid.query(minX, maxX, minZ, maxZ);
    if (candidates.length === 0) return { hasCollision: false };

    const dx = end.x - start.x;
    const dz = end.z - start.z;
    const dist = Math.sqrt(dx * dx + dz * dz);

    // If movement is larger than a fraction of radius, sample intermediate trajectory points
    if (dist > radius * 0.35) {
      const steps = Math.min(8, Math.ceil(dist / (radius * 0.35)));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const pt = new THREE.Vector3(start.x + dx * t, start.y, start.z + dz * t);
        const hit = this.checkCollisionAtCandidates(pt, radius, height, mask, candidates);
        if (hit.hasCollision) {
          return hit;
        }
      }
    }

    return this.checkCollisionAtCandidates(end, radius, height, mask, candidates);
  }

  private testCapsuleVsBox(
    pos: THREE.Vector3,
    radius: number,
    height: number,
    box: BoxCollider
  ): CollisionResult {
    // Vertical overlap test if vertical bounds are present
    if (box.minY !== undefined && box.maxY !== undefined) {
      const charBottom = pos.y;
      const charTop = pos.y + height;
      if (charTop < box.minY || charBottom > box.maxY) {
        return { hasCollision: false };
      }
    }

    // Horizontal AABB vs Circle
    const closestX = Math.max(box.minX, Math.min(pos.x, box.maxX));
    const closestZ = Math.max(box.minZ, Math.min(pos.z, box.maxZ));

    const dx = pos.x - closestX;
    const dz = pos.z - closestZ;
    const distSq = dx * dx + dz * dz;

    const contactEpsilonSq = 1e-5;
    if (distSq <= radius * radius + contactEpsilonSq) {
      const dist = Math.sqrt(distSq);
      let normal = new THREE.Vector3(dx, 0, dz);
      let minD = 0;
      if (dist > 0.0001) {
        normal.normalize();
      } else {
        // Center inside box: calculate shortest escape normal
        const dMinX = Math.abs(pos.x - box.minX);
        const dMaxX = Math.abs(pos.x - box.maxX);
        const dMinZ = Math.abs(pos.z - box.minZ);
        const dMaxZ = Math.abs(pos.z - box.maxZ);
        minD = Math.min(dMinX, dMaxX, dMinZ, dMaxZ);
        if (minD === dMinX) normal.set(-1, 0, 0);
        else if (minD === dMaxX) normal.set(1, 0, 0);
        else if (minD === dMinZ) normal.set(0, 0, -1);
        else normal.set(0, 0, 1);
      }

      const penetrationDepth = dist > 0.0001 ? Math.max(0, radius - dist) : (radius + minD);
      const contactPoint = new THREE.Vector3(closestX, pos.y, closestZ);

      return {
        hasCollision: true,
        collider: box,
        normal,
        penetrationDepth,
        contactPoint
      };
    }

    return { hasCollision: false };
  }

  private testCapsuleVsCylinder(
    pos: THREE.Vector3,
    radius: number,
    height: number,
    cyl: CylinderCollider
  ): CollisionResult {
    if (cyl.minY !== undefined && cyl.maxY !== undefined) {
      const charBottom = pos.y;
      const charTop = pos.y + height;
      if (charTop < cyl.minY || charBottom > cyl.maxY) {
        return { hasCollision: false };
      }
    }

    const dx = pos.x - cyl.centerX;
    const dz = pos.z - cyl.centerZ;
    const dist = Math.sqrt(dx * dx + dz * dz);
    const combinedRadius = radius + cyl.radius;

    if (dist <= combinedRadius + 0.0005) {
      let normal = new THREE.Vector3(dx, 0, dz);
      if (dist > 0.0001) {
        normal.normalize();
      } else {
        normal.set(1, 0, 0);
      }
      const penetrationDepth = Math.max(0, combinedRadius - dist);
      const contactPoint = new THREE.Vector3(
        cyl.centerX + normal.x * cyl.radius,
        pos.y,
        cyl.centerZ + normal.z * cyl.radius
      );

      return {
        hasCollision: true,
        collider: cyl,
        normal,
        penetrationDepth,
        contactPoint
      };
    }

    return { hasCollision: false };
  }

  public resolveSliding(
    position: THREE.Vector3,
    velocity: THREE.Vector3,
    radius: number = 0.40,
    height: number = 1.80,
    dt: number = 0.016,
    mask: number = CollisionLayer.ALL
  ): { nextPosition: THREE.Vector3; effectiveVelocity: THREE.Vector3; hadCollision: boolean } {
    let hadCollision = false;
    let nextPosition = position.clone();
    let effectiveVelocity = velocity.clone();

    const speed = Math.sqrt(effectiveVelocity.x * effectiveVelocity.x + effectiveVelocity.z * effectiveVelocity.z);
    const totalDist = speed * dt;

    if (totalDist < 0.0001) {
      // Depenetrate if initially resting inside collider
      const initialHit = this.checkCollision(position, radius, height, mask);
      if (initialHit.hasCollision && initialHit.normal && initialHit.penetrationDepth) {
        nextPosition.add(initialHit.normal.clone().multiplyScalar(initialHit.penetrationDepth + 0.002));
        return { nextPosition, effectiveVelocity, hadCollision: true };
      }
      return { nextPosition, effectiveVelocity, hadCollision: false };
    }

    // Multi-substepping continuous collision detection (CCD) to eliminate discrete Euler tunneling
    const maxStepDist = Math.max(0.15, radius * 0.4); // Sub-step distance limit (0.16m)
    const numSubsteps = Math.max(1, Math.min(16, Math.ceil(totalDist / maxStepDist)));
    const subDt = dt / numSubsteps;

    for (let step = 0; step < numSubsteps; step++) {
      const stepSpeed = Math.sqrt(effectiveVelocity.x * effectiveVelocity.x + effectiveVelocity.z * effectiveVelocity.z);
      if (stepSpeed < 0.0001) break;

      const subMoveX = effectiveVelocity.x * subDt;
      const subMoveZ = effectiveVelocity.z * subDt;
      const subProposed = new THREE.Vector3(
        nextPosition.x + subMoveX,
        nextPosition.y,
        nextPosition.z + subMoveZ
      );

      // Check continuous swept collision from nextPosition to subProposed
      const hit = this.checkSweptCollision(nextPosition, subProposed, radius, height, mask);
      if (!hit.hasCollision) {
        nextPosition.copy(subProposed);
      } else {
        hadCollision = true;
        const normal = hit.normal || new THREE.Vector3(1, 0, 0);

        // Project velocity onto tangent plane: v_slide = v - (v . n) * n
        const dot = effectiveVelocity.x * normal.x + effectiveVelocity.z * normal.z;
        const slideVx = effectiveVelocity.x - dot * normal.x;
        const slideVz = effectiveVelocity.z - dot * normal.z;

        // Slide proposed position along the surface tangent
        const slidePos = new THREE.Vector3(
          nextPosition.x + slideVx * subDt,
          nextPosition.y,
          nextPosition.z + slideVz * subDt
        );

        // Apply skin depenetration along normal to keep capsule clear of obstacle interior
        if (hit.penetrationDepth && hit.penetrationDepth > 0) {
          slidePos.add(normal.clone().multiplyScalar(Math.min(hit.penetrationDepth, 0.05)));
        }

        // Secondary collision test (e.g. corner or secondary obstacle)
        const secondaryHit = this.checkCollision(slidePos, radius, height, mask);
        if (!secondaryHit.hasCollision) {
          nextPosition.copy(slidePos);
          effectiveVelocity.set(slideVx, effectiveVelocity.y, slideVz);
        } else {
          // Corner collision: test axis-separated fallbacks
          const posX = new THREE.Vector3(nextPosition.x + slideVx * subDt, nextPosition.y, nextPosition.z);
          if (!this.checkCollision(posX, radius, height, mask).hasCollision) {
            nextPosition.x = posX.x;
            effectiveVelocity.x = slideVx;
            effectiveVelocity.z = 0;
          } else {
            const posZ = new THREE.Vector3(nextPosition.x, nextPosition.y, nextPosition.z + slideVz * subDt);
            if (!this.checkCollision(posZ, radius, height, mask).hasCollision) {
              nextPosition.z = posZ.z;
              effectiveVelocity.x = 0;
              effectiveVelocity.z = slideVz;
            } else {
              // Completely blocked in corner
              effectiveVelocity.x = 0;
              effectiveVelocity.z = 0;
            }
          }
        }
      }
    }

    return { nextPosition, effectiveVelocity, hadCollision };
  }
}
