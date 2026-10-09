import * as THREE from 'three';

/**
 * Shared geometry and material cache for voxel character generation.
 * Prevents redundant allocation of duplicate geometries and materials across
 * characters and renders.
 */
export class VoxelResourceCache {
  private static instance: VoxelResourceCache;
  private geometryCache: Map<string, THREE.BoxGeometry> = new Map();
  private materialCache: Map<string, THREE.MeshStandardMaterial> = new Map();
  private basicMaterialCache: Map<string, THREE.MeshBasicMaterial> = new Map();

  private constructor() {}

  public static getInstance(): VoxelResourceCache {
    if (!VoxelResourceCache.instance) {
      VoxelResourceCache.instance = new VoxelResourceCache();
    }
    return VoxelResourceCache.instance;
  }

  /**
   * Returns a cached BoxGeometry with requested dimensions or instantiates and caches it.
   */
  public getBoxGeometry(w: number, h: number, d: number): THREE.BoxGeometry {
    const key = `${w.toFixed(3)}_${h.toFixed(3)}_${d.toFixed(3)}`;
    let geo = this.geometryCache.get(key);
    if (!geo) {
      geo = new THREE.BoxGeometry(w, h, d);
      this.geometryCache.set(key, geo);
    }
    return geo;
  }

  /**
   * Returns a shared MeshStandardMaterial for the given color and roughness.
   */
  public getStandardMaterial(
    color: number, 
    roughness: number = 0.6, 
    metalness: number = 0.1,
    transparent: boolean = false,
    opacity: number = 1.0
  ): THREE.MeshStandardMaterial {
    const key = `${color.toString(16)}_${roughness.toFixed(2)}_${metalness.toFixed(2)}_${transparent ? opacity.toFixed(2) : 'solid'}`;
    let mat = this.materialCache.get(key);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        transparent,
        opacity
      });
      this.materialCache.set(key, mat);
    }
    return mat;
  }

  /**
   * Returns a shared MeshBasicMaterial (for glowing or unshaded highlights).
   */
  public getBasicMaterial(color: number, transparent: boolean = false, opacity: number = 1.0): THREE.MeshBasicMaterial {
    const key = `basic_${color.toString(16)}_${transparent ? opacity.toFixed(2) : 'solid'}`;
    let mat = this.basicMaterialCache.get(key);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color, transparent, opacity });
      this.basicMaterialCache.set(key, mat);
    }
    return mat;
  }

  public getGeometryCount(): number {
    return this.geometryCache.size;
  }

  public getMaterialCount(): number {
    return this.materialCache.size + this.basicMaterialCache.size;
  }

  public clear(): void {
    for (const geo of this.geometryCache.values()) {
      geo.dispose();
    }
    this.geometryCache.clear();

    for (const mat of this.materialCache.values()) {
      mat.dispose();
    }
    this.materialCache.clear();

    for (const mat of this.basicMaterialCache.values()) {
      mat.dispose();
    }
    this.basicMaterialCache.clear();
  }
}

