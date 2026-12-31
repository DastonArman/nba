/**
 * What the experts in the library say about how each team plays: the why behind the numbers of src/styles.ts, two short sentences on top of "How they play" on a team's page, and a group of its own choosing for a team whose numbers don't settle it.
 * His ask, Dec 31 2026: "These team styles should be informed by experts as well, right?" His picks the same night: "1. On top, two sentences", "Experts settle weak ones", "Me now, weekly from Jan" (written by hand from the transcripts until a model checks them once a week).
 * In our own words, never a quote. A number always comes from our data, never from a show, so there is none in here. A team only thinly discussed has no entry: most of Dec 31's silence is about losing teams.
 * It takes itself off the page: when its newest take is over `FRESH` days old, and when a player it names has left the team.
 */
import { weak, type Moved, type Styles, type Why } from "./styles";

const FRESH = 45, DAY = 86400e3;
type Said = [person: string, show: string, day: string];
/** `men` = everyone named in the sentences or the list's line, by his name in the players table. `move` = the group the experts would put it in and its line there; it takes two of them, and counts only while the team's own numbers are weak. */
interface Entry { say: string; who: Said[]; men?: string[]; move?: { kind: Moved["kind"]; line: string } }
export const SAID: Record<string, Entry> = {
  ATL: { say: "They start a play within seconds of getting the ball, after makes and misses alike. They avoid setting up slowly.", who: [["Dan Favale", "Hardwood Knocks", "2026-12-02"], ["Zach Lowe", "The Zach Lowe Show", "2026-11-30"]] },
  BOS: { say: "They guard the basket first and live with the threes that leaves open. They win by getting more shots up than the other team.", who: [["Danny Leroux", "Dunc’d On Prime", "2026-12-12"], ["Daniel Li", "Coach Daniel", "2026-12-09"]] },
  CHI: { say: "Shooters all over the floor open up their pick and rolls, and Josh Giddey finds the open man. They play fast and get to the rim.", men: ["Josh Giddey"], who: [["Daniel Li", "Coach Daniel", "2026-12-29"], ["Zach Lowe", "The Zach Lowe Show", "2026-12-17"]] },
  CHA: { say: "Lately their offense runs on second chances. On defense, Ryan Kalkbrenner stays near the basket while Moussa Diabate switches onto guards.", men: ["Ryan Kalkbrenner", "Moussa Diabate"], who: [["Nate Duncan", "Dunc’d On", "2026-12-21"]] },
  CLE: { say: "James Harden and Donovan Mitchell go one on one while the others stand and watch. The cutting they used to do is mostly gone.", men: ["James Harden", "Donovan Mitchell"], who: [["Tim Legler", "The ALL NBA Podcast", "2026-12-16"], ["Zach Lowe", "The Zach Lowe Show", "2026-11-30"]], move: { kind: "solo", line: "Harden and Mitchell, experts say" } },
  DAL: { say: "Under their new coach they move more, with Daniel Gafford handing the ball off and passing from the middle. Teams send extra help at their drives.", men: ["Daniel Gafford"], who: [["Daniel Li", "Coach Daniel", "2026-12-29"], ["Nekias Duncan", "The Dunker Spot", "2026-12-04"]] },
  DEN: { say: "Almost nobody but Jamal Murray gets into the paint off the dribble. They are also slow to rotate on defense.", men: ["Jamal Murray"], who: [["Adam Mares", "The ALL NBA Podcast", "2026-12-14"], ["Tim Legler", "The ALL NBA Podcast", "2026-11-25"]] },
  DET: { say: "They want every game to be physical. On defense they trade men so well that beating one of them rarely means an open shot.", who: [["Adam Mares", "The ALL NBA Podcast", "2026-12-09"], ["Nate Duncan", "Dunc’d On Prime", "2026-11-25"]] },
  HOU: { say: "They turn missed shots into second tries, and that carries their offense. The threes they take are good ones, but they don’t take many.", who: [["Nekias Duncan", "The Dunker Spot", "2026-12-15"], ["Sam Vecenie", "Game Theory", "2026-12-14"]] },
  IND: { say: "They play in the half court more than Pacers teams used to. They still score well on the break, even when Tyrese Haliburton is out.", men: ["Tyrese Haliburton"], who: [["Danny Leroux", "Dunc’d On Prime", "2026-12-22"], ["Nate Duncan", "Dunc’d On Prime", "2026-11-13"]] },
  LAL: { say: "They press the ball far from the basket, with help close behind. That forces a lot of turnovers.", who: [["Zach Lowe", "The Zach Lowe Show", "2026-12-21"], ["Daniel Li", "Coach Daniel", "2026-11-30"]] },
  MEM: { say: "They flow from one action to the next and rarely stand still. Pressure all over the floor on defense gets them running.", who: [["Daniel Li", "Coach Daniel", "2026-12-29"], ["Steve Jones", "The Dunker Spot", "2026-12-08"], ["Nekias Duncan", "The Dunker Spot", "2026-12-08"]], move: { kind: "move", line: "They rarely stand still" } },
  MIA: { say: "They swapped the pick and roll for drives, passes back out and cuts. They push the ball even after the other team scores.", who: [["Zach Lowe", "his newsletter", "2026-12-18"]] },
  MIN: { say: "They play fast and physical. On defense they meet the ball before half court, with Rudy Gobert waiting behind.", men: ["Rudy Gobert"], who: [["Zach Lowe", "The Zach Lowe Show", "2026-11-25"], ["Steve Jones", "The Dunker Spot", "2026-11-13"]] },
  NY: { say: "They move the ball from side to side and let everyone create. In the half court it can still get stuck.", who: [["Nekias Duncan", "The Dunker Spot", "2026-12-22"], ["Nekias Duncan", "The Dunker Spot", "2026-11-20"]] },
  OKC: { say: "They used to bury teams in turnovers. Now they get stops without forcing as many, and still protect the rim.", who: [["Nate Duncan", "Dunc’d On", "2026-12-26"], ["Nekias Duncan", "The Dunker Spot", "2026-11-10"]] },
  POR: { say: "They push the pace and drive a lot. Everyone’s spot on the floor is planned to keep those lanes open.", who: [["Sam Vecenie", "Game Theory", "2026-12-14"], ["Nate Duncan", "Dunc’d On", "2026-11-16"]] },
  SA: { say: "Once a defense has to react, their guards drive and kick it out. They move Victor Wembanyama all over the floor.", men: ["Victor Wembanyama"], who: [["Steve Jones", "The Dunker Spot", "2026-12-08"]] },
  TOR: { say: "They win by getting more shots up than the other team. The price of their physical defense is a lot of fouls.", who: [["Nate Duncan", "Dunc’d On", "2026-12-21"], ["Nate Duncan", "Dunc’d On Prime", "2026-11-20"]] } };
/** Everyone named here, to look up where he plays today. */
export const NAMED = [...new Set(Object.values(SAID).flatMap((e) => e.men ?? []))];
/** The same season numbers with the experts' part added. `teamOf` = today's team of each man in `NAMED`. */
export function withWhy(s: Styles, teamOf: Map<string, string>, now: Date): Styles {
  const why: Record<string, Why> = {}, moved: Record<string, Moved> = {};
  for (const [abbr, e] of Object.entries(SAID)) {
    const newest = Math.max(...e.who.map((w) => Date.parse(w[2]))), h = s.teams[abbr]; if (!h || now.getTime() - newest > FRESH * DAY || (e.men ?? []).some((m) => teamOf.get(m) !== abbr)) continue;
    why[abbr] = { say: e.say, who: e.who.map(([name, show, day]) => ({ name, show, day })) }; if (e.move && weak(h) && new Set(e.who.map((w) => w[0])).size >= 2) moved[abbr] = e.move;
  }
  return { ...s, why, moved };
}
