-- Household and admission data are separate from the archived probe schema.
-- Ownership is a reference to a membership in the same household. The
-- deferred key permits the household and its first member to be created in
-- one transaction, while preventing a household with no owner from committing.
CREATE TABLE households (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100),
  time_zone TEXT NOT NULL CHECK (length(time_zone) BETWEEN 1 AND 100),
  owner_membership_id TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'closed')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  auth_epoch INTEGER NOT NULL DEFAULT 1 CHECK (auth_epoch > 0),
  created_at INTEGER NOT NULL,
  FOREIGN KEY (owner_membership_id, id)
    REFERENCES household_memberships (id, household_id)
    DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE household_memberships (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households (id),
  user_id TEXT NOT NULL REFERENCES app_users (id),
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'member')),
  joined_at INTEGER NOT NULL,
  ended_at INTEGER,
  UNIQUE (id, household_id),
  CHECK (ended_at IS NULL OR ended_at >= joined_at)
);

CREATE UNIQUE INDEX household_one_active_membership
  ON household_memberships (household_id, user_id) WHERE ended_at IS NULL;
CREATE UNIQUE INDEX household_one_active_owner
  ON household_memberships (household_id) WHERE ended_at IS NULL AND role = 'owner';
CREATE INDEX household_active_memberships_by_user
  ON household_memberships (user_id, household_id) WHERE ended_at IS NULL;

CREATE TABLE household_invites (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households (id),
  kind TEXT NOT NULL CHECK (kind IN ('code', 'link')),
  digest TEXT NOT NULL UNIQUE,
  generation INTEGER NOT NULL CHECK (generation > 0),
  created_by TEXT NOT NULL REFERENCES app_users (id),
  created_at INTEGER NOT NULL,
  expires_at INTEGER,
  revoked_at INTEGER,
  UNIQUE (id, household_id),
  CHECK (expires_at IS NULL OR expires_at > created_at),
  CHECK (revoked_at IS NULL OR revoked_at >= created_at)
);

CREATE TABLE household_join_requests (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households (id),
  invite_id TEXT NOT NULL,
  applicant_id TEXT NOT NULL REFERENCES app_users (id),
  state TEXT NOT NULL DEFAULT 'pending'
    CHECK (state IN ('pending', 'approved', 'declined', 'cancelled', 'invalidated')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at INTEGER NOT NULL,
  resolved_at INTEGER,
  FOREIGN KEY (invite_id, household_id) REFERENCES household_invites (id, household_id),
  CHECK ((state = 'pending' AND resolved_at IS NULL) OR
         (state <> 'pending' AND resolved_at IS NOT NULL AND resolved_at >= created_at))
);

CREATE UNIQUE INDEX household_one_pending_request
  ON household_join_requests (household_id, applicant_id) WHERE state = 'pending';
CREATE INDEX household_pending_requests
  ON household_join_requests (household_id, created_at) WHERE state = 'pending';

CREATE TABLE household_applicant_blocks (
  household_id TEXT NOT NULL REFERENCES households (id),
  user_id TEXT NOT NULL REFERENCES app_users (id),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (household_id, user_id)
);
