/**
 * The schedule: the coming week here first, the rest of the season at the end of the file. Each team's next game, for its page and its players' pages. The database holds only finished games, so once an hour the cron reads ESPN's list for the coming week and saves it: opening a page asks ESPN nothing. The same reads fill the week ahead on home (src/week.ts). $0.
 */
import type { Env } from "./ingest";
import { ESPN, espnJson, nightOf, parseScoreboard, tipET, type GameRow } from "./live";
import { once } from "./once";
import { nick } from "./rows";

export interface Coming { id: string; start: string; home: string; away: string; homeNick: string; awayNick: string }
/** Every night of the coming week with its games as home draws them, an empty night too. A game whose teams aren't known yet is left out. */
export interface WeekGames { at: string; nights: { night: string; games: GameRow[] }[] }
const KEY = "games:next", WEEK = "games:week", DAYS = 8, HOUR = 3600_000, OLD = 26 * HOUR;

export async function nextTick(env: Env, now = new Date(), fetcher: typeof fetch = fetch): Promise<boolean> {
  if (now.getUTCMinutes() !== 21) return false;
  const games: Coming[] = [], nights: WeekGames["nights"] = [];
  for (let i = 0; i < DAYS; i++) { const night = nightOf(new Date(+now + i * 24 * HOUR)); nights.push({ night, games: parseScoreboard(await espnJson(`${ESPN}/scoreboard?dates=${night}`, fetcher, +now)).filter((g) => g.home.abbr !== "TBD" && g.away.abbr !== "TBD") }); }
  for (const g of nights.flatMap((n) => n.games))
    if (g.state !== "post") games.push({ id: g.id, start: g.start, home: g.home.abbr, away: g.away.abbr, homeNick: nick(g.home), awayNick: nick(g.away) });
  const put = env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?), (?, ?)"), at = now.toISOString();
  await put.bind(KEY, JSON.stringify({ at, games }), WEEK, JSON.stringify({ at, nights })).run();
  return true;
}
export async function comingGames(env: Env, now = new Date()): Promise<Coming[]> {
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(), d = r ? (JSON.parse(r.value) as { at: string; games: Coming[] }) : null;
  return d && +now - Date.parse(d.at) < OLD ? d.games : [];
}
/** Null when it stopped being renewed. */
export async function weekGames(env: Env, now = new Date()): Promise<WeekGames | null> {
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(WEEK).first<{ value: string }>(), d = r ? (JSON.parse(r.value) as WeekGames) : null;
  return d && +now - Date.parse(d.at) < 12 * HOUR ? d : null;
}
/** `text` is the short form; `day` (Tonight, Tomorrow, Saturday), `who` (vs Nets) and `at` (8:30, New York time) are for a page that writes its own sentence. `live` = it has started. */
export interface NextGame { text: string; href: string | null; id: string; live: boolean; start: string; day: string; who: string; at: string }
/** In words, and the game's page when it is tonight's. Null when we don't know of one. `played`: ids already finished, so a game that has just ended isn't still "next". */
export function nextFor(games: Coming[], team: string, now: Date, played: Set<string> = new Set()): NextGame | null {
  const g = games.filter((x) => (x.home === team || x.away === team) && !played.has(x.id) && Date.parse(x.start) > +now - 4 * HOUR).sort((a, b) => a.start.localeCompare(b.start))[0]; if (!g) return null;
  const tip = new Date(g.start), who = g.home === team ? `vs ${g.awayNick}` : `at ${g.homeNick}`, night = nightOf(tip), tonight = night === nightOf(now);
  const more = { id: g.id, live: +tip <= +now, start: g.start, who, at: tipET(g.start).replace(/ [AP]M ET$/, "") };
  if (more.live) return { text: `Playing now ${who}`, href: `/game/${g.id}`, day: "Now", ...more };
  const day = tonight ? (+tip.toLocaleString("en-US", { hour: "numeric", hourCycle: "h23", timeZone: "America/New_York" }) < 17 ? "Today" : "Tonight") : night === nightOf(new Date(+now + 24 * HOUR)) ? "Tomorrow" : tip.toLocaleDateString("en-US", { weekday: "short", timeZone: "America/New_York" });
  return { text: `${day} ${who}${tonight ? `, ${tipET(g.start).replace(":00", "")}` : ""}`, href: tonight ? `/game/${g.id}` : null, day: tonight || day === "Tomorrow" ? day : tip.toLocaleDateString("en-US", { weekday: "long", timeZone: "America/New_York" }), ...more };
}

/* ---------- the rest of the season (Daston, Dec 30 2026: "Why not bring in full regular season schedule? We already know it easily no?") ---------- */
/** One row a night after the week above, so the calendar on home reaches the last game of the regular season. Each night is read again once a day, because tip times and channels move. Playoff games come in by themselves once both teams are known. */
const table = (env: Env) => once(env.DB, "season_games", () => env.DB.prepare("CREATE TABLE IF NOT EXISTS season_games (night TEXT PRIMARY KEY, at TEXT NOT NULL, n INTEGER NOT NULL, games TEXT NOT NULL)").run());
/** `BATCH` nights at a time; `GAP` nights in a row without a game = the schedule has ended (the All-Star break is shorter); `NEW` = how long a night stays fresh. */
const BATCH = 24, GAP = 12, MAX = 240, NEW = 24 * HOUR;
const nba = (g: GameRow) => [g.home, g.away].every((t) => +t.id >= 1 && +t.id <= 30); // no All-Star teams, no "winner of" places
export async function seasonTick(env: Env, now = new Date(), fetcher: typeof fetch = fetch): Promise<number> {
  if (now.getUTCMinutes() % 5 !== 3) return 0;
  await table(env); const have = new Map((await env.DB.prepare("SELECT night, at, n FROM season_games").all<{ night: string; at: string; n: number }>()).results.map((r) => [r.night, r])), due: string[] = [];
  for (let i = DAYS, none = 0; i < MAX && none < GAP && due.length < BATCH; i++) { const night = nightOf(new Date(+now + i * 24 * HOUR)), r = have.get(night); if (!r || +now - Date.parse(r.at) >= NEW) due.push(night); none = r && !r.n ? none + 1 : 0; }
  for (let i = 0; i < due.length; i += 6) { // what has been read is kept even when a later read fails
    const got = await Promise.all(due.slice(i, i + 6).map(async (night) => ({ night, games: parseScoreboard(await espnJson(`${ESPN}/scoreboard?dates=${night}`, fetcher, +now)).filter(nba) })));
    await env.DB.batch(got.map((x) => env.DB.prepare("INSERT OR REPLACE INTO season_games (night, at, n, games) VALUES (?, ?, ?, ?)").bind(x.night, now.toISOString(), x.games.length, JSON.stringify(x.games))));
  }
  if (due.length) await env.DB.prepare("DELETE FROM season_games WHERE night < ?").bind(nightOf(now)).run();
  return due.length;
}
/** The nights with games after `night`, in order: what the calendar opens beyond the week. */
export async function laterNights(env: Env, night: string): Promise<string[]> { await table(env); return (await env.DB.prepare("SELECT night FROM season_games WHERE n > 0 AND night > ? ORDER BY night").bind(night).all<{ night: string }>()).results.map((r) => r.night); }
/** One of those nights, and who played the night before. Null when we don't have it. */
export async function seasonNight(env: Env, night: string): Promise<{ games: GameRow[]; eve: Set<string> } | null> {
  const before = new Date(Date.parse(`${night.slice(0, 4)}-${night.slice(4, 6)}-${night.slice(6)}T12:00:00Z`) - 24 * HOUR).toISOString().slice(0, 10).replace(/-/g, "");
  await table(env); const rows = (await env.DB.prepare("SELECT night, games FROM season_games WHERE night IN (?, ?)").bind(night, before).all<{ night: string; games: string }>()).results, of = (n: string) => { const r = rows.find((x) => x.night === n); return r ? (JSON.parse(r.games) as GameRow[]) : null; }, games = of(night);
  return games && { games, eve: new Set((of(before) ?? []).flatMap((g) => [g.home.id, g.away.id])) };
}
/** Which night a game weeks away is on, for a tap on its ball. `id` holds digits only. */
export async function nightWith(env: Env, id: string, after: string): Promise<string | null> { await table(env); return (await env.DB.prepare("SELECT night FROM season_games WHERE night > ? AND instr(games, ?) > 0 LIMIT 1").bind(after, `"id":"${id}","state"`).first<{ night: string }>())?.night ?? null; }
