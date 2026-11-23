/**
 * ParallelComputePool.ts — Multi-Threaded Worker Pool for Project SELF
 *
 * Utilizes Node.js worker_threads to execute CPU-intensive jobs in parallel:
 * - State delta evaluation
 * - High-throughput regex & audit security checks
 * - Spatial distance and clustering analysis
 *
 * Prevents blocking of the primary Node.js HTTP and WebSocket event loop.
 */

import { Worker } from 'worker_threads';
import path from 'path';
import os from 'os';

export interface ComputeJob<T = any> {
  id: string;
  type: string;
  payload: any;
  resolve: (value: T) => void;
  reject: (reason?: any) => void;
}

interface WorkerSlot {
  worker: Worker;
  busy: boolean;
  currentJobId?: string;
}

export class ParallelComputePool {
  private static instance: ParallelComputePool | null = null;
  private poolSize: number;
  private workers: WorkerSlot[] = [];
  private jobQueue: ComputeJob[] = [];
  private activeJobs: Map<string, ComputeJob> = new Map();
  private jobCounter: number = 0;
  private workerScriptPath: string;
  private isDestroyed: boolean = false;

  constructor(poolSize?: number) {
    const numCores = os.cpus().length || 4;
    this.poolSize = poolSize || Math.max(2, Math.min(numCores - 1, 8));
    this.workerScriptPath = path.resolve(__dirname, 'compute-worker.js');
    this.initPool();
  }

  public static getInstance(): ParallelComputePool {
    if (!ParallelComputePool.instance) {
      ParallelComputePool.instance = new ParallelComputePool();
    }
    return ParallelComputePool.instance;
  }

  /** Read metrics without starting worker threads as a side effect of a health request. */
  public static getStatsIfInitialized(): { totalWorkers: number; busyWorkers: number; queuedJobs: number } {
    return ParallelComputePool.instance?.getStats() || { totalWorkers: 0, busyWorkers: 0, queuedJobs: 0 };
  }

  public static async destroyInstance(): Promise<void> {
    const instance = ParallelComputePool.instance;
    ParallelComputePool.instance = null;
    if (instance) await instance.destroy();
  }

  private initPool(): void {
    for (let i = 0; i < this.poolSize; i++) {
      try {
        const worker = new Worker(this.workerScriptPath);
        worker.unref();
        const workerEntry: WorkerSlot = { worker, busy: false };

        worker.on('message', (msg: { id: string; success: boolean; result?: any; error?: string }) => {
          workerEntry.busy = false;
          const job = this.activeJobs.get(msg.id);
          if (job) {
            this.activeJobs.delete(msg.id);
            if (msg.success) {
              job.resolve(msg.result);
            } else {
              job.reject(new Error(msg.error));
            }
          }
          this.drainQueue();
        });

        worker.on('error', (err) => {
          console.error(`[ParallelComputePool] Worker error:`, err);
          workerEntry.busy = false;
          if (workerEntry.currentJobId) {
            const job = this.activeJobs.get(workerEntry.currentJobId);
            if (job) {
              this.activeJobs.delete(workerEntry.currentJobId);
              job.reject(err);
            }
          }
          this.drainQueue();
        });

        this.workers.push(workerEntry);
      } catch (err) {
        console.warn(`[ParallelComputePool] Failed to spawn worker thread:`, err);
      }
    }
  }

  /**
   * Dispatches a CPU-heavy task to the worker thread pool.
   */
  public execute<T = any>(type: string, payload: any): Promise<T> {
    if (this.isDestroyed) {
      return Promise.reject(new Error('ParallelComputePool is destroyed'));
    }

    // Fallback if no worker threads are available
    if (this.workers.length === 0) {
      return this.executeInlineFallback<T>(type, payload);
    }

    return new Promise<T>((resolve, reject) => {
      const id = `job-${Date.now()}-${++this.jobCounter}`;
      const job: ComputeJob<T> = { id, type, payload, resolve, reject };
      this.jobQueue.push(job);
      this.drainQueue();
    });
  }

  private drainQueue(): void {
    if (this.jobQueue.length === 0) return;

    const availableWorker = this.workers.find(w => !w.busy);
    if (!availableWorker) return;

    const job = this.jobQueue.shift()!;
    availableWorker.busy = true;
    availableWorker.currentJobId = job.id;
    this.activeJobs.set(job.id, job);

    availableWorker.worker.postMessage({
      id: job.id,
      type: job.type,
      payload: job.payload
    });
  }

  /**
   * Inline synchronous fallback in case worker threads are restricted.
   */
  private async executeInlineFallback<T>(type: string, payload: any): Promise<T> {
    if (type === 'COMPUTE_STATE_DELTA') {
      const { prev, current } = payload;
      const diff: any = {};
      if (!prev) return current as T;
      for (const key of Object.keys(current || {})) {
        if (JSON.stringify(prev[key]) !== JSON.stringify(current[key])) {
          diff[key] = current[key];
        }
      }
      return diff as T;
    }
    return payload as T;
  }

  public getStats(): { totalWorkers: number; busyWorkers: number; queuedJobs: number } {
    const busyWorkers = this.workers.filter(w => w.busy).length;
    return {
      totalWorkers: this.workers.length,
      busyWorkers,
      queuedJobs: this.jobQueue.length
    };
  }

  public async destroy(): Promise<void> {
    this.isDestroyed = true;
    for (const w of this.workers) {
      await w.worker.terminate();
    }
    this.workers = [];
    this.activeJobs.clear();
    this.jobQueue = [];
  }
}
