import './helpers/testEnvironment';
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import fs from 'fs';
import { createIsolatedDataDir } from './helpers/testDataIsolation';
import { StorageManager } from '../src/core/events/StorageManager';
import { SqliteWriteGateway } from '../src/core/events/SqliteWriteGateway';

test('Stage 1B: SQLite Write Gateway, Concurrency & Stale Lock Recovery', async (t) => {
  const testDataDir = createIsolatedDataDir('phaseEvent_write_gateway');
  const storage = new StorageManager({ baseDir: path.join(testDataDir, 'events') });
  const db = storage.getEventsDb();
  const dbPath = storage.getEventsDbPath();
  const gateway = new SqliteWriteGateway(dbPath, { busyTimeoutMs: 3000, staleThresholdMs: 200 });

  t.after(() => {
    storage.closeAll();
  });

  await t.test('1. Concurrency: 50 concurrent writes execute serially with zero SQLITE_BUSY errors', async () => {
    let counter = 0;
    const writePromises = Array.from({ length: 50 }, (_, i) => {
      return gateway.executeWrite(async () => {
        // Small simulated I/O delay
        await new Promise(r => setTimeout(r, 1));
        counter++;
        db.prepare(`
          INSERT INTO domain_events (
            event_id, aggregate_type, aggregate_id, aggregate_sequence,
            event_name, schema_version, causation_id, correlation_id,
            actor_id, occurred_at, payload_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          `concurrent-evt-${i}`,
          'counter',
          'counter-main',
          counter,
          'CounterIncremented',
          1,
          null,
          `corr-${i}`,
          'worker',
          new Date().toISOString(),
          JSON.stringify({ index: i, counter })
        );
        return counter;
      });
    });

    const results = await Promise.all(writePromises);
    assert.equal(results.length, 50);
    assert.equal(counter, 50);

    const row: any = db.prepare('SELECT COUNT(*) as count FROM domain_events WHERE aggregate_type = ?').get('counter');
    assert.equal(row.count, 50);
  });

  await t.test('2. Stale-lock recovery: Orphaned lock file from non-existent PID is broken automatically', async () => {
    const lockPath = `${dbPath}.lock`;

    // Manually create an orphaned lock file with a dead PID (e.g. 99999999)
    const deadPid = 99999999;
    fs.writeFileSync(lockPath, JSON.stringify({ pid: deadPid, time: Date.now() }), 'utf8');
    assert.ok(fs.existsSync(lockPath), 'Orphaned lock file must exist initially');

    // Attempting a write through the gateway must detect the dead PID, break the lock, and complete
    const result = await gateway.executeWrite(async () => {
      return 'recovered-after-dead-pid';
    });

    assert.equal(result, 'recovered-after-dead-pid');
    assert.ok(!fs.existsSync(lockPath), 'Lock file must be cleanly released after write');
  });

  await t.test('3. Lock Safety: Verified live owner lock is NEVER stolen regardless of elapsed time', async () => {
    const lockPath = `${dbPath}.lock`;

    // Create a lock with current process PID (verified live owner) but timestamp 10 seconds in the past
    fs.writeFileSync(lockPath, JSON.stringify({ pid: process.pid, time: Date.now() - 10000 }), 'utf8');
    assert.ok(fs.existsSync(lockPath));

    const fastGateway = new SqliteWriteGateway(dbPath, { busyTimeoutMs: 150 });
    await assert.rejects(
      async () => {
        await fastGateway.executeWrite(async () => 'should-fail');
      },
      /SQLITE_WRITE_GATEWAY_TIMEOUT/
    );

    // Verified live owner lock must still be on disk (not evicted)
    assert.ok(fs.existsSync(lockPath));
    fs.unlinkSync(lockPath);
  });
});
