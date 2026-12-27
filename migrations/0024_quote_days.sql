-- Dec 27 2026: what players said, one row a morning, for the News page (src/pquotes.ts). Applied by hand to the live and test databases before the deploy.
CREATE TABLE IF NOT EXISTS quote_days (day TEXT PRIMARY KEY, status TEXT NOT NULL, at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, usd REAL NOT NULL DEFAULT 0, cutoff TEXT, picks TEXT, note TEXT);
