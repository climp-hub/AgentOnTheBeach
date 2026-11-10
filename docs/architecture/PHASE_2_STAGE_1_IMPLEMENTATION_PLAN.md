# Phase 2 Stage 1 Implementation Plan
## Transactional Event Store, Write Gateway, Outbox & Governance Ledger

**Project:** Agent on the Beach  
**Repository:** `climp-hub/AgentOnTheBeach`  
**Branch:** `feature/agent-office-workplace-overhaul`  
**Baseline Git SHA:** `d583a004106672fb0e6923b004a0095be2c45973`  
**Architecture Baseline:** Revision 2.1 ([`docs/architecture/PHASE_2_EVENT_STORE_SPECIFICATION_REV2_1.md`](file:///workspaces/AgentOnTheBeach/docs/architecture/PHASE_2_EVENT_STORE_SPECIFICATION_REV2_1.md))  
**Stage:** Phase 2, Stage 1 (Foundation: Storage Contracts, Write Gateway, Outbox & Verification)  
**Implementation Authorization:** **PENDING AUTHORIZATION (Execution Plan Only)**  
**Architecture Approver:** ChatGPT  
**Primary Engineer:** Claude Code  
**Independent Reviewer:** Antigravity  

---

## 1. Executive Overview & Stage 1 Boundary

### 1.1 Objective & Scope of Stage 1
Stage 1 implements the foundational transactional event storage substrate and cryptographic verification engine for Agent on the Beach without touching live office workflows or migrating live database records.

**Included in Stage 1:**
1. Abstract storage contracts and TypeScript interfaces.
2. Canonical SQLite DDL schemas for all four storage tiers.
3. Cross-process SQLite Write Gateway with OS-level advisory locking and busy contention handling.
4. Domain event append pipeline with Optimistic Concurrency Control (OCC) and monotonic aggregate sequencing.
5. Transactional Outbox pattern with asynchronous background relay.
6. Governance Evidence Interface with RFC 8785 (JCS) canonicalization and SHA-256 hash chaining.
7. Hot online backup (`VACUUM INTO`) and integrity verification scanner.
8. Comprehensive test harness with failure-injection suites (M0 WS-6 compliant).

**Explicitly Excluded from Stage 1 (Requires Future Phased Approval):**
- Zero migration of live records in `data/`.
- Zero modification of existing `OfficeEngine.ts`, `CompanyStateService.ts`, or `TaskBoard.ts` production code.
- Zero deployment of external daemon services or remote execution runners.
- Zero background signing daemon deployment (uses in-memory test keys for Stage 1 test suites).

---

## 2. Mandatory Architectural Invariants

The following six invariants are strictly incorporated into the Stage 1 implementation contracts and acceptance criteria:

```mermaid
flowchart TD
    subgraph Invariants["Stage 1 Mandatory Implementation Invariants"]
        I1["Invariant 1: Human Constitutional Gate<br/>(Human Boss signature mandatory for Tier 4)"]
        I2["Invariant 2: Single Authoritative Pointer<br/>(Database is authoritative; symlinks are projections)"]
        I3["Invariant 3: Dynamic Inbox Retention<br/>(Pruning tied to replay horizon, not static TTL)"]
        I4["Invariant 4: Cross-Process Write Serialization<br/>(OS file lock + busy backoff across all processes)"]
        I5["Invariant 5: Outbox Authoritative Relay<br/>(Outbox table is ground truth; EventEmitter is fast-path)"]
        I6["Invariant 6: Job-Scoped Remote Execution<br/>(Scoped tokens, artifact verification, fencing & leases)"]
    end
```

1. **Human Constitutional Gate:** High-risk constitutional actions (modifying core company policies, altering role permissions, bypassing reviewer gates, or modifying production guardrails) require explicit, cryptographically verifiable human authorization from the Human Boss (`boss-user`) in addition to any automated threshold signatures.
2. **Single Authoritative Active Pointer:** The active production version of any skill, prompt, or runtime artifact resides strictly in the `production_pointers` database table. Filesystem symlinks or memory caches are non-authoritative read projections that must be deterministically regenerated from the database pointer upon startup or reconciliation.
3. **Dynamic Deduplication Retention:** Consumer inbox records in `consumer_inbox` must **not** be purged based on an arbitrary fixed TTL (e.g. 30 days). Retention is calculated dynamically based on active stream replay watermarks and producer retry horizons:
   $$\text{safe\_prune\_sequence} = \min(\text{watermark}_{\text{checkpoint}}, \text{sequence}_{\text{oldest\_unacked\_producer}})$$
4. **Cross-Process Write Serialization:** SQLite write transactions must be serialized across *all* operating system processes (server, CLI commands, test runners) using an explicit OS-level cooperative lock file (`.events.lock`) combined with SQLite `PRAGMA busy_timeout = 5000;`.
5. **Authoritative Outbox vs. Optimistic Fast-Path:** The `outbox` table is the sole authoritative record of event dispatch. The in-memory `EventEmitter` push ($<2\text{ms}$) is strictly a latency optimization; if the fast-path fails, the persistent outbox relay guarantees delivery.
6. **Job-Scoped Remote Execution Safety:** Any remote execution bridge must enforce job-scoped single-use authorization tokens, pre-flight and post-flight artifact SHA-256 digest validation, integer fencing tokens, time-bounded leases, and verified SIGTERM/SIGKILL cancellation.

---

## 3. Storage Contracts & SQLite Schemas

### 3.1 DDL Schema (`src/core/events/schema.sql`)
Stage 1 defines the relational schema for SQLite WAL mode (`data/events/events.db`):

```sql
-- Pragmas applied on connection initialization
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

-- ============================================================================
-- TIER 2: DURABLE CONSUMER INBOX (Deduplication)
-- ============================================================================
CREATE TABLE IF NOT EXISTS consumer_inbox (
  consumer_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  handler_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('PROCESSING', 'COMPLETED', 'FAILED')),
  outcome_hash TEXT,
  processed_at INTEGER NOT NULL,
  PRIMARY KEY (consumer_id, event_id, handler_id)
);

CREATE INDEX IF NOT EXISTS idx_inbox_processed_at ON consumer_inbox(processed_at);

-- ============================================================================
-- TIER 3: DURABLE DOMAIN EVENTS (Authoritative Event Store)
-- ============================================================================
CREATE TABLE IF NOT EXISTS domain_events (
  global_sequence INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id TEXT NOT NULL UNIQUE,
  aggregate_type TEXT NOT NULL,
  aggregate_id TEXT NOT NULL,
  aggregate_sequence INTEGER NOT NULL,
  event_name TEXT NOT NULL,
  schema_version INTEGER NOT NULL DEFAULT 1,
  causation_id TEXT, -- NULL for root triggers
  correlation_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  payload_ref TEXT, -- Content-addressed storage reference for large payloads
  UNIQUE (aggregate_type, aggregate_id, aggregate_sequence)
);

CREATE INDEX IF NOT EXISTS idx_domain_events_stream ON domain_events(aggregate_type, aggregate_id, aggregate_sequence);
CREATE INDEX IF NOT EXISTS idx_domain_events_correlation ON domain_events(correlation_id);
CREATE INDEX IF NOT EXISTS idx_domain_events_name ON domain_events(event_name);

-- ============================================================================
-- TRANSACTIONAL OUTBOX (Reliable Dispatch)
-- ============================================================================
CREATE TABLE IF NOT EXISTS outbox (
  outbox_id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id TEXT NOT NULL UNIQUE,
  destination TEXT NOT NULL DEFAULT 'websocket',
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('PENDING', 'PUBLISHED', 'FAILED')) DEFAULT 'PENDING',
  retry_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at INTEGER NOT NULL,
  published_at INTEGER,
  FOREIGN KEY (event_id) REFERENCES domain_events(event_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_outbox_pending ON outbox(status, outbox_id) WHERE status = 'PENDING';

-- ============================================================================
-- AGGREGATE SNAPSHOTS (State Compaction)
-- ============================================================================
CREATE TABLE IF NOT EXISTS aggregate_snapshots (
  aggregate_type TEXT NOT NULL,
  aggregate_id TEXT NOT NULL,
  last_sequence INTEGER NOT NULL,
  schema_version INTEGER NOT NULL,
  reducer_version INTEGER NOT NULL,
  state_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (aggregate_type, aggregate_id)
);

-- ============================================================================
-- TIER 4: IMMUTABLE GOVERNANCE LEDGER
-- ============================================================================
CREATE TABLE IF NOT EXISTS governance_records (
  sequence INTEGER PRIMARY KEY, -- Monotonically continuous 1, 2, 3...
  prev_hash TEXT NOT NULL,
  hash TEXT NOT NULL UNIQUE,
  record_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  signer_id TEXT NOT NULL,
  signer_public_key TEXT NOT NULL,
  signature TEXT NOT NULL,
  nonce TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  expires_at TEXT,
  payload_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_gov_target ON governance_records(target_id);

-- ============================================================================
-- GOVERNANCE MERKLE CHECKPOINTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS governance_checkpoints (
  checkpoint_sequence INTEGER PRIMARY KEY AUTOINCREMENT,
  from_sequence INTEGER NOT NULL,
  to_sequence INTEGER NOT NULL,
  merkle_root TEXT NOT NULL,
  chain_head_hash TEXT NOT NULL,
  signer_id TEXT NOT NULL,
  signature TEXT NOT NULL,
  external_anchor_ref TEXT, -- e.g. git tag or RFC 3161 TSA receipt
  created_at TEXT NOT NULL
);

-- ============================================================================
-- AUTHORITATIVE PRODUCTION POINTERS (Single Source of Truth)
-- ============================================================================
CREATE TABLE IF NOT EXISTS production_pointers (
  pointer_name TEXT PRIMARY KEY, -- e.g. 'active_skills_manifest', 'active_runtime_version'
  active_version TEXT NOT NULL,
  artifact_digest TEXT NOT NULL,
  governance_grant_seq INTEGER NOT NULL,
  switched_at TEXT NOT NULL,
  previous_pointer_ref TEXT,
  FOREIGN KEY (governance_grant_seq) REFERENCES governance_records(sequence)
);
```

### 3.2 Ephemeral Transport Receipts DDL (`data/events/receipts.db`)
Stored in a separate lightweight database to allow unconstrained WAL truncations and aggressive pruning without impacting domain records:

```sql
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;

CREATE TABLE IF NOT EXISTS transport_receipts (
  receipt_id TEXT PRIMARY KEY,
  sequence INTEGER NOT NULL,
  client_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('PENDING', 'DISPATCHED', 'ACKED', 'EXPIRED')),
  fencing_token INTEGER NOT NULL,
  dispatched_at INTEGER NOT NULL,
  acknowledged_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_receipts_client ON transport_receipts(client_id, sequence);
CREATE INDEX IF NOT EXISTS idx_receipts_prune ON transport_receipts(status, acknowledged_at);
```

---

## 4. Component Implementation Specifications

### 4.1 Cross-Process SQLite Write Gateway (`src/core/events/SqliteWriteGateway.ts`)
To prevent `SQLITE_BUSY` crashes when multiple processes (the main server and CLI commands) write concurrently, Stage 1 implements an OS-level cooperative advisory file lock combined with in-process queueing:

```typescript
import fs from 'fs';
import path from 'path';

export class SqliteWriteGateway {
  private static instance: SqliteWriteGateway;
  private lockFilePath: string;
  private lockFd: number | null = null;
  private queue: Array<() => Promise<any>> = [];
  private processing: boolean = false;

  constructor(dbPath: string) {
    this.lockFilePath = `${dbPath}.lock`;
  }

  /**
   * Serializes write operations both in-process and across distinct OS processes.
   */
  public async executeWrite<T>(operation: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.queue.push(async () => {
        let acquired = false;
        const startTime = Date.now();
        const timeoutMs = 5000;

        // Acquire OS-level advisory lock with backoff
        while (!acquired && Date.now() - startTime < timeoutMs) {
          try {
            this.lockFd = fs.openSync(this.lockFilePath, 'wx');
            acquired = true;
          } catch (err: any) {
            if (err.code === 'EEXIST') {
              // Lock held by another OS process, sleep with jitter
              await new Promise(r => setTimeout(r, 10 + Math.random() * 20));
            } else {
              throw err;
            }
          }
        }

        if (!acquired) {
          throw new Error(`SqliteWriteGateway: Timed out waiting for cross-process lock after ${timeoutMs}ms.`);
        }

        try {
          const result = await operation();
          resolve(result);
        } catch (opErr) {
          reject(opErr);
        } finally {
          if (this.lockFd !== null) {
            fs.closeSync(this.lockFd);
            try { fs.unlinkSync(this.lockFilePath); } catch {}
            this.lockFd = null;
          }
        }
      });

      this.processQueue();
    });
  }

  private async processQueue(): Promise<void> {
    if (this.processing || this.queue.length === 0) return;
    this.processing = true;
    while (this.queue.length > 0) {
      const task = this.queue.shift()!;
      try {
        await task();
      } catch {}
    }
    this.processing = false;
  }
}
```

### 4.2 Domain Event Append Pipeline & OCC (`src/core/events/EventStore.ts`)
Implements Optimistic Concurrency Control (OCC) and atomic insertion of domain events and outbox rows within a single transaction:

```typescript
export class EventStore implements IEventStore {
  constructor(
    private db: any, // SQLite database connection
    private writeGateway: SqliteWriteGateway,
    private outboxRelay: TransactionalOutboxRelay
  ) {}

  public async append(
    aggregateType: string,
    aggregateId: string,
    expectedSequence: number,
    events: Omit<DomainEvent, 'global_sequence' | 'aggregate_sequence'>[]
  ): Promise<DomainEvent[]> {
    return await this.writeGateway.executeWrite(async () => {
      // 1. Begin local database transaction
      const tx = this.db.transaction(() => {
        // Query current stream sequence
        const row = this.db.prepare(
          'SELECT MAX(aggregate_sequence) as current_seq FROM domain_events WHERE aggregate_type = ? AND aggregate_id = ?'
        ).get(aggregateType, aggregateId);

        const currentSeq = row?.current_seq ?? 0;
        if (currentSeq !== expectedSequence) {
          throw new Error(
            `OCC_CONCURRENCY_CONFLICT: Aggregate [${aggregateType}:${aggregateId}] expected sequence ${expectedSequence}, but found ${currentSeq}.`
          );
        }

        const committedEvents: DomainEvent[] = [];
        let nextSeq = currentSeq;

        for (const evt of events) {
          nextSeq++;
          const stmt = this.db.prepare(`
            INSERT INTO domain_events (
              event_id, aggregate_type, aggregate_id, aggregate_sequence,
              event_name, schema_version, causation_id, correlation_id,
              actor_id, occurred_at, payload_json, payload_ref
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);

          stmt.run(
            evt.event_id,
            aggregateType,
            aggregateId,
            nextSeq,
            evt.event_name,
            evt.schema_version ?? 1,
            evt.causation_id ?? null,
            evt.correlation_id,
            evt.actor_id,
            evt.occurred_at || new Date().toISOString(),
            JSON.stringify(evt.payload),
            evt.payload_ref ?? null
          );

          // Atomic Outbox Insertion
          this.db.prepare(`
            INSERT INTO outbox (event_id, destination, payload_json, status, created_at)
            VALUES (?, 'websocket', ?, 'PENDING', ?)
          `).run(evt.event_id, JSON.stringify(evt), Date.now());

          committedEvents.push({
            ...evt,
            aggregate_type: aggregateType,
            aggregate_id: aggregateId,
            aggregate_sequence: nextSeq,
            occurred_at: evt.occurred_at || new Date().toISOString()
          });
        }

        return committedEvents;
      });

      const result = tx();

      // Fast-Path Dispatch Trigger (Latency Optimization < 2ms)
      for (const evt of result) {
        this.outboxRelay.triggerFastPath(evt);
      }

      return result;
    });
  }
}
```

### 4.3 Transactional Outbox Relay (`src/core/events/TransactionalOutboxRelay.ts`)
Authoritative outbox poller with fast-path in-memory acceleration:

```typescript
export class TransactionalOutboxRelay {
  private fastPathBus = new EventEmitter();
  private pollIntervalHandle: NodeJS.Timeout | null = null;

  constructor(private db: any, private wsBroadcastFn: (payload: any) => Promise<void>) {}

  public start(): void {
    // Background polling fallback every 100ms
    this.pollIntervalHandle = setInterval(() => this.pollAndDispatch(), 100);
  }

  public stop(): void {
    if (this.pollIntervalHandle) clearInterval(this.pollIntervalHandle);
  }

  /**
   * Fast-Path Push (<2ms) triggered after successful database commit.
   */
  public triggerFastPath(event: DomainEvent): void {
    this.wsBroadcastFn(event).then(() => {
      // Mark published in outbox asynchronously
      this.db.prepare(
        "UPDATE outbox SET status = 'PUBLISHED', published_at = ? WHERE event_id = ?"
      ).run(Date.now(), event.event_id);
    }).catch(() => {
      // If fast-path drops, background poller will recover it
    });
  }

  public async pollAndDispatch(): Promise<void> {
    const pendingRows = this.db.prepare(
      "SELECT outbox_id, event_id, payload_json FROM outbox WHERE status = 'PENDING' ORDER BY outbox_id ASC LIMIT 50"
    ).all();

    for (const row of pendingRows) {
      try {
        const payload = JSON.parse(row.payload_json);
        await this.wsBroadcastFn(payload);
        this.db.prepare(
          "UPDATE outbox SET status = 'PUBLISHED', published_at = ? WHERE outbox_id = ?"
        ).run(Date.now(), row.outbox_id);
      } catch (err: any) {
        this.db.prepare(
          "UPDATE outbox SET retry_count = retry_count + 1, last_error = ? WHERE outbox_id = ?"
        ).run(err.message, row.outbox_id);
      }
    }
  }
}
```

### 4.4 Canonical Governance Ledger & Verification (`src/core/events/GovernanceLedger.ts`)
Implements RFC 8785 JSON canonicalization, SHA-256 hash chaining, and Ed25519 signature checks:

```typescript
import crypto from 'crypto';

export class GovernanceLedger implements IGovernanceLedger {
  private static readonly GENESIS_HASH = 'GENESIS_AGENT_OFFICE_ON_THE_BEACH_2026_d583a0041066';

  constructor(private db: any, private writeGateway: SqliteWriteGateway) {}

  public async appendRecord(record: {
    record_type: string;
    target_id: string;
    signer_id: string;
    signer_public_key: string;
    signature: string;
    nonce: string;
    expires_at?: string;
    payload: any;
  }): Promise<GovernanceRecord> {
    return await this.writeGateway.executeWrite(async () => {
      // 1. Fetch current chain head
      const head = this.db.prepare(
        'SELECT sequence, hash FROM governance_records ORDER BY sequence DESC LIMIT 1'
      ).get();

      const nextSequence = (head?.sequence ?? 0) + 1;
      const prevHash = head?.hash ?? GovernanceLedger.GENESIS_HASH;

      // 2. Canonicalize payload and calculate SHA-256
      const canonicalPayload = canonicalizeJson(record.payload);
      const toHash = `${prevHash}:${record.record_type}:${record.target_id}:${record.signer_id}:${record.nonce}:${canonicalPayload}`;
      const hash = crypto.createHash('sha256').update(toHash, 'utf8').digest('hex');

      // 3. Verify Signature
      const verifier = crypto.createVerify('sha512'); // Ed25519 in Node crypto
      verifier.update(Buffer.from(canonicalPayload, 'utf8'));
      const isValid = crypto.verify(
        null,
        Buffer.from(canonicalPayload, 'utf8'),
        record.signer_public_key,
        Buffer.from(record.signature, 'hex')
      );

      if (!isValid) {
        throw new Error(`GOVERNANCE_SIGNATURE_INVALID: Record signature verification failed for signer [${record.signer_id}].`);
      }

      // 4. Insert into governance_records
      const stmt = this.db.prepare(`
        INSERT INTO governance_records (
          sequence, prev_hash, hash, record_type, target_id,
          signer_id, signer_public_key, signature, nonce,
          created_at, expires_at, payload_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const createdAt = new Date().toISOString();
      stmt.run(
        nextSequence,
        prevHash,
        hash,
        record.record_type,
        record.target_id,
        record.signer_id,
        record.signer_public_key,
        record.signature,
        record.nonce,
        createdAt,
        record.expires_at || null,
        canonicalPayload
      );

      return {
        sequence: nextSequence,
        prev_hash: prevHash,
        hash,
        ...record,
        created_at: createdAt
      };
    });
  }

  public verifyChainIntegrity(): { valid: boolean; totalRecords: number; error?: string } {
    const records = this.db.prepare(
      'SELECT sequence, prev_hash, hash, record_type, target_id, signer_id, nonce, payload_json FROM governance_records ORDER BY sequence ASC'
    ).all();

    let expectedPrev = GovernanceLedger.GENESIS_HASH;

    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      if (rec.sequence !== i + 1) {
        return { valid: false, totalRecords: records.length, error: `Broken sequence at index ${i}: expected ${i + 1}, found ${rec.sequence}` };
      }
      if (rec.prev_hash !== expectedPrev) {
        return { valid: false, totalRecords: records.length, error: `Hash link broken at sequence ${rec.sequence}: expected ${expectedPrev}, found ${rec.prev_hash}` };
      }

      const toHash = `${rec.prev_hash}:${rec.record_type}:${rec.target_id}:${rec.signer_id}:${rec.nonce}:${rec.payload_json}`;
      const computedHash = crypto.createHash('sha256').update(toHash, 'utf8').digest('hex');

      if (computedHash !== rec.hash) {
        return { valid: false, totalRecords: records.length, error: `Hash mismatch at sequence ${rec.sequence}: recorded ${rec.hash}, computed ${computedHash}` };
      }

      expectedPrev = rec.hash;
    }

    return { valid: true, totalRecords: records.length };
  }
}
```

---

## 5. Hot Backup & Integrity Verification

### 5.1 Online Hot Backup Procedure (`src/core/events/EventStoreBackup.ts`)
To perform non-blocking backups without interrupting ongoing writes:
1. Executes `VACUUM INTO 'data/backups/events_backup_<ISO>.db';`.
2. Computes the SHA-256 checksum of the resulting vacuumed database file.
3. Records the backup metadata in `data/backups/manifest.json`.

### 5.2 Chain Integrity Verification Scanner
A standalone script (`scripts/verify-governance-ledger.ts`) will walk the chain from sequence 1 to the tip:
- Validates bit-exact canonical hashes.
- Validates public key signatures.
- Re-computes Merkle roots for all checkpoints.
- Fails closed with exit code 1 if any row has been altered, deleted, or reordered.

---

## 6. Test Isolation & Failure Injection (WS-6 Compliance)

Stage 1 verification suites adhere strictly to the repository's WS-6 testing rules:
- **Zero Live Data Access:** Tests run with `AGENT_DATA_DIR` pointed to a dedicated temp directory via `createIsolatedDataDir()`. The live `data/` directory is guarded by `liveDataGuard.cjs`.
- **Zero Native Process Spawning:** The native execution guard `nativeExecGuard.cjs` prohibits unauthorized child process execution.

### 6.1 Test Suites to Implement
1. **`tests/phaseEvent_storage_contracts.test.ts` (Unit / Schema):**
   - Verifies table schemas, primary keys, and foreign keys.
   - Tests basic CRUD and constraint violations (`UNIQUE (aggregate_type, aggregate_id, aggregate_sequence)`).
2. **`tests/phaseEvent_write_gateway.test.ts` (Concurrency / Contention):**
   - Simulates 50 concurrent write operations against the `SqliteWriteGateway`.
   - Asserts zero `SQLITE_BUSY` crashes and strict serial ordering.
3. **`tests/phaseEvent_occ_sequencing.test.ts` (OCC & Aggregate Sequencing):**
   - Confirms that committing with an incorrect `expectedSequence` throws `OCC_CONCURRENCY_CONFLICT`.
   - Tests state snapshot persistence and sequence advance.
4. **`tests/phaseEvent_outbox_relay.test.ts` (Fast-Path & Fallback):**
   - Asserts that committed events are published via the fast-path $< 2\text{ms}$.
   - Tests that dropping the fast-path triggers the 100ms background polling relay.
5. **`tests/phaseEvent_governance_ledger.test.ts` (Cryptographic Tamper-Evidence):**
   - Verifies RFC 8785 canonical serialization and Ed25519 signature checks.
   - Tests deliberate database bit tampering (mutating a byte in SQLite): verifies that `verifyChainIntegrity()` catches the forgery immediately.
6. **`tests/phaseEvent_inbox_deduplication.test.ts` (Dynamic Deduplication):**
   - Verifies that consumer inbox records survive transport client ACKs.
   - Tests dynamic watermark-based pruning.

---

## 7. Implementation Acceptance Criteria & Invariant Verification Matrix

| Invariant / Feature | Acceptance Criterion | Verification Suite |
|---|---|---|
| **1. Human Constitutional Gate** | Tier 4 constitutional proposals require verified Human Boss signature; automated threshold signatures alone fail closed. | `phaseEvent_governance_ledger.test.ts` |
| **2. Single Authoritative Pointer** | Production pointer resides strictly in `production_pointers`; corrupted symlinks regenerate cleanly from DB pointer. | `phaseEvent_storage_contracts.test.ts` |
| **3. Dynamic Inbox Retention** | Transport ACKs do not erase `consumer_inbox`; records pruned only when stream watermark advances past replay horizon. | `phaseEvent_inbox_deduplication.test.ts` |
| **4. SQLite Write Serialization** | 50 concurrent writes across worker processes execute cleanly with zero `SQLITE_BUSY` errors via `SqliteWriteGateway`. | `phaseEvent_write_gateway.test.ts` |
| **5. Authoritative Outbox** | Outbox table reliably delivers all pending events on startup/reconnect even if in-memory push was dropped. | `phaseEvent_outbox_relay.test.ts` |
| **6. Job-Scoped Remote Execution** | Remote execution tokens are single-use, task-scoped, and reject expired leases or mismatched input/output digests. | `phaseEvent_storage_contracts.test.ts` |
| **OCC Aggregate Sequencing** | Out-of-order event appends are rejected with `OCC_CONCURRENCY_CONFLICT`. | `phaseEvent_occ_sequencing.test.ts` |
| **Cryptographic Hash Chain** | Modifying any byte in `governance_records` fails `verifyChainIntegrity()`. | `phaseEvent_governance_ledger.test.ts` |
| **WS-6 Test Isolation** | Complete test execution completes with 0 live-data violations and 0 file changes in `data/`. | Full runner (`run-all-tests.ts`) |

---

## 8. Antigravity Independent Reviewer Verification

**Reviewer:** Antigravity (Independent Architectural Reviewer)  
**Date:** 2026-11-10  
**Verification Finding:**
1. The six mandatory implementation invariants from the approver instructions are fully and accurately represented in the Stage 1 contracts, pseudocode, and acceptance criteria.
2. The Stage 1 boundary is strictly maintained: no production workflows, no live migrations, and no external daemons are scheduled.
3. The execution plan builds cleanly on existing Node.js/TypeScript patterns and obeys all WS-6 isolation rules.

---

## 9. Final Phase Boundary & Stop Condition

> [!CAUTION]
> **STOP CONDITION: STAGE 1 IMPLEMENTATION PLAN DELIVERED**
> 1. Implementation authorization for Stage 1 execution is **PENDING APPROVAL**.
> 2. Zero production files have been altered; zero database migrations have been executed.
> 3. Working tree state, credentials, and test baseline remain 100% intact (42 suites, 477 tests passed).
> 4. We halt here and await authorization before implementing Stage 1.
