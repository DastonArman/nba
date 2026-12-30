/**
 * What every stat is called on a player's page and a team's page, and the sentence a tap on the name shows. One home: the lists on top, the table of both ends, the seasons and the stat picker all read it.
 * The rule (his pick "Short names", Dec 29 2026, after "I'm not in love with how you are making short names for all these and what they even mean"): name the stat itself, never a phrase about the
 * skill; one line at phone width; the same name on both pages when it is the same stat, and a different one when it isn't. Each name with a real choice was his own pick, one card at a time.
 */
import type { MarkKey, TeamKey } from "../stats/src/seasonmarks";
import { esc, opens } from "./ui";

export type Named = readonly [name: string, means: string];
/** The words over the two lists. */
export const HEADS = ["Strengths", "Weaknesses"] as const;
const OPP = (name: string) => `Opp. ${/^[A-Z][a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name}`, POSS = "Ranked per 75 possessions, about a star’s full night, so extra minutes don’t help him.";
const RIM = "Rim FG%", RIM_SHOTS = "Rim attempts", TWOS = "Non-rim 2P%", FTA = "FT attempts", SHOTS = "True shots";
/** Shooting, everywhere on the site: never eFG% beside it. */
export const TS = "TS%";

export const PLAYER = {
  pts: ["Points", `Points he scores. ${POSS}`], ts: [TS, "True shooting. What he makes of his shots, with threes and free throws counted. An average regular is near 58%."], self: ["% of points self-created", "The share of his points from made shots that came without a teammate’s assist. Free throws aren’t counted."],
  rimA: [RIM_SHOTS, `Shots he takes right at the basket, made or missed. ${POSS}`], rimP: [RIM, "The share of his shots right at the basket that go in."], midP: [TWOS, "The share of his other two-pointers that go in, inside the paint and outside it."],
  tp: ["3P%", "The share of his threes that go in."], tpa: ["3PA", `Threes he takes, made or missed. ${POSS}`], tpm: ["Threes made", `Threes he makes. ${POSS}`], fg: ["FG%", "The share of all his shots that go in."], fta: [FTA, `Free throws he takes, made or missed. ${POSS}`], ft: ["FT%", "The share of his free throws that go in."],
  reb: ["Rebounds", `Missed shots he grabs, at either end. ${POSS}`], oreb: ["Off. rebounds", `His own team’s misses he gets back. ${POSS}`], dreb: ["Def. rebounds", `The other team’s misses he grabs. ${POSS}`],
  ast: ["Assists", `Passes that led straight to a basket. ${POSS}`], tov: ["Turnovers", "The share of the plays he runs that end in a turnover, counting the shots he sets up for others. Fewer is better, so a high percentile means he rarely loses the ball."],
  load: ["Offensive load", "How much of the offense he runs: the share of plays where he shoots, sets up a shot or loses the ball. The biggest stars are near 55%."], made: ["Shots created", `Open shots he makes for teammates. An estimate from his box scores, by Ben Taylor’s formula. ${POSS}`],
  stl: ["Steals", `Times he takes the ball away. ${POSS}`], blk: ["Blocks", `Shots he blocks. ${POSS}`], min: ["Minutes", "Minutes he plays."],
} as const satisfies Record<MarkKey, Named>;

export const TEAM = {
  off: ["Offense", "Points scored per 100 possessions."], def: ["Defense", "Points given up per 100 possessions. Lower is better."],
  ts: [TS, "True shooting. What they make of their shots, with threes and free throws counted."], ots: [OPP(TS), "True shooting of their opponents, with threes and free throws counted. Lower is better."],
  tp: ["3P%", "The share of their threes that go in."], rimpct: [RIM, "The share of their shots right at the basket that go in."], rim: [RIM_SHOTS, "The share of their shots that come right at the basket."], mid: [TWOS, "The share of their other two-pointers that go in, inside the paint and outside it."],
  ast: ["% of points assisted", "The share of their points from made shots that came off a teammate’s assist. Free throws aren’t counted."], blk: ["Blocks", "The share of opponents’ two-pointers they block."],
  orimpct: [OPP(RIM), "The share of opponents’ shots right at the basket that go in. Lower is better."], orim: [OPP(RIM_SHOTS), "The share of opponents’ shots that come right at the basket. Lower is better."],
  omid: [OPP(TWOS), "The share of opponents’ other two-pointers that go in. Lower is better."], othrees: [OPP("3PA rate"), "The share of opponents’ shots that are threes. Lower is better."],
  tov: ["Turnovers", "The share of their plays that end in a turnover. Fewer is better."], otov: [OPP("turnovers"), "The share of opponents’ plays that end in a turnover. More is better."],
  oreb: ["Off. rebounds", "The share of their own misses they get back."], dreb: ["Def. rebounds", "The share of opponents’ misses they grab."],
  ftr: [FTA, "Free throws they take for every 100 shots."], oftr: [OPP(FTA), "Free throws opponents take for every 100 shots. Lower is better."],
  shots100: [SHOTS, "Shots they get for every 100 possessions. A trip to the line counts as about one."], oshots100: [OPP(SHOTS), "Shots opponents get for every 100 possessions. A trip to the line counts as about one. Lower is better."],
} as const satisfies Record<TeamKey, Named>;

/** The ratings that carry a name of their own, always called by it (Daston, Dec 29 2026: "I also want to more clearly mark DARKO or EPM or whatever as what they are (ie DARKO not "Overall" or something)"). Never "overall", "impact" or "one model" in its place. */
const EPM = "Points his team gains per 100 possessions with him instead of an average player", DPM = "An estimate of how many points per 100 possessions he adds right now, compared with an average player";
export const METRIC = {
  epm: ["EPM", `${EPM}. From Dunks & Threes.`], oepm: ["Off. EPM", `${EPM}, counting only offense. From Dunks & Threes.`], depm: ["Def. EPM", `${EPM}, counting only defense. From Dunks & Threes.`],
  darko: ["DARKO", `${DPM}.`], odarko: ["Off. DARKO", `${DPM}, counting only offense.`], ddarko: ["Def. DARKO", `${DPM}, counting only defense.`],
} as const satisfies Record<string, Named>;

/** A team's rating on the team rankings (src/ranklists.ts). Never plain "net rating": that is points scored minus points allowed with nothing taken out (`net` in teamnums.ts, used by Ask and the pregame read), and the two differ by about 2 points for the best teams. */
export const NET = ["Adj. net rating", "How many points better or worse a team is than an average team over one full game, about 100 possessions.", "Adjusted for how good the opponents were. Minutes after a game was already decided don’t count."] as const;

/** The table of both ends: one name for a row, and what it means at each end. */
export const ENDS: readonly (readonly [name: string, means: string, offense: TeamKey, defense: TeamKey])[] = [
  [TS, "True shooting. What a team makes of its shots, with threes and free throws counted. On defense: how low they hold opponents.", "ts", "ots"],
  [SHOTS, "Shots a team gets for every 100 possessions, a trip to the line counting as about one. Rebounds add them and turnovers take them away. On defense: how few they allow.", "shots100", "oshots100"],
  ["Turnovers", "The share of plays that end in a turnover. On offense, fewer is better. On defense: how many they force.", "tov", "otov"],
  ["Rebounds", "On offense: the share of their own misses they get back. On defense: the share of opponents’ misses they grab.", "oreb", "dreb"],
  [FTA, "Free throws taken for every 100 shots. On defense: how few they give up.", "ftr", "oftr"],
];

/** A name you can tap: the slide-up card says what it measures, and the real number when there is one. Safe HTML. */
export const nameTap = (x: Named, real = ""): string => opens("nmb", esc(x[0]), esc(x[0]), `<p>${esc(x[1])}</p>${real ? `<p><b>${esc(real)}</b></p>` : ""}`);
export const NAME_CSS = ".nmb{all:unset;box-sizing:border-box;cursor:pointer;flex:1;min-width:0;min-height:44px;display:flex;align-items:center;text-align:left;font-size:16px;line-height:1.25;color:var(--fg)}.nmb:active{opacity:.55}.nmb:focus-visible{outline:2px solid var(--fg);outline-offset:-2px;border-radius:6px}";

/** A center's rim defense (src/rim.ts): on his page, and the list's columns under two headings that say whose number it is (his pick "Opponents / His own", Dec 29 2026, after "The league table titles aren't clear tho"). */
const SITS = "Ranked by how much lower it is than when he sits.";
export const RIM_NAMES = {
  pts: ["Opp. rim points", `Points opponents score right at the basket with him on the floor, per 100 possessions. ${SITS}`], att: [`Opp. rim attempts`, `Shots opponents take right at the basket with him on the floor, per 100 possessions. ${SITS}`], fg: [OPP(RIM), `The share of opponents’ shots right at the basket that go in with him on the floor. ${SITS}`],
  blk: ["Rim shots blocked", "The share of opponents’ shots right at the basket he blocks."], foul: ["Rim fouls", "Shooting fouls he commits right at the basket, per 75 possessions. Fewer is better."],
} as const satisfies Record<"pts" | "att" | "fg" | "blk" | "foul", Named>;
