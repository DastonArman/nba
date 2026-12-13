-- Position judge (Dec 10): second-model verdicts and the held status. Nothing is deleted; held positions are hidden from query tools by default.
ALTER TABLE positions ADD COLUMN status TEXT NOT NULL DEFAULT 'ok';
ALTER TABLE positions ADD COLUMN judge_entailed TEXT;
ALTER TABLE positions ADD COLUMN judge_modality TEXT;
ALTER TABLE positions ADD COLUMN judge_holder_ok TEXT;
ALTER TABLE positions ADD COLUMN judge_needs_context TEXT;
ALTER TABLE positions ADD COLUMN judge_reason TEXT;
ALTER TABLE positions ADD COLUMN judge_version TEXT;
ALTER TABLE positions ADD COLUMN judged_at TEXT;
CREATE INDEX IF NOT EXISTS idx_positions_status ON positions(status);
