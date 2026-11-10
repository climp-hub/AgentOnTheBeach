/**
 * Phase 2 Stage 1: Event Store, Governance Ledger & Delivery Receipts
 * Canonical TypeScript interfaces and storage contracts.
 */

export interface DomainEvent<T = any> {
  // Global monotonically increasing sequence (database auto-increment)
  global_sequence?: number;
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
  // Schema version for upcasting (default: 1)
  schema_version: number;
  // Nullable causation ID: NULL for root triggers, parent event_id for reactions
  causation_id: string | null;
  // Correlation ID: tracks entire distributed invocation tree
  correlation_id: string;
  // Authenticated principal ID who initiated the event
  actor_id: string;
  // ISO-8601 UTC timestamp of creation
  occurred_at: string;
  // Sanitized domain payload
  payload: T;
  // Content reference if payload is stored off-chain
  payload_ref?: string | null;
}

export interface GovernanceRecord<T = any> {
  // Global monotonically continuous sequence: 1, 2, 3...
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
  // Hex-encoded Ed25519 signature over CanonicalJCS(payload)
  signature: string;
  // Nonce to prevent replay attacks
  nonce: string;
  // ISO-8601 UTC timestamp
  created_at: string;
  // Expiration timestamp for time-bounded grants
  expires_at?: string | null;
  // Structured governance evidence payload
  payload: T;
}

export interface GovernanceCheckpoint {
  checkpoint_sequence: number;
  from_sequence: number;
  to_sequence: number;
  merkle_root: string;
  chain_head_hash: string;
  signer_id: string;
  signature: string;
  external_anchor_ref?: string | null;
  created_at: string;
}

export interface LockHandle {
  lockFd: number;
  lockToken: string;
  lockFilePath: string;
}

export interface LockMetadata {
  pid: number;
  lockToken: string;
  osStartTime?: number | null;
  processStartTime: number;
  acquiredAt: number;
  ownerId?: string;
  hostname: string;
}

export interface TransportReceipt {
  receipt_id: string;
  sequence: number;
  client_id: string;
  event_id: string;
  status: 'PENDING' | 'DISPATCHED' | 'ACKED' | 'EXPIRED';
  fencing_token: number;
  dispatched_at: number;
  acknowledged_at?: number | null;
}

export interface ConsumerInboxRecord {
  consumer_id: string;
  consumer_group?: string;
  event_id: string;
  handler_id: string;
  aggregate_type?: string;
  aggregate_id?: string;
  aggregate_sequence?: number;
  replay_generation?: number;
  status: 'PROCESSING' | 'COMPLETED' | 'FAILED';
  outcome_hash?: string | null;
  processed_at: number;
}

export interface ScopedPruneCriteria {
  consumerGroup?: string;
  aggregateType?: string;
  aggregateId?: string;
  watermarkSequence?: number;
  replayHorizonMs?: number;
  replayGeneration?: number;
  safeRetentionWindowMs?: number;
}

export interface DatabaseBackupEntry {
  destination_path: string;
  file_name: string;
  checksum_sha256: string;
  file_size_bytes: number;
}

export interface UnifiedBackupManifest {
  schema_version: '1.0.0';
  backup_id: string;
  backup_timestamp: string;
  coordination_mode: 'COORDINATED_WRITE_FENCE';
  durability_status?: 'STRICT_POSIX_FSYNC' | 'DEGRADED_DIRECTORY_FSYNC_UNSUPPORTED';
  databases: {
    events: DatabaseBackupEntry & {
      max_global_sequence: number;
      event_count: number;
      aggregate_checkpoints: Record<string, number>;
      consumer_inbox_watermark: {
        max_processed_at: number;
        record_count: number;
      };
      production_pointers: Record<string, { active_version: string; artifact_digest: string; governance_grant_seq?: number }>;
    };
    receipts: DatabaseBackupEntry & {
      receipt_count: number;
      max_sequence: number;
    };
    governance: DatabaseBackupEntry & {
      max_sequence: number;
      head_hash: string;
      latest_checkpoint_id?: string;
      latest_checkpoint_root?: string;
    };
  };
}

export interface RestoreResult {
  success: boolean;
  recovery_dir: string;
  manifest: UnifiedBackupManifest;
  restored_files: string[];
  reconciliation: {
    governance_chain_valid: boolean;
    domain_governance_reconciled: boolean;
    checked_production_pointers: number;
  };
}

export interface StagingLease {
  backupId: string;
  ownerToken: string;
  pid: number;
  osStartTime: number | null;
  processStartTime: number;
  hostname: string;
  createdAt: number;
  stage: 'INITIALIZING' | 'FENCED_SNAPSHOT' | 'VERIFYING' | 'FLUSHING' | 'PUBLISHING' | 'COMPLETE';
}

export interface StagingCleanupOptions {
  expectedToken?: string;
  maxLeaseAgeMs?: number;
}

export interface OutboxRecord {
  outbox_id: number;
  event_id: string;
  destination: string;
  payload: any;
  status: 'PENDING' | 'PUBLISHED' | 'FAILED';
  retry_count: number;
  last_error?: string | null;
  created_at: number;
  published_at?: number | null;
}

export interface AggregateSnapshot<T = any> {
  aggregate_type: string;
  aggregate_id: string;
  last_sequence: number;
  schema_version: number;
  reducer_version: number;
  state: T;
  created_at: number;
}

export interface ProductionPointer {
  pointer_name: string;
  active_version: string;
  artifact_digest: string;
  governance_grant_seq: number;
  switched_at: string;
  previous_pointer_ref?: string | null;
}

export interface VerificationResult {
  valid: boolean;
  totalRecords: number;
  headSequence?: number;
  headHash?: string;
  error?: string;
}

// Storage Interfaces
export interface IEventStore {
  append(
    aggregateType: string,
    aggregateId: string,
    expectedSequence: number,
    events: Omit<DomainEvent, 'global_sequence' | 'aggregate_sequence'>[]
  ): Promise<DomainEvent[]>;
  readStream(aggregateType: string, aggregateId: string, fromSequence?: number, limit?: number): Promise<DomainEvent[]>;
  readCategory(aggregateType: string, fromGlobalSequence?: number, limit?: number): Promise<DomainEvent[]>;
  saveSnapshot<T>(snapshot: AggregateSnapshot<T>): Promise<void>;
  getLatestSnapshot<T>(aggregateType: string, aggregateId: string): Promise<AggregateSnapshot<T> | null>;
}

export interface IGovernanceLedger {
  appendRecord<T>(record: {
    record_type: string;
    target_id: string;
    signer_id: string;
    signer_public_key: string;
    signature: string;
    nonce: string;
    expires_at?: string | null;
    payload: T;
  }): Promise<GovernanceRecord<T>>;
  getRecord(sequence: number): Promise<GovernanceRecord | null>;
  verifyChainIntegrity(fromSequence?: number, toSequence?: number): Promise<VerificationResult>;
  createCheckpoint(signerId: string, signerPublicKey: string, privateKeyHex: string, anchorRef?: string): Promise<GovernanceCheckpoint>;
  getLatestCheckpoint(): Promise<GovernanceCheckpoint | null>;
}

export interface IDeliveryReceiptBuffer {
  recordDispatch(receipt: Omit<TransportReceipt, 'dispatched_at' | 'status'>): Promise<TransportReceipt>;
  acknowledge(clientId: string, sequence: number): Promise<boolean>;
  pruneAcknowledged(olderThanMs: number): Promise<number>;
  getPendingReceipts(clientId: string): Promise<TransportReceipt[]>;
}

export interface IConsumerInbox {
  hasProcessed(consumerId: string, eventId: string, handlerId: string, options?: { replayGeneration?: number }): Promise<boolean>;
  recordOutcome(record: ConsumerInboxRecord): Promise<void>;
  pruneBeforeSequence(watermarkSequence: number): Promise<number>;
  pruneScoped(criteria: ScopedPruneCriteria): Promise<number>;
  getContiguousCommittedWatermark(consumerGroup: string, aggregateType: string, aggregateId: string, replayGeneration?: number): Promise<number>;
}

export interface IOutboxRepository {
  fetchPending(limit?: number): Promise<OutboxRecord[]>;
  markPublished(outboxId: number): Promise<void>;
  recordFailure(outboxId: number, error: string): Promise<void>;
}

export interface IProductionPointerStore {
  getActivePointer(pointerName: string): Promise<ProductionPointer | null>;
  switchPointer(pointer: ProductionPointer): Promise<void>;
  listPointers(): Promise<ProductionPointer[]>;
}
