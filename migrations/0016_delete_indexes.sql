-- Dec 25: deleting an old episode build checked these foreign keys by scanning whole tables once per deleted row
-- (4.8M rows read per 100 positions), so the swap job was cut off after two episodes. Apply by hand with IF NOT EXISTS.
CREATE INDEX IF NOT EXISTS reactions_position ON reactions(position_id);
CREATE INDEX IF NOT EXISTS reactions_segment ON reactions(segment_id);
CREATE INDEX IF NOT EXISTS positions_prev ON positions(prev_position_id);
