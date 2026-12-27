-- Past seasons' play-by-play for the shot model. One row per calendar day, worked through by src/pastplays.ts; the games go in game_plays.
-- Apply by hand with IF NOT EXISTS (never `migrations apply --remote`).
CREATE TABLE IF NOT EXISTS past_days (
  day TEXT PRIMARY KEY,                      -- YYYYMMDD, ET
  season TEXT NOT NULL,
  sample INTEGER NOT NULL DEFAULT 0,         -- 1 = loaded first, to check the season has the same detail as this one
  tries INTEGER NOT NULL DEFAULT 0,
  done INTEGER NOT NULL DEFAULT 0,
  games INTEGER, saved INTEGER,              -- regular-season finals that day, and how many have plays
  shots INTEGER, spots INTEGER, typed INTEGER, timed INTEGER, -- field goal tries, and how many have a spot, a shot type seen this season, and a shooter plus clock
  note TEXT, checked_at TEXT);
