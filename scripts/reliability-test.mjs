// Failure handling: half-written episodes, feeds that are down, a broken extraction chain, double-paid replays, the shared chat cap.
// Setup as in answerloop-test.mjs (fresh local D1, wrangler dev --test-scheduled), then: node scripts/reliability-test.mjs
import { createServer } from "node:http";
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
const BASE = process.env.BASE ?? "http://localhost:8799", INGEST = "testingest";
if (!/^http:\/\/(localhost|127\.0\.0\.1):/.test(BASE)) throw new Error("local only");
let fails = 0; const ok = (c, m, x = "") => { if (!c) { fails++; console.error("FAIL", m, x); } else console.log("ok  ", m); };
const sql = (q) => { writeFileSync("/tmp/q.sql", q + ";"); return JSON.parse(execSync("python3 scripts/local-sql.py /tmp/q.sql", { encoding: "utf8" })); };
const H = { authorization: `Bearer ${INGEST}`, "content-type": "application/json" }, now = () => Math.floor(Date.now() / 1000), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = (p, b = {}) => fetch(BASE + p, { method: "POST", headers: H, body: JSON.stringify(b) });
const tick = () => fetch(`${BASE}/__scheduled?cron=*+*+*+*+*`).then((r) => r.text());
let asked = 0;
const mock = createServer((req, res) => { let b = ""; req.on("data", (d) => (b += d)); req.on("end", async () => {
  res.setHeader("content-type", "application/json");
  if (req.url.startsWith("/v1/messages")) { asked++; await sleep(4000); return res.end(JSON.stringify({ stop_reason: "end_turn", usage: { input_tokens: 1000, output_tokens: 100 }, content: [{ type: "text", text: "An answer." }] })); }
  res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: "{}" }] } }] })); }); }).listen(8797);
await post("/api/kb/init");

// 1. a write that fails halfway leaves nothing behind, so the retry stores the whole episode
const ep = { source: "Test Show", external_id: "pod:half", title: "Half", published_at: "2026-12-20T00:00:00Z", segments: Array.from({ length: 120 }, (_, i) => ({ speaker: "Nate Duncan", start: i, text: i === 110 ? "FAILHERE the last batch of this episode breaks" : `Turn number ${i} about rim protection and spacing.` })) };
const mail = { id: "half1", from: "Zach Lowe <zachlowe@substack.com>", subject: "Half mail", date: "2026-12-20T00:00:00Z", body: "FAILHERE a newsletter about the Rockets and their defense." };
sql("CREATE TRIGGER fail_here BEFORE INSERT ON segments WHEN new.text LIKE 'FAILHERE%' BEGIN SELECT RAISE(ABORT, 'simulated write failure'); END");
await post("/api/ingest-segments", { items: [ep] }); await post("/api/ingest", { messages: [mail] });
const left = sql("SELECT (SELECT COUNT(*) FROM items WHERE external_id IN ('pod:half','gmail:half1')) i, (SELECT COUNT(*) FROM segments) s, (SELECT COUNT(*) FROM chunks) c")[0];
ok(left.i === 0 && left.s === 0 && left.c === 0, "failed ingest leaves no partial episode", JSON.stringify(left));
sql("DROP TRIGGER fail_here");
const r1 = await (await post("/api/ingest-segments", { items: [ep] })).json(), r2 = await (await post("/api/ingest", { messages: [mail] })).json();
ok(r1.added === 1 && r2.added === 1 && sql("SELECT COUNT(*) n FROM segments WHERE item_id = (SELECT id FROM items WHERE external_id='pod:half')")[0].n === 120, "the retry stores all of it", JSON.stringify([r1, r2]));

// 2. overlapping cron ticks ask each replay question once
await post("/api/replay/seed", { qs: [{ qid: "z1", set_name: "same50", split: "dev", question: "Q one?" }, { qid: "z2", set_name: "same50", split: "dev", question: "Q two?" }] });
await post("/api/replay/start", { kind: "adhoc", sets: ["dev"] });
asked = 0; const a = tick(); await sleep(1500); const b = tick(); await Promise.all([a, b]); await sleep(4500);
ok(asked === 2, "two questions, two paid calls", `paid calls: ${asked}`);
await tick(); await sleep(500);
ok(sql("SELECT COUNT(*) n FROM jobs_settings WHERE key LIKE 'lease:%'")[0].n === 0 && sql("SELECT COUNT(*) n FROM replay_items WHERE answer IS NOT NULL")[0].n === 2, "both answered, lease released");

// 3. a feed that is down is recorded, retried in 15 minutes, and alerts after a day (there is no outside network here, so all feeds fail)
sql("DELETE FROM kb_report WHERE key LIKE '%:last'; DELETE FROM jobs_settings WHERE key IN ('hoops_last','isc_last','bsky_last')");
await tick(); await sleep(1500);
const errs = sql("SELECT key FROM kb_report WHERE key IN ('hoops:error','isc:error','bsky:error')").length;
const wait = Number(sql("SELECT value FROM jobs_settings WHERE key = 'hoops_last'")[0]?.value ?? 0) + 5 * 60 - now();
ok(errs === 3 && wait > 800 && wait <= 900, "feed errors recorded, next try in 15 minutes", JSON.stringify({ errs, wait }));
let slot = 0; const watch = async () => { sql("DELETE FROM jobs WHERE kind = 'kb_watch'"); await post("/api/jobs/enqueue", { kind: "kb_watch", target: "main", slot: `r${++slot}` }); for (let i = 0; i < 6; i++) { const r = await (await post("/api/jobs/tick")).json(); if (r.ran?.startsWith("kb_watch")) break; } return JSON.parse(sql("SELECT value FROM kb_report WHERE key='watch:latest'")[0].value); };
sql(`INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('watch_first_run', '1')`);
sql(`INSERT OR REPLACE INTO kb_report (key, value) VALUES ('hoops:last', '{"at":${now() - 25 * 3600}}'), ('isc:last', '{"at":${now() - 3600}}')`);
let w = await watch(); const keys = () => w.alerts.map((x) => x.key);
ok(keys().includes("feed_down:hoops") && !keys().includes("feed_down:isc"), "feed down for a day alerts, a short outage does not", keys().join());

// 4. an extraction chain that ends "done" without finishing is retried once, then alerts
const chain = (id) => sql(`INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('intake_open','7'); DELETE FROM jobs WHERE kind='kb_advance'; INSERT INTO jobs (id, kind, target, slot, payload, status, result, created_at, updated_at) VALUES ('${id}','kb_advance','test1','${id}','{"n":5}','done','{"action":"p2 submitted"}',${now() - 7200},${now() - 7200})`);
chain("s1"); w = await watch();
ok(w.fixed.some((f) => /retried stalled tranche 7/.test(f)), "broken chain retried by itself", JSON.stringify(w.fixed));
chain("s2"); w = await watch();
ok(keys().includes("tranche_stalled:7"), "second time: alert", keys().join());

// 5. a check that throws replaces the last healthy report
sql("DELETE FROM jobs WHERE kind='kb_advance'; UPDATE jobs_settings SET value='0' WHERE key='intake_open'; ALTER TABLE kb_done_items RENAME TO kb_done_items_x; CREATE VIEW kb_done_items AS SELECT 1 item_id");
w = await watch(); ok(keys().includes("watch_broken"), "a broken watchdog says so", keys().join());
sql("DROP VIEW kb_done_items; ALTER TABLE kb_done_items_x RENAME TO kb_done_items");

// 6. a used-up question budget stops chat; pregame reads are automatic work and can't use it up
await post("/api/chat/password", { user: "daston", password: "first-pass-1" });
const li = await fetch(`${BASE}/login`, { method: "POST", redirect: "manual", body: new URLSearchParams({ user: "daston", pw: "first-pass-1" }) }), cookie = li.headers.getSetCookie().pop().split(";")[0];
sql("CREATE TABLE IF NOT EXISTS live_reads (event_id TEXT PRIMARY KEY, at INTEGER NOT NULL, model TEXT NOT NULL, usd REAL NOT NULL DEFAULT 0, status TEXT NOT NULL, read TEXT, error TEXT)");
sql(`INSERT OR REPLACE INTO live_reads (event_id, at, model, usd, status) VALUES ('e1', ${now()}, 'claude-haiku-5-5', 5.99, 'ok')`);
ok((await (await fetch(`${BASE}/api/chat/budget`, { headers: { cookie } })).json()).haiku_ok, "pregame reads leave the question budget alone");
sql(`INSERT OR REPLACE INTO spend_days (day, pot, model, usd) VALUES ('${new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date())}', 'home', 'filler', 5.99)`);
asked = 0;
const chat = await (await fetch(`${BASE}/api/chat`, { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ question: "Is Kornet good at the rim?" }) })).text();
ok(/"cap"/.test(chat) && asked === 0, "chat stops when its budget is used up", `paid calls: ${asked}`);
console.log(fails ? `${fails} FAILED` : "all passed"); mock.close(); process.exit(fails ? 1 : 0);
