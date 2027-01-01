/** The night in three stories (src/nightstories.ts): which stories, their words, the evening and the morning after. Run: npm run test:nightstories */
import { DatabaseSync } from "node:sqlite";
import { REPORT_DDL } from "../src/gamereport";
import * as fs from "fs";
import { gunzipSync } from "node:zlib";
import { buildReport } from "../src/gamereport";
import { renderBoard, renderGame } from "../src/live";
import { nightStories, nightStoriesTick, storiesIn, storiesMorning, storiesTonight, storyOf } from "../src/nightstories";
let bad = 0, n = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { bad++; console.error("FAIL", m, x); } }, is = (a: unknown, b: unknown, m: string) => ok(a === b, m, `got ${a}, not ${b}`);

const T: Record<string, [string, string]> = { Hawks: ["1", "Atlanta Hawks"], Nuggets: ["7", "Denver Nuggets"], Pacers: ["11", "Indiana Pacers"], Clippers: ["12", "LA Clippers"], "76ers": ["20", "Philadelphia 76ers"], Kings: ["23", "Sacramento Kings"], Mavericks: ["6", "Dallas Mavericks"], Heat: ["14", "Miami Heat"], Thunder: ["25", "Oklahoma City Thunder"], Bucks: ["15", "Milwaukee Bucks"], Magic: ["19", "Orlando Magic"], Hornets: ["30", "Charlotte Hornets"], Spurs: ["24", "San Antonio Spurs"], Timberwolves: ["16", "Minnesota Timberwolves"], Cavaliers: ["5", "Cleveland Cavaliers"], Warriors: ["9", "Golden State Warriors"] };
const man = (side: string, name: string, pts: number, reb = 4, ast = 3, id = name) => ({ id, name, full: name, side, min: 35, pts, reb, ast, oreb: 0, stl: 0, blk: 0, to: 0, pf: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, pm: 0 });
/** `d` = seconds and home lead. */
const game = (id: string, away: string, a: number, home: string, h: number, d: string, players: unknown[] = [], period = 4): any => ({ id, start: "2026-12-30T00:00Z", state: "post", period, away: { id: T[away][0], name: T[away][1], short: away, abbr: "", score: a, record: "", color: "" }, home: { id: T[home][0], name: T[home][1], short: home, abbr: "", score: h, record: "", color: "" }, why: { diff: d.split(" ").map((p) => p.split(":").map(Number)).map(([x, y]) => ({ x, y })), line: [] }, players });
// Dec 29 2026, five of its nine games: the night the old page called the Pacers' comeback "as expected" and had no word on Flagg
const pacers = game("13", "Clippers", 116, "Pacers", 118, "0:0 1500:-23 2850:-1 2873:2 2880:2", [man("home", "Siakam", 28), man("away", "Kawhi", 30)]), sixers = game("18", "76ers", 128, "Kings", 85, "0:0 1000:-20 2880:-43", [man("away", "LeBron", 16, 10, 11)]);
const mavs = game("14", "Heat", 99, "Mavericks", 115, "0:0 100:4 2880:16", [man("home", "Flagg", 39, 11, 10)]), okc = game("16", "Bucks", 101, "Thunder", 120, "0:0 100:4 2880:19", [man("home", "SGA", 40, 5, 9)]), hornets = game("11", "Magic", 79, "Hornets", 102, "0:0 2880:23");
const all = [okc, mavs, sixers, pacers, hornets], margins = new Map([["13", 7.99], ["18", -6.6], ["14", 5], ["16", 13], ["11", 0.96]]);
{
  const l = nightStories(all, margins); is(l.map((s) => s.head).join(" / "), "76ers won by 43 / Pacers came back from 23 down / Flagg had a 39-point triple-double", "the three things people talked about, biggest first");
  is(l[0].line, "36 points better than expected against the Kings.", "how far off, never what we expected"); is(l[1].line, "They took the lead with 7 seconds left and beat the Clippers by 2.", "how the comeback ended"); is(l[2].line, "11 rebounds and 10 assists. The Mavs beat the Heat by 16.", "the rest of his line, then the game");
  is(l.map((s) => s.man).join(), "LeBron,Siakam,Flagg", "the picture is whoever did most for that team"); is(l[1].short, "Pacers won from 23 down", "the words under a small face");
  is(nightStories([okc], margins)[0].line, "9 assists. The Thunder beat the Bucks by 19.", "only the part of his line that is big");
}
{ // one game, one story, and only true ones
  const both = game("13", "Clippers", 116, "Pacers", 118, "0:0 1500:-23 2880:2", [man("home", "Siakam", 41)]); is(nightStories([both], new Map([["13", -20]])).length, 1, "a comeback, an upset and 41 points in one game are one story");
  ok(storiesIn(both, undefined)[0].line.endsWith("Siakam scored 41."), "and his night is in it");
  is(storiesIn(game("1", "Heat", 100, "Kings", 101, "0:0 100:3 2700:-2 2876:1 2880:1"), undefined)[0].head, "Kings won it with 4 seconds left", "a lead taken at the end");
  is(storiesIn(game("1", "Heat", 110, "Kings", 111, "0:0 100:3 3100:-2 3176:1 3180:1", [], 5), undefined)[0].head, "Kings won it with 4 seconds left in OT", "in overtime, short enough for its place");
  const up = storiesIn(game("1", "Bucks", 120, "Thunder", 103, "0:0 2880:-17"), 21); is(`${up[0].head}. ${up[0].line}`, "Bucks upset the Thunder. They won by 17, 38 points better than expected.", "an upset");
  const near = storiesIn(game("1", "Bucks", 101, "Thunder", 103, "0:0 100:3 2880:2"), 21); is(`${near[0].head}. ${near[0].line}`, "Bucks lost by only 2. 19 points better than expected against the Thunder.", "a loss nobody thought would be close");
  is(storiesIn(game("1", "Heat", 100, "Kings", 108, "0:0 100:3 2880:8", [man("away", "Bam", 52, 12)]), undefined).map((s) => `${s.head}. ${s.line}`).join(), "Bam scored 52. 12 rebounds. The Heat still lost to the Kings by 8.", "a huge night in a loss counts");
  is(storiesIn(game("1", "Heat", 100, "Kings", 108, "0:0 100:3 2880:8", [man("away", "Bam", 41)]), 6).length, 0, "41 in a loss, in a normal game, doesn't");
  is(storiesIn({ ...pacers, state: "in" }, 8).length, 0, "nothing about a game still on");
}
{ // a tapped tile lands on what it said: the game's own page opens with the same story, at night and with a written explanation the next morning. Real games where a night is named
  const base = buildReport(JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/game-401910178.json.gz")).toString()), 0), top = (h: string) => (/<p class="vd[^"]*"><span>(.*?)<\/span><\/p>/s.exec(h)?.[1] ?? "").replace(/<[^>]+>/g, "").replace(/&#39;/g, "'");
  const written = { v: 1, verdict: "They made their shots. The other side did not.", reasons: [{ head: "Shots.", text: "They went in." }], players: [], last: [], shade: null, sources: [] } as any;
  const kinds: [string, any, number | undefined, string][] = [
    ["a comeback", pacers, 7.99, "Pacers came back from 23 down and took the lead with 7 seconds left"], ["a rout nobody saw coming", sixers, -6.6, "76ers won by 43, 36 points better than expected"], ["a great night", mavs, 5, "Flagg had a 39-point triple-double as the Mavs won by 16"],
    ["52 and a lead taken late, Nov 4", game("4", "Mavericks", 111, "Spurs", 112, "0:0 1649:19 2542:-3 2609:2 2779:0 2855.8:1 2880:1", [man("home", "Wemby", 52, 24, 2), man("away", "Kyrie", 29)]), undefined, "Wemby scored 52 as the Spurs won by 1"],
    ["50 in a loss, Nov 21", game("5", "Bucks", 129, "76ers", 132, "0:0 1464:-7 1909:13 2880:3", [man("away", "Herro", 50, 11, 7)]), undefined, "Herro scored 50 but the Bucks lost by 3"],
    ["47 in a loss, Oct 26", game("6", "Timberwolves", 125, "Cavaliers", 127, "0:0 2000:-15 3008:-3 3180:-1", [man("away", "Ant", 47)], 5), undefined, "Ant scored 47 but the Wolves lost by 2"],
    ["the last minute", game("7", "Timberwolves", 104, "Warriors", 105, "0:0 500:20 2569:-6 2854.5:1 2880:1", [man("home", "Yaxel", 28)]), -2.82, "Warriors won it with 25 seconds left"],
    ["an upset", game("1", "Bucks", 120, "Thunder", 103, "0:0 2880:-17"), 21, "Bucks upset the Thunder by 17, 38 points better than expected"], ["a loss by only", game("1", "Bucks", 101, "Thunder", 103, "0:0 100:3 2880:2"), 21, "Bucks lost by only 2, 19 points better than expected"]];
  for (const [what, g, e, want] of kinds) {
    const s = storyOf(g, e)!, page = { ...base, id: g.id, home: { ...base.home, ...g.home }, away: { ...base.away, ...g.away }, period: g.period, players: g.players, why: { ...base.why!, diff: g.why.diff, line: g.why.line } } as any, night = renderGame(page, "", null, "", null, "", null, {}, e), day = renderGame(page, "", written, "", null, "", null, {}, e);
    const post = (h: string) => (/<div class="fp"[^>]*><div><b>(.*?)<\/b>/s.exec(h)?.[1] ?? top(h)).replace(/<[^>]+>/g, "").replace(/\u2011/g, "-"), tile = page.players.length ? s.short : want;
    is(post(night), tile, `${what}: the page opens with the tile's own words`); is(post(day), tile, `${what}: and the next morning too`); ok(day.includes("They made their shots. The other side did not."), `${what}: the written verdict follows whole`);
    ok(want.startsWith(s.head.replace(/ in OT$/, "")), `${what}: in the tile's words`, s.head); const said = `${s.head} ${s.line}`; ok((want.match(/\d+/g) ?? []).every((x) => said.includes(x)), `${what}: no number the tile didn't have`, said);
    ok(s.side === (page.home.score > page.away.score ? "home" : "away") || !night.includes("Thanks to:"), `${what}: the winner's reasons aren't given to the loser`);
  }
  is(storyOf(game("9", "Heat", 100, "Kings", 104, "0:0 100:3 2880:4"), 3), null, "no tile, no story"); 
}
{ // who stands on a comeback's tile: Hawks at Nuggets, Dec 17 2026, where 12 points, 11 rebounds, 8 assists and 5 steals beat 32 points by a hair of game score
  const d = { ...man("away", "Daniels", 12, 11, 8), oreb: 5, stl: 5, fgm: 5, fga: 9, ftm: 2, fta: 2, pf: 3 }, a = { ...man("away", "Alexander-Walker", 32, 4, 4), blk: 1, to: 3, pf: 2, fgm: 10, fga: 23, ftm: 7, fta: 7 };
  is(storyOf(game("21", "Hawks", 122, "Nuggets", 115, "0:0 1140:19 2178:-1 2880:-7", [d, a]), undefined)?.man, "Alexander-Walker", "a man far from his team's top scorer doesn't stand for the comeback");
}
{ // the page at night
  const h = storiesTonight(all, 5, margins, { Flagg: 113 }); ok(h.includes("Tonight’s biggest stories") && (h.match(/<a href="\/game\/\d+" style="background:/g) ?? []).length === 3 && h.includes('href="/game/13"') && h.includes("39\u2011point triple-double"), "three tiles that open their games"); ok(h.includes("/f/player-113-"), "a face for a man who is drawn");
  const dull = game("9", "Heat", 100, "Kings", 104, "0:0 100:3 2880:4"); ok(storiesTonight([dull], 1, new Map([["9", 3]]), {}).includes("Nothing unexpected tonight"), "a quiet night says so"); is(storiesTonight([dull], 2, new Map([["9", 3]]), {}), "", "but not while a game's facts are missing"); is(storiesTonight([dull], 1, new Map(), {}), "", "or when no margin was saved");
  const rows = all.map((g) => ({ id: g.id, state: "post", detail: "Final", start: g.start, tv: [], home: g.home, away: g.away })) as any[], b = renderBoard(rows, "20261229", Date.now(), null, new Map(all.map((g) => [g.id, g])), "daston", "BEST", "", h); ok(b.indexOf("Tonight’s biggest stories") < b.indexOf("All games</h2>") && b.indexOf("All games</h2>") < b.indexOf("BEST") && !/Went as expected|Unexpected<|No games/.test(b), "stories, then every game, then the best performances");
  const on = renderBoard(rows.map((g, i) => (i ? g : { ...g, state: "in", detail: "1:00 - 4th" })), "20261229", Date.now(), null, new Map(), "daston", "", "", h); ok(!on.includes("biggest"), "never while a game is on");
}
(async () => { // the morning after
  const db = new DatabaseSync(":memory:"), stmt = (sql: string, a: any[] = []): any => ({ bind: (...b: any[]) => stmt(sql, b), first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }), run: async () => db.prepare(sql).run(...a) }), env = { DB: { prepare: (q: string) => stmt(q) } } as any;
  for (const q of [...REPORT_DDL, "CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT)", "CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT)", "CREATE TABLE pregame_estimates (event_id TEXT, margin REAL, facts TEXT)"]) db.exec(q);
  for (const g of all) { db.prepare("INSERT INTO game_reports(event_id,v,status,night,season,home,away,saved_at,facts) VALUES (?,99,'ok','2026-12-29','2026-27','A','B',5,?)").run(g.id, JSON.stringify({ ...g, night: "2026-12-29" })); db.prepare("INSERT INTO pregame_estimates VALUES (?,?,?)").run(g.id, margins.get(g.id)!, JSON.stringify({ rating: { home: 1, away: 1 }, lost: { home: 0, away: 0 } })); }
  const at = (t: string) => new Date(`2026-12-30T${t}Z`); ok(!(await nightStoriesTick(env, at("14:05:00"))) && (await nightStoriesTick(env, at("14:04:00"))) && !(await nightStoriesTick(env, at("14:09:00"))), "worked out once, and again only when a game changes");
  db.exec("UPDATE game_reports SET saved_at = 9 WHERE event_id = '13'"); ok(await nightStoriesTick(env, at("14:14:00")), "a corrected game is read again");
  const m = await storiesMorning(env, at("14:05:00")); ok(m.includes("Last night") && (m.match(/<a [^>]*style="background:/g) ?? []).length === 3 && m.includes("Pacers won from 23 down") && ["13", "14", "18"].every((g) => m.includes(`<a href="/game/${g}" style="background:`)), "the same three stories in the morning, and each tile opens its game"); 
  is(await storiesMorning(env, at("21:00:00")), "", "gone at 4 PM"); is(await storiesMorning(env, at("08:00:00")), "", "and not there at 3 AM, when it is still last night"); is(await storiesMorning(env, new Date("2026-12-31T15:00:00Z")), "", "never two mornings later");
  { // every score of the night under the story, closest first, each opening its game (his pick, Dec 31 2026)
    const at_ = m.indexOf("Last night’s scores"), grid = m.slice(at_); ok(at_ > m.indexOf("</div>") && [...grid.matchAll(/href="\/game\/(\d+)"/g)].map((x) => x[1]).join() === "13,14,16,11,18" && /<b>Clippers<\/b><i>116<\/i><\/span><span class="w1">/.test(grid) && !grid.includes("/f/"), "all five, the closest first, the winner in bold, no faces", grid.slice(0, 400));
    const row = db.prepare("SELECT value FROM kb_report WHERE key='night:stories'").get() as any, set = (x: object) => db.prepare("UPDATE kb_report SET value=? WHERE key='night:stories'").run(JSON.stringify({ ...JSON.parse(row.value), ...x }));
    const first = JSON.parse(row.value).l[0]; set({ l: [{ ...first, head: "Kel'el Ware's 40", short: "Kel'el Ware's 40" }] }); const ap = await storiesMorning(env, at("14:05:00")); ok(ap.includes("Kel’el Ware’s 40") && !ap.includes("&#39;"), "an apostrophe in a name is a curly one", ap.slice(0, 500));
    set({ l: [] }); const calm = await storiesMorning(env, at("14:05:00")); ok(calm.includes("Last night’s scores</h2>") && calm.split("Last night’s").length === 2 && calm.includes('class="lh zh"') && calm.includes('class="mg"'), "a night without a story is its scores, said once, with Lion there");
    set({ scores: undefined }); ok(!(await storiesMorning(env, at("14:05:00"))).includes('class="mg"'), "a morning saved before this has its stories alone"); set({}); }
  const pre = [{ id: "20", state: "pre", detail: "", start: "2026-12-31T00:00Z", tv: [], home: { ...all[0].home, score: 0 }, away: { ...all[0].away, score: 0 } }] as any[], h = renderBoard(pre, "20261230", Date.now(), { picks: new Map([["20", { score: 80, pick: true, news: "", reason: "" }]]), stars: {}, report: null, taps: new Map(), margins: new Map() } as any, new Map(), "daston", "", "", m);
  ok(h.indexOf("Last night’s biggest") >= 0 && h.indexOf("Last night’s biggest") < h.indexOf("One worth watching today") && (h.match(/class="lh zh"/g) ?? []).length === 1, "over tonight's games, and Lion is there once");
  console.log(bad ? `${bad} of ${n} FAILED` : `nightstories: ${n} checks passed`); process.exit(bad ? 1 : 0);
})();
