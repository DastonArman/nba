-- Lineups with >= 100 offensive possessions (PBPStats Type=Lineup per team). Latest only; snapshots table keeps the fetch log.
CREATE TABLE IF NOT EXISTS lineup_latest (
  season TEXT NOT NULL, phase TEXT NOT NULL, team_id INTEGER NOT NULL, lineup_key TEXT NOT NULL,
  names TEXT NOT NULL, vals TEXT NOT NULL, snapshot_id INTEGER NOT NULL,
  PRIMARY KEY (season, phase, team_id, lineup_key));
CREATE INDEX IF NOT EXISTS idx_lineup_team ON lineup_latest(team_id, season, phase);
