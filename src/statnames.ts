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
/** What a rate is, said in the card of every stat ranked that way. */
const POSS = "Ranked as if everyone played 75 possessions, about a star’s full night, so extra minutes don’t help him.";
const OPP = (name: string) => `Opp. ${/^[A-Z][a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name}`;
const RIM = "Rim FG%", RIM_SHOTS = "Rim attempts", TWOS = "Non-rim 2P%", FTA = "FT attempts", SHOTS = "True shots";
/** Shooting, everywhere on the site: never eFG% beside it. */
export const TS = "TS%";

export const PLAYER = {
  pts: ["Points", `Points he scores. ${POSS}`], ts: [TS, "Short for true shooting. How well he shoots, counting that a three is worth more than a two and that free throws are points too. An average regular is near 58%."], self: ["% of points self-created", "How much of his scoring he gets by himself: the share of his points from made shots that came without a teammate’s assist. Free throws aren’t counted."],
  rimA: [RIM_SHOTS, `Layups, dunks and other shots right at the basket, made or missed. ${POSS}`], rimP: [RIM, "How often he scores on layups, dunks and other shots right at the basket."], midP: [TWOS, "How often his two-pointers go in when they aren’t right at the basket, like floaters and mid-range jumpers."],
  tp: ["3P%", "How often his threes go in."], tpa: ["3PA", `Threes he takes, made or missed. ${POSS}`], tpm: ["Threes made", `Threes he makes. ${POSS}`], fg: ["FG%", "How often his shots go in, twos and threes together. Free throws aren’t counted."], fta: [FTA, `Free throws he takes, made or missed. A high number means he gets fouled a lot. ${POSS}`], ft: ["FT%", "How often his free throws go in."],
  reb: ["Rebounds", `Missed shots he grabs, at either end. ${POSS}`], oreb: ["Off. rebounds", `His own team’s misses he gets back. ${POSS}`], dreb: ["Def. rebounds", `The other team’s misses he grabs. ${POSS}`],
  ast: ["Assists", `Passes that led straight to a basket. ${POSS}`], tov: ["Turnovers", "How often he loses the ball, out of all the plays he runs, shots he sets up for others included. Fewer is better, so a high percentile means he rarely loses it."],
  load: ["Offensive load", "How much of the offense runs through him: the share of plays where he shoots, sets up a shot or loses the ball. The biggest stars are near 55%."], made: ["Shots created", `Good shots he gets for teammates, whether they go in or not. An estimate from his box scores, by Ben Taylor’s formula. ${POSS}`],
  stl: ["Steals", `Times he takes the ball away. ${POSS}`], blk: ["Blocks", `Shots he blocks. ${POSS}`], min: ["Minutes", "Minutes he plays a game."],
} as const satisfies Record<MarkKey, Named>;

export const TEAM = {
  off: ["Offense", "Points they score for every 100 times they have the ball, about one whole game. Fast and slow teams compare fairly that way."], def: ["Defense", "Points they give up for every 100 times the other team has the ball, about one whole game. Lower is better."],
  ts: [TS, "Short for true shooting. How well they shoot, counting that a three is worth more than a two and that free throws are points too."], ots: [OPP(TS), "How well opponents shoot against them, threes and free throws counted. Short for true shooting. Lower is better."],
  tp: ["3P%", "How often their threes go in."], rimpct: [RIM, "How often they score on layups, dunks and other shots right at the basket."], rim: [RIM_SHOTS, "How many of their shots are layups, dunks and others right at the basket."], mid: [TWOS, "How often their two-pointers go in when they aren’t right at the basket, like floaters and mid-range jumpers."],
  ast: ["% of points assisted", "How much they score off each other’s passes: the share of their points from made shots that had an assist. Free throws aren’t counted."], blk: ["Blocks", "How many of opponents’ two-pointers they block."],
  orimpct: [OPP(RIM), "How often opponents score on layups, dunks and other shots right at the basket. Lower is better."], orim: [OPP(RIM_SHOTS), "How many of opponents’ shots are layups, dunks and others right at the basket. Lower is better."],
  omid: [OPP(TWOS), "How often opponents’ two-pointers go in when they aren’t right at the basket. Lower is better."], othrees: [OPP("3PA rate"), "How many of opponents’ shots are threes. Lower is better."],
  tov: ["Turnovers", "How often they lose the ball before getting a shot up. Fewer is better."], otov: [OPP("turnovers"), "How often opponents lose the ball before getting a shot up. More is better."],
  oreb: ["Off. rebounds", "How often they get their own miss back, for another try."], dreb: ["Def. rebounds", "How often they grab the ball when opponents miss."],
  ftr: [FTA, "Free throws they take for every 100 shots."], oftr: [OPP(FTA), "Free throws opponents take for every 100 shots. Lower is better."],
  shots100: [SHOTS, "How many tries to score they get for every 100 times they have the ball. Getting their own misses back adds tries, turnovers take them away. A trip to the line counts as about one."], oshots100: [OPP(SHOTS), "How many tries to score opponents get for every 100 times they have the ball. A trip to the line counts as about one. Lower is better."],
} as const satisfies Record<TeamKey, Named>;

/** The ratings that carry a name of their own, always called by it (Daston, Dec 29 2026: "I also want to more clearly mark DARKO or EPM or whatever as what they are (ie DARKO not "Overall" or something)"). Never "impact" or "one model" in its place. The box on top of a player's page, Best players and the graph under a ranking in Ask say Overall, Offense and Defense with EPM beside the number (`ratingBox` in src/posterpage.ts, his pick, Jan 1 2027). */
const EPM = (side = "") => `Points his team gains${side} over a whole game with him in place of an average player. It counts what he does himself and how his team does with him on the floor. Short for Estimated Plus-Minus, from Dunks & Threes.`, DPM = "An estimate of how many points he adds over a whole game right now, compared with an average player";
export const METRIC = {
  epm: ["EPM", EPM()], oepm: ["Off. EPM", EPM(" on offense")], depm: ["Def. EPM", EPM(" on defense")],
  darko: ["DARKO", `${DPM}.`], odarko: ["Off. DARKO", `${DPM}, counting only offense.`], ddarko: ["Def. DARKO", `${DPM}, counting only defense.`],
} as const satisfies Record<string, Named>;

/** The season awards, by the keys in src/awards.ts: what each one is for, for someone who has never heard of it. All seven are voted on by a panel of reporters and broadcasters. The 65 games are the league's rule for these three only (checked Dec 30 2026). */
const PANEL = "Voted on by a panel of reporters and broadcasters.", GAMES_65 = "He has to play 65 games to count.";
export const AWARD = {
  MVP: ["MVP", `Short for Most Valuable Player: the best player of the regular season. ${PANEL} ${GAMES_65}`],
  ROY: ["Rookie of the Year", `The best player in his first NBA season. ${PANEL}`],
  DPOY: ["Defensive Player of the Year", `The best defender of the season, the one who does most to stop other teams from scoring. ${PANEL} ${GAMES_65}`],
  MIP: ["Most Improved", `The player who improved the most since last season. ${PANEL} ${GAMES_65}`],
  "6MOY": ["Sixth Man", `The best player who doesn’t start games. Five men start, and he is the sixth. He has to come off the bench in more games than he starts. ${PANEL}`],
  COY: ["Coach of the Year", `The coach who did the best job, often with a team that won more than people expected. ${PANEL}`],
  CLUTCH: ["Clutch Player", `The best player at the end of close games, when the result is still open. Coaches name the candidates, then reporters and broadcasters vote.`],
  NBA: ["All-NBA", `The 15 best players of the season, in three teams of five, whatever their position. ${PANEL} ${GAMES_65}`],
  STARS: ["All-Stars", `The players picked for the All-Star Game in February, 12 from each conference. Fans, players and reporters choose five starters in each, with fans counting for half, and coaches choose the other seven.`],
} as const satisfies Record<string, Named>;
/** A team's rating on the team rankings (src/ranklists.ts). Never plain "net rating": that is points scored minus points allowed with nothing taken out (`net` in teamnums.ts, used by Ask and the pregame read), and the two differ by about 2 points for the best teams. */
export const NET = ["Adj. net rating", "How many points better or worse a team is than an average team over one full game, about 100 possessions.", "Adjusted for how good the opponents were. Minutes after a game was already decided don’t count."] as const;

/** The table of both ends: one name for a row, and what it means at each end. */
export const ENDS: readonly (readonly [name: string, means: string, offense: TeamKey, defense: TeamKey])[] = [
  [TS, "Short for true shooting. How well a team shoots, counting that a three is worth more than a two and that free throws are points too. On defense: how low they hold opponents.", "ts", "ots"],
  [SHOTS, "How many tries to score a team gets for every 100 times it has the ball, a trip to the line counting as about one. Getting its own misses back adds tries, turnovers take them away. On defense: how few they allow.", "shots100", "oshots100"],
  ["Turnovers", "How often a team loses the ball before getting a shot up. On offense, fewer is better. On defense: how often they take it away.", "tov", "otov"],
  ["Rebounds", "On offense: how often they get their own miss back. On defense: how often they grab the ball when opponents miss.", "oreb", "dreb"],
  [FTA, "Free throws taken for every 100 shots. On defense: how few they give up.", "ftr", "oftr"],
];

/** The three places on top of a team's page. */
export const PLACES = { overall: ["Overall", "How many points better they are than an average team in a game, going by every game so far. The minutes after a game was decided are left out."], offense: ["Offense", TEAM.off[1]], defense: ["Defense", TEAM.def[1]] } as const satisfies Record<string, Named>;
/** The two numbers beside a man on his team's page. */
export const EACH_NIGHT = { min: ["Min", "Minutes he plays a game."], pts: ["Pts", "Points he scores a game."] } as const satisfies Record<string, Named>;
/** The headings of a box score. */
export const BOX = { Min: ["Min", "Minutes he played."], Pts: ["Pts", "Points he scored."], Reb: ["Reb", "Rebounds: missed shots he grabbed, at either end."], Ast: ["Ast", "Assists: passes that led straight to a basket."], FG: ["FG", "Field goals: shots made and shots taken, twos and threes together. 7-15 means 7 of 15 went in. Free throws aren’t counted."], "3P": ["3P", "Threes made and threes taken."], TO: ["TO", "Turnovers: times he lost the ball. Fewer is better."], Fouls: ["Fouls", "Fouls called on him. A sixth one ends his night."], "+/-": ["+/-", "Plus-minus: how many points his team won or lost by while he was on the floor. In one game it says as much about his teammates as about him."] } as const satisfies Record<string, Named>;
/** Two teammates with and without each other: the rows of their page (src/pairpage.ts) and the lists of With and without. */
export const PAIR = { pts: ["Points", "Points he scores in a full game, about 36 minutes."], load: ["Off. load", "Share of the offense that runs through him: shots, set-ups and turnovers."], fga: ["Shots", "Shots he takes in a full game, about 36 minutes, made or missed."], fta: ["FTA", "Free throws he takes in a full game, about 36 minutes, made or missed."], ast: ["Assists", "Passes that led straight to a basket, in a full game of about 36 minutes."] } as const satisfies Record<string, Named>;
/** What a table's numbers are, over one line under its headings, once it is sorted by one: a tap there sorts, so it can't open a card. */
const SORT = (name: string, does: string) => (of: number) => `His place among ${of} players. Under it, his ${name}: points he ${does} over a whole game.`;
export const SORTED = { epm: SORT("EPM", "adds"), oepm: SORT("Off. EPM", "adds on offense"), depm: SORT("Def. EPM", "saves on defense") };
/** The one sign that a page's numbers open a card (his pick "1. One line on top", Dec 30 2026, over a small "i" beside the hard names and over plain words under them): once a page, above the first numbers. */
export const TAP_LINE = `<p class="tap">Tap any number to see what it means.</p>`;
/** A heading in a table that opens its card. Goes with HEAD_CSS. */
export const headTap = (x: Named, card = `<p>${esc(x[1])}</p>`): string => opens("hb", esc(x[0]), esc(x[0]), card);
export const HEAD_CSS = ".hb{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;touch-action:manipulation}.hb:active{opacity:.55}.hb:focus-visible{outline:2px solid var(--fg);outline-offset:-2px}";

/** "Non-rim" never ends up on two lines. */
export const unsplit = (h: string) => h.replace(/(?<= )[^\s<>]+-[^\s<>]+|^[^\s<>]+-[^\s<>]+(?= )/g, '<span style="white-space:nowrap">$&</span>');
/** A name you can tap: a bubble beside it says what it measures, and the real number when there is one. Safe HTML. */
export const nameTap = (x: Named, real = ""): string => opens("nmb", / \S+-/.test(x[0]) ? `<span>${unsplit(esc(x[0]))}</span>` : esc(x[0]), esc(x[0]), `<p>${esc(x[1])}</p>${real ? `<p><b>${esc(real)}</b></p>` : ""}`);
export const NAME_CSS = ".tap{margin:0 0 14px;font-size:16px;line-height:1.4;color:var(--fg)}.nmb{all:unset;box-sizing:border-box;cursor:pointer;flex:1;min-width:0;min-height:44px;display:flex;align-items:center;text-align:left;font-size:16px;line-height:1.25;color:var(--fg)}.nmb:active{opacity:.55}.nmb:focus-visible{outline:2px solid var(--fg);outline-offset:-2px;border-radius:6px}";

/** A center's rim defense (src/rim.ts): on his page, and the list's columns under two headings that say whose number it is (his pick "Opponents / His own", Dec 29 2026, after "The league table titles aren't clear tho"). */
const SITS = "Ranked by how much lower it is than when he sits.";
export const RIM_NAMES = {
  pts: ["Opp. rim points", `Points opponents score right at the basket with him on the floor, per 100 possessions. ${SITS}`], att: [`Opp. rim attempts`, `Shots opponents take right at the basket with him on the floor, per 100 possessions. ${SITS}`], fg: [OPP(RIM), `The share of opponents’ shots right at the basket that go in with him on the floor. ${SITS}`],
  blk: ["Rim shots blocked", "The share of opponents’ shots right at the basket he blocks."], foul: ["Rim fouls", "Shooting fouls he commits right at the basket, per 75 possessions. Fewer is better."],
} as const satisfies Record<"pts" | "att" | "fg" | "blk" | "foul", Named>;
