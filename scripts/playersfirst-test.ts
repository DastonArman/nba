/** The unseen test of players-first team strength (src/playersfirst.ts): the sums, who counts tonight, the closing line, and the one look at 300 games. Run: npm run test:playersfirst */
import { DatabaseSync } from "node:sqlite";
import * as fs from "fs";
import { floorRating, judgeTrial, lineOf, loadTrial, saveTrial, teamTerms, trialMargin, trialTick, TRIAL_GAMES } from "../src/playersfirst";
import type { RatedGame } from "../src/teamrating";

let fails = 0, n = 0;
const ok = (c: unknown, msg: string, more?: unknown) => { n++; if (!c) { fails++; console.log("FAIL", msg, more === undefined ? "" : JSON.stringify(more)); } };
const near = (a: number, b: number, e = 1e-9) => Math.abs(a - b) < e;
function d1(db: DatabaseSync): any {
  const stmt = (sql: string, args: unknown[] = []) => ({
    bind: (...a: unknown[]) => stmt(sql, a), first: async () => db.prepare(sql).get(...(args as any[])) ?? null, all: async () => ({ results: db.prepare(sql).all(...(args as any[])) }),
    run: async () => { const r = db.prepare(sql).run(...(args as any[])); return { meta: { changes: r.changes } }; },
  });
  return { prepare: (sql: string) => stmt(sql), batch: async (s: any[]) => Promise.all(s.map((x) => x.run())) };
}
(async () => {
  // the players' sum
  const men = (k: number, min: number, rating: number) => Array.from({ length: k }, () => ({ min, rating }));
  ok(near(floorRating(men(9, 25, 2)), 10), "nine +2 men share 240 minutes: five on the floor, +10");
  ok(near(floorRating([...men(9, 25, 0), { min: 5, rating: 50 }]), 0), "only the top nine by minutes count");
  ok(near(floorRating([{ min: 48, rating: 6 }, ...men(8, 10, 0)]), 6 * 40 / 48), "nobody gets more than 40 minutes");
  ok(near(floorRating(men(5, 30, 1)), 5) && floorRating([]) === 0 && floorRating([{ min: 0, rating: 9 }]) === 0, "five men alone, and nobody at all, don't break it");

  // the team term
  const mins = (b: number) => new Map(Array.from({ length: 9 }, (_, i) => [b + i, 26] as [number, number])), day = (i: number) => new Date(Date.UTC(2026, 9, 21 + 2 * i)).toISOString().slice(0, 10);
  const gm = (i: number, home: string, away: string, margin: number): RatedGame => ({ night: day(i), home, away, margin, mins: { home: mins(home.charCodeAt(0) * 100), away: mins(away.charCodeAt(0) * 100) } });
  const pairs = (m: number) => Array.from({ length: 20 }, (_, i) => (i % 2 ? gm(i, "A", "B", m + 2) : gm(i, "B", "A", 2 - m)));
  const flat = teamTerms(pairs(10), () => 0, new Map()), a = flat.team.get("A")!;
  ok(a > 1 && a < 2 && near(a, -flat.team.get("B")!) && near(flat.home, 2), "players all average, A ten better: the team term takes up a little, held close to zero", { a, home: flat.home });
  const known = teamTerms(pairs(7), (p) => (p < 6600 ? 2 : 0), new Map());
  ok(near(known.team.get("A")!, 0), "a team exactly as good as its players say has no team term", known.team.get("A"));
  const asked: string[] = []; teamTerms([gm(0, "A", "B", 0), gm(3, "A", "B", 0)], (_, night) => (asked.push(night), 0), new Map());
  ok([...new Set(asked)].join() === `${day(0)},${day(3)}`, "each game asks for the ratings of its own night");
  ok(near(flat.minutes(6500), (20 * 26 + 5 * 12) / 25) && near(teamTerms([], () => 0, new Map([[1, 30]])).minutes(1), 30), "expected minutes: this season's, with five games of last season's mixed in");
  const noBox = teamTerms([...pairs(10), { ...gm(25, "A", "B", 60), mins: { home: new Map(), away: new Map() } }], () => 0, new Map());
  ok(near(noBox.team.get("A")!, a), "a score with no box score yet is left out");

  // the closing line
  const book = (name: string, spread: unknown) => ({ provider: { name }, spread });
  ok(lineOf({ pickcenter: [book("DraftKings", -5.5), book("ESPN BET", -6.5), book("X", -6), book("DraftKings - Live Odds", 12)] })?.line === 6, "the middle book, home favored is a plus, live odds left out");
  ok(lineOf({ pickcenter: [book("X", 3), book("Y", 4)] })?.line === -3.5 && lineOf({ pickcenter: [book("X", null)] }) === null && lineOf({}) === null, "two books are averaged; no number is no line");

  // the one look
  const row = (night: string, margin: number, today: number) => ({ night, margin, today, line: 0, final: 5 });
  const j = judgeTrial([row("a", 1, 3), row("a", 1, 3), row("b", 1, 2), row("b", 2, 3)]);
  ok(near(j.from_line.d, -6) && near(j.from_line.se, 2) && j.pass && near(j.line_miss, 5), "squared gap by game, standard error by night", j);
  ok(!judgeTrial([row("a", 1, 3), row("b", 3, 1)]).pass, "a draw doesn't pass");

  // tonight, out of the database
  const stats = new DatabaseSync(":memory:"), kb = new DatabaseSync(":memory:");
  for (const f of fs.readdirSync("stats/migrations").sort()) stats.exec(fs.readFileSync("stats/migrations/" + f, "utf8"));
  kb.exec("CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE game_reports (event_id TEXT PRIMARY KEY, night TEXT, season TEXT, phase TEXT, home TEXT, away TEXT, home_score INT, away_score INT, status TEXT, facts TEXT)");
  const snap = (src: string, ds: string, split: string, d: string) => Number(stats.prepare("INSERT INTO snapshots(source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES (?,?,'2026-27',?,?,?,'x','u',1,'ok') RETURNING snapshot_id").get(src, ds, src === "espn" ? "regular-season" : "regular", split, d)!.snapshot_id);
  const put = (sid: number, pid: number, v: object) => stats.prepare("INSERT INTO stat_rows(snapshot_id,entity_kind,entity_id,vals,row_hash) VALUES (?,'player',?,?,'h')").run(sid, pid, JSON.stringify(v));
  for (const t of [1, 2]) stats.exec(`INSERT INTO teams(team_id,espn_id,abbr,name,updated_at) VALUES (${t},'${t}','T${t}','x','x')`);
  for (const t of [1, 2]) for (let i = 0; i < 10; i++) stats.exec(`INSERT INTO players(player_id,name,name_norm,espn_id,team_espn_id,active,updated_at) VALUES (${t * 100 + i},'P${t * 100 + i}','p','e${t * 100 + i}','${t}',1,'x')`);
  const e1 = snap("dunksandthrees", "epm", "all", "2026-12-10"), e2 = snap("dunksandthrees", "epm", "all", "2026-12-20");
  for (const t of [1, 2]) for (let i = 0; i < 9; i++) { put(e1, t * 100 + i, { tot: 0 }); const v = JSON.stringify({ tot: t === 1 && i === 0 ? 8 : 0 }); put(e2, t * 100 + i, JSON.parse(v)); stats.prepare("INSERT INTO stat_latest(source,dataset,season,phase,split,entity_kind,entity_id,vals,row_hash,snapshot_id) VALUES ('dunksandthrees','epm','2026-27','regular','all','player',?,?,'h',?)").run(t * 100 + i, v, e2); }
  ["2026-12-12", "2026-12-14", "2026-12-16", "2026-12-18"].forEach((d, k) => {
    kb.exec(`INSERT INTO game_reports VALUES ('g${k}','${d}','2026-27','regular','T1','T2',102,100,'ok','{}')`); const s = snap("espn", "boxscore", `g${k}`, d);
    for (const t of [1, 2]) for (let i = 0; i < 9; i++) put(s, t * 100 + i, { MIN: i ? 25 : 40 }); // the tenth man never plays
  });
  const q = (db: DatabaseSync) => async (sql: string, b: unknown[] = []) => db.prepare(sql).all(...(b as any[])) as any[], now = new Date("2026-12-20T20:00:00Z"), load = () => loadTrial(q(stats), q(kb), { season: "2026-27", prev: "2025-26" }, now);
  const paper: any = { v: 3, margin: 4.2, sides: { home: { b2b: false }, away: { b2b: false } } }, full = await load(), m0 = trialMargin(full, "1", "2", paper);
  ok(full.men.get("1")!.length === 9 && !full.men.get("1")!.some((m) => m.pid === 109), "a healthy man who never plays isn't in tonight's nine");
  ok(near(full.strength.team.get("1")!, 0) && m0.home.players > 5 && near(m0.margin, 0.7 * m0.home.players + 2, 1e-6), "old games use the ratings of their night; tonight uses today's", m0);
  const b2b = trialMargin(full, "1", "2", { ...paper, sides: { home: { b2b: true }, away: { b2b: false } } }); ok(near(m0.margin - b2b.margin, 1.5), "a second night in a row costs what it costs today");
  const hurt = (c: string) => stats.prepare("INSERT OR REPLACE INTO injury_latest(player_id,status,reported_at,short_comment,row_hash,first_seen,last_seen) VALUES (100,'Out','2026-12-20T17:00:00Z',?,'h','x','x')").run(c);
  hurt("P100 (knee) is out for Sunday's game."); const out = trialMargin(await load(), "1", "2", paper);
  hurt("P100 (knee) is listed as questionable for Sunday's game."); const maybe = trialMargin(await load(), "1", "2", paper);
  ok(near(out.home.players, 0) && maybe.margin > out.margin + 1 && maybe.margin < m0.margin - 1, "out takes him off, questionable lands between", [m0.margin, maybe.margin, out.margin]);
  stats.exec("DELETE FROM injury_latest; INSERT INTO injury_history(player_id,kind,seen_at) VALUES (109,'cleared','2026-12-19T20:00:00Z')");
  ok((await load()).men.get("1")!.some((m) => m.pid === 109), "a man who just came off the injury report counts again");
  let threw = false; try { trialMargin(full, "1", "9", paper); } catch { threw = true; } ok(threw, "a team we know nothing about saves nothing");

  // saved, lined after the game, counted, and judged only at 300
  const env: any = { DB: d1(kb), STATS_DB: d1(stats) }, game = { id: "900", night: "2026-12-20", tip: "2026-12-21T00:00Z", home: { id: "1", abbr: "T1" }, away: { id: "2", abbr: "T2" } };
  await saveTrial(env, full, game, paper, now);
  const saved = () => kb.prepare("SELECT * FROM strength_trial WHERE event_id='900'").get() as any, rep = () => JSON.parse((kb.prepare("SELECT value FROM kb_report WHERE key='trial:players-first'").get() as any).value);
  ok(saved().today === 4.2 && saved().line === null && Math.abs(saved().margin - m0.margin) < 0.01 && JSON.parse(saved().facts).home.men[0][0] === "P100", "both margins are saved side by side, before any line");
  let calls = 0; const odds = (async () => { calls++; return new Response(JSON.stringify({ pickcenter: [book("DraftKings", -7)] })); }) as unknown as typeof fetch;
  await trialTick(env, new Date("2026-12-21T02:27:00Z"), odds); ok(calls === 0 && saved().line === null, "no line is read while the game can still be going");
  kb.exec("INSERT INTO game_reports VALUES ('900','2026-12-20','2026-27','regular','T1','T2',110,100,'ok','{}')");
  await trialTick(env, new Date("2026-12-21T05:27:00Z"), odds); ok(saved().line === 7 && rep().games === 1 && !rep().result, "the line is saved after the game, and only the count is kept", rep());
  await trialTick(env, new Date("2026-12-21T06:27:00Z"), odds); ok(calls === 1, "a saved line isn't asked for again");
  ok((await trialTick(env, new Date("2026-12-21T06:28:00Z"), odds)) === null, "once an hour");
  for (let i = 0; i < TRIAL_GAMES + 5; i++) { // the last five would change the result
    const d = new Date(Date.UTC(2026, 11, 21 + Math.floor(i / 10))).toISOString().slice(0, 10), bad = i >= TRIAL_GAMES;
    kb.prepare("INSERT INTO strength_trial VALUES (?,?,?,'T1','T2',1,?,?,3,'{}','x',0,1,'x')").run(`x${i}`, d, `${d}T23:${String(i % 60).padStart(2, "0")}Z`, bad ? 90 : 1, bad ? 0 : 3); kb.prepare("INSERT INTO game_reports VALUES (?,?,'2026-27','regular','T1','T2',101,100,'ok','{}')").run(`x${i}`, d);
  }
  await trialTick(env, new Date("2027-01-25T05:27:00Z"), odds); ok(rep().result?.games === 300 && rep().result.pass && rep().result.from_line.players_first < 2, "at 300 it is judged once, on the first 300 only", rep());
  console.log(`${n - fails} of ${n} passed`); process.exit(fails ? 1 : 0);
})();
