/** The full injury list (src/hurtlist.ts), on the real report of Dec 29 2026. Run: npm run test:hurtlist. --html <file> draws the page. */
import { hurtIs, onlyTraded } from "../src/hurt";
import * as fs from "fs";
import { DatabaseSync } from "node:sqlite";
import { manyNights, recordOf, teamNights } from "../src/gamelog";
import { FONT_PATH, fontFile } from "../src/font";
import { buildHurt, groupOf, hurtHtml, isHurt, renderHurt, spells, type HurtList } from "../src/hurtlist";
import { backOn } from "../src/newshurt";
import { hurtCard, hurtTap } from "../src/hurtcard";
import { hurtOn } from "../src/hurtlist";
import { renderBoard } from "../src/live";
import { renderPart } from "../src/news";
import { renderRead } from "../src/livepre";

let n = 0, fails = 0; const ok = (c: boolean, name: string, got?: unknown) => { n++; if (!c) { fails++; console.log("FAIL", name, got === undefined ? "" : JSON.stringify(got)); } };
const d: HurtList = JSON.parse(fs.readFileSync("scripts/fixtures/hurt-dec29.json", "utf8")), now = new Date("2026-12-29T07:40:00Z"), h = renderHurt(d, now, false), v = renderHurt(d, now, true);
const row = (name: string, page = h) => { const at = page.indexOf(`<b>${name}</b>`); return page.slice(page.lastIndexOf("<li", at), page.indexOf("</li>", at)); };

ok(d.men.every((m) => h.split(`<b>${m.name.replace(/'/g, "’")}</b><small>`).length === 2), "everyone is on it exactly once");
const names = JSON.parse(/data-names="([^"]*)"/.exec(h)![1].replace(/&quot;/g, '"')) as string[], G = names.map((_, g) => [...h.matchAll(/data-g="(\d)" data-o="(\d+)"/g)].filter((x) => +x[1] === g).length);
ok(names[0] === "May play Tuesday" && names[2] === "Out Tuesday, no return date yet" && G.join() === "19,8,12,22,8,35,4", "the groups and how many", [names, G]);
ok(["Wembanyama", "Dončić|Doncic", "Leonard", "Curry", "Edwards"].every((x, i) => new RegExp(x).test([...h.replace(/<template.*?<\/template>/gs, "").matchAll(/<\/svg><span><b>([^<]*)/g)][i][1])), "it opens with the best players first", [...h.replace(/<template.*?<\/template>/gs, "").matchAll(/<\/svg><span><b>([^<]*)/g)].slice(0, 5).map((x) => x[1]));
ok(/4-10<i>12-7 with him<\/i>/.test(row("Stephen Curry")) && row("Stephen Curry").includes("Right elbow soreness, Dec 16 to 26") && row("Stephen Curry").includes("bone bruise and is considered day-to-day"), "his card: the record, his other injury, the report's words");
ok(!v.includes("is considered day-to-day") && row("Stephen Curry", v).includes("Latest report"), "a visitor gets when the report was, never ESPN's sentence");
ok(row("Jimmy Butler III").includes("Not yet this season") && !row("Jimmy Butler III").includes("with him<"), "a man who hasn't played has no record with him");
{ const shown = h.replace(/<template[\s\S]*?<\/template>/g, ""), n = (re: RegExp) => (shown.match(re) ?? []).length; ok(n(/<image href="\/f\//g) <= 20 && n(/<image data-f="\/f\//g) > 60, "only the first faces load with the page: the site stops an address asking for 100 things in 10 seconds", [n(/<image href="\/f\//g), n(/<image data-f="\/f\//g)]); }
ok(!/undefined|NaN|null/.test(h + v) && renderHurt(null, now, true).includes("hasn’t loaded yet"), "nothing missing on the page, and one before the first save");
ok(renderHurt({ ...d, seen: "2026-12-28T20:00:00Z" }, now, true).includes("as of Monday, 3:00 PM"), "an old report says its day");
const wed = d.men.map((m, i) => (i ? m : { ...m, c: "X (knee) is questionable for Wednesday's game." })); ok(renderHurt({ ...d, men: wed }, now, true).includes("May play the next game"), "two different days: the group names neither");
for (const [b, g] of [["Likely tonight", 0], ["Doubtful Friday", 0], ["Out tonight", 2], ["Week to week", 3], ["Jan 18 to 25", 3], ["Weeks from Dec 14", 3], ["Feb 12 to 26", 4], ["Months from Oct 28", 4], ["All-Star or later", 4], ["Next season", 6]] as const) ok(groupOf(b, now) === g, `group of ${b}`, groupOf(b, now));
for (const m of d.men) { const b = backOn(m, now); if (groupOf(b, now) === 4 && /^Jan/.test(b)) ok(false, "January is within a month", b); }

for (const [c, want] of [["Porzingis announced on his social media that he's stepping away from basketball.", false], ["Nickel recorded 11 points (3-11 FG, 1-9 3Pt, 4-5 FT), two rebounds and two steals in 21 minutes during Tuesday's 148-98 preseason loss to the Raptors.", false], ["Lovering will come off the bench in Tuesday's tilt with the 76ers.", false], ["Saunders signed a two-way contract with the Grizzlies on Saturday, Shams Charania of ESPN reports.", false],
  ["Brown (back) scored eight points (3-3 FG, 2-2 3Pt) and added a rebound across 10 minutes off the bench in Saturday's 102-98 preseason loss to the Suns.", false], ["Green (ankle) was cleared to return to practice Saturday.", true], ["Dallas recalled Lively (foot) from the G League's Texas Legends on Sunday.", true]] as const) ok(isHurt(c) === want, `hurt or not: ${c.slice(0, 50)}`);
ok(d.men.every((m) => isHurt(m.c!)), "nobody real is dropped", d.men.filter((m) => !isHurt(m.c!)).map((m) => m.name));

{ // Wembanyama's and Curry's real lines
  const at = (x: string) => `2026-12-${x}T18:00Z`, w = spells([{ c: "Wembanyama is questionable for Friday's NBA Cup championship game against Boston due to a left knee contusion.", at: at("10") }, { c: "ESPN's Shams Charania reports Friday that Wembanyama (knee) is expected to play in the NBA Cup Final versus Boston.", at: at("11") }, { c: "Wembanyama is questionable to play Sunday against the Clippers due to a left hip contusion, Paul Garcia of ProjectSpurs.com reports.", at: at("12") }, { c: "Wembanyama (right glute contusion) is questionable for Wednesday's game in Toronto, per Jared Weiss of The Athletic.", at: at("16") }, { c: "Wembanyama (rest) has been ruled out for Monday's game against the Bucks.", at: at("21") }, { c: "Wembanyama (ankle) is listed as doubtful for Sunday's game against the Hawks.", at: at("26") }], "left ankle sprain");
  ok(w.map((s) => `${s.what} ${s.from.slice(8)}-${s.to.slice(8)}`).join() === "left knee bruise 10-11,left hip bruise 12-12,right glute bruise 16-16", "his other injuries, each once; not rest, and not the one he has now", w);
  const c = spells([{ c: "Curry (elbow) won't play in Wednesday's game against the Pacers.", at: at("16") }, { c: "Curry (right elbow soreness) is questionable for Friday's game against the Raptors.", at: at("17") }, { c: "Curry (elbow) is questionable for Friday's game against Denver.", at: at("24") }], "right knee bone bruise"); ok(c.length === 1 && c[0].what === "right elbow soreness" && c[0].to === "2026-12-24", "listed, cleared and listed again is one injury", c);
  const n = (now: string, ...c: string[]) => spells(c.map((x, k) => ({ c: x, at: at(String(10 + k)) })), now).map((x) => x.what); // all four were on the live page the first night
  ok(!n("quadriceps", "Doncic (right quad contusion) is out for Thursday's game.").length, "a quad and a quadriceps are the same muscle"); ok(!n("torn ACL", "Mitchell (left knee) is out for Friday's game.").length, "a torn ACL is the knee"); ok(!n("adductor", "Peterson is out Tuesday with a strained groin.").length, "an adductor is the groin");
  const k = n("right external oblique muscle strain", "Kuzma (right adductor injury management) is out.", "Kuzma (groin) is out for Monday's game.", "Kuzma (abdomen) is out for Saturday's game."); ok(k.length === 1 && /adductor/.test(k[0]), "one injury under three names", k);
}
{ // a tap on an injured player opens his injury (his pick "That player", Dec 29 2026)
  const tap = hurtTap(d.men, now, false), s = (pid: number, short: string, playing: string) => ({ pid, name: short, short, power: 5, followed: false, playing }), stars = { "24": [s(476, "Wemby", "maybe"), s(465, "Fox", "out"), s(463, "Castle", "playing")], "29": [s(1, "Resting", "out")] }, team = (id: string, short: string) => ({ id, abbr: short, name: short, short, record: "", color: "#111111", score: 90 });
  const today = (hurt?: typeof tap) => ({ picks: new Map(), stars, report: now.toISOString(), taps: new Map(), margins: new Map(), hurt }) as any, g = (state: string) => ({ id: "401", state, detail: "2:10 - 4th", start: "2026-12-30T01:00Z", away: team("24", "Spurs"), home: { ...team("29", "Grizzlies"), score: 80 }, tv: [] }) as any;
  for (const state of ["pre", "in", "post"]) {
    const b = renderBoard([g(state)], "20261229", +now, today(tap), new Map(), "daston").replace(/<svg class="pl"[^]*?<\/svg>/g, "");
    ok((b.match(/data-sheet[^>]*>(<s class="fc"><u>Fox|<i class="fc"><u>Wemby)/g) ?? []).length === 2 && /<h3>Victor Wembanyama<\/h3>/.test(b) && !/data-sheet[^>]*><span class="fc"><u>Castle|data-sheet[^>]*><s class="fc"><u>Resting/.test(b), `${state}: only the injured are buttons, and only when we know the injury`);
    ok(!/<a [^>]*href="\/game[^>]*>(?!<\/a>)/.test(b) && b.includes('href="/game/401"'), `${state}: the row still opens the game, and no button sits inside its link`);
    ok(!renderBoard([g(state)], "20261229", +now, today(), new Map(), "daston").includes("<h3>Victor"), `${state}: without the list the names are only text`);
  }
  const mine = tap(163, "x"), theirs = hurtTap(d.men, now, true)(163, "x"), row = tap(163, "x", "hr"), open = hurtTap(d.men, now, true)(163, "x", "hr"), own = hurtCard(d.men.find((m) => m.name === "Stephen Curry")!, now, false, { here: true });
  ok(/class="hch" href="\/player\//.test(mine) && !/His page|Ask about it|Last played/.test(mine) && /data-sheet="b"/.test(mine) && /Last played/.test(row) && /data-sheet="f"/.test(row) && /Last played/.test(own) && !own.includes("href=\"/player") && own.includes("bone bruise"), "beside his name only what is wrong and until when, with his face and name leading to his page; a row and his own page tell the rest; a name finds him too"); ok(row.includes("is considered day-to-day") && !open.includes("is considered day-to-day") && !theirs.includes("is considered day-to-day"), "a visitor never gets ESPN's sentence"); ok(tap(999999, "x") === "x" && tap(undefined, "x") === "x", "somebody not on the list stays text");
  const read = { v: 3, verdict: "", season: [], watch: [], players: [], takes: [], regulars: [], at: now.toISOString(), out: [{ side: "home", name: "Stephen Curry", avail: "out", what: "knee", regular: true, reported: null, since: "new" }] } as any; ok(renderRead(read, { home: team("9", "GS"), away: team("24", "SA") } as any, false, undefined, false, tap).includes("<h3>Stephen Curry</h3>"), "during a game his name in the list opens it");
  const story = { id: 5, title: "Curry has a bone bruise", what: "", court: "on", rumor: false, size: 40, rank: 0, team: "Warriors", kind: "injury", game: null, link: "https://x.test/a", source: "Hoops Rumors", experts: [], at: now.toISOString(), head: "Curry has only a bone bruise", why: "He is day to day." }, man = d.men.find((m) => m.pid === 163)!;
  const n = renderPart("hurt", { rows: [{ ...story, id: 4, title: "Another" }, story], checked: +now / 1000, hurt: [{ pid: 163, espn: "3975", name: "Stephen Curry", team: "9", back: "Day to day", rec: "4-10", story: 5, man }] } as any, now, true); ok(/<h3>Stephen Curry<\/h3>[\s\S]*only a bone bruise[\s\S]*Last played[\s\S]*Read the article/.test(n), "on News his card has the injury and the story about him");
}
{ // the Davis trade, Dec 29 2026: ESPN's real notes
  const T: [string, string, string, boolean][] = [
    ["The Wizards are trading Davis to the Warriors in exchange for Draymond Green, Kristaps Porzingis, Moses Moody and an unprotected 2032 first-round pick, Shams Charania of ESPN reports.", "Davis immediately gives Golden State an elite interior scoring threat and defensive anchor alongside Stephen Curry.", "", true],
    ["Green was traded to the Wizards on Tuesday as part of a deal that sends Anthony Davis to the Warriors, per Shams Charania of ESPN.", "The move seemingly ends Green's 15-year career with Golden State, but the veteran forward could end up back with the Warriors perhaps via buyout.", "", true],
    ["Moody was traded by the Warriors to Washington as part of the deal for Anthony Davis, per Brett Siegel of ClutchPoints.com.", "With Moody still working back from a torn left patellar tendon, his timeline for his season debut still remains uncertain.", "torn left patellar tendon", false],
    ["Porzingis (illness) was traded to the Wizards as part of Washington's deal with the Warriors centered around Anthony Davis, per Josh Robbins of The Athletic.", "", "illness", false],
    ["Dunn (trade pending) won't play Thursday against the Hawks, per Bennett Durando of The Denver Post.", "", "trade pending", true],
    ["Curry (knee) is out for Friday's game.", "He was traded for once.", "knee", false]];
  for (const [c, lc, what, only] of T) ok(hurtIs(c, lc) === what && onlyTraded(c, lc) === only, `traded, not hurt: ${c.slice(0, 40)}`, [hurtIs(c, lc), onlyTraded(c, lc)]);
}
(async () => {
  { const db = new DatabaseSync(":memory:"); db.exec("CREATE TABLE kb_report (key TEXT, value TEXT)"); db.prepare("INSERT INTO kb_report VALUES ('hurt:all', ?)").run(JSON.stringify(d)); const env = { DB: { prepare: (q: string) => ({ bind: (...b: any[]) => ({ all: async () => ({ results: db.prepare(q).all(...b) }) }) }) } } as any, l = await hurtOn(env, ["24", "9"]); ok(l.length === d.men.filter((m) => m.team === "24" || m.team === "9").length && l.some((m) => m.pid === 476) && JSON.stringify(l[0]) === JSON.stringify(d.men.find((m) => m.pid === l[0].pid)), "home reads only the men on tonight's teams", l.length); }
  { // the same games as teamNights, for a trade, a game against the old team and a man who never played
    const db = new DatabaseSync(":memory:"), put = (night: string, home: string, away: string, hs: number, as: number, men: [string, string, number][] = []) => db.prepare("INSERT INTO game_reports VALUES ('ok','regular','2026-27',?,?,?,?,?,?)").run(night, home, away, hs, as, JSON.stringify({ players: men.map(([side, id, min]) => ({ side, id, min })) }));
    db.exec("CREATE TABLE game_reports (status TEXT, phase TEXT, season TEXT, night TEXT, home TEXT, away TEXT, home_score INT, away_score INT, facts TEXT)");
    put("2026-11-01", "BKN", "BOS", 90, 100, [["away", "8", 20]]); put("2026-11-03", "BKN", "NO", 99, 100, [["away", "7", 30]]); put("2026-11-05", "NO", "BOS", 90, 100, [["home", "7", 30]]); put("2026-11-07", "BKN", "BOS", 90, 100, [["away", "8", 0]]); put("2026-11-09", "NO", "BKN", 90, 104, [["away", "7", 33]]); put("2026-11-11", "BKN", "MIA", 110, 104, [["home", "7", 0]]);
    db.prepare("INSERT INTO game_reports VALUES ('ok','regular','2026-27','2026-11-12','MIA','BOS',100,90,?)").run(JSON.stringify({ home: { record: "" }, players: [{ side: "away", id: "8", min: 20 }] })); // the Cup final
    const q = async (s: string, b: unknown[] = []) => db.prepare(s).all(...(b as any[])) as any[], men = [["7", "BKN"], ["8", "BOS"], ["9", "MIA"], ["7", "NO"]] as const;
    for (const [espn, abbr] of men) { const a = (await manyNights(q, "2026-27", [{ espn, abbr }])).get(espn), b = await teamNights(q, "2026-27", espn, abbr); ok(JSON.stringify(a) === JSON.stringify(b) && (abbr === "NO" || b.length > 0), `${espn} on ${abbr}: the same nights both ways`, [a, b]); }
    { const g = (await manyNights(q, "2026-27", [{ espn: "8", abbr: "BOS" }])).get("8")!, r = recordOf(g); ok(g.length === 4 && r === "3-0", "the Cup final is in no record", [g, r]); }
    db.exec("CREATE TABLE players (player_id INT, espn_id TEXT, name TEXT, team_espn_id TEXT, active INT); CREATE TABLE teams (espn_id TEXT, abbr TEXT, name TEXT); CREATE TABLE injury_latest (player_id INT, status TEXT, short_comment TEXT, long_comment TEXT, reported_at TEXT, last_seen TEXT); CREATE TABLE injury_history (player_id INT, kind TEXT, short_comment TEXT, reported_at TEXT, seen_at TEXT)");
    db.exec("INSERT INTO players VALUES (1,'7','A Man','17',1),(2,'9','B Man','14',1); INSERT INTO teams VALUES ('17','BKN','Brooklyn Nets'),('14','MIA','Miami Heat'); INSERT INTO injury_latest VALUES (1,'Out','Man (knee) is out for Tuesday''s game.','','2026-12-28T20:00Z','2026-12-29T07:00Z'),(2,'Out','Man signed a contract.','','2026-12-28T20:00Z','2026-12-29T07:00Z'); INSERT INTO injury_history VALUES (1,'set','Man (wrist) is out.','2026-12-10T20:00Z','2026-12-10T21:00Z')");
    const b = await buildHurt(q, q, new Map([["A Man|BKN", 2]]), now), m = b.men[0]; ok(b.men.length === 1 && m.nick === "Nets" && m.last === "2026-11-09" && m.off === "1-1" && m.on === "1-0" && m.worth === 2 && m.also[0].what === "wrist" && b.seen === "2026-12-29T07:00Z", "worked out from the databases", b);
  }
  const f = process.argv.indexOf("--html"); if (f > 0) { const font = `data:font/woff2;base64,${Buffer.from(await fontFile().arrayBuffer()).toString("base64")}`; fs.writeFileSync(process.argv[f + 1], (await hurtHtml(d, now, false).text()).replaceAll(FONT_PATH, font)); }
  console.log(fails ? `${fails} of ${n} failed` : `hurtlist: ${n} checks passed`); process.exit(fails ? 1 : 0);
})();
