-- How long a page took to open inside the app, on Daston's and Deanna's phones (src/phone.ts). `page` is the kind of page ("/game"), never which one. Rows older than 60 days are deleted by the watchdog.
CREATE TABLE IF NOT EXISTS page_times (at INTEGER NOT NULL, page TEXT NOT NULL, ms INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS page_times_at ON page_times (at);
