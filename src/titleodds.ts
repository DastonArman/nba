/**
 * Each team's chance to win the title, from the betting line (Daston, Dec 29 2026: "best estimated from betting lines and showed as implied title odds"). $0: DraftKings' prices as ESPN gives them out.
 * A price of +900 pays 9 for 1, so it says 1 in 10. All 30 together say about 120%: the extra is the book's cut. `fair` takes it out.
 * The cut sits mostly on longshots, so dividing everything by 1.2 leaves them too high and the favorite too low. Instead every chance is raised to one power, picked so the 30 add up to 100% (the "power method").
 * On Dec 29 2026 that put the Spurs at 27.2%, dividing at 24.8%, and Kalshi's market, which has almost no cut, stood at 26 to 27%.
 * One row a day in `title_odds`, renewed twice an hour: the last one of the day stays.
 */
import type { Env } from "./ingest";
import { espnJson, seasonOf } from "./live";
import { once } from "./once";

export interface TitleChance { team: string; /** the price as printed, "+235" */ price: string; /** 0 to 1; all of them add up to 1 */ chance: number }
export interface TitleOdds { day: string; at: string; source: string; /** what the raw prices add up to, 1.2 = a cut of 20 points */ total: number; teams: TitleChance[] }
const DDL = "CREATE TABLE IF NOT EXISTS title_odds (day TEXT PRIMARY KEY, season TEXT NOT NULL, at TEXT NOT NULL, source TEXT NOT NULL, total REAL NOT NULL, teams TEXT NOT NULL)";
const table = (env: Env) => once(env.DB, "title_odds", () => env.DB.prepare(DDL).run());

/** "+900" = 0.1, "-150" = 0.6, anything else null. */
export function implied(price: unknown): number | null {
  const s = String(price ?? "").trim(); if (/^even$/i.test(s)) return 0.5;
  const n = /^[+-]?\d+$/.test(s) ? Number(s) : NaN; return !(Math.abs(n) >= 100) ? null : n > 0 ? 100 / (100 + n) : -n / (100 - n);
}
/** Chances without the book's cut: each to the power k, with k such that they add up to 1. */
export function fair(raw: number[]): number[] {
  if (raw.length < 2 || raw.some((x) => !(x > 0 && x < 1))) throw new Error("title odds: prices that can't be chances");
  const sum = (k: number) => raw.reduce((s, x) => s + x ** k, 0); let lo = 0, hi = 50;
  for (let i = 0; i < 100; i++) { const k = (lo + hi) / 2; if (sum(k) > 1) lo = k; else hi = k; }
  const out = raw.map((x) => x ** hi), total = out.reduce((a, b) => a + b, 0); return out.map((x) => x / total);
}
/** ESPN's futures list, by ESPN team id. */
export function parseFutures(j: any): { book: string; prices: Map<string, string> } {
  const f = (j?.items ?? []).find((x: any) => x?.type === "winLeague")?.futures?.[0], prices = new Map<string, string>();
  for (const b of f?.books ?? []) { const id = /\/teams\/(\d+)/.exec(String(b?.team?.$ref ?? ""))?.[1]; if (id && implied(b.value) !== null) prices.set(id, String(b.value).trim()); }
  return { book: String(f?.provider?.name ?? "unknown book"), prices };
}

export async function titleTick(env: Env, now = new Date(), fetcher: typeof fetch = fetch): Promise<TitleOdds | null> {
  if (now.getUTCMinutes() % 30 !== 3 || !env.STATS_DB) return null;
  const season = seasonOf(now), { book, prices } = parseFutures(await espnJson(`https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/seasons/${Number(season.slice(0, 4)) + 1}/futures?limit=100`, fetcher, now.getTime()));
  const abbr = new Map((await env.STATS_DB.prepare("SELECT espn_id id, abbr FROM teams").all<{ id: string; abbr: string }>()).results.map((t) => [String(t.id), t.abbr]));
  const day = now.toLocaleDateString("en-CA", { timeZone: "America/New_York" }), rows = [...prices].flatMap(([id, price]) => (abbr.has(id) ? [{ team: abbr.get(id)!, price }] : [])), m = Number(day.slice(5, 7));
  if (rows.length < (m >= 4 && m <= 6 ? 2 : 30)) throw new Error(`title odds: prices for ${rows.length} of 30 teams`); // from April on, teams that are out lose their price
  const raw = rows.map((r) => implied(r.price)!), total = raw.reduce((a, b) => a + b, 0); if (total < 1 || total > 1.6) throw new Error(`title odds: prices add up to ${Math.round(100 * total)}%`);
  const chance = fair(raw), d: TitleOdds = { day, at: now.toISOString(), source: `${book}, from ESPN`, total: Math.round(1000 * total) / 1000, teams: rows.map((r, i) => ({ ...r, chance: chance[i] })).sort((a, b) => b.chance - a.chance) };
  await table(env);
  await env.DB.prepare("INSERT OR REPLACE INTO title_odds (day, season, at, source, total, teams) VALUES (?,?,?,?,?,?)").bind(day, season, d.at, d.source, d.total, JSON.stringify(d.teams)).run();
  return d;
}
/** The newest day's odds, or null when there are none from the last three days: older ones no longer say what the market thinks. */
export async function readTitleOdds(env: Env, now = new Date()): Promise<TitleOdds | null> {
  await table(env);
  const r = await env.DB.prepare("SELECT day, at, source, total, teams FROM title_odds ORDER BY day DESC LIMIT 1").first<{ day: string; at: string; source: string; total: number; teams: string }>();
  return r && now.getTime() - Date.parse(r.at) < 3 * 86400_000 ? { ...r, teams: JSON.parse(r.teams) } : null;
}
