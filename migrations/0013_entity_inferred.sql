-- Dec 13: entity links with no name evidence in the quoted turns are marked inferred (Daston card: keep + mark). Applied live by hand.
ALTER TABLE position_entities ADD COLUMN inferred INTEGER NOT NULL DEFAULT 0;
