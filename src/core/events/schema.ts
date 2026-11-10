/**
 * DDL Schema definitions for the three distinct database files:
 * 1. events.db     - Durable domain events, outbox, consumer inbox, snapshots, production pointers
 * 2. receipts.db   - Ephemeral transport delivery receipts (aggressive pruning)
 * 3. governance.db - Immutable cryptographic governance ledger and Merkle checkpoints
 */

export const EVENTS_DB_SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS domain_events (
  global_sequence INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id TEXT NOT NULL UNIQUE,
  aggregate_type TEXT NOT NULL,
  aggregate_id TEXT NOT NULL,
  aggregate_sequence INTEGER NOT NULL,
  event_name TEXT NOT NULL,
  schema_version INTEGER NOT NULL DEFAULT 1,
  causation_id TEXT,
  correlation_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  payload_ref TEXT,
  UNIQUE (aggregate_type, aggregate_id, aggregate_sequence)
);

CREATE INDEX IF NOT EXISTS idx_domain_events_stream ON domain_events(aggregate_type, aggregate_id, aggregate_sequence);
CREATE INDEX IF NOT EXISTS idx_domain_events_correlation ON domain_events(correlation_id);
CREATE INDEX IF NOT EXISTS idx_domain_events_name ON domain_events(event_name);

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

CREATE TABLE IF NOT EXISTS consumer_inbox (
  consumer_id TEXT NOT NULL,
  consumer_group TEXT NOT NULL DEFAULT 'default',
  event_id TEXT NOT NULL,
  handler_id TEXT NOT NULL,
  aggregate_type TEXT,
  aggregate_id TEXT,
  aggregate_sequence INTEGER,
  replay_generation INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK(status IN ('PROCESSING', 'COMPLETED', 'FAILED')),
  outcome_hash TEXT,
  processed_at INTEGER NOT NULL,
  PRIMARY KEY (consumer_id, event_id, handler_id, replay_generation)
);

CREATE INDEX IF NOT EXISTS idx_inbox_processed_at ON consumer_inbox(processed_at);
CREATE INDEX IF NOT EXISTS idx_inbox_stream_scope ON consumer_inbox(aggregate_type, aggregate_id, aggregate_sequence);
CREATE INDEX IF NOT EXISTS idx_inbox_consumer_group ON consumer_inbox(consumer_group, replay_generation);

CREATE TABLE IF NOT EXISTS consumer_watermarks (
  consumer_group TEXT NOT NULL,
  aggregate_type TEXT NOT NULL,
  aggregate_id TEXT NOT NULL,
  replay_generation INTEGER NOT NULL DEFAULT 0,
  watermark_sequence INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (consumer_group, aggregate_type, aggregate_id, replay_generation)
);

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

CREATE TABLE IF NOT EXISTS production_pointers (
  pointer_name TEXT PRIMARY KEY,
  active_version TEXT NOT NULL,
  artifact_digest TEXT NOT NULL,
  governance_grant_seq INTEGER NOT NULL,
  switched_at TEXT NOT NULL,
  previous_pointer_ref TEXT
);
`;

export const RECEIPTS_DB_SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA busy_timeout = 5000;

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
`;

export const GOVERNANCE_DB_SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS governance_records (
  sequence INTEGER PRIMARY KEY,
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

CREATE TABLE IF NOT EXISTS governance_checkpoints (
  checkpoint_sequence INTEGER PRIMARY KEY AUTOINCREMENT,
  from_sequence INTEGER NOT NULL,
  to_sequence INTEGER NOT NULL,
  merkle_root TEXT NOT NULL,
  chain_head_hash TEXT NOT NULL,
  signer_id TEXT NOT NULL,
  signature TEXT NOT NULL,
  external_anchor_ref TEXT,
  created_at TEXT NOT NULL
);
`;
