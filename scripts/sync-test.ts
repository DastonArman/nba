/** Match test: features that show the same fact must show the same number. Add a case here when a feature starts showing a fact another one shows. Run: npm run test:sync */
import { DatabaseSync } from "node:sqlite";
import * as fs from "fs";
import { iqRatings, leagueOf } from "../src/briefdata";
import { buildPack, packText } from "../src/livepack";
import { systemPrompt, teamsNow } from "../src/chat";
import { queryTeam } from "../stats/src/teamquery";
import { teamNumbers } from "../stats/src/teamnums";

let fails = 0, n = 0;
const ok = (c: unknown, msg: string) => { n++; if (!c) { fails++; console.log("FAIL", msg); } };
function d1(db: DatabaseSync): any {
  const stmt = (sql: string, args: unknown[] = []): any => ({ bind: (...a: unknown[]) => stmt(sql, a), first: async () => db.prepare(sql).get(...(args as any[])) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...(args as any[])) }), run: async () => { const r = db.prepare(sql).run(...(args as any[])); return { meta: { changes: Number(r.changes) } }; } });
  return { prepare: (sql: string) => stmt(sql), batch: async (s: any[]) => Promise.all(s.map((x) => x.all())) };
}
const stats = new DatabaseSync(":memory:"), kb = new DatabaseSync(":memory:");
for (const f of fs.readdirSync("stats/migrations").sort()) stats.exec(fs.readFileSync("stats/migrations/" + f, "utf8"));
stats.exec("INSERT INTO snapshots(snapshot_id,source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES (1,'pbpstats','team_totals','2026-27','regular','team','2026-12-24','2026-12-24T10:42:00Z','u',30,'ok')");
// Shots, free throws and turnovers vary on their own, so "per 100 possessions" and "share of plays" give different orders.
const own = new Map<number, any>(), opp = new Map<number, any>();
const totals = (i: number) => ({ GamesPlayed: 28, OffPoss: 2800, DefPoss: 2790, Points: 3100 + i * 9, OpponentPoints: 3300 - i * 7, FG2M: 640 + (i * 5) % 31, FG2A: 1150 + (i * 37) % 170, FG3M: 330 + (i * 11) % 40, FG3A: 930 + (i * 53) % 190, FTA: 480 + (i * 29) % 140,
  AtRimFGM: 400, AtRimFGA: 560 + (i * 17) % 90, Turnovers: 380 + (i * 7) % 60, OffRebounds: 300 + (i * 13) % 80, DefRebounds: 920 + (i * 19) % 90, Assists: 700, Rebounds: 1250 });
for (let i = 1; i <= 30; i++) {
  own.set(i, totals(i)); opp.set(i, totals(31 - i));
  stats.exec(`INSERT OR REPLACE INTO teams(team_id,espn_id,abbr,name,updated_at) VALUES (${i},'${i}','T${i}','Team ${i}','x')`);
  for (const [split, m] of [["team", own], ["opponent", opp]] as const) stats.prepare("INSERT INTO stat_latest(source,dataset,season,phase,split,entity_kind,entity_id,vals,row_hash,snapshot_id) VALUES ('pbpstats','team_totals','2026-27','regular',?,'team',?,?,'h',1)").run(split, i, JSON.stringify(m.get(i)));
}
stats.exec("INSERT INTO players(player_id,name,name_norm,espn_id,team_espn_id,active,updated_at) VALUES (1,'James Harden','james harden','1','7',1,'x')");
kb.exec(`CREATE TABLE sources(id INTEGER PRIMARY KEY, name TEXT); CREATE TABLE items(id INTEGER PRIMARY KEY, source_id INT, url TEXT, ep_status TEXT, title TEXT); CREATE TABLE segments(id INTEGER PRIMARY KEY, start_s REAL);
  CREATE TABLE positions(id INTEGER PRIMARY KEY, item_id INT, speaker TEXT, facet TEXT, polarity TEXT, polarity_basis TEXT, centrality TEXT, summary TEXT, said_at TEXT, variant TEXT, status TEXT, speech_act TEXT, conviction TEXT);
  CREATE TABLE position_entities(position_id INT, entity TEXT, role TEXT); CREATE TABLE position_quotes(position_id INT, segment_id INT, quote TEXT, role TEXT); CREATE TABLE source_ratings(person TEXT, strength TEXT, rating TEXT);
  INSERT INTO source_ratings VALUES ('Steve Jones Jr.','iq','Gold'); INSERT INTO sources VALUES (1,'The Dunker Spot'); INSERT INTO items VALUES (1,1,'https://x/ep','live','Ep');
  INSERT INTO positions VALUES (1,1,'Steve Jones','team_eval','positive','firm','headline','Team 3 defends the rim well.','2026-12-20','main','ok','genuine','firm'); INSERT INTO position_entities VALUES (1,'team 3','primary');`);
const env: any = { DB: d1(kb), STATS_DB: d1(stats) }, now = new Date("2026-12-24T22:00:00Z");
const rank = (vals: number[], v: number, high: boolean) => 1 + vals.filter((x) => (high ? x > v : x < v)).length;

(async () => {
  const L = await leagueOf(env, now), nums = [...own.keys()].map((i) => ({ i, x: teamNumbers(own.get(i), opp.get(i)) }));
  // The shared formula itself, by hand: Team 1.
  const o = own.get(1), plays = o.FG2A + o.FG3A + 0.44 * o.FTA + o.Turnovers;
  ok(Math.abs(nums[0].x.tov - (100 * o.Turnovers) / plays) < 1e-9 && Math.abs(nums[0].x.efg - (100 * (o.FG2M + 1.5 * o.FG3M)) / (o.FG2A + o.FG3A)) < 1e-9, "turnover rate and effective shooting match a hand count");
  ok(!Number.isFinite(teamNumbers({} as any, {} as any).tov), "missing numbers never become a number");
  const per100 = [...own.values()].map((v) => v.Turnovers / v.OffPoss), share = nums.map((r) => r.x.tov);
  ok(nums.some((r, k) => rank(per100, per100[k], false) !== rank(share, r.x.tov, false)), "the test data can tell the old formula from the shared one");
  const PAIRS: [string, string, boolean][] = [["off", "offense", true], ["def", "defense", false], ["tov", "turnovers", false], ["otov", "forced turnovers", true], ["oreb", "offensive rebounds", true]];
  for (const { i, x } of nums) {
    const b: any = L.teams.find((t) => t.name === `Team ${i}`)!, bk: Record<string, string> = { oreb: "orb" };
    for (const [k, name] of PAIRS) ok(Math.abs(b.v[bk[k] ?? k] - (x as any)[k]) < 1e-9, `Team ${i} ${name}: the brief uses the shared number`);
    const q: any = await queryTeam(env.STATS_DB, { team: `Team ${i}`, season: "2026-27" }, now);
    const said = (side: string, label: string) => (q.ok ? q.four_factors[side].find((f: any) => f.label === label)?.value : null), r1 = (v: number) => Math.round(v * 10) / 10;
    ok(said("offense", "TOV%") === r1(x.tov) && said("defense", "Opp TOV% (forced)") === r1(x.otov) && said("offense", "OREB%") === r1(x.oreb) && said("offense", "TS%") === r1(x.ts) && said("defense", "Opp TS%") === r1(x.ots) && q.ratings[0].value === r1(x.net), `Team ${i}: chat says the shared numbers`);
    const place = (side: string, label: string) => (q.ok ? q.four_factors[side].find((f: any) => f.label === label)?.rank : null), lr = (L.teams.find((t) => t.name === `Team ${i}`) as any).rank;
    ok(q.ok && q.ratings[0].rank === `#${lr.net} of 30 teams` && q.ratings[2].rank === `#${lr.def} of 30 teams` && place("offense", "TOV%") === `#${lr.tov} of 30 teams` && place("defense", "Opp TOV% (forced)") === `#${lr.otov} of 30 teams`, `Team ${i}: chat and the brief give the same ranks`);
  }
  const sd = (i: number) => ({ espn_id: String(i), abbr: `T${i}`, name: `Team ${i}`, short: `Team ${i}`, record: "14-14" }), qOf = (db: any) => async (sql: string, a: unknown[] = []) => (await db.prepare(sql).bind(...a).all()).results;
  const pg = { away: sd(3), home: sd(20) }, txt = packText(await buildPack(qOf(env.STATS_DB), qOf(env.DB), pg, now), pg);
  for (const i of [3, 20]) {
    const b: any = L.teams.find((t) => t.name === `Team ${i}`)!, line = txt.split("\n").find((l) => l.startsWith(`[T-T${i}]`)) ?? "", at = (re: RegExp) => Number(re.exec(line)?.[1]);
    ok(at(/net rating (\d+)/) === b.rank.net && at(/, offense (\d+)/) === b.rank.off && at(/, defense (\d+)/) === b.rank.def && at(/avoiding turnovers (\d+)/) === b.rank.tov && at(/forcing turnovers (\d+)/) === b.rank.otov
      && at(/offensive rebounding (\d+)/) === b.rank.orb && at(/defensive rebounding (\d+)/) === b.rank.drb, `Team ${i}: the pregame read and the brief give the same ranks`);
  }
  ok(/Steve Jones, Dec 20, rated Gold/.test(txt), "pregame read: Steve Jones carries his Steve Jones Jr. rating");
  ok((await iqRatings(env))("Steve Jones") === "Gold" && (await iqRatings(env))("Nobody") === null, "brief: same rating, and nobody gets one by accident");
  const t = await teamsNow(env); ok(t.includes("James Harden, Team 7") && systemPrompt(null, t).includes(t), "chat's prompt names the team in the roster table");
  stats.exec("UPDATE players SET team_espn_id = '9' WHERE player_id = 1"); ok((await teamsNow(env)).includes("James Harden, Team 9"), "a trade changes chat's prompt with no edit");
  ok((await teamsNow({} as any)) === "" && !/undefined/.test(systemPrompt(null)), "no roster table: no team is claimed");
  console.log(`${n - fails}/${n} passed`); if (fails) process.exit(1);
})();
