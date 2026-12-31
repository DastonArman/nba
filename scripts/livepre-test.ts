/** Tests for the pregame read (src/livepre.ts) against a real SQLite copy of the stats schema. Run: npm run test:livepre */
import { DatabaseSync } from "node:sqlite";
import * as fs from "fs";
import { spendDb } from "./fixtures/spend-db";
import { whatHurts } from "../src/hurt";
import { writeRead, buildRead, queuedReads, queueRead, storedRead, unwritten, renderRead, freshenTick, changedMen, whosOut, liveReadSpend, callHaiku } from "../src/livepre";
import { gameFragment, queuedReadTick } from "../src/live";
import { pregameTick, missingEstimates } from "../src/pregame";
import { moreShots, edgeWords, checkRead, verdictProblem, reasonProblem, repairNote, mergeChecked, fillGaps, buildPack, packText, FORECAST, availOf, whyShooting, fixSpelling, episodeLink, recentGames, paperOf } from "../src/livepack";
import { rateTeams, worth, type RatedGame } from "../src/teamrating";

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
kb.exec(`CREATE TABLE sources(id INTEGER PRIMARY KEY, name TEXT); CREATE TABLE items(id INTEGER PRIMARY KEY, source_id INT, url TEXT, ep_status TEXT, title TEXT);
CREATE TABLE positions(id INTEGER PRIMARY KEY, item_id INT, speaker TEXT, facet TEXT, polarity TEXT, polarity_basis TEXT, centrality TEXT, summary TEXT, said_at TEXT, variant TEXT, status TEXT, speech_act TEXT, conviction TEXT); CREATE TABLE segments(id INTEGER PRIMARY KEY, start_s REAL);
CREATE TABLE position_entities(position_id INT, entity TEXT, role TEXT); CREATE TABLE position_quotes(position_id INT, segment_id INT, quote TEXT, role TEXT);
CREATE TABLE source_ratings(person TEXT, strength TEXT, rating TEXT);
INSERT INTO sources VALUES (1,'The ALL NBA Podcast'); INSERT INTO segments VALUES (9, 61.5);
INSERT INTO items VALUES (1,1,'https://www.youtube.com/watch?v=abc','live','Power rankings'), (2,1,'https://x/ep2','pending','Hidden');
INSERT INTO positions VALUES (1,1,'Tim Legler','team_eval','positive','firm','headline','Houston''s offense runs through Sengun in the post.','2026-12-18','main','ok','genuine','firm'),
 (2,1,'Tim Legler','expansion_protection','positive','firm','headline','Hypothetical protect list with defense.','2026-12-18','main','ok','genuine','firm'),
 (3,2,'Someone','team_eval','negative','firm','headline','Not live yet, bad defense.','2026-12-18','main','ok','genuine','firm'),
 (4,1,'Tim Legler','team_eval','negative','firm','headline','From tomorrow: the defense is bad.','2026-12-25','main','ok','genuine','firm'),
 (5,1,'Nobody Rated','defense','negative','firm','headline','Memphis cannot rebound.','2026-11-28','main','ok','genuine','firm');
INSERT INTO position_entities VALUES (1,'houston rockets','primary'),(2,'houston rockets','primary'),(3,'houston rockets','primary'),(4,'houston rockets','primary'),(5,'memphis grizzlies','primary');
INSERT INTO position_quotes VALUES (1,9,'Everything Houston does goes through Sengoon.','thesis');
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

// 30 teams, so ranks mean something: Houston is the best offense and Memphis the worst at protecting the ball.
stats.exec(`INSERT INTO snapshots(snapshot_id,source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES (2,'pbpstats','team_totals','2026-27','regular','team','2026-12-18','x','u',30,'ok')`);
for (let i = 1; i <= 30; i++) {
  const poss = 2600, own = { GamesPlayed: 26, OffPoss: poss, DefPoss: poss, Points: i === 10 ? 3172 : 2900 + i, OpponentPoints: 2950 - i, FG2M: 620, FG2A: 1200, FG3M: 340, FG3A: 950, FTA: 560, Turnovers: i === 29 ? 480 : 300 + i, OffRebounds: 290 + i, DefRebounds: 820, AtRimFGA: 560 + i }, opp = { ...own, Turnovers: i === 10 ? 460 : 340, OffRebounds: 280, DefRebounds: 830 };
  stats.exec(`INSERT OR IGNORE INTO teams(team_id,espn_id,abbr,name,updated_at) VALUES (${i},'${i}','T${i}','Team ${i}','x')`);
  for (const [split, v] of [["team", own], ["opponent", opp]] as const) stats.exec(`INSERT INTO stat_latest(source,dataset,season,phase,split,entity_kind,entity_id,vals,row_hash,snapshot_id) VALUES ('pbpstats','team_totals','2026-27','regular','${split}','team',${i},'${JSON.stringify(v)}','h',2)`);
}
const env: any = { DB: d1(kb), STATS_DB: d1(stats) };
const side = (id: string, abbr: string, name: string, color: string) => ({ id, abbr, name, short: name.split(" ").pop()!, score: 0, record: "18-8", color });
const g = { id: "401", away: side("29", "MEM", "Memphis Grizzlies", "#5d76a9"), home: side("10", "HOU", "Houston Rockets", "#ce1141") };

// Finished games behind the team ratings. Houston wins, Memphis loses; Durant plays 34 minutes in each of six games.
kb.exec("CREATE TABLE game_reports (event_id TEXT PRIMARY KEY, night TEXT, season TEXT, phase TEXT, home TEXT, away TEXT, home_score INT, away_score INT, status TEXT, facts TEXT)");
stats.exec("UPDATE teams SET abbr='HOU' WHERE espn_id='10'; UPDATE teams SET abbr='MEM' WHERE espn_id='29'");
stats.exec("INSERT INTO player_teams(player_id,season,team_id,games,minutes) VALUES (2,'2026-27',10,6,204)");
for (let i = 0; i < 6; i++) {
  kb.exec(`INSERT INTO game_reports VALUES ('r${i}','2026-11-${10 + 2 * i}','2026-27','regular','HOU','T5',110,100,'ok','{"decided":null}'),('q${i}','2026-11-${10 + 2 * i}','2026-27','regular','T6','MEM',108,100,'ok','{}')`);
  stats.exec(`INSERT INTO snapshots(snapshot_id,source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES (${500 + i},'espn','boxscore','2026-27','regular-season','r${i}','2026-11-${10 + 2 * i}','x','u',1,'ok')`);
  stats.exec(`INSERT INTO stat_rows(snapshot_id,entity_kind,entity_id,vals,row_hash) VALUES (${500 + i},'player',2,'{"MIN":34}','h')`);
}

(async () => {
  const now = new Date("2026-12-20T00:00:00Z");
  const pg = { away: { espn_id: "29", abbr: "MEM", name: "Memphis Grizzlies", short: "Grizzlies", record: "18-8" }, home: { espn_id: "10", abbr: "HOU", name: "Houston Rockets", short: "Rockets", record: "19-7" } };
  const qOf = (db: any) => async (sql: string, b: unknown[] = []) => (await db.prepare(sql).bind(...b).all()).results;
  const pack = await buildPack(qOf(env.STATS_DB), qOf(env.DB), pg, now);
  const txt = packText(pack, pg);
  const RECORDED = JSON.parse(fs.readFileSync("scripts/fixtures/pregame-replies.json", "utf8")) as Record<string, { pack: any; g: any; reply: any }>;
  ok(/\[P\d\] Kevin Durant \(HOU\):.*27 games/.test(txt) && !/Barely Played/.test(txt), "pack: picks regulars, never someone with 2 games");
  ok(/EPM \+3/.test(txt) && !/on[- ]off/i.test(txt), "pack: EPM named, no on/off numbers");
  ok(/\[L2\] Tim Legler, Dec 18, rated Gold for basketball IQ/.test(txt) && !/Hypothetical|Not live yet|From tomorrow/.test(txt), "pack: rated takes; hypotheticals, unpublished and future-dated ones skipped");
  ok(/Cam|Nobody Rated, Nov 28 \(OLDER THAN TWO WEEKS/.test(txt), "pack: an old take is marked with its date");
  ok(/goes through Sengun\./.test(txt), "pack: a misheard name in a quote is fixed");
  ok(pack.items.find((i) => i.speaker === "Tim Legler")?.link === "https://www.youtube.com/watch?v=abc&t=61", "pack: link opens the episode at the quote");
  ok(/record 19-7 \(ESPN\)/.test(txt) && /offense 1st \(122\)/.test(txt), "pack: record from ESPN, ranks among 30");
  ok(/\[PAPER\] On paper: HOU/.test(txt) && /Where the gap is widest/.test(txt), "pack: favorite and the biggest gap");
  ok(pack.items.some((i) => i.kind === "matchup" && /MEM's rank at avoiding turnovers is 30th of 30 \(\d+%\); HOU's rank at forcing them is/.test(i.text) && /Edge HOU/.test(i.text)), "pack: weakness against strength becomes a matchup");
  { // Dec 27 2026: "Portland" was not known as a name for the Trail Blazers, so Detroit's rank was held against Portland's route and a right verdict was thrown away
    const it = (id: string, s: "home" | "away" | null, kind: string, text: string) => ({ id, side: s, kind, text }) as any, por: any = { items: [it("PAPER", "home", "paper", "On paper: DET has a modest edge."), it("T-POR", "away", "team", "Portland Trail Blazers: offensive rebounding 6th (33%)"), it("T-DET", "home", "team", "Detroit Pistons: offensive rebounding 24th (28%)")], out: [], people: [] };
    const v = (t: string) => reasonProblem("verdict", t, [], por);
    ok(v("Detroit should win by a modest margin. Portland's route is its offensive glass, sixth in the league.") === "" && /ranks 24th/.test(v("Portland should win. Detroit's route is its offensive glass.")), "real read: Portland's route is judged by Portland's rank");
    const ind: any = { items: [it("PAPER", "home", "paper", "On paper: DEN has a modest edge."), it("T-IND", "away", "team", "Indiana Pacers: offensive rebounding 29th (25%)"), it("T-DEN", "home", "team", "Denver Nuggets: offensive rebounding 27th (27%)")], out: [], people: [] }, w = (t: string) => reasonProblem("verdict", t, [], ind);
    ok(w("Denver should win, but only modestly. Indiana's route is the glass: Denver is 27th at recovering its own misses, while Indiana is 5th at grabbing defensive rebounds.") === "" && w("Denver should win, but only modestly. Indiana's route is the defensive glass, against a Denver team that is 27th at getting its own misses back.") === "" && /ranks 29th/.test(w("Denver should win. Indiana's route is the offensive glass.")), "real read: the other team's weakness is not mistaken for the route");
    ok(w("Denver has a modest edge. Indiana's route to an upset is to control the defensive glass and deny second chances.") === "" && /ranks 29th/.test(w("Denver should win. Indiana's route is second chances.")), "real read: denying second chances is defensive rebounding, not offensive");
    ok(/way to lose/.test(w("Denver should win comfortably. Denver's path to losing is its own three-point shooting, where Indiana is 24th at limiting threes.")), "real read: the underdog's weakness is not the favorite's danger");
    // about three of ESPN's notes in ten say what is hurt without brackets, and those men stood on the page with no reason
    const hurts: [string, string][] = [["Green (knee) is out", "knee"], ["Kuminga (right shoulder AC joint sprain) will miss 3-4 weeks", "right shoulder AC joint sprain"], ["Curry hyperextended his right knee during Sunday's game against the Timberwolves", "right knee"], ["Horford will not play in Monday's game against the Suns for rest purposes", "rest"], ["The Thunder announced that Mitchell suffered a torn ACL and MCL in his left knee", "torn ACL and MCL"], ["Turner sustained a sprained right MCL sprain according to Marc J. Spears", "sprained right MCL"], ["Traore will be re-evaluated in 8-10 weeks due to a right hamstring strain", "right hamstring strain"], ["Riley will not return due to a migraine", "migraine"], ["Green will not play in Monday's game against the Suns", ""], ["Head coach Steve Kerr said Murray works his way back with the rest of the group", ""], ["Porzingis announced that he's stepping away from basketball.", ""]];
    for (const [t, want] of hurts) ok(whatHurts(t) === want, `what is hurt: ${want || "nothing said"}`, whatHurts(t));
    const gs: any = { items: [it("PAPER", "away", "paper", "On paper: MIN has a modest edge."), it("T-GS", "home", "team", "Golden State Warriors: avoiding turnovers 26th (16%)"), it("T-MIN", "away", "team", "Minnesota Timberwolves: avoiding turnovers 18th (15%)")], out: [], people: [] }, x = (t: string) => reasonProblem("verdict", t, [], gs);
    ok(x("Minnesota should win. Golden State has no clear route, so Minnesota would have to slip up on avoiding turnovers.") === "" && /ranks 26th/.test(x("Minnesota should win. Golden State's clear route is avoiding turnovers.")), "real read: saying a team has no route names none");
  }
  ok(moreShots("Victor Wembanyama", "doubtful") === "Wembanyama is doubtful, which would leave more shots for him" && moreShots("Shai Gilgeous-Alexander", "out").startsWith("Gilgeous-Alexander is out,"), "pack: a doubtful star is never called out");
  ok(edgeWords("When OKC has the ball: OKC's rank at avoiding turnovers is 2nd of 30 (11%); HOU's rank at forcing them is 22nd (13%). Edge OKC: its strength meets a weakness.") === "OKC's rank at avoiding turnovers is 2nd of 30 (11%); HOU's rank at forcing them is 22nd (13%)" && !/unusual shooting night/.test(txt), "pack: the underdog's edge says which side of the ball it is", /best route[^\n]*/.exec(txt)?.[0]);
  kb.exec("UPDATE source_ratings SET person = 'Tim Legler Jr.'");
  ok(/rated Gold for basketball IQ/.test(packText(await buildPack(qOf(env.STATS_DB), qOf(env.DB), pg, now), pg)), "pack: a Jr. in the ratings still matches the transcript name");
  kb.exec("UPDATE source_ratings SET person = 'Tim Legler'");

  // the margin behind [PAPER], saved before tip (src/pregame.ts)
  const side0 = (rating: number, men: any[] = []) => ({ rating, b2b: false, men }), at2 = (a: any, h: any) => paperOf(a, h, 2);
  const star = { avail: "out" as const, worth: 5, played: 1 };
  ok(at2(side0(4), side0(4)).margin === 2 && at2(side0(0), side0(6)).margin === 8, "paper margin is home minus away plus home court");
  ok(at2(side0(4), { ...side0(4), b2b: true }).margin === 0.5 && at2({ ...side0(4), b2b: true }, side0(4)).margin === 3.5, "a second night in a row costs 1.5");
  ok(at2(side0(4), side0(4, [star])).margin === -3 && at2(side0(4, [star]), side0(4)).margin === 7, "a missing star takes his worth off his team");
  ok(at2(side0(4), side0(4, [{ ...star, avail: "questionable" }])).lost.home === 2.5 && at2(side0(4), side0(4, [{ ...star, avail: "probable" }])).lost.home === 0 && at2(side0(4), side0(4, [{ ...star, played: 0.1 }])).lost.home === 5, "half for questionable, nothing for probable; games already missed don't shrink it, because the rating adds them back");
  // the team ratings themselves (src/teamrating.ts)
  ok(worth(4, 2, 36) === 3.75 && worth(4, null, 24) === 3 && worth(null, 1, 24) === 1.5 && worth(null, null, 48) === 0.5 && worth(-5, -5, 30) === 0, "worth: EPM and DARKO averaged over a -2 player, for his minutes; unrated is -1.5; never below zero");
  const five = (b: number, skip = 0) => new Map([0, 1, 2, 3, 4, 5].map((i) => [b + i, 30] as [number, number]).filter(([p]) => p !== skip));
  const gm = (night: string, home: string, away: string, margin: number, skip = 0): RatedGame => ({ night, home, away, margin, mins: { home: five(home.charCodeAt(0) * 100, skip), away: five(away.charCodeAt(0) * 100, skip) } });
  const day = (i: number) => new Date(Date.UTC(2026, 10, 1 + 2 * i)).toISOString().slice(0, 10), A0 = "A".charCodeAt(0) * 100, val = (p: number) => (p === A0 ? 6 : 0);
  const even = rateTeams([0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => [gm(day(i), i % 2 ? "A" : "B", i % 2 ? "B" : "A", i % 2 ? 12 : -8)]), val);
  ok(even.teams.get("A")!.asPlayed > 2.5 && even.teams.get("A")!.asPlayed < 5 && Math.abs(even.teams.get("A")!.asPlayed + even.teams.get("B")!.asPlayed) < 1e-9, "ratings: ten better than B, home court aside, pulled toward average");
  ok(even.teams.get("A")!.regulars.get(A0) === 6 && even.teams.get("A")!.healthy === even.teams.get("A")!.asPlayed, "ratings: with nobody out, the healthy rating is the played one");
  const sched = rateTeams([...Array(10).keys()].flatMap((i) => [gm(day(i), "A", "C", 5), gm(day(i), "B", "D", 5), ...(i < 8 ? [gm(day(20 + i), "C", "D", 15)] : [])]), () => 0);
  ok(sched.teams.get("A")!.asPlayed > sched.teams.get("B")!.asPlayed + 1, "ratings: the same margins against a better opponent rate higher");
  const hurt = rateTeams([...Array(12).keys()].map((i) => gm(day(i), i % 2 ? "A" : "B", i % 2 ? "B" : "A", 0, i >= 6 ? A0 : 0)), val).teams.get("A")!;
  ok(hurt.healthy > hurt.asPlayed + 0.5 && hurt.regulars.has(A0), "ratings: games played without a star count for more once he is back");
  const noBox = rateTeams([...Array(12).keys()].map((i) => ({ ...gm(day(i), i % 2 ? "A" : "B", i % 2 ? "B" : "A", 0), ...(i >= 6 ? { mins: { home: new Map(), away: new Map() } } : {}) })), val).teams.get("A")!;
  ok(noBox.healthy === noBox.asPlayed, "ratings: a score with no box score yet calls nobody absent");
  const sold = rateTeams([...Array(6).keys()].map((i) => gm(day(i), "A", "B", 0)).concat([{ ...gm(day(9), "C", "D", 0), mins: { home: new Map([[A0, 30]]), away: new Map() } }]), val);
  ok(!sold.teams.get("A")!.regulars.has(A0), "ratings: a traded player is no longer missed by his old team");
  // a trade (Daston, Dec 30 2026): A's star, worth 6, goes to B after 16 even games; both teams count today's men at once, and nothing changes when he first plays
  const evens = [...Array(16).keys()].flatMap((i) => [gm(day(i), i % 2 ? "A" : "B", i % 2 ? "B" : "A", i % 2 ? 2 : -2), gm(day(i), i % 2 ? "C" : "D", i % 2 ? "D" : "C", i % 2 ? 2 : -2)]), men0 = (o: Record<number, string> = {}) => new Map(["A", "B", "C", "D"].flatMap((t) => [...five(t.charCodeAt(0) * 100).keys()].map((p) => [p, o[p] ?? t] as [number, string])).filter(([, t]) => t));
  const T0 = rateTeams(evens, val, { on: men0() }).teams, T1 = rateTeams(evens, val, { on: men0({ [A0]: "B" }) }).teams, cutT = rateTeams(evens, val, { on: men0({ [A0]: "" }) }).teams, h = (T: typeof T0, t: string) => T.get(t)!.healthy;
  ok(Math.abs(h(T1, "B") - h(T0, "B") - 6) < 1e-6 && Math.abs(h(T1, "A") - h(T0, "A") + 6) < 1e-6 && Math.abs(h(T1, "C") - h(T0, "C")) < 1e-6 && T1.get("B")!.regulars.get(A0) === 6 && T1.get("A")!.left.get(A0) === 6 && T1.get("B")!.asPlayed === T0.get("B")!.asPlayed, "ratings: a trade moves his whole worth from one team to the other the same day; what they have done so far stays");
  ok(Math.abs(h(cutT, "A") - h(cutT, "C") - (h(T0, "A") - h(T0, "C")) + 6) < 1e-6 && Math.abs([...cutT.values()].reduce((s, t) => s + t.healthy, 0)) < 1e-6, "ratings: a man waived comes off his team, and the ratings still add up to zero");
  const played1 = { ...gm(day(16), "B", "D", 2 + 6), mins: { home: new Map([...five("B".charCodeAt(0) * 100), [A0, 30] as [number, number]]), away: five("D".charCodeAt(0) * 100) } }, T2 = rateTeams([...evens, played1], val, { on: men0({ [A0]: "B" }) }).teams;
  ok(Math.abs(h(T2, "B") - h(T1, "B")) < 0.15 && Math.abs(h(T2, "A") - h(T1, "A")) < 0.15, "ratings: his first game for the new team, as good as he should make it, moves neither");
  // a star back from a long absence (Fable's check, Dec 29 2026): his team's number must not fall the night he plays his fifth game
  const know = { was: new Set([A0]), back: new Map([["A", new Map([[A0, 30]])]]) };
  const backIn = (k: number) => rateTeams([...Array(20 + k).keys()].map((i) => gm(day(i), i % 2 ? "A" : "B", i % 2 ? "B" : "A", i < 20 ? 0 : i % 2 ? 6 : -6, i < 20 ? A0 : 0)), val, k < 5 ? know : { was: know.was }).teams;
  const goneT = backIn(0), gone = goneT.get("A")!, four = backIn(4).get("A")!, fifth = backIn(5).get("A")!, lift = (t: string) => goneT.get(t)!.healthy - goneT.get(t)!.asPlayed;
  ok(Math.abs(lift("A") - lift("B") - 6) < 1e-6 && Math.abs(gone.healthy + goneT.get("B")!.healthy) < 1e-6 && gone.regulars.get(A0) === 6, "ratings: a man out all season adds his whole worth to the healthy rating, so taking it off again gives the team as it played");
  ok(four.regulars.has(A0) && fifth.regulars.has(A0) && fifth.healthy > four.healthy - 0.2 && fifth.healthy > fifth.asPlayed + 1.5, "ratings: the fifth game back doesn't make the team worse");
  ok(fifth.after.get(A0) === "" && rateTeams([...Array(25).keys()].map((i) => gm(day(i), i % 2 ? "A" : "B", i % 2 ? "B" : "A", 0, i < 20 ? A0 : 0)), val).teams.get("A")!.after.get(A0) === day(20), "ratings: missed games count from the start for last season's regular, from his first game for anyone else");
  const early = async (full: number | null) => { kb.prepare("UPDATE game_reports SET facts=? WHERE home='HOU'").run(JSON.stringify({ decided: full == null ? null : { full } })); return (await buildPack(qOf(env.STATS_DB), qOf(env.DB), pg, now, { paperOnly: true })).paper!.sides.home.rating; };
  const e0 = await early(null), e20 = await early(20); await early(null);
  ok(e20 > e0 + 2, "ratings: a game decided early counts at the margin when it was decided");
  const cut = async () => (await buildPack(qOf(env.STATS_DB), qOf(env.DB), pg, now, { paperOnly: true })).paper!, whole0 = await cut();
  stats.exec("UPDATE players SET team_espn_id=NULL WHERE player_id=2"); const waived = await cut(); stats.exec("UPDATE players SET team_espn_id='10' WHERE player_id=2");
  ok(whole0.lost.home === 0 && waived.lost.home === 0 && !waived.sides.home.men.length, "a man who left the roster is not one of tonight's absences: his worth comes out of the rating itself (the trade tests above)");
  const box = (id: string, tip: string | null, d: string) => { // Houston wins by 5, with the tip saved or not
    const sid = Number(stats.prepare("INSERT INTO snapshots(source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES ('espn','boxscore','2026-27','regular-season',?,?,'x','u',2,'ok') RETURNING snapshot_id").get(id, d)!.snapshot_id);
    for (const [pid, pts, pm] of [[1, 10, 25], [4, 5, -25]]) stats.prepare("INSERT INTO stat_rows(snapshot_id,entity_kind,entity_id,vals,row_hash) VALUES (?,'player',?,?,'h')").run(sid, pid, JSON.stringify({ PTS: pts, "+/-": pm }));
    if (tip) stats.prepare("INSERT INTO game_plays(event_id,tip_utc,status,fetched_at) VALUES (?,?,'ok','x')").run(id, tip);
    return () => { stats.prepare("DELETE FROM stat_rows WHERE snapshot_id=?").run(sid); stats.prepare("DELETE FROM snapshots WHERE snapshot_id=?").run(sid); stats.prepare("DELETE FROM game_plays WHERE event_id=?").run(id); };
  };
  const restOn = async (iso: string) => (await buildPack(qOf(env.STATS_DB), qOf(env.DB), pg, new Date(iso), { paperOnly: true })).paper!.sides;
  let undo = box("b1", "2026-12-19T20:30Z", "2026-12-19");
  ok((await restOn("2026-12-20T17:00:00Z")).home.b2b === true && (await restOn("2026-12-21T17:00:00Z")).home.b2b === false, "an afternoon game yesterday is still a second night in a row"); undo();
  undo = box("b2", "2026-12-20T01:00Z", "2026-12-20");
  ok((await restOn("2026-12-20T17:00:00Z")).home.b2b === true && (await restOn("2026-12-19T17:00:00Z")).home.b2b === false, "last night's late game too"); undo();
  undo = box("b3", null, "2026-12-20");
  ok((await restOn("2026-12-20T17:00:00Z")).home.b2b === true, "with no saved tip time, the stored UTC date decides as before"); undo();
  const only = await buildPack(qOf(env.STATS_DB), async (sql, b = []) => { if (!/game_reports/.test(sql)) throw new Error("library read"); return qOf(env.DB)(sql, b); }, pg, now, { paperOnly: true });
  ok(only.paper!.margin === pack.paper!.margin && only.items.some((i) => i.id === "PAPER") && !only.items.some((i) => i.kind === "take"), "the saved margin is the pregame read's own, and saving it never reads the library");

  const board = (state: string, tip: string) => (async () => new Response(JSON.stringify({ events: [{ id: "900", date: tip, competitions: [{ status: { type: { state } }, competitors: [{ homeAway: "home", team: { id: "10", abbreviation: "HOU", displayName: "Houston Rockets" }, records: [{ summary: "19-7" }] }, { homeAway: "away", team: { id: "29", abbreviation: "MEM", displayName: "Memphis Grizzlies" }, records: [{ summary: "18-8" }] }] }] }] }))) as unknown as typeof fetch;
  const saved = () => kb.prepare("SELECT * FROM pregame_estimates WHERE event_id='900'").get() as any;
  const tipT = "2026-12-20T23:00:00Z", at = (h: string) => new Date(`2026-12-20T${h}:00Z`);
  await pregameTick(env, at("16:04"), board("pre", tipT)); const s1 = saved();
  ok(s1.home === "HOU" && s1.first_margin === s1.margin && Math.abs(s1.margin - pack.paper!.margin) < 0.01 && JSON.parse(s1.facts).rating.home > 0 && s1.v === 5, "a game today is saved with its ingredients");
  stats.exec("INSERT INTO injury_latest(player_id,status,reported_at,short_comment,row_hash,first_seen,last_seen) VALUES (2,'Out','2026-12-20T17:00:00Z','Durant (knee) is out for Sunday''s game.','h','x','x')");
  await pregameTick(env, at("16:14"), board("pre", tipT)); ok(saved().saved_at === s1.saved_at, "not redone every ten minutes hours before tip");
  await pregameTick(env, at("22:54"), board("pre", tipT)); const s2 = saved();
  ok(s2.margin < s1.margin - 1 && s2.first_margin === s1.margin && JSON.parse(s2.facts).men.home[0].name === "Kevin Durant", "a late scratch moves the last estimate; the first is kept");
  { const q = (x: any) => JSON.parse(x.facts).asks; ok(Array.isArray(q(s1)) && Array.isArray(q(s2)) && q(s2).length <= 3 && !q(s1).some((x: any) => x.out?.name === "Kevin Durant") && !q(s2).some((x: any) => x.men?.some((m: any) => m.name === "Kevin Durant")), `tonight's questions are saved with it, from the same injury list: ${JSON.stringify(q(s2))}`); }
  await pregameTick(env, at("23:04"), board("pre", tipT)); await pregameTick(env, at("23:14"), board("in", tipT));
  ok(saved().saved_at === s2.saved_at, "nothing is written after the scheduled tip, even if the game starts late");
  ok(await pregameTick(env, at("16:05"), board("pre", tipT)) === null, "runs every ten minutes, not every minute");
  kb.exec("CREATE TABLE gr_keep AS SELECT * FROM game_reports; DELETE FROM game_reports"); kb.exec("INSERT INTO game_reports(event_id,night,phase,home,away,status) VALUES ('900','2026-12-20','regular','HOU','MEM','ok'),('901','2026-12-20','regular','SA','NY','ok'),('902','2026-12-18','regular','SA','NY','ok')");
  ok((await missingEstimates(env, new Date("2026-12-21T13:00:00Z"))).join() === "NY at SA 2026-12-20", "a finished game with no estimate is reported, but not games from before the first save");
  kb.exec("DELETE FROM game_reports; INSERT INTO game_reports SELECT * FROM gr_keep; DROP TABLE gr_keep"); stats.exec("DELETE FROM injury_latest");

  // helpers
  const t0 = new Date("2026-12-23T22:00:00Z");
  ok(availOf("Out", "Curry (elbow) is out for Tuesday's game against the Mavericks.", t0, "2026-12-22T20:00:00Z", 1) === "unclear", "out for a game already played is not out tonight");
  ok(availOf("Out", "Embiid (knee) is out for Wednesday's game against the Rockets.", t0, "2026-12-22T20:00:00Z") === "out", "out for tonight is out");
  ok(availOf("Out", "Embiid (ankle) is listed as questionable for Wednesday's game versus the Clippers.", t0, "2026-12-23T01:16:00Z") === "questionable", "ESPN's Out next to a note that he is questionable tonight is questionable (Embiid and Shamet, Dec 27 2026)");
  ok(availOf("Out", "Embiid (ankle) was listed as questionable but is out for Wednesday's game.", t0, "2026-12-23T18:00:00Z") === "out", "questionable, then ruled out, is out");
  ok(availOf("Day-To-Day", "Brunson (wrist) is questionable for Wednesday's game.", t0, "2026-12-23T18:00:00Z") === "questionable", "questionable stays questionable");
  ok(fixSpelling("I love what Zubats does", ["Ivica Zubac"]) === "I love what Zubac does" && fixSpelling("I love what Curry does", ["Ivica Zubac"]) === "I love what Curry does", "spelling fix touches only near misses");
  ok(episodeLink("https://show.com/", 5) === null && episodeLink("javascript:alert(1)", 5) === null && episodeLink("https://show.com/ep/12", 5) === "https://show.com/ep/12", "a homepage or a non-web link is no episode link");
  ok(["https://feeds.megaphone.fm/some-show", "https://rss.art19.com/some-show", "https://paid.example.fm/content/abc.rss?t=1"].every((u) => episodeLink(u, 5) === null) && episodeLink("https://www.youtube.com/watch?v=a", null) !== null, "a podcast feed is no episode link");
  const shots = (rimA: number, rimM: number, a3: number, m3: number) => ({ AtRimFGA: rimA, AtRimFGM: rimM, ShortMidRangeFGA: 100, ShortMidRangeFGM: 45, FG3A: a3, FG3M: m3, FG2A: rimA + 100, FTA: 60, Points: 500 });
  ok(/better on threes \(makes 45%, up from 35% last season, 200 shots; luck\)/.test(whyShooting(shots(100, 65, 200, 90), shots(100, 65, 200, 70))), "why shooting: a hot three-point year is marked luck");
  ok(recentGames([{ split: "1", d: "2026-12-18", pid: 1, team: "10", vals: '{"PTS":10,"+/-":25}' }, { split: "1", d: "2026-12-18", pid: 2, team: "29", vals: '{"PTS":5,"+/-":-25}' }], "10")[0]?.margin === 5, "recent game: margin from the box score");

  // checker, one bad line of each kind
  const T = "T-HOU", bad = (text: string, refs = [T]) => checkRead({ watch: [{ lead: "Point", text, refs }] }, pack).dropped.find((d) => d.where === "watch")?.why ?? "";
  ok(/number not in cited evidence: 99/.test(bad("Houston won 99.")) && /unknown ref/.test(bad("Fine.", ["Z9"])) && /no evidence/.test(bad("Fine.", [])), "checker: invented number, unknown ref, no ref");
  ok(/thinks out loud/.test(bad("Houston is 1st, wait, fine.")) && /filler/.test(bad("This is worth watching.")) && /on\/off/.test(bad("Better with him on the floor.")) && /sources/.test(bad("Analysts say Houston is good.")), "checker: self-correction, filler, on/off, talk about sources");
  ok(bad("Houston keeps the 76ers off the glass.") === "", "checker: 76ers is a name, not a number");
  ok(/rank not in/.test(bad("Houston is 17th on offense.")) || /number not in/.test(bad("Houston is 17th on offense.")), "checker: wrong rank");
  ok(/without citing him/.test(bad("Durant makes it work.")) && /turned a rank/.test(bad("They are 1st-worst.")), "checker: uncited player, turned-around rank");
  ok(/quote not found/.test(bad('It is "the best team ever built".', ["L2"])) && bad('"Everything Houston does" says it.', ["L2"]) === "", "checker: fake quote dropped, real one kept");
  ok(/one player/.test(bad("Fine shooter.", [pack.items.find((i) => i.kind === "player")!.id])), "checker: a watch point about one healthy player is dropped");

  { // the Dec 25 2026 Philly at Lakers mistake: 3rd at forcing turnovers, called poor
    const both = { ...pack, items: [...pack.items, { id: "M9", side: null, kind: "matchup" as const, chip: "Turnovers", text: "When MEM has the ball: MEM's rank at avoiding turnovers is 1st of 30 (12%); HOU's rank at forcing them is 3rd (15%). Strength against strength: both are among the best." }] };
    const why = (text: string) => checkRead({ watch: [{ lead: "Turnovers", text, refs: ["M9"] }] }, both).dropped.find((d) => d.where === "watch")?.why ?? "";
    ok(/top-five strength/.test(why("Memphis is 1st at avoiding them and meets a poor Houston defense.")) && why("Memphis is 1st at avoiding them and Houston is 3rd at forcing them, so neither side is weak here.") === "", "checker: a top-five strength can't be called poor");
  }

  { // the same read's next try: the example's words, wrong for this game
    const phi: any = { items: [{ id: "PAPER", side: "home", kind: "paper", text: "On paper: LAL has a modest edge." }, { id: "T-PHI", side: "away", kind: "team", text: "Philadelphia 76ers: offensive rebounding 30th (26%), getting to the line 11th (29 free throws per 100 shots). forcing turnovers 8th (14% of plays)" }], out: [], people: [] };
    ok(/oversells/.test(verdictProblem("Lakers should win, and it isn't especially close.", phi)) && /ranks 30th/.test(reasonProblem("verdict", "Lakers should win. Philadelphia's only real path is winning the offensive glass and forcing turnovers.", [], phi)), "checker: an oversold edge and a path the team is bad at are sent back");
    ok(reasonProblem("verdict", "Lakers have a modest edge. Philadelphia's path is forcing turnovers, but it is 30th on the offensive glass.", [], phi) === "" && verdictProblem("A close game; the Lakers have a modest edge.", phi) === "", "checker: a fair verdict passes");
  }

  { // lines from the first five real reads (Dec 25 2026) whose facts were right and whose reasoning was not
    const tm = (id: string, side: "away" | "home", text: string) => ({ id, side, kind: "team" as const, text }), mk = (items: any[], out: any[] = [], people: string[] = []): any => ({ items, out, people });
    const why = (p: any, where: "verdict" | "watch" | "season away" | "season home", text: string, refs: string[]) => { const [k, side] = where.split(" "); const r = checkRead(k === "verdict" ? { verdict: { text, refs } } : k === "watch" ? { watch: [{ lead: "Point", text, refs }] } : { season: [{ side, text, refs }] }, p); return r.dropped.find((d) => d.where === where && d.text)?.why ?? ""; };
    const ny = mk([{ id: "PAPER", side: "away", kind: "paper", text: "On paper: SA is the clear favorite." }, tm("T-SA", "away", "San Antonio Spurs: net rating 1st of 30 (+10), offense 5th (118), defense 1st (107). getting to the line 12th (28), avoiding turnovers 3rd"), tm("T-NY", "home", "New York Knicks: net rating 12th of 30 (+2). getting to the line 29th (23 free throws per 100 shots), avoiding turnovers 7th (13% of plays)")]);
    ok(/ranks 29th/.test(why(ny, "verdict", "San Antonio should win. New York's route is the free-throw line and Towns, since the Spurs rarely foul.", ["PAPER", "T-NY"])) && /ranks 29th/.test(why(ny, "watch", "Towns living at the line is the one route that changes the game for New York.", ["T-NY"])), "real read: a closed route is sent back, in the verdict and in a watch point");
    ok(/neither 1st nor 30th/.test(why(ny, "season home", "They lose the ball least of anyone (13%, 7th).", ["T-NY"])) && why(ny, "season away", "They stop people better than anyone, 1st on defense.", ["T-SA"]) === "", "real read: 7th is not the least of anyone; 1st is");
    ok(why(ny, "season home", "They look after the ball, 7th at avoiding turnovers.", ["T-NY", "R-NY"]) === "" && /unknown ref/.test(why(ny, "season home", "Fine team.", ["R-NY"])), "real read: a made-up id no longer sinks a line its real ids support");
    const gs = mk([{ id: "PAPER", side: null, kind: "paper", text: "On paper: close to even, neither side has a real edge." }, tm("T-DEN", "away", "Denver Nuggets: offense 7th (117), defense 15th (114)."), tm("T-GS", "home", "Golden State Warriors: offense 12th (115)."), { id: "I-DEN-1", side: "away", kind: "injury", name: "Rui Hachimura", text: "Rui Hachimura is out." }, { id: "L1", side: "home", kind: "take", speaker: "Tim Legler", tier: 0, date: "Dec 16", text: "Tim Legler, Dec 16: Bassey steadies the middle." }], [{ side: "away", name: "Rui Hachimura", avail: "out", regular: true }], ["Rui Hachimura", "Charles Bassey"]);
    ok(/own missing player/.test(why(gs, "verdict", "Toss-up. Denver's best route is Hachimura's absence making the rebounding the story.", ["PAPER", "I-DEN-1"])) && why(gs, "verdict", "Toss-up. Golden State's route is Hachimura's absence.", ["PAPER", "I-DEN-1"]) === "", "real read: a team's own missing player is not its route, but can be the other side's");
    ok(/top-ten rank/.test(why(gs, "season away", "Average overall, with no real strength: 7th on offense but 15th on defense.", ["T-DEN"])) && /close games/.test(why(gs, "watch", "Golden State's close-game form has been poor.", ["T-GS"])) && /sources/.test(why(gs, "watch", "Legler credits him with steadying the middle.", ["L1"])), "real read: 7th is a strength, close games need evidence, no crediting");
    const okc = mk([tm("T-MIN", "home", "Minnesota Timberwolves: defense 3rd."), { id: "M1", side: "away", kind: "matchup", text: "Hartenstein and Holmgren at the rim. Edge OKC." }, { id: "I-MIN-1", side: "home", kind: "injury", text: "Anthony Edwards is out." }], [{ side: "away", name: "Chet Holmgren", avail: "out", regular: true }, { side: "home", name: "Anthony Edwards", avail: "out", regular: true }], ["Chet Holmgren", "Isaiah Hartenstein", "Anthony Edwards"]);
    ok(/as if Hartenstein is out/.test(why(okc, "watch", "Hartenstein and Holmgren's absence makes that easier to exploit.", ["M1"])) && /roster change/.test(why(okc, "season home", "A roster change to watch is Edwards out.", ["T-MIN", "I-MIN-1"])), "real read: a healthy player is not absent, an injury is not a roster change");
    const phl = mk([tm("T-PHI", "away", "Philadelphia 76ers: avoiding turnovers 1st (11% of plays), forcing turnovers 14th (14% of plays)"), { id: "M1", side: null, kind: "matchup", text: "Strength against strength: PHI and LAL are both among the best at this." }]);
    ok(/ranks 14th/.test(why(phl, "season away", "Good at protecting the ball and at forcing turnovers, but slow.", ["T-PHI"])) && why(phl, "season away", "Good at protecting the ball, but poor at forcing turnovers.", ["T-PHI"]) === "" && /strength meets strength/.test(why(phl, "watch", "That is the one matchup edge that favors Philly.", ["M1"])) && why(phl, "watch", "Neither side has an edge here.", ["M1"]) === "", "real read: 14th is not good, and strength against strength favors nobody");
  }

  // recorded, unedited Haiku-written replies for real games (Dec 23 2026)
  for (const [k, was] of Object.entries(RECORDED)) {
    // written before the rule against forecasts from makes (Dec 31 2026): five lines broke it, and nothing else is wrong with them
    const broke = checkRead(was.reply, was.pack).dropped; ok(broke.length === ({ "HOU-PHI": 1, "TOR-MEM": 4 } as Record<string, number>)[k] || !broke.length, `recorded ${k}: only the lines that forecast are dropped (${broke.length})`);
    const x = { ...was, reply: JSON.parse(JSON.stringify(was.reply).replace(/should (?:warm up|bounce back)/g, "are below his usual").replace("Hot threes (39%, up from 34%) should cool", "His threes are up (39%, up from 34%)").replace("unusually cold", "unusually poor")) };
    const c = checkRead(x.reply, x.pack);
    ok(c.verdict && c.season.length === 2 && c.watch.length >= 2 && c.players.length >= 3 && !repairNote(c, x.pack), `recorded ${k}: whole after the check (${c.dropped.map((d) => d.why).join("; ")})`);
    const ruined = checkRead({ ...x.reply, verdict: { text: "They win by 77.", refs: ["PAPER"] }, season: x.reply.season.slice(0, 1) }, x.pack), note = repairNote(ruined, x.pack) ?? "";
    ok(/the verdict, the home season line/.test(note) && /They win by 77/.test(note), `recorded ${k}: a missing verdict and season line ask for one repair`);
    ok(mergeChecked(ruined, c).verdict?.text === c.verdict!.text && mergeChecked(ruined, c).season.length === 2, `recorded ${k}: repair fills the holes`);
    const plain = fillGaps(ruined, x.pack, x.g); ok(plain.verdict && plain.season.length === 2 && !/undefined|null/.test(JSON.stringify([plain.verdict, plain.season])), `recorded ${k}: code writes a plain verdict and season line if repair fails`);
  }

  { const x = RECORDED["HOU-PHI"] as any; ok(/watch point on Joel Embiid being out/.test(repairNote(checkRead(x.first, x.pack), x.pack) ?? ""), "recorded HOU-PHI, first try: silent on a newly out star, so it is sent back"); }

  // building
  const good = { verdict: { text: "Houston should win. <b>Best</b> offense.", refs: ["PAPER", "T-HOU"] }, season: [{ side: "away", text: "Careless with the ball.", refs: ["T-MEM"] }, { side: "home", text: "The best offense in the league, 1st.", refs: ["T-HOU"] }],
    watch: [{ lead: "Memphis gives it away", text: "Houston takes it.", refs: [pack.items.find((i) => i.kind === "matchup")!.id] }, { lead: "Offense runs through the post", text: "It looks like everything goes inside.", refs: ["L2"] }],
    players: pack.items.filter((i) => i.kind === "player").map((i) => ({ ref: i.id, text: "Steady so far.", refs: [i.id] })) };
  let prompt = "", calls = 0; const replies: any[] = [];
  const fakeLlm = async (_e: any, _s: string, user: string) => { calls++; prompt = user; return { data: replies.shift() ?? good, usd: 0.0021 }; };
  let budget = false;
  ok(await buildRead(env, g, async () => budget, now, fakeLlm) === null && calls === 0, "no budget = no call");
  budget = true;
  const both = await Promise.all([buildRead(env, g, async () => budget, now, fakeLlm), buildRead(env, g, async () => budget, now, fakeLlm)]);
  const read = both.find(Boolean)!;
  ok(both.filter(Boolean).length === 1 && calls === 1, "two people opening the same game pay for one read");
  ok(read.verdict.startsWith("Houston") && read.season.length === 2 && read.watch.length === 2 && read.takes[0]?.speaker === "Tim Legler" && read.tries === 1, "checked read saved with the takes it used");
  ok(await buildRead(env, g, async () => true, new Date("2026-12-20T00:05:00Z"), fakeLlm) === null && calls === 1, "second open reuses the saved read");
  const st = await storedRead(env, "401");
  ok(st?.status === "ok" && st.read?.stats_as_of === "2026-12-17", "stored, with the last night the stats cover");
  ok(Math.abs((await liveReadSpend(env, 0)) - 0.0021) < 1e-9, "spend counted toward the site cap");

  // one repair try, both calls paid for
  const g5 = { ...g, id: "410" }; calls = 0; replies.push({ ...good, verdict: { text: "They win by 77.", refs: ["PAPER"] } }, good);
  const fixed = await buildRead(env, g5, async () => true, now, fakeLlm);
  ok(calls === 2 && /They win by 77/.test(prompt) && fixed?.tries === 2 && fixed.verdict.startsWith("Houston") && Math.abs(fixed.usd - 0.0042) < 1e-9, "one repair try, told what was wrong, both calls counted");
  const g6 = { ...g, id: "411" }; calls = 0; const junk = { ...good, verdict: { text: "They win by 77.", refs: ["PAPER"] } }; replies.push(junk, junk);
  const filled = await buildRead(env, g6, async () => true, now, fakeLlm);
  ok(calls === 2 && /^On paper, HOU/.test(filled!.verdict), "never a third call; code writes the plain verdict");

  // the second reading (Dec 27 2026): true facts, joined badly, go back once to be fixed
  { const { pack: pk, pg: g2 } = { pack, pg }, txt2 = packText(pk, g2), draft = { ...good, verdict: { text: "Houston should win. Memphis's hope is the offense, 1st.", refs: ["PAPER", "T-HOU"] } }, asked: string[] = [];
    const run = (rs: any[], second: boolean) => writeRead(pk, g2, txt2, async (u) => { asked.push(u); const r = rs.shift(); if (r instanceof Error) throw r; return r; }, async () => true, second);
    const off = await run([draft], false), on = await run([draft, good], true);
    ok(asked.length === 3 && off.c.verdict!.text.startsWith("Houston should win. Memphis") && on.c.verdict!.text.includes("Best") && asked[2].includes("## Second reading") && asked[2].includes("Memphis's hope"), "second reading: off = one call, on = the draft is read again and the fixed line wins", asked.length);
    const bad2 = await run([draft, { ...good, verdict: { text: "They win by 77.", refs: ["PAPER"] } }], true), lost2 = await run([draft, new Error("busy")], true);
    ok(bad2.c.verdict!.text === draft.verdict.text && bad2.c.dropped.some((d) => d.where === "edit verdict") && lost2.c.verdict!.text === draft.verdict.text && lost2.c.watch.length === 2, "second reading: an edit that breaks a rule, or fails, leaves the checked draft"); }

  // cost survives failures and rebuilds
  const usdOf = (id: string) => (kb.prepare("SELECT usd FROM live_reads WHERE event_id=?").get(id) as any).usd;
  await buildRead(env, { ...g, id: "412" }, async () => true, now, async () => { throw Object.assign(new Error("cut off"), { usd: 0.003 }); });
  ok((await storedRead(env, "412"))?.status === "failed" && Math.abs(usdOf("412") - 0.006) < 1e-9, "a failed read keeps the cost of both tries");
  await buildRead(env, { ...g, id: "412" }, async () => true, new Date(now.getTime() + 700_000), fakeLlm);
  ok(Math.abs(usdOf("412") - 0.0081) < 1e-9, "a rebuild adds to the cost instead of resetting it");
  ok(/earlier build.*cut off/.test((kb.prepare("SELECT error FROM live_reads WHERE event_id='412'").get() as any).error), "a rebuild keeps the reason the last one failed");
  { // the first try thinks; if it is cut off, the second is the short way and still gives a read
    const modes: any[] = []; const r = await buildRead(env, { ...g, id: "413" }, async () => true, now, async (_e: any, _s: any, _u: any, _c: any, o: any) => { modes.push(o.think); if (o.think) throw Object.assign(new Error("cut off"), { usd: 0.004 }); return { data: good, usd: 0.001 }; });
    ok(modes.join() === "true,false" && r?.verdict.startsWith("Houston") && r.tries === 2 && Math.abs(r.usd - 0.005) < 1e-9, "a cut-off first try falls back to one without thinking, both paid for");
  }
  { // jobs_settings pregame_writer = terra: Terra writes, and Haiku steps in when Terra's reply is lost
    kb.exec("CREATE TABLE IF NOT EXISTS jobs_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)");
    const by: string[] = [], hk = async () => { by.push("haiku"); return { data: good, usd: 0.001 }; }, set = (v: string) => kb.prepare("INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('pregame_writer', ?)").run(v);
    const run = (id: string, terra: any) => buildRead(env, { ...g, id }, async () => true, now, hk as any, terra);
    const terra = async () => { by.push("terra"); return { data: good, usd: 0.01 }; }, down = async () => { by.push("terra"); throw Object.assign(new Error("model is down"), { usd: 0.002 }); };
    set("0"); const off = await run("440", terra); set("terra"); const on = await run("441", terra), back = await run("442", down); set("0");
    ok(by.join() === "haiku,terra,terra,haiku" && /haiku/.test(off!.model) && /terra/.test(on!.model) && /haiku/.test(back!.model) && Math.abs(back!.usd - 0.003) < 1e-9, "the switch picks the writer; if Terra is down the game still gets a read, both paid for", by);
    ok(!/Written by|checked against/.test(renderRead(on!, g)), "no small print about how the read was made");
  }
  { // opening a game leaves a note; the every-minute job builds it once
    const at = new Date(), seen: string[] = []; await Promise.all([queueRead(env, "430", at), queueRead(env, "430", at)]); await queueRead(env, "401", at);
    ok((await queuedReads(env, at)).join() === "430" && (await storedRead(env, "401"))?.status === "ok", "an opened game waits once; a finished read is not asked for again");
    const f = (async () => new Response(JSON.stringify({ header: { id: "430", competitions: [{ status: { period: 0, type: { state: "pre" } }, competitors: [{ homeAway: "home", team: { id: "10", abbreviation: "HOU", displayName: "Houston Rockets" } }, { homeAway: "away", team: { id: "29", abbreviation: "MEM", displayName: "Memphis Grizzlies" } }] }] }, boxscore: { players: [] }, plays: [] }))) as unknown as typeof fetch;
    ok(await queuedReadTick(env, async () => false, f) === 0 && (await queuedReads(env, at)).length === 1, "no budget: it keeps waiting, nothing is spent");
    await queuedReadTick(env, async () => true, f, (async (_e: any, x: any, b: any) => { seen.push(x.id); return buildRead(env, x, b, new Date(), fakeLlm); }) as any);
    ok(seen.join() === "430" && (await storedRead(env, "430"))?.status === "ok" && !(await queuedReads(env)).length, "the job writes the read and clears the note");
    await queueRead(env, "431", new Date(Date.now() - 700_000)); ok(!(await queuedReads(env)).length, "a request nobody renewed for ten minutes is dropped");
    ok((await unwritten(env, ["430", "431", "999"])).join() === "431,999", "reads written ahead: only games that have none, a dropped request included");
  }
  const realFetch = globalThis.fetch; globalThis.fetch = (async () => new Response(JSON.stringify({ stop_reason: "max_tokens", content: [{ type: "text", text: "{" }], usage: { input_tokens: 1000, output_tokens: 8000 } }))) as any;
  const err: any = await callHaiku({ ANTHROPIC_API_KEY: "k", DB: spendDb() } as any, "s", "u").catch((e) => e); globalThis.fetch = realFetch;
  ok(/cut off/.test(err.message) && err.usd > 0, "a cut-off reply reports what it cost");

  // rendering
  const html = renderRead(st!.read!, g);
  {
    // Dec 28 2026: a read saved before the fix for changedMen still said the threes of a man listed out "should warm up"
    const p = st!.read!.players[0], withOut = (avail: string) => renderRead({ ...st!.read!, players: [{ ...p, text: "His own line." }], out: [{ side: p.side, name: p.name, avail, what: "knee", regular: true, reported: "Dec 27", since: "new" }] } as any, g);
    ok(!withOut("out").includes("His own line.") && withOut("questionable").includes("His own line."), "a man listed out has no line of his own on the page; one in doubt keeps his");
  }
  ok(html.includes("&lt;b&gt;Best&lt;/b&gt;") && html.includes("Who’s out") && html.includes("Sources (1)") && html.includes("Everything Houston does"), "render escapes, shows who's out and sources");
  ok(html.includes("Team and player numbers stop at Dec 17."), "render says when the numbers are behind");
  { // Dec 27 2026, his words: "just update the info, dont just print the same info and add a new disclaimer". News comes in, the read changes, and no line says it is old
    const t = new Date("2026-12-20T00:02:00Z"), id = "450", say = (o: any = {}) => ({ ...good, ...o }), sideG = { ...g, id, state: "pre" }, load = async () => sideG as any;
    const hurt = (pid: number, status: string, note: string) => stats.prepare("INSERT OR REPLACE INTO injury_latest(player_id,status,reported_at,short_comment,long_comment,row_hash,first_seen,last_seen) VALUES (?,?,?,?,'',?,'x','x')").run(pid, status, "2026-12-19T20:00Z", note, `${status}|${note}`);
    const had = stats.prepare("SELECT * FROM injury_latest").all() as any[]; stats.exec("DELETE FROM injury_latest");
    const fill = (user: string) => { const ids = [...user.matchAll(/^\[(P\d)\]/gm)].map((m) => m[1]); return { verdict: { text: "Houston should win.", refs: ["PAPER"] }, season: good.season, watch: [{ lead: "Memphis gives it away", text: /Durant \(HOU\) is out/.test(user) ? "Houston takes it, even without Durant." : "Houston takes it, and Durant finishes the breaks.", refs: [good.watch[0].refs[0], /Durant \(HOU\) is out/.test(user) ? "I-HOU-1" : "P1", "P2", "T-HOU"] }, good.watch[1]], players: ids.map((ref) => ({ ref, text: "Steady so far.", refs: [ref] })) }; };
    let wrote = 0; const llm = async (_e: any, _s: any, user: string) => { wrote++; return { data: fill(user), usd: 0.004 }; };
    const tick = (at = t, okd = true, l: any = llm) => freshenTick(env, async () => okd, load, at, ((e: any, x: any, b: any, w: any) => buildRead(e, x, b, w, l)) as any);
    const get = async () => (await storedRead(env, id))!.read!, page = async () => renderRead(await get(), sideG as any);
    await buildRead(env, sideG as any, async () => true, new Date("2026-12-19T23:50:00Z"), llm as any);
    kb.exec("CREATE TABLE IF NOT EXISTS pregame_estimates (event_id TEXT PRIMARY KEY, night TEXT, tip TEXT, home TEXT, away TEXT, v INT, margin REAL, facts TEXT, stats_as_of TEXT, saved_at TEXT, first_margin REAL, first_at TEXT)");
    kb.prepare("INSERT INTO pregame_estimates VALUES (?, '2026-12-19', '2026-12-20T01:00Z', ?, ?, 3, 5, '{}', '', '', 5, '')").run(id, ...["10", "29"].map((t) => (stats.prepare("SELECT abbr FROM teams WHERE espn_id = ?").get(t) as any).abbr));
    ok((await page()).includes("KD finishes") && (await tick())!.updated.length === 0 && wrote === 1, "nothing new: nothing is touched or paid for");
    hurt(3, "Out", "Played (knee) is out for Saturday's game."); const small = await tick();
    ok(small!.updated.length === 1 && !small!.rewritten.length && wrote === 1 && (await get()).out.some((o) => o.name === "Barely Played"), "a deep bench player only changes the list, for free");
    hurt(2, "Out", "Durant (knee) has been ruled out for Saturday's game."); const no = await tick(t, false), code = await page();
    ok(no!.updated.length === 1 && wrote === 1 && /KD \(knee\)/.test(code) && !/(KD|Durant) finishes/.test(code) && (await get()).due === true, "no budget: the list is right and the line he made wrong is gone");
    const yes = await tick(), now2 = await page();
    ok(yes!.rewritten.join() === id && wrote === 2 && now2.includes("even without KD") && !(await get()).due && (await get()).rewrites === 1, "a regular ruled out: the read is written again");
    ok(![code, now2].some((h) => /since this was written|now out|no longer/i.test(h)) && (now2.match(/KD \(knee\)/g) ?? []).length === 1, "no note that anything is old; his status stands in one place");
    ok((await tick())!.updated.length === 0 && wrote === 2, "and only once");
    stats.exec("DELETE FROM injury_latest WHERE player_id = 2"); await tick(t, true, async () => { throw new Error("busy"); });
    const kept = await storedRead(env, id); ok(kept?.status === "ok" && !/without Durant/.test(await page()) && !kept.read!.out.some((o) => o.name === "Kevin Durant"), "he is cleared and the writer fails: the page still holds nothing wrong");
    kb.prepare("UPDATE live_reads SET read = json_set(read, '$.rewrites', 6, '$.due', json('true')) WHERE event_id = ?").run(id); const paid = wrote; hurt(2, "Out", "Durant (knee) is out for Saturday's game."); await tick();
    ok(wrote === paid && (await get()).out.some((o) => o.name === "Kevin Durant"), "at most six rewrites a game; the list goes on being right");
    hurt(2, "Day-To-Day", "Durant (knee) is questionable for Saturday's game."); ok(await tick(new Date("2026-12-20T01:02:00Z")).then((x) => x!.updated.length === 0), "after tip the read stays as it was before the game");
    const list = await whosOut(env, sideG as any, t); ok(/Questionable:<\/b> KD/.test(list), "a game with no read yet shows the same list", list);
    const o = (name: string, avail: any, regular = true) => ({ side: "away" as const, name, avail, what: "", regular, reported: null, since: "new" as const }), rd = (out: any[], verdict = "") => ({ v: 3, verdict, season: [], watch: [], players: [], out }) as any;
    ok(!changedMen(rd([o("Isaiah Jackson", "unclear", false)]), { out: [o("Isaiah Jackson", "out", false)], paper: null }).length && changedMen(rd([o("Joel Embiid", "out")], "The only route is Embiid sitting."), { out: [o("Joel Embiid", "questionable")], paper: null }).join() === "Joel Embiid", "who counts: a man a line rests on, not a reserve nobody wrote about");
    // Dec 28 2026: Draymond Green was ruled out and his own line, which never says his name, stayed on the page all day
    ok(changedMen({ ...rd([]), players: [{ name: "Draymond Green", side: "away", call: null, text: "Threes fell from 33% to 26%, which should warm up." }] }, { out: [o("Draymond Green", "out")], paper: null }).join() === "Draymond Green", "a man with his own line counts, though the line leaves his name out");
    stats.exec("DELETE FROM injury_latest"); for (const r of had) stats.prepare(`INSERT INTO injury_latest(${Object.keys(r).join()}) VALUES (${Object.keys(r).map(() => "?").join()})`).run(...(Object.values(r) as any[]));
  }
  { // the same man can't be out in the list and in doubt in a sentence, and the list is not written out again
    const inj = (id: string, name: string, side: "away" | "home", avail: string) => ({ id, side, kind: "injury" as const, chip: "Injury", name, text: `${name} is ${avail}. top rebounder` });
    const pk: any = { ...pack, people: [...pack.people, "Joel Embiid", "Darius Garland", "Paul Reed"], out: [{ side: "away", name: "Joel Embiid", avail: "out", regular: true }, { side: "home", name: "Darius Garland", avail: "questionable", regular: true }], items: [...pack.items, inj("I-A", "Joel Embiid", "away", "out"), inj("I-B", "Darius Garland", "home", "questionable"), inj("I-C", "Paul Reed", "away", "out")] };
    const w = (lead: string, text: string, ref: string) => checkRead({ ...good, watch: [{ lead, text, refs: [ref] }] }, pk).watch.length;
    ok(w("The glass opens up", "If Embiid sits, the top rebounder is gone.", "I-A") === 0 && w("The glass opens up", "Embiid is questionable, and he is the top rebounder.", "I-A") === 0 && w("The glass opens up", "Without Embiid the top rebounder is gone.", "I-A") === 1, "a man who is out is never written as in doubt");
    ok(w("More shots for others", "With Garland out, others shoot.", "I-B") === 0 && w("More shots for others", "If Garland sits, others shoot.", "I-B") === 1, "a man in doubt is never written as out");
    ok(w("Garland's status is unknown", "ESPN has not said if he plays tonight.", "I-B") === 0, "a point that only repeats the injury list is dropped");
    ok(checkRead({ ...good, watch: [{ lead: "The glass opens up", text: "The top rebounder is gone.", refs: ["I-A"] }, { lead: "Thin up front", text: "A second big is missing.", refs: ["I-C"] }] }, pk).watch.length === 1, "one injury point a team");
  }
  // reads from the previous version
  const v2 = JSON.stringify({ v: 2, season: [{ side: "home", text: "Old line." }], storylines: ["Old story."], players: [{ name: "Kevin Durant", side: "home", text: "Old." }], takes: [], stats_as_of: "2026-12-18", at: now.toISOString() });
  kb.prepare("INSERT INTO live_reads (event_id, at, model, usd, status, read) VALUES ('420', ?, 'm', 0.001, 'ok', ?)").run(Math.floor(now.getTime() / 1000), v2);
  ok((await storedRead(env, "420", now.getTime() + 3600_000))?.status === "old" && (await storedRead(env, "420", now.getTime() + 86400_000))?.status === "ok", "an old-style read is rebuilt for tonight, kept for past games");
  ok(renderRead(JSON.parse(v2), g).includes("Old story.") && (await buildRead(env, { ...g, id: "420" }, async () => true, now, fakeLlm))?.v === 3 && usdOf("420") > 0.003, "old-style read still renders and can be replaced");

  // failure path: stored as failed, live page unaffected
  const g2 = { ...g, id: "402" };
  await buildRead(env, g2, async () => true, new Date(), async () => { throw new Error("boom"); });
  ok((await storedRead(env, "402"))?.status === "failed", "failure recorded");

  // gameFragment: no Start tap. A game on the scoreboard loads at once and a live one queues one build; a final never does; a made-up id costs no summary fetch and no build
  const summary = (state: string, id: string) => ({ header: { id, competitions: [{ status: { period: 1, displayClock: "5:00", type: { state } }, competitors: [{ homeAway: "home", score: "10", team: { id: "10", abbreviation: "HOU", displayName: "Houston Rockets" } }, { homeAway: "away", score: "8", team: { id: "29", abbreviation: "MEM", displayName: "Memphis Grizzlies" } }] }] }, boxscore: { players: [] }, plays: [] });
  const urls: string[] = [];
  const ev = (id: string) => ({ id, date: "2026-12-27T00:00Z", status: { type: { state: "in", detail: "Q1" } }, competitions: [{ id, status: { type: { state: "in" } }, competitors: [{ homeAway: "home", score: "10", team: { id: "10", abbreviation: "HOU", displayName: "Houston Rockets" } }, { homeAway: "away", score: "8", team: { id: "29", abbreviation: "MEM", displayName: "Memphis Grizzlies" } }] }] });
  const fetcherFor = (state: string, id: string) => (async (u: string) => { urls.push(String(u)); return new Response(JSON.stringify(String(u).includes("scoreboard") ? { events: [ev("403"), ev("404")] } : summary(state, id))); }) as unknown as typeof fetch;
  let q0 = 0;
  const fake = await gameFragment(env, "405", { fetcher: fetcherFor("in", "405"), waitUntil: () => { q0++; }, budgetOk: async () => true });
  ok(fake.includes("isn't on tonight's list") && q0 === 0 && !urls.some((u) => u.includes("summary")), "id not on the board: no summary fetch, no build");
  for (const [state, id, expect] of [["in", "403", 1], ["post", "404", 0]] as const) {
    let queued = 0;
    const html2 = await gameFragment(env, id, { fetcher: fetcherFor(state, id), waitUntil: () => { queued++; }, budgetOk: async () => true });
    ok(queued === expect && !html2.includes("Start</button>") && (expect ? html2.includes("Writing the pregame read") : !html2.includes("pregame")), `${state}: queued ${queued}`);
  }
  // Daston, Dec 31 2026: "I don't want to fall into hot hand fallacy". Add each line it gets wrong.
  for (const t of ["He is hot from three.", "Their threes should cool off.", "likely to cool", "may warm up", "likely to warm up", "He is due.", "Overdue for a big night.", "That should drift back.", "Those threes will regress.", "He came back to earth.", "The shooting has gone cold.", "due to cool"]) ok(FORECAST.test(t), `a forecast from makes: ${t}`);
  for (const t of ["He makes 40% from three, up from 35% last season.", "above his usual", "Out due to a sore knee.", "He gets back on defense.", "The offense fades without Curry.", "mostly luck", "Heat shooters take many threes.", "Hotter pace aside, they defend."]) ok(!FORECAST.test(t), `no forecast: ${t}`);
  { const src = fs.readFileSync("src/livepack.ts", "utf8"); for (const m of src.matchAll(/(?:call: |level = )[^\n]*?(?=, text:|, side|;)/g)) ok(!FORECAST.test(m[0]), `a tag that forecasts: ${m[0].slice(0, 80)}`); }
  console.log(`${n - fails}/${n} passed`);
  if (fails) process.exit(1);
})();
