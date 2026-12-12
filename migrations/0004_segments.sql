-- Speaker-attributed segments (from the Mac pipeline) searched before the old text chunks, plus name aliases.
CREATE TABLE segments (
  id INTEGER PRIMARY KEY,
  item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL,
  start_s REAL,                          -- seconds from episode start, when known
  speaker TEXT,                          -- null when unknown; never guessed without probably = 1
  probably INTEGER NOT NULL DEFAULT 0,   -- 1 = best guess, flagged to the reader
  conf REAL,                             -- diarization confidence 0..1
  kind TEXT NOT NULL DEFAULT 'analysis', -- analysis | banter | ad | report
  text TEXT NOT NULL
);
CREATE INDEX idx_segments_item ON segments(item_id, idx);
CREATE INDEX idx_segments_speaker ON segments(speaker);
CREATE VIRTUAL TABLE segments_fts USING fts5(text, content='segments', content_rowid='id');
CREATE TRIGGER segments_ai AFTER INSERT ON segments BEGIN
  INSERT INTO segments_fts(rowid, text) VALUES (new.id, new.text);
END;
CREATE TRIGGER segments_ad AFTER DELETE ON segments BEGIN
  INSERT INTO segments_fts(segments_fts, rowid, text) VALUES ('delete', old.id, old.text);
END;
-- A query for either side of a pair also searches the other (transcription errors, nicknames).
CREATE TABLE aliases (
  alias TEXT PRIMARY KEY,                -- lowercase
  canonical TEXT NOT NULL                -- lowercase
);
INSERT INTO aliases (alias, canonical) VALUES
  ('coronet', 'kornet'), ('klingin', 'clingan'), ('klingan', 'clingan'), ('wemby', 'wembanyama'),
  ('wemenyama', 'wembanyama'), ('yokic', 'jokic'), ('yokich', 'jokic'), ('giannis', 'antetokounmpo'), ('sga', 'gilgeous-alexander');
