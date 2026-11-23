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
      maxX: 31.0,
      minZ: 0.0,
      maxZ: 20.0,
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

    // =========================================================================
    // Project SELF: Beach Campus Expansion — Phase 1 Terraces & Walkways
    // =========================================================================
    // Zone A: Engineering & Automation Bay (Expanded Coastal Terrace 16m x 16m)
    this.regions.push({
      id: 'terrace-eng-bay',
      minX: -32.0,
      maxX: -16.0,
      minZ: 3.0,
      maxZ: 19.0,
      height: 2.8,
      surfaceType: 'deck'
    });
    this.regions.push({
      id: 'walkway-eng-bay',
      minX: -18.0,
      maxX: -14.0,
      minZ: 6.8,
      maxZ: 9.2,
      height: 2.8,
      surfaceType: 'deck'
    });

    // Zone B: IT & Cloud Operations Centre (Expanded 12m x 12m: x in [-29, -17], z in [-11, 1])
    this.regions.push({
      id: 'terrace-ops-center',
      minX: -29.0,
      maxX: -17.0,
      minZ: -11.0,
      maxZ: 1.0,
      height: 2.8,
      surfaceType: 'deck'
    });
    this.regions.push({
      id: 'walkway-ops-center',
      minX: -19.0,
      maxX: -17.0,
      minZ: -6.0,
      maxZ: -4.0,
      height: 2.8,
      surfaceType: 'deck'
    });

    // West Inter-Zone Promenade: Direct connection between Zone A (Eng Bay) and Zone B (IT Ops)
    this.regions.push({
      id: 'walkway-west-link',
      minX: -24.5,
      maxX: -21.5,
      minZ: 0.0,
      maxZ: 4.0,
      height: 2.8,
      surfaceType: 'deck'
    });

    // Zone C: Research & Threat Intelligence Lab — east of the Executive Boardroom terrace (x [13, 23]),
    // which the original x [18, 30] footprint overlapped. Mirrors public/legacy/research-lab.js.
    this.regions.push({
      id: 'terrace-res-lab',
      minX: 23.5,
      maxX: 35.5,
      minZ: -20.0,
      maxZ: -8.0,
      height: 2.8,
      surfaceType: 'deck'
    });
    // South entrance landing where the East Flank Garden Walkway meets the lab deck
    this.regions.push({
      id: 'walkway-res-lab',
      minX: 23.5,
      maxX: 26.0,
      minZ: -9.0,
      maxZ: -8.0,
      height: 2.8,
      surfaceType: 'deck'
    });

    // Northwest Coastal Skybridge: Connects Zone B (IT Ops) to Zone E (Grand Collaboration Pavilion)
    this.regions.push({
      id: 'walkway-northwest-link',
      minX: -21.0,
      maxX: -13.0,
      minZ: -17.0,
      maxZ: -10.0,
      height: 2.8,
      surfaceType: 'deck'
    });

    // (Removed) Northeast Research Skybridge x [13, 19] z [-18, -15]: never built; see public/voxel-characters.js

    // East Flank Garden Walkway: Connects Zone C (Research Lab) to Beach Cafeteria & Lounge
    this.regions.push({
      id: 'walkway-east-garden',
      // Research Lab Boardwalk: cafeteria deck -> Zone C entrance (mirrors public/legacy/campus-walkways.js)
      minX: 24.0,
      maxX: 26.4,
      minZ: -8.0,
      maxZ: 0.0,
      height: 2.8,
      surfaceType: 'deck'
    });

    // Zone D: Quality Assurance & Security Centre (South Pier terrace)
    this.regions.push({
      id: 'terrace-qa-center',
      minX: -12.0,
      maxX: 12.0,
      minZ: 14.0,
      maxZ: 26.0,
      height: 2.5,
      surfaceType: 'pier'
    });

    // South Coast Beachfront Boardwalks
    this.regions.push({
      id: 'walkway-south-beach-west',
      minX: -18.0,
      maxX: -11.0,
      minZ: 18.0,
      maxZ: 22.0,
      height: 2.5,
      surfaceType: 'pier'
    });
    this.regions.push({
      id: 'walkway-south-beach-east',
      minX: 11.0,
      maxX: 16.0,
      minZ: 18.0,
      maxZ: 22.0,
      height: 2.5,
      surfaceType: 'pier'
    });

    // Zone E: The Grand Collaboration Pavilion & Oceanview Walkway (Grand Extension)
    this.regions.push({
      id: 'terrace-collab-pavilion',
      minX: -14.0,
      maxX: 14.0,
      minZ: -32.0,
      maxZ: -14.0,
      height: 2.8,
      surfaceType: 'terrace'
    });
    this.regions.push({
      id: 'walkway-collab-pavilion',
      minX: -3.0,
      maxX: 3.0,
      minZ: -14.0,
      maxZ: -12.0,
      height: 2.8,
      surfaceType: 'deck'
    });

    // Dedicated Beach Buggy Garage & Speed Shop Depot Slab
    this.regions.push({
      id: 'slab-buggy-garage',
      minX: -24.0,
      maxX: -12.0,
      minZ: -30.0,
      maxZ: -21.0,
      height: 2.05,
      surfaceType: 'terrace'
    });
  }

  public addRegion(region: GroundRegion): void {
    this.regions = this.regions.filter(r => r.id !== region.id);
    this.regions.unshift(region);
  }

  public getRegion(id: string): GroundRegion | undefined {
    return this.regions.find(r => r.id === id);
  }

  public getAllRegions(): GroundRegion[] {
    return [...this.regions];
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

