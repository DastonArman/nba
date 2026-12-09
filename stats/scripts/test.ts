import { readFileSync } from "node:fs";
import { makeDb } from "./d1shim";
import { runEspn } from "../src/index";
import { resolvePlayer } from "../src/registry";
import { normName } from "../src/norm";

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
console.log(fails ? `${fails} FAILED` : "ALL PASS"); process.exit(fails ? 1 : 0);
