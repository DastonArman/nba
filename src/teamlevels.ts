/**
 * What a team's place among the 30 means, in words a new fan knows (Daston, Jan 1 2027: "See if we can apply this general learning to any other page", after Deanna couldn't tell what an EPM or a net rating of +9 is worth).
 * Places, never cut points in the rating: today's is adjusted for opponents and blowouts and runs about 2 points smaller than the plain net rating the history has.
 * Measured on 776 team seasons, 2000-01 to 2025-26 (`team_marks`, net rating): all 26 champions were among the top 8, 15 of them in the top 3, so the top 8 are contenders. The other two lines are
 * how the league works, not a measurement: sixteen teams make the playoffs, and the next few play for the last spots.
 */
import { ratingBox } from "./posterpage";
export const TEAM_LEVELS: readonly [last: number, onScale: string, level: string][] = [[8, "Contender", "Contender level"], [16, "Playoff", "Playoff level"], [22, "Play-in", "Play-in level"], [30, "Bottom of the league", "Bottom of the league"]];
/** 0 is the best level. */
export const teamLevel = (place: number): number => { const i = TEAM_LEVELS.findIndex(([last]) => place <= last); return i < 0 ? TEAM_LEVELS.length - 1 : i; };

/** One end of the floor in words: the league in fifths, the same steps as the colors, so #13 to #18 is average here as in the headlines (src/insights.ts). */
export const teamEnd = (place: number): string => ["Great", "Good", "Average", "Below average", "Weak"][Math.min(4, Math.floor((place - 1) / 6))];
/** The four levels as one bar, as wide as the teams in each, with a mark where this team stands. The title beside the place already says "level"; the last one is never "Bottom" alone: he found short names unclear on the DARKO graph (Jan 1 2027). */
function scale(place: number): string {
  const at = teamLevel(place), wide = (i: number) => TEAM_LEVELS[i][0] - (TEAM_LEVELS[i - 1]?.[0] ?? 0);
  return `<div class="lad" aria-hidden="true"><div>${TEAM_LEVELS.map(([, w], i) => `<span${i === at ? ' class="on"' : ""} style="flex:${wide(i)}">${w}</span>`).join("")}</div><u style="left:${((100 * (place - 0.5)) / 30).toFixed(1)}%"></u></div>`;
}
/** What a team's page opens with: its place and level on the scale, then offense and defense inside it (his pick "2. With a scale", Jan 1 2027, over the box alone). */
export const teamBox = (rows: Parameters<typeof ratingBox>[0], /** what shooting luck did to the defense (`luckMark` in src/defluck.ts) */ luck = ""): string => ratingBox(rows, 30, { title: "How good they are", overall: [TEAM_LEVELS[teamLevel(rows[0][0])][2], "of 30 teams so far"], end: teamEnd, scale: scale(rows[0][0]), def: luck });
export const TEAM_BOX_CSS = `.era .lad{display:block;position:relative;margin-top:20px}.era .lad>div{display:flex;gap:3px}.lad span{flex-basis:0!important;min-width:0;padding-top:16px;overflow-wrap:normal;font-size:14px;line-height:1.3;color:var(--mut);background:linear-gradient(#cfd5de,#cfd5de) 0 0/100% 10px no-repeat}.lad .on{font-weight:600;color:var(--fg);background-image:linear-gradient(#f5a469,#f5a469)}.lad u{position:absolute;top:-5px;width:6px;height:20px;margin-left:-3px;border-radius:3px;background:var(--fg);box-shadow:0 0 0 2px var(--pale)}@media (max-width:359px){.lad span{letter-spacing:-.04em}}`;
