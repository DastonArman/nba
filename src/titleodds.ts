/**
 * Each team's chance to win the title, from the betting lines (Daston, Dec 29 2026: "best estimated from betting lines and showed as implied title odds"). $0: The Odds API's free plan (500 reads a month, we use about 155; its terms allow showing and keeping the numbers).
 * Needs the secret ODDS_API_KEY; without it nothing is read and the list isn't offered. Not ESPN: its odds server answers our site 403. Not Kalshi: its terms forbid storing or showing its prices.
 * A price of +900 pays 9 for 1, so it says 1 in 10. All 30 together say about 120%: the extra is the book's cut. `fair` takes it out, one book at a time, and the books are averaged.
 * The cut sits mostly on longshots, so dividing everything by 1.2 leaves them too high and the favorite too low. Instead every chance is raised to one power, picked so the 30 add up to 100% (the "power method").
 * On DraftKings' prices of Dec 29 2026 that put the Spurs at 27.2%, dividing at 24.8%, and a market with almost no cut stood at 26 to 27%.
 * One row a day in `title_odds`: read every six hours, and every hour while today has none. The last one of the day stays.
 */
import type { Env } from "./ingest";
import { seasonOf } from "./live";
import { once } from "./once";

export interface TitleChance { team: string; /** the first book's price as printed, "+235" */ price: string; /** 0 to 1; all of them add up to 1 */ chance: number }
export interface TitleOdds { day: string; at: string; source: string; /** what a book's raw prices add up to on average, 1.2 = a cut of 20 points */ total: number; teams: TitleChance[] }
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
const lastWord = (name: string) => String(name).trim().split(/\s+/).pop()!.toLowerCase(); // "LA Clippers" and "Los Angeles Clippers" are one team; all 30 last words differ
const MARGIN = [1, 1.6] as const;
/** Every book's prices by team. A book with fewer than `need` teams, or prices that add up to nonsense, is left out. */
export function parseBooks(j: any, abbr: Map<string, string>, need: number): { book: string; prices: Map<string, string> }[] {
  return (Array.isArray(j) ? j : []).flatMap((e: any) => e?.bookmakers ?? []).flatMap((b: any) => {
    const prices = new Map<string, string>(); for (const o of b?.markets?.find((m: any) => m?.key === "outrights")?.outcomes ?? []) { const t = abbr.get(lastWord(o?.name ?? "")), p = Number(o?.price) > 0 ? `+${o.price}` : String(o?.price); if (t && implied(p) !== null) prices.set(t, p); }
    const total = [...prices.values()].reduce((s, p) => s + implied(p)!, 0); return prices.size >= need && total >= MARGIN[0] && total <= MARGIN[1] ? [{ book: String(b.title), prices }] : [];
  });
}

export async function titleTick(env: Env, now = new Date(), fetcher: typeof fetch = fetch): Promise<TitleOdds | null> {
  if (now.getUTCMinutes() !== 3 || !env.STATS_DB || !env.ODDS_API_KEY) return null;
  await table(env);
  const day = now.toLocaleDateString("en-CA", { timeZone: "America/New_York" }), m = Number(day.slice(5, 7)), need = m >= 4 && m <= 6 ? 2 : 30; // from April on, teams that are out lose their price
  if (now.getUTCHours() % 6 && (await env.DB.prepare("SELECT 1 x FROM title_odds WHERE day = ?").bind(day).first())) return null;
  // the key goes in the address, as they ask, so an error here never repeats the address
  const r = await fetcher(`https://api.the-odds-api.com/v4/sports/basketball_nba_championship_winner/odds?regions=us&markets=outrights&oddsFormat=american&apiKey=${env.ODDS_API_KEY}`).catch(() => { throw new Error("title odds: no answer"); });
  if (!r.ok) throw new Error(`title odds: answered ${r.status}`);
  const abbr = new Map((await env.STATS_DB.prepare("SELECT name, abbr FROM teams").all<{ name: string; abbr: string }>()).results.map((t) => [lastWord(t.name), t.abbr])), books = parseBooks(await r.json(), abbr, need);
  if (!books.length) throw new Error("title odds: no book has every team");
  const sum = new Map<string, number>(); let total = 0;
  for (const { prices } of books) { const raw = [...prices.values()].map((p) => implied(p)!), f = fair(raw); total += raw.reduce((a, b) => a + b, 0) / books.length; [...prices.keys()].forEach((t, i) => sum.set(t, (sum.get(t) ?? 0) + f[i] / books.length)); }
  const d: TitleOdds = { day, at: now.toISOString(), source: books.length > 1 ? `${books.length} sportsbooks` : books[0].book, total: Math.round(1000 * total) / 1000, teams: [...sum].map(([team, chance]) => ({ team, price: books.find((b) => b.prices.has(team))!.prices.get(team)!, chance })).sort((a, b) => b.chance - a.chance) };
  await env.DB.prepare("INSERT OR REPLACE INTO title_odds (day, season, at, source, total, teams) VALUES (?,?,?,?,?,?)").bind(day, seasonOf(now), d.at, d.source, d.total, JSON.stringify(d.teams)).run();
  return d;
}
/** The newest day's odds, or null when there are none from the last three days: older ones no longer say what the market thinks. */
export async function readTitleOdds(env: Env, now = new Date()): Promise<TitleOdds | null> {
  await table(env);
  const r = await env.DB.prepare("SELECT day, at, source, total, teams FROM title_odds ORDER BY day DESC LIMIT 1").first<{ day: string; at: string; source: string; total: number; teams: string }>();
  return r && now.getTime() - Date.parse(r.at) < 3 * 86400_000 ? { ...r, teams: JSON.parse(r.teams) } : null;
}
