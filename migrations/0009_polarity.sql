-- Coarse polarity tag (applied by hand on live D1, IF-NOT-EXISTS style via pragma check)
ALTER TABLE positions ADD COLUMN polarity TEXT;
ALTER TABLE positions ADD COLUMN polarity_basis TEXT;
UPDATE positions SET polarity = CASE stance WHEN 'bullish' THEN 'positive' WHEN 'bearish' THEN 'negative' ELSE 'mixed' END,
  polarity_basis = CASE WHEN conviction='firm' AND speech_act IN ('genuine','concession') THEN 'firm' ELSE 'soft' END WHERE polarity IS NULL;
INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('kb_eps_per_day', '85');
