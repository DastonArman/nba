// The writer test queue against a real SQLite table and fake models. Run: npm run test:writers
import { DatabaseSync } from "node:sqlite";
import { CAP_USD, costOf, writerTestTick, worstOf } from "../src/writertest";
let fails = 0;
const ok = (c: boolean, m: string) => { if (!c) { fails++; console.error("FAIL", m); } else console.log("ok  ", m); };

function setup(arms: string, qs: string[]) {
  const sql = new DatabaseSync(":memory:"); sql.exec("CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT)");
  const stmt = (q: string, b: any[] = []): any => ({ bind: (...x: any[]) => stmt(q, x), all: async () => ({ results: sql.prepare(q).all(...b) }), first: async () => sql.prepare(q).get(...b) ?? null, run: async () => ({ meta: { changes: Number(sql.prepare(q).run(...b).changes) } }) });
  const calls: { m: string; i: any; o: any }[] = [];
  const env: any = { DB: { prepare: (q: string) => stmt(q) }, GEMINI_API_KEY: "test", AI: { run: async (m: string, i: any, o: any) => { calls.push({ m, i, o }); if (i.messages[1].content === "boom") throw new Error("down"); return { choices: [{ message: { content: "hi", reasoning_content: "hidden" }, finish_reason: "stop" }], usage: { prompt_tokens: 1000, completion_tokens: 100 } }; } } };
  for (const q of qs) sql.prepare("INSERT INTO kb_report VALUES (?,?)").run(`taste:xm:${q}`, JSON.stringify({ system: "s", user: q }));
  if (arms) sql.prepare("INSERT INTO jobs_settings VALUES ('writer_test',?)").run(arms);
  const out = () => Object.fromEntries((sql.prepare("SELECT key, value FROM kb_report WHERE key LIKE 'taste:xmout:%'").all() as any[]).map((r) => [r.key.slice(12), JSON.parse(r.value)]));
  return { env, calls, out, sql, on: () => (sql.prepare("SELECT value v FROM jobs_settings WHERE key='writer_test'").get() as any)?.v };
}
(async () => {
  const web: any[] = [];
  globalThis.fetch = (async (u: string, i: any) => { web.push({ u, b: JSON.parse(i.body) }); return Response.json({ candidates: [{ content: { parts: [{ text: "secret", thought: true }, { text: "yo" }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 50, thoughtsTokenCount: 50 } }); }) as any;
  let t = setup("", ["a"]); await writerTestTick(t.env); ok(t.calls.length === 0 && web.length === 0, "does nothing when it is not switched on");
  t = setup("terra,helium,gemma,nope", ["a"]); await writerTestTick(t.env); let o = t.out();
  ok(o["terra:a"].text === "hi" && Math.abs(o["terra:a"].usd - costOf("terra", 1000, 100)) < 1e-9, "saves the answer and its price");
  ok(o["helium:a"].text === "yo" && o["helium:a"].outTok === 100, "Gemini: hidden thinking is left out of the answer and in the price");
  ok(t.calls.find((c) => c.m.startsWith("openai/"))!.o.gateway.id === "default" && !t.calls.find((c) => c.m.startsWith("@cf/"))!.o, "only the outside model goes through the gateway");
  await writerTestTick(t.env); ok(t.calls.length === 2 && web.length === 1 && t.on() === "0", "never pays twice, then switches itself off");
  t = setup("terra", ["a", "b", "c", "d", "e"]); await Promise.all([writerTestTick(t.env), writerTestTick(t.env)]); ok(t.calls.length === 4, "two ticks at once pay once");
  t = setup("terra", ["boom"]); await writerTestTick(t.env); o = t.out(); ok(o["terra:boom"].status === "error" && o["terra:boom"].usd === worstOf("terra"), "a failure counts at its worst price");
  t = setup("terra", ["a"]); t.sql.prepare("INSERT INTO kb_report VALUES ('taste:xmout:x:y',?)").run(JSON.stringify({ usd: CAP_USD })); await writerTestTick(t.env); ok(t.calls.length === 0 && t.on() === "0", "stops at the cap");
  process.exit(fails ? 1 : 0);
})();
