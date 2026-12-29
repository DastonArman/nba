/**
 * How good each team is with everyone in, and with the men it really has at the moment: two of the four rankings Daston asked for (Dec 29 2026). The first, "so far this season", is src/rankings.ts; the last, title chances, is src/titleodds.ts.
 * full = the healthy rating from src/teamrating.ts, plus regulars the season's numbers have hardly seen (under five games, like Holmgren this season). now = full minus what today's absences cost.
 * Everyone on today's list counts, a man missing just one game too: Daston's pick, Dec 29 2026 ("Yes, everyone on today's list", over our rule of two games missed), knowing that teams then jump for a day. Questionable is half.
 * No cap on the sum: on 4,572 past games (stand-in ratings), lists of 12 points or more said 14.6 and really cost 13.2 +/- 0.9.
 * Offense and defense (his ask, Dec 29 2026: "If I knew who was at full strength or right now better on offense or defense"): the team's points per 100 possessions at each end against the average, pulled toward it like the
 * ratings, plus what its absences took from each end over the season; what is then left between those two and the total (schedule, blowout minutes) is shared equally, so the two always add up to it. The defense half is the rougher one (`worthEnds`).
 * The list is today's injury report, never a past game's. Worked out by the cron into kb_report, so no page waits. $0: database reads.
 */
import type { Env } from "./ingest";
import { leagueOf } from "./briefdata";
import { whatHurts } from "./hurt";
import { availOf, laterOf, manCost, seasonFor, type Avail, type Q } from "./livepack";
import { caught } from "./log";
import { rateTeams, seasonGames, SHRINK, worth, worthEnds } from "./teamrating";

export interface Absent { name: string; avail: Avail; /** on a night after today, when it differs (`laterOf`) */ later?: Avail; worth: number; missed: number; /** points taken off; 0 = listed, but expected to play */ cost: number; /** the injury in two or three words (src/hurt.ts) */ what?: string }
/** off + def = now and fullOff + fullDef = full, higher is better at both ends; missing when the season numbers couldn't be read. */
export interface TeamNow { abbr: string; full: number; now: number; off?: number; def?: number; fullOff?: number; fullDef?: number; men: Absent[] }
export interface TeamsNow { /** the injury report it was made from (reportOf) */ sig?: string; v: number; at: string; season: string; teams: TeamNow[] }
const NOW_V = 2, KEY = "teams:now", FEW = 5, HALF_DAY = 12 * 3600_000;
/** Last season's games and minutes that make a man a regular while this season has hardly seen him. */
const LAST_GAMES = 20, LAST_MIN = 12;
/** ESPN's note says he has stopped playing. He is still on the roster and listed as out (Porzingis, Nov 6 2026), but he isn't part of the team at full strength. */
export const stopped = (note: string) => /\b(?:step(?:s|ped|ping)? away from (?:basketball|the (?:game|sport|NBA))|(?:announced|announces|announcing) his retirement|(?:has|is) retir(?:ed|ing))\b/i.test(note);
const r2 = (x: number) => Math.round(x * 100) / 100;

export async function buildNow(qs: Q, qk: Q, { season, prev }: { season: string; prev: string }, now: Date, /** points scored and allowed per 100 possessions, by ESPN team id */ per100?: Map<string, { o: number; d: number }> | null): Promise<TeamsNow> {
  const [{ games, epm, dpm, ends }, roster, ids] = await Promise.all([seasonGames(qs, qk, season),
    qs(`SELECT p.player_id pid, p.name, p.team_espn_id team, i.status, i.short_comment c, i.long_comment lc, i.reported_at ra, json_extract(l.vals,'$.GamesPlayed') lg, json_extract(l.vals,'$.Minutes') lm FROM players p LEFT JOIN injury_latest i ON i.player_id = p.player_id
      LEFT JOIN stat_latest l ON l.entity_id = p.player_id AND l.entity_kind='player' AND l.source='pbpstats' AND l.dataset='totals' AND l.phase='regular' AND l.split='player' AND l.season = ? WHERE p.active = 1 AND p.team_espn_id IS NOT NULL`, [prev]),
    qs("SELECT espn_id id, abbr FROM teams")]);
  const value = (pid: number, mpg: number) => worth(epm.get(pid), dpm.get(pid), mpg), rated = rateTeams(games, value), abbr = new Map(ids.map((t) => [String(t.id), t.abbr as string]));
  const nights = new Map<string, typeof games>(), seen = new Map<number, number>();
  for (const g of [...games].sort((a, b) => b.night.localeCompare(a.night))) for (const s of ["home", "away"] as const) { (nights.get(g[s]) ?? nights.set(g[s], []).get(g[s])!).push(g); for (const pid of g.mins[s].keys()) seen.set(pid, (seen.get(pid) ?? 0) + 1); }
  const mean = (k: "o" | "d") => [...per100!.values()].reduce((s, t) => s + t[k], 0) / per100!.size, avg = per100?.size ? { o: mean("o"), d: mean("d") } : null;
  const teams = [...rated.teams].map(([id, t]): TeamNow => {
    const L = nights.get(id)!, here = roster.filter((r) => String(r.team) === id && !stopped(String(r.c ?? ""))), men: Absent[] = []; let full = t.healthy;
    const minutes = (pid: number) => { let m = 0, g = 0; for (const x of L) { const v = (x.home === id ? x.mins.home : x.mins.away).get(pid); if (v) { m += v; g++; } } return g ? m / g : 0; };
    const split = new Map([...t.regulars].map(([pid, w]) => [pid, worthEnds(ends.get(pid), w, minutes(pid))])), P = per100?.get(id);
    let fo = 0, no = 0; // offense at full strength, and what today's absences take from it
    if (P && avg) {
      const boxed = L.filter((g) => g.mins.home.size >= 5 && g.mins.away.size >= 5), k = L.length / (L.length + SHRINK);
      const lost = (e: 0 | 1) => (boxed.length ? boxed.reduce((s, g) => s + [...split].reduce((q, [pid, x]) => q + ((g.home === id ? g.mins.home : g.mins.away).has(pid) ? 0 : x[e]), 0), 0) / boxed.length : 0);
      const o = k * (P.o - avg.o + lost(0)), d = k * (avg.d - P.d + lost(1)); fo = o + (t.healthy - o - d) / 2;
    }
    const missedOf = (pid: number) => { const i = L.findIndex((g) => g.mins.home.has(pid) || g.mins.away.has(pid)); return i < 0 ? L.length : i; };
    for (const pid of t.regulars.keys()) if (!here.some((r) => r.pid === pid)) { full -= t.regulars.get(pid)!; fo -= split.get(pid)![0]; } // left the roster or stopped playing: he isn't part of the team at full strength either
    for (const r of here) {
      const missed = missedOf(r.pid), few = !t.regulars.has(r.pid) && (seen.get(r.pid) ?? 0) < FEW && r.lg >= LAST_GAMES && r.lm / r.lg >= LAST_MIN && (r.status || missed < FEW);
      const w = t.regulars.get(r.pid) ?? (few ? value(r.pid, r.lm / r.lg) : 0); const wo = split.get(r.pid)?.[0] ?? worthEnds(ends.get(r.pid), w, r.lm / r.lg)[0]; if (few) { full += w; fo += wo; }
      if (!r.status || !w) continue;
      const avail = availOf(String(r.status), String(r.c ?? ""), now, r.ra, missed), later = laterOf(avail, String(r.c ?? ""), String(r.lc ?? ""), missed);
      if (w) no += wo * (manCost({ avail, worth: w, played: 1 }) / w);
      men.push({ name: r.name, avail, ...(later !== avail ? { later } : {}), worth: r2(w), missed, cost: r2(manCost({ avail, worth: w, played: 1 })), what: whatHurts(r.c) });
    }
    const F = r2(full), N = r2(full - men.reduce((s, m) => s + m.cost, 0));
    return { abbr: abbr.get(id)!, full: F, now: N, ...(P && avg ? { off: r2(fo - no), def: r2(N - r2(fo - no)), fullOff: r2(fo), fullDef: r2(F - r2(fo)) } : {}), men: men.sort((a, b) => b.worth - a.worth) };
  });
  return { v: NOW_V, at: now.toISOString(), season, teams: teams.sort((a, b) => b.now - a.now) };
}

const qOf = (db: D1Database) => async (sql: string, b: unknown[] = []) => (await db.prepare(sql).bind(...b).all<any>()).results;
/** Which injury report this is: a new line, a changed one or one taken away makes it a different one. */
const reportOf = async (db: D1Database) => { let h = 5381; for (const r of await qOf(db)("SELECT player_id id, row_hash h FROM injury_latest ORDER BY player_id")) for (const c of `${r.id}:${r.h};`) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
/** Cron: twice an hour, and within five minutes of a change in the injury report, because a star is often ruled out half an hour before tip. */
export async function nowTick(env: Env, at = new Date()): Promise<boolean> {
  const m = at.getUTCMinutes(); if (m % 5 !== 3 || !env.STATS_DB) return false;
  const sig = await reportOf(env.STATS_DB); if (m % 30 !== 13 && (await readNow(env, at))?.sig === sig) return false;
  const L = await leagueOf(env, at).catch(caught("teams now: no offense and defense")); // the totals still go out
  const d = await buildNow(qOf(env.STATS_DB), qOf(env.DB), seasonFor(at), at, L && new Map(L.teams.map((t) => [t.espn, { o: t.v.off, d: t.v.def }]))); if (d.teams.length !== 30) return false; // the season's first nights
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify({ ...d, sig })).run();
  return true;
}
/** Null when it stopped being renewed: an old injury list is worse than none. */
export async function readNow(env: Env, at = new Date()): Promise<TeamsNow | null> {
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(), d = r ? (JSON.parse(r.value) as TeamsNow) : null;
  return d && d.v === NOW_V && at.getTime() - Date.parse(d.at) < HALF_DAY ? d : null;
}
/** A team's place out of 30 with everyone in, and with today's list; equal teams share one, as on the Stats tab (src/ranklists.ts). Null unless the whole league is there. */
export function placesNow(d: TeamsNow, abbr: string): { full: number; now: number } | null {
  const t = d.teams.find((x) => x.abbr === abbr), at = (k: "full" | "now") => 1 + d.teams.filter((x) => x[k] > t![k]).length;
  return t && d.teams.length === 30 ? { full: at("full"), now: at("now") } : null;
}
