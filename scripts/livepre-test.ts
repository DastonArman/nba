/** Tests for the pregame read (src/livepre.ts) against a real SQLite copy of the stats schema. Run: npm run test:livepre */
import { DatabaseSync } from "node:sqlite";
import * as fs from "fs";
import { buildRead, storedRead, renderRead, liveReadSpend } from "../src/livepre";
import { gameFragment, startGame } from "../src/live";
import { checkRead, buildPack, packText } from "../src/livepack";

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
kb.exec(`CREATE TABLE sources(id INTEGER PRIMARY KEY, name TEXT); CREATE TABLE items(id INTEGER PRIMARY KEY, source_id INT, url TEXT, ep_status TEXT);
CREATE TABLE positions(id INTEGER PRIMARY KEY, item_id INT, speaker TEXT, facet TEXT, polarity TEXT, polarity_basis TEXT, centrality TEXT, summary TEXT, said_at TEXT, variant TEXT, status TEXT);
CREATE TABLE position_entities(position_id INT, entity TEXT); CREATE TABLE position_quotes(position_id INT, segment_id INT, quote TEXT, role TEXT);
CREATE TABLE source_ratings(person TEXT, strength TEXT, rating TEXT);
INSERT INTO sources VALUES (1,'The ALL NBA Podcast'); INSERT INTO items VALUES (1,1,'https://x/ep',  'live'), (2,1,'https://x/ep2','pending');
INSERT INTO positions VALUES (1,1,'Tim Legler','power_ranking','positive','firm','headline','Legler ranks Houston third.','2026-12-18','main','ok'),
 (2,1,'Tim Legler','expansion_protection','positive','firm','headline','Hypothetical protect list.','2026-12-18','main','ok'),
 (3,2,'Someone','team_eval','negative','firm','headline','Not live yet.','2026-12-18','main','ok');
INSERT INTO position_entities VALUES (1,'houston rockets'),(2,'houston rockets'),(3,'houston rockets');
INSERT INTO position_quotes VALUES (1,9,'Right now I got Houston. Number three.','thesis');
INSERT INTO source_ratings VALUES ('Tim Legler','iq','Gold');`);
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
  const now = new Date("2026-12-20T00:00:00Z");
  const pg = { away: { espn_id: "29", abbr: "MEM", name: "Memphis Grizzlies", short: "Grizzlies", record: "18-8" }, home: { espn_id: "10", abbr: "HOU", name: "Houston Rockets", short: "Rockets", record: "19-7" } };
  const qOf = (db: any) => async (sql: string, b: unknown[] = []) => (await db.prepare(sql).bind(...b).all()).results;
  const pack = await buildPack(qOf(env.STATS_DB), qOf(env.DB), pg, now);
  const txt = packText(pack, pg);
  ok(/\[P1\] Cam Spencer \(MEM\)/.test(txt) && /Kevin Durant \(HOU\): 27 games/.test(txt) && !/Barely Played/.test(txt), "pack: rotation by minutes, drops <3 games");
  ok(/EPM \+3 \(Dunks & Threes/.test(txt), "pack: EPM with source");
  ok(/\[L1\] Tim Legler, The ALL NBA Podcast, Dec 18 .*rated Gold for basketball IQ/.test(txt) && !/Hypothetical/.test(txt) && !/Not live yet/.test(txt), "pack: takes rated, hypotheticals + unpublished skipped");
  ok(/record 19-7 \(ESPN\)/.test(txt), "pack: record from ESPN");
  kb.exec("UPDATE source_ratings SET person = 'Tim Legler Jr.'");
  ok(/rated Gold for basketball IQ/.test(packText(await buildPack(qOf(env.STATS_DB), qOf(env.DB), pg, now), pg)), "pack: a Jr. in the ratings still matches the transcript name");
  kb.exec("UPDATE source_ratings SET person = 'Tim Legler'");

  // checker: keeps supported lines, drops invented numbers, unknown refs, unnamed speakers, fake quotes
  const chk = checkRead({ season: [{ side: "home", text: "Record 19-7.", refs: ["T-HOU"] }, { side: "away", text: "Record 30-1.", refs: ["T-MEM"] }],
    storylines: [{ text: "Tim Legler on The ALL NBA Podcast ranks them third: \"Right now I got Houston.\"", refs: ["L1"] }, { text: "Someone ranks them third.", refs: ["L1"] }, { text: "Legler: \"best team ever\"", refs: ["L1"] }, { text: "Ghost.", refs: ["Z9"] }, { text: "No refs.", refs: [] }],
    players: [{ ref: "P2", text: "27 games, efficient." }, { ref: "P2", text: "Scored 50 last night." }] }, pack);
  ok(chk.season.length === 1 && chk.storylines.length === 1 && chk.players.length === 1, `checker keeps only supported lines (${chk.dropped.map((d) => d.why).join("; ")})`);
  ok(chk.dropped.some((d) => /number not in cited evidence: 30/.test(d.why)) && chk.dropped.some((d) => /without naming Tim Legler/.test(d.why)) && chk.dropped.some((d) => /quote not found/.test(d.why)) && chk.dropped.some((d) => /unknown ref Z9/.test(d.why)), "checker reasons");

  let prompt = "", calls = 0;
  const fakeLlm = async (_e: any, _s: string, user: string) => { calls++; prompt = user; return { data: {
    season: [{ side: "away", text: "MEM <b>young</b>, record 18-8.", refs: ["T-MEM"] }, { side: "home", text: "HOU 18-8.", refs: ["T-HOU"] }],
    storylines: [{ text: "Tim Legler on The ALL NBA Podcast: \"Right now I got Houston. Number three.\"", refs: ["L1"] }, { text: "Invented 99.", refs: ["T-HOU"] }],
    players: [{ ref: "P2", text: "Efficient, 27 games." }] }, usd: 0.0021 }; };
  let budget = false;
  ok(await buildRead(env, g, async () => budget, now, fakeLlm) === null && calls === 0, "no budget = no call");
  budget = true;
  const read = await buildRead(env, g, async () => budget, now, fakeLlm);
  ok(read && calls === 1 && /\[I-MEM\]/.test(prompt), "built once from the pack");
  ok(read!.storylines.length === 1 && read!.dropped === 1 && read!.season.length === 2 && read!.takes[0]?.speaker === "Tim Legler" && read!.players[0].name === "Kevin Durant", "checked read saved with takes used");
  ok(await buildRead(env, g, async () => true, new Date("2026-12-20T00:05:00Z"), fakeLlm) === null && calls === 1, "second open reuses the saved read");
  const st = await storedRead(env, "401");
  ok(st?.status === "ok" && st.read?.stats_as_of === "2026-12-18", "stored");
  ok(Math.abs((await liveReadSpend(env, 0)) - 0.0021) < 1e-9, "spend counted toward the site cap");
  const html = renderRead(st!.read!, g, true);
  ok(html.includes("MEM &lt;b&gt;young&lt;/b&gt;") && html.includes("Durant") && html.includes(" open>") && html.includes("Right now I got Houston"), "render escapes + open before tip + quotes");
  ok(html.includes("PBPStats, as of 2026-12-18") && html.includes("checked line by line"), "render cites source");

  // failure path: stored as failed, live page unaffected
  const g2 = { ...g, id: "402" };
  await buildRead(env, g2, async () => true, new Date(), async () => { throw new Error("boom"); });
  ok((await storedRead(env, "402"))?.status === "failed", "failure recorded");

  // gameFragment: before Start only the scoreboard is read and no build is queued; after Start a live game queues one build, a final never does
  const summary = (state: string, id: string) => ({ header: { id, competitions: [{ status: { period: 1, displayClock: "5:00", type: { state } }, competitors: [{ homeAway: "home", score: "10", team: { id: "10", abbreviation: "HOU", displayName: "Houston Rockets" } }, { homeAway: "away", score: "8", team: { id: "29", abbreviation: "MEM", displayName: "Memphis Grizzlies" } }] }] }, boxscore: { players: [] }, plays: [] });
  const urls: string[] = [];
  const fetcherFor = (state: string, id: string) => (async (u: string) => { urls.push(String(u)); return new Response(JSON.stringify(String(u).includes("scoreboard") ? { events: [] } : summary(state, id))); }) as unknown as typeof fetch;
  let q0 = 0;
  const idle = await gameFragment(env, "405", { fetcher: fetcherFor("in", "405"), waitUntil: () => { q0++; }, budgetOk: async () => true });
  ok(idle.includes(">Start</button>") && idle.includes('data-state="idle"') && q0 === 0 && !urls.some((u) => u.includes("summary")), "unstarted: Start button, no summary fetch, no build");
  for (const [state, id, expect] of [["in", "403", 1], ["post", "404", 0]] as const) {
    await startGame(env, id, "daston");
    let queued = 0;
    const html2 = await gameFragment(env, id, { fetcher: fetcherFor(state, id), waitUntil: () => { queued++; }, budgetOk: async () => true });
    ok(queued === expect && (expect ? html2.includes("Writing the pregame read") : !html2.includes("pregame")), `${state}: queued ${queued}`);
  }
  await startGame(env, "403", "deanna");
  ok((kb.prepare("SELECT started_by FROM live_started WHERE event_id='403'").get() as any).started_by === "daston", "started state shared, first starter kept");
  console.log(`${n - fails}/${n} passed`);
  if (fails) process.exit(1);
})();
