-- Head-to-head model test jobs. One row = one question x one model x one rep. Safe to drop after the test.
CREATE TABLE IF NOT EXISTS eval_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  qid TEXT NOT NULL, category TEXT NOT NULL, question TEXT NOT NULL,
  model TEXT NOT NULL, rep INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'pending',   -- pending | done
  ms INTEGER, retrieved INTEGER, claims INTEGER, quotes_ok INTEGER, attr_named INTEGER, attr_ok INTEGER,
  error TEXT, detail TEXT, ran_at TEXT
);
CREATE INDEX IF NOT EXISTS eval_pending ON eval_jobs(status, id);
