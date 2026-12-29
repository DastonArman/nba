/** The News page: order, headlines, what a visitor may see. Stories are the real list of Dec 27 2026, 11:30 AM ET, article text cut short; who talked about each one is made up for the test. Run: npm run test:news. `--html <file>` also writes the page, for scripts/layout-check.mjs. */
import * as fs from "fs";
import { judge, sizeOf, type BigStory } from "../src/bigstories";
import { ago, calm, freshAt, lead, facesFor, newsHtml, newsRows, overtake, renderNews, type Article } from "../src/news";
import { drawPic, gamePic, playerFact } from "../src/newspic";
import { teamNights, type TeamNight } from "../src/gamelog";
import { backOn, pickHurt, type HurtNote } from "../src/newshurt";
import { readLines, type Told } from "../src/newslines";
import { DatabaseSync } from "node:sqlite";
import { FONT_PATH, fontFile } from "../src/font";

let fails = 0, n = 0;
const ok = (c: unknown, msg: string, more?: unknown) => { n++; if (!c) { fails++; console.log("FAIL", msg, more === undefined ? "" : JSON.stringify(more)); } };
const now = new Date("2026-12-27T16:30:00Z"), H = "Hoops Rumors", F = "Front Office Sports";
type A = [string, string, string?, string?]; // title, time, source, opening
const S: [string, string, number, string, "on" | "off", A[], Partial<BigStory>?][] = [
  ["NBA's Board Of Governors Unanimously Approves Las Vegas Expansion Team", "The NBA's Board of Governors has unanimously voted to approve an expansion team in Las Vegas.", 70, "", "off", [["NBA's Board Of Governors Unanimously Approves Las Vegas Expansion Team", "2026-12-22T22:18:29Z"], ["NBA’s $10.5 Billion Las Vegas Expansion Sets New Benchmark", "2026-12-22T23:01:53Z", F], ["Expansion/Relocation Notes: Seattle, Vegas, Louisville, Mexico City", "2026-12-25T03:00:59Z", H, "Seattle is next."]]],
  ["Rockets forward Kevin Durant, who previously signed a lifetime endorsement deal with Nike, had his partnership with the company terminated on Monday, according to ESPN's Shams Charania", "Rockets forward Kevin Durant, who previously signed a lifetime endorsement deal with Nike, had his partnership with the company terminated on Monday, according to ESPN's Shams Charania. Nike didn't publicly share a reason", 75, "Rockets", "off", [["Rockets Notes: Durant, Smith, Adams, Thompson", "2026-12-22T04:15:46Z", H, "Rockets forward Kevin Durant, who previously signed a deal."], ["Kevin Durant Says ‘My Heart Is With Nike’ After Losing Lifetime Deal", "2026-12-24T16:04:58Z", F]]],
  ["Wolves' Anthony Edwards Aiming To Return In 3-4 Weeks", "Edwards had a procedure on his right knee in late October (YouTube link).", 65, "Wolves", "on", [["Wolves' Anthony Edwards Aiming To Return In 3-4 Weeks", "2026-12-23T15:49:40Z"]]],
  ["Donte DiVincenzo To Make Season Debut On Friday", "", 22, "Wolves", "on", [["Donte DiVincenzo To Make Season Debut On Friday", "2026-12-24T12:57:57Z"]]],
  ["DeMar DeRozan Away From Nuggets, Sides May Part Ways", "Veteran forward DeMar DeRozan didn't travel with the Nuggets to San Francisco for Friday's game, according to Chris Haynes (Twitter link). Shams Charania of ESPN reports (via Twitter) that DeRozan will be away from the team", 75, "Nuggets", "off", [["Haynes: DeRozan's Future With Nuggets &#8216;In Question'", "2026-12-24T16:19:34Z"], ["DeMar DeRozan Away From Nuggets, Sides May Part Ways", "2026-12-24T23:35:15Z"], ["David Adelman Addresses DeMar DeRozan's Absence, Says Front Office &#8216;Will Handle It'", "2026-12-26T05:00:01Z"]], { experts: ["Tim Legler"] }],
  ["Bulls Waive Drew Peterson", "12:48 pm: The Bulls have officially waived Peterson, the team confirmed (via Twitter).", 12, "Bulls", "off", [["Bulls Waive Drew Peterson", "2026-12-24T18:48:26Z"]]],
  ["Karl-Anthony Towns, Knicks Agree To Four-Year Extension", "Star center Karl-Anthony Towns has agreed to a four-year, $220MM extension with the Knicks (Twitter link).", 70, "Knicks", "off", [["Karl-Anthony Towns, Knicks Agree To Four-Year Extension", "2026-12-24T23:45:51Z"], ["Eastern Notes: Towns, Shamet, Vukcevic, Nelson", "2026-12-26T22:07:19Z", H, "Towns spoke."]], { kind: "extension", experts: ["Nate Duncan", "Danny Leroux"] }],
  ["Trey Murphy's 'Heart Sank' When Pelicans Dealt Him", "Trey Murphy III had heard the trade rumors for quite awhile.", 30, "Nets", "off", [["Trey Murphy's &#8216;Heart Sank' When Pelicans Dealt Him", "2026-12-26T17:49:02Z"]]],
  ["Heat Are Reportedly Zach LaVine's Top Choice If He's Bought Out", "The Heat are his top choice.", 25, "Kings", "off", [["Heat Are Reportedly Zach LaVine's Top Choice If He's Bought Out", "2026-12-26T20:02:00Z"]], { happened: false, experts: ["Adam Mares"] }],
  ["Caleb Wilson Expected To Return For Bulls Saturday", "Wilson has missed just over six weeks with a fractured right hand.", 22, "Bulls", "on", [["Caleb Wilson Expected To Return For Bulls Saturday", "2026-12-26T20:23:19Z"]]],
  ["Cade Cunningham Out At Least Two More Weeks, Won't Qualify For Postseason Awards", "Cade Cunningham has progressed to on-court basketball activity, the Pistons announced (via Twitter). However, he will miss at least two more weeks due to patellar tendinopathy in his right knee", 65, "Pistons", "on", [["Cade Cunningham Out At Least Two More Weeks, Won't Qualify For Postseason Awards", "2026-12-26T23:13:12Z"]]],
  ["Jaylen Brown's Anta Deal Adds to NBA Sneaker Shake-Up", "The Sixers star has signed a deal with Chinese sneaker brand Anta, according to ESPN", 62, "76ers", "off", [["Jaylen Brown’s Anta Deal Adds to NBA Sneaker Shake-Up", "2026-12-24T19:01:22Z", F]]],
  ["LeBron James Faces Bronny In Successful Return To L.A.", "LeBron James became the first player ever to face his son in a game.", 30, "76ers", "on", [["LeBron James Faces Bronny In Successful Return To L.A.", "2026-12-26T04:02:23Z"]]],
  ["Lakers Sued by Charter Over $200M Annual TV Deal", "Charter Communications and three affiliated companies are suing the Lakers.", 60, "Lakers", "off", [["Lakers Sued by Charter Over $200M Annual TV Deal", "2026-12-24T17:36:06Z", F]]],
  ["Cooper Flagg has 41 points and 15 assists against the Suns", "41 points, 7 rebounds, 15 assists. Mavs 117, Suns 109.", 65, "Mavs", "on", [], { eventId: "401910193", kind: "game", firstAt: "2026-12-27T01:00:00Z" }]];
const items = new Map<number, Article>(); let id = 0;
const stories: BigStory[] = S.map(([title, what, size, team, court, arts, more], i) => {
  const ids = arts.map(([t, at, source = H, body = ""]) => { items.set(++id, { id, title: t, body, url: `https://www.hoopsrumors.com/${id}.html`, at, source }); return id; });
  return { id: i + 1, title, what, size, standing: "reported", kind: "other", court, claim: null, basis: null, firstAt: arts[0]?.[1] ?? "", updatedAt: "", itemIds: ids, eventId: null, names: team ? [team] : [], happened: true, experts: [], ...more } as BigStory;
});
const rows = newsRows(stories, items, (k) => k[0] ?? null, now), at = (t: string) => rows.findIndex((r) => r.title.includes(t));

ok(rows.slice(0, 4).map((r) => r.team).join() === "Mavs,Pistons,Nuggets,Knicks", "the top four: last night's news passes Thursday's bigger story", rows.map((r) => [r.title, Math.round(r.rank)]));
ok(at("Las Vegas") < 0 && at("Anthony Edwards") < 0, "a story leaves after three days, and a mention in a roundup doesn't bring it back");
ok(at("LeBron") > at("Jaylen Brown") && at("LaVine") > 0 && at("Bulls Waive") < 0 && at("Caleb Wilson") < 0, "small news sits low, waivers and role players due back are left out, and a rumor his experts are on stays");
const kd = lead(stories[1], stories[1].itemIds.map((i) => items.get(i)!));
ok(kd.title.startsWith("Kevin Durant Says") && kd.from?.source === F, "a roundup's opening sentence gives way to a real headline, and the link goes with it", kd);
// headlines come In Capitals from our sources; the page writes them as sentences
const D3 = "Haynes reports that DeRozan was away from the team. The Nuggets and the Kings talked. Players said the front office will handle it.";
for (const [from, to, body, names] of [
  ["DeMar DeRozan Away From Nuggets, Sides May Part Ways", "DeMar DeRozan away from Nuggets, sides may part ways", D3, ["DeMar DeRozan", "Denver Nuggets"]],
  ["Stephen Curry To Undergo MRI On Right Knee", "Stephen Curry to undergo MRI on right knee", "", ["Stephen Curry"]],
  ["Cade Cunningham Out At Least Two More Weeks, Won't Qualify For Postseason Awards", "Cade Cunningham out at least two more weeks, won't qualify for postseason awards", "", ["Cade Cunningham"]],
  ["Trey Murphy's 'Heart Sank' When Pelicans Dealt Him", "Trey Murphy's 'heart sank' when Pelicans dealt him", "", ["Trey Murphy III"]],
  ["LeBron's Sixers Are All-In on Prediction Markets", "LeBron's Sixers are all-in on prediction markets", "", ["LeBron James"]],
  ["LeBron James Faces Bronny In Successful Return To L.A.", "LeBron James faces Bronny in successful return to L.A.", "Coach JJ Redick brought in Bronny James.", ["LeBron James"]],
  ["Lakers Sued by Charter Over $200M Annual TV Deal", "Lakers sued by Charter over $200M annual TV deal", "The team says Charter owes it money. A Charter lawyer said so.", ["Los Angeles Lakers"]],
  ["Karl-Anthony Towns, Knicks Agree To Four-Year Extension", "Karl-Anthony Towns, Knicks agree to four-year extension", "", ["Karl-Anthony Towns"]],
  ["Warriors Guard Heads To New York For All-NBA Dinner", "Warriors guard heads to New York for All-NBA dinner", "", []],
  ["Cooper Flagg has 41 points and 15 assists against the Suns", "Cooper Flagg has 41 points and 15 assists against the Suns", "", []]] as [string, string, string, string[]][]) ok(calm(from, body, names) === to, `a headline as a sentence: ${from}`, calm(from, body, names));
const dr = rows[at("DeMar")]; ok(dr.what.includes("Chris Haynes. Shams"), "notes about links are taken out", dr.what);
const bw = newsRows([{ ...stories[5], size: 40 }], items, () => null, now)[0]; ok(!bw.what.includes("12:48"), "time stamps are taken out", bw.what);
ok(lead({ title: "Bucks fire someone, according to ESPN's Shams Charania" }, []).title === "Bucks fire someone", "the reporter's credit is not part of a headline");
ok(freshAt({ firstAt: "2026-12-25T01:00:00Z" }, []) === "2026-12-25T01:00:00Z", "a game story keeps its own time");
ok(ago("2026-12-27T16:29:50Z", now) === "1 min ago" && ago("2026-12-26T23:13:12Z", now) === "17h ago" && ago("2026-12-25T02:00:00Z", now) === "Thursday", "ages are in Eastern days");

const quotes = [{ text: "What else am I gonna wear? I’m KD, I’mma wear KDs.", who: "Kevin Durant", about: "on still playing in Nikes after Nike ended his deal", url: "https://frontofficesports.com/article/kd/", source: F }, { text: "Me and him, that’s really like a brother of mine. Blood wouldn’t even make us closer.", who: "Trey Murphy III", about: "on Herb Jones, after 27 points in a win over the Pelicans", url: "https://www.talkbasket.net/1", source: "TalkBasket" }];
const d = { rows, quotes, checked: +now / 1000 - 3600 }, mine = renderNews(d, now, false), open = renderNews(d, now, true);
ok(mine.includes("didn’t travel") && !open.includes("didn’t travel") && open.includes("From Hoops Rumors"), "a visitor gets the headline and the link, not the article's words");
ok(mine.includes('href="/game/401910193"') && !/youtube|views/i.test(mine), "games open here, and there is no list of popular videos: he hated it");
ok(renderNews({ ...d, rows: [{ ...rows[0], title: "A <b>title</b>" }] }, now, true).includes("&lt;b&gt;"), "a headline can't hold code");
ok(open.includes("What players said") && open.indexOf('id="qs"') > open.indexOf('id="nl"') && open.includes('href="https://frontofficesports.com/article/kd/"') && !renderNews({ ...d, quotes: [] }, now, true).includes("What players"), "quotes sit under the stories with a link each, and a dull day has no heading");
ok(mine.includes(", rumor</span>") && mine.includes("Nate Duncan and Danny Leroux") && !mine.includes("Tim Legler"), "a rumor says so, and experts are named only where we know they talked about the deal");
ok(!mine.includes("may be out of date") && renderNews({ ...d, checked: +now / 1000 - 90000 }, now, true).includes("may be out of date"), "a feed that stopped is said on the page");
ok(renderNews({ ...d, rows: [] }, now, true).includes("No NBA stories"), "an empty list says so");
for (const t of ["LeBron James Exits New Youth League, Recommits to Nike"]) ok(sizeOf(t, 2) >= 60, `a star leaving a business is big: ${t}`, judge(t));
for (const t of ["LeBron James Leaves Game With Ankle Injury", "Kevin Durant Leads League In Scoring"]) ok(sizeOf(t, 2) < 60, `not big: ${t}`, judge(t));

/* ---------- the small drawings: real games of Dec 28 2026, from game_reports ---------- */
const nights = (s: string): TeamNight[] => s.split(" ").map((x, i) => { const [m, min] = x.split(","); return { night: String(i), m: +m, min: min === "" ? null : +min }; });
const curry = nights("-22,21 -3,30 -9, 20,27 5,32 17,31 12, 3,33 20,28 7,36 51,21 -7,6 -38, -21, -22, -28, 1, 19, -22, 2, -4, 1,31 25,27 10,30 -6,33 -23, -3,34 15,31 -10, -5,31 -8,30 1,32");
const demar = nights("-12,28 6,24 -20,29 13,26 7,24 -8,20 19, 12,22 -10,19 5,20 8,24 -12,14 4,25 9,22 6,18 -19,17 13,22 -13,21 -13, -16,10 13,30 -25,23 14,21 9,22 -7,21 -8,13 38,17 22,6 8, 23,");
const mri = { kind: "injury", title: "Stephen Curry to undergo MRI" } as const, hurt = playerFact(mri, 1, "Steph", curry), going = playerFact({ kind: "other", title: "DeRozan away from Nuggets" }, 1, "DeRozan", demar);
ok(hurt === "4-9 without Steph, 12-7 with him", "an injury gives the record without him and with him, and names him", hurt);
ok(going === "DeRozan played 24 minutes a game early on, 16 lately", "a player on his way out has his minutes falling", going);
ok(playerFact(mri, 3, "Steph", curry) === null, "a story about three injured players has no record: it would read as all of theirs (Hawks, Dec 28)");
ok(!playerFact({ kind: "injury", title: "x" }, 1, "x", demar.slice(0, 7)) && !playerFact({ kind: "other", title: "Curry signs a shoe deal" }, 1, "x", demar) && !playerFact({ kind: "other", title: "Curry could be traded" }, 1, "x", curry.filter((x) => x.min)), "nothing when it would say nothing: one missed game, a story not about playing, or minutes that held");
{ // Dec 29 2026: the page said he was getting an MRI five hours after the result
  const mk = (people = ["Stephen Curry"]) => ({ ...rows[0], game: null, title: "Stephen Curry to undergo MRI on right knee", people, at: "2026-12-28T14:00:41.000Z", link: "https://x.test/a" }), note = { pid: 163, c: "The Warriors announced Monday that Curry has been diagnosed with a right knee bone bruise and is considered day-to-day.", lc: "There's no structural damage.", ra: "2026-12-29T00:40Z" };
  const a = mk(), b = mk(), c = mk(["Stephen Curry", "Moses Moody"]), e = mk(); overtake(a, "injury", note); overtake(b, "injury", { ...note, ra: "2026-12-28T10:00Z" }); overtake(c, "injury", note); overtake(e, "injury", { ...note, c: "Lillard (calf) is questionable to play in Tuesday's game against the Nets, per Chris Haynes of Amazon." });
  ok(a.title === "Curry has been diagnosed with a right knee bone bruise and is considered day-to-day" && a.at === "2026-12-29T00:40:00.000Z" && a.link === null && a.was?.includes("MRI"), "a newer injury report takes the old headline's place", a.title);
  ok(!b.was && !c.was && e.title === "Lillard is questionable to play in Tuesday's game against the Nets", "an older report changes nothing, nor does one man's report on a story about several", e.title);
}
const side = (short: string, color: string) => ({ short, color }) as any, game = (d: number[][], team: string) => gamePic({ home: side("Mavericks", "#0064b1"), away: side("Suns", "#29127a"), why: { diff: d.map(([x, y]) => ({ x, y })) } as any }, team), G = [[0, 0], [900, 5], [2032, -14], [2880, 8]];
const line = game(G, "Mavs"), lost = game(G, "Suns"), easy = game([[0, 0], [900, 12], [2880, 20]], "Mavs");
ok(drawPic(line!, "b").includes("down <b>14</b>, won by <b>8</b>") && drawPic(lost!, "b").includes("up <b>14</b>, lost by <b>8</b>") && />won by <b>20</.test(drawPic(easy!, "b")) && !game([[0, 0]], "Mavs"), "a game shows its line, and the comeback when there was one");
const drawn = renderNews({ ...d, rows: rows.map((r, i) => (i === 0 ? { ...r, pic: line } : i === 1 ? { ...r, fact: hurt } : i === 2 ? { ...r, pic: { k: "season", games: [] } as any } : r)) }, now, true); ok((drawn.match(/class="nr two"/g) ?? []).length === 1 && drawn.includes(">4-9 without Steph, 12-7 with him<") && !drawn.includes("undefined"), "only a game's line stands beside its story; a record is words under the headline, and a graph saved by the old page is left out");
ok(renderNews({ ...d, rows: [{ ...rows[0], game: null, title: "Stephen Curry to undergo MRI", people: ["Stephen Curry"] }] }, now, true).includes(">Steph to undergo MRI<"), "names are the ones fans use");
ok(JSON.stringify(facesFor([{ pic: line, pid: 163 }, { pid: 401 }, { pid: 163 }, { pid: 401 }, { pid: 999999 }, { pid: null }])) === "[null,401,null,null,null,null]", "a story without a drawing gets its star's poster, once a page, and nothing for a player we haven't drawn");
const face = renderNews({ ...d, rows: [{ ...rows[0], game: null, pic: { k: "face", pid: 401, team: "20" } }] }, now, true); ok(face.includes("/f/player-401-") && !face.includes("<p></p>"), "a poster needs no caption");
const spoke = renderNews({ ...d, quotes: [{ ...quotes[0], face: { pid: 183, team: "10" } }, quotes[1]] }, now, true).split('id="qs"')[1]; ok((spoke.match(/<svg class="pl"/g) ?? []).length === 1 && (spoke.match(/two qf/g) ?? []).length === 1, "a quote has its speaker's poster, and one without a poster takes the whole width");
const brief = { top: '<section class="bn"><h1>One idea</h1></section>', more: "<section><h2>Smaller</h2></section>" }, whole = renderNews(d, now, true, brief);
ok(!whole.includes("<h1>News</h1>") && ["One idea", "The news", 'id="nl"', "Smaller", "What players said"].every((x, i, a) => !i || whole.indexOf(a[i - 1]) < whole.indexOf(x)) && open.includes("<h1>News</h1>"), "brief, stories, smaller points, quotes; without a brief the page has its name");
{ // when he is back, from real lines of the injury report of Dec 28 2026
  const late = new Date("2026-12-29T05:45:00Z"), b = (c: string, ra = "2026-12-28T23:10Z", lc = "", t = late) => backOn({ c, lc, ra }, t);
  for (const [c, ra, want, lc] of [
    ["Lillard (calf) is questionable to play in Tuesday's game against the Nets.", "2026-12-29T01:24Z", "Maybe tonight"], ["Diabate (concussion-like symptoms) is listed as probable for Tuesday's game against Orlando.", "2026-12-28T22:34Z", "Likely tonight"],
    ["The Warriors announced Monday that Curry has been diagnosed with a right knee bone bruise and is considered day-to-day.", "2026-12-29T00:40Z", "Day to day"], ["Johnson (ankle) has progressed to on-court activities and he'll be re-evaluated in 7-10 days, Brad Rowland of the Locked On Podcast Network reports.", "2026-12-28T23:10Z", "Jan 4 or later"],
    ["Barnes (right knee strain) has resumed on-court activities as part of his return-to-play progression and will be re-evaluated in one week, per Marc J. Spears of ESPN.com.", "2026-12-28T19:09Z", "Jan 4 or later"], ["Cunningham (knee) has progressed to on-court basketball activity, and his status will be updated in two weeks.", "2026-12-26T22:11Z", "Jan 9 or later"],
    ["Kuminga (right shoulder AC joint sprain) is expected to miss three to four weeks, per Shams Charania of ESPN.", "2026-12-28T21:23Z", "Jan 18 to 25"], ["Edwards (knee) is aiming for a mid-to-late January return, Shams Charania of ESPN reports.", "2026-12-24T19:06Z", "Mid to late January"],
    ["Wiggins (left Achilles tendinitis) is progressing in his rehabilitation and will be re-evaluated in approximately seven to 10 days, per Brad Rowland.", "2026-12-28T23:11Z", "Jan 4 or later"], ["Brooks remains week-to-week in his recovery from a left knee strain, Hayden Cilley of ClutchPoints.com reports.", "2026-12-24T00:34Z", "Week to week"],
    ["Duren (hamstring) has been ruled out for Sunday's game against Portland.", "2026-12-27T18:33Z", "No date yet"], ["Irving (left knee injury management) is out for Tuesday's game against the Heat.", "2026-12-28T22:51Z", "Not tonight"], ["Jones is questionable to return to Monday's game against the Timberwolves due to a right adductor strain, Brendan Vogt reports.", "2026-12-29T04:42Z", "Day to day"],
    ["Murray will miss at least one more week as he continues to recover from a left ankle injury, Sean Cunningham reports.", "2026-12-24T01:01Z", "Dec 30 or later"], ["Holmgren (knee) had surgery.", "2026-11-01T01:01Z", "Next season", "He is out for the season."]] as [string, string, string, string?][]) ok(b(c, ra, lc) === want, `back: ${want}: ${c.slice(0, 50)}`, b(c, ra, lc));
  ok(b("Johnson (ankle) will be re-evaluated in one week.", "2026-12-10T12:00Z") === "No date yet", "a date that has passed is not shown");
  const man = (pid: number, name: string, c: string, ra = "2026-12-28T23:00Z"): HurtNote => ({ pid, espn: String(pid), name, abbr: "AA", team: "1", status: "Out", c, lc: null, ra }), T = { teams: [{ abbr: "AA", men: [["A", 5, 3], ["B", 4, 2], ["C", 0.5, 9], ["D", 6, 2], ["E", 3, 20]].map(([name, worth, missed]) => ({ name, worth, missed })) }] } as any;
  const got = pickHurt([man(1, "A", "x"), man(2, "B", "x"), man(3, "C", "x"), man(4, "D", "D (illness) is out."), man(5, "E", "x", "2026-12-01T00:00Z"), man(6, "F", "x")], [{ id: 7, pids: [6] }, { id: 8, pids: [2, 3] }], T, late).map((x) => `${x.n.name}${x.story ?? ""}`).join();
  ok(got === "B8,F7,A", "the table: men from the stories, then stars with a new line; no illness, no bench player from a list, nobody whose news is weeks old", got);
}
{ // the writer's lines are checked against what it read
  const t: Told = { id: 5, sig: "", title: "Wolves' Kuminga to miss 3-4 weeks with shoulder sprain", rumor: false, text: "Kuminga is expected to miss three-to-four weeks. Jaden McDaniels and Trey Lyles are among the candidates for more minutes. He signed a $12.4MM deal." }, R = (head: string, why = "", same: number | null = null) => readLines({ stories: [{ id: 5, head, why, same }], lead: 5 }, [t], [9]);
  const good = R("Kuminga is out 3 to 4 weeks.", "He sprained a shoulder. McDaniels and Lyles should get more minutes.", 9).lines.get(5); ok(good?.head === "Kuminga is out 3 to 4 weeks" && good.why.includes("Lyles") && good.same === 9, "a true line passes", good);
  ok(!R("Kuminga is out 6 weeks").lines.size && !R("Edwards and Kuminga are out").lines.size && R("Kuminga is out 3 to 4 weeks", "Dosunmu starts.").lines.get(5)?.why === "" && R("Kuminga is out 3 to 4 weeks", "He is averaging 14.3 points.").lines.get(5)?.why === "", "a number or a name that isn't in the story is dropped, the headline alone if only the line under it is wrong");
  ok(!R("Kuminga won't play tonight").lines.size && R("Kuminga is out", "", 77).lines.get(5)?.same === null && R("Kuminga is out").lead === 5, "no day that is wrong tomorrow, and only stories it was shown");
}
const late = renderNews(d, now, true, { ...brief, missed: '<a class="mb" hidden>Old</a>' }); ok(late.indexOf("One idea") < late.indexOf('class="mb"') && late.indexOf('class="mb"') < late.indexOf("The news") && /<li class="ns" data-c="o[nf]+" data-at="\d{13}" data-s="\d+"/.test(late), "a missed brief sits under today's, and each story carries its time and size for catching up");

(async () => {
  { // a player traded in midseason counts only since the trade, and a game against his old team is still his new team's
    const db = new DatabaseSync(":memory:"), put = (night: string, home: string, away: string, hs: number, as: number, him?: [string, number]) => db.prepare("INSERT INTO g VALUES ('ok','regular','2026-27',?,?,?,?,?,?)").run(night, home, away, hs, as, JSON.stringify({ players: him ? [{ side: him[0], id: "7", min: him[1] }] : [] }));
    db.exec("CREATE TABLE g (status TEXT, phase TEXT, season TEXT, night TEXT, home TEXT, away TEXT, home_score INT, away_score INT, facts TEXT); CREATE VIEW game_reports AS SELECT * FROM g");
    put("2026-11-01", "BKN", "BOS", 90, 100); put("2026-11-03", "BKN", "NO", 99, 100, ["away", 30]); put("2026-11-05", "NO", "BOS", 90, 100, ["home", 30]); put("2026-11-07", "BKN", "BOS", 90, 100); put("2026-11-09", "NO", "BKN", 90, 104, ["away", 33]); put("2026-11-11", "BKN", "MIA", 110, 104, ["home", 0]);
    const qk = async (q: string, b: unknown[] = []) => db.prepare(q).all(...(b as any[])) as any[], mine = async (t: string) => (await teamNights(qk, "2026-27", "7", t)).map((x) => `${x.m}:${x.min}`).join();
    ok(await mine("BKN") === "-10:null,14:33,6:null", "games since a trade", await mine("BKN"));
  }
  const f = process.argv.indexOf("--html");
  if (f > 0) for (const visitor of [false, true]) {
    const font = `data:font/woff2;base64,${Buffer.from(await fontFile().arrayBuffer()).toString("base64")}`;
    fs.writeFileSync(process.argv[f + 1].replace(/\.html$/, visitor ? "-visitor.html" : ".html"), (await newsHtml({ ...d, quotes: quotes.map((q, i) => (i ? q : { ...q, face: { pid: 183, team: "10" } })), rows: rows.map((r, i) => ({ ...r, pic: [line, { k: "face", pid: 163, team: "9" } as const, null, { k: "face", pid: 354, team: "18" } as const][i] ?? null, fact: [null, hurt, going][i] ?? null })) }, now, visitor, { missed: ["Sunday", "Saturday"].map((x, k) => `<a class="mb" hidden data-at="${Date.parse(`2026-12-${27 - k}T11:35:00Z`)}" href="/brief/2026-12-${27 - k}"><span>${x}’s brief, which you missed</span><b>One idea about another team, in a sentence of the usual length</b></a>`).join(""), top: `<section class="bn"><p class="bw">This morning’s brief, Sunday</p><h1>One idea about one team</h1><p class="bc">It should hold.</p><div class="sd"><div class="sk"><b style="font-size:27px">33.9%</b>from three in December</div><div class="sb"><b>The threes stopped.</b> Bottom seven.</div></div><a class="bm" href="/brief">Chart, sources and earlier days</a></section>`, more: "" }).text()).replaceAll(FONT_PATH, font));
  }
  console.log(fails ? `${fails} of ${n} failed` : `news: ${n} checks passed`); process.exit(fails ? 1 : 0);
})();
