/** Off-court stories on News: what the picker reads, what the check refuses, and one morning from start to finish. Passages are real ones from Dec 23 to 28 2026, cut short. Run: npm run test:offnews. */
import { DatabaseSync } from "node:sqlite";
import * as fs from "fs";
import { bigStoriesTick } from "../src/bigstories";
import { buildIndex, nameNorm, type NameRow } from "../src/names";
import { newsRows, offLink } from "../src/news";
import { gatherOff, headed, heard, offNewsTick, offParts, offSize, readOff } from "../src/offnews";

let fails = 0, n = 0;
const ok = (c: unknown, msg: string, more?: unknown) => { n++; if (!c) { fails++; console.log("FAIL", msg, more === undefined ? "" : JSON.stringify(more)); } };
const WEEK = "https://www.wweek.com/news/2026/12/23/rogue-of-the-year-tom-dundon/";
const MAIL = `Dunc’d On Prime\n\n** Recent episodes\n------------------------------------------------------------\nThe Christmas Games 2026 (https://duncdon.supportingcast.fm/listen/duncd-on-prime/the-christmas-games-2026)\n\n** Wednesday Daily Duncs (12/23/26) (https://duncdon.supportingcast.fm/posts/wednesday-daily-duncs-12-23-26)\n------------------------------------------------------------\n\n** Tom Dundon-Herb Simon\n------------------------------------------------------------\n\nWhen Portland Trail Blazers owner Tom Dundon complained at a Board of Governors meeting that he was frustrated owning a team somewhere he didn’t feel safe walking at night, 92-year-old Pacers owner Herb Simon shot back, effectively: Then you should sell it to somebody who does, according to Aaron Mesh of Willamette Week (${WEEK}) .\n\nDaaaamn!\n\n** Replay\n------------------------------------------------------------\n\nStrange interactions in Pistons-Thunder, where a long review ended with no change to the call on the floor at all.\n`;
const h = headed(MAIL);
ok(h.length === 2 && h[0].head === "Tom Dundon-Herb Simon" && h[0].text.includes("92-year-old"), "a newsletter is cut at its headings, without its list of episodes", h.map((x) => x.head));
const row = (item: number, show: string, text: string) => ({ item, show, kind: "whisper", day: "2026-12-23", text });
const parts = offParts([
  row(1, "Dunc'd On Prime", "This is the same newsletter again, with an owner in it."),
  row(2, "Thinking Basketball", "I do have a quick thing to point out. Someone has alerted us during the show that the legendary Red Panda has been nominated for the Basketball Hall of Fame. I love that."),
  row(3, "The Dunker Spot", "Number one, congratulations to Asia Wilson and BAM out of bio. I think you celebrate life, you celebrate love. So I'm just happy for them overall."),
  row(4, "Hoops Rumors", "In an in-depth feature story for Willamette Week, Aaron Mesh reveals new details on Trail Blazers owner Tom Dundon's \"contempt for Portland,\" including ushers walking half a mile to their cars."),
  row(5, "Third Apron", "They run a lot of pick and roll with him and the spacing is better than last year."),
], [{ item: 1, show: "Dunc'd On Prime", day: "2026-12-24", body: MAIL }]);
ok(parts.map((p) => p.item).join() === "1,1,2,3,4" && parts.map((p) => p.id).join() === "P1,P2,P3,P4,P5", "a newsletter once, talk off the court, no tactics", parts.map((p) => [p.item, p.score]));
ok(parts.find((p) => p.item === 4)?.own === false && parts.filter((p) => p.own).length === 4, "a Hoops Rumors note is marked as one");
ok(offParts(Array.from({ length: 200 }, (_, i) => row(i, "A show", `Owner number ${i} was controversial. ${"He talked and talked about it for a while. ".repeat(20)}`)), []).reduce((a, p) => a + p.text.length, 0) < 26_000, "a busy day stays inside the room");

const list: [string, "person" | "team", string | null][] = [["Portland Trail Blazers", "team", null], ["Indiana Pacers", "team", null], ["Miami Heat", "team", null], ["Bam Adebayo", "person", "miami heat"], ["Tom Dundon", "person", null], ["A'ja Wilson", "person", null]];
const names = list.map(([name, kind, team]): NameRow => ({ key: nameNorm(name), name, kind, active: name === "A'ja Wilson" ? 0 : 1, team })), ix = buildIndex(names, [{ spelling: "blazers", key: "portland trail blazers" }, { spelling: "pacers", key: "indiana pacers" }], []);
ok(heard(["Bam Adebayo", "Tom Dundon"], "congratulations to BAM out of bio", ix).join() === "Bam Adebayo", "a name half heard is spelled right, one nobody said is not let in");
{ // Dec 23 2026: the biggest story of the day was found and then dropped, because she isn't on an NBA roster
  const said = parts.find((p) => p.item === 3)!, r = readOff({ stories: [{ used: [said.id], head: "Bam Adebayo and A’ja Wilson are celebrating big news", why: "The couple announced it", people: ["Bam Adebayo", "A’ja Wilson"], link: "" }] }, parts, ix);
  ok(r.stories.length === 1 && r.stories[0].why === "The couple announced it.", "a WNBA star a transcript misspelled is let in", r.notes);
}
const good = { used: ["P1", "P5"], head: "Pacers owner told Blazers owner Tom Dundon to sell the team", why: "Dundon had complained he didn't feel safe walking at night. Herb Simon, 92, shot back that he should sell it.", people: ["Tom Dundon", "Herb Simon"], link: WEEK };
const read = (...stories: any[]) => readOff({ stories }, parts, ix);
{ const r = read(good); ok(r.stories.length === 1 && r.stories[0].link === WEEK && r.stories[0].shows === 1 && r.stories[0].items.join() === "1,4" && r.stories[0].why, "a true story passes with its link", r); }
ok(read({ ...good, used: ["P5"] }).stories.length === 0, "a Hoops Rumors note alone is no story");
ok(read({ ...good, head: "Pacers owner told LeBron James to sell the team" }).stories.length === 0, "a name nobody said is refused");
{ const r = read({ ...good, why: "Dundon paid $4 billion for the team." }); ok(r.stories[0]?.why === "" && r.notes.length === 1, "a number nobody said drops that line only", r); }
ok(read({ ...good, link: "https://example.com/made-up" }).stories[0].link === null, "a made-up address is refused");
ok(readOff({ stories: [{ ...good, link: "https://duncdon.supportingcast.fm/listen/x" }] }, [{ ...parts[0], text: `${parts[0].text} https://duncdon.supportingcast.fm/listen/x` }, parts[4]], ix).stories[0].link === null, "his private feed never gets on the page");
ok(read(good, good, good).stories.length === 2 && readOff({}, parts, ix).stories.length === 0, "two at most, and none is fine");
ok(offSize({ shows: 1 }) > 25 && offSize({ shows: 9 }) < 60, "over a signing, under the front page");
ok(offLink(WEEK, { link: null, source: "Dunc'd On Prime" }).source === "wweek.com" && offLink(null, { link: "https://a.b/ep/1", source: "A show" }).link === "https://a.b/ep/1" && offLink(null, { link: "https://www.barstoolsports.com", source: "A show" }).link === null, "the link goes to the report or the episode, never to a homepage");
{ const s: any = { id: 1, title: good.head, what: good.why, size: 48, standing: "reported", kind: "other", court: "off", names: [], itemIds: [1], firstAt: "2026-12-24T11:40:00Z", updatedAt: "", eventId: null, happened: true, experts: [] };
  const r = newsRows([s], new Map([[1, { id: 1, title: "Herb Simon-Tom Dundon tiff, Rich Paul explains GTJ scandal", body: MAIL, url: null, at: "2026-12-24T03:16:00Z", source: "Dunc'd On Prime" }]]), () => null, new Date("2026-12-24T12:00:00Z"));
  ok(r.length === 1 && r[0].title === good.head && r[0].link === null, "it stands in the list with its own headline", r); }

function d1(db: DatabaseSync): any {
  const go = (sql: string, a: unknown[]) => db.prepare(sql).all(...(a as any[])) as any[];
  const stmt = (sql: string, args: unknown[] = []): any => ({ bind: (...a: unknown[]) => stmt(sql, a), first: async () => go(sql, args)[0] ?? null, all: async () => ({ results: go(sql, args), meta: {} }), run: async () => ({ results: [], meta: { changes: Number(db.prepare(sql).run(...(args as any[])).changes) } }) });
  return { prepare: (sql: string) => stmt(sql), batch: async (s: any[]) => { const r = []; for (const x of s) r.push(await x.all()); return r; } };
}
async function main() {
  const db = new DatabaseSync(":memory:"), stats = new DatabaseSync(":memory:"), one = (q: string) => db.prepare(q).get() as any; db.exec("PRAGMA foreign_keys = ON");
  db.exec(`CREATE TABLE sources (id INTEGER PRIMARY KEY, name TEXT, kind TEXT); CREATE TABLE items (id INTEGER PRIMARY KEY, source_id INTEGER, title TEXT, body TEXT, url TEXT, published_at TEXT, ingested_at TEXT, ep_status TEXT DEFAULT 'live'); CREATE TABLE segments (id INTEGER PRIMARY KEY, item_id INTEGER, text TEXT);
    CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE names (key TEXT PRIMARY KEY, name TEXT, kind TEXT, active INTEGER, team TEXT, stats_id INTEGER, proof TEXT DEFAULT 'espn:0'); CREATE TABLE name_spellings (spelling TEXT PRIMARY KEY, key TEXT); CREATE TABLE positions (id INTEGER PRIMARY KEY, item_id INTEGER); CREATE TABLE position_entities (position_id INTEGER, who TEXT, heard TEXT, entity TEXT, role TEXT);
    INSERT INTO sources VALUES (1, 'Hoops Rumors', 'hoopsrumors-rss'), (2, 'Dunc''d On Prime', 'email'), (3, 'Bluesky: Someone', 'bluesky');`);
  db.exec(fs.readFileSync("migrations/0020_stories.sql", "utf8"));
  stats.exec("CREATE TABLE stat_latest (source TEXT, dataset TEXT, phase TEXT, split TEXT, entity_kind TEXT, entity_id INTEGER, season TEXT, vals TEXT)");
  const add = db.prepare("INSERT INTO names (key, name, kind, active, team, stats_id) VALUES (?, ?, ?, ?, ?, NULL)"); for (const x of names) add.run(x.key, x.name, x.kind, x.active, x.team); for (let i = 0; i < 1000; i++) add.run(`filler ${i}`, `Filler Q${i}`, "person", 0, null);
  db.exec("INSERT INTO name_spellings VALUES ('blazers','portland trail blazers'), ('pacers','indiana pacers')");
  const item = (id: number, src: number, title: string, body: string, at: string) => { db.prepare("INSERT INTO items (id, source_id, title, body, url, published_at, ingested_at) VALUES (?,?,?,?,NULL,?,?)").run(id, src, title, body, `${at}T03:00:00Z`, `${at} 03:10:00`); db.prepare("INSERT INTO segments (item_id, text) VALUES (?,?)").run(id, body); };
  item(1, 2, "Herb Simon-Tom Dundon tiff", MAIL, "2026-12-24"); item(2, 3, "post", "The owner and the governor had a feud and it went viral on social media everywhere today.", "2026-12-24"); item(3, 1, "Blazers Notes: Dundon, Morant", "In a story for Willamette Week, Aaron Mesh reveals new details on Blazers owner Tom Dundon and his contempt for Portland.", "2026-12-24"); item(4, 1, "Kings Waive Somebody", "The owner had a feud with the community and it went viral on social media, says a report.", "2026-12-24");
  let calls = 0, asked = ""; const answer = () => JSON.stringify({ stories: [{ ...good, used: ["P1"] }] });
  const env: any = { DB: d1(db), STATS_DB: d1(stats), AI: { run: async (_: string, b: any) => { calls++; asked = b.messages[1].content; return { choices: [{ message: { content: answer() }, finish_reason: "stop" }], usage: { prompt_tokens: 5000, completion_tokens: 800 } }; } } };
  const at = new Date("2026-12-24T11:40:00Z");
  ok((await gatherOff(env, new Date("2026-12-23T06:00:00Z"), at)).map((p) => p.item).join() === "1,1,3", "newsletters and notes, no posts and no single stories");
  await offNewsTick(env, at); ok(calls === 0, "off until it is turned on");
  db.exec("INSERT INTO jobs_settings VALUES ('off_news', 'on')");
  await offNewsTick(env, new Date("2026-12-24T23:00:00Z")); ok(calls === 0, "mornings only");
  await offNewsTick(env, at); const s = one("SELECT * FROM stories");
  ok(calls === 1 && s?.title === good.head && s.court === "off" && s.first_reporter === "shows" && one("SELECT link FROM off_news").link === WEEK, "one morning, one story", s);
  ok(one("SELECT group_concat(who) w FROM story_names WHERE main = 1").w === "tom dundon", "it knows who it is about");
  ok(one("SELECT status FROM off_days").status === "ok" && Math.abs(one("SELECT usd FROM off_days").usd - one("SELECT usd FROM news_spend").usd) < 1e-9 && one("SELECT usd FROM news_spend").usd < 0.02, "only the real cost stays booked", one("SELECT usd FROM news_spend"));
  await offNewsTick(env, new Date("2026-12-24T12:00:00Z")); ok(calls === 1, "once a day");
  item(8, 2, "The next one", MAIL, "2026-12-25"); await offNewsTick(env, new Date("2026-12-25T11:40:00Z")); ok(calls === 2 && asked.includes(good.head), "the next morning knows what was told");
  // a later signing never takes the story over
  item(9, 1, "Blazers Sign Tom Dundon To Two-Way Deal", "It is official.", "2026-12-25"); await bigStoriesTick(env, new Date("2026-12-25T12:00:00Z")).catch((e) => console.log(e));
  ok(one("SELECT count(*) n FROM stories WHERE title = '" + good.head + "' AND first_reporter = 'shows'").n >= 1 && one("SELECT count(*) n FROM stories WHERE title LIKE 'Blazers Sign%'").n === 1, "a new article is its own story");
  // a trial of a past morning touches no story
  const before = one("SELECT count(*) n FROM stories").n; db.exec("INSERT INTO jobs_settings VALUES ('off_news_try', '2026-12-24')");
  await offNewsTick(env, new Date("2026-12-26T02:00:00Z")); ok(JSON.parse(one("SELECT value FROM kb_report WHERE key = 'off:try:2026-12-24'")?.value ?? "{}").got?.stories?.length === 1 && one("SELECT count(*) n FROM stories").n === before && one("SELECT value FROM jobs_settings WHERE key = 'off_news_try'").value === "", "a trial saves its answer and nothing else");
  db.exec("UPDATE news_spend SET usd = 1.49"); const c = calls; await offNewsTick(env, new Date("2026-12-26T11:40:00Z")); ok(calls === c, "it stops at the month's limit");
  console.log(fails ? `${fails} of ${n} failed` : `offnews: ${n} checks passed`); process.exit(fails ? 1 : 0);
}
main();
