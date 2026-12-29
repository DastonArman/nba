/**
 * Every player's season as numbers and percentiles, 2000-01 to today: the one home of "how does he rank" on his page (src/playerpage.ts), for the lists on top and the
 * table by season alike, so the two can't disagree. His picks, Dec 28 2026: percentiles for everything under the EPM, and a table of every season.
 *
 * Every count is kept twice. His average a game, the number fans know, for the top of his page. And his rate, which is what is ranked and what stands beside a percentile:
 * per 75 possessions, about a star's full night (turnovers: the share of the plays he runs, `loadOf`), so a star who plays 38 minutes isn't last in the league at taking care of the ball.
 * Daston's pick, Dec 29 2026: ranked per possession but shown per game, Coby White's 18 a game stood over his 20 a game of two years before. Shooting percentages are both.
 * Compared with everyone who played regular minutes that season, all positions together. $0: it reads the season totals already saved.
 */
import { percentile } from "./shotmap";
import { PAST_TEAMS } from "./team";
import { placeOf, teamNumbers, type Counts, type TeamNums } from "./teamnums";

/** Raise it when the math changes: every season is then worked out again. */
export const MARKS_V = 3;
/** Regular minutes: this many for each game a team has played (400 by Dec 27, about 1,000 in a full season). */
export const MINUTES = 12.5;
/** With fewer regulars than this a percentile says little (the first weeks of a season). */
export const REGULARS = 60;

/** Possessions behind a player's rate: the 60 men with the most minutes play 69 a night (Dec 28 2026), so it reads like a full game. Teams are per 100. */
export const PER = 75;
type C = Record<string, number>;
interface Def { /** his average a game, or a percentage */ v: (c: C) => number; /** his rate, when it isn't the same number: this is what is ranked */ r?: (c: C) => number; /** the least he needs of something for each game his team has played, before his rate is ranked */ need?: [(c: C) => number, number]; /** the lowest is best */ low?: true }
const g = (k: string) => (c: C) => c[k] / c.GamesPlayed, per = (k: string) => (c: C) => (PER * c[k]) / c.OffPoss, shots = (c: C) => c.FG2A + c.FG3A, plays = (c: C) => shots(c) + 0.44 * c.FTA + c.Turnovers, mid = (c: C) => c.ShortMidRangeFGA + c.LongMidRangeFGA;
/**
 * The best analysts' measure of a man's role (Daston's pick "All in", Dec 29 2026, after "what stats we think are most valuable to look at and not just "old" stats"): Ben Taylor's offensive load, the share of
 * his team's plays where he shoots, sets up a shot or loses the ball. Formulas as published at craftednba.com/glossary, per 100 possessions. Shots created (Box Creation) is an estimate from the box score:
 * open shots he makes for teammates, from his assists, how much of a scoring threat he is and his three. Nobody's falls under zero. Tested Dec 29 2026 on 3,755 seasons of regulars since 2013-14: load repeats
 * the next season as well as assists do (.90, .91). Turnovers against load instead of against his own shots: the top 20 passers go from the 25th percentile on average to the 44th, and it repeats about as well (.76, .79).
 */
const h = (k: string) => (c: C) => (100 * c[k]) / c.OffPoss;
export const createdOf = (c: C): number => { const ast = h("Assists")(c), use = h("Points")(c) + h("Turnovers")(c), three = (2 / (1 + Math.exp(-h("FG3A")(c))) - 1) * (c.FG3A ? c.FG3M / c.FG3A : 0); return Math.max(0, 0.1843 * ast + 0.0969 * use - 2.3021 * three + 0.0582 * ast * use * three - 1.1942); };
export const loadOf = (c: C): number => { const made = createdOf(c); return 0.75 * (h("Assists")(c) - 0.38 * made) + (100 * plays(c)) / c.OffPoss + made; };
const both = (k: string): Def => ({ v: g(k), r: per(k) });
export const MARKS = {
  pts: both("Points"), ts: { v: (c: C) => (50 * c.Points) / (shots(c) + 0.44 * c.FTA) }, fg: { v: (c: C) => (100 * (c.FG2M + c.FG3M)) / shots(c) },
  tpm: both("FG3M"), tp: { v: (c: C) => (100 * c.FG3M) / c.FG3A, need: [(c: C) => c.FG3A, 1.5] }, fta: both("FTA"), ft: { v: (c: C) => (100 * c.FtPoints) / c.FTA, need: [(c: C) => c.FTA, 1] },
  reb: both("Rebounds"), ast: both("Assists"), tov: { v: g("Turnovers"), r: (c: C) => (100 * h("Turnovers")(c)) / loadOf(c), low: true }, stl: both("Steals"), blk: both("Blocks"), min: { v: g("Minutes") },
  load: { v: loadOf }, made: { v: (c: C) => (createdOf(c) * c.OffPoss) / 100 / c.GamesPlayed, r: (c: C) => (PER / 100) * createdOf(c) }, tpa: both("FG3A"),
  // the rest are for what he is good and not good at
  self: { v: (c: C) => (100 * (c.PtsUnassisted2s + c.PtsUnassisted3s)) / (2 * c.FG2M + 3 * c.FG3M) }, rimA: both("AtRimFGA"), rimP: { v: (c: C) => (100 * c.AtRimFGM) / c.AtRimFGA, need: [(c: C) => c.AtRimFGA, 1.25] },
  midP: { v: (c: C) => (100 * (c.ShortMidRangeFGM + c.LongMidRangeFGM)) / mid(c), need: [mid, 1.25] }, oreb: both("OffRebounds"), dreb: both("DefRebounds"),
} satisfies Record<string, Def>;
export type MarkKey = keyof typeof MARKS;
export const MARK_KEYS = Object.keys(MARKS) as MarkKey[];
const def = (k: MarkKey): Def => MARKS[k];

/** [his average a game or his percentage, his percentile from 1 to 99 where high is always good, or null when he played or shot too little to rank, and his rate when that is another number] */
export type Mark = [n: number, p: number | null, r?: number];
/** Points and the like, where his average a game and his rate are two numbers. */
export const isCount = (k: MarkKey): boolean => !!def(k).r;
/** The number that belongs beside a percentile: his rate, per 75 possessions or for turnovers a share of the plays he runs. Null while a season saved before rates were kept waits to be worked out again: never the other number in its place. */
export const rateOf = (k: MarkKey, m: Mark): number | null => (isCount(k) ? m[2] ?? null : m[0]);
export interface EpmPlace { /** points for each 100 possessions */ v: number; /** his place among the same regulars, 1 = best */ place: number }
export interface SeasonMarks {
  gp: number; /** played enough to be ranked */ regular: boolean; /** possessions a minute, to turn a stretch of games into a rate */ pace: number; s: Partial<Record<MarkKey, Mark>>;
  /** this season only: nobody publishes older ones for free */ epm?: { tot: EpmPlace; off: EpmPlace; def: EpmPlace; of: number; asOf: string };
}
/** The 1st to 99th percentile of each ranked rate this season, lowest first: enough to place a stretch of games without reading the league again. */
export type Cuts = Partial<Record<MarkKey, number[]>>;

const COUNTS = "Minutes GamesPlayed OffPoss Points FtPoints FTA FG2M FG2A FG3M FG3A AtRimFGM AtRimFGA ShortMidRangeFGM ShortMidRangeFGA LongMidRangeFGM LongMidRangeFGA Assists PtsUnassisted2s PtsUnassisted3s Rebounds OffRebounds DefRebounds Steals Blocks Turnovers".split(" ");
const keep = (p: number) => Math.min(99, Math.max(1, Math.round(p))), round = (x: number) => +x.toFixed(1);

export interface Row { id: number; c: C; epm?: { tot: number; off: number; def: number } | null }
/** The minutes that make a player a regular, from everyone's games: a fifth man's count, so one traded player with extra games can't raise it. The one rule for "regular minutes", on every page. */
export const regularMinutes = (gamesPlayed: number[]): number => MINUTES * Math.min(82, [...gamesPlayed].sort((a, b) => b - a)[Math.min(4, gamesPlayed.length - 1)] ?? 0);
/** One season, everyone at once. `cuts` is empty until there are enough regulars. */
export function marksOf(rows: Row[], epmAsOf = ""): { players: Map<number, SeasonMarks>; cuts: Cuts } {
  const played = rows.filter((r) => r.c.GamesPlayed > 0 && r.c.Minutes > 0 && r.c.OffPoss > 0), floor = regularMinutes(played.map((r) => r.c.GamesPlayed)), games = floor / MINUTES;
  const R = played.filter((r) => r.c.Minutes >= floor), enough = R.length >= REGULARS, regular = new Set(enough ? R.map((r) => r.id) : []), cuts: Cuts = {}, all = new Map<MarkKey, number[]>();
  const fit = (k: MarkKey, c: C) => { const n = def(k).need; return !n || n[0](c) >= n[1] * games; }, rate = (k: MarkKey, c: C) => (def(k).r ?? def(k).v)(c);
  if (enough) for (const k of MARK_KEYS) {
    const v = R.filter((r) => fit(k, r.c)).map((r) => rate(k, r.c)).filter(Number.isFinite).sort((a, b) => a - b); all.set(k, v);
    if (v.length >= REGULARS / 2) cuts[k] = Array.from({ length: 99 }, (_, i) => +v[Math.min(v.length - 1, Math.floor(((i + 1) / 100) * v.length))].toFixed(2));
  }
  const E = R.filter((r) => r.epm && enough), place = (x: "tot" | "off" | "def", v: number): EpmPlace => ({ v: round(v), place: 1 + E.filter((r) => r.epm![x] > v).length });
  return { cuts, players: new Map(played.map((r) => {
    const s: SeasonMarks["s"] = {}, is = regular.has(r.id);
    for (const k of MARK_KEYS) { const n = def(k).v(r.c); if (!Number.isFinite(n)) continue; const x = rate(k, r.c); const mark: Mark = [round(n), is && fit(k, r.c) && Number.isFinite(x) ? keep(def(k).low ? 100 - percentile(all.get(k)!, x) : percentile(all.get(k)!, x)) : null]; if (def(k).r && Number.isFinite(x)) mark.push(round(x)); s[k] = mark; }
    return [r.id, { gp: r.c.GamesPlayed, regular: is, pace: +(r.c.OffPoss / r.c.Minutes).toFixed(3), s, ...(is && r.epm ? { epm: { tot: place("tot", r.epm.tot), off: place("off", r.epm.off), def: place("def", r.epm.def), of: E.length, asOf: epmAsOf } } : {}) }];
  })) };
}
/** Where a rate would stand among this season's regulars. */
export function placeAmong(cuts: Cuts, k: MarkKey, x: number): number | null { const v = cuts[k]; if (!v || !Number.isFinite(x)) return null; const below = v.filter((y) => y < x).length, same = v.filter((y) => y === x).length, p = below + same / 2; return keep(def(k).low ? 100 - p : p); }

/** Counts from box scores, in this file's names. Possessions come from his own pace, since a box score has none. */
export interface Stretch { games: number; min: number; pts: number; reb: number; ast: number; stl: number; blk: number; to: number; fgm: number; fga: number; tpm: number; tpa: number; ftm: number; fta: number }
/** A stretch of games on the same scale as his season: the number to show and its percentile among this season's regulars, or null when he shot too little to say. */
export function stretchMark(cuts: Cuts, pace: number, k: MarkKey, g: Stretch): Mark | null {
  const c: C = { GamesPlayed: g.games, Minutes: g.min, OffPoss: g.min * pace, Points: g.pts, Rebounds: g.reb, Assists: g.ast, Steals: g.stl, Blocks: g.blk, Turnovers: g.to, FG2M: g.fgm - g.tpm, FG2A: g.fga - g.tpa, FG3M: g.tpm, FG3A: g.tpa, FTA: g.fta, FtPoints: g.ftm };
  const d = def(k), n = d.v(c); if (!Number.isFinite(n)) return null;
  const x = (d.r ?? d.v)(c), p = d.need && d.need[0](c) < d.need[1] * g.games ? null : placeAmong(cuts, k, x);
  return d.r && Number.isFinite(x) ? [round(n), p, round(x)] : [round(n), p];
}

const WHERE = "source='pbpstats' AND dataset='totals' AND split='player' AND phase='regular' AND entity_kind='player'";
/** Seasons a run works through while the past is being filled: each is about 500 players. After that only the current season changes, once a day. */
const PER_RUN = 9;
/** Works a season out again when its totals (or this season's EPM) have changed. */
export async function runSeasonMarks(env: { DB: D1Database }): Promise<{ seasons: string[] }> {
  const db = env.DB, E = "source='dunksandthrees' AND dataset='epm' AND entity_kind='player'";
  const [T, epm, had] = await Promise.all([
    db.prepare(`SELECT season, MAX(snapshot_id) snap, COUNT(*) n FROM stat_latest WHERE ${WHERE} GROUP BY season ORDER BY season DESC`).all<{ season: string; snap: number; n: number }>(),
    db.prepare(`SELECT l.season, MAX(l.snapshot_id) snap, MAX(s.source_as_of) d FROM stat_latest l LEFT JOIN snapshots s ON s.snapshot_id = l.snapshot_id WHERE l.${E.replace(/ AND /g, " AND l.")} GROUP BY l.season`).all<{ season: string; snap: number; d: string | null }>(),
    db.prepare("SELECT season, made_from FROM season_marks WHERE player_id = 0").all<{ season: string; made_from: string }>()]);
  const was = new Map(had.results.map((r) => [r.season, r.made_from])), of = new Map(epm.results.map((r) => [r.season, r])), from = (r: { season: string; snap: number; n: number }) => `${MARKS_V}/${r.snap}/${r.n}/${of.get(r.season)?.snap ?? 0}`;
  const todo = T.results.filter((r) => was.get(r.season) !== from(r)).slice(0, PER_RUN), done: string[] = [];
  for (const t of todo) {
    const [rows, ratings] = await Promise.all([
      db.prepare(`SELECT entity_id id, ${COUNTS.map((k) => `COALESCE(json_extract(vals,'$.${k}'),0) ${k}`).join(", ")} FROM stat_latest WHERE ${WHERE} AND season = ?`).bind(t.season).all<C & { id: number }>(),
      db.prepare(`SELECT entity_id id, vals FROM stat_latest WHERE ${E} AND season = ?`).bind(t.season).all<{ id: number; vals: string }>()]);
    const R = new Map(ratings.results.map((r) => [r.id, JSON.parse(r.vals)])), M = marksOf(rows.results.map((r) => { const e = R.get(r.id); return { id: r.id, c: r, epm: e && [e.tot, e.off, e.def].every(Number.isFinite) ? e : null }; }), of.get(t.season)?.d ?? "");
    const out = [[0, JSON.stringify(M.cuts)], ...[...M.players].map(([id, m]) => [id, JSON.stringify(m)])];
    await db.batch([db.prepare("DELETE FROM season_marks WHERE season = ?").bind(t.season), db.prepare("INSERT INTO season_marks(season, player_id, made_from, data) SELECT ?, value->>0, ?, value->>1 FROM json_each(?)").bind(t.season, from(t), JSON.stringify(out))]);
    done.push(t.season);
  }
  return { seasons: done };
}

/* ---------- teams ---------- */
/** The rows of a team's table by season. The numbers are `teamNumbers`', the places `placeOf`'s, so they are the ones used everywhere else. */
export const TEAM_MARKS = ["off", "def", "ts", "tp", "rimpct", "mid", "ast", "tov", "oreb", "ftr", "ots", "orimpct", "omid", "orim", "othrees", "blk", "otov", "dreb", "oftr", "rim", "shots100", "oshots100"] as const satisfies readonly (keyof TeamNums)[];
export type TeamKey = (typeof TEAM_MARKS)[number];
export interface TeamMarks { gp: number; /** teams in the league that season: 29 before 2004-05 */ of: number; /** [the number, its place, 1 = best] */ s: Partial<Record<TeamKey, [n: number, place: number]>> }
export function teamMarksOf(own: Map<number, Counts>, opp: Map<number, Counts>): Map<number, TeamMarks> {
  const N = new Map([...own].filter(([id, c]) => opp.has(id) && c.GamesPlayed > 0).map(([id, c]) => [id, teamNumbers(c, opp.get(id)!)])), all = [...N.values()];
  return new Map([...N].map(([id, n]) => [id, { gp: n.games, of: all.length, s: Object.fromEntries(TEAM_MARKS.filter((k) => Number.isFinite(n[k])).map((k) => [k, [round(n[k]), placeOf(all, n, k)]])) }]));
}
const LEAGUE = 29;
/** Raise it when a team's number changes, so every team season is worked out again without touching the players'. 2: assists as a share of points, not of made shots; true shooting in place of eFG% (Daston, Dec 29 2026: "I feel like we should only show TS% and not eFG%"). 3: shots per 100 possessions at both ends. */
export const TEAM_MARKS_V = 3;
export async function runTeamMarks(env: { DB: D1Database }): Promise<{ seasons: string[] }> {
  const db = env.DB, W = "source='pbpstats' AND dataset IN ('team_totals', ?) AND phase='regular' AND entity_kind='team' AND split IN ('team','opponent')";
  const [T, had] = await Promise.all([db.prepare(`SELECT season, MAX(snapshot_id) snap, COUNT(*) n FROM stat_latest WHERE ${W} GROUP BY season ORDER BY season DESC`).bind(PAST_TEAMS).all<{ season: string; snap: number; n: number }>(), db.prepare("SELECT season, MIN(made_from) made_from FROM team_marks GROUP BY season").all<{ season: string; made_from: string }>()]);
  const was = new Map(had.results.map((r) => [r.season, r.made_from])), done: string[] = [];
  for (const t of T.results) {
    const from = `t${TEAM_MARKS_V}/${t.snap}/${t.n}`; if (t.n < 2 * LEAGUE || was.get(t.season) === from) continue;
    const own = new Map<number, Counts>(), opp = new Map<number, Counts>(); // once a season is over its rows can be in both places: the finished one, read later, wins
    for (const r of (await db.prepare(`SELECT entity_id id, split, vals FROM stat_latest WHERE ${W} AND season = ? ORDER BY snapshot_id`).bind(PAST_TEAMS, t.season).all<{ id: number; split: string; vals: string }>()).results) (r.split === "team" ? own : opp).set(r.id, JSON.parse(r.vals));
    await db.batch([db.prepare("DELETE FROM team_marks WHERE season = ?").bind(t.season), db.prepare("INSERT INTO team_marks(season, team_id, made_from, data) SELECT ?, value->>0, ?, value->>1 FROM json_each(?)").bind(t.season, from, JSON.stringify([...teamMarksOf(own, opp)].map(([id, m]) => [id, JSON.stringify(m)])))]);
    done.push(t.season);
  }
  return { seasons: done };
}
