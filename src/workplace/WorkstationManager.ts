import { WorkstationDef } from './types';
import { CollisionManager } from '../physics/CollisionManager';
import { CollisionLayer } from '../physics/types';

export class WorkstationManager {
  private workstations: Map<string, WorkstationDef> = new Map();
  private employeeToWorkstation: Map<string, string> = new Map();
  private collisionManager?: CollisionManager;

  constructor(collisionManager?: CollisionManager) {
    this.collisionManager = collisionManager;
    this.initDefaultWorkstations();
  }

  /**
   * Initializes the 9 primary dedicated office workstations.
   */
  private initDefaultWorkstations(): void {
    const defaults: WorkstationDef[] = [
      {
        id: 'ws-mgr-ava',
        department: 'Executive',
        zone: 'Executive Command Suite',
        deskPosition: { x: 0, y: 2.8, z: -6 },
        deskRotation: 0,
        chairPosition: { x: 0, y: 2.8, z: -5.2 },
        chairRotation: 0,
        monitorPosition: { x: 0, y: 3.5, z: -6.4 },
        assignedEmployeeId: 'mgr-ava',
        hardwareType: 'executive'
      },
      {
        id: 'ws-lead-alex',
        department: 'Engineering',
        zone: 'Systems & Architecture Lab',
        deskPosition: { x: -10, y: 2.8, z: -6 },
        deskRotation: 0.3,
        chairPosition: { x: -10 + Math.sin(0.3) * 0.8, y: 2.8, z: -6 + Math.cos(0.3) * 0.8 },
        chairRotation: 0.3,
        monitorPosition: { x: -10 - Math.sin(0.3) * 0.4, y: 3.5, z: -6 - Math.cos(0.3) * 0.4 },
        assignedEmployeeId: 'lead-alex',
        hardwareType: 'ultrawide'
      },
      {
        id: 'ws-dev-devon',
        department: 'Engineering',
        zone: 'Systems & Architecture Lab',
        deskPosition: { x: -10, y: 2.8, z: 0 },
        deskRotation: 0.1,
        chairPosition: { x: -10 + Math.sin(0.1) * 0.8, y: 2.8, z: 0 + Math.cos(0.1) * 0.8 },
        chairRotation: 0.1,
        monitorPosition: { x: -10 - Math.sin(0.1) * 0.4, y: 3.5, z: 0 - Math.cos(0.1) * 0.4 },
        assignedEmployeeId: 'dev-devon',
        hardwareType: 'dual_monitor'
      },
      {
        id: 'ws-ops-mira',
        department: 'IT Operations',
        zone: 'Infrastructure & Cloud Station',
        deskPosition: { x: -10, y: 2.8, z: 6 },
        deskRotation: -0.2,
        chairPosition: { x: -10 + Math.sin(-0.2) * 0.8, y: 2.8, z: 6 + Math.cos(-0.2) * 0.8 },
        chairRotation: -0.2,
        monitorPosition: { x: -10 - Math.sin(-0.2) * 0.4, y: 3.5, z: 6 - Math.cos(-0.2) * 0.4 },
        assignedEmployeeId: 'ops-mira',
        hardwareType: 'dual_monitor'
      },
      {
        id: 'ws-lead-elena',
        department: 'Research & Strategy',
        zone: 'Threat Intelligence East Wing',
        deskPosition: { x: 10, y: 2.8, z: -6 },
        deskRotation: -0.3,
        chairPosition: { x: 10 + Math.sin(-0.3) * 0.8, y: 2.8, z: -6 + Math.cos(-0.3) * 0.8 },
        chairRotation: -0.3,
        monitorPosition: { x: 10 - Math.sin(-0.3) * 0.4, y: 3.5, z: -6 - Math.cos(-0.3) * 0.4 },
        assignedEmployeeId: 'lead-elena',
        hardwareType: 'ultrawide'
      },
      {
        id: 'ws-res-leo',
        department: 'Research & Strategy',
        zone: 'Threat Intelligence East Wing',
        deskPosition: { x: 10, y: 2.8, z: 0 },
        deskRotation: -0.1,
        chairPosition: { x: 10 + Math.sin(-0.1) * 0.8, y: 2.8, z: 0 + Math.cos(-0.1) * 0.8 },
        chairRotation: -0.1,
        monitorPosition: { x: 10 - Math.sin(-0.1) * 0.4, y: 3.5, z: 0 - Math.cos(-0.1) * 0.4 },
        assignedEmployeeId: 'res-leo',
        hardwareType: 'dual_monitor'
      },
      {
        id: 'ws-res-zara',
        department: 'Research & Strategy',
        zone: 'Threat Intelligence East Wing',
        deskPosition: { x: 10, y: 2.8, z: 6 },
        deskRotation: 0.2,
        chairPosition: { x: 10 + Math.sin(0.2) * 0.8, y: 2.8, z: 6 + Math.cos(0.2) * 0.8 },
        chairRotation: 0.2,
        monitorPosition: { x: 10 - Math.sin(0.2) * 0.4, y: 3.5, z: 6 - Math.cos(0.2) * 0.4 },
        assignedEmployeeId: 'res-zara',
        hardwareType: 'dual_monitor'
      },
      {
        id: 'ws-lead-marcus',
        department: 'Security Operations',
        zone: 'SecOps Red-Team Enclave',
        deskPosition: { x: -4, y: 2.8, z: 4 },
        deskRotation: Math.PI,
        chairPosition: { x: -4, y: 2.8, z: 3.15 },
        chairRotation: Math.PI,
        monitorPosition: { x: -4, y: 3.5, z: 4.4 },
        assignedEmployeeId: 'lead-marcus',
        hardwareType: 'dual_monitor'
      },
      {
        id: 'ws-qa-chloe',
        department: 'Security Operations',
        zone: 'QA & Compliance Bay',
        deskPosition: { x: 4, y: 2.8, z: 4 },
        deskRotation: Math.PI,
        chairPosition: { x: 4, y: 2.8, z: 3.15 },
        chairRotation: Math.PI,
        monitorPosition: { x: 4, y: 3.5, z: 4.4 },
        assignedEmployeeId: 'qa-chloe',
        hardwareType: 'dual_monitor'
      }
    ];

    for (const ws of defaults) {
      this.registerWorkstation(ws);
    }
  }

  /**
   * Registers a workstation and records employee mapping.
   */
  public registerWorkstation(ws: WorkstationDef): void {
    this.workstations.set(ws.id, ws);
    if (ws.assignedEmployeeId) {
      // Invariant: enforce 1:1 assignment
      const existingWsId = this.employeeToWorkstation.get(ws.assignedEmployeeId);
      if (existingWsId && existingWsId !== ws.id) {
        const oldWs = this.workstations.get(existingWsId);
        if (oldWs) oldWs.assignedEmployeeId = undefined;
      }
      this.employeeToWorkstation.set(ws.assignedEmployeeId, ws.id);
    }

    // Register desk obstacle collider into CollisionManager if present
    if (this.collisionManager) {
      const rot = ws.deskRotation || 0;
      const cosR = Math.abs(Math.cos(rot));
      const sinR = Math.abs(Math.sin(rot));
      const halfW = 1.3;
      const halfD = 0.9;
      const effHalfX = cosR * halfW + sinR * halfD;
      const effHalfZ = sinR * halfW + cosR * halfD;
      this.collisionManager.addCollider({
        id: `desk-collider-${ws.id}`,
        shape: 'box',
        layer: CollisionLayer.FURNITURE,
        minX: ws.deskPosition.x - effHalfX,
        maxX: ws.deskPosition.x + effHalfX,
        minZ: ws.deskPosition.z - effHalfZ,
        maxZ: ws.deskPosition.z + effHalfZ,
        minY: ws.deskPosition.y,
        maxY: ws.deskPosition.y + 1.2
      });
    }
  }

  public removeWorkstation(id: string): boolean {
    const ws = this.workstations.get(id);
    if (!ws) return false;
    if (ws.assignedEmployeeId) {
      if (this.employeeToWorkstation.get(ws.assignedEmployeeId) === id) {
        this.employeeToWorkstation.delete(ws.assignedEmployeeId);
      }
    }
    if (this.collisionManager) {
      this.collisionManager.removeCollider(`desk-collider-${id}`);
    }
    return this.workstations.delete(id);
  }

  public getWorkstation(id: string): WorkstationDef | undefined {
    const ws = this.workstations.get(id);
    if (ws) return ws;
    if (id === 'ws-eng-bay-1') return this.workstations.get('ws-arch-mason');
    if (id === 'ws-eng-bay-2') return this.workstations.get('ws-recon-kai');
    if (id === 'ws-eng-bay-4') return this.workstations.get('ws-spatial-orion');
    return undefined;
  }

  public getWorkstationForEmployee(employeeId: string): WorkstationDef | undefined {
    const wsId = this.employeeToWorkstation.get(employeeId);
    return wsId ? this.workstations.get(wsId) : undefined;
  }

  public getAllWorkstations(): WorkstationDef[] {
    return Array.from(this.workstations.values());
  }

  /**
   * Dynamically allocates a new workstation for an employee.
   * Guarantees unique 1:1 allocation.
   */
  public allocateWorkstationForEmployee(employee: { id: string; name: string; department?: string }): WorkstationDef {
    // If employee already has a workstation, return it
    const existing = this.getWorkstationForEmployee(employee.id);
    if (existing) return existing;

    const count = this.workstations.size;
    const isRight = count % 2 === 1;
    const row = Math.floor(count / 2);
    const px = (isRight ? 1 : -1) * (14.5 + (row % 3) * 3.5);
    const pz = -6 + ((row * 4.5) % 18);
    const rot = isRight ? -0.35 : 0.35;

    const dept = employee.department || 'General';
    const wsId = `ws-hire-${employee.id}`;

    const newWs: WorkstationDef = {
      id: wsId,
      department: dept,
      zone: `${dept} Extended Deck`,
      deskPosition: { x: px, y: 2.8, z: pz },
      deskRotation: rot,
      chairPosition: {
        x: px + Math.sin(rot) * 0.8,
        y: 2.8,
        z: pz + Math.cos(rot) * 0.8
      },
      chairRotation: rot,
      monitorPosition: {
        x: px - Math.sin(rot) * 0.4,
        y: 3.5,
        z: pz - Math.cos(rot) * 0.4
      },
      assignedEmployeeId: employee.id,
      hardwareType: 'dual_monitor'
    };

    this.registerWorkstation(newWs);
    return newWs;
  }

  /**
   * Verifies the 1:1 workstation assignment invariant.
   */
  public verifyAssignmentInvariant(): { valid: boolean; duplicates: string[] } {
    const assignedIds = new Set<string>();
    const duplicates: string[] = [];

    for (const ws of this.workstations.values()) {
      if (ws.assignedEmployeeId) {
        if (assignedIds.has(ws.assignedEmployeeId)) {
          duplicates.push(ws.assignedEmployeeId);
        } else {
          assignedIds.add(ws.assignedEmployeeId);
        }
      }
    }

    return {
      valid: duplicates.length === 0,
      duplicates
    };
  }
}
