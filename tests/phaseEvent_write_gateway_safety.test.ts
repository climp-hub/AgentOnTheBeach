import './helpers/testEnvironment';
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { spawn } from 'child_process';
import { createIsolatedDataDir } from './helpers/testDataIsolation';
import { SqliteWriteGateway, getLinuxProcessStartTime, executeCoordinatedWriteFence } from '../src/core/events/SqliteWriteGateway';
import { StorageManager } from '../src/core/events/StorageManager';

test('Phase 2 Stage 1 R1: SQLite Write Gateway Lock Safety & Concurrency Control', async (t) => {
  const testDataDir = createIsolatedDataDir('phaseEvent_write_gateway_safety');
  const storage = new StorageManager({ baseDir: path.join(testDataDir, 'events') });
  const eventsDb = storage.getEventsDb();
  const dbPath = storage.getEventsDbPath();
  const gateway = new SqliteWriteGateway(dbPath, { busyTimeoutMs: 800 });

  t.after(() => {
    storage.closeAll();
  });

  // =========================================================================
  // 1. Normal Contention: In-process and multi-worker serialization
  // =========================================================================
  await t.test('1. Normal Contention: Serializes 25 concurrent writes with zero SQLITE_BUSY', async () => {
    let activeWriters = 0;
    let maxConcurrent = 0;
    let completed = 0;

    const writes = Array.from({ length: 25 }, (_, i) => {
      return gateway.executeWrite(async () => {
        activeWriters++;
        maxConcurrent = Math.max(maxConcurrent, activeWriters);
        // Simulate small synchronous I/O
        await new Promise(r => setTimeout(r, 5));
        eventsDb.prepare(`
          INSERT INTO domain_events (
            event_id, aggregate_type, aggregate_id, aggregate_sequence,
            event_name, schema_version, causation_id, correlation_id,
            actor_id, occurred_at, payload_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(`evt-norm-${i}`, 'task', 't-1', i + 1, 'Action', 1, null, `corr-${i}`, 'worker', new Date().toISOString(), '{}');
        activeWriters--;
        completed++;
        return i;
      });
    });

    await Promise.all(writes);
    assert.equal(completed, 25);
    assert.equal(maxConcurrent, 1, 'Critical section must guarantee strictly <= 1 active writer');
  });

  // =========================================================================
  // 2. Long-Running Live Lock Owner: Never evict live owner
  // =========================================================================
  await t.test('2. Long-running live lock owner: Waiting writer times out without forced eviction', async () => {
    const lockPath = gateway.getLockFilePath();
    // Simulate lock held by current live process
    const currentPid = process.pid;
    const osStart = getLinuxProcessStartTime(currentPid);
    const token = 'live-token-12345';

    fs.writeFileSync(
      lockPath,
      JSON.stringify({
        pid: currentPid,
        lockToken: token,
        osStartTime: osStart,
        processStartTime: Date.now() - 50000,
        acquiredAt: Date.now() - 50000, // 50 seconds old (long running)
        ownerId: 'long-running-worker',
        hostname: os.hostname()
      }),
      'utf8'
    );

    const fastGateway = new SqliteWriteGateway(dbPath, { busyTimeoutMs: 150 });

    // Must reject with timeout error and NEVER evict the live lock owner
    await assert.rejects(
      async () => {
        await fastGateway.executeWrite(async () => 'should-fail');
      },
      (err: any) => {
        assert.ok(err.message.includes('SQLITE_WRITE_GATEWAY_TIMEOUT'));
        assert.ok(err.message.includes('Bounded timeout backpressure applied; live lock owner was not evicted.'));
        return true;
      }
    );

    // Verify lock file STILL exists on disk with original token (NOT deleted!)
    assert.ok(fs.existsSync(lockPath), 'Lock file must NOT be deleted while held by live owner');
    const remainingMeta = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    assert.equal(remainingMeta.lockToken, token);

    // Clean up test file
    fs.unlinkSync(lockPath);
  });

  // =========================================================================
  // 3. Dead Owner Recovery: Safely reclaims dead PID lock
  // =========================================================================
  await t.test('3. Dead owner recovery: Detects dead PID and safely reclaims lock', async () => {
    const lockPath = gateway.getLockFilePath();
    // Use an impossibly high PID that does not exist in the OS
    const deadPid = 99999999;
    const deadToken = 'dead-owner-token-999';

    fs.writeFileSync(
      lockPath,
      JSON.stringify({
        pid: deadPid,
        lockToken: deadToken,
        osStartTime: 1000,
        processStartTime: Date.now() - 10000,
        acquiredAt: Date.now() - 10000,
        ownerId: 'crashed-worker',
        hostname: os.hostname()
      }),
      'utf8'
    );

    const res = await gateway.executeWrite(async () => 'reclaimed-after-dead-owner');
    assert.equal(res, 'reclaimed-after-dead-owner');
    // Lock file is cleaned up after execution
    assert.ok(!fs.existsSync(lockPath));
  });

  // =========================================================================
  // 4. PID Reuse Protection: Detects recycled PID via start-time mismatch
  // =========================================================================
  await t.test('4. PID reuse protection: Detects recycled PID via mismatched OS start time', async () => {
    const lockPath = gateway.getLockFilePath();
    const currentPid = process.pid;
    const realOsStart = getLinuxProcessStartTime(currentPid);

    if (realOsStart !== null) {
      // Simulate that the lock file has a DIFFERENT start time for this same PID (recycled PID)
      const fakePriorOsStart = realOsStart - 50000;
      const recycledToken = 'recycled-pid-token-555';

      fs.writeFileSync(
        lockPath,
        JSON.stringify({
          pid: currentPid,
          lockToken: recycledToken,
          osStartTime: fakePriorOsStart, // Mismatched! Prior process with same PID died
          processStartTime: Date.now() - 60000,
          acquiredAt: Date.now() - 60000,
          ownerId: 'recycled-process',
          hostname: os.hostname()
        }),
        'utf8'
      );

      // Gateway must detect start time mismatch, recognize prior owner is dead, and reclaim!
      const res = await gateway.executeWrite(async () => 'reclaimed-from-recycled-pid');
      assert.equal(res, 'reclaimed-from-recycled-pid');
      assert.ok(!fs.existsSync(lockPath));
    }
  });

  // =========================================================================
  // 5. Unverifiable Owner: Protected against unauthorized eviction
  // =========================================================================
  await t.test('5. Unverifiable owner: Foreign host lock is treated safely as live and not evicted', async () => {
    const lockPath = gateway.getLockFilePath();
    const foreignToken = 'foreign-host-token-888';

    fs.writeFileSync(
      lockPath,
      JSON.stringify({
        pid: process.pid,
        lockToken: foreignToken,
        osStartTime: null,
        processStartTime: Date.now() - 2000,
        acquiredAt: Date.now() - 2000,
        ownerId: 'cluster-node-2',
        hostname: 'foreign-cluster-node.corp' // Different hostname!
      }),
      'utf8'
    );

    const fastGateway = new SqliteWriteGateway(dbPath, { busyTimeoutMs: 120 });
    await assert.rejects(
      async () => {
        await fastGateway.executeWrite(async () => 'should-fail');
      },
      /SQLITE_WRITE_GATEWAY_TIMEOUT/
    );

    // Foreign lock must still exist untouched
    assert.ok(fs.existsSync(lockPath));
    fs.unlinkSync(lockPath);
  });

  // =========================================================================
  // 6. Multi-Process Child Process Abrupt Termination
  // =========================================================================
  await t.test('6. Forced child process termination: Reclaims lock safely without hung gateway', async () => {
    const lockPath = gateway.getLockFilePath();
    const childScript = `
      const fs = require('fs');
      const meta = {
        pid: process.pid,
        lockToken: 'child-crash-token',
        osStartTime: 123456,
        processStartTime: Date.now(),
        acquiredAt: Date.now(),
        ownerId: 'child-crasher',
        hostname: require('os').hostname()
      };
      fs.writeFileSync(${JSON.stringify(lockPath)}, JSON.stringify(meta), 'utf8');
      // Abrupt SIGKILL without executing any cleanup or finally blocks
      process.kill(process.pid, 'SIGKILL');
    `;

    const child = spawn(process.execPath, ['-e', childScript]);
    await new Promise(r => child.on('exit', r));

    // Lock file was written by the now-killed child process
    assert.ok(fs.existsSync(lockPath));

    // Gateway must observe child PID is dead, break dead lock, and succeed
    const res = await gateway.executeWrite(async () => 'child-crash-recovered');
    assert.equal(res, 'child-crash-recovered');
    assert.ok(!fs.existsSync(lockPath));
  });

  // =========================================================================
  // 7. Coordinated Write Fence: Deterministic Acquisition and Clean Release
  // =========================================================================
  await t.test('7. Coordinated write fence: Acquires multiple gateways deterministically and releases all in reverse order', async () => {
    const dbPath1 = path.join(testDataDir, 'events', 'fence_db1.db');
    const dbPath2 = path.join(testDataDir, 'events', 'fence_db2.db');
    const dbPath3 = path.join(testDataDir, 'events', 'fence_db3.db');

    const gw1 = new SqliteWriteGateway(dbPath1);
    const gw2 = new SqliteWriteGateway(dbPath2);
    const gw3 = new SqliteWriteGateway(dbPath3);

    // Pass in arbitrary order: gw3, gw1, gw2
    const result = await executeCoordinatedWriteFence([gw3, gw1, gw2], async () => {
      // While inside fence, all three lock files must exist simultaneously
      assert.ok(fs.existsSync(gw1.getLockFilePath()), 'gw1 lock must exist inside fence');
      assert.ok(fs.existsSync(gw2.getLockFilePath()), 'gw2 lock must exist inside fence');
      assert.ok(fs.existsSync(gw3.getLockFilePath()), 'gw3 lock must exist inside fence');
      return 'fence-executed-successfully';
    });

    assert.equal(result, 'fence-executed-successfully');

    // After completion, all lock files must be cleanly released
    assert.ok(!fs.existsSync(gw1.getLockFilePath()), 'gw1 lock must be released');
    assert.ok(!fs.existsSync(gw2.getLockFilePath()), 'gw2 lock must be released');
    assert.ok(!fs.existsSync(gw3.getLockFilePath()), 'gw3 lock must be released');
  });

  // =========================================================================
  // 8. Coordinated Write Fence: Partial Acquisition Failure Unwinds All Locks
  // =========================================================================
  await t.test('8. Coordinated write fence: Partial acquisition failure releases previously acquired locks immediately', async () => {
    // Create 3 paths with deterministic lexicographical ordering: a_fence.db, b_fence.db, c_fence.db
    const pathA = path.join(testDataDir, 'events', 'a_fence.db');
    const pathB = path.join(testDataDir, 'events', 'b_fence.db');
    const pathC = path.join(testDataDir, 'events', 'c_fence.db');

    const gwA = new SqliteWriteGateway(pathA, { busyTimeoutMs: 150 });
    const gwB = new SqliteWriteGateway(pathB, { busyTimeoutMs: 150 });
    const gwC = new SqliteWriteGateway(pathC, { busyTimeoutMs: 150 });

    // Pre-lock gwB with a live process lock to force acquisition failure on gwB
    const lockBPath = gwB.getLockFilePath();
    fs.writeFileSync(
      lockBPath,
      JSON.stringify({
        pid: process.pid,
        lockToken: 'blocker-token-b',
        osStartTime: getLinuxProcessStartTime(process.pid),
        processStartTime: Date.now(),
        acquiredAt: Date.now(),
        ownerId: 'blocking-holder',
        hostname: os.hostname()
      }),
      'utf8'
    );

    // gwA will be acquired first (lexicographically before gwB), then gwB will fail and time out
    await assert.rejects(
      async () => {
        await executeCoordinatedWriteFence([gwA, gwB, gwC], async () => 'should-never-run', 'test-fence', 150);
      },
      /SQLITE_WRITE_GATEWAY_TIMEOUT/
    );

    // CRITICAL: gwA must have been released during rollback, leaving NO dangling lock!
    assert.ok(!fs.existsSync(gwA.getLockFilePath()), 'gwA lock must be cleanly unlinked after failure on gwB');
    // gwC was never acquired
    assert.ok(!fs.existsSync(gwC.getLockFilePath()), 'gwC lock was never acquired');
    // gwB's blocker lock is still intact (never evicted)
    assert.ok(fs.existsSync(lockBPath), 'gwB blocker lock remains intact');

    // Cleanup blocker lock
    fs.unlinkSync(lockBPath);
  });

  // =========================================================================
  // 9. Coordinated Write Fence: Simultaneous Contention Serialization
  // =========================================================================
  await t.test('9. Coordinated write fence: Simultaneous multi-gateway requests serialize cleanly without deadlocks', async () => {
    const pathX = path.join(testDataDir, 'events', 'x_fence.db');
    const pathY = path.join(testDataDir, 'events', 'y_fence.db');

    const gwX = new SqliteWriteGateway(pathX, { busyTimeoutMs: 2000 });
    const gwY = new SqliteWriteGateway(pathY, { busyTimeoutMs: 2000 });

    let activeFences = 0;
    let maxConcurrentFences = 0;
    const executionOrder: string[] = [];

    const fence1 = executeCoordinatedWriteFence([gwX, gwY], async () => {
      activeFences++;
      maxConcurrentFences = Math.max(maxConcurrentFences, activeFences);
      executionOrder.push('fence-1-start');
      await new Promise(r => setTimeout(r, 20));
      executionOrder.push('fence-1-end');
      activeFences--;
      return 'f1';
    });

    const fence2 = executeCoordinatedWriteFence([gwY, gwX], async () => {
      activeFences++;
      maxConcurrentFences = Math.max(maxConcurrentFences, activeFences);
      executionOrder.push('fence-2-start');
      await new Promise(r => setTimeout(r, 20));
      executionOrder.push('fence-2-end');
      activeFences--;
      return 'f2';
    });

    const [r1, r2] = await Promise.all([fence1, fence2]);
    assert.equal(r1, 'f1');
    assert.equal(r2, 'f2');
    assert.equal(maxConcurrentFences, 1, 'Only one coordinated fence can be active across the shared gateways');
    assert.equal(executionOrder.length, 4);
    assert.ok(!fs.existsSync(gwX.getLockFilePath()));
    assert.ok(!fs.existsSync(gwY.getLockFilePath()));
  });
});
