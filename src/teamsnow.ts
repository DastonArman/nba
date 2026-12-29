/**
 * How good each team is with everyone in, and with the men it really has at the moment: two of the four rankings Daston asked for (Dec 29 2026). The first, "so far this season", is src/rankings.ts; the last, title chances, is src/titleodds.ts.
 * full = the healthy rating from src/teamrating.ts, plus regulars the season's numbers have hardly seen (under five games, like Holmgren this season). now = full minus what today's absences cost.
 * An absence counts once a man has missed two games in a row, or when ESPN speaks of weeks or the season. One night off belongs in that game's margin (`paperOf`), not in a ranking: on Dec 27 2026 three
 * Thunder regulars sat one game, and with that list the Thunder would have been last. No cap on the sum: on 4,572 past games (stand-in ratings), lists of 12 points or more said 14.6 and really cost 13.2 +/- 0.9.
 * The list is today's injury report, never a past game's. Worked out by the cron into kb_report, so no page waits. $0: database reads.
 */
import type { Env } from "./ingest";
import { availOf, manCost, seasonFor, type Avail, type Q } from "./livepack";
import { rateTeams, seasonGames, worth } from "./teamrating";

export interface Absent { name: string; avail: Avail; worth: number; missed: number; /** points taken off; 0 = listed, but not counted */ cost: number }
export interface TeamNow { abbr: string; full: number; now: number; men: Absent[] }
export interface TeamsNow { v: number; at: string; season: string; teams: TeamNow[] }
const NOW_V = 1, KEY = "teams:now", MISSED = 2, FEW = 5, HALF_DAY = 12 * 3600_000;
/** Last season's games and minutes that make a man a regular while this season has hardly seen him. */
const LAST_GAMES = 20, LAST_MIN = 12;
/** ESPN's note speaks of weeks or longer. */
export const longOut = (note: string) => /\b(?:weeks?|months?|indefinitely|season-ending|surgery|torn|ruptured|fractured?)\b|\b(?:remainder|rest|end) of the (?:regular |\d{4}-\d{2} )?season/i.test(note);
const r2 = (x: number) => Math.round(x * 100) / 100;

export async function buildNow(qs: Q, qk: Q, { season, prev }: { season: string; prev: string }, now: Date): Promise<TeamsNow> {
  const [{ games, epm, dpm }, roster, ids] = await Promise.all([seasonGames(qs, qk, season),
    qs(`SELECT p.player_id pid, p.name, p.team_espn_id team, i.status, i.short_comment c, i.reported_at ra, json_extract(l.vals,'$.GamesPlayed') lg, json_extract(l.vals,'$.Minutes') lm FROM players p LEFT JOIN injury_latest i ON i.player_id = p.player_id
      LEFT JOIN stat_latest l ON l.entity_id = p.player_id AND l.entity_kind='player' AND l.source='pbpstats' AND l.dataset='totals' AND l.phase='regular' AND l.split='player' AND l.season = ? WHERE p.active = 1 AND p.team_espn_id IS NOT NULL`, [prev]),
    qs("SELECT espn_id id, abbr FROM teams")]);
  const value = (pid: number, mpg: number) => worth(epm.get(pid), dpm.get(pid), mpg), rated = rateTeams(games, value), abbr = new Map(ids.map((t) => [String(t.id), t.abbr as string]));
  const nights = new Map<string, typeof games>(), seen = new Map<number, number>();
  for (const g of [...games].sort((a, b) => b.night.localeCompare(a.night))) for (const s of ["home", "away"] as const) { (nights.get(g[s]) ?? nights.set(g[s], []).get(g[s])!).push(g); for (const pid of g.mins[s].keys()) seen.set(pid, (seen.get(pid) ?? 0) + 1); }
  const teams = [...rated.teams].map(([id, t]): TeamNow => {
    const L = nights.get(id)!, here = roster.filter((r) => String(r.team) === id), men: Absent[] = []; let full = t.healthy;
    const missedOf = (pid: number) => { const i = L.findIndex((g) => g.mins.home.has(pid) || g.mins.away.has(pid)); return i < 0 ? L.length : i; };
    for (const pid of t.regulars.keys()) if (!here.some((r) => r.pid === pid)) full -= t.regulars.get(pid)!; // left the roster: he isn't part of the team at full strength either
    for (const r of here) {
      const missed = missedOf(r.pid), few = !t.regulars.has(r.pid) && (seen.get(r.pid) ?? 0) < FEW && r.lg >= LAST_GAMES && r.lm / r.lg >= LAST_MIN && (r.status || missed < FEW);
      const w = t.regulars.get(r.pid) ?? (few ? value(r.pid, r.lm / r.lg) : 0); if (few) full += w;
      if (!r.status || !w) continue;
      const avail = availOf(String(r.status), String(r.c ?? ""), now, r.ra, missed);
      men.push({ name: r.name, avail, worth: r2(w), missed, cost: missed >= MISSED || longOut(String(r.c ?? "")) ? r2(manCost({ avail, worth: w, played: 1 })) : 0 });
    }
    return { abbr: abbr.get(id)!, full: r2(full), now: r2(full - men.reduce((s, m) => s + m.cost, 0)), men: men.sort((a, b) => b.worth - a.worth) };
  });
  return { v: NOW_V, at: now.toISOString(), season, teams: teams.sort((a, b) => b.now - a.now) };
}

const qOf = (db: D1Database) => async (sql: string, b: unknown[] = []) => (await db.prepare(sql).bind(...b).all<any>()).results;
/** Cron, twice an hour: the injury report changes all day. */
export async function nowTick(env: Env, at = new Date()): Promise<boolean> {
  if (at.getUTCMinutes() % 30 !== 13 || !env.STATS_DB) return false;
  const d = await buildNow(qOf(env.STATS_DB), qOf(env.DB), seasonFor(at), at); if (d.teams.length !== 30) return false; // the season's first nights
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify(d)).run();
  return true;
}
/** Null when it stopped being renewed: an old injury list is worse than none. */
export async function readNow(env: Env, at = new Date()): Promise<TeamsNow | null> {
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(), d = r ? (JSON.parse(r.value) as TeamsNow) : null;
  return d && d.v === NOW_V && at.getTime() - Date.parse(d.at) < HALF_DAY ? d : null;
}
