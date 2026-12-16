-- P6 & P7: Presence, notification preferences, devices, profiles, cases, and client diagnostics.
CREATE TABLE presence_states (
  household_id TEXT NOT NULL REFERENCES households (id),
  user_id TEXT NOT NULL REFERENCES app_users (id),
  status TEXT NOT NULL CHECK (status IN ('home', 'out', 'on_the_way', 'hidden')),
  source TEXT NOT NULL CHECK (source IN ('manual', 'auto')),
  hidden INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0, 1)),
  device_id TEXT NOT NULL DEFAULT '',
  sequence INTEGER NOT NULL DEFAULT 1 CHECK (sequence > 0),
  updated_at INTEGER NOT NULL,
  expires_at INTEGER,
  PRIMARY KEY (household_id, user_id)
);

CREATE TABLE notification_preferences (
  household_id TEXT NOT NULL REFERENCES households (id),
  user_id TEXT NOT NULL REFERENCES app_users (id),
  push_enabled INTEGER NOT NULL DEFAULT 1 CHECK (push_enabled IN (0, 1)),
  email_enabled INTEGER NOT NULL DEFAULT 0 CHECK (email_enabled IN (0, 1)),
  categories_json TEXT NOT NULL DEFAULT '["chores","swaps","joins","reactions","shopping","money","members","completion"]',
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (household_id, user_id)
);

CREATE TABLE user_devices (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_users (id),
  platform TEXT NOT NULL CHECK (platform IN ('android', 'ios', 'other')),
  push_token TEXT NOT NULL DEFAULT '',
  active_household_id TEXT REFERENCES households (id),
  generation INTEGER NOT NULL DEFAULT 1 CHECK (generation > 0),
  updated_at INTEGER NOT NULL
);

CREATE INDEX idx_user_devices_user ON user_devices (user_id, updated_at DESC);

CREATE TABLE user_profiles (
  user_id TEXT PRIMARY KEY REFERENCES app_users (id),
  display_name TEXT NOT NULL DEFAULT '' CHECK (length(display_name) <= 80),
  avatar_file_id TEXT REFERENCES file_objects (id),
  updated_at INTEGER NOT NULL
);

CREATE TABLE support_and_privacy_cases (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_users (id),
  household_id TEXT REFERENCES households (id),
  kind TEXT NOT NULL CHECK (kind IN ('privacy_export', 'erasure_help', 'support', 'abuse', 'dispute')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_review', 'resolved')),
  summary TEXT NOT NULL CHECK (length(trim(summary)) BETWEEN 1 AND 500),
  evidence_ref TEXT NOT NULL DEFAULT '',
  resolution_note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX idx_cases_user ON support_and_privacy_cases (user_id, created_at DESC);
CREATE INDEX idx_cases_status ON support_and_privacy_cases (status, created_at DESC);

CREATE TABLE client_error_reports (
  id TEXT PRIMARY KEY,
  fingerprint TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES app_users (id),
  household_id TEXT,
  screen TEXT NOT NULL,
  app_version TEXT NOT NULL,
  device_class TEXT NOT NULL,
  message TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'resolved')),
  occurrences INTEGER NOT NULL DEFAULT 1 CHECK (occurrences > 0),
  last_seen_at INTEGER NOT NULL
);

CREATE INDEX idx_client_errors_state ON client_error_reports (state, last_seen_at DESC);
