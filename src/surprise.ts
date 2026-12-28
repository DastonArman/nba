/**
 * Last night's games by surprise: how far each landed from the margin we expected before tip. The page does the comparing (Daston, Dec 27 2026, on a list that printed our
 * expected margin beside the result: "too much work"): a surprise opens with one verdict, and a game that went about as expected is only a quiet score. His pick, round 2 of the mocks.
 * The margin is the one saved before tip (`outlooks` in src/picks.ts reads it, src/pregame.ts saves it). Never work one out afterwards: a night without any keeps its plain list.
 */
import type { LiveGame } from "./live";
import { nick } from "./rows";

type G = Pick<LiveGame, "id" | "start" | "home" | "away">;
type S = "home" | "away";
export interface Surprise { /** points between the result and our estimate */ gap: number; /** who did better than we expected: not always the winner */ better: S; big: boolean; tag: "Big upset" | "Upset" | "Blowout" | "Closer than expected" }
/** Set by hand: in 469 games of 2026-27, 31% of finals are called a surprise. Under FAVORITE points we had no favorite, so nobody was upset. */
const FAVORITE = 3, UPSET = 10, OFF = 15, HUGE = 25;
/** A lead this big is a blowout. It is only a surprise when that team wasn't a big favorite: "blowouts are unexpected if a team wanst favored by at least like 10ish points before the game" (Daston, Dec 28 2026). */
export const BLOWOUT = 20;
const HEAVY = 10;
/** Whether the team ahead (home minus away `m`) was favored by about ten or more. `margin` = home minus away, as saved before tip. */
export const heavyFavorite = (margin: number, m: number) => Math.sign(margin) === Math.sign(m) && Math.round(Math.abs(margin)) >= HEAVY;

/** `margin` = home minus away, as saved before tip. It is rounded first, so the gap is one a reader could work out from whole numbers. */
export function surpriseOf(margin: number, g: Pick<LiveGame, "home" | "away">): Surprise {
  const e = Math.sign(margin) * Math.round(Math.abs(margin)), m = g.home.score - g.away.score, d = m - e, gap = Math.abs(d), better: S = d >= 0 ? "home" : "away", upset = Math.abs(e) >= FAVORITE && Math.sign(m) !== Math.sign(e);
  const more = !upset && (m > 0) === (d > 0);
  return { gap, better, big: more ? Math.abs(m) >= BLOWOUT && !heavyFavorite(margin, m) : gap >= (upset ? UPSET : OFF), tag: upset ? (gap >= HUGE ? "Big upset" : "Upset") : more ? "Blowout" : "Closer than expected" };
}
export const surpriseWords = (s: Surprise, g: Pick<LiveGame, "home" | "away">) => `${nick(g[s.better])} ${s.gap} points better than expected`;

export interface Sorted<T> { /** biggest first */ big: { g: T; s: Surprise }[]; /** about as expected, furthest off first */ quiet: { g: T; s: Surprise }[]; /** no margin was saved: in time order */ rest: T[] }
export function bySurprise<T extends G>(games: T[], expected: Map<string, number>): Sorted<T> {
  const l = [...games].sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id)), has = l.filter((g) => expected.has(g.id)).map((g) => ({ g, s: surpriseOf(expected.get(g.id)!, g) })).sort((a, b) => b.s.gap - a.s.gap);
  return { big: has.filter((x) => x.s.big), quiet: has.filter((x) => !x.s.big), rest: l.filter((g) => !expected.has(g.id)) };
}
/** The first sentence of a written answer: the rest is one tap away. */
export const firstSentence = (t: string) => t.split(/(?<=[a-z0-9][.!?]["”]?)(?<!\b(?:Jr|Sr|St|vs|Dr)\.) (?=[A-Z])/)[0];
