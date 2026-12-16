-- Fresh product migration chain. Never include probe tables, test users, or probe operator flags.
PRAGMA foreign_keys = ON;

CREATE TABLE app_users (
  id TEXT PRIMARY KEY,
  clerk_subject TEXT NOT NULL UNIQUE,
  state TEXT NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'deleting', 'deleted')),
  profile_version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE identity_tombstones (
  clerk_subject TEXT PRIMARY KEY,
  deleted_at INTEGER NOT NULL,
  reason TEXT NOT NULL
);

CREATE TABLE session_revocations (
  sid TEXT PRIMARY KEY,
  clerk_subject TEXT NOT NULL,
  revoked_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX idx_session_revocations_subject ON session_revocations (clerk_subject, expires_at);

CREATE TABLE provider_events (
  provider TEXT NOT NULL,
  event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  received_at INTEGER NOT NULL,
  PRIMARY KEY (provider, event_id)
);

-- Platform operator authority is strictly separate from flat roles and app_users flags.
CREATE TABLE platform_operators (
  user_id TEXT PRIMARY KEY REFERENCES app_users (id),
  scope TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'suspended', 'revoked')),
  granted_at INTEGER NOT NULL
);

CREATE TABLE admin_audit_log (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT NOT NULL,
  scope TEXT NOT NULL,
  action TEXT NOT NULL,
  target_ref TEXT NOT NULL,
  reason TEXT NOT NULL,
  outcome TEXT NOT NULL,
  request_id TEXT NOT NULL,
  occurred_at INTEGER NOT NULL
);

CREATE INDEX idx_admin_audit_log_occurred ON admin_audit_log (occurred_at, id);

CREATE TABLE idempotency_keys (
  actor_id TEXT NOT NULL,
  scope TEXT NOT NULL,
  operation TEXT NOT NULL,
  key TEXT NOT NULL,
  digest TEXT NOT NULL,
  status INTEGER NOT NULL,
  response_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (actor_id, scope, operation, key)
);

CREATE TABLE outbox_events (
  id TEXT PRIMARY KEY,
  schema_version INTEGER NOT NULL DEFAULT 1,
  event_type TEXT NOT NULL,
  resource_ref TEXT NOT NULL,
  resource_version INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE event_deliveries (
  event_id TEXT NOT NULL REFERENCES outbox_events (id),
  destination_key TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('room', 'push', 'email')),
  state TEXT NOT NULL DEFAULT 'pending' CHECK (
    state IN ('pending', 'leased', 'accepted', 'suppressed', 'ambiguous', 'failed', 'dead_letter')
  ),
  lease_token TEXT,
  lease_until INTEGER,
  attempt INTEGER NOT NULL DEFAULT 0,
  next_retry_at INTEGER NOT NULL DEFAULT 0,
  last_error_code TEXT,
  provider_ref TEXT,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (event_id, destination_key)
);

CREATE INDEX idx_event_deliveries_due ON event_deliveries (state, next_retry_at, lease_until);

CREATE TABLE email_suppressions (
  email_hash TEXT PRIMARY KEY,
  reason TEXT NOT NULL,
  suppressed_at INTEGER NOT NULL
);

CREATE TABLE file_objects (
  id TEXT PRIMARY KEY,
  scope_type TEXT NOT NULL,
  scope_id TEXT NOT NULL,
  opaque_key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  sha256_hex TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('reserved', 'quarantined', 'active', 'deleted')),
  created_by TEXT NOT NULL REFERENCES app_users (id),
  created_at INTEGER NOT NULL
);

CREATE INDEX idx_file_objects_scope ON file_objects (scope_type, scope_id, state);
