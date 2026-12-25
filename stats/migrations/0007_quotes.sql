-- What coaches and players said after a game, from free postgame posts. One row per post we opened, so no post is opened twice.
CREATE TABLE IF NOT EXISTS game_quotes (
  url TEXT PRIMARY KEY, title TEXT NOT NULL, source TEXT NOT NULL, published TEXT NOT NULL,
  event_id TEXT,                 -- the game it is about; NULL when no game matched
  status TEXT NOT NULL CHECK (status IN ('ok','no_quotes','no_game','failed')),
  quotes TEXT,                   -- JSON: [{speaker, role, team, text, lead, unchecked}]
  tries INTEGER NOT NULL DEFAULT 1, note TEXT, fetched_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS game_quotes_event ON game_quotes(event_id);
