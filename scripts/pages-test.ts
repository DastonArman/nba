/** The player and team pages on real games of 2026-27 (Dallas's and Detroit's, through Dec 27 2026), in a real SQLite copy. Run: npm run test:pages. `--html <dir>` also writes the pages, for scripts/layout-check.mjs and tap-check.mjs. */
import { DatabaseSync } from "node:sqlite";
import { gunzipSync } from "node:zlib";
import * as fs from "fs";
import { whatHurts } from "../src/hurt";
import { expertsSay, heardRight, MOST_WORDS, pickSaid, standsAlone } from "../src/expertsay";
import { FONT_PATH, fontFile } from "../src/font";
import { boxGames, playerGames, teamGames } from "../src/gamelog";
import { nextFor, nextTick, type Coming } from "../src/nextgame";
import { ageIn, gameStats, goodAndBad, playerPage, playerView, renderPlayer } from "../src/playerpage";
import { artPath, heroColors } from "../src/playerart";
import { ART } from "../src/playerart.data";
import { beside, part, statusOf } from "../src/posterpage";
import { headline, INSIGHTS_V } from "../src/insights";
import { pairPage } from "../src/pairpage";
import type { Pairs } from "../src/pairs";
import { bestAndWorst, renderTeam, teamGameStats, teamPage, teamView } from "../src/teampage";
import { placeMark, pctMark } from "../src/charts";
import { placeOf, teamNumbers } from "../stats/src/teamnums";
import { MARKS_V } from "../stats/src/seasonmarks";
import { ENDS, HEADS, PLAYER, TEAM } from "../src/statnames";
import { textWidth } from "../src/charts";
import { visitorRoutes } from "../src/visitor";
import { INSIDE } from "../src/app";

let fails = 0, n = 0;
const ok = (c: unknown, msg: string, more?: unknown) => { n++; if (!c) { fails++; console.log("FAIL", msg, more === undefined ? "" : JSON.stringify(more)); } };
const d1 = (db: DatabaseSync): any => { const stmt = (sql: string, a: any[] = []): any => ({ bind: (...b: any[]) => stmt(sql, b), first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }), run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...a).changes) } }) }); return { prepare: (q: string) => stmt(q) }; };
const D = JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/pages-dec27.json.gz")).toString()), X = JSON.parse(fs.readFileSync("scripts/fixtures/marks-dec25.json", "utf8")), now = new Date("2026-12-28T23:00:00Z");
for (const t of D.tt) if (t.s === "team") Object.assign(t.v, { Assists: X.own[t.a][0], Blocks: X.own[t.a][1], ShortMidRangeFGM: X.own[t.a][2], ShortMidRangeFGA: X.own[t.a][3], PtsAssisted2s: X.own[t.a][4], PtsAssisted3s: X.own[t.a][5] }); else Object.assign(t.v, { ShortMidRangeFGM: X.opp[t.a][0], ShortMidRangeFGA: X.opp[t.a][1] });
/** The 99 cuts, filled in between the eleven kept. */
const CUTS = Object.fromEntries(Object.entries(X.cuts as Record<string, number[]>).map(([k, c]) => [k, Array.from({ length: 99 }, (_, i) => { const at = [1, 10, 20, 30, 40, 50, 60, 70, 80, 90, 99], j = Math.max(0, at.findIndex((a) => a >= i + 1) - 1); return +(c[j] + ((c[j + 1] - c[j]) * (i + 1 - at[j])) / (at[j + 1] - at[j])).toFixed(2); })]));
const TEAMS = "1 ATL Atlanta Hawks|2 BOS Boston Celtics|17 BKN Brooklyn Nets|30 CHA Charlotte Hornets|4 CHI Chicago Bulls|5 CLE Cleveland Cavaliers|6 DAL Dallas Mavericks|7 DEN Denver Nuggets|8 DET Detroit Pistons|9 GS Golden State Warriors|10 HOU Houston Rockets|11 IND Indiana Pacers|12 LAC LA Clippers|13 LAL Los Angeles Lakers|29 MEM Memphis Grizzlies|14 MIA Miami Heat|15 MIL Milwaukee Bucks|16 MIN Minnesota Timberwolves|3 NO New Orleans Pelicans|18 NY New York Knicks|25 OKC Oklahoma City Thunder|19 ORL Orlando Magic|20 PHI Philadelphia 76ers|21 PHX Phoenix Suns|22 POR Portland Trail Blazers|23 SAC Sacramento Kings|24 SA San Antonio Spurs|28 TOR Toronto Raptors|26 UTAH Utah Jazz|27 WSH Washington Wizards"
  .split("|").map((t, i) => { const [id, abbr, ...name] = t.split(" "); return { team_id: i + 1, id, abbr, name: name.join(" ") }; });
const SAID: [string, string, string, string, string, string, string][] = [
  ["cooper flagg", "Sam Vecenie", "headline", "hedged", "2026-12-28", "Game Theory", "But we are looking at a player that is 20 years old that I think is a very real first-team all-NBA case this year."],
  ["cooper flagg", "Sam Vecenie", "segment", "hedged", "2026-12-28", "Game Theory", "But more than anything, to me, it's the pure downhill aggression with Cooper Flagg."],
  ["cooper flagg", "Zach Lowe", "segment", "firm", "2026-12-28", "The Zach Lowe Show", "Yeah, the turnovers are really the only thing you can dig him for"],
  ["cooper flagg", "Nate Duncan", "headline", "firm", "2026-12-24", "Dunc'd On Prime (audio)", "Flag is having the best season right now of anyone on Memphis, Dallas, Houston or Oklahoma City and he's 20."],
  ["cooper flagg", "Danny Leroux", "segment", "hedged", "2026-12-24", "Dunc'd On Prime (audio)", "Because I think it's possible, but I don't think it's, like, probable."],
  ["detroit pistons", "Adam Mares", "headline", "firm", "2026-12-23", "The ALL NBA Podcast", "I think they're better than their record, their record's good by the way, 17 and 12"],
  ["detroit pistons", "Danny Leroux", "segment", "firm", "2026-12-24", "Dunc'd On Prime (audio)", "We've already seen this group defend at a high level, we've seen Asar develop more offensively, and they rebound"],
  ["detroit pistons", "Tim Legler", "segment", "firm", "2026-12-23", "The ALL NBA Podcast", "I think they deserve a lot of credit to be where they're sitting"]];
const COMING: Coming[] = [{ id: "401910230", start: "2026-12-31T00:00Z", home: "DET", away: "NO", homeNick: "Pistons", awayNick: "Pelicans" }, { id: "401910231", start: "2026-12-31T01:30Z", home: "SAC", away: "DAL", homeNick: "Kings", awayNick: "Mavs" }];
const box = (v: number[]) => Object.fromEntries("fgm fga tpm tpa ftm fta oreb dreb to".split(" ").map((k, i) => [k, v[i]]));
const HURT = JSON.parse(fs.readFileSync("scripts/fixtures/teams-now-dec28.json", "utf8")); for (const t of HURT.teams) for (const m of t.men) m.what = whatHurts(m.c);
const PAIRS = JSON.parse(fs.readFileSync("scripts/fixtures/pairs-dec28.json", "utf8")) as Pairs;
function world() {
  const s = new DatabaseSync(":memory:"), k = new DatabaseSync(":memory:"); for (const f of fs.readdirSync("stats/migrations").sort()) s.exec(fs.readFileSync("stats/migrations/" + f, "utf8"));
  k.exec(`CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE source_ratings (person TEXT, strength TEXT, rating TEXT);
    CREATE TABLE game_reports (event_id TEXT PRIMARY KEY, v INT, night TEXT, season TEXT, phase TEXT, home TEXT, away TEXT, home_score INT, away_score INT, status TEXT, saved_at INT, facts TEXT);
    CREATE TABLE names (key TEXT PRIMARY KEY, kind TEXT, stats_id INT); CREATE TABLE sources (id INTEGER PRIMARY KEY, name TEXT); CREATE TABLE items (id INTEGER PRIMARY KEY, source_id INT, ep_status TEXT);
    CREATE TABLE positions (id INTEGER PRIMARY KEY, item_id INT, variant TEXT, status TEXT, speaker TEXT, facet TEXT, speech_act TEXT, holder_kind TEXT, attribution TEXT, centrality TEXT, conviction TEXT, said_at TEXT);
    CREATE TABLE position_entities (position_id INT, who TEXT, role TEXT); CREATE TABLE position_quotes (position_id INT, quote TEXT, role TEXT)`);
  for (const t of TEAMS) s.prepare("INSERT INTO teams(team_id,espn_id,abbr,name,updated_at) VALUES (?,?,?,?,'x')").run(t.team_id, t.id, t.abbr, t.name);
  s.exec("INSERT INTO snapshots(snapshot_id,source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES (1,'pbpstats','team_totals','2026-27','regular','team','2026-12-27','x','u',30,'ok')");
  for (const t of D.tt) s.prepare("INSERT INTO stat_latest(source,dataset,season,phase,split,entity_kind,entity_id,vals,row_hash,snapshot_id) VALUES ('pbpstats','team_totals','2026-27','regular',?,'team',?,?,'h',1)").run(t.s, TEAMS.find((x) => x.abbr === t.a)!.team_id, JSON.stringify(t.v));
  for (const [pid, eid, name, t, st, c, ra] of D.players) {
    s.prepare("INSERT INTO players(player_id,name,name_norm,espn_id,team_espn_id,active,updated_at) VALUES (?,?,?,?,?,1,'x')").run(pid, name, name.toLowerCase(), eid, t);
    if (st) s.prepare("INSERT INTO injury_latest VALUES (?,?,?,?,NULL,'h','x','x')").run(pid, st, ra, c);
  }
  for (const m of D.maps) s.prepare("INSERT INTO shot_maps VALUES ('2026-27',?,1,1,'2026-12-27',?)").run(m.espn_id, m.espn_id === "5041939" ? JSON.stringify({ ...JSON.parse(m.data), spots: JSON.parse(fs.readFileSync("scripts/fixtures/shot-spots-dec29.json", "utf8"))[0].map.spots }) : m.data);
  for (const [id, night, home, away, hs, aw, hn, an, pl] of D.games) k.prepare("INSERT INTO game_reports VALUES (?,99,?,'2026-27','regular',?,?,?,?,'ok',0,?)").run(id, night, home, away, hs, aw,
    JSON.stringify({ home: { short: hn, color: "#111111" }, away: { short: an, color: "#222222" }, players: pl.map(([id, h, min, pts, reb, ast]: any[]) => { const b = X.box[id]?.[night]; return { id, side: h ? "home" : "away", min, pts, reb, ast, ...(b && b[4] != null ? Object.fromEntries("stl blk to fgm fga tpm tpa ftm fta".split(" ").map((k, i) => [k, b[4 + i]])) : {}) }; }),
      teams: { home: box(X.teams[id][0]), away: box(X.teams[id][1]) } }));
  s.prepare("INSERT INTO season_marks VALUES ('2026-27',0,?,?)").run(`${MARKS_V}/1`, JSON.stringify(CUTS)); for (const [y, pid, m] of X.marks) s.prepare("INSERT INTO season_marks VALUES (?,?,'x',?)").run(y, pid, JSON.stringify(m));
  // DARKO as it stood on Dec 28 2026, and at the end of their earlier seasons
  s.exec("UPDATE players SET birth_date='2001-09-25' WHERE player_id=143; UPDATE players SET birth_date='2006-12-21' WHERE player_id=113");
  for (const [pid, d, o, e] of [[143, 4.12, 3.92, 0.2], [113, 2.9, 2.92, -0.01]]) s.prepare("INSERT INTO stat_latest(source,dataset,season,phase,split,entity_kind,entity_id,vals,row_hash,snapshot_id) VALUES ('darko','dpm','2026-27','regular','all','player',?,?,'h',1)").run(pid, JSON.stringify({ dpm: d, o_dpm: o, d_dpm: e }));
  s.prepare("INSERT INTO darko_past VALUES (143,'2026-27','x',?,NULL)").run(JSON.stringify({ "2025-26": [3.98, 3.56, 0.41], "2024-25": [1.47, 2.1, -0.64], "2023-24": [0.13, 1.71, -1.58], "2022-23": [-0.21, 0.72, -0.93], "2021-22": [-0.61, 0.23, -0.85] }));
  s.exec(`INSERT INTO darko_past VALUES (113,'2026-27','x','{"2025-26":[-0.29,0.36,-0.65]}',NULL)`);
  const put = (key: string, v: unknown) => k.prepare("INSERT OR REPLACE INTO kb_report VALUES (?,?)").run(key, JSON.stringify(v));
  put("breaks:latest", JSON.parse(fs.readFileSync("scripts/fixtures/breaks-dec27.json", "utf8")));
  put("teams:now", { ...HURT, v: 2, at: now.toISOString(), season: "2026-27" });
  put("pairs:latest", PAIRS);
  put("insights:latest", { v: INSIGHTS_V, sig: "", season: "2026-27", men: JSON.parse(fs.readFileSync("scripts/fixtures/insights-dec30.json", "utf8")) });
  put("games:next", { at: now.toISOString(), games: COMING });
  put("stars:now", { at: now.toISOString(), report: null, teams: { 6: [113, 116].map((pid) => ({ pid })), 8: [143, 144, 159].map((pid) => ({ pid })) } });
  const rk = (abbr: string, name: string, record: string, place: number, byRecord: number, off: number, def: number) => ({ abbr, name, record, place, byRecord, off, def, rating: 0, moved: 0, color: ({ DET: "#1d428a", DAL: "#0064b1", SAC: "#5a2d81" } as Record<string, string>)[abbr] });
  put("rankings:latest", { v: 1, season: "2026-27", through: "2026-12-27", since: null, teams: [rk("DET", "Pistons", "19-13", 6, 11, 14, 7), rk("DAL", "Mavs", "19-11", 11, 8, 5, 13), rk("SAC", "Kings", "4-26", 29, 30, 30, 29)] });
  for (const [p, r] of [["Nate Duncan", "Gold"], ["Sam Vecenie", "Gold"], ["Tim Legler", "Gold"], ["Danny Leroux", "Expert"], ["Zach Lowe", "Expert"], ["Adam Mares", "Expert"]]) k.prepare("INSERT INTO source_ratings VALUES (?,'iq',?)").run(p, r);
  k.exec("INSERT INTO names VALUES ('cooper flagg','person',113),('detroit pistons','team',9)");
  SAID.forEach(([who, sp, c, v, at, show, q], i) => { k.prepare("INSERT INTO sources VALUES (?,?)").run(i, show); k.prepare("INSERT INTO items VALUES (?,?,'live')").run(i, i); k.prepare("INSERT INTO positions VALUES (?,?,'main','ok',?,'player_eval','genuine','speaker','verified',?,?,?)").run(i, i, sp, c, v, at); k.prepare("INSERT INTO position_entities VALUES (?,?,'primary')").run(i, who); k.prepare("INSERT INTO position_quotes VALUES (?,?,'thesis')").run(i, q); });
  return { k, s, put, env: { DB: d1(k), STATS_DB: d1(s), TEST_COPY: "1", SESSION_SECRET: "s" } as any };
}

(async () => {
  const { k, s, put, env } = world(), qk = async (sql: string, b: unknown[] = []) => k.prepare(sql).all(...(b as any[])) as any[];
  // one player, one set of numbers: his page and the charts read the same games
  const flagg = (await playerView(env, "5041939", now))!, log = await playerGames(qk, "2026-27", "5041939");
  ok(flagg.games.length === log.games.length && flagg.games.every((g, i) => g.line.pts === log.games[i].pts && g.night === log.games[i].night), "his page and his trend chart count the same games", [flagg.games.length, log.games.length]);
  const F = renderPlayer(flagg); console.log("  Flagg:", F.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 420));
  ok(F.includes(">Cooper<br>Flagg<") && F.includes('href="/team/dal"><span>Mavs<i') && F.includes('Per game</span><span class="rw"><b>27</b> points</span><span class="rw"><b>7</b> rebounds</span><span class="rw"><b>8</b> assists</span>') && !F.split('<section class="gp"')[0].includes("at Kings") && F.includes(artPath(113, true)) && F.includes('height="262"'), "the block says who, his team and his averages, and no next game");
  const fm = flagg.seasons.at(-1)!.m, gb = goodAndBad(fm); ok(F.includes(`${placeMark(8, 255)}<span>EPM</span><small>+5.3</small>`) && F.includes(`${placeMark(57, 255)}<span>Def. EPM</span>`) && F.includes("Out of 255 players"), "his places by EPM and what each is worth");
  ok(gb.good.every(([x]) => F.includes(`>${PLAYER[x][0]}</button><template><h3>${PLAYER[x][0]}</h3><p>`)) && Object.values({ ...PLAYER, ...TEAM }).every((x) => x[1].endsWith(".")), "a tap on a stat's name says what it is");
  ok(Object.values(PLAYER).every((x) => textWidth(x[0], 16, 400) <= 112 || x[0] === PLAYER.self[0]), "a player's stat names stay on one line at 390 px, but for the one he worded himself", Object.values(PLAYER).filter((x) => textWidth(x[0], 16, 400) > 112).map((x) => x[0]));
  ok(gb.good[0][0] === "fta" && gb.good.length === 7 && gb.bad.map((x) => x[0]).join() === "tp" && F.indexOf("Percentiles: <b>97th</b>") < F.indexOf("<h2>" + HEADS[0]) && F.indexOf("Percentiles: <b>97th</b>") > 0, "good at, not good at, and what a percentile means before the first one", gb);
  ok((["pts", "tp", "tov", "load", "made", "oreb", "dreb", "stl", "blk", "tpa", "ts"] as const).every((k) => (F.split("By season")[1].includes(pctMark(fm.s[k]![1]!)))) && gb.good.every(([k, p]) => fm.s[k]![1] === p), "the lists and the season table say the same percentile");
  ok(!/What experts say|“/.test(F) && !F.includes("Last 5 games"), "no quotes and no list of games");
  // a mark is a percentile or a place, a real number never sits on a color
  const marks = [...F.matchAll(/<b class="pl"[^>]*>([^<]+)/g)].map((m) => m[1]); ok(marks.length > 30 && marks.every((m) => /^(#\d+|\d+(st|nd|rd|th))$/.test(m)), "only a place or a percentile sits on a color", marks.slice(0, 5));
  { // a finger on the last chart: every game once, with its own points and the side that won first
    const un = (x: string) => JSON.parse(x.replaceAll("&quot;", '"')), G = un(/data-games="([^"]*)"/.exec(F)![1]), V = un(/data-of="gPoints" data-v="([^"]*)"/.exec(F)![1]), e = flagg.games.at(-1)!; ok(G.length === V.length && +V.at(-1)[0] === e.line.pts && G.at(-1).join() === `Dec 26,vs Suns,won ${Math.max(e.us, e.them)}-${Math.min(e.us, e.them)}` && V[0][1] === "" && V.at(-1)[1] === gameStats(flagg, null)[0].val, "a finger on his chart reads his games", [G.at(-1), V.at(-1)]); }
  const gs = gameStats(flagg, "#0064b1"), full = flagg.games.filter((g) => g.line.fga != null), ten = flagg.games.slice(-10), sum = (k: "pts" | "tpm" | "tpa") => ten.reduce((a, g) => a + g.line[k]!, 0);
  ok(gs.length === 12 && gs[0].val === String(Math.round(sum("pts") / 10)) && gs[8].val === `${Math.round((100 * sum("tpm")) / sum("tpa"))}%` && gs[0].trend.pts.length === full.length && /9\d/.test(gs[0].mark) && /^\d+ per 75$/.test(gs[0].rate!) && /^\d+% of the plays he runs$/.test(gs[3].rate!) && !gs[1].rate && !gs[8].rate, "his last ten: the average, its percentile and the rate it ranks", gs.map((x) => [x.name, x.val, x.mark.replace(/<[^>]+>/g, "")]));
  const cade = (await playerView(env, "4432166", now))!, C = renderPlayer(cade); console.log("  Cade:", C.split("By season")[1].replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 300));
  ok(cade.status?.word === "Out" && cade.missed > 3 && C.includes("Out, knee") && !C.includes("Pelicans<"), "someone hurt: what it is", { m: cade.missed, s: cade.status });
  const rows = [...C.matchAll(/<th scope="row" class="vh">(\d{4}-\d\d), (\d+) games(?:, \d+ minutes a game)?<\/th>(.*?)<\/tr>/g)]; ok(rows.map((x) => x[1]).join() === "2026-27,2025-26,2024-25,2023-24,2022-23,2021-22" && !rows[4][3].includes('class="pl"') && rows[4][3].includes('<span class="k0">–</span><span class="k1">21</span>') && F.includes("<h3>Per 75 possessions</h3><p>About a star’s full night") && !F.includes(">Minutes</th>") && /<small>28 gm, 3\d min<\/small>/.test(F) && [...F.split("By season")[1].matchAll(/<th scope="col">([^<]+)/g)].map((x) => x[1]).join() === "Points,TS%,Offensive load,Shots created,Turnovers,Off. rebounds,Def. rebounds,Steals,Blocks,3PA,3P%,FT attempts,FT%" && !C.includes("All 6 seasons"), "every season, newest first; twelve games are shown and not ranked", rows.map((x) => x[1]));
  { const old = structuredClone(cade); for (const m of Object.values(old.seasons[0].m.s)) if (m!.length > 2) m!.length = 2; delete old.seasons[0].m.s.load; delete old.seasons[0].m.s.made; delete old.seasons[0].m.s.tpa; const O = renderPlayer(old).split("By season")[1]; // one season still to be worked out again
    ok(O.includes("Per game") && !O.includes(">Per 75<") && !O.includes("Per 75 possessions") && !/<span class="k1">–/.test(O) && C.includes(">Per 75<"), "seasons being redone: every number stays per game, never a dash or a mix", O.slice(0, 300)); }
  for (let y = 2000; y < 2021; y++) s.prepare("INSERT INTO season_marks VALUES (?,143,'x',?)").run(`${y}-${String(y + 1).slice(2)}`, JSON.stringify(X.marks.find((m: any) => m[1] === 143 && m[0] === "2023-24")[2])); const long = renderPlayer((await playerView(env, "4432166", now))!); ok(long.includes("All 27 seasons") && (long.match(/<tr class="old">/g) ?? []).length === 21 && (long.match(/<div class="old">/g) ?? []).length === 21, "a long career opens with six seasons");
  delete ART[156]; // Paul Reed stands for anyone not drawn yet
  const reed = renderPlayer((await playerView(env, "4278562", now))!); ok(reed.includes('class="hero one none"') && !reed.includes("<image") && reed.includes("Pistons"), "no drawing: a shorter block and no stand-in");
  { // his career
    const T = C.split('data-mode="c"')[1], un = (x: string) => JSON.parse(x.replaceAll("&quot;", '"').replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&")), of = (n: string) => un(new RegExp(`data-of="c${n}" data-c="([^"]*)"`).exec(T)![1]) as string[], D = of("DARKO"), O = of("Off. DARKO"), P = of("Points");
    ok([...T.matchAll(/data-stat="([^"]+)"/g)].slice(0, 4).map((m) => m[1]).join() === "DARKO,Off. DARKO,Def. DARKO,Points" && /data-of="cDARKO" data-c="[^"]*"><p/.test(T) && !/data-of="g[^"]*"[^>]*data-v="[^"]*">/.test(T.replace(/ hidden>/g, "")), "his career opens on DARKO, with offense and defense as stats of their own");
    ok(D[5].includes("<b>+4.1</b> per 100 possessions<small>2026-27, age 25, 15 games</small>") && O[4].includes("+3.6") && ["−0.8", "−0.9"].some((x) => of("Def. DARKO")[0].includes(x)) && D[0].includes("2021-22, age 20, 64 games"), "each season says its number and his age", D);
    const row = [...C.split("By season")[1].matchAll(/<th scope="row" class="vh">(\d{4}-\d\d),.*?<\/th>(.*?)<\/tr>/g)].map((m) => /class="k0">(.*?)<\/span><span class="k1">([^<]*)/.exec(m[2])!).reverse(); ok(P.every((x, i) => (row[i][1] === "–" ? !x.includes('class="pl"') : x.startsWith(row[i][1].slice(0, 60))) && x.includes(`<b>${row[i][2]}</b> per 75`)), "the career line and the table say the same", P[4]);
    ok(ageIn("1984-12-30", "2003-04") === 19 && ageIn("2001-09-25", "2026-27") === 25 && ageIn("2006-02-01", "2026-27") === 21 && ageIn("2006-02-02", "2026-27") === 20 && ageIn(null, "2026-27") === null, "a season's age is his age on February 1st");
    const w3 = world(); w3.s.exec("DROP TABLE darko_past; UPDATE players SET birth_date = NULL"); const B = renderPlayer((await playerView(w3.env, "4432166", now))!); ok(!B.includes('data-of="cDARKO"') && B.includes('data-of="cPoints"') && B.includes("’26") && !/, age |NaN|undefined|null/.test(B) && !reed.includes("data-mode"), "no DARKO or birthday saved: the other stats by season");
    { const chips = (h: string, out: string) => [...h.split('data-mode="c"')[1].matchAll(/data-stat="([^"]+)"( data-in="([cg])")?/g)].filter((m) => m[3] !== out).map((m) => m[1]).join(), cols = [...F.split("By season")[1].matchAll(/<th scope="col">([^<]+)/g)].map((x) => x[1]).join();
      ok(chips(F, "g") === `DARKO,Off. DARKO,Def. DARKO,${cols},Minutes`, "the career's stats are the table's, in its order", chips(F, "g")); ok(chips(F, "c") === "Points,TS%,Assists,Turnovers,Rebounds,Steals,Blocks,Threes made,3P%,FT attempts,FT%,Minutes", "this season's games keep their own order", chips(F, "c")); ok(/<b>\d+%<\/b> of the offense/.test(un(/data-of="cOffensive load" data-c="([^"]*)"/.exec(T)![1]).join()) && of("Turnovers").some((x) => x.includes("of the plays he runs")), "a share says of what"); }
    const one = renderPlayer({ ...flagg, seasons: flagg.seasons.slice(-1) }); ok(one.includes("This season, game by game") && !one.includes("data-mode") && F.includes(">Trends</h2>") && /data-stat="DARKO" data-in="c"/.test(F) && /data-stat="Points" aria/.test(F) && C.includes("<h2>Career</h2>") && !C.includes("data-go="), "a man with one season keeps his games alone; with both there is a switch, and DARKO stays out of the games"); }
  s.exec("INSERT INTO players(player_id,name,name_norm,espn_id,team_espn_id,active,updated_at) VALUES (900,'Giannis Antetokounmpo-Gilgeous','x','900',NULL,1,'x')");
  const none = renderPlayer((await playerView(env, "900", now))!); ok(none.includes("hasn’t played this season") && none.includes("No team") && !/NaN|undefined|null/.test(none), "no games and no team is a page that makes sense"); ok(Number(/font-size:(\d+)px/.exec(none)![1]) < 34, "a long name is drawn smaller");
  // a trade: both teams' games, one season
  s.exec("INSERT INTO player_teams VALUES (113,'2026-27',9,3,90),(113,'2026-27',7,20,700)"); const both = await boxGames(qk, "2026-27", ["DAL", "DET"]); ok(both.get("DAL")!.every((g) => g.id) && both.get("DET")!.length + both.get("DAL")!.length === D.games.length + D.games.filter((g: any) => ["DAL", "DET"].includes(g[2]) && ["DAL", "DET"].includes(g[3])).length, "a game between his two teams is there from both sides");
  ok((await playerView(env, "5041939", now))!.games.length === flagg.games.length, "and he is counted once in it"); s.exec("DELETE FROM player_teams");

  const det = (await teamView(env, "DET", now))!, T = renderTeam(det); console.log("  Pistons:", T.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 900));
  ok(/Defense<\/th><\/tr><tr><th scope="row"><button[^>]*>Half court<.*?#14.*?#4<.*?Fast breaks<.*?#5<.*?#13<.*?<tr class="cut"><th scope="row"><button[^>]*>/.test(T) && ENDS.every((e) => T.includes(`>${e[0]}</button>`)), "half court and fast breaks lead the table of both ends");
  ok(det.stars.map((x) => x.short).join() === "Cade,Duren,Ausar" && (T.match(/class="st hurt"/g) ?? []).length === 2, "stars in their own order, the two who are hurt in gray", det.stars.map((x) => [x.short, x.status]));
  ok(T.includes(`${placeMark(6)}<span>overall</span><small>#11 by record</small>`) && T.includes(`${placeMark(14)}<span>offense`) && T.includes(`${placeMark(7)}<span>defense`) && T.includes("Wed vs Pelicans"), "places as the rankings page has them");
  const dm = det.seasons.at(-1)!.m, bw = bestAndWorst(dm), N = new Map(TEAMS.map((t) => [t.abbr, teamNumbers(D.tt.find((x: any) => x.a === t.abbr && x.s === "team").v, D.tt.find((x: any) => x.a === t.abbr && x.s === "opponent").v)]));
  ok(dm.s.off![1] === 14 && dm.s.def![1] === 7 && (["ts", "tp", "omid", "blk", "ast"] as const).every((k) => dm.s[k]![1] === placeOf([...N.values()], N.get("DET")!, k)), "the season table and the three places agree", dm.s);
  ok(bw.best.map((x) => x.join()).join(" ") === "ast,4 othrees,4 tp,6" && bw.worst.map((x) => x.join()).join(" ") === "orimpct,25 rimpct,22" && HEADS.every((h) => T.includes(`<h2>${h}</h2>`)), "best and worst, none of them middling", bw);
  ok(([["DET", 19, 4], ["TOR", 1, 1]] as const).every(([a, o, d]) => placeOf([...N.values()], N.get(a)!, "shots100") === o && placeOf([...N.values()], N.get(a)!, "oshots100") === d), "shots per 100: the Raptors get the most and allow the fewest, as counted by hand Dec 29 2026");
  ok(!bw.best.concat(bw.worst).some(([k]) => ["ts", "ots", "tov", "otov", "oreb", "dreb", "ftr", "oftr"].includes(k)) && [...T.split('class="mx"')[1].split("</table>")[0].matchAll(/>(#\d+)</g)].map((x) => x[1]).join() === "#14,#4,#5,#13,#11,#9,#19,#4,#8,#2,#24,#29,#19,#24", "both ends say something else than the lists");
  ok(T.includes(`<em>Out, knee</em><small>Best stat: ${PLAYER.self[0]}</small>`) && T.includes(`Duncan Robinson<small>Best stat: ${PLAYER.tpm[0]}</small>`) && !/What experts say|(?<!With and )without Cade|Last 5 games/.test(T), "who plays says what each man is best at");
  ok(/<table class="gt men">[\s\S]*href="\/pair\/4432166-4433621"[\s\S]*By season/.test(T) && C.indexOf('class="wt"') < C.indexOf("By season") && C.includes('href="/pair/4432166-4433621"') && C.includes('href="/pair/4432166-3157465"') && !reed.includes('class="wt"'), "both pages lead to the pair, and a man without numbers has no table");
  const tg = teamGameStats(det, null), one = (await teamGames(qk, "2026-27", new Map(), "DET")).get("DET")!, every = (await teamGames(qk, "2026-27", new Map())).get("DET")!; ok(tg.length === 11 && tg.every((x) => x.trend.pts.length === det.games.length && /#\d+/.test(x.mark)) && one.length === every.length, "a team's last ten, placed among the other teams' seasons", tg.map((x) => [x.name, x.val]));
  ok(det.men.length > 9 && [...T.matchAll(/href="\/player\/(\d+)"/g)].every((m) => det.men.some((x) => x.espn === m[1])), "everyone named opens a page");
  ok(/4 players out or in doubt, led by Cade and Duren[\s\S]*NBA rank with everyone[\s\S]*NBA rank without them/.test(T) && T.indexOf('class="cb"') < T.indexOf("Strengths") && T.indexOf('class="cb"') > T.indexOf("by record"), "who is missing and what it does to their place, under the three places"); { const w = world(); w.k.exec("DELETE FROM kb_report WHERE key='teams:now'"); ok(!renderTeam((await teamView(w.env, "DET", now))!).includes('class="cb"'), "no fresh injury list: nothing is said"); }
  ok(T.indexOf('class="ih"') > 0 && T.indexOf('class="ih"') < T.indexOf('class="n3"') && T.indexOf('class="n3"') < T.indexOf('<ul class="in">') && T.indexOf('<ul class="in">') < T.indexOf('class="cb"'), "a team: the headline, its places, the lines, then who is out");
  ok(F.indexOf('class="ih"') < F.indexOf('class="n3"') && F.indexOf('class="n3"') < F.indexOf('<ul class="in">') && F.indexOf('<ul class="in">') < F.indexOf(HEADS[0]) && F.includes("The offense runs through him") && F.includes(headline(flagg.seasons.at(-1)!.m, flagg.age ?? null)!.title), "a player: the headline over his places, his lines under them, then strengths");
  const sac = (await teamView(env, "SAC", now))!, S = renderTeam(sac); ok(S.includes('class="hero tm none"') && !/NaN|undefined|null/.test(S) && S.includes("#29"), "a team with no stars has a shorter block"); ok(S.includes(`<h2>${HEADS[1]}`) && S.includes("Nothing stands out") === !bestAndWorst(sac.seasons.at(-1)!.m).best.length, "a bad team");
  s.exec("INSERT INTO team_marks SELECT '2025-26', team_id, 'x', '{\"gp\":82,\"of\":30,\"s\":{\"off\":[117.1,9],\"def\":[109.6,2]}}' FROM teams"); const two = renderTeam((await teamView(env, "DET", now))!); ok(two.includes("2025-26, 82 games") && two.indexOf("2025-26, 82") > two.indexOf("2026-27, "), "past seasons under this one"); s.exec("DELETE FROM team_marks");
  put("rankings:latest", { v: 1, season: "2026-27", through: "2026-12-27", since: null, teams: [] }); k.exec("DELETE FROM kb_report WHERE key IN ('stars:now','games:next')");
  const bare = renderTeam((await teamView(env, "DET", now))!); s.exec("DELETE FROM season_marks"); ok(!/NaN|undefined|null/.test(renderPlayer((await playerView(env, "5041939", now))!)), "a player before anything is worked out"); ok(!/NaN|undefined|null/.test(bare) && bare.includes("Who plays") && /\d+-\d+/.test(bare), "nothing saved yet: still a page");
  const w2 = world(); w2.k.exec("DELETE FROM game_reports"); const empty = renderTeam((await teamView(w2.env, "DET", now))!); ok(!/NaN|undefined|null|Infinity/.test(empty), "before the first game: still a page");
  ok((await teamPage(env, "zzz", now)).status === 404 && (await playerPage(env, "1", now)).status === 404 && (await playerPage(env, "1;x", now)).status === 404, "a made-up address is said to be one");

  ok(D.games.every((g: any) => X.teams[g[0]].every((t: number[], i: number) => 2 * t[0] + t[2] + t[4] === g[4 + i])), "the saved box scores add up to the final scores");

  // words
  ok(part("Cunningham (knee) has progressed") === "knee" && part("Dallas recalled Lively (foot) from") === "foot" && part("Murray will miss at least one more week") === "", "what is hurt comes from ESPN's note");
  ok(statusOf("probable", 0) === null && statusOf("unclear", 0) === null && statusOf("unclear", 1)?.word === "Out last game" && statusOf("questionable", 3)?.out === false, "a status is never more than we know");
  const nx = (h: string, d = now) => nextFor([{ ...COMING[0], start: h }], "DET", d)?.text; ok(nx("2026-12-29T00:00Z") === "Tonight vs Pelicans, 7 PM ET" && nx("2026-12-30T00:30Z") === "Tomorrow vs Pelicans" && nx("2026-12-28T22:10Z") === "Playing now vs Pelicans" && nx("2026-12-28T12:00Z") === undefined, "the next game in words", [nx("2026-12-29T00:00Z"), nx("2026-12-30T00:30Z"), nx("2026-12-28T22:10Z")]);
  ok(nextFor(COMING, "DET", now, new Set(["401910230"])) === null && nextFor(COMING, "DAL", now)?.text === "Wed at Kings" && nextFor(COMING, "DAL", now)?.href === null, "a finished game isn't next, and only tonight's has a page");
  let asked = 0; const ev = (state: string, id: string) => ({ id, date: "2026-12-29T00:00Z", competitions: [{ status: { type: { state } }, competitors: [["home", "8", "DET", "Pistons"], ["away", "22", "POR", "Trail Blazers"]].map(([homeAway, id, abbreviation, shortDisplayName]) => ({ homeAway, team: { id, abbreviation, shortDisplayName } })) }] });
  const tick = await nextTick(env, new Date("2026-12-28T23:21:00Z"), (async () => (asked++, Response.json({ events: [ev("pre", `1${asked}`), ev("post", `2${asked}`)] }))) as any), kept = JSON.parse((k.prepare("SELECT value FROM kb_report WHERE key='games:next'").get() as any).value);
  ok(tick && asked === 8 && kept.games.length === 8 && kept.games[0].awayNick === "Blazers" && !(await nextTick(env, new Date("2026-12-28T23:22:00Z"))), "once an hour, a week of games, none finished", { asked, n: kept.games.length });
  // quotes
  const him = ["Flagg", "Cooper"]; for (const q of ["how the Warriors tried to neutralize him, and it just did not really work", "I'm a little less worried about that because I wonder if he'll be reinvigorated by this trade.", "he's great", "I think it is a very real case this year for everyone", "roster is a fucking disaster and he knows it"]) ok(standsAlone(q, him, false) === null, "can't stand alone", q);
  ok(standsAlone("he's already a top five, six player, he's already an MVP candidate", him, false) === "He’s already a top five, six player, he’s already an MVP candidate.", "a capital and a period, nothing else");
  ok(heardRight("we've seen Asar develop and Nicole Jokic", ["Ausar Thompson", "Nikola Jokic"]) === "we've seen Ausar develop and Nikola Jokic" && heardRight("The Green room with Mark", ["Danny Green", "Marko Greene"]) === "The Green room with Mark", "a name heard wrong is put right, a real word is left");
  ok(pickSaid([{ speaker: "Nate Duncan", facet: "trade_fit", centrality: "headline", conviction: "firm", said_at: "2026-12-28", show: "x", quote: "he would be the best player they could get in a deal" }], () => "Gold", him, false, now).length === 0, "trade talk stays out");
  const said = async (key: string, about: string[], team: boolean, names: string[]) => expertsSay(qk as any, { key, about, team, names }, now), q1 = await said("cooper flagg", ["Flagg", "Cooper"], false, ["Cooper Flagg"]), q2 = await said("detroit pistons", ["Pistons", "Detroit"], true, ["Ausar Thompson"]);
  ok(q1.length === 3 && q1.some((x) => x.text.startsWith("Flagg is having the best season")) && new Set(q1.map((x) => x.who)).size === 3, "three voices, his name spelled right", q1); ok([...q1, ...q2].every((x) => x.text.split(" ").length <= MOST_WORDS), "short enough for a visitor");
  // the colors
  const lum = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }, cr = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const t of TEAMS) { const c = heroColors(t.id), [r, g, b] = [1, 3, 5].map((i) => parseInt(c.back.slice(i, i + 2), 16)); ok(cr(c.back, c.ink === "#fff" ? "#ffffff" : c.ink) >= 4.5, `${t.abbr}: words read on its color`, c); ok(cr(c.back, c.jersey) > 1.25, `${t.abbr}: the jersey shows`); ok(["BKN", "SA", "MEM", "WSH"].includes(t.abbr) || Math.max(r, g, b) - Math.min(r, g, b) > 30, `${t.abbr}: not gray`, c.back); }
  // the way in
  ok(INSIDE.test("/player/5041939") && INSIDE.test("/team/dal") && !INSIDE.test("/player/x"), "opens without a reload");
  const go = async (p: string) => (await visitorRoutes(new Request("https://dastonarman.com" + p), w2.env, { waitUntil() {} } as any, new URL("https://dastonarman.com" + p))).status; ok((await go("/player/5041939")) === 200 && (await go("/team/det")) === 200 && (await go("/pair/3945274-4066457")) === 200, "a visitor may open all three");

  const at = process.argv.indexOf("--html");
  if (at > 0) {
    const dir = process.argv[at + 1], w = world(), v = w.env, { env: old, s: os } = world(), font = `data:font/woff2;base64,${Buffer.from(await fontFile().arrayBuffer()).toString("base64")}`; fs.mkdirSync(dir, { recursive: true });
    w.k.prepare("INSERT INTO kb_report VALUES ('hurt:all', ?)").run(fs.readFileSync("scripts/fixtures/hurt-dec29.json", "utf8"));
    for (let y = 2000; y < 2021; y++) os.prepare("INSERT INTO season_marks VALUES (?,143,'x',?)").run(`${y}-${String(y + 1).slice(2)}`, JSON.stringify(X.marks.find((m: any) => m[1] === 143 && m[0] === "2023-24")[2])); os.exec("UPDATE players SET birth_date = '1981-10-01' WHERE player_id = 143"); // a career of 27 seasons, for the look only
    const pics = async (h: string) => { for (const m of new Set(h.match(/\/f\/player-[\w-]+\.webp/g) ?? [])) h = h.replaceAll(m, `data:image/webp;base64,${fs.readFileSync("public" + m).toString("base64")}`); return h.replaceAll(FONT_PATH, font); };
    for (const [f, r] of [["player", await playerPage(v, "5041939", now)], ["playerhurt", await playerPage(v, "4432166", now)], ["playerplain", await playerPage(v, "4278562", now)], ["team", await teamPage(v, "DET", now)], ["teamplain", await teamPage(v, "SAC", now)], ["teamtwo", await teamPage(v, "DAL", now)], ["playerlong", await playerPage(old, "4432166", now)], ["pair", await pairPage(v, "3945274", "4066457", now)], ["pairfew", await pairPage(v, "3032977", "4066261", now)]] as const) fs.writeFileSync(`${dir}/${f}.html`, await pics(await r.text()));
  }
  ok(beside("Shai Gilgeous-Alexander", "31 points a game") === '<span class="lg">31 points</span>' && beside("Alex Caruso", "9 points a game") === "<span>9 points a game</span>", "a long name is never cut in the bar", beside("Shai Gilgeous-Alexander", "31 points a game"));
  console.log(fails ? `${fails} of ${n} failed` : `pages: ${n} checks passed`); process.exit(fails ? 1 : 0);
})();
