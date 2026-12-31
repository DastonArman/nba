/** The weekly idea: the words hold no number or dash, one game is counted right on a real game, an idea whose numbers don't hold isn't shown, Monday 6 AM, and what each page says before, during and after. Pictures: --html <folder>. */
import * as fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { gunzipSync } from "node:zlib";
import { INSIDE } from "../src/app";
import { floorOf, packFloor } from "../src/floor";
import { FONT_PATH, fontFile } from "../src/font";
import { IDEAS } from "../src/ideas.data";
import { LIVE_CSS } from "../src/live";
import { hasNames } from "../src/nametap";
import type { Coming } from "../src/nextgame";
import { nightOf } from "../src/pairs";
import { rimOf } from "../src/rim";
import { nav, page } from "../src/ui";
import { happened, ideaHtml, ideaLine, ideaNow, ideaOn, ideaTick, ideaTile, IDEA_V, LINE_CSS, matesIn, nextUp, readIdea, rimIn, seenIn, type Found, type Idea, type Week } from "../src/weekidea";
import { pack, playsOf, type GamePlays } from "../stats/src/plays";

let n = 0, bad = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { bad++; console.log("FAIL", m, typeof x === "string" ? x : JSON.stringify(x)); } };
const J = JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/game-401910178.json.gz")).toString()).espn, comp = J.header.competitions[0];
const game: GamePlays = { v: 1, event_id: "401910178", tip: comp.date, season: "2026-27", phase: "regular-season", plays: playsOf(J), teams: comp.competitors.map((c: any) => ({ id: c.team.id, abbr: c.team.abbreviation, home: c.homeAway === "home", score: +c.score, line: [] })),
  players: J.boxscore.players.flatMap((t: any) => t.statistics[0].athletes.filter((a: any) => !a.didNotPlay).map((a: any) => ({ id: a.athlete.id, name: a.athlete.displayName, team: t.team.id, starter: !!a.starter }))) };
const text = (h: string) => h.replace(/<svg[\s\S]*?<\/svg>|<template>[\s\S]*?<\/template>|<(script|style)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const d1 = (db: DatabaseSync): any => { const st = (q: string, a: any[] = []): any => ({ bind: (...b: any[]) => st(q, b), first: async () => db.prepare(q).get(...a) ?? null, all: async () => ({ results: db.prepare(q).all(...a) }), run: async () => ({ meta: { changes: db.prepare(q).run(...a).changes } }) }); return { prepare: (q: string) => st(q) }; };

/** As worked out from the real database on Dec 31 2026: the shares on his page, and 82 of 90 games. */
const idea = IDEAS[0], found: Found = { v: IDEA_V, sig: "x", pid: 134, name: "Nikola Jokic", team: "7", abbr: "DEN", season: "2026-27", seasons: ["2026-27", "2025-26"], through: "2026-12-30", rows: [[35, 26], [47, 41], [18, 33]], worth: [1.23, 1.07, 0.86], yes: 82, of: 90, holds: true, seen: { "401910210": [23, 37] } }, W: Week = { idea, found };
const coming: Coming[] = [["401910230", "2026-12-31T21:00Z", "MIN", "DEN", "Wolves", "Nuggets"], ["401910242", "2027-01-02T22:00Z", "DEN", "NY", "Nuggets", "Knicks"], ["401910251", "2027-01-03T22:00Z", "DEN", "DET", "Nuggets", "Pistons"], ["401910272", "2027-01-06T03:00Z", "DEN", "PHX", "Nuggets", "Suns"]].map(([id, start, home, away, homeNick, awayNick]) => ({ id, start, home, away, homeNick, awayNick }));
const g = (state: string, o: any = {}): any => ({ id: "401910242", state, period: state === "pre" ? 0 : 3, home: { id: "7" }, away: { id: "18" }, players: [{ id: "3112335", min: 24 }], ...o });

(async () => {
  // the words
  ok(IDEAS.every((i, k) => new Date(`${i.week}T12:00:00Z`).getUTCDay() === 1 && (!k || i.week > IDEAS[k - 1].week)), "each week starts on a Monday, in order");
  for (const i of IDEAS) for (const [k, s] of Object.entries(i)) if (!["week", "k", "espn"].includes(k)) ok(!/\d|[-–—]|'|"/.test(s) && (["title", "line", "yes", "no"].includes(k) ? s.length <= 52 && !/\.$/.test(s) : s.length <= 130 && /\.$/.test(s)), `${i.week} ${k}: no number, dash or straight quote, and it fits`, s);
  ok(IDEAS.every((i, k) => !k || Date.parse(i.week) - Date.parse(IDEAS[k - 1].week) > 7 * 86400_000 || i.espn !== IDEAS[k - 1].espn), "not the same man two weeks in a row");

  // whose week it is: a day ends at 6 AM in New York
  const two: Idea[] = [idea, { ...idea, week: "2027-01-04" }];
  ok(ideaNow(new Date("2027-01-04T10:59:00Z"), two)?.week === "2026-12-28" && ideaNow(new Date("2027-01-04T11:01:00Z"), two)?.week === "2027-01-04" && ideaNow(new Date("2027-01-04T11:01:00Z"), [idea]) === null && ideaOn("2026-12-27", [idea]) === null, "a new one on Monday at 6 AM, and never last week's under this week's name");

  // one real game, counted again from the plain list of shots
  const fl = floorOf(game), ny = fl.teams.find((t) => t.team === "18")!, him = "3136195", s = seenIn({ k: "mates", espn: him }, game, "18"), on = ny.rows.filter((r) => r.five.includes(him)), cnt = (l: typeof on, i: number) => l.reduce((a, r) => a + r.did.reduce((b, d, q) => b + (r.five[q] === him ? 0 : d[i]), 0), 0);
  ok(s && s[0] === Math.round((100 * cnt(on, 4)) / (cnt(on, 0) + cnt(on, 2) + cnt(on, 4))), "teammates' twos with him on the floor", s); ok(matesIn(on, him) === null, "no verdict when he never sat");
  const rim = rimOf(game).find((t) => t.team === "18")!.row; ok(JSON.stringify(rimIn(rim, him)) === JSON.stringify([Math.round((100 * 26) / 77), Math.round((100 * 3) / 19)]) && rimIn({ ...rim, m: {} }, him) === null, "opponents' shots at the rim with him and without him", rimIn(rim, him));
  ok(happened([23, 37]) && !happened([23, 23]) && !happened([30, 20]), "a tie is a no");

  // the cron on a copy of both databases
  const S = new DatabaseSync(":memory:"), k = new DatabaseSync(":memory:"); for (const m of fs.readdirSync("stats/migrations").sort()) S.exec(fs.readFileSync("stats/migrations/" + m, "utf8")); S.exec("PRAGMA foreign_keys=OFF");
  k.exec("CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE floor_spans (season TEXT, espn TEXT, team TEXT, first TEXT, last TEXT); CREATE TABLE floor_games (team TEXT, event_id TEXT, season TEXT, night TEXT, v INTEGER, data TEXT); CREATE TABLE rim_games (team TEXT, event_id TEXT, season TEXT, night TEXT, v INTEGER, data TEXT)");
  const env = { DB: d1(k), STATS_DB: d1(S) } as any, at = new Date("2026-12-30T15:03:00Z"), mine: Idea = { ...idea, espn: him };
  S.prepare("INSERT INTO teams(espn_id,abbr,name,updated_at) VALUES ('18','NY','New York Knicks','x')").run(); S.prepare("INSERT INTO players(player_id,name,name_norm,espn_id,team_espn_id,active,updated_at) VALUES (1,'Karl-Anthony Towns','karl-anthony towns',?,'18',1,'x')").run(him);
  S.prepare("INSERT INTO game_plays (event_id, season, phase, tip_utc, home_espn_id, away_espn_id, data, status, fetched_at) VALUES ('9','2026-27','regular-season','2026-12-30T00:30Z','18','26',?,'ok','x')").run(await pack(game));
  k.prepare("INSERT INTO floor_spans VALUES ('2026-27',?,'18','2026-10-20','2026-12-29')").run(him);
  // made-up games in which his teammates shoot from worse spots without him
  const row = (five: string[], d: number[]) => ({ five, sec: 60, n: 50, pts: 50, dn: 50, dpts: 50, did: five.map((x) => (x === him ? new Array(11).fill(0) : d)) }), mate = ["1", "2", "3", "4"];
  const fake = (good: boolean) => packFloor([row([...mate, him], [5, 2, 4, 3, good ? 1 : 12, 0, 0, 0, 0, 0, 0]), row([...mate, "5"], [4, 1, 2, 1, 5, 2, 0, 0, 0, 0, 0])]);
  const fill = (flop: number) => { k.exec("DELETE FROM floor_games"); for (let i = 0; i < 40; i++) k.prepare("INSERT INTO floor_games VALUES ('18',?,'2026-27',?,1,?)").run(String(i), new Date(Date.UTC(2026, 9, 21 + i)).toISOString().slice(0, 10), fake(i >= flop)); };
  fill(4); const quiet = console.error, said: string[] = []; console.error = (...a: unknown[]) => { said.push(a.join(" ")); };
  ok((await ideaTick(env, new Date("2026-12-30T15:04:00Z"), [mine])).length === 0 && (await ideaTick(env, at, [mine])).join() === idea.week, "every five minutes, and only when something is new");
  const f = JSON.parse((k.prepare("SELECT value FROM kb_report").get() as any).value) as Found;
  ok(f.holds && f.yes === 36 && f.of === 40 && f.abbr === "NY" && f.through === "2026-11-29" && f.worth?.length === 3 && Math.abs(f.worth[0] - 34 / 26) < 0.001 && f.rows.length === 3 && [0, 1].every((c) => f.rows.reduce((a, r) => a + r[c], 0) === 100), "the season's numbers", f);
  ok("9" in f.seen && JSON.stringify(f.seen["9"]) === JSON.stringify(s) && nightOf("2026-12-30T00:30Z") === "2026-12-29", "and this week's game", f.seen);
  ok((await ideaTick(env, at, [mine])).length === 0 && (await readIdea(env, at))?.found.of === 40, "nothing to do until the next game");
  k.exec("INSERT INTO jobs_settings VALUES ('week_idea','off')"); ok((await readIdea(env, at)) === null, "the switch hides it"); k.exec("DELETE FROM jobs_settings");
  fill(20); k.exec("UPDATE floor_games SET night = '2026-12-01' WHERE event_id = '39'"); await ideaTick(env, at, [mine]); ok((await readIdea(env, at)) === null && said.some((x) => /doesn't hold/.test(x)), "an idea that shows up in half the games isn't shown, and the morning check hears of it", said);
  said.length = 0; await ideaTick(env, new Date("2027-01-05T15:03:00Z"), [mine]); ok(said.some((x) => /no idea for this week/.test(x)), "a week without one is noticed"); console.error = quiet;

  // the pages
  const now = new Date("2026-12-31T15:00:00Z"), h = await ideaHtml(W, coming, now).text(), t = text(h);
  ok(/At the rim 1\.2 points a shot 35% 26% Threes 1\.1 points a shot 47% 41% Long twos and floaters 0\.9 points a shot 18% 33%/.test(t) && t.includes("Last season and this one, through Dec 30") && t.includes("It happened in 82 of 90 games."), "the table", t.slice(-700));
  ok(t.includes("Nuggets at Wolves , today, 4 PM") && h.includes('href="/game/401910230"') && nextUp(idea, found, coming.slice(1), now)?.when === "Saturday, 5 PM" && nextUp(idea, found, coming.slice(3), now) === null, "the next game, only this week's", t);
  ok(ideaTile(W).includes('href="/idea/2026-12-28"') && ideaTile(null) === "", "the tile"); ok(INSIDE.test("/idea") && INSIDE.test("/idea/2026-12-28") && hasNames("/idea/2026-12-28"), "opens without a reload, with its names linked");
  const seen = (v: any) => ({ ...W, found: { ...found, seen: { "401910242": v } } });
  ok(/^ ?Watch for it/.test(text(ideaLine(W, g("pre")))) && ideaLine(W, g("pre"), true) === "" && /Watch for it/.test(ideaLine(W, g("in"))) && ideaLine(W, g("in", { players: [] })) === "", "before and during, and not when he isn't playing");
  ok(ideaLine(W, g("post")) === "" && ideaLine(null, g("pre")) === "" && ideaLine(W, g("pre", { home: { id: "9" } })) === "", "nothing before the play list is in, or in another team's game");
  ok(/Yes, it happened .*More long twos.*37% of his teammates’ shots without him, 23% with him/.test(text(ideaLine(seen([23, 37]), g("post")))) && /It didn’t happen .*Not more long twos.*20%.*31% with him/.test(text(ideaLine(seen([31, 20]), g("post")))) && /Too few minutes/.test(ideaLine(seen(null), g("post"))), "yes, no, and can't tell");

  const o = process.argv.indexOf("--html");
  if (o > 0) {
    const dir = process.argv[o + 1], font = `data:font/woff2;base64,${Buffer.from(await fontFile().arrayBuffer()).toString("base64")}`, put = async (name: string, r: Response) => fs.writeFileSync(`${dir}/${name}.html`, (await r.text()).replaceAll(FONT_PATH, font));
    await put("idea", ideaHtml(W, coming, now));
    await put("idealine", page("Game", `${nav("games")}${[ideaLine(W, g("pre")), ideaLine(seen([23, 37]), g("post")), ideaLine(seen([31, 20]), g("post")), ideaLine(seen(null), g("post"))].join('<div style="height:32px"></div>')}`, { css: LIVE_CSS + LINE_CSS }));
  }
  console.log(`weekidea: ${n} checks ${bad ? `, ${bad} FAILED` : "passed"}`); if (bad) process.exit(1);
})();
