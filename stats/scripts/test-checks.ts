// Dec 23 additions: same-day retry, box-day ledger + gap fill, ESPN-vs-PBPStats minutes check, freshness. Synthetic fixtures (shapes only).
import { readFileSync } from "node:fs";
import { makeDb } from "./d1shim";
import { fetchRetry, retry } from "../src/retry";
import { catchUp, missing, windowStart, jobState, MAX_ATTEMPTS } from "../src/daily";
import { fillBoxDays, nextDay, daysBetween } from "../src/boxscore";
import { crossCheckMinutes, tol } from "../src/check";
import { freshness } from "../src/freshness";
import { buildLinks } from "../src/links";

let fails = 0; const ok = (c: boolean, m: string) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const schema = ["0001_init", "0002_injuries", "0003_tier", "0004_lineups", "0005_checks"].map(f => readFileSync(`migrations/${f}.sql`, "utf8")).join("\n");
const db = makeDb(schema); const env: any = { DB: db }; const c = (q: string, ...a: any[]) => db.raw.prepare(q).get(...a);

// ---- retry ----
retry.delaysMs = [0, 0, 0];
let calls = 0; const realFetch = globalThis.fetch;
globalThis.fetch = (async () => (++calls < 3 ? new Response("bad gateway", { status: 502 }) : new Response("fine"))) as any;
let r = await fetchRetry("https://x.test/a", {});
ok(r.status === 200 && calls === 3, "retry: 502 twice then success is one logical fetch");
calls = 0; globalThis.fetch = (async () => { calls++; return new Response("down", { status: 503 }); }) as any;
r = await fetchRetry("https://x.test/a", {});
ok(r.status === 503 && calls === 4, "retry: gives up after the last delay and returns the real 503 status");
calls = 0; globalThis.fetch = (async () => { calls++; return new Response("nope", { status: 404 }); }) as any;
r = await fetchRetry("https://x.test/a", {});
ok(r.status === 404 && calls === 1, "retry: 404 is not retried");
globalThis.fetch = realFetch;

// ---- windows and job state ----
ok(windowStart(new Date("2026-12-23T16:00:00Z"), 10) === "2026-12-23T10:00:00.000Z" && windowStart(new Date("2026-12-23T06:45:00Z"), 10) === "2026-12-22T10:00:00.000Z", "window: most recent 10:00Z");
const snap = (source: string, dataset: string, status: string, at: string, split: string | null = null, season = "2026-27", phase = "regular", asOf: string | null = null) =>
  db.raw.prepare("INSERT INTO snapshots(source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status,note) VALUES(?,?,?,?,?,?,?,'u',5,?,?)").run(source, dataset, season, phase, split, asOf ?? at.slice(0, 10), at, status, status === "ok" ? null : "HTTP 502");
snap("pbpstats", "totals", "rejected", "2026-12-23T10:30:24Z", "player");
let st = await jobState(db, { source: "pbpstats", dataset: "totals", split: "player", hourUtc: 10 }, new Date("2026-12-23T16:00:00Z"));
ok(st.ok === 0 && st.rejected === 1, "job state: this morning's 502 counts as one failed try, no ok snapshot");

// ---- catch-up: failed daily feed is asked again, a good one is not, a dead one is dropped after MAX_ATTEMPTS ----
snap("darko", "dpm", "ok", "2026-12-23T10:31:00Z", "all"); snap("dunksandthrees", "epm", "ok", "2026-12-23T10:31:00Z", "all"); snap("espn", "rosters", "ok", "2026-12-23T10:30:00Z");
snap("pbpstats", "team_totals", "ok", "2026-12-23T10:31:00Z", "team"); snap("pbpstats", "lineups", "ok", "2026-12-22T22:31:00Z", "lineup");
let urls: string[] = [];
const getJson = async (u: string) => { urls.push(u); throw new Error(u + " -> HTTP 502"); };
const getText = async (u: string) => { urls.push(u); throw new Error("no"); };
let out: any = await catchUp(env, getJson, getText, new Date("2026-12-23T16:00:00Z"));
ok(out.darko === "ok already" && out.epm === "ok already" && out.pbp_players?.ok === false && urls.some(u => u.includes("get-totals") && u.includes("Type=Player")), "catch-up 16:00Z: PBPStats players re-asked, feeds that succeeded are left alone");
ok(!urls.some(u => u.includes("darko") || u.includes("dunksandthrees")), "catch-up: no wasted requests to feeds that already succeeded");
ok(out.pbp_lineups === "ok already", "catch-up: lineups ran last night at 22:30Z, still current");
const early: any = await catchUp(env, getJson, getText, new Date("2026-12-24T10:10:00Z"));
ok(early.pbp_players === "not due yet", "catch-up: before 10:30Z the new day's job is not late yet");
for (let i = 0; i < MAX_ATTEMPTS + 2; i++) out = await catchUp(env, getJson, getText, new Date("2026-12-23T17:00:00Z"));
ok(/gave up/.test(out.pbp_players) && c("SELECT COUNT(*) n FROM snapshots WHERE source='pbpstats' AND dataset='totals' AND status='rejected'").n === MAX_ATTEMPTS, "catch-up: stops after " + MAX_ATTEMPTS + " failed tries in a window (" + c("SELECT COUNT(*) n FROM snapshots WHERE source='pbpstats' AND dataset='totals' AND status='rejected'").n + " rows)");

// ---- box ledger + gap fill ----
ok(nextDay("20261231") === "20270101" && daysBetween("20261001", "20261010") === 9, "dates: nextDay / daysBetween");
const evs: Record<string, any[]> = {
  "20261001": [],
  "20261002": [{ id: "G1", date: "2026-10-02T23:00Z", season: { slug: "regular-season" }, status: { type: { name: "STATUS_FINAL", completed: true } }, competitions: [{ competitors: [{ score: "20" }, { score: "20" }] }] }],
  "20261003": [{ id: "G2", date: "2026-10-03T23:00Z", season: { slug: "regular-season" }, status: { type: { name: "STATUS_IN_PROGRESS", completed: false } }, competitions: [{ competitors: [{ score: "1" }, { score: "1" }] }] }],
};
const mins = [34, 30, 28, 26, 24, 22, 20, 18, 16, 14, 12, 10]; // 12 players, 2 teams of 6
const boxFor = () => ({ boxscore: { players: [1, 2].map(t => ({ team: { id: String(t) }, statistics: [{ labels: ["MIN", "PTS"], athletes: mins.slice(0, 6).map((m, i) => ({ athlete: { id: `${t}00${i}` }, stats: [String(m), "0"] })) }] })) } });
let sbCalls = 0;
const gj = async (u: string) => { if (u.includes("scoreboard")) { sbCalls++; return { leagues: [{ season: { displayName: "2026-27" } }], events: evs[u.split("dates=")[1]] ?? [] }; } const b: any = boxFor(); b.boxscore.players[0].statistics[0].athletes[0].stats[1] = "20"; b.boxscore.players[1].statistics[0].athletes[0].stats[1] = "20"; return b; };
// 12 played rows, points 20+20 = 40 = score sum
db.raw.prepare("INSERT INTO teams(espn_id,abbr,name,updated_at) VALUES('1','AAA','Aaa','x'),('2','BBB','Bbb','x')").run();
for (const t of [1, 2]) for (let i = 0; i < 6; i++) db.raw.prepare("INSERT INTO players(name,name_norm,espn_id,nba_id,team_espn_id,updated_at) VALUES(?,?,?,?,?,'x')").run(`P${t}${i}`, `p${t}${i}`, `${t}00${i}`, `9${t}${i}`, String(t));
let f: any = await fillBoxDays(env, gj, "20261001", "20261003", 6, "2026-12-23T12:00:00Z");
ok(f.days === 3 && f.games === 1 && c("SELECT COUNT(*) n FROM box_days").n === 2, "gap fill: empty day and finished day closed, in-progress day left open");
ok(c("SELECT games g FROM box_days WHERE day='20261001'").g === 0, "gap fill: an off day is recorded as zero games");
sbCalls = 0; f = await fillBoxDays(env, gj, "20261001", "20261003", 6, "2026-12-23T12:05:00Z");
ok(sbCalls === 1 && f.days === 1, "gap fill: closed days are never asked again, open day is");

// ---- minutes cross-check ----
// 6 ESPN games per player; ESPN stores MIN as integers. Build season rows directly for control.
const season = "2026-27"; const pid = (n: string) => c("SELECT player_id p FROM players WHERE name=?", n).p;
db.raw.exec("DELETE FROM stat_rows; DELETE FROM snapshots WHERE dataset='boxscore'; DELETE FROM box_days");
const addGame = (eid: string, perPlayer: Record<string, number>) => {
  const sid = Number(db.raw.prepare("INSERT INTO snapshots(source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES('espn','boxscore',?,'regular-season',?,'2026-11-01','x','u',1,'ok')").run(season, eid).lastInsertRowid);
  for (const [n, m] of Object.entries(perPlayer)) db.raw.prepare("INSERT INTO stat_rows(snapshot_id,entity_kind,entity_id,sample,vals,row_hash) VALUES(?,'player',?,?,'{}','h')").run(sid, pid(n), m);
};
const names = [...Array(6)].map((_, i) => `P1${i}`).concat([...Array(6)].map((_, i) => `P2${i}`));
for (let g = 0; g < 60; g++) addGame("X" + g, Object.fromEntries(names.map(n => [n, 30])));   // 60 games, 30 min each -> 1800 min per player
const pb = (n: string, min: number, gp: number) => db.raw.prepare("INSERT INTO stat_latest(source,dataset,season,phase,split,entity_kind,entity_id,vals,row_hash,snapshot_id) VALUES('pbpstats','totals',?,'regular','player','player',?,?,'h',1)").run(season, pid(n), JSON.stringify({ Minutes: min, GamesPlayed: gp }));
db.raw.prepare("INSERT INTO snapshots(source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES('pbpstats','totals',?,'regular','player','2026-12-23','2026-12-23T10:30:00Z','u',12,'ok')").run(season);
names.forEach((n, i) => pb(n, i === 0 ? 1790.4 : i === 1 ? 1830 : i === 2 ? 1770 : 1800.3, i === 3 ? 59 : 60));
// P10 -9.6 min (within tolerance), P11 +30 (off), P12 -30 (off), P13 game count differs, rest exact. tol(60)=7.97
let ck: any = await crossCheckMinutes(env.DB, season, "regular", "2026-12-23T11:00:00Z", false, 5);
ok(ck.ok && ck.compared === 11 && ck.off === 3 && ck.gp_mismatch === 1, `minutes check: counts (compared ${ck.compared}, off ${ck.off}, gp mismatch ${ck.gp_mismatch}, tol ${tol(60).toFixed(1)})`);
ok(c("SELECT status s FROM minutes_check WHERE player_id=?", pid("P13")).s === "gp_mismatch" && c("SELECT status s FROM minutes_check WHERE player_id=?", pid("P14")).s === "ok", "minutes check: different game counts are reported apart, never judged as wrong minutes");
ok(ck.status === "warn" && /P11|P12/.test(ck.worst.join()) && /PBPStats 1830 vs ESPN 1800/.test(ck.worst.join()), "minutes check: more than 2% off => warn, worst players named with both numbers");
ck = await crossCheckMinutes(env.DB, season, "regular", "2026-12-23T12:00:00Z");
ok(ck.skipped === true, "minutes check: unchanged inputs are not recomputed");
// all within tolerance => pass
db.raw.exec("DELETE FROM stat_latest"); names.forEach(n => pb(n, 1800.2, 60));
db.raw.prepare("INSERT INTO snapshots(source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES('pbpstats','totals',?,'regular','player','2026-12-24','2026-12-24T10:30:00Z','u',12,'ok')").run(season);
ck = await crossCheckMinutes(env.DB, season, "regular", "2026-12-24T11:00:00Z");
ok(ck.status === "incomplete" && ck.compared === 12, "minutes check: fewer than 50 compared players => incomplete, no verdict");
ck = await crossCheckMinutes(env.DB, season, "regular", "2026-12-24T11:01:00Z", true, 5);
ok(ck.status === "pass" && ck.off === 0, "minutes check: everything within tolerance => pass");
ok((await crossCheckMinutes(env.DB, "2030-31", "regular") as any).ok === false, "minutes check: no PBPStats snapshot => error, nothing invented");

// ---- freshness ----
const fr = await freshness(db, new Date("2026-12-24T12:00:00Z"));
const by = (id: string) => fr.feeds.find(x => x.id === id)!;
ok(by("darko").status === "fresh" && by("pbp_players").status === "fresh", "freshness: feeds with a recent ok snapshot are fresh");
ok(by("espn_injuries").status === "never", "freshness: a feed with no snapshots says never, not fresh");
const fr2 = await freshness(db, new Date("2026-12-26T12:00:00Z"));
const f2 = (id: string) => fr2.feeds.find(x => x.id === id)!;
ok(f2("darko").status === "stale" && fr2.stale.some(s => /DARKO/.test(s)) && fr2.minutes_check !== null, "freshness: 3 days after the last fetch the feed is stale and listed; minutes check summary included");
snap("darko", "dpm", "rejected", "2026-12-26T10:31:00Z", "all");
ok((await freshness(db, new Date("2026-12-26T12:00:00Z"))).feeds.find(x => x.id === "darko")!.status === "failing", "freshness: stale and last try failed => failing");

// ---- an answer without last night's games (Dec 30 2026) ----
{
  db.raw.exec("DELETE FROM stat_latest; DELETE FROM stat_rows; DELETE FROM snapshots");
  const put = (source: string, dataset: string, split: string, at: string, phase = "regular") => Number(db.raw.prepare("INSERT INTO snapshots(source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES(?,?,?,?,?,?,?,'u',30,'ok')").run(source, dataset, season, phase, split, at.slice(0, 10), at).lastInsertRowid);
  const now = new Date("2026-12-30T12:00:00Z"), teams = c("SELECT GROUP_CONCAT(team_id) t FROM teams").t.split(",").map(Number), latest = (ds: string, kind: string, id: number, snapId: number) => db.raw.prepare("INSERT OR REPLACE INTO stat_latest(source,dataset,season,phase,split,entity_kind,entity_id,vals,row_hash,snapshot_id) VALUES('pbpstats',?,?,'regular',?,?,?,'{}','h',?)").run(ds, season, kind, kind, id, snapId);
  const oldT = put("pbpstats", "team_totals", "team", "2026-12-29T10:32:00Z"), oldP = put("pbpstats", "totals", "player", "2026-12-29T10:30:00Z");
  teams.forEach((t: number) => latest("team_totals", "team", t, oldT)); names.forEach((n) => latest("totals", "player", pid(n), oldP));
  const box = put("espn", "boxscore", "G9", "2026-12-30T05:00:00Z", "regular-season"); names.forEach((n) => db.raw.prepare("INSERT INTO stat_rows(snapshot_id,entity_kind,entity_id,sample,vals,row_hash) VALUES(?,'player',?,30,'{}','h')").run(box, pid(n)));
  ok(await missing(env.DB, "team", season, now) === 0, "missing games: a game that ended after we last asked is not late yet");
  put("pbpstats", "totals", "player", "2026-12-30T10:30:00Z"); const newT = put("pbpstats", "team_totals", "team", "2026-12-30T10:32:00Z");
  ok(await missing(env.DB, "team", season, now) === 2 && await missing(env.DB, "player", season, now) === 2, "missing games: asked after the game, same numbers as before it: both teams are behind");
  put("espn", "rosters", "all", "2026-12-30T11:00:00Z"); // read already, or the real rosters would be fetched here and move these made-up players
  const asked: string[] = [], gone = async (u: string) => { asked.push(u); throw new Error("HTTP 502"); };
  const o: any = await catchUp(env, gone, gone as any, now); ok(o.pbp_teams?.ok === false && o.pbp_players?.ok === false && asked.some((u) => u.includes("Type=Team")), "missing games: the next run asks PBPStats again, though it already answered today");
  teams.forEach((t: number) => latest("team_totals", "team", t, newT)); ok(await missing(env.DB, "team", season, now) === 0 && ((await catchUp(env, gone, gone as any, now)) as any).pbp_teams === "ok already", "missing games: once the numbers have changed it stops");
  for (let i = 0; i < MAX_ATTEMPTS; i++) put("pbpstats", "totals", "player", "2026-12-30T11:0" + i + ":00Z"); ok(((await catchUp(env, gone, gone as any, now)) as any).pbp_players === "ok already", "missing games: never asked more than " + MAX_ATTEMPTS + " times a day (the Cup final never counts in season totals)");
}

// ---- entity links ----
const P = (id: number, name: string) => ({ player_id: id, name });
const reg = [P(1, "Stephen Curry"), P(2, "Gary Payton II"), P(3, "Gary Payton"), P(4, "Jaren Jackson Jr."), P(5, "Jaren Jackson"), P(6, "Mikel Brown Jr."), P(7, "Luka Dončić"), P(8, "Cameron Boozer"), P(9, "Robert Williams III"), P(10, "Brandin Podziemski"), P(11, "Kevin Durant"), P(12, "Kevin Knox")];
const tms = [{ team_id: 1, name: "Oklahoma City Thunder", abbr: "OKC" }, { team_id: 2, name: "LA Clippers", abbr: "LAC" }, { team_id: 3, name: "Los Angeles Lakers", abbr: "LAL" }, { team_id: 4, name: "Portland Trail Blazers", abbr: "POR" }, { team_id: 5, name: "Philadelphia 76ers", abbr: "PHI" }];
const L = buildLinks(["kevin durant", "luka doncic", "steph curry", "cam boozer", "rob williams iii", "rob williams", "mike brown", "mike brown jr.", "gary payton ii", "gary payton", "jaren jackson jr.", "jaren jackson", "brandon podziemski", "durant", "adam silver", "oklahoma city thunder", "thunder", "los angeles clippers", "clippers", "sixers", "blazers", "nba"], reg, tms);
const lk = (e: string) => L.links.find(l => l.entity === e);
ok(lk("kevin durant")?.id === 11 && lk("luka doncic")?.id === 7, "links: exact name, accents folded");
ok(lk("steph curry")?.id === 1 && lk("steph curry")?.method === "nickname" && lk("cam boozer")?.id === 8, "links: listed nicknames resolve (steph -> Stephen, cam -> Cameron)");
ok(lk("rob williams iii")?.id === 9 && lk("rob williams")?.id === 9, "links: nickname with and without suffix");
ok(!lk("mike brown") && !lk("mike brown jr."), "links: Mike Brown is NOT linked to Mikel Brown Jr. (a coach shares the name; mike is not on the nickname list)");
ok(lk("gary payton ii")?.id === 2 && lk("jaren jackson jr.")?.id === 4, "links: suffixes keep Jr./Sr. and II apart");
ok(!lk("gary payton") && !lk("jaren jackson") && L.ambiguous.includes("gary payton"), "links: a bare name shared by a Jr./Sr./II pair is left ambiguous, not guessed");
ok(!lk("brandon podziemski") && !lk("durant") && !lk("adam silver") && !lk("nba"), "links: misspelling, bare surname, an exec and the league stay unlinked");
ok(lk("oklahoma city thunder")?.kind === "team" && lk("thunder")?.id === 1 && lk("los angeles clippers")?.id === 2 && lk("clippers")?.id === 2 && lk("sixers")?.id === 5 && lk("blazers")?.id === 4, "links: teams by full name, nickname, LA/Los Angeles and common short forms");

console.log(fails ? `${fails} FAILED` : "ALL PASS"); process.exit(fails ? 1 : 0);
