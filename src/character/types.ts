import type * as THREE from 'three';
import { AgentProfile, Department } from '../core/types';

export type HairstyleType = 
  | 'executive_bob'
  | 'short_parted'
  | 'curly_fade'
  | 'sleek_bun'
  | 'casual_spiky'
  | 'wavy_shoulder'
  | 'tech_crop'
  | 'buzz'
  | 'panama_hat';

export type AccessoryType = 
  | 'none'
  | 'glasses'
  | 'sunglasses'
  | 'headset'
  | 'security_badge'
  | 'manager_tablet'
  | 'smartwatch'
  | 'lab_clipboard'
  | 'gold_chain';

export type CharacterAnimationState = 
  | 'idle'
  | 'walking'
  | 'running'
  | 'sitting'
  | 'typing'
  | 'using_laptop'
  | 'reading'
  | 'thinking'
  | 'sitting_down'
  | 'standing_up'
  | 'talking'
  | 'collaborating'
  | 'meeting'
  | 'coffee_break'
  | 'waiting'
  | 'interacting';

export interface VoxelAppearance {
  skinTone: number;         // Hex color
  hairColor: number;        // Hex color
  hairstyle: HairstyleType;
  eyeColor: number;         // Hex color
  topColor: number;         // Hex color (shirt/top)
  jacketColor?: number;     // Optional jacket/cardigan hex color
  trousersColor: number;    // Hex color (pants)
  shoeColor: number;        // Hex color
  departmentAccent: number; // Department brand color hex
  accessory: AccessoryType;
  proportions: {
    heightScale: number;    // Base ~1.0 (e.g. 0.95 - 1.05)
    widthScale: number;     // Shoulder/width scale (0.95 - 1.05)
    headScale: number;      // Head proportion scale (0.95 - 1.05)
  };
}

export interface CharacterJoints {
  pelvis: THREE.Group;
  torso: THREE.Group;
  neck: THREE.Group;
  headPivot: THREE.Group;
  headMesh: THREE.Mesh;
  leftShoulderPivot: THREE.Group;
  leftUpperArm: THREE.Mesh;
  leftElbowPivot: THREE.Group;
  leftLowerArm: THREE.Mesh;
  leftHand: THREE.Mesh;
  rightShoulderPivot: THREE.Group;
  rightUpperArm: THREE.Mesh;
  rightElbowPivot: THREE.Group;
  rightLowerArm: THREE.Mesh;
  rightHand: THREE.Mesh;
  leftHipPivot: THREE.Group;
  leftUpperLeg: THREE.Mesh;
  leftKneePivot: THREE.Group;
  leftLowerLeg: THREE.Mesh;
  leftFoot: THREE.Mesh;
  rightHipPivot: THREE.Group;
  rightUpperLeg: THREE.Mesh;
  rightKneePivot: THREE.Group;
  rightLowerLeg: THREE.Mesh;
  rightFoot: THREE.Mesh;
  handItemSlot: THREE.Group;
}

export interface IVoxelCharacter {
  id: string;
  name: string;
  group: THREE.Group;
  appearance: VoxelAppearance;
  joints: CharacterJoints;
  currentState: CharacterAnimationState;
  targetPosition: THREE.Vector3;
  targetRotationY: number;
  isSelected: boolean;
  isSitting: boolean;

  setState(state: CharacterAnimationState): void;
  getState(): CharacterAnimationState;
  setTargetPosition(pos: THREE.Vector3): void;
  setTargetRotation(rotY: number): void;
  lookAtPosition?(pos: THREE.Vector3): void;
  setSelected(selected: boolean): void;
  setSpeaking(speaking: boolean, voiceState?: 'LISTENING' | 'THINKING' | 'SPEAKING'): void;
  setHandItemVisible(visible: boolean): void;
  setHaloColor?(color: number, emissiveIntensity?: number): void;
  update(deltaTime: number, elapsedTime: number): void;
  getInteractionProximity(sourcePosition: THREE.Vector3, maxDistance: number): boolean;
  dispose(): void;
}

