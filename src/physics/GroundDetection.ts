import * as THREE from 'three';
import { IGroundDetector, GroundDetectionResult } from './types';

export interface GroundRegion {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  surfaceType: 'deck' | 'pier' | 'lounge' | 'terrace';
}

export class GroundDetector implements IGroundDetector {
  private regions: GroundRegion[] = [];
  // Heights measured from the built scene (tests/visual/environment_audit.mjs, Assignment 04):
  // island sand top 2.0 (was 1.4), pier & cafeteria deck tops 2.5 (were 3.2 and 2.2).
  private defaultSandHeight: number = 2.0;
  private minOceanWalkHeight: number = 1.0;

  constructor() {
    this.initDefaultRegions();
  }

  private initDefaultRegions(): void {
    // 1. Main Office Wooden Deck
    this.regions.push({
      id: 'main-deck',
      minX: -16.5,
      maxX: 16.5,
      minZ: -12.5,
      maxZ: 12.5,
      height: 2.8,
      surfaceType: 'deck'
    });

    // 2. South Boardwalk Pier / Standup Circle
    this.regions.push({
      id: 'south-pier',
      minX: -6.0,
      maxX: 6.0,
      minZ: 12.0,
      maxZ: 24.0,
      height: 2.5,
      surfaceType: 'pier'
    });

    // 3. East Cafeteria & Tiki Lounge Deck
    this.regions.push({
      id: 'east-lounge',
      minX: 13.0,
      maxX: 29.0,
      minZ: 1.0,
      maxZ: 15.0,
      height: 2.5,
      surfaceType: 'lounge'
    });

    // 4. Physical Meeting Room Terraces
    this.regions.push({
      id: 'terrace-exec',
      minX: 13.0,
      maxX: 23.0,
      minZ: -16.0,
      maxZ: -8.0,
      height: 2.8,
      surfaceType: 'terrace'
    });

    this.regions.push({
      id: 'terrace-1on1',
      minX: -9.0,
      maxX: -3.0,
      minZ: -14.0,
      maxZ: -8.0,
      height: 2.8,
      surfaceType: 'terrace'
    });

    this.regions.push({
      id: 'terrace-security',
      minX: -24.0,
      maxX: -16.0,
      minZ: -8.0,
      maxZ: 0.0,
      height: 2.8,
      surfaceType: 'terrace'
    });

    this.regions.push({
      id: 'terrace-eng',
      minX: -24.0,
      maxX: -16.0,
      minZ: -16.0,
      maxZ: -8.0,
      height: 2.8,
      surfaceType: 'terrace'
    });

    this.regions.push({
      id: 'terrace-research',
      minX: 16.0,
      maxX: 24.0,
      minZ: -8.0,
      maxZ: 0.0,
      height: 2.8,
      surfaceType: 'terrace'
    });

    this.regions.push({
      id: 'terrace-premium-review',
      minX: -4.0,
      maxX: 4.0,
      minZ: -19.0,
      maxZ: -11.0,
      height: 2.8,
      surfaceType: 'terrace'
    });
  }

  public getGroundHeightAt(x: number, z: number): number {
    // Check elevated regions in priority order
    for (const r of this.regions) {
      if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
        return r.height;
      }
    }
    // Natural beach sand default
    return this.defaultSandHeight;
  }

  public getSurfaceTypeAt(x: number, z: number): 'deck' | 'pier' | 'lounge' | 'terrace' | 'sand' | 'water_barrier' {
    for (const r of this.regions) {
      if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
        return r.surfaceType;
      }
    }
    return 'sand';
  }

  public detectGround(
    position: THREE.Vector3,
    currentVelocityY: number,
    dt: number,
    stepHeight: number = 0.45
  ): GroundDetectionResult {
    const groundHeight = this.getGroundHeightAt(position.x, position.z);
    const surfaceType = this.getSurfaceTypeAt(position.x, position.z);

    // Proposed Y after integrating current vertical velocity
    const proposedY = position.y + currentVelocityY * dt;

    // Contact test with small contact threshold (e.g. 0.05m)
    const isContact = proposedY <= groundHeight + 0.05;
    const heightDifference = groundHeight - position.y;
    const canStepUp = heightDifference > 0 && heightDifference <= stepHeight;

    const groundNormal = new THREE.Vector3(0, 1, 0);

    return {
      groundHeight,
      isGrounded: isContact || (canStepUp && Math.abs(currentVelocityY) < 1.0),
      groundNormal,
      surfaceType,
      canStepUp
    };
  }
}

