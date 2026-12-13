-- Dec 13: sub-turn passages (about 900 chars, cut at word boundaries) for keyword + meaning search of long turns.
-- Rows follow their segment (cascade); FTS is external-content with triggers like segments_fts. embedded=1 once the vector is in nba-kb-passages.
CREATE TABLE IF NOT EXISTS passages (id INTEGER PRIMARY KEY AUTOINCREMENT, seg_id INTEGER NOT NULL REFERENCES segments(id) ON DELETE CASCADE, item_id INTEGER NOT NULL, off INTEGER NOT NULL, text TEXT NOT NULL, embedded INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS passages_seg ON passages(seg_id);
CREATE INDEX IF NOT EXISTS passages_item ON passages(item_id);
CREATE INDEX IF NOT EXISTS passages_todo ON passages(embedded, item_id);
CREATE VIRTUAL TABLE IF NOT EXISTS passages_fts USING fts5(text, content='passages', content_rowid='id');
CREATE TRIGGER IF NOT EXISTS passages_ai AFTER INSERT ON passages BEGIN INSERT INTO passages_fts(rowid, text) VALUES (new.id, new.text); END;
CREATE TRIGGER IF NOT EXISTS passages_ad AFTER DELETE ON passages BEGIN INSERT INTO passages_fts(passages_fts, rowid, text) VALUES ('delete', old.id, old.text); END;
