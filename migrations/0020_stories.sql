-- Dec 27 2026: one list of NBA stories, read by the daily brief, chat and the coming list page. Apply by hand before deploying src/bigstories.ts. Filled only by that file.
CREATE TABLE IF NOT EXISTS stories (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  what TEXT,                 -- what happened, as reported
  claim TEXT,                -- what people are saying, kept apart from what happened
  basis TEXT CHECK (basis IN ('reporter','on_record','clip','fan_posts','opinion')),
  standing TEXT NOT NULL CHECK (standing IN ('confirmed','reported','talk')),
  first_reporter TEXT, answer_to_it TEXT,
  court TEXT NOT NULL CHECK (court IN ('on','off')),
  kind TEXT NOT NULL CHECK (kind IN ('firing','trade','extension','ruling','expansion','injury','signing','game','other')),
  size INTEGER NOT NULL CHECK (size BETWEEN 0 AND 100),
  happened INTEGER NOT NULL DEFAULT 1 CHECK (happened IN (0,1)),  -- 0 = a rumor: interest, wishes, what a team might do
  private INTEGER NOT NULL DEFAULT 0 CHECK (private IN (0,1)),  -- family, health or dating with no real reporting: never shown
  event_id TEXT,             -- the game in game_reports, for a big performance or a blowout; those have no post behind them
  first_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  CHECK (standing <> 'talk' OR (claim IS NOT NULL AND basis IS NOT NULL)));
CREATE INDEX IF NOT EXISTS stories_first ON stories(first_at);
CREATE INDEX IF NOT EXISTS stories_event ON stories(event_id);
CREATE TABLE IF NOT EXISTS story_items (
  story_id INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  PRIMARY KEY (story_id, item_id));
CREATE INDEX IF NOT EXISTS story_items_item ON story_items(item_id);
CREATE TABLE IF NOT EXISTS story_names (
  story_id INTEGER NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  who TEXT NOT NULL REFERENCES names(key) ON UPDATE CASCADE,
  main INTEGER NOT NULL DEFAULT 0 CHECK (main IN (0,1)),        -- who the story is about, against a team added so a question about it finds the story
  PRIMARY KEY (story_id, who));
CREATE INDEX IF NOT EXISTS story_names_who ON story_names(who);
