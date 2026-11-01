import * as THREE from 'three';

export enum CollisionLayer {
  STATIC_TERRAIN = 1 << 0,
  FURNITURE = 1 << 1,
  INTERACTIVE = 1 << 2,
  BOUNDARY = 1 << 3,
  CHARACTERS = 1 << 4,
  PLAYER = 1 << 5,
  ALL = 0xFFFFFFFF
}

export type ColliderShapeType = 'box' | 'cylinder' | 'capsule';

export interface BaseCollider {
  id: string;
  name?: string;
  layer: CollisionLayer;
  isTrigger?: boolean;
  userData?: Record<string, any>;
}

export interface BoxCollider extends BaseCollider {
  shape: 'box';
  minX: number;
  maxX: number;
  minY?: number;
  maxY?: number;
  minZ: number;
  maxZ: number;
}

export interface CylinderCollider extends BaseCollider {
  shape: 'cylinder';
  centerX: number;
  centerZ: number;
  radius: number;
  minY?: number;
  maxY?: number;
}

export interface CapsuleCollider extends BaseCollider {
  shape: 'capsule';
  position: THREE.Vector3;
  radius: number;
  height: number;
}

export type Collider = BoxCollider | CylinderCollider | CapsuleCollider;

export interface CollisionResult {
  hasCollision: boolean;
  collider?: Collider;
  normal?: THREE.Vector3;
  penetrationDepth?: number;
  contactPoint?: THREE.Vector3;
}

export interface GroundDetectionResult {
  groundHeight: number;
  isGrounded: boolean;
  groundNormal: THREE.Vector3;
  surfaceType: 'deck' | 'pier' | 'lounge' | 'terrace' | 'sand' | 'water_barrier';
  canStepUp: boolean;
}

export interface CharacterKinematicsConfig {
  walkSpeed: number;
  sprintSpeed: number;
  acceleration: number;
  deceleration: number;
  gravity: number;
  terminalVelocity: number;
  capsuleRadius: number;
  capsuleHeight: number;
  stepUpHeight: number;
  slopeLimitDeg: number;
}

export const DEFAULT_CHARACTER_KINEMATICS: CharacterKinematicsConfig = {
  walkSpeed: 4.5,
  sprintSpeed: 7.5,
  acceleration: 24.0,
  deceleration: 20.0,
  gravity: -18.0,
  terminalVelocity: -24.0,
  capsuleRadius: 0.40,
  capsuleHeight: 1.80,
  stepUpHeight: 0.45,
  slopeLimitDeg: 45.0
};

export const DEFAULT_AGENT_KINEMATICS: CharacterKinematicsConfig = {
  walkSpeed: 3.2,
  sprintSpeed: 4.8,
  acceleration: 16.0,
  deceleration: 18.0,
  gravity: -18.0,
  terminalVelocity: -20.0,
  capsuleRadius: 0.35,
  capsuleHeight: 1.70,
  stepUpHeight: 0.40,
  slopeLimitDeg: 40.0
};

export interface ICollisionManager {
  addCollider(collider: Collider): void;
  removeCollider(id: string): boolean;
  clearColliders(): void;
  getAllColliders(): Collider[];
  checkCollision(position: THREE.Vector3, radius: number, height?: number, mask?: number): CollisionResult;
  resolveSliding(position: THREE.Vector3, velocity: THREE.Vector3, radius: number, height: number, dt: number, mask?: number): {
    nextPosition: THREE.Vector3;
    effectiveVelocity: THREE.Vector3;
    hadCollision: boolean;
  };
}

export interface IGroundDetector {
  getGroundHeightAt(x: number, z: number): number;
  detectGround(position: THREE.Vector3, currentVelocityY: number, dt: number, stepHeight?: number): GroundDetectionResult;
}

export interface IEnvironmentBoundaryManager {
  clampToBounds(position: THREE.Vector3, radius?: number): {
    position: THREE.Vector3;
    wasClamped: boolean;
  };
  isWithinNavigableZone(x: number, z: number): boolean;
}

export interface IPhysicsWorld {
  getCollisionManager(): ICollisionManager;
  getGroundDetector(): IGroundDetector;
  getBoundaryManager(): IEnvironmentBoundaryManager;
  step(rawDeltaTime: number): void;
  setGravity(g: number): void;
  getGravity(): number;
}

