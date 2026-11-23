import { WorkstationManager } from './WorkstationManager';
import { SeatingManager } from './SeatingManager';
import { CollisionManager } from '../physics/CollisionManager';
import { GroundDetector } from '../physics/GroundDetection';
import { EnvironmentBoundaryManager } from '../physics/EnvironmentBoundaryManager';
import { WorkstationDef } from './types';
import { CollisionLayer } from '../physics/types';

export interface CampusPavilion {
  id: string;
  name: string;
  zone: string;
  department: string;
  bounds: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    height: number;
  };
  walkwayAccess: {
    fromZone: string;
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
  workstationIds: string[];
  capacity: number;
  colorTheme: string;
  description: string;
}

export interface CampusExpansionState {
  phase: string;
  phaseName: string;
  status: 'active' | 'in_construction' | 'planned';
  totalWorkstations: number;
  assignedWorkstations: number;
  availableWorkstations: number;
  totalEmployees: number;
  shortageDetected: boolean;
  deficitCount: number;
  pavilions: CampusPavilion[];
  lastUpdated: string;
}

/**
 * CampusExpansionManager coordinates physical campus expansions,
 * capacity audits, shortage detection, and spatial registrations.
 */
export class CampusExpansionManager {
  private static instance: CampusExpansionManager;
  private pavilions: Map<string, CampusPavilion> = new Map();
  private isPhase1Applied: boolean = false;

  private constructor() {
    this.initPhase1PavilionDefinitions();
  }

  public static getInstance(): CampusExpansionManager {
    if (!CampusExpansionManager.instance) {
      CampusExpansionManager.instance = new CampusExpansionManager();
    }
    return CampusExpansionManager.instance;
  }

  public static resetInstanceForTest(): void {
    CampusExpansionManager.instance = new CampusExpansionManager();
  }

  private initPhase1PavilionDefinitions(): void {
    const pavilions: CampusPavilion[] = [
      {
        id: 'pavilion-eng-bay',
        name: 'Engineering & Automation Bay',
        zone: 'Zone A (West Wing)',
        department: 'Engineering & Automation',
        bounds: { minX: -28.0, maxX: -16.0, minZ: 4.0, maxZ: 16.0, height: 2.8 },
        walkwayAccess: { fromZone: 'Central Deck', minX: -18.0, maxX: -16.0, minZ: 7.0, maxZ: 9.0 },
        workstationIds: ['ws-eng-bay-1', 'ws-eng-bay-2', 'ws-eng-bay-3', 'ws-eng-bay-4'],
        capacity: 4,
        colorTheme: '#06b6d4',
        description: 'Dedicated systems architecture, construction, and UI/UX engineering pavilion.'
      },
      {
        id: 'pavilion-ops-center',
        name: 'IT & Cloud Operations Centre',
        zone: 'Zone B (Northwest)',
        department: 'Infrastructure & DevOps',
        bounds: { minX: -28.0, maxX: -18.0, minZ: -10.0, maxZ: 0.0, height: 2.8 },
        walkwayAccess: { fromZone: 'Central Deck', minX: -19.0, maxX: -18.0, minZ: -6.0, maxZ: -4.0 },
        workstationIds: ['ws-ops-center-1', 'ws-ops-center-2'],
        capacity: 2,
        colorTheme: '#f59e0b',
        description: 'Cloud infrastructure monitoring and Colab compute coordination hub.'
      },
      {
        id: 'pavilion-res-lab',
        name: 'Research & Threat Intelligence Laboratory',
        zone: 'Zone C (East Wing)',
        department: 'Research & Threat Intelligence',
        bounds: { minX: 23.5, maxX: 35.5, minZ: -20.0, maxZ: -8.0, height: 2.8 },
        walkwayAccess: { fromZone: 'East Flank Garden Walkway', minX: 23.5, maxX: 26.0, minZ: -9.0, maxZ: -8.0 },
        workstationIds: ['ws-res-lab-1', 'ws-res-lab-2', 'ws-res-lab-3', 'ws-res-lab-4'],
        capacity: 4,
        colorTheme: '#a855f7',
        description: 'Threat intelligence synthesis, OSINT, and reverse engineering laboratory.'
      },
      {
        id: 'pavilion-qa-center',
        name: 'Quality Assurance & Security Centre',
        zone: 'Zone D (South Boardwalk)',
        department: 'Security Operations',
        bounds: { minX: -12.0, maxX: 12.0, minZ: 14.0, maxZ: 26.0, height: 2.5 },
        walkwayAccess: { fromZone: 'South Pier', minX: -6.0, maxX: 6.0, minZ: 12.0, maxZ: 14.0 },
        workstationIds: ['ws-qa-center-1', 'ws-qa-center-2', 'ws-qa-center-3'],
        capacity: 3,
        colorTheme: '#4ade80',
        description: 'Independent QA verification, fuzz testing, and security audit enclave.'
      },
      {
        id: 'pavilion-collab',
        name: 'The Grand Collaboration Pavilion',
        zone: 'Zone E (North Oceanview)',
        department: 'Cross-Functional',
        bounds: { minX: -14.0, maxX: 14.0, minZ: -32.0, maxZ: -14.0, height: 2.8 },
        walkwayAccess: { fromZone: 'Central Deck', minX: -3.0, maxX: 3.0, minZ: -14.0, maxZ: -12.0 },
        workstationIds: [],
        capacity: 24,
        colorTheme: '#38bdf8',
        description: 'Spacious 504m² panoramic oceanview collaboration plateau with executive amphitheatre, drafting bench, and strategy lounge.'
      }
    ];

    for (const p of pavilions) {
      this.pavilions.set(p.id, p);
    }
  }

  public getPavilion(id: string): CampusPavilion | undefined {
    return this.pavilions.get(id);
  }

  public getAllPavilions(): CampusPavilion[] {
    return Array.from(this.pavilions.values());
  }

  public detectShortage(totalEmployees: number, totalUsableWorkstations: number): {
    shortageDetected: boolean;
    deficitCount: number;
    message: string;
  } {
    const deficitCount = Math.max(0, totalEmployees - totalUsableWorkstations);
    const shortageDetected = deficitCount > 0;
    const message = shortageDetected
      ? `Critical capacity deficit detected: ${totalEmployees} employees vs ${totalUsableWorkstations} usable workstations (shortage of ${deficitCount}). Campus expansion required.`
      : `Capacity nominal: ${totalUsableWorkstations} workstations available for ${totalEmployees} active employees.`;
    return { shortageDetected, deficitCount, message };
  }

  public getCampusExpansionState(
    workstationManager?: WorkstationManager,
    totalEmployees: number = 10
  ): CampusExpansionState {
    const allWs = workstationManager ? workstationManager.getAllWorkstations() : [];
    const totalWorkstations = allWs.length;
    const assigned = allWs.filter(w => Boolean(w.assignedEmployeeId)).length;
    const available = totalWorkstations - assigned;
    const { shortageDetected, deficitCount } = this.detectShortage(totalEmployees, totalWorkstations);

    return {
      phase: 'Phase 1',
      phaseName: 'Beach Campus Expansion — Phase 1',
      status: this.isPhase1Applied ? 'active' : 'planned',
      totalWorkstations,
      assignedWorkstations: assigned,
      availableWorkstations: available,
      totalEmployees,
      shortageDetected,
      deficitCount,
      pavilions: this.getAllPavilions(),
      lastUpdated: new Date().toISOString()
    };
  }

  public applyExpansionPhase1(
    workstationManager: WorkstationManager,
    collisionManager?: CollisionManager,
    groundDetector?: GroundDetector,
    boundaryManager?: EnvironmentBoundaryManager,
    seatingManager?: SeatingManager
  ): void {
    // 1. Expand boundary if necessary
    if (boundaryManager) {
      boundaryManager.minZ = Math.min(boundaryManager.minZ, -30.0);
      boundaryManager.maxZ = Math.max(boundaryManager.maxZ, 36.0);
      boundaryManager.minX = Math.min(boundaryManager.minX, -36.0);
      boundaryManager.maxX = Math.max(boundaryManager.maxX, 36.0);
      boundaryManager.maxCoastalRadius = Math.max(boundaryManager.maxCoastalRadius, 46.0);
    }

    // 2. Register new terrain ground regions
    if (groundDetector) {
      groundDetector.addRegion({
        id: 'terrace-eng-bay',
        minX: -28.0,
        maxX: -16.0,
        minZ: 4.0,
        maxZ: 16.0,
        height: 2.8,
        surfaceType: 'deck'
      });
      groundDetector.addRegion({
        id: 'walkway-eng-bay',
        minX: -18.0,
        maxX: -16.0,
        minZ: 7.0,
        maxZ: 9.0,
        height: 2.8,
        surfaceType: 'deck'
      });
      groundDetector.addRegion({
        id: 'terrace-ops-center',
        minX: -28.0,
        maxX: -18.0,
        minZ: -10.0,
        maxZ: 0.0,
        height: 2.8,
        surfaceType: 'deck'
      });
      groundDetector.addRegion({
        id: 'walkway-ops-center',
        minX: -19.0,
        maxX: -18.0,
        minZ: -6.0,
        maxZ: -4.0,
        height: 2.8,
        surfaceType: 'deck'
      });
      groundDetector.addRegion({
        id: 'terrace-res-lab',
        minX: 18.0,
        maxX: 30.0,
        minZ: -20.0,
        maxZ: -8.0,
        height: 2.8,
        surfaceType: 'deck'
      });
      groundDetector.addRegion({
        id: 'walkway-res-lab',
        minX: 16.0,
        maxX: 18.0,
        minZ: -14.0,
        maxZ: -12.0,
        height: 2.8,
        surfaceType: 'deck'
      });
      groundDetector.addRegion({
        id: 'terrace-qa-center',
        minX: -12.0,
        maxX: 12.0,
        minZ: 14.0,
        maxZ: 26.0,
        height: 2.5,
        surfaceType: 'pier'
      });
      groundDetector.addRegion({
        id: 'terrace-collab-pavilion',
        minX: -14.0,
        maxX: 14.0,
        minZ: -32.0,
        maxZ: -14.0,
        height: 2.8,
        surfaceType: 'terrace'
      });
      groundDetector.addRegion({
        id: 'walkway-collab-pavilion',
        minX: -3.0,
        maxX: 3.0,
        minZ: -14.0,
        maxZ: -12.0,
        height: 2.8,
        surfaceType: 'deck'
      });
    }

    // 3. Register New Workstations
    const newWorkstations: WorkstationDef[] = [
      // Zone A: Engineering & Automation Bay
      {
        id: 'ws-eng-bay-1',
        department: 'Engineering',
        zone: 'Zone A (Engineering Bay)',
        deskPosition: { x: -25.0, y: 2.8, z: 7.0 },
        deskRotation: Math.PI / 2,
        chairPosition: { x: -24.2, y: 2.8, z: 7.0 },
        chairRotation: Math.PI / 2,
        monitorPosition: { x: -25.4, y: 3.5, z: 7.0 },
        assignedEmployeeId: undefined, // Open expansion bench
        hardwareType: 'ultrawide'
      },
      {
        id: 'ws-eng-bay-2',
        department: 'Engineering',
        zone: 'Zone A (Engineering Bay)',
        deskPosition: { x: -25.0, y: 2.8, z: 13.0 },
        deskRotation: Math.PI / 2,
        chairPosition: { x: -24.2, y: 2.8, z: 13.0 },
        chairRotation: Math.PI / 2,
        monitorPosition: { x: -25.4, y: 3.5, z: 13.0 },
        assignedEmployeeId: undefined, // Open expansion bench
        hardwareType: 'dual_monitor'
      },
      {
        id: 'ws-eng-bay-3',
        department: 'Engineering',
        zone: 'Zone A (Engineering Bay)',
        deskPosition: { x: -19.0, y: 2.8, z: 13.0 },
        deskRotation: -Math.PI / 2,
        chairPosition: { x: -19.8, y: 2.8, z: 13.0 },
        chairRotation: -Math.PI / 2,
        monitorPosition: { x: -18.6, y: 3.5, z: 13.0 },
        assignedEmployeeId: 'worker-designer', // Liam Rossi
        hardwareType: 'dual_monitor'
      },
      {
        id: 'ws-eng-bay-4',
        department: 'Engineering',
        zone: 'Zone A (Engineering Bay)',
        deskPosition: { x: -19.0, y: 2.8, z: 7.0 },
        deskRotation: -Math.PI / 2,
        chairPosition: { x: -19.8, y: 2.8, z: 7.0 },
        chairRotation: -Math.PI / 2,
        monitorPosition: { x: -18.6, y: 3.5, z: 7.0 },
        assignedEmployeeId: undefined, // Open growth
        hardwareType: 'dual_monitor'
      },

      // Zone B: IT & Cloud Operations Centre
      {
        id: 'ws-ops-center-1',
        department: 'IT Operations',
        zone: 'Zone B (IT & Cloud Ops)',
        deskPosition: { x: -23.0, y: 2.8, z: -3.0 },
        deskRotation: 0,
        chairPosition: { x: -23.0, y: 2.8, z: -2.2 },
        chairRotation: 0,
        monitorPosition: { x: -23.0, y: 3.5, z: -3.4 },
        assignedEmployeeId: undefined, // Open IT growth
        hardwareType: 'dual_monitor'
      },
      {
        id: 'ws-ops-center-2',
        department: 'IT Operations',
        zone: 'Zone B (IT & Cloud Ops)',
        deskPosition: { x: -23.0, y: 2.8, z: -7.0 },
        deskRotation: Math.PI,
        chairPosition: { x: -23.0, y: 2.8, z: -7.8 },
        chairRotation: Math.PI,
        monitorPosition: { x: -23.0, y: 3.5, z: -6.6 },
        assignedEmployeeId: undefined, // Colab compute
        hardwareType: 'dual_monitor'
      },

      // Zone C: Research & Threat Intelligence Lab — ocean-view research bench (agents face north/ocean)
      {
        id: 'ws-res-lab-1',
        department: 'Research & Strategy',
        zone: 'Zone C (Research Lab)',
        deskPosition: { x: 26.0, y: 2.8, z: -18.75 },
        deskRotation: 0,
        chairPosition: { x: 26.0, y: 2.8, z: -17.8 },
        chairRotation: 0,
        monitorPosition: { x: 26.0, y: 3.5, z: -19.0 },
        assignedEmployeeId: undefined, // Open research hot desk
        hardwareType: 'ultrawide'
      },
      {
        id: 'ws-res-lab-2',
        department: 'Research & Strategy',
        zone: 'Zone C (Research Lab)',
        deskPosition: { x: 28.4, y: 2.8, z: -18.75 },
        deskRotation: 0,
        chairPosition: { x: 28.4, y: 2.8, z: -17.8 },
        chairRotation: 0,
        monitorPosition: { x: 28.4, y: 3.5, z: -19.0 },
        assignedEmployeeId: undefined, // Open research hot desk
        hardwareType: 'dual_monitor'
      },
      {
        id: 'ws-res-lab-3',
        department: 'Research & Strategy',
        zone: 'Zone C (Research Lab)',
        deskPosition: { x: 30.8, y: 2.8, z: -18.75 },
        deskRotation: 0,
        chairPosition: { x: 30.8, y: 2.8, z: -17.8 },
        chairRotation: 0,
        monitorPosition: { x: 30.8, y: 3.5, z: -19.0 },
        assignedEmployeeId: undefined, // Open research hot desk
        hardwareType: 'dual_monitor'
      },
      {
        id: 'ws-res-lab-4',
        department: 'Research & Strategy',
        zone: 'Zone C (Research Lab)',
        deskPosition: { x: 33.2, y: 2.8, z: -18.75 },
        deskRotation: 0,
        chairPosition: { x: 33.2, y: 2.8, z: -17.8 },
        chairRotation: 0,
        monitorPosition: { x: 33.2, y: 3.5, z: -19.0 },
        assignedEmployeeId: undefined, // Open research hot desk
        hardwareType: 'dual_monitor'
      },

      // Zone D: Quality Assurance & Security Centre
      {
        id: 'ws-qa-center-1',
        department: 'Security Operations',
        zone: 'Zone D (QA & SecOps)',
        deskPosition: { x: -7.0, y: 2.5, z: 19.0 },
        deskRotation: Math.PI / 2,
        chairPosition: { x: -6.2, y: 2.5, z: 19.0 },
        chairRotation: Math.PI / 2,
        monitorPosition: { x: -7.4, y: 3.2, z: 19.0 },
        assignedEmployeeId: undefined, // Open SecOps growth
        hardwareType: 'dual_monitor'
      },
      {
        id: 'ws-qa-center-2',
        department: 'Security Operations',
        zone: 'Zone D (QA & SecOps)',
        deskPosition: { x: 7.0, y: 2.5, z: 19.0 },
        deskRotation: -Math.PI / 2,
        chairPosition: { x: 6.2, y: 2.5, z: 19.0 },
        chairRotation: -Math.PI / 2,
        monitorPosition: { x: 7.4, y: 3.2, z: 19.0 },
        assignedEmployeeId: undefined, // Open QA growth
        hardwareType: 'dual_monitor'
      },
      {
        id: 'ws-qa-center-3',
        department: 'Security Operations',
        zone: 'Zone D (QA & SecOps)',
        deskPosition: { x: 0.0, y: 2.5, z: 23.0 },
        deskRotation: 0,
        chairPosition: { x: 0.0, y: 2.5, z: 23.8 },
        chairRotation: 0,
        monitorPosition: { x: 0.0, y: 3.2, z: 22.6 },
        assignedEmployeeId: undefined, // Open security growth
        hardwareType: 'dual_monitor'
      }
    ];

    for (const ws of newWorkstations) {
      workstationManager.registerWorkstation(ws);
    }

    // 4. Register Furniture Colliders into CollisionManager
    if (collisionManager) {
      // Zone A: Collaborative Engineering Workbench
      collisionManager.addCollider({
        id: 'table-eng-workbench',
        name: 'Collaborative Engineering Workbench',
        shape: 'box',
        layer: CollisionLayer.FURNITURE,
        minX: -23.5,
        maxX: -20.5,
        minY: 2.8,
        maxY: 3.8,
        minZ: 9.0,
        maxZ: 11.0
      });

      // Zone C: Shared Research Analysis Table
      collisionManager.addCollider({
        id: 'table-res-analysis',
        name: 'Hexagonal Intelligence Synthesis Table',
        shape: 'cylinder',
        layer: CollisionLayer.FURNITURE,
        centerX: 24.0,
        centerZ: -14.0,
        radius: 1.5,
        minY: 2.8,
        maxY: 3.8
      });

      // Zone D: Central QA & SecOps Audit Bench
      collisionManager.addCollider({
        id: 'table-qa-audit',
        name: 'QA & Security Review Bench',
        shape: 'box',
        layer: CollisionLayer.FURNITURE,
        minX: 4.0,
        maxX: 8.0,
        minY: 2.5,
        maxY: 3.5,
        minZ: 17.0,
        maxZ: 19.0
      });

      // Zone E: The Grand Collaboration Pavilion Table
      collisionManager.addCollider({
        id: 'table-collab-grand',
        name: 'Grand Collaboration Conference Table',
        shape: 'cylinder',
        layer: CollisionLayer.FURNITURE,
        centerX: 0.0,
        centerZ: -19.0,
        radius: 2.2,
        minY: 2.8,
        maxY: 3.8
      });

      // Zone E: Presentation Display Wall Collider
      collisionManager.addCollider({
        id: 'screen-collab-display',
        name: 'Grand Presentation Screen',
        shape: 'box',
        layer: CollisionLayer.INTERACTIVE,
        minX: -2.4,
        maxX: 2.4,
        minY: 2.8,
        maxY: 7.0,
        minZ: -22.7,
        maxZ: -22.3
      });
    }

    // 5. Register Seating into SeatingManager
    if (seatingManager) {
      seatingManager.importWorkstationChairs(workstationManager);

      // Register Collaboration Pavilion Chairs (10 seats)
      const tableCenter = { x: 0.0, z: -19.0 };
      const chairRadius = 3.0;
      for (let i = 0; i < 10; i++) {
        const angle = (i / 10) * Math.PI * 2;
        const cx = tableCenter.x + Math.sin(angle) * chairRadius;
        const cz = tableCenter.z + Math.cos(angle) * chairRadius;
        const facingAngle = angle + Math.PI; // Face inward

        seatingManager.registerSeat({
          id: `seat-collab-${i + 1}`,
          type: 'meeting_chair',
          position: { x: cx, y: 2.8, z: cz },
          orientation: facingAngle,
          cushionHeight: 0.52,
          approachWaypoint: {
            x: cx + Math.sin(angle) * 0.6,
            y: 2.8,
            z: cz + Math.cos(angle) * 0.6
          },
          occupantId: null,
          workstationId: undefined
        });
      }
    }

    this.isPhase1Applied = true;
  }
}
