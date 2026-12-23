// Tranche intake against mock Anthropic/Gemini. Usage: start `node scripts/mock-anthropic.mjs` and `wrangler dev --local --port 8799`, then node scripts/intake-test.mjs
import { execSync } from "node:child_process";
const BASE = process.env.BASE ?? "http://localhost:8799", INGEST = process.env.INGEST ?? "testingest";
let fails = 0;
const ok = (c, m, x = "") => { if (!c) { fails++; console.error("FAIL", m, x); } else console.log("ok  ", m); };
const H = { authorization: `Bearer ${INGEST}`, "content-type": "application/json" };
const retry = async (f) => { for (let i = 0; ; i++) { try { return await f(); } catch (e) { if (i > 8) throw e; await new Promise((r) => setTimeout(r, 500)); } } };
const post = (p, b = {}) => retry(() => fetch(`${BASE}${p}`, { method: "POST", headers: H, body: JSON.stringify(b) }).then((r) => r.json()));
const sql = (q) => { const o = execSync(`npx wrangler d1 execute nba-kb --local --json --command "${q}"`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); const a = JSON.parse(o.slice(o.indexOf("["))); return a[a.length - 1].results; };
const run = Date.now().toString(36);
const filler = "the rim protection numbers and the on off data say he changes every shot at the rim and the team defense follows him around the floor all night long";
const ep = (n, date, labeled = true) => ({ source: "Dunc'd On", external_id: `pod:in-${run}-${n}`, title: `Intake test ${n}`, url: `https://example.com/in${n}`, published_at: `${date}T12:00:00Z`, via: "whisper",
  segments: Array.from({ length: 30 }, (_, i) => ({ start: i * 20, speaker: !labeled ? null : i === 7 ? null : i % 2 ? "Danny Leroux" : "Nate Duncan", kind: i === 3 ? "ad" : "analysis", text: `Turn ${i} of episode ${n}: ${filler} ${filler} ${filler} ${filler}.` })) });
const eps = Array.from({ length: 6 }, (_, i) => ep(i + 1, `2026-11-${String(10 + i).padStart(2, "0")}`)).concat([ep(7, "2026-11-20", false)]);
let r = { added: 0 };
for (let i = 0; i < eps.length; i += 3) r.added += (await post("/api/ingest-segments", { items: eps.slice(i, i + 3) })).added;
ok(r.added === 7, "ingested 6 labeled + 1 unlabeled episode", JSON.stringify(r));
await new Promise((x) => setTimeout(x, 2500));
ok((await post("/api/kb/init")).ok, "kb tables exist");
sql("DELETE FROM kb_test_items; DELETE FROM kb_batches; DELETE FROM kb_results; DELETE FROM speaker_priors; DELETE FROM kb_report; DELETE FROM kb_meter; DELETE FROM kb_gate_log; DELETE FROM jobs; DELETE FROM jobs_settings WHERE key LIKE 'intake_%' OR key LIKE 'kb_tranche%'");
sql("CREATE TABLE IF NOT EXISTS kb_done_items (item_id INTEGER PRIMARY KEY, tranche INTEGER NOT NULL, done_at INTEGER NOT NULL)");
sql("DELETE FROM kb_done_items");
sql(`INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('kb_tranche_size','3'), ('kb_tranche_min','3'), ('monthly_cap_usd','5'), ('daily_cap_usd','5'), ('kill','0')`);
// everything already in the library counts as done except this run's episodes
sql(`INSERT OR IGNORE INTO kb_done_items (item_id, tranche, done_at) SELECT id, 0, 0 FROM items WHERE external_id NOT LIKE 'pod:in-${run}-%'`);
sql("INSERT OR IGNORE INTO kb_test_items (item_id, show) SELECT item_id, 'x' FROM kb_done_items LIMIT 0");

r = await post("/api/kb/intake/step");
ok(/tranche 1 started: 3 eps/.test(r.action), "first tranche starts with the 3 newest labeled episodes", JSON.stringify(r));
const t1 = sql("SELECT item_id FROM kb_test_items").map((x) => x.item_id);
const unl = sql(`SELECT id FROM items WHERE external_id='pod:in-${run}-7'`)[0].id;
ok(t1.length === 3 && !t1.includes(unl), "unlabeled episode is left out", JSON.stringify(t1));
ok(sql("SELECT COUNT(*) n FROM jobs WHERE kind='kb_advance' AND status='pending'")[0].n === 1, "a kb_advance chain was enqueued");
r = await post("/api/kb/intake/step");
ok(/busy/.test(r.action), "intake waits while a chain is pending", JSON.stringify(r));
sql("DELETE FROM jobs"); // the test drives advance() by hand instead of cron

const finish = async () => { let last; for (let i = 0; i < 80; i++) { last = await post("/api/kb/advance"); if (/all stages complete/.test(last.action)) return true; } return false; };
ok(await finish(), "tranche 1 runs to the end");
const pos1 = sql("SELECT COUNT(*) n FROM positions WHERE variant='main'")[0].n;
// the real chain leaves a done job behind; fake exactly that
sql(`INSERT INTO jobs (id, kind, target, slot, payload, status, result, run_after, created_at, updated_at) VALUES ('kb_advance:test1:9999','kb_advance','test1','9999','{}','done','{\\"action\\":\\"all stages complete\\",\\"usd\\":0}',0,1,1)`);
r = await post("/api/kb/intake/step");
ok(/tranche 1 complete \(3 eps\)/.test(r.action), "finished tranche is marked done", JSON.stringify(r));
r = await post("/api/kb/intake/step");
ok(/tranche 2 started: 3 eps/.test(r.action), "second tranche takes the next 3", JSON.stringify(r));
const t2 = sql("SELECT item_id FROM kb_test_items").map((x) => x.item_id);
ok(t2.every((i) => !t1.includes(i)), "second tranche has no overlap with the first", JSON.stringify([t1, t2]));
ok(sql("SELECT COUNT(*) n FROM kb_batches WHERE pass LIKE 'a1\_p%' ESCAPE '\\'")[0].n === 3, "first tranche's p1/p2/p3 batches were archived");
sql("DELETE FROM jobs");
ok(await finish(), "tranche 2 runs to the end");
const pos2 = sql("SELECT COUNT(*) n FROM positions WHERE variant='main'")[0].n;
ok(pos2 > pos1 && pos1 > 0, "tranche 2 added positions without touching tranche 1", `${pos1} -> ${pos2}`);
const sent = sql("SELECT (SELECT n FROM kb_batches WHERE pass='p2') n, (SELECT COUNT(*) FROM topic_blocks WHERE item_id IN (SELECT item_id FROM kb_test_items)) blocks")[0];
ok(sent.n === sent.blocks && sent.blocks > 0, "later tranches send each block once (no speaker-notes copies)", JSON.stringify(sent));
sql(`INSERT INTO jobs (id, kind, target, slot, payload, status, result, run_after, created_at, updated_at) VALUES ('kb_advance:test1:9998','kb_advance','test1','9998','{}','done','{\\"action\\":\\"all stages complete\\",\\"usd\\":0}',0,2,2)`);
r = await post("/api/kb/intake/step");
ok(/tranche 2 complete/.test(r.action), "second tranche marked done", JSON.stringify(r));
sql("INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('monthly_cap_usd','0.0001')");
r = await post("/api/kb/intake/step");
ok(/idle|monthly cap|waiting/.test(r.action), "no more labeled episodes, or the cap blocks", JSON.stringify(r));

// re-post path (changed words, change-cost fix F3): the extracted episode keeps serving; the new text is a hidden shadow build, so no quote-less positions appear
{
  const one = (q) => sql(q)[0];
  const row = one("SELECT i.id, i.external_id e FROM items i WHERE EXISTS (SELECT 1 FROM positions p WHERE p.item_id = i.id AND p.variant = 'main') AND EXISTS (SELECT 1 FROM position_quotes q JOIN positions p ON p.id = q.position_id WHERE p.item_id = i.id) LIMIT 1");
  ok(!!row, "found an extracted episode to re-post");
  const before = one(`SELECT (SELECT COUNT(*) FROM positions WHERE item_id = ${row.id}) np, (SELECT COUNT(*) FROM kb_done_items WHERE item_id = ${row.id}) nd`);
  const it = { source: "Dunc'd On", external_id: row.e, title: "Intake test re-post", published_at: "2026-11-15", replace: true, segments: Array.from({ length: 12 }, (_, i) => ({ start: i * 20, speaker: i % 2 ? "Danny Leroux" : "Nate Duncan", kind: "analysis", text: filler + " " + i })) };
  const rp = await post("/api/ingest-segments", { items: [it] });
  ok(rp.staged === 1 && rp.replaced === 0, "re-post of changed text is staged as a shadow build, not replaced", JSON.stringify(rp));
  const after = one(`SELECT (SELECT COUNT(*) FROM positions WHERE item_id = ${row.id}) np, (SELECT COUNT(*) FROM topic_blocks WHERE item_id = ${row.id}) nb, (SELECT COUNT(*) FROM kb_done_items WHERE item_id = ${row.id}) nd, (SELECT COUNT(*) FROM positions p WHERE p.variant='main' AND NOT EXISTS (SELECT 1 FROM position_quotes q WHERE q.position_id = p.id)) orphans`);
  ok(before.np > 0 && before.nd === 1, "episode had positions and was marked done before", JSON.stringify(before));
  ok(after.np === before.np && after.nb > 0 && after.nd === 1, "live episode kept its blocks, positions and done mark", JSON.stringify(after));
  ok(after.orphans === 0, "no position without quotes anywhere", JSON.stringify(after));
}
console.log(fails ? `${fails} FAILED` : "all intake checks passed");
process.exit(fails ? 1 : 0);
