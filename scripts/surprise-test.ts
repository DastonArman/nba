/** Last night by surprise: the verdicts, the order, and the list as drawn from saved margins. Margins are Dec 23 and 26 2026, worked out from earlier games. Run: npm run test:surprise */
import * as fs from "fs";
import { gunzipSync } from "node:zlib";
import { DatabaseSync } from "node:sqlite";
import { buildReport, REPORT_DDL } from "../src/gamereport";
import { lastNight, nightResults } from "../src/gamestoryview";
import { starsThen } from "../src/stars";
import { lion } from "../src/lion";
import { bySurprise, firstSentence, surpriseOf, surpriseWords } from "../src/surprise";
let bad = 0; const ok = (c: unknown, m: string) => { if (!c) { bad++; console.error("FAIL", m); } };

const side = (short: string, score: number) => ({ id: short, abbr: short, name: short, short, score, record: "", color: "#123456" }), game = (id: string, away: string, as: number, home: string, hs: number, start = "2026-12-27T00:00Z") => ({ id, start, home: side(home, hs), away: side(away, as) }) as any;
const say = (margin: number, g: any) => { const s = surpriseOf(margin, g); return `${s.big ? s.tag : "quiet"} | ${surpriseWords(s, g)}`; };
ok(say(-7.5, game("1", "Trail Blazers", 113, "Wizards", 123)) === "Upset | Wizards 18 points better than expected", "a home underdog that won, with a half rounded the same way for both sides");
ok(say(7.5, game("1", "Wizards", 123, "Trail Blazers", 113)) === "Upset | Wizards 18 points better than expected", "the same game with home and away swapped");
ok(say(8.4, game("2", "Bulls", 143, "Heat", 110)) === "Big upset | Bulls 41 points better than expected", "a big upset");
ok(say(9.3, game("3", "Raptors", 104, "Grizzlies", 141)) === "Blowout | Grizzlies 28 points better than expected", "the favorite by far more is a blowout, never an upset");
ok(say(10.3, game("3", "Raptors", 104, "Grizzlies", 141)).startsWith("quiet") && say(-10, game("3", "Grizzlies", 141, "Raptors", 104)).startsWith("quiet"), "a team favored by about 10 is supposed to win big (his rule)");
ok(say(4.47, game("3", "Bucks", 92, "Magic", 113)).startsWith("quiet") && say(-4.47, game("3", "Magic", 113, "Bucks", 92)).startsWith("quiet"), "real: a favorite winning big isn't a surprise, even favored by only 4 (his word on Magic and Bucks, Dec 27)");
ok(say(4, game("3", "Raptors", 100, "Grizzlies", 129)).startsWith("Blowout") && say(4, game("3", "Raptors", 100, "Grizzlies", 128)).startsWith("quiet"), "unless it is 25 past what we expected");
ok(say(2, game("3", "Raptors", 100, "Grizzlies", 120)).startsWith("Blowout") && say(2, game("3", "Raptors", 100, "Grizzlies", 119)).startsWith("quiet"), "an even game won by 20 is one");
ok(say(0.1, game("4", "Pistons", 102, "Hawks", 129)) === "Blowout | Hawks 27 points better than expected", "no favorite, so no upset");
ok(say(-20, game("5", "Thunder", 100, "Nets", 97)) === "Closer than expected | Nets 17 points better than expected", "a loser can be the surprise");
ok(say(4, game("6", "Kings", 100, "Bulls", 97)).startsWith("quiet"), "a small favorite losing by a basket is not news");
ok(say(-10, game("7", "Grizzlies", 122, "Clippers", 100)).startsWith("quiet"), "12 points off with the right winner is a normal night");
{ const l = [game("a", "A", 100, "B", 101), game("b", "C", 100, "D", 130), game("c", "E", 100, "F", 118), game("d", "G", 1, "H", 2)], r = bySurprise(l, new Map([["a", 2], ["b", 1], ["c", -5]]));
  ok(r.big.map((x) => x.g.id).join() === "b,c" && r.quiet.map((x) => x.g.id).join() === "a" && r.rest.map((x) => x.id).join() === "d", "biggest first, then as expected, and a game without a margin is never called expected"); }
ok(firstSentence("Trey Murphy III and Mikel Brown Jr. Won it. The rest was even.") === "Trey Murphy III and Mikel Brown Jr. Won it." && firstSentence("P.J. Washington made 2.5 threes a game. Then more.") === "P.J. Washington made 2.5 threes a game.", "the first sentence, whole");

(async () => {
  const r = buildReport(JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/game-401910178.json.gz")).toString()), 0); // Utah 127, New York 114
  const db = new DatabaseSync(":memory:"), stmt = (sql: string, a: any[] = []): any => ({ bind: (...b: any[]) => stmt(sql, b), first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }) }), env = { DB: { prepare: (s: string) => stmt(s) } } as any;
  for (const q of [...REPORT_DDL, "CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)"]) db.exec(q);
  db.prepare("INSERT INTO game_reports(event_id,v,status,night,home,away,saved_at,facts) VALUES (?,2,'ok',?,'NY','UTAH',0,?)").run(r.id, r.night, JSON.stringify(r));
  const before = await nightResults(env, r.night, false, "<h1>X</h1>"); ok(before.includes("<h1>X</h1>") && /class="nr1 hasgo"/.test(before) && !/expected/i.test(before), "a night from before margins were saved is the plain list");
  db.exec("CREATE TABLE pregame_estimates (event_id TEXT, margin REAL, facts TEXT)"); const save = (m: number) => { db.exec("DELETE FROM pregame_estimates"); db.prepare("INSERT INTO pregame_estimates VALUES (?,?,?)").run(r.id, m, JSON.stringify({ rating: { home: 5, away: -2 }, lost: { home: 0, away: 0 } })); };
  save(7.4); const up = await nightResults(env, r.night); ok(/<b>Upset<\/b><span>Jazz 20 points better than expected</.test(up) && /<h2 class="gh">Unexpected</.test(up) && up.includes(lion("sniff", 48)) && /class="gl"/.test(up) && !/Other games|Close games/.test(up), "a surprise says so, with its line");
  save(-10); const calm = await nightResults(env, r.night); ok(!/Unexpected/.test(calm) && /<h2 class="gh">All games</.test(calm) && calm.includes(lion("nap", 48)) && /class="nr1 hasgo qr"><a class="rowgo" href="\/game\/401910178"/.test(calm) && /<b>Jazz<\/b><strong>127</.test(calm) && !/class="gl"/.test(calm), "a normal game is a quiet score that still opens the game");
  { // under tonight's games: its own title, and no second Lion on the page
    db.exec("CREATE TABLE IF NOT EXISTS jobs_settings (key TEXT PRIMARY KEY, value TEXT); INSERT OR REPLACE INTO jobs_settings VALUES ('game_story','on')"); const h = await lastNight(env, "2026-12-24"), later = await lastNight(env, "2026-12-26");
    ok(/<h2 class="lnh">Last night<\/h2>/.test(h) && /<div class="mgs"><h2/.test(h) && /<a href="\/game\/401910178"><span class="w1">/.test(h) && !h.includes('class="lh"') && !h.includes(lion("nap", 48)) && !h.includes('class="nr1'), "on home it is titled Last night, with the scores and no second Lion"); ok(/<h2 class="lnh">Wed, Dec 23<\/h2>/.test(later) && !/Last night/.test(later), "a night further back says which one"); }
  // what they marked stays on the game the next day; someone who isn't signed in never sees it
  db.exec("CREATE TABLE game_taps (event_id TEXT, who TEXT, tap INTEGER, at TEXT)"); let nth = 0; const tap = (who: string, t: number) => db.prepare("INSERT INTO game_taps VALUES (?,?,?,?)").run(r.id, who, t, `2026-12-24T00:00:0${nth++}Z`); tap("daston", 1);
  for (const m of [7.4, -10]) { save(m); const h = await nightResults(env, r.night, false, "", "deanna"); ok(/aria-label="Wanted to watch"[^]*<em>Daston<\/em>/.test(h) && !/<button/.test(h), `a mark on ${m > 0 ? "a surprise" : "a quiet game"}`); ok(!/Daston|class="tap|Orange ball/.test(await nightResults(env, r.night)), "none for a visitor"); }
  { // every row says who each team's stars are and who sat (Daston, Dec 29 2026)
    db.exec("CREATE TABLE IF NOT EXISTS kb_report (key TEXT PRIMARY KEY, value TEXT)"); const st = new DatabaseSync(":memory:"); st.exec("CREATE TABLE teams (team_id INTEGER, espn_id TEXT); CREATE TABLE player_teams (player_id INTEGER, season TEXT, team_id INTEGER); INSERT INTO teams VALUES (1,'99'); INSERT INTO player_teams VALUES (4,'2026-27',1)");
    const q = (sql: string, a: any[] = []): any => ({ bind: (...b: any[]) => q(sql, b), all: async () => ({ results: st.prepare(sql).all(...a) }) }), both = { ...env, STATS_DB: { prepare: (x: string) => q(x) } } as any, top = (side: string) => r.players.filter((p) => p.side === side).sort((a, b) => b.min - a.min).map((p) => p.full), [h1, h2] = top("home"), [a1] = top("away");
    const m = (pid: number, name: string, playing = "playing") => ({ pid, name, short: name, power: 5, followed: false, playing }), put = (k: string, teams: any) => db.prepare("INSERT OR REPLACE INTO kb_report VALUES (?,?)").run(k, JSON.stringify({ at: "", report: null, teams }));
    put("stars:now", { [r.home.id]: [m(1, h1, "out"), m(2, "Hurt Man"), m(4, "Came Later")], "99": [m(3, a1)] }); const f = await starsThen(both, r.night), show = (l: any[]) => l.map((x) => `${x.name} ${x.playing}`).join(", ");
    ok(show(f(r, "home")) === `${h1} playing, Hurt Man out` && show(f(r, "away")) === `${a1} playing`, "the box score says who played and for whom, and a man traded in since isn't called out");
    for (const x of [7.4, -10]) { save(x); const h = (await nightResults(both, r.night)).replace(/<svg class="pl"[^]*?<\/svg>/g, ""); ok(h.includes(`<span class="fc"><u>${h1}</u></span> <s class="fc"><u>Hurt Man out</u></s>`) && h.includes(`<span class="fc"><u>${a1}</u></span>`), `stars on ${x > 0 ? "a surprise" : "a quiet game"}`); }
    put("stars:night:" + r.night.replace(/-/g, ""), { [r.home.id]: [m(2, h2)] }); ok(show((await starsThen(both, r.night))(r, "home")) === `${h2} playing`, "that night's own list wins over today's"); db.exec("DELETE FROM kb_report"); }
  tap("deanna", 1); ok(/<em>Deanna<\/em>/.test(await nightResults(env, r.night, false, "", "daston")), "the last one to tap is named"); tap("daston", -1); db.exec("DELETE FROM game_taps WHERE who = 'daston' AND tap = 1"); ok(!/class="tap/.test(await nightResults(env, r.night, false, "", "deanna")), "turned off last, so no mark for either"); db.exec("UPDATE game_taps SET tap = -1"); ok(!/class="tap|Orange ball/.test(await nightResults(env, r.night, false, "", "daston")), "a game turned down has no mark");
  { // ESPN sends no period once a game is final, so 18 overtime games in a row were never marked as overtime
    const x = JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/game-401910178.json.gz")).toString()), c = x.espn.header.competitions[0]; delete c.status.period; ok(buildReport(x, 0).period === 4, "a finished game without a period went four quarters");
    for (const t of c.competitors) t.linescores.push({ displayValue: "0" }); const o = buildReport(x, 0); ok(o.period === 5, "five scores by quarter is one overtime");
    db.prepare("UPDATE game_reports SET facts = ?").run(JSON.stringify(o)); save(7.4); ok((await nightResults(env, r.night)).includes("<b>Overtime.</b> "), "a surprise says it went to overtime"); save(-10); ok((await nightResults(env, r.night)).includes(">Overtime</span>"), "so does a quiet game");
  }
  console.log(bad ? `${bad} failed` : "surprise ok"); process.exit(bad ? 1 : 0);
})();
