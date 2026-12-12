-- Audit fixes (Dec 10): context line for quotes that name no one, full speech-act label, quarantine of rejected rows, per-item version stamps.
ALTER TABLE positions ADD COLUMN context_note TEXT;
ALTER TABLE positions ADD COLUMN act_detail TEXT;
CREATE TABLE IF NOT EXISTS kb_quarantine (id INTEGER PRIMARY KEY, item_id INTEGER NOT NULL, block_id INTEGER, variant TEXT NOT NULL, stage TEXT NOT NULL, reason TEXT NOT NULL, raw TEXT NOT NULL, prompt_version TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS kb_item_versions (item_id INTEGER PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE, transcript_hash TEXT NOT NULL, label_version TEXT NOT NULL, prompt_version TEXT NOT NULL, extracted_at TEXT NOT NULL DEFAULT (datetime('now')));
