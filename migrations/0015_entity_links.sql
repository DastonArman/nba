-- Dec 23: library entity text -> stats registry (nba-stats D1) ids. Apply by hand with IF NOT EXISTS.
-- Only unambiguous matches are stored (rules: stats/src/links.ts). Unlinked entities simply have no row.
CREATE TABLE IF NOT EXISTS entity_links (
  entity TEXT PRIMARY KEY CHECK (entity = lower(trim(entity)) AND length(entity) > 0),
  kind TEXT NOT NULL CHECK (kind IN ('player','team')),
  stats_id INTEGER NOT NULL,            -- players.player_id / teams.team_id in the nba-stats D1
  stats_name TEXT NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('name','name_no_suffix','nickname','team_name','team_nickname')),
  linked_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS entity_links_target ON entity_links(kind, stats_id);
