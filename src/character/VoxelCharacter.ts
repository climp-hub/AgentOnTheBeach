import * as THREE from 'three';
import { 
  IVoxelCharacter, 
  VoxelAppearance, 
  CharacterJoints, 
  CharacterAnimationState,
  HairstyleType,
  AccessoryType
} from './types';
import { VoxelResourceCache } from './materials';
import { CharacterAnimationStateMachine } from './animation';
import { stepTowards, shouldStartMoving, WALK_SPEED_MPS } from './movement';

export class VoxelCharacter implements IVoxelCharacter {
  public id: string;
  public name: string;
  public group: THREE.Group;
  public appearance: VoxelAppearance;
  public joints: CharacterJoints;
  public currentState: CharacterAnimationState = 'idle';
  public targetPosition: THREE.Vector3 = new THREE.Vector3();
  /** True while walking toward targetPosition (constant-speed locomotion, see ./movement.ts). */
  public isMovingLocomotion = false;
  public targetRotationY: number = 0;
  public isSelected: boolean = false;
  public isSitting: boolean = false;

  private animStateMachine: CharacterAnimationStateMachine;
  private cache: VoxelResourceCache;
  private selectionRing: THREE.Mesh;
  private haloMesh: THREE.Mesh;
  private haloMaterial: THREE.MeshStandardMaterial;

  constructor(id: string, name: string, appearance: VoxelAppearance, cache?: VoxelResourceCache) {
    this.id = id;
    this.name = name;
    this.appearance = appearance;
    this.cache = cache || VoxelResourceCache.getInstance();
    this.animStateMachine = new CharacterAnimationStateMachine();

    this.group = new THREE.Group();
    this.group.name = `voxel_character_${id}`;

    // Construct the complete voxel skeleton & meshes
    this.joints = this.buildVoxelBody();
    this.group.add(this.joints.pelvis);

    // Overhead Status Halo
    this.haloMaterial = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x4ade80,
      emissiveIntensity: 0.8
    });
    const haloGeo = new THREE.TorusGeometry(0.38, 0.04, 8, 20);
    this.haloMesh = new THREE.Mesh(haloGeo, this.haloMaterial);
    this.haloMesh.rotation.x = Math.PI / 2;
    this.haloMesh.position.y = 2.3;
    this.group.add(this.haloMesh);

    // Selection Ring (subtle ground disc)
    const ringGeo = new THREE.RingGeometry(0.55, 0.65, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0
    });
    this.selectionRing = new THREE.Mesh(ringGeo, ringMat);
    this.selectionRing.rotation.x = -Math.PI / 2;
    this.selectionRing.position.y = 0.02;
    this.group.add(this.selectionRing);

    // User data for raycasting and inspection
    this.group.userData = {
      agentId: this.id,
      characterId: this.id,
      character: this
    };

    // Apply scale proportions
    const p = this.appearance.proportions;
    this.group.scale.set(p.widthScale, p.heightScale, p.widthScale);
  }

  private buildVoxelBody(): CharacterJoints {
    const { skinTone, hairColor, topColor, jacketColor, trousersColor, shoeColor, departmentAccent } = this.appearance;

    const skinMat = this.cache.getStandardMaterial(skinTone, 0.65, 0.05);
    const hairMat = this.cache.getStandardMaterial(hairColor, 0.7, 0.05);
    const topMat = this.cache.getStandardMaterial(topColor, 0.6, 0.1);
    const jacketMat = jacketColor ? this.cache.getStandardMaterial(jacketColor, 0.55, 0.15) : topMat;
    const trouserMat = this.cache.getStandardMaterial(trousersColor, 0.7, 0.1);
    const shoeMat = this.cache.getStandardMaterial(shoeColor, 0.5, 0.2);
    const accentMat = this.cache.getStandardMaterial(departmentAccent, 0.4, 0.3);

    // 1. Pelvis Root Group (at hip height ~0.85)
    const pelvis = new THREE.Group();
    pelvis.position.y = 0.85;

    const waistGeo = this.cache.getBoxGeometry(0.48, 0.14, 0.28);
    const waistMesh = new THREE.Mesh(waistGeo, trouserMat);
    waistMesh.position.y = 0.07;
    waistMesh.castShadow = true;
    pelvis.add(waistMesh);

    // 2. Torso Group (on top of pelvis)
    const torso = new THREE.Group();
    torso.position.y = 0.14;

    const chestGeo = this.cache.getBoxGeometry(0.52, 0.55, 0.3);
    const chestMesh = new THREE.Mesh(chestGeo, jacketColor ? jacketMat : topMat);
    chestMesh.position.y = 0.275;
    chestMesh.castShadow = true;
    torso.add(chestMesh);

    // Shirt collar / chest inset
    const collarGeo = this.cache.getBoxGeometry(0.24, 0.2, 0.02);
    const collarMesh = new THREE.Mesh(collarGeo, topMat);
    collarMesh.position.set(0, 0.44, 0.155);
    torso.add(collarMesh);

    // Department Badge / Accent Pin
    const badgeGeo = this.cache.getBoxGeometry(0.08, 0.1, 0.02);
    const badgeMesh = new THREE.Mesh(badgeGeo, accentMat);
    badgeMesh.position.set(-0.16, 0.42, 0.155);
    torso.add(badgeMesh);

    pelvis.add(torso);

    // 3. Neck & Head
    const neck = new THREE.Group();
    neck.position.y = 0.55;
    const neckGeo = this.cache.getBoxGeometry(0.18, 0.1, 0.18);
    const neckMesh = new THREE.Mesh(neckGeo, skinMat);
    neckMesh.position.y = 0.05;
    neck.add(neckMesh);
    torso.add(neck);

    const headPivot = new THREE.Group();
    headPivot.position.y = 0.1;
    neck.add(headPivot);

    // Head Block (0.48 x 0.48 x 0.48)
    const headGeo = this.cache.getBoxGeometry(0.48, 0.48, 0.48);
    const headMesh = new THREE.Mesh(headGeo, skinMat);
    headMesh.position.y = 0.24;
    headMesh.castShadow = true;
    headPivot.add(headMesh);

    // Face Features (Eyes, Eyebrows, Mouth)
    this.buildFaceFeatures(headPivot, hairMat);

    // Hairstyle Voxels
    this.buildHairstyle(headPivot, hairMat);

    // Accessories (Glasses, Headset, etc.)
    this.buildAccessory(headPivot, torso);

    // 4. Arms
    // Left Arm
    const leftShoulderPivot = new THREE.Group();
    leftShoulderPivot.position.set(-0.35, 0.48, 0);

    const armUpperGeo = this.cache.getBoxGeometry(0.18, 0.35, 0.2);
    const leftUpperArm = new THREE.Mesh(armUpperGeo, jacketMat);
    leftUpperArm.position.y = -0.175;
    leftUpperArm.castShadow = true;
    leftShoulderPivot.add(leftUpperArm);

    const leftElbowPivot = new THREE.Group();
    leftElbowPivot.position.y = -0.35;
    leftShoulderPivot.add(leftElbowPivot);

    const armLowerGeo = this.cache.getBoxGeometry(0.16, 0.32, 0.18);
    const leftLowerArm = new THREE.Mesh(armLowerGeo, jacketColor ? jacketMat : skinMat);
    leftLowerArm.position.y = -0.16;
    leftLowerArm.castShadow = true;
    leftElbowPivot.add(leftLowerArm);

    const handGeo = this.cache.getBoxGeometry(0.14, 0.14, 0.14);
    const leftHand = new THREE.Mesh(handGeo, skinMat);
    leftHand.position.y = -0.34;
    leftHand.castShadow = true;
    leftElbowPivot.add(leftHand);

    torso.add(leftShoulderPivot);

    // Right Arm
    const rightShoulderPivot = new THREE.Group();
    rightShoulderPivot.position.set(0.35, 0.48, 0);

    const rightUpperArm = new THREE.Mesh(armUpperGeo, jacketMat);
    rightUpperArm.position.y = -0.175;
    rightUpperArm.castShadow = true;
    rightShoulderPivot.add(rightUpperArm);

    const rightElbowPivot = new THREE.Group();
    rightElbowPivot.position.y = -0.35;
    rightShoulderPivot.add(rightElbowPivot);

    const rightLowerArm = new THREE.Mesh(armLowerGeo, jacketColor ? jacketMat : skinMat);
    rightLowerArm.position.y = -0.16;
    rightLowerArm.castShadow = true;
    rightElbowPivot.add(rightLowerArm);

    const rightHand = new THREE.Mesh(handGeo, skinMat);
    rightHand.position.y = -0.34;
    rightHand.castShadow = true;
    rightElbowPivot.add(rightHand);

    // Hand Item Slot (attached to right hand)
    const handItemSlot = new THREE.Group();
    handItemSlot.position.set(0, -0.07, 0.12);
    rightHand.add(handItemSlot);

    // Handheld beverage glass / cup (mini voxel prop)
    this.buildHandDrink(handItemSlot);

    torso.add(rightShoulderPivot);

    // 5. Legs
    // Left Leg
    const leftHipPivot = new THREE.Group();
    leftHipPivot.position.set(-0.14, 0, 0);

    const legUpperGeo = this.cache.getBoxGeometry(0.19, 0.42, 0.22);
    const leftUpperLeg = new THREE.Mesh(legUpperGeo, trouserMat);
    leftUpperLeg.position.y = -0.21;
    leftUpperLeg.castShadow = true;
    leftHipPivot.add(leftUpperLeg);

    const leftKneePivot = new THREE.Group();
    leftKneePivot.position.y = -0.42;
    leftHipPivot.add(leftKneePivot);

    const legLowerGeo = this.cache.getBoxGeometry(0.18, 0.34, 0.2);
    const leftLowerLeg = new THREE.Mesh(legLowerGeo, trouserMat);
    leftLowerLeg.position.y = -0.17;
    leftLowerLeg.castShadow = true;
    leftKneePivot.add(leftLowerLeg);

    // Left Shoe
    const shoeGeo = this.cache.getBoxGeometry(0.19, 0.12, 0.28);
    const leftFoot = new THREE.Mesh(shoeGeo, shoeMat);
    leftFoot.position.set(0, -0.37, 0.04); // Slightly forward
    leftFoot.castShadow = true;
    leftKneePivot.add(leftFoot);

    pelvis.add(leftHipPivot);

    // Right Leg
    const rightHipPivot = new THREE.Group();
    rightHipPivot.position.set(0.14, 0, 0);

    const rightUpperLeg = new THREE.Mesh(legUpperGeo, trouserMat);
    rightUpperLeg.position.y = -0.21;
    rightUpperLeg.castShadow = true;
    rightHipPivot.add(rightUpperLeg);

    const rightKneePivot = new THREE.Group();
    rightKneePivot.position.y = -0.42;
    rightHipPivot.add(rightKneePivot);

    const rightLowerLeg = new THREE.Mesh(legLowerGeo, trouserMat);
    rightLowerLeg.position.y = -0.17;
    rightLowerLeg.castShadow = true;
    rightKneePivot.add(rightLowerLeg);

    // Right Shoe
    const rightFoot = new THREE.Mesh(shoeGeo, shoeMat);
    rightFoot.position.set(0, -0.37, 0.04);
    rightFoot.castShadow = true;
    rightKneePivot.add(rightFoot);

    pelvis.add(rightHipPivot);

    return {
      pelvis,
      torso,
      neck,
      headPivot,
      headMesh,
      leftShoulderPivot,
      leftUpperArm,
      leftElbowPivot,
      leftLowerArm,
      leftHand,
      rightShoulderPivot,
      rightUpperArm,
      rightElbowPivot,
      rightLowerArm,
      rightHand,
      leftHipPivot,
      leftUpperLeg,
      leftKneePivot,
      leftLowerLeg,
      leftFoot,
      rightHipPivot,
      rightUpperLeg,
      rightKneePivot,
      rightLowerLeg,
      rightFoot,
      handItemSlot
    };
  }

  private buildFaceFeatures(headPivot: THREE.Group, hairMat: THREE.Material): void {
    const eyeWhiteMat = this.cache.getBasicMaterial(0xffffff);
    const pupilMat = this.cache.getBasicMaterial(this.appearance.eyeColor);
    const mouthMat = this.cache.getBasicMaterial(0x881337);

    // Left Eye
    const eyeGeo = this.cache.getBoxGeometry(0.08, 0.08, 0.02);
    const pupilGeo = this.cache.getBoxGeometry(0.04, 0.06, 0.022);

    const leftEyeWhite = new THREE.Mesh(eyeGeo, eyeWhiteMat);
    leftEyeWhite.position.set(-0.11, 0.24, 0.242);
    headPivot.add(leftEyeWhite);

    const leftPupil = new THREE.Mesh(pupilGeo, pupilMat);
    leftPupil.position.set(-0.10, 0.24, 0.244);
    headPivot.add(leftPupil);

    // Right Eye
    const rightEyeWhite = new THREE.Mesh(eyeGeo, eyeWhiteMat);
    rightEyeWhite.position.set(0.11, 0.24, 0.242);
    headPivot.add(rightEyeWhite);

    const rightPupil = new THREE.Mesh(pupilGeo, pupilMat);
    rightPupil.position.set(0.10, 0.24, 0.244);
    headPivot.add(rightPupil);

    // Eyebrows
    const browGeo = this.cache.getBoxGeometry(0.1, 0.03, 0.02);
    const leftBrow = new THREE.Mesh(browGeo, hairMat);
    leftBrow.position.set(-0.11, 0.31, 0.243);
    headPivot.add(leftBrow);

    const rightBrow = new THREE.Mesh(browGeo, hairMat);
    rightBrow.position.set(0.11, 0.31, 0.243);
    headPivot.add(rightBrow);

    // Mouth
    const mouthGeo = this.cache.getBoxGeometry(0.1, 0.03, 0.02);
    const mouthMesh = new THREE.Mesh(mouthGeo, mouthMat);
    mouthMesh.position.set(0, 0.12, 0.242);
    headPivot.add(mouthMesh);
  }

  private buildHairstyle(headPivot: THREE.Group, hairMat: THREE.Material): void {
    const style: HairstyleType = this.appearance.hairstyle;

    // Base Hair Cap (covers top and back)
    const capGeo = this.cache.getBoxGeometry(0.52, 0.16, 0.52);
    const cap = new THREE.Mesh(capGeo, hairMat);
    cap.position.set(0, 0.42, 0);
    headPivot.add(cap);

    const backGeo = this.cache.getBoxGeometry(0.5, 0.36, 0.06);
    const back = new THREE.Mesh(backGeo, hairMat);
    back.position.set(0, 0.24, -0.23);
    headPivot.add(back);

    if (style === 'executive_bob') {
      // Sleek angled side fringe and sharp bob sides
      const sideGeo = this.cache.getBoxGeometry(0.06, 0.35, 0.48);
      const leftBob = new THREE.Mesh(sideGeo, hairMat);
      leftBob.position.set(-0.25, 0.22, 0);
      headPivot.add(leftBob);

      const rightBob = new THREE.Mesh(sideGeo, hairMat);
      rightBob.position.set(0.25, 0.22, 0);
      headPivot.add(rightBob);

      // Angled fringe
      const fringeGeo = this.cache.getBoxGeometry(0.38, 0.08, 0.06);
      const fringe = new THREE.Mesh(fringeGeo, hairMat);
      fringe.position.set(-0.04, 0.38, 0.23);
      headPivot.add(fringe);

    } else if (style === 'panama_hat') {
      // Tropical straw fedora hat
      const strawMat = this.cache.getStandardMaterial(0xfef08a, 0.8, 0.0);
      const bandMat = this.cache.getStandardMaterial(0x1e293b, 0.5, 0.2);

      // Hat Brim
      const brimGeo = this.cache.getBoxGeometry(0.74, 0.05, 0.74);
      const brim = new THREE.Mesh(brimGeo, strawMat);
      brim.position.set(0, 0.42, 0);
      headPivot.add(brim);

      // Hat Crown
      const crownGeo = this.cache.getBoxGeometry(0.46, 0.22, 0.46);
      const crown = new THREE.Mesh(crownGeo, strawMat);
      crown.position.set(0, 0.54, 0);
      headPivot.add(crown);

      // Hat Ribbon
      const ribbonGeo = this.cache.getBoxGeometry(0.48, 0.05, 0.48);
      const ribbon = new THREE.Mesh(ribbonGeo, bandMat);
      ribbon.position.set(0, 0.46, 0);
      headPivot.add(ribbon);

    } else if (style === 'curly_fade') {
      // Voluminous textured voxels on top
      for (let ox of [-0.15, 0, 0.15]) {
        for (let oz of [-0.15, 0, 0.15]) {
          const curlGeo = this.cache.getBoxGeometry(0.12, 0.08, 0.12);
          const curl = new THREE.Mesh(curlGeo, hairMat);
          curl.position.set(ox, 0.52, oz);
          headPivot.add(curl);
        }
      }
    } else if (style === 'sleek_bun') {
      // High bun on back
      const bunGeo = this.cache.getBoxGeometry(0.2, 0.2, 0.18);
      const bun = new THREE.Mesh(bunGeo, hairMat);
      bun.position.set(0, 0.44, -0.28);
      headPivot.add(bun);
    } else if (style === 'wavy_shoulder') {
      // Longer shoulder length side locks
      const lockGeo = this.cache.getBoxGeometry(0.06, 0.48, 0.42);
      const leftLock = new THREE.Mesh(lockGeo, hairMat);
      leftLock.position.set(-0.25, 0.14, 0);
      headPivot.add(leftLock);

      const rightLock = new THREE.Mesh(lockGeo, hairMat);
      rightLock.position.set(0.25, 0.14, 0);
      headPivot.add(rightLock);
    } else if (style === 'casual_spiky') {
      // Spiky front tufts
      const spikeGeo = this.cache.getBoxGeometry(0.14, 0.1, 0.14);
      const spike = new THREE.Mesh(spikeGeo, hairMat);
      spike.position.set(0, 0.52, 0.12);
      headPivot.add(spike);
    }
  }

  private buildAccessory(headPivot: THREE.Group, torso: THREE.Group): void {
    const acc: AccessoryType = this.appearance.accessory;
    if (acc === 'none') return;

    if (acc === 'glasses' || acc === 'sunglasses') {
      const isSun = acc === 'sunglasses';
      const frameMat = this.cache.getStandardMaterial(isSun ? 0x0f172a : 0x334155, 0.3, 0.5);
      const lensMat = this.cache.getStandardMaterial(
        isSun ? 0x090d16 : 0x38bdf8,
        0.1,
        0.8,
        true,
        isSun ? 0.95 : 0.45
      );

      // Glasses Frame
      const frameGeo = this.cache.getBoxGeometry(0.44, 0.12, 0.03);
      const frame = new THREE.Mesh(frameGeo, frameMat);
      frame.position.set(0, 0.24, 0.255);
      headPivot.add(frame);

      // Lenses
      const lensGeo = this.cache.getBoxGeometry(0.14, 0.08, 0.032);
      const leftLens = new THREE.Mesh(lensGeo, lensMat);
      leftLens.position.set(-0.11, 0.24, 0.256);
      headPivot.add(leftLens);

      const rightLens = new THREE.Mesh(lensGeo, lensMat);
      rightLens.position.set(0.11, 0.24, 0.256);
      headPivot.add(rightLens);

    } else if (acc === 'headset') {
      const headsetMat = this.cache.getStandardMaterial(0x1e293b, 0.4, 0.6);
      const earMat = this.cache.getStandardMaterial(0x38bdf8, 0.4, 0.4);

      // Headband
      const bandGeo = this.cache.getBoxGeometry(0.54, 0.04, 0.1);
      const band = new THREE.Mesh(bandGeo, headsetMat);
      band.position.set(0, 0.49, 0);
      headPivot.add(band);

      // Left & Right Ear Cups
      const cupGeo = this.cache.getBoxGeometry(0.06, 0.14, 0.14);
      const leftCup = new THREE.Mesh(cupGeo, earMat);
      leftCup.position.set(-0.26, 0.24, 0);
      headPivot.add(leftCup);

      const rightCup = new THREE.Mesh(cupGeo, earMat);
      rightCup.position.set(0.26, 0.24, 0);
      headPivot.add(rightCup);

    } else if (acc === 'manager_tablet') {
      const tabMat = this.cache.getStandardMaterial(0x0f172a, 0.2, 0.8);
      const scrMat = this.cache.getStandardMaterial(0x38bdf8, 0.2, 0.2);

      const tabGeo = this.cache.getBoxGeometry(0.24, 0.32, 0.02);
      const tab = new THREE.Mesh(tabGeo, tabMat);
      tab.position.set(0.26, 0.18, 0.18);
      tab.rotation.set(-0.2, -0.4, 0);
      torso.add(tab);

      const scrGeo = this.cache.getBoxGeometry(0.2, 0.28, 0.022);
      const scr = new THREE.Mesh(scrGeo, scrMat);
      scr.position.set(0.26, 0.18, 0.181);
      scr.rotation.set(-0.2, -0.4, 0);
      torso.add(scr);
    }
  }

  private buildHandDrink(slot: THREE.Group): void {
    const glassMat = this.cache.getStandardMaterial(0xfef08a, 0.2, 0.1, true, 0.85);
    const foamMat = this.cache.getStandardMaterial(0xffffff, 0.8, 0.0);

    const glassGeo = this.cache.getBoxGeometry(0.12, 0.18, 0.12);
    const glass = new THREE.Mesh(glassGeo, glassMat);
    glass.castShadow = true;
    slot.add(glass);

    const foamGeo = this.cache.getBoxGeometry(0.13, 0.04, 0.13);
    const foam = new THREE.Mesh(foamGeo, foamMat);
    foam.position.y = 0.09;
    slot.add(foam);

    // Visible only when chilling or taking a break
    slot.visible = false;
  }

  public setState(state: CharacterAnimationState): void {
    this.currentState = state;
    this.animStateMachine.setState(state);
    this.isSitting = (state === 'sitting' || state === 'typing' || state === 'meeting');
  }

  public getState(): CharacterAnimationState {
    return this.currentState;
  }

  public setTargetPosition(pos: THREE.Vector3): void {
    this.targetPosition.copy(pos);
  }

  public setTargetRotation(rotY: number): void {
    this.targetRotationY = rotY;
  }

  public lookAtPosition(pos: THREE.Vector3): void {
    const dx = pos.x - this.group.position.x;
    const dz = pos.z - this.group.position.z;
    const rotY = Math.atan2(dx, dz);
    this.group.rotation.y = rotY;
    this.targetRotationY = rotY;
  }

  public setSelected(selected: boolean): void {
    this.isSelected = selected;
    const mat = this.selectionRing.material as THREE.MeshBasicMaterial;
    if (mat) {
      mat.opacity = selected ? 0.85 : 0.0;
    }
  }

  public setSpeaking(speaking: boolean, voiceState?: 'LISTENING' | 'THINKING' | 'SPEAKING'): void {
    this.animStateMachine.isSpeaking = speaking;
    if (voiceState) {
      this.animStateMachine.voiceState = voiceState;
    }
    if (speaking && this.currentState === 'idle') {
      this.animStateMachine.setState('talking');
    } else if (!speaking && this.currentState === 'talking') {
      this.animStateMachine.setState('idle');
    }
  }

  public setHandItemVisible(visible: boolean): void {
    if (this.joints.handItemSlot) {
      this.joints.handItemSlot.visible = visible;
    }
  }

  public setHaloColor(color: number, emissiveIntensity: number = 0.8): void {
    this.haloMaterial.color.set(color);
    this.haloMaterial.emissive.set(color);
    this.haloMaterial.emissiveIntensity = emissiveIntensity;
  }

  /**
   * Main per-frame update loop.
   * Completely allocation-free.
   */
  public update(deltaTime: number, elapsedTime: number): void {
    // 1. Translation towards target: constant speed, clamped delta time (see ./movement.ts)
    if (!this.isMovingLocomotion && shouldStartMoving(this.group.position, this.targetPosition)) {
      this.isMovingLocomotion = true;
    }
    const isMoving = this.isMovingLocomotion;

    const prevX = this.group.position.x;
    const prevZ = this.group.position.z;

    if (isMoving) {
      const step = stepTowards(this.group.position, this.targetPosition, WALK_SPEED_MPS, deltaTime);
      this.group.position.set(step.x, step.y, step.z);
      if (step.arrived) this.isMovingLocomotion = false;
      // Face motion direction
      if (step.heading !== null) {
        let diff = step.heading - this.group.rotation.y;
        while (diff < -Math.PI) diff += Math.PI * 2;
        while (diff > Math.PI) diff -= Math.PI * 2;
        this.group.rotation.y += diff * Math.min(1.0, deltaTime * 8.0);
      }
    } else {
      // Stationary rotation alignment
      let diff = this.targetRotationY - this.group.rotation.y;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      this.group.rotation.y += diff * Math.min(1.0, deltaTime * 6.0);
    }

    const actualGroundSpeed = isMoving
      ? Math.sqrt((this.group.position.x - prevX) ** 2 + (this.group.position.z - prevZ) ** 2) / Math.max(0.0001, deltaTime)
      : 0;

    // 2. Animate Joints via state machine with synchronized ground speed
    this.animStateMachine.update(this.joints, deltaTime, elapsedTime, isMoving, actualGroundSpeed);

    // 3. Overhead Halo animation
    this.haloMesh.rotation.z += deltaTime * 1.5;
    this.haloMesh.position.y = 2.3 + Math.sin(elapsedTime * 3.0 + this.group.position.x) * 0.05;

    // 4. Selection Ring pulse
    if (this.isSelected) {
      const ringMat = this.selectionRing.material as THREE.MeshBasicMaterial;
      ringMat.opacity = 0.65 + Math.sin(elapsedTime * 4.0) * 0.2;
    }
  }

  /**
   * Proximity query for future first-person player interaction.
   */
  public getInteractionProximity(sourcePosition: THREE.Vector3, maxDistance: number = 3.5): boolean {
    return this.group.position.distanceTo(sourcePosition) <= maxDistance;
  }

  /**
   * Resource cleanup when character is removed.
   */
  public dispose(): void {
    // Remove group from parent
    if (this.group.parent) {
      this.group.parent.remove(this.group);
    }

    // Dispose unshared materials
    this.haloMaterial.dispose();
    (this.selectionRing.material as THREE.Material).dispose();

    // Clear user data
    this.group.userData = {};
  }
}

