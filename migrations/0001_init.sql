CREATE TABLE sources (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'email',
  match TEXT NOT NULL UNIQUE,          -- lowercase substring of the sender address
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE items (
  id INTEGER PRIMARY KEY,
  source_id INTEGER NOT NULL REFERENCES sources(id),
  external_id TEXT NOT NULL UNIQUE,    -- e.g. gmail:<messageId>
  title TEXT NOT NULL,
  author TEXT,
  url TEXT,
  published_at TEXT NOT NULL,          -- ISO 8601 UTC
  ingested_at TEXT NOT NULL DEFAULT (datetime('now')),
  body TEXT NOT NULL
);
CREATE INDEX idx_items_pub ON items(published_at DESC);
CREATE INDEX idx_items_source ON items(source_id);
CREATE TABLE chunks (
  id INTEGER PRIMARY KEY,
  item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL,
  text TEXT NOT NULL
);
CREATE INDEX idx_chunks_item ON chunks(item_id);
CREATE VIRTUAL TABLE chunks_fts USING fts5(text, content='chunks', content_rowid='id');
CREATE TRIGGER chunks_ai AFTER INSERT ON chunks BEGIN
  INSERT INTO chunks_fts(rowid, text) VALUES (new.id, new.text);
END;
CREATE TRIGGER chunks_ad AFTER DELETE ON chunks BEGIN
  INSERT INTO chunks_fts(chunks_fts, rowid, text) VALUES ('delete', old.id, old.text);
END;
INSERT INTO sources (name, match) VALUES
  ('Zach Lowe', 'zachlowe@substack.com'),
  ('TrueHoop', 'truehoop@substack.com'),
  ('Dunc''d On Prime', 'duncdonprime@');
