import * as THREE from 'three';
import { IEnvironmentBoundaryManager } from './types';

export class EnvironmentBoundaryManager implements IEnvironmentBoundaryManager {
  public minX: number = -36.0;
  public maxX: number = 36.0;
  public minZ: number = -24.0;
  public maxZ: number = 36.0;

  // Coastal soft water margin radius from island center (0, 0)
  public maxCoastalRadius: number = 42.0;

  constructor(customBounds?: { minX?: number; maxX?: number; minZ?: number; maxZ?: number }) {
    if (customBounds?.minX !== undefined) this.minX = customBounds.minX;
    if (customBounds?.maxX !== undefined) this.maxX = customBounds.maxX;
    if (customBounds?.minZ !== undefined) this.minZ = customBounds.minZ;
    if (customBounds?.maxZ !== undefined) this.maxZ = customBounds.maxZ;
  }

  public isWithinNavigableZone(x: number, z: number): boolean {
    if (x < this.minX || x > this.maxX || z < this.minZ || z > this.maxZ) {
      return false;
    }
    const distFromCenter = Math.sqrt(x * x + z * z);
    return distFromCenter <= this.maxCoastalRadius;
  }

  public clampToBounds(
    position: THREE.Vector3,
    radius: number = 0.40
  ): { position: THREE.Vector3; wasClamped: boolean } {
    let wasClamped = false;
    const clamped = position.clone();

    const effectiveMinX = this.minX + radius;
    const effectiveMaxX = this.maxX - radius;
    const effectiveMinZ = this.minZ + radius;
    const effectiveMaxZ = this.maxZ - radius;

    if (clamped.x < effectiveMinX) {
      clamped.x = effectiveMinX;
      wasClamped = true;
    } else if (clamped.x > effectiveMaxX) {
      clamped.x = effectiveMaxX;
      wasClamped = true;
    }

    if (clamped.z < effectiveMinZ) {
      clamped.z = effectiveMinZ;
      wasClamped = true;
    } else if (clamped.z > effectiveMaxZ) {
      clamped.z = effectiveMaxZ;
      wasClamped = true;
    }

    // Coastal perimeter clamp
    const dist = Math.sqrt(clamped.x * clamped.x + clamped.z * clamped.z);
    const maxRadiusWithMargin = this.maxCoastalRadius - radius;
    if (dist > maxRadiusWithMargin && dist > 0.0001) {
      const factor = maxRadiusWithMargin / dist;
      clamped.x *= factor;
      clamped.z *= factor;
      wasClamped = true;
    }

    return { position: clamped, wasClamped };
  }
}

