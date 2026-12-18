CREATE TABLE IF NOT EXISTS injury_latest (
  player_id INTEGER PRIMARY KEY, status TEXT NOT NULL, reported_at TEXT, short_comment TEXT, long_comment TEXT,
  row_hash TEXT NOT NULL, first_seen TEXT NOT NULL, last_seen TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS injury_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT, player_id INTEGER NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('set','cleared')),
  status TEXT, reported_at TEXT, short_comment TEXT, row_hash TEXT, seen_at TEXT NOT NULL, snapshot_id INTEGER);
CREATE INDEX IF NOT EXISTS idx_injh_player ON injury_history(player_id, seen_at);
