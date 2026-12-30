/** Rim defense: a real game counted by hand against its plays, who is ranked, a trade, the cron on a copy of both databases, and what the list and a center's page say. scripts/fixtures/rim-dec28.csv: the 37 centers of Dec 28 2026 (ESPN id, id, name, team, position, then with him: possessions, shots at the rim, made, fouled misses, his blocks, his fouls; without him: the first four). */
import * as fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { gunzipSync } from "node:zlib";
import { FONT_PATH, fontFile } from "../src/font";
import { playerHtml } from "../src/playerpage";
import { himIn, rimHtml, rimLines, rimPage } from "../src/rimpage";
import { rimStories } from "../src/rimstories";
import { readRim, rimMen, rimOf, rimTick, RIM_V, type Rim, type RimGame, type RimRow, type Who } from "../src/rim";
import { rimTile, statsHtml } from "../src/statspage";
import { pack, playsOf, type GamePlays } from "../stats/src/plays";
import { MARKS_V } from "../stats/src/seasonmarks";

let n = 0, bad = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { bad++; console.log("FAIL", m, typeof x === "string" ? x : JSON.stringify(x)); } };
const J = JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/game-401910178.json.gz")).toString()).espn, comp = J.header.competitions[0];
const game: GamePlays = { v: 1, event_id: "401910178", tip: comp.date, season: "2026-27", phase: "regular-season", plays: playsOf(J), teams: comp.competitors.map((c: any) => ({ id: c.team.id, abbr: c.team.abbreviation, home: c.homeAway === "home", score: +c.score, line: [] })),
  players: J.boxscore.players.flatMap((t: any) => t.statistics[0].athletes.filter((a: any) => !a.didNotPlay).map((a: any) => ({ id: a.athlete.id, name: a.athlete.displayName, team: t.team.id, starter: !!a.starter }))) };
const text = (h: string) => h.replace(/<svg[\s\S]*?<\/svg>|<template>[\s\S]*?<\/template>|<(script|style)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const d1 = (db: DatabaseSync): any => { const st = (q: string, a: any[] = []): any => ({ bind: (...b: any[]) => st(q, b), first: async () => db.prepare(q).get(...a) ?? null, all: async () => ({ results: db.prepare(q).all(...a) }), run: async () => ({ meta: { changes: db.prepare(q).run(...a).changes } }) }); return { prepare: (q: string) => st(q), batch: async (l: any[]) => { for (const x of l) await x.run(); } }; };

(async () => {
  const [ny, utah] = rimOf(game).sort((a, b) => +a.team - +b.team), plays = game.plays.filter((p) => /block/i.test(p.text) && p.shot);
  ok(ny.team === "18" && ny.row.t.join() === "96,24,16,5" && utah.row.t.join() === "95,17,13,4", "possessions, shots at the rim, makes and fouled misses", [ny.row.t, utah.row.t]);
  ok(ny.row.m["3136195"].join() === "77,21,13,5,2,2" && plays.length > 0, "with Towns on the floor, and his own blocks and fouls", ny.row.m["3136195"]);
  ok([ny, utah].every((t) => [0, 1, 2, 3].every((i) => Math.abs(Object.values(t.row.m).reduce((s, x) => s + x[i], 0) / 5 - t.row.t[i]) <= 0.6)), "five men on for each of them");

  // made-up games: with man 1 on, half as many shots at the rim
  const S = ["2026-27", "2025-26"], row = (): RimGame => ({ t: [100, 30, 20, 4], m: { "1": [60, 12, 7, 2, 2, 1], "2": [40, 18, 13, 2, 0, 3], "3": [60, 12, 7, 2, 1, 0], "4": [60, 12, 7, 2, 0, 0] } });
  const games: RimRow[] = S.flatMap((season) => ["1", "9"].flatMap((team) => Array.from({ length: 40 }, (_, i) => ({ team, season, night: `${season.slice(0, 4)}-11-${String((i % 28) + 1).padStart(2, "0")}`, row: row() })))), span = (team: string, a = "01", b = "28") => ({ team, first: a, last: b });
  const spans = new Map(["1", "2", "3", "4"].flatMap((e) => S.map((s) => [`${s}|${e}`, [{ ...span("1"), first: `${s.slice(0, 4)}-11-01`, last: `${s.slice(0, 4)}-11-28` }]] as const))) as any, who = (espn: string, pos: string | null = "C"): Who => ({ espn, pid: +espn, name: `P ${espn}`, team: "1", pos });
  const L = rimMen([who("1"), who("2"), who("3", "F"), who("4", "F")], games, spans, S); ok(L.map((m) => m.espn).join() === "1,3,2" && L[0].place.pts === 1 && L[2].place.pts === 3, "centers, and a forward who blocks like one", L.map((m) => [m.espn, m.place]));
  ok(Math.round(L[0].on.att) === 23 && L[0].off.att === 50 && Math.round(L[0].blk) === 17 && L[0].foul === 1.25 && L[0].place.foul === 2 && L[1].place.foul === 1, "each number", L[0]);
  spans.set("2026-27|1", [{ team: "9", first: "2026-10-20", last: "2026-11-10" }, { team: "1", first: "2026-11-12", last: "2026-11-28" }]); ok(rimMen([who("1")], games, spans, S)[0].on.att === L[0].on.att && rimMen([who("1")], games.slice(0, 20), spans, S).length === 0, "after a trade both teams count, each while he was there; too few possessions is no place");

  // the cron, on a copy of both databases
  const s = new DatabaseSync(":memory:"), k = new DatabaseSync(":memory:"); for (const m of fs.readdirSync("stats/migrations").sort()) s.exec(fs.readFileSync("stats/migrations/" + m, "utf8")); s.exec("PRAGMA foreign_keys=OFF");
  k.exec("CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE floor_spans (season TEXT, espn TEXT, team TEXT, first TEXT, last TEXT)"); const env = { DB: d1(k), STATS_DB: d1(s) } as any, at = (m: number) => new Date(Date.UTC(2026, 11, 29, 15, m));
  const blob = await pack(game); for (let i = 0; i < 60; i++) s.prepare("INSERT INTO game_plays (event_id, season, phase, tip_utc, data, status, fetched_at) VALUES (?,'2026-27','regular-season',?,?,'ok','x')").run(String(1000 + i), new Date(Date.UTC(2026, 9, 21 + i)).toISOString(), blob);
  for (const [i, p] of game.players.entries()) { s.prepare("INSERT INTO players(player_id,name,name_norm,espn_id,team_espn_id,active,position,updated_at) VALUES (?,?,?,?,?,1,'C','x')").run(i + 1, p.name, p.name.toLowerCase(), p.id, p.team); s.prepare("INSERT INTO season_marks VALUES ('2026-27',?,'x','{\"regular\":true}')").run(i + 1); k.prepare("INSERT INTO floor_spans VALUES ('2026-27',?,?,'2026-10-20','2026-12-28')").run(p.id, p.team); }
  ok(await rimTick(env, at(40)) === "" && await rimTick(env, at(41)) === "read" && await rimTick(env, at(42)) === "read" && (k.prepare("SELECT COUNT(*) n FROM rim_games").get() as any).n === 120, "games are read a few at a time, on its minute and then until none is left"); ok(await readRim(env, at(42)) === null, "nothing before the season's regulars are known");
  s.prepare("INSERT INTO season_marks VALUES ('2026-27',0,?,'{}')").run(`${MARKS_V}/1/1/1`); ok(await rimTick(env, at(41)) === "built" && await rimTick(env, at(41)) === "", "saved once"); const saved = JSON.parse((k.prepare("SELECT value FROM kb_report WHERE key='rim:latest'").get() as any).value) as Rim;
  ok(saved.men.length >= 5 && saved.men.every((m) => m.on.att > 0 && m.off.att > 0) && saved.through === "2026-12-18", "from the plays to the places", [saved.men.length, saved.through]); ok((saved.men.length >= 10) === !!(await readRim(env, at(42))) && await readRim(env, new Date("2027-11-20T15:00:00Z")) === null, "fewer than ten centers, or last year's list, is no ranking");

  // the real 37
  const R = fs.readFileSync("scripts/fixtures/rim-dec28.csv", "utf8").trim().split("\n").map((l) => l.split(",")), spans37 = new Map(R.map((r) => [`2026-27|${r[0]}`, [{ team: r[0], first: "2026-10-20", last: "2026-12-28" }]])) as any;
  const men = rimMen(R.map((r) => ({ espn: r[0], pid: +r[1], name: r[2], team: r[3], pos: r[4] })), R.map((r) => { const v = r.slice(5).map(Number), on = v.slice(0, 6), off = v.slice(6); return { team: r[0], season: "2026-27", night: "2026-12-28", row: { t: off.map((x, i) => x + on[i]), m: { [r[0]]: on } } }; }), spans37, ["2026-27"]), d: Rim = { v: RIM_V, sig: "", season: "2026-27", through: "2026-12-28", men };
  ok(men.length === 37 && men.slice(0, 5).map((m) => m.name).join() === "Victor Wembanyama,Neemias Queta,Rudy Gobert,Donovan Clingan,Walker Kessler", "who protects it best", men.slice(0, 6).map((m) => m.name));
  const NICK: Record<string, string> = { 2: "Celtics", 16: "Wolves", 24: "Spurs" }, html = await rimHtml(d, (t) => NICK[t] ?? "Team").text(), t = text(html), body = html.slice(html.indexOf('id="rl"'));
  ok(body.match(/<li /g)?.length === 37 && t.includes("Opponents at the rim His own Points Shots FG% Blocks Fouls") && t.includes("Wemby Spurs #1 #2 #5 #1 #13") && t.includes("through Dec 28") && !/undefined|NaN|null/.test(t), "the list: two headings, five titles, and his places in that order", t.slice(0, 500));
  const told = rimStories(men), at_ = (x: string) => told.find((q) => q.lesson === x)!, big = (m: typeof men[0], k: "pts" | "att" | "fg") => m.on[k] - m.off[k]; // the stories on top
  ok(told.map((q) => q.lesson).join() === "best,away,miss,foul,fool,more" && new Set(told.map((q) => q.man.espn)).size === told.length, "six lessons, nobody twice", told.map((q) => [q.title, q.under]));
  ok(at_("best").man.place.pts === 1 && at_("miss").man.place.fg <= 5 && at_("foul").man.place.foul === 1 && big(at_("away").man, "att") <= -2 && big(at_("miss").man, "fg") <= -4 && big(at_("more").man, "att") >= 2, "each story agrees with the list under it and is bigger than luck");
  ok(told.every((q) => t.includes(q.title.replaceAll("'", "’")) && t.includes(q.under.replaceAll("'", "’")) || q.lesson === "best") && t.indexOf("shuts down the rim") < t.indexOf("Every center") && !/because of/i.test(t), "the stories stand over the list");
  const even = men.map((m) => ({ ...m, off: { ...m.on }, foul: 1, place: { ...m.place, foul: 2 } })); ok(rimStories(even).every((q) => q.lesson === "fool") && rimStories([]).length === 0, "no story out of nothing", rimStories(even).map((q) => q.title));
  const his = text(rimLines(himIn(d, "5104157"))), gob = text(rimLines(himIn(d, "3032976"))); ok(/#1 Opponents score \d+ fewer points at the rim with him on the floor/.test(his) && his.includes("Rim shots blocked") && gob.includes("among 37 centers") && rimLines(himIn(d, "1")) === "" && rimLines(himIn(null, "1")) === "", "his own page, and nothing for a man who isn't ranked", his);
  const worse = men.find((m) => m.on.pts - m.off.pts > 1)!; ok(!worse || /more points? at the rim/.test(rimLines(himIn(d, worse.espn))), "said straight when it is worse with him"); ok((await rimPage(env, new Date("2027-11-20T15:00:00Z"))).status === 404 && (await statsHtml(null, null, null, [], rimTile(d)).text()).includes('href="/stats/rim"') && !rimTile(null).length && rimTile(d)[0].picture.includes("player-476"), "its tile, and a page that says so when there is nothing yet");

  const w = process.argv.indexOf("--html"); if (w > 0) { fs.mkdirSync(process.argv[w + 1], { recursive: true }); const font = `data:font/woff2;base64,${Buffer.from(await fontFile().arrayBuffer()).toString("base64")}`, him = playerHtml({ pid: 476, name: "Victor Wembanyama", team: { id: "24", abbr: "SA", nick: "Spurs" }, games: [], missed: 0, status: null, part: "", shots: null, season: "2026-27", seasons: [], cuts: {}, rim: himIn(d, "5104157") }); // his numbers alone, for the look
    for (const [f, r] of [["rim", rimHtml(d, (x) => NICK[x] ?? "Trail Blazers")], ["playercenter", him]] as const) fs.writeFileSync(`${process.argv[w + 1]}/${f}.html`, (await r.text()).replaceAll(FONT_PATH, font)); }
  console.log(`rim: ${n} checks ${bad ? `, ${bad} FAILED` : "passed"}`); if (bad) process.exit(1);
})();
