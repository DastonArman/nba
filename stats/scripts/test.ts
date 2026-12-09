import { readFileSync } from "node:fs";
import { makeDb } from "./d1shim";
import { runEspn } from "../src/index";
import { resolvePlayer } from "../src/registry";
import { normName } from "../src/norm";
import { runInjuries } from "../src/injuries";
import { runBoxscores } from "../src/boxscore";
import { etDate } from "../src/index";

let fails = 0; const ok = (c: boolean, m: string) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const db = makeDb(readFileSync("migrations/0001_init.sql", "utf8"));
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

console.log(fails ? `${fails} FAILED` : "ALL PASS"); process.exit(fails ? 1 : 0);
