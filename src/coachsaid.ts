/**
 * What the experts in the library say about each head coach, in one to three sentences of our own, written by hand from the transcripts until a model checks them once a week (his pick for the teams' styles, Dec 31 2026: "Me now, weekly from Jan"; src/stylewhy.ts is the same thing for a team).
 * Daston, Dec 31 2026: "people know so little about coaches... the most important things we can tell them is, hey, here's what the expert's opinion generally is on that person. 1, 2, 3 sentence summary".
 * Never a quote, and no number: numbers are ours, and src/coachcase.ts puts them beside these sentences. `checks` says which of our numbers bear on what they said, and which way they should point if the experts are right.
 * An entry takes itself off the page: when its newest take is over `FRESH` days old, when he coaches another team, and when a man it names has left. A coach hardly anyone talks about has none (Dec 31: Jordan Ott and Adam Caporn, two takes each): never fill one in.
 * Sound-alikes in the library to watch for: "Grizzlies coach" can be filed under Taylor Jenkins, "Mike Inori" is Micah Nori, "Isolo" is Tuomas Iisalo, and Mike L. Brown is a Nets rookie.
 */
export const FRESH = 60;
type Said = [person: string, show: string, day: string];
/** Our numbers a sentence can be held against. `lineup` = what he does most differently with his players. */
export type Stat = "off" | "def" | "stl" | "oreb" | "tpa" | "close" | "hard" | "extra" | "ft" | "lineup";
/** `up`: they say it is good or high, `down`: bad or low. `threes`: a man whose threes a game bear on it. */
export type Check = [Stat, "up" | "down"] | ["lineup"] | ["threes", string];
export interface Entry { team: string; say: string; /** for his row on the team page */ short: string; /** what they think of him over all */ tone: "up" | "down" | "split"; who: Said[]; /** everyone on his team named in the sentences, by the name in the players table */ men?: string[]; checks: Check[] }

const DP = "Dunc’d On Prime", D = "Dunc’d On", GT = "Game Theory", RG = "RealGM Radio", ZL = "The Zach Lowe Show", ALL = "The ALL NBA Podcast", DS = "The Dunker Spot", HW = "Hardwood Knocks", HC = "The Hoop Collective", JK = "The Jon Krawczynski Show", TH = "TrueHoop TV";
export const SAID: Record<string, Entry> = {
  "JJ Redick": { team: "LAL", tone: "up", short: "Experts praise the defense he built", say: "They call this one of the best coaching jobs of the season. They credit him for a defense that forces a lot of turnovers, and for plays that get Luka open threes.", men: ["Luka Doncic"], checks: [["stl", "up"], ["def", "up"], ["threes", "Luka Doncic"]],
    who: [["Nate Duncan", DP, "2026-12-23"], ["Sam Vecenie", GT, "2026-11-30"], ["Adam Mares", ALL, "2026-10-26"], ["Danny Leroux", DP, "2026-12-01"], ["Henry Abbott", "TrueHoop", "2026-12-10"], ["Grant Hughes", HW, "2026-12-02"]] },
  "Ime Udoka": { team: "HOU", tone: "split", short: "Experts like his new offense, less so his endgames", say: "He gets credit for a much better offense. The doubts are about slow changes during games, trouble late in close ones, and how often he criticizes his own team in public.", checks: [["off", "up"], ["close", "down"]],
    who: [["Jackson Gatlin", "Locked On Rockets", "2026-12-29"], ["John Hollinger", DP, "2026-12-10"], ["Tim MacMahon", HC, "2026-11-23"], ["Brian Windhorst", HC, "2026-11-23"]] },
  "Steve Kerr": { team: "GS", tone: "split", short: "Experts argue about whether he should stay", say: "The two who follow his Warriors most disagree on whether he should stay. Both question who he plays, and when.", checks: [["lineup"], ["off", "down"], ["def", "down"]],
    who: [["Chuck Walter", "Locked On Warriors", "2026-12-26"], ["Matt Kolsky", "Locked On Warriors", "2026-12-24"]] },
  "Chris Finch": { team: "MIN", tone: "up", short: "Experts see a Coach of the Year favorite", say: "Several call him a Coach of the Year favorite for winning while his stars were out. They credit his staff for how much the young players have grown.", checks: [["def", "up"], ["off", "up"]],
    who: [["Mo Dakhil", RG, "2026-12-30"], ["Jon Krawczynski", JK, "2026-12-11"], ["Danny Leroux", DP, "2026-12-01"], ["Adam Mares", ALL, "2026-12-02"], ["Jim Souhan", JK, "2026-12-11"]] },
  "Dusty May": { team: "DAL", tone: "up", short: "Experts like his first season so far", say: "They say his first NBA season is going well: an organized offense, and a defense that keeps changing looks. Some want a steadier rotation.", checks: [["off", "up"], ["def", "up"], ["lineup"]],
    who: [["Marc Stein", ALL, "2026-12-30"], ["Dave DuFour", GT, "2026-11-30"], ["Zach Lowe", ZL, "2026-11-12"], ["Jason Timpf", ZL, "2026-11-12"], ["Steve Jones", DS, "2026-12-04"], ["Mike Shearer", RG, "2026-12-18"]] },
  "Erik Spoelstra": { team: "MIA", tone: "up", short: "Experts admire how he keeps adjusting", say: "They admire how he keeps changing things until they work. This season he put offense ahead of defense and has Giannis set more screens.", men: ["Giannis Antetokounmpo"], checks: [["off", "up"], ["def", "down"]],
    who: [["Brian Windhorst", HC, "2026-12-23"], ["Daniel Li", "Coach Daniel", "2026-12-25"], ["Steve Jones", DS, "2026-11-17"], ["Jared Dubin", RG, "2026-11-25"]] },
  "Joe Mazzulla": { team: "BOS", tone: "up", short: "Experts rate him the best until the playoffs", say: "Several call him the best regular season coach in the league, with players who fully buy in. The doubt is the playoffs, where they want to see him adjust more.", checks: [["def", "up"], ["off", "up"]],
    who: [["Sam Vecenie", GT, "2026-12-28"], ["Wes Goldberg", RG, "2026-12-29"], ["Mo Dakhil", RG, "2026-11-16"], ["Jared Dubin", RG, "2026-11-16"], ["John Karalis", RG, "2026-12-29"]] },
  "Micah Nori": { team: "POR", tone: "up", short: "Experts are impressed by his first season", say: "They are impressed by how well he makes an odd mix of players fit. They like his set plays and how he uses Damian Lillard’s shooting.", men: ["Damian Lillard"], checks: [["def", "up"], ["threes", "Damian Lillard"], ["off", "up"]],
    who: [["Nate Duncan", DP, "2026-11-26"], ["Nekias Duncan", DS, "2026-12-01"], ["Dave DuFour", GT, "2026-11-30"]] },
  "Mike Brown": { team: "NY", tone: "split", short: "Experts like how he uses his bench", say: "They like that everyone on his bench gets a chance. His small lineups get mixed reviews, and they see too many mistakes on defense.", checks: [["lineup"], ["def", "down"]],
    who: [["Jason Timpf", ALL, "2026-12-03"], ["John Wallace", "Locked On Knicks", "2026-12-31"], ["Chris Sacchi", "Locked On Knicks", "2026-12-25"]] },
  "Mitch Johnson": { team: "SA", tone: "up", short: "Experts like how he uses Wembanyama", say: "They like how his offense clears space for Victor Wembanyama and lets the guards run it. His late game decisions were criticized early and have looked better since.", men: ["Victor Wembanyama"], checks: [["off", "up"], ["close", "up"]],
    who: [["Mo Dakhil", RG, "2026-12-16"], ["Mike Shearer", RG, "2026-12-16"], ["Jason Timpf", ALL, "2026-10-29"], ["Devin Brown", "Locked On Spurs", "2026-12-16"]] },
  "Kenny Atkinson": { team: "CLE", tone: "down", short: "Experts think his job is in danger", say: "Several expect him to lose his job, because his players seem to have stopped responding. Others say the team is the problem, not the coach.", checks: [["def", "down"], ["off", "down"]],
    who: [["Sam Vecenie", GT, "2026-12-14"], ["Tim Legler", ALL, "2026-12-14"], ["Zach Lowe", ZL, "2026-12-14"], ["Mo Dakhil", RG, "2026-12-16"], ["Nate Duncan", DP, "2026-12-12"]] },
  "Will Hardy": { team: "UTAH", tone: "split", short: "Experts still rate him, in a hard season", say: "They still rate him highly but call this a hard season to judge, with many injuries. One expected him to get Darryn Peterson easier threes.", men: ["Darryn Peterson"], checks: [["off", "down"], ["def", "down"]],
    who: [["Sam Vecenie", GT, "2026-11-23"], ["Tim Legler", ALL, "2026-11-11"], ["Mo Dakhil", RG, "2026-11-11"], ["Jared Dubin", RG, "2026-11-11"], ["Andrew Schlecht", GT, "2026-11-02"]] },
  "Sean Sweeney": { team: "ORL", tone: "up", short: "Experts credit him for opening up the offense", say: "They give him a lot of credit for opening up the Magic’s offense and freeing its shooters. That surprised some, because he came as a defense coach.", checks: [["tpa", "up"], ["off", "up"], ["def", "up"]],
    who: [["Sam Vecenie", GT, "2026-12-16"], ["Mike Shearer", RG, "2026-12-16"], ["Mo Dakhil", RG, "2026-12-16"], ["Tim Legler", ALL, "2026-12-28"], ["Jason Timpf", ALL, "2026-11-02"]] },
  "Nick Nurse": { team: "PHI", tone: "up", short: "Experts like how creative his offense is", say: "They like how creative his offense is, and how many ways it can attack late in close games. One is not a fan and finds his plays too simple.", checks: [["close", "up"], ["off", "up"]],
    who: [["Zach Lowe", ZL, "2026-12-07"], ["Mo Dakhil", RG, "2026-12-07"], ["Tim Legler", ALL, "2026-12-02"], ["Sam Vecenie", GT, "2026-10-21"]] },
  "Jamahl Mosley": { team: "NO", tone: "down", short: "Experts are hard on his offense", say: "They are hard on his offense: they call it outdated and say it does little for his shooters. He is known for defense, but they don’t see it this season.", checks: [["tpa", "down"], ["off", "down"], ["def", "down"]],
    who: [["Nate Duncan", DP, "2026-12-12"], ["Sam Vecenie", GT, "2026-12-23"], ["Mort Jensen", HW, "2026-11-25"]] },
  "Tuomas Iisalo": { team: "MEM", tone: "up", short: "Experts love his offense", say: "They love his offense, which is full of new ideas and clear about what it wants. Several have him first in the Coach of the Year race.", checks: [["off", "up"]],
    who: [["Nate Duncan", DP, "2026-12-17"], ["Ben Taylor", "Thinking Basketball", "2026-12-09"], ["Adam Mares", ALL, "2026-12-02"], ["Tim Legler", ALL, "2026-12-02"], ["Danny Leroux", DP, "2026-12-01"]] },
  "Taylor Jenkins": { team: "MIL", tone: "split", short: "Experts rate him, but results are mixed", say: "They rate him highly and say he has a lot of power inside the Bucks. He is trying to set clear habits, with mixed results so far.", checks: [["off", "down"], ["def", "down"]],
    who: [["Zach Lowe", ZL, "2026-12-24"], ["Brian Windhorst", HC, "2026-12-21"], ["Nekias Duncan", DS, "2026-11-10"]] },
  "J.B. Bickerstaff": { team: "DET", tone: "up", short: "Experts now praise his offense too", say: "Long known for defense, he now gets credit for the offense too. They say he found new ways to score without Cade Cunningham.", men: ["Cade Cunningham"], checks: [["def", "up"], ["off", "up"]],
    who: [["Nate Duncan", DP, "2026-12-22"], ["Nekias Duncan", DS, "2026-11-20"], ["Mike Shearer", RG, "2026-11-20"], ["Danny Leroux", DP, "2026-11-19"], ["Jason Timpf", ALL, "2026-11-23"]] },
  "Mark Daigneault": { team: "OKC", tone: "up", short: "Experts put him among the best", say: "They put him among the best coaches in the league and like how he tries out lineups and young players. One says he has been slow to change his starters in the playoffs.", checks: [["off", "up"], ["def", "up"], ["lineup"]],
    who: [["Tim Legler", ALL, "2026-11-11"], ["Danny Leroux", DP, "2026-11-04"], ["Nate Duncan", DP, "2026-10-07"], ["David Thorpe", TH, "2026-11-12"]] },
  "Rick Carlisle": { team: "IND", tone: "up", short: "Experts put him among the best tacticians", say: "They put him among the best tactical coaches in the league and call him a perfect fit for Tyrese Haliburton. He bends his system to the players he has.", men: ["Tyrese Haliburton"], checks: [["off", "up"], ["def", "up"]],
    who: [["Sam Vecenie", GT, "2026-12-09"], ["Steve Jones", DS, "2026-12-11"], ["Grant Hughes", HW, "2026-10-21"], ["Vince Goodwill", HC, "2026-10-14"]] },
  "Jordi Fernandez": { team: "BKN", tone: "up", short: "Experts have long liked him", say: "They have long rated him a very good coach in a bad situation. Now that the Nets have more talent, one sees it paying off.", checks: [["off", "up"]],
    who: [["Sam Vecenie", GT, "2026-12-23"], ["Mo Dakhil", RG, "2026-11-25"], ["Lucas Kaplan", DP, "2026-10-12"]] },
  "David Adelman": { team: "DEN", tone: "split", short: "Experts question his lineups", say: "He gets credit for a defense that plays harder. They question his lineups more: who comes in first, and who plays while Nikola Jokic sits.", men: ["Nikola Jokic"], checks: [["def", "up"], ["lineup"]],
    who: [["Nate Duncan", DP, "2026-12-01"], ["Zach Lowe", ZL, "2026-12-03"], ["Danny Leroux", DP, "2026-12-17"], ["Jason Timpf", ALL, "2026-12-26"]] },
  "Tyronn Lue": { team: "LAC", tone: "up", short: "Experts trust him to improve a team", say: "They trust him to get his teams to play better, and players like him. He prefers veterans over developing young players.", checks: [["off", "up"], ["def", "up"]],
    who: [["Nate Duncan", D, "2026-11-16"], ["David Thorpe", TH, "2026-12-18"], ["Sam Quinn", "Third Apron", "2026-11-13"], ["Law Murray", DP, "2026-10-05"]] },
  "Charles Lee": { team: "CHA", tone: "split", short: "Experts see him getting better", say: "They think he has got better at putting his players in the right spots, and his Hornets rebound very well. Some of his benchings were questioned.", checks: [["oreb", "up"]],
    who: [["Sam Vecenie", GT, "2026-12-28"], ["Zach Lowe", "his newsletter", "2026-11-24"], ["Tim Legler", ALL, "2026-11-19"], ["Tim MacMahon", HC, "2026-10-30"]] },
  "Darko Rajakovic": { team: "TOR", tone: "up", short: "Experts say he gets the most from his team", say: "They say he gets the most out of a roster with few shooters, above all on defense. He is intense, and his players do the hard work.", checks: [["tpa", "down"], ["stl", "up"], ["def", "up"]],
    who: [["Tim Legler", ALL, "2026-12-02"], ["Dan Favale", HW, "2026-10-21"], ["Grant Hughes", HW, "2026-10-21"], ["Wes Goldberg", RG, "2026-10-14"]] },
  "Quin Snyder": { team: "ATL", tone: "up", short: "Experts put him in the Coach of the Year talk", say: "Several put him in the Coach of the Year talk: his Hawks play hard and win by getting more shots. Some think this team suits him better than the one built around Trae Young.", checks: [["extra", "up"], ["def", "up"]],
    who: [["Zach Lowe", ZL, "2026-11-30"], ["Nate Duncan", DP, "2026-12-01"], ["Matt Moore", RG, "2026-12-09"]] },
  "Mike Woodson": { team: "SAC", tone: "down", short: "Experts saw him as a stopgap", say: "When he took over, they saw him as a stopgap, not the answer for the Kings.", checks: [],
    who: [["Zach Lowe", ZL, "2026-12-03"], ["Rob Mahoney", "The Ringer NBA Show", "2026-12-04"], ["J. Kyle Mann", "The Ringer NBA Show", "2026-12-04"]] },
  "Tiago Splitter": { team: "CHI", tone: "up", short: "Experts like how hard his team plays", say: "They like how hard his Bulls play and give him real credit when they win. Not everyone was sold on his offense when he coached Portland last season.", checks: [["off", "up"]],
    who: [["Nate Duncan", DP, "2026-12-17"], ["Danny Leroux", D, "2026-10-29"], ["Tim Legler", ALL, "2026-12-02"], ["Sam Vecenie", GT, "2026-10-06"]] },
};
/** Head coaches who are in their first season with this team, so last season's numbers were another man's (https://en.wikipedia.org/wiki/2026–27_NBA_season, read Dec 28 2026). The ones who took over during the season are in `TOOK_OVER` (src/coaches.ts). */
export const NEW_HERE: Record<string, string> = { MIL: "Taylor Jenkins", CHI: "Tiago Splitter", ORL: "Sean Sweeney", NO: "Jamahl Mosley", DAL: "Dusty May", POR: "Micah Nori" };
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f.]/g, "").toLowerCase();
/** Everyone named here, and the ones whose threes count. */
export const NAMED = [...new Set(Object.values(SAID).flatMap((e) => e.men ?? []))];
const BY = new Map(Object.entries(SAID).map(([n, e]) => [plain(n), e]));
/** What they say about this coach today, or null. `here` = the men of `NAMED` who are on his team. */
export function saidOf(c: { name: string; abbr: string; here?: string[] }, now: Date): Entry | null {
  const e = BY.get(plain(c.name)); if (!e || e.team !== c.abbr) return null; const newest = Math.max(...e.who.map((w) => Date.parse(w[2])));
  return now.getTime() - newest > FRESH * 86400e3 || (e.men ?? []).some((m) => !(c.here ?? []).some((h) => plain(h) === plain(m))) ? null : e;
}
export const sameName = (a: string, b: string) => plain(a) === plain(b);
