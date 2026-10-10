import * as THREE from 'three';
import { AgentProfile } from '../core/types';
import { IVoxelCharacter, VoxelAppearance, CharacterAnimationState } from './types';
import { VoxelCharacter } from './VoxelCharacter';
import { generateEmployeeAppearance } from './appearance';
import { VoxelResourceCache } from './materials';
import { EmployeeVisualState } from './WorkforceStateMapper';

export class CharacterManager {
  private static instance: CharacterManager;
  private characters: Map<string, IVoxelCharacter> = new Map();
  private scene: THREE.Scene | null = null;
  private selectedCharacterId: string | null = null;
  private cache: VoxelResourceCache;

  // Boss Avatar reference for future first-person player controller
  private bossCharacterId: string = 'boss-user';

  private constructor() {
    this.cache = VoxelResourceCache.getInstance();
  }

  public static getInstance(): CharacterManager {
    if (!CharacterManager.instance) {
      CharacterManager.instance = new CharacterManager();
    }
    return CharacterManager.instance;
  }

  public setScene(scene: THREE.Scene): void {
    this.scene = scene;
  }

  public getScene(): THREE.Scene | null {
    return this.scene;
  }

  public getCharacter(id: string): IVoxelCharacter | undefined {
    return this.characters.get(id);
  }

  public getAllCharacters(): IVoxelCharacter[] {
    return Array.from(this.characters.values());
  }

  public getCharacterCount(): number {
    return this.characters.size;
  }

  /**
   * Deterministically creates or updates a voxel character from an employee profile.
   * If a character with this ID already exists, it is cleaned up and recreated
   * to guarantee zero duplicate objects or leaked event listeners.
   */
  public createOrUpdateCharacter(
    agent: Partial<AgentProfile>,
    spawnPosition?: THREE.Vector3,
    initialRotationY: number = 0,
    customAppearance?: VoxelAppearance
  ): IVoxelCharacter {
    const id = agent.id || `agent-${Date.now()}`;
    const name = agent.name || 'Agent';

    // Cleanup existing character if already registered
    if (this.characters.has(id)) {
      this.removeCharacter(id);
    }

    const appearance = customAppearance || generateEmployeeAppearance(agent);
    const character = new VoxelCharacter(id, name, appearance, this.cache);

    if (spawnPosition) {
      character.group.position.copy(spawnPosition);
      character.setTargetPosition(spawnPosition);
    }
    character.setTargetRotation(initialRotationY);
    character.group.rotation.y = initialRotationY;

    // Attach to Three.js scene if scene is set
    if (this.scene) {
      this.scene.add(character.group);
    }

    this.characters.set(id, character);
    return character;
  }

  /**
   * Removes and disposes a character by ID.
   */
  public removeCharacter(id: string): boolean {
    const char = this.characters.get(id);
    if (!char) return false;

    char.dispose();
    this.characters.delete(id);

    if (this.selectedCharacterId === id) {
      this.selectedCharacterId = null;
    }
    return true;
  }

  /**
   * Selection handling.
   */
  public selectCharacter(id: string | null): IVoxelCharacter | null {
    // Deselect previous
    if (this.selectedCharacterId && this.characters.has(this.selectedCharacterId)) {
      this.characters.get(this.selectedCharacterId)!.setSelected(false);
    }

    this.selectedCharacterId = id;

    if (id && this.characters.has(id)) {
      const char = this.characters.get(id)!;
      char.setSelected(true);
      return char;
    }

    return null;
  }

  public getSelectedCharacter(): IVoxelCharacter | null {
    if (!this.selectedCharacterId) return null;
    return this.characters.get(this.selectedCharacterId) || null;
  }

  /**
   * Raycast testing for clicks on characters in the 3D scene.
   */
  public raycastCharacter(raycaster: THREE.Raycaster): IVoxelCharacter | null {
    for (const char of this.characters.values()) {
      const hits = raycaster.intersectObjects(char.group.children, true);
      if (hits.length > 0) {
        return char;
      }
    }
    return null;
  }

  /**
   * Synchronizes character animation state from real backend employee status.
   * Purely cosmetic - never alters backend task board or agent state.
   */
  public syncAgentStatus(
    agentId: string, 
    status: string, 
    hasBlockedTask: boolean = false,
    isInMeeting: boolean = false,
    isInCollab: boolean = false
  ): void {
    const char = this.characters.get(agentId);
    if (!char) return;

    if (hasBlockedTask) {
      char.setState('waiting');
      if (char.setHaloColor) char.setHaloColor(0xef4444);
      char.setHandItemVisible(false);
      return;
    }

    if (isInMeeting) {
      char.setState('meeting');
      if (char.setHaloColor) char.setHaloColor(0xc084fc);
      char.setHandItemVisible(false);
      return;
    }

    if (isInCollab) {
      char.setState('collaborating');
      if (char.setHaloColor) char.setHaloColor(0xc084fc);
      char.setHandItemVisible(false);
      return;
    }

    if (status === 'working' || status === 'busy') {
      char.setState('typing');
      if (char.setHaloColor) char.setHaloColor(0x38bdf8);
      char.setHandItemVisible(false);
    } else if (status === 'chilling') {
      char.setState('sitting');
      if (char.setHaloColor) char.setHaloColor(0x4ade80);
      char.setHandItemVisible(true);
    } else {
      char.setState('idle');
      if (char.setHaloColor) char.setHaloColor(0x4ade80);
      char.setHandItemVisible(false);
    }
  }

  /**
   * Applies a complete computed EmployeeVisualState from WorkforceStateMapper.
   */
  public applyEmployeeVisualState(state: EmployeeVisualState): void {
    const char = this.characters.get(state.employeeId);
    if (!char) return;

    char.setState(state.animationState);
    if (char.setHaloColor) {
      char.setHaloColor(state.haloColor);
    }
    char.setHandItemVisible(state.handItemVisible);
  }

  /**
   * Boss avatar controller hook for future first-person exploration.
   */
  public setBossCharacterId(id: string): void {
    this.bossCharacterId = id;
  }

  public getBossCharacter(): IVoxelCharacter | undefined {
    return this.characters.get(this.bossCharacterId);
  }

  /**
   * Updates all active voxel characters.
   * Runs inside the existing primary render loop.
   */
  public update(deltaTime: number, elapsedTime: number): void {
    for (const char of this.characters.values()) {
      char.update(deltaTime, elapsedTime);
    }
  }

  /**
   * Full cleanup of all managed characters.
   */
  public clear(): void {
    for (const char of this.characters.values()) {
      char.dispose();
    }
    this.characters.clear();
    this.selectedCharacterId = null;
  }
}
