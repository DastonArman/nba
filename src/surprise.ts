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
/** Set by hand: in 469 games of 2026-27, 25% of finals are called a surprise. Under FAVORITE points we had no favorite, so nobody was upset. */
const FAVORITE = 3, UPSET = 10, OFF = 15, HUGE = 25;
const BLOWOUT = 20, FAR = 25, HEAVY = 10;
/**
 * How big a lead has to be before running away with it is a surprise, for the team ahead (home minus away `m`). `margin` = home minus away, as saved before tip.
 * An even game: 20. A favorite is supposed to win, so its win has to be 25 past what we expected (3% of games): "this doesnt feel unexpected tho" (Daston, Dec 28 2026, on a team favored by 4 that won by 21).
 * A team favored by about ten or more, never: "blowouts are unexpected if a team wanst favored by at least like 10ish points before the game" (his words, the same night).
 */
export function routAt(margin: number, m: number): { lead: number; favored: boolean } {
  const by = Math.sign(margin) === Math.sign(m) ? Math.round(Math.abs(margin)) : 0, favored = by >= FAVORITE;
  return { lead: by >= HEAVY ? Infinity : favored ? by + FAR : BLOWOUT, favored };
}

/** `margin` = home minus away, as saved before tip. It is rounded first, so the gap is one a reader could work out from whole numbers. */
export function surpriseOf(margin: number, g: Pick<LiveGame, "home" | "away">): Surprise {
  const e = Math.sign(margin) * Math.round(Math.abs(margin)), m = g.home.score - g.away.score, d = m - e, gap = Math.abs(d), better: S = d >= 0 ? "home" : "away", upset = Math.abs(e) >= FAVORITE && Math.sign(m) !== Math.sign(e);
  const more = !upset && (m > 0) === (d > 0);
  return { gap, better, big: more ? Math.abs(m) >= routAt(margin, m).lead : gap >= (upset ? UPSET : OFF), tag: upset ? (gap >= HUGE ? "Big upset" : "Upset") : more ? "Blowout" : "Closer than expected" };
}
export const surpriseWords = (s: Surprise, g: Pick<LiveGame, "home" | "away">) => `${nick(g[s.better])} ${s.gap} points better than expected`;

export interface Sorted<T> { /** biggest first */ big: { g: T; s: Surprise }[]; /** about as expected, furthest off first */ quiet: { g: T; s: Surprise }[]; /** no margin was saved: in time order */ rest: T[] }
export function bySurprise<T extends G>(games: T[], expected: Map<string, number>): Sorted<T> {
  const l = [...games].sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id)), has = l.filter((g) => expected.has(g.id)).map((g) => ({ g, s: surpriseOf(expected.get(g.id)!, g) })).sort((a, b) => b.s.gap - a.s.gap);
  return { big: has.filter((x) => x.s.big), quiet: has.filter((x) => !x.s.big), rest: l.filter((g) => !expected.has(g.id)) };
}
/** The first sentence of a written answer: the rest is one tap away. */
export const firstSentence = (t: string) => t.split(/(?<=[a-z0-9][.!?]["”]?)(?<!\b(?:Jr|Sr|St|vs|Dr)\.) (?=[A-Z])/)[0];
