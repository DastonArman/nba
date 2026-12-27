-- Dec 27 2026: finds what was said about a person or team without reading every mention. Applied by hand to the live and test databases.
-- Without it one lookup read 133,000 rows, and the News page did 43 of them per visit, which took the site down for half a minute.
CREATE INDEX IF NOT EXISTS position_entities_who ON position_entities(who, role);
