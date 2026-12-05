-- Append-only daily snapshots of raw ESPN payloads (never UPDATE/DELETE).
CREATE TABLE snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,          -- ET date YYYY-MM-DD
  kind TEXT NOT NULL CHECK (kind IN ('scoreboard','injuries','rosters','form')),
  fetched_at TEXT NOT NULL,    -- ISO UTC
  payload TEXT NOT NULL
);
CREATE INDEX idx_snapshots_lookup ON snapshots(kind, date, id DESC);

-- One vote per game (latest wins); feature_keys is a JSON array.
CREATE TABLE votes (
  game_id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  vote TEXT NOT NULL CHECK (vote IN ('up','down')),
  feature_keys TEXT NOT NULL,
  voted_at TEXT NOT NULL
);
