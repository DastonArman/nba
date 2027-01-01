/**
 * How good an EPM or DARKO number is, in levels a fan knows (Daston, Jan 1 2027, after Deanna tried a career chart: she "wouldn't know what the absolute value of this means exactly, and what ranges are MVP vs All NBA vs All Star vs Strong Role Player vs Rotation Player").
 * DARKO's cut points come from who won what, 2022-23 to 2025-26, players with regular minutes (740 seasons): all four MVPs stood at 5.5 or more, 32 of the 48 seasons at 4 or more were All-NBA,
 * 78 of the 127 at 2.5 or more were All-Stars, and 1 of the 501 under 0.5 was. As many players reach each level every year (4 to 5, 11 to 14, 30 to 35), so a level means the same in each season.
 * EPM gets no award words: it counts this season alone, and for a few men the two would disagree by two levels on one page (3 of 257; Derrick White was #12 by EPM and a strong role player here). It keeps its place. Awards say nothing about one end of the floor, so offense and defense have plain words that say what the colors say: the top ten, then the league in fifths.
 */
/** Beside the graph, and in a sentence. Whole words in both, never "Strong role" (Daston, Jan 1 2027: "Don't just say "strong role" lol"). */
export const LEVELS = [["MVP", "MVP level"], ["All-NBA", "All-NBA level"], ["All-Star", "All-Star level"], ["Strong role player", "Strong role player"], ["Rotation player", "Rotation player"], ["Deep bench player", "Deep bench player"]] as const;
export const ENDS = [["Elite", "Elite"], ["Great", "Great"], ["Good", "Good"], ["Average", "Average"], ["Below average", "Below average"], ["Weak", "Weak"]] as const;
export type End = "all" | "off" | "def";
export const CUTS: Record<End, number[]> = { all: [5.5, 4, 2.5, 0.5, -1], off: [4, 1.5, 0.5, -0.2, -1.1], def: [2.2, 0.9, 0.3, -0.3, -0.9] };
/** 0 is the best level. Judged on the number as it is printed, so "+5.5" is never under 5.5. */
export const levelOf = (v: number, end: End = "all"): number => { const r = Math.round(v * 10) / 10, i = CUTS[end].findIndex((c) => r >= c); return i < 0 ? CUTS[end].length : i; };
export const namesOf = (end: End) => (end === "all" ? LEVELS : ENDS);

/** A percentile in the same words: 95 and up, then the league in fifths, the steps of the color behind it (his pick "1. Number and a word", Jan 1 2027). */
export const pctWord = (p: number): string => ENDS[p >= 95 ? 0 : 5 - Math.max(0, Math.min(4, Math.floor(p / 20)))][1];
/** Where a place at one end of the floor stands, in the words of the chart and the steps of the color behind it. */
export const endWord = (place: number, of: number): string => ENDS[place <= 10 ? 0 : 5 - Math.max(0, Math.min(4, Math.floor((100 * (of - place)) / Math.max(1, of - 1) / 20)))][1];

/**
 * One sentence on a whole career: the level he has kept, the one he used to have, or the last step up or down. Rules, never a model. `age` null: the season is named instead.
 * "Or better" is only said of a level worth keeping, and a man at his best now is never told what he was.
 */
export function careerTale(v: (number | null)[], seasons: { y: string; age: number | null }[], end: End): string {
  const S = seasons.flatMap((s, i) => (v[i] == null ? [] : [{ ...s, v: v[i]!, l: levelOf(v[i]!, end) }])), last = S.length - 1; if (last < 1) return "";
  const N = namesOf(end), L = S.map((s) => s.l), now = L[last], best = Math.min(...L), aged = S.every((s) => s.age != null), on = end === "all" ? "" : ` on ${end === "off" ? "offense" : "defense"}`;
  const low = (k: number) => (k < 3 && end === "all" ? N[k][1] : N[k][1].toLowerCase()), cap = (s: string) => `${s[0].toUpperCase()}${s.slice(1)}.`, since = (i: number) => (aged ? `since he was ${S[i].age}` : `since ${S[i].y}`);
  const from = (k: number) => { let i = last; while (i > 0 && L[i - 1] <= k) i--; return i; }, a = L.indexOf(best), z = L.lastIndexOf(best), solid = L.slice(a, z + 1).every((x) => x === best);
  // a man who sits on the line between two levels didn't drop (a fresh reader on Derrick White, Jan 1 2027: "his last four dots are nearly flat")
  const by = S.map((s) => s.v), near = CUTS[end][best] - 0.3; let edge = last; while (edge > 0 && by[edge - 1] >= near) edge--;
  if (end === "all" && best === now - 1 && by[last] >= near && last - edge >= 2) return cap(`around ${low(best)}${on} ${edge ? since(edge) : "his whole career"}`);
  if (best < now && (now - best > 1 || (solid && z - a >= 2))) return cap(`${low(best)}${on} ${!solid ? "at his best" : a === z ? (aged ? `at ${S[a].age}` : `in ${S[a].y}`) : `from ${aged ? `age ${S[a].age}` : S[a].y}\u00a0to\u00a0${aged ? S[z].age : S[z].y}`}, ${low(now)} now`);
  const r = from(now); if (best === now && r > 0 && r < last) return cap(`${low(now)}${on} ${since(r)}`);
  if (L.every((x) => x === now)) return cap(`${low(now)}${on} his whole career`);
  for (const k of [now, now + 1]) { const i = from(k); if (k > (end === "all" ? 4 : 2)) break; if (!i) return cap(`${low(k)} or better${on} his whole career`); if (last - i >= 2) return cap(`${low(k)} or better${on} ${since(i)}`); }
  let p = last; while (p > 0 && L[p] === now) p--; const was = L[p]; return cap(`${low(now)}${on} now, ${was > now ? "up" : "down"} from ${end === "all" && was > 2 ? "a " : ""}${low(was)}`);
}
