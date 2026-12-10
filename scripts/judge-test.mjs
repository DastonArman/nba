// Judge against mock Gemini, after intake-test.mjs left positions in the local DB. Usage: same servers as intake-test, then node scripts/judge-test.mjs
import { execSync } from "node:child_process";
const BASE = process.env.BASE ?? "http://localhost:8799", INGEST = process.env.INGEST ?? "testingest";
let fails = 0; const ok = (c, m, x = "") => { if (!c) { fails++; console.error("FAIL", m, x); } else console.log("ok  ", m); };
const H = { authorization: `Bearer ${INGEST}`, "content-type": "application/json" };
const retry = async (f) => { for (let i = 0; ; i++) { try { return await f(); } catch (e) { if (i > 8) throw e; await new Promise((r) => setTimeout(r, 500)); } } };
const post = (p) => retry(() => fetch(`${BASE}${p}`, { method: "POST", headers: H, body: "{}" }).then((r) => r.json()));
const get = (p) => retry(() => fetch(`${BASE}${p}`, { headers: H }).then((r) => r.json()));
const sql = (q) => { const o = execSync(`npx wrangler d1 execute nba-kb --local --json --command "${q}"`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); const a = JSON.parse(o.slice(o.indexOf("["))); return a[a.length - 1].results; };
sql("INSERT OR REPLACE INTO jobs_settings (key,value) VALUES ('monthly_cap_usd','5'),('daily_cap_usd','5'),('judge_paused','0'),('judge_votes','1')");
const n = sql("SELECT COUNT(*) n FROM positions WHERE variant='main' AND item_id IN (SELECT item_id FROM episode_digests)")[0].n;
ok(n > 0, "positions exist to judge", String(n));
const ids = sql("SELECT id FROM positions WHERE variant='main' ORDER BY id LIMIT 2").map((x) => x.id);
sql(`UPDATE positions SET summary = summary || ' FAILME' WHERE id = ${ids[0]}`);
sql(`UPDATE positions SET summary = summary || ' PARTIAL' WHERE id = ${ids[1]}`);
sql("DELETE FROM jobs WHERE kind='kb_judge'");
await post("/api/kb/judge/start");
await post("/api/jobs/tick"); // one real job run books spend in the ledger
for (let i = 0; i < 200; i++) { const r = await post("/api/kb/judge/step"); if (!r.result?.judged) break; }
const st = await get("/api/kb/judge/status");
ok(st.judged > 0 && st.judged === st.total, "every position was judged", JSON.stringify(st));
const row = (id) => sql(`SELECT status, judge_entailed e, judge_version v FROM positions WHERE id=${id}`)[0];
ok(row(ids[0]).status === "held" && row(ids[0]).e === "no", "failing position is held, not deleted");
ok(row(ids[1]).status === "ok" && row(ids[1]).e === "partial", "partial stays visible");
ok(sql("SELECT COUNT(*) n FROM positions WHERE variant='main'")[0].n === st.total, "nothing deleted");
ok(sql("SELECT COALESCE(SUM(usd),0) s FROM spend_ledger WHERE kind='actual' AND note='actual' AND vendor='google'")[0].s > 0, "spend is in the ledger");
console.log(fails ? `${fails} FAILED` : "all judge checks passed"); process.exit(fails ? 1 : 0);
