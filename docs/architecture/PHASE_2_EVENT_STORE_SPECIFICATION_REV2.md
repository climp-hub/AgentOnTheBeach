# Phase 2 Architecture Specification (Revision 2)
## Transactional Event Store, Durable Delivery Receipts & Tamper-Evident Governance Ledger

**Project:** Agent on the Beach  
**Repository:** `climp-hub/AgentOnTheBeach`  
**Branch:** `feature/agent-office-workplace-overhaul`  
**Baseline Git SHA:** `d583a004106672fb0e6923b004a0095be2c45973`  
**Architecture Approver:** ChatGPT  
**Primary Engineer:** Claude Code  
**Independent Reviewer:** Antigravity  
**Phase:** 2 — Design Only  
**Implementation Authorization:** NOT GRANTED (Design Specification Only)

---

## 1. Executive Summary & Revision Scope

### 1.1 Context and Evolution
This specification constitutes **Revision 2** of the Phase 2 Architecture for Agent on the Beach. It supersedes and refines the preliminary reference adoption notes in [`docs/reference-adoption/IMPLEMENTATION_ROADMAP.md`](file:///workspaces/AgentOnTheBeach/docs/reference-adoption/IMPLEMENTATION_ROADMAP.md) and [`docs/reference-adoption/INTEGRATION_ARCHITECTURE.md`](file:///workspaces/AgentOnTheBeach/docs/reference-adoption/INTEGRATION_ARCHITECTURE.md).

The objective is to establish an enterprise-grade, crash-resilient event architecture that unifies:
1. **Durable event sourcing** for agent tasks and state transitions.
2. **Durable delivery receipts** for reliable, disconnect-tolerant WebSocket and terminal streaming.
3. **A tamper-evident, cryptographically verifiable governance ledger** for constitutional policies, executive grants, and autonomous mutation promotions.

### 1.2 Boundary Conditions & Design Freeze
- **Design Only:** No production code modifications, database migrations, package installations, or daemon deployments are authorized during this design review.
- **Node.js / TypeScript Baseline:** The core application architecture remains strictly built on Node.js 20+ and TypeScript 5+. Python 3.12 aggregate classes are rejected as a core runtime requirement.
- **Preservation of Living Data and Invariants:** Physical database records in `data/`, test fixture isolation (`AGENT_DATA_DIR`), security boundaries (`ScopeValidator`, `ToolExecutionCoordinator`), and reviewer independence (`author !== reviewer`) remain inviolable.
- **Explicit Stop Condition:** This document is submitted for architectural review by ChatGPT. Zero implementation work shall commence until explicit, written authorization is granted.

---

## 2. System Architecture & Dual-Layer Event Model

### 2.1 The Three-Plane Architecture
To resolve the conflation of transient transport telemetry with permanent governance audits, the system segregates all event flows into three distinct planes across two physical layers:

```mermaid
flowchart TD
    subgraph Layer1["Layer 1: Ephemeral Transport Layer"]
        P1["Plane 1: Ephemeral Transport Plane<br/>(Delivery Receipts, WS Acks, PTY Chunks, Heartbeats)"]
    end

    subgraph Layer2["Layer 2: Authoritative Transactional Layer"]
        P2["Plane 2: Durable Domain Event Plane<br/>(Task State, Role Changes, Skill Registrations)"]
        P3["Plane 3: Immutable Governance Ledger<br/>(Executive Grants, Review Verdicts, Mutation Promotions)"]
    end

    P1 -.->|Outbox Relay / Resync| P2
    P2 <-->|Cross-Plane Consistency & Sagas| P3

    classDef l1 fill:#1e293b,stroke:#3b82f6,stroke-width:2px,color:#f8fafc;
    classDef l2 fill:#0f172a,stroke:#10b981,stroke-width:2px,color:#f8fafc;
    class Layer1 l1;
    class Layer2 l2;
```

1. **Plane 1 — Ephemeral Transport Plane:**
   - **Scope:** Real-time WebSocket frames, client subscriptions, interactive PTY terminal chunks, UI layout updates, and delivery acknowledgments.
   - **Storage:** In-memory circular ring buffer backed by ephemeral SQLite or memory-mapped storage with strict bounded retention (max 1,000 receipts or 24-hour TTL).
   - **Pruning:** Automatically purged once positively acknowledged by the connected client.
2. **Plane 2 — Durable Domain Event Plane:**
   - **Scope:** Authoritative business facts and aggregate state changes (Task assigned, subtask completed, employee hired, skill activated).
   - **Storage:** Transactional storage (SQLite WAL mode or PostgreSQL), append-only, indexed by `aggregate_id` and `aggregate_sequence`.
   - **Compaction:** Retained across system restarts; pruned exclusively through point-in-time state snapshots and verified compaction events, never by naive byte truncation.
3. **Plane 3 — Immutable Governance Ledger:**
   - **Scope:** Constitutional security decisions, executive HMAC/Ed25519 authorization grants (`boss-user`, `mgr-ava`), independent QA review verdicts, tool execution audits, and evolutionary mutation promotions.
   - **Storage:** Non-prunable append-only ledger featuring a cryptographic hash chain, asymmetric checkpoint signatures, and external immutable anchoring. Excluded from snapshot compaction.

### 2.2 End-to-End Event Flow
The following sequence illustrates the interaction between execution, domain events, outbox relay, and client delivery:

```mermaid
sequenceDiagram
    autonumber
    participant Agent as Worker / Tool Service
    participant Coord as ToolExecutionCoordinator
    participant Store as Transactional Event Store
    participant Outbox as Transactional Outbox
    participant Relay as Outbox Relay Daemon
    participant WS as WebSocket Hub
    participant Client as Web Client / Browser

    Agent->>Coord: execute(toolParams)
    Coord->>Coord: Step 1-8: Auth, Role, Scope, Guardrails
    Coord->>Store: BEGIN TRANSACTION
    Coord->>Store: INSERT domain_events (ToolExecutedEvent)
    Coord->>Outbox: INSERT outbox (event_id, payload, status='PENDING')
    Coord->>Store: COMMIT TRANSACTION
    Coord-->>Agent: ToolExecutionRecord

    loop Asynchronous Outbox Poller
        Relay->>Outbox: SELECT WHERE status='PENDING' ORDER BY id LIMIT 50
        Relay->>WS: broadcast(event)
        WS->>Client: Send Frame (seq: 42, event)
        Client-->>WS: ACK (seq: 42)
        WS->>Store: INSERT delivery_receipts (seq: 42, client_id, status='ACKED')
        Relay->>Outbox: UPDATE outbox SET status='PUBLISHED' WHERE id=...
    end
```

---

## 3. Trust & Governance Ledger Architecture

### 3.1 The Fallacy of Database Triggers as WORM Storage
Previous preliminary drafts suggested using SQLite `BEFORE UPDATE` or `BEFORE DELETE` triggers raising exceptions (`RAISE(ABORT, 'immutable')`) to simulate Write-Once-Read-Many (WORM) storage.

> [!WARNING]
> **Trigger Limitations in Application Architecture:**
> 1. **Identity Conflation:** Triggers execute inside the database engine under the connection's ambient credentials. Any process possessing write privileges to the database file (or running as the Node.js process user) can issue `DROP TRIGGER`, `ALTER TABLE`, or directly modify SQLite pages via raw file I/O.
> 2. **Superuser Bypass:** In PostgreSQL, triggers are trivially defeated by `ALTER TABLE ... DISABLE TRIGGER ALL` or direct `DELETE` by table owners and superusers.
> 3. **Non-Repudiation Failure:** A database trigger does not produce cryptographic proof of who authored the record. It cannot prove whether data was altered in transit or modified by a compromised database process.
> 
> Therefore, **database triggers alone are emphatically NOT WORM storage**. Genuine tamper evidence requires cryptographic chaining, asymmetric signatures, and external anchoring.

### 3.2 Separation of Database Write Authority vs. Governance Verification Authority
To achieve genuine defense-in-depth, the architecture enforces strict separation of concerns:
- **Application Writer Authority:** The Node.js application service holds credentials only to `INSERT` into the governance table. It holds zero authority to sign governance checkpoints or issue executive grants.
- **Governance Verification Authority (GVA):** A dedicated, isolated authority (held by the Human Boss executive key or an isolated enclave) possesses the asymmetric private key (Ed25519) required to sign checkpoints, authorize constitutional changes, and approve evolutionary promotions.
- **Independent Verification:** Any auditor, independent reviewer (`lead-marcus`), or external client can verify the integrity of the ledger using the GVA public key without requiring database credentials or write access.

### 3.3 Canonical Event Serialization (RFC 8785 / JCS)
Cryptographic hashing requires deterministic, bit-exact byte serialization. Standard `JSON.stringify()` is non-deterministic regarding key ordering, Unicode normalization, whitespace, and numerical formatting.

The Governance Ledger implements **RFC 8785 (JSON Canonicalization Scheme - JCS)**:
1. Object keys are lexicographically sorted by UTF-16 code units.
2. No unnecessary whitespace is emitted between tokens.
3. Floating-point numbers are formatted according to ECMAScript standard specifications.
4. Strings are encoded strictly in UTF-8 with canonical escaping.

```typescript
export function canonicalizeJson(value: any): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map(canonicalizeJson).join(',') + ']';
  }
  const keys = Object.keys(value).sort();
  return '{' + keys.map(k => `${JSON.stringify(k)}:${canonicalizeJson(value[k])}`).join(',') + '}';
}
```

### 3.4 Cryptographic Hash Chaining
Every governance record $R_i$ contains a cryptographic SHA-256 hash that commits to the entire preceding history:

$$H_0 = \text{SHA-256}(\text{"GENESIS\_AGENT\_OFFICE\_BEACH\_2026"} \parallel \text{BaselineCommitSHA})$$

$$H_i = \text{SHA-256}\left(H_{i-1} \parallel \text{CanonicalJCS}(R_i)\right)$$

Where $R_i$ excludes the computed `hash` field itself. If any historical record is modified, deleted, or reordered, all subsequent hashes in the chain become invalid.

### 3.5 Asymmetric Checkpoint Signing & Merkle Tree Sealing
To guarantee verifiable non-repudiation:
1. **Batch Merkle Tree:** Every $N$ governance records (e.g. 100 records) or at periodic time horizons (e.g. hourly), the engine constructs a binary Merkle tree over the canonical record hashes:
   
$$M_{\text{root}} = \operatorname{MerkleRoot}(H_k, H_{k+1}, \dots, H_{k+N})$$

2. **Asymmetric Checkpoint Record:** The Governance Verification Authority signs the Merkle root and the chain head hash using Ed25519:
   
$$\Sigma_{\text{checkpoint}} = \operatorname{Ed25519Sign}\left(K_{\text{priv}}^{\text{GVA}}, H_{k+N} \parallel M_{\text{root}} \parallel \text{checkpointSequence}\right)$$

3. **External Immutable Anchoring:** The signed checkpoint $\Sigma_{\text{checkpoint}}$ is published to an external immutable medium:
   - Stored as a cryptographically signed Git commit tag (`git tag -s checkpoint-<seq>`).
   - Published to an RFC 3161 compliant Timestamp Authority (TSA) or transparency log (Sigstore Rekor).
   - Once anchored externally, even an attacker with complete root access to the database host cannot rewrite history without detection.

### 3.6 Signing-Key Rotation & Emergency Recovery
- **Scheduled Key Rotation:**
  1. The existing private key signs a `KeyRotationGovernanceRecord` containing the new public key, effective block sequence number, and expiration timestamp.
  2. The rotation record is appended to the ledger and sealed into the next Merkle checkpoint.
  3. Verifiers accept signatures from the new key strictly for sequence numbers greater than or equal to the rotation threshold.
- **Emergency Compromise / Recovery:**
  - A pre-generated M-of-N threshold recovery scheme (Shamir's Secret Sharing, 3-of-5 threshold held by Executive Boss, Security Lead Marcus, and an offline cold key) is established during initialization.
  - Revocation of a compromised key requires 3 valid signature shares to publish a `KeyRevocationEvent` directly to the external anchor.

---

## 4. Cross-Plane Consistency & Recovery Design

### 4.1 Physical Separation without Distributed 2PC
Because Plane 1 (Transport), Plane 2 (Domain Events), and Plane 3 (Governance) have different storage requirements and lifecycles, they may reside in separate tables or databases. The system avoids distributed two-phase commit (2PC)—which introduces severe availability bottlenecks and deadlocks—by implementing the **Transactional Outbox Pattern** combined with **Stateful Sagas and Idempotent Reconciliation**.

```mermaid
flowchart LR
    subgraph TransactionalBoundary["Local Database Transaction"]
        Mutation["Domain Mutation<br/>(Task / Role State)"]
        Outbox["Outbox Table<br/>(status='PENDING')"]
        Mutation ---|Atomic Local Commit| Outbox
    end

    Outbox Relay["Asynchronous Outbox Relay"] -->|"At-Least-Once Dispatch"| Transport["Transport Plane<br/>(WebSocket Bus)"]
    Outbox Relay -->|"Signed Approval Verification"| Governance["Governance Ledger<br/>(Merkle Chain)"]
```

### 4.2 The `PROMOTION_PENDING` State Boundary
When an autonomous mutation (e.g. self-improving prompt, skill registration, code modification) is executed, it is subject to a strict cross-plane consistency constraint:

> [!IMPORTANT]
> **Constitutional Gate Invariant:**
> A mutation must **NEVER** enter the `ACTIVE` state in the Domain Plane until its corresponding cryptographic approval grant has been verified in the Governance Ledger.

To enforce this, mutations advance through a staged lifecycle where the boundary between staging and production is locked by `PROMOTION_PENDING`:

```mermaid
stateDiagram-v2
    [*] --> PROPOSED: Agent Submits Mutation
    PROPOSED --> TESTED: Sandboxed Invariant Tests Pass
    TESTED --> REVIEWED: Independent Reviewer Signs Diff
    REVIEWED --> APPROVED: Executive Boss Signs Grant
    APPROVED --> PROMOTION_PENDING: Promotion Coordinator Initiates
    PROMOTION_PENDING --> ACTIVE: Governance Evidence Verified
    PROMOTION_PENDING --> ROLLED_BACK: Verification Failure / Timeout
    ACTIVE --> MONITORING: Canary Telemetry Active
    MONITORING --> RETAINED: Observation Horizon Cleared
    MONITORING --> ROLLED_BACK: Anomaly / Regression Detected
    ROLLED_BACK --> [*]
    RETAINED --> [*]
```

### 4.3 Autonomous Reconciliation & Crash Recovery
If the system crashes while a mutation is in `PROMOTION_PENDING`, the startup recovery coordinator executes an idempotent reconciliation procedure:

1. **Query Pending Promotions:** Read all aggregates in Plane 2 where `status = 'PROMOTION_PENDING'`.
2. **Verify Governance Ledger Evidence:** For each pending promotion, query Plane 3 for an `ExecutiveGrantRecord` matching the mutation's `proposal_id` and content hash.
3. **Verify Cryptographic Signature:** Verify that the grant is signed with the active GVA public key, has not expired, and contains the required reviewer approval reference.
4. **Outcome Execution:**
   - **Valid Grant Present:** The coordinator commits a `PromotionActivatedEvent` to Plane 2, switching the active runtime pointer to the new mutation.
   - **Grant Missing / Invalid / Timed Out:** The coordinator commits a `PromotionAbortedEvent` to Plane 2 and triggers a compensating rollback transaction (reverting Git branch, evicting cache).

---

## 5. Technology Compatibility & Technology Decision Record (TDR)

### 5.1 Technology Decision Record (TDR-001)

| Field | Description |
|---|---|
| **Title** | TDR-001: Storage Engine Selection for Event Store & Governance Ledger |
| **Status** | Approved for Phase 2 Design |
| **Context** | Phase 2 requires transactional event persistence, atomic outbox dispatch, and an immutable governance ledger while maintaining lightweight execution in developer laptops and Codespaces without external operational burdens. |
| **Decision** | Retain **Node.js 20+ and TypeScript 5+** with **SQLite WAL mode** as the primary embedded engine; architect database-agnostic interfaces (`IEventStore`, `IGovernanceLedger`) to permit optional PostgreSQL deployment for clustered enterprise topologies. Reject Python 3.12 aggregate classes. |
| **Consequences** | Zero new binary dependencies or background database services required. Fully isolated in test harnesses (`AGENT_DATA_DIR`). Sub-millisecond local latency. Seamless migration path to PostgreSQL via interface polymorphism when multi-writer clustering is needed. |

### 5.2 SQLite WAL vs. PostgreSQL Comparative Analysis

| Evaluation Dimension | SQLite WAL (Selected Primary) | PostgreSQL (Supported Clustered Target) |
|---|---|---|
| **Operational Complexity** | Zero-config embedded file (`data/events/events.db`). Zero daemons, ports, or credentials to manage. | Requires daemon/service setup, port allocation, credentials management, and connection pooling. |
| **Test Isolation (WS-6)** | 100% isolated per test suite via `AGENT_DATA_DIR` directory isolation. Cleanly torn down after runs. | Requires database teardown/recreation or schema partitioning; complex in parallel CI runs. |
| **Concurrency Model** | Single-writer, multiple concurrent readers. Sufficient for single-office runtime with batched transactions. | Multi-writer concurrency, MVCC, row-level locking. Highly advantageous for distributed microservices. |
| **Storage Efficiency** | Lightweight binary files ($< 10\text{MB}$ nominal with decoupled WAL checkpoints). | High baseline memory footprint ($> 150\text{MB}$ RAM for daemon and shared buffers). |
| **Developer Laptop Impact** | Negligible CPU, zero network overhead, sub-millisecond local I/O. | Noticeable baseline RAM pressure in resource-constrained environments (Codespaces). |

### 5.3 Database-Agnostic Interface Architecture
All storage interactions are strictly decoupled through TypeScript interfaces:

```typescript
export interface IEventStore {
  append(streamId: string, expectedSequence: number, events: DomainEvent[]): Promise<void>;
  readStream(streamId: string, fromSequence?: number, limit?: number): Promise<DomainEvent[]>;
  readCategory(category: string, fromPosition?: number, limit?: number): Promise<DomainEvent[]>;
  getLatestSnapshot<T>(aggregateId: string): Promise<AggregateSnapshot<T> | null>;
  saveSnapshot<T>(snapshot: AggregateSnapshot<T>): Promise<void>;
}

export interface IGovernanceLedger {
  appendRecord(record: Omit<GovernanceRecord, 'hash' | 'sequence'>): Promise<GovernanceRecord>;
  getRecord(sequence: number): Promise<GovernanceRecord | null>;
  verifyChainIntegrity(fromSequence?: number, toSequence?: number): Promise<VerificationResult>;
  createSignedCheckpoint(): Promise<GovernanceCheckpoint>;
}

export interface IDeliveryReceiptBuffer {
  recordDispatch(receipt: Omit<DeliveryReceipt, 'dispatched_at' | 'status'>): Promise<void>;
  acknowledge(clientSeq: number, clientId: string): Promise<void>;
  pruneAcknowledged(olderThanMs: number): Promise<number>;
}
```

---

## 6. Delivery Semantics & Failure Guarantees

### 6.1 Precision Delivery Guarantees

```mermaid
flowchart TD
    Client["Client / External Consumer"]
    WS["WebSocket / Transport Boundary"]
    Inbox["Consumer Inbox Table<br/>(idempotency deduplication)"]
    Reducer["Domain Aggregate Reducer"]
    Outbox["Transactional Outbox Table"]

    Client -->|"At-Least-Once Delivery<br/>(Network Replay)"| WS
    WS -->|"Filter Duplicate event_id"| Inbox
    Inbox -->|"Effectively-Once Execution<br/>(Inside Local DB TX)"| Reducer
    Reducer --> Outbox
```

1. **At-Least-Once Transport Delivery:**
   The network transport (WebSocket, HTTP streaming) guarantees that every event is delivered *at least once*. In the event of network dropped packets, socket timeouts, or client reconnects, unacknowledged events are re-transmitted.
2. **Transactional Consumer Inbox & Deduplication:**
   Every receiving consumer maintains an atomic `inbox` table recording `processed_event_id` within the local database transaction. If an event ID has already been processed, it is acknowledged and discarded with zero side effects.
3. **Effectively-Once Processing:**
   Within the boundary of the local database transaction, the combination of at-least-once transport delivery and transactional inbox deduplication achieves **effectively-once state transitions**.
4. **The Fallacy of External Exactly-Once Execution:**

> [!CAUTION]
> **External Side-Effect Invariant:**
> An atomic database receipt CANNOT guarantee exactly-once execution of arbitrary external actions across network boundaries (e.g. calling cloud LLMs, sending external emails, triggering remote git pushes).
> Network partitions can cause an external call to succeed while the acknowledgment fails to return to the host.

5. **Provider Idempotency Keys:**
   Every outgoing external side effect must transmit a deterministic idempotency key (`Idempotency-Key: sha256(aggregate_id + sequence + action)`).
6. **Reconciliation of Ambiguous Outcomes:**
   When an external call times out or fails ambiguously, the system transitions the subtask into `NEEDS_RECONCILIATION`. Before initiating a retry, the coordinator queries the external provider using the idempotency key to determine whether the operation completed upstream.

### 6.2 Stale Acknowledgment & Fencing Tokens
To prevent stale workers or split-brain processes from committing updates:
- Every active worker lease contains a monotonically increasing integer `fencing_token`.
- Every mutation transaction verifies `WHERE current_fencing_token = expected_fencing_token`.
- Stale acknowledgments or writes with outdated fencing tokens are rejected immediately.

### 6.3 Dead-Letter Queue (DLQ) & Operator Controls
Events that fail processing across maximum retry horizons (e.g. 5 attempts with exponential backoff) are routed to a persistent `event_dlq` table:
- **Operator Governance Controls:** DLQ events can only be retried, skipped, or discarded through explicit human-authorized CLI/UI commands backed by an Executive Grant.
- High-risk security failures in the DLQ automatically trigger a security pause on the affected task.

---

## 7. Event Retention, Privacy & Cryptographic Erasure

### 7.1 Event Tiering & Storage Lifecycles

| Tier | Category | Retention Policy | Compaction Mechanism | Target Location |
|---|---|---|---|---|
| **Tier 0** | Operational Telemetry (3D mesh positions, cursor, FPS, heartbeats) | Ephemeral (5 minutes) | Ring buffer overwrite in memory | Transient RAM only (Zero disk persistence) |
| **Tier 1** | Delivery Receipts (WebSocket frame acks, PTY delivery) | Short-Lived (Max 1,000 records or 24h) | Pruned after positive client ACK | `data/events/receipts.db` |
| **Tier 2** | Domain Events (Task transitions, Employee lifecycle) | Durable (State reconstruction horizon) | State Snapshot + Event Log Archival | `data/events/events.db` |
| **Tier 3** | Governance Records (Grants, Review verdicts, Tool audits) | Permanent (Non-Prunable) | Excluded from compaction; Merkle sealed | `data/events/governance.db` |

### 7.2 Pre-Ingestion Redaction & Content-Addressed Off-Chain Storage
Before any event is committed to Plane 2 or Plane 3:
1. **Redaction Pipeline:** The payload is processed by [`SecretRedactor`](file:///workspaces/AgentOnTheBeach/src/core/SecretRedactor.ts) and [`ToolGuardrailEngine`](file:///workspaces/AgentOnTheBeach/src/core/ToolGuardrailEngine.ts), masking API keys, private tokens, and credentials with HMAC-keyed representations (`[REDACTED_<hash8>]`) or strict redactions (`[REDACTED]`).
2. **Sensitive / Large Payload Separation:** Payloads exceeding 64KB or containing raw file content are stored off-chain in encrypted content-addressed storage (`data/blobs/<sha256>`). The event envelope retains only the secure content reference:
   ```json
   {
     "payload_ref": "sha256:3a7b8c...",
     "payload_size": 1048576,
     "encryption_key_id": "dek-task-42"
   }
   ```

### 7.3 Cryptographic Erasure (Crypto-Shredding) for Compliance
To satisfy privacy compliance (e.g. GDPR "Right to be Forgotten" or employee data redaction) without breaking the immutable cryptographic hash chain:
1. Identifiable or sensitive employee payload data is encrypted at rest using a dedicated Data Encryption Key (DEK) assigned per subject.
2. The encrypted ciphertext is placed in the event payload, and the event is hashed into the governance chain.
3. Upon a verified legal deletion request, the corresponding DEK is cryptographically erased (shredded) from `CredentialVault`.
4. **Result:** The cryptographic hash chain remains 100% valid and mathematically verifiable, while the underlying personal data is rendered permanently unrecoverable ciphertext.

---

## 8. Resource Governance & Incubation Admission Model

### 8.1 Integration of `ResourceGovernor` with Self-Evolution Pipeline
The system integrates [`ResourceGovernor`](file:///workspaces/AgentOnTheBeach/src/core/ResourceGovernor.ts) into the mutation incubation and evaluation cycle. Autonomous agent evolution and self-improvement tasks ($P_2$) must never starve interactive user tasks or normal office operations.

```mermaid
flowchart TD
    Req["Mutation Incubation Request (P2)"] --> Gov{"ResourceGovernor: Evaluate Admission"}
    
    Gov -->|"RAM >= 4GB, CPU < 60%,<br/>Disk >= 5GB, Swap < 20%"| Admit["Admit to Sandboxed Worktree"]
    Gov -->|"RAM < 2GB OR CPU >= 80%<br/>OR Swap >= 30%"| Backpressure["Backpressure: Queue with Jitter"]
    Gov -->|"Disk < 2GB OR OOM Pressure"| Reject["Fail Closed: RESOURCE_EXHAUSTION"]
    
    Admit --> Execute["Run Invariant Selftests"]
    Backpressure --> Delay["Wait 30s-60s Backoff"] --> Gov
```

### 8.2 Workload Priority Classes

| Priority | Workload Class | Admission SLA | Resource Reservation Guarantee |
|---|---|---|---|
| **$P_0$ (Critical)** | Interactive Boss Commands, Security Emergency Stops, Real-Time PTY | Immediate | Pre-empts $P_2$; 1.5GB RAM reserved headroom |
| **$P_1$ (Operational)** | Standard Work Intake, Task Execution, Reviewer Deliberation | $< 2.0\text{s}$ | Dynamic throttling; 1.0GB RAM reserved |
| **$P_2$ (Incubation)** | Autonomous Mutation Proposals, Continuous Learning Ingestion, Swarm Evolution | Opportunistic (Idle only) | Admitted ONLY when host operates in nominal headroom |

### 8.3 Mathematical Admission Vector
An incubation mutation request $R_{\text{mut}}$ is admitted if and only if the host resource state vector $\vec{S} = \langle M_{\text{free}}, C_{\text{load}}, D_{\text{free}}, S_{\text{pressure}} \rangle$ satisfies:

$$M_{\text{free}} \ge 4096\text{ MB} \quad \wedge \quad C_{\text{load}} \le 0.60 \quad \wedge \quad D_{\text{free}} \ge 5120\text{ MB} \quad \wedge \quad S_{\text{pressure}} \le 0.20$$

If any parameter violates the nominal threshold, the mutation is queued in the `incubation_backlog` with exponential backoff and backpressure, strictly avoiding host oversubscription.

---

## 9. Mutation Promotion Protocol & Evolutionary Safety

### 9.1 The 9 Mandatory Promotion States
The lifecycle of any autonomous code, prompt, or skill mutation is governed by 9 explicit sequential states:

```
PROPOSED  -->  TESTED  -->  REVIEWED  -->  APPROVED  -->  PROMOTION_PENDING
                                                                  |
                                                                  v
RETAINED  <--  MONITORING  <----------------------------------  ACTIVE
    ^                                                             |
    |                                                             v
    +--------------------- [If Anomaly Detected] ---------->  ROLLED_BACK
```

### 9.2 State Ownership & Cryptographic Evidence Matrix

| State | Transition Owner | Mandatory Cryptographic Evidence Required | Failure / Timeout Action |
|---|---|---|---|
| `PROPOSED` | `ImprovementAgent` / Worker | Syntactically valid patch, manifest, and risk classification | Rejected if schema invalid |
| `TESTED` | `TestHarness` (`SecureExecutionRuntime`) | Test execution report (exit 0) covering all 42 automated suites + spatial invariants | Marks mutation `FAILED_TESTS` |
| `REVIEWED` | `EngineeringReviewService` (Marcus / Elena) | Ed25519-signed `ReviewVerdictRecord` (`author !== reviewer` invariant verified) | Blocks transition; requires revision |
| `APPROVED` | `TrustedExecutiveAuth` (Ava / Human Boss) | Ed25519-signed `ExecutiveGrantRecord` with non-replayed nonce | Stays in `REVIEWED` until approved |
| `PROMOTION_PENDING` | `PromotionCoordinator` | Cross-plane atomic receipt matching grant in Governance Ledger | Rolls back staging workspace |
| `ACTIVE` | `ProductionLifecycleManager` | Verified governance Merkle root checkpoint; updated production symlink/pointer | Immediate trigger of `ROLLED_BACK` |
| `MONITORING` | `WorkplaceMonitoringDaemon` | Telemetry feed monitoring for error rate spikes or latency degradation | Reverts to `ROLLED_BACK` on threshold breach |
| `RETAINED` | `GovernanceCouncil` | Stable operation across observation window (72 hours); signed permanence record | N/A (State is terminal permanent) |
| `ROLLED_BACK` | `RollbackManager` | Executed compensating transaction (`git_revert`, cache flush); signed rollback audit | N/A (State is terminal archived) |

### 9.3 Inviolable Evolutionary Constraint
> [!CAUTION]
> **Evolutionary Runtime Isolation Invariant:**
> The autonomous learning engine and worker agents **CANNOT** directly switch production pointers, mutate `data/` policies, or modify constitutional constraints.
> Every transition between `APPROVED` $\rightarrow$ `PROMOTION_PENDING` $\rightarrow$ `ACTIVE` must pass through the independent `PromotionCoordinator` running outside the worker's execution context.

---

## 10. Updated Event Schemas & Canonical Contracts

### 10.1 Domain Event Contract (Plane 2)
```typescript
export interface DomainEvent<T = any> {
  // Unique event identifier (UUIDv4)
  event_id: string;
  // Aggregate root category (e.g. 'task', 'employee', 'engagement', 'skill')
  aggregate_type: string;
  // Target aggregate identifier
  aggregate_id: string;
  // Monotonically increasing per-aggregate sequence (1, 2, 3...)
  aggregate_sequence: number;
  // Specific domain event name (e.g. 'TaskCreated', 'SubtaskCompleted')
  event_name: string;
  // Schema version for upcasting (e.g. 1, 2, 3)
  schema_version: number;
  // Nullable causation ID: NULL for human/root triggers, parent event_id for reactions
  causation_id: string | null;
  // Correlation ID: tracks entire distributed invocation tree
  correlation_id: string;
  // Authenticated principal ID who initiated the event
  actor_id: string;
  // ISO-8601 UTC timestamp of creation
  occurred_at: string;
  // Sanitized, typed domain payload
  payload: T;
  // Content reference if payload is stored off-chain
  payload_ref?: string;
}
```

### 10.2 Governance Record Contract (Plane 3)
```typescript
export interface GovernanceRecord<T = any> {
  // Global monotonically increasing sequence in governance ledger
  sequence: number;
  // SHA-256 hash chaining: SHA-256(prev_hash + CanonicalJCS(this_record))
  prev_hash: string;
  // SHA-256 hash of this record
  hash: string;
  // Governance action category ('EXECUTIVE_GRANT', 'REVIEW_VERDICT', 'MUTATION_PROMOTION')
  record_type: string;
  // Target entity / proposal ID
  target_id: string;
  // Authenticated signer ID ('boss-user' or 'mgr-ava')
  signer_id: string;
  // Asymmetric public key used for verification (Ed25519)
  signer_public_key: string;
  // Ed25519 signature over CanonicalJCS(payload)
  signature: string;
  // Nonce to prevent replay attacks
  nonce: string;
  // ISO-8601 UTC timestamp
  created_at: string;
  // Expiration timestamp for grants
  expires_at?: string;
  // Structured governance evidence payload
  payload: T;
}
```

### 10.3 Delivery Receipt Contract (Plane 1)
```typescript
export interface DeliveryReceipt {
  // Transport delivery receipt ID
  receipt_id: string;
  // Transport stream sequence number
  sequence: number;
  // Associated client connection identifier
  client_id: string;
  // Associated domain event ID (if bridging Plane 2)
  event_id: string;
  // Delivery status: 'PENDING' | 'DISPATCHED' | 'ACKED' | 'EXPIRED'
  status: 'PENDING' | 'DISPATCHED' | 'ACKED' | 'EXPIRED';
  // Fencing token of the active lease
  fencing_token: number;
  // Dispatch timestamp (epoch ms)
  dispatched_at: number;
  // Acknowledgment timestamp (epoch ms)
  acknowledged_at?: number;
}
```

### 10.4 Schema Upcasting Pipeline
To ensure backward compatibility as event schemas evolve without rewriting immutable history:

```typescript
export type EventUpcaster<TIn = any, TOut = any> = (oldEvent: DomainEvent<TIn>) => DomainEvent<TOut>;

export class EventUpcasterRegistry {
  private static instance: EventUpcasterRegistry;
  private upcasters: Map<string, Map<number, EventUpcaster>> = new Map();

  public register(eventName: string, fromVersion: number, upcaster: EventUpcaster): void {
    if (!this.upcasters.has(eventName)) {
      this.upcasters.set(eventName, new Map());
    }
    this.upcasters.get(eventName)!.set(fromVersion, upcaster);
  }

  public upcast(event: DomainEvent): DomainEvent {
    let current = { ...event };
    const chain = this.upcasters.get(current.event_name);
    if (!chain) return current;

    while (chain.has(current.schema_version)) {
      const upcastFn = chain.get(current.schema_version)!;
      current = upcastFn(current);
    }
    return current;
  }
}
```

---

## 11. Three-Plane Trust & Access-Control Matrix

| Principal / Role | Ephemeral Transport Plane (P1) | Durable Domain Event Plane (P2) | Immutable Governance Ledger (P3) |
|---|---|---|---|
| **Human Boss (`boss-user`)** | Full Read / Write / Disconnect | Full Read; Can initiate root events | Full Read; Sole authority to sign Tier 4 Constitutional Checkpoints |
| **Executive Manager (`mgr-ava`)** | Read / Broadcast | Full Read; Appends delegation events | Read; Can sign Tier 1–3 operational grants |
| **Independent QA (`lead-marcus`)** | Read / Subscribe | Read; Appends QA test events | Read; Signs `ReviewVerdictRecord` (`author !== reviewer`) |
| **Worker Agent (`dev-devon`)** | Subscribe / Receive tasks | Append task events (bound to assigned tasks only) | Read-only (Zero write or sign permissions) |
| **Reviewer-Class Agent** | Subscribe / Receive inspects | Read-only (Strictly read-only; no task execution) | Append review observations (Read-only class invariant) |
| **Outbox Relay Daemon** | Publish to WS / Prune Acked | Read outbox / Update outbox status | Read checkpoints for broadcast verification |
| **Promotion Coordinator** | Broadcast promotion events | Append `PROMOTION_PENDING` / `ACTIVE` | Verify signed grants; append promotion receipts |

---

## 12. Threat Model & Failure-Mode Analysis

### 12.1 STRIDE Threat Evaluation

| Threat Category | Target Plane | Attack Vector | Architecture Mitigation Mechanism |
|---|---|---|---|
| **Spoofing** | Plane 1 & 2 | Rogue agent claims events authored by Marcus or Ava | Step 1 Principal Binding via `ExecutionPrincipalStore` (`AsyncLocalStorage`); caller cannot spoof `employeeId`. |
| **Tampering** | Plane 3 | Attacker with SQL access alters governance approval row | Cryptographic hash chain ($H_i$) and Ed25519 checkpoint signatures break; independent verification detects tampering immediately. |
| **Repudiation** | Plane 3 | Executive denies approving dangerous tool or mutation | Asymmetric Ed25519 signatures over canonical JSON (RFC 8785) provide non-repudiation. |
| **Information Disclosure** | Plane 2 | API keys or user credentials stored in event payload | Pre-ingestion redaction via `SecretRedactor` (`[REDACTED_<hash8>]`); sensitive payloads stored off-chain encrypted. |
| **Denial of Service** | Plane 1 | Malicious script floods event store with UI telemetry | Strict separation: Tier 0 telemetry discarded to memory buffer; Rate limiter and `ResourceGovernor` throttle flood. |
| **Elevation of Privilege** | Plane 2 & 3 | Worker agent promotes own mutation to `ACTIVE` | Constitutional Gate Invariant: Evolutionary runtime cannot modify production pointers; `PROMOTION_PENDING` requires independent signed grant. |

### 12.2 Critical Failure Modes & Self-Healing Behaviors

```mermaid
flowchart TD
    Crash["System Crash / Power Loss Mid-Promotion"] --> Recovery["Startup Recovery Coordinator"]
    Recovery --> CheckLedger{"Query Governance Ledger for Signed Grant"}
    CheckLedger -->|"Valid Ed25519 Grant Found"| CommitActive["Commit ACTIVE to Domain Plane"]
    CheckLedger -->|"Grant Missing / Expired"| Compensate["Trigger Rollback: git_revert & Evict"]
    
    CommitActive --> Resume["Resume Normal Operations"]
    Compensate --> Resume
```

1. **Crash During Promotion:**
   - *Failure:* Host terminates while mutation is in `PROMOTION_PENDING`.
   - *Recovery:* On startup, `RecoveryCoordinator` checks Plane 3. If an unexpired, signed grant exists, it advances to `ACTIVE`. Otherwise, it invokes a compensating transaction to restore the prior baseline branch.
2. **WebSocket Client Network Drop:**
   - *Failure:* Client disconnects during multi-step pentest; re-establishing connection drops intermediate execution telemetry.
   - *Recovery:* Client sends `last_received_seq: 142`. Transport Plane queries `delivery_receipts` and replays all events with sequence $> 142$ without re-executing tools.
3. **Poison-Pill Event in Aggregate:**
   - *Failure:* Corrupted event payload causes aggregate reducer to throw unhandled exception.
   - *Recovery:* Reducer catches error, increments failure count, routes event to `event_dlq`, and keeps aggregate online at previous valid sequence.

---

## 13. Phased Implementation Plan with Acceptance Criteria

Implementation is staged into 4 distinct phases, each requiring independent verification and test-suite preservation:

### Phase 2A — Storage Interfaces & Cryptographic Ledger Engine
- **Objectives:** Implement `IEventStore`, `IGovernanceLedger`, JCS canonicalizer, Ed25519 signer, and SHA-256 hash chainer.
- **Deliverables:** `src/core/events/`, unit tests verifying hash-chain validation and signature verification.
- **Acceptance Gate:** 100% pass on cryptographic tests; deliberate byte tampering in test SQLite database fails closed.

### Phase 2B — Transactional Outbox & Delivery Receipt Hub
- **Objectives:** Implement `IOutboxRepository`, asynchronous outbox relay, bounded delivery receipts ring buffer, and WebSocket resync protocol.
- **Deliverables:** `src/core/events/TransactionalOutbox.ts`, `src/server/ws.ts` resync integration.
- **Acceptance Gate:** Client disconnect/reconnect test passes with zero lost events and zero duplicated side effects.

### Phase 2C — Cross-Plane Reconciliation & Mutation Promotion Engine
- **Objectives:** Implement 9-state mutation promotion state machine, `PROMOTION_PENDING` consistency check, and recovery coordinator.
- **Deliverables:** `src/learning/PromotionCoordinator.ts`, test suite simulating crash recovery.
- **Acceptance Gate:** Simulated crash during promotion reconciles cleanly; mutations without signed grant are rolled back.

### Phase 2D — Resource-Governed Incubation Admission
- **Objectives:** Wire `ResourceGovernor` into self-evolution incubation pipeline; enforce host resource admission vector.
- **Deliverables:** `src/learning/IncubationAdmissionController.ts`.
- **Acceptance Gate:** Synthetic memory/CPU pressure throttles $P_2$ incubation requests while $P_0$ interactive commands complete unimpeded.

---

## 14. Antigravity Independent Architectural Review

**Reviewer:** Antigravity (Independent Architectural Reviewer)  
**Date:** 2026-11-10  
**Status:** **DESIGN REVIEW COMPLETE — PENDING CHATGPT ARCHITECTURE APPROVAL**

### 14.1 Review Assessment & Addressed Deficiencies
1. **Trigger Fallacy Resolved:** Revision 2 correctly dismantles the claim that SQLite triggers provide WORM storage. It replaces trigger-based reliance with an authentic cryptographic hash chain, canonical JCS serialization, and asymmetric Ed25519 checkpoint signatures.
2. **Cross-Plane Separation Without 2PC:** The specification cleanly resolves cross-plane consistency between Domain Events and the Governance Ledger using the Transactional Outbox Pattern and the `PROMOTION_PENDING` state boundary.
3. **Technology Alignment:** The architecture strictly retains Node.js and TypeScript, rejecting Python 3.12 aggregate classes. It defines database-agnostic interfaces while demonstrating that SQLite WAL mode is ideal for single-office operations, preserving full portability to PostgreSQL.
4. **Honest Delivery Semantics:** The specification explicitly rejects the fallacy of distributed exactly-once side effects, providing concrete idempotency keys and ambiguous-outcome reconciliation workflows.
5. **Privacy by Cryptographic Shredding:** The specification solves the tension between immutable hash chains and GDPR/privacy deletion via per-subject DEK cryptographic erasure.

### 14.2 Remaining Architectural Risks to Monitor
- **Key Custody in Autonomous Operations:** If the Executive Boss private key is stored on disk for autonomous operation, host compromise compromises the signing authority. In production deployment, signing keys must reside in an isolated hardware token or HSM.
- **Outbox Relay Latency:** For real-time 3D office animations, outbox polling latency must not exceed $16\text{ms}$ ($60\text{Hz}$) to ensure fluid WebSocket broadcast. An in-memory push notification trigger must signal the relay upon transaction commit.

---

## 15. Stop Condition & Approver Handoff

> [!CAUTION]
> **STOP CONDITION: DESIGN REVIEW COMPLETE**
> 1. Implementation authorization for Phase 2 is **NOT GRANTED**.
> 2. Zero production code, schema migrations, or dependencies have been modified or installed.
> 3. Existing repository test baseline (42 automated suites, 477 tests, 1 manual suite, 19 tests, 100% pass) remains completely intact.
> 4. We now halt and submit this specification to **ChatGPT** for architectural review and acceptance.
