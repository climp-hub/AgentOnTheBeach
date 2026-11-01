import * as THREE from 'three';
import { FurnitureCollider } from './types';

export interface FurnitureBuildResult {
  group: THREE.Group;
  collider: FurnitureCollider;
  interactivePoints?: { label: string; position: THREE.Vector3 }[];
}

export class ModularFurnitureFactory {
  // Common reusable materials
  private static deskMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 });
  private static legMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8 });
  private static chairCushionMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.7 });
  private static chairFrameMat = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.5 });
  private static monitorScreenMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.6,
    roughness: 0.2
  });
  private static laptopMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.3 });
  private static woodTeakMat = new THREE.MeshStandardMaterial({ color: 0x824b27, roughness: 0.6 });
  private static sofaMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.8 });
  private static glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.4,
    roughness: 0.1,
    transmission: 0.9
  });
  private static whiteboardMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.1 });

  /**
   * 1. Office Desk
   * Width 2.4m, Height 0.75m, Depth 1.2m
   */
  public static createDesk(id: string, x: number, y: number, z: number, rotation: number = 0): FurnitureBuildResult {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rotation;

    // Tabletop
    const topGeo = new THREE.BoxGeometry(2.4, 0.08, 1.2);
    const top = new THREE.Mesh(topGeo, this.deskMat);
    top.position.y = 0.71;
    top.castShadow = true;
    top.receiveShadow = true;
    group.add(top);

    // 4 Steel Legs
    for (const dx of [-1.05, 1.05]) {
      for (const dz of [-0.48, 0.48]) {
        const legGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.71, 8);
        const leg = new THREE.Mesh(legGeo, this.legMat);
        leg.position.set(dx, 0.355, dz);
        leg.castShadow = true;
        group.add(leg);
      }
    }

    // Privacy Modesty Panel
    const panelGeo = new THREE.BoxGeometry(2.1, 0.35, 0.03);
    const panel = new THREE.Mesh(panelGeo, this.legMat);
    panel.position.set(0, 0.45, -0.48);
    panel.castShadow = true;
    group.add(panel);

    const halfW = 1.2;
    const halfD = 0.6;
    const collider: FurnitureCollider = {
      id: `furniture-desk-${id}`,
      minX: x - halfW,
      maxX: x + halfW,
      minZ: z - halfD,
      maxZ: z + halfD,
      minY: y,
      maxY: y + 0.8,
      type: 'desk'
    };

    return { group, collider };
  }

  /**
   * 2. Ergonomic Office Chair
   * Width 0.65m, Height 1.05m, Depth 0.65m
   */
  public static createErgonomicChair(id: string, x: number, y: number, z: number, rotation: number = 0): THREE.Group {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rotation;

    // Caster base
    const baseGeo = new THREE.CylinderGeometry(0.28, 0.32, 0.06, 8);
    const base = new THREE.Mesh(baseGeo, this.chairFrameMat);
    base.position.y = 0.08;
    group.add(base);

    // Pneumatic cylinder
    const pistonGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.38, 8);
    const piston = new THREE.Mesh(pistonGeo, this.chairFrameMat);
    piston.position.y = 0.27;
    group.add(piston);

    // Contoured Seat Cushion
    const seatGeo = new THREE.BoxGeometry(0.52, 0.08, 0.48);
    const seat = new THREE.Mesh(seatGeo, this.chairCushionMat);
    seat.position.y = 0.48;
    seat.castShadow = true;
    group.add(seat);

    // Lumbar Backrest
    const backGeo = new THREE.BoxGeometry(0.48, 0.54, 0.06);
    const back = new THREE.Mesh(backGeo, this.chairCushionMat);
    back.position.set(0, 0.78, -0.22);
    back.rotation.x = -0.1;
    back.castShadow = true;
    group.add(back);

    // 2 Armrests
    for (const sx of [-0.27, 0.27]) {
      const armGeo = new THREE.BoxGeometry(0.06, 0.04, 0.24);
      const arm = new THREE.Mesh(armGeo, this.chairFrameMat);
      arm.position.set(sx, 0.66, 0.0);
      group.add(arm);

      const supportGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.18, 6);
      const sup = new THREE.Mesh(supportGeo, this.chairFrameMat);
      sup.position.set(sx, 0.57, -0.05);
      group.add(sup);
    }

    return group;
  }

  /**
   * 3. Computer Monitor
   * 34-inch ultrawide curved monitor on stand
   */
  public static createComputerMonitor(x: number, y: number, z: number, rotation: number = 0): THREE.Group {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rotation;

    // Stand Base & Upright
    const baseGeo = new THREE.BoxGeometry(0.24, 0.015, 0.18);
    const base = new THREE.Mesh(baseGeo, this.legMat);
    group.add(base);

    const poleGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.38, 8);
    const pole = new THREE.Mesh(poleGeo, this.legMat);
    pole.position.set(0, 0.19, -0.04);
    group.add(pole);

    // Screen Bezel & Panel
    const bezelGeo = new THREE.BoxGeometry(0.92, 0.48, 0.03);
    const bezel = new THREE.Mesh(bezelGeo, this.legMat);
    bezel.position.set(0, 0.38, 0.0);
    group.add(bezel);

    const screenGeo = new THREE.PlaneGeometry(0.88, 0.44);
    const screen = new THREE.Mesh(screenGeo, this.monitorScreenMat);
    screen.position.set(0, 0.38, 0.016);
    group.add(screen);

    return group;
  }

  /**
   * 4. Keyboard & Mouse
   */
  public static createKeyboardAndMouse(x: number, y: number, z: number, rotation: number = 0): THREE.Group {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rotation;

    // Neoprene Desk Mat
    const matGeo = new THREE.BoxGeometry(0.82, 0.005, 0.36);
    const mat = new THREE.Mesh(matGeo, this.legMat);
    group.add(mat);

    // Mechanical Keyboard
    const kbGeo = new THREE.BoxGeometry(0.44, 0.02, 0.14);
    const kb = new THREE.Mesh(kbGeo, new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 }));
    kb.position.set(-0.12, 0.012, 0.02);
    group.add(kb);

    // Optical Mouse
    const mouseGeo = new THREE.BoxGeometry(0.07, 0.03, 0.12);
    const mouse = new THREE.Mesh(mouseGeo, new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 }));
    mouse.position.set(0.24, 0.018, 0.02);
    group.add(mouse);

    return group;
  }

  /**
   * 5. Developer Workstation Laptop
   */
  public static createLaptop(x: number, y: number, z: number, rotation: number = 0): THREE.Group {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rotation;

    // Laptop Base
    const baseGeo = new THREE.BoxGeometry(0.34, 0.015, 0.24);
    const base = new THREE.Mesh(baseGeo, this.laptopMat);
    group.add(base);

    // Display Lid (Opened at 115 degrees)
    const lidGeo = new THREE.BoxGeometry(0.34, 0.22, 0.01);
    const lid = new THREE.Mesh(lidGeo, this.laptopMat);
    lid.position.set(0, 0.10, -0.11);
    lid.rotation.x = 0.45;
    group.add(lid);

    // Glowing screen
    const screenGeo = new THREE.PlaneGeometry(0.32, 0.20);
    const screen = new THREE.Mesh(screenGeo, this.monitorScreenMat);
    screen.position.set(0, 0.10, -0.104);
    screen.rotation.x = 0.45;
    group.add(screen);

    return group;
  }

  /**
   * 6. Conference Table
   * 4.8m x 1.8m solid teak boardroom table
   */
  public static createConferenceTable(id: string, x: number, y: number, z: number, rotation: number = 0): FurnitureBuildResult {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rotation;

    const topGeo = new THREE.BoxGeometry(4.8, 0.1, 1.8);
    const top = new THREE.Mesh(topGeo, this.woodTeakMat);
    top.position.y = 0.72;
    top.castShadow = true;
    top.receiveShadow = true;
    group.add(top);

    // 2 Heavy Timber Pedestal Bases
    for (const px of [-1.5, 1.5]) {
      const baseGeo = new THREE.BoxGeometry(0.4, 0.68, 1.2);
      const base = new THREE.Mesh(baseGeo, this.deskMat);
      base.position.set(px, 0.34, 0);
      base.castShadow = true;
      group.add(base);
    }

    const halfW = 2.4;
    const halfD = 0.9;
    const collider: FurnitureCollider = {
      id: `furniture-conf-table-${id}`,
      minX: x - halfW,
      maxX: x + halfW,
      minZ: z - halfD,
      maxZ: z + halfD,
      minY: y,
      maxY: y + 0.8,
      type: 'conference_table'
    };

    return { group, collider };
  }

  /**
   * 7. Meeting Chair (Cantilever sled base)
   */
  public static createMeetingChair(id: string, x: number, y: number, z: number, rotation: number = 0): THREE.Group {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rotation;

    // Sled base
    const sledGeo = new THREE.BoxGeometry(0.52, 0.04, 0.52);
    const sled = new THREE.Mesh(sledGeo, this.legMat);
    sled.position.y = 0.04;
    group.add(sled);

    // Padded seat cushion
    const seatGeo = new THREE.BoxGeometry(0.50, 0.08, 0.46);
    const seat = new THREE.Mesh(seatGeo, this.deskMat);
    seat.position.y = 0.48;
    seat.castShadow = true;
    group.add(seat);

    // Backrest
    const backGeo = new THREE.BoxGeometry(0.48, 0.46, 0.05);
    const back = new THREE.Mesh(backGeo, this.deskMat);
    back.position.set(0, 0.72, -0.21);
    back.castShadow = true;
    group.add(back);

    return group;
  }

  /**
   * 8. Reception Desk
   */
  public static createReceptionDesk(id: string, x: number, y: number, z: number, rotation: number = 0): FurnitureBuildResult {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rotation;

    // Main Counter Front Facade
    const facadeGeo = new THREE.BoxGeometry(3.2, 1.15, 0.15);
    const facade = new THREE.Mesh(facadeGeo, this.deskMat);
    facade.position.set(0, 0.575, -0.6);
    facade.castShadow = true;
    group.add(facade);

    // Transaction Ledge
    const ledgeGeo = new THREE.BoxGeometry(3.2, 0.06, 0.35);
    const ledge = new THREE.Mesh(ledgeGeo, this.woodTeakMat);
    ledge.position.set(0, 1.15, -0.6);
    group.add(ledge);

    // Lower Working Desk
    const workGeo = new THREE.BoxGeometry(3.0, 0.08, 0.85);
    const work = new THREE.Mesh(workGeo, this.deskMat);
    work.position.set(0, 0.74, -0.15);
    group.add(work);

    const collider: FurnitureCollider = {
      id: `furniture-reception-${id}`,
      minX: x - 1.6,
      maxX: x + 1.6,
      minZ: z - 0.7,
      maxZ: z + 0.3,
      minY: y,
      maxY: y + 1.2,
      type: 'reception_desk'
    };

    return { group, collider };
  }

  /**
   * 9. Bookshelf
   */
  public static createBookshelf(id: string, x: number, y: number, z: number, rotation: number = 0): FurnitureBuildResult {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rotation;

    // Outer frame
    const frameGeo = new THREE.BoxGeometry(1.6, 2.1, 0.45);
    const frame = new THREE.Mesh(frameGeo, this.woodTeakMat);
    frame.position.y = 1.05;
    frame.castShadow = true;
    group.add(frame);

    // 5 Shelf slots
    for (let sy of [0.4, 0.8, 1.2, 1.6]) {
      const shelfGeo = new THREE.BoxGeometry(1.5, 0.04, 0.43);
      const shelf = new THREE.Mesh(shelfGeo, this.deskMat);
      shelf.position.y = sy;
      group.add(shelf);
    }

    const collider: FurnitureCollider = {
      id: `furniture-bookshelf-${id}`,
      minX: x - 0.8,
      maxX: x + 0.8,
      minZ: z - 0.25,
      maxZ: z + 0.25,
      minY: y,
      maxY: y + 2.1,
      type: 'bookshelf'
    };

    return { group, collider };
  }

  /**
   * 10. Storage Cabinet (Credenza)
   */
  public static createStorageCabinet(id: string, x: number, y: number, z: number, rotation: number = 0): FurnitureBuildResult {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rotation;

    const cabGeo = new THREE.BoxGeometry(1.2, 0.9, 0.5);
    const cab = new THREE.Mesh(cabGeo, this.deskMat);
    cab.position.y = 0.45;
    cab.castShadow = true;
    group.add(cab);

    // Aluminum pulls
    for (const px of [-0.25, 0.25]) {
      const pullGeo = new THREE.BoxGeometry(0.02, 0.12, 0.03);
      const pull = new THREE.Mesh(pullGeo, this.laptopMat);
      pull.position.set(px, 0.55, 0.26);
      group.add(pull);
    }

    const collider: FurnitureCollider = {
      id: `furniture-cabinet-${id}`,
      minX: x - 0.6,
      maxX: x + 0.6,
      minZ: z - 0.25,
      maxZ: z + 0.25,
      minY: y,
      maxY: y + 0.9,
      type: 'storage_cabinet'
    };

    return { group, collider };
  }

  /**
   * 11. Lounge Sofa (3-Seater)
   */
  public static createLoungeSofa(id: string, x: number, y: number, z: number, rotation: number = 0): FurnitureBuildResult {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rotation;

    // Sofa Base
    const baseGeo = new THREE.BoxGeometry(2.2, 0.35, 0.95);
    const base = new THREE.Mesh(baseGeo, this.woodTeakMat);
    base.position.y = 0.18;
    group.add(base);

    // Deep Cushions
    const cushionGeo = new THREE.BoxGeometry(2.0, 0.22, 0.82);
    const cushion = new THREE.Mesh(cushionGeo, this.sofaMat);
    cushion.position.set(0, 0.44, 0.05);
    cushion.castShadow = true;
    group.add(cushion);

    // Backrest
    const backGeo = new THREE.BoxGeometry(2.2, 0.48, 0.22);
    const back = new THREE.Mesh(backGeo, this.sofaMat);
    back.position.set(0, 0.68, -0.36);
    back.castShadow = true;
    group.add(back);

    // Armrests
    for (const ax of [-1.02, 1.02]) {
      const armGeo = new THREE.BoxGeometry(0.18, 0.32, 0.95);
      const arm = new THREE.Mesh(armGeo, this.sofaMat);
      arm.position.set(ax, 0.52, 0);
      group.add(arm);
    }

    const collider: FurnitureCollider = {
      id: `furniture-sofa-${id}`,
      minX: x - 1.1,
      maxX: x + 1.1,
      minZ: z - 0.5,
      maxZ: z + 0.5,
      minY: y,
      maxY: y + 0.8,
      type: 'lounge_sofa'
    };

    return { group, collider };
  }

  /**
   * 12. Coffee Table
   */
  public static createCoffeeTable(id: string, x: number, y: number, z: number, rotation: number = 0): FurnitureBuildResult {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rotation;

    // Teak Frame
    const frameGeo = new THREE.BoxGeometry(1.2, 0.06, 0.65);
    const frame = new THREE.Mesh(frameGeo, this.woodTeakMat);
    frame.position.y = 0.39;
    group.add(frame);

    // Glass Top
    const glassGeo = new THREE.BoxGeometry(1.16, 0.02, 0.61);
    const glass = new THREE.Mesh(glassGeo, this.glassMat);
    glass.position.y = 0.42;
    group.add(glass);

    // 4 Legs
    for (const lx of [-0.52, 0.52]) {
      for (const lz of [-0.26, 0.26]) {
        const legGeo = new THREE.BoxGeometry(0.05, 0.38, 0.05);
        const leg = new THREE.Mesh(legGeo, this.woodTeakMat);
        leg.position.set(lx, 0.19, lz);
        group.add(leg);
      }
    }

    const collider: FurnitureCollider = {
      id: `furniture-coffeetable-${id}`,
      minX: x - 0.6,
      maxX: x + 0.6,
      minZ: z - 0.35,
      maxZ: z + 0.35,
      minY: y,
      maxY: y + 0.45,
      type: 'coffee_table'
    };

    return { group, collider };
  }

  /**
   * 13. Magnetic Glass Whiteboard
   */
  public static createWhiteboard(id: string, x: number, y: number, z: number, rotation: number = 0): FurnitureBuildResult {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rotation;

    // Frame on casters
    const standGeo = new THREE.BoxGeometry(2.4, 0.08, 0.6);
    const stand = new THREE.Mesh(standGeo, this.legMat);
    stand.position.y = 0.08;
    group.add(stand);

    // Upright poles
    for (const px of [-1.15, 1.15]) {
      const poleGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.8, 8);
      const pole = new THREE.Mesh(poleGeo, this.legMat);
      pole.position.set(px, 0.98, 0);
      group.add(pole);
    }

    // Whiteboard surface
    const boardGeo = new THREE.BoxGeometry(2.2, 1.3, 0.04);
    const board = new THREE.Mesh(boardGeo, this.whiteboardMat);
    board.position.set(0, 1.25, 0);
    board.castShadow = true;
    group.add(board);

    const collider: FurnitureCollider = {
      id: `furniture-whiteboard-${id}`,
      minX: x - 1.2,
      maxX: x + 1.2,
      minZ: z - 0.3,
      maxZ: z + 0.3,
      minY: y,
      maxY: y + 1.9,
      type: 'whiteboard'
    };

    return { group, collider };
  }
}

