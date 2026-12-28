/**
 * The shot model (stats/src/shotskill.ts) on the site: the shooting luck-adjusted score of one game, live or finished.
 * It only reads: the stats job keeps what we believe about each player and team (`shot_beliefs`) and scores each finished game itself (`shot_luck`), and a finished game always shows that saved score.
 */
import { playsOf } from "../stats/src/plays";
import { known, RATINGS } from "../stats/src/skillrun";
import { LEAGUE, SKILL_V } from "../stats/src/shotleague";
import { judge, keysOf, night, readTries, type Now } from "../stats/src/shotskill";
import type { HA, LuckScore } from "./livewhy";

/** The switch, on since Dec 27 2026 (his card). Off: the site shows threes and free throws at season rates. Raise REPORT_V when flipping it, so finished games follow. */
export const SHOT_MODEL = true;

export type SavedBeliefs = { k: string; data: string }[];
/** What a game needs from the model. `known` is null for a game older than this model, `final` until the stats job has scored it. */
export interface ModelBase { known: SavedBeliefs | null; final: LuckScore | null }

const whole = (x: { home: number; away: number; sd: number }): LuckScore => ({ home: Math.round(x.home), away: Math.round(x.away), sd: Math.round(x.sd * 100) / 100 });
/** The stats job's own score of a finished game. */
export async function finalLuck(db: D1Database, id: string): Promise<LuckScore | null> {
  const r = await db.prepare("SELECT home, away, sd FROM shot_luck WHERE event_id = ? AND v = ?").bind(id, SKILL_V).first<{ home: number; away: number; sd: number }>();
  return r ? whole(r) : null;
}
/** What we believe right now about the players, the two teams and the building of one game. Null before the stats job has scored anything. */
export async function shotBeliefs(db: D1Database, who: string[], home: string, away: string): Promise<SavedBeliefs | null> {
  const got = (await db.prepare("SELECT k, data FROM shot_beliefs WHERE k IN (SELECT value FROM json_each(?))").bind(JSON.stringify([...keysOf(who, { home, away }), RATINGS])).all<{ k: string; data: string }>()).results;
  return got.some((r) => r.k === RATINGS) ? got : null;
}

/** One game's shots from ESPN's summary, ready to score as it stands (`now`), as it stood at a break (`through` a period), or finished (neither). */
export function modelGame(j: any, saved: SavedBeliefs, g: { home: string; away: string; season: string; tip: string }): (real: Record<HA, number>, through?: number, now?: Now) => LuckScore {
  const plays = playsOf(j), K = known(saved), at = { home: g.home, away: g.away, season: g.season, day: night(g.tip) }, teams = [{ id: g.home, home: true }, { id: g.away, home: false }] as any;
  return (real, through, now) => whole(judge(K, readTries({ teams, plays: through ? plays.filter((p) => p.period <= through) : plays }, LEAGUE), at, real, through ? { period: through, left: 0 } : now));
}
