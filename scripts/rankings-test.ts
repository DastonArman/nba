/** The team rankings page: order, records, notes and the tied stretch, on a made-up season in a real SQLite copy. Run: npm run test:rankings. `--html <file>` also writes the page, for scripts/layout-check.mjs. */
import { DatabaseSync } from "node:sqlite";
import * as fs from "fs";
import { EARLY_V, REPORT_V } from "../src/gamereport";
import { FONT_PATH, fontFile } from "../src/font";
import { notesOf, MAP, placed, spread, rankingsHtml, rankingsPage, rankLink, rankTick, readRankings, tiedStretch, type RankedTeam } from "../src/rankings";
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

  // the map, at the real places of Dec 24 2026 and at the worst case: nobody covers anybody, nobody leaves the map, and everyone stays near his place
  const O = [4, 1, 6, 11, 2, 15, 3, 10, 20, 21, 7, 5, 19, 16, 18, 8, 22, 9, 13, 14, 12, 17, 23, 24, 26, 27, 25, 29, 28, 30], D = [2, 9, 1, 3, 5, 7, 12, 14, 6, 4, 13, 15, 8, 10, 11, 19, 16, 28, 20, 23, 18, 27, 26, 17, 24, 22, 25, 21, 30, 29];
  for (const [what, off, def, near] of [["real", O, D, 30], ["everyone on one diagonal", O, O, 80]] as const) {
    const P = spread(off.map((o, i) => ({ abbr: `T${i}`, off: o, def: def[i] }))), hit = P.flatMap((a, i) => P.slice(i + 1).filter((b) => Math.abs(a.x - b.x) < MAP.chip && Math.abs(a.y - b.y) < MAP.tall));
    const far = Math.max(...P.map((p, i) => Math.hypot(p.x - ((30 - off[i]) / 29) * (MAP.w - MAP.chip), p.y - MAP.top - ((def[i] - 1) / 29) * (MAP.h - 2 * MAP.top - MAP.tall))));
    console.log(`  map, ${what}: moved at most ${far.toFixed(0)} px`); ok(!hit.length && P.every((p) => p.x >= 0 && p.x <= MAP.w - MAP.chip && p.y >= MAP.top - 0.1 && p.y <= MAP.h - MAP.top - MAP.tall + 0.1) && far <= near, `the map, ${what}`, { hit: hit.length, far });
  }
  { // a man traded from A to B, in the games his two teams played before the trade: he played for A (code review, Dec 28 2026)
    ok(sideOn(["2", "1", "2"], "1", "2", "home") === "home" && sideOn(["2", "1", "2"], "1", "2") === "away" && sideOn(["2"], "1", "2", "home") === "away" && sideOn(["9"], "1", "2") === null, "the saved box score decides only when both teams are his");
    const ids = [...Array(8).keys()].map((i) => `g${i}`), night = (i: number) => `2026-11-${String(i + 1).padStart(2, "0")}`;
    const qs = async (sql: string) => /dataset='boxscore'/.test(sql) ? ids.flatMap((id) => [{ id, pid: 7, eid: "e7", team: "2", m: 30 }, { id, pid: 8, eid: "e8", team: "2", m: 30 }]) : /FROM teams/.test(sql) ? [{ id: "1", abbr: "A" }, { id: "2", abbr: "B" }] : /player_teams/.test(sql) ? [{ pid: 7, team: "1" }, { pid: 7, team: "2" }] : [{ pid: 7, source: "darko", vals: '{"dpm":3}' }, { pid: 8, source: "darko", vals: '{"dpm":3}' }];
    const qk = async (sql: string) => /json_each/.test(sql) ? ids.map((id) => ({ id, pl: JSON.stringify([{ id: "e7", side: "home" }, { id: "e8", side: "away" }]) })) : ids.map((id, i) => ({ id, night: night(i), home: "A", away: "B", hs: 110, aws: 100, early: null }));
    const r = await teamRatings(qs as any, qk as any, "2026-27");
    ok(r.teams.get("1")!.regulars.has(7) && !r.teams.get("2")!.regulars.has(7) && r.teams.get("2")!.regulars.has(8), "a traded player's minutes in a game between his two teams go to the team he was on");
  }
  const w = world(29), now = new Date(Date.parse(w.last + "T12:07:00Z") + 86400_000);
  ok((await rankTick(w.env, new Date(+now + 60_000))) === false, "only every ten minutes");
  w.kb.exec(`UPDATE game_reports SET v = ${EARLY_V - 1} WHERE event_id > '0100'`); ok((await rankTick(w.env, now)) === false, "waits while many games don't say yet when they were decided early"); ok(!(await rankLink(w.env)).includes("/rankings"), "no link on home to an empty page");
  w.kb.exec(`UPDATE game_reports SET v = ${EARLY_V}`);
  ok((await rankTick(w.env, now)) === true, "worked out and saved, though the games wait for a newer report version that changes no margin"); ok((await rankLink(w.env)).includes("/rankings"), "then home links to it");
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

  const html = await (await rankingsPage(w.env, later)).text();
  ok(html.match(/<li class="rk">/g)?.length === 30 && html.includes("through Dec") && !/undefined|NaN|null/.test(html.replace(/<(script|style)[\s\S]*?<\/\1>/g, "")), "the page lists thirty teams");
  ok(html.match(/class="mc"/g)?.length === 30 && html.indexOf('id="mp"') < html.indexOf("Best to worst"), "the map comes first");
  const lost = world(29); lost.stats.exec("DELETE FROM stat_latest WHERE entity_id = 4"); await rankTick(lost.env, now); const part = await (await rankingsPage(lost.env, now)).text(); ok(!part.includes('id="mp"') && part.match(/<li class="rk">/g)?.length === 30 && (await rankTick(lost.env, now)), "without the season numbers the list still shows, and the map is tried again");
  const v = await visitorRoutes(new Request("https://x.test/rankings"), w.env, { waitUntil() {} } as any, new URL("https://x.test/rankings")); ok(v.status === 200 && (await v.text()).includes("Team rankings"), "a visitor can open it");
  const early = world(5), soon = new Date(Date.parse(early.last + "T12:07:00Z") + 86400_000); await rankTick(early.env, soon);
  ok((await (await rankingsPage(early.env, soon)).text()).includes("ten games"), "five games in, it says when rankings start");
  const none = world(0); await rankTick(none.env, soon); ok((await rankingsPage(none.env, soon)).status === 200, "no games at all still opens");
  const young = world(12), y = new Date(Date.parse(young.last + "T12:07:00Z") + 86400_000); await rankTick(young.env, y); ok((await readRankings(young.env, y))!.since === null, "no move is shown when a month ago is too early to know");

  const f = process.argv.indexOf("--html");
  if (f > 0) {
    const font = `data:font/woff2;base64,${Buffer.from(await fontFile().arrayBuffer()).toString("base64")}`, data = process.argv[f + 2] ? JSON.parse(fs.readFileSync(process.argv[f + 2], "utf8")) : c;
    fs.writeFileSync(process.argv[f + 1], (await rankingsHtml(data).text()).replaceAll(FONT_PATH, font));
  }
  console.log(fails ? `${fails} of ${n} failed` : `rankings: ${n} checks passed`); process.exit(fails ? 1 : 0);
})();
