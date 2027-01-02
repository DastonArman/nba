/**
 * Where a team's defense would rank if opponents had shot as usual. Daston's tap "Build it", Jan 1 2027, from how Thinking Basketball and Dunc'd On judge a defense. Rules, never a model. The only home of it.
 * It takes points allowed per 100 possessions as the rankings have them (`d` in src/rankings.ts) and takes out what the shot model calls luck in opponents' shots (`their` in src/records.ts, the same games and the same count
 * that Misleading records uses for both ends together, so the two pages agree). The league's own average is taken out first: "more than usual" means more than against the other teams.
 * TESTED Jan 1 2027 on 2023-24 to 2025-26, 90 team seasons cut after 33 games, real possessions: the luck part says nothing about the rest of the season (-.03 +/- .25 of it came back, against .66 of the rest of a defense).
 * The corrected number matched the other half of a season better than the raw one in all six odd and even splits; with the first 33 games against the rest it was better in one season (.70 against .59) and level in two.
 * Of the 9 teams this would have spoken about after 33 games, 8 finished nearer the corrected place. It can't tell an open three from a guarded one, so a page calls it our estimate, and never says what comes next.
 */
import { placeMark } from "./charts";
import { opens } from "./ui";

export interface DefIn { abbr: string; /** points allowed per 100 possessions */ d: number; /** possessions a game */ pace: number; /** points a game opponents scored above what their shots were worth */ their: number }
export interface DefLuck { /** place as played */ place: number; /** place without opponents' shooting luck */ fair: number; /** points a game it cost (above 0) or saved (below), against the average team */ pts: number; /** big enough to say on the page */ tells: boolean }

/** Places and points a game: under either, the luck is too small to change what a page says about a defense. Our choice; on Jan 1 2027 five teams were past both. */
const PLACES = 5, POINTS = 1.5;
export function defenseOf(teams: DefIn[]): Map<string, DefLuck> {
  if (teams.length !== 30 || teams.some((t) => ![t.d, t.pace, t.their].every(Number.isFinite) || !(t.pace > 0))) return new Map();
  const usual = teams.reduce((a, t) => a + t.their, 0) / 30, fair = (t: DefIn) => t.d - (100 * (t.their - usual)) / t.pace, place = (f: (t: DefIn) => number, t: DefIn) => 1 + teams.filter((u) => f(u) < f(t)).length;
  return new Map(teams.map((t) => { const a = place((x) => x.d, t), b = place(fair, t), pts = t.their - usual; return [t.abbr, { place: a, fair: b, pts, tells: Math.abs(a - b) >= PLACES && Math.abs(pts) >= POINTS && a > b === pts > 0 }]; }));
}
/** The verdict. A defense that stays among the worst third isn't called good, and one that was never good isn't called worse than good. */
export const luckTitle = (x: DefLuck): string => (x.pts > 0 ? (x.fair <= 18 ? "Their defense is better than it looks" : "Their defense isn’t as bad as it looks") : x.place <= 12 ? "Their defense isn’t as good as it looks" : "Their defense is worse than it looks");
/** "Usual" is the shot model's: what those shooters make from those spots. */
export const luckWhy = (x: DefLuck): string => { const n = Math.round(Math.abs(x.pts)); return `Opponents have shot ${x.pts > 0 ? "better" : "worse"} than they usually do, worth about ${n}\u00a0point${n === 1 ? "" : "s"} a\u00a0game.`; };
/** The row under Offense and Defense on a team's page, only for a team it `tells` something about. A tap says how it is worked out. `through` is the last night counted ("Dec 31"), `n` the team's nickname, safe HTML. */
export const luckRow = (x: DefLuck, n: string, through: string): string => opens("ds", `<span><b>${luckTitle(x)}</b><small>${luckWhy(x)}</small></span><span class="n">${placeMark(x.fair)}<small>our estimate without shooting luck</small></span>`, "Without shooting luck",
  `<p>We compare every shot against the ${n} with how often that shooter usually makes it from there. Without the difference, their defense would be #${x.fair} of 30, not #${x.place}.</p><p>It’s an estimate, because we can’t see how well a shot was guarded. Games through ${through}.</p>`);
export const LUCK_CSS = `.era .ds{all:unset;box-sizing:border-box;cursor:pointer;touch-action:manipulation;display:flex;align-items:center;gap:12px;width:100%;margin-top:8px;padding:12px 10px;border-radius:12px;background:#fff}.era .ds:active{opacity:.55}.era .ds:focus-visible{outline:2px solid var(--fg);outline-offset:2px}.ds>span:first-child{flex:1;min-width:0}.ds b:not(.pl){display:block;font-size:18px;font-weight:700;line-height:1.25;text-wrap:balance}.era .ds small{margin-top:4px;text-wrap:pretty}.ds .n{flex:none;width:98px;text-align:center}.ds .pl{display:inline-block;font-size:22px;min-width:58px;padding:10px 7px}.ds .pl:not([style]){background:var(--pale)}.era .ds .n small{line-height:1.2;margin-top:5px}
@media (max-width:359px){.era .ds{display:block}.ds .n{display:flex;align-items:center;gap:10px;width:auto;margin-top:10px;text-align:left}.era .ds .n small{margin:0}}`;
