/**
 * Every team number the site shows, in one place: chat (teamquery.ts), the pregame read (livepack.ts) and the daily brief (briefdata.ts) all read it, so a
 * rank can't differ between them. Until Dec 25 2026 the brief counted turnovers per 100 possessions and the others as a share of plays: 21 of 30 ranks disagreed.
 * Input: PBPStats season counts for the team, and for its opponents. Percents are 0-100. NaN where a count is missing.
 */
export type Counts = Record<string, number>;
const div = (a: number, b: number) => (b > 0 ? a / b : NaN), pc = (a: number, b: number) => 100 * div(a, b);
export const shotsOf = (x: Counts) => (x.FG2A ?? 0) + (x.FG3A ?? 0);
/** Plays = shots, trips to the line and turnovers. */
export const playsOf = (x: Counts) => shotsOf(x) + 0.44 * (x.FTA ?? 0) + (x.Turnovers ?? 0);
/** One team's own offense from its counts alone. */
const side = (x: Counts) => ({
  /** true shooting: points for every two possible from a shot, free throws counted */ ts: pc(x.Points ?? NaN, 2 * (shotsOf(x) + 0.44 * (x.FTA ?? 0))),
  efg: pc((x.FG2M ?? 0) + 1.5 * (x.FG3M ?? 0), shotsOf(x)), tov: pc(x.Turnovers ?? 0, playsOf(x)), ftr: pc(x.FTA ?? 0, shotsOf(x)),
  rim: pc(x.AtRimFGA ?? 0, shotsOf(x)), rimpct: pc(x.AtRimFGM ?? 0, x.AtRimFGA ?? 0), threes: pc(x.FG3A ?? 0, shotsOf(x)), tp: pc(x.FG3M ?? 0, x.FG3A ?? 0),
  mid: pc((x.ShortMidRangeFGM ?? 0) + (x.LongMidRangeFGM ?? 0), (x.ShortMidRangeFGA ?? 0) + (x.LongMidRangeFGA ?? 0)),
});
export function teamNumbers(own: Counts, opp: Counts) {
  const off = pc(own.Points, own.OffPoss), def = pc(own.OpponentPoints, own.DefPoss), me = side(own), them = side(opp);
  return { games: own.GamesPlayed, off, def, net: off - def, ...me,
    /** shots for every 100 possessions, a trip to the line counting as about one, and how many opponents get (Daston's pick, Dec 29 2026): who wins the battle of turnovers and rebounds */ shots100: pc(shotsOf(own) + 0.44 * (own.FTA ?? 0), own.OffPoss), oshots100: pc(shotsOf(opp) + 0.44 * (opp.FTA ?? 0), own.DefPoss),
    oreb: pc(own.OffRebounds, own.OffRebounds + opp.DefRebounds), dreb: pc(own.DefRebounds, own.DefRebounds + opp.OffRebounds), /** of every missed shot, at both ends */ reb: pc(own.OffRebounds + own.DefRebounds, own.OffRebounds + own.DefRebounds + opp.OffRebounds + opp.DefRebounds),
    tpa100: pc(own.FG3A, own.OffPoss), otpa100: pc(opp.FG3A, own.DefPoss),
    /** the share of its points from made shots that came off an assist (free throws left out, as in a player's self-created share), and of the opponents' twos it blocked */ ast: pc((own.PtsAssisted2s ?? NaN) + (own.PtsAssisted3s ?? NaN), 2 * (own.FG2M ?? 0) + 3 * (own.FG3M ?? 0)), blk: pc(own.Blocks ?? 0, opp.FG2A ?? 0),
    omid: them.mid, oefg: them.efg, ots: them.ts, otov: them.tov, oftr: them.ftr, orim: them.rim, orimpct: them.rimpct, othrees: them.threes, otp: them.tp };
}
export type TeamNums = ReturnType<typeof teamNumbers>;
/** Numbers where the lowest team is 1st. For everything else the highest is. */
const LOW_IS_FIRST = new Set<string>(["def", "tov", "oefg", "ots", "oftr", "orim", "orimpct", "othrees", "otp", "omid", "oshots100"]);
/** A team's place in the league, 1 = best. Every feature that ranks teams calls this. */
export const placeIn = (all: number[], v: number, highIsFirst: boolean) => 1 + all.filter((x) => Number.isFinite(x) && (highIsFirst ? x > v : x < v)).length;
/** Where a stretch of a team's games would stand among the other teams' seasons. */
export const placeAmongTeams = (others: TeamNums[], v: number, k: keyof TeamNums) => placeIn(others.map((t) => t[k]), v, !LOW_IS_FIRST.has(k));
export const placeOf = (all: TeamNums[], me: TeamNums, k: keyof TeamNums) => placeIn(all.map((t) => t[k]), me[k], !LOW_IS_FIRST.has(k));
