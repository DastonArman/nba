-- Dec 23: box-day ledger (so the season box-score gap fill never re-asks empty days), ESPN-vs-PBPStats minutes check, latest check summaries.
-- Apply by hand with IF NOT EXISTS (never `migrations apply --remote`).
CREATE TABLE IF NOT EXISTS box_days (day TEXT PRIMARY KEY, games INTEGER NOT NULL, final INTEGER NOT NULL, checked_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS minutes_check (
  season TEXT NOT NULL, phase TEXT NOT NULL, player_id INTEGER NOT NULL,
  espn_min REAL NOT NULL, espn_gp INTEGER NOT NULL, pbp_min REAL NOT NULL, pbp_gp INTEGER NOT NULL,
  diff REAL NOT NULL, status TEXT NOT NULL CHECK (status IN ('ok','off','gp_mismatch')), checked_at TEXT NOT NULL,
  PRIMARY KEY (season, phase, player_id));
CREATE TABLE IF NOT EXISTS source_checks (
  check_name TEXT NOT NULL, season TEXT NOT NULL, phase TEXT NOT NULL, run_at TEXT NOT NULL,
  n_compared INTEGER NOT NULL, n_ok INTEGER NOT NULL, n_off INTEGER NOT NULL, n_gp_mismatch INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pass','warn','incomplete')), detail TEXT NOT NULL,
  PRIMARY KEY (check_name, season, phase));
