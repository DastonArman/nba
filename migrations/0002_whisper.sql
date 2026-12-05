-- Server-side podcast transcription queue (Workers AI Whisper). Disabled until WHISPER_MAX_USD > 0.
CREATE TABLE whisper_jobs (
  id INTEGER PRIMARY KEY,
  source TEXT NOT NULL,
  external_id TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  url TEXT,
  published_at TEXT NOT NULL,
  audio_url TEXT NOT NULL,
  final_url TEXT,
  total_bytes INTEGER,
  duration_s INTEGER,
  next_byte INTEGER NOT NULL DEFAULT 0,
  text TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',  -- pending | done | failed
  error TEXT,
  usd REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
