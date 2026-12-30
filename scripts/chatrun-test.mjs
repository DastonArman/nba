// Chat Durable Object test: a question keeps running when the page drops, any device can attach, a repeat request id never re-runs,
// and (second phase, run by hand with KILL=1) a run killed midway ends as an interrupted error.
// Setup like chat-test.mjs (.dev.vars, local D1, `wrangler dev --local --port 8799`), then: node scripts/chatrun-test.mjs
import { createServer } from "node:http";
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
const BASE = process.env.BASE ?? "http://localhost:8799";
let fails = 0; const ok = (c, m, x = "") => { if (!c) { fails++; console.error("FAIL", m, x); } else console.log("ok  ", m); };
const sql = (q) => { writeFileSync("/tmp/q2.sql", q + ";"); return JSON.parse(execSync("python3 scripts/local-sql.py /tmp/q2.sql", { encoding: "utf8" })); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PIECES = Array.from({ length: 12 }, (_, i) => `Piece ${i + 1} of the answer. `);
let calls = 0, delay = 500;
const mock = createServer((req, res) => { let b = ""; req.on("data", (d) => (b += d)); req.on("end", async () => {
  if (req.url === "/delay") { delay = JSON.parse(b).ms; return res.end("{}"); }
  if (!req.url.startsWith("/v1/messages")) return res.end("{}");
  calls++;
  res.writeHead(200, { "content-type": "text/event-stream" });
  const w = (e) => res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
  w({ type: "message_start", message: { usage: { input_tokens: 1000, output_tokens: 1 } } });
  w({ type: "content_block_start", index: 0, content_block: { type: "text", text: "" } });
  for (const p of PIECES) { w({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: p } }); await sleep(delay); }
  w({ type: "content_block_stop", index: 0 }); w({ type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 200 } }); w({ type: "message_stop" }); res.end();
}); });
if (process.env.MOCK_ONLY || !(process.env.KILL || process.env.CHECK)) mock.listen(8797);
if (process.env.MOCK_ONLY) await new Promise(() => {}); // kill test: keep the model mock alive in its own process

const login = async () => { const r = await fetch(BASE + "/login", { method: "POST", redirect: "manual", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "user=daston&pw=daston-pass-1" }); return r.headers.getSetCookie().pop().split(";")[0]; };
await fetch(`${BASE}/api/chat/password`, { method: "POST", headers: { authorization: `Bearer testingest`, "content-type": "application/json" }, body: JSON.stringify({ user: "daston", password: "daston-pass-1" }) }); // needs TEST_COPY=1
const cookie = await login();
const H = { cookie, "content-type": "application/json" };
sql("INSERT OR REPLACE INTO jobs_settings (key,value) VALUES ('tools_mode','evidence'),('chat_mode','tools'),('chat_transport','do')");
const post = (rid, question = "Who is the best rim protector right now?") => fetch(BASE + "/api/chat", { method: "POST", headers: H, body: JSON.stringify({ question, rid }) });
/** read the event feed; stop after `max` events if given (a dropped phone), else until the server closes it */
async function feed(rid, max = Infinity) {
  const ctrl = new AbortController(), res = await fetch(`${BASE}/api/chat/events?rid=${rid}`, { headers: H, signal: ctrl.signal }), evs = [];
  const rd = res.body.getReader(), dec = new TextDecoder(); let buf = "";
  try { for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i;
    while ((i = buf.indexOf("\n\n")) >= 0) { const ch = buf.slice(0, i); buf = buf.slice(i + 2); const l = ch.split("\n").find((x) => x.startsWith("data:")); if (l) evs.push(JSON.parse(l.slice(5))); }
    if (evs.length >= max) { ctrl.abort(); break; } } } catch {}
  return { status: res.status, evs };
}

if (process.env.KILL) { // phase 2: start a long run, print its id; kill wrangler yourself, restart it, then run with CHECK=<rid>
  const rid = crypto.randomUUID(); sql("INSERT OR REPLACE INTO jobs_settings (key,value) VALUES ('x','1')");
  await fetch("http://localhost:8797/delay", { method: "POST", body: '{"ms":3000}' });
  console.log("RID", rid, (await (await post(rid)).json()).ok); await sleep(4000); process.exit(0);
}
if (process.env.CHECK) {
  const t0 = Date.now(), r = await feed(process.env.CHECK), last = r.evs.at(-1) ?? {}, fin = last.final ?? last;
  ok(fin.t === "error" && fin.code === "interrupted", "killed run ends as an interrupted error", JSON.stringify(last).slice(0, 200));
  ok(Date.now() - t0 < 45000, "and says so within 45 s", String(Date.now() - t0));
  console.log(fails ? "FAILED" : "ALL OK"); process.exit(fails ? 1 : 0);
}

ok((await fetch(`${BASE}/api/chat/events?rid=nope`, { headers: H })).status === 400, "bad request id is refused");
const rid = crypto.randomUUID();
const p = await post(rid); ok(p.status === 200 && (await p.json()).ok === true, "POST returns json (Durable Object transport), not a stream");
// phone drops after the first few events
const a = await feed(rid, 3);
ok(a.evs[0]?.t === "snap" && a.evs.length >= 3, "first attach starts with a snapshot", JSON.stringify(a.evs.map((e) => e.t)));
await sleep(500);
// a second device attaches while the run is still going
const b = await feed(rid, 2);
ok(b.evs[0].t === "snap" && b.evs[0].text.startsWith("Piece 1") , "second device sees the text so far", b.evs[0].text);
// the bar on other pages (src/askwait.ts) asks only how it is going, and only whoever asked may know
const state = async (h = H, id = rid) => { const r = await fetch(`${BASE}/api/chat/events?state=1&rid=${id}`, { headers: h }); return { status: r.status, j: r.status === 200 ? await r.json() : null }; };
const s1 = await state(); ok(s1.j?.status === "running" && s1.j.qid > 0 && s1.j.id === s1.j.qid && !("text" in s1.j), "it says a question is still being answered, and where", JSON.stringify(s1));
ok((await state({})).status !== 200 && (await state(H, crypto.randomUUID())).status === 404, "nobody else is told, and an unknown one is not found");
// double tap with the same id: no second run
const again = await (await post(rid)).json(); ok(again.existing === true, "same request id again does not start a second run");
// reattach and read to the end
const c = await feed(rid);
const fin = c.evs.at(-1);
const text = (c.evs[0].text ?? "") + c.evs.filter((e) => e.t === "text").map((e) => e.d).join("");
ok(fin.t === "done" && text === PIECES.join(""), "reattached feed ends with done and the full answer, no gaps or repeats", text.slice(-60));
ok(calls === 1, "one model call in total", String(calls));
const row = sql("SELECT status, rid, answer FROM chat_runs WHERE rid = '" + rid + "'")[0];
ok(row?.status === "ok" && row.answer.replace(/⟦\d+⟧/g, "").trim() === PIECES.join("").trim(), "history row saved with the full answer and the request id", JSON.stringify(row).slice(0, 120));
const d = await feed(rid); ok(d.evs[0].t === "snap" && d.evs[0].final?.t === "done", "attaching after the end gets the finished snapshot at once");
const s2 = await state(); ok(s2.j?.status === "done" && s2.j.qid === s1.j.qid, "and then that it is ready", JSON.stringify(s2));
const run = await (await fetch(`${BASE}/api/chat/run/${fin.id}`, { headers: H })).json(); ok(run.status === "done" && run.answer.length > 50, "PR 110 fallback route still returns the saved answer");
// switch off = old stream
sql("INSERT OR REPLACE INTO jobs_settings (key,value) VALUES ('chat_transport','stream')");
const old = await post(crypto.randomUUID()); ok((old.headers.get("content-type") ?? "").includes("event-stream"), "chat_transport=stream gives the old stream (rollback)"); await old.text();
console.log(fails ? "FAILED" : "ALL OK"); process.exit(fails ? 1 : 0);
