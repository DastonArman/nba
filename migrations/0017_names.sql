-- Dec 26 2026: every name in the library is a row of `names` (a confirmed person, team, league or college) or says "unsure". Apply by hand. Additive: nothing reads these tables until 0018.
-- Filled by src/namelist.ts from the stats database and src/nameseed.ts.
CREATE TABLE IF NOT EXISTS names (
  key TEXT PRIMARY KEY CHECK (key = lower(trim(key)) AND length(key) > 1),   -- permanent; what a mention points to
  name TEXT NOT NULL,
  norm TEXT NOT NULL, bare TEXT NOT NULL,                                     -- compare forms: no punctuation; no Jr. or III
  kind TEXT NOT NULL CHECK (kind IN ('person','team','league','college','org')),
  birth_year INTEGER, role TEXT,
  active INTEGER NOT NULL DEFAULT 0 CHECK (active IN (0,1)),
  team TEXT REFERENCES names(key) ON UPDATE CASCADE,                          -- current players only, from the stats database
  stats_id INTEGER,                                                           -- players.player_id or teams.team_id in nba-stats
  proof TEXT NOT NULL,
  added_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (kind <> 'person' OR proof GLOB 'espn:[0-9]*' OR proof GLOB 'nba:[0-9]*' OR proof GLOB 'wikidata:Q[0-9]*' OR proof GLOB 'item:[0-9]*' OR proof GLOB 'https://?*'));
CREATE UNIQUE INDEX IF NOT EXISTS names_stats ON names(kind, stats_id) WHERE stats_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS names_norm ON names(norm);
CREATE INDEX IF NOT EXISTS names_bare ON names(bare);
CREATE TABLE IF NOT EXISTS name_spellings (
  spelling TEXT PRIMARY KEY CHECK (length(spelling) > 0),
  key TEXT NOT NULL REFERENCES names(key) ON UPDATE CASCADE ON DELETE CASCADE);
CREATE INDEX IF NOT EXISTS name_spellings_key ON name_spellings(key);
-- The new position_entities, filled next to the old one. `who` can only hold a key of `names`. With no `who` and no `topic`, the name reads "... (unsure)".
CREATE TABLE IF NOT EXISTS position_entities_next (
  position_id INTEGER NOT NULL REFERENCES positions(id) ON DELETE CASCADE,
  who TEXT REFERENCES names(key) ON UPDATE CASCADE,
  topic INTEGER NOT NULL DEFAULT 0 CHECK (topic = 0 OR (topic = 1 AND who IS NULL)),
  heard TEXT NOT NULL CHECK (heard = lower(trim(heard)) AND length(heard) > 0),   -- what the extractor wrote: evidence, never shown as a confirmed name
  role TEXT NOT NULL CHECK (role IN ('primary','compared','context')),
  inferred INTEGER NOT NULL DEFAULT 0,
  raw_mention TEXT,
  how TEXT NOT NULL,                                                              -- exact, spelling, sound, surname, topic, or why it is unsure
  entity TEXT NOT NULL GENERATED ALWAYS AS (coalesce(who, CASE topic WHEN 1 THEN heard ELSE heard || ' (unsure)' END)) STORED);
CREATE UNIQUE INDEX IF NOT EXISTS position_entities_one ON position_entities_next(position_id, entity);
CREATE INDEX IF NOT EXISTS position_entities_name ON position_entities_next(entity);
-- A person can not slip in as a topic.
CREATE TRIGGER IF NOT EXISTS position_entities_topic_new BEFORE INSERT ON position_entities_next WHEN NEW.topic = 1
  AND (EXISTS (SELECT 1 FROM names WHERE key = NEW.heard) OR EXISTS (SELECT 1 FROM name_spellings WHERE spelling = NEW.heard))
BEGIN SELECT RAISE(ABORT, 'a confirmed name can not be saved as a topic'); END;
CREATE TRIGGER IF NOT EXISTS position_entities_topic_change BEFORE UPDATE OF topic, heard ON position_entities_next WHEN NEW.topic = 1
  AND (EXISTS (SELECT 1 FROM names WHERE key = NEW.heard) OR EXISTS (SELECT 1 FROM name_spellings WHERE spelling = NEW.heard))
BEGIN SELECT RAISE(ABORT, 'a confirmed name can not be saved as a topic'); END;
