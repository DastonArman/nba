-- Cron-driven job queue: deterministic work ids, leases, retries, and a spend ledger with a kill switch.
CREATE TABLE jobs (
  id TEXT PRIMARY KEY,                   -- kind:target:slot, so the same work can only exist once
  kind TEXT NOT NULL,
  target TEXT NOT NULL,
  slot TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending', -- pending | running | done | dead
  lease_token TEXT,
  lease_expires INTEGER,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  run_after INTEGER NOT NULL DEFAULT 0,
  reserved_usd REAL NOT NULL DEFAULT 0,
  cost_usd REAL NOT NULL DEFAULT 0,
  result TEXT,
  error TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (kind, target, slot)
);
CREATE INDEX jobs_due ON jobs(status, run_after);
CREATE INDEX jobs_lease ON jobs(status, lease_expires);
-- usd is signed: reserve (+), release (-), actual (+). SUM(usd) is the money committed or spent.
CREATE TABLE spend_ledger (
  id INTEGER PRIMARY KEY,
  ts INTEGER NOT NULL,
  job_id TEXT,
  kind TEXT NOT NULL,                    -- reserve | release | actual
  usd REAL NOT NULL,
  vendor TEXT,
  model TEXT,
  note TEXT
);
CREATE INDEX spend_ts ON spend_ledger(ts);
CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
-- Safe defaults: nothing may spend until a cap is set on purpose.
INSERT INTO jobs_settings (key, value) VALUES ('kill', '0'), ('monthly_cap_usd', '0'), ('daily_cap_usd', '0');
