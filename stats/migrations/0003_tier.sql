-- Apply by hand once (ALTER is not idempotent): ALTER TABLE metrics ADD COLUMN tier TEXT NOT NULL DEFAULT 'hidden';
-- tier: core | detail | hidden. Answers show core+detail (the "Broad 24"); hidden stays queryable by name only.
ALTER TABLE metrics ADD COLUMN tier TEXT NOT NULL DEFAULT 'hidden';
CREATE INDEX IF NOT EXISTS idx_metrics_tier ON metrics(tier);
