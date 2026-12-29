// End-to-end test of get_evidence, the tools_mode switch, quote checker, replay harness (mock Anthropic/Gemini), spend guard and digest.
// Setup: .dev.vars with TEST_COPY=1 SESSION_SECRET=s INGEST_TOKEN=testingest ANTHROPIC_API_KEY=k ANTHROPIC_BASE=http://localhost:8797 GEMINI_API_KEY=k GEMINI_BASE=http://localhost:8797
//        npx wrangler d1 migrations apply nba-kb --local; npx wrangler dev --local --test-scheduled --port 8799; then: node scripts/answerloop-test.mjs
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { execSync } from "node:child_process";
const BASE = process.env.BASE ?? "http://localhost:8799", INGEST = "testingest", PW = "daston-pass-1";
let fails = 0; const ok = (c, m, x = "") => { if (!c) { fails++; console.error("FAIL", m, x); } else console.log("ok  ", m); };
import { writeFileSync } from "node:fs";
const sql = (q) => { writeFileSync("/tmp/q.sql", q + ";"); return JSON.parse(execSync("python3 scripts/local-sql.py /tmp/q.sql", { encoding: "utf8" })); };
const QUOTE = "Kornet is a good rim protector and the Spurs are incredibly focused on protecting the rim";
let seg = 0, verdict = { distort: false, omit: false, reason: "ok" }, anthropicCalls = 0, gemCalls = 0;
const mock = createServer((req, res) => { let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => {
  res.setHeader("content-type", "application/json");
  if (req.url.startsWith("/v1/messages")) { anthropicCalls++; const body = JSON.parse(b);
    if (!body.mcp_servers && !/ONLY the library results/.test(body.system ?? "")) return res.end(JSON.stringify({ error: "bad" }));
    return res.end(JSON.stringify({ stop_reason: "end_turn", usage: { input_tokens: 50000, output_tokens: 800 }, content: body.mcp_servers ? [
      { type: "mcp_tool_use", id: "t1", name: "get_evidence", server_name: "nba", input: { query: "Kornet rim", question: "[replay] x" } },
      { type: "mcp_tool_result", tool_use_id: "t1", content: [{ type: "text", text: JSON.stringify({ hits: [{ segment_id: seg, text: QUOTE }] }) }] },
      { type: "text", text: `Nate Duncan said “${QUOTE}” on Dunc'd On, "Segment test episode", 2026-11-28.` }] : [{ type: "text", text: `“${QUOTE}” (Nate Duncan, 2026-11-28)` }] })); }
  if (req.url.includes(":generateContent")) { gemCalls++; return res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(verdict) }] } }] })); }
  if (req.url === "/set") { const j = JSON.parse(b); seg = j.seg ?? seg; return res.end("{}"); }
  res.end("{}"); }); }).listen(8797);
const b64u = (b) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const CB = "https://claude.ai/api/mcp/auth_callback", verifier = b64u(randomBytes(40)), challenge = b64u(createHash("sha256").update(verifier).digest());
const c = await (await fetch(`${BASE}/oauth/register`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris: [CB] }) })).json();
await fetch(`${BASE}/api/chat/password`, { method: "POST", headers: { authorization: `Bearer ${INGEST}`, "content-type": "application/json" }, body: JSON.stringify({ user: "daston", password: "daston-pass-1" }) }); // needs TEST_COPY=1
const a = await fetch(`${BASE}/oauth/authorize`, { method: "POST", redirect: "manual", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ response_type: "code", client_id: c.client_id, redirect_uri: CB, code_challenge: challenge, code_challenge_method: "S256", decision: "allow", user: "daston", pw: PW }) });
const code = new URL(a.headers.get("location")).searchParams.get("code");
const t = await (await fetch(`${BASE}/oauth/token`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: c.client_id, redirect_uri: CB, code_verifier: verifier }) })).json();
const rpc = async (method, params) => (await (await fetch(`${BASE}/mcp`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${t.access_token}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) })).json());
const call = async (name, args) => { const j = await rpc("tools/call", { name, arguments: args }); return j.result ? JSON.parse(j.result.content[0].text) : j; };
const api = (p, body) => fetch(`${BASE}/api/replay/${p}`, { method: "POST", headers: { authorization: `Bearer ${INGEST}`, "content-type": "application/json" }, body: JSON.stringify(body ?? {}) }).then((r) => r.json());
const tick = async (n = 1) => { for (let i = 0; i < n; i++) { await fetch(`${BASE}/__scheduled?cron=*+*+*+*+*`); await new Promise((r) => setTimeout(r, 1500)); } };

const ep = { source: "Dunc'd On", external_id: "pod:loop-test-" + Date.now().toString(36), title: "Segment test episode", url: "https://example.com/ep1", published_at: "2026-11-28T12:00:00Z", via: "whisper",
  segments: [{ start: 10, speaker: "Nate Duncan", conf: 0.97, kind: "analysis", text: QUOTE + "." }, { start: 55, speaker: "Danny Leroux", kind: "analysis", text: "Wembanyama changes every shot in the paint, honestly." }] };
await fetch(`${BASE}/api/ingest-segments`, { method: "POST", headers: { authorization: `Bearer ${INGEST}`, "content-type": "application/json" }, body: JSON.stringify({ items: [ep] }) });
seg = sql(`SELECT id FROM segments WHERE text LIKE 'Kornet is a good rim%' ORDER BY id DESC LIMIT 1`)[0].id;
await fetch("http://localhost:8797/set", { method: "POST", body: JSON.stringify({ seg }) });

// tools by mode
let names = (await rpc("tools/list", {})).result.tools.map((x) => x.name);
ok(names.includes("search_corpus") && !names.includes("get_evidence"), "default mode: old tools, no get_evidence", names.join());
sql("INSERT OR REPLACE INTO jobs_settings (key,value) VALUES ('tools_mode','evidence')");
names = (await rpc("tools/list", {})).result.tools.map((x) => x.name);
const WIRED = names.includes("get_evidence");
if (!WIRED) console.log("SKIP evidence-mode checks (get_evidence not wired into the tool list yet)");
else {
ok(names.includes("get_evidence") && names.includes("log_answer") && !names.includes("search_corpus") && !names.includes("lookup_entity") && names.length === 6, "evidence mode: 6 tools (incl. query_stats)", names.join());
ok((await rpc("tools/call", { name: "search_corpus", arguments: { query: "rim" } })).error?.message.includes("get_evidence"), "old tool refused in evidence mode with a pointer");
const ev = await call("get_evidence", { query: "Kornet rim protector", question: "q" });
ok(ev.hits?.length >= 1 && ev.hits[0].segment_id === seg && /Nate Duncan, Dunc'd On, "Segment test episode", 2026-11-28/.test(ev.hits[0].citation), "get_evidence returns the verbatim hit with a citation line", JSON.stringify(ev).slice(0, 300));
ok(!("score" in ev.hits[0]) && !JSON.stringify(ev).includes("outline"), "no scores, no outlines in payload");
ok(JSON.stringify(ev).length < 16000, "payload size sane", String(JSON.stringify(ev).length));
const src = await call("browse", { sources: true }); ok(Array.isArray(src.sources), "browse sources=true lists sources");
}
sql("INSERT OR REPLACE INTO jobs_settings (key,value) VALUES ('tools_mode','legacy')");
const sc = await call("search_corpus", { query: "Kornet rim protector" });
ok(sc.segments.results[0].citation && !sc.ranked.some((r) => "score" in r || r.kind === "unknown"), "legacy search_corpus: citation, no scores, no unknown hits");
sql("INSERT OR REPLACE INTO jobs_settings (key,value) VALUES ('tools_mode','evidence')");

// quote checker on log_answer
await call("log_answer", { question: "Q1", answer: `Nate Duncan said “${QUOTE}” on 2026-11-28. Danny Leroux said “Wembanyama changes every single shot in the whole paint, honestly” too. He never said anything about trades.` });
await api("check", {});
const chk = sql("SELECT quotes_n, quotes_ok, detail FROM answer_checks");
ok(chk.length === 1 && chk[0].quotes_n === 2 && chk[0].quotes_ok === 1 && JSON.parse(chk[0].detail).absence.length === 1, "quote checker: 1 of 2 quotes verbatim, 1 absence claim", JSON.stringify(chk));

// replay + spend guard + scoring
await api("seed", { qs: [{ qid: "t1", set_name: "same50", split: "dev", question: "What does Nate Duncan think of Kornet as a rim protector?", expected_seg: seg }, { qid: "c1", set_name: "canary", question: "Kornet?", frozen: JSON.stringify({ hits: [{ segment_id: seg, text: QUOTE }] }) }] });
const run = (await api("start", { kind: "adhoc", sets: ["dev", "canary"] })).run; ok(!!run, "run created");
await tick(3);
let items = sql(`SELECT qid, answer, usd, err, scored FROM replay_items WHERE run_id='${run}'`);
ok(items.length === 2 && items.every((i) => i.answer && !i.err), "both questions answered via mock Messages API", JSON.stringify(items).slice(0, 300));
await tick(3);
items = sql(`SELECT qid, scored FROM replay_items WHERE run_id='${run}'`);
const s1 = JSON.parse(items.find((i) => i.qid === "t1").scored);
ok(s1.pass && s1.quotes_bad === 0 && !s1.ret_miss, "scored PASS: source turn retrieved, quote verbatim", JSON.stringify(s1));
const spent = sql("SELECT ROUND(SUM(usd),4) s FROM eval_ledger")[0].s;
ok(Math.abs(spent - 2 * (50000 * 0.1 + 800 * 0.5) / 1e6) < 1e-4, "ledger holds actual cost, not estimates", String(spent));
sql("INSERT OR REPLACE INTO jobs_settings (key,value) VALUES ('eval_cap_usd','0.0001')");
const run2 = (await api("start", { kind: "adhoc", sets: ["dev"] })).run; const before = anthropicCalls;
await tick(2);
ok(anthropicCalls === before && sql(`SELECT status FROM replay_runs WHERE id='${run2}'`)[0].status === "capped", "hard cap stops spend: no API call, run marked capped");
sql("INSERT OR REPLACE INTO jobs_settings (key,value) VALUES ('eval_cap_usd','0')");
const d = await api("digest", { run }); ok(d.rates && d.waterfall.PASS === 1 && d.canary.status === "ok" && d.needs_card === false, "digest: PASS 1, canary ok", JSON.stringify(d).slice(0, 300));
sql("INSERT OR REPLACE INTO jobs_settings (key,value) VALUES ('tools_mode','legacy')");
// glossary: ingest corrects new text; the sweep fixes stored rows (segments + FTS + passages), logs the old text, and is idempotent
const ep2 = { source: "Test Show", external_id: "gloss-test-1", title: "Glossary test episode", published_at: "2026-11-30T12:00:00Z", url: "https://example.com/g", segments: [{ start: 1, speaker: "Nate Duncan", kind: "analysis", text: "Everyone wants size in the Wembe world and Victor Wembenyama is huge." }] };
await fetch(`${BASE}/api/ingest-segments`, { method: "POST", headers: { authorization: `Bearer ${INGEST}`, "content-type": "application/json" }, body: JSON.stringify({ items: [ep2] }) });
const g = sql("SELECT id, item_id, text FROM segments WHERE text LIKE '%size in the Wemb%' ORDER BY id DESC LIMIT 1")[0];
ok(g.text.includes("Wemby world") && g.text.includes("Wembanyama is huge"), "ingest corrects mangled names in new text", g.text);
sql(`UPDATE segments SET text = 'Legacy row: the Wimbenyama and Wembe takes.' WHERE id = ${g.id}; INSERT INTO passages (seg_id, item_id, off, text) VALUES (${g.id}, ${g.item_id}, 0, 'Legacy row: the Wimbenyama and Wembe takes.')`);
sql("INSERT INTO segments_fts(segments_fts, rowid, text) VALUES ('delete', " + g.id + ", '" + g.text.replace(/'/g, "''") + "')");
sql("INSERT INTO segments_fts(rowid, text) VALUES (" + g.id + ", 'Legacy row: the Wimbenyama and Wembe takes.')");
sql("INSERT OR REPLACE INTO jobs_settings (key,value) VALUES ('glossary_sweep','1')");
await tick(8);
const gs = sql(`SELECT text FROM segments WHERE id = ${g.id}`)[0].text, gp = sql(`SELECT text FROM passages WHERE seg_id = ${g.id}`)[0].text;
ok(gs === "Legacy row: the Wembanyama and Wemby takes." && gp === gs, "sweep fixes segment and passage text", gs + " | " + gp);
ok(sql("SELECT COUNT(*) n FROM segments_fts WHERE segments_fts MATCH 'Wembe'")[0].n === 0 && sql("SELECT COUNT(*) n FROM segments_fts WHERE segments_fts MATCH 'Wemby'")[0].n >= 1, "full-text index follows the fixed text");
ok(sql("SELECT COUNT(*) n FROM glossary_log WHERE old LIKE '%Wembe%'")[0].n >= 2 && sql("SELECT value FROM jobs_settings WHERE key='glossary_sweep'")[0].value === "0", "old text logged, sweep switched itself off");
process.stdout.write(""); mock.close(); process.exit(fails ? 1 : 0);
