/**
 * The shot model (stats/src/shotmodel.ts) on the site: the shooting luck-adjusted score of one game, live or finished.
 * It only reads: the stats job keeps the running totals (`shot_totals`) and scores each finished game itself (`shot_games`), and a finished game always shows that saved score.
 */
import { playsOf } from "../stats/src/plays";
import { judge, readShots, type State, type Total } from "../stats/src/shotmodel";
import { SHOT_V, WEIGHTS } from "../stats/src/shotweights";
import type { HA, LuckScore } from "./livewhy";

/** The switch. Off: the site shows threes and free throws at season rates. Turning it on is Daston's call; raise REPORT_V in the same change so finished games follow. */
export const SHOT_MODEL = false;

/** What a game needs from the model. `totals` is null for a game older than the switch, `final` until the stats job has scored it. */
export interface ModelBase { totals: [string, Total][] | null; final: LuckScore | null }

const whole = (x: { home: number; away: number; sd: number }): LuckScore => ({ home: Math.round(x.home), away: Math.round(x.away), sd: Math.round(x.sd * 100) / 100 });
/** The stats job's own score of a finished game. */
export async function finalLuck(db: D1Database, id: string): Promise<LuckScore | null> {
  const r = await db.prepare("SELECT home, away, sd FROM shot_games WHERE event_id = ? AND v = ?").bind(id, SHOT_V).first<{ home: number; away: number; sd: number }>();
  return r ? whole(r) : null;
}
/** Everyone's totals as they stand now, for the players and the two teams of one game. Null when the stats job is still working through past games. */
export async function shotTotals(db: D1Database, who: string[], home: string, away: string, season: string): Promise<[string, Total][] | null> {
  const keys = [0, 1, 2, 3, 4].flatMap((k) => [`league:${k}`, ...who.map((p) => `${k}:${p}`)]).concat(`room0:${home}`, `room1:${home}`, `opp:${season}:${home}`, `opp:${season}:${away}`);
  const got = (await db.prepare("SELECT k, r, w, d FROM shot_totals WHERE k IN (SELECT value FROM json_each(?))").bind(JSON.stringify(keys)).all<{ k: string } & Total>()).results.map(({ k, ...t }): [string, Total] => [k, t]);
  return got.some(([k]) => k === "league:0") ? got : null;
}

/** One game's shots from ESPN's summary, ready to score as it stands or as it stood at a break. */
export function modelGame(j: any, totals: [string, Total][], g: { home: string; away: string; season: string; tip: string }): (real: Record<HA, number>, through?: number) => LuckScore {
  const plays = playsOf(j), st: State = new Map(totals), at = { home: g.home, away: g.away, season: g.season, day: Date.parse(g.tip) / 864e5 }, teams = [{ id: g.home, home: true }, { id: g.away, home: false }] as any;
  return (real, through = 99) => whole(judge(st, WEIGHTS, readShots({ teams, plays: plays.filter((p) => p.period <= through) }), at, real));
}
