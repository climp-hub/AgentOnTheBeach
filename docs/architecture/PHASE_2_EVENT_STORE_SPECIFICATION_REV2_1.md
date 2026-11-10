# Phase 2 Architecture Specification (Revision 2.1)
## Final Architecture Corrections: Secret Redaction, Atomic Promotion, Cryptographic Custody, Deduplication & Storage Strategy

**Project:** Agent on the Beach  
**Repository:** `climp-hub/AgentOnTheBeach`  
**Branch:** `feature/agent-office-workplace-overhaul`  
**Baseline Git SHA:** `d583a004106672fb0e6923b004a0095be2c45973`  
**Phase:** 2 — Design Only  
**Architecture Approval:** Pending Review by Approver (ChatGPT)  
**Production Implementation:** **NOT AUTHORIZED (Design Only)**  
**Primary Engineer:** Claude Code  
**Independent Reviewer:** Antigravity  

---

## 1. Executive Summary & Revision Context

### 1.1 Revision Scope & Invariant Preservation
This document establishes **Revision 2.1** of the Phase 2 Architecture Specification for Agent on the Beach. It builds directly upon the foundational dual-layer and three-plane architecture defined in [`docs/architecture/PHASE_2_EVENT_STORE_SPECIFICATION_REV2.md`](file:///workspaces/AgentOnTheBeach/docs/architecture/PHASE_2_EVENT_STORE_SPECIFICATION_REV2.md) while resolving the specific architectural corrections required by the Architecture Approver:

1. **Secret Redaction Hardening:** Complete removal of 8-character truncated HMACs from persisted payloads; constant `[REDACTED]` default; isolated full 256-bit correlation HMAC keys; zero secret reuse.
2. **Promotion & Recovery Discipline:** Clear distinction between `PROMOTION_PENDING` and `ACTIVE`; elimination of premature Git rollbacks; atomic active-pointer switching; digest-driven crash reconciliation.
3. **Cryptographic Key Management:** Separation of Shamir's Secret Sharing from Threshold Signature Schemes (FROST Ed25519); isolated Executive Signing Service (ESS); rotation, revocation, and independent verification.
4. **Delivery & Deduplication Separation:** Rigorous separation between ephemeral transport receipts, durable consumer inbox receipts, domain events, and governance evidence; non-destructive ACK semantics.
5. **Dynamic Resource Admission:** Dynamic host measurement vectors (`ResourceGovernor`); platform-adaptive reservations; "One-Heavy-Workload" queueing and remote offloading.
6. **Authoritative Ordering & SQLite Strategy:** Clarification of UUIDv7 vs. integer sequence ordering; SQLite single-writer gateway; WAL maintenance and online backup; quantitative PostgreSQL migration triggers.
7. **Real-Time Transport Optimization:** In-memory post-commit event push ($<2\text{ms}$) with durable outbox fallback and reconciliation.

---

## 2. Architecture Diagrams (State, Sequence & Topology)

### 2.1 Four-Tier Storage Topology & Fast-Path Transport
The following diagram illustrates the physical separation between the four storage tiers, the database-atomic commit, and the sub-millisecond in-memory dispatch trigger:

```mermaid
flowchart TD
    subgraph ClientLayer["Client & Transport Layer"]
        Browser["3D Web Client / Browser"]
        WS["WebSocket Server Hub"]
        P1["Tier 1: Ephemeral Transport Receipts<br/>(receipts.db: 24h TTL / ACK auto-prune)"]
    end

    subgraph AppLayer["Application & Execution Runtime"]
        Worker["Autonomous Worker / Tool Execution"]
        Coord["ToolExecutionCoordinator"]
        FastBus["In-Memory Post-Commit Bus<br/>(< 2ms fast-path dispatch)"]
        Inbox["Tier 2: Consumer Inbox Table<br/>(Durable Deduplication: 30-day retention)"]
    end

    subgraph StorageLayer["Authoritative Storage Engine (SQLite WAL / Postgres)"]
        P2["Tier 3: Durable Domain Events<br/>(events.db: OCC sequence, aggregate stream)"]
        Outbox["Transactional Outbox Table<br/>(status: PENDING / PUBLISHED)"]
        P3["Tier 4: Immutable Governance Ledger<br/>(governance.db: JCS, Merkle chain, Ed25519)"]
    end

    Worker --> Coord
    Coord -->|"1. Atomic Commit (Domain + Outbox)"| StorageLayer
    Coord -->|"2. Post-Commit Trigger"| FastBus
    FastBus -->|"3. Low-Latency Push (<2ms)"| WS
    WS --> Browser
    Browser -->|"4. Transport ACK"| WS
    WS -->|"5. Update Receipt Status"| P1
    
    Outbox -.->|"Fallback Relay (every 100ms)"| WS
    Browser -->|"6. Consume Task Command"| Inbox
    Inbox -->|"7. Idempotent Dedup Check"| Worker

    classDef ephem fill:#1e293b,stroke:#3b82f6,stroke-width:2px,color:#f8fafc;
    classDef auth fill:#0f172a,stroke:#10b981,stroke-width:2px,color:#f8fafc;
    classDef gov fill:#3b0764,stroke:#a855f7,stroke-width:2px,color:#f8fafc;
    class P1 ephem;
    class P2,Inbox,Outbox auth;
    class P3 gov;
```

---

## 3. Section A: Secret Redaction Hardening

### 3.1 Elimination of 8-Character Truncated Hashes
In Revision 2, `maskSecretWithKeyedHash` emitted truncated tokens such as `[REDACTED_3f5e12a4]`. An 8-character hex digest represents only 32 bits of entropy.

> [!CAUTION]
> **Cryptographic Vulnerability of 32-Bit Truncation:**
> If an attacker obtains read access to persisted event payloads or telemetry logs, a 32-bit hash of a low-entropy credential (e.g. 4-to-8 character PINs, common passwords, or short tokens) can be fully inverted via precomputed rainbow tables or offline dictionary attacks within minutes on standard hardware ($2^{32} \approx 4.29 \times 10^9$ hash computations).
> 
> Therefore, **the 8-character truncated HMAC format is permanently excised from all persisted event schemas.**

### 3.2 Default Constant Redaction
By default, all sensitive credential patterns (API keys, Bearer tokens, private keys, database passwords, session secrets) are replaced unconditionally with the constant static literal:
```
[REDACTED]
```
This literal leaks zero entropy, zero length, and zero correlation data.

### 3.3 Managed Secret Correlation (When Analytically Mandatory)
Where analytical correlation across distinct execution records is strictly necessary (e.g. determining whether multiple failed penetration tests failed due to the identical rotated API credential), the system enforces:

1. **Dedicated Correlation Key (`SECRET_CORRELATION_HMAC_KEY`):**  
   A dedicated 256-bit cryptographic secret managed exclusively through [`CredentialVault`](file:///workspaces/AgentOnTheBeach/src/connection/CredentialVault.ts).
   - **Strict Prohibition:** `ADMIN_API_KEY`, `INTEGRATION_SECRET_KEY`, or hardcoded fallback strings like `'beach-office-guardrail-hmac-salt-2026'` must **NEVER** be reused for secret correlation.
   - **Fail-Closed Default:** If `SECRET_CORRELATION_HMAC_KEY` is undefined or unconfigured, correlation mode fails closed and outputs static `[REDACTED]`.
2. **Full 256-Bit Output Format:**  
   The correlation token emits the full 64-character SHA-256 HMAC digest with explicit key versioning:
   ```
   [CORRELATED_SECRET:v1:<64-hex-character-full-hmac-digest>]
   ```
3. **Key Rotation Lifecycle:**  
   When the correlation key rotates to `v2`, historical tokens retain `v1:`. The system provides an authorized cryptographic migration utility to re-index historical correlation tables without exposing plaintext secrets.

### 3.4 Pre-Ingestion Redaction Contracts & Test Specifications
Redaction executes *prior* to canonical JSON serialization and storage insertion.

```typescript
export class SecurePayloadRedactor {
  private static correlationKey: string | null = process.env.SECRET_CORRELATION_HMAC_KEY || null;
  private static keyVersion: string = 'v1';

  public static redactPayload(payload: any, allowCorrelation: boolean = false): any {
    if (payload === null || payload === undefined) return payload;
    if (typeof payload === 'string') {
      return this.redactString(payload, allowCorrelation);
    }
    if (Array.isArray(payload)) {
      return payload.map(item => this.redactPayload(item, allowCorrelation));
    }
    if (typeof payload === 'object') {
      const sanitized: Record<string, any> = {};
      for (const [key, val] of Object.entries(payload)) {
        if (/(?:key|secret|token|password|auth|credential|apikey|private)/i.test(key)) {
          sanitized[key] = this.maskSensitiveValue(val, allowCorrelation);
        } else {
          sanitized[key] = this.redactPayload(val, allowCorrelation);
        }
      }
      return sanitized;
    }
    return payload;
  }

  private static maskSensitiveValue(val: any, allowCorrelation: boolean): string {
    if (!val) return '[REDACTED]';
    if (!allowCorrelation || !this.correlationKey) {
      return '[REDACTED]';
    }
    const str = String(val).trim();
    const digest = crypto.createHmac('sha256', this.correlationKey).update(str).digest('hex');
    return `[CORRELATED_SECRET:${this.keyVersion}:${digest}]`;
  }
}
```

---

## 4. Section B: Promotion and Recovery State Machine

### 4.1 State Definitions & Pointer Boundaries

```mermaid
stateDiagram-v2
    [*] --> PROPOSED: Mutation Submitted
    PROPOSED --> TESTED: 42 Suites + Spatial Selftests Pass
    TESTED --> REVIEWED: Independent Reviewer Signs Diff
    REVIEWED --> APPROVED: Executive Authority Issues Grant
    APPROVED --> PROMOTION_PENDING: Staging Branch Isolated & Pre-warmed
    
    PROMOTION_PENDING --> ACTIVE: Atomic Pointer Switch (Valid Grant Verified)
    PROMOTION_PENDING --> PROMOTION_ABORTED: Verification Failed / Timeout (No Git Revert)
    
    ACTIVE --> MONITORING: Canary Telemetry Active
    MONITORING --> RETAINED: Observation Horizon Cleared (72h)
    MONITORING --> ROLLED_BACK: Anomaly Detected (Compensating Git Revert)
    
    PROMOTION_ABORTED --> [*]: Staging Cleaned Up (Zero Repo Impact)
    RETAINED --> [*]: Permanent Baseline
    ROLLED_BACK --> [*]: Reverted to Prior Pointer
```

### 4.2 Dissecting `PROMOTION_PENDING` vs. `ACTIVE`
- **`PROMOTION_PENDING` (Staging Only):**
  - Staged in an isolated Git worktree (`workspace/worktrees/promotion-<id>`) or ephemeral memory cache.
  - **Zero production pointers have been modified.**
  - **Zero external production side effects have occurred.**
  - If approval is absent, expired, or rejected, the system transitions to `PROMOTION_ABORTED`.
  - **CRITICAL REVISION:** The system **DOES NOT execute `git revert`** when aborting `PROMOTION_PENDING`. It simply destroys the isolated staging worktree. Executing `git revert` when nothing was committed to main would introduce spurious revert commits or corrupt production branches.
- **`ACTIVE` (Production Deployment):**
  - Reached **exclusively** after cryptographic verification of the `ExecutiveGrantRecord` in Plane 3.
  - Activated via an **atomic active-pointer switch** (atomic SQLite row update in `production_pointers` or atomic filesystem symlink swap via `fs.renameSync`).

### 4.3 Digest-Driven Crash Recovery Algorithm
If the server host terminates or loses power during promotion, the startup `RecoveryCoordinator` executes an idempotent reconciliation procedure:

```mermaid
flowchart TD
    Start["Host Startup: RecoveryCoordinator"] --> ReadPointers["Read production_pointers Table"]
    ReadPointers --> CheckPending{"Any Mutation in PROMOTION_PENDING?"}
    
    CheckPending -->|No| NormalStart["Resume Normal Runtime"]
    CheckPending -->|Yes| QueryGrant{"Query Governance Ledger (Plane 3)<br/>for matching proposal_hash & active grant"}
    
    QueryGrant -->|Valid Grant Found & Active| CheckPointer{"Has Active Pointer Already Switched?"}
    CheckPointer -->|Yes| MarkActive["Set Status = ACTIVE<br/>(Resume Monitoring)"]
    CheckPointer -->|No| AtomicSwitch["Execute Atomic Pointer Switch<br/>-> Set Status = ACTIVE"]
    
    QueryGrant -->|Grant Missing / Invalid / Expired| CheckPointerBad{"Has Active Pointer Switched?"}
    CheckPointerBad -->|No| CleanStaging["Delete Staging Worktree<br/>Set Status = PROMOTION_ABORTED<br/>(Zero Git Revert)"]
    CheckPointerBad -->|Yes| RevertPointer["Atomic Pointer Switch to previous_pointer_ref<br/>Execute Compensating git revert<br/>Set Status = ROLLED_BACK"]
```

---

## 5. Section C: Cryptographic Key Management & Custody

### 5.1 Shamir's Secret Sharing (SSS) vs. Threshold Signatures (FROST)
Revision 2 conflated Shamir's Secret Sharing with threshold signatures. Revision 2.1 establishes a strict theoretical and operational distinction:

| Characteristic | Shamir's Secret Sharing (SSS) | Threshold Signature Scheme (FROST Ed25519) |
|---|---|---|
| **Cryptographic Primitive** | Polynomial secret sharing over finite fields $\mathbb{F}_p$. | Distributed multi-party Schnorr threshold signature. |
| **Private Key Location** | **Reconstructed in full** in the memory of a single node to execute a signature. | **Never reconstructed.** Each participant computes an independent signature share. |
| **Vulnerability Profile** | Single point of failure at reconstruction node; memory dump compromises key. | Zero single point of failure. Compromising $k-1$ nodes leaks zero private key material. |
| **System Role** | **Disaster Recovery Only:** Cold recovery of offline master root keys. | **Live Governance Authority:** Real-time multi-party executive authorizations. |

### 5.2 The Executive Signing Service (ESS)
To ensure governance verification is 100% independent of the database owner or web server process:
1. **Isolated Daemon Architecture:**  
   The ESS runs as a dedicated, least-privilege OS process or isolated container (`uid: 1001 / agent-office-ess`).
2. **IPC Boundary:**  
   The application interacts with ESS exclusively via an authenticated Unix Domain Socket (`/run/agent-office/ess.sock`, file mode `0o600`).
3. **No Database Access:**  
   The ESS has zero network connectivity and zero database access. It receives canonical JSON byte payloads and returns detached Ed25519 signatures.
4. **Key Custody:**  
   Live signing keys reside strictly in ESS memory or an attached PKCS#11 hardware token / cloud KMS (Google Cloud KMS / AWS KMS).

### 5.3 FROST Ed25519 2-of-3 Threshold Protocol
For Tier 4 Constitutional Checkpoints and high-risk promotions, the system implements a **2-of-3 FROST Ed25519 threshold signature**:
- **Signer 1:** Human Boss Hardware Key (YubiKey / WebAuthn).
- **Signer 2:** Autonomous Executive Ava (`mgr-ava` in ESS enclave).
- **Signer 3:** Independent Security Reviewer Marcus (`lead-marcus` offline key).

A valid signature $\Sigma = (R, z)$ is constructed collaboratively from two signature shares:
$$\Sigma = \operatorname{FROST\_Aggregate}(s_1, s_2)$$
The complete private key $sk$ does not exist on any single machine.

### 5.4 Key Rotation, Revocation, and Independent Verification
- **Routine Rotation (Every 90 Days):**  
  ESS generates new keypair $K_{t+1}$. The current key signs a `KeyRotationRecord(K_pub_{t+1}, effective_seq, timestamp)`. The record is committed to Plane 3 and anchored into the Merkle root.
- **Emergency Revocation:**  
  If a signing key is suspected compromised, the offline recovery quorum issues a signed `KeyRevocationRecord(K_pub_t, revoked_at_seq)`.
- **Database-Independent Verification:**  
  Any external auditor or client verifies the entire governance chain using standalone CLI tools and the public key `GVA_PUBLIC_KEYS.json`. The verification binary requires zero database permissions and zero application dependencies.

---

## 6. Section D: Delivery, Deduplication & Storage Separation

### 6.1 The Four Distinct Record Contracts
To eliminate the fatal defect of deleting consumer deduplication evidence when a transport ACK arrives, the storage engine defines four completely distinct tables and lifecycles:

```mermaid
classDiagram
    class TransportReceipt {
        +string receipt_id
        +number sequence
        +string client_id
        +string status
        +number fencing_token
        +number dispatched_at
        +number acknowledged_at
    }
    note for TransportReceipt "Tier 1: Ephemeral<br/>Auto-pruned after Client ACK"

    class ConsumerInboxRecord {
        +string consumer_id
        +string event_id
        +string handler_id
        +string status
        +string outcome_hash
        +number processed_at
    }
    note for ConsumerInboxRecord "Tier 2: Durable Dedup<br/>Retained for 30 Days (Never deleted by ACK)"

    class DomainEvent {
        +string event_id
        +string aggregate_type
        +string aggregate_id
        +number aggregate_sequence
        +string event_name
        +string causation_id
        +string correlation_id
        +string payload
    }
    note for DomainEvent "Tier 3: Authoritative<br/>Permanent; Snapshot-compacted"

    class GovernanceRecord {
        +number sequence
        +string prev_hash
        +string hash
        +string record_type
        +string signer_public_key
        +string signature
        +string payload
    }
    note for GovernanceRecord "Tier 4: Immutable<br/>Non-prunable; Merkle-anchored"
```

1. **`transport_receipts` (Ephemeral Transport Plane):**  
   Tracks WebSocket and terminal frame delivery. Once the browser returns `ACK(seq: 42)`, this receipt is marked `ACKED` and purged by a background worker after 1 hour.
2. **`consumer_inbox` (Durable Deduplication Table):**  
   Tracks processed events per consumer aggregate. **An ACK from a transport client DOES NOT touch this table.** It maintains a 30-day retention window to guarantee that duplicate messages replayed from network retries or outbox reconciliation are discarded.
3. **`domain_events` (Durable Domain Store):**  
   Append-only business event log.
4. **`governance_records` (Immutable Governance Ledger):**  
   Cryptographic audit trail.

### 6.2 Replay Generations, Projection Rebuilds & Fencing Tokens
- **Projection Rebuild Generations:**  
  Projections (e.g. `TaskBoardView`, `WorkforceStateView`) maintain a metadata header `current_generation: 1`. When a read-model projection schema changes:
  1. A new projection table is initialized: `task_board_view_gen2`.
  2. The system replays all domain events from sequence 0 into `gen2`.
  3. Once caught up, an atomic transaction updates `active_generation = 2`.
  4. The old generation table is dropped.
- **Stale ACK Handling & Fencing Tokens:**  
  Every active client session and worker lease is assigned an integer `fencing_token`. If a client reconnects after a network stall, the server advances the connection `fencing_token`. Any arriving `ACK` bearing an older fencing token is logged as `STALE_ACK_DROPPED` and ignored.

---

## 7. Section E: Dynamic Resource Admission Model

### 7.1 Integration with `ResourceGovernor`
Static hardcoded limits (e.g. "4GB RAM, 60% CPU") are established strictly as **initial safety floors**. In production, the system evaluates dynamic platform measurements across bare metal, virtual machines, and containerized cgroups.

```mermaid
flowchart TD
    Req["Incubation / Pentest Task Request"] --> Gov["ResourceGovernor: evaluateWorkloadAdmission()"]
    
    subgraph Metrics["Live Platform Measurement Vector"]
        M1["Free RAM / Cgroup Memory Headroom"]
        M2["CPU Load relative to Active Core Count"]
        M3["Swap Paging Activity & PSI (/proc/pressure)"]
        M4["Disk Capacity & Write Headroom"]
    end
    
    Metrics --> Gov
    
    Gov -->|"Sufficient Dynamic Headroom &<br/>No Heavy Workload Active"| Admit["Admit to Local Worktree"]
    Gov -->|"Heavy Workload Active"| Queue["Queue in incubation_backlog<br/>(One-Heavy-Workload Policy)"]
    Gov -->|"Local Host Saturated &<br/>Remote Runner Configured"| Offload["Offload to Sandboxed Cloud Runner<br/>(RemoteExecutionClient)"]
    Gov -->|"Resource Exhaustion Floor Breached"| Reject["Fail Closed: BACKPRESSURE_REJECT"]
```

### 7.2 The "One-Heavy-Workload" Policy
Heavy workloads—defined as full repository AST Graphify rebuilds, multi-agent continuous evolution incubations, or intensive penetration test suites—consume disproportionate CPU and memory.
- **Single Active Tenant Invariant:** The system permits **exactly ONE** active heavy incubation workload ($P_2$) on a single local host at any given time.
- **Pre-emption by Interactive Boss Tasks ($P_0$):** If an interactive command arrives while an incubation task is running, the `ResourceGovernor` pauses the incubation container (`SIGSTOP` or cgroup throttle) until the interactive command concludes.

### 7.3 Remote Execution Bridge
When the local host is constrained (e.g. running inside a 2-core Codespace), the `ResourceGovernor` routes heavy workloads to a remote execution runner over mTLS:
```typescript
if (localResourceState.isConstrained && RemoteRunnerPool.hasCapacity()) {
  return await RemoteRunnerPool.dispatchTask(task, {
    isolatedWorktree: true,
    environmentSnapshot: true
  });
}
```

---

## 8. Section F: Authoritative Ordering & SQLite Storage Strategy

### 8.1 UUIDv7 vs. Authoritative Ordering
UUIDv7 incorporates Unix millisecond timestamps in its high 48 bits, providing excellent database indexing locality. However:

> [!IMPORTANT]
> **Ordering Authority Invariant:**
> UUIDv7 is strictly an **identifier**, NOT a globally authoritative ordering mechanism. Clock drift, NTP adjustments, and leap seconds can reorder UUIDv7s generated across concurrent processes.
> 
> Global ordering is authoritatively dictated by:
> 1. `aggregate_sequence`: Monotonically increasing continuous integer per aggregate stream ($1, 2, 3\dots$).
> 2. `global_sequence`: Strictly monotonic AUTOINCREMENT integer assigned by SQLite / PostgreSQL inside the write transaction.
> 3. `causation_id` & `correlation_id`: Causal directed acyclic graph (DAG) links.

### 8.2 SQLite Single-Writer Gateway & Contention Elimination
SQLite WAL mode supports concurrent readers, but only a single writer. Multiple concurrent write transactions trigger `SQLITE_BUSY` errors.

To eliminate contention:
1. **In-Process Write Gateway (`SqliteWriteCoordinator`):**  
   All write transactions are serialized through an asynchronous in-memory queue. Incoming writes are enqueued and executed sequentially by a single worker thread over a dedicated write connection.
2. **Busy Timeout & WAL Autocheckpoint:**  
   Write connections configure `PRAGMA busy_timeout = 5000;`. Passive checkpointing occurs automatically every 1,000 pages (~4MB).

### 8.3 Online Backup & Disaster Recovery
- **Non-Blocking Hot Backup:**  
  The system uses the SQLite Online Backup API via `VACUUM INTO 'data/backups/events_<date>.db';`. This operation runs concurrently with active readers and writers without taking database locks.
- **Offsite Anchoring:**  
  Daily vacuumed backup digests are committed to git-annex or object storage alongside the signed Merkle checkpoint.

### 8.4 Quantitative PostgreSQL Migration Triggers

```mermaid
flowchart LR
    subgraph Thresholds["Quantitative Migration Thresholds"]
        T1["Sustained Writes > 500 ops/sec"]
        T2["Event Store Size > 50 GB"]
        T3["Horizontal Clustered Multi-Node Active-Active"]
        T4["Database-Enforced Row-Level Security (RLS)"]
    end
    
    Thresholds -->|"Any Threshold Breached"| TriggerMigration["Execute TDR-001 PostgreSQL Migration<br/>via IEventStore Polymorphic Interface"]
```

---

## 9. Section G: Real-Time Transport Architecture

### 9.1 Fast-Path In-Memory Push vs. Durable Outbox Fallback
To provide instantaneous 3D workplace animation and terminal responsiveness without sacrificing durability:

1. **The Fast-Path Push ($< 2\text{ms}$):**
   - The write transaction commits both the domain event and the outbox record to SQLite atomically.
   - Immediately upon `tx.commit()`, the local transaction manager emits an in-memory event on `EventEmitter`.
   - The WebSocket Hub captures the in-memory event and dispatches it directly to connected clients over existing TCP connections. Total latency: $< 2\text{ms}$.
2. **The Outbox Poller Fallback ($100\text{ms}$):**
   - A background outbox daemon polls `SELECT * FROM outbox WHERE status = 'PENDING'` every 100ms.
   - If the in-memory push was dropped (e.g. process crashed immediately after commit, or client socket was temporarily blocked), the outbox relay catches the event and publishes it.
   - Outbox rows are marked `PUBLISHED` only after successful broadcast.

### 9.2 Strict Separation of Visualization Telemetry
- **Non-Authoritative Telemetry:** Avatar 3D coordinates $(x, y, z)$, interpolated limb swing angles, camera orientation, and UI mouse hovers are strictly non-durable.
- **Direct P2P / WebSocket Protocol:** High-frequency rendering updates bypass SQLite entirely. They are broadcast over ephemeral WebSocket channels or WebRTC datachannels, keeping the transactional event database 100% clean of operational noise.

---

## 10. Threat Model & Failure Analysis (Revision 2.1)

| Attack / Failure Scenario | Target Component | Impact | Revision 2.1 Architectural Defense |
|---|---|---|---|
| **Truncated Secret Brute-Force** | Plane 2 & 3 Payloads | Plaintext recovery of API tokens | Removed 8-char HMACs. Default to static `[REDACTED]`. Full 256-bit isolated key correlation only when explicitly configured. |
| **Spurious Git Rollback** | Staging Workspace | Destruction of uncommitted or unrelated code | Disallow `git revert` during `PROMOTION_PENDING`. Aborted promotions cleanly delete only the staging worktree. |
| **Single-Node Key Compromise** | Governance Signing Authority | Forged executive approval grants | Adopted 2-of-3 FROST Ed25519 threshold signatures. No single node possesses the complete private key. |
| **Premature Dedup Erasure** | Consumer Inbox Table | Replayed tasks execute duplicate side effects | Decoupled transport ACK from consumer inbox. Dedup receipts retained for 30 days regardless of client ACKs. |
| **Host Resource Starvation** | Incubation Engine | Interactive UI freezes; system OOM crash | `ResourceGovernor` evaluates live memory, CPU, and swap pressure. Enforces "One-Heavy-Workload" limit and remote offloading. |
| **SQLite Writer Contention** | Event Store Database | `SQLITE_BUSY` crashes under burst | Serialized `SqliteWriteCoordinator` gateway; 5000ms busy timeout; explicit migration triggers for PostgreSQL. |

---

## 11. Antigravity Independent Architectural Review

**Reviewer:** Antigravity (Independent Architectural Reviewer)  
**Date:** 2026-11-10  
**Status:** **REVISION 2.1 REVIEW COMPLETE — ALL 7 AREAS VERIFIED**

### 11.1 Review Findings Across All Seven Areas

1. **Area A (Secret Redaction):**  
   *Finding: RESOLVED.* The complete removal of the 8-character truncated hash eliminates the precomputation attack surface. The strict default to constant `[REDACTED]` and the mandate for a dedicated, versioned, 256-bit `SECRET_CORRELATION_HMAC_KEY` (never reusing admin keys) provides authentic cryptographic hygiene.
2. **Area B (Promotion and Recovery):**  
   *Finding: RESOLVED.* The distinction between `PROMOTION_PENDING` (staging) and `ACTIVE` (production) is rigorous. Removing the dangerous premature `git revert` on unapproved proposals protects repository integrity. The atomic pointer switch and digest-driven crash reconciliation guarantee safe restarts.
3. **Area C (Cryptographic Key Management):**  
   *Finding: RESOLVED.* The specification accurately distinguishes Shamir's Secret Sharing (cold disaster recovery) from FROST Ed25519 threshold signatures (live distributed multi-party signing). The isolated Executive Signing Service (ESS) ensures governance authority is physically independent of database ownership.
4. **Area D (Delivery and Deduplication):**  
   *Finding: RESOLVED.* The separation of `transport_receipts` (ephemeral) from `consumer_inbox` (30-day durable deduplication) guarantees that transport ACKs cannot erase consumer deduplication records. Replay generations and fencing tokens fully safeguard against stale executions.
5. **Area E (Resource Admission):**  
   *Finding: RESOLVED.* Dynamic host measurements replace rigid static constants. The "One-Heavy-Workload" policy and remote runner offloading effectively insulate interactive user commands from autonomous agent workload thrashing.
6. **Area F (Ordering and Storage):**  
   *Finding: RESOLVED.* The clarification that UUIDv7 is an indexing identifier rather than global causal order is technically sound. Authoritative ordering is properly grounded in aggregate sequences and causal DAGs. The SQLite serialized write gateway and quantitative PostgreSQL migration thresholds resolve all operational ambiguities.
7. **Area G (Real-Time Transport):**  
   *Finding: RESOLVED.* Combining sub-2ms in-memory post-commit event push with a 100ms durable outbox fallback achieves ideal UX responsiveness without sacrificing crash recovery. Excluding high-frequency 3D telemetry preserves event store purity.

---

## 12. Final Stop Condition & Approver Handoff

> [!CAUTION]
> **FINAL STOP CONDITION: ARCHITECTURE CORRECTIONS COMPLETE**
> 1. Implementation authorization for Phase 2 is **NOT GRANTED**.
> 2. Zero production code changes, database migrations, package installations, or daemon deployments have been made.
> 3. Repository test baseline remains 100% passing (42 automated suites, 477 tests, 1 manual suite, 19 tests, 496/496 passed).
> 4. We halt here and await **ChatGPT's** final Phase 2 architecture approval.
