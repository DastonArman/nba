/** Most-watched NBA videos: what is kept, that a day is read once, and that nothing outlives YouTube's 30 days. Titles here are made up. Run: npm run test:ytwatch */
import { DatabaseSync } from "node:sqlite";
import * as fs from "fs";
import { nameNorm } from "../src/names";
import { mostWatched, ytTick } from "../src/ytwatch";

let fails = 0, n = 0;
const ok = (c: unknown, msg: string, more?: unknown) => { n++; if (!c) { fails++; console.log("FAIL", msg, JSON.stringify(more)); } };
const db = new DatabaseSync(":memory:");
db.exec(`PRAGMA foreign_keys = ON; CREATE TABLE names (key TEXT PRIMARY KEY, name TEXT, kind TEXT, active INTEGER, team TEXT, stats_id INTEGER); CREATE TABLE name_spellings (spelling TEXT, key TEXT);
  CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE positions (id INTEGER, item_id INTEGER); CREATE TABLE position_entities (position_id INTEGER, who TEXT, heard TEXT, entity TEXT)`);
db.exec(fs.readFileSync("migrations/0021_yt_videos.sql", "utf8"));
const add = db.prepare("INSERT INTO names VALUES (?, ?, ?, 1, NULL, NULL)");
for (const p of ["Zach LaVine", "Joel Embiid"]) add.run(p.toLowerCase(), p, "person");
add.run("sacramento kings", "Sacramento Kings", "team"); db.prepare("INSERT INTO name_spellings VALUES (?, ?)").run(nameNorm("Kings"), "sacramento kings");
for (let i = 0; i < 1000; i++) add.run(`filler ${i}`, `Filler Q${i}`, "person"); // the real list refuses to load when it looks incomplete
const stmt = (sql: string, a: any[] = []): any => ({ bind: (...b: any[]) => stmt(sql, b), all: async () => ({ results: db.prepare(sql).all(...a) }), first: async () => db.prepare(sql).get(...a) ?? null, run: async () => db.prepare(sql).run(...a) });
const env: any = { DB: { prepare: (s: string) => stmt(s), batch: async (l: any[]) => { for (const x of l) await x.run(); } } };

const now = new Date("2026-12-27T11:00:00Z"), vid = (id: string, title: string, views: number, channel = "Hoops Talk") => ({ id, snippet: { title, channelTitle: channel, publishedAt: "2026-12-26T12:00:00Z" }, statistics: { viewCount: String(views) } });
const videos = [vid("a", "Why Joel Embiid&#39;s Teammates Are Upset", 900_000), vid("b", "Kings vs Heat Full Game Highlights", 5_000_000), vid("c", "The Truth About Zach LaVine And The Kings", 1_200_000), vid("d", "You Won't Believe This NBA Story", 3_000_000), vid("e", "Joel Embiid Mic'd Up", 800_000, "NBA"), vid("f", "Zach LaVine 99 Overall In 2K27", 700_000), vid("g", "Joel Embiid DRAMA Gets CRAZY!", 7_000), vid("h", "Kings Top Scorer Every Year", 900_000)];
let calls: { url: string; key: string | null }[] = [], status = 200;
const net: any = async (url: string, init: any) => { calls.push({ url, key: new Headers(init.headers).get("x-goog-api-key") }); return new Response(JSON.stringify({ items: url.includes("/search?") ? videos.map((v) => ({ id: { videoId: v.id } })) : videos }), { status }); };
async function main() {
  ok((await ytTick(env, now, net)) === null && !calls.length, "no key, no call");
  env.YOUTUBE_API_KEY = "test-key";
  db.exec("INSERT INTO jobs_settings VALUES ('yt_day', '2026-12-26')");
  ok((await ytTick(env, new Date("2026-12-27T08:00:00Z"), net)) === null, "not before 5 AM ET");
  await ytTick(env, now, net); await ytTick(env, new Date(+now + 3600_000), net);
  ok(calls.length === 4 && calls.every((c) => c.key === "test-key" && !c.url.includes("test-key")), "three searches and one lookup a day, with the key never in the address", calls);
  const top = await mostWatched(env, new Date("2026-12-24"));
  ok(top.map((v) => v.id).join() === "c,a", "talk about people we know, most watched first; no highlights, video games, NBA's own channel, nameless bait, trivia or videos few have seen", top);
  ok(top[1].title === "Why Joel Embiid's Teammates Are Upset" && top[0].who.sort().join() === "sacramento kings,zach lavine", "clean titles and who they are about", top);
  ok((await mostWatched(env, new Date("2026-12-24"), { who: "joel embiid" })).length === 1, "found by person");
  status = 403; let said = ""; try { await ytTick(env, new Date("2027-01-26T11:00:00Z"), net); } catch (e) { said = String(e); }
  ok(/youtube 403/.test(said) && !said.includes("test-key") && (db.prepare("SELECT (SELECT count(*) FROM yt_videos) + (SELECT count(*) FROM yt_names) n").get() as any).n === 0, "gone before 30 days, even on a day the search fails", said);
  const c = calls.length; await ytTick(env, new Date("2027-01-26T12:00:00Z"), net); ok(calls.length === c, "a failure waits for the next day");
  console.log(fails ? `${fails} of ${n} failed` : `ytwatch: ${n} checks passed`); process.exit(fails ? 1 : 0);
}
main();
