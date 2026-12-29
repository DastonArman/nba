/** Two teammates with and without each other (src/floor.ts, src/pairs.ts, src/pairpage.ts): a real game read into who was on the floor, made-up seasons with a known answer, the job, and the page on real numbers. Run: npm run test:pairs */
import * as fs from "fs";
import { gunzipSync } from "node:zlib";
import { DatabaseSync } from "node:sqlite";
import { DID, floorOf, packFloor, unpackFloor, type Stretch } from "../src/floor";
import { addUp, findPair, mainPair, matesOf, pairOf, pairsTick, readPairs, seasonBefore, starsOf, stay, stepsUp, type Man, type Pairs, type TeamGameRow, type Totals } from "../src/pairs";
import { matesTable, pairPage, pairStrip, renderPair, spanOf, stepLine } from "../src/pairpage";
import { pack, playsOf, type GamePlays } from "../stats/src/plays";

let n = 0, bad = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { bad++; console.log("FAIL", m, typeof x === "string" ? x : JSON.stringify(x)); } };
const J = JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/game-401910178.json.gz")).toString()).espn, comp = J.header.competitions[0];
const game: GamePlays = { v: 1, event_id: "401910178", tip: comp.date, season: "2026-27", phase: "regular-season", plays: playsOf(J), teams: comp.competitors.map((c: any) => ({ id: c.team.id, abbr: c.team.abbreviation, home: c.homeAway === "home", score: +c.score, line: [] })),
  players: J.boxscore.players.flatMap((t: any) => t.statistics[0].athletes.filter((a: any) => !a.didNotPlay).map((a: any) => ({ id: a.athlete.id, name: a.athlete.displayName, team: t.team.id, starter: !!a.starter }))) };
const sum = (r: Stretch[], f: (x: Stretch) => number) => r.reduce((a, x) => a + f(x), 0), text = (h: string) => h.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const d1 = (db: DatabaseSync): any => { const st = (q: string, a: any[] = []): any => ({ bind: (...b: any[]) => st(q, b), first: async () => db.prepare(q).get(...a) ?? null, all: async () => ({ results: db.prepare(q).all(...a) }), run: async () => ({ meta: { changes: Number(db.prepare(q).run(...a).changes) } }) }); return { prepare: (q: string) => st(q), batch: async (l: any[]) => { for (const s of l) await s.run(); } }; };

(async () => {
  // Utah at New York, Dec 23 2026
  const f = floorOf(game), [H, A] = f.teams, box = new Map<string, string[]>(J.boxscore.players.flatMap((t: any) => t.statistics[0].athletes.filter((a: any) => !a.didNotPlay).map((a: any) => [a.athlete.id, a.stats])));
  ok(f.teams.every((t) => sum(t.rows, (r) => r.sec) === 2880 && t.rows.every((r) => new Set(r.five).size === 5)), "48 minutes a side, five men each", f.teams.map((t) => sum(t.rows, (r) => r.sec)));
  ok(f.bad === 0 && sum(H.rows, (r) => r.n) + sum(A.rows, (r) => r.n) === f.all && sum(H.rows, (r) => r.n) === sum(A.rows, (r) => r.dn) && sum(H.rows, (r) => r.pts) === sum(A.rows, (r) => r.dpts), "one team's offense is the other's defense", [f.bad, f.all]);
  const final = (t: string) => game.teams.find((x) => x.id === t)!.score; ok(f.teams.every((t) => Math.abs(sum(t.rows, (r) => r.pts) - final(t.team)) <= 5), "points add up to the score, but for technicals and the 4 points ESPN's plays lack", f.teams.map((t) => [sum(t.rows, (r) => r.pts), final(t.team)]));
  const off: string[] = []; for (const [id, s] of box) { if (!+s[0]) continue; const t = f.teams.find((x) => x.rows.some((r) => r.five.includes(id)))!, sec = sum(t.rows, (r) => (r.five.includes(id) ? r.sec : 0)), did = DID.map((_, k) => sum(t.rows, (r) => { const i = r.five.indexOf(id); return i < 0 ? 0 : r.did[i][k]; }));
    if (Math.abs(sec / 60 - +s[0]) > 1 || Math.abs(3 * did[1] + 2 * (did[3] + did[5]) + did[7] - +s[1]) > 4 || Math.abs(did[10] - +s[6]) > 1) off.push(`${id} ${sec / 60} ${did} box ${s}`); } ok(!off.length, "each man's minutes, points and assists match the box score", off);
  ok(JSON.stringify(unpackFloor(packFloor(H.rows))) === JSON.stringify(H.rows) && packFloor(H.rows).length < 8000, "saved small and read back the same", packFloor(H.rows).length);

  // made-up seasons: A scores 1 a possession with B and 2 without him
  const did = (p: number) => [0, 0, p, p, 0, 0, 0, 0, 0, 0, 0], row = (five: string[], n: number, each: number[], pts: number, dpts: number): Stretch => ({ five, sec: n * 30, n, pts, dn: n, dpts, did: five.map((_, i) => did(each[i] ?? 0)) }), S = ["2026-27", "2025-26"];
  const man = (espn: string, team = "1"): Man => ({ espn, pid: +espn, name: `P ${espn}`, team }), night = (season: string, i: number) => `${season.slice(0, 4)}-11-${String(i + 1).padStart(2, "0")}`;
  const mk = (season: string): TeamGameRow[] => Array.from({ length: 20 }, (_, i) => ({ season, night: night(season, i), rows: [row(["1", "2", "3", "4", "5"], 50, [25, 20], 60, 50), row(["1", "3", "4", "5", "6"], 30, [30], 33, 33), row(["2", "3", "4", "5", "6"], 25, [10], 25, 28), row(["3", "4", "5", "6", "7"], 10, [1], 5, 12)] }));
  const spans = new Map([..."1234567"].flatMap((e) => S.map((s) => [`${s}|${e}`, [{ team: "1", first: `${s.slice(0, 4)}-11-01`, last: `${s.slice(0, 4)}-11-20` }]] as const))) as any, games = [...mk(S[0]), ...mk(S[1])];
  const league: Totals[] = S.flatMap((season) => Array.from({ length: 30 }, (_, i) => ({ team: String(i + 1), season, n: 2300, pts: 2300 * (1 + (i - 15) / 200), dn: 2300, dpts: 2300 })));
  const p = pairOf(man("1"), man("2"), true, games, spans, league, S)!; ok(p.a.on.pts === 75 && p.a.off.pts === 150 && p.a.on.fga === 37.5 && p.a.n === 1200 && p.b.on.pts === 60 && p.b.off.pts === 60 && p.b.n === 1000, "what each does with and without the other", p);
  ok(p.cells.map((c) => c.min).join() === "1000,600,500,200" && p.cells[3].place === null && p.cells[0].place![1] < p.cells[2].place![1] && p.cells.slice(0, 3).every((c) => c.place!.every((x) => x >= 1 && x <= 30)), "minutes of each case, a place only when there are enough", p.cells);
  ok(pairOf(man("1"), man("2"), true, games.slice(0, 12), spans, league, S) === null && pairOf(man("1"), man("2"), true, games, spans, league.filter((t) => t.team !== "9"), S)!.cells[0].place === null, "too few minutes is no pair, and no place among fewer than 30 teams");
  // a trade: only what came after it counts, and only seasons they share
  const moved = new Map(spans) as any; moved.set("2026-27|2", [{ team: "9", first: "2026-10-20", last: "2026-11-09" }, { team: "1", first: "2026-11-11", last: "2026-11-20" }]); moved.set("2025-26|2", [{ team: "9", first: "2025-10-20", last: "2026-04-12" }]);
  ok(stay(moved, "2026-27", "2", "1")!.join() === "2026-11-11,9" && stay(moved, "2025-26", "2", "1") === null && stay(moved, "2026-27", "2", "9")!.join() === ",2026-11-09", "from when to when he was there"); const tr = pairOf(man("1"), man("2"), true, games.flatMap((g) => [g, g]), moved, league, S)!; ok(tr.seasons.join() === S[0] && tr.cells[0].min === 500, "a man traded in counts from his first game", tr);
  ok(starsOf([man("1"), man("2"), man("3"), man("9")], games).map((m) => m.espn).slice(0, 2).join() === "1,2", "the biggest scorers first"); const all = await addUp(S, [man("1"), man("2")], spans, async () => games, league); ok(all.length === 1 && all[0].a.espn === "1", "one pair for two men");
  ok(seasonBefore("2026-27") === "2025-26" && seasonBefore("2000-01") === "1999-00", "the season before");

  // the job, on a copy of both databases
  const s = new DatabaseSync(":memory:"), k = new DatabaseSync(":memory:"); for (const m of fs.readdirSync("stats/migrations").sort()) s.exec(fs.readFileSync("stats/migrations/" + m, "utf8")); k.exec("CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT)");
  const blob = await pack(game); for (let i = 0; i < 45; i++) s.prepare("INSERT INTO game_plays (event_id, season, phase, tip_utc, data, status, fetched_at) VALUES (?,'2026-27','regular-season',?,?,'ok','x')").run(String(1000 + i), new Date(Date.UTC(2026, 10, 1 + i, 0, 30)).toISOString(), blob); s.prepare("UPDATE game_plays SET status='rejected' WHERE event_id='1044'").run();
  for (const [i, m] of game.players.entries()) s.prepare("INSERT INTO players(player_id,name,name_norm,espn_id,team_espn_id,active,updated_at) VALUES (?,?,?,?,?,1,'x')").run(i + 1, m.name, m.name.toLowerCase(), m.id, m.team);
  const env = { DB: d1(k), STATS_DB: d1(s) } as any, at = (m: number) => new Date(Date.UTC(2026, 11, 29, 7, m)); ok((await pairsTick(env, at(5))) === "" && (await readPairs(env, at(5))) === null, "quiet between its minutes");
  ok((await pairsTick(env, at(26))) === "read" && (await pairsTick(env, at(27))) === "built" && (await pairsTick(env, at(28))) === "" && (await pairsTick(env, new Date("2026-12-29T08:26:00Z"))) === "", "reads what waits, builds once, then rests");
  const got = (await readPairs(env, at(30)))!; ok(got.pairs.length > 2 && got.through === "2026-12-13" && got.pairs.every((x) => x.seasons.join() === "2026-27" && x.cells.every((c) => c.place === null)), "real men, no places with two teams saved", [got.pairs.length, got.through]);
  s.prepare("UPDATE players SET team_espn_id='1' WHERE espn_id=?").run(got.pairs[0].a.espn); ok((await pairsTick(env, new Date("2026-12-29T09:26:00Z"))) === "built" && !(await readPairs(env, at(30)))!.pairs.some((x) => x.a.espn === got.pairs[0].a.espn && x.team === got.pairs[0].team), "a trade is seen the same hour");

  // the page, on real numbers through Dec 28 2026
  const D = JSON.parse(fs.readFileSync("scripts/fixtures/pairs-dec28.json", "utf8")) as Pairs, lal = findPair(D, "4066457", "3945274")!, html = renderPair(lal, "Lakers", D.season, D.through), T = text(html); console.log("  Lakers:", T);
  ok(lal === findPair(D, "3945274", "4066457") && lal === mainPair(D, "13") && findPair(D, "1", "2") === null && mainPair(D, "99") === null, "found whichever man comes first");
  ok(T.includes("Luka and Reaves") && T.includes("Last season and this one, through Dec 28.") && /Points 32 36 20 31 Shots 23 24 14 21 FTA 9 11 5 10 Assists 7 9 5 7/.test(T) && /1,530 min #4 #1 #9 1,540 min #14 #9 #20 1,090 min #16 #11 #18 980 min #17 #22 #10/.test(T), "the page says what was saved", T);
  ok((html.match(/class="off"/g) ?? []).length === 6 && html.includes('aria-label="Only Luka"') && html.includes('href="/player/4066457"') && !/→|NaN|undefined|null/.test(html), "a faded face for every man off the floor, no arrows");
  const mia = text(renderPair(findPair(D, "3032977", "4066261")!, "Heat", D.season, D.through)); ok(mia.includes("This season, through Dec 28.") && mia.includes("44 min Too few minutes"), "too few minutes is said, never a place", mia); ok(spanOf(["2025-26"], "2026-27") === "Last season", "men who only shared last season");
  const strip = text(pairStrip(lal, "Lakers")), few = text(pairStrip(findPair(D, "3032977", "4066261"), "Heat"));
  ok(pairStrip(null, "Lakers") === "" && pairStrip(lal, "Lakers").includes('href="/pair/3945274-4066457"') && /#4 Both #14 Only Luka #16 Only Reaves #17 Neither Where the Lakers would rank/.test(strip) && /– Neither Where the Heat would rank. –: too few minutes/.test(few), "the way in on a team's page says the same places as the pair's page", [strip, few]);
  const fox = matesOf(D, "4066259", "24"), fT = text(matesTable(fox)); ok(fox.length === 1 && /Wemby with: 16 without: 24/.test(fT) && matesTable(matesOf(D, "5104157", "24")).split("<a ").length === 4 && !matesOf(D, "4066259", "6").length && matesTable([]) === "", "on a player's page: his own points beside each teammate, whichever of the two he is, and none after a trade", fT);
  const up = (m: [string, boolean][]) => { const x = stepsUp(D, "24", m.map(([name, out]) => ({ name, out }))); return x && `${x.me.name} without ${x.mate.name}`; };
  ok(up([["Victor Wembanyama", false]]) === "De'Aaron Fox without Victor Wembanyama" && up([["Victor Wembanyama", false], ["De'Aaron Fox", true]]) === "Stephon Castle without Victor Wembanyama" && up([["De'Aaron Fox", true]]) === null && up([]) === null && stepsUp(D, "8", [{ name: "Jalen Duren", out: true }]) === null, "on a game's page: the biggest change, never a man who is out himself, and nothing when the change is small", up([["Victor Wembanyama", false]]));
  ok(text(stepLine(stepsUp(D, "24", [{ name: "Victor Wembanyama", out: false }, { name: "De'Aaron Fox", out: true }]))).includes("Castle without Wemby: 24 points 18 with him, per 75 possessions") && stepLine(null) === "", "its words"); ok((await pairPage(env, "1", "2", at(30))).status === 404, "two men with no numbers is said");
  console.log(bad ? `${bad} of ${n} failed` : `pairs: ${n} checks passed`); process.exit(bad ? 1 : 0);
})();
