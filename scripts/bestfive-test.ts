/** The night's best performances (src/bestfive.ts): the number, the order, where each game stands in his season, and both places it is shown. Run: npm run test:bestfive */
import * as fs from "fs";
import { gunzipSync } from "node:zlib";
import { DatabaseSync } from "node:sqlite";
import { also, bestFive, bestOf, bestTick, bestTonight, buildBest, earlier, gameScore, nth } from "../src/bestfive";
import { buildReport, REPORT_DDL, REPORT_V } from "../src/gamereport";
import { nightResults } from "../src/gamestoryview";
import { seasonDots } from "../src/charts";
import { hasPoster } from "../src/playerart";
import { renderBoard } from "../src/live";
let bad = 0; const ok = (c: unknown, m: string) => { if (!c) { bad++; console.error("FAIL", m); } };

const box = (o = {}) => ({ pts: 0, fgm: 0, fga: 0, ftm: 0, fta: 0, oreb: 0, reb: 0, ast: 0, stl: 0, blk: 0, pf: 0, to: 0, tpm: 0, ...o });
ok(Math.abs(gameScore(box({ pts: 30, fgm: 10, fga: 20, ftm: 8, fta: 10, oreb: 2, reb: 10, ast: 5, stl: 1, blk: 1, pf: 3, to: 4 })) - (30 + 4 - 14 - 0.8 + 1.4 + 2.4 + 1 + 3.5 + 0.7 - 1.2 - 4)) < 1e-9, "Hollinger's formula, with defensive rebounds = all less offensive");
const flat = (v: number, n = 10) => Array(n).fill(v), P = (id: string, gs: number, share?: number) => ({ id, game: "g", gs, share }), who = (l: any[]) => l.map((x) => x.id).join();
ok(who(bestFive([P("star", 30), P("bench", 26), P("same", 25)], { star: flat(25), bench: flat(5), same: flat(24) })) === "bench,star,same", "a bench player's big night passes a star's usual one");
ok(who(bestFive([P("new", 40), P("low", 17.9), P("below", 25), P("a", 20)], { new: flat(5, 4), low: flat(1), below: flat(26), a: flat(10) })) === "a", "too few games, not good enough, or no better than usual: left out");
ok(who(bestFive([1, 2, 3, 4, 5, 6, 7].map((i) => P(`p${i}`, 20 + i)), Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((i) => [`p${i}`, flat(10)])))) === "p7,p6,p5,p4,p3", "five at most, best first");
ok(who(bestFive([P("half", 20, 0.5)], { half: flat(30) })) === "half" && !bestFive([P("half", 20)], { half: flat(30) }).length, "at halftime he is measured against half his usual");
{ const [b] = bestFive([P("x", 28.4)], { x: [28.6, 28.4, 28.2, 5, 5, 5] }); ok(b.rank === 2 && b.h.length === 6, "ranked on exact numbers: 28.2 rounds to the same dot but is not better"); }
ok([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111].map(nth).join() === "1st,2nd,3rd,4th,11th,12th,13th,21st,22nd,101st,111th", "1st to 111th");
ok(also(box({ ast: 15, reb: 7 })) === "15 assists" && also(box({ fgm: 10, fga: 10, reb: 12 })) === "10 of 10 shots" && also(box({ fgm: 10, fga: 20, reb: 5 })) === "10 of 20 shots" && also(box({ stl: 4, blk: 3 })) === "4 steals", "what stands out in the rest of his line");

(async () => {
  const r = buildReport(JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/game-401910178.json.gz")).toString()), 0); // Utah 127, New York 114, Dec 23 2026
  for (const s of ["home", "away"] as const) { const sum = (k: "stl" | "blk" | "oreb") => r.players.filter((p) => p.side === s).reduce((n, p) => n + p[k], 0); ok(sum("stl") === r.teams![s].stl && sum("blk") === r.teams![s].blk && sum("oreb") <= r.teams![s].oreb && sum("oreb") > 0, `${r[s].abbr}: players' steals and blocks add up to the team's`); }
  const db = new DatabaseSync(":memory:"), stmt = (sql: string, a: any[] = []): any => ({ bind: (...b: any[]) => stmt(sql, b), first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }), run: async () => db.prepare(sql).run(...a) }), env = { DB: { prepare: (s: string) => stmt(s), batch: async (l: any[]) => { for (const s of l) await s.run(); } } } as any;
  for (const q of [...REPORT_DDL, "CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT NOT NULL)", "CREATE TABLE pregame_estimates (event_id TEXT, margin REAL, facts TEXT)", "CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)"]) db.exec(q);
  const put = (id: string, night: string, players: any[], v = REPORT_V) => db.prepare("INSERT OR REPLACE INTO game_reports(event_id,v,status,night,season,phase,home,away,saved_at,facts) VALUES (?,?,'ok',?,'2026-27','regular','A','B',1,?)").run(id, v, night, JSON.stringify({ ...r, id, night, players }));
  const top = [...r.players].sort((a, b) => gameScore(b) - gameScore(a))[0], low = { ...top, pts: 4, fgm: 2, fga: 6, ftm: 0, fta: 0, reb: 2, oreb: 0, ast: 1, stl: 0, blk: 0 };
  for (let i = 1; i <= 6; i++) put(`40191000${i}`, `2026-12-1${i}`, [low, { ...low, id: "sat", min: 0 }]);
  put(r.id, r.night, r.players);
  const b = await buildBest(env, "2026-27", "2026-12-24"); ok(b.nights[r.night].length === 1 && b.nights[r.night][0].id === top.id && b.nights[r.night][0].rank === 1 && b.nights[r.night][0].h.length === 6 && b.by[top.id].length === 7 && !b.by.sat, "his earlier games only; a man who sat isn't counted");
  ok((await buildBest(env, "2026-27", r.night)).by[top.id].length === 6, "tonight's own games are never among the earlier ones");

  const when = (h: string) => new Date(`2026-12-23T${h}Z`), tick = (d: Date) => bestTick(env, d);
  ok(!(await tick(when("23:04:00"))) && (await tick(when("23:03:00"))) && !(await tick(when("23:08:00"))), "worked out once, then only when something changes");
  ok((await tick(new Date("2026-12-24T23:03:00Z"))) && (await earlier(env, "20261224", new Date("2026-12-24T23:03:00Z")))?.by[top.id].length === 7, "again when the day turns, so last night counts as earlier");
  ok((await earlier(env, "20261225", new Date("2026-12-25T23:00:00Z"))) === null, "yesterday's list is never used for tonight");
  put("401910001", "2026-12-11", [low], 16); ok(!(await tick(new Date("2026-12-25T23:03:00Z"))), "waits while games are still saved the old way"); put("401910001", "2026-12-11", [low]);

  const html = await bestOf(env, r.night, [r]);
  ok(html.includes(`href="/game/${r.id}"`) && html.includes(`<b>${top.pts} points</b>`) && html.includes("Best of his 7 games") && (html.match(/<circle/g) ?? []).length === 7 && !/127/.test(html) && !/aria-label="undefined|NaN/.test(html), "a morning row: his points, a dot a game, where it stands, and no result (his pick)");
  ok((await bestOf(env, "2026-12-01", [])) === "" && (await bestOf(env, `x"') --`, [])) === "", "nothing for a night that isn't worked out");
  const set = (m: number) => { db.exec("DELETE FROM pregame_estimates"); db.prepare("INSERT INTO pregame_estimates VALUES (?,?,?)").run(r.id, m, JSON.stringify({ rating: { home: 5, away: -2 }, lost: { home: 0, away: 0 } })); }, page = () => nightResults(env, r.night);
  put("401910179", r.night, []); set(7.4); db.prepare("INSERT INTO pregame_estimates VALUES ('401910179',-10,?)").run(JSON.stringify({ rating: { home: 5, away: -2 }, lost: { home: 0, away: 0 } }));
  const p = await page(); ok(p.indexOf("Unexpected") >= 0 && p.indexOf("Unexpected") < p.indexOf("Best performances") && p.indexOf("Best performances") < p.indexOf("Went as expected"), "between Unexpected and Went as expected (his pick)");
  set(-10); const q = await page(); ok(q.indexOf("Best performances") > q.indexOf("Went as expected") && q.split("Best performances").length === 2, "after the games on a night with no surprise, and once");

  const pid = [...Array(3000).keys()].find((i) => hasPoster(i))!, seen = { by: { [top.id]: [5, 5, 5, 5, 5, 5] }, faces: {} as Record<string, number> }, live = { ...r, state: "in", period: 4, clock: "3:00" } as any, L = bestTonight([live], seen, new Date("2026-12-24T03:00:00Z"));
  ok(/Best so far tonight/.test(L) && /Still playing/.test(L) && !/Best of his/.test(L), "during a game nothing is called his best yet");
  ok(/Best so far today/.test(bestTonight([live], seen, new Date("2026-12-23T20:00:00Z"))) && bestTonight([], seen, new Date()) === "" && bestTonight([{ ...live, players: r.players.map(({ stl, ...x }) => x) }], seen, new Date()) === "", "afternoon games, no games, and a report saved the old way");
  { const E = bestTonight([{ ...live, state: "post" }], seen, new Date("2026-12-24T06:30:00Z"), true); ok(/Best performances/.test(E) && !/so far/.test(E), "once the last game is over the list is final"); }
  ok(!L.includes("/f/player-") && L.includes('<svg class="pl"') && bestTonight([live], { ...seen, faces: { [top.id]: pid } }, new Date()).includes(`/f/player-${pid}-`), "a face for a player who has a poster, his team's jersey for one who hasn't");
  ok(/<svg class="pl"[^>]*padding:0/.test(bestTonight([live], { ...seen, faces: { [top.id]: pid } }, new Date())), "a page's own .pl style can't squeeze the face (Last night's 10 px did)");
  { // every row the same height, whatever his season looks like (Daston, Dec 29 2026)
    const tall = (g: number[]) => { const s = seasonDots(g, 30, null, ""); return { h: /height="(\d+)"/.exec(s)![1], n: (s.match(/<circle/g) ?? []).length, top: Math.min(...[...s.matchAll(/cy="([-\d.]+)" r="3"/g)].map((m) => +m[1])) }; };
    const all = [[1, 5, 9, 14, 20], Array(82).fill(12), Array.from({ length: 82 }, (_, i) => i % 23), [-20, 60, 3, 3, 3]].map(tall);
    ok(new Set(all.map((a) => a.h)).size === 1 && all.every((a) => a.top >= 3) && all.map((a) => a.n).join() === "6,83,83,6", "five games or 82, alike or not: one height, every game a dot, none above the row");
  }
  ok(L.includes(`<span>${top.full}</span>`), "his full name");
  const board = renderBoard([{ ...r, detail: "" }] as any, "20261223", 0, null, new Map(), null, null, L); ok(board.indexOf("Best so far") > board.indexOf(`/game/${r.id}`) && board.indexOf("Best so far") < board.indexOf("Scores: ESPN"), "last on home, under every game");
  console.log(bad ? `${bad} failed` : "bestfive ok"); process.exit(bad ? 1 : 0);
})();
