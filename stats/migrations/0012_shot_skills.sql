-- The newer shot model (src/shotskill.ts). shot_beliefs: what we believe about each shooter, team and building (k = p:, d:, o:, b: + id, or 'ratings').
-- shot_luck: each finished game's score with shooting luck taken out, judged on what was known before it.
-- Plain tables on purpose: the nightly backup (guard/) pages by rowid and stops on a WITHOUT ROWID table.
CREATE TABLE IF NOT EXISTS shot_beliefs (k TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS shot_luck (event_id TEXT PRIMARY KEY, v INTEGER NOT NULL, away REAL NOT NULL, home REAL NOT NULL, sd REAL NOT NULL, made_at TEXT NOT NULL);
