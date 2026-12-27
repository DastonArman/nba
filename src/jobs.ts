import type { Env } from "./ingest";
import { isSpendStop } from "./spend";

/** Cron-driven job runner. One job per tick (free-plan CPU and subrequest limits), claimed with a conditional UPDATE
 *  and a random lease token. Every later write is guarded by that token, so a stale worker cannot overwrite a newer one.
 *  A failed cron run is not retried by Cloudflare, so the next tick reclaims any job whose lease expired. */
export const LEASE_SECONDS = 300;
export const BACKOFF = [60, 300, 1800];
export const RETRY_STATUS = new Set([408, 425, 429, 500, 502, 503, 504, 529]);

export interface Job {
  id: string; kind: string; target: string; slot: string; payload: string; status: string;
  lease_token: string | null; lease_expires: number | null; attempts: number; max_attempts: number;
  run_after: number; reserved_usd: number; cost_usd: number; result: string | null; error: string | null;
}
export interface HandlerOut { result?: unknown; usd?: number; vendor?: string; model?: string }
export interface Handler {
  estimate(payload: any): number;                 // worst-case dollars, reserved before the handler runs
  run(env: Env, payload: any, job: Job): Promise<HandlerOut>;
}
/** Thrown by handlers: retry=true for timeouts, 429 and 503; anything else goes straight to dead. */
export class JobError extends Error { constructor(msg: string, public retry = false) { super(msg); } }

const now = () => Math.floor(Date.now() / 1000);
const rand = () => crypto.randomUUID();

/** Test handler. Real handlers (extraction, ingest sync) register here as they are built. */
export const HANDLERS: Record<string, Handler> = {
  selftest: {
    estimate: (p) => Number(p?.usd) || 0,
    async run(_env, p) {
      if (p?.sleepMs) await new Promise((r) => setTimeout(r, Math.min(Number(p.sleepMs), 5000)));
      if (p?.fail === "retry") throw new JobError("simulated 503", true);
      if (p?.fail === "hard") throw new JobError("simulated malformed output", false);
      return { result: { ok: true, echo: p?.echo ?? null }, usd: Number(p?.spend ?? p?.usd) || 0, vendor: "test", model: "selftest" };
    },
  },
};

export async function getSetting(env: Env, key: string): Promise<string> {
  return (await env.DB.prepare("SELECT value FROM jobs_settings WHERE key = ?").bind(key).first<{ value: string }>())?.value ?? "0";
}
/** One holder at a time for work that can outlast the every-minute cron. Expires by itself if the holder is killed. Returns a release function, or null when taken. */
export async function takeLease(env: Env, name: string, seconds: number): Promise<(() => Promise<unknown>) | null> {
  const t = Math.floor(Date.now() / 1000), key = `lease:${name}`, until = `${t + seconds}:${crypto.randomUUID().slice(0, 8)}`;
  const r = await env.DB.prepare("INSERT INTO jobs_settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = ?2 WHERE CAST(jobs_settings.value AS INTEGER) < ?3").bind(key, until, t).run();
  return r.meta.changes ? () => env.DB.prepare("DELETE FROM jobs_settings WHERE key = ? AND value = ?").bind(key, until).run() : null;
}
export async function setSetting(env: Env, key: string, value: string) {
  await env.DB.prepare("INSERT OR REPLACE INTO jobs_settings (key, value) VALUES (?,?)").bind(key, value).run();
}

/** Idempotent: the same (kind, target, slot) is one job forever. Returns false when it already existed. */
export async function enqueue(env: Env, kind: string, target: string, slot: string, payload: unknown = {}, opts: { max_attempts?: number; run_after?: number } = {}): Promise<boolean> {
  const t = now();
  const r = await env.DB.prepare(
    `INSERT OR IGNORE INTO jobs (id, kind, target, slot, payload, max_attempts, run_after, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)`,
  ).bind(`${kind}:${target}:${slot}`, kind, target, slot, JSON.stringify(payload ?? {}), opts.max_attempts ?? 3, opts.run_after ?? 0, t, t).run();
  return r.meta.changes > 0;
}

/** Atomic claim of one due job, or one whose lease expired. Out-of-attempts jobs are swept to dead first. */
export async function claim(env: Env, t = now()): Promise<Job | null> {
  await env.DB.prepare(
    "UPDATE jobs SET status = 'dead', error = COALESCE(error, 'lease expired too many times'), lease_token = NULL, updated_at = ? WHERE status = 'running' AND lease_expires < ? AND attempts >= max_attempts",
  ).bind(t, t).run();
  const token = rand();
  return (await env.DB.prepare(
    `UPDATE jobs SET status = 'running', lease_token = ?, lease_expires = ?, attempts = attempts + 1, updated_at = ?
     WHERE id = (SELECT id FROM jobs WHERE attempts < max_attempts AND ((status = 'pending' AND run_after <= ?) OR (status = 'running' AND lease_expires < ?)) ORDER BY run_after, created_at LIMIT 1)
     RETURNING *`,
  ).bind(token, t + LEASE_SECONDS, t, t, t).first<Job>()) ?? null;
}

const monthStart = (t: number) => { const d = new Date(t * 1000); return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000); };
const dayStart = (t: number) => t - (t % 86400);

/** Reserve worst-case spend before any paid call. One conditional INSERT checks the kill switch and both caps, so two ticks cannot both pass. */
export async function reserve(env: Env, job: Job, usd: number, t = now()): Promise<boolean> {
  if (usd <= 0) return true;
  const r = await env.DB.prepare(
    `INSERT INTO spend_ledger (ts, job_id, kind, usd, note)
     SELECT ?, ?, 'reserve', ?, 'reserve'
     WHERE COALESCE((SELECT value FROM jobs_settings WHERE key = 'kill'), '0') != '1'
       AND (SELECT COALESCE(SUM(usd), 0) FROM spend_ledger WHERE ts >= ?) + ? <= COALESCE((SELECT CAST(value AS REAL) FROM jobs_settings WHERE key = 'monthly_cap_usd'), 0)
       AND (SELECT COALESCE(SUM(usd), 0) FROM spend_ledger WHERE ts >= ?) + ? <= COALESCE((SELECT CAST(value AS REAL) FROM jobs_settings WHERE key = 'daily_cap_usd'), 0)`,
  ).bind(t, job.id, usd, monthStart(t), usd, dayStart(t), usd).run();
  if (!r.meta.changes) return false;
  await env.DB.prepare("UPDATE jobs SET reserved_usd = ? WHERE id = ? AND lease_token = ?").bind(usd, job.id, job.lease_token).run();
  return true;
}

/** Commit result, release the reserve, book actual spend and clear the lease in one batch. Every statement is guarded by the lease token. */
export async function complete(env: Env, job: Job, out: HandlerOut, t = now()): Promise<boolean> {
  const usd = out.usd ?? 0, held = job.reserved_usd;
  const guard = "EXISTS (SELECT 1 FROM jobs WHERE id = ? AND lease_token = ? AND status = 'running')";
  const res = await env.DB.batch([
    env.DB.prepare(`INSERT INTO spend_ledger (ts, job_id, kind, usd, vendor, model, note) SELECT ?, ?, 'release', ?, NULL, NULL, 'release' WHERE ${guard} AND ? > 0`).bind(t, job.id, -held, job.id, job.lease_token, held),
    env.DB.prepare(`INSERT INTO spend_ledger (ts, job_id, kind, usd, vendor, model, note) SELECT ?, ?, 'actual', ?, ?, ?, 'actual' WHERE ${guard} AND ? > 0`).bind(t, job.id, usd, out.vendor ?? null, out.model ?? null, job.id, job.lease_token, usd),
    env.DB.prepare("UPDATE jobs SET status = 'done', result = ?, cost_usd = ?, reserved_usd = 0, lease_token = NULL, lease_expires = NULL, error = NULL, updated_at = ? WHERE id = ? AND lease_token = ? AND status = 'running'")
      .bind(JSON.stringify(out.result ?? null), usd, t, job.id, job.lease_token),
  ]);
  return (res[2].meta.changes ?? 0) > 0;
}

export async function fail(env: Env, job: Job, err: string, retry: boolean, t = now()): Promise<boolean> {
  const dead = !retry || job.attempts >= job.max_attempts;
  const guard = "EXISTS (SELECT 1 FROM jobs WHERE id = ? AND lease_token = ? AND status = 'running')";
  const res = await env.DB.batch([
    env.DB.prepare(`INSERT INTO spend_ledger (ts, job_id, kind, usd, note) SELECT ?, ?, 'release', ?, 'release on failure' WHERE ${guard} AND ? > 0`).bind(t, job.id, -job.reserved_usd, job.id, job.lease_token, job.reserved_usd),
    env.DB.prepare("UPDATE jobs SET status = ?, error = ?, reserved_usd = 0, lease_token = NULL, lease_expires = NULL, run_after = ?, updated_at = ? WHERE id = ? AND lease_token = ? AND status = 'running'")
      .bind(dead ? "dead" : "pending", err.slice(0, 500), t + (BACKOFF[Math.min(job.attempts - 1, BACKOFF.length - 1)] ?? 1800), t, job.id, job.lease_token),
  ]);
  return (res[1].meta.changes ?? 0) > 0;
}

/** Park a job that could not reserve budget: back to pending, attempt not burned, retry in 15 minutes. */
async function park(env: Env, job: Job, why: string, t: number) {
  await env.DB.prepare("UPDATE jobs SET status = 'pending', attempts = attempts - 1, error = ?, lease_token = NULL, lease_expires = NULL, run_after = ?, updated_at = ? WHERE id = ? AND lease_token = ?")
    .bind(why, t + 900, t, job.id, job.lease_token).run();
}

export interface TickResult { ran: string | null; outcome: "idle" | "killed" | "done" | "retry" | "dead" | "parked" | "lost-lease" | "no-handler" }

export async function tick(env: Env, handlers: Record<string, Handler> = HANDLERS, t = now()): Promise<TickResult> {
  if ((await getSetting(env, "kill")) === "1") return { ran: null, outcome: "killed" };
  const job = await claim(env, t);
  if (!job) return { ran: null, outcome: "idle" };
  const h = handlers[job.kind];
  if (!h) { await fail(env, job, `no handler for ${job.kind}`, false, t); return { ran: job.id, outcome: "no-handler" }; }
  let payload: unknown = {};
  try { payload = JSON.parse(job.payload); } catch { /* handler sees {} */ }
  if (!(await reserve(env, job, h.estimate(payload), t))) { await park(env, job, "budget: kill switch or cap", t); return { ran: job.id, outcome: "parked" }; }
  job.reserved_usd = h.estimate(payload);
  try {
    const out = await h.run(env, payload, job);
    return { ran: job.id, outcome: (await complete(env, job, out)) ? "done" : "lost-lease" };
  } catch (e) {
    if (isSpendStop(e)) { // nothing was bought, so the reserve goes back and the job waits without losing a try
      await fail(env, { ...job, attempts: 1, max_attempts: 2 }, String((e as Error).message), true);
      await env.DB.prepare("UPDATE jobs SET attempts = MAX(0, attempts - 1), run_after = ? WHERE id = ? AND status = 'pending'").bind(now() + 900, job.id).run();
      return { ran: job.id, outcome: "parked" };
    }
    const retry = e instanceof JobError ? e.retry : false;
    const ok = await fail(env, job, String((e as Error)?.message ?? e), retry), again = retry && job.attempts < job.max_attempts;
    (again ? console.warn : console.error)(`job ${job.kind} ${again ? "failed, will retry" : "failed for good"}:`, e);
    return { ran: job.id, outcome: !ok ? "lost-lease" : again ? "retry" : "dead" };
  }
}

export async function status(env: Env) {
  const t = now();
  const jobs = (await env.DB.prepare("SELECT status, COUNT(*) n FROM jobs GROUP BY status").all<{ status: string; n: number }>()).results;
  const spend = (await env.DB.prepare("SELECT COALESCE(SUM(usd),0) m, COALESCE(SUM(CASE WHEN ts >= ? THEN usd ELSE 0 END),0) d FROM spend_ledger WHERE ts >= ?").bind(dayStart(t), monthStart(t)).first<{ m: number; d: number }>())!;
  return {
    kill: (await getSetting(env, "kill")) === "1", monthly_cap_usd: Number(await getSetting(env, "monthly_cap_usd")), daily_cap_usd: Number(await getSetting(env, "daily_cap_usd")),
    month_committed_usd: Math.round(spend.m * 1e6) / 1e6, today_committed_usd: Math.round(spend.d * 1e6) / 1e6,
    jobs: Object.fromEntries(jobs.map((j) => [j.status, j.n])),
    stuck_leases: (await env.DB.prepare("SELECT COUNT(*) n FROM jobs WHERE status = 'running' AND lease_expires < ?").bind(t).first<{ n: number }>())!.n,
  };
}
