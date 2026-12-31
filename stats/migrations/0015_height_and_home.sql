-- How tall a player is and where he was born, from ESPN's rosters: the line under his name on his page (src/whoishe.ts).
ALTER TABLE players ADD COLUMN height TEXT;
ALTER TABLE players ADD COLUMN birth_city TEXT;
ALTER TABLE players ADD COLUMN birth_state TEXT;
ALTER TABLE players ADD COLUMN birth_country TEXT;
