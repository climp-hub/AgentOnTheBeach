/**
 * Phase 5: Resource Governor for Autonomous Agent Workloads
 *
 * Enforces host-level safety invariants:
 * - Monitors host CPU, RAM, swap, and disk pressure.
 * - Enforces organization-wide concurrency limits and per-agent resource budgets.
 * - Applies backpressure and defers non-urgent workloads during high resource contention.
 * - Tracks child processes and guarantees cleanup of only execution-manager owned processes.
 * - Emits structured warnings and governance rejection telemetry.
 */

import os from 'os';
import fs from 'fs';
import { ChildProcess } from 'child_process';

export interface ResourceThresholds {
  maxLoadAvg: number;
  minAvailableMemoryBytes: number;
  minAvailableMemoryRatio: number;
  maxOrgConcurrency: number;
  maxPerAgentConcurrency: number;
  defaultTaskTimeoutMs: number;
}

export interface ResourceSnapshot {
  timestamp: string;
  cpuCount: number;
  loadAvg1m: number;
  loadAvg5m: number;
  totalMemoryBytes: number;
  freeMemoryBytes: number;
  availableMemoryRatio: number;
  swapTotalBytes?: number;
  swapFreeBytes?: number;
  diskAvailableBytes?: number;
  pressureLevel: 'nominal' | 'elevated' | 'critical';
}

export interface WorkloadSpec {
  workloadId: string;
  employeeId?: string;
  taskId?: string;
  priority?: 'critical' | 'normal' | 'low';
  estimatedDurationMs?: number;
  remoteEligible?: boolean;
}

export interface AdmissionDecision {
  admitted: boolean;
  reason?: string;
  backpressure: boolean;
  preferRemote?: boolean;
  snapshot: ResourceSnapshot;
}

export interface WorkloadLease {
  leaseId: string;
  workloadId: string;
  employeeId: string;
  acquiredAt: number;
  released: boolean;
}

export class ResourceGovernor {
  private static instance: ResourceGovernor;

  private thresholds: ResourceThresholds = {
    maxLoadAvg: 6.0,
    minAvailableMemoryBytes: 256 * 1024 * 1024, // 256 MB hard floor
    minAvailableMemoryRatio: 0.08, // 8% minimum free ratio
    maxOrgConcurrency: 4, // Max concurrent heavy agent execution processes
    maxPerAgentConcurrency: 2,
    defaultTaskTimeoutMs: 60000
  };

  private activeLeases: Map<string, WorkloadLease> = new Map();
  private ownedProcesses: Map<string, Set<ChildProcess>> = new Map();
  private rejectionsCount = 0;
  private backpressureEventsCount = 0;

  private constructor() {}

  public static getInstance(): ResourceGovernor {
    if (!ResourceGovernor.instance) {
      ResourceGovernor.instance = new ResourceGovernor();
    }
    return ResourceGovernor.instance;
  }

  public setThresholds(custom: Partial<ResourceThresholds>): void {
    this.thresholds = { ...this.thresholds, ...custom };
  }

  public getThresholds(): ResourceThresholds {
    return { ...this.thresholds };
  }

  /**
   * Sample current host resource metrics.
   */
  public checkHostResources(): ResourceSnapshot {
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const loadAvg = os.loadavg();
    const cpus = os.cpus().length;
    const ratio = totalMem > 0 ? freeMem / totalMem : 1;

    let swapTotal: number | undefined;
    let swapFree: number | undefined;
    let diskAvail: number | undefined;

    try {
      if (fs.existsSync('/proc/meminfo')) {
        const meminfo = fs.readFileSync('/proc/meminfo', 'utf8');
        const stMatch = meminfo.match(/SwapTotal:\s+(\d+)\s+kB/);
        const sfMatch = meminfo.match(/SwapFree:\s+(\d+)\s+kB/);
        if (stMatch) swapTotal = parseInt(stMatch[1], 10) * 1024;
        if (sfMatch) swapFree = parseInt(sfMatch[1], 10) * 1024;
      }
    } catch {
      // Best-effort meminfo parsing
    }

    try {
      if (typeof (fs as any).statfsSync === 'function') {
        const stat = (fs as any).statfsSync(process.cwd());
        if (stat && stat.bavail && stat.bsize) {
          diskAvail = stat.bavail * stat.bsize;
        }
      }
    } catch {
      // Best-effort disk stats
    }

    let pressureLevel: 'nominal' | 'elevated' | 'critical' = 'nominal';
    if (ratio < this.thresholds.minAvailableMemoryRatio || loadAvg[0] > this.thresholds.maxLoadAvg) {
      pressureLevel = 'critical';
    } else if (ratio < this.thresholds.minAvailableMemoryRatio * 1.5 || loadAvg[0] > this.thresholds.maxLoadAvg * 0.75) {
      pressureLevel = 'elevated';
    }

    return {
      timestamp: new Date().toISOString(),
      cpuCount: cpus,
      loadAvg1m: loadAvg[0],
      loadAvg5m: loadAvg[1],
      totalMemoryBytes: totalMem,
      freeMemoryBytes: freeMem,
      availableMemoryRatio: ratio,
      swapTotalBytes: swapTotal,
      swapFreeBytes: swapFree,
      diskAvailableBytes: diskAvail,
      pressureLevel
    };
  }

  /**
   * Evaluates admission criteria for a proposed workload.
   */
  public canAdmitWorkload(spec: WorkloadSpec): AdmissionDecision {
    const snapshot = this.checkHostResources();
    const empId = spec.employeeId || 'unassigned';

    // 1. Critical host memory/load check
    if (snapshot.pressureLevel === 'critical') {
      if (spec.priority !== 'critical') {
        this.rejectionsCount++;
        this.backpressureEventsCount++;
        return {
          admitted: false,
          backpressure: true,
          preferRemote: spec.remoteEligible,
          reason: `Host under critical resource pressure (Free RAM: ${(snapshot.availableMemoryRatio * 100).toFixed(1)}%, Load: ${snapshot.loadAvg1m.toFixed(2)}). Deferring non-critical work.`,
          snapshot
        };
      }
    }

    // 2. Organization-wide concurrency limit
    if (this.activeLeases.size >= this.thresholds.maxOrgConcurrency) {
      if (spec.priority !== 'critical') {
        this.rejectionsCount++;
        this.backpressureEventsCount++;
        return {
          admitted: false,
          backpressure: true,
          preferRemote: spec.remoteEligible,
          reason: `Organization execution capacity reached (${this.activeLeases.size}/${this.thresholds.maxOrgConcurrency} slots active). Backpressure engaged.`,
          snapshot
        };
      }
    }

    // 3. Per-agent concurrency limit
    let agentCount = 0;
    for (const lease of this.activeLeases.values()) {
      if (lease.employeeId === empId) {
        agentCount++;
      }
    }

    if (agentCount >= this.thresholds.maxPerAgentConcurrency) {
      this.rejectionsCount++;
      return {
        admitted: false,
        backpressure: true,
        reason: `Agent ${empId} has reached maximum concurrent workload capacity (${agentCount}/${this.thresholds.maxPerAgentConcurrency}).`,
        snapshot
      };
    }

    const preferRemote = snapshot.pressureLevel === 'elevated' && Boolean(spec.remoteEligible);

    return {
      admitted: true,
      backpressure: snapshot.pressureLevel === 'elevated',
      preferRemote,
      snapshot
    };
  }

  /**
   * Acquire an execution slot with concurrency tracking.
   */
  public async acquireSlot(spec: WorkloadSpec): Promise<WorkloadLease> {
    const decision = this.canAdmitWorkload(spec);
    if (!decision.admitted) {
      throw new Error(`ResourceGovernor admission rejected: ${decision.reason}`);
    }

    const leaseId = `lease-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const lease: WorkloadLease = {
      leaseId,
      workloadId: spec.workloadId,
      employeeId: spec.employeeId || 'unassigned',
      acquiredAt: Date.now(),
      released: false
    };

    this.activeLeases.set(leaseId, lease);
    this.ownedProcesses.set(leaseId, new Set());
    return lease;
  }

  /**
   * Release an acquired execution slot.
   */
  public releaseSlot(lease: WorkloadLease): void {
    if (!lease || lease.released) return;
    lease.released = true;
    this.activeLeases.delete(lease.leaseId);
    this.ownedProcesses.delete(lease.leaseId);
  }

  /**
   * Register a spawned child process to be tracked under a lease.
   */
  public registerChildProcess(leaseId: string, child: ChildProcess): void {
    const set = this.ownedProcesses.get(leaseId);
    if (set) {
      set.add(child);
      child.on('exit', () => {
        set.delete(child);
      });
    }
  }

  /**
   * Safely terminates ONLY processes owned by this governor/lease.
   * Never kills outside/system processes.
   */
  public terminateOwnedProcesses(leaseId?: string): number {
    let killed = 0;
    if (leaseId) {
      const set = this.ownedProcesses.get(leaseId);
      if (set) {
        for (const child of set) {
          if (!child.killed) {
            try {
              child.kill('SIGTERM');
              killed++;
            } catch {}
          }
        }
        set.clear();
      }
    } else {
      for (const set of this.ownedProcesses.values()) {
        for (const child of set) {
          if (!child.killed) {
            try {
              child.kill('SIGTERM');
              killed++;
            } catch {}
          }
        }
        set.clear();
      }
    }
    return killed;
  }

  public getActiveLeaseCount(): number {
    return this.activeLeases.size;
  }

  public getMetrics(): {
    activeSlots: number;
    maxSlots: number;
    rejections: number;
    backpressureEvents: number;
  } {
    return {
      activeSlots: this.activeLeases.size,
      maxSlots: this.thresholds.maxOrgConcurrency,
      rejections: this.rejectionsCount,
      backpressureEvents: this.backpressureEventsCount
    };
  }

  public resetForTest(): void {
    this.terminateOwnedProcesses();
    this.activeLeases.clear();
    this.ownedProcesses.clear();
    this.rejectionsCount = 0;
    this.backpressureEventsCount = 0;
  }
}
