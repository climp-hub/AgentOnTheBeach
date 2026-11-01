import * as THREE from 'three';
import { ICollisionManager, Collider, BoxCollider, CylinderCollider, CollisionLayer } from './types';

export class PhysicsDebugRenderer {
  private scene: THREE.Scene;
  private collisionManager: ICollisionManager;
  private debugGroup: THREE.Group;
  public enabled: boolean = false;

  private materials: {
    furniture: THREE.LineBasicMaterial;
    boundary: THREE.LineBasicMaterial;
    interactive: THREE.LineBasicMaterial;
    character: THREE.LineBasicMaterial;
  };

  constructor(scene: THREE.Scene, collisionManager: ICollisionManager) {
    this.scene = scene;
    this.collisionManager = collisionManager;
    this.debugGroup = new THREE.Group();
    this.debugGroup.name = 'physics_debug_group';
    this.debugGroup.visible = false;
    this.scene.add(this.debugGroup);

    this.materials = {
      furniture: new THREE.LineBasicMaterial({ color: 0x38bdf8, linewidth: 2 }),
      boundary: new THREE.LineBasicMaterial({ color: 0xfbbf24, linewidth: 2 }),
      interactive: new THREE.LineBasicMaterial({ color: 0xa855f7, linewidth: 2 }),
      character: new THREE.LineBasicMaterial({ color: 0x4ade80, linewidth: 2 })
    };
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.debugGroup.visible = enabled;
    if (enabled) {
      this.rebuildDebugMeshes();
    }
  }

  public toggle(): boolean {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  public rebuildDebugMeshes(): void {
    // Clear existing debug meshes
    while (this.debugGroup.children.length > 0) {
      const child = this.debugGroup.children[0];
      this.debugGroup.remove(child);
      if ((child as any).geometry) (child as any).geometry.dispose();
    }

    if (!this.enabled) return;

    const colliders = this.collisionManager.getAllColliders();
    for (const c of colliders) {
      let mat = this.materials.furniture;
      if (c.layer & CollisionLayer.BOUNDARY) mat = this.materials.boundary;
      else if (c.layer & CollisionLayer.INTERACTIVE) mat = this.materials.interactive;
      else if (c.layer & CollisionLayer.CHARACTERS) mat = this.materials.character;

      if (c.shape === 'box') {
        const box = c as BoxCollider;
        const w = box.maxX - box.minX;
        const d = box.maxZ - box.minZ;
        const h = (box.maxY !== undefined && box.minY !== undefined) ? (box.maxY - box.minY) : 1.5;
        const centerY = (box.maxY !== undefined && box.minY !== undefined) ? (box.minY + h / 2) : 3.5;

        const geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d));
        const line = new THREE.LineSegments(geo, mat);
        line.position.set(box.minX + w / 2, centerY, box.minZ + d / 2);
        this.debugGroup.add(line);
      } else if (c.shape === 'cylinder') {
        const cyl = c as CylinderCollider;
        const h = (cyl.maxY !== undefined && cyl.minY !== undefined) ? (cyl.maxY - cyl.minY) : 1.0;
        const centerY = (cyl.maxY !== undefined && cyl.minY !== undefined) ? (cyl.minY + h / 2) : 3.2;

        const geo = new THREE.CylinderGeometry(cyl.radius, cyl.radius, h, 16);
        const edges = new THREE.EdgesGeometry(geo);
        const line = new THREE.LineSegments(edges, mat);
        line.position.set(cyl.centerX, centerY, cyl.centerZ);
        this.debugGroup.add(line);
      }
    }
  }

  public update(): void {
    if (!this.enabled) return;
    // Dynamic updates can be attached here if dynamic character colliders move
  }

  public dispose(): void {
    this.setEnabled(false);
    this.scene.remove(this.debugGroup);
    Object.values(this.materials).forEach(m => m.dispose());
  }
}

