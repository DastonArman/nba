// End-to-end test of the website chat: two-user login, streaming /api/chat with search_result citations, trace in D1, shared history, Go deeper, caps.
// Setup: .dev.vars with TEST_COPY=1 SESSION_SECRET=s INGEST_TOKEN=testingest ANTHROPIC_API_KEY=k ANTHROPIC_BASE=http://localhost:8797
//        npx wrangler d1 migrations apply nba-kb --local; npx wrangler dev --local --port 8799; then: node scripts/chat-test.mjs
import { createServer } from "node:http";
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
const BASE = process.env.BASE ?? "http://localhost:8799", INGEST = "testingest";
let fails = 0; const ok = (c, m, x = "") => { if (!c) { fails++; console.error("FAIL", m, x); } else console.log("ok  ", m); };
const sql = (q) => { writeFileSync("/tmp/q.sql", q + ";"); return JSON.parse(execSync("python3 scripts/local-sql.py /tmp/q.sql", { encoding: "utf8" })); };
const QUOTE = "Kornet is a good rim protector and the Spurs are incredibly focused on protecting the rim";
let seg = 0, reqs = [];
const sse = (res, evs) => { res.writeHead(200, { "content-type": "text/event-stream" }); for (const e of evs) res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`); res.end(); };
const mock = createServer((req, res) => { let b = ""; req.on("data", (d) => (b += d)); req.on("end", () => {
  if (req.url === "/set") { seg = JSON.parse(b).seg; res.end("{}"); return; }
  if (!req.url.startsWith("/v1/messages")) { res.end("{}"); return; }
  const body = JSON.parse(b); reqs.push(body);
  for (const m of body.messages) if (Array.isArray(m.content)) for (const b of m.content) if (b.type === "tool_result" && Array.isArray(b.content) && b.content.some((x) => x.type === "search_result") && !b.content.every((x) => x.type === "search_result")) { res.writeHead(400, { "content-type": "application/json" }); return res.end(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "messages.2.content.1.tool_result: if any blocks in a tool result are of type `search_result`, all blocks must be of that type" } })); }
  if (JSON.stringify(body.messages[0]).includes("FAILME")) { res.writeHead(400, { "content-type": "application/json" }); return res.end(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "boom" } })); }
  if (!body.stream && String(body.system).includes("newest reply")) { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ question: "Is Kornet good at protecting the rim against the Spurs?", about_last: true }) }], usage: { input_tokens: 900, output_tokens: 30 } })); }
  if (!body.stream) { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ kind: "other", topic: "iq", players: ["Kornet"], teams: ["San Antonio Spurs"], people: [], queries: ["Kornet rim protector"], focus: ["rim"], days: 0, rank_by: "none", rank_pool: "none" }) }], usage: { input_tokens: 700, output_tokens: 90 } })); }
  const packed = Array.isArray(body.messages[0].content) && body.messages[0].content[0].text;
  if (packed) { const k = +packed.slice(0, packed.indexOf(QUOTE.slice(0, 20))).match(/\[(\d+)\] [^\n]*\n[^\n]*$/)[1]; return sse(res, [
    { type: "message_start", message: { usage: { input_tokens: 20000, output_tokens: 1 } } },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: `Kornet is the real thing. Nate Duncan said "${QUOTE}" on Dunc'd On. There is nothing recent in the library on him. Someone called him "a total fraud on that end" too.` } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: ` [${k}` } }, { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "]" } },
    { type: "content_block_stop", index: 0 }, { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 300 } }, { type: "message_stop" }]); }
  const hasResult = JSON.stringify(body.messages).includes("tool_result");
  const usage = { input_tokens: 30000, output_tokens: 700, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
  if (!hasResult) return sse(res, [
    { type: "message_start", message: { usage: { ...usage, output_tokens: 1 } } },
    { type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: "Plan: search Kornet." } },
    { type: "content_block_delta", index: 0, delta: { type: "signature_delta", signature: "sig123" } },
    { type: "content_block_stop", index: 0 },
    { type: "content_block_start", index: 1, content_block: { type: "tool_use", id: "tu1", name: "get_evidence", input: {} } },
    { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: '{"query":"Kornet rim' } },
    { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: ' protector"}' } },
    { type: "content_block_stop", index: 1 },
    { type: "message_delta", delta: { stop_reason: "tool_use" }, usage: { output_tokens: 100 } }, { type: "message_stop" }]);
  const sr = body.messages.at(-1).content[0].content.filter((x) => x.type === "search_result");
  sse(res, [
    { type: "message_start", message: { usage: { ...usage, output_tokens: 1 } } },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Duncan is high on Kornet as a rim protector." } },
    { type: "content_block_delta", index: 0, delta: { type: "citations_delta", citation: { type: "search_result_location", cited_text: QUOTE, source: sr[0]?.source, title: sr[0]?.title, search_result_index: 0, start_block_index: 0, end_block_index: 0 } } },
    { type: "content_block_stop", index: 0 },
    { type: "content_block_start", index: 1, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 1, delta: { type: "text_delta", text: "\n- Spurs focus on the rim <b>x</b>." } },
    { type: "content_block_stop", index: 1 },
    { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 700 } }, { type: "message_stop" }]);
}); }).listen(8797);

const post = (path, body, cookie, ct = "application/json") => fetch(BASE + path, { method: "POST", redirect: "manual", headers: { "content-type": ct, ...(cookie ? { cookie } : {}) }, body: ct.includes("json") ? JSON.stringify(body) : new URLSearchParams(body) });
const login = async (user, pw) => { const r = await post("/login", { user, pw }, null, "application/x-www-form-urlencoded"); const c = r.headers.getSetCookie().pop(); return r.status === 302 && c ? c.split(";")[0] : null; };
async function chat(cookie, body) { const r = await post("/api/chat", body, cookie); const evs = []; if (r.status !== 200) return { status: r.status, evs }; const txt = await r.text(); for (const ch of txt.split("\n\n")) { const l = ch.split("\n").find((x) => x.startsWith("data:")); if (l) evs.push(JSON.parse(l.slice(5))); } return { status: r.status, evs }; }

// ingest one episode so get_evidence has a verbatim hit
const ep = { source: "Dunc'd On", external_id: "pod:chat-test-" + Date.now().toString(36), title: "Segment test episode", url: "https://example.com/ep1", published_at: "2026-11-28T12:00:00Z", via: "whisper",
  segments: [{ start: 10, speaker: "Nate Duncan", conf: 0.97, kind: "analysis", text: QUOTE + "." }, { start: 55, speaker: "Danny Leroux", kind: "analysis", text: "Wembanyama changes every shot in the paint, honestly." }] };
await fetch(`${BASE}/api/ingest-segments`, { method: "POST", headers: { authorization: `Bearer ${INGEST}`, "content-type": "application/json" }, body: JSON.stringify({ items: [ep] }) });
sql("INSERT OR REPLACE INTO jobs_settings (key,value) VALUES ('tools_mode','evidence')");

// auth
ok((await post("/api/chat", { question: "x" })).status === 401, "no cookie: /api/chat is 401");
ok(!(await login("daston", "nope")), "wrong password rejected");
await fetch(`${BASE}/api/chat/password`, { method: "POST", headers: { authorization: `Bearer ${INGEST}`, "content-type": "application/json" }, body: JSON.stringify({ user: "daston", password: "daston-pass-1" }) });
const dCookie = await login("daston", "daston-pass-1"); ok(!!dCookie && dCookie.startsWith("__Host-lion=") && !dCookie.includes("daston"), "Daston signs in; the cookie says nothing about who", dCookie ?? "");
ok((await post("/api/chat/password", { user: "deanna", password: "deanna-pass-1" })).status === 401, "set-password route needs the ingest token");
const sp = await fetch(`${BASE}/api/chat/password`, { method: "POST", headers: { authorization: `Bearer ${INGEST}`, "content-type": "application/json" }, body: JSON.stringify({ user: "deanna", password: "deanna-pass-1" }) });
ok(sp.status === 200, "ingest token sets Deanna's password");
const nCookie = await login("deanna", "deanna-pass-1"); ok(!!nCookie && nCookie.startsWith("__Host-lion="), "Deanna logs in with her own password");
const tampered = dCookie.slice(0, -1) + (dCookie.endsWith("A") ? "B" : "A"); ok((await post("/api/chat", { question: "hello there" }, tampered)).status === 401, "tampered cookie rejected");

// chat as Daston
const r1 = await chat(dCookie, { question: "What does Nate Duncan think of Kornet as a rim protector?" });
const types = r1.evs.map((e) => e.t);
ok(r1.status === 200 && types[0] === "start" && types.includes("status") && types.includes("src") && types.at(-1) === "done", "stream: start, status, src, done", types.join());
const text = r1.evs.filter((e) => e.t === "text").map((e) => e.d).join("");
ok(/Kornet as a rim protector\.⟦1⟧/.test(text), "citation marker follows the cited sentence", text);
const src = r1.evs.find((e) => e.t === "src")?.s;
ok(src?.speaker === "Nate Duncan" && src.show === "Dunc'd On" && src.date === "2026-11-28" && /t=10$/.test(src.link ?? ""), "source chip data: show, speaker, date, ?t= link", JSON.stringify(src));
ok(reqs.length === 2 && reqs[0].model === "claude-haiku-5-5" && reqs[0].stream === true && reqs[0].tools.some((t) => t.name === "get_evidence") && !reqs[0].tools.some((t) => t.name === "log_answer"), "Haiku by default, streaming, get_evidence tool from tools_mode flag, no log_answer");
ok(!JSON.stringify(reqs[0].tools).includes('"question"'), "question arg stripped from tool schemas");
const tr = reqs[1].messages.at(-1).content[0].content;
ok(tr.some((x) => x.type === "search_result" && x.citations?.enabled && /Nate Duncan/.test(x.title)) && tr.every((x) => x.type === "search_result"), "tool result is all search_result blocks, citations enabled");
ok(reqs[1].messages.some((m) => m.role === "assistant" && m.content.some((b) => b.type === "thinking" && b.signature === "sig123")), "thinking block (with signature) replayed unchanged in tool loop");
const row = sql("SELECT * FROM chat_runs ORDER BY id LIMIT 1")[0];
ok(row.status === "ok" && row.user_id === "daston" && row.team === "Rockets" && row.model === "claude-haiku-5-5" && row.qid === row.id, "run row: ok, Daston, Rockets lens, Haiku", JSON.stringify(row).slice(0, 200));
ok(Math.abs(row.usd - (60000 * 0.1 + 800 * 0.5) / 1e6) < 1e-6 && row.in_tok === 60000, "cost computed from usage over both calls", String(row.usd));
ok(JSON.parse(row.trace).find((t) => t.tool).hits[0].text.includes("Kornet") && JSON.parse(row.trace).filter((t) => t.model_turn !== undefined).length === 2 && JSON.parse(row.sources).length === 1 && row.reasoning.includes("Plan"), "trace has tool call, hit text, sources, reasoning summary");
ok(!row.answer_plain.includes("⟦") && row.answer_plain.includes("<b>x</b>"), "plain answer has no markers (and raw text kept)");
const ua = sql("SELECT * FROM usage_answers ORDER BY id DESC LIMIT 1")[0]; ok(ua?.answer.startsWith("Duncan is high") && ua.usage_ids !== "[]", "mirrored into usage_answers with its tool calls (feeds quote checker)", JSON.stringify(ua).slice(0, 200));

// shared history, tagged by who asked
const h = await (await fetch(`${BASE}/history`, { headers: { cookie: nCookie } })).text();
ok(h.includes("Kornet as a rim protector") && h.includes("Daston"), "Deanna sees Daston's question in the shared history, tagged");
ok((await (await fetch(`${BASE}/history?q=zzzz`, { headers: { cookie: nCookie } })).text()).includes("Nothing matches"), "history search filters");
const qp = await (await fetch(`${BASE}/q/${row.qid}`, { headers: { cookie: nCookie } })).text();
ok(qp.includes("RUNS=") && qp.includes("Nate Duncan") && !qp.includes("<b>x</b>"), "question page embeds the run, HTML-escaped");
ok(!/(share|send|copy)[^<]{0,20}(recap|deanna)/i.test(await (await fetch(`${BASE}/`, { headers: { cookie: dCookie } })).text()), "no share/send button on the ask page");

// Deanna asks with her lens
reqs = [];
const r2 = await chat(nCookie, { question: "Is Wemby changing shots at the rim?" });
ok(r2.evs.at(-1).t === "done" && JSON.stringify(reqs[0].system).includes("Warriors"), "Deanna's default lens is Warriors");
ok(sql("SELECT user_id FROM chat_runs ORDER BY id DESC LIMIT 1")[0].user_id === "deanna", "question tagged with who asked");

// Go deeper re-asks the stored question
reqs = [];
const r3 = await chat(dCookie, { deeper: true, qid: row.qid, question: "IGNORED" });
ok(r3.evs[0].model === "" && reqs.every((q) => q.model === "claude-haiku-5-5") && reqs[0].messages[0].content.startsWith("What does Nate Duncan"), "Go deeper: stored question text, never Sonnet", JSON.stringify(r3.evs[0]));
const deep = sql("SELECT qid, deeper FROM chat_runs ORDER BY id DESC LIMIT 1")[0]; ok(deep.qid === row.qid && deep.deeper === 1, "deeper run grouped under the same question");

// pack mode: research in code, one written answer, quotes checked, one switch back
sql("CREATE TABLE IF NOT EXISTS source_ratings (person TEXT NOT NULL, strength TEXT NOT NULL, rating TEXT NOT NULL, PRIMARY KEY (person, strength))");
sql("INSERT OR REPLACE INTO jobs_settings (key,value) VALUES ('chat_mode','pack'),('pack_writer','haiku')");
reqs = [];
const rp = await chat(dCookie, { question: "Is Kornet good at the rim?" }), pk = sql("SELECT answer, sources, trace, usd, error FROM chat_runs ORDER BY id DESC LIMIT 1")[0];
ok(rp.evs.at(-1).t === "done" && !pk.error, "pack mode answers", JSON.stringify(rp.evs.at(-1)) + pk.error);
ok(reqs.length === 3 && !reqs[1].tools && /^\[1\] /.test(reqs[1].messages[0].content[0].text), "pack mode: one plan call, one writing call, one check call, no tools", reqs.length);
const fixEv = rp.evs.find((e) => e.t === "fix"); ok(fixEv && fixEv.d === pk.answer && fixEv.d.includes(`"${QUOTE}"`) && !fixEv.d.includes('"a total fraud'), "checked text replaces the stream and is what gets saved", pk.answer);
ok(JSON.parse(pk.sources).length === 1 && JSON.parse(pk.trace).some((x) => x.step === "check") && pk.usd > 0, "sources, trace and cost saved", pk.sources);
// a reply under that answer
const root = sql("SELECT id, qid FROM chat_runs ORDER BY id DESC LIMIT 1")[0];
await chat(dCookie, { question: "what about them?", qid: root.qid }); ok(sql("SELECT id, qid FROM chat_runs ORDER BY id DESC LIMIT 1").every((r) => r.id === r.qid), "switched off, a reply is a fresh question");
ok(!(await (await fetch(`${BASE}/q/${root.qid}`, { headers: { cookie: dCookie } })).text()).includes("if(true&&"), "switched off, no reply box");
sql("INSERT OR REPLACE INTO jobs_settings (key,value) VALUES ('chat_follow','1')"); reqs = [];
const rr = await chat(nCookie, { question: "what about against them?", qid: root.qid }), rw = sql("SELECT id, qid, user_id, question, trace FROM chat_runs ORDER BY id DESC LIMIT 1")[0], ft = JSON.parse(rw.trace).find((x) => x.step === "follow"), wrote = JSON.stringify(reqs[2]?.messages);
ok(rr.evs.at(-1).t === "done" && rr.evs.at(-1).qid === root.qid && rw.qid === root.qid && rw.question === "what about against them?" && rw.user_id === "deanna", "a reply joins the same conversation, whoever types it", JSON.stringify(rr.evs.at(-1)));
ok(ft?.asked.startsWith("Is Kornet good at protecting") && reqs[1].messages[0].content.includes("Is Kornet good at protecting"), "the research runs on the full question", JSON.stringify(ft));
ok(wrote.includes("Kornet is the real thing") && wrote.includes("what about against them?") && wrote.includes("Never repeat it"), "the writer sees the conversation and the exact words");
ok(!(await (await fetch(`${BASE}/history`, { headers: { cookie: dCookie } })).text()).includes("what about against them"), "history lists the conversation once");
{ const pg = await (await fetch(`${BASE}/q/${root.qid}`, { headers: { cookie: dCookie } })).text(); ok(pg.includes("what about against them?") && pg.includes("if(true&&"), "its page shows every turn and the reply box"); }
ok((await post("/api/chat", { question: "hello there", qid: 999999 }, dCookie)).status === 404, "a reply to nothing is refused");
sql("INSERT OR REPLACE INTO jobs_settings (key,value) VALUES ('chat_mode','tools')");

// a failing API call shows a short friendly error, raw detail only in D1
const rf = await chat(dCookie, { question: "FAILME please" });
const fe = rf.evs.at(-1); ok(fe.t === "error" && fe.d === "Couldn't answer that just now. Try again in a minute." && !fe.d.includes("{"), "API failure shows a short friendly error", JSON.stringify(fe));
ok(sql("SELECT error FROM chat_runs WHERE question LIKE 'FAILME%'")[0].error.includes("messages 400"), "raw error kept in D1");
// caps: Go deeper costs more, so it stops first; plain questions keep answering
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date()), spendTo = (usd) => sql(`DELETE FROM spend_days WHERE pot = 'home'; INSERT INTO spend_days (day,pot,model,usd) VALUES ('${today}','home','filler',${usd})`);
spendTo(0); const room = (await (await fetch(`${BASE}/api/chat/budget`, { headers: { cookie: dCookie } })).json()).left; // what today and this month still allow: read, never typed, because the limits change
spendTo(room - 0.05);
reqs = [];
const r4 = await chat(dCookie, { deeper: true, qid: row.qid });
ok(r4.evs.at(-1).t === "error" && r4.evs.at(-1).code === "cap" && reqs.length === 0, "5 cents left: Go deeper refused, no API call", JSON.stringify(r4.evs.at(-1)));
const r5 = await chat(dCookie, { question: "Still answers with 5 cents left?" });
ok(r5.evs.at(-1).t === "done", "a plain question still answers after Go deeper stops", JSON.stringify(r5.evs.at(-1)) + JSON.stringify(sql("SELECT error FROM chat_runs ORDER BY id DESC LIMIT 1")));
spendTo(room - 0.01);
reqs = [];
const r6 = await chat(dCookie, { question: "Anything at the cap?" });
ok(r6.evs.at(-1).code === "cap" && reqs.length === 0, "at the limit: Haiku refused too, no API call");
const bud = await (await fetch(`${BASE}/api/chat/budget`, { headers: { cookie: dCookie } })).json(); ok(bud.cap > 0 && bud.left < 0.02 && !bud.deeper_ok && !bud.haiku_ok, "budget endpoint", JSON.stringify(bud));

// export for the answer-quality loop
const ex = await (await fetch(`${BASE}/api/chat/export?limit=2`, { headers: { authorization: `Bearer ${INGEST}` } })).json(); ok(ex.length === 2 && ex[0].trace, "export route returns full traces for the quality loop");
// account page: Daston can set Deanna's password, Deanna cannot set his
ok((await post("/account/password", { for: "daston", pw: "hackhack123" }, nCookie, "application/x-www-form-urlencoded")).status === 403, "Deanna cannot change Daston's password");
ok((await post("/account/password", { for: "deanna", now: "daston-pass-1", pw: "newpass-0001" }, dCookie, "application/x-www-form-urlencoded")).status === 302 && !!(await login("deanna", "newpass-0001")), "Daston can set Deanna's password");
mock.close(); process.exit(fails ? 1 : 0);
