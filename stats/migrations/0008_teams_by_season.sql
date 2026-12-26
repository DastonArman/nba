-- Dec 26 2026: which teams a player played for in each season (PBPStats, back to 2000-01), and who ESPN lists as head coach, by day. Additive. Apply by hand.
CREATE TABLE IF NOT EXISTS player_teams (
  player_id INTEGER NOT NULL REFERENCES players(player_id),
  season TEXT NOT NULL,                      -- "2025-26", regular season
  team_id INTEGER NOT NULL REFERENCES teams(team_id),   -- the franchise: Seattle is Oklahoma City
  games INTEGER NOT NULL, minutes REAL NOT NULL,
  PRIMARY KEY (player_id, season, team_id));
CREATE INDEX IF NOT EXISTS player_teams_season ON player_teams(season);
CREATE TABLE IF NOT EXISTS coaches (
  espn_id TEXT NOT NULL, team_espn_id TEXT NOT NULL, name TEXT NOT NULL,
  first_seen TEXT NOT NULL, last_seen TEXT NOT NULL,     -- the days ESPN's team page named him head coach
  PRIMARY KEY (espn_id, team_espn_id));
