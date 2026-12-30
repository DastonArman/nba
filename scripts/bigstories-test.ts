/** The shared list of stories: what counts as big, who a story is about, and that it is saved once. Real Hoops Rumors headlines and openings, Dec 17 to 26 2026. Run: npm run test:bigstories */
import { DatabaseSync } from "node:sqlite";
import { newsPage, newsTick, savedNews } from "../src/news";
import * as fs from "fs";
import { gunzipSync } from "node:zlib";
import { buildReport, REPORT_DDL } from "../src/gamereport";
import type { PlayerLine } from "../src/live";
import { BIG, bigStories, bigStoriesTick, featsIn, gameStoriesTick, judge, sameStory, storyFrom, weightOf, type Weight } from "../src/bigstories";
import { buildIndex, nameNorm, type NameRow } from "../src/names";
import { bnItems, wanted } from "../src/kbbn";
import { isNba } from "../src/kbfos";
import { parseFeed } from "../src/kbhoops";

let fails = 0, n = 0;
const ok = (c: unknown, msg: string, more?: unknown) => { n++; if (!c) { fails++; console.log("FAIL", msg, more === undefined ? "" : JSON.stringify(more)); } };
const TEAMS: [string, string][] = [["Milwaukee Bucks", "bucks"], ["Oklahoma City Thunder", "thunder"], ["Denver Nuggets", "nuggets"], ["New York Knicks", "knicks"], ["Houston Rockets", "rockets"], ["Detroit Pistons", "pistons"], ["Atlanta Hawks", "hawks"], ["Raptors Toronto", "raptors"], ["Indiana Pacers", "pacers"], ["Philadelphia 76ers", "sixers"], ["Miami Heat", "heat"], ["Utah Jazz", "jazz"], ["Los Angeles Lakers", "lakers"], ["LA Clippers", "clippers"], ["Minnesota Timberwolves", "wolves"], ["Orlando Magic", "magic"], ["Sacramento Kings", "kings"], ["Golden State Warriors", "warriors"], ["Portland Trail Blazers", "blazers"], ["Cleveland Cavaliers", "cavs"]];
const PEOPLE: [string, string, Weight][] = [["Kawhi Leonard", "raptors", 2], ["Scottie Barnes", "raptors", 2], ["Tyrese Haliburton", "pacers", 2], ["Ajay Mitchell", "thunder", 1], ["Aaron Wiggins", "hawks", 1], ["Goga Bitadze", "magic", 0], ["Gary Trent Jr.", "blazers", 0], ["Kevin Durant", "rockets", 2], ["Karl-Anthony Towns", "knicks", 2], ["Jalen Brunson", "knicks", 2], ["DeMar DeRozan", "nuggets", 2], ["Nikola Jokic", "nuggets", 2], ["Cade Cunningham", "pistons", 2], ["Joel Embiid", "sixers", 2], ["LeBron James", "sixers", 2], ["Zach LaVine", "kings", 1], ["Luka Doncic", "lakers", 2], ["Aaron Gordon", "clippers", 1], ["Anthony Edwards", "wolves", 2], ["Jaylon Tyson", "cavs", 1], ["Kobe Bufkin", "jazz", 0], ["Rui Hachimura", "nuggets", 1], ["Stephen Curry", "warriors", 2]];
const teamKey = (nick: string) => nameNorm(TEAMS.find((t) => t[1] === nick)![0]);
const names: NameRow[] = [...TEAMS.map(([name]) => ({ key: nameNorm(name), name, kind: "team" as const, active: 1, team: null })), ...PEOPLE.map(([name, t]) => ({ key: name.toLowerCase(), name, kind: "person" as const, active: 1, team: teamKey(t) }))];
const ix = buildIndex(names, TEAMS.map(([name, s]) => ({ spelling: s, key: nameNorm(name) })));
const weight = (k: string): Weight => PEOPLE.find((p) => p[0].toLowerCase() === k)?.[2] ?? 0;
let id = 0; const read = (title: string, body = "", at = "2026-12-20T12:00:00.000Z") => storyFrom({ id: ++id, title, body, at }, ix, weight);

ok(weightOf(18.6, 9.2, 33) === 2 && weightOf(22, 3, 33) === 2 && weightOf(13, 2, 24) === 1 && weightOf(6, 2, 28) === 1 && weightOf(6, 1, 15) === 0, "who counts as a star");

for (const [title, kind, who] of [
  ["Kawhi Leonard (Knee) Undergoes Arthroscopic Surgery, Out Through All-Star Break", "injury", "kawhi leonard"],
  ["Tyrese Haliburton (Hamstring) Facing Another Extended Absence", "injury", "tyrese haliburton"],
  ["Ajay Mitchell Suffers Season-Ending Torn Left ACL, MCL", "injury", "ajay mitchell"],
  ["Cade Cunningham Out At Least Two More Weeks, Won't Qualify For Postseason Awards", "injury", "cade cunningham"],
  ["Bucks Found Guilty Of Salary Cap Circumvention For Gary Trent Jr.'s Contract", "ruling", "gary trent jr."],
  ["NBA's Board Of Governors Unanimously Approves Las Vegas Expansion Team", "expansion", undefined],
  ["Bucks Fire General Manager Jon Horst", "firing", "milwaukee bucks"],
  ["Karl-Anthony Towns, Knicks Agree To Four-Year Extension", "extension", "karl-anthony towns"],
  ["DeMar DeRozan Away From Nuggets, Sides May Part Ways", "other", "demar derozan"],
] as [string, string, string | undefined][]) { const f = read(title); ok(f && f.size >= BIG && f.kind === kind && f.main[0] === who, `big: ${title}`, f); }

for (const title of ["Aaron Wiggins Out At Least 10-14 Days With Achilles Tendinitis", "Goga Bitadze Sustains Season-Ending Ruptured Pectoral Tendon", "Scottie Barnes (Right Knee) Out At Least One Week", "Cavs' Jaylon Tyson (Right Ankle) To Miss At Least 7-10 Days", "Jazz To Waive Kobe Bufkin", "Gary Trent Jr. To Sign With Blazers After Being Cut By Bucks", "Sixers' Embiid: &#8216;I'm Not Getting Traded'", "Heat Are Reportedly Zach LaVine's Top Choice If He's Bought Out", "Bucks Evaluating Future Of General Manager Jon Horst", "NBA's Asking Price A &#8216;Barrier' In Seattle Expansion Talks", "Nikola Jokic, Ja Morant Fined $25K By NBA", "Luka Doncic Not Expected To Require MRI After Injuring Quad"]) { const f = read(title); ok(!f || f.size < BIG, `not big: ${title}`, f); }

// The opening of a roundup counts when it is big and new, and never when it looks back.
const nike = read("Rockets Notes: Durant, Smith, Adams, Thompson", "Rockets forward Kevin Durant, who previously signed a lifetime endorsement deal with Nike, had his partnership with the company terminated on Monday, according to ESPN's Shams Charania.\n\nNike didn't publicly share a reason.");
ok(nike && nike.size >= BIG && nike.main[0] === "kevin durant" && nike.also.includes("houston rockets"), "Nike and Durant, found at the top of a roundup", nike);
for (const b of ["Speaking for the first time on Thursday about the trade sending Aaron Gordon to the Clippers, Nuggets head coach David Adelman admitted that it was a tough 24 hours.", "Aaron Gordon is expected to face his former team tonight as he makes his Clippers debut against the Nuggets, who traded him to L.A. last week, per Ohm Youngmisuk of ESPN.", "Jalen Brunson is still trying to shake off the lingering effects of the wrist surgery he underwent in the summer and is set to miss his first game of the season on Monday.", "Rui Hachimura took over Aaron Gordon's spot in the starting lineup as the Nuggets played their first game tonight after this week's trade with the Clippers, according to Bennett Durando.", "The Warriors have ruled out guard Stephen Curry (right elbow injury management) for Tuesday."])
  ok(!read("Team Notes: Several, Names", b), `a roundup opening that is not big news: ${b.slice(0, 60)}`);
// Dec 27 2026: the background sentence of a Porter note topped the News page as a new trade. The real one was about Michael Porter Jr. and the Pelicans.
const old = "Several reports earlier this month indicated that the Knicks hoped to retain Kevin Durant on a long-term contract after they acquired him in a trade with Houston", mild = "The Knicks hope to retain Kevin Durant after they acquired him in a trade with Houston";
ok(!read("Southwest Notes: MPJ, Flagg, Bogdanovic, Spurs", `${old}. He is noncommittal.`) && !read("Knicks Notes: Durant, Hart", `${mild}. More.`), "an old trade in a roundup's background is not a new trade");
ok(read("Knicks Notes: Durant, Hart", "The Knicks have acquired Kevin Durant in a trade with Houston. More.")?.kind === "trade", "a new trade at the top of a roundup still counts");
for (const t of ["Hoops Rumors Glossary: Starter Criteria", "Hoops Rumors Live Chat: 12/23/2026", "NBA Players Who Can't Be Traded This Season", "More Notes On Nuggets/Clippers Trade"]) ok(!read(t, "The NBA has suspended Kevin Durant."), `not a story: ${t}`);
ok(read("Haynes: DeRozan's Future With Nuggets &#8216;In Question'", "DeMar DeRozan's future with the Nuggets is in question, Chris Haynes reports.")?.main[0] === "demar derozan", "a last name in the headline is settled by the first sentence");
ok(judge("LeBron James Faces Bronny In Successful Return To L.A.").kind !== "injury", "a return to a city is not a return from injury");
ok(judge("Raptors Rule Out Kawhi Leonard Another Week").lift[2] < 45, "one more week is not a long absence");
ok(judge("Wizards Ship Anthony Davis to Warriors for Package Involving Draymond Green").kind === "trade" && judge("Wizards Send Anthony Davis To Warriors For Picks").kind === "trade" && judge("LeBron James Sends Message To Young Fans").kind !== "trade" && judge("Lakers Send Assistant To G League For Season").kind !== "trade", "shipping or sending a player for something is a trade");
ok(judge("Clippers Trade Kawhi Leonard To Raptors").kind === "trade" && judge("Kings Acquire Zach LaVine").kind === "trade" && judge("Trade Rumors: Davis, Embiid").kind !== "trade", "trades");

// Headlines the rule had not seen when it was written (archive pages of June, November and December 2026). It got two of 63 wrong, both fixed: "Another Week" and "Could Be Approved". Star weights were set by hand for that count; some names below are swapped for ones in this test's list.
ok(read("Grizzlies Trade Kawhi Leonard To Trail Blazers")!.size >= BIG && read("Nuggets Trade Aaron Gordon To Clippers In Five-Player Deal")!.size >= BIG && read("Cade Cunningham To Miss At Least Two More Weeks")!.size >= BIG, "real trades and a star's long absence");
const swap = read("Nets Trade LaVine, Draft Picks To Pelicans For Embiid", "The Nets have agreed to trade Zach LaVine and two picks to New Orleans for Joel Embiid, sources tell ESPN.");
ok(swap && swap.size >= BIG && swap.main.length === 2, "a trade headline with last names only", swap);
for (const t of ["Vegas Franchise Could Be Approved Next Week; Expansion Valuations Total $18.5 Billion", "Nuggets, Hornets Have Discussed Gordon, Reid Swap", "Raptors Rule Out Kawhi Leonard Another Week", "Spurs Re-Sign Harrison Barnes"]) { const f = read(t); ok(!f || f.size < BIG, `not big: ${t}`, f); }

const reporter = read("Rockets Notes: Durant, Thompson", "Rockets forward Joel Embiid had his partnership with Nike terminated on Monday, according to ESPN's Zach LaVine. More.");
ok(reporter && reporter.main.join() === "joel embiid", "who reported it is not who it is about", reporter);

// Front Office Sports: real headlines from its feed, Dec 24 to 26 2026; the sentences are ours unless noted.
for (const [title, kind, who] of [["Lakers Sued by Charter Over $200M Annual TV Deal", "ruling", "los angeles lakers"], ["Kevin Durant Says 'My Heart Is With Nike' After Losing Lifetime Deal", "other", "kevin durant"], ["Stephen Curry Signs Extension With Under Armour", "other", "stephen curry"]]) { const f = read(title); ok(f && f.size >= BIG && f.kind === kind && f.main[0] === who && f.happened, `big: ${title}`, f); }
for (const t of ["Goga Bitadze Signs Sneaker Deal With Puma", "Kevin Durant Could Sign Shoe Deal With Adidas", "Lakers Could Be Sued Over TV Deal"]) { const f = read(t); ok(!f || f.size < BIG, `not big: ${t}`, f); }
const sports = "It was a big night. Nobody commented. The NBA watched.", nba = (title: string, body = sports) => isNba({ title, body }, ixTeams), ixTeams = buildIndex(names, [...TEAMS.map(([name, s]) => ({ spelling: s, key: nameNorm(name) })), { spelling: "bucs", key: "milwaukee bucks" }]);
ok(nba("Lakers Sued by Charter Over $200M Annual TV Deal", "Charter is suing the Lakers. It was filed Wednesday. The Lakers play the Sixers on Friday.") && nba("Jaylen Brown's Anta Deal Adds to NBA Sneaker Shake-Up") && nba("Kevin Durant Says 'My Heart Is With Nike' After Losing Lifetime Deal", "Durant wants to return. He said so. He is an NBA star."), "NBA articles are kept");
for (const [t, b] of [["Northwestern Has Money, Momentum, and CFP Ambitions", "Northwestern has a goal. The NBA is not it."], ["Bills' $330 Million Super Bowl Bet on Josh Allen Closer Than Ever to Paying Off", sports], ["How the NHL Threads the Winter Classic Between the Football Slate", "The Kings played. Fans came. The NBA plays too."], ["Bucs Loss Imperils Playoff Chances", "An NFL team lost. It was close. The NBA is on Christmas too."], ["Kings Name New Captain", "Los Angeles has a captain. He skates."], ["Kings Sued Over Arena", "It was filed Wednesday. A judge has it. The NHL team shares a building with the Lakers."]]) ok(!nba(t, b), `another sport: ${t}`);

const xml = (n: number) => `<item><title>Lakers Sued &#038; More</title><link>https://frontofficesports.com/article/x/</link><guid isPermaLink="false">https://frontofficesports.com/?p=${n}</guid><pubDate>Thu, 24 Dec 2026 17:36:06 +0000</pubDate><description>One line.</description><content:encoded><![CDATA[<p>${"Charter is suing the team. ".repeat(n)}</p><p>Subscribe to our newsletter.</p>]]></content:encoded></item>`;
const fed = parseFeed(xml(40) + xml(2), { source: "Front Office Sports", id: "fos", via: "fos-rss", minBody: 600 });
ok(fed.items.length === 1 && fed.skippedTeasers === 1 && fed.items[0].external_id === "fos:https://frontofficesports.com/?p=40" && fed.items[0].source === "Front Office Sports" && fed.items[0].body.startsWith("Charter is suing"), "the whole article is read, a newsletter plug doesn't drop it, and a stub is skipped", fed);

// BasketNews: real headlines, Dec 21 to 29 2026 (names swapped for ones in this test's list); the sentences are ours.
const talk = (title: string, body = "He said it on a podcast. The NBA star answered.") => wanted({ title, body }, ixTeams);
for (const t of ["Kevin Durant blasted by former LeBron James teammate amid Cavs-Warriors debate", "LeBron James gets honest about Luka Doncic, Lakers ahead of Christmas game", "Bucks fire general manager after Gary Trent Jr. NBA punishment", "Stephen Curry mocked by Celtics legend after Warriors trade"]) ok(talk(t), `BasketNews, kept: ${t}`);
for (const t of ["EuroLeague Injury Report (updated daily)", "NBA Trade Deadline 2026-27: Tracker and rumors", "Knicks in serious trade talks for Pelicans center, potential package revealed", "Miami Heat express trade interest in $40M forward, per NBA insider", "Crvena Zvezda send former NBA forward to EuroLeague rival", "Inside Virtus' success: How Bologna chases playoffs despite lower budget?", "Lakers reveal Luka Doncic final status vs Grizzlies", "Luka Doncic injury report: Lakers announce big status update vs. Rockets", "New Zalgiris head coach confirms transfer plans"]) ok(!talk(t), `BasketNews, left out: ${t}`);
const bn = bnItems(`<item><title>Durant answers</title><description><![CDATA[<p>${"He answered them all. ".repeat(30)}</p>]]></description><pubDate>Mon, 28 Dec 2026 15:51:40 +0000</pubDate><link>https://basketnews.com/news-1-a.html#utm_medium=rss</link><guid>https://basketnews.com/news-1-a.html#utm_medium=rss&amp;utm_content=news</guid></item>`).items;
ok(bn.length === 1 && bn[0].url === "https://basketnews.com/news-1-a.html" && bn[0].external_id === "bn:https://basketnews.com/news-1-a.html" && bn[0].body.startsWith("He answered"), "an article is saved under its plain address", bn);

// Dec 29 2026: one trade was saved as three stories.
{ const as = (f: any) => ({ ...f, updated: f.at }), first = read("Lakers To Trade Joel Embiid To Warriors", "The Warriors and Lakers have reached an agreement on a trade that will send Joel Embiid to Golden State. Forward Zach LaVine will head to Los Angeles in the deal.")!;
  const same = (title: string, body: string) => { const f = read(title, body); return !!f && sameStory(as(first), f); };
  ok(!read("More On AD Blockbuster: Green, Reactions, Grades", "Speaking to reporters after Sunday's win, Stephen Curry vowed to fix his play."), "more on a story is not a new story");
  ok(same("Lakers Ship Joel Embiid to Warriors for Package Involving Zach LaVine", "Golden State is acquiring Embiid.") && same("Warriors Trade Zach LaVine To Lakers For Joel Embiid", "It is done.") && same("Warriors Trade Zach LaVine To Lakers", "It is done."), "one trade told three ways is one story");
  ok(!same("Warriors Trade Stephen Curry To Jazz", "The Warriors, who acquired Joel Embiid on Tuesday, have traded Stephen Curry to Utah.") && !same("Knicks Trade Jalen Brunson To Kings", "It is done."), "a second trade by the same team is its own story"); }

/* ---------- saved in the real tables ---------- */
function d1(db: DatabaseSync): any {
  const go = (sql: string, a: unknown[]) => db.prepare(sql).all(...(a as any[])) as any[];
  const stmt = (sql: string, args: unknown[] = []): any => ({ bind: (...a: unknown[]) => stmt(sql, a), first: async () => go(sql, args)[0] ?? null, all: async () => ({ results: go(sql, args), meta: {} }), run: async () => { const r = db.prepare(sql).run(...(args as any[])); return { results: [], meta: { changes: Number(r.changes) } }; } });
  return { prepare: (sql: string) => stmt(sql), batch: async (s: any[]) => { const r = []; for (const x of s) r.push(await x.all()); return r; } };
}
async function main() {
  const db = new DatabaseSync(":memory:"), stats = new DatabaseSync(":memory:"); db.exec("PRAGMA foreign_keys = ON");
  db.exec(`CREATE TABLE sources (id INTEGER PRIMARY KEY, name TEXT); CREATE TABLE items (id INTEGER PRIMARY KEY, source_id INTEGER, title TEXT, body TEXT, published_at TEXT);
    CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE names (key TEXT PRIMARY KEY, name TEXT, kind TEXT, active INTEGER, team TEXT, stats_id INTEGER, proof TEXT DEFAULT 'espn:0'); CREATE TABLE name_spellings (spelling TEXT PRIMARY KEY, key TEXT);
    CREATE TABLE positions (id INTEGER PRIMARY KEY, item_id INTEGER, speaker TEXT, facet TEXT, variant TEXT, status TEXT, centrality TEXT, said_at TEXT, kind TEXT, act_detail TEXT, speech_act TEXT); CREATE TABLE position_entities (position_id INTEGER, who TEXT, heard TEXT, entity TEXT, role TEXT);
    CREATE TABLE source_ratings (person TEXT, strength TEXT, rating TEXT); INSERT INTO source_ratings VALUES ('Nate Duncan','iq','Gold'), ('Adam Mares','trade_cap','Expert'), ('Ben Taylor','iq','Gold'), ('Tim Legler','analytics','Average'); INSERT INTO sources VALUES (1, 'Hoops Rumors'), (2, 'Another'), (3, 'Front Office Sports');`);
  db.exec(fs.readFileSync("migrations/0020_stories.sql", "utf8"));
  stats.exec("CREATE TABLE stat_latest (source TEXT, dataset TEXT, phase TEXT, split TEXT, entity_kind TEXT, entity_id INTEGER, season TEXT, vals TEXT)");
  const addName = db.prepare("INSERT INTO names (key, name, kind, active, team, stats_id) VALUES (?, ?, ?, ?, ?, ?)");
  names.forEach((x, i) => addName.run(x.key, x.name, x.kind, x.active, x.team, i));
  for (let i = 0; i < 1000; i++) addName.run(`filler ${i}`, `Filler Q${i}`, "person", 0, null, null); // the real list refuses to load when it looks incomplete
  for (const [name, s] of TEAMS) db.prepare("INSERT INTO name_spellings VALUES (?, ?)").run(s, nameNorm(name));
  names.forEach((x, i) => { if (x.kind === "person") stats.prepare("INSERT INTO stat_latest VALUES ('pbpstats','totals','regular','player','player',?,'2024-25',?)").run(i, JSON.stringify({ GamesPlayed: 10, Points: [50, 130, 250][weight(x.key)], Minutes: 200, Assists: 10 })); });
  const post = (i: number, title: string, at: string, body = "", src = 1) => db.prepare("INSERT INTO items (id, source_id, title, body, published_at) VALUES (?, ?, ?, ?, ?)").run(i, src, title, body, at);
  post(1, "Thunder's Ajay Mitchell Suffers Apparent Left Knee Injury", "2026-12-19T02:15:16.000Z");
  post(2, "Ajay Mitchell Suffers Season-Ending Torn Left ACL, MCL", "2026-12-19T19:22:00.000Z");
  post(3, "Haynes: DeRozan's Future With Nuggets &#8216;In Question'", "2026-12-24T16:19:00.000Z", "DeMar DeRozan's future with the Nuggets is in question, Chris Haynes reports.");
  post(4, "DeMar DeRozan Away From Nuggets, Sides May Part Ways", "2026-12-24T23:35:00.000Z");
  post(5, "Jazz To Waive Kobe Bufkin", "2026-12-24T20:46:00.000Z");
  post(6, "Bucks Fire General Manager Jon Horst", "2026-12-22T22:49:00.000Z", "", 2);
  const env: any = { DB: d1(db), STATS_DB: d1(stats) }, now = new Date("2026-12-27T08:00:00Z"), from = new Date("2026-12-17"), to = now;
  await bigStoriesTick(env, now);
  const s = await bigStories(env, from, to);
  ok(s.length === 2, "two big stories, each saved once; a source that isn't read adds none", s.map((x) => x.title));
  const a = s.find((x) => x.names[0] === "ajay mitchell"), d = s.find((x) => x.names[0] === "demar derozan");
  ok(a && a.title.includes("Season-Ending") && a.itemIds.length === 2 && a.firstAt === "2026-12-19T02:15:16.000Z" && a.names.includes("oklahoma city thunder") && a.court === "on", "the injury and its diagnosis are one story, findable by team", a);
  ok(d && d.title.startsWith("DeMar DeRozan Away") && d.court === "off" && d.standing === "reported", "the newest headline names a story of the same size", d);
  ok((await bigStories(env, from, to, 0)).length === 3, "small stories are kept, and asked for by size");
  // who he rates has talked about it
  const take = (i: number, speaker: string, facet: string, who: string, day: string, kind = "evaluation", act = "genuine") => { db.prepare("INSERT INTO positions VALUES (?, 1, ?, ?, 'main', 'ok', 'headline', ?, ?, ?, ?)").run(i, speaker, facet, day, kind, act, act); db.prepare("INSERT INTO position_entities VALUES (?, ?, 'x', 'x', 'primary')").run(i, who); };
  take(1, "Nate Duncan", "player_eval", "demar derozan", "2026-12-26"); take(2, "Somebody Else", "trade_fit", "demar derozan", "2026-12-26"); take(3, "Adam Mares", "trade_fit", "demar derozan", "2026-11-02"); take(4, "Tim Legler", "trade_fit", "demar derozan", "2026-12-26");
  ok((await bigStories(env, from, to)).find((x) => x.names[0] === "demar derozan")?.experts.join() === "Nate Duncan", "experts: rated Gold or Expert, and about this story's days");
  post(8, "Heat Are Reportedly Zach LaVine's Top Choice If He's Bought Out", "2026-12-22T20:02:00.000Z"); take(5, "Nate Duncan", "player_eval", "zach lavine", "2026-12-23"); take(6, "Adam Mares", "trade_fit", "zach lavine", "2026-12-23");
  post(9, "Kings Eyeing Zach Collins", "2026-12-22T21:00:00.000Z"); post(10, "Potential Landing Spots For Joel Embiid", "2026-12-22T21:30:00.000Z");
  take(7, "Ben Taylor", "trade_fit", "zach lavine", "2026-12-23"); take(8, "Adam Mares", "trade_fit", "naz reid", "2026-12-23", "recommendation"); take(9, "Adam Mares", "trade_market", "naz reid", "2026-12-23", "evaluation", "reported_other");
  post(11, "Raptors, Blazers Among Teams Interested In Naz Reid", "2026-12-22T22:00:00.000Z");
  await bigStoriesTick(env, now); const rumor = (await bigStories(env, from, to, 0)).find((x) => x.names[0] === "zach lavine");
  ok(rumor && !rumor.happened && rumor.experts.join() === "Adam Mares", "a rumor is marked as one, and counts only takes about deals", rumor);
  ok(db.prepare("SELECT count(*) n FROM stories WHERE title LIKE '%Naz Reid%' AND happened = 0").get()!.n === 1 && !(await bigStories(env, from, to, 0)).some((x) => /Naz Reid|Landing/.test(x.title)), "a rumor no expert gave a take on is dropped: a trade idea and a repeated report don't count, and a landing-spot list isn't a story");
  ok((await bigStories(env, from, to)).some((x) => x.names[0] === "zach lavine"), "a rumor his experts discuss shows at the usual size too");
  // Dec 27 2026: opening the News page ran one heavy lookup per story and took the site down
  db.exec(fs.readFileSync("migrations/0022_mentions_who.sql", "utf8")); let asked: string[] = []; const plain = env.DB, counting: any = { ...env, DB: { prepare: (q: string) => { asked.push(q); return plain.prepare(q); }, batch: (x: any[]) => { asked.push(...x.map(() => "batched")); return plain.batch(x); } } };
  await bigStories(counting, from, to, 0); ok(asked.length === 3, "the experts on every story are found in one lookup, however many stories there are", asked.length);
  const looks = db.prepare(`EXPLAIN QUERY PLAN ${asked[2]}`).all("[1,2,3]") as any[]; ok(looks.some((x) => x.detail.includes("position_entities_who")) && !looks.some((x) => /^SCAN (e|p)\b/.test(x.detail)), "and it never reads every mention", looks.map((x) => x.detail));
  db.exec("ALTER TABLE items ADD COLUMN url TEXT; CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE game_reports (event_id TEXT, status TEXT, night TEXT, facts TEXT)"); db.exec(fs.readFileSync("migrations/0021_yt_videos.sql", "utf8"));
  ok((await savedNews(env)).rows.length === 0, "before the first save the News page is empty and works nothing out");
  ok(await newsTick(env, now) && !(await newsTick(env, new Date(+now + 60_000))) && await newsTick(env, new Date(+now + 300_000)), "the News page is worked out every five minutes");
  asked = []; const page = await newsPage(counting, false, null, now); ok(asked.length <= 4 && !asked.some((q) => /\b(items|stories|story_items|position_entities)\b/.test(q)) && (await page.text()).includes("DeRozan away from Nuggets"), "opening it reads the saved page and the last three briefs, never the stories themselves", asked);
  db.exec("DROP TABLE game_reports");
  post(20, "Rockets Notes: Durant, Smith", "2026-12-22T04:15:46.000Z", "Rockets forward Kevin Durant, who previously signed a lifetime endorsement deal with Nike, had his partnership with the company terminated on Monday, according to ESPN's Shams Charania. More."); post(21, "Kevin Durant Says 'My Heart Is With Nike' After Losing Lifetime Deal", "2026-12-24T16:04:58.000Z", "", 3);
  await bigStoriesTick(env, now); const kd = (await bigStories(env, from, to)).filter((x) => x.names[0] === "kevin durant");
  ok(kd.length === 1 && kd[0].itemIds.length === 2 && kd[0].title.includes("terminated"), "Front Office Sports joins the story Hoops Rumors started, and its follow-up doesn't take over the headline", kd);
  post(22, "LeBron James, Joel Embiid Expected To End Support Of Futures League", "2026-12-22T18:01:36.000Z", "After Kevin Durant had his lifetime endorsement deal with Nike voided, LeBron James is expected to end his sponsorship of that league, sources tell Shams Charania."); post(23, "LeBron James Faces Bronny In Successful Return To L.A.", "2026-12-26T04:02:23.000Z", "LeBron James claimed another spot in NBA history on Friday by becoming the first player ever to face his son in a game, writes Law Murray.");
  post(24, "Bucks Found Guilty Of Salary Cap Circumvention For Gary Trent Jr.'s Contract", "2026-12-20T01:45:04.000Z", "The NBA has ruled that the Bucks circumvented the salary cap."); await bigStoriesTick(env, now);
  post(25, "NBA Won\u2019t Issue Report in Bucks Cap Circumvention Case", "2026-12-21T20:05:55.000Z", "No report will come.", 3); post(26, "Bucks Sued by Charter Over TV Deal", "2026-12-22T20:05:55.000Z", "", 3); post(27, "Kevin Durant Off Nike's Payroll After Losing Shoe Deal", "2026-12-22T01:00:00.000Z", "", 3); await bigStoriesTick(env, now);
  const every = await bigStories(env, from, to, 0), of = (k: string) => every.filter((x) => x.names[0] === k);
  ok(of("lebron james").length === 2, "two unrelated stories about one player stay apart", of("lebron james"));
  ok(of("gary trent jr.").length === 1 && of("gary trent jr.")[0].itemIds.length === 2 && of("milwaukee bucks").length === 1 && of("milwaukee bucks")[0].title.includes("Sued"), "a ruling on a team joins the one on its player, and a lawsuit is its own story", every.map((x) => [x.title, x.names[0]]));
  ok(of("kevin durant").length === 1 && of("kevin durant")[0].firstAt === "2026-12-22T01:00:00.000Z" && of("kevin durant")[0].title.includes("terminated"), "an older article read later moves the start back and leaves the headline", of("kevin durant"));
  const count = () => (db.prepare("SELECT (SELECT count(*) FROM stories) + (SELECT count(*) FROM story_items) * 100 n").get() as any).n, before = count();
  db.exec("DELETE FROM jobs_settings"); await bigStoriesTick(env, now); ok(count() === before, "running it again changes nothing");
  post(68, "David Adelman Addresses DeMar DeRozan's Absence, Says Front Office &#8216;Will Handle It'", "2026-12-26T05:00:01.000Z"); post(69, "Nuggets To Waive DeMar DeRozan", "2026-12-26T19:29:49.000Z"); post(70, "Nuggets Cut DeMar DeRozan Days After He Removed Himself From Game", "2026-12-26T20:43:32.000Z", "", 3); await bigStoriesTick(env, now);
  const cut = (await bigStories(env, from, to)).filter((x) => x.names[0] === "demar derozan"); ok(cut.length === 1 && cut[0].title === "Nuggets To Waive DeMar DeRozan" && cut[0].size === 75 && cut[0].itemIds.includes(69), "a waiver ends \"sides may part ways\": it names the story and the story stays as big", cut);
  post(71, "Cade Cunningham Out At Least Two More Weeks", "2026-12-23T23:13:12.000Z"); post(72, "Cade Cunningham (Knee) Reevaluated Friday", "2026-12-24T12:00:00.000Z"); await bigStoriesTick(env, now); const cade = async () => (await bigStories(env, from, to, 0)).filter((x) => x.names[0] === "cade cunningham");
  ok((await cade()).length === 1 && (await cade())[0].title.includes("Two More Weeks"), "a small follow-up on an injury leaves the headline", await cade());
  post(73, "Cade Cunningham Expected To Return For Pistons Saturday", "2026-12-25T12:00:00.000Z"); await bigStoriesTick(env, now); ok((await cade()).length === 1 && (await cade())[0].title.includes("Return For Pistons") && (await cade())[0].size < BIG, "a return ends \"out two more weeks\"", await cade());
  db.exec("UPDATE stories SET private = 1 WHERE title LIKE '%DeRozan%'"); const open = await bigStories(env, from, to, 0); ok(open.length > 0 && !open.some((x) => x.names[0] === "demar derozan"), "a private story is never returned");

  // games, from one real saved game with one line changed
  db.exec(REPORT_DDL[0]); const real = buildReport(JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/game-401910178.json.gz")).toString()), 0);
  for (const s of [real.home, real.away]) if (!ix.byNorm.has(nameNorm(s.name))) db.prepare("INSERT OR IGNORE INTO names (key, name, kind, active, team, stats_id) VALUES (?, ?, 'team', 1, NULL, NULL)").run(s.name.toLowerCase(), s.name);
  const full = buildIndex(db.prepare("SELECT key, name, kind, active, team, stats_id FROM names").all() as any[], db.prepare("SELECT spelling, key FROM name_spellings").all() as any[]);
  const game = (change: (p: PlayerLine) => void) => { const g = JSON.parse(JSON.stringify(real)); g.players[0].full = "Zach LaVine"; g.players[0].name = "Z. LaVine"; change(g.players[0]); return g; };
  ok(featsIn(real, full).length === 0, "an ordinary game is not a story", featsIn(real, full));
  ok(featsIn(game((p) => { p.pts = 44; p.reb = 9; p.ast = 9; p.tpm = 9; }), full).length === 0, "just under the bar is not a story");
  ok(featsIn(game((p) => { p.pts = 41; p.reb = 5; p.ast = 15; }), full)[0]?.title.includes("has 41 points and 15 assists"), "40 points with 15 assists, as Flagg had on Dec 26");
  const f50 = featsIn(game((p) => { p.pts = 52; p.reb = 5; p.ast = 11; }), full)[0], tri = featsIn(game((p) => { p.pts = 41; p.reb = 12; p.ast = 10; }), full)[0];
  ok(f50?.title.startsWith("Zach LaVine scores 52 points against the ") && f50.size === 75 && f50.who.join() === "zach lavine" && f50.also.length === 2 && tri?.title.includes("41-point triple-double"), "a 52-point game and a 40-point triple-double", [f50, tri]);
  const put = (g: any, at: number) => db.prepare("INSERT OR REPLACE INTO game_reports (event_id, v, status, night, saved_at, facts) VALUES (?, 9, 'ok', '2026-12-25', ?, ?)").run(g.id, at, JSON.stringify(g)), sec = +now / 1000, feats = async () => (await bigStories(env, new Date(0), now)).filter((x) => x.kind === "game");
  put(game((p) => { p.pts = 52; }), sec - 9000); await gameStoriesTick(env, now); await gameStoriesTick(env, now); let gs = await feats();
  ok(gs.length === 1 && gs[0].eventId === real.id && gs[0].court === "on" && gs[0].standing === "confirmed", "a big game is saved once and links to its game", gs);
  put(game((p) => { p.pts = 50; }), sec - 5000); await gameStoriesTick(env, now); gs = await feats(); ok(gs.length === 1 && gs[0].title.includes("50 points"), "a corrected box score corrects the story", gs);
  put(game((p) => { p.pts = 30; }), sec - 4000); await gameStoriesTick(env, now); ok((await feats()).length === 0, "and removes it when it no longer counts");
  let refused = false; try { db.exec("INSERT INTO stories (title, standing, court, kind, size, first_at, updated_at) VALUES ('x','talk','off','other',70,'2026-12-20','2026-12-20')"); } catch { refused = true; }
  ok(refused, "talk without a claim and a basis can't be saved");
  let threw = false; db.exec("DELETE FROM jobs_settings"); post(7, "Knicks Sign Someone", "2026-12-26T00:00:00.000Z"); try { await bigStoriesTick({ ...env, STATS_DB: undefined }, now); } catch { threw = true; }
  ok(threw, "without the stats database it stops rather than call every star a nobody");
  console.log(fails ? `${fails} of ${n} failed` : `bigstories: ${n} checks passed`); process.exit(fails ? 1 : 0);
}
main();
