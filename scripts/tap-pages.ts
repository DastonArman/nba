/** Draws the site's pages with buttons from saved test data, for scripts/tap-check.mjs and scripts/layout-check.mjs. Run: npm run check:taps */
import { lionCss } from "../src/dailylion";
import * as fs from "fs";
import { gunzipSync } from "node:zlib";
import { DatabaseSync } from "node:sqlite";
import { renderBrief, BRIEF_CSS } from "../src/brief";
import { appFile, iconPath } from "../src/appicon";
import { accountPages } from "./account-pages";
import { askPage, historyPage, questionPage, sharedPage } from "../src/chatui";
import { alertPanel } from "../src/alerts";
import { startFrom } from "../src/askstart";
import { askFixture } from "./ask-fixture";
import { buildReport, REPORT_DDL } from "../src/gamereport";
import { aheadBoard, GAME_JS, homeHtml, LIVE_CSS, nightPage, parseSummary, pastBoard, renderBoard, renderGame, type Before, type GameRow } from "../src/live";
import { ASK_BOX_CSS, askBox, factsOf } from "../src/gameask";
import { COST_CSS, costRows } from "../src/injurycost";
import { STEP_CSS, stepLine } from "../src/pairpage";
import { stepsUp } from "../src/pairs";
import { storiesOf } from "../src/pairstories";
import { withHtml } from "../src/withpage";
import { whatHurts } from "../src/hurt";
import { HURT_CARD_CSS, hurtTap } from "../src/hurtcard";
import { planHtml, PLAN_CSS, type Ask } from "../src/gameplan";
import { READ_CSS, readParts, renderRead, type PreRead } from "../src/livepre";
import { placeSheet, seasonPlaces, type Places } from "../src/gamesheet";
import { matchup } from "../src/breaks";
import { lastNight, STORY_CSS } from "../src/gamestoryview";
import { bestTonight, STATS } from "../src/bestfive";
import { nightStoriesTick, storiesMorning, storiesTonight } from "../src/nightstories";
import type { Pick, Today } from "../src/picks";
import { linkNames, setMen, withNames, type Man } from "../src/nametap";
import { FONT_PATH, fontFile } from "../src/font";
import { emptyPage, goRows, nav, page } from "../src/ui";
import { chanceOf, chanceRow } from "../src/winchance";
import { invited, withSignIn } from "../src/signin";
import { postersOf, withWelcome } from "../src/welcome";
import { askPoster } from "../src/friendask";
import { doneFixture, welcomeFixture } from "./welcome-fixture";
import { calButton, starsFar, weekStrip, type Week } from "../src/week";
import { SHOT_CSS, shotSub, STRIP_CSS } from "../src/charts";

const dir = process.argv[2]; fs.mkdirSync(dir, { recursive: true });
const side = (id: string, short: string, color: string, record: string) => ({ id, abbr: short.slice(0, 3).toUpperCase(), name: short, short, color, score: 0, record });
const T = [["8", "Pistons", "#1d428a", "18-13"], ["22", "Trail Blazers", "#e03a3e", "17-14"], ["24", "Spurs", "#000000", "27-6"], ["25", "Thunder", "#007ac1", "17-14"], ["9", "Warriors", "#1d428a", "15-16"], ["16", "Timberwolves", "#266092", "21-11"], ["20", "76ers", "#1d428a", "20-11"], ["5", "Cavaliers", "#860038", "14-17"]].map((t) => side(...(t as [string, string, string, string])));
const at = (h: number, m = 0) => new Date(Date.UTC(2026, 11, 28, h, m)).toISOString();
const games = Array.from({ length: 12 }, (_, i) => ({ id: String(401900000 + i), state: "pre", detail: "", start: at([20, 23, 23, 23, 24, 24, 25, 25, 26, 26, 27, 27][i] - 24, i === 8 ? 30 : 0), home: T[(2 * i) % 8], away: T[(2 * i + 1) % 8], tv: i === 3 ? ["NBA TV"] : [] })) as unknown as GameRow[];
const tapHurt = hurtTap(JSON.parse(fs.readFileSync("scripts/fixtures/hurt-dec29.json", "utf8")).men, new Date("2026-12-29T07:40:00Z"), false);
const STARS: Record<string, [string, string]> = { Harper: ["5037871", "Dylan Harper"], Steph: ["3975", "Stephen Curry"], LeBron: ["1966", "LeBron James"], Maxey: ["4431678", "Tyrese Maxey"], Castle: ["4845367", "Stephon Castle"] }; // names on home that open a player's page
const star = (short: string, playing = "playing", pid = Object.keys(STARS).indexOf(short) < 0 ? 0 : 90001 + Object.keys(STARS).indexOf(short)) => ({ pid, name: short, short, power: 9, followed: false, playing });
const today = { picks: new Map(games.map((g, i) => [g.id, { score: 50, pick: i % 3 === 0, reason: "", news: i % 2 ? "" : "Should be close", parts: { good: 0, close: 0, stars: 0, follow: 0, tv: 0 } } as Pick])), report: new Date().toISOString(), taps: new Map([[games[1].id, { deanna: 1 }]]), margins: new Map(), hurt: tapHurt,
  stars: { "24": [star("Wemby", "doubtful", 476), star("Fox", "out", 465), star("Harper"), star("Castle")], "25": [star("SGA", "out"), star("Holmgren", "out", 362), star("Jalen Williams", "out", 371), star("Hartenstein", "maybe")], "20": [star("LeBron"), star("JB"), star("Maxey"), star("Embiid", "maybe", 398)], "9": [star("Steph")] } } as unknown as Today;

// the row of days on home, and the list under each later one
const NIGHTS = ["20261227", "20261228", "20261229", "20261230", "20261231", "20270101", "20270102"], idOf = (id: string, i: number) => (i ? id.replace("4019000", `40190${30 + i}`) : id);
const PAST = Array.from({ length: 68 }, (_, i) => new Date(Date.UTC(2026, 11, 26 - i, 12)).toISOString().slice(0, 10).replace(/-/g, "")).filter((n) => !["20261224", "20261209", "20261126", "20261103"].includes(n)); // every night but the four without games
const NEXT = Array.from({ length: 105 }, (_, i) => new Date(Date.UTC(2026, 11, 28 + i, 12)).toISOString().slice(0, 10).replace(/-/g, "")).filter((n) => n !== "20261231" && !(n > "20270211" && n < "20270218")); // to April 11, without the All-Star break
const week: Week = { taps: today.taps, strip: { at: at(0), nights: NIGHTS.map((night, i) => ({ night, ids: i === 4 ? [] : games.map((g) => idOf(g.id, i)) })), past: PAST, next: NEXT } }, days = (on: string) => weekStrip(week, NIGHTS[0], on), cal = calButton(week, NIGHTS[0]); (today as any).big = new Set(week.strip.nights.flatMap((n) => n.big));
const aheadDay = (i: number) => renderBoard(i === 4 ? [] : games.map((g) => ({ ...g, id: idOf(g.id, i) })), NIGHTS[i], Date.now(), { ...today, picks: new Map([...today.picks].map(([id, p]) => [idOf(id, i), p])), ahead: true }, new Map(), "daston", "", days(NIGHTS[i]), cal);
const inputs = JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/game-401910178.json.gz")).toString()), done = buildReport(inputs, Date.now()), live = { ...done, state: "in", detail: "Q4 4:00" } as typeof done;
const xmas = parseSummary(JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/live-401909097.json.gz")).toString()).g, new Map()); // Spurs at Knicks, 3:46 left
const words = "They give up the third fewest shots at the rim and rebound almost everything, which is why the first six minutes matter so much.";
const read: PreRead = { v: 3, verdict: "New York should win, but not by much.", rec: { home: "15-16", away: "8-24" }, season: [{ side: "home", text: words }, { side: "away", text: words }], out: [], watch: [{ chip: "Watch", call: null, lead: "The boards", text: words }], players: [{ name: "Jalen Brunson", side: "home", call: null, text: words }],
  takes: [{ speaker: "A Host", show: "A Show", episode: "An episode", date: "Dec 22", quote: words, link: null }], regulars: [], dropped: 0, tries: 1, stats_as_of: "2026-12-22", players_as_of: "2026-12-22", model: "terra", usd: 0, at: "2026-12-23T12:00:00Z" };
const curry = JSON.parse(fs.readFileSync("scripts/fixtures/shot-spots-dec29.json", "utf8"))[1].map;
const run = { id: 1, qid: 1, user_id: "daston", team: null, question: "Why are the Knicks giving up so many threes?", model: "terra", deeper: 0, at: 1798300000, status: "ok", answer: `**They help off shooters.** ${words}\n\n- ${words}\n- ${words}`, sources: JSON.stringify([{ show: "A Show", episode: "An episode", speaker: "A Host", date: "2026-12-20", quote: words }]), usd: 0, error: null, chart: JSON.stringify({ form: "shots", title: "Where Curry shoots from", sub: shotSub("2026-12-29"), shots: curry, pts: [], unit: "%", dec: 0, source: "ESPN play by play", as_of: "2026-12-29" }) } as any;
/** Real questions by the rule for three real games: Warriors at Suns (Dec 28), Jazz at Knicks (Dec 23), Spurs at Knicks (Dec 25). */
const PLAN: Record<string, Ask[]> = {
  pre: [{ k: "men", side: "away", men: [{ id: "4709138", name: "Brandin Podziemski", avg: 17.2, went: 27.5 }, { id: "4997536", name: "Gui Santos", avg: 8.7, went: 17 }], lead: false, out: { name: "Stephen Curry", avg: 28.7 }, n: 2 }, { k: "men", side: "home", men: [{ id: "3136193", name: "Devin Booker", avg: 26.6, went: 33 }], lead: true, out: { name: "Dillon Brooks", avg: 17.3 }, n: 4 }, { k: "or+", side: "away", r: [5, 30] }],
  jazz: [{ k: "men", side: "away", men: [{ id: "4873138", name: "Ace Bailey", avg: 14.7, went: 18.7 }], lead: false, out: { name: "Darryn Peterson", avg: 15.6 }, n: 3 }, { k: "or-", side: "away", r: [25, 4] }, { k: "to+", side: "home", r: [7, 28] }],
  spurs: [{ k: "to+", side: "away", r: [3, 26] }],
};
/** What the game page knows about each man in the two games, read from the stats database Dec 30 2026. */
const MEN = JSON.parse(fs.readFileSync("scripts/fixtures/gamemen-dec30.json", "utf8"));
// as on the site, every name that isn't inside something to tap opens that player's page
{ const men = new Map<string, Man>(); for (const m of JSON.parse(fs.readFileSync("scripts/fixtures/hurt-dec29.json", "utf8")).men) men.set(m.espn, { espn: m.espn, pid: m.pid, name: m.name }); for (const p of [...done.players, ...xmas.players]) men.set(p.id, { espn: p.id, pid: MEN[p.id]?.pid ?? -Number(p.id), name: p.full }); Object.values(STARS).forEach(([espn, name], i) => men.set(espn, { espn, name, pid: 90001 + i })); setMen([...men.values()]); }
const NO_NAMES = /^(?:account|ask|answer|shared|history|signin|welcome|guest|gone)/;
const game = (g: typeof done, pre: Before | string = "", box = "", plan = "") => page("Game", `${nav("games")}<div id="live" data-src="x">${renderGame(g, pre, null, box, null, plan, normsNow, MEN)}</div>`, { css: LIVE_CSS + READ_CSS + HURT_CARD_CSS + COST_CSS + STEP_CSS + PLAN_CSS + STORY_CSS + ASK_BOX_CSS, script: GAME_JS });
const duos = JSON.parse(fs.readFileSync("scripts/fixtures/pairs-dec28.json", "utf8")), TEAM_ID: Record<string, string> = { SA: "24", MEM: "29", GS: "9", PHX: "21", BOS: "2", MIN: "16" };
// two games before tip, with what the missing players cost: the league as it was on Dec 28 2026
const league = JSON.parse(fs.readFileSync("scripts/fixtures/teams-now-dec28.json", "utf8")); for (const t of league.teams) for (const m of t.men) m.what = whatHurts(m.c);
const normsNow = JSON.parse(fs.readFileSync("scripts/fixtures/norms-dec28.json", "utf8")); let places: Map<string, Places> | null = null; const breaksNow = JSON.parse(fs.readFileSync("scripts/fixtures/breaks-dec27.json", "utf8")), totals = JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/pages-dec27.json.gz")).toString()).tt.map((t: any) => ({ abbr: t.a, split: t.s, vals: JSON.stringify(t.v) }));
const before = (a: [string, string, string], h: [string, string, string], /** no read yet: it is being written, or there won't be one */ unread?: "wait" | "none") => { const t = ([abbr, short, color]: string[]) => ({ ...done.home, id: abbr, abbr, name: short, short, color, alt: undefined, score: 0, record: "" }), g = { ...done, state: "pre", detail: "", start: "2026-12-29T02:00Z", away: t(a), home: t(h), players: [], moments: [], wp: [], teams: null, points: null, second: null, how: null, luck: null, why: null, rot: null, lines: { away: [], home: [] } } as any;
  return game(g, ((r) => ({ head: unread ? "" : r.verdict, wait: unread === "wait", over: chanceRow(chanceOf(7.54, { home: { record: "15-16" }, away: { record: "16-16" } })), sheet: placeSheet(g, places, league), game: unread ? "" : (g.away.abbr === "GS" ? planHtml(PLAN.pre, g) : r.watch) + r.foot, teams: matchup(g, breaksNow), players: r.out + r.players }))(readParts({ ...read, season: [] }, g, false, (out) => costRows(league, { away: { id: TEAM_ID[a[0]], abbr: a[0], name: a[1] }, home: { id: TEAM_ID[h[0]], abbr: h[0], name: h[1] } }, out, (abbr, men) => stepLine(stepsUp(duos, TEAM_ID[abbr], men.map((m) => ({ name: m.name, out: m.avail === "out" || m.avail === "doubtful" })))), tapHurt), a[0] === "GS")!)); };
const line = (tag: string) => ({ tag, bold: "One thing to know", rest: words, court: "", used: [] }) as any;

(async () => {
  places = await seasonPlaces({ STATS_DB: { prepare: () => ({ bind: () => ({ all: async () => ({ results: totals }) }) }) } } as any, "2026-27"); if (!places) throw new Error("no season places");
  const font = `data:font/woff2;base64,${Buffer.from(await fontFile().arrayBuffer()).toString("base64")}`, budget = { deeper_ok: true, haiku_ok: true, follow: true };
  // a night under way, cut from the saved real game: two games on in Watch, a surprise, normal ones, and games still to come
  const cut = (id: string, t: number, k: number, home: number, detail: string, state = "in") => { const w = done.why!, d = w.diff.filter((q) => q.x <= t).map((q) => ({ x: q.x, y: Math.round(k * q.y) })), y = d[d.length - 1].y;
    return { row: { ...games[0], id, state, detail, home: { ...T[home], score: 101 + Math.max(0, y) }, away: { ...T[home + 1], score: 101 + Math.max(0, -y) } } as GameRow, full: { ...done, id, state, players: [], why: { ...w, diff: d } } as any }; };
  const on = [cut("401900100", 2000, 1, 0, "10:01 - 3rd"), cut("401900101", 2750, 0.3, 2, "2:10 - 4th"), cut("401900102", 1500, -1.2, 4, "End of 2nd"), cut("401900103", 1440, 0.5, 6, "Halftime"), cut("401900104", 2880, 1, 2, "Final/OT", "post"), cut("401900105", 2880, 1, 6, "Final", "post")], board = [...on.map((g) => g.row), ...games.slice(4)];
  const night = { ...today, margins: new Map([["401900100", 3], ["401900101", 6], ["401900102", 9], ["401900103", 2], ["401900104", -14], ["401900105", 4]]), picks: new Map([...today.picks, ...on.map((g, i) => [g.row.id, { ...today.picks.get(games[1].id)!, score: 30, pick: !i }] as const)]) } as Today;
  // every man's points as if they were his most this season, so the list is full
  const best = bestTonight([{ ...live, period: 4, clock: "4:00", players: live.players.map((p) => ({ ...p, pts: p.pts + 20 })) }], { by: Object.fromEntries(live.players.map((p, i) => [p.id, Array.from({ length: 30 }, (_, k) => (k * 7 + i) % 14)])), past: Object.fromEntries(live.players.map((p, i) => [p.id, STATS.map((_, s) => Array.from({ length: 30 }, (_, k) => (k * 7 + i) % (s ? 9 : 24)))])), faces: Object.fromEntries(live.players.map((p, i) => [p.id, [403, 244, 113, 3][i % 4]])) }, new Date()); if (!best) throw new Error("no best performances drawn");
  const over = on.map((g, i) => cut(g.row.id, 2880, [1, 0.3, -1.2, 0.5, 1, 1][i], [0, 2, 4, 6, 2, 6][i], i === 4 ? "Final/OT" : "Final", "post")), final = best.replace(/Best so far \w+/, "Best performances").replaceAll("Still playing:", "Also");
  // the morning after, with marks on it: two surprises (one they disagreed on) and quiet games
  const db = new DatabaseSync(":memory:"), stmt = (sql: string, a: any[] = []): any => ({ bind: (...b: any[]) => stmt(sql, b), first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }), run: async () => db.prepare(sql).run(...a) }), env = { DB: { prepare: (q: string) => stmt(q) } } as any;
  for (const q of [...REPORT_DDL, "CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)", "INSERT INTO jobs_settings VALUES ('game_story','on')", "CREATE TABLE pregame_estimates (event_id TEXT, margin REAL, facts TEXT)", "CREATE TABLE game_taps (event_id TEXT, who TEXT, tap INTEGER, at TEXT)"]) db.exec(q);
  ([[30, { daston: 1 }], [-30, { daston: -1, deanna: 1 }], [30, {}], [-14, { daston: 1 }], [-14, { daston: -1 }], [-14, { daston: 1, deanna: 1 }], [-14, { deanna: 1, daston: -1 }], [-14, {}]] as const).forEach(([margin, taps], i) => { const id = `40190020${i}`, k = (2 * i) % (T.length - 1), g = { ...done, id, period: i === 4 ? 5 : done.period, home: { ...done.home, ...T[k], score: done.home.score }, away: { ...done.away, ...T[k + 1], score: done.away.score } };
    db.prepare("INSERT INTO game_reports(event_id,v,status,night,home,away,saved_at,facts) VALUES (?,2,'ok','2026-12-26','A','B',0,?)").run(id, JSON.stringify({ ...g, night: "2026-12-26" })); db.prepare("INSERT INTO pregame_estimates VALUES (?,?,?)").run(id, margin, JSON.stringify({ rating: { home: 5, away: -2 }, lost: { home: 0, away: 0 } })); for (const [who, t] of Object.entries(taps)) db.prepare("INSERT INTO game_taps VALUES (?,?,?,'')").run(id, who, t); });
  db.exec("CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT)"); db.prepare("INSERT INTO kb_report VALUES ('stars:night:20261226', ?)").run(JSON.stringify({ at: "", report: null, teams: { ...today.stars, "5": [star("Mitchell"), star("Harden"), star("Jarrett Allen"), star("Mobley")] } }));
  const last = await lastNight(env, "2026-12-27", false, "daston"); if (!last.includes(">Last night<")) throw new Error("no last night drawn");
  db.exec("INSERT INTO jobs_settings VALUES ('alerts','on')");
  fs.mkdirSync(`${process.argv[2]}/f`, { recursive: true }); fs.writeFileSync(`${process.argv[2]}${iconPath(180)}`, Buffer.from(await appFile(iconPath(180))!.arrayBuffer())); // the logo on the sign-in page
  // the night in three stories, once its last game is over and the morning after: a man drawn dark, one drawn light, and one not drawn yet, with the longest headline of the three
  const tale = (id: string, away: string, home: string, h: number, d: string, name: string, pts: number, big = 4): any => ({ ...done, id, period: 4, state: "post", away: { ...T.find((t) => t.short === away)!, score: 100 }, home: { ...T.find((t) => t.short === home)!, score: h }, why: { ...done.why!, line: [], diff: d.split(" ").map((x) => ({ x: +x.split(":")[0], y: +x.split(":")[1] })) }, players: [{ ...done.players[0], id: name, name, full: name, side: "home", pts, reb: big, ast: big }] });
  const names = T.map((t) => t.short), tales = [tale("401900100", names[0], names[1], 102, "0:0 1500:-23 2850:-1 2873:2 2880:2", "a", 28), tale("401900101", names[2], names[3], 143, "0:0 2880:43", "b", 20), tale("401900102", names[4], names[5], 116, "0:0 100:4 2880:16", "Gilgeous-Alexander", 39, 11)], drawnMen = { a: 206, b: 401 }, tonightIs = storiesTonight(tales, 3, new Map([["401900101", 7]]), drawnMen); if ((tonightIs.match(/class="s3"/g) ?? []).length !== 3) throw new Error("not three stories");
  tales.forEach((g) => { db.prepare("INSERT INTO game_reports(event_id,v,status,night,season,home,away,saved_at,facts) VALUES (?,2,'ok','2026-12-25','2026-27','A','B',0,?)").run(g.id, JSON.stringify({ ...g, night: "2026-12-25" })); db.prepare("INSERT INTO pregame_estimates VALUES (?,7,?)").run(g.id, JSON.stringify({ rating: { home: 5, away: -2 }, lost: { home: 0, away: 0 } })); });
  const espn = { prepare: () => ({ all: async () => ({ results: Object.entries(drawnMen).map(([id, pid]) => ({ id, pid })) }) }) }; await nightStoriesTick({ ...env, STATS_DB: espn } as any, new Date("2026-12-26T14:04:00Z")); const morning = await storiesMorning(env, new Date("2026-12-26T14:05:00Z")); if (!morning.includes('class="t3"')) throw new Error("no tiles drawn"); db.exec("DELETE FROM game_reports WHERE night = '2026-12-25'");
  const news = { ...today, news: new Map([[games[0].id, "Warriors are trading for AD"], [games[1].id, "Celtics have won 13 straight"], [games[2].id, "Two of the top 5 teams"]]) } as Today;
  const pages: Record<string, Response> = {
    ...(await accountPages(async () => homeHtml(renderBoard(games, "20261227", Date.now(), today, new Map(), null, "", days(NIGHTS[0]), cal), last, "2026-12-27"), () => askPage({ id: "v:new", name: "You", team: "" }, { ...budget, deeper_ok: false }, true, startFrom(askFixture())), await alertPanel(env))),
    lastnight: await nightPage(env, "2026-12-26", false, "daston"),
    homelive: await homeHtml(renderBoard(board, "20261227", Date.now(), night, new Map(on.map((g) => [g.row.id, g.full])), "daston", best, days(NIGHTS[0]), cal), last, "2026-12-27"),
    // 1:30 AM, the last game is over: still tonight
    homelate: await homeHtml(renderBoard(over.map((g) => g.row), "20261227", Date.now(), night, new Map(over.map((g) => [g.row.id, g.full])), "daston", final, days(NIGHTS[0]), cal, tonightIs), last, "2026-12-27"),
    // 9 AM: last night as three tiles, and news on tonight's games
    homemorning: await homeHtml(renderBoard(games, "20261227", Date.now(), news, new Map(), "daston", "", days(NIGHTS[0]), cal, morning), last, "2026-12-27"),
    homeoff: await homeHtml(renderBoard([], "20261224", Date.now()), last, "2026-12-24"),
    home: await homeHtml(renderBoard(games, "20261227", Date.now(), today, new Map(), "daston", "", days(NIGHTS[0]), cal), last, "2026-12-27"), homevisitor: await homeHtml(renderBoard(games, "20261227", Date.now(), today, new Map(), null, "", days(NIGHTS[0]), cal), last, "2026-12-27"), homeday: await homeHtml(aheadDay(2), last, "2026-12-27"), homequiet: await homeHtml(aheadDay(4), last, "2026-12-27"), homepast: await homeHtml((await pastBoard(env, week, "20261226", NIGHTS[0], "daston"))!, last, "2026-12-27", "Sam wants to join"), homeolder: await homeHtml((await pastBoard(env, week, "20261121", NIGHTS[0], "daston"))!, last, "2026-12-27"),
    pre: before(["GS", "Warriors", "#c48a10"], ["PHX", "Suns", "#29127a"]), predoubt: before(["MEM", "Grizzlies", "#5d76a9"], ["SA", "Spurs", "#0c1220"]), prenone: before(["BOS", "Celtics", "#008348"], ["MIN", "Wolves", "#266092"]), prewait: before(["BOS", "Celtics", "#008348"], ["MIN", "Wolves", "#266092"], "wait"), preunread: before(["BOS", "Celtics", "#008348"], ["MIN", "Wolves", "#266092"], "none"),
    finished: game(done, renderRead(read, done), "", planHtml(PLAN.jazz, done)), live: game(live, renderRead(read, done), askBox(factsOf(inputs.espn, live, new Map())), planHtml(PLAN.jazz, live)), christmas: game(xmas, "", "", planHtml(PLAN.spurs, xmas)),
    gone: emptyPage("Not found", `${nav("none")}<h1>There’s no page here</h1>${goRows(["/", "Tonight’s games"], ["/ask", "Ask a question"])}`),
    ask: askPage({ id: "daston", name: "Daston", team: "" }, budget, true, startFrom(askFixture()), [{ qid: 3, question: "Why did the rockets lose today" }, { qid: 2, question: "why did the rockets lose today?" }, { qid: 1, question: "how have the rockets changed this season?" }]), answer: questionPage([run], budget, "Daston"), history: historyPage([{ qid: 1, user_id: "daston", question: "Who are the best three-point shooters off the dribble this season, and who is open the most?", at: 1798300000, model: "terra", status: "ok", snip: "**Curry, by a distance.** Shows agree on him first.\n\n1. **Stephen Curry** makes more of them than anyone\n2. The next name is much closer to the pack, and Coope" }, { qid: 2, user_id: "deanna", question: "Why did the Rockets lose?", at: 1798290000, model: "terra", status: "ok", snip: "They missed open threes." }, { qid: 3, user_id: "daston", question: "Is Flagg an All-Star?", at: 1798280000, model: "terra", status: "running", snip: null }], "", null),
    brief: page("Brief", `${nav("news")}${renderBrief({ cover: { pid: 183, team: "10" }, headline: "One idea", call: words, rows: [line("Why")], graph: { title: "Bane on threes", sub: shotSub("2026-12-26"), shots: JSON.parse(fs.readFileSync("scripts/fixtures/shot-maps-dec26.json", "utf8"))[0].map }, also: [line("Also")], trade: null, quietFrom: null, sources: [{ show: "A Show", date: "2026-12-20" }] as any, asOf: "2026-12-22" }, "2026-12-23")}`, { css: BRIEF_CSS + lionCss({ pid: 183, team: "10" }) + STRIP_CSS + SHOT_CSS }),
  };
  { const x = JSON.parse(fs.readFileSync("scripts/fixtures/stories-dec28.json", "utf8")), all = { ...duos, pairs: [...duos.pairs, ...x.pairs], help: [...duos.help, ...x.help] }; pages.with = withHtml({ v: 3, sig: "", season: duos.season, through: duos.through, ...storiesOf(all, x.rates, x.cuts) }); }
  // a friend's first time on home, as it stood on Dec 29 2026
  { const f = { ...welcomeFixture(), ask: askPoster(doneFixture()) }; pages.askfriend = askPage({ id: "v:x", name: "You", team: "" }, { ...budget, deeper_ok: false }, true, startFrom(askFixture()), [], doneFixture()); const guest = () => homeHtml(renderBoard(f.games, "20261229", +f.now, f.today!), "", "2026-12-29"); pages.welcomeinvited = await invited(await withWelcome(await withSignIn(await guest(), false), postersOf(f), true), "invited"); pages.welcome = await withWelcome(await withSignIn(await guest(), false), postersOf(f), false, true); }
  // the page a texted answer opens: with experts, with a chart instead, and one that has no short version yet
  { const x = JSON.parse(fs.readFileSync("scripts/fixtures/shared-dec29.json", "utf8")); Object.assign(pages, { shared: sharedPage(x.davis.run, true, x.davis.card), sharedchart: sharedPage(x.rockets.run, true, x.rockets.card), sharedplain: sharedPage({ ...x.davis.run, question: "who won the trade and what should the warriors do next with their bench, because i keep hearing different things about it" }) }); }
  // a night in March, opened from the calendar
  { const gs = games.map((g) => ({ ...g, id: idOf(g.id, 9) })); pages.homefar = await homeHtml(aheadBoard({ at: new Date().toISOString(), report: today.report, stars: starsFar(today.stars), nights: [{ night: "20270310", games: gs, picks: [...today.picks].map(([id, p]) => [idOf(id, 9), p]) }] }, week, "20270310", NIGHTS[0], "daston", false, tapHurt)!, last, "2026-12-27"); }
  fs.writeFileSync(`${dir}/week.json`, JSON.stringify(Object.fromEntries(NIGHTS.slice(1).map((n, i) => [n, linkNames(aheadDay(i + 1))]))));
  // a link inside a link breaks a page apart: the browser ends the first one early
  const inside = (h: string) => { let deep = 0; for (const m of h.replace(/<script.*?<\/script>/gs, "").matchAll(/<(\/?)(?:a|button)\b[^>]*>/g)) { if (m[1]) deep--; else if (deep++) return m[0]; } return ""; };
  for (const [k, r] of Object.entries(pages)) { const h = await (NO_NAMES.test(k) ? r : await withNames(r, "/")).text(), bad = inside(h); if (bad) throw new Error(`${k}: ${bad} is inside another link or button`); fs.writeFileSync(`${dir}/${k}.html`, h.replaceAll(FONT_PATH, font)); }
})();
