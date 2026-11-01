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
      centerX: 0,
      centerZ: -15,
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

    // 6. Volleyball Court Net & Posts on Beach (volleyGroup at x=-24, z=22)
    this.addCollider({
      id: 'obstacle-volleyball-net',
      name: 'Volleyball Court Net',
      shape: 'box',
      layer: CollisionLayer.INTERACTIVE,
      minX: -24.3,
      maxX: -23.7,
      minY: 0.4,
      maxY: 2.6,
      minZ: 16.8,
      maxZ: 27.2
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

    if (distSq < radius * radius) {
      const dist = Math.sqrt(distSq);
      let normal = new THREE.Vector3(dx, 0, dz);
      if (dist > 0.0001) {
        normal.normalize();
      } else {
        // Center inside box: calculate shortest escape normal
        const dMinX = Math.abs(pos.x - box.minX);
        const dMaxX = Math.abs(pos.x - box.maxX);
        const dMinZ = Math.abs(pos.z - box.minZ);
        const dMaxZ = Math.abs(pos.z - box.maxZ);
        const minD = Math.min(dMinX, dMaxX, dMinZ, dMaxZ);
        if (minD === dMinX) normal.set(-1, 0, 0);
        else if (minD === dMaxX) normal.set(1, 0, 0);
        else if (minD === dMinZ) normal.set(0, 0, -1);
        else normal.set(0, 0, 1);
      }

      const penetrationDepth = radius - dist;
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

    if (dist < combinedRadius) {
      let normal = new THREE.Vector3(dx, 0, dz);
      if (dist > 0.0001) {
        normal.normalize();
      } else {
        normal.set(1, 0, 0);
      }
      const penetrationDepth = combinedRadius - dist;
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

    // 1. Proposed full translation
    const proposed = new THREE.Vector3(
      position.x + velocity.x * dt,
      position.y,
      position.z + velocity.z * dt
    );

    const hit = this.checkCollision(proposed, radius, height, mask);
    if (!hit.hasCollision) {
      return { nextPosition: proposed, effectiveVelocity, hadCollision: false };
    }

    hadCollision = true;
    const normal = hit.normal || new THREE.Vector3(1, 0, 0);

    // 2. Project velocity onto tangent plane: v_slide = v - (v . n) * n
    const dot = effectiveVelocity.x * normal.x + effectiveVelocity.z * normal.z;
    const slideVx = effectiveVelocity.x - dot * normal.x;
    const slideVz = effectiveVelocity.z - dot * normal.z;

    const slidePos = new THREE.Vector3(
      position.x + slideVx * dt,
      position.y,
      position.z + slideVz * dt
    );

    const secondaryHit = this.checkCollision(slidePos, radius, height, mask);
    if (!secondaryHit.hasCollision) {
      nextPosition.copy(slidePos);
      effectiveVelocity.set(slideVx, velocity.y, slideVz);
    } else {
      // Corner collision: test axis-separated fallbacks
      const posX = new THREE.Vector3(position.x + slideVx * dt, position.y, position.z);
      if (!this.checkCollision(posX, radius, height, mask).hasCollision) {
        nextPosition.x = posX.x;
        effectiveVelocity.z = 0;
      } else {
        const posZ = new THREE.Vector3(position.x, position.y, position.z + slideVz * dt);
        if (!this.checkCollision(posZ, radius, height, mask).hasCollision) {
          nextPosition.z = posZ.z;
          effectiveVelocity.x = 0;
        } else {
          // Fully blocked in corner
          effectiveVelocity.x = 0;
          effectiveVelocity.z = 0;
        }
      }
    }

    return { nextPosition, effectiveVelocity, hadCollision };
  }
}
