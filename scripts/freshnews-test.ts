/** News that just broke (src/freshnews.ts): is it on the site within minutes, does a question about it know what it is about, and do the people who already argued about the deal come first. The trade is the real one of Dec 29 2026; what people say about it here is made up. */
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import { packHeader } from "../src/answerpack";
import { cleanPlan } from "../src/answerplan";
import { packSystem } from "../src/answerstyle";
import { keepPicked } from "../src/answerwriter";
import { startFrom } from "../src/askstart";
import { bigStoriesTick } from "../src/bigstories";
import { asksNews, dealMatch, dealTalk, EARLY, EVENT, bigSince, firstReport, freshNote, freshOf, freshPlan, JUDGED, newsLines, partiesOf, recentNews, SINCE, sinceNote, SINCE_TITLE, tradeNote, tradeSince, TRADE_TITLE, whichNews, type News, type Side } from "../src/freshnews";
import { HOOPS_EVERY_S, hoopsTick } from "../src/kbhoops";
import { buildIndex, nameNorm, type NameRow } from "../src/names";
import { askFixture } from "./ask-fixture";
import { offRules } from "../src/offcourt";

let n = 0, bad = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { bad++; console.error("FAIL", m, x); } };
const TEAM = (name: string): NameRow => ({ key: name.toLowerCase(), name, kind: "team", active: 1, team: null }), MAN = (name: string, team: string | null): NameRow => ({ key: nameNorm(name), name, kind: "person", active: 1, team });
const names = [TEAM("Golden State Warriors"), TEAM("Washington Wizards"), TEAM("Miami Heat"), MAN("Anthony Davis", "washington wizards"), MAN("Draymond Green", "golden state warriors"), MAN("Kristaps Porzingis", "golden state warriors"), MAN("Moses Moody", "golden state warriors"), MAN("Shams Charania", null), MAN("Aaron Gordon", "miami heat"), MAN("Anthony Edwards", "miami heat")];
const spell = [["warriors", "golden state warriors"], ["wizards", "washington wizards"], ["heat", "miami heat"]].map(([spelling, key]) => ({ spelling, key })), ix = buildIndex(names, spell);

const now = new Date("2026-12-29T18:28:00Z"), stub = "The Wizards are trading Anthony Davis to the Warriors, ESPN's Shams Charania reports. Golden State will send Draymond Green, Kristaps Porzingis, Moses Moody, and an unprotected 2032 first-round pick to Washington.\n\nMore to come...";
const trade: News = { id: 2, item: 9, title: "Wizards To Trade Anthony Davis To Warriors", text: stub, at: "2026-12-29T18:25:00Z", kind: "trade", size: 85, names: ["anthony davis", "washington wizards", "golden state warriors"] };
const older: News = { id: 1, item: 5, title: "Heat To Trade Aaron Gordon", text: "The Heat are trading Aaron Gordon.", at: "2026-12-20T18:25:00Z", kind: "trade", size: 63, names: ["aaron gordon", "miami heat"] }, none = { players: [], teams: [] };
const which = (q: string, named: { players: string[]; teams: string[] } = none, news = [older, trade]) => whichNews(q, named, news, now)?.id ?? null;
const HIS = "BLOCKBUSTER: The Washington Wizards are trading 10-time NBA All-Star Anthony Davis to the Golden State Warriors for Draymond Green, Kristaps Porzingis, Moses Moody and an unprotected 2032 first-round pick, sources tell ESPN.\n\nWhat would nba insiders I trust think of this trade";
const four = { players: ["Anthony Davis", "Draymond Green", "Kristaps Porzingis"], teams: ["Washington Wizards", "Golden State Warriors"] };

// what he typed
ok(which("Trade reaction!!!!") === 2, "\"Trade reaction!!!!\" is the trade that just happened, not a question back"); ok(which(HIS, four) === 2, "the pasted report is that trade");
for (const q of ["Who won the trade?", "What should I make of the Davis trade?", "Is the trade good for the Warriors?"]) ok(which(q) === 2, q, which(q));
ok(which("thoughts on the draymond trade", { players: ["Draymond Green"], teams: [] }) === 2, "the other side of it by name"); ok(which("What did people think of the Gordon trade?", { players: ["Aaron Gordon"], teams: [] }) === 1, "an older trade by name is that one");
for (const [q, x] of [["Should the Warriors trade Kuminga?", { players: ["Jonathan Kuminga"], teams: ["Golden State Warriors"] }], ["Should the Warriors make a trade?", { players: [], teams: ["Golden State Warriors"] }], ["Trade ideas for Anthony Edwards", { players: ["Anthony Edwards"], teams: [] }], ["What happens at the trade deadline?", none], ["How is Davis playing?", { players: ["Anthony Davis"], teams: [] }], ["How has Aaron Gordon played since the trade?", { players: ["Aaron Gordon"], teams: [] }], ["What's the deal with the Warriors?", { players: [], teams: ["Golden State Warriors"] }], ["Who won the Luka trade?", { players: ["Luka Doncic"], teams: [] }]] as const) ok(which(q, x as any) === null, `not about the news: ${q}`, which(q, x as any));
ok(which("Trade reaction!!!!", none, [older]) === null, "a trade from nine days ago isn't \"the\" trade"); ok(asksNews("Trade reaction!!!!") && asksNews(HIS) && !asksNews("Who has the best defense?"), "the feed is read again only when news could matter");
{ const l = newsLines([trade, older], now); ok(l.includes("Dec 29: Wizards To Trade") && !l.includes("Gordon") && newsLines([], now) === "", "the planner is told the last days' news", l); }

const p = partiesOf(`${trade.title}. ${stub}`, ix); ok(p.players.join() === "Anthony Davis,Draymond Green,Kristaps Porzingis,Moses Moody" && p.teams.join() === "Washington Wizards,Golden State Warriors", "everyone in the deal, and not the reporter", p);

{ // the same article on Dec 31: news on top, the report below
  const later = `December 31: The trade is official, according to press releases from the Warriors and Wizards. As expected, Washington waived Anthony Gill and Tristan Vukcevic to finalize the transaction. December 29: ${stub}`;
  ok(firstReport(later) === `December 29: ${stub}` && partiesOf(`${trade.title}. ${firstReport(later)}`, ix).players.length === 4 && firstReport(stub) === stub && firstReport("May 5: Only one date here.") === "May 5: Only one date here.", "the first report is the last dated part", firstReport(later).slice(0, 200));
}

// who had already argued about it
const sides: Side[] = [{ player: true, said: ["anthony davis", "davis"] }, { player: true, said: ["draymond green", "draymond"] }, { player: true, said: ["kristaps porzingis", "porzingis"] }, { player: false, said: ["warriors"] }, { player: false, said: ["wizards"] }], pad = " That is how I see it, and I have thought about it for weeks because it keeps coming up on this show.";
const row = (seg: number, text: string, speaker = `S${seg}`, tier = 0, d = "2026-12-21") => ({ seg, text: text + pad, speaker, tier, d });
const got = dealTalk([row(1, "Anthony Davis is great."), row(2, "Draymond, Porziņģis and a pick for Davis is not enough for the Wizards in any trade."), row(3, "The Warriors should trade for Davis.", "Gold", 3), row(4, "I love it for the Warriors with Davis.", "S4", 0, "2026-12-30"), row(5, "The Warriors and the Wizards play tonight, no trade."), row(6, "Davis to the Warriors, one.", "Same"), row(7, "Davis to the Warriors, two.", "Same"), row(8, "Davis to the Warriors, three.", "Same")], sides, "2026-12-29");
ok(got[0].seg === 2 && got[0].why === JUDGED && /Porzi/.test(got[0].quote), "the closest package comes first", got); ok(got.find((x) => x.seg === 4)?.why === SINCE && !got.some((x) => x.seg === 1 || x.seg === 5), "one side alone, or two teams, is not talk about the deal", got); ok(got.filter((x) => x.seg > 5).length === 2, "two from one person at most");
{ const db = new DatabaseSync(":memory:"); db.exec("CREATE VIRTUAL TABLE f USING fts5(text)"); for (const t of ["davis to the warriors trade", "draymond in a trade for davis", "davis is good", "warriors trade talk"]) db.prepare("INSERT INTO f(text) VALUES (?)").run(t); const r = db.prepare("SELECT rowid FROM f WHERE f MATCH ?").all(dealMatch(sides)).map((x: any) => x.rowid); ok(r.join() === "1,2", "the search asks for two sides and a trade", r); }

// the answer's own rules
const plan = freshPlan(cleanPlan({ kind: "didhe", topic: "insider", queries: ["a b c d"], ...four }, HIS), { title: trade.title, text: stub, at: trade.at, item: 9, ...p });
ok(plan.kind === "fresh" && plan.topic === "deal" && plan.players.length === 4 && plan.queries.some((q) => /Anthony Davis trade to the/.test(q)), "his question is an early read, with all four players", plan);
const psg = (seg: number, why: string, score = 1): any => ({ seg, item: seg, idx: 0, speaker: `P${seg}`, show: "Show", episode: "E", date: "2026-12-21", link: null, text: `text ${seg}`, before: null, tier: 0, rated: "", why, probably: false, relayed: null, score });
const pack: any = { plan, built: now.toISOString(), season_start: "2026-10-20", subjects: [], notes: [], chars: 0, dropped: 0, ms: {}, passages: [psg(1, EVENT, 14), psg(2, JUDGED, 9), ...Array.from({ length: 40 }, (_, i) => psg(10 + i, "one")), psg(90, EARLY)] };
{ const k = keepPicked(pack, [5, 6, 7, 8, 9, 10]); ok([1, 2, 90].every((s) => k.passages.some((x) => x.seg === s)), "the report, the closest take and the web's first reaction always reach the writer"); }
const head = packHeader(pack); ok(/never write that it can't be confirmed/.test(head) && /No show has reacted yet: it broke hours ago/.test(head) && /before it happened: \[2\]/.test(head), "the writer knows it happened and who spoke before it", head.slice(0, 1500));
ok(/real reactions: \[1\]/.test(freshNote(plan.fresh!, [psg(4, SINCE)], 50)) && /The reader pasted it/.test(freshNote({ ...plan.fresh!, item: null }, [], 0)), "once the shows have reacted, those lead"); ok(/What your experts will say/.test(packSystem("fresh", "today", null, {}, true)) && /What your experts will say/.test(packSystem("fresh", "today", null)), "both lengths have the form");

// the Ask page offers it
{ const f = askFixture(); f.now = now; f.news = [{ id: 1, title: trade.title, what: "", court: "off", rumor: false, at: trade.at, size: 85, rank: 85, team: null, game: null, link: null, source: null, experts: [], people: ["Anthony Davis"], kind: "trade" }, ...f.news]; const s = startFrom(f); ok(/^What should I make of the .*(Davis|AD) trade\?$/.test(s.ex[0]) && s.ex.length === 3, "a trade that just broke is the first thing Ask offers", s.ex); ok(whichNews(s.ex[0], { players: ["Anthony Davis"], teams: [] }, [trade], now)?.id === 2, "and its question finds the trade"); f.now = new Date(+now + 3 * 86400_000); ok(!startFrom(f).ex.some((x) => /make of/.test(x)), "for two days"); }

// the feed: every five minutes, a stub filled in later, one reader at a time
function d1(db: DatabaseSync): any {
  const stmt = (sql: string, a: any[] = []): any => ({ bind: (...x: any[]) => stmt(sql, x), first: async () => db.prepare(sql).all(...a)[0] ?? null, all: async () => ({ results: db.prepare(sql).all(...a), meta: {} }), run: async () => { const r = db.prepare(sql).run(...a); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; } });
  return { prepare: (s: string) => stmt(s), batch: async (xs: any[]) => { const o = []; for (const x of xs) o.push(await x.run()); return o; } };
}
(async () => {
  const db = new DatabaseSync(":memory:"), stats = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE sources (id INTEGER PRIMARY KEY, name TEXT, kind TEXT, match TEXT UNIQUE); CREATE TABLE items (id INTEGER PRIMARY KEY, source_id INTEGER, external_id TEXT UNIQUE, title TEXT, author TEXT, url TEXT, published_at TEXT, body TEXT); CREATE TABLE chunks (id INTEGER PRIMARY KEY, item_id INTEGER, idx INTEGER, text TEXT);
    CREATE TABLE segments (id INTEGER PRIMARY KEY, item_id INTEGER, idx INTEGER, start_s REAL, speaker TEXT, probably INTEGER, conf REAL, kind TEXT, text TEXT); CREATE TABLE kb_done_items (item_id INTEGER, tranche INTEGER, done_at INTEGER); CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE names (key TEXT PRIMARY KEY, name TEXT, kind TEXT, active INTEGER, team TEXT, stats_id INTEGER, proof TEXT DEFAULT 'espn:0'); CREATE TABLE name_spellings (spelling TEXT PRIMARY KEY, key TEXT); CREATE TABLE positions (id INTEGER PRIMARY KEY, item_id INTEGER); CREATE TABLE position_entities (position_id INTEGER, who TEXT, heard TEXT, entity TEXT, role TEXT);`);
  db.exec(fs.readFileSync("migrations/0020_stories.sql", "utf8")); stats.exec("CREATE TABLE stat_latest (source TEXT, dataset TEXT, phase TEXT, split TEXT, entity_kind TEXT, entity_id INTEGER, season TEXT, vals TEXT)");
  names.forEach((x, i) => db.prepare("INSERT INTO names (key, name, kind, active, team, stats_id) VALUES (?,?,?,?,?,?)").run(x.key, x.name, x.kind, x.active, x.team, i)); for (let i = 0; i < 1000; i++) db.prepare("INSERT INTO names (key, name, kind, active) VALUES (?,?,'person',0)").run(`filler ${i}`, `Filler Q${i}`); for (const s of spell) db.prepare("INSERT INTO name_spellings VALUES (?,?)").run(s.spelling, s.key);
  stats.prepare("INSERT INTO stat_latest VALUES ('pbpstats','totals','regular','player','player',3,'2026-27',?)").run(JSON.stringify({ GamesPlayed: 27, Points: 620, Minutes: 890, Assists: 80 }));
  const env: any = { DB: d1(db), STATS_DB: d1(stats) }, t = +now / 1000; let body = stub, reads = 0;
  const feed: any = async () => { reads++; return new Response(`<rss><item><title>Wizards To Trade Anthony Davis To Warriors</title><link>https://x.test/a</link><guid>g1</guid><pubDate>Tue, 29 Dec 2026 18:25:00 +0000</pubDate><content:encoded><![CDATA[${body.split("\n\n").map((x) => `<p>${x}</p>`).join("")}]]></content:encoded></item></rss>`); };
  const q = (s: string) => db.prepare(s).all() as any[], tick = (at: number, every?: number) => hoopsTick(env, feed, at, every);
  await Promise.all([tick(t), tick(t)]); ok(reads === 1 && q("SELECT * FROM items").length === 1, "the cron and a question at the same second read the feed once", reads); await bigStoriesTick(env, now);
  await tick(t + 100); ok(reads === 1, "not again for five minutes"); await tick(t + 100, 60); ok(reads === 2, "a question about news asks again after one minute"); ok(HOOPS_EVERY_S === 300, "five minutes");
  const st = q("SELECT * FROM stories"); ok(st.length === 1 && st[0].kind === "trade" && st[0].size === 85, "saved as a big trade", st); const first = q("SELECT id, text FROM segments");
  const news = await recentNews(env, now); ok(news.length === 1 && news[0].item === 1 && news[0].text.includes("Moody"), "a question can read it", news);
  const f = await freshOf(env, "Trade reaction!!!!", cleanPlan({ kind: "other", queries: [] }, "Trade reaction!!!!"), news, now); ok(f?.players.length === 4 && f.teams.length === 2 && f.item === 1, "and knows everyone in it", f);
  const raw = cleanPlan({ kind: "didhe", queries: [], ...four }, HIS), late = await freshOf(env, HIS, raw, [], now); ok(late?.item === 1, "a report saved while the question was being planned is found", late);
  db.exec("UPDATE stories SET private = 1"); const slow = new Promise((ok2) => setTimeout(() => { db.exec("UPDATE stories SET private = 0"); ok2(1); }, 80)); ok((await freshOf(env, "Trade reaction!!!!", cleanPlan({ kind: "other", queries: [] }, "Trade reaction!!!!"), [], now, slow))?.item === 1, "a question about the trade waits for a slow read");
  const bare = cleanPlan({ kind: "didhe", queries: [] }, HIS); db.exec("UPDATE stories SET private = 1");
  for (const [p, says] of [[raw, "a report he pastes is enough when our source doesn't have it yet"], [bare, "also when the planner found no names in it"]] as const) { const f2 = await freshOf(env, HIS, p, [], now); ok(f2 && f2.item === null && f2.players.length === 4 && f2.teams.length === 2 && !/insiders/.test(f2.text), says, f2); }
  db.exec("UPDATE stories SET private = 0");
  ok(!(await freshOf(env, "What do people think of Anthony Davis?", raw, news, now)), "a question about the player alone is not about the trade"); ok(!(await freshOf({ ...env, DB: env.DB }, HIS, { ...raw, kind: "injury" }, news, now)), "an injury question stays one");
  body = "The Wizards are trading Anthony Davis to the Warriors, the teams announced. Golden State sends Draymond Green, Kristaps Porzingis, Moses Moody, and a 2032 first-round pick to Washington.\n\nDavis has a player option for next season. " + "He has missed six games. ".repeat(60);
  await tick(t + 600); const item = q("SELECT * FROM items"), segs = q("SELECT id, idx, text FROM segments ORDER BY idx"); ok(item.length === 1 && item[0].body.includes("player option") && !segs.some((x) => /More to come/.test(x.text)) && segs.some((x) => /player option/.test(x.text)), "the full article replaces the stub", segs); ok(first.length > 0 && q("SELECT what FROM stories")[0].what.includes("teams announced"), "and the story is told from it");
  body += "\n\nThis is one more paragraph about the deal. " + "It adds a detail. ".repeat(90); await tick(t + 1200); const later = q("SELECT id, text FROM segments ORDER BY idx"); ok(later[0].id === segs[0].id || later[0].text !== segs[0].text, "paragraphs that did not change keep their place", [segs.map((x) => x.id), later.map((x) => x.id)]);
  await tick(t + 1800); ok(JSON.parse(q("SELECT value FROM kb_report WHERE key='hoops:last'")[0].value).changed === 0, "nothing new, nothing written");
  // Big news on top of an ordinary answer (review of saved answers, Dec 31 2026): "What has changed for Steph?" a day after the Davis trade said nothing of it
  { const P = (x: object, q: string) => cleanPlan({ kind: "checkin", topic: "iq", queries: ["a b"], ...x }, q), at = new Date("2026-12-30T15:00:00Z"), ids = (xs: News[]) => xs.map((x) => x.id).join();
    const hurt: News = { id: 3, item: 7, title: "Hornets' Coby White (Groin) Out For At Least Two Weeks", text: "Coby White has a strained left groin.", at: "2026-12-29T20:07:00Z", kind: "injury", size: 65, names: ["charlotte hornets", "coby white"] };
    const small: News = { ...hurt, id: 4, size: 50, title: "Scottie Barnes Out One More Week", names: ["scottie barnes", "toronto raptors"] }, shoes: News = { ...hurt, id: 5, kind: "other", size: 75, names: ["stephen curry", "golden state warriors"] };
    const all = [hurt, small, shoes, trade, older], steph = P({ players: ["Stephen Curry"] }, "What has changed for Steph?");
    ok(ids(bigSince(steph, ["Golden State Warriors"], all, at)) === "2", "his team's trade is news about him, a sneaker deal is not", bigSince(steph, ["Golden State Warriors"], all, at));
    ok(!bigSince(steph, [], all, at).length, "without his team from the stats database nothing is guessed");
    ok(ids(bigSince(P({ teams: ["Golden State Warriors"] }, "How are the Warriors doing?"), [], all, at)) === "2" && ids(bigSince(P({ players: ["Draymond Green"] }, "How is Draymond playing?"), ["Washington Wizards"], all, at)) === "2", "a team by name, and a player in the deal");
    ok(ids(bigSince(P({ teams: ["Miami Heat"] }, "How are the Heat doing?"), [], all, at)) === "1" && !bigSince(P({ teams: ["Miami Heat"] }, "How are the Heat doing?"), [], all, new Date("2026-12-31T15:00:00Z")).length, "ten days, then it is no longer news");
    ok(ids(bigSince(P({ players: ["LaMelo Ball"] }, "How is LaMelo doing?"), ["Charlotte Hornets"], all, at)) === "3" && !bigSince(P({ players: ["RJ Barrett"] }, "How is RJ doing?"), ["Toronto Raptors"], all, at).length && !bigSince(P({ players: ["Scottie Barnes"] }, "How is Scottie doing?"), ["Toronto Raptors"], all, at).length, "a teammate's long injury counts, a short one doesn't");
    ok(!bigSince(P({ kind: "rank", rank_pool: "players", rank_by: "best", teams: ["Golden State Warriors"] }, "Top 5 Warriors"), [], all, at).length && !bigSince(P({ kind: "injury", players: ["Coby White"] }, "When is Coby White back?"), [], all, at).length, "a ranking and an injury question have their own ways");
    ok(!bigSince(steph, ["Golden State Warriors"], [{ ...trade, at: "2026-12-31T00:00:00Z" }], at).length, "nothing dated after now");
    const note = sinceNote(bigSince(steph, ["Golden State Warriors"], all, at)), head = packHeader({ plan: steph, built: at.toISOString(), season_start: "2026-10-20", subjects: [], passages: [], notes: [note], chars: 0, dropped: 0, ms: {} } as any);
    ok(note.title === SINCE_TITLE && /^- Dec 29: Wizards To Trade Anthony Davis To Warriors\. /.test(note.text) && /never doubt it/.test(note.text) && head.includes(`## ${SINCE_TITLE}`) && !/[\u2013\u2014]/.test(note.text), "the writer gets it with its date", note.text.slice(0, 200));
    { // a trade that remade a team asked about, dated by the box scores (the Nuggets' real chapters of Dec 31 2026)
      const ch = (kind: string, a: string, on: string[] = [], off: string[] = []) => ({ a, b: a, w: 1, l: 1, title: "", text: "", kind, on: on.map((name) => ({ pid: 1, espn: "1", name })), off: off.map((name) => ({ pid: 1, espn: "1", name })), heads: ["", ""], games: [] }) as any;
      const den = { id: "7", abbr: "DEN", nick: "Nuggets", w: 20, l: 12, ch: [ch("start", "2026-10-21"), ch("trade", "2026-12-19", ["Derrick Jones", "Kris Dunn", "Rui"], ["Gordon"]), ch("run", "2026-12-26")], next: null }, quiet = { ...den, nick: "Spurs", ch: [ch("start", "2026-10-21")] };
      const nug = P({ kind: "other", teams: ["Denver Nuggets"] }, "What do experts say about the Nuggets?"), got = tradeSince(nug, [den, quiet], at), tn = tradeNote(got);
      ok(got.length === 1 && got[0].at === "2026-12-19" && got[0].left.join() === "Gordon", "the newest trade chapter of a team asked about, a quiet team none", got);
      ok(!tradeSince(nug, [den], new Date("2027-02-10T15:00:00Z")).length && !tradeSince(nug, [den], new Date("2026-12-18T15:00:00Z")).length && !tradeSince(P({ kind: "rank", rank_pool: "players", rank_by: "best", teams: ["Denver Nuggets"] }, "Top 5 Nuggets"), [den], at).length, "not after 45 days, not before it, not for a ranking");
      ok(tn.title === TRADE_TITLE && /^- The Nuggets made a trade, and their first game after it was Dec 19\. Arrived: Derrick Jones, Kris Dunn, Rui\. Left: Gordon\.\n/.test(tn.text) && /before the trade/.test(tn.text) && /a passage that talks about the trade is from after it/.test(tn.text) && !/[\u2013\u2014]/.test(tn.text) && packHeader({ plan: nug, built: at.toISOString(), season_start: "2026-10-20", subjects: [], passages: [], notes: [tn], chars: 0, dropped: 0, ms: {} } as any).includes(`## ${TRADE_TITLE}`), "the picker and the writers get the date in words", tn.text.slice(0, 200));
    }
    // a video known only by its title
    const was = offRules([3, 4], [4]), is = offRules([3, 4], [4], true);
    ok(/that bullet must name it/.test(was) && !/that bullet must name it/.test(is) && /no bullet of its own when another passage already covers that story/.test(is) && /Never end the answer on a video/.test(is) && /no reporter has said it/.test(is) && is.split("\n").length === was.split("\n").length, "a video known by its title is no point of its own, unless it is the only word on trouble", is.slice(0, 300)); }
  console.log(bad ? `${bad} of ${n} failed` : `all ${n} fresh news checks passed`); process.exit(bad ? 1 : 0);
})();
