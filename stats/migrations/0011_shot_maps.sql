-- Each regular shooter's season on the floor (src/shotmap.ts): where his shots come from, his points per shot by area with fouls counted, and his percentiles.
-- One row per player and season, rewritten after new finals. A plain table on purpose: the nightly backup (guard/) stops on a WITHOUT ROWID table.
CREATE TABLE IF NOT EXISTS shot_maps (season TEXT NOT NULL, espn_id TEXT NOT NULL, v INTEGER NOT NULL, games INTEGER NOT NULL, through TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (season, espn_id));
