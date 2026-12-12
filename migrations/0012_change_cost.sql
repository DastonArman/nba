-- Change-cost fixes (locked scaling plan, Dec 11). Apply by hand to live D1 only after review; nothing here runs on its own.
-- F2: deleting a segment must never silently delete the quotes that cite it. Rebuild both tables without ON DELETE CASCADE on segment_id.
CREATE TABLE position_quotes_new (position_id INTEGER NOT NULL REFERENCES positions(id) ON DELETE CASCADE, segment_id INTEGER NOT NULL REFERENCES segments(id), quote TEXT NOT NULL CHECK (length(quote) >= 8), role TEXT NOT NULL CHECK (role IN ('thesis','concession','evidence')), PRIMARY KEY (position_id, segment_id, quote));
INSERT INTO position_quotes_new SELECT position_id, segment_id, quote, role FROM position_quotes;
DROP TABLE position_quotes;
ALTER TABLE position_quotes_new RENAME TO position_quotes;
CREATE INDEX IF NOT EXISTS position_quotes_segment ON position_quotes(segment_id);
CREATE TABLE reactions_new (id INTEGER PRIMARY KEY, position_id INTEGER NOT NULL REFERENCES positions(id) ON DELETE CASCADE, segment_id INTEGER NOT NULL REFERENCES segments(id), speaker TEXT NOT NULL, type TEXT NOT NULL CHECK (type IN ('cosign','pushback')));
INSERT INTO reactions_new SELECT id, position_id, segment_id, speaker, type FROM reactions;
DROP TABLE reactions;
ALTER TABLE reactions_new RENAME TO reactions;

-- F3: an episode build is a hidden shadow item until its gates pass and its vectors exist; only ep_status = 'live' is served.
ALTER TABLE items ADD COLUMN ep_status TEXT NOT NULL DEFAULT 'live';   -- live | staging | pending_vec | retired
ALTER TABLE items ADD COLUMN build_of INTEGER;                          -- shadow item -> the live item it will replace
ALTER TABLE items ADD COLUMN legacy INTEGER NOT NULL DEFAULT 0;         -- 1 = built before Stage 0 gates; search skips it when setting exclude_legacy = 1
CREATE INDEX IF NOT EXISTS idx_items_status ON items(ep_status);
CREATE TABLE IF NOT EXISTS kb_builds (
  build_id TEXT PRIMARY KEY,
  live_item_id INTEGER NOT NULL,          -- the item being replaced
  shadow_item_id INTEGER NOT NULL,        -- the new build
  reason TEXT NOT NULL,                   -- text_change | boundary_change
  transcript_hash TEXT NOT NULL,
  label_version TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'staging' CHECK (status IN ('staging','pending_vec','live','failed','superseded')),
  gates TEXT,
  created_at INTEGER NOT NULL,
  pending_since INTEGER,
  alerted INTEGER NOT NULL DEFAULT 0,
  finished_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_kb_builds_status ON kb_builds(status);

-- F4: one version_id per episode build, stamped on every derived row.
ALTER TABLE kb_item_versions ADD COLUMN version_id TEXT;
ALTER TABLE topic_blocks ADD COLUMN version_id TEXT;
ALTER TABLE positions ADD COLUMN version_id TEXT;
ALTER TABLE episode_digests ADD COLUMN version_id TEXT;

-- F6: the words as spoken, next to the linked entity.
ALTER TABLE position_entities ADD COLUMN raw_mention TEXT;

-- F5: inventory of raw ASR word JSON and labeler output kept in R2.
CREATE TABLE IF NOT EXISTS kb_artifacts (external_id TEXT NOT NULL, kind TEXT NOT NULL, r2_key TEXT NOT NULL, bytes INTEGER NOT NULL, sha256 TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (external_id, kind));
