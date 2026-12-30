/**
 * How good each team is with everyone in, and with the men it really has at the moment: two of the four rankings Daston asked for (Dec 29 2026). The first, "so far this season", is src/rankings.ts; the last, title chances, is src/titleodds.ts.
 * full = the healthy rating from src/teamrating.ts, which is today's roster: a man who came in a trade counts from the day ESPN has him there, one who left doesn't, and regulars the season has hardly seen count too (under five games, like Holmgren this season: `knownMen` there). now = full minus what today's absences cost.
 * Everyone on today's list counts, a man missing just one game too: Daston's pick, Dec 29 2026 ("Yes, everyone on today's list", over our rule of two games missed), knowing that teams then jump for a day. Questionable is half.
 * No cap on the sum: on 4,572 past games (stand-in ratings), lists of 12 points or more said 14.6 and really cost 13.2 +/- 0.9.
 * Offense and defense (his ask, Dec 29 2026: "If I knew who was at full strength or right now better on offense or defense"): the team's points per 100 possessions at each end against the average, pulled toward it like the
 * ratings, plus what its absences took from each end over the season; what is then left between those two and the total (schedule, blowout minutes) is shared equally, so the two always add up to it. The defense half is the rougher one (`worthEnds`).
 * The list is today's injury report, never a past game's. Worked out by the cron into kb_report, so no page waits. $0: database reads.
 */
import type { Env } from "./ingest";
import { leagueOf } from "./briefdata";
import { hurtIs, onlyTraded } from "./hurt";
import { availOf, doneFor, laterOf, manCost, seasonFor, type Avail, type Q } from "./livepack";
import { caught } from "./log";
import { knownMen, lastNights, missedSince, rateTeams, seasonGames, SHRINK, stopped, worth, worthEnds } from "./teamrating";
export { stopped };

export interface Absent { /** players.player_id, for his picture; missing on lists saved before Dec 29 2026 */ pid?: number; name: string; /** ESPN still has him on this team (abbr): his trade is reported and not made yet, so he is out until it is */ from?: string; avail: Avail; /** on a night after today, when it differs (`laterOf`) */ later?: Avail; /** out for the season (`doneFor`) */ gone?: true; worth: number; missed: number; /** points taken off; 0 = listed, but expected to play */ cost: number; /** the injury in two or three words (src/hurt.ts) */ what?: string }
/** off + def = now and fullOff + fullDef = full, higher is better at both ends; missing when the season numbers couldn't be read. */
export interface TeamNow { abbr: string; full: number; now: number; off?: number; def?: number; fullOff?: number; fullDef?: number; men: Absent[] }
export interface TeamsNow { /** the injury report it was made from (reportOf) */ sig?: string; v: number; at: string; season: string; teams: TeamNow[] }
const NOW_V = 2, KEY = "teams:now", HALF_DAY = 12 * 3600_000;
const r2 = (x: number) => Math.round(x * 100) / 100;

export async function buildNow(qs: Q, qk: Q, { season, prev }: { season: string; prev: string }, now: Date, /** points scored and allowed per 100 possessions, by ESPN team id */ per100?: Map<string, { o: number; d: number }> | null): Promise<TeamsNow> {
  const [{ games, epm, dpm, ends }, ids] = await Promise.all([seasonGames(qs, qk, season), qs("SELECT espn_id id, abbr FROM teams")]), { known, roster } = await knownMen(qs, games, prev, now);
  const value = (pid: number, mpg: number) => worth(epm.get(pid), dpm.get(pid), mpg), rated = rateTeams(games, value, known), abbr = new Map(ids.map((t) => [String(t.id), t.abbr as string]));
  const nights = new Map<string, typeof games>(), last = lastNights(games);
  for (const g of [...games].sort((a, b) => b.night.localeCompare(a.night))) for (const s of ["home", "away"] as const) (nights.get(g[s]) ?? nights.set(g[s], []).get(g[s])!).push(g);
  const mean = (k: "o" | "d") => [...per100!.values()].reduce((s, t) => s + t[k], 0) / per100!.size, avg = per100?.size ? { o: mean("o"), d: mean("d") } : null;
  const teams = [...rated.teams].map(([id, t]): TeamNow => {
    const L = nights.get(id)!, here = roster.filter((r) => String(r.team) === id && !stopped(String(r.c ?? ""), r.lc)), men: Absent[] = [];
    const halves = (men: Map<number, number>) => new Map([...men].map(([pid, w]) => [pid, worthEnds(ends.get(pid), w, t.mpg.get(pid)!)])), split = halves(t.regulars), old = halves(t.left), P = per100?.get(id);
    let fo = 0, no = 0; // offense at full strength, and what today's absences take from it
    if (P && avg) {
      const boxed = L.filter((g) => g.mins.home.size >= 5 && g.mins.away.size >= 5), k = L.length / (L.length + SHRINK);
      const lost = (e: 0 | 1) => (boxed.length ? boxed.reduce((s, g) => { const mine = g.home === id ? g.mins.home : g.mins.away; for (const [pid, x] of split) if (g.night > t.after.get(pid)! && !mine.has(pid)) s += x[e]; for (const [pid, x] of old) if (mine.has(pid)) s -= x[e]; return s; }, 0) / boxed.length : 0); // the men who are gone come out, as in `healthy`
      const o = k * (P.o - avg.o + lost(0)), d = k * (avg.d - P.d + lost(1)); fo = o + (t.healthy - o - d) / 2;
    }
    for (const r of here) {
      const missed = missedSince(L, last.get(r.pid)), w = t.regulars.get(r.pid) ?? 0, wo = split.get(r.pid)?.[0] ?? 0;
      if (!(r.status || r.from) || !w) continue;
      const avail: Avail = r.from ? "out" : availOf(String(r.status), String(r.c ?? ""), now, r.ra, missed), later: Avail = r.from ? (hurtIs(r.c, r.lc).replace(/^trade(?: pending)?$/, "") ? "out" : "probable") : laterOf(avail, String(r.c ?? ""), String(r.lc ?? ""), missed); // a healthy man in a trade plays within days
      if (w) no += wo * (manCost({ avail, worth: w, played: 1 }) / w);
      men.push({ pid: r.pid, name: r.name, ...(r.from ? { from: abbr.get(r.from) } : {}), avail, ...(later !== avail ? { later } : {}), ...(!r.from && doneFor(String(r.c ?? ""), String(r.lc ?? "")) ? { gone: true as const } : {}), worth: r2(w), missed, cost: r2(manCost({ avail, worth: w, played: 1 })), what: hurtIs(r.c, r.lc) || (r.from || onlyTraded(r.c, r.lc) ? "just traded" : "") });
    }
    const F = r2(t.healthy), N = r2(t.healthy - men.reduce((s, m) => s + m.cost, 0));
    return { abbr: abbr.get(id)!, full: F, now: N, ...(P && avg ? { off: r2(fo - no), def: r2(N - r2(fo - no)), fullOff: r2(fo), fullDef: r2(F - r2(fo)) } : {}), men: men.sort((a, b) => b.worth - a.worth) };
  });
  return { v: NOW_V, at: now.toISOString(), season, teams: teams.sort((a, b) => b.now - a.now) };
}

const qOf = (db: D1Database) => async (sql: string, b: unknown[] = []) => (await db.prepare(sql).bind(...b).all<any>()).results;
/** Which injury report and which rosters these are: a changed line, a trade or a man waived makes it a different one. */
const reportOf = async (db: D1Database) => { let h = 5381; for (const r of await qOf(db)("SELECT p.player_id id, p.team_espn_id t, i.row_hash h FROM players p LEFT JOIN injury_latest i ON i.player_id = p.player_id WHERE p.active = 1 AND p.team_espn_id IS NOT NULL ORDER BY p.player_id")) for (const c of `${r.id}:${r.t}:${r.h ?? ""};`) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
/** Cron: twice an hour, and within five minutes of a change in the injury report or a roster, because a star is often ruled out half an hour before tip. */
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
