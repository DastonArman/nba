/** Tests for the saved game reports (src/gamereport.ts) on a real game: Utah at New York, Dec 23 2026, whose ESPN play list is 4 points short. Run: npm run test:report */
import { finalOf } from "../src/finalgame";
import { DatabaseSync } from "node:sqlite";
import { playerGames, teamGames } from "../src/gamelog";
import * as fs from "fs";
import { gunzipSync } from "node:zlib";
import { buildReport, findReports, readReport, reportTick, REPORT_DDL, REPORT_V, saveReport, without } from "../src/gamereport";
import { decidedAt } from "../src/decided";
import { ASKS_GAME, gameInClips, gameLine, gameNote, gameText, nightAsked } from "../src/gamenotes";
import { nightProblems, reportProblems, rosterProblems, syncCheck } from "../src/synccheck";
import { gameMen } from "../src/gamemen";
import { gameFragment, parseBoxLines, parseSummary, renderGame, shotBase } from "../src/live";
import { parsePlays as statPlays } from "../stats/src/plays";
import { judge, night as dayOf, ratingsOn, readTries } from "../stats/src/shotskill";
import { LEAGUE } from "../stats/src/shotleague";
import { splitOf } from "../src/leadsplit";
import { bigFact, boxFrom, ftEdge, luckRange, luckTake, luckText, luckVerdict, parsePlays, topLines } from "../src/livewhy";

let fails = 0, n = 0;
const ok = (c: unknown, msg: string) => { n++; if (!c) { fails++; console.log("FAIL", msg); } };
function d1(db: DatabaseSync): any {
  const stmt = (sql: string, args: unknown[] = []): any => ({ bind: (...a: unknown[]) => stmt(sql, a), first: async () => db.prepare(sql).get(...(args as any[])) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...(args as any[])) }), run: async () => { const r = db.prepare(sql).run(...(args as any[])); return { meta: { changes: Number(r.changes) } }; } });
  return { prepare: (sql: string) => stmt(sql), batch: async (s: any[]) => Promise.all(s.map((x) => x.run())) };
}
const inputs = JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/game-401910178.json.gz")).toString()), copy = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const ID = "401910178", tip = Date.parse(inputs.espn.header.competitions[0].date);
/** A stats database whose season averages hold `games` games, with box scores filed for 400 games before this one. */
function world(games: number) {
  const stats = new DatabaseSync(":memory:"), kb = new DatabaseSync(":memory:");
  for (const f of fs.readdirSync("stats/migrations").sort()) stats.exec(fs.readFileSync("stats/migrations/" + f, "utf8"));
  stats.exec("INSERT INTO snapshots(snapshot_id,source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES (1,'pbpstats','totals','2026-27','regular','player','2026-12-23','x','u',30,'ok')");
  const snap = stats.prepare("INSERT INTO snapshots(source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES ('espn','boxscore','2026-27','regular-season',?,?,'x','u',20,'ok')");
  for (const q of REPORT_DDL) kb.exec(q);
  for (let i = 0; i < 400; i++) { snap.run(`old${i}`, "2026-12-20"); kb.prepare("INSERT INTO game_reports(event_id,status,tries,saved_at) VALUES (?,'failed',6,0)").run(`old${i}`); } // earlier games, given up on, so only this one is due
  const put = stats.prepare("INSERT INTO stat_latest(source,dataset,season,phase,split,entity_kind,entity_id,vals,row_hash,snapshot_id) VALUES ('pbpstats',?,'2026-27','regular',?,?,?,?,'h',1)");
  inputs.base.teams.forEach(([espn, t]: any, i: number) => {
    stats.prepare("INSERT OR REPLACE INTO teams(team_id,espn_id,abbr,name,updated_at) VALUES (?,?,?,?,'x')").run(i + 1, espn, `T${i}`, `Team ${i}`);
    put.run("team_totals", "team", "team", i + 1, JSON.stringify({ GamesPlayed: games / 15, Turnovers: (t.to * games) / 15, FTA: (t.fta * games) / 15, FG3M: 360, FG3A: 1000, AtRimFGM: 400, AtRimFGA: 600, ShortMidRangeFGM: 200, ShortMidRangeFGA: 460, FtPoints: 390, }));
  });
  inputs.base.players.forEach(([espn, p]: any, i: number) => {
    stats.prepare("INSERT INTO players(player_id,name,name_norm,espn_id,team_espn_id,active,updated_at) VALUES (?,?,?,?,'18',1,'x')").run(i + 1, `P${i}`, `p${i}`, espn);
    put.run("totals", "player", "player", i + 1, JSON.stringify({ GamesPlayed: p.gp, Points: p.ppg * p.gp, Minutes: p.mpg * p.gp, FG3M: p.three.m, FG3A: p.three.a, AtRimFGM: p.rim.m, AtRimFGA: p.rim.a, ShortMidRangeFGM: p.mid.m, ShortMidRangeFGA: p.mid.a, FG2M: p.rim.m + p.mid.m, FG2A: p.rim.a + p.mid.a, FtPoints: p.ft.m, FTA: p.ft.a }));
  });
  return { stats, kb, env: { DB: d1(kb), STATS_DB: d1(stats) } as any };
}
const espn = copy(inputs.espn); let calls: string[] = [];
const board = () => ({ events: [{ id: ID, status: espn.header.competitions[0].status, date: espn.header.competitions[0].date, competitions: espn.header.competitions }] });
const fetcher = (async (u: string) => { calls.push(String(u)); return new Response(JSON.stringify(/scoreboard/.test(String(u)) ? board() : espn)); }) as unknown as typeof fetch;
const quiet = (async () => { throw new Error("no network allowed here"); }) as unknown as typeof fetch;

(async () => {
  /* ---------- the facts ---------- */
  const r = buildReport(inputs, 0);
  { // when a game was decided: up 25, 20 or 10 by the time left, two starters or fewer, and never close again
    const ev = (left: number, margin: number, x: any = {}, period = 4): any => ({ id: "", k: "mid", side: "home", who: "b1", made: true, pts: 2, t: period * 720 - left, period, clock: `${left}`, home: 100 + margin, away: 100, ...x });
    const S = new Set(["s1", "s2", "s3"]), three = ["s1", "s2", "s3"].map((who) => ev(700, 18, { who })), out = (at: number, m: number) => ev(at, m, { k: "other", side: null, who: "b2", sub: ["b2", "s1"] });
    const at = (evs: any[]) => decidedAt(evs, S)?.t ?? null, T = (left: number) => 2880 - left;
    ok(at([...three, ev(500, 22), out(450, 22), ev(400, 21), ev(300, 14), ev(0, 14)]) === T(450), "decided when the third starter sits, not before");
    ok(at([...three, out(450, 22), ev(400, 21), ev(380, 19), ev(300, 14), ev(0, 14)]) === T(300), "a lead back under the line starts the count again");
    ok(at([...three, out(450, 22), ev(100, 9), ev(0, 12)]) === null && at([...three, ev(300, 30), ev(0, 30)]) === null, "a late scare, or starters who never sat: not decided early");
    ok(at([...three, out(450, 22), ev(200, 20), ev(100, 4, {}, 5)]) === null, "an overtime game never was");
    const d = decidedAt([...Array(90).fill(0).map((_, i) => ev(700, 18, { who: S.has(`s${i + 1}`) ? `s${i + 1}` : "b1" })), out(300, 18), ...Array(10).fill(0).map(() => ev(200, 12))], S)!;
    ok(d.margin === 18 && d.full === 20, "the margin then, stretched to a whole game");
    ok(r.decided === null, `Utah at New York was not decided early (${r.decided?.clock})`);
  }
  for (const s of ["home", "away"] as const) {
    const p = r.points![s], t = r.teams![s];
    ok(p.three.m === t.tpm && p.three.a === t.tpa && p.ft.m === t.ftm && p.ft.a === t.fta, `${r[s].abbr}: threes and free throws match the box score`);
    ok(3 * p.three.m + 2 * (p.rim.m + p.paint.m + p.mid.m) + p.ft.m === r[s].score, `${r[s].abbr}: points by spot add up to the score`);
  }
  {
    // a charge is logged as "Offensive Charge" then "Offensive Foul Turnover": it was counted as a turnover only, so live foul trouble ran short (Jackson Jr. 2, not 4)
    const hid = String(inputs.espn.header.competitions[0].competitors.find((c: any) => c.homeAway === "home").team.id), pf = boxFrom(parsePlays(inputs.espn, hid)).players;
    const off = parseBoxLines(inputs.espn, hid).filter((p) => (pf.get(p.id)?.pf ?? 0) !== p.pf).map((p) => `${p.name} ${pf.get(p.id)?.pf ?? 0} for ${p.pf}`);
    ok(!off.length, `fouls counted from the plays match the box score for every player (${off.join(", ")})`);
  }
  ok(r.playsOff > 0 && /Jazz 17 of 46 from three/.test(JSON.stringify(r.why!.rows)) && !/16 of 45/.test(JSON.stringify(r.why!.rows)), "the reasons use the same three-point line as the comparison");
  ok(Math.abs(Object.values(r.why!.parts).reduce((a, b) => a + b, 0) - (r.home.score - r.away.score)) < 1e-6, "the margin split adds up to the margin");
  { // one shooting luck-adjusted score, told the same way everywhere, and no counts of shots that "should" have gone in
    const l = r.luck!, real = { home: r.home.score, away: r.away.score }, o = { home: "Knicks", away: "Jazz" }, html = renderGame(r), says = (h: number, a: number) => luckVerdict({ home: h, away: a }, { home: 91, away: 93 }, o);
    ok(Math.abs(l.home - l.away - (real.home - real.away - r.why!.parts.threes - r.why!.parts.ftmake)) <= 1.01, `the shooting luck-adjusted score matches the margin split (${luckText(l, o)})`);
    ok(l.breaks.length === r.period - 1 && l.breaks.every((b) => b.real.home > 0 && Math.abs(b.luck.home - b.real.home) < 25), "it is there at each break too");
    ok(html.split(`class="sp"`).length === 2 && html.includes(`The score would have been ${l.home >= l.away ? `Knicks ${l.home}, Jazz ${l.away}` : `Jazz ${l.away}, Knicks ${l.home}`}.`) && splitOf(r)!.adjusted + splitOf(r)!.luck === real.home - real.away && !html.includes(`class="lk"`) && html.includes(`Shooting luck-adjusted score: ${luckText(l, { home: "NY", away: "UTAH" })}.`) && gameText(r).includes(luckText(l, o)), "the page, its reasons and the writers' notes give the same one");
    ok(!/Usual for these shooters: |would be normal|[Nn]ormal shooting/.test(html + gameText(r)), "no reason counts the shots that should have gone in");
    ok(/close to even: Knicks 104, Spurs 102/.test(luckVerdict({ home: 104, away: 102 }, { home: 91, away: 93 }, { home: "Knicks", away: "Spurs" })) && /Both teams shot worse than usual, the Knicks more so/.test(says(104, 102)) && /Knicks probably win/.test(says(104, 95)) && /Jazz still win, and by more/.test(says(91, 101)) && /Neither team/.test(says(92, 95)), "the words fit the numbers");
    const N = { home: "Dallas", away: "Phoenix" }, take = (h: number, a: number, rh: number, ra: number, live = true) => luckTake({ home: h, away: a }, { home: rh, away: ra }, N, live);
    ok(take(97, 99, 102, 105) === "Shooting luck is about even so far." && take(104, 95, 102, 105) === "Luck is helping Phoenix more. Without it, Dallas by 9." && take(100, 101, 100, 112) === "Luck is helping Phoenix more. Without it, a toss-up." && take(100, 112, 100, 104) === "Bad luck is hurting Phoenix more. Without it, Phoenix by 12." && take(100, 110, 100, 100) === "Luck is helping Dallas more. Without it, Phoenix by 10." && take(98, 90, 80, 100, false) === "Luck helped Phoenix more. Without it, Dallas by 8.", "the takeaway fits the numbers");
    ok(ftEdge({ m: 26, a: 33 }, { m: 13, a: 17 }, 5) === "More trips to the line" && ftEdge({ m: 20, a: 21 }, { m: 14, a: 20 }, -4) === "Better free-throw shooting" && ftEdge({ m: 18, a: 20 }, { m: 17, a: 26 }, 1) === "Better free-throw shooting", "the free-throw reason is the one the numbers support");
    ok(reportProblems({ ...r, luck: { ...l, home: l.home + 9 } }).some((x) => /luck-adjusted/.test(x)), "the daily check catches one that drifts");
  }
  { // the shot model, switched on by hand: one score with a range on the page, in the reasons and in the notes, live and final
    const ratings = ratingsOn(null, "2026-27", 20800), known: any = [{ k: "ratings", data: JSON.stringify(ratings) }], x = copy(inputs); x.base.shots = { known, final: null };
    const g = buildReport(x, 0), l = g.luck!, html = renderGame(g), short = `Shooting luck-adjusted score: ${luckText(l, { home: "NY", away: "UTAH" })}.`;
    ok(l.sd! > 1.5 && l.sd! < 5 && (l.home !== r.luck!.home || l.away !== r.luck!.away), `the model gives its own score and a spread (${JSON.stringify([l.away, l.home, l.sd])})`);
    ok(html.includes(l.home >= l.away ? `Knicks ${l.home}, Jazz ${l.away}.` : `Jazz ${l.away}, Knicks ${l.home}.`) && JSON.stringify(g.why!.rows).includes(short) && gameText(g).includes(luckText(l, { home: "Knicks", away: "Jazz" })) && /can't see how open/.test(html + gameText(g)) && !/ignores defense|doesn't account for defense/.test(html + gameText(g)), "the page, its reasons and the notes give the model's score, with the right limits");
    const hs = g.home.score, as = g.away.score, plays = x.espn.plays, at = { home: g.home.id, away: g.away.id, season: "2026-27", day: dayOf(new Date(tip).toISOString()) };
    const own = copy(x.espn); own.plays[own.plays.length - 1].homeScore = hs; own.plays[own.plays.length - 1].awayScore = as; const j = judge({ beliefs: new Map(), ratings }, readTries(statPlays(own, ID).game, LEAGUE), at, { home: hs, away: as });
    ok(Math.round(j.home) === l.home && Math.round(j.away) === l.away, "the site and the stats job read the same shots and get the same score");
    ok(l.breaks.length === g.period - 1 && l.breaks.every((b) => b.luck.sd! > 0 && b.luck.sd! < l.sd! + 1), "each break has the model's score too");
    x.base.shots = { known: null, final: { home: 111, away: 105, sd: 2.8 } }; const old = buildReport(x, 0); ok(old.luck!.home === 111 && !old.luck!.breaks.length && !reportProblems(old).length, "an older game shows the stats job's saved score");
    let off = 0, seen = 0; const b = { players: new Map(inputs.base.players), teams: new Map(inputs.base.teams), league: inputs.base.league, shots: { known, final: null } } as any;
    for (let i = 100; i < plays.length; i += 25) { const p = plays[i], y = copy({ ...inputs.espn, plays: plays.slice(0, i + 1) }), c = y.header.competitions[0]; c.status = { period: p.period.number, displayClock: p.clock.displayValue, type: { state: "in" } }; for (const t of c.competitors) t.score = String(t.homeAway === "home" ? p.homeScore : p.awayScore);
      const v = parseSummary(y, new Map(), 0, b), row = JSON.stringify(v.why?.rows ?? []).match(/luck-adjusted score: ([^.]*)\./); if (!v.luck) continue; if (v.luck.sd === undefined) off++; if (row) { seen++; if (row[1] !== luckText(v.luck, { home: v.home.abbr, away: v.away.abbr })) off++; } }
    ok(seen > 3 && !off, `live, the model's score in the reasons matches the top (${off} off, ${seen} checked)`);
    const N = { home: "Dallas", away: "Phoenix" }, T = (h: number, a: number, rh: number, ra: number, live = false) => luckTake({ home: h, away: a, sd: 2.6 }, { home: rh, away: ra }, N, live);
    ok(T(104, 112, 104, 93) === "Luck helped Dallas more. Without it, Phoenix by 5 to 11." && T(104, 108, 104, 93) === "Luck helped Dallas more. Without it, Phoenix by 1 to 7." && T(105, 107, 97, 110) === "Luck helped Phoenix more. Without it, it could have gone either way." && T(105, 107, 97, 110, true) === "Luck is helping Phoenix more. Without it, too close to call." && luckRange({ home: 100, away: 108 }) === undefined, "the words give the range");
    ok(/could have gone either way: Jazz 107, Knicks 105/.test(luckVerdict({ home: 105, away: 107, sd: 2.6 }, { home: 97, away: 110 }, { home: "Knicks", away: "Jazz" })) && /Knicks probably win, by about 5 to 11: /.test(luckVerdict({ home: 112, away: 104, sd: 2.6 }, { home: 97, away: 110 }, { home: "Knicks", away: "Jazz" })), "the finished-game sentence gives it too");
  }
  ok(r.night === "2026-12-23" && r.season === "2026-27" && r.phase === "regular" && r.v === REPORT_V && r.usual === "before", "filed under the night it was watched");
  ok(!/<[a-z]/i.test(JSON.stringify(r)), "facts hold no page markup");
  ok(JSON.stringify(buildReport(copy(inputs), 0)) === JSON.stringify(r), "same inputs, same report");
  { // ESPN keeps a basket that was taken back: the play list ends two points high
    const x = copy(inputs), last = x.espn.plays[x.espn.plays.length - 1], shot = x.espn.plays.find((p: any) => p.shootingPlay && p.scoringPlay && p.scoreValue === 2);
    x.espn.plays.push({ ...shot, id: "ghost", period: last.period, clock: last.clock, homeScore: last.homeScore + 2, awayScore: last.awayScore }); const g = buildReport(x, 0);
    ok(g.home.score === r.home.score && JSON.stringify(g.points) === JSON.stringify(r.points) && g.playsOff === r.playsOff + 1 && / by 13 /.test(g.why!.verdict), "a basket ESPN took back is not counted");
  }
  for (const [what, f] of [["a live game", (j: any) => { j.header.competitions[0].status.type.completed = false; }], ["a preseason game", (j: any) => { j.header.season.type = 1; }], ["a game with no box score", (j: any) => { j.boxscore = {}; }]] as const) {
    const x = copy(inputs); f(x.espn); let threw = false; try { buildReport(x, 0); } catch { threw = true; } ok(threw, `${what} gets no report`);
  }
  const w = without(inputs.base, inputs.espn), gp = (b: any, id: string) => new Map<string, any>(b.players).get(id)?.gp, played = r.players[0];
  ok(gp(w, played.id) === gp(inputs.base, played.id) - 1 && w.usual === "without this game" && w.teams.length === 30, "taking a game out drops one game from everyone who played");

  { // live: the reasons can be up to 3 game minutes old, but the luck-adjusted score in them is always the one at the top of the page
    const b = { players: new Map(inputs.base.players), teams: new Map(inputs.base.teams), league: inputs.base.league } as any, plays = inputs.espn.plays; let old = 0, off = 0, late = 0, flips = 0, was = "";
    for (let i = 60; i < plays.length; i += 5) {
      const p = plays[i], x = copy({ ...inputs.espn, plays: plays.slice(0, i + 1) }), c = x.header.competitions[0];
      c.status = { period: p.period.number, displayClock: p.clock.displayValue, type: { state: "in" } }; for (const t of c.competitors) t.score = String(t.homeAway === "home" ? p.homeScore : p.awayScore);
      const v = parseSummary(x, new Map(), 0, b), row = JSON.stringify(v.why?.rows ?? []).match(/luck-adjusted score: ([^.]*)\./); if (!v.luck || !row) continue;
      { const key = `${v.why!.asOf} ${JSON.stringify(v.why!.edges)}`; if (v.why!.asOf && was.startsWith(`${v.why!.asOf} `) && key !== was) flips++; was = key; }
      if (v.why!.asOf) { old++; if (/score and stats are newer/i.test(renderGame(v))) off++; for (const r of v.why!.rows) { const n = /(\d+) of (\d+) from three, .* (\d+) of (\d+)\.$/.exec(r.fact); if (r.key === "threes" && n && +n[2] + +n[4] !== parsePlays(x, v.home.id).filter((e) => e.k === "three").length) late++; } } if (row[1] !== luckText(v.luck, { home: v.home.abbr, away: v.away.abbr })) off++;
    }
    ok(!late, `live, a reason chosen minutes ago still carries the numbers of this moment (${late} late)`);
    ok(!flips, `live, the headline's reasons hold from one read to the next (they changed ${flips} times between reads: the earlier read was counting every play so far)`);
    { // a standout's points in the headline are a number of this moment too
      const sb = { ...b, players: new Map<string, any>(copy(inputs.base.players)) }, mk = r.players.find((p) => p.name === "Markkanen")!; sb.players.get(mk.id).ppg = 5;
      const ft = plays.find((p: any) => /^free throw/i.test(p.type.text) && p.scoringPlay && String(p.participants?.[0]?.athlete?.id) === mk.id), side = r.home.abbr === "UTAH" ? "homeScore" : "awayScore";
      let w: any = null, row: string | undefined, head: string | undefined, said: string | undefined;
      for (let end = 60; end < plays.length && !(w?.asOf && head); end++) { // one more point for him after each read in turn, until a read that names him is still standing
        const now = plays[end], secs = (c: string) => { const [m, s] = c.includes(":") ? c.split(":") : ["0", c]; return +m * 60 + +s; }, t = secs(now.clock.displayValue); if (t % 180 > 120 || t % 180 < 30 || now.period.number > 3) continue;
        const cut = plays.findIndex((p: any) => p.period.number === now.period.number && secs(p.clock.displayValue) < Math.ceil(t / 180) * 180 - 5); if (cut < 41 || cut > end) continue;
        const mine = copy(plays.slice(0, end + 1)); for (let k = 0; k < 10; k++) { mine.splice(40, 0, { ...copy(ft), id: `early-${k}`, period: { number: 1 }, clock: { displayValue: mine[40].clock.displayValue }, homeScore: mine[39].homeScore, awayScore: mine[39].awayScore }); for (let i = 40; i < mine.length; i++) mine[i][side]++; }
        mine.splice(cut + 10, 0, { ...copy(ft), id: "made-up", period: { number: now.period.number }, clock: { displayValue: mine[cut + 10].clock.displayValue }, homeScore: mine[cut + 9].homeScore, awayScore: mine[cut + 9].awayScore }); for (let i = cut + 10; i < mine.length; i++) mine[i][side]++;
        const x = copy({ ...inputs.espn, plays: mine }), c = x.header.competitions[0], l = mine[mine.length - 1]; c.status = { period: now.period.number, displayClock: now.clock.displayValue, type: { state: "in" } }; for (const t of c.competitors) t.score = String(t.homeAway === "home" ? l.homeScore : l.awayScore);
        w = parseSummary(x, new Map(), 0, sb).why; row = String(boxFrom(parsePlays(x, String(c.competitors.find((t: any) => t.homeAway === "home").team.id))).players.get(mk.id)?.pts); head = /Markkanen's (\d+) points/.exec(JSON.stringify(w?.edges))?.[1]; said = /Markkanen has (\d+) for/.exec(w?.verdict ?? "")?.[1];
      }
      ok(!!w.asOf && !!row && head === row && said === row, `live, a standout's points in the headline and the verdict are the ones he has now (${head}, ${said}, has ${row}, ${w.asOf})`);
    }
    ok(old > 10 && !off, `live, the luck-adjusted score in the reasons matches the top (${off} off, ${old} older reads checked)`);
  }

  /* ---------- saving ---------- */
  const a = world(405), night = new Date(tip + 3 * 3600_000 - ((tip / 60_000) % 5) * 60_000);
  const t1 = await reportTick(a.env, night, fetcher);
  ok(t1?.saved.join() === ID && !t1.failed.length, `the final is saved minutes after it ends (${JSON.stringify(t1)})`);
  const s1 = (await readReport(a.env, ID))!; ok(s1.usual === "without this game" && s1.home.score === r.home.score, "averages that already hold the game get it taken out");
  calls = []; const t2 = await reportTick(a.env, new Date(night.getTime() + 300_000), fetcher); ok(t2?.saved.length === 0 && !calls.some((u) => /summary/.test(u)), "a saved game is not fetched again minutes later");
  a.stats.exec("UPDATE stat_latest SET vals = json_set(vals, '$.FG3M', 9999) WHERE entity_kind = 'player'");
  const t3 = await reportTick(a.env, new Date(night.getTime() + 4 * 3600_000), fetcher), s3 = (await readReport(a.env, ID))!;
  ok(t3?.saved.join() === ID && JSON.stringify(s3.why) === JSON.stringify(s1.why), "one later save picks up ESPN's corrections and keeps that night's averages");
  const t4 = await reportTick(a.env, new Date(night.getTime() + 9 * 3600_000), fetcher); ok(t4?.saved.length === 0, "then the game is settled");
  { // the off switch: every reader loses the estimate at once, and gets it back
    a.kb.exec("CREATE TABLE IF NOT EXISTS jobs_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL); INSERT OR REPLACE INTO jobs_settings VALUES ('luck_score','off')"); const x = (await readReport(a.env, ID))!, [y] = await findReports(a.env, { teams: ["NY"] });
    ok(!/luck-adjusted|for shooting luck|class="sp"/i.test(renderGame(x) + gameText(x) + gameText(y)) && !reportProblems(x).length && x.why!.rows.length === s3.why!.rows.length, "off hides the estimate everywhere"); a.kb.exec("DELETE FROM jobs_settings WHERE key = 'luck_score'"); ok(/account for defense/.test(renderGame((await readReport(a.env, ID))!)), "on again, and the page says how rough it is"); }
  a.kb.exec("UPDATE game_reports SET v = 0, facts = '{}' WHERE status = 'ok'"); const t5 = await reportTick(a.env, new Date(night.getTime() + 30 * 3600_000), quiet);
  ok(t5?.reworked.join() === ID && JSON.stringify((await readReport(a.env, ID))!.why) === JSON.stringify(s1.why), "a new version reworks saved games with no fetch");
  ok((await reportTick(a.env, new Date(night.getTime() + 61_000), fetcher)) === null, "runs every 5 minutes, not every minute");
  const b = world(390); await reportTick(b.env, night, fetcher); ok((await readReport(b.env, ID))!.usual === "before", "averages from before the game are kept as they are");
  { // failures are remembered, retried slowly, and never replace a good report
    const c = world(390); espn.header.competitions[0].status.type.completed = false;
    const f1 = await reportTick(c.env, new Date(night.getTime() + 86400_000), fetcher), f2 = await reportTick(c.env, new Date(night.getTime() + 86400_000 + 300_000), fetcher);
    ok(f1?.failed.length && !f1.saved.length && !f2?.failed.length && (await readReport(c.env, ID)) === null, "a postponed game is not saved, and not asked for every 5 minutes");
    let threw = false; try { await saveReport(b.env, ID, new Date(night.getTime() + 2 * 86400_000), fetcher); } catch { threw = true; }
    ok(threw && (await readReport(b.env, ID))!.home.score === r.home.score, "a bad answer from ESPN leaves the saved report alone"); espn.header.competitions[0].status.type.completed = true;
  }
  { // finished games nobody saved are filled in a few at a time
    const c = world(390); c.kb.exec("DELETE FROM game_reports WHERE event_id IN ('old1','old2')"); c.stats.exec(`INSERT INTO snapshots(source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES ('espn','boxscore','2026-27','regular-season','${ID}','2026-12-24','x','u',20,'ok')`);
    const later = new Date(night.getTime() + 3 * 86400_000), f = await reportTick(c.env, later, (async (u: string) => (/scoreboard/.test(String(u)) ? new Response('{"events":[]}') : fetcher(u))) as any);
    ok(f?.saved.join() === ID && f.failed.length === 2 && /asked for old/.test(f.failed[0]), `an older game is filled in, and an answer about another game is refused (${JSON.stringify(f)})`);
  }
  ok((await findReports(b.env, { teams: ["NY"] })).length === 1 && (await findReports(b.env, { teams: ["NY", "UTAH"], night: "2026-12-23" })).length === 1 && (await findReports(b.env, { teams: ["BOS"] })).length === 0, "reports are found by team and night");
  { const qk = async (sql: string, v: any[] = []) => b.kb.prepare(sql).all(...v) as any[], T = await teamGames(qk, "2026-27", new Map([[r.home.abbr, 100]])), h = T.get(r.home.abbr)![0], a = T.get(r.away.abbr)![0], man = r.players.find((p: any) => p.pts > 0)!, log = await playerGames(qk, "2026-27", man.id);
    ok(T.size === 2 && h.pts === r.home.score && h.opp === r.away.score && a.pts === h.opp && h.tpa === r.teams.home.tpa && a.otpm === h.tpm && h.color === r.home.color, "a team's season log is the same game the page shows", [h, a]);
    ok(Math.abs(h.poss - 100) < 1e-9 && a.poss > 80 && a.poss < 130, "possessions come out at the pace given", [h.poss, a.poss]);
    ok(log.games.length === 1 && log.games[0].pts === man.pts && log.games[0].night === h.night && log.color === r[man.side as "home"].color && !(await playerGames(qk, "2026-27", "1' OR 1")).games.length, "a player's log is his line on that page", log); }
  ok((b.kb.prepare("SELECT json_extract(facts, '$.why.parts.threes') x FROM game_reports WHERE status = 'ok'").get() as any).x < 0, "facts can be asked for in SQL");

  /* ---------- the page ---------- */
  const html = await gameFragment(b.env, ID, { fetcher: quiet });
  const onPage = (await readReport(b.env, ID))!; ok(html === renderGame(onPage, "", null, "", null, "", null, await gameMen(b.env, onPage, "2026-27")) && /Why the Jazz won/.test(html) && /17 of 46/.test(html) && /data-state="post"/.test(html), "the game page shows the saved report, with no fetch and no Start tap");
  /* ---------- the same game in words ---------- */
  const text = gameText(r), at = new Date("2026-12-24T17:00:00Z");
  ok(/Dec 23: Utah Jazz 127, New York Knicks 114 \(at New York Knicks\)/.test(text) && /threes UTAH 51 \(17 of 46\), NY 42 \(14 of 44\)/.test(text) && text.includes(r.why!.verdict) && r.why!.rows.every((x) => text.includes(x.fact)), "the words carry the report's own numbers and reasons");
  ok(/Karl-Anthony Towns 22 points/.test(text), "writers get full names");
  if (process.env.SHOW) console.log(text);
  for (const q of ["Why did the Knicks lose last night?", "why'd utah beat new york", "What happened in the Knicks game?", "How did the Jazz win on Wednesday?", "Knicks Jazz upset, what happened"]) ok(ASKS_GAME.test(q), `about a game: ${q}`);
  for (const q of ["What is Brunson doing this year. How is he performing?", "Is lakers better or worse without labron", "why are the lakers good this year?", "Can the Knicks win the title?", "Should the Warriors trade for Anthony Davis?", "Best big men defenders this season?", "What is the injury outlook on Anthony edwards", "Who won the trade?"]) ok(!ASKS_GAME.test(q), `not about a game: ${q}`);
  ok(nightAsked("Why did the rockets lose today", new Date("2026-12-28T01:30:00Z")) === "2026-12-27" && nightAsked("why did they lose today", new Date("2026-12-28T08:00:00Z")) === "2026-12-27", "today is tonight's slate, and still is after midnight");
  ok(nightAsked("last night", at) === "2026-12-23" && nightAsked("last night", new Date("2026-12-24T08:00:00Z")) === "2026-12-23" && nightAsked("on wednesday", at) === "2026-12-23" && nightAsked("the dec 23 game", at) === "2026-12-23" && nightAsked("christmas game", new Date("2026-12-26T17:00:00Z")) === "2026-12-25" && nightAsked("why did they lose", at) === null, "the night a question names");
  b.stats.exec("UPDATE teams SET name = 'New York Knicks', abbr = 'NY' WHERE espn_id = '18'; UPDATE teams SET name = 'Boston Celtics', abbr = 'BOS' WHERE espn_id = '2'");
  const told = gameText((await readReport(b.env, ID))!);
  const note = async (q: string, t: string[]) => (await gameNote(b.env, q, t, at))?.text ?? null;
  ok((await note("Why did the Knicks lose last night?", ["New York Knicks"])) === told, "chat gets the whole report");
  ok((await note("Why did the Knicks lose?", ["New York Knicks"])) === told && /No finished NY game is saved for Dec 22/.test((await note("Why did the Knicks lose on Tuesday?", ["New York Knicks"])) ?? ""), "no date means the latest game; a night without one is said out loud");
  ok((await note("What happened last night?", [])) === told.split("\n")[0] && (await note("Is Brunson good?", ["New York Knicks"])) === null && (await note("Why did the Celtics lose last night?", ["Boston Celtics"])) === null, "the whole night gets one line a game; other questions get nothing");
  ok((await gameInClips(b.env, "18", [{ said: "2026-12-24", text: "That Jazz loss was all about threes." }]))?.id === ID && (await gameInClips(b.env, "18", [{ said: "2026-12-24", text: "Brunson looks slower." }])) === null && (await gameInClips(b.env, "18", [{ said: "2026-12-28", text: "The Jazz are fun." }])) === null, "the brief finds the game a take is about, and only then");
  /* ---------- one saved game through every feature ---------- */
  const saved = (await readReport(b.env, ID))!, three = saved.teams!, words = (await note("Why did the Knicks lose last night?", ["New York Knicks"]))!, flat = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  for (const s of ["home", "away"] as const) { const line = `${three[s].tpm} of ${three[s].tpa}`; ok(flat.includes(line) && words.includes(line), `${saved[s].abbr} threes read ${line} on the page and in chat and the brief`); ok(flat.includes(String(saved[s].score)) && words.includes(`${saved[s].name} ${saved[s].score}`), `${saved[s].abbr} has one final score everywhere`); }
  const plain = (x: string) => x.replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  ok(plain(flat).includes(finalOf(saved)!.head) && saved.why!.verdict.includes("by 13") && saved.why!.rows.every((x) => plain(flat).includes(x.fact) && words.includes(x.fact)), "the page, chat and the brief give the same reasons");
  { // the biggest fact in the headline: Mavericks over Suns, Dec 26 2026, said only "more trips to the line and more shots at the rim"
    const dal = { ...saved.home, name: "Dallas Mavericks", short: "Mavericks", score: 117 }, phx = { ...saved.away, name: "Phoenix Suns", short: "Suns", score: 109 }, man = (name: string, pts: number, reb = 4, ast = 3) => ({ side: "home" as const, name, pts, reb, ast });
    const at = (diff: [number, number][], p: number, players = [man("Klay", 18)], period = 4, a = 109) => ({ state: "post", period, home: dal, away: { ...phx, score: a }, why: { diff: diff.map(([x, y]) => ({ x, y })), line: [{ x: 0, p: 0.57 }, { x: 2040, p }, { x: 2880, p: 1 }] }, players }), says = (g: ReturnType<typeof at>) => bigFact(g)?.text ?? null;
    const back: [number, number][] = [[0, 0], [2000, -14], [2758, 2], [2880, 8]], g = at(back, 0.07, [man("Flagg", 41, 6, 15)]), top = topLines(g, { home: ["More trips to the line", "Flagg's 41 points"], away: ["Fewer turnovers"] }, bigFact(g));
    ok(top.head === "Flagg had 41 points and 15 assists as the Mavs came back from 14 down" && top.under.map((x) => `${x.label}: ${x.text}`).join("; ") === "Thanks to: More trips to the line; Kept the Suns close: Fewer turnovers", "a comeback and a 40-point night take the headline, the reasons go under it, and his points are said once", top);
    ok(says(at(back, 0.2)) === null && says(at(back, 0.07)) === "The Mavs came back from 14 down to win by 8" && says(at([[0, 0], [600, -15], [2000, 3], [2880, 8]], 0.4)) === "The Mavs came back from 15 down to win by 8", "14 down at 20% to win is a normal night; 7% or 15 down is a comeback");
    ok(says(at([[0, 0], [100, 4], [2840, -1], [2855, 1], [2880, 1]], 0.4, undefined, 4, 116)) === "The Mavs took the lead with 25 seconds left and won by 1" && says(at([[0, 3], [3179.5, -1], [3179.6, 1]], 0.4, undefined, 5, 116)) === "The Mavs took the lead in the last second in overtime and won by 1", "a lead taken in the last minute");
    ok(says(at([[0, 0], [30, 3], [2880, 8]], 0.4, [man("Luka", 30, 12, 11)])) === "Luka had a 30-point triple-double as the Mavs won by 8" && says(at([[0, 0], [30, 3], [2880, 8]], 0.4)) === null && says(at([[0, 0], [2880, -2]], 0.01)) === null && bigFact({ ...g, state: "in" }) === null, "a triple-double; nothing for a normal game, a play list that ends wrong, or a game still on"); }
  ok(!reportProblems(saved).length, `the nightly check is happy with it (${reportProblems(saved)})`);
  { // a player's night is one set of facts for the whole page (Flagg's 34, Dec 29 2026)
    const men = saved.players.filter((p) => p.pts >= 20 && p.pts >= p.fga + 0.44 * p.fta), avg = new Map(inputs.base.players.map(([i, p]: any) => [i, p.ppg] as [string, number]));
    ok(!nightProblems(saved, avg).length, `no part of the page disagrees about a player (${nightProblems(saved, avg)})`);
    const x = copy(saved), out = men.find((p) => x.why!.rows.some((w) => w.fact.startsWith(`${p.name} `)))!; x.why!.rows = x.why!.rows.filter((w) => !w.fact.startsWith(`${out.name} `));
    ok(nightProblems(x, new Map([[out.id, out.pts - 10]])).some((p) => /reasons leave him out/.test(p)), "the check catches a big night the reasons leave out");
    const y = copy(saved); y.players.find((p) => p.id === out.id)!.pts += 2; ok(/in the box score/.test(nightProblems(y, avg).join()), "and a number two parts disagree on"); }
  { const x = copy(saved); x.points!.away.three = { m: 16, a: 45 }; const p = reportProblems(x).join("; "); ok(/16 of 45 in the reasons and 17 of 46/.test(p) && /add up to 124, final 127/.test(p), "the nightly check catches the mismatch that started this"); }
  { // points off turnovers: Suns at Mavericks, Dec 26 2026, said 28 under the headline and 26 in the table
    const x = copy(saved), row = (h: number, a: number) => ({ side: "home" as const, tag: "Turnovers", key: "to", f: "to" as const, pts: 3, fact: "", sub: `Points off turnovers: ${x.home.abbr} ${h}, ${x.away.abbr} ${a}.` }), t = x.teams!;
    x.why!.rows = [row(t.home.offTo, t.away.offTo)]; const same = reportProblems(x); x.why!.rows = [row(t.home.offTo + 2, t.away.offTo)];
    ok(!same.length && /points off turnovers are/.test(reportProblems(x).join()), "the nightly check catches points off turnovers that disagree");
    const j = copy(inputs); for (const tm of j.espn.boxscore.teams) for (const st of tm.statistics) if (st.name === "turnoverPoints") st.displayValue = "71";
    for (const p of j.espn.plays.filter((p: any) => /Bad Pass|Lost Ball|Turnover/i.test(p.type?.text ?? "") && String(p.team?.id) === r.away.id)) p.team.id = r.home.id; // one side gets every turnover, so there is a turnover reason to read
    const to = buildReport(j, 0).why!.rows.find((q) => q.key === "to"); ok(to && /71/.test(to.sub), `the reasons use the box score's points off turnovers (${to?.sub})`);
    const live = copy(j.espn), st = live.header.competitions[0].status; st.type.state = "in"; st.type.name = "STATUS_IN_PROGRESS"; st.period = 4; st.displayClock = "0:30"; // the same game with 30 seconds left
    const on = parseSummary(live, new Map()), said = on.why!.rows.find((q) => q.key === "to"); ok(on.state === "in" && on.teams!.home.offTo === 71 && said && /71/.test(said.sub), `during a game too: the reasons and the table give one number (${said?.sub})`);
  }
  { // against the stats database's own copy of the box score
    const c = world(390); await reportTick(c.env, night, fetcher); const add = (pts: number) => { c.stats.exec("DELETE FROM snapshots WHERE split = '" + ID + "'; DELETE FROM stat_rows"); c.stats.exec(`INSERT INTO snapshots(snapshot_id,source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES (9001,'espn','boxscore','2026-27','regular-season','${ID}','2026-12-24','2026-12-24T05:00:00Z','u',1,'ok')`);
      c.stats.prepare("INSERT INTO stat_rows(snapshot_id,entity_kind,entity_id,sample,vals,row_hash) VALUES (9001,'player',1,30,?,'h')").run(JSON.stringify({ PTS: pts, "3PTM": three.home.tpm + three.away.tpm, FTM: three.home.ftm + three.away.ftm })); };
    c.stats.exec("INSERT INTO stat_latest(source,dataset,season,phase,split,entity_kind,entity_id,vals,row_hash,snapshot_id) SELECT source,dataset,season,phase,'opponent',entity_kind,entity_id,vals,row_hash,snapshot_id FROM stat_latest WHERE entity_kind = 'team'; UPDATE stat_latest SET vals = json_set(vals, '$.OffPoss', 2600, '$.DefPoss', 2600, '$.Points', 2900, '$.OpponentPoints', 2900, '$.FG2M', 600, '$.FG2A', 1200, '$.OffRebounds', 300, '$.DefRebounds', 900) WHERE entity_kind = 'team'");
    c.stats.exec("INSERT INTO snapshots(source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES ('pbpstats','team_totals','2026-27','regular','team','2026-12-24','x','u',30,'ok')");
    const read = (at: string) => c.stats.exec(`DELETE FROM snapshots WHERE dataset='rosters'; INSERT INTO snapshots(source,dataset,source_as_of,fetched_at,url,row_count,status) VALUES ('espn','rosters','x','${at}','u',530,'ok')`);
    const noon = new Date("2026-12-24T17:00:00Z"); add(241); read("2026-12-24T01:00:00Z"); ok((await syncCheck(c.env, noon)).problems.some((p) => /rosters were last read/.test(p)), "rosters nobody has read for 14 hours are a problem"); read("2026-12-24T16:00:00Z"); const good = await syncCheck(c.env, noon); ok(good.games === 1 && good.teams.length === 3 && !good.problems.length, `a clean day is clean (${JSON.stringify(good)})`);
    add(239); ok(/points are 241 in the report and 239 in the stats database/.test((await syncCheck(c.env, noon)).problems.join()), "a box score that disagrees is reported");
    add(241); c.kb.exec(`DELETE FROM game_reports WHERE event_id = '${ID}'`); ok(/no saved report/.test((await syncCheck(c.env, noon)).problems.join()), "a finished game nobody saved is reported");
  }
  { // a roster that is wrong: he has played for another team since his line here last changed
    const g = (night: string, side: "home" | "away") => ({ night, home: { abbr: "NO" }, away: { abbr: "BKN" }, players: [{ id: "1", side, min: 30 }, { id: "2", side: "home", min: 0 }] }) as any, man = (espn: string, abbr: string | null, changed: string) => [{ espn, name: "Trey Murphy", abbr, changed }];
    const L = [g("2026-12-12", "away"), g("2026-12-08", "home")];
    ok(rosterProblems(L, man("1", "NO", "2026-12-09T15:00:00Z")).join() === "Trey Murphy played for BKN on 2026-12-12, but our roster has him on NO" && rosterProblems(L, man("1", null, "2026-12-09T15:00:00Z")).length === 1, "a man who played for his new team and still stands on the old one is a problem");
    ok(!rosterProblems(L, man("1", "BKN", "2026-12-11T10:30:00Z")).length && !rosterProblems(L, man("1", "OKC", "2026-12-13T10:30:00Z")).length && !rosterProblems(L, man("2", "OKC", "2026-12-01T00:00:00Z")).length, "his latest game counts, a later trade is fine, and a man who didn't play says nothing");
  }
  { // ESPN's list of games is a few minutes ahead of the game's own data: asked again at once, never half an hour later. Last, because its clock is the furthest ahead and answers are kept by time
    const c = world(390), then = night.getTime() + 60 * 86400_000, early = copy(espn); early.header.competitions[0].status.type = { state: "in", completed: false }; let done = false;
    const ahead = (async (u: string) => new Response(JSON.stringify(/scoreboard/.test(String(u)) ? board() : done ? espn : early))) as unknown as typeof fetch;
    const w1 = await reportTick(c.env, new Date(then), ahead); done = true; const w2 = await reportTick(c.env, new Date(then + 300_000), ahead);
    ok(w1 && !w1.saved.length && !w1.failed.length && w2?.saved.join() === ID, `a final ESPN isn't done with is saved 5 minutes later (${JSON.stringify([w1, w2])})`);
  }
  console.log(`${n - fails}/${n} passed`); if (fails) process.exit(1);
})();
