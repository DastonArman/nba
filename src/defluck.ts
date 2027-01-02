/**
 * Where a team's defense would rank if opponents had shot as usual. Daston's tap "Build it", Jan 1 2027, from how Thinking Basketball and Dunc'd On judge a defense. Rules, never a model. The only home of it.
 * It takes points allowed per 100 possessions as the rankings have them (`d` in src/rankings.ts) and takes out what the shot model calls luck in opponents' shots (`their` in src/records.ts, the same games and the same count
 * that Misleading records uses for both ends together, so the two pages agree). The league's own average is taken out first: "more than usual" means more than against the other teams.
 * TESTED Jan 1 2027 on 2023-24 to 2025-26, 90 team seasons cut after 33 games, real possessions: the luck part says nothing about the rest of the season (-.03 +/- .25 of it came back, against .66 of the rest of a defense).
 * The corrected number matched the other half of a season better than the raw one in all six odd and even splits; with the first 33 games against the rest it was better in one season (.70 against .59) and level in two.
 * Of the 9 teams this would have spoken about after 33 games, 8 finished nearer the corrected place. It can't tell an open three from a guarded one, so a page calls it our estimate, and never says what comes next.
 */
import { placeMark } from "./charts";

export interface DefIn { abbr: string; /** points allowed per 100 possessions */ d: number; /** possessions a game */ pace: number; /** points a game opponents scored above what their shots were worth */ their: number }
export interface DefLuck { /** place as played */ place: number; /** place without opponents' shooting luck */ fair: number; /** points a game it cost (above 0) or saved (below), against the average team */ pts: number; /** big enough to say on the page */ tells: boolean }

/** Places and points a game: under either, the luck is too small to change what a page says about a defense. Our choice; on Jan 1 2027 five teams were past both. */
const PLACES = 5, POINTS = 1.5;
export function defenseOf(teams: DefIn[]): Map<string, DefLuck> {
  if (teams.length !== 30 || teams.some((t) => ![t.d, t.pace, t.their].every(Number.isFinite) || !(t.pace > 0))) return new Map();
  const usual = teams.reduce((a, t) => a + t.their, 0) / 30, fair = (t: DefIn) => t.d - (100 * (t.their - usual)) / t.pace, place = (f: (t: DefIn) => number, t: DefIn) => 1 + teams.filter((u) => f(u) < f(t)).length;
  return new Map(teams.map((t) => { const a = place((x) => x.d, t), b = place(fair, t), pts = t.their - usual; return [t.abbr, { place: a, fair: b, pts, tells: Math.abs(a - b) >= PLACES && Math.abs(pts) >= POINTS && a > b === pts > 0 }]; }));
}
/** "Usual" is the shot model's: what those shooters make from those spots. */
export const luckWhy = (x: DefLuck): string => { const n = Math.round(Math.abs(x.pts)); return `Opponents have shot ${x.pts > 0 ? "better" : "worse"} than they usually do, worth about ${n}\u00a0point${n === 1 ? "" : "s"} a\u00a0game.`; };
/** What stands in the Defense box under the place as played (his pick "2. In the Defense box", Jan 1 2027, over a row with a verdict, which was recommended): the place and what it is, no sentence. */
export const luckMark = (x: DefLuck): string => `<span class="dt">${placeMark(x.fair)}<small>our estimate without shooting luck</small></span>`;
/** Why, at the end of the card a tap on the box opens. */
export const luckCard = (x: DefLuck): string => `<p><b>#${x.fair} without shooting luck.</b> ${luckWhy(x)} It’s an estimate: we can’t see how well a shot was guarded.</p>`;
export const LUCK_CSS = `.era .eend{display:flex;flex-direction:column;align-items:flex-start}.era .eend .dt{align-self:stretch;margin-top:10px;padding-top:10px;border-top:1px solid var(--line);font-weight:400}.era .dt .pl{font-size:16px;min-width:44px;padding:5px 7px;border-radius:7px}.era .dt small{margin-top:5px}`;
