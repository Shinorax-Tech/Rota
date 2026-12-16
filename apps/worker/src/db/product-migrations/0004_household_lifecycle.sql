-- Ownership transfer offers for active households.
CREATE TABLE household_ownership_offers (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households (id),
  from_membership_id TEXT NOT NULL,
  to_membership_id TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending'
    CHECK (state IN ('pending', 'accepted', 'declined', 'cancelled', 'invalidated')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at INTEGER NOT NULL,
  resolved_at INTEGER,
  FOREIGN KEY (from_membership_id, household_id) REFERENCES household_memberships (id, household_id),
  FOREIGN KEY (to_membership_id, household_id) REFERENCES household_memberships (id, household_id),
  CHECK (from_membership_id <> to_membership_id),
  CHECK ((state = 'pending' AND resolved_at IS NULL) OR
         (state <> 'pending' AND resolved_at IS NOT NULL AND resolved_at >= created_at))
);

CREATE UNIQUE INDEX household_one_pending_offer
  ON household_ownership_offers (household_id) WHERE state = 'pending';
CREATE INDEX household_ownership_offers_by_recipient
  ON household_ownership_offers (to_membership_id, state);
