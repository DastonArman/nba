// Percentiles and places by season (src/seasonmarks.ts). Made-up players with real payload shapes; Cooper Flagg's and Detroit's counts are real, through Dec 27 2026.
import { readFileSync } from "node:fs";
import { makeDb } from "./d1shim";
import { MARK_KEYS, marksOf, placeAmong, rateOf, REGULARS, runSeasonMarks, runTeamMarks, teamMarksOf, type Row, type SeasonMarks, type TeamMarks } from "../src/seasonmarks";
import { DERIVED } from "../src/derive";
import { fillPastTeams, PAST_TEAMS } from "../src/team";
let fails = 0; const ok = (c: any, m: string, more?: unknown) => { console.log((c ? "PASS " : "FAIL ") + m + (c || more === undefined ? "" : " " + JSON.stringify(more))); if (!c) fails++; };

const FLAGG = { Minutes: 1025, GamesPlayed: 29, OffPoss: 2112, Points: 801, FtPoints: 229, FTA: 261, FG2M: 220, FG2A: 389, FG3M: 44, FG3A: 152, AtRimFGM: 115, AtRimFGA: 154, ShortMidRangeFGM: 82, ShortMidRangeFGA: 166, LongMidRangeFGM: 23, LongMidRangeFGA: 69, Assists: 237, PtsUnassisted2s: 270, PtsUnassisted3s: 30, Rebounds: 200, OffRebounds: 41, DefRebounds: 159, Steals: 60, Blocks: 30, Turnovers: 106 };
type C = typeof FLAGG;
const man = (i: number, o: Partial<C> = {}): C => ({ ...FLAGG, Minutes: 700, GamesPlayed: 30, OffPoss: 1450, Points: 200 + 4 * i, FTA: 60 + i, FtPoints: 50 + (i % 9), FG3A: 100, FG3M: 25 + (i % 20), Assists: 40 + i, Turnovers: 20 + (i % 40), ...o });
const rows: Row[] = [{ id: 1, c: FLAGG, epm: { tot: 5.94, off: 4.75, def: 1.19 } }, ...Array.from({ length: 80 }, (_, i) => ({ id: 100 + i, c: man(i), epm: { tot: i / 20 - 2, off: i / 20 - 2, def: 2 - i / 20 } })), { id: 900, c: man(0, { Minutes: 90, GamesPlayed: 12, OffPoss: 190, Points: 90 }), epm: { tot: 9, off: 9, def: 9 } }, { id: 901, c: man(3, { FG3A: 20, FG3M: 15 }) }];
const M = marksOf(rows, "2026-12-28"), f = M.players.get(1)!;
ok(f.s.pts![0] === 27.6 && f.s.ts![0] === 61.1 && f.s.reb![0] === 6.9 && f.s.ast![0] === 8.2 && f.s.tov![0] === 3.7 && f.s.min![0] === 35.3, "his average a game is kept", f.s);
ok(f.s.pts![2] === 28.4 && f.s.ast![2] === 8.4 && f.s.tov![2] === 9.4 && f.s.ts!.length === 2 && rateOf("pts", f.s.pts!) === 28.4 && rateOf("ts", f.s.ts!) === 61.1 && rateOf("pts", [27.6, 99]) === null, "beside it his rate: per 75 possessions, turnovers as a share of the plays he runs, and never the average in its place", f.s);
// offensive load: checked by hand from Flagg's counts; Ask is given the same two numbers as his page; a passer with the same shots and turnovers looks more careful, which the old rate missed
{ const ask = (k: string, c: C) => DERIVED.find((d) => d.key === k)!.calc(c)!, t = marksOf([...rows.slice(1), { id: 1, c: FLAGG }, { id: 2, c: { ...FLAGG, Assists: 100 } }]).players, a = t.get(1)!.s, b = t.get(2)!.s;
  ok(f.s.load![0] === 53.4 && f.s.made![2] === 9.4 && f.s.load!.length === 2 && Math.abs(ask("load_pct", FLAGG) - f.s.load![0]) < 0.06 && Math.abs(ask("tov_pct", FLAGG) - f.s.tov![2]!) < 0.06, "his load, the shots he creates, and Ask agrees", [f.s.load, f.s.made, f.s.tov, ask("load_pct", FLAGG), ask("tov_pct", FLAGG)]);
  ok(a.tov![2]! < b.tov![2]! && a.load![0] > b.load![0] && a.tov![0] === b.tov![0], "passing counts as running a play", [a.tov, b.tov]); }
{ const all = [...M.players.values()].filter((p) => p.regular), bad = MARK_KEYS.filter((k) => { const v = all.map((p) => p.s[k]).filter((m) => m && m[1] !== null).map((m) => [rateOf(k, m!)!, k === "tov" ? 100 - m![1]! : m![1]!]).sort((a, b) => a[0] - b[0] || a[1] - b[1]); return v.some((m, i) => i && m[0] > v[i - 1][0] && m[1] < v[i - 1][1]); }); ok(!bad.length, "a higher number never has a lower percentile (18 points a game stood over 20, Dec 29 2026)", bad); }
ok(f.s.pts![1] === 99 && MARK_KEYS.every((k) => { const p = f.s[k]?.[1]; return p == null || (p >= 1 && p <= 99); }), "a percentile runs from 1 to 99");
ok(f.epm!.tot.place === 1 && f.epm!.tot.v === 5.9 && f.epm!.def.place === 18 && f.epm!.of === 81 && f.epm!.asOf === "2026-12-28", "his EPM and his place in it, among the regulars", f.epm);
const few = M.players.get(900)!; ok(!few.regular && few.s.pts![0] === 7.5 && few.s.pts![1] === null && !few.epm, "too few minutes: his averages, no percentile and no place", few);
ok(M.players.get(901)!.s.tp![0] === 75 && M.players.get(901)!.s.tp![1] === null && M.players.get(901)!.s.pts![1] !== null, "too few threes: no percentile for how well he shoots them, the rest stands");
// a star who has the ball all night against a big man who never does: per game he turns it over most, per play he is careful
const careful = marksOf([...rows.slice(1, 81).map((r) => ({ ...r, c: { ...r.c, Turnovers: 75 } })), { id: 1, c: { ...FLAGG, Turnovers: 80 } }]).players.get(1)!; ok(careful.s.tov![0] > 2 && careful.s.tov![1] === 99, "turnovers are ranked for each play, and few is good", careful.s.tov);
ok(placeAmong(M.cuts, "pts", 60) === 99 && placeAmong(M.cuts, "pts", 0) === 1 && Math.abs(placeAmong(M.cuts, "pts", (75 * (200 + 4 * 40)) / 1450)! - 50) <= 3 && placeAmong(M.cuts, "tov", 0)! === 99, "a stretch of games is placed among this season's regulars");
ok(marksOf(rows.slice(0, REGULARS - 5)).players.get(1)!.s.pts![1] === null, "the first weeks of a season: no percentiles yet");

/* the jobs */
const db = makeDb(["0001_init", "0013_season_marks"].map((n) => readFileSync(`migrations/${n}.sql`, "utf8")).join("\n")), all = (q: string) => db.raw.prepare(q).all() as any[];
let snap = 0; const shot = (source: string, dataset: string, season: string) => { db.raw.prepare("INSERT INTO snapshots(snapshot_id,source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES (?,?,?,?,'regular','player','2026-12-28','x','u',1,'ok')").run(++snap, source, dataset, season); return snap; };
const put = (source: string, dataset: string, season: string, split: string, kind: string, id: number, v: unknown, s: number) => db.raw.prepare("INSERT OR REPLACE INTO stat_latest(source,dataset,season,phase,split,entity_kind,entity_id,vals,row_hash,snapshot_id) VALUES (?,?,?,'regular',?,?,?,?,'h',?)").run(source, dataset, season, split, kind, id, JSON.stringify(v), s);
const save = (season: string) => { const s = shot("pbpstats", "totals", season); for (const r of rows) put("pbpstats", "totals", season, "player", "player", r.id, r.c, s); };
save("2025-26"); save("2026-27"); { const s = shot("dunksandthrees", "epm", "2026-27"); for (const r of rows) if (r.epm) put("dunksandthrees", "epm", "2026-27", "player", "player", r.id, r.epm, s); }
ok((await runSeasonMarks({ DB: db })).seasons.join() === "2026-27,2025-26" && (await runSeasonMarks({ DB: db })).seasons.length === 0, "each season is worked out once");
const mine = all("SELECT season, data FROM season_marks WHERE player_id = 1 ORDER BY season").map((r) => [r.season, JSON.parse(r.data) as SeasonMarks] as const);
ok(mine.length === 2 && !mine[0][1].epm && mine[1][1].epm!.tot.place === 1 && JSON.stringify(mine[1][1]) === JSON.stringify(f), "his rows say what the pure function says, with EPM for this season only");
ok(all("SELECT data FROM season_marks WHERE player_id = 0 AND season = '2026-27'")[0].data === JSON.stringify(M.cuts), "the cuts are kept beside them");
save("2026-27"); ok((await runSeasonMarks({ DB: db })).seasons.join() === "2026-27", "new totals: only that season again");

const DET = { GamesPlayed: 32, OffPoss: 3200, DefPoss: 3200, Points: 3670, OpponentPoints: 3570, FG2A: 1700, FG2M: 950, FG3A: 1100, FG3M: 400, FTA: 700, Turnovers: 420, OffRebounds: 330, DefRebounds: 1000, AtRimFGA: 900, AtRimFGM: 580, ShortMidRangeFGA: 500, ShortMidRangeFGM: 230, LongMidRangeFGA: 300, LongMidRangeFGM: 130, Assists: 850, Blocks: 170 };
const team = (i: number) => ({ ...DET, Points: DET.Points - 10 * i, OpponentPoints: DET.OpponentPoints + 5 * i, Assists: 850 - i, PtsAssisted2s: 1000 - 5 * i, PtsAssisted3s: 1000 });
const own = new Map(Array.from({ length: 30 }, (_, i) => [i + 1, team(i)])), opp = new Map(Array.from({ length: 30 }, (_, i) => [i + 1, { ...DET, Points: team(i).OpponentPoints, Turnovers: 420 - i }])), tm = teamMarksOf(own, opp);
ok(tm.get(1)!.s.off![1] === 1 && tm.get(1)!.s.off![0] === 114.7 && tm.get(30)!.s.def![1] === 30 && tm.get(3)!.s.otov![1] === 3 && tm.get(2)!.s.ast![1] === 2 && tm.get(1)!.s.ast![0] === 64.5 && tm.get(1)!.of === 30, "each team's places, 1 = best", tm.get(1));
for (const [id, v] of own) put("pbpstats", "team_totals", "2026-27", "team", "team", id, v, 50); for (const [id, v] of opp) put("pbpstats", "team_totals", "2026-27", "opponent", "team", id, v, 50);
for (let i = 1; i <= 30; i++) db.raw.prepare("INSERT INTO teams(team_id,espn_id,nba_id,abbr,name,updated_at) VALUES(?,?,?,?,?,'x')").run(i, String(i), "T" + i, "A" + i, "Team " + i);
let asked = 0; const get = async (u: string) => { asked++; const M = /Type=Opponent/.test(u) ? opp : own; return { multi_row_table_data: [...M].map(([id, v]) => ({ TeamId: "T" + id, TeamAbbreviation: "A" + id, Name: "x", ...v })) }; };
const F = await fillPastTeams({ DB: db }, get, ["2023-24", "2024-25", "2025-26"], 2, 0, new Date("2026-12-29T12:00:00Z")) as any[];
ok(asked === 4 && F.map((x) => x.season).join() === "2025-26,2024-25" && F.every((x) => x.ok), "two requests for each past season, newest first", F);
ok(!all("SELECT 1 FROM snapshots WHERE dataset='team_totals'").length && all(`SELECT COUNT(*) n FROM snapshots WHERE dataset='${PAST_TEAMS}' AND status='ok'`)[0].n === 4, "past seasons never look like a fresh read of this one");
await fillPastTeams({ DB: db }, get, ["2023-24", "2024-25", "2025-26"], 5, 0, new Date("2026-12-29T12:00:00Z")); ok(asked === 6 && (await fillPastTeams({ DB: db }, get, ["2023-24", "2024-25", "2025-26"], 5, 0)).length === 0, "a saved season is not asked for again");
const down = async () => { asked++; throw new Error("down"); }; for (let i = 0; i < 5; i++) await fillPastTeams({ DB: db }, down, ["2022-23"], 5, 0, new Date("2026-12-29T12:00:00Z")); ok(asked === 9, "three failures in a day: wait for tomorrow", asked);
ok((await runTeamMarks({ DB: db })).seasons.join() === "2026-27,2025-26,2024-25,2023-24" && (await runTeamMarks({ DB: db })).seasons.length === 0, "each team season is worked out once");
ok(JSON.stringify(JSON.parse(all("SELECT data FROM team_marks WHERE team_id = 1 AND season = '2026-27'")[0].data) as TeamMarks) === JSON.stringify(tm.get(1)), "a team's row says what the pure function says");
console.log(fails ? fails + " FAILED" : "ALL PASS"); if (fails) process.exit(1);
