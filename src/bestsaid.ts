/**
 * What the experts in the library say about the best at each skill (/stats/best, src/bestpage.ts), written by hand from the takes and transcripts of Oct 15 to Dec 31 2026.
 * Daston, Dec 31 2026, on what a story has to be: "the real stories that, you know, experts in me would actually say", never what a quick search or a broadcast gives. So each has a reason nobody sees in the box score.
 * In our words, never a quote. A number in braces is filled in from our data when the page is opened, so it can't get old; the few an expert worked out himself stay beside his name.
 * A line takes itself off the page when its newest take is over `FRESH` days old or the man has changed teams, and the rule's own words come back (`plain` in src/bestpage.ts). For guarding the ball there is no public number worth using, so there the list IS this one, the most named first.
 * The argument comes first and the name last, "says Zach Lowe" (his pick "1. Argument first", Jan 1 2027).
 * TRAP: a take's summary can credit the wrong man (Murray "only Curry is better" is Tyler Britton's, not Sam Vecenie's). Read the transcript before adding one.
 */
export const FRESH = 60;
export type Skill = "shooting" | "passing" | "guarding" | "own" | "finishing";
type Said = [person: string, day: string];
export interface Note { /** by the name in the players table */ man: string; team: string; title: string; say: string; who: Said[]; /** for his poster on the front page */ short?: string; /** passing only: they call him the best at it, or next to the best, so he comes before the numbers’ order */ top?: true; /** its words are only true of the man on top, so it leaves when he isn’t */ first?: true }

export const NOTES: Record<Skill, Note[]> = {
  shooting: [
    { man: "Stephen Curry", team: "GS", title: "At {age}, Steph is still the best shooter", say: "Nate Duncan: he never stops moving, so a third of his threes are open. Michael Porter Jr., another movement shooter, gets a fifth.", who: [["Nate Duncan", "2026-11-16"]], first: true },
    { man: "Jamal Murray", team: "DEN", title: "Jamal Murray can make his own", say: "{p3}% on {a3} threes a game. {self3}% of his makes come without a pass. The average is {selfAvg}%.", who: [["Sam Vecenie", "2026-12-14"]] },
    { man: "Desmond Bane", team: "ORL", title: "Desmond Bane takes a lot and makes them", say: "{p3}% on {a3} threes a game. Zach Lowe calls him automatic.", who: [["Zach Lowe", "2026-12-24"]] },
    { man: "Duncan Robinson", team: "DET", title: "Duncan Robinson never stands still", say: "{p3}% on {a3} threes a game. Ben Taylor likes him next to Isaiah Joe, who runs around just as much.", who: [["Ben Taylor", "2026-12-23"]] },
  ],
  passing: [
    { man: "Nikola Jokic", team: "DEN", title: "Jokic makes them pick, then passes", say: "Stop his floater and he throws the lob. Stop the lob and the corner is open, says Zach Lowe.", who: [["Zach Lowe", "2026-10-20"], ["Sam Quinn", "2026-12-01"]], top: true },
    { man: "Luka Doncic", team: "LAL", title: "Luka buys his shooters time", say: "He looks ready to shoot, then throws it out. That holds the defense for half a second, says Ben Taylor.", who: [["Ben Taylor", "2026-11-11"], ["Cody", "2026-11-11"]], top: true },
    { man: "Cooper Flagg", team: "DAL", title: "Cooper Flagg turned into a passer", say: "{ast} assists a game, {astWas} last season. Marc Stein thinks that’s harder than learning to shoot.", who: [["Marc Stein", "2026-12-30"], ["Adam Mares", "2026-12-30"]] },
  ],
  guarding: [
    { man: "Toumani Camara", team: "POR", title: "Toumani Camara takes the toughest matchups", say: "He guards the other team’s best players, says Steve Jones. Danny Leroux has him among the best on the ball.", short: "He guards the other team’s best players.", who: [["Danny Leroux", "2026-11-26"], ["Sam Vecenie", "2026-11-30"], ["Steve Jones", "2026-12-01"], ["Tim Legler", "2026-12-21"], ["Mort Jensen", "2026-12-22"]] },
    { man: "Kris Dunn", team: "DEN", title: "Kris Dunn steals it off your dribble", say: "He uses a man’s own momentum to knock him off balance, then swipes the ball, says Nate Duncan.", short: "He knocks you off balance, then swipes it.", who: [["Nate Duncan", "2026-11-04"], ["Adam Mares", "2026-12-26"], ["Jason Timpf", "2026-12-26"], ["Danny Leroux", "2026-12-26"]] },
    { man: "Dyson Daniels", team: "ATL", title: "Dyson Daniels is right behind Gobert", say: "Sam Vecenie ranks only Wemby and Gobert ahead of him on defense. Michael Pina calls him the best in the East.", short: "Michael Pina: the best defender in the East.", who: [["Sam Vecenie", "2026-11-23"], ["Nekias Duncan", "2026-12-08"], ["Michael Pina", "2026-12-28"]] },
    { man: "Jaden McDaniels", team: "MIN", title: "Jaden McDaniels guards and helps", say: "Sam Vecenie calls him elite, on the ball and when a teammate gets beat.", short: "Sam Vecenie: elite, on the ball and off it.", who: [["Sam Vecenie", "2026-11-20"], ["Tim MacMahon", "2026-12-21"], ["Brian Windhorst", "2026-12-21"]] },
    { man: "Ausar Thompson", team: "DET", title: "Ausar Thompson has passed his brother", say: "Nate Duncan now has him ahead of Amen on defense. Tim Legler has him among the best in the league.", short: "Nate Duncan: ahead of his brother Amen.", who: [["Tim Legler", "2026-11-13"], ["Nate Duncan", "2026-11-30"]] },
  ],
  own: [
    { man: "Luka Doncic", team: "LAL", title: "Luka doesn’t need a pass", say: "Ben Taylor: the fakes and turnarounds stars used to do in the mid-range, he does behind the three-point line.", who: [["Ben Taylor", "2026-11-11"]] },
    { man: "Shai Gilgeous-Alexander", team: "OKC", title: "Shai Gilgeous-Alexander lives in the mid-range", say: "{own} points a game without a pass, {own2} of them on twos. Danny Leroux calls him an unbelievable mid-range shooter.", who: [["Danny Leroux", "2026-12-26"]] },
    { man: "Ty Jerome", team: "MEM", title: "Ty Jerome lives off his floater", say: "{own} points a game without a pass. Cody of Thinking Basketball asks what happens when a playoff team takes the floater away.", who: [["Cody", "2026-12-16"]] },
    { man: "Darius Acuff Jr.", team: "SAC", title: "Darius Acuff Jr. does it as a rookie", say: "{own} points a game without a pass. Ben Taylor’s warning: scoring on a bad team like the Kings can mislead.", who: [["Ben Taylor", "2026-12-09"]] },
  ],
  finishing: [
    { man: "Giannis Antetokounmpo", team: "MIA", title: "Giannis gets there and finishes", say: "He takes {ar} a game, so nobody adds more there. Zach Lowe: he rolls to the rim harder now after a screen.", who: [["Zach Lowe", "2026-12-18"]], first: true },
    { man: "Victor Wembanyama", team: "SA", title: "Wemby throws himself passes", say: "Ben Taylor: off the backboard, probably more than the rest of the league combined. He makes {pr}% at the rim.", who: [["Ben Taylor", "2026-12-08"]] },
    { man: "Jaxson Hayes", team: "UTAH", title: "Jaxson Hayes makes {pr}%", say: "On {ar} tries a game. John Hollinger: the Jazz should just let him run to the rim and dunk.", who: [["John Hollinger", "2026-11-13"]] },
    { man: "Anthony Davis", team: "GS", title: "Anthony Davis should take more of these", say: "Sam Vecenie wants fewer jumpers from him. He makes {pr}% at the rim and {pm}% from mid-range.", who: [["Sam Vecenie", "2026-12-30"]] },
  ],
};
/** Someone an expert rates higher than our numbers do. Shown while he isn't on the list himself. */
export const ADDED: Partial<Record<Skill, { person: string; man: string; team: string; say: string; day: string }>> = {
  shooting: { person: "Nate Duncan", man: "Cam Spencer", team: "MEM", say: "Duncan thinks he’ll make 42% of his threes every year.", day: "2026-11-16" },
};
export const isFresh = (days: string[], now: Date) => now.getTime() - Math.max(...days.map((d) => Date.parse(d))) <= FRESH * 86400e3;
/** The notes that still count today, by name. `teamOf`: today's team of a man. */
export const notesNow = (k: Skill, teamOf: (man: string) => string | undefined, now: Date): Map<string, Note> => new Map(NOTES[k].filter((n) => isFresh(n.who.map((w) => w[1]), now) && teamOf(n.man) === n.team).map((n) => [n.man, n]));
