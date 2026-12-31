/** All-NBA and All-Star chances (src/awardteams.ts): the site's math says what the tested scripts said, chances add up, 65 games, return dates, and what the pages say. Run: npm run test:awardteams. */
import { DatabaseSync } from "node:sqlite";
import { allNbaHtml, allStarsHtml, buildTeams, chancesOf, phi, reach, readTeams, sayStars, sayTeams, shares, starsOpen, teamPosters, teamsTick, three, waitOf } from "../src/awardteams";
import { awardPage } from "../src/awards";
import { awardsHtml } from "../src/statspage";
import { shortNames } from "../src/shortnames";
import { awardsNow } from "./award-world";
import fixture from "./fixtures/awardteams.json";
import { FANS, teamsNow } from "./awardteams-world";
let fails = 0, n = 0; const ok = (c: unknown, msg: string, more?: unknown) => { n++; if (!c) { fails++; console.log("FAIL", msg, more === undefined ? "" : JSON.stringify(more)); } };
const near = (a: number, b: number, d: number) => Math.abs(a - b) <= d, said = fixture.said as Record<string, number[]>, now = new Date("2026-12-30T23:00:00Z");
(async () => {
  ok(near(phi(0), 0.5, 1e-6) && near(phi(1.96), 0.975, 1e-4) && near(phi(-1), 0.158655, 1e-5), "the normal curve");
  { const s = shares([3, 2, 1, 0], [1, 0.5, 1, 1], 2); ok(near(s.reduce((a, b) => a + b, 0), 2, 1e-6) && s[1] <= 0.5 && s[0] > s[2] && s[2] > s[3], "chances add up to the places, and never pass the chance to be eligible", s); }
  const d = teamsNow(), M = d.men, by = new Map(M.map((m) => [m.id, m])), full = chancesOf(fixture.lines, fixture.ts, FANS);
  { const worst = full.map((m) => ({ n: m.name, d: Math.max(...[m.elig, ...m.p, m.star].map((v, i) => Math.abs(v - said[m.id][i]))) })).sort((a, b) => b.d - a.d); ok(worst[0].d <= 0.03, "the same chances as the scripts that were tested", worst.slice(0, 4)); }
  ok([0, 1, 2].every((k) => near(full.reduce((s, m) => s + m.p[k], 0), [5, 10, 15][k], 1e-3)), "5, 10 and 15 places");
  ok(full.every((m) => m.p[0] <= m.p[1] + 1e-9 && m.p[1] <= m.p[2] + 1e-9 && m.p[2] <= m.elig + 1e-9), "a running total: never smaller than the one before, never above the chance of 65 games");
  const he = (x: string) => full.find((m) => m.name === x)!; ok(he("Cade Cunningham").elig === 0 && he("Anthony Edwards").elig === 0 && he("Anthony Edwards").star === 0 && he("Anthony Edwards").few && !he("Chet Holmgren").few, "too many games missed", [he("Cade Cunningham").elig, he("Anthony Edwards")]);
  // 65 games
  const man = { q: 30, near: 0, tg: 32, out: 0, wait: 0 as number | null, min: 34, last: 0.85 };
  ok(reach({ ...man, q: 63, near: 5, tg: 70 }) === 1 && reach({ ...man, q: 62, near: 5, tg: 82 }) === 0, "two games of 15 to 20 minutes count, not five");
  ok(reach({ ...man, wait: null }) === 0 && reach({ ...man, q: 47, tg: 64, wait: 1 }) === 0 && reach(man) > 0.7 && reach({ ...man, wait: 12 }) < reach(man) && reach({ ...man, q: 20 }) < 0.35, "out for the season, not enough games left, and a healthy man", [reach(man), reach({ ...man, wait: 12 }), reach({ ...man, q: 20 })]);
  // return dates, from ESPN's notes of Dec 30
  const w = (c: string, lc = "", status = "Out", ra = "2026-12-30T20:00Z") => waitOf({ status, c, lc, ra }, now);
  ok(waitOf(undefined, now) === 0 && w("Davis (trade pending) will not play in Wednesday's game against the Rockets, Anthony Slater of ESPN.com reports.") === 0, "nobody hurt, and a man who only waits for a trade");
  ok(w("Edwards (knee) is aiming for a mid-to-late January return, Shams Charania of ESPN reports.")! >= 8 && w("Banchero (ankle) has been ruled out for the rest of the season.") === null && w("Williams (ankle) has been ruled out for Monday's game against the Pacers.", "He remains sidelined with no confirmed return date.", "Out", "2026-11-23T18:43Z") === 0, "a date, the season, and no date");
  // a month that is over is no date: in January "late December" was read as next December, about 160 games away, and his chance went to 0
  { const jan = new Date("2027-01-04T17:00:00Z"), got = waitOf({ status: "Out", c: "Smith (knee) is targeting a late December return.", lc: "", ra: "2026-12-05T12:00Z" }, jan); ok(got === 0, "a return month that has passed is no date, not next December", got); }
  // what they say
  const short = shortNames(M.map((m) => m.name)), S = (m: any) => short.get(m.name) ?? m.name; ok(sayTeams(M, S) === "Wemby, Flagg and Luka look safe for First Team if they play 65 games" || /look safe for First Team if they play 65 games$/.test(sayTeams(M, S)), "First Team", sayTeams(M, S));
  ok(sayTeams(M.map((m) => ({ ...m, p: [m.p[0] * 0.6, m.p[1], m.p[2]] as any })), S).startsWith("First Team is open, and ") && sayTeams([{ ...M[0], got: true, elig: 1, p: [0.97, 1, 1] }], S).endsWith(" looks safe for First Team"), "an open race, and a man who has his games");
  ok(/^(\w+ players look certain\. )?\w+ are fighting for the last \w+ spots in the (East|West)$/.test(sayStars(M)), "All-Stars", sayStars(M)); console.log("  ", sayTeams(M, S), "|", sayStars(M));
  const T = three(M); ok(T.every((t) => t.length === 5) && new Set(T.flat().map((m) => m.id)).size === 15, "fifteen men, each once");
  const text = (h: string) => h.replace(/<(script|style)[\s\S]*?<\/\1>/g, ""), a = text(await allNbaHtml(d).text()), s = text(await allStarsHtml(d).text());
  for (const [h, k] of [[a, "All-NBA"], [s, "All-Stars"]] as const) ok(!/undefined|NaN|null|Infinity/.test(h) && h.includes(`<h1>${k}</h1>`) && h.includes("Our estimate through Dec 29, not betting odds.") && h.includes('href="/stats/awards"'), `${k} draws and says whose numbers they are`);
  ok(a.includes("Third Team") && a.includes("Can miss 16 games") && s.includes("Ant has played too few games.") && s.match(/class="t12"/g)!.length === 2, "teams, games to spare, both conferences");
  ok(starsOpen(d, now) && !starsOpen(d, new Date("2027-01-25T12:00Z")) && !teamPosters(d, new Date("2027-02-20T12:00Z")).includes("/award/stars") && teamPosters(null, now) === "", "the All-Stars leave when they are named");
  { const h = await awardsHtml(await awardsNow(), teamPosters(d, now)).text(); ok(h.match(/<a class="pc/g)!.length === 9 && h.indexOf("/award/nba") > h.indexOf("/award/clutch"), "two more posters after the seven"); }
  // the whole way: 30 teams, 20 games each, in a real database
  const kb = new DatabaseSync(":memory:"), st = new DatabaseSync(":memory:"), wrap = (db: DatabaseSync): any => ({ prepare: (sql: string) => { const f = (b: any[]): any => ({ bind: (...x: any[]) => f(x), all: async () => ({ results: db.prepare(sql).all(...b) }), first: async () => db.prepare(sql).get(...b) ?? null, run: async () => db.prepare(sql).run(...b) }); return f([]); } });
  kb.exec("CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE game_reports (event_id TEXT, status TEXT, phase TEXT, season TEXT, night TEXT, home TEXT, away TEXT, home_score INT, away_score INT, facts TEXT)");
  st.exec("CREATE TABLE players (player_id INT, espn_id TEXT, name TEXT, team_espn_id TEXT); CREATE TABLE teams (espn_id TEXT, abbr TEXT); CREATE TABLE season_marks (season TEXT, player_id INT, data TEXT); CREATE TABLE injury_latest (player_id INT, status TEXT, short_comment TEXT, long_comment TEXT, reported_at TEXT)");
  const AB = "ATL BOS BKN CHA CHI CLE DET IND MIA MIL NY ORL PHI TOR WSH DAL DEN GS HOU LAC LAL MEM MIN NO OKC PHX POR SAC SA UTAH".split(" "), roster = (t: number) => [0, 1].map((k) => ({ id: String(100 + t * 2 + k), min: k && t === 3 ? 17 : 34, pts: 30 - t * 0.5 - k * 8, reb: 6, ast: 5, stl: 1, blk: 1, fga: 18, fta: 5 }));
  AB.forEach((ab, t) => { st.prepare("INSERT INTO teams VALUES (?,?)").run(String(t + 1), ab); for (const p of roster(t)) st.prepare("INSERT INTO players VALUES (?,?,?,?)").run(+p.id, p.id, `Man ${p.id}`, String(t + 1)); });
  for (let g = 0; g < 20; g++) for (let i = 0; i < 15; i++) { const h = i, v = 15 + ((i + g) % 15), night = `2026-11-${String(g + 1).padStart(2, "0")}`; kb.prepare("INSERT INTO game_reports VALUES (?,?,?,?,?,?,?,?,?,?)").run(`${g}-${i}`, "ok", "regular", "2026-27", night, AB[h], AB[v], 110, 100, JSON.stringify({ home: { record: "1-0" }, players: [...roster(h).filter((p) => !(p.id === "100" && g >= 14)), ...roster(v)] })); }
  kb.prepare("INSERT INTO game_reports VALUES (?,?,?,?,?,?,?,?,?,?)").run("cup", "ok", "regular", "2026-27", "2026-11-20", AB[4], AB[5], 90, 99, JSON.stringify({ home: { record: "" }, players: [...roster(4), ...roster(5)] })); // the Cup final
  const env = { DB: wrap(kb), STATS_DB: wrap(st) } as any, at = new Date("2026-11-21T12:04:00Z"), b = (await buildTeams(env, at))!;
  ok(b?.through === "2026-11-20" && b.men.every((m) => /^Man/.test(m.name)) && near(b.men.reduce((x, m) => x + m.p[0], 0), 5, 0.05), "worked out from saved games", b?.men.slice(0, 2));
  { const f = b.men.find((m) => m.id === "110")!, o = b.men.find((m) => m.id === "112")!; ok(f.gp === 21 && f.spare === o.spare + 1, "the Cup final counts toward his 65 games and is not one of the 82", [f, o]); }
  { const x = b.men.find((m) => m.id === "100")!, y = b.men.find((m) => m.id === "102")!; ok(x.gp === 14 && x.spare === 82 - 20 + 14 - 65 && x.elig < y.elig, "six games missed in a row count against him", [x, y]); }
  ok((await readTeams(env, at)) === null && (await teamsTick(env, new Date("2026-11-21T12:05:00Z"))) === false && (await teamsTick(env, at)) === true && (await teamsTick(env, new Date("2026-11-21T12:14:00Z"))) === false && (await teamsTick(env, new Date("2026-11-21T13:04:00Z"))) === true && !!(await readTeams(env, at)), "saved once an hour");
  ok((await awardPage(env, "nba", at)).status === 200 && (await awardPage(env, "stars", at)).status === 200 && (await readTeams(env, new Date("2027-11-21T12:00Z"))) === null, "their own addresses, and a new season starts empty");
  kb.exec("DELETE FROM game_reports WHERE night > '2026-11-10'"); ok((await buildTeams(env, at)) === null, "silent early in the season");
  void by; console.log(fails ? `${fails} of ${n} failed` : `awardteams: ${n} checks passed`); process.exit(fails ? 1 : 0);
})();
