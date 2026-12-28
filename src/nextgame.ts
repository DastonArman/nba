/**
 * Each team's next game, for its page and its players' pages. The database holds only finished games, so once an hour the cron reads ESPN's list for the coming week and saves it: opening a page asks ESPN nothing. $0.
 */
import type { Env } from "./ingest";
import { ESPN, espnJson, nightOf, parseScoreboard, tipET } from "./live";
import { nick } from "./rows";

export interface Coming { id: string; start: string; home: string; away: string; homeNick: string; awayNick: string }
const KEY = "games:next", DAYS = 8, HOUR = 3600_000, OLD = 26 * HOUR;

export async function nextTick(env: Env, now = new Date(), fetcher: typeof fetch = fetch): Promise<boolean> {
  if (now.getUTCMinutes() !== 21) return false;
  const games: Coming[] = [];
  for (let i = 0; i < DAYS; i++) for (const g of parseScoreboard(await espnJson(`${ESPN}/scoreboard?dates=${nightOf(new Date(+now + i * 24 * HOUR))}`, fetcher, +now)))
    if (g.state !== "post" && g.home.abbr !== "TBD" && g.away.abbr !== "TBD") games.push({ id: g.id, start: g.start, home: g.home.abbr, away: g.away.abbr, homeNick: nick(g.home), awayNick: nick(g.away) });
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify({ at: now.toISOString(), games })).run();
  return true;
}
export async function comingGames(env: Env, now = new Date()): Promise<Coming[]> {
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(), d = r ? (JSON.parse(r.value) as { at: string; games: Coming[] }) : null;
  return d && +now - Date.parse(d.at) < OLD ? d.games : [];
}
/** In words, and the game's page when it is tonight's. Null when we don't know of one. `played`: ids already finished, so a game that has just ended isn't still "next". */
export function nextFor(games: Coming[], team: string, now: Date, played: Set<string> = new Set()): { text: string; href: string | null } | null {
  const g = games.filter((x) => (x.home === team || x.away === team) && !played.has(x.id) && Date.parse(x.start) > +now - 4 * HOUR).sort((a, b) => a.start.localeCompare(b.start))[0]; if (!g) return null;
  const tip = new Date(g.start), who = g.home === team ? `vs ${g.awayNick}` : `at ${g.homeNick}`, night = nightOf(tip), tonight = night === nightOf(now);
  if (+tip <= +now) return { text: `Playing now ${who}`, href: `/game/${g.id}` };
  const day = tonight ? (+tip.toLocaleString("en-US", { hour: "numeric", hourCycle: "h23", timeZone: "America/New_York" }) < 17 ? "Today" : "Tonight") : night === nightOf(new Date(+now + 24 * HOUR)) ? "Tomorrow" : tip.toLocaleDateString("en-US", { weekday: "short", timeZone: "America/New_York" });
  return { text: `${day} ${who}${tonight ? `, ${tipET(g.start).replace(":00", "")}` : ""}`, href: tonight ? `/game/${g.id}` : null };
}
