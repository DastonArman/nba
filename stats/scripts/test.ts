import { readFileSync } from "node:fs";
import { makeDb } from "./d1shim";
import { runEspn } from "../src/index";
import { resolvePlayer } from "../src/registry";
import { normName } from "../src/norm";
import { runInjuries } from "../src/injuries";
import { runBoxscores } from "../src/boxscore";
import { etDate, currentSeason, seasonRange } from "../src/index";
import { runPbpPlayers, KEEP } from "../src/pbpstats";
import { runEpm, parseEpm } from "../src/epm";
import { runDarko, parseDarko, DARKO_KEYS } from "../src/darko";
import { queryPlayer, queryHistory, pctRank, qualifiedIds, disagreement } from "../src/query";
import { queryStats, QUERY_STATS_TOOL } from "../../src/kbstats";
import { runPbpTeams, runPbpLineups } from "../src/team";
import { queryTeam, onOff, ratings, factors } from "../src/teamquery";
import { DERIVED, SOURCE_METRICS, seedTiers } from "../src/derive";

let fails = 0; const ok = (c: boolean, m: string) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const db = makeDb(readFileSync("migrations/0001_init.sql", "utf8") + readFileSync("migrations/0015_height_and_home.sql", "utf8"));
const env: any = { DB: db };

// SYNTHETIC shape fixtures (ids/names are placeholders, not real rosters); real payloads get captured from the live probe.
const teams = Array.from({ length: 30 }, (_, i) => ({ team: { id: String(i + 1), abbreviation: "T" + (i + 1), displayName: "Team " + (i + 1) } }));
const roster = (t: number, n = 15) => ({ athletes: Array.from({ length: n }, (_, k) => ({ id: `${t}00${k}`, fullName: k === 0 ? "José Álvarez Jr." : `P${t}_${k}`, dateOfBirth: "2000-01-0" + (k % 9 + 1) + "T08:00Z", position: { abbreviation: "G" } })) });
let drop = 0;
globalThis.fetch = (async (url: string) => {
  const u = String(url);
  if (u.endsWith("/teams")) return new Response(JSON.stringify({ sports: [{ leagues: [{ teams }] }] }));
  const m = u.match(/teams\/(\d+)\/roster/); if (m) return new Response(JSON.stringify(roster(+m[1], 15 - (m[1] === "1" ? drop : 0))));
  return new Response("nope", { status: 404 });
}) as any;

ok(normName("José Álvarez Jr.") === "jose alvarez", "normName strips accents/suffix");
let r = await runEspn(env, "2026-12-09T10:00:00Z");
ok(r.ok === true && (r as any).players === 450, "ESPN ingest: 30 teams, 450 players");
const c = (q: string) => db.raw.prepare(q).get();
ok(c("SELECT COUNT(*) n FROM players WHERE team_espn_id IS NOT NULL").n === 450, "every player has ESPN team");
// idempotent: second run changes no player rows
const before = db.raw.prepare("SELECT SUM(updated_at='2026-12-09T10:00:00Z') n FROM players").get().n;
await runEspn(env, "2026-12-10T10:00:00Z");
ok(db.raw.prepare("SELECT SUM(updated_at='2026-12-10T10:00:00Z') n FROM players").get().n === null || db.raw.prepare("SELECT SUM(updated_at='2026-12-10T10:00:00Z') n FROM players").get().n === 0, "re-run writes no unchanged player rows (change-only)");
// trade: player moves teams
const rs = roster(2); rs.athletes[1].id = "1001"; // player 1001 now appears on team 2
const origFetch = globalThis.fetch;
globalThis.fetch = (async (u: string) => String(u).includes("teams/2/roster") ? new Response(JSON.stringify({ athletes: [...roster(2).athletes.slice(0, 14), rs.athletes[1]] })) : origFetch(u as any)) as any;
await runEspn(env, "2026-12-11T10:00:00Z");
ok(c("SELECT team_espn_id t FROM players WHERE espn_id='1001'").t === "2", "ESPN roster move updates team");
globalThis.fetch = origFetch;
// resolver
const dup = await resolvePlayer(db, { name: "Jose Alvarez" });
ok("unresolved" in dup && dup.unresolved === "ambiguous", "30 same-name candidates => unresolved, no guess");
const byId = await resolvePlayer(db, { espn_id: "1001", name: "x" });
ok("player_id" in byId, "exact ESPN id resolves");
// contract: roster collapse rejected
drop = 12; r = await runEspn(env, "2026-12-12T10:00:00Z");
ok(r.ok === false, "roster size contract rejects collapsed roster");
ok(c("SELECT status s FROM snapshots ORDER BY snapshot_id DESC LIMIT 1").s === "rejected", "rejected snapshot recorded");
ok(c("SELECT team_espn_id t FROM players WHERE espn_id='1001'").t === "2", "rejected snapshot leaves registry untouched");

// ---- injuries (synthetic shape fixture; real shape confirmed from live ESPN Dec 9) ----
db.raw.exec(readFileSync("migrations/0002_injuries.sql", "utf8"));
db.raw.exec(readFileSync("migrations/0005_checks.sql", "utf8"));
await runEspn(env, "2026-12-13T10:00:00Z"); // restore sane roster snapshot after the rejected one
const inj = (n: number, status: string, extra: any[] = []) => ({ timestamp: "2026-12-13T12:00Z", injuries: Array.from({ length: 30 }, (_, i) => ({ id: String(i + 1), injuries: i === 0 ? [{ status, date: "2026-12-12T10:00Z", shortComment: "ankle", athlete: { id: "1002", displayName: "P1_2" } }, ...extra] : [] })) });
let feed: any = inj(1, "Out");
const gj = async () => feed;
let ri = await runInjuries(env, gj, "2026-12-13T12:00:00Z");
ok(ri.ok === true && (ri as any).changed === 1, "injuries: first feed writes one history row");
ri = await runInjuries(env, gj, "2026-12-13T18:00:00Z");
ok((ri as any).changed === 0 && c("SELECT COUNT(*) n FROM injury_history").n === 1, "injuries: unchanged feed writes no history");
feed = inj(1, "Questionable"); ri = await runInjuries(env, gj, "2026-12-14T12:00:00Z");
ok(c("SELECT status s FROM injury_latest").s === "Questionable" && c("SELECT COUNT(*) n FROM injury_history").n === 2, "injuries: status change recorded");
feed = inj(1, "Out", [{ status: "Out", date: "x", athlete: { id: "999999", displayName: "Ghost" } }]); ri = await runInjuries(env, gj, "2026-12-15T12:00:00Z");
ok((ri as any).unresolved === 1 && c("SELECT COUNT(*) n FROM id_unresolved WHERE source='espn_injuries'").n === 1, "injuries: unknown athlete goes to id_unresolved");
feed = { timestamp: "t", injuries: [] }; ri = await runInjuries(env, gj, "2026-12-16T12:00:00Z");
ok(ri.ok === false && c("SELECT COUNT(*) n FROM injury_latest").n === 1, "injuries: empty feed rejected, latest kept");
feed = { timestamp: "t", injuries: Array.from({ length: 30 }, (_, i) => ({ id: String(i + 1), injuries: [] })) }; ri = await runInjuries(env, gj, "2026-12-17T12:00:00Z");
ok((ri as any).cleared === 1 && c("SELECT COUNT(*) n FROM injury_latest").n === 0, "injuries: player gone from feed is cleared");

// ---- box scores ----
const box = (pts: number[]) => ({ boxscore: { players: [{ team: { id: "1" }, statistics: [{ labels: ["MIN", "PTS", "FG", "REB"], athletes: pts.map((p, i) => ({ athlete: { id: "100" + i }, stats: ["30", String(p), "5-10", "4"] })) }] }, { team: { id: "2" }, statistics: [{ labels: ["MIN", "PTS", "FG", "REB"], athletes: pts.map((p, i) => ({ athlete: { id: "200" + i }, stats: ["28", String(p), "4-9", "3"] })) }] }] } });
const pts = [20, 15, 12, 10, 8, 6, 5, 4, 3, 2]; // sums to 85 per team
const sbf = (score: string) => ({ leagues: [{ season: { displayName: "2026-27" } }], events: [{ id: "E1", date: "2026-12-12T00:00Z", status: { type: { name: "STATUS_FINAL" } }, competitions: [{ competitors: [{ score }, { score }] }] }, { id: "E2", status: { type: { name: "STATUS_SCHEDULED" } } }] });
let sc = "85";
const gb = async (u: string) => u.includes("scoreboard") ? sbf(sc) : box(pts);
let rb = await runBoxscores(env, gb, "20261212", "2026-12-13T10:30:00Z");
ok(rb.done.length === 1 && c("SELECT COUNT(*) n FROM stat_rows").n === 20, "box: final game stored (20 player rows), scheduled game ignored");
ok(JSON.parse(db.raw.prepare("SELECT vals v FROM stat_rows LIMIT 1").get().v).FGM === 5, "box: made-attempted split into FGM/FGA");
rb = await runBoxscores(env, gb, "20261212", "2026-12-13T10:31:00Z");
ok(rb.skipped.length === 1 && c("SELECT COUNT(*) n FROM stat_rows").n === 20, "box: re-run skips stored game");
sc = "99"; db.raw.exec("DELETE FROM stat_rows; DELETE FROM snapshots WHERE dataset='boxscore'");
rb = await runBoxscores(env, gb, "20261212", "2026-12-13T10:32:00Z");
ok(rb.failed.length === 1 && c("SELECT COUNT(*) n FROM stat_rows").n === 0, "box: points != final score is rejected, nothing stored");
ok(etDate(-1, Date.parse("2026-12-09T03:00:00Z")) === "20261207", "etDate uses New York time");


// ---- PBPStats (synthetic shape fixture; real keys confirmed from live payload Dec 9) ----
const prow = (id: string, name: string, abbr: string, min: number, gp = 20) => ({ EntityId: id, TeamId: "161", Name: name, TeamAbbreviation: abbr, Minutes: min, GamesPlayed: gp, Points: min, Assists: 5, Rebounds: 6, Junk: 1 });
const spec: any[] = [prow("9001", "P1_3", "T1", 600), prow("9002", "P1_4", "T1", 500), prow("9003", "Retired Guy", "T9", 300)];
const pj = (rows: any[]) => ({ single_row_table_data: {}, multi_row_table_data: rows });
const pg = async () => pj(spec);
let rp: any = await runPbpPlayers(env, pg, { season: "2026-27", seasonType: "Regular Season" }, "2026-12-14T10:00:00Z");
ok(rp.ok === false && /resolved/.test(rp.error), "pbp: unmatched player with minutes fails identity check (99%)");
rp = await runPbpPlayers(env, pg, { season: "2026-27", seasonType: "Regular Season", createInactive: true }, "2026-12-14T10:01:00Z");
ok(rp.ok === true && rp.rows === 3 && rp.created === 1, "pbp: backfill mode creates inactive player for no-name-match, resolves the rest by name");
ok(c("SELECT nba_id n FROM players WHERE name='P1_3'").n === "9001", "pbp: nba_id written on matched registry player");
ok(!("Junk" in JSON.parse(db.raw.prepare("SELECT vals v FROM stat_latest LIMIT 1").get().v)), "pbp: only KEEP columns stored");
const rr = await runPbpPlayers(env, pg, { season: "2026-27", seasonType: "Regular Season", createInactive: true }, "2026-12-15T10:00:00Z");
ok(rr.changed === 0 && c("SELECT COUNT(*) n FROM stat_rows WHERE snapshot_id>(SELECT MAX(snapshot_id)-1 FROM snapshots)").n === 0, "pbp: unchanged rows write no history");
spec[0].Points += 30; spec[0].Minutes += 33;
const r3 = await runPbpPlayers(env, pg, { season: "2026-27", seasonType: "Regular Season", createInactive: true }, "2026-12-16T10:00:00Z");
ok(r3.changed === 1, "pbp: only the changed player gets a new row");
spec[1].Minutes = 99999; const r4: any = await runPbpPlayers(env, pg, { season: "2026-27", seasonType: "Regular Season", createInactive: true }, "2026-12-17T10:00:00Z");
ok(r4.ok === false && /out of range/.test(r4.error), "pbp: minutes beyond games*60 rejected");
const bad: any = await runPbpPlayers(env, async () => pj([{ EntityId: "1", Name: "x", Minutes: 1, GamesPlayed: 1 }]), { season: "2026-27", seasonType: "Regular Season" }, "2026-12-18T10:00:00Z");
ok(bad.ok === false && /required column/.test(bad.error), "pbp: missing required column rejected");
const zero: any = await runPbpPlayers(env, async () => pj([prow("9001", "P1_3", "T1", 600), { EntityId: "9002", TeamId: "1", Name: "P1_4", TeamAbbreviation: "T1", Minutes: 500, GamesPlayed: 20, Points: 400, Rebounds: 6 }, prow("9003", "Retired Guy", "T9", 300)]), { season: "2026-27", seasonType: "Regular Season", createInactive: true }, "2026-12-19T10:00:00Z");
ok(zero.ok === true && JSON.parse(db.raw.prepare("SELECT vals v FROM stat_latest WHERE entity_id=(SELECT player_id FROM players WHERE name='P1_4')").get().v).Assists === 0, "pbp: omitted zero column stored as 0");
ok(currentSeason(new Date("2026-12-09")) === "2026-27" && currentSeason(new Date("2027-03-01")) === "2026-27", "currentSeason");
ok(KEEP.length > 40, "KEEP list defined");


// ---- DARKO (embedded columnar data; layout confirmed from live darko.app Dec 9) ----
const dkeys = ["nba_id", "player_name", "team_name", "dpm", "o_dpm", "d_dpm", "box_dpm", "on_off_dpm", "x_minutes"];
const nplayers = 320; // registry has P1_x..P30_x rows; use ids already mapped via pbp (9001..) plus unresolved extras
const mk = (n: number, bad = false) => {
  const ids: any[] = [9001, 9002, 9003], names: any[] = ["P1_3", "P1_4", "Retired Guy"];
  for (let i = 3; i < n; i++) { ids.push(70000 + i); names.push("Nobody " + i); }
  const col = (f: (i: number) => any) => ids.map((_, i) => f(i));
  void 0;
  const vals = [ids, names, col(() => "T1"), col(i => (bad && i === 0 ? 99 : 1.5)), col(() => 1), col(() => 0.5), col(() => 1), col(() => 0), col(i => (i < 3 ? 30 : 0))];
  return '<script>data: [null,{type:"data",data:{players:{keys:' + JSON.stringify(dkeys) + ",values:" + JSON.stringify(vals).replace(/null/g, "void 0").replace(/\b0\.5\b/g, ".5").replace(/\b-0\.5\b/g, "-.5") + '},seasons:[2027],selectedSeason:null,asOf:null,ratingsThrough:"2026-12-08"},uses:{}}]</script>';
};
const pd = parseDarko(mk(350));
ok(pd.rows.length === 350 && pd.asOf === "2026-12-08" && pd.rows[0].vals.dpm === 1.5, "darko: embedded columnar block parsed");
let rd: any = await runDarko(env, async () => mk(350), "2026-27", "2026-12-20T10:00:00Z");
ok(rd.ok === true && rd.rows === 350 && rd.unresolved === 347, "darko: ok snapshot; unknown ids queued as unresolved");
ok(c("SELECT COUNT(*) n FROM stat_latest WHERE source='darko'").n === 3, "darko: only resolved rows stored");
rd = await runDarko(env, async () => mk(350), "2026-27", "2026-12-21T10:00:00Z");
ok(rd.ok === true && rd.changed === 0, "darko: unchanged day writes no rows");
rd = await runDarko(env, async () => mk(350, true), "2026-27", "2026-12-22T10:00:00Z");
ok(rd.ok === false && /out of range/.test(rd.error), "darko: dpm out of range rejected");
rd = await runDarko(env, async () => mk(100), "2026-27", "2026-12-23T10:00:00Z");
ok(rd.ok === false, "darko: row count collapse rejected");
rd = await runDarko(env, async () => "<html>nothing</html>", "2026-27", "2026-12-24T10:00:00Z");
ok(rd.ok === false && /not found/.test(rd.error), "darko: layout change rejected");
ok(DARKO_KEYS.includes("dpm") && nplayers > 0, "darko keys");


// ---- D&T EPM (embedded JS object literal; layout confirmed from live /epm Dec 9) ----
const epmHtml = (n: number, bad = false) => {
  const rows = ["{season:2027,player_id:9001,player_name:\"P1_3\",team_alias:\"T1\",off:1.5,def:.5,tot:2,tot_change:null,p_mp_48:30.5,p_usg:.2,n:500}", "{season:2027,player_id:9002,player_name:\"P1_4\",team_alias:\"T1\",off:-1.5,def:-.5,tot:" + (bad ? "-9" : "-2") + ",tot_change:.1,p_mp_48:20,p_usg:.18,n:400}"];
  for (let i = 2; i < n; i++) rows.push("{season:2027,player_id:" + (80000 + i) + ",player_name:\"Nobody " + i + "\",team_alias:\"T1\",off:0,def:0,tot:0,tot_change:null,p_mp_48:2,p_usg:.1,n:20}");
  return 'x data: [{type:"data",data:{scores:[]}},{type:"data",data:{date:"2026-12-10",stats:[' + rows.join(",") + '],season:2027}}]';
};
const pe = parseEpm(epmHtml(350));
ok(pe.rows.length === 350 && pe.asOf === "2026-12-10" && pe.rows[1].vals.def === -0.5 && pe.rows[0].vals.def === 0.5, "epm: JS-literal table parsed (unquoted keys, .5 numbers)");
let re: any = await runEpm(env, async () => epmHtml(350), "2026-27", "2026-12-25T10:00:00Z");
ok(re.ok === true && re.rows === 350, "epm: ok snapshot");
ok(c("SELECT COUNT(*) n FROM stat_latest WHERE source='dunksandthrees'").n === 2, "epm: only resolved players stored");
re = await runEpm(env, async () => epmHtml(350), "2026-27", "2026-12-26T10:00:00Z");
ok(re.changed === 0, "epm: unchanged day writes nothing");
re = await runEpm(env, async () => epmHtml(350, true), "2026-27", "2026-12-27T10:00:00Z");
ok(re.ok === false && /off\+def/.test(re.error), "epm: off+def must equal tot");
re = await runEpm(env, async () => "<html></html>", "2026-27", "2026-12-28T10:00:00Z");
ok(re.ok === false && /not found/.test(re.error), "epm: layout change rejected");

// ---- historical backfill + cap guard ----
{
  const hdb = makeDb(readFileSync("migrations/0001_init.sql", "utf8")); const henv: any = { DB: hdb };
  ok(seasonRange("2000-01", "2003-04").join() === "2000-01,2001-02,2002-03,2003-04" && seasonRange("1999-00", "2000-01")[0] === "1999-00", "seasonRange labels incl. century rollover");
  hdb.raw.prepare("INSERT INTO players(name,name_norm,espn_id,nba_id,active,updated_at) VALUES('Marcus Williams','marcus williams','e1','1111',1,'t')").run();
  const mkrows = (n: number) => Array.from({ length: n }, (_, i) => ({ EntityId: i === 0 ? "2222" : String(5000 + i), TeamId: "1", Name: i === 0 ? "Marcus Williams" : "Old Guy " + i, TeamAbbreviation: "SEA", Minutes: 300, GamesPlayed: 30, Points: 100, Assists: 5, Rebounds: 6 }));
  const tm = (id: string, nm: string, min: number, team = "T1") => ({ EntityId: id, TeamId: team, Name: nm, TeamAbbreviation: "SEA", Minutes: min, GamesPlayed: 5, Points: 10, Assists: 1, Rebounds: 1 });
  const mkBase = mkrows(500);
  // the per-team call returns the team's stints; two stints of the same cut player must be summed
  const getJ = async (u: string) => /TeamId=/.test(u) ? { multi_row_table_data: [tm("9991", "Cut Player", 30, "1"), tm("9991", "Cut Player", 20, "2"), { ...mkBase[1], Minutes: 300 }] } : { multi_row_table_data: mkBase };
  const r1: any = await runPbpPlayers(henv, getJ, { season: "2000-01", seasonType: "Regular Season", historical: true }, "2026-12-18T10:00:00Z");
  ok(r1.ok && r1.completed === 1 && r1.rows === 501, "cap fix: exactly-500 payload completed with per-team stints (+1 player)");
  ok(hdb.raw.prepare("SELECT COUNT(*) n FROM players WHERE name='Marcus Williams'").get().n === 2 && hdb.raw.prepare("SELECT nba_id n FROM players WHERE active=1").get().n === "1111", "backfill: historical namesake gets own inactive row; active player untouched");
  const cp = hdb.raw.prepare("SELECT l.vals v FROM stat_latest l JOIN players p ON p.player_id=l.entity_id WHERE p.nba_id='9991'").get();
  ok(JSON.parse(cp.v).Minutes === 50 && JSON.parse(cp.v).GamesPlayed === 10, "cap fix: stints summed (30+20 min, 5+5 GP)");
  ok(String(hdb.raw.prepare("SELECT note n FROM snapshots WHERE status='ok' ORDER BY snapshot_id DESC LIMIT 1").get().n).includes("+1 players"), "cap fix: snapshot note records the completion");
  const r2: any = await runPbpPlayers(henv, async () => ({ multi_row_table_data: mkrows(560) }), { season: "2000-01", seasonType: "Regular Season", historical: true }, "2026-12-19T10:00:00Z");
  ok(r2.ok && r2.completed === 0 && r2.rows === 560, "a full 560-row season needs no completion");
}

// ---- team feeds, on/off, lineups ----
{
  const tdb = makeDb(readFileSync("migrations/0001_init.sql", "utf8") + readFileSync("migrations/0003_tier.sql", "utf8") + readFileSync("migrations/0004_lineups.sql", "utf8")); const tenv: any = { DB: tdb };
  const now = "2026-12-18T10:00:00Z";
  for (let i = 1; i <= 30; i++) tdb.raw.prepare("INSERT INTO teams(espn_id,abbr,name,updated_at) VALUES(?,?,?,?)").run(String(i), "T" + i, "City" + i + " Team" + i, now);
  const teamRow = (i: number, opp = false) => ({ TeamId: "16100" + i, EntityId: "16100" + i, Name: "T" + i, TeamAbbreviation: "T" + i, GamesPlayed: 25, SecondsPlayed: 25 * 2880, OffPoss: 2500, DefPoss: 2500,
    Points: opp ? 2500 * (1.1 - i * 0.002) : 2500 * (1.1 + i * 0.002), OpponentPoints: opp ? 2500 * (1.1 + i * 0.002) : 2500 * (1.1 - i * 0.002), PlusMinus: 0,
    FG2A: 1300, FG2M: 700, FG3A: 900, FG3M: 330, FTA: 500, Turnovers: 330, OffRebounds: 280, DefRebounds: 800, TotalPoss: 5000 });
  const pj = (rows: any[]) => ({ multi_row_table_data: rows });
  const tg = async (u: string) => pj(Array.from({ length: 30 }, (_, k) => teamRow(k + 1, /Type=Opponent/.test(u))));
  let rt: any = await runPbpTeams(tenv, tg, { season: "2026-27", seasonType: "Regular Season" }, now);
  ok(rt.ok && rt.resolved === 30 && tdb.raw.prepare("SELECT COUNT(*) n FROM teams WHERE nba_id IS NOT NULL").get().n === 30, "teams: 30 team + opponent tables stored, nba_id learned from ESPN abbreviation");
  rt = await runPbpTeams(tenv, async (u: string) => pj(Array.from({ length: 30 }, (_, k) => ({ ...teamRow(k + 1, /Type=Opponent/.test(u)), Points: /Type=Opponent/.test(u) ? 99999 : teamRow(k + 1).Points }))), { season: "2026-27", seasonType: "Regular Season" }, "2026-12-19T10:00:00Z");
  ok(rt.ok === false && /mismatch/.test(rt.error), "teams: opponent table that disagrees with team table is rejected");
  const R = ratings({ OffPoss: 100, DefPoss: 100, Points: 115, OpponentPoints: 110, SecondsPlayed: 2880 } as any);
  ok(Math.abs(R.net! - 5) < 1e-9 && Math.abs(R.pace! - 100) < 1e-9, "ratings: net per 100 and pace per 48");
  const f = factors({ Points: 40, FG2M: 10, FG2A: 20, FG3M: 5, FG3A: 10, FTA: 10, Turnovers: 5, OffRebounds: 10, DefRebounds: 30 } as any, { FG2M: 0, FG2A: 10, FG3M: 0, FG3A: 10, FTA: 0, Turnovers: 5, OffRebounds: 10, DefRebounds: 30 } as any);
  ok(Math.abs(f.off.ts! - 100 * 40 / (2 * 34.4)) < 1e-9 && Math.abs(f.off.oreb! - 25) < 1e-9 && Math.abs(f.def.dreb! - 75) < 1e-9, "four factors: TS, OREB%, DREB%");
  const t: any = { GamesPlayed: 25, SecondsPlayed: 72000, OffPoss: 2500, DefPoss: 2500, Points: 2900, OpponentPoints: 2700, PlusMinus: 200 };
  const p: any = { GamesPlayed: 25, Minutes: 800, OffPoss: 1500, DefPoss: 1500, OpponentPoints: 1560, PlusMinus: 180 };
  const oo = onOff(p, t)!;
  ok(Math.abs(oo.on - 12) < 1e-9 && Math.abs(oo.off - (((2900 - 1740) / 1000 - (2700 - 1560) / 1000) * 100)) < 1e-9, "on/off: on = +12 per 100, off = team minus on");
  ok(onOff({ ...p, OffPoss: 3000 }, t) === null && onOff({ ...p, GamesPlayed: 30 }, t) === null, "on/off: impossible stint (traded player) returns null, not a guess");
  // lineups
  const lg = async (u: string) => pj([{ EntityId: "1-2-3-4-5", Name: "A, B, C, D, E", OffPoss: 400, DefPoss: 400, Points: 460, OpponentPoints: 420, Minutes: 300, SecondsPlayed: 18000 }, { EntityId: "1-2-3-4-6", Name: "A, B, C, D, F", OffPoss: 60, DefPoss: 60, Points: 70, OpponentPoints: 60, Minutes: 40 }]);
  const rl: any = await runPbpLineups(tenv, lg, { season: "2026-27", seasonType: "Regular Season" }, now);
  ok(rl.ok && rl.kept === 30, "lineups: only lineups with >= 100 possessions kept (1 per team)");
  // wire a roster + player rows for team 1 and query
  tdb.raw.prepare("INSERT INTO players(player_id,name,name_norm,team_espn_id,active,updated_at) VALUES(501,'Big Guy','big guy','1',1,?)").run(now);
  tdb.raw.prepare("INSERT INTO snapshots(snapshot_id,source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES(900,'pbpstats','totals','2026-27','regular','player','2026-12-18',?,'u',1,'ok')").run(now);
  tdb.raw.prepare("INSERT INTO stat_latest(source,dataset,season,phase,split,entity_kind,entity_id,vals,row_hash,snapshot_id) VALUES('pbpstats','totals','2026-27','regular','player','player',501,?,'h',900)").run(JSON.stringify({ ...p, Points: 500, Assists: 1, Rebounds: 1, FG2A: 1, FG3A: 1, FTA: 1 }));
  tdb.raw.prepare("UPDATE stat_latest SET vals=? WHERE entity_kind='team' AND entity_id=1 AND split='team'").run(JSON.stringify({ ...teamRow(1), Points: 2900, OpponentPoints: 2700, PlusMinus: 200 }));
  const q: any = await queryTeam(tdb, { team: "T1" }, new Date("2026-12-18"));
  ok(q.ok && q.ratings[0].label === "Net rating" && q.as_of && q.url && q.games === 25, "queryTeam: ratings block with as-of date, url, games");
  ok(q.four_factors.offense.length === 4 && q.four_factors.defense.length === 4 && q.lineups.length === 1 && q.lineups[0].possessions === 400, "queryTeam: four factors both sides + lineups >= 100 poss");
  ok(q.on_off.length === 1 && /min\)/.test(q.on_off[0].display) && q.on_off[0].minutes_on === 800 && oo.minutes_off === 400, "queryTeam: on/off carries minutes on and off");
  // a season before this one is saved under its own name; asking for one said nothing was stored (Dec 27 2026)
  for (const split of ["team", "opponent"]) for (let k = 1; k <= 30; k++) tdb.raw.prepare("INSERT OR REPLACE INTO stat_latest(source,dataset,season,phase,split,entity_kind,entity_id,vals,row_hash,snapshot_id) VALUES('pbpstats','team_totals_past','2025-26','regular',?,'team',?,?,'h',900)").run(split, k, JSON.stringify({ ...t, GamesPlayed: 82, Points: 2600 + k }));
  const old: any = await queryTeam(tdb, { team: "T1", season: "2025-26" }, new Date("2026-12-18")); ok(old.ok && old.season === "2025-26" && old.games === 82 && old.ratings[0].rank === "#30 of 30 teams" && old.on_off.length === 0, "queryTeam: a past season, without today's roster in it");
  ok(/noise|net rating/i.test(q.noise) && (await queryTeam(tdb, { team: "Nowhere" }) as any).ok === false, "queryTeam: noise tag; unknown team is an error");
}

// ---- tiers + query (Broad 24) ----
{
  const qdb = makeDb(readFileSync("migrations/0001_init.sql", "utf8") + readFileSync("migrations/0003_tier.sql", "utf8"));
  const now = "2026-12-17T10:00:00Z";
  ok(DERIVED.filter(d => d.tier === "core").length + SOURCE_METRICS.filter(m => m.tier === "core").length === 21, "catalog: core = 14 derived + 7 source-model values (15 metrics, EPM/DARKO off+def paired)");
  await seedTiers(qdb);
  ok(qdb.raw.prepare("SELECT COUNT(*) n FROM metrics WHERE tier='detail'").get().n >= 10, "registry: tier column populated for detail metrics");
  for (let i = 1; i <= 12; i++) qdb.raw.prepare("INSERT INTO players(player_id,name,name_norm,active,updated_at) VALUES(?,?,?,1,?)").run(i, "Star " + i, "star " + i, now);
  const rowFor = (i: number) => ({ Minutes: 600 + i * 10, GamesPlayed: 25, Points: 400 + i * 20, FG2A: 200, FG2M: 110, FG3A: 80, FG3M: 30, FTA: 80, AtRimFGA: 90, AtRimFGM: 45 + i, ShortMidRangeFGA: 40, ShortMidRangeFGM: 14, Turnovers: 60 + i, Assists: 100, OffPoss: 1000, DefPoss: 1000, Steals: 20, Blocks: 10, PtsUnassisted2s: 120, PtsAssisted2s: 100 });
  qdb.raw.prepare("INSERT INTO snapshots(snapshot_id,source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES(1,'pbpstats','totals','2026-27','regular','player','2026-12-17',?,'u1',12,'ok'),(2,'dunksandthrees','epm','2026-27','regular','all','2026-12-17',?,'u2',12,'ok'),(3,'darko','dpm','2026-27','regular','all','2026-12-15',?,'u3',12,'ok')").run(now, now, now);
  const ins = qdb.raw.prepare("INSERT INTO stat_latest(source,dataset,season,phase,split,entity_kind,entity_id,vals,row_hash,snapshot_id) VALUES(?,?,?, 'regular',?,'player',?,?,'h',?)");
  for (let i = 1; i <= 12; i++) {
    ins.run("pbpstats", "totals", "2026-27", "player", i, JSON.stringify(rowFor(i)), 1);
    ins.run("dunksandthrees", "epm", "2026-27", "all", i, JSON.stringify({ tot: i - 5.2, off: i - 6, def: 0.8 - 1 + (i === 12 ? -0.2 : 0), p_usg: 0.2 }), 2);
    ins.run("darko", "dpm", "2026-27", "all", i, JSON.stringify({ dpm: i - 5.5, o_dpm: i - 6.5, d_dpm: i === 12 ? 0.8 : -0.2 }), 3);
  }
  ins.run("pbpstats", "totals", "2026-27", "player", 99, JSON.stringify({ ...rowFor(1), Minutes: 50, GamesPlayed: 3 }), 1);
  qdb.raw.prepare("INSERT INTO players(player_id,name,name_norm,active,updated_at) VALUES(99,'Bench Guy','bench guy',1,?)").run(now);
  const q: any = await queryPlayer(qdb, { name: "Star 12" }, new Date("2026-12-17"));
  const pbp = q.blocks.find((b: any) => b.source === "PBPStats");
  ok(q.ok && q.blocks.length === 3 && pbp && q.blocks.every((b: any) => b.as_of && b.url), "query: one block per source, each with as_of + url");
  const ts = pbp.metrics.find((m: any) => m.key === "ts_pct");
  ok(Math.abs(ts.value - (640 / (2 * (280 + 0.44 * 80)) * 100)) < 0.01 && ts.display === "102%", "query: TS% computed from raw counts, whole-number display");
  ok(pbp.metrics.length === 26, "query: broad set returns the 25 derived values plus TS vs league (shown " + pbp.metrics.length + ")");
  ok(pbp.metrics.find((m: any) => m.key === "ts_pct").pct_rank === 96, "query: percentile among qualified players (top of 12 = 96)");
  ok(pbp.metrics.find((m: any) => m.key === "tov_pct").pct_rank !== null && pbp.qualified === true, "query: lower-is-better metric ranked");
  const epm = q.blocks.find((b: any) => b.source === "Dunks & Threes");
  ok(epm.metrics.find((m: any) => m.key === "tot").display === "+6.8", "query: EPM at one decimal with sign");
  ok(typeof q.flag === "string" && /defense/.test(q.flag) && /EPM -0\.4 vs DARKO \+0\.8/.test(q.flag), "query: EPM vs DARKO disagreement flagged, never averaged: " + q.flag);
  const tsr = pbp.metrics.find((m: any) => m.key === "ts_rel");
  ok(tsr && /league TS/.test(tsr.note) && tsr.pct_rank === 96, "display rules: TS relative to league average (qualified pooled TS)");
  ok(pbp.metrics.find((m: any) => m.key === "rim_fg").noise?.includes("small-sample") && pbp.metrics.find((m: any) => m.key === "fg3a_share").stat_type === "style" && pbp.metrics.find((m: any) => m.key === "rim_fg").attempts === 90, "display rules: noise tag by stat type + attempts behind a percentage");
  ok(pbp.metrics.some((m: any) => m.key === "pts75" && m.label === "Points per 75 poss") && pbp.sample.minutes === 720 && pbp.sample.games === 25, "display rules: points per 75 and sample minutes/games on the block");
  ok(/^EPM \+6\.8 \(2026-12-17\) vs DARKO \+6\.5 \(2026-12-15\); spread 0\.3\. Context only/.test(q.context_line), "display rules: EPM/DARKO context line with spread, 1 decimal: " + q.context_line);
  const nq: any = await queryPlayer(qdb, { name: "Bench Guy" }, new Date("2026-12-17"));
  ok(nq.blocks[0].qualified === false && nq.blocks[0].metrics.every((m: any) => m.pct_rank === null), "query: non-qualified player gets values but no percentile");
  const core: any = await queryPlayer(qdb, { name: "Star 3", tier: "core" }, new Date("2026-12-17"));
  ok(core.blocks[0].metrics.every((m: any) => m.tier === "core"), "query: tier=core returns core only");
  const by: any = await queryPlayer(qdb, { name: "Star 3", keys: ["x_pts_100", "fg3_pct"] }, new Date("2026-12-17"));
  ok(by.blocks.some((b: any) => b.metrics.some((m: any) => m.key === "fg3_pct")), "query: hidden/explicit keys by name");
  ok((await queryPlayer(qdb, { name: "Nobody" } as any, new Date("2026-12-17")) as any).ok === false, "query: unknown player is an error, no guess");
  ok(pctRank([1, 2, 3, 4], 4, true) === 88 && pctRank([1, 2, 3, 4], 4, false) === 13, "pctRank: higher/lower-is-better");
  ok(qualifiedIds([{ entity_id: 1, vals: { Minutes: 400, GamesPlayed: 28 } }, { entity_id: 2, vals: { Minutes: 100, GamesPlayed: 10 } }]).size === 1, "qualified: 14 min x max GP cutoff");
  const h: any = await queryHistory(qdb, { player_id: 12, source: "pbpstats", key: "ts_pct" });
  ok(h.ok && h.points.length === 1 && h.points[0].x === "2026-27", "history: season arc from stat_latest");
  const tool: any = await queryStats({ STATS_DB: qdb } as any, { player: "Star 12", tier: "core" });
  ok(tool.blocks.length === 3 && tool.blocks[0].values.some((l: string) => /^True shooting %: 102%, \d+(st|nd|rd|th) percentile, on \d+ attempts \(stat type: efficiency\)$/.test(l)) && /EPM/.test(tool.flag), "tool: compact lines, one block per source, flag carried");
  const hist: any = await queryStats({ STATS_DB: qdb } as any, { player: "Star 12", history: { source: "pbpstats", key: "ts_pct" } });
  ok(Array.isArray(hist.points) && hist.points.length >= 1 && hist.chart?.type === "line" && hist.chart.x === "season", "tool: history returns a series plus a line-chart hint");
  ok((await queryStats({ STATS_DB: qdb } as any, { player: "Nobody Here" }) as any).error && QUERY_STATS_TOOL.name === "query_stats", "tool: unknown player returns error");
  const kdb = makeDb(readFileSync("../migrations/0015_entity_links.sql", "utf8"));
  kdb.raw.prepare("INSERT INTO entity_links(entity,kind,stats_id,stats_name,method) VALUES('big star twelve','player',?,'Star 12','nickname')").run(12);
  const viaLink: any = await queryStats({ STATS_DB: qdb, DB: kdb } as any, { player: "Big Star Twelve", tier: "core" });
  ok(viaLink.player === "Star 12" && viaLink.blocks.length === 3, "tool: a library nickname with a stored link resolves to that player");
  ok((await queryStats({ STATS_DB: qdb, DB: kdb } as any, { player: "Nobody Here" }) as any).error, "tool: unlinked unknown name still errors, no guess");
  ok(disagreement([]) === null, "disagreement: needs both models");
}

console.log(fails ? `${fails} FAILED` : "ALL PASS"); process.exit(fails ? 1 : 0);
