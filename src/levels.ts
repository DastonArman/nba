/**
 * How good an EPM or DARKO number is, in levels a fan knows (Daston, Jan 1 2027, after Deanna tried a career chart: she "wouldn't know what the absolute value of this means exactly, and what ranges are MVP vs All NBA vs All Star vs Strong Role Player vs Rotation Player").
 * DARKO's cut points come from who won what, 2022-23 to 2025-26, players with regular minutes (740 seasons): all four MVPs stood at 5.5 or more, 32 of the 48 seasons at 4 or more were All-NBA,
 * 78 of the 127 at 2.5 or more were All-Stars, and 1 of the 501 under 0.5 was. As many players reach each level every year (4 to 5, 11 to 14, 30 to 35), so a level means the same in each season.
 * EPM runs wider and is this season's only, so its levels are places: as many players on each as DARKO has. Awards say nothing about one end of the floor, so offense and defense have plain words that say what the colors say: the top ten, then the league in fifths.
 */
export const LEVELS = [["MVP", "MVP level"], ["All-NBA", "All-NBA level"], ["All-Star", "All-Star level"], ["Strong role", "Strong role player"], ["Rotation", "Rotation player"], ["Deep bench", "Deep bench"]] as const;
export const ENDS = [["Elite", "Elite"], ["Great", "Great"], ["Above average", "Above average"], ["Average", "Average"], ["Below average", "Below average"], ["Weak", "Weak"]] as const;
export type End = "all" | "off" | "def";
export const CUTS: Record<End, number[]> = { all: [5.5, 4, 2.5, 0.5, -1], off: [4, 1.5, 0.5, -0.2, -1.1], def: [2.2, 0.9, 0.3, -0.3, -0.9] };
/** The last place on each level of EPM. */
export const EPM_LAST = [5, 12, 32, 105, 185];
/** 0 is the best level. Judged on the number as it is printed, so "+5.5" is never under 5.5. */
export const levelOf = (v: number, end: End = "all"): number => { const r = Math.round(v * 10) / 10, i = CUTS[end].findIndex((c) => r >= c); return i < 0 ? CUTS[end].length : i; };
export const epmLevel = (place: number): number => { const i = EPM_LAST.findIndex((n) => place <= n); return i < 0 ? EPM_LAST.length : i; };
export const namesOf = (end: End) => (end === "all" ? LEVELS : ENDS);
