-- Dec 25: every finished game's play-by-play, one compressed row per game (~10 KB). Written by src/plays.ts.
-- Apply by hand with IF NOT EXISTS (never `migrations apply --remote`).
CREATE TABLE IF NOT EXISTS game_plays (
  event_id TEXT PRIMARY KEY,                 -- ESPN event id = snapshots.split of the box score
  season TEXT, phase TEXT,
  tip_utc TEXT,                              -- tip-off, UTC: a night game's UTC date is the day after its ET date
  home_espn_id TEXT, away_espn_id TEXT, home_score INTEGER, away_score INTEGER,
  n_plays INTEGER NOT NULL DEFAULT 0,
  missing_pts INTEGER,                       -- final score minus points on the listed plays; not 0 = ESPN left plays out, so take counts from the box score
  data BLOB,                                 -- gzipped JSON, see GamePlays in src/plays.ts; NULL when rejected
  status TEXT NOT NULL CHECK (status IN ('ok','rejected')),
  tries INTEGER NOT NULL DEFAULT 1, note TEXT, fetched_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS game_plays_tip ON game_plays(tip_utc);
