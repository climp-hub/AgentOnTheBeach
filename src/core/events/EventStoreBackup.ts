import { DatabaseSync } from 'node:sqlite';
import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'node:crypto';
import { SqliteWriteGateway, executeCoordinatedWriteFence, getLinuxProcessStartTime } from './SqliteWriteGateway';
import { GovernanceVerifier } from './GovernanceVerifier';
import {
  UnifiedBackupManifest,
  RestoreResult,
  DatabaseBackupEntry,
  StagingLease,
  StagingCleanupOptions
} from './types';

export { StagingLease, StagingCleanupOptions };

export interface BackupOptions {
  eventsDb: DatabaseSync;
  receiptsDb: DatabaseSync;
  governanceDb: DatabaseSync;
  eventsGateway: SqliteWriteGateway;
  receiptsGateway: SqliteWriteGateway;
  governanceGateway: SqliteWriteGateway;
  eventsDbPath: string;
  receiptsDbPath: string;
  governanceDbPath: string;
  backupDir: string;
  timeoutMs?: number;
  backupId?: string;
  durabilityPolicy?: 'STRICT_DURABLE' | 'DEGRADED_ALLOWED';
  platform?: string;
}

/**
 * Result of reading and validating a lease file.
 */
export type LeaseReadResult =
  | { status: 'VALID'; lease: StagingLease }
  | { status: 'MISSING' }
  | { status: 'MALFORMED'; error: string };

/**
 * Safely reads and parses a staging lease file with strict schema validation.
 *
 * STRICT LEASE SCHEMA INVARIANTS:
 * - Positive safe-integer PID (Number.isSafeInteger(lease.pid) && lease.pid > 0).
 * - Non-empty string fields: ownerToken, hostname, backupId.
 * - Finite positive timestamps: createdAt > 0, processStartTime > 0.
 * - Valid stage enum: INITIALIZING, FENCED_SNAPSHOT, VERIFYING, FLUSHING, PUBLISHING, COMPLETE.
 * - Nullable or valid non-negative finite OS process start time.
 * - Any failure returns { status: 'MALFORMED', error }, preserving the directory as UNKNOWN.
 */
export function readLeaseSafe(dirPath: string): LeaseReadResult {
  const leasePath = path.join(dirPath, '.staging_lease.json');
  if (!fs.existsSync(leasePath)) {
    return { status: 'MISSING' };
  }
  try {
    const content = fs.readFileSync(leasePath, 'utf8');
    if (!content.trim()) {
      return { status: 'MALFORMED', error: 'Empty lease file' };
    }
    let lease: any;
    try {
      lease = JSON.parse(content);
    } catch (parseErr: any) {
      return { status: 'MALFORMED', error: `JSON parse error: ${parseErr.message}` };
    }

    if (!lease || typeof lease !== 'object' || Array.isArray(lease)) {
      return { status: 'MALFORMED', error: 'Lease payload must be a non-null object' };
    }

    // 1. Positive safe-integer PID
    if (typeof lease.pid !== 'number' || !Number.isSafeInteger(lease.pid) || lease.pid <= 0) {
      return { status: 'MALFORMED', error: `Invalid pid: must be a positive safe integer, got ${lease.pid}` };
    }

    // 2. Non-empty string fields
    if (typeof lease.ownerToken !== 'string' || lease.ownerToken.trim() === '') {
      return { status: 'MALFORMED', error: 'Invalid ownerToken: must be a non-empty string' };
    }
    if (typeof lease.hostname !== 'string' || lease.hostname.trim() === '') {
      return { status: 'MALFORMED', error: 'Invalid hostname: must be a non-empty string' };
    }
    if (typeof lease.backupId !== 'string' || lease.backupId.trim() === '') {
      return { status: 'MALFORMED', error: 'Invalid backupId: must be a non-empty string' };
    }

    // 3. Valid finite timestamps
    if (typeof lease.createdAt !== 'number' || !Number.isFinite(lease.createdAt) || lease.createdAt <= 0) {
      return { status: 'MALFORMED', error: `Invalid createdAt: must be a positive finite timestamp, got ${lease.createdAt}` };
    }
    if (typeof lease.processStartTime !== 'number' || !Number.isFinite(lease.processStartTime) || lease.processStartTime <= 0) {
      return { status: 'MALFORMED', error: `Invalid processStartTime: must be a positive finite timestamp, got ${lease.processStartTime}` };
    }

    // 4. Valid stage enum
    const VALID_STAGES = new Set(['INITIALIZING', 'FENCED_SNAPSHOT', 'VERIFYING', 'FLUSHING', 'PUBLISHING', 'COMPLETE']);
    if (typeof lease.stage !== 'string' || !VALID_STAGES.has(lease.stage)) {
      return { status: 'MALFORMED', error: `Invalid stage: must be one of ${Array.from(VALID_STAGES).join(', ')}, got "${lease.stage}"` };
    }

    // 5. Nullable or valid OS process start time
    if (lease.osStartTime !== null && lease.osStartTime !== undefined) {
      if (typeof lease.osStartTime !== 'number' || !Number.isFinite(lease.osStartTime) || lease.osStartTime < 0) {
        return { status: 'MALFORMED', error: `Invalid osStartTime: must be null, undefined, or a non-negative finite number, got ${lease.osStartTime}` };
      }
    }

    return { status: 'VALID', lease: lease as StagingLease };
  } catch (err: any) {
    return { status: 'MALFORMED', error: err.message };
  }
}

/**
 * Synchronizes an individual file to durable storage via fsync.
 */
export function syncFile(filePath: string): void {
  const fd = fs.openSync(filePath, 'r');
  try {
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Computes the SHA-256 digest of a file using bounded-memory streaming chunks (64KB buffer).
 * Avoids loading arbitrarily large database files into memory.
 */
export function computeFileSha256Streaming(filePath: string, chunkSize = 64 * 1024): string {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(filePath, 'r');
  const buffer = Buffer.alloc(chunkSize);
  try {
    let bytesRead = 0;
    while ((bytesRead = fs.readSync(fd, buffer, 0, chunkSize, null)) > 0) {
      hash.update(buffer.subarray(0, bytesRead));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

/**
 * Synchronizes a directory inode table to durable storage via fsync on POSIX.
 * Propagates genuine synchronization failures (EACCES, EPERM, EIO).
 *
 * PLATFORM DURABILITY & DEGRADED MODES:
 * - POSIX (Linux, macOS): Supports directory descriptors and fsyncSync. Full directory durability
 *   is achieved (STRICT_POSIX_FSYNC).
 * - Windows (win32): Directory descriptors cannot be opened for fsyncSync.
 *   - Under STRICT_DURABLE policy (default), directory synchronization failure throws DURABILITY_POLICY_VIOLATION.
 *   - Under DEGRADED_ALLOWED policy, directory synchronization is skipped and recorded as DEGRADED_DIRECTORY_FSYNC_UNSUPPORTED.
 */
export function syncDirectory(
  dirPath: string,
  policy: 'STRICT_DURABLE' | 'DEGRADED_ALLOWED' = 'STRICT_DURABLE',
  platform: string = process.platform
): void {
  if (platform === 'win32') {
    if (policy === 'STRICT_DURABLE') {
      throw new Error(
        `DURABILITY_POLICY_VIOLATION: Directory synchronization is unsupported on platform [win32] for [${dirPath}]. Policy STRICT_DURABLE rejects degraded durability.`
      );
    }
    return;
  }

  let fd: number | null = null;
  try {
    fd = fs.openSync(dirPath, 'r');
    fs.fsyncSync(fd);
  } catch (err: any) {
    // Genuine POSIX synchronization failure: do NOT suppress EACCES or EPERM!
    throw new Error(
      `DIRECTORY_SYNC_FAILED: Failed to synchronize directory [${dirPath}]: ${err.code || err.message}`
    );
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {}
    }
  }
}

/**
 * Determines whether the owner process recorded in a staging lease is verified dead,
 * accounting for host boundaries, PID liveness, and Linux PID recycling.
 */
export function isStagingOwnerDead(lease: StagingLease): boolean {
  if (lease.hostname && lease.hostname !== os.hostname()) {
    // Cross-host lease cannot be safely verified by local process table; treat as alive
    return false;
  }

  // 1. Check PID liveness
  try {
    process.kill(lease.pid, 0);
  } catch (err: any) {
    if (err.code === 'ESRCH') {
      // PID not found in OS process table: definitely DEAD
      return true;
    }
    // EPERM or other: process exists, belongs to another user -> unverifiable, assume alive
    return false;
  }

  // 2. Validate process start time against PID reuse (Linux /proc/[pid]/stat)
  if (lease.osStartTime !== undefined && lease.osStartTime !== null) {
    const currentStartTime = getLinuxProcessStartTime(lease.pid);
    if (currentStartTime !== null) {
      if (currentStartTime === lease.osStartTime) {
        // PID is alive and exact start time matches: VERIFIED LIVE OWNER
        return false;
      } else {
        // PID exists, but start time differs: PID was recycled by the OS! Original owner is DEAD.
        return true;
      }
    }
  }

  // PID is alive
  return false;
}

/**
 * Three-Database Consistent Online Backup & Verification Coordinator.
 *
 * ARCHITECTURAL COORDINATION, DURABILITY SEQUENCE & STAGING PROTECTION CONTRACT:
 * - 10-Step Deterministic Durability Sequence:
 *   1. Create Staging Directory on Publication Filesystem with Active Lease (.staging_lease.json)
 *   2. Acquire Ordered Three-Database Write Fence (canonical path order: events -> governance -> receipts)
 *   3. Create Three SQLite Snapshots via VACUUM INTO
 *   4. Verify Database Integrity (PRAGMA quick_check) and Cross-Database Consistency (GovernanceVerifier, pointers)
 *   5. Flush All Three Snapshot Files to Durable Storage (fsyncSync) Under Write Fence
 *   6. Release Write Fences (reverse-order LIFO unwind in finally)
 *   7. Write and Flush Manifest (manifest.json via fsyncSync)
 *   8. Synchronize Staging Directory (fsyncSync on directory fd)
 *   9. Atomically Rename Staging Directory to Published Backup Name (fs.renameSync on same filesystem)
 *   10. Synchronize Parent Directory (fsyncSync on parent directory fd)
 *
 * - Active Staging & Initialization Lease Protection:
 *   Both .staging_* and .init_* directories are governed by strict verifiable lease ownership.
 *   `cleanIncompleteStagingBackups()` NEVER deletes a directory owned by a verified live process regardless of age.
 *   Missing, malformed, or foreign-host leases are treated as UNKNOWN and FAIL CLOSED (preserved).
 *   Only confirmed dead owners (ESRCH or verified PID reuse starttime mismatch) can be reclaimed.
 *
 * - Atomic Lease Updates:
 *   Lease writes create a temporary file via exclusive creation ('wx'), flush via fsyncSync,
 *   atomically rename over .staging_lease.json, and synchronize the containing directory.
 *   Readers observe either the previous complete lease or next complete lease; never truncated or partial data.
 *
 * - Immutable Published Backups:
 *   Published backups (backup_<id>) are strictly immutable. Destination collisions reject immediately
 *   with BACKUP_DESTINATION_COLLISION without deleting or modifying the existing backup.
 *
 * - Explicit Directory Synchronization:
 *   POSIX directory synchronization failures (EACCES, EPERM, EIO) propagate explicitly as DIRECTORY_SYNC_FAILED.
 */
export class EventStoreBackup {
  public static readLeaseSafe = readLeaseSafe;
  public static computeFileSha256Streaming = computeFileSha256Streaming;

  /**
   * Writes or updates the staging lease file atomically:
   * 1. Creates unique temporary file with exclusive creation ('wx' / O_CREAT | O_EXCL)
   * 2. Flushes temporary file with fsyncSync
   * 3. Atomically renames temporary file over target lease file (.staging_lease.json)
   * 4. Synchronizes the containing directory
   */
  public static writeLease(
    stagingDir: string,
    lease: StagingLease,
    platform: string = process.platform,
    policy: 'STRICT_DURABLE' | 'DEGRADED_ALLOWED' = 'STRICT_DURABLE'
  ): void {
    const tmpLeaseName = `.staging_lease.json.tmp-${crypto.randomUUID()}`;
    const tmpLeasePath = path.join(stagingDir, tmpLeaseName);
    const targetLeasePath = path.join(stagingDir, '.staging_lease.json');

    const fd = fs.openSync(tmpLeasePath, 'wx');
    try {
      fs.writeSync(fd, JSON.stringify(lease, null, 2));
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }

    fs.renameSync(tmpLeasePath, targetLeasePath);
    syncDirectory(stagingDir, policy, platform);
  }

  /**
   * Reads and parses the staging lease file, or returns null if absent/malformed.
   */
  public static readLease(stagingDir: string): StagingLease | null {
    const result = readLeaseSafe(stagingDir);
    return result.status === 'VALID' ? result.lease : null;
  }

  /**
   * Updates the execution stage recorded in the staging lease using atomic rename.
   *
   * LEASE-STAGE UPDATE ENFORCEMENT:
   * - Requires a valid, non-malformed lease.
   * - Verifies that the lease ownerToken strictly matches expectedToken.
   * - Throws LEASE_STAGE_UPDATE_FAILED if the lease is missing, malformed, or belongs to another owner.
   * - Aborts backup publication when lease ownership cannot be maintained.
   */
  public static updateLeaseStage(
    stagingDir: string,
    stage: StagingLease['stage'],
    expectedToken: string,
    platform: string = process.platform,
    policy: 'STRICT_DURABLE' | 'DEGRADED_ALLOWED' = 'STRICT_DURABLE'
  ): void {
    if (!stagingDir || !expectedToken) {
      throw new Error('LEASE_STAGE_UPDATE_FAILED: Staging directory and expectedToken are required.');
    }

    const result = readLeaseSafe(stagingDir);
    if (result.status === 'MISSING') {
      throw new Error(`LEASE_STAGE_UPDATE_FAILED: Staging lease missing in [${stagingDir}].`);
    }
    if (result.status === 'MALFORMED') {
      throw new Error(`LEASE_STAGE_UPDATE_FAILED: Staging lease malformed in [${stagingDir}]: ${result.error}`);
    }

    const lease = result.lease;
    if (lease.ownerToken !== expectedToken) {
      throw new Error(
        `LEASE_STAGE_UPDATE_FAILED: Owner token mismatch for staging lease in [${stagingDir}]. Expected [${expectedToken}], found [${lease.ownerToken}].`
      );
    }

    lease.stage = stage;
    EventStoreBackup.writeLease(stagingDir, lease, platform, policy);
  }

  /**
   * Safely cleans a single staging directory, requiring a valid matching owner token.
   * If token is missing, or does not match the valid lease, fails closed and refuses deletion.
   */
  public static cleanStagingDirectory(stagingDir: string, expectedToken: string): boolean {
    if (!stagingDir || !expectedToken) return false;
    if (!fs.existsSync(stagingDir)) return false;

    const result = readLeaseSafe(stagingDir);
    if (result.status !== 'VALID') {
      return false; // Missing or malformed lease: cannot verify owner token, fail closed
    }

    if (result.lease.ownerToken !== expectedToken) {
      return false; // Token mismatch: cannot delete foreign staging directory
    }

    try {
      fs.rmSync(stagingDir, { recursive: true, force: true });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Cleans up abandoned `.staging_*` and `.init_*` backup directories left by dead or crashed processes.
   *
   * IMMUTABILITY & PRESERVATION RULES:
   * - NEVER deletes a staging or init directory owned by a verified live process regardless of age.
   * - Treats missing, malformed, or unreadable leases as UNKNOWN: NEVER interprets them as dead owner.
   * - Preserves directories with missing, malformed, foreign-host, or unverifiable ownership information.
   * - Requires verifiable owner-death evidence (ESRCH or verified PID reuse starttime mismatch) before reclaiming.
   * - Age alone NEVER authorizes deletion.
   */
  public static cleanIncompleteStagingBackups(
    backupDir: string,
    options?: StagingCleanupOptions
  ): number {
    if (!fs.existsSync(backupDir)) return 0;
    let cleaned = 0;
    const entries = fs.readdirSync(backupDir, { withFileTypes: true });

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;

      if (entry.name.startsWith('.staging_') || entry.name.startsWith('.init_')) {
        const targetDir = path.join(backupDir, entry.name);
        const leaseResult = readLeaseSafe(targetDir);

        // Missing, malformed, or unreadable leases are UNKNOWN: FAIL CLOSED, PRESERVE DIRECTORY!
        if (leaseResult.status !== 'VALID') {
          continue;
        }

        const lease = leaseResult.lease;

        // If targeted cleanup with expectedToken is specified, skip if token mismatches
        if (options?.expectedToken && lease.ownerToken !== options.expectedToken) {
          continue;
        }

        // Require verifiable owner-death evidence
        const dead = isStagingOwnerDead(lease);
        if (dead) {
          try {
            fs.rmSync(targetDir, { recursive: true, force: true });
            cleaned++;
          } catch {}
        }
        // If owner is alive or unverifiable (foreign host, EPERM), DO NOT DELETE!
      }
    }
    return cleaned;
  }

  /**
   * Atomically writes the top-level manifest.json projection:
   * 1. Creates a unique temporary file with exclusive creation ('wx')
   * 2. Flushes temporary file with fsyncSync
   * 3. Atomically renames temporary file over target manifest.json
   * 4. Synchronizes parent backup directory
   */
  public static writeTopLevelManifestAtomic(
    backupDir: string,
    manifest: UnifiedBackupManifest,
    platform: string = process.platform,
    policy: 'STRICT_DURABLE' | 'DEGRADED_ALLOWED' = 'STRICT_DURABLE'
  ): void {
    const tmpName = `.manifest.json.tmp-${crypto.randomUUID()}`;
    const tmpPath = path.join(backupDir, tmpName);
    const targetPath = path.join(backupDir, 'manifest.json');

    const fd = fs.openSync(tmpPath, 'wx');
    try {
      fs.writeSync(fd, JSON.stringify(manifest, null, 2));
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }

    fs.renameSync(tmpPath, targetPath);
    syncDirectory(backupDir, policy, platform);
  }

  /**
   * Verifies the full cryptographic and relational integrity of a backup candidate:
   * 1. Validates backup identity: manifest.backup_id is valid, and matches directory name if prefixed with backup_
   * 2. Validates candidate ordering metadata (parseable positive backup_timestamp, valid max_global_sequence)
   * 3. Resolves each database file EXCLUSIVELY inside innerDir (NEVER falls back to external destination_path)
   * 4. Rejects symbolic links and non-regular database files
   * 5. Validates presence and SHA-256 digests of all three database files via bounded-memory streaming hashing
   * 6. Runs SQLite structural integrity checks (PRAGMA quick_check) on all three databases
   * 7. Verifies governance ledger hash chaining and Ed25519 signatures via GovernanceVerifier
   * 8. Reconciles production pointers against referenced governance executive grants and artifact digests
   *
   * Returns { valid: true } if all checks pass, or { valid: false, error } on any failure.
   */
  public static verifyBackupIntegrityAndConsistency(
    innerDir: string,
    manifest: UnifiedBackupManifest
  ): { valid: boolean; error?: string } {
    try {
      if (!manifest) {
        return { valid: false, error: 'Manifest is null or undefined' };
      }

      // 1. Identity & backup_id validation
      if (!manifest.backup_id || typeof manifest.backup_id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(manifest.backup_id)) {
        return { valid: false, error: `Malformed or invalid backup_id in manifest: "${manifest.backup_id}"` };
      }

      const dirBaseName = path.basename(innerDir);
      if (dirBaseName.startsWith('backup_') && dirBaseName !== `backup_${manifest.backup_id}`) {
        return {
          valid: false,
          error: `Candidate directory name "${dirBaseName}" does not match manifest.backup_id "${manifest.backup_id}"`
        };
      }

      // 2. Ordering metadata validation
      if (typeof manifest.backup_timestamp !== 'string') {
        return { valid: false, error: 'Missing or invalid backup_timestamp in manifest' };
      }
      const parsedTime = Date.parse(manifest.backup_timestamp);
      if (isNaN(parsedTime) || !Number.isFinite(parsedTime) || parsedTime <= 0) {
        return { valid: false, error: `Unparseable or non-positive backup_timestamp: "${manifest.backup_timestamp}"` };
      }

      const maxSeq = manifest.databases?.events?.max_global_sequence;
      if (typeof maxSeq !== 'number' || !Number.isSafeInteger(maxSeq) || maxSeq < 0) {
        return { valid: false, error: `Invalid or missing max_global_sequence in events metadata: ${maxSeq}` };
      }

      const dbKeys = ['events', 'receipts', 'governance'] as const;
      const filePaths: Record<(typeof dbKeys)[number], string> = {} as any;

      // 3. Database file presence, symlink/non-regular rejection, and streaming SHA-256 verification
      for (const key of dbKeys) {
        const entry: DatabaseBackupEntry = manifest.databases?.[key];
        if (!entry) {
          return { valid: false, error: `Manifest missing database entry for [${key}]` };
        }

        // Exclusively resolve inside innerDir; NEVER fall back to entry.destination_path!
        const fileName = entry.file_name || `${key}.db`;
        const localDbPath = path.join(innerDir, fileName);

        if (!fs.existsSync(localDbPath)) {
          return { valid: false, error: `Missing local backup database file for [${key}] at [${localDbPath}]` };
        }

        // Reject symlinks and non-regular files
        let lstat: fs.Stats;
        try {
          lstat = fs.lstatSync(localDbPath);
        } catch (err: any) {
          return { valid: false, error: `Cannot stat backup database file [${key}] at [${localDbPath}]: ${err.message}` };
        }

        if (lstat.isSymbolicLink()) {
          return {
            valid: false,
            error: `Database file [${key}] at [${localDbPath}] is a symbolic link; symlinks are strictly rejected`
          };
        }

        if (!lstat.isFile()) {
          return { valid: false, error: `Database file [${key}] at [${localDbPath}] is not a regular file` };
        }

        // Bounded-memory streaming SHA-256 verification
        const computedHash = computeFileSha256Streaming(localDbPath);
        if (computedHash !== entry.checksum_sha256) {
          return {
            valid: false,
            error: `Checksum mismatch for [${key}.db]. Expected ${entry.checksum_sha256}, got ${computedHash}`
          };
        }
        filePaths[key] = localDbPath;
      }

      // 4. SQLite page & b-tree structural integrity checks (PRAGMA quick_check)
      for (const key of dbKeys) {
        const dbPath = filePaths[key];
        let checkDb: DatabaseSync | null = null;
        try {
          checkDb = new DatabaseSync(dbPath, { readOnly: true });
          const row: any = checkDb.prepare('PRAGMA quick_check;').get();
          if (!row || row.quick_check !== 'ok') {
            return {
              valid: false,
              error: `SQLite quick_check failed on ${path.basename(dbPath)}: ${row?.quick_check || 'unknown'}`
            };
          }
        } catch (dbErr: any) {
          return {
            valid: false,
            error: `Failed to open or execute quick_check on ${path.basename(dbPath)}: ${dbErr.message}`
          };
        } finally {
          if (checkDb) {
            try {
              checkDb.close();
            } catch {}
          }
        }
      }

      // 5. Governance ledger chain and signature verification
      const govVerification = GovernanceVerifier.verifyDatabaseFile(filePaths.governance);
      if (!govVerification.valid) {
        return {
          valid: false,
          error: `Governance chain verification failed: ${govVerification.error}`
        };
      }

      // 6. Production pointers and governance grant reconciliation
      let eventsDb: DatabaseSync | null = null;
      let govDb: DatabaseSync | null = null;
      try {
        eventsDb = new DatabaseSync(filePaths.events, { readOnly: true });
        govDb = new DatabaseSync(filePaths.governance, { readOnly: true });

        const pointerRows: any[] = eventsDb
          .prepare(
            'SELECT pointer_name, active_version, artifact_digest, governance_grant_seq FROM production_pointers'
          )
          .all();

        for (const ptr of pointerRows) {
          if (ptr.governance_grant_seq) {
            const grantRow: any = govDb
              .prepare(
                'SELECT sequence, record_type, target_id, payload_json FROM governance_records WHERE sequence = ?'
              )
              .get(ptr.governance_grant_seq);

            if (!grantRow) {
              return {
                valid: false,
                error: `Production pointer "${ptr.pointer_name}" references non-existent governance grant #${ptr.governance_grant_seq}`
              };
            }

            if (grantRow.record_type !== 'EXECUTIVE_GRANT') {
              return {
                valid: false,
                error: `Governance record #${ptr.governance_grant_seq} referenced by pointer "${ptr.pointer_name}" is not an EXECUTIVE_GRANT`
              };
            }

            let payload: any;
            try {
              payload = JSON.parse(grantRow.payload_json);
            } catch (jsonErr: any) {
              return {
                valid: false,
                error: `Malformed payload JSON in governance grant #${ptr.governance_grant_seq}: ${jsonErr.message}`
              };
            }

            if (payload.artifact_digest !== ptr.artifact_digest) {
              return {
                valid: false,
                error: `Artifact digest mismatch for pointer "${ptr.pointer_name}". Pointer has ${ptr.artifact_digest}, grant has ${payload.artifact_digest}`
              };
            }
          }
        }
      } catch (reconErr: any) {
        return {
          valid: false,
          error: `Production pointer reconciliation error: ${reconErr.message}`
        };
      } finally {
        if (eventsDb) {
          try {
            eventsDb.close();
          } catch {}
        }
        if (govDb) {
          try {
            govDb.close();
          } catch {}
        }
      }

      return { valid: true };
    } catch (err: any) {
      return { valid: false, error: err.message };
    }
  }

  /**
   * Rebuilds the top-level manifest (manifest.json) in backupDir from the latest valid published backup.
   *
   * ARCHITECTURAL ROLE & RECOVERABLE PROJECTION:
   * The per-backup manifest (`backup_<backupId>/manifest.json`) is the AUTHORITATIVE source of truth for each backup.
   * The top-level manifest (`manifest.json`) is a convenient recoverable pointer projection that points to
   * the latest published backup. If the top-level manifest is lost or corrupted, `rebuildTopLevelManifest`
   * discovers all valid published backups, validates their integrity and inner manifests, and regenerates
   * the top-level manifest atomically.
   */
  public static rebuildTopLevelManifest(
    backupDir: string,
    platform: string = process.platform,
    policy: 'STRICT_DURABLE' | 'DEGRADED_ALLOWED' = 'STRICT_DURABLE'
  ): UnifiedBackupManifest | null {
    if (!fs.existsSync(backupDir)) return null;

    const entries = fs.readdirSync(backupDir, { withFileTypes: true });
    const verifiedBackups: { dirName: string; verifiedDir: string; manifest: UnifiedBackupManifest }[] = [];

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (!entry.name.startsWith('backup_')) continue;

      const innerDir = path.join(backupDir, entry.name);
      const innerManifestPath = path.join(innerDir, 'manifest.json');
      if (!fs.existsSync(innerManifestPath)) continue;

      try {
        const content = fs.readFileSync(innerManifestPath, 'utf8');
        const manifest = JSON.parse(content) as UnifiedBackupManifest;

        if (
          !manifest ||
          manifest.schema_version !== '1.0.0' ||
          !manifest.backup_id ||
          typeof manifest.backup_id !== 'string' ||
          !manifest.backup_timestamp ||
          !manifest.databases ||
          !manifest.databases.events ||
          !manifest.databases.receipts ||
          !manifest.databases.governance
        ) {
          continue;
        }

        // 1. Backup identity enforcement: reject malformed IDs
        if (!/^[a-zA-Z0-9_-]+$/.test(manifest.backup_id)) {
          continue;
        }

        // 2. Exact directory/manifest identity match: entry.name === 'backup_' + manifest.backup_id
        if (entry.name !== `backup_${manifest.backup_id}`) {
          continue;
        }

        // 3. Validate candidate ordering metadata before sorting
        if (typeof manifest.backup_timestamp !== 'string') continue;
        const parsedTime = Date.parse(manifest.backup_timestamp);
        if (isNaN(parsedTime) || !Number.isFinite(parsedTime) || parsedTime <= 0) continue;

        const maxSeq = manifest.databases.events.max_global_sequence;
        if (typeof maxSeq !== 'number' || !Number.isSafeInteger(maxSeq) || maxSeq < 0) continue;

        // 4. Fully verify candidate: local database files, no symlinks, streaming SHA-256 digests, SQLite quick_check, governance chain/signatures, pointer reconciliation
        const verification = EventStoreBackup.verifyBackupIntegrityAndConsistency(innerDir, manifest);
        if (!verification.valid) {
          continue; // Skip corrupted, tampered, or inconsistent backup candidate
        }

        verifiedBackups.push({ dirName: entry.name, verifiedDir: innerDir, manifest });
      } catch {
        // Corrupted or unreadable inner manifest: ignore
      }
    }

    if (verifiedBackups.length === 0) {
      // If no valid backup exists, return an explicit no-valid-backup result (null)
      // and do NOT publish or overwrite a misleading manifest!
      return null;
    }

    // Sort descending by timestamp, tie-breaking by max global sequence.
    // Both fields have been validated as finite safe non-NaN numbers above,
    // ensuring timestamp comparisons cannot produce NaN-based ordering ambiguity.
    verifiedBackups.sort((a, b) => {
      const timeA = Date.parse(a.manifest.backup_timestamp);
      const timeB = Date.parse(b.manifest.backup_timestamp);
      if (timeB !== timeA) return timeB - timeA;
      const seqA = a.manifest.databases.events.max_global_sequence;
      const seqB = b.manifest.databases.events.max_global_sequence;
      return seqB - seqA;
    });

    const selectedBackup = verifiedBackups[0];
    const latest = selectedBackup.manifest;
    const selectedDir = selectedBackup.verifiedDir; // The exact directory that was verified!

    // Ensure destination_path in top-level manifest points to the published backup directory files
    const manifestToPublish: UnifiedBackupManifest = JSON.parse(JSON.stringify(latest));
    for (const key of ['events', 'receipts', 'governance'] as const) {
      const entry = manifestToPublish.databases[key];
      const fileName = entry.file_name || `${key}.db`;
      entry.destination_path = path.join(selectedDir, fileName);
    }

    EventStoreBackup.writeTopLevelManifestAtomic(backupDir, manifestToPublish, platform, policy);
    return manifestToPublish;
  }

  /**
   * Executes a crash-safe coordinated three-database online hot backup under an ordered write fence,
   * strictly adhering to the 10-step durability and verification sequence.
   */
  public static async createCoordinatedBackup(options: BackupOptions): Promise<UnifiedBackupManifest> {
    const durabilityPolicy = options.durabilityPolicy || 'STRICT_DURABLE';
    const targetPlatform = options.platform || process.platform;

    if (targetPlatform === 'win32' && durabilityPolicy === 'STRICT_DURABLE') {
      throw new Error(
        `DURABILITY_POLICY_VIOLATION: Directory synchronization is unsupported on Windows (win32). STRICT_DURABLE policy requires supported directory synchronization. Set durabilityPolicy="DEGRADED_ALLOWED" to enable degraded durability mode.`
      );
    }

    const durabilityStatus: 'STRICT_POSIX_FSYNC' | 'DEGRADED_DIRECTORY_FSYNC_UNSUPPORTED' =
      targetPlatform === 'win32'
        ? 'DEGRADED_DIRECTORY_FSYNC_UNSUPPORTED'
        : 'STRICT_POSIX_FSYNC';

    if (!fs.existsSync(options.backupDir)) {
      fs.mkdirSync(options.backupDir, { recursive: true, mode: 0o700 });
    }

    // Clean prior abandoned staging directories from dead processes
    EventStoreBackup.cleanIncompleteStagingBackups(options.backupDir);

    const timestamp = new Date().toISOString();
    const backupId = options.backupId || `backup-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const fileTimestamp = timestamp.replace(/[:.]/g, '-');
    const ownerToken = crypto.randomUUID();

    // =========================================================================
    // 1. Create Staging Directory on Publication Filesystem with Active Lease
    // =========================================================================
    // Atomic staging directory initialization: write lease before exposing .staging_ path
    const initDir = path.join(options.backupDir, `.init_${backupId}_${Date.now()}`);
    const stagingDir = path.join(options.backupDir, `.staging_${backupId}_${Date.now()}`);
    fs.mkdirSync(initDir, { recursive: true, mode: 0o700 });

    const lease: StagingLease = {
      backupId,
      ownerToken,
      pid: process.pid,
      osStartTime: getLinuxProcessStartTime(process.pid),
      processStartTime: Date.now() - Math.floor(process.uptime() * 1000),
      hostname: os.hostname(),
      createdAt: Date.now(),
      stage: 'INITIALIZING'
    };
    EventStoreBackup.writeLease(initDir, lease, targetPlatform, durabilityPolicy);
    fs.renameSync(initDir, stagingDir);
    syncDirectory(options.backupDir, durabilityPolicy, targetPlatform);

    const eventsBackupFile = `events_backup_${fileTimestamp}.db`;
    const receiptsBackupFile = `receipts_backup_${fileTimestamp}.db`;
    const govBackupFile = `governance_backup_${fileTimestamp}.db`;

    const eventsStagingPath = path.join(stagingDir, eventsBackupFile);
    const receiptsStagingPath = path.join(stagingDir, receiptsBackupFile);
    const govStagingPath = path.join(stagingDir, govBackupFile);

    try {
      // =========================================================================
      // 2. Acquire Ordered Three-Database Write Fence in Deterministic Order
      // =========================================================================
      // Acquisition order is deterministically sorted: events -> governance -> receipts (canonical lock paths)
      // Reverse-order release and partial-acquisition rollback are guaranteed by executeCoordinatedWriteFence.
      const gateways = [options.eventsGateway, options.receiptsGateway, options.governanceGateway];

      const manifestData = await executeCoordinatedWriteFence(
        gateways,
        async () => {
          EventStoreBackup.updateLeaseStage(stagingDir, 'FENCED_SNAPSHOT', ownerToken, targetPlatform, durabilityPolicy);

          // =========================================================================
          // 3. Three Consistent Database Snapshots via SQLite VACUUM INTO
          // =========================================================================
          options.eventsDb.exec(`VACUUM INTO '${eventsStagingPath}';`);
          options.receiptsDb.exec(`VACUUM INTO '${receiptsStagingPath}';`);
          options.governanceDb.exec(`VACUUM INTO '${govStagingPath}';`);

          // Capture Checkpoint Metadata Under The Write Fence
          const maxSeqRow: any = options.eventsDb
            .prepare('SELECT MAX(aggregate_sequence) as max_seq, COUNT(*) as cnt FROM domain_events')
            .get();
          const maxGlobalSeq = Number(maxSeqRow?.max_seq ?? 0);
          const eventCount = Number(maxSeqRow?.cnt ?? 0);

          const aggRows: any[] = options.eventsDb
            .prepare(
              'SELECT aggregate_type, aggregate_id, MAX(aggregate_sequence) as seq FROM domain_events GROUP BY aggregate_type, aggregate_id'
            )
            .all();
          const aggregateCheckpoints: Record<string, number> = {};
          for (const row of aggRows) {
            aggregateCheckpoints[`${row.aggregate_type}:${row.aggregate_id}`] = Number(row.seq);
          }

          const inboxWatermarkRow: any = options.eventsDb
            .prepare('SELECT MAX(processed_at) as max_processed, COUNT(*) as cnt FROM consumer_inbox')
            .get();
          const consumerWatermark = {
            max_processed_at: Number(inboxWatermarkRow?.max_processed ?? 0),
            record_count: Number(inboxWatermarkRow?.cnt ?? 0)
          };

          const pointerRows: any[] = options.eventsDb
            .prepare(
              'SELECT pointer_name, active_version, artifact_digest, governance_grant_seq FROM production_pointers'
            )
            .all();
          const productionPointers: Record<string, any> = {};
          for (const row of pointerRows) {
            productionPointers[row.pointer_name] = {
              active_version: row.active_version,
              artifact_digest: row.artifact_digest,
              governance_grant_seq: row.governance_grant_seq ? Number(row.governance_grant_seq) : undefined
            };
          }

          // Receipts checkpoints
          const receiptCountRow: any = options.receiptsDb
            .prepare('SELECT COUNT(*) as cnt, MAX(sequence) as max_seq FROM transport_receipts')
            .get();
          const receiptCount = Number(receiptCountRow?.cnt ?? 0);
          const maxReceiptSeq = Number(receiptCountRow?.max_seq ?? 0);

          // Governance checkpoints
          const govSeqRow: any = options.governanceDb
            .prepare('SELECT MAX(sequence) as max_seq FROM governance_records')
            .get();
          const maxGovSeq = Number(govSeqRow?.max_seq ?? 0);

          const headRecordRow: any = options.governanceDb
            .prepare('SELECT hash FROM governance_records WHERE sequence = ?')
            .get(maxGovSeq);
          const headHash =
            headRecordRow?.hash ?? '0000000000000000000000000000000000000000000000000000000000000000';

          const latestCpRow: any = options.governanceDb
            .prepare(
              'SELECT checkpoint_sequence, merkle_root FROM governance_checkpoints ORDER BY to_sequence DESC LIMIT 1'
            )
            .get();

          EventStoreBackup.updateLeaseStage(stagingDir, 'VERIFYING', ownerToken, targetPlatform, durabilityPolicy);

          // =========================================================================
          // 4. Verify Database Integrity and Cross-Database Consistency
          // =========================================================================
          // 4a. SQLite page & b-tree structural integrity verification via PRAGMA quick_check
          for (const snapshotPath of [eventsStagingPath, receiptsStagingPath, govStagingPath]) {
            const checkDb = new DatabaseSync(snapshotPath, { readOnly: true });
            try {
              const row: any = checkDb.prepare('PRAGMA quick_check;').get();
              if (!row || row.quick_check !== 'ok') {
                throw new Error(
                  `BACKUP_INTEGRITY_VERIFICATION_FAILED: SQLite quick_check failed on ${path.basename(snapshotPath)}: ${row?.quick_check || 'unknown'}`
                );
              }
            } finally {
              checkDb.close();
            }
          }

          // 4b. Cryptographic hash chain & signature verification
          const govVerification = GovernanceVerifier.verifyDatabaseFile(govStagingPath);
          if (!govVerification.valid) {
            throw new Error(
              `BACKUP_INTEGRITY_VERIFICATION_FAILED: Governance chain verification failed: ${govVerification.error}`
            );
          }

          // 4c. Reconcile production pointers against staged governance database
          const stagedEventsDb = new DatabaseSync(eventsStagingPath);
          const stagedGovDb = new DatabaseSync(govStagingPath);
          try {
            const ptrs: any[] = stagedEventsDb
              .prepare(
                'SELECT pointer_name, active_version, artifact_digest, governance_grant_seq FROM production_pointers'
              )
              .all();
            for (const ptr of ptrs) {
              if (ptr.governance_grant_seq) {
                const grant: any = stagedGovDb
                  .prepare(
                    'SELECT sequence, record_type, payload_json FROM governance_records WHERE sequence = ?'
                  )
                  .get(ptr.governance_grant_seq);
                if (!grant || grant.record_type !== 'EXECUTIVE_GRANT') {
                  throw new Error(
                    `BACKUP_RECONCILIATION_FAILED: Production pointer "${ptr.pointer_name}" references invalid governance grant #${ptr.governance_grant_seq}.`
                  );
                }
                const payload = JSON.parse(grant.payload_json);
                if (payload.artifact_digest !== ptr.artifact_digest) {
                  throw new Error(
                    `BACKUP_RECONCILIATION_FAILED: Artifact digest mismatch for pointer "${ptr.pointer_name}".`
                  );
                }
              }
            }
          } finally {
            stagedEventsDb.close();
            stagedGovDb.close();
          }

          EventStoreBackup.updateLeaseStage(stagingDir, 'FLUSHING', ownerToken, targetPlatform, durabilityPolicy);

          // =========================================================================
          // 5. Flush All Three Snapshot Files to Durable Storage Under Write Fence
          // =========================================================================
          syncFile(eventsStagingPath);
          syncFile(receiptsStagingPath);
          syncFile(govStagingPath);

          // Compute cryptographic digests from durable snapshot files using bounded streaming hashing
          const eventsChecksum = computeFileSha256Streaming(eventsStagingPath);
          const eventsSize = fs.statSync(eventsStagingPath).size;
          const receiptsChecksum = computeFileSha256Streaming(receiptsStagingPath);
          const receiptsSize = fs.statSync(receiptsStagingPath).size;
          const govChecksum = computeFileSha256Streaming(govStagingPath);
          const govSize = fs.statSync(govStagingPath).size;

          const manifest: UnifiedBackupManifest = {
            schema_version: '1.0.0',
            backup_id: backupId,
            backup_timestamp: timestamp,
            coordination_mode: 'COORDINATED_WRITE_FENCE',
            durability_status: durabilityStatus,
            databases: {
              events: {
                destination_path: eventsStagingPath,
                file_name: eventsBackupFile,
                checksum_sha256: eventsChecksum,
                file_size_bytes: eventsSize,
                max_global_sequence: maxGlobalSeq,
                event_count: eventCount,
                aggregate_checkpoints: aggregateCheckpoints,
                consumer_inbox_watermark: consumerWatermark,
                production_pointers: productionPointers
              },
              receipts: {
                destination_path: receiptsStagingPath,
                file_name: receiptsBackupFile,
                checksum_sha256: receiptsChecksum,
                file_size_bytes: receiptsSize,
                receipt_count: receiptCount,
                max_sequence: maxReceiptSeq
              },
              governance: {
                destination_path: govStagingPath,
                file_name: govBackupFile,
                checksum_sha256: govChecksum,
                file_size_bytes: govSize,
                max_sequence: maxGovSeq,
                head_hash: headHash,
                latest_checkpoint_id:
                  latestCpRow?.checkpoint_sequence !== undefined
                    ? String(latestCpRow.checkpoint_sequence)
                    : undefined,
                latest_checkpoint_root: latestCpRow?.merkle_root
              }
            }
          };

          return manifest;
        },
        'backup-coordinator',
        options.timeoutMs
      );

      // =========================================================================
      // 6. Release Write Fences
      // =========================================================================
      // (Write fences released automatically upon exit of executeCoordinatedWriteFence)

      EventStoreBackup.updateLeaseStage(stagingDir, 'PUBLISHING', ownerToken, targetPlatform, durabilityPolicy);

      const publishedDir = path.join(options.backupDir, `backup_${backupId}`);
      if (fs.existsSync(publishedDir)) {
        throw new Error(
          `BACKUP_DESTINATION_COLLISION: Published backup directory already exists at [${publishedDir}]. Published backups are immutable and collisions are rejected without deletion.`
        );
      }

      // Update destination paths in manifest to published directory
      manifestData.databases.events.destination_path = path.join(publishedDir, eventsBackupFile);
      manifestData.databases.receipts.destination_path = path.join(publishedDir, receiptsBackupFile);
      manifestData.databases.governance.destination_path = path.join(publishedDir, govBackupFile);

      // =========================================================================
      // 7. Write and Flush the Manifest
      // =========================================================================
      const stagingManifestPath = path.join(stagingDir, 'manifest.json');
      const manifestFd = fs.openSync(stagingManifestPath, 'w');
      fs.writeSync(manifestFd, JSON.stringify(manifestData, null, 2));
      fs.fsyncSync(manifestFd);
      fs.closeSync(manifestFd);

      EventStoreBackup.updateLeaseStage(stagingDir, 'COMPLETE', ownerToken, targetPlatform, durabilityPolicy);

      // =========================================================================
      // 8. Synchronize the Staging Directory
      // =========================================================================
      syncDirectory(stagingDir, durabilityPolicy, targetPlatform);

      // =========================================================================
      // 9. Atomically Rename Staging to the Published Backup Name
      // =========================================================================
      fs.renameSync(stagingDir, publishedDir);

      // =========================================================================
      // 10. Synchronize the Parent Directory
      // =========================================================================
      syncDirectory(options.backupDir, durabilityPolicy, targetPlatform);

      // Atomically write the top-level manifest projection
      EventStoreBackup.writeTopLevelManifestAtomic(
        options.backupDir,
        manifestData,
        targetPlatform,
        durabilityPolicy
      );

      return manifestData;
    } catch (err: any) {
      // Incomplete backup is safely removed on error: partially completed sets are never exposed
      if (fs.existsSync(stagingDir)) {
        try {
          EventStoreBackup.cleanStagingDirectory(stagingDir, ownerToken);
        } catch {}
      }
      throw err;
    }
  }

  /**
   * Restores and verifies a three-database backup into an isolated recovery directory.
   * Original live database files are NEVER touched or overwritten.
   */
  public static async restoreAndVerify(
    manifestPathOrDir: string,
    recoveryDir: string
  ): Promise<RestoreResult> {
    let manifestPath = manifestPathOrDir;
    if (fs.existsSync(manifestPathOrDir) && fs.statSync(manifestPathOrDir).isDirectory()) {
      manifestPath = path.join(manifestPathOrDir, 'manifest.json');
      if (!fs.existsSync(manifestPath)) {
        // Attempt automatic rebuild from published backups if top-level manifest projection is missing
        const rebuilt = EventStoreBackup.rebuildTopLevelManifest(manifestPathOrDir);
        if (!rebuilt) {
          throw new Error(`RESTORE_FAILED: Backup manifest not found at [${manifestPath}] and could not be rebuilt.`);
        }
      }
    }

    if (!fs.existsSync(manifestPath)) {
      throw new Error(`RESTORE_FAILED: Backup manifest not found at [${manifestPath}].`);
    }

    const manifestDir = path.dirname(manifestPath);
    let manifest: UnifiedBackupManifest;
    try {
      manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    } catch (err: any) {
      if (fs.existsSync(manifestPathOrDir) && fs.statSync(manifestPathOrDir).isDirectory()) {
        const rebuilt = EventStoreBackup.rebuildTopLevelManifest(manifestPathOrDir);
        if (rebuilt) {
          manifest = rebuilt;
        } else {
          throw new Error(`RESTORE_FAILED: Corrupted manifest JSON: ${err.message}`);
        }
      } else {
        throw new Error(`RESTORE_FAILED: Corrupted manifest JSON: ${err.message}`);
      }
    }

    if (manifest.schema_version !== '1.0.0') {
      throw new Error(`RESTORE_FAILED: Unsupported backup schema version "${manifest.schema_version}".`);
    }

    // Step 1: Destination safety
    if (!fs.existsSync(recoveryDir)) {
      fs.mkdirSync(recoveryDir, { recursive: true, mode: 0o700 });
    }

    // Step 2: Verify backup files and checksums
    const dbKeys = ['events', 'receipts', 'governance'] as const;
    const restoredPaths: string[] = [];

    for (const key of dbKeys) {
      const entry: DatabaseBackupEntry = manifest.databases[key];
      // Resolve path: check entry.destination_path, then fallback to manifestDir/file_name
      let sourceFile = entry?.destination_path;
      if ((!sourceFile || !fs.existsSync(sourceFile)) && entry?.file_name) {
        sourceFile = path.join(manifestDir, entry.file_name);
      }

      if (!sourceFile || !fs.existsSync(sourceFile)) {
        throw new Error(`RESTORE_FAILED: Missing backup file for [${key}.db] at [${sourceFile || 'unknown'}].`);
      }

      const computedHash = computeFileSha256Streaming(sourceFile);

      if (computedHash !== entry.checksum_sha256) {
        throw new Error(
          `RESTORE_FAILED: Checksum mismatch for [${key}.db]. Expected ${entry.checksum_sha256}, got ${computedHash}. File corrupted.`
        );
      }

      // Copy verified file into isolated recovery directory
      const targetPath = path.join(recoveryDir, `${key}.db`);
      fs.copyFileSync(sourceFile, targetPath);
      restoredPaths.push(targetPath);
    }

    // Step 2b: Verify SQLite integrity of restored files
    for (const key of dbKeys) {
      const targetPath = path.join(recoveryDir, `${key}.db`);
      const checkDb = new DatabaseSync(targetPath, { readOnly: true });
      try {
        const row: any = checkDb.prepare('PRAGMA quick_check;').get();
        if (!row || row.quick_check !== 'ok') {
          throw new Error(
            `RESTORE_FAILED: SQLite quick_check failed on restored [${key}.db]: ${row?.quick_check || 'unknown'}`
          );
        }
      } finally {
        checkDb.close();
      }
    }

    // Step 3: Verify governance ledger chain and signature integrity
    const govDbPath = path.join(recoveryDir, 'governance.db');
    const govVerification = GovernanceVerifier.verifyDatabaseFile(govDbPath);
    if (!govVerification.valid) {
      throw new Error(`RESTORE_FAILED: Governance chain verification failed: ${govVerification.error}`);
    }

    // Step 4: Verify domain-governance correspondence
    const restoredEventsDb = new DatabaseSync(path.join(recoveryDir, 'events.db'));
    const restoredGovDb = new DatabaseSync(govDbPath);

    let checkedPointers = 0;
    try {
      const pointerRows: any[] = restoredEventsDb
        .prepare(
          'SELECT pointer_name, active_version, artifact_digest, governance_grant_seq FROM production_pointers'
        )
        .all();

      for (const ptr of pointerRows) {
        checkedPointers++;
        if (ptr.governance_grant_seq) {
          const grantRow: any = restoredGovDb
            .prepare(
              'SELECT sequence, record_type, target_id, payload_json FROM governance_records WHERE sequence = ?'
            )
            .get(ptr.governance_grant_seq);

          if (!grantRow) {
            throw new Error(
              `RESTORE_RECONCILIATION_FAILED: Production pointer "${ptr.pointer_name}" references non-existent governance grant #${ptr.governance_grant_seq}.`
            );
          }

          if (grantRow.record_type !== 'EXECUTIVE_GRANT') {
            throw new Error(
              `RESTORE_RECONCILIATION_FAILED: Governance record #${ptr.governance_grant_seq} is not an EXECUTIVE_GRANT.`
            );
          }

          const payload = JSON.parse(grantRow.payload_json);
          if (payload.artifact_digest !== ptr.artifact_digest) {
            throw new Error(
              `RESTORE_RECONCILIATION_FAILED: Artifact digest mismatch for pointer "${ptr.pointer_name}". Pointer has ${ptr.artifact_digest}, grant has ${payload.artifact_digest}.`
            );
          }
        }
      }
    } finally {
      restoredEventsDb.close();
      restoredGovDb.close();
    }

    return {
      success: true,
      recovery_dir: recoveryDir,
      manifest,
      restored_files: restoredPaths,
      reconciliation: {
        governance_chain_valid: true,
        domain_governance_reconciled: true,
        checked_production_pointers: checkedPointers
      }
    };
  }

  /**
   * Single-DB hot backup preserved for backwards compatibility.
   */
  public static async createHotBackup(
    db: DatabaseSync,
    sourceDbPath: string,
    backupDir: string
  ): Promise<{ destination_path: string; checksum_sha256: string; file_size_bytes?: number }> {
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const dbBaseName = path.basename(sourceDbPath, '.db');
    const backupFileName = `${dbBaseName}_backup_${timestamp}.db`;
    const destinationPath = path.join(backupDir, backupFileName);

    if (fs.existsSync(destinationPath)) {
      fs.unlinkSync(destinationPath);
    }

    db.exec(`VACUUM INTO '${destinationPath}';`);
    const checksum = computeFileSha256Streaming(destinationPath);
    const fileSize = fs.statSync(destinationPath).size;

    return {
      destination_path: destinationPath,
      checksum_sha256: checksum,
      file_size_bytes: fileSize
    };
  }

  /**
   * Verifies the file integrity and checksum of an existing backup file.
   */
  public static verifyBackupChecksum(backupPath: string, expectedChecksum: string): boolean {
    if (!fs.existsSync(backupPath)) return false;
    const actualChecksum = computeFileSha256Streaming(backupPath);
    return actualChecksum === expectedChecksum;
  }
}
