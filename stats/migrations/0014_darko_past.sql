-- What DARKO gave a player at the end of each season before this one (src/darkopast.ts), one row per player: {"2025-26":[DPM, offense, defense], ...}.
-- read_in is the season it was read in, so he is read again once a season, when there is a new one behind him. A page that couldn't be read keeps a note and no seasons.
CREATE TABLE IF NOT EXISTS darko_past (player_id INTEGER PRIMARY KEY, read_in TEXT NOT NULL, read_at TEXT NOT NULL, data TEXT, note TEXT);
