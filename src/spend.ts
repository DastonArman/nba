/**
 * The one spending stop. Every paid call on the site, to any company, goes through paidFetch or aiOf here. Before a call goes out, the most it can cost
 * is booked in one database statement that also checks the limits, so parallel calls can't slip past together. The real cost replaces it afterwards.
 * If the booking can't be made (limit reached, or the database is down), the call isn't made. scripts/spend-test.ts fails when a file calls a paid company any other way.
 *
 * Money sits in three pots that can't use each other's: "home" (Daston's and Deanna's questions), "visitor" (everyone else's) and "auto" (everything nobody is waiting on).
 * The features' own smaller caps (pipeline, stories, brief, tests) still apply first.
 */
import { noCredit, noteRefused, notePaid, onCredit } from "./credit";
import type { Env } from "./ingest";

export type Pot = "home" | "visitor" | "auto";
/** Dollars. Days and months are New York time. A setting can only lower a limit: `limit_<pot>_day` or `limit_<pot>_month` in jobs_settings. */
export interface Limit { day: number; month: number }
/** auto: $90 in December 2026 (raised from $70 on Dec 29, his words: "I'm ok relaxing that"), $45 from January (raised from $30 on Dec 31, his card "Raise to $45"). */
export const LIMITS = (month: string): Record<Pot, Limit> => ({ home: { day: 10, month: 30 }, visitor: { day: 5, month: 15 }, auto: { day: 12, month: month <= "2026-12" ? 90 : 45 } });
/** A test copy of the site has its own database, so it gets its own small pots. */
const COPY_LIMITS: Record<Pot, Limit> = { home: { day: 1, month: 2 }, visitor: { day: 1, month: 2 }, auto: { day: 1, month: 2 } };

/** Dollars per million tokens, read Dec 27 2026 from the companies' pages or the table each feature already used. A model that isn't listed is booked at UNKNOWN. */
const PRICES: [RegExp, number, number][] = [
  [/^claude-haiku-5-5/, 0.1, 0.5], [/^claude-sonnet-5/, 2, 10],
  [/^gemini-3\.5-flash-lite/, 0.3, 2.5], [/^gemini-helium/, 1.5, 7.5], [/^gemini-.*flash/, 0.75, 5], [/^gemini-.*pro/, 2.5, 15],
  [/^openai\/gpt-6\.1-terra/, 1.05, 5.25], [/gpt-oss-120b/, 0.35, 0.75], [/llama-3\.3-70b/, 0.3, 2.3], [/llama-4-scout/, 0.27, 0.85],
  [/deepseek-v4\.1-flash/, 0.3, 1.2], [/gemma-4-26b/, 0.1, 0.3], [/bge-small/, 0.02, 0], [/bge-reranker/, 0.003, 0],
];
const UNKNOWN = [5, 30] as const;
/** Haiku costs five times as much when the prompt is over 100,000 tokens. */
const priceOf = (model: string, inTok: number) => { const p = PRICES.find(([re]) => re.test(model)), x = /^claude-haiku-5-5/.test(model) && inTok > 100_000 ? 5 : 1; return p ? ([p[1] * x, p[2] * x] as const) : UNKNOWN; };
/** Anthropic: $10 per 1,000 searches, on top of the tokens (read Dec 27 2026). */
const WEB_SEARCH_USD = 0.01;
const WHISPER_USD = 0.01; // one 1 MB piece of audio, rounded up
const OUT_DEFAULT = 16_000; // a call that names no limit on its answer

/** Real dollars from any company's usage block, or null when there is none. */
export function usdOf(model: string, u: any): number | null {
  if (!u || typeof u !== "object") return null;
  const inp = u.input_tokens ?? u.prompt_tokens ?? u.promptTokenCount, out = u.output_tokens ?? u.completion_tokens ?? ((u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0));
  if (inp == null) return null;
  const cw = u.cache_creation_input_tokens ?? 0, cr = u.cache_read_input_tokens ?? 0, [pi, po] = priceOf(model, inp + cw + cr);
  return ((inp + cw * 1.25 + cr * 0.1) * pi + out * po) / 1e6 + (u.server_tool_use?.web_search_requests ?? 0) * WEB_SEARCH_USD;
}
/** The most one request can cost. Three characters a token is more tokens than English uses. */
export function worstUsd(model: string, body: any): number {
  if (/whisper/.test(model)) return WHISPER_USD;
  const g = body?.generationConfig;
  const out = body?.max_tokens ?? body?.max_completion_tokens ?? body?.max_output_tokens ?? g?.maxOutputTokens ?? OUT_DEFAULT;
  const searches = (body?.tools ?? []).filter((t: any) => /^web_search/.test(t?.type ?? "")).reduce((a: number, t: any) => a + (t.max_uses ?? 20), 0);
  const inp = JSON.stringify(body ?? "").length / 3 + (body?.mcp_servers ? 100_000 : 0) + searches * 40_000; // tool results the company fetches itself never pass through here
  const [pi, po] = priceOf(model, inp);
  return ((inp * 1.25 * pi + out * po) / 1e6) * (body?.service_tier === "fast" ? 2 : 1) + searches * WEB_SEARCH_USD;
}

/** Thrown in place of a call that would pass a limit. */
export class SpendStop extends Error { constructor(public pot: Pot) { super(`spending stop: the ${pot} budget is used up`); this.name = "SpendStop"; } }
export const isSpendStop = (e: unknown) => /spending stop:/.test(String((e as Error)?.message ?? e));

const DDL = "CREATE TABLE IF NOT EXISTS spend_days (day TEXT NOT NULL, pot TEXT NOT NULL, model TEXT NOT NULL, usd REAL NOT NULL DEFAULT 0, calls INTEGER NOT NULL DEFAULT 0, refused INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, pot, model))";
const ready = new WeakMap<object, Promise<unknown>>();
export const ensureSpend = (env: Env) => { let p = ready.get(env.DB); if (!p) { p = env.DB.prepare(DDL).run().catch((e) => { ready.delete(env.DB); throw e; }); ready.set(env.DB, p); } return p; };
export const etDay = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(now);

/** env as seen by work done for one pot: everything called with it is booked there. */
export const payer = (env: Env, pot: Pot): Env => Object.assign({}, env, { POT: pot });
const potOf = (env: Env): Pot => (env as { POT?: Pot }).POT ?? "auto";

export async function limitsOf(env: Env, pot: Pot, day = etDay()): Promise<Limit> {
  const base = env.TEST_COPY === "1" ? COPY_LIMITS[pot] : LIMITS(day.slice(0, 7))[pot];
  const set = new Map((await env.DB.prepare("SELECT key, value FROM jobs_settings WHERE key IN (?, ?)").bind(`limit_${pot}_day`, `limit_${pot}_month`).all<{ key: string; value: string }>()).results.map((r) => [r.key, Number(r.value)]));
  const low = (cap: number, v?: number) => (v !== undefined && v >= 0 ? Math.min(cap, v) : cap);
  return { day: low(base.day, set.get(`limit_${pot}_day`)), month: low(base.month, set.get(`limit_${pot}_month`)) };
}

export interface Booking { day: string; pot: Pot; model: string; usd: number }
/** Books `usd` if the pot still has room for it today and this month. Throws SpendStop, and counts the refusal, when it doesn't. */
export async function book(env: Env, model: string, usd: number, now = new Date()): Promise<Booking> {
  await ensureSpend(env);
  const pot = potOf(env), day = etDay(now), lim = await limitsOf(env, pot, day);
  const r = await env.DB.prepare(`INSERT INTO spend_days (day, pot, model, usd, calls) SELECT ?1, ?2, ?3, ?4, 1
    WHERE (SELECT COALESCE(SUM(usd), 0) FROM spend_days WHERE day = ?1 AND pot = ?2) + ?4 <= ?5
      AND (SELECT COALESCE(SUM(usd), 0) FROM spend_days WHERE day >= ?6 AND pot = ?2) + ?4 <= ?7
    ON CONFLICT (day, pot, model) DO UPDATE SET usd = usd + excluded.usd, calls = calls + 1`).bind(day, pot, model, usd, lim.day, day.slice(0, 8) + "01", lim.month).run();
  if (r.meta.changes) return { day, pot, model, usd };
  console.warn(`spending stop: ${pot} refused ${model}`);
  await env.DB.prepare("INSERT INTO spend_days (day, pot, model, refused) VALUES (?, ?, ?, 1) ON CONFLICT (day, pot, model) DO UPDATE SET refused = refused + 1").bind(day, pot, model).run().catch(() => undefined); // the refusal stands even when it can't be counted
  throw new SpendStop(pot);
}
/** Puts the real cost in place of the booked one. If this write is lost, the higher booked amount stays: safe, only pessimistic. */
export async function settle(env: Env, b: Booking, usd: number | null): Promise<void> {
  if (usd === null || !Number.isFinite(usd)) return;
  await env.DB.prepare("UPDATE spend_days SET usd = MAX(0, usd + ?) WHERE day = ? AND pot = ? AND model = ?").bind(usd - b.usd, b.day, b.pot, b.model).run().catch((e) => { console.warn("spend settle failed, the booked amount stays:", e); });
}

export interface PotState extends Limit { pot: Pot; today: number; spent: number; refused: number; left: number }
/** What each pot has spent and may still spend, for the admin page, the chat and the watchdog. */
export async function pots(env: Env, now = new Date()): Promise<Record<Pot, PotState>> {
  await ensureSpend(env);
  const day = etDay(now), rows = (await env.DB.prepare("SELECT pot, SUM(usd) spent, SUM(CASE WHEN day = ?1 THEN usd ELSE 0 END) today, SUM(CASE WHEN day = ?1 THEN refused ELSE 0 END) refused FROM spend_days WHERE day >= ?2 GROUP BY pot").bind(day, day.slice(0, 8) + "01").all<{ pot: Pot; spent: number; today: number; refused: number }>()).results;
  const one = async (pot: Pot): Promise<PotState> => { const r = rows.find((x) => x.pot === pot), l = await limitsOf(env, pot, day), spent = r?.spent ?? 0, today = r?.today ?? 0; return { pot, ...l, today, spent, refused: r?.refused ?? 0, left: Math.max(0, Math.min(l.day - today, l.month - spent)) }; };
  const [home, visitor, auto] = await Promise.all([one("home"), one("visitor"), one("auto")]);
  return { home, visitor, auto };
}

const POT_NAME: Record<Pot, string> = { home: "Daston and Deanna", visitor: "Visitors", auto: "Automatic work" };
export const potRows = (p: Record<Pot, PotState>) => [p.home, p.visitor, p.auto].map((x) => ({ ...x, name: POT_NAME[x.pot] }));
/** Pots that turned work away today or have used nine tenths of a limit, in words for the watchdog. A closed pot (limit 0) is not a problem. */
export function potWarnings(p: Record<Pot, PotState>): { pot: Pot; msg: string }[] {
  return potRows(p).filter((x) => x.day > 0 && x.month > 0 && (x.refused > 0 || x.today >= 0.9 * x.day || x.spent >= 0.9 * x.month))
    .map((x) => ({ pot: x.pot, msg: `${x.name}: $${x.today.toFixed(2)} of $${x.day} today, $${x.spent.toFixed(2)} of $${x.month} this month${x.refused ? `, ${x.refused} calls turned away today` : ""}` }));
}

/** Passes a streamed answer on untouched while reading its token counts, and settles before the stream ends. A stream that is dropped keeps the booked amount. */
function metered(env: Env, b: Booking, s: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  const dec = new TextDecoder(), u: Record<string, number> = {}; let buf = "", ended = false;
  const line = (l: string) => {
    if (!l.startsWith("data:")) return;
    if (l.includes("[DONE]")) { ended = true; return; }
    try { const j = JSON.parse(l.slice(5)); for (const [k, v] of Object.entries(j.message?.usage ?? j.usage ?? {})) if (typeof v === "number") u[k] = v; if (j.type === "message_stop") ended = true; } catch { /* not a counted line */ }
  };
  return s.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, c) { c.enqueue(chunk); buf += dec.decode(chunk, { stream: true }); const ls = buf.split("\n"); buf = ls.pop()!; ls.forEach(line); },
    async flush() { line(buf); if (ended) await settle(env, b, usdOf(b.model, u)); },
  }));
}

export const anthropicUrl = (env: Env, path = "/v1/messages") => (env.ANTHROPIC_BASE ?? "https://api.anthropic.com") + path;
export const geminiUrl = (env: Env, model: string) => `${env.GEMINI_BASE ?? "https://generativelanguage.googleapis.com"}/v1beta/models/${model}:generateContent`;

/** fetch for Anthropic and Google. A batch is booked when it is sent and corrected with settleBatch when its results are read; reading results is free. */
export async function paidFetch(env: Env, url: string, init: RequestInit): Promise<Response> {
  if ((init.method ?? "GET") !== "POST") return fetch(url, init);
  const body = JSON.parse(String(init.body)), batch = Array.isArray(body.requests) && /\/batches$/.test(url);
  const model = batch ? `${body.requests[0]?.params?.model} batch` : String(body.model ?? url.match(/models\/([^:]+):/)?.[1] ?? "unknown");
  const worst = batch ? body.requests.reduce((a: number, r: any) => a + worstUsd(r.params?.model ?? "", r.params), 0) / 2 : worstUsd(model, body);
  const b = await book(env, model, worst), res = await fetch(url, init); // no answer at all keeps the booked amount: it may still be billed
  if (!res.ok) { await settle(env, b, 0); return res; }
  if (batch) {
    const id = (await res.clone().json().catch(() => null) as { id?: string } | null)?.id;
    if (id) await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(`spend:batch:${id}`, JSON.stringify(b)).run().catch((e) => console.warn("spend batch note failed, the booked amount stays:", e));
    return res;
  }
  if (body.stream && res.body) return new Response(metered(env, b, res.body), { status: res.status, headers: res.headers });
  const text = await res.text();
  let j: any = null; try { j = JSON.parse(text); } catch { /* the booked amount stays */ }
  await settle(env, b, usdOf(model, j?.usage ?? j?.usageMetadata));
  return new Response(text, { status: res.status, headers: { "content-type": "application/json" } });
}
/** The real cost of a finished batch, once. */
export async function settleBatch(env: Env, id: string, usd: number): Promise<void> {
  const key = `spend:batch:${id}`, r = await env.DB.prepare("DELETE FROM kb_report WHERE key = ? RETURNING value").bind(key).first<{ value: string }>();
  if (r) await settle(env, JSON.parse(r.value) as Booking, usd);
}

export interface PaidAi { run(model: string, input: unknown, opts?: unknown): Promise<any> }
/** Cloudflare's AI binding behind the stop, or undefined where there is none. */
export function aiOf(env: Env): PaidAi | undefined {
  const ai = (env as { AI?: PaidAi }).AI; if (!ai) return undefined;
  return {
    async run(model, input: any, opts) {
      const b = await book(env, model, worstUsd(model, input));
      let r: any;
      try { r = await (opts === undefined ? ai.run(model, input) : ai.run(model, input, opts)); }
      catch (e) {
        if (onCredit(model) && noCredit(e)) await noteRefused(env, b.usd, e).catch((x) => { console.warn("empty credit not noted:", x); }); // the caller falls back or tries again as before
        if (!/time|abort/i.test(String(e))) await settle(env, b, 0); throw e;
      } // an error isn't billed, but a timeout may be, so that keeps the booked amount
      if (onCredit(model)) await notePaid(env, b.usd).catch((x) => { console.warn("credit back not noted:", x); });
      if (r instanceof ReadableStream) return metered(env, b, r);
      await settle(env, b, usdOf(model, r?.usage));
      return r;
    },
  };
}
