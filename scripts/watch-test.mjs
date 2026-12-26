// Watchdog + heartbeat against a local Worker and a mock ntfy server.
// Usage: .dev.vars with INGEST_TOKEN=testingest, NTFY_TOPIC=testtopic, NTFY_BASE=http://localhost:8798; a mock that appends each POST to $PUSHES as JSON lines;
// `npx wrangler d1 migrations apply nba-kb --local`, `npx wrangler dev --local --port 8799`, then node scripts/watch-test.mjs
import { execSync } from "node:child_process";
import fs from "node:fs";
const BASE = process.env.BASE ?? "http://localhost:8799", INGEST = process.env.INGEST ?? "testingest", PUSHES = process.env.PUSHES ?? "/tmp/ntfy/pushes.jsonl";
let fails = 0;
const ok = (c, m, x = "") => { if (!c) { fails++; console.error("FAIL", m, x); } else console.log("ok  ", m); };
const H = { authorization: `Bearer ${INGEST}`, "content-type": "application/json" };
const retry = async (f) => { for (let i = 0; ; i++) { try { return await f(); } catch (e) { if (i > 8) throw e; await new Promise((r) => setTimeout(r, 500)); } } };
const post = (p, b = {}, h = H) => retry(() => fetch(`${BASE}${p}`, { method: "POST", headers: h, body: JSON.stringify(b) }));
const sql = (q) => { fs.writeFileSync("/tmp/watch-test.sql", q); return JSON.parse(execSync("python3 scripts/local-sql.py /tmp/watch-test.sql", { encoding: "utf8" })); }; // direct to the local D1 file (wrangler d1 execute is ~10 s a call)
const now = () => Math.floor(Date.now() / 1000);
const pushes = () => (fs.existsSync(PUSHES) ? fs.readFileSync(PUSHES, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
let seen = 0;
const newPushes = () => { const p = pushes(); const n = p.slice(seen); seen = p.length; return n; };
const setting = (k) => sql(`SELECT value FROM jobs_settings WHERE key = '${k}'`)[0]?.value;
const report = (k) => JSON.parse(sql(`SELECT value FROM kb_report WHERE key = '${k}'`)[0]?.value ?? "null");
let slot = 0;
const watch = async () => { // run exactly one watchdog pass through the real job queue
  sql("DELETE FROM jobs WHERE kind = 'kb_watch'");
  await post("/api/jobs/enqueue", { kind: "kb_watch", target: "main", slot: `t${++slot}` });
  const r = await (await post("/api/jobs/tick")).json();
  if (r.ran?.startsWith("kb_watch") && r.outcome === "done") return report("watch:latest");
  throw new Error("tick ran " + JSON.stringify(r) + " " + JSON.stringify(sql("SELECT error FROM jobs WHERE kind = 'kb_watch'")));
};
const keys = (rep) => rep.alerts.map((a) => a.key);

await post("/api/kb/init");
sql("DELETE FROM kb_done_items WHERE item_id IN (SELECT id FROM items WHERE external_id LIKE 'pod:w-%'); DELETE FROM segments WHERE item_id IN (SELECT id FROM items WHERE external_id LIKE 'pod:w-%'); DELETE FROM items WHERE external_id LIKE 'pod:w-%'"); // earlier runs leave a 31h-old episode
sql("DELETE FROM jobs; DELETE FROM kb_report WHERE key LIKE 'watch%' OR key LIKE 'alert%' OR key LIKE 'hb:%' OR key LIKE 'mon:%'; DELETE FROM jobs_settings WHERE key LIKE 'intake_paused%' OR key = 'watch_first_run' OR key = 'intake_open' OR key = 'kill'");
newPushes();

// heartbeat endpoint
ok((await post("/api/heartbeat", { source: "mac-daily", status: "ok" }, { "content-type": "application/json" })).status === 401, "heartbeat needs the token");
ok((await post("/api/heartbeat", { source: "Mac Daily!", status: "ok" })).status === 400, "heartbeat rejects a bad source");
ok((await post("/api/heartbeat", { source: "mac-daily", status: "ok", stats: { new: 2 } })).status === 200, "heartbeat ok accepted");
ok(report("hb:mac-daily").last_ok > 0, "last_ok recorded");

// clean state: no alerts, no push
let r = await watch();
ok(r.alerts.length === 0, "healthy pipeline: no alerts", JSON.stringify(r.alerts));
ok(newPushes().length === 0, "healthy pipeline: no push");

// a pause set the old way (no reason) is stamped, then alerts after 24h
sql("INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('intake_paused', '1')");
r = await watch();
ok(/no reason/.test(setting("intake_paused_reason") ?? "") && Number(setting("intake_paused_at")) > 0, "reason-less pause gets stamped");
ok(!keys(r).includes("intake_paused"), "fresh pause: no alert yet");
sql(`UPDATE jobs_settings SET value = '${now() - 25 * 3600}' WHERE key = 'intake_paused_at'`);
r = await watch();
ok(keys(r).includes("intake_paused"), "pause open 25h: alert", JSON.stringify(keys(r)));
let p = newPushes();
ok(p.length === 1 && /Intake paused for 25h/.test(p[0].body) && /Fix:/.test(p[0].body) && p[0].path === "/testtopic", "pause alert pushed once, with the fix", JSON.stringify(p));
r = await watch();
ok(keys(r).includes("intake_paused") && newPushes().length === 0, "same alert next run: not pushed again within 24h");

// pause with an expiry resumes by itself; an integrity pause never does
sql("INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('intake_paused_until', '" + (now() - 60) + "'); UPDATE jobs_settings SET value = 'audit hold' WHERE key = 'intake_paused_reason'");
r = await watch();
ok(setting("intake_paused") === "0" && r.fixed.some((f) => /intake resumed/.test(f)), "expired pause: intake resumed", JSON.stringify(r.fixed));
p = newPushes();
ok(p.length === 1 && /resolved: Intake paused/.test(p[0].body) && /auto-fixed: intake resumed/.test(p[0].body), "push says resolved + auto-fixed", JSON.stringify(p));
sql(`INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('intake_paused', '1'), ('intake_paused_reason', 'integrity: test'), ('intake_paused_at', '${now()}'), ('intake_paused_until', '${now() - 60}')`);
r = await watch();
ok(setting("intake_paused") === "1" && keys(r).includes("intake_integrity"), "integrity pause: not resumed, alerted at once");
ok(newPushes()[0]?.prio === "high", "integrity alert is high priority");
sql("UPDATE jobs_settings SET value = '0' WHERE key = 'intake_paused'"); await watch(); newPushes();

// Mac failure heartbeat -> alert within a minute with the PATH fix
const hb = await post("/api/heartbeat", { source: "mac-daily", status: "failed", detail: "Traceback ...\nFileNotFoundError: [Errno 2] No such file or directory: 'node'\nFAILED: POST failed for allnba-2026-12-14-2" });
ok(hb.status === 200, "failed heartbeat accepted");
ok(sql("SELECT COUNT(*) n FROM jobs WHERE kind = 'kb_watch' AND slot LIKE 'hb-%'")[0].n === 1, "failed heartbeat queues an immediate watchdog run");
r = await watch();
const mf = r.alerts.find((a) => a.key === "mac_failed");
ok(mf && /PATH/.test(mf.fix) && /POST failed/.test(mf.msg), "mac_failed alert names the PATH fix", JSON.stringify(mf));
await post("/api/heartbeat", { source: "mac-daily", status: "ok" });
r = await watch();
ok(!keys(r).includes("mac_failed") && newPushes().some((x) => /resolved: Mac daily run failed/.test(x.body)), "ok heartbeat resolves it");

// silent Mac
sql(`UPDATE kb_report SET value = json_set(value, '$.at', ${now() - 27 * 3600}) WHERE key = 'hb:mac-daily'; UPDATE jobs_settings SET value = '${now() - 27 * 3600}' WHERE key = 'watch_first_run'`);
r = await watch();
ok(keys(r).includes("mac_silent"), "no heartbeat 27h: mac_silent");
await post("/api/heartbeat", { source: "mac-daily", status: "ok" }); await watch(); newPushes();

// dead chain revived; three deaths in a day = alert instead
const t = now();
sql(`INSERT INTO jobs (id, kind, target, slot, payload, status, max_attempts, run_after, created_at, updated_at, error) VALUES ('kb_embed:main:x1', 'kb_embed', 'main', 'x1', '{}', 'dead', 3, 0, ${t}, ${t}, 'boom')`);
r = await watch();
ok(r.fixed.includes("revived the kb_embed chain") && sql("SELECT COUNT(*) n FROM jobs WHERE kind = 'kb_embed' AND status = 'pending'")[0].n === 1, "dead kb_embed chain revived");
ok(keys(r).includes("dead_jobs"), "dead job reported");
for (let i = 0; i < 2; i++) { sql("UPDATE jobs SET status = 'dead' WHERE kind = 'kb_embed'"); await watch(); }
sql("UPDATE jobs SET status = 'dead' WHERE kind = 'kb_embed'");
r = await watch();
ok(keys(r).includes("chain_flapping:kb_embed") && !r.fixed.length, "third death in 24h: alert, no more revives", JSON.stringify(r));

// stalled tranche: one retry, then alert
sql("DELETE FROM jobs WHERE kind = 'kb_embed'; INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('intake_open', '5')");
sql(`INSERT INTO jobs (id, kind, target, slot, payload, status, max_attempts, run_after, created_at, updated_at, error) VALUES ('kb_advance:test1:0412', 'kb_advance', 'test1', '0412', '{"n":412}', 'dead', 3, 0, ${t}, ${t}, 'p2 parse error')`);
r = await watch();
ok(r.fixed.some((f) => /retried stalled tranche 5/.test(f)) && sql("SELECT payload FROM jobs WHERE kind = 'kb_advance' AND status = 'pending'")[0]?.payload === '{"n":412}', "stalled tranche retried once from the same step");
sql("UPDATE jobs SET status = 'dead' WHERE kind = 'kb_advance'");
r = await watch();
ok(keys(r).includes("tranche_stalled:5"), "second stall: alert");
sql("DELETE FROM jobs WHERE kind = 'kb_advance'; UPDATE jobs_settings SET value = '0' WHERE key = 'intake_open'");

// episodes waiting for extraction
const run = now().toString(36);
const seg = Array.from({ length: 10 }, (_, i) => ({ start: i * 20, speaker: i % 2 ? "Danny Leroux" : "Nate Duncan", kind: "analysis", text: `turn ${i} about rim protection and spacing in the half court` }));
await post("/api/ingest-segments", { items: [{ source: "Dunc'd On", external_id: `pod:w-${run}`, title: "Watch test", url: "https://example.com/w", published_at: "2026-12-01T12:00:00Z", via: "whisper", segments: seg }] });
const id = sql(`SELECT id FROM items WHERE external_id = 'pod:w-${run}'`)[0].id;
sql(`UPDATE items SET ingested_at = datetime('now', '-31 hours'), ep_status = 'live' WHERE id = ${id}`);
r = await watch();
ok(!keys(r).includes("extract_stale"), "an old episode that only now became ready: no alert");
sql(`UPDATE kb_report SET value = '{"${id}":${now() - 31 * 3600}}' WHERE key = 'watch:waiting'`);
r = await watch();
ok(keys(r).includes("extract_stale") && r.checks.extraction.waiting >= 1, "ready for 31h: alert", JSON.stringify(r.checks.extraction));
sql(`INSERT INTO jobs (id, kind, target, slot, payload, status, max_attempts, run_after, created_at, updated_at) VALUES ('kb_advance:test1:0900', 'kb_advance', 'test1', '0900', '{"n":900}', 'pending', 3, ${now() + 3600}, ${now()}, ${now()}); INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('intake_last_start', '${now() - 3600}')`);
r = await watch();
ok(!keys(r).includes("extract_stale"), "tranche started 1h ago and running: no stale alert");
sql("DELETE FROM jobs WHERE kind = 'kb_advance'; DELETE FROM jobs_settings WHERE key = 'intake_last_start'");
sql(`INSERT OR IGNORE INTO kb_done_items (item_id, tranche, done_at) VALUES (${id}, -9, ${now()})`);
r = await watch();
ok(!keys(r).includes("extract_stale"), "parked (tranche -9) episodes do not alert");

// the cron re-creates the watchdog
sql("DELETE FROM jobs WHERE kind = 'kb_watch'");
await retry(() => fetch(`${BASE}/__scheduled?cron=*+*+*+*+*`));
await new Promise((x) => setTimeout(x, 1500));
ok(sql("SELECT COUNT(*) n FROM jobs WHERE kind = 'kb_watch'")[0].n === 1, "cron tick enqueues the watchdog (idempotent half-hour slot)");

console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);
