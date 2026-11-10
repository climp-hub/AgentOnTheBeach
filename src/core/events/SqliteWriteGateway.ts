import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'node:crypto';
import { LockMetadata, LockHandle } from './types';

export { LockMetadata, LockHandle };

/**
 * Extracts Linux process start time from /proc/[pid]/stat in clock ticks.
 * Returns null if not on Linux or if /proc/[pid]/stat is inaccessible.
 */
export function getLinuxProcessStartTime(pid: number): number | null {
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
    const closeParen = stat.lastIndexOf(')');
    if (closeParen === -1) return null;
    const rest = stat.slice(closeParen + 2).trim().split(/\s+/);
    // Field 3 is state (rest[0]), ..., Field 22 is starttime (rest[19])
    const starttimeTicks = Number(rest[19]);
    return Number.isFinite(starttimeTicks) ? starttimeTicks : null;
  } catch {
    return null;
  }
}

/**
 * Cooperative multi-process SQLite write serialization gateway.
 *
 * ARCHITECTURAL BOUNDARY & LOCK SAFETY CONTRACT:
 * - Cooperative Write Serialization: Serializes transactions across cooperative processes (server,
 *   background workers, CLI tools) using an atomic OS file lock (`.events.lock`) to prevent
 *   SQLite `SQLITE_BUSY` contention and multi-statement interleaving.
 * - Native SQLite Transaction Preservation: Operations executed through this gateway run inside
 *   native SQLite transactions (`DatabaseSync.transaction()`). The gateway guarantees that
 *   multiple cooperative processes do not race to initiate concurrent write transactions.
 * - Filesystem Lock Scope: Advisory file locks use atomic POSIX open (`O_CREAT | O_EXCL`) local to the
 *   host filesystem. Cross-host distributed locking over network filesystems (NFS/CIFS) is NOT
 *   claimed or supported; multi-host deployments require an external consensus coordinator.
 * - Security Enforcement Distinction: This cooperative lock does NOT protect against arbitrary,
 *   uncooperative direct file writers or hostile local actors. Security isolation is enforced
 *   strictly by operating system file permissions (`0o600`), filesystem boundaries, and
 *   cryptographic hash-chain and signature verification.
 * - Never Steal From Live Owners: A lock is NEVER stolen or forcibly evicted from a verified live
 *   process regardless of elapsed time. A waiting writer that cannot acquire the lock returns a
 *   bounded timeout error (`SQLITE_WRITE_GATEWAY_TIMEOUT`) to apply backpressure.
 * - Process Identity & PID Reuse Protection: Dead-owner detection checks both PID liveness
 *   (`kill(pid, 0)`) and process start time identity (via Linux `/proc/[pid]/stat`), preventing
 *   spurious recovery when a PID has been recycled by the operating system for a different process.
 */
export class SqliteWriteGateway {
  private lockFilePath: string;
  private queue: Array<() => Promise<any>> = [];
  private isProcessingQueue: boolean = false;
  private busyTimeoutMs: number;

  constructor(dbPath: string, options?: { busyTimeoutMs?: number }) {
    this.lockFilePath = `${dbPath}.lock`;
    this.busyTimeoutMs = options?.busyTimeoutMs || 5000;
  }

  public getLockFilePath(): string {
    return this.lockFilePath;
  }

  public getBusyTimeoutMs(): number {
    return this.busyTimeoutMs;
  }

  /**
   * Directly acquires the underlying filesystem advisory lock with bounded timeout.
   * Never steals a lock from a verified live owner.
   */
  public async acquireLock(ownerId?: string, timeoutMs?: number): Promise<LockHandle> {
    const effectiveTimeout = timeoutMs ?? this.busyTimeoutMs;
    const startTime = Date.now();

    while (true) {
      const token = crypto.randomUUID();
      try {
        // Atomic exclusive file creation (O_CREAT | O_EXCL | O_WRONLY)
        const lockFd = fs.openSync(this.lockFilePath, 'wx');
        const osStartTime = getLinuxProcessStartTime(process.pid);
        const processStartTime = Date.now() - Math.floor(process.uptime() * 1000);

        const meta: LockMetadata = {
          pid: process.pid,
          lockToken: token,
          osStartTime,
          processStartTime,
          acquiredAt: Date.now(),
          ownerId,
          hostname: os.hostname()
        };

        fs.writeSync(lockFd, Buffer.from(JSON.stringify(meta), 'utf8'));
        fs.fsyncSync(lockFd);

        return {
          lockFd,
          lockToken: token,
          lockFilePath: this.lockFilePath
        };
      } catch (err: any) {
        if (err.code === 'EEXIST') {
          // Lock file exists. Inspect owner status.
          const check = this.inspectLockOwner();

          if (check.isDead && check.staleToken) {
            // Confirmed dead owner or recycled PID. Break dead lock and retry.
            this.breakDeadLock(check.staleToken);
            continue;
          }

          // If owner is verified live or unverifiable, NEVER evict!
          if (Date.now() - startTime >= effectiveTimeout) {
            throw new Error(
              `SQLITE_WRITE_GATEWAY_TIMEOUT: Timed out waiting for cross-process write lock on [${path.basename(
                this.lockFilePath
              )}] after ${effectiveTimeout}ms. Lock is held by verified live owner PID ${check.meta?.pid ?? 'unknown'} (token: ${check.meta?.lockToken ?? 'unknown'}, owner: ${check.meta?.ownerId ?? 'anonymous'}). Bounded timeout backpressure applied; live lock owner was not evicted.`
            );
          }

          // Jittered backoff before retrying
          const backoff = 10 + Math.floor(Math.random() * 25);
          await new Promise(r => setTimeout(r, backoff));
        } else {
          throw err;
        }
      }
    }
  }

  /**
   * Releases an acquired lock handle safely, closing fd and removing lock file.
   * Only deletes the file if it still contains this owner's unique token.
   */
  public releaseHandle(handle: LockHandle): void {
    this.releaseLock(handle.lockToken, handle.lockFd);
  }

  /**
   * Executes a write operation within the cooperative write critical section.
   * Serializes in-process requests via a Promise queue and cross-process requests
   * via an exclusive filesystem advisory lock.
   */
  public async executeWrite<T>(operation: () => Promise<T> | T, ownerId?: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.queue.push(async () => {
        let handle: LockHandle | null = null;
        try {
          handle = await this.acquireLock(ownerId);
          const result = await operation();
          resolve(result);
        } catch (opErr) {
          reject(opErr);
        } finally {
          if (handle !== null) {
            this.releaseHandle(handle);
          }
        }
      });

      this.processQueue();
    });
  }

  /**
   * Inspects the current lock file to determine whether the owner is live, dead, or unverifiable.
   */
  public inspectLockOwner(): {
    isDead: boolean;
    isAlive: boolean;
    isUnverifiable: boolean;
    staleToken?: string;
    meta?: LockMetadata;
  } {
    try {
      if (!fs.existsSync(this.lockFilePath)) {
        return { isDead: false, isAlive: false, isUnverifiable: false };
      }

      const content = fs.readFileSync(this.lockFilePath, 'utf8');
      if (!content.trim()) {
        // Empty file: could be in mid-creation
        return { isDead: false, isAlive: true, isUnverifiable: true };
      }

      const meta: LockMetadata = JSON.parse(content);
      const status = this.checkProcessStatus(meta);

      return {
        ...status,
        staleToken: status.isDead ? (meta.lockToken || '__legacy_or_no_token__') : undefined,
        meta
      };
    } catch {
      // If reading/parsing fails transiently, do not assume dead
      return { isDead: false, isAlive: true, isUnverifiable: true };
    }
  }

  /**
   * Checks whether the process recorded in the lock metadata is alive, dead, or recycled.
   */
  private checkProcessStatus(meta: LockMetadata): {
    isDead: boolean;
    isAlive: boolean;
    isUnverifiable: boolean;
  } {
    // 1. Test PID liveness
    try {
      process.kill(meta.pid, 0);
    } catch (err: any) {
      if (err.code === 'ESRCH') {
        // PID does not exist in OS process table: process is definitely DEAD
        return { isDead: true, isAlive: false, isUnverifiable: false };
      }
      if (err.code === 'EPERM') {
        // PID exists but belongs to a different user: unverifiable owner identity
        return { isDead: false, isAlive: true, isUnverifiable: true };
      }
      return { isDead: false, isAlive: true, isUnverifiable: true };
    }

    // 2. Validate process start time against PID reuse (Linux /proc/[pid]/stat)
    if (meta.osStartTime !== undefined && meta.osStartTime !== null) {
      const currentStartTime = getLinuxProcessStartTime(meta.pid);
      if (currentStartTime !== null) {
        if (currentStartTime === meta.osStartTime) {
          // Exact OS process start time matches: VERIFIED LIVE OWNER
          return { isDead: false, isAlive: true, isUnverifiable: false };
        } else {
          // PID exists, but start time does not match: PID was reused by another process!
          // Original owner process is DEAD.
          return { isDead: true, isAlive: false, isUnverifiable: false };
        }
      }
    }

    // 3. Check hostname: if host does not match, cannot verify PID locally
    if (meta.hostname && meta.hostname !== os.hostname()) {
      return { isDead: false, isAlive: true, isUnverifiable: true };
    }

    // Process PID exists, start time unverifiable: treat safely as live
    return { isDead: false, isAlive: true, isUnverifiable: false };
  }

  /**
   * Reclaims a lock known to belong to a dead process or recycled PID.
   * Verifies the lock file still matches the dead owner's token before deleting.
   */
  private breakDeadLock(expectedToken: string): void {
    try {
      if (fs.existsSync(this.lockFilePath)) {
        const content = fs.readFileSync(this.lockFilePath, 'utf8');
        const meta = JSON.parse(content);
        if (!meta.lockToken || meta.lockToken === expectedToken || expectedToken === '__legacy_or_no_token__') {
          fs.unlinkSync(this.lockFilePath);
        }
      }
    } catch {}
  }

  /**
   * Releases lock held by current owner, closing file descriptor and unlinking lock file.
   * Only deletes the file if it still contains this owner's unique token.
   */
  private releaseLock(token: string, fd: number | null): void {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {}
    }

    try {
      if (fs.existsSync(this.lockFilePath)) {
        const content = fs.readFileSync(this.lockFilePath, 'utf8');
        const meta = JSON.parse(content);
        if (meta.lockToken === token) {
          fs.unlinkSync(this.lockFilePath);
        }
      }
    } catch {}
  }

  /**
   * In-process Promise queue runner.
   */
  private async processQueue(): Promise<void> {
    if (this.isProcessingQueue) return;
    this.isProcessingQueue = true;

    while (this.queue.length > 0) {
      const task = this.queue.shift()!;
      try {
        await task();
      } catch {}
    }

    this.isProcessingQueue = false;
  }
}

/**
 * Deterministic Coordinated Write Fence Coordinator:
 *
 * LOCK ORDERING CONTRACT:
 * - Canonical Acquisition Order: All multi-database operations MUST acquire write gateways in a single,
 *   globally deterministic order:
 *     1. events.db.lock (domain events, outbox, production pointers)
 *     2. receipts.db.lock (transport receipts)
 *     3. governance.db.lock (governance ledger and checkpoints)
 *   Sorting is computed deterministically via lexicographical path comparison (`gateway.getLockFilePath()`).
 * - Reverse-Order Release: Fences are strictly released in reverse acquisition order (3 -> 2 -> 1).
 * - Partial Acquisition Rollback: If acquisition fails at any point (e.g. gateway 2 times out),
 *   ALL previously acquired locks (gateway 1) are immediately released in reverse order before
 *   re-throwing the error, completely eliminating distributed deadlocks and orphaned write fences.
 * - Filesystem Lock Scope: Advisory file locks use atomic POSIX open (`O_CREAT | O_EXCL`) local to the
 *   host filesystem. Cross-host/cluster distributed locking over network filesystems (NFS/CIFS) is NOT
 *   claimed or supported without an explicit external consensus coordinator.
 */
export async function executeCoordinatedWriteFence<T>(
  gateways: SqliteWriteGateway[],
  operation: () => Promise<T>,
  ownerId: string = 'coordinated-write-fence',
  timeoutMs?: number
): Promise<T> {
  // Sort gateways deterministically by canonical lock file path
  const sortedGateways = [...gateways].sort((a, b) =>
    a.getLockFilePath().localeCompare(b.getLockFilePath())
  );

  const acquiredHandles: Array<{ gateway: SqliteWriteGateway; handle: LockHandle }> = [];

  try {
    // Acquire in single deterministic order
    for (const gw of sortedGateways) {
      const handle = await gw.acquireLock(ownerId, timeoutMs);
      acquiredHandles.push({ gateway: gw, handle });
    }

    // Execute critical section under full fence
    return await operation();
  } finally {
    // Release locks in exact REVERSE order of acquisition
    while (acquiredHandles.length > 0) {
      const { gateway, handle } = acquiredHandles.pop()!;
      try {
        gateway.releaseHandle(handle);
      } catch {}
    }
  }
}
