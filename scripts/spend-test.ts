/** The one spending stop (src/spend.ts): no paid call goes around it, and it stops under parallel calls, streams, batches, failures and a broken database. Run: npm run test:spend */
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import { creditCheck, noCredit } from "../src/credit";
import { aiOf, book, etDay, LIMITS, paidFetch, payer, pots, potWarnings, settleBatch, SpendStop, usdOf, worstUsd } from "../src/spend";

console.warn = () => undefined; // refusals are expected here
let fails = 0, n = 0;
const ok = (c: unknown, msg: string, x: unknown = "") => { n++; if (!c) { fails++; console.log("FAIL", msg, x); } };

/** D1 on node's SQLite. Every statement waits a random moment first, so parallel calls really interleave. */
function fakeEnv(limits: Record<string, number> = {}) {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT)");
  for (const [k, v] of Object.entries(limits)) db.prepare("INSERT INTO jobs_settings VALUES (?, ?)").run(k, String(v));
  const lag = () => new Promise((r) => setTimeout(r, Math.random() * 3));
  const DB = { broken: false, prepare(sql: string) {
    let a: any[] = []; const st = () => { if (DB.broken) throw new Error("D1 is down"); return db.prepare(sql); };
    const o = { bind: (...x: any[]) => { a = x; return o; }, first: async () => { await lag(); return st().get(...a) ?? null; }, all: async () => { await lag(); return { results: st().all(...a) }; }, run: async () => { await lag(); return { meta: { changes: Number(st().run(...a).changes) } }; } };
    return o; } };
  return { env: { DB, ANTHROPIC_BASE: "http://mock" } as any, db, DB };
}
const real = globalThis.fetch;
let sent = 0;
const reply = (f: (body: any) => Response | Promise<Response>) => { sent = 0; globalThis.fetch = (async (_u: any, i: any) => { sent++; return f(i?.body ? JSON.parse(i.body) : null); }) as any; };
const HAIKU = "claude-haiku-5-5", msg = (max = 8000) => ({ method: "POST", body: JSON.stringify({ model: HAIKU, max_tokens: max, messages: [{ role: "user", content: "hi" }] }) });
const call = (env: any, max?: number) => paidFetch(env, "http://mock/v1/messages", msg(max));
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

async function main() {
  // 1. nothing calls a paid company any other way
  for (const dir of ["src", "stats/src", "guard/src"]) for (const f of readdirSync(dir).filter((x) => x.endsWith(".ts") && x !== "spend.ts")) {
    const code = readFileSync(`${dir}/${f}`, "utf8");
    const bad = code.match(/api\.anthropic\.com|generativelanguage\.googleapis|api\.openai\.com|gateway\.ai\.cloudflare|api\.cloudflare\.com[^\n]*\/ai\/run|(?:env|as any\)|as Env[^)]*\))\.AI\b(?!\s*\?:)|[^d]fetch\([^\n]*(?:ANTHROPIC|GEMINI|anthropicUrl|geminiUrl)/);
    ok(!bad, `${dir}/${f} reaches a paid company without the stop`, bad?.[0]);
    // the YouTube Data API has no price, only a daily quota, and its key can open nothing else
    for (const m of code.matchAll(/["'](?:x-api-key|x-goog-api-key)["']/g)) { const line = code.slice(code.lastIndexOf("\n", m.index) + 1, code.indexOf("\n", m.index)), above = code.slice(Math.max(0, m.index! - 260), m.index); ok(/paidFetch\(/.test(line) || /paidFetch\(/.test(above) || /": env\.YOUTUBE_API_KEY!? /.test(line), `${dir}/${f} sends a key outside paidFetch`, line.slice(0, 120)); }
  }

  // 2. the real cost replaces the booked one, in the right pot
  { const { env } = fakeEnv(); reply(() => Response.json({ usage: { input_tokens: 1000, output_tokens: 200 }, content: [] }));
    const r = await call(payer(env, "home")); ok((await r.json() as any).usage.input_tokens === 1000, "the reply arrives unchanged");
    const p = await pots(env); ok(near(p.home.spent, (1000 * 0.1 + 200 * 0.5) / 1e6) && p.auto.spent === 0 && p.visitor.spent === 0, "the real cost is booked in the caller's pot", p.home.spent);
    await call(env); ok((await pots(env)).auto.spent > 0, "work with no payer counts as auto"); }

  // 3. sixty calls at once can't pass the limit together
  { const { env } = fakeEnv({ limit_home_day: 0.05 }), worst = worstUsd(HAIKU, JSON.parse(msg().body)); let live = 0, most = 0;
    reply(async () => { live += worst; most = Math.max(most, live); await new Promise((r) => setTimeout(r, 15)); live -= worst; return Response.json({ usage: { input_tokens: 0, output_tokens: 8000 } }); });
    const got = await Promise.allSettled(Array.from({ length: 60 }, () => call(payer(env, "home")))), stopped = got.filter((g) => g.status === "rejected" && g.reason instanceof SpendStop).length, p = (await pots(env)).home;
    ok(sent === Math.floor(0.05 / worst) && stopped === 60 - sent, "only what fits is sent, the rest is refused", { sent, stopped });
    ok(most <= 0.05 && p.spent <= 0.05, "money at risk never passes the limit", { most, spent: p.spent }); ok(p.refused === stopped, "refusals are counted", p.refused);
    reply(() => Response.json({ usage: { input_tokens: 1, output_tokens: 1 } })); await call(payer(env, "auto")); ok(sent === 1, "another pot still works when one is empty"); }

  // 4. the visitor pot is closed until the code opens it, and no setting can raise a limit
  { const { env } = fakeEnv({ limit_visitor_day: 500, limit_visitor_month: 500, limit_home_day: 999, limit_home_month: 999 }); reply(() => Response.json({}));
    const l = LIMITS(etDay().slice(0, 7)), p = await pots(env);
    ok(p.visitor.day === l.visitor.day && p.visitor.month === l.visitor.month && p.home.day === l.home.day && p.home.month === l.home.month, "a setting can lower a limit, never raise it", p);
    const total = Object.values(LIMITS("2027-01")).reduce((a, x) => a + x.month, 0); ok(total <= 75, "all pots together stay at or under $75 a month", total); }

  // 5. month limit across days
  { const { env } = fakeEnv({ limit_home_day: 1, limit_home_month: 1.5 }), h = payer(env, "home"), d = (x: string) => new Date(`2027-01-${x}T17:00:00Z`);
    await book(h, "m", 0.9, d("03")); await book(h, "m", 0.5, d("04")); let r: any = null; await book(h, "m", 0.2, d("05")).catch((e) => { r = e; }); ok(r instanceof SpendStop, "the month limit holds on a fresh day");
    await book(h, "m", 0.9, new Date("2027-02-01T17:00:00Z")); ok(true, "a new month starts fresh");
    ok(etDay(new Date("2027-01-05T03:00:00Z")) === "2027-01-04", "a day ends at midnight in New York, not in the middle of the evening's games"); }

  // 6. failures: an error costs nothing, silence keeps the worst case, a broken database stops the call
  { const { env, DB } = fakeEnv(); const h = payer(env, "home"), worst = worstUsd(HAIKU, JSON.parse(msg().body));
    reply(() => new Response("busy", { status: 529 })); ok((await call(h)).status === 529 && (await pots(env)).home.spent < 1e-12, "a refused call is not charged");
    reply(() => { throw new Error("timed out"); }); await call(h).catch(() => 0); ok(near((await pots(env)).home.spent, worst), "a call with no answer keeps the booked amount");
    DB.broken = true; reply(() => Response.json({})); let threw = false; await call(h).catch(() => { threw = true; }); ok(threw && sent === 0, "no database, no paid call"); }

  // 7. streams
  { const { env } = fakeEnv(), h = payer(env, "home"), enc = new TextEncoder(), body = { method: "POST", body: JSON.stringify({ model: HAIKU, max_tokens: 8000, stream: true, messages: [] }) };
    const text = 'event: x\ndata: {"type":"message_start","message":{"usage":{"input_tokens":2000,"output_tokens":1}}}\n\ndata: {"type":"content_block_delta","delta":{"text":"é"}}\n\ndata: {"type":"message_delta","usage":{"output_tokens":300}}\n\ndata: {"type":"message_stop"}\n\n';
    const stream = (cut = false) => { const b = enc.encode(text), end = cut ? 90 : b.length; let i = 0; return new ReadableStream({ pull(c) { if (i >= end) return c.close(); c.enqueue(b.slice(i, Math.min(end, i + 7))); i += 7; } }); };
    reply(() => new Response(stream())); ok(await (await paidFetch(h, "http://mock/v1/messages", body)).text() === text, "a stream passes through unchanged");
    const s1 = (await pots(env)).home.spent; ok(near(s1, (2000 * 0.1 + 300 * 0.5) / 1e6), "a stream is settled from its own counts", s1);
    reply(() => new Response(stream(true))); await (await paidFetch(h, "http://mock/v1/messages", body)).text(); ok((await pots(env)).home.spent - s1 > 0.003, "a stream that breaks off keeps the booked amount"); }

  // 8. Cloudflare's AI
  { const { env } = fakeEnv(); let mode = "ok"; env.AI = { run: async () => { if (mode === "err") throw new Error("3040: capacity"); if (mode === "slow") throw new Error("timeout"); return { usage: { prompt_tokens: 1000, completion_tokens: 100 } }; } };
    const T = "openai/gpt-6.1-terra", ai = aiOf(payer(env, "home"))!, at = async () => (await pots(env)).home.spent; await ai.run(T, { max_completion_tokens: 8000 }); const a = await at(); ok(near(a, (1000 * 1.05 + 100 * 5.25) / 1e6), "a Cloudflare call is settled", a);
    mode = "err"; await ai.run(T, {}).catch(() => 0); ok(near(await at(), a), "a Cloudflare error is not charged"); mode = "slow"; await ai.run(T, { max_completion_tokens: 8000 }).catch(() => 0); ok(await at() > a + 0.04, "a timeout keeps the booked amount");
    ok(aiOf({ DB: env.DB } as any) === undefined, "no binding, no AI"); }

  // 8b. the prepaid credit: a refusal is noted, a small call that still passes isn't "back", a top-up is counted once, and the warning comes days before
  { const { env, db } = fakeEnv(), at = (d: string) => new Date(`2027-01-${d}T17:00:00Z`), T = "openai/gpt-6.1-terra", keys = async (d: string) => (await creditCheck(env, at(d))).alerts.map((a) => a.key).join();
    const real2052 = "AiGatewayError: 2052: Insufficient unified billing balance for this request. Your available balance is $0.01. Add credits on the AI Gateway Cloudflare dashboard, or use your own provider key (BYOK).";
    ok(noCredit(new Error(real2052)) && noCredit("2021: Insufficient balance; add money to your gateway or use BYOK") && !noCredit("2018: rate limited") && !noCredit("3040: capacity") && !noCredit("7005: failed"), "only an empty credit counts as one");
    let mode = "ok"; env.AI = { run: async () => { if (mode === "out") throw new Error(real2052); if (mode === "busy") throw new Error("3040: capacity"); return { usage: { prompt_tokens: 1000, completion_tokens: 100 } }; } };
    const ai = aiOf(env)!, big = { max_completion_tokens: 8000 }, small = { max_completion_tokens: 200 }, now = async () => (await creditCheck(env)).alerts.map((a) => a.key).join();
    await ai.run(T, big); mode = "busy"; await ai.run(T, big).catch(() => 0); ok(await now() === "", "nothing refused, nothing known: quiet");
    mode = "out"; const before = (await pots(env)).auto.spent; let threw = ""; for (let i = 0; i < 2; i++) await ai.run(T, big).catch((e) => { threw = String(e); }); ok(/2052/.test(threw) && near((await pots(env)).auto.spent, before), "the caller still gets the error, and pays nothing");
    const a = (await creditCheck(env)).alerts; ok(a.length === 1 && a[0].key === "ai_credit_out" && /2 calls/.test(a[0].msg), "an empty credit is an alarm", a);
    await ai.run("@cf/openai/gpt-oss-120b", big).catch(() => 0); ok(/2 calls/.test((await creditCheck(env)).alerts[0].msg), "Cloudflare's own models don't count");
    mode = "ok"; await ai.run(T, small); ok(await now() === "ai_credit_out", "a small call on the last cents doesn't end it");
    await ai.run(T, big); ok(await now() === "ai_credit_unknown", "a big one does, and then asks how much was bought", await now());
    const put = (k: string, v: unknown) => db.prepare("INSERT OR REPLACE INTO kb_report VALUES (?, ?)").run(k, JSON.stringify(v)), sec = (d: string) => +at(d) / 1000;
    db.exec("DELETE FROM spend_days; DELETE FROM kb_report"); put("credit:out", { first: sec("02"), at: sec("02"), n: 9, worst: 0.04, left: 0.01, back: null }); put("credit:left", { at: sec("02"), usd: 0.01, used: 0 });
    ok(await keys("02") === "ai_credit_out", "still out"); put("credit:bought", { at: sec("03"), usd: 10 }); ok(await keys("03") === "", "told of a top-up: quiet, before any call has tried it");
    for (const d of ["03", "04", "05", "06", "07", "08"]) await book(env, T, 1, at(d));
    const s1 = (await creditCheck(env, at("05"))).state as any; const s2 = (await creditCheck(env, at("08"))).state as any; ok(near(s1.left, s2.left) && near(s2.left, 10.01 - 6 * 1.3), "bought credit is counted once, and what goes is taken off", s2);
    ok(near(s2.a_day, 1.3) && await keys("08") === "ai_credit_low", "under four days left: a warning", s2); ok(/about 2 days/.test((await creditCheck(env, at("08"))).alerts[0].msg), "with how long it lasts", (await creditCheck(env, at("08"))).alerts[0].msg);
    put("credit:bought", { at: sec("09"), usd: 20 }); ok(await keys("09") === "", "topped up again: quiet"); }

  // 9. batches
  { const { env } = fakeEnv(); reply(() => Response.json({ id: "b1" })); const req = { params: { model: HAIKU, max_tokens: 16000, messages: [] } };
    await paidFetch(env, "http://mock/v1/messages/batches", { method: "POST", body: JSON.stringify({ requests: [req, req, req] }) }); const w = (await pots(env)).auto.spent; ok(near(w, 1.5 * worstUsd(HAIKU, req.params)), "a batch books all its requests at half price", w);
    await settleBatch(env, "b1", 0.002); await settleBatch(env, "b1", 0.002); ok(near((await pots(env)).auto.spent, 0.002), "a batch is settled once"); 
    await paidFetch(env, "http://mock/v1/messages/batches/b1", {}); ok(near((await pots(env)).auto.spent, 0.002), "reading results is free"); }

  // 10. a model nobody listed is booked high, not free
  ok(worstUsd("brand-new-model", { max_tokens: 1000 }) >= 0.03 && usdOf("brand-new-model", { input_tokens: 1e6, output_tokens: 0 })! >= 5, "an unknown model counts at the top price");
  { const { env } = fakeEnv(); const c = await pots({ ...env, TEST_COPY: "1" }); ok(Object.values(c).reduce((a, p) => a + p.month, 0) <= 6, "a test copy has its own small pots"); }

  // a web search is charged on top of the tokens (Dec 27 2026)
  { const b = { max_tokens: 1000, tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 2 }] }; ok(near(usdOf(HAIKU, { input_tokens: 1000, output_tokens: 100, server_tool_use: { web_search_requests: 2 } })!, 0.02 + (1000 * 0.1 + 100 * 0.5) / 1e6), "web searches count at a cent each"); ok(worstUsd(HAIKU, b) > 0.028, "and are booked before the call", worstUsd(HAIKU, b)); }

  // 11. prices that are easy to get wrong, and the warnings
  ok(near(usdOf(HAIKU, { input_tokens: 90_000, cache_read_input_tokens: 20_000, output_tokens: 1000 })!, (92_000 * 0.5 + 1000 * 2.5) / 1e6), "Haiku costs five times as much over 100,000 tokens, cached ones included");
  { const b = { max_tokens: 1000, mcp_servers: [1] }; ok(near(worstUsd(HAIKU, b), ((JSON.stringify(b).length / 3 + 100_000) * 1.25 * 0.5 + 1000 * 2.5) / 1e6), "a call that may grow past 100,000 tokens is booked at the higher price"); }
  { const { env } = fakeEnv(); ok(potWarnings(await pots(env)).length === 0, "nothing spent, no warning, and a closed pot is not a problem"); await book(payer(env, "home"), "m", 0.92 * LIMITS(etDay().slice(0, 7)).home.day); ok(potWarnings(await pots(env)).map((w) => w.pot).join() === "home", "a pot at nine tenths warns"); }

  globalThis.fetch = real;
  console.log(fails ? `${fails} of ${n} FAILED` : `spend: ${n}/${n} ok`); process.exit(fails ? 1 : 0);
}
main();
