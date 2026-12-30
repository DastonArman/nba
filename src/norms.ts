/**
 * Whether a team's number in a game is high, low or normal for an NBA game: the one home of that question.
 * Daston, Dec 29 2026: "I generally want someone to see numbers in context and be able to interpret them as high or low or normal or whatever without needing to see a hundred examples of that number before".
 * His pick the same day, "Color the unusual ones": only the best and the worst fifth get a color, so plain means normal. Bold still says which of the two teams has the better number.
 *
 * The yardstick is every team in every regular-season game so far this season that ended in regulation, added up by the cron (`normsTick`, kb_report key `norms:latest`).
 * During a game a count is first turned into the full game it points to. The swing around the pace shrinks as a game goes on, so the gap to it is divided by the root of the share played; a percentage's gap is multiplied by it.
 * Nothing has a color before halftime. Measured on 464 games, both teams, 13 stats (Dec 29 2026): a number in the best or worst fifth finished on that side of normal about 7 times in 10 after six minutes, 8 in 10 after a quarter
 * and 9 in 10 at halftime. Measure again before moving `FROM`.
 */
import type { Kind } from "./breaks";
import type { Env } from "./ingest";
import type { GameReport } from "./gamereport";
import type { LiveGame, TeamLine } from "./live";

export const NORMS_V = 1;
const KEY = "norms:latest", MIN_GAMES = 100, /** the share of a game that has to be played */ FROM = 0.5, REGULATION = 2880;
type S = "away" | "home";
/** `tm` this team, `op` the other one, `g` the whole game. Null when ESPN didn't send what it takes. */
type G = Pick<LiveGame, "teams" | "points" | "second" | "how">;
const at = (k: "rim" | "paint" | "mid") => (g: G, s: S) => (g.points ? 2 * g.points[s][k].m : null), t = (f: (tm: TeamLine, op: TeamLine) => number) => (g: G, s: S) => f(g.teams![s], g.teams![s === "home" ? "away" : "home"]);
const how = (k: Kind) => (g: G, s: S) => g.how?.[s][k].pts ?? null;
const STATS = {
  rim: at("rim"), paint: at("paint"), mid: at("mid"), rest: (g: G, s: S) => (g.points ? 2 * (g.points[s].paint.m + g.points[s].mid.m) : null), twos: t((a) => 2 * (a.fgm - a.tpm)), three: t((a) => 3 * a.tpm), ft: t((a) => a.ftm),
  ts: t((a) => { const n = a.fga + 0.44 * a.fta; return n ? (50 * (2 * a.fgm + a.tpm + a.ftm)) / n : 0; }), orb: t((a, b) => (a.oreb + b.dreb ? (100 * a.oreb) / (a.oreb + b.dreb) : 0)), reb: t((a) => a.oreb + a.dreb), ast: t((a) => a.ast), to: t((a) => a.to), stk: t((a) => a.stl + a.blk),
  offTo: t((a) => a.offTo), second: (g: G, s: S) => g.second?.[s] ?? null, pf: t((a) => a.pf), half: how("half"), fast: how("fast"), put: how("put"),
} satisfies Record<string, (g: G, s: S) => number | null>;
export type NormKey = keyof typeof STATS;
export const NORM_KEYS = Object.keys(STATS) as NormKey[];
/** Fewer is better. */
const LOW = new Set<NormKey>(["to", "pf"]), /** a percentage, not a count */ SHARE = new Set<NormKey>(["ts", "orb"]);

/** How often each number has come up, lowest first. */
export type Counted = [value: number, times: number][];
export interface Norms { sig: string; season: string; /** the last night in it */ through: string; games: number; s: Partial<Record<NormKey, Counted>> }
/** Every team's number in these games. Overtime games are left out: five more minutes is not a better night. */
export function countUp(games: G[]): Pick<Norms, "games" | "s"> {
  const s: Norms["s"] = {};
  for (const k of NORM_KEYS) {
    const n = new Map<number, number>(); for (const g of games) for (const side of ["away", "home"] as const) { const x = STATS[k](g, side); if (x !== null && Number.isFinite(x)) n.set(Math.round(x), (n.get(Math.round(x)) ?? 0) + 1); }
    if ([...n.values()].reduce((a, b) => a + b, 0) >= 2 * MIN_GAMES) s[k] = [...n].sort((a, b) => a[0] - b[0]);
  }
  return { games: games.length, s };
}
const mean = (c: Counted) => c.reduce((a, [v, n]) => a + v * n, 0) / c.reduce((a, [, n]) => a + n, 0);
/** What a team usually finishes a game with. */
export const usual = (n: Norms | null, k: NormKey): number | null => (n?.s[k] ? Math.round(mean(n.s[k]!)) : null);

/** The share of a regulation game played: more than 1 in overtime. */
export function played(g: Pick<LiveGame, "state" | "period" | "clock">): number {
  const m = /^(\d+):(\d+)/.exec(g.clock ?? ""), left = g.state === "post" ? 0 : m ? +m[1] * 60 + +m[2] : parseFloat(g.clock) || 0, p = g.period || (g.state === "post" ? 4 : 0);
  return p < 1 ? 0 : (p <= 4 ? p * 720 - left : REGULATION + (p - 4) * 300 - left) / REGULATION;
}
/** Where a number stands among the season's games, 0 to 100, 100 always the best. Null before halftime and while the season is too young to say. */
export function standing(n: Norms | null, g: Pick<LiveGame, "state" | "period" | "clock">, k: NormKey, x: number): number | null {
  const c = n?.s[k], f = played(g); if (!c || f < FROM - 1e-9) return null;
  const m = mean(c), q = f === 1 ? Math.round(x) : SHARE.has(k) ? m + (x - m) * Math.sqrt(Math.min(1, f)) : m + (x - m * f) / Math.sqrt(f); let below = 0, same = 0, all = 0;
  for (const [v, times] of c) { all += times; if (v < q - 0.5) below += times; else if (v <= q + 0.5) same += times; }
  const p = (100 * (below + same / 2)) / all; return LOW.has(k) ? 100 - p : p;
}
/**
 * How far apart two teams usually end a game in each stat: the spread (SD) of home minus away, measured on 470 regular-season games of 2026-27 that ended in regulation (Dec 30 2026; the whole study is nba-kb/game-tabs/logic/gaps.md
 * in the project files). Measured on the gap itself, because the two teams of a game move together in fouls, free throws and shots at the rim. It hardly changes over a season, so it is written here; measure again each fall.
 * `twos` alone is not measured: it is the rim and the rest put together, and shows only when ESPN sends no spots.
 */
export const GAP: Record<NormKey, number> = { rim: 11.8, rest: 9.9, paint: 6.9, mid: 6.3, twos: 15.4, three: 15.9, ft: 7.6, half: 15.1, fast: 9.6, put: 4.6, to: 5.0, offTo: 8.8, orb: 10.7, second: 8.5, ts: 8.6, reb: 9.3, ast: 7.0, stk: 5.1, pf: 5.0 };
const /** a gap about 1 game in 20 has: the end of a bar */ END = 1.96, /** the biggest fifth of all gaps */ CLEAR = 1.28, /** under six minutes a gap says nothing yet */ SOON = 0.125;
/**
 * The gap between two teams in one stat, against that gap in every game this season at the same point of a game. `at` is where a dot sits: 0 = the visitor far better, 0.5 = even, 1 = home far better.
 * `clear` names the team when the gap is in the biggest fifth, from halftime on. Null in the first six minutes. The gap grows with the root of the share played (after 1, 2 and 3 quarters it was 0.44 to 0.51, 0.67 to 0.73 and 0.83 to 0.91 of the final one).
 * An early gap in the biggest fifth ends on the same side about 7 times in 10 after six minutes, 8 after a quarter, 9 at halftime: so it leans early and takes a color late.
 */
export function leanOf(g: Pick<LiveGame, "state" | "period" | "clock">, k: NormKey, away: number, home: number): { at: number; clear: S | null } | null {
  const f = played(g); if (f < SOON) return null;
  const z = ((home - away) * (LOW.has(k) ? -1 : 1)) / (GAP[k] * (SHARE.has(k) ? 1 / Math.sqrt(Math.min(1, f)) : Math.sqrt(f)));
  return { at: 0.5 + Math.max(-1, Math.min(1, z / END)) / 2, clear: f >= FROM - 1e-9 && Math.abs(z) >= CLEAR ? (z > 0 ? "home" : "away") : null };
}

const saved = async (env: Env): Promise<Norms | null> => { const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(); return r ? JSON.parse(r.value) : null; };
/** Cron, every ten minutes: counts the season again when a game has been saved. */
export async function normsTick(env: Env, season: string, now = new Date()): Promise<boolean> {
  if (now.getUTCMinutes() % 10 !== 4) return false;
  const W = "status='ok' AND season=? AND phase='regular'", r = await env.DB.prepare(`SELECT COUNT(*) n, MAX(saved_at) at, MAX(night) night FROM game_reports WHERE ${W}`).bind(season).first<{ n: number; at: number | null; night: string | null }>();
  const sig = `${NORMS_V}:${season}:${r?.n ?? 0}:${r?.at ?? 0}`; if (!r?.night || r.n < MIN_GAMES || (await saved(env))?.sig === sig) return false;
  const rows = (await env.DB.prepare(`SELECT json_object('teams',json_extract(facts,'$.teams'),'points',json_extract(facts,'$.points'),'second',json_extract(facts,'$.second'),'how',json_extract(facts,'$.how')) f FROM game_reports WHERE ${W} AND json_extract(facts,'$.period') <= 4`).bind(season).all<{ f: string }>()).results;
  const c = countUp(rows.map((x) => JSON.parse(x.f) as GameReport).filter((x) => x.teams)); if (c.games < MIN_GAMES) return false;
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify({ sig, season, through: r.night, ...c } satisfies Norms)).run();
  return true;
}
/** This season's yardstick, or null until there are enough games. A game from another season isn't measured against this one. */
export async function readNorms(env: Env, season: string): Promise<Norms | null> { const r = await saved(env); return r && r.season === season ? r : null; }
