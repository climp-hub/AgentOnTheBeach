import * as THREE from 'three';

export type InteractableType = 
  | 'agent' 
  | 'chair' 
  | 'tiki_bar' 
  | 'smoking_area' 
  | 'desk' 
  | 'custom';

export type InteractionActionType = 
  | 'talk_to_ava' 
  | 'sit' 
  | 'stand' 
  | 'drink_beer' 
  | 'smoke' 
  | 'inspect' 
  | string;

export interface InteractionContext {
  playerPos: THREE.Vector3;
  playerLookDir: THREE.Vector3;
  interactable: IInteractable;
  controller?: any;
}

export interface IInteractable {
  id: string;
  name: string;
  type: InteractableType;
  action: InteractionActionType;
  label: string; // User-facing prompt, e.g. "Talk to Ava", "Sit Down", "Drink Cold Beer", "Smoke"
  position: THREE.Vector3;
  interactionRadius: number; // e.g. 3.0m - 3.5m
  orientation?: number; // radians Y for seat alignment
  targetRef?: any;
  metadata?: Record<string, any>;
  onInteract?: (context: InteractionContext) => boolean | void | Promise<any>;
}

export class InteractionRegistry {
  private static instance: InteractionRegistry;
  private interactables: Map<string, IInteractable> = new Map();

  public constructor() {}

  public static getInstance(): InteractionRegistry {
    if (!InteractionRegistry.instance) {
      InteractionRegistry.instance = new InteractionRegistry();
    }
    return InteractionRegistry.instance;
  }

  public register(interactable: IInteractable): void {
    this.interactables.set(interactable.id, interactable);
  }

  public unregister(id: string): boolean {
    return this.interactables.delete(id);
  }

  public get(id: string): IInteractable | undefined {
    return this.interactables.get(id);
  }

  public getAll(): IInteractable[] {
    return Array.from(this.interactables.values());
  }

  public getCount(): number {
    return this.interactables.size;
  }

  /**
   * Finds the best interactable in front of the player within maximum range.
   * Filters out candidates behind the player or outside their individual interaction radius.
   */
  public findBestInteractable(
    playerPos: THREE.Vector3,
    playerLookDir: THREE.Vector3,
    maxDistance: number = 3.5,
    minDot: number = 0.25,
    preferredId?: string
  ): IInteractable | null {
    let bestInteractable: IInteractable | null = null;
    let highestScore = -Infinity;

    const lookHoriz = new THREE.Vector3(playerLookDir.x, 0, playerLookDir.z);
    if (lookHoriz.lengthSq() > 0.0001) {
      lookHoriz.normalize();
    } else {
      lookHoriz.set(0, 0, -1);
    }

    for (const item of this.interactables.values()) {
      const radius = item.interactionRadius || maxDistance;
      const effectiveMaxDist = Math.min(radius, maxDistance);

      const dx = item.position.x - playerPos.x;
      const dz = item.position.z - playerPos.z;
      const distHoriz = Math.sqrt(dx * dx + dz * dz);

      if (distHoriz > effectiveMaxDist) {
        continue;
      }

      // Height difference check (avoid interacting through floors/ceilings)
      const dy = Math.abs(item.position.y - playerPos.y);
      if (dy > 3.0) {
        continue;
      }

      // Dot product for direction alignment
      let dot = 1.0;
      if (distHoriz > 0.1) {
        const dirToItem = new THREE.Vector3(dx, 0, dz).normalize();
        dot = lookHoriz.dot(dirToItem);
      }

      if (dot < minDot) {
        continue; // Player is facing away
      }

      // Proximity score weighted with alignment (with slight hysteresis for active item to prevent flicker)
      const distanceWeight = 1.0 - (distHoriz / effectiveMaxDist);
      const hysteresisBonus = (preferredId && item.id === preferredId) ? 0.08 : 0.0;
      const score = (distanceWeight * 0.5) + (dot * 0.5) + hysteresisBonus;

      if (score > highestScore) {
        highestScore = score;
        bestInteractable = item;
      }
    }

    return bestInteractable;
  }

  public clear(): void {
    this.interactables.clear();
  }
}

