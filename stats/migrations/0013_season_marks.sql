-- Every player's season as averages and percentiles (src/seasonmarks.ts), 2000-01 to today. One row per player and season; player_id 0 holds the season's percentile cuts.
-- made_from says which version and which snapshots a season was worked out from, so an unchanged season is never worked out twice.
-- A plain table on purpose: the nightly backup (guard/) pages by rowid and stops on a WITHOUT ROWID table.
CREATE TABLE IF NOT EXISTS season_marks (season TEXT NOT NULL, player_id INTEGER NOT NULL, made_from TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (season, player_id));
CREATE INDEX IF NOT EXISTS idx_season_marks_player ON season_marks (player_id);
-- Each team's season as numbers and places in the league, same idea.
CREATE TABLE IF NOT EXISTS team_marks (season TEXT NOT NULL, team_id INTEGER NOT NULL, made_from TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (season, team_id));
