-- Disposable isolation probe. Deliberately separate from the product schema.
CREATE TABLE app_users (
  subject TEXT PRIMARY KEY,
  disabled INTEGER NOT NULL DEFAULT 0 CHECK(disabled IN (0,1)),
  operator INTEGER NOT NULL DEFAULT 0 CHECK(operator IN (0,1))
);
CREATE TABLE flats (id TEXT PRIMARY KEY);
CREATE TABLE memberships (
  flat_id TEXT NOT NULL REFERENCES flats(id),
  subject TEXT NOT NULL REFERENCES app_users(subject),
  PRIMARY KEY(flat_id, subject)
);
CREATE TABLE notes (
  id TEXT PRIMARY KEY,
  flat_id TEXT NOT NULL REFERENCES flats(id),
  author TEXT NOT NULL REFERENCES app_users(subject),
  request_key TEXT NOT NULL,
  body TEXT NOT NULL,
  UNIQUE(flat_id, author, request_key)
);
CREATE INDEX notes_by_flat ON notes(flat_id);
CREATE TABLE outbox (
  id TEXT PRIMARY KEY REFERENCES notes(id),
  sent INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE audit (subject TEXT NOT NULL, action TEXT NOT NULL, at INTEGER DEFAULT (unixepoch()));
