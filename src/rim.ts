/**
 * How well each center protects the rim, from every play of last season and this one: five numbers and his place in each. On his own page, and the league's list at /stats/rim (src/rimpage.ts).
 * Daston, Dec 29 2026: "I'm sure we can expand rim defense to encompass more than of / off, if we look at how our experts use rim protection stats". What they use (Ben Taylor and Cody of Thinking Basketball, Nate Duncan, Danny Leroux):
 * do opponents stay away from the rim with him there, do they miss, does he block, does he foul. How often he contests a shot needs the NBA's cameras, whose terms don't allow it: never estimate it.
 *
 * pts, att, fg: opponents at the rim with him on the floor against his team's possessions without him, the best being the biggest drop. Points are 2 a basket and 1.5 for a miss he was fouled on. blk: the share of opponents' rim shots he blocks. foul: his shooting fouls there per 75 possessions.
 * TESTED Dec 29 2026 on 79 pairs of center seasons, how alike two seasons are: blocks .79, points .59, fouls .58, shots .49, FG% .48. For other positions FG% is .10, so centers only. Next season's team defense goes with shots (.38) and points (.37), hardly with FG% (.12), and not with blocks.
 *
 * Who was on is `walk` in src/floor.ts, so what came after a game was decided is left out. A season on two teams counts each team's games while he was there (`stay` in src/pairs.ts). A center is ESPN's C, or a man who blocks `BLOCKER` of opponents' rim shots (Wembanyama is listed as a forward).
 */
import { walk } from "./floor";
import type { Env } from "./ingest";
import { seasonOf } from "./live";
import type { HA } from "./livewhy";
import { nightOf, seasonBefore, stay } from "./pairs";
import { once } from "./once";
import { unpack, type GamePlays } from "../stats/src/plays";
import { MARKS_V } from "../stats/src/seasonmarks";

/** Raise when a game is read differently, and when the adding up or what is saved changes. */
export const RIM_GAME_V = 1;
export const RIM_V = 1;
const KEY = "rim:latest", STATE = "rim:state", PER_RUN = 40, ON = 2000, OFF = 1000, BLOCKER = 0.06, FEET = 5;
export const RIM_KEYS = ["pts", "att", "fg", "blk", "foul"] as const;
export type RimKey = (typeof RIM_KEYS)[number];
export interface RimHalf { /** shots at the rim, and points there, per 100 possessions */ att: number; pts: number; /** the share that goes in */ fg: number }
export interface RimMan { espn: string; pid: number; name: string; team: string; on: RimHalf; off: RimHalf; blk: number; foul: number; place: Record<RimKey, number> }
export interface Rim { v: number; sig: string; season: string; through: string; men: RimMan[] }

/** A team's defense in one game: possessions, opponents' shots at the rim, how many went in, misses there that were fouled. Then the same with each man on, and his own blocks and shooting fouls there. */
export type RimSum = number[];
export interface RimGame { t: RimSum; m: Record<string, RimSum> }
export function rimOf(g: GamePlays): { team: string; row: RimGame }[] {
  const id = { home: g.teams.find((t) => t.home)!.id, away: g.teams.find((t) => !t.home)!.id }, sideOf = new Map<string, HA>(g.players.map((p) => [p.id, p.team === id.home ? "home" : "away"])), R: Record<HA, RimGame> = { home: { t: [0, 0, 0, 0], m: {} }, away: { t: [0, 0, 0, 0], m: {} } };
  const man = (s: HA, x: string) => (R[s].m[x] ??= [0, 0, 0, 0, 0, 0]);
  let cur: HA | null = null, made = -1;
  walk(g, {
    quarter: () => { cur = null; },
    play: (e, on, raw) => {
      if (e.k === "dreb") { cur = null; return; }
      if (!e.side || !raw || /technical/i.test(raw.type)) return;
      const add = (s: HA, i: number) => { R[s].t[i]++; for (const x of on) if (sideOf.get(x) === s) man(s, x)[i]++; };
      if (e.k === "foul") { // the foul comes after the basket it goes with: that shot is already counted
        if (!/shooting/i.test(raw.type) || raw.x == null || Math.hypot(raw.x - 25, raw.y!) > FEET) return;
        if (sideOf.get(e.who) === e.side) man(e.side, e.who)[5]++; if (made !== e.t) add(e.side, 3); return;
      }
      if (!["ft", "three", "rim", "mid", "to", "oreb"].includes(e.k)) return;
      const d: HA = e.side === "home" ? "away" : "home"; if (cur !== e.side) { cur = e.side; add(d, 0); }
      if (e.k === "rim") { add(d, 1); if (e.made) { add(d, 2); made = e.t; } const b = raw.who[1]; if (/ blocks /.test(raw.text) && b && sideOf.get(b) === d) man(d, b)[4]++; }
      if (e.k === "to") cur = null;
    },
  });
  return (["home", "away"] as const).map((s) => ({ team: id[s], row: R[s] }));
}

const DDL = "CREATE TABLE IF NOT EXISTS rim_games (team TEXT NOT NULL, event_id TEXT NOT NULL, season TEXT NOT NULL, night TEXT NOT NULL, v INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (team, event_id)) WITHOUT ROWID";
export interface RimRow { team: string; season: string; night: string; row: RimGame }
export interface Who { espn: string; pid: number; name: string; team: string; pos: string | null }
type Spans = Parameters<typeof stay>[0];
const half = (s: RimSum): RimHalf => ({ att: (100 * (s[1] + s[3])) / s[0], fg: (100 * s[2]) / s[1], pts: (100 * (2 * s[2] + 1.5 * s[3])) / s[0] });
/** Lower is better, for each of the five. */
const SCORE: Record<RimKey, (m: Omit<RimMan, "place">) => number> = { pts: (m) => m.on.pts - m.off.pts, att: (m) => m.on.att - m.off.att, fg: (m) => m.on.fg - m.off.fg, blk: (m) => -m.blk, foul: (m) => m.foul };
/** `men`: everyone who may be listed, on his team today. */
export function rimMen(men: Who[], games: RimRow[], spans: Spans, seasons: string[]): RimMan[] {
  const by = new Map<string, RimRow[]>(); for (const g of games) { const k = `${g.season}|${g.team}`; (by.get(k) ?? by.set(k, []).get(k)!).push(g); }
  const all = men.flatMap((m) => {
    const on = [0, 0, 0, 0, 0, 0], off = [0, 0, 0, 0];
    for (const s of seasons) for (const { team } of spans.get(`${s}|${m.espn}`) ?? []) {
      const [a, b] = stay(spans, s, m.espn, team)!;
      for (const g of by.get(`${s}|${team}`) ?? []) { if (g.night < a || g.night > b) continue; const x = g.row.m[m.espn]; x?.forEach((v, i) => { on[i] += v; }); g.row.t.forEach((v, i) => { off[i] += v - (x?.[i] ?? 0); }); }
    }
    if (on[0] < ON || off[0] < OFF || !on[1] || !off[1] || (m.pos !== "C" && on[4] / on[1] < BLOCKER)) return [];
    return [{ espn: m.espn, pid: m.pid, name: m.name, team: m.team, on: half(on), off: half(off), blk: (100 * on[4]) / on[1], foul: (75 * on[5]) / on[0] }];
  });
  const place = (k: RimKey, m: (typeof all)[0]) => 1 + all.filter((x) => SCORE[k](x) < SCORE[k](m)).length;
  return all.map((m) => ({ ...m, place: Object.fromEntries(RIM_KEYS.map((k) => [k, place(k, m)])) as RimMan["place"] })).sort((a, b) => a.place.pts - b.place.pts);
}

const saved = async <T>(env: Env, key: string): Promise<T | null> => { const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(key).first<{ value: string }>(); return r ? JSON.parse(r.value) : null; };
const save = (env: Env, key: string, v: unknown) => env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(key, JSON.stringify(v)).run();
/** Cron: once an hour it looks for new games; while games are waiting to be read, every minute (two seasons take about 45 minutes, once). It runs after the pairs, whose list of who was where it reads. */
export async function rimTick(env: Env, now = new Date()): Promise<"" | "read" | "built"> {
  const S = env.STATS_DB; if (!S) return ""; if (now.getUTCMinutes() !== 41 && !(await saved<{ left: number }>(env, STATE))?.left) return "";
  await once(env.DB, "rim_games", () => env.DB.prepare(DDL).run());
  const season = seasonOf(now), seasons = [season, seasonBefore(season)];
  const [all, have] = await Promise.all([S.prepare("SELECT event_id id FROM game_plays WHERE status='ok' AND phase='regular-season' AND season IN (?,?) ORDER BY tip_utc DESC").bind(...seasons).all<{ id: string }>(), env.DB.prepare("SELECT DISTINCT event_id id FROM rim_games WHERE v = ?").bind(RIM_GAME_V).all<{ id: string }>()]);
  const known = new Set(have.results.map((r) => r.id)), due = all.results.filter((r) => !known.has(r.id)), todo = due.slice(0, PER_RUN);
  if (todo.length) {
    const rows = (await S.prepare(`SELECT event_id id, season, tip_utc tip, data FROM game_plays WHERE event_id IN (${todo.map(() => "?").join()})`).bind(...todo.map((t) => t.id)).all<{ id: string; season: string; tip: string; data: number[] }>()).results, put: D1PreparedStatement[] = [];
    for (const r of rows) for (const t of rimOf(await unpack(r.data))) put.push(env.DB.prepare("INSERT OR REPLACE INTO rim_games (team, event_id, season, night, v, data) VALUES (?,?,?,?,?,?)").bind(t.team, r.id, r.season, nightOf(r.tip), RIM_GAME_V, JSON.stringify(t.row)));
    await env.DB.batch(put);
  }
  const left = due.length - todo.length; await save(env, STATE, { at: now.toISOString(), left }); if (left) return "read";
  const regular = await S.prepare("SELECT p.player_id pid, p.espn_id espn, p.name, p.team_espn_id team, p.position pos FROM players p JOIN season_marks m ON m.player_id = p.player_id AND m.season = ?1 AND json_extract(m.data,'$.regular') = 1 WHERE p.active = 1 AND p.team_espn_id IS NOT NULL AND p.espn_id IS NOT NULL AND EXISTS (SELECT 1 FROM season_marks z WHERE z.season = ?1 AND z.player_id = 0 AND z.made_from LIKE ?2) ORDER BY p.player_id").bind(season, `${MARKS_V}/%`).all<Who>();
  const men = regular.results.map((m) => ({ ...m, espn: String(m.espn), team: String(m.team) })); if (!men.length) return todo.length ? "read" : "";
  const sig = `${RIM_V}:${RIM_GAME_V}:${season}:${all.results.length}:${men.reduce((h, m) => (Math.imul(h, 31) + m.pid * 101 + +m.team) | 0, 7)}`; if ((await saved<Rim>(env, KEY))?.sig === sig) return todo.length ? "read" : "";
  await env.DB.prepare("DELETE FROM rim_games WHERE season NOT IN (?,?)").bind(...seasons).run();
  const [G, sp] = await Promise.all([env.DB.prepare("SELECT team, season, night, data FROM rim_games WHERE v = ?").bind(RIM_GAME_V).all<{ team: string; season: string; night: string; data: string }>(), env.DB.prepare("SELECT * FROM floor_spans").all<{ season: string; espn: string; team: string; first: string; last: string }>()]);
  const spans: Spans = new Map(); for (const r of sp.results) { const k = `${r.season}|${r.espn}`; (spans.get(k) ?? spans.set(k, []).get(k)!).push(r); }
  const list = rimMen(men, G.results.map((g) => ({ ...g, row: JSON.parse(g.data) })), spans, seasons); if (!list.length) return todo.length ? "read" : "";
  await save(env, KEY, { v: RIM_V, sig, season, through: G.results.reduce((d, g) => (g.night > d ? g.night : d), ""), men: list } satisfies Rim); return "built";
}
/** Fewer than ten centers is no ranking. */
export const readRim = async (env: Env, now = new Date()): Promise<Rim | null> => { const d = await saved<Rim>(env, KEY); return d && d.v === RIM_V && d.season === seasonOf(now) && d.men.length >= 10 ? d : null; };
