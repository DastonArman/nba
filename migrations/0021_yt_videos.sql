-- Dec 27 2026: the NBA videos people watched most on YouTube, for src/ytwatch.ts. Apply by hand before deploying it.
-- YouTube's rules: rows go within 30 days, are shown as YouTube's, and are never mixed into the size of a story.
CREATE TABLE IF NOT EXISTS yt_videos (
  video_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,       -- the uploader's words: a claim, never a fact
  channel TEXT NOT NULL,
  views INTEGER NOT NULL,
  published_at TEXT NOT NULL,
  fetched_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS yt_videos_fetched ON yt_videos(fetched_at);
CREATE TABLE IF NOT EXISTS yt_names (
  video_id TEXT NOT NULL REFERENCES yt_videos(video_id) ON DELETE CASCADE,
  who TEXT NOT NULL REFERENCES names(key) ON UPDATE CASCADE,
  PRIMARY KEY (video_id, who));
CREATE INDEX IF NOT EXISTS yt_names_who ON yt_names(who);
