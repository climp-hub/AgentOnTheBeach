import {
  IPhysicsWorld,
  ICollisionManager,
  IGroundDetector,
  IEnvironmentBoundaryManager
} from './types';
import { CollisionManager } from './CollisionManager';
import { GroundDetector } from './GroundDetection';
import { EnvironmentBoundaryManager } from './EnvironmentBoundaryManager';
import { KinematicCharacterController } from './CharacterController';

export class PhysicsWorld implements IPhysicsWorld {
  private static instance: PhysicsWorld | null = null;

  private collisionManager: ICollisionManager;
  private groundDetector: IGroundDetector;
  private boundaryManager: IEnvironmentBoundaryManager;

  private characterControllers: Set<KinematicCharacterController> = new Set();

  private gravity: number = -18.0;
  public fixedDelta: number = 1 / 60; // 60Hz deterministic physics
  private maxSubsteps: number = 5;
  private accumulator: number = 0;

  constructor(
    collisionManager?: ICollisionManager,
    groundDetector?: IGroundDetector,
    boundaryManager?: IEnvironmentBoundaryManager
  ) {
    this.collisionManager = collisionManager || new CollisionManager();
    this.groundDetector = groundDetector || new GroundDetector();
    this.boundaryManager = boundaryManager || new EnvironmentBoundaryManager();
  }

  public static getInstance(): PhysicsWorld {
    if (!PhysicsWorld.instance) {
      PhysicsWorld.instance = new PhysicsWorld();
    }
    return PhysicsWorld.instance;
  }

  public static resetInstance(): void {
    PhysicsWorld.instance = null;
  }

  public getCollisionManager(): ICollisionManager {
    return this.collisionManager;
  }

  public getGroundDetector(): IGroundDetector {
    return this.groundDetector;
  }

  public getBoundaryManager(): IEnvironmentBoundaryManager {
    return this.boundaryManager;
  }

  public setGravity(g: number): void {
    this.gravity = g;
  }

  public getGravity(): number {
    return this.gravity;
  }

  public registerCharacterController(controller: KinematicCharacterController): void {
    this.characterControllers.add(controller);
  }

  public unregisterCharacterController(controller: KinematicCharacterController): boolean {
    return this.characterControllers.delete(controller);
  }

  public getActiveControllerCount(): number {
    return this.characterControllers.size;
  }

  /**
   * Primary physics integration step.
   * Uses a deterministic fixed-timestep accumulator loop.
   */
  public step(rawDeltaTime: number): void {
    // Clamp extreme delta times (e.g. tab switching or lag spikes) to 100ms
    const clampedDelta = Math.min(rawDeltaTime, 0.1);
    this.accumulator += clampedDelta;

    let substeps = 0;
    const stepThreshold = this.fixedDelta - 0.001; // Support 0.016s delta times cleanly
    while (this.accumulator >= stepThreshold && substeps < this.maxSubsteps) {
      this.fixedStep(this.fixedDelta);
      this.accumulator = Math.max(0, this.accumulator - this.fixedDelta);
      substeps++;
    }

    // Drop residual accumulator if maximum substeps were exceeded
    if (substeps >= this.maxSubsteps) {
      this.accumulator = 0;
    }
  }

  /**
   * Executes a single fixed simulation step for all registered character controllers.
   */
  private fixedStep(dt: number): void {
    for (const controller of this.characterControllers) {
      controller.update(dt);
    }
  }
}
