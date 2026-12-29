/** Half court, fast breaks and putbacks (src/breaks.ts): made-up plays for each rule, a real game, the season's places and what the pages show. Run: npm run test:breaks. `--html <dir>` writes the pages for scripts/tap-check.mjs and layout-check.mjs. */
import * as fs from "fs";
import { gunzipSync } from "node:zlib";
import { DatabaseSync } from "node:sqlite";
import { BREAKS_CSS, breaksTick, breakRows, chancesOf, HOW_V, howOf, howTitle, matchup, readBreaks, seasonBreaks, type GameHow, type SeasonBreaks } from "../src/breaks";
import { FONT_PATH, fontFile } from "../src/font";
import { gameText } from "../src/gamenotes";
import { buildReport, REPORT_DDL, REPORT_V } from "../src/gamereport";
import { GAME_JS, LIVE_CSS, parseSummary, renderGame } from "../src/live";
import { nav, page } from "../src/ui";
import type { Play } from "../stats/src/plays";

let n = 0, bad = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { bad++; console.log("FAIL", m, typeof x === "string" ? x : JSON.stringify(x)); } };
const SB = JSON.parse(fs.readFileSync("scripts/fixtures/breaks-dec27.json", "utf8")) as SeasonBreaks, inputs = JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/game-401910178.json.gz")).toString()), done = buildReport(inputs, Date.now());
const text = (h: string) => h.replace(/<template>[\s\S]*?<\/template>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

(async () => {
  // a play at so many seconds into the first quarter
  const p = (t: number, team: string, type: string, x: Partial<Play> = {}): Play => ({ id: String(t), type, team, period: 1, clock: `${Math.floor((720 - t) / 60)}:${String((720 - t) % 60).padStart(2, "0")}`, home: 0, away: 0, scoring: false, pts: 0, shot: false, att: 0, who: [], x: null, y: null, text: "", wp: null, ...x });
  const shot = (t: number, team: string, pts = 0) => p(t, team, "Jump Shot", { shot: true, scoring: pts > 0, pts }), reb = (t: number, team: string, off = false, mine = "") => p(t, team, off ? "Offensive Rebound" : "Defensive Rebound", { text: mine || "Someone rebound" }), ft = (t: number, team: string, kind: string, pts = 1) => p(t, team, `Free Throw - ${kind}`, { scoring: pts > 0, pts });
  const foul = (t: number, team: string, type = "Shooting Foul") => p(t, team, type), steal = (t: number, team: string) => p(t, team, "Bad Pass\nTurnover", { text: "A bad pass (B steals)" });
  const LINE = { fgm: 1, fga: 1, tpm: 0, tpa: 0, ftm: 0, fta: 0, oreb: 0, dreb: 0, ast: 0, to: 0, stl: 0, blk: 0, paint: 0, fast: 0, offTo: 0, pf: 0, big: 0 };
  const J = (plays: Play[]) => ({ plays: plays.map((x) => ({ id: x.id, type: { text: x.type }, team: { id: x.team }, period: { number: x.period }, clock: { displayValue: x.clock }, scoringPlay: x.scoring, scoreValue: x.pts, shootingPlay: x.shot, text: x.text })) });
  const split = (plays: Play[], h: number, a: number) => howOf(J(plays), { id: "H", score: h }, { id: "A", score: a }, { home: LINE, away: LINE })!, pts = (g: GameHow, s: "home" | "away") => `${g[s].half.pts}/${g[s].fast.pts}/${g[s].put.pts}/${g[s].tech}`;
  ok(pts(split([shot(20, "A"), reb(22, "H"), shot(30, "H", 2)], 2, 0), "home") === "0/2/0/0", "8 seconds after a rebound is a fast break");
  ok(pts(split([shot(20, "A"), reb(22, "H"), shot(31, "H", 2)], 2, 0), "home") === "2/0/0/0", "9 seconds after isn't");
  ok(pts(split([steal(20, "A"), shot(24, "H", 3)], 3, 0), "home") === "0/3/0/0", "off a steal");
  ok(pts(split([p(20, "A", "Out of Bounds - Lost Ball Turnover"), shot(24, "H", 3)], 3, 0), "home") === "3/0/0/0", "a turnover out of bounds is a dead ball");
  ok(pts(split([shot(20, "A", 2), shot(25, "H", 2)], 2, 2), "home") === "2/0/0/0", "never after a made basket");
  ok(pts(split([shot(20, "A"), reb(22, "H"), p(23, "H", "Full Timeout"), shot(28, "H", 2)], 2, 0), "home") === "2/0/0/0", "a timeout ends the break");
  ok(pts(split([shot(20, "A"), reb(22, "H", false, "Hawks defensive team rebound"), shot(28, "H", 2)], 2, 0), "home") === "2/0/0/0", "a team rebound is a dead ball");
  ok(pts(split([shot(20, "A"), reb(22, "H"), foul(26, "A"), ft(26, "H", "1 of 2"), ft(26, "H", "2 of 2")], 2, 0), "home") === "0/2/0/0", "fouled on the break: the free throws are the break's");
  ok(pts(split([steal(20, "A"), shot(24, "H", 2), foul(24, "A"), ft(24, "H", "1 of 1")], 3, 0), "home") === "0/3/0/0", "an and-one stays with its shot");
  ok(pts(split([shot(20, "H"), reb(21, "H", true), shot(23, "H", 2)], 2, 0), "home") === "0/0/2/0" && pts(split([shot(20, "H"), reb(21, "H", true), shot(29, "H", 2)], 2, 0), "home") === "2/0/0/0", "a putback is quick, a reset is half court");
  ok(pts(split([steal(20, "A"), foul(22, "A", "Technical Foul"), ft(22, "H", "Technical")], 1, 0), "home") === "0/0/0/1", "a technical belongs to none");
  ok(howOf(J([shot(20, "A", 2)]), { id: "H", score: 30 }, { id: "A", score: 2 }, { home: LINE, away: LINE }) === null && howOf({}, { id: "H", score: 0 }, { id: "A", score: 0 }, null) === null, "plays far from the score give no split");

  // Utah at New York, Dec 23 2026: ESPN's play list is 4 points short of the final score
  const h = done.how!, all = (s: "home" | "away") => h[s].half.pts + h[s].fast.pts + h[s].put.pts + h[s].tech;
  ok(all("home") === done.home.score && Math.abs(all("away") - done.away.score) <= 4, "a real game adds up", [all("home"), done.home.score, all("away"), done.away.score]);
  ok(h.poss > 90 && h.poss < 115 && done.v === REPORT_V && HOW_V <= REPORT_V, "saved with the report");
  ok(chancesOf([], "H", "A").length === 0, "no plays, no chances");
  const words = gameText(done); ok(words.includes(`fast breaks, meaning within eight seconds of a steal or a defensive rebound, ${done.away.abbr} ${h.away.fast.pts}`) || words.includes(`${done.home.abbr} ${h.home.fast.pts}`), "a writer's notes carry the same count"); ok(!/fast-break points/i.test(words), "and never ESPN's beside it");

  // a live game cut off in the fourth: San Antonio at New York, Dec 25 2026
  const live = parseSummary(JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/live-401909097.json.gz")).toString()).g, new Map()), L = live.how!, sum = (s: "home" | "away") => L[s].half.pts + L[s].fast.pts + L[s].put.pts + L[s].tech;
  ok(live.state === "in" && Math.abs(sum("home") - live.home.score) <= 4 && Math.abs(sum("away") - live.away.score) <= 4 && renderGame(live).includes("Putbacks"), "a live game is counted as it goes", [sum("home"), live.home.score, sum("away"), live.away.score]);

  // the page
  const NORMS = JSON.parse(fs.readFileSync("scripts/fixtures/norms-dec28.json", "utf8")), html = renderGame(done, "", null, "", SB, "", NORMS), seen = text(html);
  for (const [k, w] of [["half", "Half court"], ["fast", "Fast breaks"], ["put", "Putbacks"]] as const) ok(seen.includes(`${w} ${h.away[k].pts} usually ${Math.round(SB.teams[done.away.abbr].usual[k])} ${h.home[k].pts} usually ${Math.round(SB.teams[done.home.abbr].usual[k])}`), `${w}: both teams, and what they usually score`, seen.slice(seen.indexOf("Half court"), seen.indexOf("Half court") + 200));
  ok(!/Fast-break points/.test(html), "ESPN's own fast-break row is gone"); ok(html.indexOf(">Putbacks<") > html.indexOf("Team comparison") && html.indexOf(">Putbacks<") < html.indexOf('data-p="players"'), "on the Teams tab, under the comparison");
  ok(!renderGame({ ...done, state: "in", period: 3, clock: "6:00" } as typeof done, "", null, "", SB).includes("usually"), "no season average beside half a game"); ok(!renderGame({ ...done, how: null }).includes("Putbacks") && !renderGame({ ...done, how: undefined } as any).includes("Putbacks"), "a game saved before the split still has a page");
  const mk = (a: number, b: number, H: number, A: number): any => ({ ...done, home: { ...done.home, score: H }, away: { ...done.away, score: A }, how: { ...h, home: { ...h.home, half: { pts: a, n: 1 }, fast: { pts: 10, n: 1 }, put: { pts: 4, n: 1 } }, away: { ...h.away, half: { pts: a, n: 1 }, fast: { pts: b, n: 1 }, put: { pts: 4, n: 1 } } } });
  ok(howTitle(mk(80, 30, 94, 114)) === "Jazz won fast breaks, 30 to 10" && howTitle(mk(80, 14, 94, 98)) === "How they scored" && howTitle(mk(80, 30, 100, 100)) === "How they scored", "the title is a fact, and only a clear one", howTitle(mk(80, 30, 94, 114)));

  // the season, from the reports
  const abbrs = Object.keys(SB.teams), fake = (i: number, k: number): GameHow["home"] => ({ half: { pts: 90 + i, n: 90 }, fast: { pts: 30 - i + k * 0, n: 14 }, put: { pts: 5, n: 4 }, tech: 0 });
  const rows = abbrs.flatMap((home, i) => Array.from({ length: 5 }, (_, d) => { const j = (i + d + 1) % 30; return { home, away: abbrs[j], how: { home: fake(i, 0), away: fake(j, 0), poss: 100 } }; })), T = seasonBreaks(rows);
  ok(T[abbrs[29]].half.off === 1 && T[abbrs[0]].half.off === 30 && T[abbrs[0]].fast.off === 1 && T[abbrs[0]].usual.half === 90, "places: most points a chance in the half court, most fast-break points a possession", T[abbrs[29]]);
  ok(Object.keys(seasonBreaks(rows.slice(0, 40))).length === 0, "no places until all thirty have played enough");
  const db = new DatabaseSync(":memory:"); for (const q of REPORT_DDL) db.exec(q); db.exec("CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT)");
  const stmt = (sql: string, a: any[] = []): any => ({ bind: (...b: any[]) => stmt(sql, b), first: async () => { const m = nums(sql, a); return db.prepare(m.sql).get(...m.a) ?? null; }, all: async () => ({ results: db.prepare(sql).all(...a) }), run: async () => db.prepare(sql).run(...a) }), nums = (sql: string, a: any[]) => ({ sql, a }), env = { DB: { prepare: (q: string) => stmt(q) } } as any;
  const put = db.prepare("INSERT INTO game_reports (event_id,status,v,night,season,phase,home,away,facts,saved_at) VALUES (?,'ok',?,?,'2026-27','regular',?,?,?,1)"); rows.forEach((r, i) => put.run(String(i), i < 20 ? HOW_V - 1 : HOW_V, "2026-12-27", r.home, r.away, JSON.stringify({ how: r.how })));
  const at = new Date("2026-12-28T10:08:00Z"); ok(!(await breaksTick(env, "2026-27", at)), "waits while games are still being counted again"); db.exec(`UPDATE game_reports SET v=${HOW_V}`);
  ok((await breaksTick(env, "2026-27", at)) && !(await breaksTick(env, "2026-27", at)) && !(await breaksTick(env, "2026-27", new Date("2026-12-28T10:09:00Z"))), "added up once, and not again until something changes");
  const got = await readBreaks(env, "2026-27"); ok(got?.through === "2026-12-27" && JSON.stringify(got.teams) === JSON.stringify(T) && (await readBreaks(env, "2027-28")) === null, "read back for its own season only");

  // before tip, and a team's page
  const pre = { ...done, state: "pre", start: "2026-12-29T03:30:00Z", tv: [], luck: null, why: null, wp: [], baseAsOf: null, home: { ...done.home, record: "", abbr: "DEN", short: "Nuggets", id: "7", color: "#0e2240" }, away: { ...done.away, record: "", abbr: "MIN", short: "Timberwolves", id: "16", color: "#266092" }, how: null } as typeof done, m = matchup(pre, SB), said = text(m);
  ok(said.includes("When the Wolves have the ball Wolves scoring Nuggets stopping it Half court #19 #12 Fast breaks #4 #21") && said.includes("When the Nuggets have the ball Nuggets scoring Wolves stopping it Half court #1 #3 Fast breaks #13 #18"), "each offense against the other defense", said);
  ok(matchup(pre, null) === "" && matchup({ ...pre, home: { ...pre.home, abbr: "XXX" } }, SB) === "", "no places, no table"); ok(text(breakRows(SB, "DET")).trim() === "Half court #14 #4 Fast breaks #5 #13" && breakRows(null, "DET") === "", "a team's two rows", text(breakRows(SB, "DET")));
  ok(BREAKS_CSS.includes(".mu .pl"), "the mark keeps its look beside player rows");

  const at2 = process.argv.indexOf("--html"); if (at2 > 0) { const dir = process.argv[at2 + 1]; fs.mkdirSync(dir, { recursive: true }); const font = `data:font/woff2;base64,${Buffer.from(await fontFile().arrayBuffer()).toString("base64")}`, wrap = (b: string) => page("Game", `${nav("games")}<div id="live" data-src="x">${b}</div>`, { css: LIVE_CSS, script: GAME_JS });
    for (const [f, b] of [["breaks-after", html], ["breaks-before", renderGame(pre, m)], ["breaks-live", renderGame(live, "", null, "", SB, "", NORMS)]]) fs.writeFileSync(`${dir}/${f}.html`, (await wrap(b).text()).replaceAll(FONT_PATH, font)); }
  console.log(`breaks: ${n - bad} of ${n} passed`); process.exit(bad ? 1 : 0);
})();
