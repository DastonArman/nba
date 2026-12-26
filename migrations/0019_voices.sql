-- Dec 26 2026: who a speaker label or a credited source is. Apply by hand. One row for each text ever used, filled by the triggers, so no label can exist without a confirmed person or a plain "unsure".
-- `who` can only hold a key of `names`; src/namelist.ts (linkVoices) fills it. part: speaker = the voice on the show, source = the person a take is credited to.
CREATE TABLE IF NOT EXISTS voices (
  label TEXT NOT NULL, part TEXT NOT NULL CHECK (part IN ('speaker','source')),
  who TEXT REFERENCES names(key) ON UPDATE CASCADE,
  how TEXT NOT NULL DEFAULT 'new',   -- exact, spelling, by hand, unnamed ("a team executive", "Guest A"), or why it is unsure
  PRIMARY KEY (label, part));
CREATE INDEX IF NOT EXISTS voices_who ON voices(who);
CREATE TRIGGER IF NOT EXISTS voices_segment AFTER INSERT ON segments WHEN NEW.speaker IS NOT NULL BEGIN INSERT OR IGNORE INTO voices (label, part) VALUES (NEW.speaker, 'speaker'); END;
CREATE TRIGGER IF NOT EXISTS voices_segment_change AFTER UPDATE OF speaker ON segments WHEN NEW.speaker IS NOT NULL BEGIN INSERT OR IGNORE INTO voices (label, part) VALUES (NEW.speaker, 'speaker'); END;
CREATE TRIGGER IF NOT EXISTS voices_take AFTER INSERT ON positions BEGIN
  INSERT OR IGNORE INTO voices (label, part) SELECT NEW.speaker, 'speaker' WHERE NEW.speaker IS NOT NULL;
  INSERT OR IGNORE INTO voices (label, part) SELECT NEW.attributed_source, 'source' WHERE NEW.attributed_source IS NOT NULL; END;
CREATE TRIGGER IF NOT EXISTS voices_take_change AFTER UPDATE OF speaker, attributed_source ON positions BEGIN
  INSERT OR IGNORE INTO voices (label, part) SELECT NEW.speaker, 'speaker' WHERE NEW.speaker IS NOT NULL;
  INSERT OR IGNORE INTO voices (label, part) SELECT NEW.attributed_source, 'source' WHERE NEW.attributed_source IS NOT NULL; END;
INSERT OR IGNORE INTO voices (label, part) SELECT DISTINCT speaker, 'speaker' FROM segments WHERE speaker IS NOT NULL;
INSERT OR IGNORE INTO voices (label, part) SELECT DISTINCT speaker, 'speaker' FROM positions WHERE speaker IS NOT NULL;
INSERT OR IGNORE INTO voices (label, part) SELECT DISTINCT attributed_source, 'source' FROM positions WHERE attributed_source IS NOT NULL;
