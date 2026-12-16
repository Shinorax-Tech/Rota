-- P4: Activity feed, reactions, shopping list, and flat information board.
CREATE TABLE activity_events (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households (id),
  event_type TEXT NOT NULL,
  actor_user_id TEXT NOT NULL REFERENCES app_users (id),
  summary TEXT NOT NULL CHECK (length(trim(summary)) BETWEEN 1 AND 240),
  source_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (household_id, source_id, event_type)
);

CREATE INDEX idx_activity_events_feed ON activity_events (household_id, created_at DESC, id DESC);

CREATE TABLE activity_reactions (
  event_id TEXT NOT NULL REFERENCES activity_events (id),
  household_id TEXT NOT NULL REFERENCES households (id),
  user_id TEXT NOT NULL REFERENCES app_users (id),
  emoji TEXT NOT NULL CHECK (length(emoji) BETWEEN 1 AND 16),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (event_id, user_id, emoji)
);

CREATE TABLE shopping_items (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households (id),
  label TEXT NOT NULL CHECK (length(trim(label)) BETWEEN 1 AND 120),
  added_by TEXT NOT NULL REFERENCES app_users (id),
  bought_by TEXT REFERENCES app_users (id),
  bought_at INTEGER,
  cleared_at INTEGER,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at INTEGER NOT NULL
);

CREATE INDEX idx_shopping_items_active ON shopping_items (household_id, cleared_at, bought_at, created_at);

CREATE TABLE flat_info_items (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households (id),
  kind TEXT NOT NULL CHECK (kind IN ('wifi', 'contact', 'note')),
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
  body TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  wifi_ssid TEXT NOT NULL DEFAULT '',
  wifi_secret TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  updated_by TEXT NOT NULL REFERENCES app_users (id),
  updated_at INTEGER NOT NULL
);

CREATE INDEX idx_flat_info_household ON flat_info_items (household_id, kind, updated_at DESC);
