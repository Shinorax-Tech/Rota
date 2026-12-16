-- P3: Recurring chores, member breaks, jobs, history, and swaps.
CREATE TABLE chores (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households (id),
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
  schedule_kind TEXT NOT NULL CHECK (schedule_kind IN ('weekly', 'fortnightly', 'monthly', 'custom')),
  interval_count INTEGER NOT NULL DEFAULT 1 CHECK (interval_count BETWEEN 1 AND 365),
  unit TEXT NOT NULL CHECK (unit IN ('day', 'week', 'month')),
  weekday INTEGER CHECK (weekday IS NULL OR weekday BETWEEN 1 AND 7),
  day_of_month INTEGER CHECK (day_of_month IS NULL OR day_of_month BETWEEN 1 AND 31),
  last_day INTEGER NOT NULL DEFAULT 0 CHECK (last_day IN (0, 1)),
  anchor_date TEXT NOT NULL,
  time_zone TEXT NOT NULL,
  roster_json TEXT NOT NULL,
  excluded_json TEXT NOT NULL DEFAULT '[]',
  next_turn_index INTEGER NOT NULL DEFAULT 0 CHECK (next_turn_index >= 0),
  archived_at INTEGER,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by TEXT NOT NULL REFERENCES app_users (id),
  created_at INTEGER NOT NULL,
  UNIQUE (id, household_id)
);

CREATE INDEX idx_chores_household ON chores (household_id, archived_at);

CREATE TABLE member_breaks (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households (id),
  user_id TEXT NOT NULL REFERENCES app_users (id),
  start_date TEXT NOT NULL,
  end_date TEXT,
  ended_at INTEGER,
  created_at INTEGER NOT NULL,
  CHECK (end_date IS NULL OR end_date >= start_date)
);

CREATE INDEX idx_member_breaks_active ON member_breaks (household_id, user_id, ended_at);

CREATE TABLE jobs (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households (id),
  kind TEXT NOT NULL CHECK (kind IN ('chore', 'task')),
  chore_id TEXT,
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
  due_local TEXT NOT NULL,
  time_zone TEXT NOT NULL,
  original_user_id TEXT REFERENCES app_users (id),
  effective_user_id TEXT REFERENCES app_users (id),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'completed', 'cancelled')),
  locked_at INTEGER,
  completed_by TEXT REFERENCES app_users (id),
  completed_at INTEGER,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_by TEXT NOT NULL REFERENCES app_users (id),
  created_at INTEGER NOT NULL,
  UNIQUE (id, household_id),
  FOREIGN KEY (chore_id, household_id) REFERENCES chores (id, household_id)
);

CREATE UNIQUE INDEX idx_jobs_unique_chore_date
  ON jobs (household_id, chore_id, due_local)
  WHERE kind = 'chore' AND status <> 'cancelled';
CREATE INDEX idx_jobs_household_due ON jobs (household_id, due_local, status);
CREATE INDEX idx_jobs_effective_due ON jobs (household_id, effective_user_id, status, due_local);

CREATE TABLE job_history (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households (id),
  job_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  actor_user_id TEXT NOT NULL REFERENCES app_users (id),
  target_user_id TEXT REFERENCES app_users (id),
  detail_json TEXT NOT NULL DEFAULT '{}',
  occurred_at INTEGER NOT NULL,
  FOREIGN KEY (job_id, household_id) REFERENCES jobs (id, household_id)
);

CREATE INDEX idx_job_history_job ON job_history (job_id, occurred_at);

CREATE TABLE job_swaps (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households (id),
  job_id TEXT NOT NULL,
  requester_user_id TEXT NOT NULL REFERENCES app_users (id),
  recipient_user_id TEXT NOT NULL REFERENCES app_users (id),
  job_version INTEGER NOT NULL CHECK (job_version > 0),
  state TEXT NOT NULL DEFAULT 'pending'
    CHECK (state IN ('pending', 'accepted', 'declined', 'cancelled', 'invalidated')),
  created_at INTEGER NOT NULL,
  resolved_at INTEGER,
  FOREIGN KEY (job_id, household_id) REFERENCES jobs (id, household_id),
  CHECK (requester_user_id <> recipient_user_id),
  CHECK ((state = 'pending' AND resolved_at IS NULL) OR
         (state <> 'pending' AND resolved_at IS NOT NULL AND resolved_at >= created_at))
);

CREATE UNIQUE INDEX idx_job_one_pending_swap ON job_swaps (job_id) WHERE state = 'pending';
CREATE INDEX idx_job_swaps_household ON job_swaps (household_id, state, created_at);
