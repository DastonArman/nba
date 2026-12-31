/** The main things to know on a player's and a team's page: what the rules say about made-up men whose numbers are known, that shooting needs two seasons, and that the cron saves each man's lines once and never shows them under another team. */
import * as fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { headline, insightsTick, linesHtml, playerInsights, readLines, teamInsights, yearsOld, type Him, type League } from "../src/insights";
import { MARK_KEYS, MARKS_V, type SeasonMarks, type TeamMarks } from "../stats/src/seasonmarks";

let n = 0, bad = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { bad++; console.log("FAIL", m, JSON.stringify(x)); } };
const d1 = (db: DatabaseSync): any => { const st = (q: string, a: any[] = []): any => ({ bind: (...b: any[]) => st(q, b), first: async () => db.prepare(q).get(...a) ?? null, all: async () => ({ results: db.prepare(q).all(...a) }), run: async () => ({ meta: { changes: db.prepare(q).run(...a).changes } }) }); return { prepare: (q: string) => st(q) }; };
type Over = Partial<Record<string, [n: number, p: number, r?: number]>>;
const epm = (tot: number, off: number, def: number) => ({ tot: { v: 0, place: tot }, off: { v: 0, place: off }, def: { v: 0, place: def }, of: 256, asOf: "2026-12-29" });
const man = (o: Over = {}, e = epm(120, 120, 120), more = {}) => ({ gp: 30, min: 900, regular: true, pace: 100, epm: e, s: { ...Object.fromEntries(MARK_KEYS.map((k) => [k, [10, 50, 10]])), ...o }, ...more }) as unknown as SeasonMarks;
const L: League = { men: Array.from({ length: 40 }, (_, i) => ({ pid: 1000 + i, pos: i % 3 ? "G" : "C", m: man() })) };
const him = (now: SeasonMarks, was: SeasonMarks | null = null, more: Partial<Him> = {}): Him => ({ pid: 1, pos: "F", age: 26, now, was, from: "", mix: null, mates: [], help: null, rim: null, short: (x) => x, ...more });
const said = (h: Him) => playerInsights(h, L).map((i) => i.title);

(async () => {
  const H = (t: number, o: number, d: number, age = 26) => headline(man({}, epm(t, o, d)), age)?.title;
  ok(H(1, 6, 1, 22) === "The best player in the league" && H(8, 10, 56, 20) === "One of the ten best players in the league at 20" && H(2, 1, 104, 38) === "One of the five best players in the league, still, at 38", "the best, and an age worth saying");
  ok(H(78, 223, 5) === "He’s on the floor for his defense" && H(30, 17, 184) === "Helps on offense, gives some back on defense" && H(251, 211, 251, 20) === "Still learning at 20" && H(232, 253, 54) === "A rough season so far" && H(142, 146, 128) === "About average at both ends", "everyone else gets a true line");
  ok(H(212, 208, 157) === "Below average on offense" && H(193, 156, 198) === "Below average on defense" && H(216, 187, 186) === "Below average at both ends" && H(165, 160, 150) === "About average at both ends", "the bottom third is never about average (Jalen Green, Dec 31 2026)");
  ok(headline(man({}, undefined, { regular: false }), 25) === null && playerInsights(him(man({}, undefined, { regular: false })), L).length === 0, "without regular minutes nothing is said");
  { const B = (pts: [number, number], ts: number, t: number, o: number, d: number, age = 26) => headline(man({ pts, ts: [55, ts] }, epm(t, o, d)), age)?.title; // real men, Dec 30 2026
    ok(B([24.6, 90], 8, 244, 171, 253, 20) === "Scores a lot, but misses a lot and struggles on defense" && B([19.2, 80], 85, 162, 71, 250) === "Scores a lot, but struggles on defense" && B([19.9, 78], 31, 131, 117, 149) === "Scores a lot, but misses a lot", "a big scorer who ranks low: Acuff, LaVine, Jaylen Brown");
    ok(!/Scores a lot/.test([B([10.8, 78], 80, 214, 112, 249), B([14.5, 75], 72, 54, 44, 126), B([19.7, 80], 35, 159, 136, 165)].join()), "not ten points a game off the bench, not a man who ranks well, not one with neither reason"); }
  const hot = { tp: [44, 95] as [number, number] }, cold = { tp: [28, 5] as [number, number] };
  ok(!said(him(man(hot))).includes("You can’t leave him open") && !said(him(man(hot), man(cold))).includes("You can’t leave him open") && said(him(man(hot), man(hot))).includes("You can’t leave him open"), "one hot season isn't a shooter, two are");
  ok(!said(him(man(cold), man())).some((t) => /three isn/.test(t)) && said(him(man(cold), man(cold))).some((t) => /three isn/.test(t)), "nor is one cold one a problem");
  const more = playerInsights(him(man({ pts: [28, 97, 28] }), man({ pts: [21, 80, 21] }), { from: "Bulls" }), L).find((i) => i.family === "new"); ok(more?.title === "Scoring much more than last season" && more.under === "28 points a game, 21 last season with the Bulls", "a real change, and his old team", more);
  // his rate and his average can go opposite ways. Tre Jones on Dec 29 2026: 22.2 points per 75 possessions for 18 last season, but 12.6 a game for 14.1 (the minutes here are made up)
  { const x = (now: [number, number, number], nm: number, was: [number, number, number], wm: number) => playerInsights(him(man({ pts: now, min: [nm, 50] }), man({ pts: was, min: [wm, 50] })), L).find((i) => i.family === "new");
    const up = x([12.6, 70, 22.2], 24, [14.1, 75, 18], 32), down = x([27.2, 97, 30.4], 36, [27.6, 98, 35], 31);
    ok(up?.title === "Scoring much more than last season" && up.under === "13 points in 24 minutes a game, 14 in 32 last season" && down?.title === "Scoring much less than last season" && down.under === "27 points in 36 minutes a game, 28 in 31 last season", "a change in his rate that his average doesn't show comes with his minutes", [up, down]); }
  ok(!playerInsights(him(man({ pts: [23, 85, 23] }), man({ pts: [21, 80, 21] })), L).some((i) => i.family === "new"), "2 points more is within luck");
  const all = playerInsights(him(man({ pts: [30, 99, 30], ts: [48, 5], tp: [25, 3], ft: [50, 3], fta: [9, 98, 9], load: [60, 99], tov: [20, 4, 20], ast: [9, 98, 9], reb: [12, 98, 12], stl: [2, 97, 2], blk: [2, 97, 2] }, epm(3, 2, 90)), man({ pts: [30, 99, 30], ts: [48, 5], tp: [25, 3], ft: [50, 3] })), L);
  ok(all.length === 4 && all[0].family === "level" && new Set(all.map((i) => i.family)).size === 4 && all.filter((i) => !i.good).length <= 1, "four at most, no topic twice, one bad thing at most", all);
  ok(yearsOld("2006-12-21", new Date("2026-12-30T12:00:00Z")) === 20 && yearsOld("2006-12-31", new Date("2026-12-30T12:00:00Z")) === 19 && yearsOld(null, new Date()) === null, "his age today");

  // teams: Dec 28 2026
  const T = (o: Record<string, [number, number]>) => ({ gp: 32, of: 30, s: o }) as unknown as TeamMarks, rank = (place: number, byRecord: number, off: number, def: number, moved = 0) => ({ place, byRecord, off, def, moved });
  const tor = teamInsights({ now: T({ off: [113, 18], def: [114, 16], shots100: [105, 1], ts: [54, 30], ots: [60, 30], otov: [16, 1] }), was: null, rank: rank(19, 22, 18, 16), fast: null, half: null }); ok(tor.map((i) => i.title).join("|") === "Average at both ends|They get by on extra shots, not good shooting|Opponents shoot well against them|They force turnovers", "the Raptors", tor);
  const lal = teamInsights({ now: T({ off: [118, 3], def: [113, 11] }), was: T({ off: [118, 9], def: [113, 15] }), rank: rank(8, 2, 3, 11), fast: null, half: null }); ok(lal[0].title === "Good at both ends" && lal[1].title === "Not as good as their record" && lal[1].under === "2nd by wins and losses, 8th by how they’ve played", "the Lakers", lal);
  ok(teamInsights({ now: T({ off: [113, 23], def: [110, 5] }), was: null, rank: rank(12, 20, 23, 5), fast: null, half: null })[0].title === "The defense is ahead of the offense", "a losing team doesn't \"win with defense\"");
  // both ends by name when they differ (his pick, Dec 31 2026): #13 to #18 is average
  const ends = (o: number, d: number) => teamInsights({ now: T({ off: [113, o], def: [113, d] }), was: null, rank: rank(10, 10, o, d), fast: null, half: null })[0].title;
  ok(ends(14, 7) === "Good defense, average offense" && ends(3, 15) === "Good offense, average defense" && ends(17, 12) === "Good defense, average offense" && ends(17, 21) === "Average offense, below average defense" && ends(12, 19) === "Good offense, below average defense", "one end good and the other not", [ends(14, 7), ends(3, 15), ends(17, 12), ends(17, 21), ends(12, 19)]);
  ok(ends(14, 14) === "Average at both ends" && ends(12, 9) === "Good at both ends" && ends(20, 23) === "Below average at both ends" && ends(2, 8) === "Great at both ends" && ends(4, 17) === "They win with offense", "alike at both ends, or far apart, as before", [ends(14, 14), ends(12, 9), ends(20, 23), ends(2, 8), ends(4, 17)]);
  for (let o = 1; o <= 30; o++) for (let d = 1; d <= 30; d++) { const t = ends(o, d); if (/^Good at both/.test(t) && Math.max(o, d) > 12) ok(false, "good at both ends is never an average end", [o, d, t]); }
  ok(!teamInsights({ now: T({ off: [113, 14], def: [110, 14] }), was: T({ off: [113, 22], def: [110, 14] }), rank: rank(14, 14, 14, 14, 2.4), fast: null, half: null }).some((i) => ["year", "moved"].includes(i.family)), "small moves aren't news");

  // the cron
  const s = new DatabaseSync(":memory:"), k = new DatabaseSync(":memory:"); for (const m of fs.readdirSync("stats/migrations").sort()) s.exec(fs.readFileSync("stats/migrations/" + m, "utf8")); k.exec("CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT)"); s.exec("PRAGMA foreign_keys=OFF");
  for (const [id, a, name] of [[6, "DAL", "Dallas Mavericks"], [4, "CHI", "Chicago Bulls"]] as const) s.prepare("INSERT INTO teams(team_id, espn_id, abbr, name, updated_at) VALUES (?,?,?,?,'x')").run(id, String(id), a, name);
  s.exec("INSERT INTO players(player_id,name,name_norm,espn_id,team_espn_id,active,position,birth_date,updated_at) VALUES (1,'Ann O''Neal','x','77','6',1,'F','2000-01-01','x'),(2,'Bench Man','y','78','6',1,'G',NULL,'x'); INSERT INTO player_teams VALUES (1,'2025-26',4,60,2000)");
  const mark = (y: string, id: number, from: string, d: unknown) => s.prepare("INSERT INTO season_marks(season, player_id, made_from, data) VALUES (?,?,?,?)").run(y, id, from, JSON.stringify(d));
  mark("2026-27", 0, `${MARKS_V}/9`, {}); mark("2025-26", 0, `${MARKS_V}/8`, {}); mark("2026-27", 1, "x", man({ pts: [28, 97, 28] })); mark("2025-26", 1, "x", man({ pts: [21, 80, 21] })); mark("2026-27", 2, "x", man({}, undefined, { regular: false }));
  s.prepare("INSERT INTO stat_latest(source,dataset,season,phase,split,entity_kind,entity_id,vals,row_hash,snapshot_id) VALUES ('pbpstats','totals','2026-27','regular','player','player',1,?,'h',1)").run(JSON.stringify({ AtRimFGA: 10, FG2A: 30, FG3A: 70 }));
  const env = { DB: d1(k), STATS_DB: d1(s) } as any, at = new Date("2026-12-30T15:19:00Z");
  ok(await insightsTick(env, new Date("2026-12-30T15:20:00Z")) === "" && await insightsTick(env, at) === "built" && await insightsTick(env, at) === "", "saved once, on its minute");
  const l = await readLines(env, "77", "6", at); ok(l.some(([t, u]) => t === "Scoring much more than last season" && u.endsWith("with the Bulls")) && l.some(([t, u]) => t.startsWith("Almost everything") && u === "70% of his shots") && !l.some(([t]) => t === "About average at both ends"), "his lines, without the one the page works out", l);
  ok((await readLines(env, "78", "6", at)).length === 0 && (await readLines(env, "77", "4", at)).length === 0 && (await readLines(env, "77", "6", new Date("2027-11-20T15:00:00Z"))).length === 0, "none for a man without minutes, under another team or next season");
  s.exec("UPDATE players SET team_espn_id = '4' WHERE player_id = 1"); ok(await insightsTick(env, at) === "built" && (await readLines(env, "77", "4", at)).length > 0, "a trade renews them");
  ok(linesHtml([]) === "" && linesHtml([["A <b>", "x"]]).includes("A &lt;b&gt;"), "nothing to say draws nothing");
  console.log(`insights: ${n} checks ${bad ? `, ${bad} FAILED` : "passed"}`); if (bad) process.exit(1);
})();
