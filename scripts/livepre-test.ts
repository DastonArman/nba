/** Tests for the pregame read (src/livepre.ts) against a real SQLite copy of the stats schema. Run: npm run test:livepre */
import { DatabaseSync } from "node:sqlite";
import * as fs from "fs";
import { rotation, buildRead, storedRead, renderRead, liveReadSpend } from "../src/livepre";
import { gameFragment } from "../src/live";

let fails = 0, n = 0;
const ok = (c: unknown, msg: string) => { n++; if (!c) { fails++; console.log("FAIL", msg); } };

/** Minimal D1 shim over node:sqlite (prepare/bind/first/all/run/batch). */
function d1(db: DatabaseSync): any {
  const stmt = (sql: string, args: unknown[] = []) => ({
    bind: (...a: unknown[]) => stmt(sql, a),
    first: async () => (db.prepare(sql).get(...(args as any[])) ?? null),
    all: async () => ({ results: db.prepare(sql).all(...(args as any[])) }),
    run: async () => { const r = db.prepare(sql).run(...(args as any[])); return { meta: { last_row_id: Number(r.lastInsertRowid), changes: r.changes } }; },
  });
  return { prepare: (sql: string) => stmt(sql), batch: async (s: any[]) => Promise.all(s.map((x) => x.run())) };
}
const stats = new DatabaseSync(":memory:");
for (const f of fs.readdirSync("stats/migrations").sort()) stats.exec(fs.readFileSync("stats/migrations/" + f, "utf8"));
const kb = new DatabaseSync(":memory:");
stats.exec(`INSERT INTO snapshots(snapshot_id,source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES (1,'pbpstats','totals','2026-27','regular','player','2026-12-18','x','u',3,'ok')`);
const P = (id: number, espn: string, name: string, team: string, gp: number, min: number, pts: number, fg2a: number, fg3a: number, fta: number) => {
  stats.exec(`INSERT INTO players(player_id,name,name_norm,espn_id,team_espn_id,active,updated_at) VALUES (${id},'${name}','${name.toLowerCase()}','${espn}','${team}',1,'x')`);
  stats.exec(`INSERT INTO stat_latest(source,dataset,season,phase,split,entity_kind,entity_id,vals,row_hash,snapshot_id) VALUES ('pbpstats','totals','2026-27','regular','player','player',${id},'${JSON.stringify({ GamesPlayed: gp, Minutes: min, Points: pts, FG2A: fg2a, FG3A: fg3a, FTA: fta, Rebounds: gp * 5, Assists: gp * 3 })}','h',1)`);
};
P(1, "11", "Alperen Sengun", "10", 24, 792, 530, 300, 60, 120);
P(2, "12", "Kevin Durant", "10", 27, 918, 586, 280, 150, 140);
P(3, "13", "Barely Played", "10", 2, 20, 4, 3, 1, 0);
P(4, "21", "Cam Spencer", "29", 28, 700, 378, 120, 160, 40);
stats.exec(`INSERT INTO stat_latest(source,dataset,season,phase,split,entity_kind,entity_id,vals,row_hash,snapshot_id) VALUES ('dunksandthrees','epm','2026-27','regular','all','player',2,'{"tot":3.24}','h',1)`);

const env: any = { DB: d1(kb), STATS_DB: d1(stats) };
const side = (id: string, abbr: string, name: string, color: string) => ({ id, abbr, name, short: name.split(" ").pop()!, score: 0, record: "18-8", color });
const g = { id: "401", away: side("29", "MEM", "Memphis Grizzlies", "#5d76a9"), home: side("10", "HOU", "Houston Rockets", "#ce1141"), injuries: [{ side: "away" as const, name: "J. Morant", status: "Out" }] };

(async () => {
  const r = await rotation(env.STATS_DB, "10", "home", "2026-27");
  ok(r.rows.map((x) => x.name).join() === "Kevin Durant,Alperen Sengun", "rotation by minutes, drops <3 games");
  ok(r.rows[0].ppg > 21 && r.rows[0].ts === Math.round(100 * 586 / (2 * (430 + 0.44 * 140))) && r.rows[0].epm === 3.24, "per-game + TS + EPM");
  ok(r.asOf === "2026-12-18", "as-of");

  let prompt = "", calls = 0;
  const fakeLlm = async (_e: any, _s: string, user: string) => { calls++; prompt = user; return { data: { season_away: "MEM <b>young</b>.", season_home: "HOU strong.", storylines: ["One", "Two"], notes: [{ player: "Kevin Durant", note: "Efficient." }, { player: "Not Listed", note: "x" }] }, usd: 0.0021 }; };
  let budget = false;
  ok(await buildRead(env, g, async () => budget, new Date("2026-12-20T00:00:00Z"), fakeLlm) === null && calls === 0, "no budget = no call");
  budget = true;
  const read = await buildRead(env, g, async () => budget, new Date("2026-12-20T00:00:00Z"), fakeLlm);
  ok(read && calls === 1, "built once");
  ok(/Kevin Durant: 27 games/.test(prompt) && /J\. Morant \(MEM\) Out/.test(prompt) && /Library passages, last 14 days:\nnone/.test(prompt), "prompt carries DB numbers, injuries, library");
  ok(read!.notes["Kevin Durant"] === "Efficient." && !("Not Listed" in read!.notes), "notes only for listed players");
  ok(await buildRead(env, g, async () => true, new Date("2026-12-20T00:05:00Z"), fakeLlm) === null && calls === 1, "second open reuses the saved read");
  const st = await storedRead(env, "401");
  ok(st?.status === "ok" && st.read?.stats_as_of === "2026-12-18", "stored");
  ok(Math.abs((await liveReadSpend(env, 0)) - 0.0021) < 1e-9, "spend counted toward the site cap");
  const html = renderRead(st!.read!, g, true);
  ok(html.includes("MEM &lt;b&gt;young&lt;/b&gt;.") && html.includes("Durant") && html.includes("Efficient.") && html.includes(" open>"), "render escapes + open before tip");
  ok(html.includes("PBPStats, as of 2026-12-18") && html.includes("Written by Haiku"), "render cites source");

  // failure path: stored as failed, live page unaffected
  const g2 = { ...g, id: "402" };
  await buildRead(env, g2, async () => true, new Date(), async () => { throw new Error("boom"); });
  ok((await storedRead(env, "402"))?.status === "failed", "failure recorded");

  // gameFragment: opening a live game with no read queues exactly one build; a finished game never does
  const summary = (state: string) => ({ header: { id: "403", competitions: [{ status: { period: 1, displayClock: "5:00", type: { state } }, competitors: [{ homeAway: "home", score: "10", team: { id: "10", abbreviation: "HOU", displayName: "Houston Rockets" } }, { homeAway: "away", score: "8", team: { id: "29", abbreviation: "MEM", displayName: "Memphis Grizzlies" } }] }] }, boxscore: { players: [] }, plays: [] });
  for (const [state, id, expect] of [["in", "403", 1], ["post", "404", 0]] as const) {
    const s = summary(state); s.header.id = id;
    const fetcher = (async () => new Response(JSON.stringify(s))) as unknown as typeof fetch;
    let queued = 0;
    const html2 = await gameFragment(env, id, { fetcher, waitUntil: () => { queued++; }, budgetOk: async () => true });
    ok(queued === expect && (expect ? html2.includes("Writing the pregame read") : !html2.includes("pregame")), `${state}: queued ${queued}`);
  }
  console.log(`${n - fails}/${n} passed`);
  if (fails) process.exit(1);
})();
