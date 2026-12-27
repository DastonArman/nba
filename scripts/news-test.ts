/** The News page: order, headlines, what a visitor may see. Stories are the real list of Dec 27 2026, 11:30 AM ET, article text cut short; who talked about each one is made up for the test. Run: npm run test:news. `--html <file>` also writes the page, for scripts/layout-check.mjs. */
import * as fs from "fs";
import { judge, sizeOf, type BigStory } from "../src/bigstories";
import { ago, calm, freshAt, lead, newsHtml, newsRows, renderNews, type Article } from "../src/news";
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

ok(rows.slice(0, 5).map((r) => r.team).join() === "Nuggets,Mavs,Pistons,Knicks,76ers", "the top five", rows.map((r) => [r.title, Math.round(r.rank)]));
ok(at("Las Vegas") < 0 && at("Anthony Edwards") < 0, "a story leaves after three days, and a mention in a roundup doesn't bring it back");
ok(at("LeBron") > at("Jaylen Brown") && at("LaVine") > 0 && at("Bulls Waive") < 0 && at("Caleb Wilson") < 0, "small news sits low, waivers and role players due back are left out, and a rumor his experts are on stays");
const kd = lead(stories[1], stories[1].itemIds.map((i) => items.get(i)!));
ok(kd.title.startsWith("Kevin Durant Says") && kd.from?.source === F, "a roundup's opening sentence gives way to a real headline, and the link goes with it", kd);
ok(calm("Wolves' Anthony Edwards Aiming To Return In 3-4 Weeks") === "Wolves' Anthony Edwards Aiming to Return in 3-4 Weeks" && calm("Cunningham Out At Least Two Weeks: A Guide To It") === "Cunningham Out at Least Two Weeks: A Guide to It", "short words in lower case");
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
ok(mine.includes("<span>Rumor</span>") && mine.includes("Nate Duncan and Danny Leroux") && !mine.includes("Tim Legler"), "a rumor says so, and experts are named only where we know they talked about the deal");
ok(!mine.includes("may be out of date") && renderNews({ ...d, checked: +now / 1000 - 90000 }, now, true).includes("may be out of date"), "a feed that stopped is said on the page");
ok(renderNews({ ...d, rows: [] }, now, true).includes("No NBA stories"), "an empty list says so");
for (const t of ["LeBron James Exits New Youth League, Recommits to Nike"]) ok(sizeOf(t, 2) >= 60, `a star leaving a business is big: ${t}`, judge(t));
for (const t of ["LeBron James Leaves Game With Ankle Injury", "Kevin Durant Leads League In Scoring"]) ok(sizeOf(t, 2) < 60, `not big: ${t}`, judge(t));

(async () => {
  const f = process.argv.indexOf("--html");
  if (f > 0) for (const visitor of [false, true]) {
    const font = `data:font/woff2;base64,${Buffer.from(await fontFile().arrayBuffer()).toString("base64")}`;
    fs.writeFileSync(process.argv[f + 1].replace(/\.html$/, visitor ? "-visitor.html" : ".html"), (await newsHtml(d, now, visitor).text()).replaceAll(FONT_PATH, font));
  }
  console.log(fails ? `${fails} of ${n} failed` : `news: ${n} checks passed`); process.exit(fails ? 1 : 0);
})();
