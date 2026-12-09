-- nba-stats D1 (separate from nba-kb). Apply by hand / API with IF NOT EXISTS; never `migrations apply --remote`.
CREATE TABLE IF NOT EXISTS teams (
  team_id INTEGER PRIMARY KEY AUTOINCREMENT,
  espn_id TEXT UNIQUE NOT NULL, nba_id TEXT, abbr TEXT NOT NULL, name TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS players (
  player_id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, name_norm TEXT NOT NULL,
  espn_id TEXT UNIQUE, nba_id TEXT UNIQUE, bbref_slug TEXT, tb_key TEXT, pbp_id TEXT, darko_id TEXT,
  birth_date TEXT, position TEXT,
  team_espn_id TEXT,            -- ONLY ever written from the ESPN roster ingest
  active INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_players_norm ON players(name_norm);
CREATE INDEX IF NOT EXISTS idx_players_team ON players(team_espn_id);
CREATE TABLE IF NOT EXISTS id_unresolved (
  source TEXT NOT NULL, source_key TEXT NOT NULL, name TEXT, team_hint TEXT,
  first_seen TEXT NOT NULL, last_tried TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 1, reason TEXT,
  PRIMARY KEY (source, source_key));
CREATE TABLE IF NOT EXISTS metrics (
  metric_key TEXT PRIMARY KEY, source TEXT NOT NULL, model TEXT NOT NULL, label TEXT NOT NULL,
  unit TEXT, higher_better INTEGER NOT NULL DEFAULT 1, min REAL, max REAL, definition_url TEXT);
CREATE TABLE IF NOT EXISTS snapshots (
  snapshot_id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL, dataset TEXT NOT NULL, season TEXT, phase TEXT, split TEXT,
  source_as_of TEXT, fetched_at TEXT NOT NULL, url TEXT NOT NULL, row_count INTEGER NOT NULL,
  checksum TEXT, status TEXT NOT NULL CHECK (status IN ('ok','rejected','failed')), note TEXT);
CREATE INDEX IF NOT EXISTS idx_snap ON snapshots(source, dataset, fetched_at);
CREATE TABLE IF NOT EXISTS stat_rows (
  snapshot_id INTEGER NOT NULL, entity_kind TEXT NOT NULL CHECK (entity_kind IN ('player','team')),
  entity_id INTEGER NOT NULL, sample REAL, vals TEXT NOT NULL, row_hash TEXT NOT NULL,
  PRIMARY KEY (snapshot_id, entity_kind, entity_id));
CREATE TABLE IF NOT EXISTS stat_latest (
  source TEXT NOT NULL, dataset TEXT NOT NULL, season TEXT NOT NULL, phase TEXT NOT NULL, split TEXT NOT NULL,
  entity_kind TEXT NOT NULL, entity_id INTEGER NOT NULL, vals TEXT NOT NULL, row_hash TEXT NOT NULL, snapshot_id INTEGER NOT NULL,
  PRIMARY KEY (source, dataset, season, phase, split, entity_kind, entity_id));
