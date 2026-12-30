/**
 * The prepaid Cloudflare credit that GPT-6.1 Terra runs on: is it gone, and how long will it last? (Dec 30 2026: it ran out at 6:50 AM and no alarm rang,
 * because every feature falls back or tries again by itself.) Watched from src/kbwatch.ts, noted by aiOf in src/spend.ts, the one place every such call passes.
 *
 * The site has no key that may read the balance, and Cloudflare's own balance runs hours behind (it said $1.09 while calls were refused at $0.01). So the credit is
 * worked out: what was there, less what spend_days says went since. A refusal names the real balance and puts the count right. A top-up is told by hand:
 *   kb_report `credit:bought` = {"at": <seconds>, "usd": <credit bought, without the 5% fee>}
 * Nothing here buys credit, and nothing may: that is Daston's to do (auto-reload stays off, his rule).
 */
import type { Env } from "./ingest";

/** Cloudflare's two answers when the credit is short: 2052 names the balance, 2021 doesn't. */
export const noCredit = (e: unknown) => /\b2052\b.*balance|\b2021\b.*balance|insufficient (?:unified billing )?balance/i.test(String((e as Error)?.message ?? e));
/** Models paid from the credit. Cloudflare's own (@cf/) and the companies we pay directly are not. */
export const onCredit = (model: string) => /^openai\//.test(model);
/** What the credit really loses for each dollar in spend_days: test copies spend from it too and keep their own books. Dec 27 to 29 2026: $4.03 gone, $3.20 booked here. */
const REAL = 1.3;
const WARN_DAYS = 4, PACE_DAYS = 7;

/** worst: the smallest call that was refused. Smaller ones still pass on the last cents, so only one at least this big proves the credit is back. */
interface Out { first: number; at: number; n: number; worst: number; left: number | null; back: number | null }
interface Left { at: number; usd: number; used: number }
const read = async <T>(env: Env, key: string): Promise<T | null> => {
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(key).first<{ value: string }>();
  return r ? (JSON.parse(r.value) as T) : null;
};
const save = (env: Env, key: string, v: unknown) => env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(key, JSON.stringify(v)).run();
const secs = (d: Date) => Math.floor(+d / 1000);
const usedSoFar = async (env: Env) => (await env.DB.prepare("SELECT COALESCE(SUM(usd), 0) usd FROM spend_days WHERE model LIKE 'openai/%'").first<{ usd: number }>())?.usd ?? 0;

/** A call was refused because the credit is short. */
export async function noteRefused(env: Env, worst: number, e: unknown, now = new Date()): Promise<void> {
  const t = secs(now), o = await read<Out>(env, "credit:out"), open = o && !o.back ? o : null;
  const said = String((e as Error)?.message ?? e).match(/balance is \$(\d+(?:\.\d+)?)/), left = said ? Number(said[1]) : null;
  await save(env, "credit:out", { first: open?.first ?? t, at: t, n: (open?.n ?? 0) + 1, worst: Math.min(open?.worst ?? worst, worst), left, back: null } satisfies Out);
  await save(env, "credit:left", { at: t, usd: left ?? 0, used: await usedSoFar(env) } satisfies Left);
}
/** A call went through. One statement that changes nothing on a normal day. */
export const notePaid = (env: Env, worst: number, now = new Date()) =>
  env.DB.prepare("UPDATE kb_report SET value = json_set(value, '$.back', ?1) WHERE key = 'credit:out' AND json_extract(value, '$.back') IS NULL AND json_extract(value, '$.worst') <= ?2").bind(secs(now), worst).run();

const et = (t: number) => new Date(t * 1000).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const money = (x: number) => "$" + x.toFixed(2);
interface CreditAlert { key: string; msg: string; fix: string; critical?: boolean }
/** What the watchdog reports. Counts a top-up told in `credit:bought` once. */
export async function creditCheck(env: Env, now = new Date()): Promise<{ state: unknown; alerts: CreditAlert[] }> {
  const day = (n: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date(+now - n * 86400_000));
  const [out, bought, used, saved, week] = await Promise.all([
    read<Out>(env, "credit:out"), read<{ at: number; usd: number }>(env, "credit:bought"), usedSoFar(env), read<Left>(env, "credit:left"),
    env.DB.prepare("SELECT COALESCE(SUM(usd), 0) usd, MIN(day) first FROM spend_days WHERE model LIKE 'openai/%' AND usd > 0 AND day >= ? AND day < ?").bind(day(PACE_DAYS), day(0)).first<{ usd: number; first: string | null }>()]);
  const remains = (x: Left | null) => (x ? Math.max(0, x.usd - (used - x.used) * REAL) : null);
  let was = saved;
  if (bought && bought.usd > 0 && bought.at > (was?.at ?? 0)) { was = { at: bought.at, usd: (remains(was) ?? 0) + bought.usd, used }; await save(env, "credit:left", was); }
  const left = remains(was), days7 = week?.first ? Math.max(1, Math.round((Date.parse(day(0)) - Date.parse(week.first)) / 86400_000)) : 1, pace = ((week?.usd ?? 0) / days7) * REAL;
  const lasts = left !== null && pace > 0 ? left / pace : null, open = out && !out.back ? out : null, alerts: CreditAlert[] = [];
  // a top-up told after the last refusal is believed until a call is refused again
  if (open && !(bought && bought.at > open.at)) alerts.push({ key: "ai_credit_out", critical: true,
    msg: `The prepaid Cloudflare AI credit is used up: ${open.n} call${open.n > 1 ? "s" : ""} to GPT-6.1 Terra refused since ${et(open.first)} ET. Until there is more, answers come from a weaker model, and The Daily Lion, game stories, player quotes and News lines aren't written. Add credit in the Cloudflare dashboard, under AI Gateway.`,
    fix: "Only Daston may buy credit. Then write kb_report credit:bought {at, usd} (src/credit.ts) and redo what failed: rows whose note or error has 2052 in game_stories, quote_days, briefs, briefs_off, off_days." });
  else if (out?.back && (was?.at ?? 0) <= out.at) alerts.push({ key: "ai_credit_unknown",
    msg: "The AI credit is back, but how much was bought isn't written down, so nothing can warn before it runs out again",
    fix: "Read the newest invoice (Cloudflare API, ai-gateway/billing/invoice-history) and write kb_report credit:bought {at, usd}: the credit, without the 5% fee. Then redo what failed since credit:out `first`." });
  else if (lasts !== null && lasts < WARN_DAYS) alerts.push({ key: "ai_credit_low",
    msg: `The prepaid Cloudflare AI credit runs out in about ${lasts < 1.5 ? "a day" : `${Math.round(lasts)} days`}: about ${money(left!)} left, and ${money(pace)} a day goes lately`,
    fix: "Tell Daston in the project: only he may buy credit. Then write kb_report credit:bought {at, usd} (src/credit.ts)." });
  return { state: { out_since: open ? et(open.first) : null, left, a_day: pace, days: lasts }, alerts };
}
