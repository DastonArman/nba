-- Dec 27 2026: one tap on a game, "want to watch" (1) or "not for us" (-1), and the night as it looked when they tapped (src/taps.ts). The code also creates these on the first tap.
CREATE TABLE IF NOT EXISTS game_taps (event_id TEXT NOT NULL, who TEXT NOT NULL, night TEXT NOT NULL, tap INTEGER NOT NULL CHECK (tap IN (1, -1)), late_tap INTEGER NOT NULL, at TEXT NOT NULL, PRIMARY KEY (event_id, who));
CREATE TABLE IF NOT EXISTS tap_nights (night TEXT PRIMARY KEY, games TEXT NOT NULL, at TEXT NOT NULL);
