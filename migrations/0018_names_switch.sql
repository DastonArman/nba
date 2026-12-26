-- The switch: run by hand, both lines in one batch, once src/namelist.ts has filled position_entities_next and every check in kb_report names:relink passes.
-- Undo: the same two renames the other way round (for takes saved since, `heard` holds the old text). The site notices by itself (keyFor and namesLive in src/namelist.ts).
ALTER TABLE position_entities RENAME TO position_entities_old;
ALTER TABLE position_entities_next RENAME TO position_entities;
