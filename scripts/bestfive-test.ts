/** The night's best performances (src/bestfive.ts): who is listed and why, the order, the graph, and both places it is shown. Run: npm run test:bestfive */
import * as fs from "fs";
import { gunzipSync } from "node:zlib";
import { DatabaseSync } from "node:sqlite";
import { also, bestFive, bestOf, bestTick, bestTonight, buildBest, earlier, gameScore, nth, pack, reason, STATS, unpack } from "../src/bestfive";
import { buildReport, REPORT_DDL, REPORT_V } from "../src/gamereport";
import { nightResults } from "../src/gamestoryview";
import { seasonDots } from "../src/charts";
import { hasPoster } from "../src/playerart";
import { renderBoard } from "../src/live";
let bad = 0; const ok = (c: unknown, m: string) => { if (!c) { bad++; console.error("FAIL", m); } };

const box = (o = {}) => ({ pts: 0, fgm: 0, fga: 0, ftm: 0, fta: 0, oreb: 0, reb: 0, ast: 0, stl: 0, blk: 0, pf: 0, to: 0, tpm: 0, ...o });
ok(Math.abs(gameScore(box({ pts: 30, fgm: 10, fga: 20, ftm: 8, fta: 10, oreb: 2, reb: 10, ast: 5, stl: 1, blk: 1, pf: 3, to: 4 })) - (30 + 4 - 14 - 0.8 + 1.4 + 2.4 + 1 + 3.5 + 0.7 - 1.2 - 4)) < 1e-9, "Hollinger's formula, with defensive rebounds = all less offensive");
const flat = (v: number, n = 10) => Array(n).fill(v), who = (l: any[]) => l.map((x) => x.id).join();
/** One man tonight: his game score, his line, his usual game score, and his earlier games in the stat that matters. */
const M = (id: string, gs: number, line: any, usual: number, h: Record<string, number[]>, share?: number) => ({ now: { id, game: "g", gs, share, line: box(line) }, seen: flat(usual, Object.values(h)[0].length), past: STATS.map(([k]) => h[k] ?? flat(0, Object.values(h)[0].length)) });
const five = (...m: ReturnType<typeof M>[]) => bestFive(m.map((x) => x.now), Object.fromEntries(m.map((x) => [x.now.id, x.seen])), Object.fromEntries(m.map((x) => [x.now.id, x.past])));
const pts = (s: string) => ({ pts: s.split(" ").map(Number) }), reb = (s: string) => ({ reb: s.split(" ").map(Number) });
{ // Dec 29 2026, 9:48 PM: the list he called confusing. Flagg's 31 was about his 12th most and Gilgeous-Alexander's 30 an ordinary night; Daniels had 15 rebounds, more only once.
  const flagg = M("flagg", 27, { pts: 31, reb: 9 }, 21, pts("32 14 29 26 33 17 19 21 25 43 12 18 17 33 22 28 24 34 17 28 38 25 35 35 19 48 29 39 41")), sga = M("sga", 28, { pts: 30, ast: 9 }, 23, { ...pts("32 17 34 26 21 26 43 42 28 30 26 31 40 37 34 40 38 32 31 31 33 23 25 32 27 20 34 31 20 38"), ast: flat(7, 30) });
  const daniels = M("daniels", 26.7, { pts: 18, reb: 15, ast: 7, stl: 5 }, 13.6, { ...reb("4 9 8 0 4 6 4 9 16 9 10 6 9 10 10 8 14 6 9 9 7 10 10 4 15 11 9 6 6 14 8"), stl: flat(5, 31) });
  const l = five(flagg, { ...sga, now: { ...sga.now, line: { ...sga.now.line, ast: 8 } } }, daniels); ok(who(l) === "daniels" && STATS[l[0].stat][0] === "reb" && l[0].v === 15 && reason(l[0]) === "His 2nd most this season", "only the man with something rare is listed, and for that");
}
const low = flat(10, 12), W = (gs: number, line: any, usual: number, h: any) => five(M("a", gs, line, usual, h)).length;
ok(W(20, { pts: 30 }, 10, { pts: low }) && !W(17.9, { pts: 30 }, 10, { pts: low }) && !W(20, { pts: 30 }, 21, { pts: low }) && !W(20, { pts: 30 }, 10, { pts: flat(10, 9) }) && !W(20, { pts: 24 }, 10, { pts: low }), "a weak game, one below his usual, too few games before it, or a number that isn't big: left out");
ok(W(20, { pts: 30 }, 10, { pts: [...low, 35, 30] }) && !W(20, { pts: 30 }, 10, { pts: [...low, 35, 31] }) && !W(20, { pts: 30 }, 10, { pts: [...low, 30, 30, 30] }), "one game with more, or two as good, and no further");
{ const [b] = five(M("s", 30, { pts: 36, reb: 18 }, 21, { pts: [...low, 43], reb: [...low, 13] })), [c] = five(M("m", 35, { pts: 39, tpm: 7 }, 18, { pts: [...low, 38], tpm: flat(2, 13) })); ok(STATS[b.stat][0] === "reb" && STATS[c.stat][0] === "pts", "his rarest stat is the reason, and points when two are as rare"); }
{ const w = M("w", 41, { pts: 46, reb: 9 }, 30, { pts: [...low, 50, 48, 47] }), o = M("o", 16, { pts: 47 }, 20, { pts: [...low, 50, 49, 48] }), [a] = five(w), l = five(w, o);
  ok(reason(a) === "The most by anyone" && l.length === 2 && reason(l.find((x) => x.id === "w")!) === "His 4th most this season" && reason(l.find((x) => x.id === "o")!) === "The most by anyone", "45 points always count, with a reason that is true"); ok(!five(M("w", 41, { pts: 46 }, 30, { pts: flat(50, 4) })).length, "not in his first games, when there is nothing to compare with"); }
ok(reason({ v: 7, h: [7, 2] }) === "Ties his most this season" && reason({ v: 8, h: [7, 2], top: true }) === "His most this season", "a tie is called one, and his own season comes before the league's night");
ok(who(five(...[1, 2, 3, 4, 5, 6, 7].map((i) => M(`p${i}`, 20 + i, { pts: 30 }, 10, { pts: low })))) === "p7,p6,p5,p4,p3" && who(five(M("star", 30, { pts: 30 }, 25, { pts: low }), M("bench", 26, { pts: 30 }, 5, { pts: low }))) === "bench,star", "five at most, best first, and a bench player's big night passes a star's");
ok(five(M("half", 20, { pts: 30 }, 30, { pts: low }, 0.5)).length === 1 && !W(20, { pts: 30 }, 30, { pts: low }), "at halftime he is measured against half his usual");
{ const p = { a: STATS.map((_, i) => [0, i, 44, 81]), "4066": STATS.map(() => []) }; ok(JSON.stringify(unpack(JSON.parse(JSON.stringify(pack(p))))) === JSON.stringify(p), "saved small and read back the same, 0 to 81 points"); }
ok([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111].map(nth).join() === "1st,2nd,3rd,4th,11th,12th,13th,21st,22nd,101st,111th", "1st to 111th");
ok(also(box({ pts: 18, reb: 15, ast: 7, stl: 5 }), 1) === "18 points, 7 assists, 5 steals" && also(box({ pts: 18, reb: 15, ast: 7, stl: 5 }), 1, 2) === "18 points, 7 assists" && also(box({ pts: 28, reb: 2, fgm: 10, fga: 20 }), 0) === "10 of 20 shots", "the rest of his line, never his reason again");

(async () => {
  const r = buildReport(JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/game-401910178.json.gz")).toString()), 0); // Utah 127, New York 114, Dec 23 2026
  for (const s of ["home", "away"] as const) { const sum = (k: "stl" | "blk" | "oreb") => r.players.filter((p) => p.side === s).reduce((n, p) => n + p[k], 0); ok(sum("stl") === r.teams![s].stl && sum("blk") === r.teams![s].blk && sum("oreb") <= r.teams![s].oreb && sum("oreb") > 0, `${r[s].abbr}: players' steals and blocks add up to the team's`); }
  const db = new DatabaseSync(":memory:"), stmt = (sql: string, a: any[] = []): any => ({ bind: (...b: any[]) => stmt(sql, b), first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }), run: async () => db.prepare(sql).run(...a) }), env = { DB: { prepare: (s: string) => stmt(s), batch: async (l: any[]) => { for (const s of l) await s.run(); } } } as any;
  for (const q of [...REPORT_DDL, "CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT NOT NULL)", "CREATE TABLE pregame_estimates (event_id TEXT, margin REAL, facts TEXT)", "CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)"]) db.exec(q);
  const put = (id: string, night: string, players: any[], v = REPORT_V) => db.prepare("INSERT OR REPLACE INTO game_reports(event_id,v,status,night,season,phase,home,away,saved_at,facts) VALUES (?,?,'ok',?,'2026-27','regular','A','B',1,?)").run(id, v, night, JSON.stringify({ ...r, id, night, players }));
  const top = [...r.players].sort((a, b) => gameScore(b) - gameScore(a))[0], low = { ...top, pts: 4, fgm: 2, fga: 6, ftm: 0, fta: 0, reb: 2, oreb: 0, ast: 1, stl: 0, blk: 0 };
  for (let i = 1; i <= 10; i++) put(`4019100${10 + i}`, `2026-12-${10 + i}`, [low, { ...low, id: "sat", min: 0 }]);
  put(r.id, r.night, r.players);
  const b = await buildBest(env, "2026-27", "2026-12-24"); ok(b.nights[r.night].length === 1 && b.nights[r.night][0].id === top.id && b.nights[r.night][0].h.length === 10 && b.by[top.id].length === 11 && b.past[top.id][0].join() === [...flat(4), top.pts].join() && !b.by.sat && !b.past.sat, "his earlier games only; a man who sat isn't counted");
  ok((await buildBest(env, "2026-27", r.night)).past[top.id][0].length === 10, "tonight's own games are never among the earlier ones");

  const when = (h: string) => new Date(`2026-12-23T${h}Z`), tick = (d: Date) => bestTick(env, d);
  ok(!(await tick(when("23:04:00"))) && (await tick(when("23:03:00"))) && !(await tick(when("23:08:00"))), "worked out once, then only when something changes");
  ok((await tick(new Date("2026-12-24T23:03:00Z"))) && (await earlier(env, "20261224", new Date("2026-12-24T23:03:00Z")))?.past[top.id][0].length === 11, "again when the day turns, so last night counts as earlier");
  ok((await earlier(env, "20261225", new Date("2026-12-25T23:00:00Z"))) === null, "yesterday's list is never used for tonight");
  put("401910001", "2026-12-11", [low], 16); ok(!(await tick(new Date("2026-12-25T23:03:00Z"))), "waits while games are still saved the old way"); put("401910001", "2026-12-11", [low]);

  const html = await bestOf(env, r.night, [r]);
  ok(html.includes(`href="/game/${r.id}"`) && html.includes(`<b>${top.pts} points</b>`) && html.includes("His most this season") && html.includes("usually 4 points") && (html.match(/<circle/g) ?? []).length === 11 && !/127/.test(html) && !/aria-label="undefined|NaN/.test(html), "a morning row: his reason, the graph of that same stat with its name on it, a dot a game, and no result (his pick)");
  ok((await bestOf(env, "2026-12-01", [])) === "" && (await bestOf(env, `x"') --`, [])) === "", "nothing for a night that isn't worked out");
  const set = (m: number) => { db.exec("DELETE FROM pregame_estimates"); db.prepare("INSERT INTO pregame_estimates VALUES (?,?,?)").run(r.id, m, JSON.stringify({ rating: { home: 5, away: -2 }, lost: { home: 0, away: 0 } })); }, page = () => nightResults(env, r.night);
  put("401910179", r.night, []); set(7.4); db.prepare("INSERT INTO pregame_estimates VALUES ('401910179',-10,?)").run(JSON.stringify({ rating: { home: 5, away: -2 }, lost: { home: 0, away: 0 } }));
  const p = await page(); ok(p.indexOf("Unexpected") >= 0 && p.indexOf("Unexpected") < p.indexOf("Best performances") && p.indexOf("Best performances") < p.indexOf(">Other games<"), "between Unexpected and the rest (his pick)");
  set(-10); const q = await page(); ok(q.indexOf("Best performances") > q.indexOf(">All games<") && q.includes(">All games<") && q.split("Best performances").length === 2, "after the games on a night with no surprise, and once");

  const pid = [...Array(3000).keys()].find((i) => hasPoster(i))!, seen = { by: { [top.id]: flat(5) }, past: { [top.id]: STATS.map(() => flat(2)) }, faces: {} as Record<string, number> }, live = { ...r, state: "in", period: 4, clock: "3:00" } as any, L = bestTonight([live], seen, new Date("2026-12-24T03:00:00Z"));
  ok(/Best so far tonight/.test(L) && /Still playing: /.test(L) && !/Best of his|best game/.test(L), "during a game it says he is still playing");
  ok(/Best so far today/.test(bestTonight([live], seen, new Date("2026-12-23T20:00:00Z"))) && bestTonight([], seen, new Date()) === "" && bestTonight([{ ...live, players: r.players.map(({ stl, ...x }) => x) }], seen, new Date()) === "", "afternoon games, no games, and a report saved the old way");
  { const E = bestTonight([{ ...live, state: "post" }], seen, new Date("2026-12-24T06:30:00Z"), true); ok(/Best performances/.test(E) && !/so far/.test(E), "once the last game is over the list is final"); }
  ok(!L.includes("/f/player-") && L.includes('<svg class="pl"') && bestTonight([live], { ...seen, faces: { [top.id]: pid } }, new Date()).includes(`/f/player-${pid}-`), "a face for a player who has a poster, his team's jersey for one who hasn't");
  ok(/<svg class="pl"[^>]*padding:0/.test(bestTonight([live], { ...seen, faces: { [top.id]: pid } }, new Date())), "a page's own .pl style can't squeeze the face (Last night's 10 px did)");
  { // every row the same height, whatever his season looks like (Daston, Dec 29 2026)
    const tall = (g: number[], me: number) => { const s = seasonDots(g, me, null, "steal"); return { h: /height="(\d+)"/.exec(s)![1], n: (s.match(/<circle/g) ?? []).length, top: Math.min(...[...s.matchAll(/cy="([-\d.]+)" r="3"/g)].map((m) => +m[1])), label: +/class="mt"[^>]* y="([\d.]+)"/.exec(s)![1] }; };
    const all = [tall([1, 5, 9, 14, 20, 3, 3, 3, 3, 3], 30), tall(Array(82).fill(1), 6), tall(Array.from({ length: 82 }, (_, i) => i % 23), 25), tall([7, 7, 2, 2, 0], 7)];
    ok(new Set(all.map((a) => a.h)).size === 1 && all.every((a) => a.top >= 3 && a.label >= 12) && all.map((a) => a.n).join() === "11,83,83,6", "ten games or 82, alike or not: one height, every game a dot, nothing above the row");
    ok(/x="0"[^>]*text-anchor="start">usually 0 steals/.test(seasonDots([0, 0, 1], 5, null, "steal")) && /usually 1 steal</.test(seasonDots([1, 1], 5, null, "steal")), "the words under the line stay on the page, and one is one");
  }
  ok(L.includes(`<strong><a class="toman" href="/player/${top.id}">${top.full}</a></strong>`), "his full name, which opens his page");
  const board = renderBoard([{ ...r, detail: "" }] as any, "20261223", 0, null, new Map(), null, L); ok(board.indexOf("Best so far") > board.indexOf(`/game/${r.id}`), "last on home, under every game");
  console.log(bad ? `${bad} failed` : "bestfive ok"); process.exit(bad ? 1 : 0);
})();
