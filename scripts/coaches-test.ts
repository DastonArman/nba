/** The coaches: one real game counted by hand, a made-up league, a coach who took over during the season, the cron on a copy of both databases, and what the pages say about the real 30. scripts/fixtures/coaches-dec30.txt: every coach through Dec 30 2026 as src/coaches.ts worked them out on 497 real games (A = averages, S = a story, C = a coach, then his habits h, finish f and changed minutes m; n = too few games to compare minutes). */
import * as fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { gunzipSync } from "node:zlib";
import { coachesHtml, coachHtml, coachOf, coachPage, coachRow, placeSaid, coachFace } from "../src/coachpage";
import { coachesOf, coachTick, readCoaches, sideOf, type GameIn, type Man } from "../src/coaches";
import { coachFixture } from "./coaches-fixture";
import { FONT_PATH, fontFile } from "../src/font";
import { buildReport } from "../src/gamereport";
import { coachTile, statsHtml } from "../src/statspage";

let n = 0, bad = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { bad++; console.log("FAIL", m, typeof x === "string" ? x : JSON.stringify(x)); } };
const text = (h: string) => h.replace(/<svg[\s\S]*?<\/svg>|<template>[\s\S]*?<\/template>|<(script|style)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const d1 = (db: DatabaseSync): any => { const st = (q: string, a: any[] = []): any => ({ bind: (...b: any[]) => st(q, b), first: async () => db.prepare(q).get(...a) ?? null, all: async () => ({ results: db.prepare(q).all(...a) }), run: async () => ({ meta: { changes: db.prepare(q).run(...a).changes } }) }); return { prepare: (q: string) => st(q) }; };

/** A made-up game: five starters with the first stretch, five from the bench, and what each habit should come to. `mix` = a starter always stays in. */
const men = (t: string) => Array.from({ length: 10 }, (_, i) => `${t}${i}`);
const side = (t: string, o: { bench: number; swaps?: number; mix?: boolean; end?: number }) => { // starters on until the bench block, which comes in at 1200 and leaves after `bench` seconds
  const a = 1200, b = a + o.bench; return men(t).map((id, i) => ({ id, start: i < 5, st: (i < 5 ? (o.mix && i === 0 ? [[0, 2880]] : i === 4 && o.end ? [[0, a], [b, o.end]] : [[0, a], [b, 2880]]) : i === 9 && o.mix ? [] : i === 8 && o.end ? [[a, b], [o.end, 2880]] : [[a, b]]) as [number, number][] })); };
const made = (night: string, home: string, away: string, h: ReturnType<typeof side>, a: ReturnType<typeof side>, tight = true, decided: number | null = null): GameIn => ({ night, home, away, decided, rot: { now: 2880, rows: [...h, ...a].filter((r) => r.st.length) }, players: [...h.map((r, i) => [r.id, "home", 20 - i] as [string, string, number]), ...a.map((r, i) => [r.id, "away", 20 - i] as [string, string, number])], diff: [{ x: 0, y: tight ? 3 : 20 }] });

(async () => {
  // a real game: Jazz at Knicks, Dec 23
  const g = buildReport(JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/game-401910178.json.gz")).toString()), Date.now()) as any;
  const real: GameIn = { night: "2026-12-23", home: g.home.abbr, away: g.away.abbr, decided: g.decided?.t ?? null, rot: g.rot, players: g.players.map((p: any) => [p.id, p.side, p.pts]), diff: g.why.diff };
  for (const s of ["home", "away"] as const) {
    const x = sideOf(real, s)!, mine = new Set(real.players.filter((p) => p[1] === s).map((p) => p[0])), rows = real.rot.rows.filter((r) => mine.has(r.id)), end = Math.min(real.rot.now, real.decided ?? 1e9);
    let five = 0, none = 0, seen = 0, bench = 0; for (let t = 0; t < end; t++) { const on = rows.filter((r) => r.st.some(([a, b]) => a <= t && t < b)); bench += on.filter((r) => !r.start).length; if (on.length !== 5) continue; seen++; const k = on.filter((r) => r.start).length; five += +(k === 5); none += +(k === 0); }
    ok(Math.abs(x.five - (48 * five) / seen) < 0.1 && Math.abs(x.all - (48 * none) / seen) < 0.1 && Math.abs(x.bench - (100 * bench) / (5 * end)) < 0.1 && x.five > 3 && x.subs > 10, `${s}: the same as counting it second by second`, x);
  }

  // a made-up league of 24: T00 sends out his whole bench for longest, T01 always keeps a star in
  const T = Array.from({ length: 24 }, (_, i) => `T${String(i).padStart(2, "0")}`), day = (i: number) => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10), opt = (t: string, i: number) => ({ bench: t === "T00" ? 700 : 240 + 3 * +t.slice(1), mix: t === "T01", end: t === "T02" ? 2500 : 0, i });
  const games = Array.from({ length: 20 }, (_, i) => T.flatMap((t, j) => (j % 2 ? [] : [made(day(i), t, T[j + 1], side(t, opt(t, i)), side(T[j + 1], opt(T[j + 1], i)))]))).flat(), list = T.map((t, i) => ({ id: String(i), name: `Coach Number${i}`, team: t, abbr: t, nick: t, since: null as string | null }));
  const roster: Man[] = T.flatMap((t, j) => men(t).map((espn, i) => ({ espn, pid: 1000 + 10 * j + i, name: `Man ${t}x${i}`, team: t }))), L = coachesOf(list, roster, games), c = (i: number) => L.coaches[i];
  ok(c(0).place.all === 1 && Math.abs(c(0).v.all! - 700 / 60) < 0.01 && c(0).habits[0].does === "plays his bench the most" && !c(0).habits.some((h) => h.does.includes("five bench")) && c(1).v.all === 0 && c(1).v.none === 0, "who sends out his whole bench, and who never does; the same thing isn't said twice", [c(0).v, c(1).v, c(0).habits]);
  ok(L.stories.some((s) => s.id === "0") && L.stories.some((s) => s.id === "1" && s.does.startsWith("almost always keeps")) && new Set(L.stories.map((s) => s.id)).size === L.stories.length, "stories about the ones furthest out, nobody twice", L.stories);
  ok(c(2).finish?.title.endsWith("finishes close games") && c(2).finish!.under === "He has started none of his 20 games." && c(3).finish?.under === "", "a bench man who closes", c(2).finish);
  ok(c(5).habits.every((h) => !/undefined|NaN/.test(JSON.stringify(h))) && c(5).changed!.length === 0, "nobody's minutes changed where they didn't");
  const blow = coachesOf(list, roster, games.map((x) => ({ ...x, decided: 1200, diff: [{ x: 0, y: 25 }] }))); ok(blow.coaches[0].v.all === 0 && blow.coaches[0].finish === null, "what comes after a game was decided counts for nothing");
  const late = coachesOf(list.map((x, i) => (i === 0 ? { ...x, since: day(8) } : i === 4 ? { ...x, since: day(15) } : x)), roster, games).coaches; ok(late[0].games === 12 && late[0].v.none === null && late[0].v.all !== null && late[0].changed === null && late[4].games === 5 && late[4].v.subs === null && !late[4].habits.length, "a coach who took over has only his own games, and no habits before ten", [late[0], late[4]]);
  const moved = coachesOf(list, roster.map((m) => (m.espn === "T000" ? { ...m, team: "T09" } : m)), games).coaches; ok(!JSON.stringify(moved[0]).includes("Man T00x0"), "a man who was traded away is on nobody's old list");
  const more = coachesOf(list, roster, games.map((x) => (x.home === "T06" && x.night >= day(10) ? { ...x, rot: { ...x.rot, rows: x.rot.rows.map((r) => (r.id === "T060" ? { ...r, st: [[0, 600]] as [number, number][] } : r.id === "T065" ? { ...r, st: [[600, 2880]] as [number, number][] } : r)) } } : x))).coaches[6]; ok(more.changed!.find((m) => m.espn === "T060")!.now === 10 && more.changed!.find((m) => m.espn === "T060")!.under === "Always a starter" && more.changed!.find((m) => m.espn === "T065")!.under === "Always off the bench", "whose minutes fell", more.changed);

  // the cron
  const s = new DatabaseSync(":memory:"), k = new DatabaseSync(":memory:"); for (const m of fs.readdirSync("stats/migrations").sort()) s.exec(fs.readFileSync("stats/migrations/" + m, "utf8")); s.exec("PRAGMA foreign_keys=OFF; DELETE FROM coaches; DELETE FROM teams; DELETE FROM players");
  k.exec("CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE game_reports (id TEXT, night TEXT, season TEXT, phase TEXT, status TEXT, home TEXT, away TEXT, saved_at INTEGER, facts TEXT)"); const env = { DB: d1(k), STATS_DB: d1(s) } as any, at = (m: number) => new Date(Date.UTC(2026, 11, 31, 7, m));
  const put = (t: string, o: Record<string, unknown>) => { const c = Object.keys(o); s.prepare(`INSERT INTO ${t} (${c}) VALUES (${c.map(() => "?")})`).run(...(Object.values(o) as any[])); }, need = (t: string) => (s.prepare(`PRAGMA table_info(${t})`).all() as any[]).filter((c) => c.notnull && c.dflt_value === null).map((c) => c.name);
  const full = (t: string, o: Record<string, unknown>) => put(t, { ...Object.fromEntries(need(t).filter((c) => !(c in o)).map((c) => [c, /_id$/.test(c) ? Math.floor(Math.random() * 1e9) : "x"])), ...o });
  for (const [i, t] of T.entries()) { full("teams", { team_id: 100 + i, espn_id: String(i + 1), abbr: t, name: `City ${t}` }); full("coaches", { espn_id: String(500 + i), team_espn_id: String(i + 1), name: `Coach Number${i}`, first_seen: "2026-12-27", last_seen: "2026-12-31" }); }
  for (const [i, m] of roster.entries()) full("players", { player_id: i + 1, name: m.name, name_norm: m.name.toLowerCase(), espn_id: m.espn, team_espn_id: String(T.indexOf(m.team) + 1), active: 1 });
  full("coaches", { espn_id: "999", team_espn_id: "4", name: "New Man", first_seen: "2027-01-05", last_seen: "2027-01-06" });
  for (const [i, x] of games.entries()) k.prepare("INSERT INTO game_reports VALUES (?,?,'2026-27','regular','ok',?,?,?,?)").run(String(i), x.night, x.home, x.away, 1000 + i, JSON.stringify({ rot: x.rot, decided: null, why: { diff: x.diff }, players: x.players.map(([id, sd, pts]) => ({ id, side: sd, pts })) }));
  ok(!await coachTick(env, at(5)) && await coachTick(env, at(6)) && !await coachTick(env, at(16)), "worked out on its minute, once"); const saved = (await readCoaches(env, at(20)))!;
  ok(saved.coaches.length === 24 && saved.through === day(19) && saved.coaches.find((x) => x.team === "1")!.v.all === c(0).v.all && saved.coaches.find((x) => x.team === "1")!.nick === "T00", "from the saved games to the numbers", saved.coaches[0]); ok(saved.coaches.find((x) => x.team === "4")!.id === "999" && saved.coaches.find((x) => x.team === "4")!.games === 0, "a new coach stands in at once, with no games yet", saved.coaches.find((x) => x.team === "4"));
  k.exec("UPDATE game_reports SET saved_at = 5000 WHERE id = '1'"); ok(await coachTick(env, at(26)), "counted again when a game is saved again"); ok(await readCoaches(env, new Date("2027-11-20T15:00:00Z")) === null && (await coachPage(env, "1", at(30))).status === 404, "last season's isn't shown, and no page for somebody else");

  // the real 30
  const d = coachFixture();
  const of = (id: string) => d.coaches.find((x) => x.id === id)!, html = await coachesHtml(d).text(), t = text(html);
  ok(d.coaches.length === 30 && html.match(/<li data-o/g)?.length === 30 && t.indexOf("Splitter sends out five bench players at once") < t.indexOf("All 30 coaches") && /1 Steve Kerr Warriors 48 2 Tuomas Iisalo/.test(t) && !/undefined|NaN|null/.test(t), "all 30: stories, then one habit at a time", t.slice(0, 900));
  ok(d.coaches.every((c) => coachFace(c, 36).includes("<img") || coachFace(c, 36).includes("/f/")) && text(coachFace({ id: "999999999", name: "New Man", team: "4" }, 36)).trim() === "NM", "all 30 are drawn, a new coach stands as his initials");
  ok(/data-o="3,3,5,1,99" data-p="3,3,5,1,0" data-v="39\|40%\|14 min\|6 min\|"/.test(html), "a line carries every habit, and says so where there are too few games");
  const page = async (id: string, rec: string | null = "20-13") => text(await coachHtml(d, of(id), rec).text()), red = await page("3024"), mitch = await page("4401170"), wood = await page("6398", "8-24");
  ok(red.includes("Redick almost always keeps Luka or Reaves on the floor Both rest at the same time for 1 minute a game.") && red.includes("Plays Luka for the whole 1st quarter") && red.includes("71% Ziaire Williams") && red.includes("100% Luka") && red.includes("16, was 22 minutes a game") && red.includes("Compare all 30 coaches"), "Redick's page", red);
  ok(mitch.includes("Johnson coaches close to the average") && wood.includes("Kings coach since Dec 3 8-24 this season") && !wood.includes("Whose minutes") && !wood.includes("close games"), "one who stands out in nothing, and one who took over", [mitch.slice(0, 400), wood.slice(0, 400)]);
  ok(placeSaid(d, of("425"), "subs") === "Highest" && placeSaid(d, of("6749"), "subs") === "Lowest" && placeSaid(d, of("52120"), "subs") === "2nd lowest" && placeSaid(d, of("3024"), "bench") === "Average" && placeSaid(d, of("3233"), "none") === "Too few games" && /^Like \d+ others$/.test(placeSaid(d, of("3024"), "all")), "his places in words");
  ok(coachRow(coachOf(d, "9")).includes("Changes players the most") && coachRow(coachOf(null, "9")) === "" && coachTile(d)[0].href === "/stats/coaches" && !coachTile(null).length && (await statsHtml(null, null, null, [], coachTile(d)).text()).includes('href="/stats/coaches"'), "his row on the team page, and the tile");

  const w = process.argv.indexOf("--html"); if (w > 0) { fs.mkdirSync(process.argv[w + 1], { recursive: true }); const font = `data:font/woff2;base64,${Buffer.from(await fontFile().arrayBuffer()).toString("base64")}`;
    for (const [f, r] of [["coaches", coachesHtml(d)], ["coach", coachHtml(d, of("3024"), "20-13")], ["coachnew", coachHtml(d, of("6398"), "8-24")], ["coacheven", coachHtml(d, of("4401170"), "27-7")]] as const) fs.writeFileSync(`${process.argv[w + 1]}/${f}.html`, (await r.text()).replaceAll(FONT_PATH, font)); }
  console.log(`coaches: ${n} checks ${bad ? `, ${bad} FAILED` : "passed"}`); if (bad) process.exit(1);
})();
