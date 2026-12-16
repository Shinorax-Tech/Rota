-- P5: Multi-currency expenses, exact splits, receipts, settlements, and retained participant cases.
CREATE TABLE ledger_participants (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households (id),
  user_id TEXT NOT NULL REFERENCES app_users (id),
  label TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (id, household_id),
  UNIQUE (household_id, user_id)
);

CREATE INDEX idx_ledger_participants_user ON ledger_participants (user_id, household_id);

CREATE TABLE expenses (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households (id),
  description TEXT NOT NULL CHECK (length(trim(description)) BETWEEN 1 AND 160),
  currency TEXT NOT NULL CHECK (length(currency) = 3),
  total_minor INTEGER NOT NULL CHECK (total_minor > 0),
  split_mode TEXT NOT NULL CHECK (split_mode IN ('equal', 'fixed', 'percentage')),
  creator_participant_id TEXT NOT NULL,
  payer_participant_id TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  voided_at INTEGER,
  created_at INTEGER NOT NULL,
  UNIQUE (id, household_id),
  FOREIGN KEY (creator_participant_id, household_id) REFERENCES ledger_participants (id, household_id),
  FOREIGN KEY (payer_participant_id, household_id) REFERENCES ledger_participants (id, household_id)
);

CREATE INDEX idx_expenses_household ON expenses (household_id, created_at DESC);

CREATE TABLE expense_shares (
  expense_id TEXT NOT NULL,
  household_id TEXT NOT NULL,
  version INTEGER NOT NULL CHECK (version > 0),
  participant_id TEXT NOT NULL,
  share_minor INTEGER NOT NULL CHECK (share_minor >= 0),
  weight_bp INTEGER NOT NULL DEFAULT 0 CHECK (weight_bp >= 0),
  PRIMARY KEY (expense_id, version, participant_id),
  FOREIGN KEY (expense_id, household_id) REFERENCES expenses (id, household_id),
  FOREIGN KEY (participant_id, household_id) REFERENCES ledger_participants (id, household_id)
);

CREATE TABLE expense_revisions (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households (id),
  expense_id TEXT NOT NULL,
  version INTEGER NOT NULL CHECK (version > 0),
  actor_user_id TEXT NOT NULL REFERENCES app_users (id),
  reason TEXT NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 200),
  currency TEXT NOT NULL CHECK (length(currency) = 3),
  total_minor INTEGER NOT NULL CHECK (total_minor > 0),
  payer_participant_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (expense_id, household_id) REFERENCES expenses (id, household_id)
);

CREATE TABLE expense_receipts (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households (id),
  expense_id TEXT NOT NULL,
  file_id TEXT NOT NULL REFERENCES file_objects (id),
  slot INTEGER NOT NULL CHECK (slot BETWEEN 1 AND 5),
  created_at INTEGER NOT NULL,
  UNIQUE (expense_id, slot),
  FOREIGN KEY (expense_id, household_id) REFERENCES expenses (id, household_id)
);

CREATE TABLE settlements (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households (id),
  currency TEXT NOT NULL CHECK (length(currency) = 3),
  from_participant_id TEXT NOT NULL,
  to_participant_id TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  state TEXT NOT NULL DEFAULT 'pending'
    CHECK (state IN ('pending', 'confirmed', 'rejected', 'withdrawn', 'reversal_requested', 'reversed', 'disputed')),
  reported_by_user_id TEXT NOT NULL REFERENCES app_users (id),
  confirmed_by_user_id TEXT REFERENCES app_users (id),
  reversal_requested_by TEXT REFERENCES app_users (id),
  created_at INTEGER NOT NULL,
  resolved_at INTEGER,
  FOREIGN KEY (from_participant_id, household_id) REFERENCES ledger_participants (id, household_id),
  FOREIGN KEY (to_participant_id, household_id) REFERENCES ledger_participants (id, household_id),
  CHECK (from_participant_id <> to_participant_id)
);

CREATE INDEX idx_settlements_household ON settlements (household_id, currency, state, created_at DESC);
