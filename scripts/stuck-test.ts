/** A question that dies must never stay "running", and a busy library must not kill it (run 68, Dec 26 2026). Run: npm run test:stuck */
import { closeStuck, ensureChat, recentQuestions, runChat, runStatus } from "../src/chat";
import { historyPage } from "../src/chatui";
import { fuseSegments, titleWords } from "../src/kbtools";
import { steadyDb } from "../src/steady";
import { spendDb } from "./fixtures/spend-db";
let fails = 0, n = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { fails++; console.log("FAIL", m, x); } };
const BUSY = "D1_ERROR: D1 DB is overloaded. Too many resources consumed within a 10 second window.";
/** A database that refuses matching statements `times` times. */
function flaky(db: any, match: RegExp, times: number, msg = BUSY) {
  const st = { hits: 0 }, wrap = (s: any, sql: string): any => { const t = (f: string) => async () => { if (match.test(sql) && st.hits < times) { st.hits++; throw new Error(msg); } return s[f](); }; return { bind: (...a: any[]) => wrap(s.bind(...a), sql), first: t("first"), all: t("all"), run: t("run") }; };
  return { db: { prepare: (sql: string) => wrap(db.prepare(sql), sql), batch: (l: any[]) => db.batch(l) } as any, st };
}
async function main() {
  const quiet = console.error, warn = console.warn; let loud: string[] = []; console.error = (...a) => { loud.push(a.join(" ")); }; console.warn = () => undefined;
  const real = spendDb(); real.prepare("CREATE TABLE t (x)").run && (await real.prepare("CREATE TABLE t (x)").run());
  { const f = flaky(real, /SELECT/, 2), r = await steadyDb(f.db, [1, 1, 1]).prepare("SELECT 7 x").bind().first<{ x: number }>(); ok(r?.x === 7 && f.st.hits === 2, "a refused read is tried again", f.st.hits); }
  { const f = flaky(real, /INSERT/, 1); await steadyDb(f.db, [1]).prepare("INSERT INTO t VALUES (1)").run(); ok((await real.prepare("SELECT COUNT(*) c FROM t").first()).c === 1, "a refused write is tried again, and lands once"); }
  { const f = flaky(real, /INSERT/, 1, "D1_ERROR: Network connection lost."); let threw = false; await steadyDb(f.db, [1]).prepare("INSERT INTO t VALUES (1)").run().catch(() => { threw = true; }); ok(threw && f.st.hits === 1, "a write that may have landed is not repeated"); }
  { const f = flaky(real, /SELECT/, 9); let threw = ""; await steadyDb(f.db, [1, 1]).prepare("SELECT 1").first().catch((e) => { threw = String(e); }); ok(/overloaded/.test(threw) && f.st.hits === 3, "it gives up in the end", f.st.hits); }
  { const f = flaky(real, /SELECT/, 9, "no such table: x"); await steadyDb(f.db, [1, 1]).prepare("SELECT 1").first().catch(() => undefined); ok(f.st.hits === 1, "a real mistake is not repeated"); }
  { const f = flaky(real, /none/, 0), s = steadyDb(f.db); await s.batch([s.prepare("INSERT INTO t VALUES (2)").bind(), s.prepare("INSERT INTO t VALUES (3)")]); ok((await real.prepare("SELECT COUNT(*) c FROM t").first()).c === 3, "a batch of wrapped statements works"); }

  // the every-minute close
  const env: any = { DB: spendDb() }, now = Math.floor(Date.now() / 1000); await ensureChat(env);
  const add = (id: number, ago: number, status = "running") => env.DB.prepare("INSERT INTO chat_runs (id, qid, user_id, question, model, at, status, usd) VALUES (?, ?, 'daston', 'q', 'm', ?, ?, 0.03)").bind(id, id, now - ago, status).run();
  await add(1, 32000); await add(2, 60); await add(3, 32000, "ok");
  loud = []; ok((await closeStuck(env)) === 1 && loud.length === 1, "one dead question closed, with an alarm in the log", loud);
  { const l = await recentQuestions(env, "daston", "", 4e9), html = await historyPage(l, "", null).text(); ok(l.some((r) => r.status === "running") && html.includes("being answered now") && !html.includes("No questions yet"), "a question is under Past questions while it is being answered"); }
  const rows = (await env.DB.prepare("SELECT id, status FROM chat_runs ORDER BY id").all()).results.map((r: any) => r.status).join(); ok(rows === "error,running,ok", "a question still being answered and a finished one are left alone", rows);
  { // the live database refuses a LIKE pattern over 50 characters: searching past questions for a whole question failed (Dec 29 2026). This one doesn't, so the statement itself is checked
    const e: any = { DB: env.DB }, seen: string[] = [], whole = "Is Dolan cheap? Why did they let Mitchell Robinson go in the summer?";
    await e.DB.prepare("INSERT INTO chat_runs (id, qid, user_id, question, model, at, status, usd) VALUES (91, 91, 'daston', ?, 'm', 5, 'ok', 0)").bind(whole).run(); const inner = e.DB; e.DB = { prepare: (x: string) => { seen.push(x); return inner.prepare(x); }, batch: (l: any[]) => inner.batch(l) };
    const find = async (q: string) => (await recentQuestions(e, "daston", q, 9)).length; ok((await find(whole.toLowerCase())) === 1 && (await find("")) === 1 && (await find("100%")) === 0 && !seen.some((x) => /question LIKE \?/.test(x)), "a whole past question can be searched for");
    ok(titleWords("SPURS POSTCAST: Dončić, 4th & I").join() === "spurs,postcast,dončić,4th" && titleWords("?").join() === "?", "an episode is found by the words of its title"); }
  loud = []; ok((await closeStuck(env)) === 0 && !loud.length, "nothing to close: quiet");
  await add(4, 400); ok((await runStatus(env, 4))?.status === "error", "opening a dead question closes it at once");

  // run 68 again: the library refuses everything for a moment, first the research and then the save
  { const base = env.DB, f = flaky(base, /UPDATE chat_runs SET status=\?, answer/, 2), e: any = { DB: f.db }, out: any[] = [];
    await runChat(e, { id: "daston", name: "D", team: "" }, { question: "Is Dolan cheap?" }, (o) => out.push(o));
    const r = await base.prepare("SELECT status, error FROM chat_runs ORDER BY id DESC LIMIT 1").first(); ok(r.status === "error" && f.st.hits === 2 && out.at(-1).t === "error", "a failed question is saved as failed even when the first saves are refused", r); }
  { // a ranking model that never answers used to cost the whole search: it had 12 s of its own inside a 15 s search (one of four searches for a Bulls question was dropped, run 122, Dec 28 2026)
    const seg = (id: number) => ({ id, item_id: id, text: `turn ${id}`, speaker: `S${id}`, probably: 0, start_s: 0, title: "t", url: null, published_at: "2026-12-01", show: "s" }), kw = [1, 2, 3].map((n) => ({ passage_id: n, seg_id: n, text: `turn ${n}`, via: "kw" as const })), asked: string[] = [];
    const db = { prepare: (q: string) => ({ bind: () => ({ all: async () => ({ results: /FROM segments sg JOIN items/.test(q) ? [1, 2, 3].map(seg) : [] }), first: async () => null, run: async () => ({ meta: { changes: 1 } }) }) }) }, e = (ai: any): any => ({ DB: { ...db, batch: async (l: any[]) => l.map(() => ({ results: [], meta: { changes: 1 } })) }, AI: { run: (m: string) => { asked.push(m); return ai; } } }), lists = { kw, vec: [], kwS: [], vecS: [] };
    for (const v of ["gpt50", "bge"] as const) { const t = Date.now(), r = await fuseSegments(e(new Promise(() => undefined)), "bulls bench", { results: [] }, null, lists, 16, new Set(), v, t + 60); ok(r.map((x: any) => x.segment_id).join() === "1,2,3" && Date.now() - t < 1000, `${v}: a ranking that never comes back leaves the plain order, in time`, [r.length, Date.now() - t]); }
    const before = asked.length, late = await fuseSegments(e(null), "bulls bench", { results: [] }, null, lists, 16, new Set(), "gpt50", Date.now() - 1); ok(late.length === 3 && asked.length === before, "no time left: the paid ranking isn't asked for"); }
  console.error = quiet; console.warn = warn;
  console.log(fails ? `${fails} of ${n} FAILED` : `stuck: ${n}/${n} ok`); process.exit(fails ? 1 : 0);
}
main();
