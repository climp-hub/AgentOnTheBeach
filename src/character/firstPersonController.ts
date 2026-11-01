import * as THREE from 'three';
import { IVoxelCharacter } from './types';
import { InteractionRegistry, IInteractable } from './interaction';
import {
  PhysicsWorld,
  CollisionManager,
  GroundDetector,
  EnvironmentBoundaryManager,
  KinematicCharacterController,
  CollisionLayer,
  BoxCollider
} from '../physics';

export interface BoxObstacle {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface FirstPersonControllerOptions {
  walkSpeed?: number;
  sprintSpeed?: number;
  eyeHeight?: number;
  playerRadius?: number;
  interactionDistance?: number;
  physicsWorld?: PhysicsWorld;
}

export class FirstPersonBossController {
  private camera: THREE.PerspectiveCamera;
  private scene: THREE.Scene;
  private domElement: any;
  private bossCharacter: IVoxelCharacter | null = null;
  private interactionRegistry: InteractionRegistry;

  // Physics Architecture Subsystems
  public physicsWorld: PhysicsWorld;
  public collisionManager: CollisionManager;
  public groundDetector: GroundDetector;
  public boundaryManager: EnvironmentBoundaryManager;
  public kinematicController: KinematicCharacterController;

  // Configuration
  public walkSpeed: number;
  public sprintSpeed: number;
  public eyeHeight: number;
  public playerRadius: number;
  public interactionDistance: number;

  // State
  public enabled: boolean = false;
  public isPointerLocked: boolean = false;
  public isSitting: boolean = false;
  public isDrinking: boolean = false;
  public isSmoking: boolean = false;
  public currentSeat: IInteractable | null = null;

  // Transform & Kinematics
  public position: THREE.Vector3 = new THREE.Vector3(0, 2.8, -2);
  public velocity: THREE.Vector3 = new THREE.Vector3();
  public pitch: number = 0; // Look up/down (radians)
  public yaw: number = 0;   // Look left/right (radians)

  // Input State
  public keys = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    sprint: false
  };

  // Obstacle AABBs (preserved for backwards-compatibility)
  private obstacles: BoxObstacle[] = [];

  // Previous camera state for seamless return
  private savedCameraPos: THREE.Vector3 = new THREE.Vector3(40, 28, 48);
  private savedCameraTarget: THREE.Vector3 = new THREE.Vector3(0, 4, 0);

  // Leisure visual props
  private beerProp: THREE.Group | null = null;
  private smokeParticles: THREE.Points | null = null;
  private smokeLifetimes: Float32Array | null = null;
  private leisureTimer: number = 0;
  private lastActiveInteractableId: string | null = null;

  constructor(
    camera: THREE.PerspectiveCamera,
    scene: THREE.Scene,
    domElement: any,
    interactionRegistry?: InteractionRegistry,
    options?: FirstPersonControllerOptions
  ) {
    this.camera = camera;
    this.scene = scene;
    this.domElement = domElement;
    this.interactionRegistry = interactionRegistry || InteractionRegistry.getInstance();

    this.walkSpeed = options?.walkSpeed ?? 4.5;
    this.sprintSpeed = options?.sprintSpeed ?? 7.5;
    this.eyeHeight = options?.eyeHeight ?? 1.5;
    this.playerRadius = options?.playerRadius ?? 0.45;
    this.interactionDistance = options?.interactionDistance ?? 3.5;

    // Initialize Physics Subsystems
    this.collisionManager = new CollisionManager();
    this.groundDetector = new GroundDetector();
    this.boundaryManager = new EnvironmentBoundaryManager();
    this.physicsWorld = options?.physicsWorld || new PhysicsWorld(
      this.collisionManager,
      this.groundDetector,
      this.boundaryManager
    );

    this.kinematicController = new KinematicCharacterController(
      this.collisionManager,
      this.groundDetector,
      this.boundaryManager,
      this.position,
      {
        walkSpeed: this.walkSpeed,
        sprintSpeed: this.sprintSpeed,
        acceleration: 200.0,
        deceleration: 120.0,
        gravity: -18.0,
        terminalVelocity: -24.0,
        capsuleRadius: this.playerRadius,
        capsuleHeight: 1.80,
        stepUpHeight: 0.45,
        slopeLimitDeg: 45.0
      }
    );

    this.physicsWorld.registerCharacterController(this.kinematicController);
    this.initDefaultObstacles();
  }

  public setBossCharacter(char: IVoxelCharacter | null): void {
    this.bossCharacter = char;
    if (char) {
      this.position.copy(char.group.position);
      this.kinematicController.teleport(char.group.position, char.group.rotation.y);
      this.yaw = char.group.rotation.y;
      if (this.enabled && char.joints?.headPivot) {
        char.joints.headPivot.visible = false;
      }
    }
  }

  public getBossCharacter(): IVoxelCharacter | null {
    return this.bossCharacter;
  }

  private initDefaultObstacles(): void {
    // Populate legacy obstacles array from collisionManager colliders for backwards compatibility
    for (const c of this.collisionManager.getAllColliders()) {
      if (c.shape === 'box') {
        this.obstacles.push({
          id: c.id,
          minX: c.minX,
          maxX: c.maxX,
          minZ: c.minZ,
          maxZ: c.maxZ
        });
      }
    }
  }

  public addObstacle(obstacle: BoxObstacle): void {
    this.obstacles.push(obstacle);
    this.collisionManager.addCollider({
      id: obstacle.id,
      shape: 'box',
      layer: CollisionLayer.FURNITURE,
      minX: obstacle.minX,
      maxX: obstacle.maxX,
      minZ: obstacle.minZ,
      maxZ: obstacle.maxZ
    });
  }

  public clearObstacles(): void {
    this.obstacles = [];
    this.collisionManager.clearColliders();
  }

  public setPosition(pos: THREE.Vector3, yaw?: number): void {
    this.position.copy(pos);
    this.kinematicController.teleport(pos, yaw);
    if (yaw !== undefined) {
      this.yaw = yaw;
    }
    if (this.bossCharacter) {
      this.bossCharacter.group.position.copy(pos);
      if (yaw !== undefined) {
        this.bossCharacter.group.rotation.y = yaw;
      }
    }
    this.updateCameraTransform();
  }

  /**
   * Enables first person mode, positioning the player at the Boss avatar.
   */
  public enable(savedCamPos?: THREE.Vector3, savedCamTarget?: THREE.Vector3): void {
    if (this.enabled) return;
    this.enabled = true;

    if (savedCamPos) this.savedCameraPos.copy(savedCamPos);
    if (savedCamTarget) this.savedCameraTarget.copy(savedCamTarget);

    if (this.bossCharacter) {
      this.position.copy(this.bossCharacter.group.position);
      this.kinematicController.teleport(this.bossCharacter.group.position, this.bossCharacter.group.rotation.y);
      this.yaw = this.bossCharacter.group.rotation.y;
      // Hide Boss head to prevent camera clipping inside the avatar's own geometry
      if (this.bossCharacter.joints?.headPivot) {
        this.bossCharacter.joints.headPivot.visible = false;
      }
    }

    this.updateCameraTransform();
  }

  /**
   * Disables first person mode and restores third-person view.
   */
  public disable(): { savedPos: THREE.Vector3; savedTarget: THREE.Vector3 } {
    if (!this.enabled) {
      return { savedPos: this.savedCameraPos, savedTarget: this.savedCameraTarget };
    }

    this.enabled = false;
    this.isPointerLocked = false;
    this.resetInputKeys();

    if (this.isSitting) {
      this.standUp();
    }
    this.cancelLeisure();

    // Restore Boss head visibility
    if (this.bossCharacter && this.bossCharacter.joints?.headPivot) {
      this.bossCharacter.joints.headPivot.visible = true;
    }

    return {
      savedPos: this.savedCameraPos.clone(),
      savedTarget: this.savedCameraTarget.clone()
    };
  }

  public setPointerLocked(locked: boolean): void {
    this.isPointerLocked = locked;
  }

  public handleMouseMove(movementX: number, movementY: number, sensitivity: number = 0.0022): void {
    if (!this.enabled || !this.isPointerLocked) return;

    this.yaw -= movementX * sensitivity;
    this.pitch -= movementY * sensitivity;

    // Clamp vertical look between -80 and +80 degrees
    const maxPitch = Math.PI * 0.44;
    this.pitch = Math.max(-maxPitch, Math.min(maxPitch, this.pitch));
  }

  public resetInputKeys(): void {
    this.keys.forward = false;
    this.keys.backward = false;
    this.keys.left = false;
    this.keys.right = false;
    this.keys.sprint = false;
    this.kinematicController.setMoveInput(0, 0, false);
  }

  public getLookDirection(target: THREE.Vector3 = new THREE.Vector3()): THREE.Vector3 {
    target.set(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch)
    ).normalize();
    return target;
  }

  /**
   * Determines the ground Y coordinate for any given (x, z) on the island.
   */
  public getGroundHeightAt(x: number, z: number): number {
    return this.groundDetector.getGroundHeightAt(x, z);
  }

  /**
   * Checks collision against world boundaries and bounding box obstacles.
   */
  public checkCollision(testPos: THREE.Vector3): boolean {
    // 1. Island World Boundaries
    if (!this.boundaryManager.isWithinNavigableZone(testPos.x, testPos.z)) {
      return true;
    }

    // 2. Comprehensive Colliders Query
    const hit = this.collisionManager.checkCollision(
      testPos,
      this.playerRadius,
      1.80,
      CollisionLayer.FURNITURE | CollisionLayer.BOUNDARY | CollisionLayer.INTERACTIVE
    );

    return hit.hasCollision;
  }

  /**
   * Contextual interaction check.
   */
  public getActiveInteractable(): IInteractable | null {
    if (!this.enabled) return null;
    const lookDir = this.getLookDirection();
    const best = this.interactionRegistry.findBestInteractable(
      this.position,
      lookDir,
      this.interactionDistance,
      0.25,
      this.lastActiveInteractableId || undefined
    );
    this.lastActiveInteractableId = best ? best.id : null;
    return best;
  }

  /**
   * Triggers interaction with eligible object in view.
   */
  public interactWithActive(): boolean {
    if (!this.enabled) return false;

    // If already seated, pressing interact stands up
    if (this.isSitting) {
      this.standUp();
      return true;
    }

    // If performing leisure, cancel it
    if (this.isDrinking || this.isSmoking) {
      this.cancelLeisure();
      return true;
    }

    const interactable = this.getActiveInteractable();
    if (!interactable) return false;

    switch (interactable.action) {
      case 'sit':
        this.sit(interactable);
        return true;

      case 'stand':
        this.standUp();
        return true;

      case 'drink_beer':
        this.drinkBeer();
        return true;

      case 'smoke':
        this.smoke();
        return true;

      default:
        if (interactable.onInteract) {
          interactable.onInteract({
            playerPos: this.position.clone(),
            playerLookDir: this.getLookDirection(),
            interactable,
            controller: this
          });
          return true;
        }
        return false;
    }
  }

  public sit(seat: IInteractable): void {
    this.isSitting = true;
    this.currentSeat = seat;
    this.cancelLeisure();

    // Snap Boss to seat position
    this.position.set(seat.position.x, seat.position.y, seat.position.z);
    this.kinematicController.teleport(this.position, seat.orientation);
    if (seat.orientation !== undefined) {
      this.yaw = seat.orientation;
    }

    if (this.bossCharacter) {
      this.bossCharacter.group.position.copy(this.position);
      this.bossCharacter.group.rotation.y = this.yaw;
      this.bossCharacter.setState('sitting');
    }
  }

  public standUp(): void {
    if (!this.isSitting) return;
    this.isSitting = false;
    this.currentSeat = null;

    if (this.bossCharacter) {
      this.bossCharacter.setState('idle');
    }
  }

  public drinkBeer(durationSec: number = 4.0): void {
    this.cancelLeisure();
    this.isDrinking = true;
    this.leisureTimer = durationSec;

    if (this.bossCharacter) {
      this.bossCharacter.setState('interacting');
      this.bossCharacter.setHandItemVisible(true);
      if (this.bossCharacter.joints?.rightShoulderPivot) {
        this.bossCharacter.joints.rightShoulderPivot.rotation.x = -1.2;
      }
      if (this.bossCharacter.joints?.rightElbowPivot) {
        this.bossCharacter.joints.rightElbowPivot.rotation.x = -0.9;
      }
    }
  }

  public smoke(durationSec: number = 6.0): void {
    this.cancelLeisure();
    this.isSmoking = true;
    this.leisureTimer = durationSec;

    if (this.bossCharacter) {
      this.bossCharacter.setState('interacting');
      if (this.bossCharacter.joints?.rightShoulderPivot) {
        this.bossCharacter.joints.rightShoulderPivot.rotation.x = -1.1;
      }
    }

    this.createOrActivateSmokeParticles();
  }

  public cancelLeisure(): void {
    this.isDrinking = false;
    this.isSmoking = false;
    this.leisureTimer = 0;

    if (this.bossCharacter) {
      this.bossCharacter.setHandItemVisible(false);
      if (!this.isSitting) {
        this.bossCharacter.setState('idle');
      } else {
        this.bossCharacter.setState('sitting');
      }
      if (this.bossCharacter.joints?.rightShoulderPivot) {
        this.bossCharacter.joints.rightShoulderPivot.rotation.set(0, 0, 0);
      }
      if (this.bossCharacter.joints?.rightElbowPivot) {
        this.bossCharacter.joints.rightElbowPivot.rotation.set(0, 0, 0);
      }
    }

    if (this.smokeParticles) {
      this.smokeParticles.visible = false;
    }
  }

  private createOrActivateSmokeParticles(): void {
    if (!this.smokeParticles) {
      const particleCount = 12;
      const geo = new THREE.BufferGeometry();
      const posArr = new Float32Array(particleCount * 3);
      this.smokeLifetimes = new Float32Array(particleCount);

      for (let i = 0; i < particleCount; i++) {
        posArr[i * 3 + 0] = 0;
        posArr[i * 3 + 1] = 0;
        posArr[i * 3 + 2] = 0;
        this.smokeLifetimes[i] = (i / particleCount) * 1.5;
      }

      geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));

      const mat = new THREE.PointsMaterial({
        color: 0xd1d5db,
        size: 0.22,
        transparent: true,
        opacity: 0.65,
        depthWrite: false
      });

      this.smokeParticles = new THREE.Points(geo, mat);
      this.scene.add(this.smokeParticles);
    }

    this.smokeParticles.visible = true;
    this.smokeParticles.position.set(
      this.position.x,
      this.position.y + this.eyeHeight - 0.2,
      this.position.z
    );
  }

  private updateSmokeParticles(delta: number): void {
    if (!this.smokeParticles || !this.smokeParticles.visible || !this.smokeLifetimes) return;

    const posAttr = this.smokeParticles.geometry.getAttribute('position') as THREE.BufferAttribute;
    const posArr = posAttr.array as Float32Array;
    const count = posArr.length / 3;

    for (let i = 0; i < count; i++) {
      this.smokeLifetimes[i] += delta;
      if (this.smokeLifetimes[i] > 1.5) {
        this.smokeLifetimes[i] = 0;
        posArr[i * 3 + 0] = (Math.random() - 0.5) * 0.1;
        posArr[i * 3 + 1] = 0;
        posArr[i * 3 + 2] = -0.3 + (Math.random() - 0.5) * 0.1;
      } else {
        posArr[i * 3 + 0] += (Math.random() - 0.45) * 0.05 * delta;
        posArr[i * 3 + 1] += 0.65 * delta;
        posArr[i * 3 + 2] += (Math.random() - 0.5) * 0.05 * delta;
      }
    }

    posAttr.needsUpdate = true;
  }

  /**
   * Main per-frame update loop with deterministic fixed-timestep physics.
   */
  public update(deltaTime: number, elapsedTime: number): void {
    if (!this.enabled) return;

    // Handle leisure countdown
    if (this.isDrinking || this.isSmoking) {
      this.leisureTimer -= deltaTime;
      if (this.isSmoking) {
        this.updateSmokeParticles(deltaTime);
      }
      if (this.leisureTimer <= 0) {
        this.cancelLeisure();
      }
    }

    // If seated, handle stand up input or suppress horizontal movement
    if (this.isSitting) {
      if (this.keys.forward || this.keys.backward || this.keys.left || this.keys.right) {
        this.standUp();
      } else {
        this.updateCameraTransform();
        return;
      }
    }

    // Calculate movement vector in player orientation space
    const moveX = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
    const moveZ = (this.keys.backward ? 1 : 0) - (this.keys.forward ? 1 : 0);
    const isMoving = moveX !== 0 || moveZ !== 0;

    if (isMoving) {
      if (this.isDrinking || this.isSmoking) {
        this.cancelLeisure();
      }

      const angle = this.yaw;
      const fwdX = -Math.sin(angle);
      const fwdZ = -Math.cos(angle);
      const rightX = Math.cos(angle);
      const rightZ = -Math.sin(angle);

      const worldDirX = fwdX * (-moveZ) + rightX * moveX;
      const worldDirZ = fwdZ * (-moveZ) + rightZ * moveX;

      this.kinematicController.setDesiredWorldDirection(
        new THREE.Vector3(worldDirX, 0, worldDirZ),
        this.keys.sprint
      );
    } else {
      this.kinematicController.setMoveInput(0, 0, false);
    }

    // Step physics world with accumulator
    this.physicsWorld.step(deltaTime);

    // Sync kinematic controller transform to this controller
    this.position.copy(this.kinematicController.position);
    this.velocity.copy(this.kinematicController.velocity);

    if (isMoving) {
      if (this.bossCharacter && !this.isDrinking && !this.isSmoking) {
        this.bossCharacter.group.position.copy(this.position);
        this.bossCharacter.group.rotation.y = this.yaw;
        this.bossCharacter.setState('walking');
      }
    } else {
      if (this.bossCharacter && !this.isDrinking && !this.isSmoking && !this.isSitting) {
        this.bossCharacter.setState('idle');
      }
    }

    this.updateCameraTransform();
  }

  private updateCameraTransform(): void {
    this.camera.position.set(
      this.position.x,
      this.position.y + this.eyeHeight,
      this.position.z
    );
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  public dispose(): void {
    this.disable();
    this.physicsWorld.unregisterCharacterController(this.kinematicController);
    if (this.smokeParticles) {
      if (this.smokeParticles.geometry) this.smokeParticles.geometry.dispose();
      if (this.smokeParticles.material) {
        (this.smokeParticles.material as THREE.Material).dispose();
      }
      this.scene.remove(this.smokeParticles);
      this.smokeParticles = null;
    }
  }
}
