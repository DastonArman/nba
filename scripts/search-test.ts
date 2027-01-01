/** One search for the whole app (src/search.ts), on the real names, injuries, games and news of Dec 31 2026, 7:21 PM ET: what comes first, and what it says. Run: npm run test:search. Add each search that finds the wrong thing. */
import * as fs from "fs";
process.env.TZ = "America/New_York"; // a phone in New York doesn't say ET
import { jerseysFile, JERSEYS_PATH } from "../src/playerart";
import { ICONS } from "../src/searchicons";
import { answerOf, factsFrom, SEARCH_JS, searchHtml, type FindFacts } from "../src/search";

const F = JSON.parse(fs.readFileSync("scripts/fixtures/search-dec31.json", "utf8")), now = new Date(F.at), raw = (x: object = {}) => ({ ...F, played: new Set<string>(F.played), stars: new Map<number, number>(F.stars), ...x });
let n = 0, bad = 0; const ok = (c: unknown, m: string, got?: unknown) => { n++; if (!c) { bad++; console.log("FAIL", m, got === undefined ? "" : JSON.stringify(got)); } };
type Hit = { n: string; h: string }; const open = (d: FindFacts) => new Function("D", `${SEARCH_JS}return finder(D)`)(JSON.parse(JSON.stringify(d))) as { found: (q: string) => { tops: Hit[]; rest: Hit[]; news: Hit[] } | null; drawn: (q: string, last?: string[]) => string };
const facts = factsFrom(raw(), now), S = open(facts), top = (q: string) => S.found(q)?.tops.map((x) => x.n).join(", ") ?? "", words = (q: string) => S.drawn(q).replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, "|").replace(/\|+/g, "|");

for (const [q, want] of Object.entries({
  // his own, Jan 1 2027
  Steph: "Stephen Curry", warriors: "Warriors", injuries: "Injuries", cade: "Cade Cunningham", "when is cade back": "Cade Cunningham", "steph and cade": "Stephen Curry, Cade Cunningham", "is steph playing tonight": "Stephen Curry",
  curry: "Stephen Curry", "stephen curry": "Stephen Curry", "lakers injuries": "Lakers", injured: "Injuries", "injury report": "Injuries", hurt: "Injuries",
  jokic: "Nikola Jokić", doncic: "Luka Dončić", sga: "Shai Gilgeous-Alexander", "gilgeous-alexander": "Shai Gilgeous-Alexander", wemby: "Victor Wembanyama", ant: "Anthony Edwards", "de'aaron": "De’Aaron Fox", lebron: "LeBron James",
  gsw: "Warriors", okc: "Thunder", sixers: "76ers", "golden state": "Warriors", "trail blazers": "Blazers", ny: "Knicks", nets: "Nets", heat: "Heat", magic: "Magic", kings: "Kings",
  kerr: "Steve Kerr", "steve kerr": "Steve Kerr", mvp: "MVP", awards: "Awards", rankings: "Team rankings", trades: "What happened", "next stars": "Next stars", "all star": "All-Stars", "tonight's games": "Tonight’s games", coaches: "Coaches",
  // one letter off
  gianis: "Giannis Antetokounmpo", cunnigham: "Cade Cunningham", wariors: "Warriors", jokci: "Nikola Jokić",
})) { const got = top(q).normalize("NFC"), a = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); ok(a(got) === a(want), `"${q}" should open on ${want}`, got); }
ok(!S.found("la").tops.length && ["Clippers", "Lakers"].every((n) => S.found("la").rest.slice(0, 2).some((x: { n: string }) => x.n === n)), "\"la\" is two teams, so both are listed and neither is the answer");
ok(!top("zzzz") && /No player, team or page called “zzzz”/.test(words("zzzz")) && S.drawn("zzzz").includes("/ask#ask=zzzz"), "nobody by that name: says so, and Ask is one tap away");
{ const l = (S as unknown as { said: (l: object[]) => string }).said; ok(l([]) === "" && /What the shows said[\s\S]*href="\/item\/5#s9"[\s\S]*<b>Load &lt;management[\s\S]*A show, Dec 17/.test(l([{ n: "Load <management", u: "A show, Dec 17", h: "/item/5#s9" }])), "a part of an episode is a row, and silence draws nothing"); }
ok(words("best shooters").includes("|Best shooters|Who shoots threes best|Stephen Curry makes 46% of his threes|On 11 a game. The average is 35%.|") && words("best players").includes("|Victor Wembanyama is first|"), "a list answers with who is first on it", words("best shooters"));
ok(words("anthony davis").includes("|Warriors, just traded|"), "a man in doubt who isn't hurt: why");
ok(words("jalen").includes("|Jalen Brunson|Knicks|Plays at Suns tonight, 9:00|"), "a list says each man's next game", words("jalen"));
ok(!/No player/.test(S.drawn("serbian center")) && S.drawn("serbian center").includes("Nikola Jok"), "a search that only lists still shows its list");
ok(!S.drawn('<img src=x onerror="1">').includes("<img src=x"), "what was typed is text, never HTML");

const c = words("steph and cade"); ok(c.includes("Knee. Could play Saturday|Warriors vs Nets, 8:30|"), "Steph: when he may play, and that this is his team's next game", c); ok(c.includes("Knee. No return date yet. Next update Jan 9|Will miss tomorrow vs Magic, 7:30|"), "Cade: until when, and the game he misses", c);
ok(/Hawks|Heat|Bulls/.test(words("warriors")) === false && /\|Warriors\|17-17\|Saturday, 8:30\|Nets\|[^|]*[\s\S]*Stephen Curry\| in doubt\|/.test(words("warriors").replace(/ (in doubt|out)\|/g, "| $1|")) && /Hurt\|[\s\S]*Stephen Curry\|Knee\. Could play Saturday\|[\s\S]*Rest of the team/.test(words("warriors")), "a team: its record, next game, who is hurt and the rest", words("warriors"));
ok(words("luka").includes("|Lakers|Plays at Pelicans tonight, 8:00|36 points, 6 rebounds, 8 assists a game|"), "a healthy man: his next game, then his averages", words("luka")); ok(words("anthony davis").includes("|Could play vs Nets Saturday, 8:30|24 points, 11 rebounds, 2 assists a game|"), "in doubt on his team's card is in doubt on his own", words("anthony davis"));
ok(/New about him\|[\s\S]*Anthony Davis\|What it means for both teams\|[\s\S]*On his page\|[\s\S]*Trends\|[\s\S]*Where he shoots from\|[\s\S]*Ask about/.test(words("anthony davis")) && /href="\/player\/6583#where"/.test(S.drawn("anthony davis")), "under his card: news about him, then parts of his page", words("anthony davis")); ok(!words("luka").includes("New about him"), "no news, no heading");
ok((S.drawn("steph and cade").match(/class="st/g) ?? []).length === 1, "two men share one card"); ok(words("mvp").includes("|MVP race|By betting odds|Victor Wembanyama has a 72% chance|Luka is next at 20%|"), "an award: who leads and by how much", words("mvp"));
ok(facts.pages.every((p) => p.i in ICONS) && !/undefined|NaN/.test(facts.teams.map((t) => S.drawn(t.n)).join()), "every page has an icon, every team a card");
ok(!/Magic .*tonight|Out tonight/i.test(words("franz wagner")), "his team has already played tonight", words("franz wagner"));
{ process.env.TZ = "Asia/Kolkata"; ok(open(facts).drawn("steph").includes("vs Nets, 8:30 ET"), "on a phone outside New York a time says whose it is"); process.env.TZ = "America/New_York"; }
const live = open(factsFrom(raw(), new Date("2027-01-01T01:30:00Z"))); ok(live.drawn("heat").includes("Playing now"), "during a game the team's card says so"); { const g = facts.teams.find((t) => t.n === "Heat")!.g!; (live as unknown as { live: object }).live = { [g.id]: ["Half", 51, 60] }; ok(/Half<\/em>[\s\S]*Heat<\/span><b>51<[\s\S]*Thunder<\/span><b>60</.test(live.drawn("heat")), "and the score, the home team below"); } ok(/href="\/game\/\d+"/.test(live.drawn("heat")), "and leads to the game");
for (const p of facts.players) if (p.hurt) { ok(!/undefined|NaN|null|\.\.|\. \.|\.$/.test(p.hurt.line + p.hurt.under), `${p.n}: ${p.hurt.line} / ${p.hurt.under}`); ok(p.hurt.line.length < 72, `${p.n}: short enough for his line`, p.hurt.line); }
{ const m = { ...F.hurt.men.find((x: { name: string }) => x.name === "Cade Cunningham"), c: "Cunningham (knee) will be re-evaluated in one week.", ra: "2026-12-26T12:00:00Z" }, next = { text: "", href: null, id: "1", live: false, start: "2027-01-03T00:00:00Z", day: "Saturday", who: "vs Magic", at: "7:00" }; ok(!/miss/.test(answerOf(m, "Pistons", next, now).under), "a date before the next game never says he will miss it", answerOf(m, "Pistons", next, now)); }

ok(facts.players.length === F.players.length && facts.teams.length === 30 && facts.coaches.length === 30 && facts.players.every((p) => facts.teams[p.t]), "everyone on a roster, all teams and coaches can be found");
ok(facts.players.every((p) => S.found(p.n)!.tops[0].n === p.n || facts.players.filter((x) => x.n === p.n).length > 1), "a full name opens on that man", facts.players.filter((p) => S.found(p.n)!.tops[0].n !== p.n).map((p) => p.n));
ok(facts.pages.every((p) => S.found(p.n)!.tops[0].h === p.h), "a page's name opens on that page", facts.pages.filter((p) => S.found(p.n)!.tops[0].h !== p.h).map((p) => [p.n, S.found(p.n)!.tops[0].n]));
const first = S.drawn(""), again = S.drawn("", ["/player/3975", "/team/gs", "/player/0"]); ok(!first.includes("You opened") && /You opened[\s\S]*Stephen Curry[\s\S]*Warriors[\s\S]*Go to/.test(again), "before typing: what was opened last, and where to go");
ok((S.drawn("s").match(/<image/g) ?? []).length <= 8, "few pictures for each letter: the site stops an address that asks for 100 things in 10 seconds");

(async () => {
  ok(/id="sh"/.test(await searchHtml(facts).text()) && !/id="sh"/.test(await searchHtml(facts, false).text()), "what the shows said is only asked for by someone signed in");
  const h = await searchHtml(facts).text(), j = jerseysFile(JERSEYS_PATH)!, shapes = JSON.parse(await j.text()); ok(h.length < 330_000, "the page stays small", h.length); ok(facts.players.every((p) => !p.p || shapes[p.p[0]]?.length === 2) && shapes[0].length === 2 && !shapes["-1000000046"], "every drawn man has his jersey's shape in the file, and so does nobody");
  ok(jerseysFile("/f/jerseys-1-1.json") === null && /immutable/.test(j.headers.get("cache-control")!), "only its own address, kept for good");
  if (process.argv[2] === "--html") { fs.mkdirSync(process.argv[3] + "/f", { recursive: true }); for (const [f, q] of [["", ""], ["-player", "steph"], ["-two", "steph and cade"], ["-team", "warriors"], ["-injuries", "injuries"], ["-none", "zzzz"], ["-star", "anthony davis"], ["-award", "mvp"], ["-coach", "kerr"]]) fs.writeFileSync(`${process.argv[3]}/search${f}.html`, h.replace('id="sq"', `id="sq" value="${q}"`)); fs.writeFileSync(process.argv[3] + JERSEYS_PATH, JSON.stringify(shapes)); }
  console.log(bad ? `${bad} of ${n} FAILED` : `${n}/${n} passed`, `page ${Math.round(h.length / 1024)} KB`); process.exit(bad ? 1 : 0);
})();
