-- Fact claims only (team, injury, role, contract, coach). Opinions stay as dated quotes in segments.
-- Status is computed by code, never by hand: reported -> confirmed (2 distinct episodes), superseded, expired.
CREATE TABLE claims (
  id INTEGER PRIMARY KEY,
  subject TEXT NOT NULL CHECK (subject = lower(trim(subject)) AND length(subject) > 0),
  predicate TEXT NOT NULL CHECK (predicate IN ('team','injury_status','role','contract','coach')),
  value TEXT NOT NULL CHECK (value = lower(trim(value)) AND length(value) > 0),
  status TEXT NOT NULL DEFAULT 'reported' CHECK (status IN ('reported','confirmed','superseded','expired')),
  valid_at TEXT NOT NULL,                 -- earliest date any source said it (YYYY-MM-DD)
  last_said_at TEXT NOT NULL,             -- latest date any source said it; drives expiry
  invalid_at TEXT,                        -- set when a newer different value took over
  expired_at TEXT,
  superseded_by INTEGER REFERENCES claims(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (subject, predicate, value),
  CHECK (invalid_at IS NULL OR invalid_at >= valid_at)
);
CREATE INDEX claims_lookup ON claims(subject, predicate, status);
CREATE INDEX claims_valid ON claims(valid_at);
CREATE TABLE claim_sources (
  claim_id INTEGER NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
  item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  speaker TEXT,
  quote TEXT NOT NULL CHECK (length(quote) > 0),
  said_at TEXT NOT NULL,
  PRIMARY KEY (claim_id, item_id)
);
CREATE INDEX claim_sources_item ON claim_sources(item_id);
