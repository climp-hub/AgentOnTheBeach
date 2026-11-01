import * as THREE from 'three';
import {
  CharacterKinematicsConfig,
  DEFAULT_CHARACTER_KINEMATICS,
  ICollisionManager,
  IGroundDetector,
  IEnvironmentBoundaryManager,
  CollisionLayer
} from './types';

export class KinematicCharacterController {
  public position: THREE.Vector3 = new THREE.Vector3();
  public velocity: THREE.Vector3 = new THREE.Vector3();
  public yaw: number = 0;
  public pitch: number = 0;

  public isGrounded: boolean = true;
  public isFalling: boolean = false;
  public groundHeight: number = 2.8;

  private config: CharacterKinematicsConfig;
  private collisionManager: ICollisionManager;
  private groundDetector: IGroundDetector;
  private boundaryManager: IEnvironmentBoundaryManager;

  // Desired movement intent
  private desiredMoveDir: THREE.Vector3 = new THREE.Vector3();
  private isSprinting: boolean = false;

  constructor(
    collisionManager: ICollisionManager,
    groundDetector: IGroundDetector,
    boundaryManager: IEnvironmentBoundaryManager,
    initialPosition?: THREE.Vector3,
    config: CharacterKinematicsConfig = DEFAULT_CHARACTER_KINEMATICS
  ) {
    this.collisionManager = collisionManager;
    this.groundDetector = groundDetector;
    this.boundaryManager = boundaryManager;
    this.config = config;

    if (initialPosition) {
      this.position.copy(initialPosition);
      this.groundHeight = this.groundDetector.getGroundHeightAt(initialPosition.x, initialPosition.z);
      if (initialPosition.y <= this.groundHeight + 0.05) {
        this.position.y = this.groundHeight;
        this.isGrounded = true;
        this.isFalling = false;
      } else {
        this.position.y = initialPosition.y;
        this.isGrounded = false;
        this.isFalling = true;
      }
    }
  }

  public setMoveInput(inputX: number, inputZ: number, isSprinting: boolean = false): void {
    this.isSprinting = isSprinting;
    const len = Math.sqrt(inputX * inputX + inputZ * inputZ);
    if (len > 0.001) {
      this.desiredMoveDir.set(inputX / len, 0, inputZ / len);
    } else {
      this.desiredMoveDir.set(0, 0, 0);
    }
  }

  public setDesiredWorldDirection(dir: THREE.Vector3, isSprinting: boolean = false): void {
    this.isSprinting = isSprinting;
    if (dir.lengthSq() > 0.001) {
      this.desiredMoveDir.copy(dir).normalize();
    } else {
      this.desiredMoveDir.set(0, 0, 0);
    }
  }

  public teleport(pos: THREE.Vector3, yaw?: number): void {
    this.position.copy(pos);
    this.velocity.set(0, 0, 0);
    this.groundHeight = this.groundDetector.getGroundHeightAt(pos.x, pos.z);
    this.position.y = Math.max(pos.y, this.groundHeight);
    this.isGrounded = this.position.y <= this.groundHeight + 0.05;
    this.isFalling = !this.isGrounded;
    if (yaw !== undefined) this.yaw = yaw;
  }

  /**
   * Evaluates autonomous steering with obstacle avoidance and agent separation.
   */
  public steerTowards(
    targetPos: THREE.Vector3,
    nearbyAgentPositions: THREE.Vector3[] = []
  ): void {
    const toTarget = new THREE.Vector3(
      targetPos.x - this.position.x,
      0,
      targetPos.z - this.position.z
    );
    const distToTarget = toTarget.length();

    if (distToTarget < 0.25) {
      this.setMoveInput(0, 0, false);
      return;
    }

    const seekDir = toTarget.clone().normalize();

    // 1. Whisker Raycasts for Obstacle Avoidance
    let avoidSteer = new THREE.Vector3(0, 0, 0);
    const whiskerLength = 2.4;
    const angles = [0, 0.52, -0.52]; // 0 deg, +30 deg, -30 deg

    for (const ang of angles) {
      const rotAngle = Math.atan2(seekDir.x, seekDir.z) + ang;
      const testPoint = new THREE.Vector3(
        this.position.x + Math.sin(rotAngle) * whiskerLength,
        this.position.y,
        this.position.z + Math.cos(rotAngle) * whiskerLength
      );
      const hit = this.collisionManager.checkCollision(
        testPoint,
        this.config.capsuleRadius,
        this.config.capsuleHeight,
        CollisionLayer.FURNITURE | CollisionLayer.BOUNDARY
      );
      if (hit.hasCollision && hit.normal) {
        avoidSteer.add(hit.normal.clone().multiplyScalar(1.5));
      }
    }

    // 2. Character Separation Forces
    let separation = new THREE.Vector3(0, 0, 0);
    const separationRadius = Math.max(1.8, this.config.capsuleRadius * 3.5);

    for (const otherPos of nearbyAgentPositions) {
      const diff = new THREE.Vector3(
        this.position.x - otherPos.x,
        0,
        this.position.z - otherPos.z
      );
      const d = diff.length();
      if (d > 0.01 && d < separationRadius) {
        separation.add(diff.normalize().multiplyScalar((separationRadius - d) / separationRadius));
      }
    }

    // Composite desired direction
    const composite = seekDir
      .add(avoidSteer.multiplyScalar(1.2))
      .add(separation.multiplyScalar(0.8));

    if (composite.lengthSq() > 0.001) {
      composite.normalize();
      this.setDesiredWorldDirection(composite, false);
      this.yaw = Math.atan2(composite.x, composite.z);
    } else {
      this.setMoveInput(0, 0, false);
    }
  }

  /**
   * Fixed-timestep physics update.
   */
  public update(dt: number): void {
    const targetSpeed = this.isSprinting ? this.config.sprintSpeed : this.config.walkSpeed;
    const targetVx = this.desiredMoveDir.x * targetSpeed;
    const targetVz = this.desiredMoveDir.z * targetSpeed;

    const hasInput = this.desiredMoveDir.lengthSq() > 0.001;

    // 1. Horizontal Acceleration & Deceleration (Friction)
    if (hasInput) {
      const diffX = targetVx - this.velocity.x;
      const diffZ = targetVz - this.velocity.z;
      const maxChange = this.config.acceleration * dt;
      this.velocity.x += Math.max(-maxChange, Math.min(maxChange, diffX));
      this.velocity.z += Math.max(-maxChange, Math.min(maxChange, diffZ));
    } else {
      const speed = Math.sqrt(this.velocity.x * this.velocity.x + this.velocity.z * this.velocity.z);
      if (speed > 0.001) {
        const drop = Math.min(speed, this.config.deceleration * dt);
        this.velocity.x -= (this.velocity.x / speed) * drop;
        this.velocity.z -= (this.velocity.z / speed) * drop;
      } else {
        this.velocity.x = 0;
        this.velocity.z = 0;
      }
    }

    // 2. Vertical Kinematics & Gravity
    if (!this.isGrounded) {
      this.velocity.y += this.config.gravity * dt;
      if (this.velocity.y < this.config.terminalVelocity) {
        this.velocity.y = this.config.terminalVelocity;
      }
    }

    // 3. Horizontal Collision & Sliding Resolution
    const slideRes = this.collisionManager.resolveSliding(
      this.position,
      this.velocity,
      this.config.capsuleRadius,
      this.config.capsuleHeight,
      dt,
      CollisionLayer.FURNITURE | CollisionLayer.BOUNDARY | CollisionLayer.STATIC_TERRAIN
    );

    this.position.x = slideRes.nextPosition.x;
    this.position.z = slideRes.nextPosition.z;
    this.velocity.x = slideRes.effectiveVelocity.x;
    this.velocity.z = slideRes.effectiveVelocity.z;

    // 4. Ground Detection & Stepping
    const groundRes = this.groundDetector.detectGround(
      this.position,
      this.velocity.y,
      dt,
      this.config.stepUpHeight
    );
    this.groundHeight = groundRes.groundHeight;

    if (this.isGrounded) {
      if (this.position.y < this.groundHeight) {
        // Step-up or snap to ground
        this.position.y = this.groundHeight;
        this.velocity.y = 0;
      } else if (this.position.y > this.groundHeight + 0.1) {
        // Walked off an edge: begin physical fall
        this.isGrounded = false;
        this.isFalling = true;
      } else {
        // Continuous ground adherence
        this.position.y = this.groundHeight;
        this.velocity.y = 0;
      }
    } else {
      // Airborne integration
      this.position.y += this.velocity.y * dt;
      if (this.position.y <= this.groundHeight) {
        // Landed on surface
        this.position.y = this.groundHeight;
        this.velocity.y = 0;
        this.isGrounded = true;
        this.isFalling = false;
      }
    }

    // 5. Island Perimeter Boundary Clamping
    const boundaryRes = this.boundaryManager.clampToBounds(this.position, this.config.capsuleRadius);
    if (boundaryRes.wasClamped) {
      this.position.copy(boundaryRes.position);
      this.velocity.x = 0;
      this.velocity.z = 0;
    }
  }

  public getGroundSpeed(): number {
    return Math.sqrt(this.velocity.x * this.velocity.x + this.velocity.z * this.velocity.z);
  }

  public getLegSwingFrequency(baseFreq: number = 8.0): number {
    const speed = this.getGroundSpeed();
    if (speed < 0.05) return 0;
    const ratio = Math.min(2.0, speed / this.config.walkSpeed);
    return baseFreq * ratio;
  }
}
