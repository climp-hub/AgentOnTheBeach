import { CharacterAnimationState, CharacterJoints } from './types';

export interface AnimationKinematicsConfig {
  walkSpeed: number;
  bobIntensity: number;
  typingSpeed: number;
}

export const DEFAULT_KINEMATICS: AnimationKinematicsConfig = {
  walkSpeed: 8.0,
  bobIntensity: 0.12,
  typingSpeed: 14.0
};

/**
 * Character animation state machine that drives joint rotations and positions
 * smoothly across states without allocating memory during the render loop.
 */
export class CharacterAnimationStateMachine {
  private currentState: CharacterAnimationState = 'idle';
  private previousState: CharacterAnimationState = 'idle';
  private stateTime: number = 0;
  private transitionAlpha: number = 1.0;
  private config: AnimationKinematicsConfig;

  // Speeches and gestures
  public isSpeaking: boolean = false;
  public voiceState: 'LISTENING' | 'THINKING' | 'SPEAKING' = 'SPEAKING';

  constructor(config: AnimationKinematicsConfig = DEFAULT_KINEMATICS) {
    this.config = config;
  }

  public setState(nextState: CharacterAnimationState): void {
    if (this.currentState === nextState) return;
    this.previousState = this.currentState;
    this.currentState = nextState;
    this.stateTime = 0;
    this.transitionAlpha = 0.0;
  }

  public getState(): CharacterAnimationState {
    return this.currentState;
  }

  /**
   * Evaluates kinematics for joints at current elapsedTime.
   * Completely allocation-free.
   */
  public update(joints: CharacterJoints, deltaTime: number, elapsedTime: number, isMoving: boolean, groundSpeed?: number): void {
    this.stateTime += deltaTime;
    if (this.transitionAlpha < 1.0) {
      this.transitionAlpha = Math.min(1.0, this.transitionAlpha + deltaTime * 5.0);
    }

    // Seated and sit/stand transition states must NEVER auto-transition to walking prematurely
    const isSeatedState = (
      this.currentState === 'sitting' ||
      this.currentState === 'typing' ||
      this.currentState === 'using_laptop' ||
      this.currentState === 'reading' ||
      this.currentState === 'thinking' ||
      this.currentState === 'sitting_down' ||
      this.currentState === 'meeting' ||
      this.currentState === 'coffee_break' ||
      (this.currentState === 'standing_up' && this.stateTime < 0.6)
    );
    let effectiveState: CharacterAnimationState = this.currentState;
    if (this.currentState === 'standing_up' && this.stateTime >= 0.6) {
      effectiveState = isMoving ? 'walking' : 'idle';
      this.currentState = effectiveState;
    } else if (isMoving && !isSeatedState) {
      effectiveState = (this.currentState === 'running') ? 'running' : 'walking';
    } else if (!isMoving && (this.currentState === 'walking' || this.currentState === 'running')) {
      // Invariant: Stationary characters must stop walking and be idle
      effectiveState = 'idle';
    }

    switch (effectiveState) {
      case 'running':
        this.applyRunning(joints, elapsedTime, groundSpeed);
        break;
      case 'walking':
        this.applyWalking(joints, elapsedTime, groundSpeed);
        break;
      case 'sitting':
        this.applySitting(joints, elapsedTime);
        break;
      case 'sitting_down':
        this.applySittingDown(joints, this.stateTime);
        break;
      case 'standing_up':
        this.applyStandingUp(joints, this.stateTime);
        break;
      case 'typing':
        this.applyTyping(joints, elapsedTime);
        break;
      case 'using_laptop':
        this.applyUsingLaptop(joints, elapsedTime);
        break;
      case 'reading':
        this.applyReading(joints, elapsedTime);
        break;
      case 'thinking':
        this.applyThinking(joints, elapsedTime);
        break;
      case 'talking':
        this.applyTalking(joints, elapsedTime);
        break;
      case 'collaborating':
        this.applyCollaborating(joints, elapsedTime);
        break;
      case 'meeting':
        this.applyMeeting(joints, elapsedTime);
        break;
      case 'coffee_break':
        this.applyCoffeeBreak(joints, elapsedTime);
        break;
      case 'waiting':
        this.applyWaiting(joints, elapsedTime);
        break;
      case 'interacting':
        this.applyInteracting(joints, elapsedTime);
        break;
      case 'idle':
      default:
        this.applyIdle(joints, elapsedTime);
        break;
    }

    // Overlay active speaking gestures if enabled
    if (this.isSpeaking && effectiveState !== 'walking') {
      this.applySpeakingOverlay(joints, elapsedTime);
    }
  }

  private applyIdle(joints: CharacterJoints, t: number): void {
    const breath = Math.sin(t * 2.2) * 0.02;

    joints.pelvis.position.y = 0.85 + breath;
    joints.pelvis.rotation.set(0, 0, 0);

    // Spine & Head
    joints.torso.rotation.set(breath * 0.5, 0, 0);
    joints.headPivot.rotation.set(
      Math.sin(t * 1.2) * 0.03,
      Math.sin(t * 0.7) * 0.04,
      0
    );

    // Arms relaxed at sides
    joints.leftShoulderPivot.rotation.set(Math.sin(t * 2.2) * 0.05, 0, 0.05);
    joints.leftElbowPivot.rotation.set(0.1, 0, 0);
    joints.rightShoulderPivot.rotation.set(-Math.sin(t * 2.2) * 0.05, 0, -0.05);
    joints.rightElbowPivot.rotation.set(0.1, 0, 0);

    // Legs straight
    joints.leftHipPivot.rotation.set(0, 0, 0);
    joints.leftKneePivot.rotation.set(0, 0, 0);
    joints.rightHipPivot.rotation.set(0, 0, 0);
    joints.rightKneePivot.rotation.set(0, 0, 0);
  }

  private applyWalking(joints: CharacterJoints, t: number, groundSpeed?: number): void {
    const effectiveWalkSpeed = (groundSpeed !== undefined && groundSpeed > 0.05)
      ? Math.min(14.0, Math.max(3.0, this.config.walkSpeed * (groundSpeed / 3.2)))
      : this.config.walkSpeed;
    const phase = t * effectiveWalkSpeed;
    const legSwing = Math.sin(phase) * 0.65;
    const armSwing = Math.sin(phase) * 0.65;
    const bob = Math.abs(Math.sin(phase)) * this.config.bobIntensity;

    joints.pelvis.position.y = 0.85 + bob;
    joints.pelvis.rotation.y = Math.sin(phase) * 0.06;

    // Torso slight forward lean
    joints.torso.rotation.set(0.08, 0, 0);
    joints.headPivot.rotation.set(-0.04, 0, 0);

    // Arms swing opposite to legs
    joints.leftShoulderPivot.rotation.set(armSwing, 0, 0.05);
    joints.leftElbowPivot.rotation.set(Math.max(0.1, -armSwing * 0.4), 0, 0);

    joints.rightShoulderPivot.rotation.set(-armSwing, 0, -0.05);
    joints.rightElbowPivot.rotation.set(Math.max(0.1, armSwing * 0.4), 0, 0);

    // Legs swing & knee flex
    joints.leftHipPivot.rotation.set(-legSwing, 0, 0);
    joints.leftKneePivot.rotation.set(legSwing < 0 ? -legSwing * 0.85 : 0.05, 0, 0);

    joints.rightHipPivot.rotation.set(legSwing, 0, 0);
    joints.rightKneePivot.rotation.set(legSwing > 0 ? legSwing * 0.85 : 0.05, 0, 0);
  }

  private applyRunning(joints: CharacterJoints, t: number, groundSpeed?: number): void {
    const runSpeed = 12.0;
    const phase = t * runSpeed;
    const legSwing = Math.sin(phase) * 1.1;
    const armSwing = Math.sin(phase) * 1.0;
    const bob = Math.abs(Math.sin(phase)) * 0.18;

    joints.pelvis.position.y = 0.85 + bob;
    joints.pelvis.rotation.y = Math.sin(phase) * 0.12;

    // Pronounced forward athletic sprint lean
    joints.torso.rotation.set(0.22, 0, 0);
    joints.headPivot.rotation.set(-0.12, 0, 0);

    // Dynamic 90-degree bent arm pumping
    joints.leftShoulderPivot.rotation.set(armSwing * 1.1, 0, 0.08);
    joints.leftElbowPivot.rotation.set(1.4, 0, 0);

    joints.rightShoulderPivot.rotation.set(-armSwing * 1.1, 0, -0.08);
    joints.rightElbowPivot.rotation.set(1.4, 0, 0);

    // Deep knee tucks & leg extension
    joints.leftHipPivot.rotation.set(-legSwing, 0, 0);
    joints.leftKneePivot.rotation.set(legSwing < 0 ? -legSwing * 1.25 : 0.1, 0, 0);

    joints.rightHipPivot.rotation.set(legSwing, 0, 0);
    joints.rightKneePivot.rotation.set(legSwing > 0 ? legSwing * 1.25 : 0.1, 0, 0);
  }

  private applySitting(joints: CharacterJoints, t: number): void {
    const breath = Math.sin(t * 2.0) * 0.015;

    // Pelvis lowered to chair seat height
    joints.pelvis.position.y = 0.52 + breath;
    joints.pelvis.rotation.set(0, 0, 0);

    joints.torso.rotation.set(-0.05, 0, 0);
    joints.headPivot.rotation.set(0.05, Math.sin(t * 0.8) * 0.05, 0);

    // Arms resting on knees/lap
    joints.leftShoulderPivot.rotation.set(-0.55, 0, 0.1);
    joints.leftElbowPivot.rotation.set(0.95, 0, 0);

    joints.rightShoulderPivot.rotation.set(-0.55, 0, -0.1);
    joints.rightElbowPivot.rotation.set(0.95, 0, 0);

    // Hips 90 deg forward, knees 90 deg down
    joints.leftHipPivot.rotation.set(-1.57, 0, 0.04);
    joints.leftKneePivot.rotation.set(1.57, 0, 0);

    joints.rightHipPivot.rotation.set(-1.57, 0, -0.04);
    joints.rightKneePivot.rotation.set(1.57, 0, 0);
  }

  private applySittingDown(joints: CharacterJoints, stateTime: number): void {
    const progress = Math.min(1.0, Math.max(0.0, stateTime / 0.6));
    const smoothProgress = progress * progress * (3 - 2 * progress); // smoothstep
    
    // Smooth transition from standing 0.85m to seated 0.52m
    joints.pelvis.position.y = 0.85 - (0.85 - 0.52) * smoothProgress;
    joints.pelvis.rotation.set(0, 0, 0);

    // Torso balances center of mass
    joints.torso.rotation.set(0.18 * Math.sin(smoothProgress * Math.PI), 0, 0);
    joints.headPivot.rotation.set(0.05, 0, 0);

    // Arms guide downward toward chair arms
    joints.leftShoulderPivot.rotation.set(-0.55 * smoothProgress, 0, 0.1);
    joints.leftElbowPivot.rotation.set(0.95 * smoothProgress, 0, 0);
    joints.rightShoulderPivot.rotation.set(-0.55 * smoothProgress, 0, -0.1);
    joints.rightElbowPivot.rotation.set(0.95 * smoothProgress, 0, 0);

    // Hips & knees bend into 90 degrees
    joints.leftHipPivot.rotation.set(-1.57 * smoothProgress, 0, 0.04 * smoothProgress);
    joints.leftKneePivot.rotation.set(1.57 * smoothProgress, 0, 0);
    joints.rightHipPivot.rotation.set(-1.57 * smoothProgress, 0, -0.04 * smoothProgress);
    joints.rightKneePivot.rotation.set(1.57 * smoothProgress, 0, 0);
  }

  private applyStandingUp(joints: CharacterJoints, stateTime: number): void {
    const progress = Math.min(1.0, Math.max(0.0, stateTime / 0.6));
    const smoothProgress = progress * progress * (3 - 2 * progress); // smoothstep
    const invProgress = 1.0 - smoothProgress;

    // Smooth transition from seated 0.52m to standing 0.85m
    joints.pelvis.position.y = 0.52 + (0.85 - 0.52) * smoothProgress;
    joints.pelvis.rotation.set(0, 0, 0);

    // Torso push-off impulse
    joints.torso.rotation.set(0.20 * Math.sin(invProgress * Math.PI), 0, 0);
    joints.headPivot.rotation.set(0.02, 0, 0);

    // Arms push off chair armrests
    joints.leftShoulderPivot.rotation.set(-0.55 * invProgress, 0, 0.05);
    joints.leftElbowPivot.rotation.set(0.95 * invProgress, 0, 0);
    joints.rightShoulderPivot.rotation.set(-0.55 * invProgress, 0, -0.05);
    joints.rightElbowPivot.rotation.set(0.95 * invProgress, 0, 0);

    // Hips & knees extend to straight standing
    joints.leftHipPivot.rotation.set(-1.57 * invProgress, 0, 0.04 * invProgress);
    joints.leftKneePivot.rotation.set(1.57 * invProgress, 0, 0);
    joints.rightHipPivot.rotation.set(-1.57 * invProgress, 0, -0.04 * invProgress);
    joints.rightKneePivot.rotation.set(1.57 * invProgress, 0, 0);
  }

  private applyTyping(joints: CharacterJoints, t: number): void {
    // Seated posture at workstation
    joints.pelvis.position.y = 0.52;
    joints.pelvis.rotation.set(0, 0, 0);

    // Slight forward work posture
    joints.torso.rotation.set(0.1, 0, 0);
    joints.headPivot.rotation.set(0.22, Math.sin(t * 1.5) * 0.04, 0);

    // Rapid keyboard tapping kinematics
    const typeL = Math.sin(t * this.config.typingSpeed) * 0.06;
    const typeR = Math.cos(t * this.config.typingSpeed) * 0.06;

    joints.leftShoulderPivot.rotation.set(-0.82 + typeL, 0.1, 0.12);
    joints.leftElbowPivot.rotation.set(1.1 + typeL, 0, 0);

    joints.rightShoulderPivot.rotation.set(-0.82 + typeR, -0.1, -0.12);
    joints.rightElbowPivot.rotation.set(1.1 + typeR, 0, 0);

    // Seated legs
    joints.leftHipPivot.rotation.set(-1.57, 0, 0.03);
    joints.leftKneePivot.rotation.set(1.57, 0, 0);
    joints.rightHipPivot.rotation.set(-1.57, 0, -0.03);
    joints.rightKneePivot.rotation.set(1.57, 0, 0);
  }

  private applyUsingLaptop(joints: CharacterJoints, t: number): void {
    joints.pelvis.position.y = 0.52;
    joints.pelvis.rotation.set(0, 0, 0);

    // Torso leaned forward focused on compact laptop
    joints.torso.rotation.set(0.14, 0, 0);
    joints.headPivot.rotation.set(0.26, Math.sin(t * 1.8) * 0.03, 0);

    // Hands positioned closer together over laptop trackpad and compact keys
    const tapL = Math.sin(t * (this.config.typingSpeed * 0.9)) * 0.05;
    const tapR = Math.cos(t * (this.config.typingSpeed * 0.9)) * 0.05;

    joints.leftShoulderPivot.rotation.set(-0.72 + tapL, 0.22, 0.08);
    joints.leftElbowPivot.rotation.set(1.25 + tapL, 0, 0);

    joints.rightShoulderPivot.rotation.set(-0.72 + tapR, -0.22, -0.08);
    joints.rightElbowPivot.rotation.set(1.25 + tapR, 0, 0);

    joints.leftHipPivot.rotation.set(-1.57, 0, 0.03);
    joints.leftKneePivot.rotation.set(1.57, 0, 0);
    joints.rightHipPivot.rotation.set(-1.57, 0, -0.03);
    joints.rightKneePivot.rotation.set(1.57, 0, 0);
  }

  private applyReading(joints: CharacterJoints, t: number): void {
    joints.pelvis.position.y = 0.52;
    joints.pelvis.rotation.set(0, 0, 0);

    // Relaxed seated posture against chair backrest
    joints.torso.rotation.set(-0.04, 0, 0);
    // Head scans document left-to-right
    const scan = Math.sin(t * 0.8) * 0.12;
    joints.headPivot.rotation.set(0.24, scan, 0);

    // Left arm rests casually on desk, right arm rests on mouse / desk corner
    joints.leftShoulderPivot.rotation.set(-0.45, 0.1, 0.1);
    joints.leftElbowPivot.rotation.set(0.85, 0, 0);

    joints.rightShoulderPivot.rotation.set(-0.48, -0.08, -0.1);
    joints.rightElbowPivot.rotation.set(0.9, 0, 0);

    joints.leftHipPivot.rotation.set(-1.57, 0, 0.03);
    joints.leftKneePivot.rotation.set(1.57, 0, 0);
    joints.rightHipPivot.rotation.set(-1.57, 0, -0.03);
    joints.rightKneePivot.rotation.set(1.57, 0, 0);
  }

  private applyThinking(joints: CharacterJoints, t: number): void {
    joints.pelvis.position.y = 0.52;
    joints.pelvis.rotation.set(0, 0, 0);

    // Contemplative posture: torso tilted slightly back
    joints.torso.rotation.set(-0.06, Math.sin(t * 0.5) * 0.04, 0);
    // Head tilted up and sideways
    joints.headPivot.rotation.set(-0.14, 0.16 + Math.sin(t * 0.7) * 0.05, 0.08);

    // Right arm raised with hand to chin/temple
    joints.rightShoulderPivot.rotation.set(-1.15, -0.25, -0.2);
    joints.rightElbowPivot.rotation.set(1.65, 0, 0);

    // Left arm resting across abdomen / armrest
    joints.leftShoulderPivot.rotation.set(-0.4, 0.3, 0.15);
    joints.leftElbowPivot.rotation.set(1.1, 0, 0);

    joints.leftHipPivot.rotation.set(-1.57, 0, 0.03);
    joints.leftKneePivot.rotation.set(1.57, 0, 0);
    joints.rightHipPivot.rotation.set(-1.57, 0, -0.03);
    joints.rightKneePivot.rotation.set(1.57, 0, 0);
  }

  private applyCoffeeBreak(joints: CharacterJoints, t: number): void {
    joints.pelvis.position.y = 0.52;
    joints.pelvis.rotation.set(0, 0, 0);

    // Relaxed lounge posture
    const breath = Math.sin(t * 1.8) * 0.015;
    joints.torso.rotation.set(-0.08, 0, 0);
    joints.headPivot.rotation.set(0.02, Math.sin(t * 0.6) * 0.12, 0);

    // Right hand brings coffee mug up to sip periodically
    const sipCycle = Math.sin(t * 1.2);
    if (sipCycle > 0.4) {
      const sipT = (sipCycle - 0.4) / 0.6;
      joints.rightShoulderPivot.rotation.set(-0.8 - sipT * 0.4, 0.1, -0.15);
      joints.rightElbowPivot.rotation.set(1.2 + sipT * 0.4, 0, 0);
    } else {
      joints.rightShoulderPivot.rotation.set(-0.5, 0, -0.12);
      joints.rightElbowPivot.rotation.set(0.9, 0, 0);
    }

    // Left arm resting comfortably on sofa / table
    joints.leftShoulderPivot.rotation.set(-0.35, 0, 0.15);
    joints.leftElbowPivot.rotation.set(0.7, 0, 0);

    joints.leftHipPivot.rotation.set(-1.57, 0, 0.04);
    joints.leftKneePivot.rotation.set(1.57, 0, 0);
    joints.rightHipPivot.rotation.set(-1.57, 0, -0.04);
    joints.rightKneePivot.rotation.set(1.57, 0, 0);
  }

  private applyTalking(joints: CharacterJoints, t: number): void {
    const nod = Math.sin(t * 5.0) * 0.08;
    const sway = Math.sin(t * 2.5) * 0.06;

    joints.pelvis.position.y = 0.85;
    joints.torso.rotation.set(0.04, sway * 0.4, 0);
    joints.headPivot.rotation.set(nod, sway, 0);

    // Expressive gesturing with right arm
    const gesture = Math.sin(t * 3.5) * 0.2;
    joints.rightShoulderPivot.rotation.set(-0.65 + gesture, 0.15, -0.2);
    joints.rightElbowPivot.rotation.set(0.95 + gesture * 0.5, 0, 0);

    // Left arm relaxed or gesturing subtly
    joints.leftShoulderPivot.rotation.set(-0.25, 0, 0.1);
    joints.leftElbowPivot.rotation.set(0.35, 0, 0);

    // Standing legs
    joints.leftHipPivot.rotation.set(0, 0, 0);
    joints.leftKneePivot.rotation.set(0, 0, 0);
    joints.rightHipPivot.rotation.set(0, 0, 0);
    joints.rightKneePivot.rotation.set(0, 0, 0);
  }

  private applyCollaborating(joints: CharacterJoints, t: number): void {
    // Leaning forward in active dialogue
    const nod = Math.sin(t * 4.0) * 0.06;
    joints.pelvis.position.y = 0.85;
    joints.torso.rotation.set(0.12, 0, 0);
    joints.headPivot.rotation.set(-0.06 + nod, Math.sin(t * 2.0) * 0.08, 0);

    // Pointing / explanatory arm gesture
    joints.rightShoulderPivot.rotation.set(-1.05 + Math.sin(t * 3.0) * 0.12, 0.2, -0.15);
    joints.rightElbowPivot.rotation.set(0.5, 0, 0);

    joints.leftShoulderPivot.rotation.set(-0.4, 0, 0.15);
    joints.leftElbowPivot.rotation.set(0.8, 0, 0);

    joints.leftHipPivot.rotation.set(0.05, 0, 0);
    joints.leftKneePivot.rotation.set(0, 0, 0);
    joints.rightHipPivot.rotation.set(-0.05, 0, 0);
    joints.rightKneePivot.rotation.set(0, 0, 0);
  }

  private applyMeeting(joints: CharacterJoints, t: number): void {
    // Attentive conference table seating
    joints.pelvis.position.y = 0.52;
    joints.pelvis.rotation.set(0, 0, 0);

    // Upright executive posture
    joints.torso.rotation.set(0.02, 0, 0);
    joints.headPivot.rotation.set(
      Math.sin(t * 1.5) * 0.04,
      Math.sin(t * 0.8) * 0.12, // Tracking speakers
      0
    );

    // Arms resting formally on table
    joints.leftShoulderPivot.rotation.set(-0.7, 0.1, 0.12);
    joints.leftElbowPivot.rotation.set(1.2, 0, 0);

    joints.rightShoulderPivot.rotation.set(-0.7, -0.1, -0.12);
    joints.rightElbowPivot.rotation.set(1.2, 0, 0);

    // Seated legs
    joints.leftHipPivot.rotation.set(-1.57, 0, 0.03);
    joints.leftKneePivot.rotation.set(1.57, 0, 0);
    joints.rightHipPivot.rotation.set(-1.57, 0, -0.03);
    joints.rightKneePivot.rotation.set(1.57, 0, 0);
  }

  private applyWaiting(joints: CharacterJoints, t: number): void {
    // Patient idle: arms crossed, shifting weight
    const sway = Math.sin(t * 1.2) * 0.03;
    joints.pelvis.position.y = 0.85;
    joints.pelvis.rotation.z = sway;
    joints.torso.rotation.set(-0.02, 0, -sway * 0.5);
    joints.headPivot.rotation.set(0.04, sway * 2.0, 0.05);

    // Arms folded across chest
    joints.leftShoulderPivot.rotation.set(-0.75, 0.35, 0.4);
    joints.leftElbowPivot.rotation.set(1.5, 0, 0);

    joints.rightShoulderPivot.rotation.set(-0.75, -0.35, -0.4);
    joints.rightElbowPivot.rotation.set(1.5, 0, 0);

    joints.leftHipPivot.rotation.set(0, 0, sway * 0.5);
    joints.leftKneePivot.rotation.set(0, 0, 0);
    joints.rightHipPivot.rotation.set(0, 0, -sway * 0.5);
    joints.rightKneePivot.rotation.set(0, 0, 0);
  }

  private applyInteracting(joints: CharacterJoints, t: number): void {
    // Reaching forward or waving in interaction
    joints.pelvis.position.y = 0.85;
    joints.torso.rotation.set(0.05, 0, 0);
    joints.headPivot.rotation.set(0, Math.sin(t * 2.0) * 0.05, 0);

    // Reach forward with right hand
    joints.rightShoulderPivot.rotation.set(-1.3 + Math.sin(t * 4.0) * 0.1, 0, -0.1);
    joints.rightElbowPivot.rotation.set(0.3, 0, 0);

    joints.leftShoulderPivot.rotation.set(0.1, 0, 0.05);
    joints.leftElbowPivot.rotation.set(0.1, 0, 0);

    joints.leftHipPivot.rotation.set(0, 0, 0);
    joints.leftKneePivot.rotation.set(0, 0, 0);
    joints.rightHipPivot.rotation.set(0, 0, 0);
    joints.rightKneePivot.rotation.set(0, 0, 0);
  }

  private applySpeakingOverlay(joints: CharacterJoints, t: number): void {
    if (this.voiceState === 'SPEAKING') {
      joints.headPivot.rotation.x += Math.sin(t * 6.5) * 0.1;
      joints.headPivot.rotation.y += Math.sin(t * 3.2) * 0.08;
    } else if (this.voiceState === 'LISTENING') {
      joints.headPivot.rotation.x = 0.05;
      joints.headPivot.rotation.z = 0.08;
    } else if (this.voiceState === 'THINKING') {
      joints.headPivot.rotation.x = -0.12;
      joints.headPivot.rotation.y = Math.sin(t * 2.0) * 0.1;
    }
  }
}

