/**
 * How players change with different teammates: the one home for "Reaves without Luka", both ways, and where the team would rank each way.
 * Daston, Dec 29 2026: on/off data "in the vein of how thinking basketball talks about on off data and effect on other players and the team from different player combinations and how players change in
 * different contexts". His pick after four mocks: "Shit I like all 3 haha", and yes to the fourth. One view at a time (his words), the pair first; its page is src/pairpage.ts.
 *
 * Last season and this one, regular season, from the saved play lists (src/floor.ts), only games when both men were on the team. A team's four men who score the most are paired with each other.
 * Per 75 possessions, about 36 minutes, the way Thinking Basketball says it.
 *
 * What a man did is shown as it happened. The team's three places are ESTIMATES: each of the four cases is pulled toward what that team usually does with both, one or neither of two stars on (`OFFSET`), more when
 * the minutes are few, then ranked against the other 29. Defense is the rougher end. The constants were fitted on 2023-25 and tested on 2025-27 by a second check (/mnt/project-files/nba-kb/on-off/fable-check.md).
 * NEVER SHOW these, they are luck even over two seasons: a change in how well he shoots (TS%), his teammates' TS%, "one plus one equals three", or the gap between two of the four team numbers as a finding.
 * Say "without him", never "because of him". $0, no model.
 */
import type { Env } from "./ingest";
import { FLOOR_V, floorOf, packFloor, unpackFloor, type Stretch } from "./floor";
import { seasonOf } from "./live";
import { once } from "./once";
import { unpack } from "../stats/src/plays";
import { loadOf } from "../stats/src/seasonmarks";

const KEY = "pairs:latest", STATE = "pairs:state";
/** Raise when what is saved changes. */
export const PAIRS_V = 4;
const PER_RUN = 40, STARS = 4, MIN_GAMES = 12;
/** Possessions in the smaller half before a player's numbers count, and in a case before a team's place does. */
export const ENOUGH = 400, TEAM_ENOUGH = 600;
/** The same for his teammates' shots, and how far a share of 100 shots must move after the pull to be shown: it then had the same sign in another half of games 79% of the time (fable-check.md). */
const HELP_ENOUGH = 600, HELP_REAL = 1.5;

/** All per 75 possessions but `load`, his offensive load (`loadOf` in stats/src/seasonmarks.ts), a share in percent. */
export const LINE = ["pts", "load", "fga", "fta", "ast"] as const;
export type Stat = (typeof LINE)[number];
export type Per75 = Record<Stat, number>;

export interface Half { espn: string; pid: number; name: string; /** with the other man on, and with him off */ on: Per75; off: Per75; /** possessions in the smaller half */ n: number }
/** `min`: minutes. `place`: where they would rank out of 30 playing like this (overall, offense, defense), null when the minutes are too few. */
export interface Cell { min: number; place: [number, number, number] | null }
export interface Pair { team: string; /** the seasons it covers, this one first */ seasons: string[]; /** the bigger scorer first */ a: Half; b: Half; /** both, only a, only b, neither */ cells: [Cell, Cell, Cell, Cell] }
export type Mix = [rim: number, twos: number, threes: number];
/** Where a man's teammates shoot from with him on the floor and off it, out of every 100 shots. `twos`: every two that isn't at the rim. */
export interface Help { espn: string; pid: number; team: string; seasons: string[]; on: Mix; off: Mix; /** where each share stands among every top scorer's teammates, with him and without him, 0 to 100, higher always the better shots (`standOf`) */ pct: { on: Mix; off: Mix } }
export interface Pairs { v: number; sig: string; season: string; /** the last night in it */ through: string; pairs: Pair[]; /** only men whose teammates' shots change more than luck */ help?: Help[] }

const DDL = [`CREATE TABLE IF NOT EXISTS floor_games (team TEXT NOT NULL, event_id TEXT NOT NULL, season TEXT NOT NULL, night TEXT NOT NULL, v INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (team, event_id)) WITHOUT ROWID`,
  `CREATE TABLE IF NOT EXISTS floor_spans (season TEXT NOT NULL, espn TEXT NOT NULL, team TEXT NOT NULL, first TEXT NOT NULL, last TEXT NOT NULL, PRIMARY KEY (season, espn, team)) WITHOUT ROWID`];
const ensure = (env: Env) => once(env.DB, "floor_games", () => env.DB.batch(DDL.map((d) => env.DB.prepare(d))));
export const seasonBefore = (s: string) => { const y = +s.slice(0, 4) - 1; return `${y}-${String((y + 1) % 100).padStart(2, "0")}`; };
/** The night a game belongs to in New York: tips run from noon to 10:30 PM. */
export const nightOf = (tip: string) => new Date(Date.parse(tip) - 8 * 3600_000).toISOString().slice(0, 10);

/** Reads finished games that aren't saved yet, newest first. Returns how many are left. */
export async function readFloors(env: Env, seasons: string[], max = PER_RUN): Promise<{ read: number; left: number }> {
  await ensure(env); const S = env.STATS_DB!;
  const [all, have] = await Promise.all([S.prepare("SELECT event_id id FROM game_plays WHERE status='ok' AND phase='regular-season' AND season IN (?,?) ORDER BY tip_utc DESC").bind(seasons[0], seasons[1]).all<{ id: string }>(),
    env.DB.prepare("SELECT DISTINCT event_id id FROM floor_games WHERE v = ?").bind(FLOOR_V).all<{ id: string }>()]);
  const known = new Set(have.results.map((r) => r.id)), due = all.results.filter((r) => !known.has(r.id)), todo = due.slice(0, max); if (!todo.length) return { read: 0, left: 0 };
  const rows = (await S.prepare(`SELECT event_id id, season, tip_utc tip, data FROM game_plays WHERE event_id IN (${todo.map(() => "?").join()})`).bind(...todo.map((t) => t.id)).all<{ id: string; season: string; tip: string; data: number[] }>()).results;
  const put: D1PreparedStatement[] = [];
  for (const r of rows) {
    const f = floorOf(await unpack(r.data)), night = nightOf(r.tip); if (!Number.isFinite(Date.parse(r.tip))) throw new Error(`pairs: game ${r.id} has no tip time`);
    for (const t of f.teams) put.push(env.DB.prepare("INSERT OR REPLACE INTO floor_games (team, event_id, season, night, v, data) VALUES (?,?,?,?,?,?)").bind(t.team, r.id, r.season, night, FLOOR_V, packFloor(t.rows)),
      env.DB.prepare("INSERT INTO floor_spans (season, espn, team, first, last) SELECT ?1, value, ?2, ?3, ?3 FROM json_each(?4) WHERE true ON CONFLICT (season, espn, team) DO UPDATE SET first = MIN(first, excluded.first), last = MAX(last, excluded.last)").bind(r.season, t.team, night, JSON.stringify([...new Set(t.rows.flatMap((x) => x.five))])));
  }
  await env.DB.batch(put);
  return { read: rows.length, left: due.length - rows.length };
}

// ---------- adding it up ----------
export interface TeamGameRow { season: string; night: string; rows: Stretch[] }
export interface Man { espn: string; pid: number; name: string; team: string }
type Spans = Map<string, { team: string; first: string; last: string }[]>; // key: season|espn
/** From when to when a man was on this team in a season. Hurt men count from the start: only a stop with another team before or after cuts it. Null when he never played for it that season. */
export function stay(spans: Spans, season: string, espn: string, team: string): [string, string] | null {
  const l = spans.get(`${season}|${espn}`) ?? [], own = l.find((x) => x.team === team); if (!own) return null;
  return [l.some((x) => x.team !== team && x.first < own.first) ? own.first : "", l.some((x) => x.team !== team && x.last > own.last) ? own.last : "9"];
}
const zero = () => ({ sec: 0, n: 0, pts: 0, dn: 0, dpts: 0 }), add = (t: ReturnType<typeof zero>, r: Stretch) => { t.sec += r.sec; t.n += r.n; t.pts += r.pts; t.dn += r.dn; t.dpts += r.dpts; };
const ptsOf = (d: number[]) => 3 * d[1] + 2 * (d[3] + d[5]) + d[7];
/** `tp`: his 3P% with and without the other man together. Load counts how much of a threat his three is, and how many go in on one side is luck. */
const per75 = (d: number[], n: number, tp: number): Per75 => { const x = 75 / Math.max(1, n); return { load: loadOf({ OffPoss: Math.max(1, n), Points: ptsOf(d), Assists: d[10], Turnovers: d[8], FTA: d[6], FG2A: d[2] + d[4], FG3A: d[0], FG3M: tp * d[0] }), pts: ptsOf(d) * x, fga: (d[0] + d[2] + d[4]) * x, fta: d[6] * x, ast: d[10] * x }; };
/** What a team usually does with both, one or neither of two stars on the floor, against its own average (points per 100), and how hard its own number is pulled to that. For its top two scorers, then for any other two. */
const OFFSET = { top: { off: [2.1, -0.4, -0.4, -3.6], def: [0.4, 0.2, 0.2, -1.3], kd: 4000 }, other: { off: [1.5, 0, 0, -2.2], def: [0.4, 0.1, 0.1, -0.8], kd: 5000 } }, KO = 2500;

export interface Totals { team: string; season: string; n: number; pts: number; dn: number; dpts: number }
/** Every team's points per 100 possessions at both ends over these seasons, counted the same way as the cases it is compared with. */
function endsOf(l: Totals[], seasons: string[]): { team: string; off: number; def: number }[] {
  const t = new Map<string, ReturnType<typeof zero>>(); for (const r of l) if (seasons.includes(r.season)) { const x = t.get(r.team) ?? t.set(r.team, zero()).get(r.team)!; x.n += r.n; x.pts += r.pts; x.dn += r.dn; x.dpts += r.dpts; }
  return [...t].flatMap(([team, x]) => (x.n && x.dn ? [{ team, off: (100 * x.pts) / x.n, def: (100 * x.dpts) / x.dn }] : []));
}
export function pairOf(A: Man, B: Man, top: boolean, games: TeamGameRow[], spans: Spans, league: Totals[], both: string[]): Pair | null {
  const team = A.team, seasons = both.filter((s) => stay(spans, s, A.espn, team) && stay(spans, s, B.espn, team)); if (!seasons.length) return null;
  const from = new Map(seasons.map((s) => { const a = stay(spans, s, A.espn, team)!, b = stay(spans, s, B.espn, team)!; return [s, [a[0] > b[0] ? a[0] : b[0], a[1] < b[1] ? a[1] : b[1]]] as const; }));
  const cells = [zero(), zero(), zero(), zero()], did = [A, B].map(() => [0, 1].map(() => ({ d: new Array(11).fill(0) as number[], n: 0 })));
  for (const g of games) {
    const w = from.get(g.season); if (!w || g.night < w[0] || g.night > w[1]) continue;
    for (const r of g.rows) {
      const i = r.five.indexOf(A.espn), j = r.five.indexOf(B.espn); add(cells[i >= 0 ? (j >= 0 ? 0 : 1) : j >= 0 ? 2 : 3], r);
      [i, j].forEach((at, k) => { if (at < 0) return; const x = did[k][(k ? i : j) >= 0 ? 0 : 1]; x.n += r.n; r.did[at].forEach((v, q) => { x.d[q] += v; }); });
    }
  }
  const lines = did.map((h) => { const threes = h[0].d[0] + h[1].d[0], tp = threes ? (h[0].d[1] + h[1].d[1]) / threes : 0; return h.map((x) => per75(x.d, x.n, tp)); }), small = did.map((h) => Math.min(h[0].n, h[1].n));
  if (Math.min(...small) < ENOUGH) return null;
  const half = (m: Man, k: 0 | 1): Half => ({ espn: m.espn, pid: m.pid, name: m.name, on: lines[k][0], off: lines[k][1], n: small[k] });
  const sum = zero(); for (const c of cells) for (const q of ["sec", "n", "pts", "dn", "dpts"] as const) sum[q] += c[q];
  const off = (100 * sum.pts) / sum.n, def = (100 * sum.dpts) / sum.dn, O = OFFSET[top ? "top" : "other"], others = endsOf(league, seasons).filter((t) => t.team !== team);
  const cell = (c: (typeof cells)[0], i: number): Cell => {
    if (Math.min(c.n, c.dn) < TEAM_ENOUGH || others.length !== 29) return { min: c.sec / 60, place: null };
    const near = (usual: number, n: number, pts: number, k: number) => usual + (n / (n + k)) * ((100 * pts) / n - usual), o = near(off + O.off[i], c.n, c.pts, KO), d = near(def + O.def[i], c.dn, c.dpts, O.kd);
    return { min: c.sec / 60, place: [1 + others.filter((t) => t.off - t.def > o - d).length, 1 + others.filter((t) => t.off > o).length, 1 + others.filter((t) => t.def < d).length] };
  };
  return { team, seasons, a: half(A, 0), b: half(B, 1), cells: cells.map(cell) as Pair["cells"] };
}
/** Three shares as whole numbers that add up to 100. */
export function whole(x: number[]): Mix {
  const s = x.reduce((a, b) => a + b, 0) || 1, r = x.map((v) => (100 * v) / s), f = r.map(Math.floor), left = 100 - f.reduce((a, b) => a + b, 0);
  r.map((v, i) => [v - f[i], i]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, i]) => f[i]++); return f as Mix;
}
type Shares = Omit<Help, "pct">;
/** One man's teammates: the exact shares, what a page shows, and whether the change is bigger than luck. */
interface Around { on: number[]; off: number[]; said: Shares; sure: boolean }
/** The same teammates' shots with him on and off: each man counts by the smaller part of his own shots, so it is never a different group of shooters. Null when the minutes are few. */
export function aroundOf(m: Man, games: TeamGameRow[], spans: Spans, both: string[]): Around | null {
  const here = new Map(both.map((s) => [s, stay(spans, s, m.espn, m.team)])), by = new Map<string, [number[], number[]]>(), n = [0, 0], seen = new Set<string>();
  for (const g of games) {
    const w = here.get(g.season); if (!w || g.night < w[0] || g.night > w[1]) continue; seen.add(g.season);
    for (const r of g.rows) {
      const k = r.five.includes(m.espn) ? 0 : 1; n[k] += r.n;
      r.five.forEach((id, i) => { if (id === m.espn) return; const key = `${g.season}|${id}`, x = by.get(key) ?? by.set(key, [[0, 0, 0], [0, 0, 0]]).get(key)!, d = r.did[i]; x[k][0] += d[2]; x[k][1] += d[4]; x[k][2] += d[0]; });
    }
  }
  const N = Math.min(...n); if (N < HELP_ENOUGH) return null;
  const mix = [[0, 0, 0], [0, 0, 0]]; let all = 0;
  for (const x of by.values()) { const shots = x.map((v) => v[0] + v[1] + v[2]); if (!shots[0] || !shots[1]) continue; const w = (shots[0] * shots[1]) / (shots[0] + shots[1]); all += w; x.forEach((v, k) => v.forEach((q, i) => { mix[k][i] += (w * q) / shots[k]; })); }
  if (!all) return null;
  const moved = (i: number, usual: number, k: number) => Math.abs(usual + (N / (N + k)) * ((100 * (mix[0][i] - mix[1][i])) / all - usual)) >= HELP_REAL;
  return { on: mix[0].map((v) => (100 * v) / all), off: mix[1].map((v) => (100 * v) / all), sure: moved(0, 0.6, 1500) || moved(2, 1.3, 1000), said: { espn: m.espn, pid: m.pid, team: m.team, seasons: both.filter((s) => seen.has(s)), on: whole(mix[0]), off: whole(mix[1]) } };
}
/** The men whose teammates' shots change more than luck, each share with its standing among all the top scorers' teammates, with and without them (about 120 men, so 240 shares a spot). Rim and threes: more is better. Other twos: fewer is better, so that one is turned around. Tested on odd and even games: a share came out the same way both times (r .84 to .91). */
export function standOf(all: Around[]): Help[] {
  const pool = [0, 1, 2].map((i) => all.flatMap((x) => [x.on[i], x.off[i]])), at = (v: number, i: number) => { const p = Math.round((100 * (pool[i].filter((z) => z < v).length + pool[i].filter((z) => z === v).length / 2)) / pool[i].length); return i === 1 ? 100 - p : p; };
  return all.filter((x) => x.sure).map((x) => ({ ...x.said, pct: { on: x.on.map(at) as Mix, off: x.off.map(at) as Mix } }));
}
/** A team's biggest scorers by points a game in these games, only men who are on it today. */
export function starsOf(men: Man[], games: TeamGameRow[]): Man[] {
  const t = new Map<string, { p: number; g: number }>();
  for (const g of games) { const here = new Map<string, number>(); for (const r of g.rows) r.five.forEach((id, i) => here.set(id, (here.get(id) ?? 0) + ptsOf(r.did[i]))); for (const [id, p] of here) { const x = t.get(id) ?? t.set(id, { p: 0, g: 0 }).get(id)!; x.p += p; x.g++; } }
  const avg = (m: Man) => { const x = t.get(m.espn); return x && x.g >= MIN_GAMES ? x.p / x.g : -1; };
  return men.filter((m) => avg(m) > 0).sort((a, b) => avg(b) - avg(a)).slice(0, STARS);
}
/** `seasons`: this one first. Each team's games are asked for one team at a time, so a whole league never sits in memory. */
export async function addUp(seasons: string[], men: Man[], spans: Spans, gamesOf: (team: string) => Promise<TeamGameRow[]>, league: Totals[]): Promise<{ pairs: Pair[]; help: Help[] }> {
  const pairs: Pair[] = [], around: Around[] = [];
  for (const team of [...new Set(men.map((m) => m.team))].sort((a, b) => +a - +b)) {
    const games = await gamesOf(team), stars = starsOf(men.filter((m) => m.team === team), games);
    stars.forEach((a, i) => stars.slice(i + 1).forEach((b, j) => { const p = pairOf(a, b, i + j === 0, games, spans, league, seasons); if (p) pairs.push(p); }));
    for (const m of stars) { const x = aroundOf(m, games, spans, seasons); if (x) around.push(x); }
  }
  return { pairs, help: standOf(around) };
}

export async function build(env: Env, seasons: string[], sig: string, men: Man[]): Promise<Pairs> {
  const all = async <T>(sql: string, ...b: unknown[]) => (await env.DB.prepare(sql).bind(...b).all<T>()).results;
  await env.DB.batch([env.DB.prepare("DELETE FROM floor_games WHERE season NOT IN (?,?)").bind(...seasons), env.DB.prepare("DELETE FROM floor_spans WHERE season NOT IN (?,?)").bind(...seasons)]);
  const [sp, totals, last] = await Promise.all([all<{ season: string; espn: string; team: string; first: string; last: string }>("SELECT * FROM floor_spans"),
    all<Totals>("SELECT g.team, g.season, SUM(json_extract(r.value,'$[2]')) n, SUM(json_extract(r.value,'$[3]')) pts, SUM(json_extract(r.value,'$[4]')) dn, SUM(json_extract(r.value,'$[5]')) dpts FROM floor_games g, json_each(g.data,'$.r') r GROUP BY 1, 2"),
    all<{ n: string }>("SELECT MAX(night) n FROM floor_games WHERE season = ?", seasons[0])]);
  const spans: Spans = new Map(); for (const r of sp) { const k = `${r.season}|${r.espn}`; (spans.get(k) ?? spans.set(k, []).get(k)!).push(r); }
  const sum = await addUp(seasons, men, spans, async (team) => (await all<{ season: string; night: string; data: string }>("SELECT season, night, data FROM floor_games WHERE team = ?", team)).map((g) => ({ season: g.season, night: g.night, rows: unpackFloor(g.data) })), totals);
  return { v: PAIRS_V, sig, season: seasons[0], through: last[0]?.n ?? "", ...sum };
}
const saved = async <T>(env: Env, key: string): Promise<T | null> => { const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(key).first<{ value: string }>(); return r ? JSON.parse(r.value) : null; };
const save = (env: Env, key: string, v: unknown) => env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(key, JSON.stringify(v)).run();
/** Cron: once an hour it looks for new games and trades; while games are waiting to be read, every minute (two seasons take about 45 minutes, once). */
export async function pairsTick(env: Env, now = new Date()): Promise<"" | "read" | "built"> {
  if (!env.STATS_DB) return "";
  if (now.getUTCMinutes() !== 26) { const s = await saved<{ left: number; v?: number }>(env, STATE); if (!s || (!s.left && s.v === PAIRS_V)) return ""; } // after PAIRS_V goes up it doesn't wait for the hour
  const season = seasonOf(now), seasons = [season, seasonBefore(season)], { read, left } = await readFloors(env, seasons);
  await save(env, STATE, { at: now.toISOString(), left, v: PAIRS_V }); if (left) return "read";
  const men = (await env.STATS_DB.prepare("SELECT player_id pid, espn_id espn, name, team_espn_id team FROM players WHERE active = 1 AND team_espn_id IS NOT NULL AND espn_id IS NOT NULL ORDER BY player_id").all<Man>()).results.map((m) => ({ ...m, espn: String(m.espn), team: String(m.team) }));
  const c = await env.DB.prepare("SELECT COUNT(*) n, MAX(night) night FROM floor_games WHERE season = ? AND v = ?").bind(season, FLOOR_V).first<{ n: number; night: string | null }>(); if (!c?.night) return read ? "read" : "";
  const hash = men.reduce((h, m) => (Math.imul(h, 31) + m.pid * 101 + +m.team) | 0, 7), sig = `${PAIRS_V}:${FLOOR_V}:${season}:${c.n}:${c.night}:${hash}`; // a trade changes the last part
  if ((await saved<Pairs>(env, KEY))?.sig === sig) return read ? "read" : "";
  await save(env, KEY, await build(env, seasons, sig, men)); return "built";
}
export const readPairs = async (env: Env, now = new Date()): Promise<Pairs | null> => { const p = await saved<Pairs>(env, KEY); return p && p.v === PAIRS_V && p.season === seasonOf(now) ? p : null; };

// ---------- what a page asks ----------
export const findPair = (d: Pairs, x: string, y: string): Pair | null => d.pairs.find((p) => (p.a.espn === x && p.b.espn === y) || (p.a.espn === y && p.b.espn === x)) ?? null;
/** The pair a team's page leads to: its two biggest scorers when they have the minutes, otherwise the next one. */
export const mainPair = (d: Pairs, team: string): Pair | null => d.pairs.find((p) => p.team === team) ?? null;
export interface Beside { me: Half; mate: Half; pair: Pair }
/** A man beside each teammate he has numbers with, the bigger scorers first. `team`: today's, so a trade seen here before the next build shows nothing. */
export const matesOf = (d: Pairs, espn: string, team: string): Beside[] => d.pairs.flatMap((pair) => (pair.team !== team ? [] : pair.a.espn === espn ? [{ me: pair.a, mate: pair.b, pair }] : pair.b.espn === espn ? [{ me: pair.b, mate: pair.a, pair }] : []));
/** Where his teammates shoot from with and without him, when it changes more than luck. */
export const shotsAround = (d: Pairs, espn: string, team: string): Help | null => d.help?.find((h) => h.espn === espn && h.team === team) ?? null;
/** For each number: how hard a change is pulled toward what is usual (possessions, then the usual change for a man at his level), and how big it must still be to trust. Smaller is too often luck: at 3 points it had the same sign in another half of games 82% of the time (fable-check.md). Load, measured Dec 30 2026 on 634 men and teammates over two seasons: past 5 it went the same way in the other half of games 95% of the time, past 3 only 86%. */
const PULL: Record<Stat, [k: number, base: number, each: number, real: number]> = { pts: [800, -2.3, 0.21, 3], load: [300, 3.4, 0, 5], fga: [600, -2.5, 0.26, 2], fta: [1000, 0.3, 0.11, 1.5], ast: [1000, -0.5, 0.17, 1] };
/** How much he changes without the other man, pulled toward what is usual for someone like him, more when the minutes are few. */
export const changeOf = (h: Half, s: Stat): number => { const [K, base, each] = PULL[s], usual = base + each * h.on[s], k = h.n / (h.n + K); return usual + k * (h.off[s] - h.on[s] - usual); };
/** The change as a page shows it, from the two whole numbers beside it. */
export const shownChange = (h: Half, s: Stat): number => Math.round(h.off[s]) - Math.round(h.on[s]);
/** Bigger than luck, and the whole numbers on the page go the same way. */
export const isReal = (h: Half, s: Stat): boolean => Math.abs(changeOf(h, s)) >= PULL[s][3] && Math.sign(changeOf(h, s)) === Math.sign(shownChange(h, s));
/** Who changes most without a missing man: the biggest absence first, only teammates who aren't ruled out themselves, and only a change big enough to trust. */
export function stepsUp(d: Pairs, team: string, missing: { name: string; out: boolean }[]): Beside | null {
  const gone = new Set(missing.filter((m) => m.out).map((m) => m.name));
  for (const m of missing) {
    const l = d.pairs.flatMap((p) => (p.team === team && (p.a.name === m.name || p.b.name === m.name) ? [p.a.name === m.name ? { me: p.b, mate: p.a, pair: p } : { me: p.a, mate: p.b, pair: p }] : []));
    const best = l.filter((x) => !gone.has(x.me.name) && isReal(x.me, "pts")).sort((x, y) => Math.abs(changeOf(y.me, "pts")) - Math.abs(changeOf(x.me, "pts")))[0];
    if (best) return best;
  }
  return null;
}
