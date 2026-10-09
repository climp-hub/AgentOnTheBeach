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
  public update(joints: CharacterJoints, deltaTime: number, elapsedTime: number, isMoving: boolean): void {
    this.stateTime += deltaTime;
    if (this.transitionAlpha < 1.0) {
      this.transitionAlpha = Math.min(1.0, this.transitionAlpha + deltaTime * 5.0);
    }

    // Auto-transition to walking when character is translating
    const effectiveState = isMoving ? 'walking' : this.currentState;

    switch (effectiveState) {
      case 'walking':
        this.applyWalking(joints, elapsedTime);
        break;
      case 'sitting':
        this.applySitting(joints, elapsedTime);
        break;
      case 'typing':
        this.applyTyping(joints, elapsedTime);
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

  private applyWalking(joints: CharacterJoints, t: number): void {
    const phase = t * this.config.walkSpeed;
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
    joints.leftHipPivot.rotation.set(-1.57, 0, 0.08);
    joints.leftKneePivot.rotation.set(1.57, 0, 0);

    joints.rightHipPivot.rotation.set(-1.57, 0, -0.08);
    joints.rightKneePivot.rotation.set(1.57, 0, 0);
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
    joints.leftHipPivot.rotation.set(-1.57, 0, 0.06);
    joints.leftKneePivot.rotation.set(1.57, 0, 0);
    joints.rightHipPivot.rotation.set(-1.57, 0, -0.06);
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
    joints.leftHipPivot.rotation.set(-1.57, 0, 0.05);
    joints.leftKneePivot.rotation.set(1.57, 0, 0);
    joints.rightHipPivot.rotation.set(-1.57, 0, -0.05);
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

