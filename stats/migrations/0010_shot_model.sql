-- The shot model (src/shotmodel.ts). shot_totals: running totals per shooter, building, opponent and league. shot_games: each finished game's
-- score with shooting luck taken out, judged on what was known before it.
-- Plain tables on purpose: the nightly backup (guard/) pages by rowid and stops on a WITHOUT ROWID table.
CREATE TABLE IF NOT EXISTS shot_totals (k TEXT PRIMARY KEY, r REAL NOT NULL, w REAL NOT NULL, d REAL NOT NULL);
CREATE TABLE IF NOT EXISTS shot_games (event_id TEXT PRIMARY KEY, v INTEGER NOT NULL, away REAL NOT NULL, home REAL NOT NULL, sd REAL NOT NULL, sides TEXT NOT NULL, made_at TEXT NOT NULL);
