/**
 * What a team's place among the 30 means, in words a new fan knows (Daston, Jan 1 2027: "See if we can apply this general learning to any other page", after Deanna couldn't tell what an EPM or a net rating of +9 is worth).
 * Places, never cut points in the rating: today's is adjusted for opponents and blowouts and runs about 2 points smaller than the plain net rating the history has.
 * Measured on 776 team seasons, 2000-01 to 2025-26 (`team_marks`, net rating): all 26 champions were among the top 8, 15 of them in the top 3, so the top 8 are contenders. The other two lines are
 * how the league works, not a measurement: sixteen teams make the playoffs, and the next few play for the last spots.
 */
export const TEAM_LEVELS: readonly [last: number, group: string, level: string][] = [[8, "Contenders", "Contender level"], [16, "Playoff level", "Playoff level"], [22, "Play-in level", "Play-in level"], [30, "Bottom of the league", "Bottom of the league"]];
/** 0 is the best level. */
export const teamLevel = (place: number): number => { const i = TEAM_LEVELS.findIndex(([last]) => place <= last); return i < 0 ? TEAM_LEVELS.length - 1 : i; };
