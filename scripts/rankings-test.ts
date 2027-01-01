/** The team rankings and the Stats tab that shows them: order, records, notes and the tied stretch, the map, the best players and the box that finds a name, on a made-up season in a real SQLite copy. Run: npm run test:rankings. `--html <file>` also writes the page, for scripts/layout-check.mjs. */
import { TEAM_LEVELS, teamLevel } from "../src/teamlevels";
import { bestTile } from "../src/bestpage";
import { starOf } from "../src/statspage";
import { DatabaseSync } from "node:sqlite";
import * as fs from "fs";
import { EARLY_V, REPORT_V } from "../src/gamereport";
import { FONT_PATH, fontFile } from "../src/font";
import { STRIP_WIDTHS } from "../src/charts";
import { notesOf, placed, rankTick, readRankings, tiedStretch, type RankedTeam } from "../src/rankings";
import { awardsNow } from "./award-world";
import { coachFixture } from "./coaches-fixture";
import { buildPeople, mapSpots, peopleTick, readPeople, playersHtml, smallMap, statsHtml, statsPage, teamsHtml, viewPage, changedTile, coachTile, chaptersTile, rimTile, stylesTile, youngTile } from "../src/statspage";
import { withSignIn } from "../src/signin";
import { heroColors } from "../src/playerart";
import { plainKey } from "../src/listfind";
import { playerStories, TOLD_V, type Known } from "../src/playerstories";
import { listsOf, missing, returning } from "../src/ranklists";
import { sideOn, teamRatings } from "../src/teamrating";
import { visitorRoutes } from "../src/visitor";

let fails = 0, n = 0;
const ok = (c: unknown, msg: string, more?: unknown) => { n++; if (!c) { fails++; console.log("FAIL", msg, more === undefined ? "" : JSON.stringify(more)); } };
function d1(db: DatabaseSync): any {
  const stmt = (sql: string, args: unknown[] = []) => ({
    bind: (...a: unknown[]) => stmt(sql, a), first: async () => db.prepare(sql).get(...(args as any[])) ?? null, all: async () => ({ results: db.prepare(sql).all(...(args as any[])) }),
    run: async () => { const r = db.prepare(sql).run(...(args as any[])); return { meta: { last_row_id: Number(r.lastInsertRowid), changes: r.changes } }; },
  });
  return { prepare: (sql: string) => stmt(sql), batch: async (s: any[]) => Promise.all(s.map((x) => x.run())) };
}
const NAMES = "Hawks Celtics Nets Hornets Bulls Cavaliers Mavericks Nuggets Pistons Warriors Rockets Pacers Clippers Lakers Grizzlies Heat Bucks Timberwolves Pelicans Knicks Thunder Magic 76ers Suns Trail_Blazers Kings Spurs Raptors Jazz Wizards".split(" ").map((s) => s.replace("_", " "));
function world(rounds: number) {
  const stats = new DatabaseSync(":memory:"), kb = new DatabaseSync(":memory:");
  for (const f of fs.readdirSync("stats/migrations").sort()) stats.exec(fs.readFileSync("stats/migrations/" + f, "utf8"));
  kb.exec("CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE game_reports (event_id TEXT PRIMARY KEY, v INT, night TEXT, season TEXT, phase TEXT, home TEXT, away TEXT, home_score INT, away_score INT, status TEXT, saved_at INT, facts TEXT)");
  NAMES.forEach((_, i) => stats.exec(`INSERT INTO teams(team_id,espn_id,abbr,name,updated_at) VALUES (${i + 1},'${i + 1}','T${i}','x','x')`));
  stats.exec("INSERT INTO snapshots(snapshot_id,source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES (1,'pbpstats','team_totals','2026-27','regular','team','2026-12-18','x','u',30,'ok')");
  NAMES.forEach((_, i) => { for (const split of ["team", "opponent"]) stats.prepare("INSERT INTO stat_latest(source,dataset,season,phase,split,entity_kind,entity_id,vals,row_hash,snapshot_id) VALUES ('pbpstats','team_totals','2026-27','regular',?,'team',?,?,'h',1)").run(split, i + 1, JSON.stringify({ GamesPlayed: 29, OffPoss: 2900, DefPoss: 2900, Points: 3400 - 10 * i, OpponentPoints: 3000 + 10 * ((i * 7) % 30) })); });
  // five men on rosters, one without a team and one retired. "Hot Fortnight" has the best number and too few minutes
  const man = (pid: number, name: string, team: string | null, active: number, epm: number | null, min: number) => {
    stats.prepare("INSERT INTO players(player_id,name,name_norm,espn_id,team_espn_id,active,updated_at) VALUES (?,?,?,?,?,?,'x')").run(pid, name, name.toLowerCase(), `e${pid}`, team, active);
    if (epm !== null) stats.prepare("INSERT INTO stat_latest(source,dataset,season,phase,split,entity_kind,entity_id,vals,row_hash,snapshot_id) VALUES ('dunksandthrees','epm','2026-27','regular','all','player',?,?,'h',2)").run(pid, JSON.stringify({ tot: epm, off: epm - pid, def: pid }));
    if (min) stats.prepare("INSERT INTO stat_latest(source,dataset,season,phase,split,entity_kind,entity_id,vals,row_hash,snapshot_id) VALUES ('pbpstats','totals','2026-27','regular','player','player',?,?,'h',1)").run(pid, JSON.stringify({ Minutes: min, GamesPlayed: Math.min(29, Math.ceil(min / 30)) }));
  };
  stats.exec("INSERT INTO snapshots(snapshot_id,source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES (2,'dunksandthrees','epm','2026-27','regular','all','2026-12-19','x','u',5,'ok')");
  man(1, "Best Man", "1", 1, 6.54, 900); man(2, "Second Man", "2", 1, 3.1, 700); man(3, "Dönçić O'Neal Jr.", "3", 1, -1, 200); man(4, "Hot Fortnight", "4", 1, 9.9, 250); man(5, "Bench Man", "5", 1, null, 0); man(6, "No Team", null, 1, 5, 800); man(7, "Gone Guy", "7", 0, 5, 800); for (let i = 8; i < 13; i++) man(i, `Full Season ${i}`, null, 1, null, 870); // the rest of the league: five who have played every game set what "regular" means
  const W = NAMES.map(() => [0, 0]); let id = 0;
  // strength falls from team 0 to team 29; team 5 wins every game by one, so its record flatters it
  const add = (day: number, h: number, a: number, margin: number, cup = false) => {
    const night = new Date(Date.UTC(2026, 9, 22 + day)).toISOString().slice(0, 10), up = margin > 0; if (!cup) { W[h][up ? 0 : 1]++; W[a][up ? 1 : 0]++; }
    const side = (t: number) => ({ short: NAMES[t], color: "#1d428a", record: cup ? "" : W[t].join("-") });
    kb.prepare(`INSERT INTO game_reports VALUES (?,${REPORT_V},?,'2026-27','regular',?,?,?,?,'ok',?,?)`).run(String(++id).padStart(4, "0"), night, `T${h}`, `T${a}`, 110 + margin, 110, Date.parse(night) / 1000 + 86400, JSON.stringify({ home: side(h), away: side(a), decided: null }));
    return night;
  };
  let last = "";
  for (let r = 0; r < rounds; r++) for (let k = 0; k < 15; k++) { // round robin: everyone plays every second day
    const at = (i: number) => (i === 0 ? 0 : 1 + ((i - 1 + r) % 29)), x = at(k), y = at(29 - k), [h, a] = r % 2 ? [x, y] : [y, x], m = Math.round((a - h) * 0.6 + 2) || 1;
    last = add(2 * r, h, a, h === 5 ? 1 : a === 5 ? -1 : m);
  }
  return { kb, stats, add, last, W, env: { DB: d1(kb), STATS_DB: d1(stats), TEST_COPY: "1", SESSION_SECRET: "s" } as any };
}
const team = (place: number, rating: number, more: Partial<RankedTeam> = {}): RankedTeam => ({ name: `T${place}`, record: "10-10", place, byRecord: place, rating, moved: 0, abbr: `T${place}`, color: "#1d428a", off: null, def: null, ...more });

(async () => {
  // the tied stretch, with the real ratings of Dec 26 2026
  const real = [8.2, 7.6, 7.5, 4.8, 4.7, 2.9, 2.3, 2.1, 1.9, 1.8, 1.6, 1.5, 1.1, 0.4, 0, -0.2, -0.6, -0.6, -1.3, -1.3, -1.6, -2.5, -2.7, -3.1, -4.1, -4.2, -4.8, -5.9, -7.8, -8];
  const tied = tiedStretch(real.map((r, i) => team(i + 1, r))); ok(tied?.from === 6 && tied.to === 21, "6th to 21st are close", tied);
  ok(tiedStretch([5, 4, 3, 2, 1, 0].map((r, i) => team(i + 1, r))) === null, "no stretch when every step is clear");
  ok(notesOf(team(17, -0.6, { byRecord: 7 }), "2026-11-28").join() === "7th by record", "a flattering record is said");
  ok(notesOf(team(17, -0.6, { byRecord: 13 }), "2026-11-28").length === 0, "four places apart is nothing to say");
  ok(notesOf(team(14, 0.4, { byRecord: 19, moved: 3.8 }), "2026-11-28").join() === "19th by record,4 points a game better since Nov 28", "both notes");
  ok(notesOf(team(9, 1.9, { moved: -3.5 }), "2026-11-28").join() === "4 points a game worse since Nov 28" && !notesOf(team(9, 1, { moved: null }), null).length, "a slide is said, and no month to compare with is not");
  ok(placed([{ record: "20-10" }, { record: "10-20" }, { record: "20-10" }]).join() === "1,3,1", "equal records share a place");

  // the map, at the real numbers of Dec 26 2026 and at a worst case, at every width a phone can have: a dot is exactly where its numbers say, a point is the same distance both ways, and no letters cover other letters or another dot
  const REAL: [string, number, number][] = [["ATL", 113.3, 111.0], ["BOS", 117.2, 107.2], ["BKN", 113.1, 117.2], ["CHA", 111.5, 115.2], ["CHI", 114.5, 117.7], ["CLE", 116.3, 117.9], ["DAL", 116.7, 113.7], ["DEN", 116.6, 115.0], ["DET", 114.8, 111.7], ["GS", 115.1, 115.7], ["HOU", 121.9, 112.0], ["IND", 114.7, 113.3], ["LAC", 109.2, 116.4], ["LAL", 117.7, 113.5], ["MEM", 118.0, 111.1]];
  const fill = (base: [string, number, number][]) => [...base, ...Array.from({ length: 30 - base.length }, (_, i) => [`X${i}`, 108 + ((i * 37) % 130) / 10, 107 + ((i * 53) % 120) / 10] as [string, number, number])].map(([abbr, o, d]) => ({ abbr, o, d }));
  for (const [what, teams] of [["real", fill(REAL)], ["a tight pack", Array.from({ length: 30 }, (_, i) => ({ abbr: `UTAH${i % 3 ? "" : "X"}`.slice(0, 4), o: 113 + (i % 6) * 0.7, d: 112 + Math.floor(i / 6) * 0.9 }))]] as const) for (const W of STRIP_WIDTHS) {
    const m = mapSpots(teams, W), a = m.spots[0], b = m.spots.find((s2, i) => i && Math.abs(teams[i].o - teams[0].o) > 1 && Math.abs(teams[i].d - teams[0].d) > 1)!, j = m.spots.indexOf(b);
    ok(Math.abs((b.x - a.x) / (teams[j].o - teams[0].o) - m.k) < 1e-6 && Math.abs((b.y - a.y) / (teams[j].d - teams[0].d) - m.k) < 1e-6, `the map, ${what}, ${W} px: a point is the same distance both ways`);
    ok(m.spots.every((s2) => s2.x >= 6 && s2.x <= W - 6 && s2.y >= 6 && s2.y <= m.H - 6 && s2.lx >= 0 && s2.lx + s2.w <= W + 0.01 && s2.ly >= 0 && s2.ly + 12 <= m.H + 0.01), `the map, ${what}, ${W} px: nothing leaves it`);
    ok(m.bad[0] === 0 && (what !== "real" || m.bad[1] === 0), `the map, ${what}, ${W} px: no letters on other letters${what === "real" ? " or on another team's dot" : ""}`, m.bad);
  }
  { const m = mapSpots(fill(REAL), 284), hou = m.spots.find((x) => x.abbr === "HOU")!, lac = m.spots.find((x) => x.abbr === "LAC")!, bos = m.spots.find((x) => x.abbr === "BOS")!; ok(hou.x > bos.x && bos.x > lac.x && bos.y < hou.y && hou.y < lac.y, "more offense is further right, better defense further up"); }
  { // a man traded from A to B, in the games his two teams played before the trade: he played for A (code review, Dec 28 2026)
    ok(sideOn(["2", "1", "2"], "1", "2", "home") === "home" && sideOn(["2", "1", "2"], "1", "2") === "away" && sideOn(["2"], "1", "2", "home") === "away" && sideOn(["9"], "1", "2") === null, "the saved box score decides only when both teams are his");
    const ids = [...Array(8).keys()].map((i) => `g${i}`), night = (i: number) => `2026-11-${String(i + 1).padStart(2, "0")}`;
    const qs = async (sql: string) => /dataset='boxscore'/.test(sql) ? ids.flatMap((id) => [{ id, pid: 7, eid: "e7", team: "2", m: 30 }, { id, pid: 8, eid: "e8", team: "2", m: 30 }]) : /LEFT JOIN injury_latest/.test(sql) ? [7, 8].map((pid) => ({ pid, team: "2" })) : /FROM teams/.test(sql) ? [{ id: "1", abbr: "A" }, { id: "2", abbr: "B" }] : /player_teams/.test(sql) ? [{ pid: 7, team: "1" }, { pid: 7, team: "2" }] : [{ pid: 7, source: "darko", vals: '{"dpm":3}' }, { pid: 8, source: "darko", vals: '{"dpm":3}' }];
    const qk = async (sql: string) => /json_each/.test(sql) ? ids.map((id) => ({ id, pl: JSON.stringify([{ id: "e7", side: "home" }, { id: "e8", side: "away" }]) })) : ids.map((id, i) => ({ id, night: night(i), home: "A", away: "B", hs: 110, aws: 100, early: null }));
    const r = await teamRatings(qs as any, qk as any, "2026-27");
    const [a, b] = ["1", "2"].map((t) => r.teams.get(t)!); ok(a.left.has(7) && !b.left.size && !a.regulars.size && b.regulars.has(7) && b.regulars.has(8) && b.after.get(7) === "", "a traded player's minutes in a game between his two teams go to the team he was on, and today he counts for the new one");
  }
  const w = world(29), now = new Date(Date.parse(w.last + "T12:07:00Z") + 86400_000);
  ok((await rankTick(w.env, new Date(+now + 60_000))) === false, "only every ten minutes");
  w.kb.exec(`UPDATE game_reports SET v = ${EARLY_V - 1} WHERE event_id > '0100'`); ok((await rankTick(w.env, now)) === false, "waits while many games don't say yet when they were decided early");
  w.kb.exec(`UPDATE game_reports SET v = ${EARLY_V}`);
  ok((await rankTick(w.env, now)) === true, "worked out and saved, though the games wait for a newer report version that changes no margin");
  const d = (await readRankings(w.env, now))!, r = await teamRatings(async (s, b = []) => w.stats.prepare(s).all(...(b as any[])), async (s, b = []) => w.kb.prepare(s).all(...(b as any[])), "2026-27");
  ok(d.teams.length === 30 && d.through === w.last && !d.behind, "all thirty, through the last night");
  ok(d.teams.every((t, i) => t.place === i + 1 && (!i || t.rating <= d.teams[i - 1].rating)), "best to worst");
  ok(d.teams.every((t) => Math.abs(t.rating - r.teams.get(String(NAMES.map((x) => ({ Timberwolves: "Wolves", "Trail Blazers": "Blazers", Cavaliers: "Cavs", Mavericks: "Mavs" })[x] ?? x).indexOf(t.name) + 1))!.asPlayed) < 0.006), "the same ratings the pregame margin uses");
  const cavs = d.teams.find((t) => t.name === "Cavs")!; ok(cavs.byRecord === 1 && cavs.place > 5, "wins by one point don't make a team first", cavs);
  ok(d.teams.every((t) => t.off === NAMES.findIndex((x) => x === t.name || ({ Wolves: "Timberwolves", Blazers: "Trail Blazers", Cavs: "Cavaliers", Mavs: "Mavericks" } as any)[t.name] === x) + 1) && new Set(d.teams.map((t) => t.def)).size === 30 && d.statsAsOf === "2026-12-18", "offense and defense places", d.teams[0]);
  ok(d.since === new Date(Date.parse(w.last) - 28 * 86400_000).toISOString().slice(0, 10) && d.teams.every((t) => t.moved !== null), "compared with four weeks earlier");
  ok((await rankTick(w.env, now)) === false, "nothing new, nothing redone");

  // the Cup final counts for how good a team is, never for its record: ESPN gives it no record
  const before = d.teams.find((t) => t.name === "Hawks")!.record; const cup = w.add(58, 0, 1, 10, true);
  ok((await readRankings(w.env, new Date(Date.parse(cup) + 86400_000 + 3 * 3600_000)))!.behind, "the page knows a finished game isn't counted yet");
  const later = new Date(Date.parse(cup + "T12:07:00Z") + 86400_000); ok(await rankTick(w.env, later), "a new game means new rankings");
  const c = (await readRankings(w.env, later))!; ok(c.through === cup && c.teams.find((t) => t.name === "Hawks")!.record === before, "the Cup final stays out of the record", c.teams[0]);

  ok(c.teams.every((t) => typeof t.o === "number" && typeof t.d === "number") && Math.abs(c.teams.find((t) => t.name === "Hawks")!.o! - 3400 / 29) < 0.01, "the points per 100 possessions behind the places are saved", c.teams[0]);
  // the Stats page: the map first, thirty teams with their three places, and the old address still works
  ok((await peopleTick(w.env, new Date("2026-12-20T12:04:00Z"))) === false && (await peopleTick(w.env, new Date("2026-12-20T12:03:00Z"))) === true && (await peopleTick(w.env, new Date("2026-12-20T12:13:00Z"))) === false && (await peopleTick(w.env, new Date("2026-12-20T13:03:00Z"))) === true, "names are saved at once, then once an hour");
  const people = (await readPeople(w.env, later))!;
  ok(people.players.length === 5 && people.teams.length === 30 && !people.players.some((x) => x[1] === "Gone Guy" || x[1] === "No Team"), "everyone on a roster can be found, nobody else", people.players);
  // the stories over the list: real players and numbers of Dec 29 2026
  const known = (pid: number, espn: string, name: string, team: string, epm: Known["epm"], place: Known["place"], age: number, pts: number, pct: number, rookie = false): Known => ({ pid, espn, name, team, abbr: "", epm, place, age, pts, pct, rookie });
  const REAL_MEN = [known(476, "5104157", "Victor Wembanyama", "24", [11.7, 5.5, 6.2], [1, 6, 1], 22, 31.9, 99), known(163, "3975", "Stephen Curry", "9", [9.1, 8.7, 0.3], [2, 1, 104], 38, 28.4, 99), known(113, "5041939", "Cooper Flagg", "6", [5.9, 4.7, 1.2], [8, 10, 56], 20, 27.6, 97), known(159, "4684742", "Ausar Thompson", "8", [5.1, 0.5, 4.5], [12, 93, 2], 23, 11.3, 33), known(137, "3936299", "Jamal Murray", "7", [4.9, 5.6, -0.7], [14, 5, 194], 29, 26.3, 95), known(467, "5037871", "Dylan Harper", "24", [2.8, 1.9, 0.9], [42, 48, 69], 20, 19, 87), known(444, "5142620", "Darius Acuff Jr.", "23", [-2.7, -0.7, -2], [238, 162, 248], 20, 25, 90, true)];
  const told = playerStories(REAL_MEN, 255), say = (m: Known[], of = 255) => playerStories(m, of).map((x) => x.lesson).join(), but = (name: string, x: Partial<Known>) => REAL_MEN.map((m) => (m.name === name ? { ...m, ...x } : m));
  ok(told.map((x) => x.title).join("|") === "Wemby is the best player so far|Ausar is a star without scoring much|Flagg is already top ten at 20|Acuff’s 25 points a game don’t tell the whole story", "the four stories he picked", told.map((x) => x.title));
  ok(told[0]!.nums!.join() === "+11.7,+9.1,Steph,Wemby" && told.map((x) => x.under).join("|") === "#1 on defense and #6 on offense|11 points a game, but 12th overall. Only Wemby is better on defense|8th overall. The next best player 21 or younger is Harper, 42nd|He’s 238th of 255 overall, and 248th on defense. He’s a rookie, so it’s early", "what each one rests on", told.map((x) => x.under));
  ok(say(but("Ausar Thompson", { pts: 14 })) === "best,young,points" && say(but("Cooper Flagg", { age: 22 })) === "best,quiet,points" && say(but("Darius Acuff Jr.", { pts: 19 })) === "best,quiet,young" && say(REAL_MEN.map((m) => ({ ...m, age: null, pts: null, pct: null }))) === "best" && !say([], 0), "a story with nobody in it is left out, and nothing is guessed when a number is missing");
  ok(playerStories(but("Victor Wembanyama", { age: 21 }), 255).filter((x) => x.pid === told[0]!.pid).length === 1, "nobody is in two stories");
  ok(people.told?.v === TOLD_V && people.told.list.map((x) => x.lesson).join() === "best", "the stories are saved with the list", people.told);
  ok(people.best.map((x) => x.name).join() === "Best Man,Second Man" && people.of === 4 && people.best.map((x) => x.place.join("/")).join() === "1/1/4,4/2/3" && people.best[0].epm.join() === "6.5,5.5,1" && people.best[0].abbr === "T0" && people.asOf === "2026-12-19", "the best players need regular minutes, and their places count everyone who has them, as on a player's own page", people.best);
  const bare = (h: string) => h.replace(/<(script|style)[\s\S]*?<\/\1>/g, ""), html = await (await statsPage(w.env, later)).text(), front = bare(html), seen = bare(await (await viewPage(w.env, "teams", later)).text()), men = bare(await (await viewPage(w.env, "players", later)).text());
  // the tab itself: two main tiles, then the rest, a name and one picture each
  ok(front.match(/class="tm"/g)?.length === 2 && front.indexOf("/stats/teams") < front.indexOf("/stats/players") && front.match(/<circle /g)!.length >= 30 && !front.includes("/stats/awards") && !/undefined|NaN|null/.test(front) && !front.includes("data-o="), "the tab opens on tiles: the main two first, no list, and no tile for a view with nothing in it");
  { const s = bare(await statsHtml(c, people, null, [{ title: "With & without", href: "/stats/with", pid: 244, without: 233, team: "13" }]).text()); ok(s.includes('class="tl" href="/stats/with"') && s.includes("With &amp; without") && s.includes("player-244") && s.includes("player-233"), "a new view is one more tile"); }
  { const g = [...changedTile({ stories: [{ pid: 478, team: "28" }] } as any), ...rimTile({ men: [{ pid: 476, team: "24" }] } as any), { title: "Plain", href: "/stats/plain", picture: "<svg></svg>" }], s = bare(await statsHtml(c, people, { races: [] } as any, [], g).text()); ok(g[0].picture.includes("player-478") && g[1].picture.includes("player-476") && s.includes(`href="/stats/changed" style="background:${heroColors("28").back};color:${heroColors("28").ink}"`) && s.includes("/f/cup-1.webp") && fs.existsSync("public/f/cup-1.webp") && s.includes('class="tl" href="/stats/plain"><h2>'), "each tile is a poster in the color of the man its page opens with, and one without a man stays gray"); }
  ok(smallMap(null) === "" && smallMap({ ...c, behind: false, teams: c.teams.slice(1) }) === "", "the small map waits for all thirty teams");
  ok(seen.match(/<tr data-o="/g)?.length === 30 && seen.includes("through Dec") && !/undefined|NaN|null/.test(seen), "the page lists thirty teams");
  ok(seen.match(/<svg viewBox="[^"]*" role="img"/g)?.length === STRIP_WIDTHS.length && seen.match(/data-a="/g)?.length === 30 * STRIP_WIDTHS.length && seen.indexOf('id="mp"') < seen.indexOf("All 30"), "the map comes first, drawn for every width");
  ok(/<nav class="tabs"[^>]*>(?:<a [^>]*>.*?<\/a>){4}<\/nav>/.test(html) && html.includes('href="/stats" class="on"') && /News<.*Stats<.*Ask</.test(html.slice(html.indexOf('<nav class="tabs"'))), "four tabs: Games, News, Stats, Ask");
  ok(seen.includes('href="/team/t0"') && men.includes('href="/player/e1"') && men.indexOf("Best Man") < men.indexOf("Second Man") && !men.slice(0, men.indexOf('<template id="bn">')).includes("Hot Fortnight") && [seen, men].every((h) => h.includes('class="back" href="/stats"')), "a team and a player open their own pages");
  ok(html.includes('"doncic oneal jr') && plainKey("Dönçić O'Neal Jr.") === "doncic oneal jr" && html.includes('"/player/e3"'), "a name is found without its accents and apostrophes");
  const lost = world(29); lost.stats.exec("DELETE FROM stat_latest WHERE entity_id = 4 AND entity_kind = 'team'"); await rankTick(lost.env, now); const part = (await (await viewPage(lost.env, "teams", now)).text()).replace(/<(script|style)[\s\S]*?<\/\1>/g, ""); ok(!part.includes('id="mp"') && part.match(/<tr data-o="/g)?.length === 30 && (await rankTick(lost.env, now)), "without the season numbers the list still shows, and the map is tried again");
  { const old = JSON.parse(JSON.stringify(c)); for (const t of old.teams) { delete t.o; delete t.d; } const h = await teamsHtml({ ...old, behind: false }).text(); ok(!(await statsHtml({ ...old, behind: false }, people).text()).includes("undefined") && !h.includes('id="mp"') && h.includes("All 30"), "a ranking saved before the points were kept shows no map, and nothing breaks"); }
  { // every player with the minutes is in the page: the first 25 drawn, the rest waiting for the scroll, each with three places and three numbers
    const many: any = { ...people, of: 60, best: Array.from({ length: 60 }, (_, i) => ({ pid: 9000 + i, espn: `${i}`, name: `Man ${i}`, abbr: "T0", team: "1", epm: [6 - i / 10, i / 10, 6 - i / 5], place: [i + 1, 60 - i, i + 1] })) }, h = await playersHtml(c, many).text(), list = h.slice(h.indexOf('id="bp"'), h.indexOf('<template id="bt">')), rest = h.slice(h.indexOf('<template id="bt">'), h.indexOf("</template>", h.indexOf('id="bt"')));
    ok(list.match(/<li /g)?.length === 25 && rest.match(/<li /g)?.length === 35 && h.includes('data-o="1,60,1"') && list.match(/class="pv"/g)?.length === 75 && h.includes("dunksandthrees.com") && !/Show \d+ more/.test(h), "the players: 25 drawn, the rest by scrolling, no button, and the source is named");
    w.kb.prepare("UPDATE kb_report SET value = ? WHERE key = 'stats:people'").run(JSON.stringify({ ...people, v: 2 })); const old = await readPeople(w.env, later); ok(old?.players.length === 5 && old.best.length === 0 && (await peopleTick(w.env, new Date("2026-12-20T13:13:00Z"))) === true, "a list saved by the version before still finds names, and is replaced within minutes"); }
  { // narrowing the list: every line carries his names and his team, in plain letters, and someone without the minutes can still be typed
    const h = await playersHtml(c, { ...people, players: [...people.players, ["e77", "Dönçić O'Neal", "T1"]] } as any).text(), key = (name: string) => new RegExp(`data-t="([^"]*)" data-k="([^"]*)"(?:(?!</li>).)*<b>${name}</b>`, "s").exec(h);
    const best = key("Best Man"), few = key("Dönçić O&#39;Neal"), waiting = h.slice(h.indexOf('<template id="bn">'), h.indexOf('<p id="bz"'));
    ok(best?.[1] === "T0" && best[2].startsWith("best man") && best[2].endsWith(" t0"), "a line in the list knows his name and his team", best?.slice(1)); ok(few?.[1] === "T1" && few[2].startsWith("doncic oneal"), "accents and apostrophes don't matter when typing", few?.slice(1));
    ok(waiting.includes("Too few minutes") && waiting.includes("Hot Fortnight") && !waiting.includes("Best Man") && !waiting.includes("data-o="), "a man without the minutes waits apart, with no place and no number");
    ok(h.match(/data-pick="/g)?.length === 31 && h.match(/data-pick="[^"]*" aria-pressed="true"/g)?.join() === 'data-pick="" aria-pressed="true"', "all thirty teams can be picked, and none is at first"); }
  { // practice run for taking EPM out (docs/sources.json): the tab, the rankings and the search go on, only the best players are gone
    const cut = world(29); cut.stats.exec("DELETE FROM stat_latest WHERE source = 'dunksandthrees'; DELETE FROM snapshots WHERE source = 'dunksandthrees'"); await rankTick(cut.env, now); await peopleTick(cut.env, new Date("2026-12-20T12:03:00Z"));
    const [tab, teams, players] = await Promise.all([statsPage(cut.env, now), viewPage(cut.env, "teams", now), viewPage(cut.env, "players", now)].map(async (r) => bare(await (await r).text()))), p = await readPeople(cut.env, now);
    ok([tab, teams, players].every((h) => !/undefined|NaN|null/.test(h)) && teams.match(/<tr data-o="/g)?.length === 30 && teams.includes('id="mp"') && p?.players.length === 5 && !p.best.length && !players.includes("EPM"), "without EPM the Stats tab still works, and its name is gone"); }
  // the four lists: one table, sorted by the list you are on
  { const T = c.teams, A = T.map((t) => t.abbr), now = { v: 1, at: "", season: "2026-27", teams: A.map((abbr, i) => ({ abbr, full: 10 - i, now: i === 0 ? -20 : 10 - i, men: i === 0 ? [{ name: "Victor Wembanyama", avail: "out" as const, worth: 9, missed: 3, cost: 9 }, { name: "De'Aaron Fox", avail: "out" as const, worth: 4, missed: 2, cost: 4 }, { name: "Third Man", avail: "out" as const, worth: 2, missed: 4, cost: 2 }, { name: "One Night", avail: "out" as const, worth: 5, missed: 1, cost: 0 }] : i === 1 ? [{ name: "Luka Doncic", avail: "questionable" as const, worth: 7, missed: 2, cost: 3.5 }] : [] })) };
    const odds = { day: "2026-12-28", at: "", source: "DraftKings, from ESPN", total: 1.2, teams: A.map((team, i) => ({ team, price: "+1", chance: i === 0 ? 0.4 : i < 3 ? 0.2 : i === 3 ? 0.004 : 0.196 / 26 })) };
    const L = listsOf(c, now, odds), a = (k: number, i: number) => L[k].at.get(A[i])!;
    ok(L.map((l) => l.name).join() === "So far,Right now,Healthy,Title" && a(0, 0).place === 1 && a(1, 0).place === 30 && a(2, 0).place === 1 && a(3, 0).text === "40%" && a(3, 1).place === 2 && a(3, 2).place === 2 && a(3, 3).text === "<1%", "four lists, equal chances share a place", L.map((l) => a(L.indexOf(l), 0)));
    ok(missing(now, A[0]) === "Out: Wemby, Fox +1" && missing(now, A[1]) === "Out or in doubt: Luka" && missing(now, A[2]) === "" && returning(now, A[0]) === "With Wemby, Fox +1", "who is counted out, never a man who only rested a night", [missing(now, A[0]), missing(now, A[1])]);
    ok(listsOf(c, null, null).length === 1 && listsOf(c, { ...now, teams: now.teams.slice(1) }, null).length === 1 && listsOf(c, null, { ...odds, teams: odds.teams.slice(0, 2) })[1].at.get(A[9])!.text === "<1%", "a list with a team missing isn't offered; a team out of the title race has no chance");
    const split = { ...now, teams: now.teams.map((t, i) => ({ ...t, off: i, def: t.now - i, fullOff: 30 - i, fullDef: t.full - 30 + i })) }, S = listsOf(c, split, odds);
    ok(S[1].ends?.off.get(A[29]) === 1 && S[2].ends?.off.get(A[0]) === 1 && S[2].ends?.off.get(A[29]) === 30 && !S[3].ends && !L[1].ends && !L[2].ends, "offense and defense places are each lineup's own, and left out when they aren't there");
    { const h = await teamsHtml(c, now, odds).text(), g = await teamsHtml(c, split, odds).text(); ok(h.includes('class="rl l0 x1 x2 x3"') && g.includes('class="rl l0 x3"'), "the two columns hide on a list without them"); }
    const h = await teamsHtml(c, now, odds).text(); ok(h.includes('data-o="1,30,1,1,1"') && h.includes("not our view. DraftKings, Dec 28.") && h.includes("<span>All</span>") && !/undefined|NaN/.test(h.replace(/<script[\s\S]*?<\/script>/g, "")), "the page has all four and a fifth choice that shows them side by side");
    { // the number says what it is: its name over it, and a sentence for that team and that list on a tap (Deanna, Dec 30 2026, didn't get "Points")
      const row = h.slice(h.indexOf('<tr data-o="1,30'), h.indexOf("</tr>", h.indexOf('<tr data-o="1,30'))), top = c.teams[0], cells = [...row.matchAll(/<td class="(\w)"/g)].map((m) => m[1]).join("");
      ok(h.includes("It goes by adjusted net rating") && !h.includes(">Points<") && cells === "npssucccc" && !/<td class="u">[^<]*[+−]/.test(h), "name, the overall place beside offense and defense; the rating is behind the place and only the title has a number in a column", cells);
      ok(row.includes(`All season, the ${top.name} have been ${Math.round(top.rating)} point`) && row.includes("20 points worse than an average team") && row.includes("If nobody were hurt") && h.includes(`Best: ${top.name}, +`) && h.includes("Minutes after a game was already decided"), "a tap on the number says it in words, for each list's own lineup"); }
    { const lv = [...h.matchAll(/<small class="lv">(.*?)<\/small>/g)].map((m) => [...m[1].matchAll(/<span class="v v\d">([^<]*)</g)].map((x) => x[1])), count = (k: number) => TEAM_LEVELS.map((l) => lv.filter((x) => x[k] === l[2]).length).join();
      ok(lv.length === 30 && count(0) === "8,8,6,8" && lv[0][0] === "Contender level" && lv[0][1] === "Bottom of the league" && lv.every((x) => x[3] === ""), "under each name stands its level in the list that shows, none for the title", [count(0), lv[0]]); ok(teamLevel(8) === 0 && teamLevel(9) === 1 && teamLevel(23) === 3, "every champion of 26 seasons was in the top 8"); }
    const alone = await teamsHtml(c).text(); ok(!alone.includes('id="rs"') && alone.match(/<tr data-o="/g)?.length === 30, "with only the season so far there is nothing to switch"); }
  const v = await visitorRoutes(new Request("https://x.test/stats"), w.env, { waitUntil() {} } as any, new URL("https://x.test/stats")); ok(v.status === 200 && (await v.text()).includes("<h1>Stats</h1>"), "a visitor can open it");
  const moved = await visitorRoutes(new Request("https://x.test/rankings"), w.env, { waitUntil() {} } as any, new URL("https://x.test/rankings")); ok(moved.status === 302 && moved.headers.get("location") === "https://x.test/stats/teams", "the old address leads to it");
  const early = world(5), soon = new Date(Date.parse(early.last + "T12:07:00Z") + 86400_000); await rankTick(early.env, soon);
  ok((await (await statsPage(early.env, soon)).text()).includes("ten games") && (await (await viewPage(early.env, "teams", soon)).text()).includes("ten games"), "five games in, it says when rankings start");
  const named = await playersHtml(c, people as any).text(), heads = named.slice(named.indexOf('id="bs"'), named.indexOf("</div>", named.indexOf('id="bs"')));
  ok(/>Overall<.*>Offense<.*>Defense</s.test(heads) && /his EPM: points he adds over.*his Off\. EPM: .*his Def\. EPM: points he saves/s.test(heads), "the table says Overall, Offense and Defense, and the line under them names EPM", heads);
  ok(/class="pv"><b class="pl"[^>]*>#1<\/b><small>\+/.test(named), "a place first, and the exact EPM small under it");
  const none = world(0); await rankTick(none.env, soon); ok((await statsPage(none.env, soon)).status === 200 && (await statsHtml(null, null).text()).includes("Fills in by itself") && (await playersHtml(null, null).text()).includes("isn’t ready yet"), "no games at all, and no names at all, still opens");
  const young = world(12), y = new Date(Date.parse(young.last + "T12:07:00Z") + 86400_000); await rankTick(young.env, y); ok((await readRankings(young.env, y))!.since === null, "no move is shown when a month ago is too early to know");

  // made-up injuries and odds, so the browser checks see all four lists; a file with { now, odds } shows real ones
  const made = (x: any): [any, any] => { const g = process.argv[process.argv.indexOf("--html") + 4]; if (g) { const j = JSON.parse(fs.readFileSync(g, "utf8")); return [j.now, j.odds]; } return [{ v: 1, at: "", season: "", teams: x.teams.map((t: any, i: number) => ({ abbr: t.abbr, full: 9 - i * 0.6, now: 9 - ((i * 7) % 30) * 0.6, men: i % 3 ? [] : [{ name: "Shai Gilgeous-Alexander", avail: i % 2 ? "questionable" : "out", worth: 6, missed: 3, cost: 6 }, { name: "Isaiah Hartenstein", avail: "out", worth: 3, missed: 3, cost: 3 }, { name: "Third Man", avail: "out", worth: 2, missed: 3, cost: 2 }] })) }, { day: "2026-12-28", at: "", source: "DraftKings, from ESPN", total: 1.2, teams: x.teams.map((t: any, i: number) => ({ team: t.abbr, price: "", chance: 0.3 / (1 + i) })) }]; };
  const f = process.argv.indexOf("--html");
  if (f > 0) {
    const font = `data:font/woff2;base64,${Buffer.from(await fontFile().arrayBuffer()).toString("base64")}`, data = process.argv[f + 2] ? JSON.parse(fs.readFileSync(process.argv[f + 2], "utf8")) : c;
    // beside the tab itself, its views: teams.html and players.html in the same folder
    const file = process.argv[f + 1], who = process.argv[f + 3] ? JSON.parse(fs.readFileSync(process.argv[f + 3], "utf8")) : people, put = async (name: string, r: Response) => fs.writeFileSync(name, (await r.text()).replaceAll(FONT_PATH, font));
    await put(file, statsHtml(data, who, await awardsNow(), [{ title: "With and without", href: "/stats/with", pid: 244, without: 233, team: "13" }], [...bestTile({ lists: { shooting: [{ pid: 163, team: "9" }] } } as any, starOf), ...changedTile({ stories: [{ pid: 478, team: "28" }] } as any), ...chaptersTile({ rows: [{ a: "2026-12-30", nick: "Pistons", id: "8", pid: 144, gray: false }] } as any), ...rimTile({ men: [{ pid: 476, team: "24" }] } as any), ...coachTile(coachFixture()), ...stylesTile({ teams: {} } as any), ...youngTile({ led: [113], up: [{ pid: 113 }, { pid: 364 }, { pid: 524 }], list: [], men: [{ pid: 113, team: "6" }, { pid: 364, team: "25" }, { pid: 524, team: "27" }] } as any)])); await put(file.replace(/[^/]+$/, "statsmore.html"), statsHtml(data, who, await awardsNow())); await put(file.replace(/[^/]+$/, "statsguest.html"), await withSignIn(statsHtml(data, who, await awardsNow()), false)); await put(file.replace(/[^/]+$/, "teams.html"), teamsHtml(data, ...made(data))); await put(file.replace(/[^/]+$/, "players.html"), playersHtml(data, { ...who, told: who.told?.list.length > 1 ? who.told : { v: TOLD_V, list: playerStories(REAL_MEN, 255) } }));
  }
  console.log(fails ? `${fails} of ${n} failed` : `rankings: ${n} checks passed`); process.exit(fails ? 1 : 0);
})();
