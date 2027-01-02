/**
 * Words for how good a number is, where a place or a percentile needs one, and the sentence over a career's DARKO line.
 * EPM IS THE ONE VERDICT ON A PLAYER'S PAGE (Daston's pick "2. EPM is the only verdict", Jan 2 2027, after "Steph, is 2 on EPM but only all star level DARKO so something feels off here"). EPM goes mostly by this season and DARKO also counts the ones before, so for
 * 12 of EPM's 25 best the two places were 10 or more apart. For one day DARKO's line stood on levels (MVP, All-NBA, All-Star...) and read as a second verdict. Now it compares a man only with himself: no level, no place, no "average player".
 */
export const ENDS = ["Elite", "Great", "Good", "Average", "Below average", "Weak"] as const;
/** A percentile in the same words: 95 and up, then the league in fifths, the steps of the color behind it (his pick "1. Number and a word", Jan 1 2027). */
export const pctWord = (p: number): string => ENDS[p >= 95 ? 0 : 5 - Math.max(0, Math.min(4, Math.floor(p / 20)))];
/** Where a place at one end of the floor stands, in the words of the chart and the steps of the color behind it. */
export const endWord = (place: number, of: number): string => ENDS[place <= 10 ? 0 : 5 - Math.max(0, Math.min(4, Math.floor((100 * (of - place)) / Math.max(1, of - 1) / 20)))];

/** Under this many points two seasons are the same. */
const SAME = 0.3;
/**
 * One sentence on a whole career, in which he is compared with nobody but himself: when he was at his best, and how this season compares with the last one. Rules, never a model. `age` null: the season is named instead.
 * Nothing about last season when he missed it, and nothing about now when this season has no number.
 */
export function careerTale(v: (number | null)[], seasons: { y: string; age: number | null }[], side: "" | "offense" | "defense" = ""): string {
  const S = seasons.flatMap((s, i) => (v[i] == null ? [] : [{ ...s, i, v: v[i]! }])), last = S.length - 1; if (last < 1) return "";
  const now = S[last], was = S[last - 1], best = S.reduce((a, b) => (b.v > a.v ? b : a)), on = side && ` on ${side}`, when = (s: (typeof S)[number]) => (seasons.every((x) => x.age != null) ? `at ${s.age}` : `in ${s.y}`);
  const fresh = now.i === seasons.length - 1, next = fresh && +now.y.slice(0, 4) - +was.y.slice(0, 4) === 1, d = now.v - was.v, size = Math.abs(d) < 1 ? "a little" : "a lot", than = Math.abs(d) < SAME ? "About the same as last season." : `${d > 0 ? "Up" : "Down"} ${size} from last season.`;
  if (!fresh) return `At his best${on} ${when(best)}.`;
  if (best === now) return `At his best${on} now.${next && d >= SAME ? ` ${than}` : ""}`;
  if (best.v - now.v < SAME) return `As good${on} as he has ever been.`;
  return best === was && next ? `Down ${size}${on} from last season, his best.` : `At his best${on} ${when(best)}.${next ? ` ${than}` : ""}`;
}
