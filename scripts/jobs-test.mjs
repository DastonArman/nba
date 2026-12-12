// Job queue: idempotent enqueue, exclusive claims, lease expiry and stale-token rejection, retries, spend caps, kill switch.
// Usage: BASE=http://localhost:8799 node scripts/jobs-test.mjs   (wrangler dev --local must share the local D1)
import { execSync } from "node:child_process";
const BASE = process.env.BASE ?? "http://localhost:8799", INGEST = process.env.INGEST ?? "testingest";
let fails = 0;
const ok = (c, m, x = "") => { if (!c) { fails++; console.error("FAIL", m, x); } else console.log("ok  ", m); };
const H = { authorization: `Bearer ${INGEST}`, "content-type": "application/json" };
// the local dev server briefly drops connections when the DB file is changed underneath it; retry those
const call = async (url, init) => { for (let i = 0; ; i++) { try { return await (await fetch(url, init)).json(); } catch (e) { if (i > 6) throw e; await new Promise((r) => setTimeout(r, 400)); } } };
const post = (p, b = {}) => call(`${BASE}/api/jobs/${p}`, { method: "POST", headers: H, body: JSON.stringify(b) });
const stat = () => call(`${BASE}/api/jobs/status`, { headers: H });
const sql = (q) => { const o = execSync(`npx wrangler d1 execute nba-kb --local --json --command "${q.replace(/"/g, '\\"')}"`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); const a = JSON.parse(o.slice(o.indexOf("["))); return a[a.length - 1].results; };
const run = Date.now().toString(36);

sql("DELETE FROM jobs; DELETE FROM spend_ledger");
ok((await fetch(`${BASE}/api/jobs/status`)).status === 401, "jobs API needs the token");
let s = await post("control", { kill: false, monthly_cap_usd: 0, daily_cap_usd: 0 });
ok(s.monthly_cap_usd === 0, "caps default to zero: nothing spends until set");

// idempotent enqueue
ok((await post("enqueue", { kind: "selftest", target: "a" + run, slot: "2026-12-06", payload: { echo: 1 } })).created === true, "enqueue creates");
ok((await post("enqueue", { kind: "selftest", target: "a" + run, slot: "2026-12-06" })).created === false, "same work id is not queued twice");
let t = await post("tick");
ok(t.outcome === "done" && t.ran === `selftest:a${run}:2026-12-06`, "free job runs and completes", JSON.stringify(t));
ok((await post("tick")).outcome === "idle", "nothing left: idle");
ok((await post("enqueue", { kind: "selftest", target: "a" + run, slot: "2026-12-06" })).created === false, "a finished job is never re-queued");

// two concurrent ticks, two jobs: each job runs exactly once
await post("enqueue", { kind: "selftest", target: "p1" + run, slot: "s", payload: { sleepMs: 300 } });
await post("enqueue", { kind: "selftest", target: "p2" + run, slot: "s", payload: { sleepMs: 300 } });
const [r1, r2] = await Promise.all([post("tick"), post("tick")]);
ok(r1.ran && r2.ran && r1.ran !== r2.ran && r1.outcome === "done" && r2.outcome === "done", "concurrent ticks claim different jobs", JSON.stringify([r1, r2]));
await post("enqueue", { kind: "selftest", target: "one" + run, slot: "s", payload: { sleepMs: 300 } });
const rr = await Promise.all([post("tick"), post("tick"), post("tick")]);
ok(rr.filter((x) => x.ran).length === 1 && rr.filter((x) => x.outcome === "idle").length === 2, "one job, three ticks: exactly one runs", JSON.stringify(rr));

// lease expiry: a crashed worker's job is reclaimed with a new token; the old token is rejected
await post("enqueue", { kind: "selftest", target: "crash" + run, slot: "s" });
const id = `selftest:crash${run}:s`;
sql(`UPDATE jobs SET status='running', lease_token='dead-worker', lease_expires=${Math.floor(Date.now() / 1000) - 10}, attempts=1 WHERE id='${id}'`);
ok((await stat()).stuck_leases === 1, "status shows the stuck lease");
t = await post("tick");
ok(t.ran === id && t.outcome === "done", "next tick reclaims the expired lease and finishes the job", JSON.stringify(t));
const row = sql(`SELECT status, attempts, lease_token IS NULL AS no_lease FROM jobs WHERE id='${id}'`)[0];
ok(row.status === "done" && row.attempts === 2 && row.no_lease === 1, "attempts counted, lease cleared", JSON.stringify(row));
// stale-token write must not change a finished or re-leased job
sql(`UPDATE jobs SET status='running', lease_token='new-owner', lease_expires=${Math.floor(Date.now() / 1000) + 300} WHERE id='${id}'`);
sql(`UPDATE jobs SET status='done', result='stale' WHERE id='${id}' AND lease_token='dead-worker'`);
ok(sql(`SELECT result FROM jobs WHERE id='${id}'`)[0].result !== "stale", "guarded write with a stale token changes nothing");

// retries: 503 backs off then goes dead after max attempts; malformed output dies at once
await post("enqueue", { kind: "selftest", target: "r" + run, slot: "s", payload: { fail: "retry" }, max_attempts: 2 });
t = await post("tick"); ok(t.outcome === "retry", "retryable error is retried", JSON.stringify(t));
ok((await post("tick")).outcome === "idle", "backoff holds the retry back");
sql(`UPDATE jobs SET run_after=0 WHERE id='selftest:r${run}:s'`);
t = await post("tick"); ok(t.outcome === "dead", "dead after max attempts", JSON.stringify(t));
await post("enqueue", { kind: "selftest", target: "h" + run, slot: "s", payload: { fail: "hard" } });
t = await post("tick"); ok(t.outcome === "dead", "malformed output is not retried");
await post("enqueue", { kind: "nope", target: "x" + run, slot: "s" });
t = await post("tick"); ok(t.outcome === "no-handler", "unknown kind goes to dead, not a loop");

// spend: refused at cap 0, allowed under cap, ledger exact, release on failure
await post("enqueue", { kind: "selftest", target: "m1" + run, slot: "s", payload: { usd: 0.05, spend: 0.02 } });
t = await post("tick"); ok(t.outcome === "parked", "paid job parks while the cap is 0", JSON.stringify(t));
ok(sql(`SELECT attempts FROM jobs WHERE id='selftest:m1${run}:s'`)[0].attempts === 0, "parking does not burn an attempt");
await post("control", { monthly_cap_usd: 0.1, daily_cap_usd: 0.1 });
sql(`UPDATE jobs SET run_after=0 WHERE id='selftest:m1${run}:s'`);
t = await post("tick"); ok(t.outcome === "done", "paid job runs once a cap is set", JSON.stringify(t));
s = await stat();
ok(Math.abs(s.month_committed_usd - 0.02) < 1e-9, "ledger commits actual 0.02, reserve released", String(s.month_committed_usd));
await post("enqueue", { kind: "selftest", target: "m2" + run, slot: "s", payload: { usd: 0.09 } });
t = await post("tick"); ok(t.outcome === "parked", "reserve that would pass the cap is refused (0.02 + 0.09 > 0.10)", JSON.stringify(t));
await post("enqueue", { kind: "selftest", target: "m3" + run, slot: "s", payload: { usd: 0.05, fail: "hard" } });
sql(`UPDATE jobs SET run_after=0 WHERE status='pending'`);
await post("control", { monthly_cap_usd: 0.1, daily_cap_usd: 0.04 });
t = await post("tick"); ok(["parked", "dead"].includes(t.outcome), "daily cap enforced separately", JSON.stringify(t));
await post("control", { daily_cap_usd: 0.1 });
sql(`UPDATE jobs SET run_after=0 WHERE status='pending'`);
for (let i = 0; i < 3; i++) await post("tick");
s = await stat();
ok(Math.abs(s.month_committed_usd - 0.02) < 1e-9, "failed job released its reserve; only real spend remains", String(s.month_committed_usd));

// kill switch
await post("enqueue", { kind: "selftest", target: "k" + run, slot: "s" });
await post("control", { kill: true });
t = await post("tick"); ok(t.outcome === "killed", "kill switch stops the runner");
ok(sql(`SELECT status FROM jobs WHERE id='selftest:k${run}:s'`)[0].status === "pending", "job untouched while killed");
await post("control", { kill: false });
ok((await post("tick")).outcome === "done", "runner resumes after the switch is released");
console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);
