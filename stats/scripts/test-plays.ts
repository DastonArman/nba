import { readFileSync } from "node:fs";
import { makeDb } from "./d1shim";
import { parsePlays, fillPlays, readPlays, playsStatus, MAX_TRIES } from "../src/plays";
let fails = 0; const ok = (c: any, m: string) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const mig = (n: string) => readFileSync("migrations/" + n, "utf8");
const db = makeDb(["0001_init.sql", "0006_plays.sql"].map(mig).join("\n"));

/** A made-up final: 2-point makes for the home side, then filler, ending 40-0. `drop` leaves that many makes out of the list, as ESPN sometimes does. */
function game(drop = 0, over: any = {}) {
  const plays: any[] = [{ id: "1", type: { text: "Jumpball" }, text: "tip", homeScore: 0, awayScore: 0, period: { number: 1 }, clock: { displayValue: "12:00" }, scoringPlay: false, scoreValue: 0, coordinate: { x: -214748340, y: -214748365 } },
    { id: "2", type: { text: "Substitution" }, text: "B enters the game for A", homeScore: 0, awayScore: 0, team: { id: "1" }, participants: [{ athlete: { id: "11" } }, { athlete: { id: "10" } }], period: { number: 1 }, clock: { displayValue: "11:00" } }];
  for (let i = 1; i <= 20; i++) if (i > drop) plays.push({ id: "m" + i, type: { text: "Layup" }, text: "Dončić makes layup", homeScore: i * 2, awayScore: 0, team: { id: "1" }, participants: [{ athlete: { id: "10" } }], period: { number: 2 }, clock: { displayValue: "5:00" }, scoringPlay: true, scoreValue: 2, shootingPlay: true, pointsAttempted: 2, coordinate: { x: 25, y: 1 } });
  while (plays.length < 220) plays.push({ id: "f" + plays.length, type: { text: "Rebound" }, text: "rebound", homeScore: 40, awayScore: 0, period: { number: 4 }, clock: { displayValue: "0.0" } });
  return { header: { season: { type: 2 }, competitions: [{ date: "2026-12-24T00:30Z", status: { type: { completed: true } }, competitors: [
      { id: "1", homeAway: "home", score: "40", team: { abbreviation: "HOM" }, linescores: [{ displayValue: "40" }] }, { id: "2", homeAway: "away", score: "0", team: { abbreviation: "AWY" }, linescores: [{ displayValue: "0" }] }] }] },
    plays, winprobability: [{ playId: "m20", homeWinPercentage: 0.9994 }],
    boxscore: { players: [{ team: { id: "1" }, statistics: [{ athletes: [{ athlete: { id: "10", displayName: "Luka Dončić" }, starter: true }, { athlete: { id: "11", displayName: "B" } }, { athlete: { id: "12", displayName: "C" }, didNotPlay: true }] }] }] }, ...over };
}
const throws = (f: () => unknown, re: RegExp) => { try { f(); return false; } catch (e: any) { return re.test(e.message); } };
ok(throws(() => parsePlays({ ...game(), plays: game().plays.slice(0, 50) }, "x"), /only 50 plays/), "a cut-off play list is refused");
ok(throws(() => { const g = game(); g.plays[g.plays.length - 1].homeScore = 38; parsePlays(g, "x"); }, /plays end 0-38, final 0-40/), "plays that stop short of the final score are refused");
ok(throws(() => { const g = game(); g.header.competitions[0].status.type.completed = false; parsePlays(g, "x"); }, /not final/), "a live game is refused");

const box = (id: string, day: string) => db.prepare("INSERT INTO snapshots(source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES('espn','boxscore','2026-27','regular-season',?,?,?,'u',20,'ok')").bind(id, day, day).run();
await box("100", "2026-12-20"); await box("101", "2026-12-24"); await box("102", "2026-12-23");
let asked: string[] = []; let feed: Record<string, () => any> = { "100": () => game(), "101": () => game(2), "102": () => { throw new Error("HTTP 502"); } };
const getJson = async (u: string) => { const id = u.split("=")[1]; asked.push(id); return feed[id](); };
const run = async (at: string, max = 15) => { asked = []; return fillPlays({ DB: db }, getJson, max, at); };

let r = await run("2026-12-25T03:00:00.000Z", 2);
ok(asked.join() === "101,102" && r.saved === 1 && r.failed.length === 1 && r.waiting === 1, "newest games first, the limit holds, one bad game does not stop the rest");
r = await run("2026-12-25T04:00:00.000Z");
ok(asked.join() === "100,102" && r.with_plays === 2 && r.with_missing_points === 1, "next run: new games before retries, saved games are left alone");
const g = (await readPlays(db, "100"))!;
ok(g.plays.length === 220 && g.plays[21].text === "Dončić makes layup" && g.plays[21].wp === 999 && g.plays[21].x === 25 && g.plays[0].x === null, "round trip: text, win chance and shot spot survive; 'no spot' is null");
ok(g.plays[1].who.join() === "11,10" && g.players.length === 2 && g.players[0].starter && !g.players[1].starter && g.season === "2026-27", "round trip: subs [in, out], starters, no DNPs");
ok((await db.prepare("SELECT missing_pts m FROM game_plays WHERE event_id='101'").first()).m === 4, "points ESPN left out are counted");
feed["101"] = () => { throw new Error("HTTP 500"); };
await run("2026-12-26T04:00:00.000Z");
ok(asked.includes("101") && (await readPlays(db, "101"))?.plays.length === 220, "a day later a short game is asked once more, and a failed re-ask keeps the saved plays");
await run("2026-12-28T04:00:00.000Z"); ok(!asked.includes("101"), "and not asked a third time");
for (let i = 0; i < 9; i++) await run("2026-12-29T0" + i + ":00:00.000Z");
ok(asked.length === 0 && (await db.prepare("SELECT tries t FROM game_plays WHERE event_id='102'").first()).t === MAX_TRIES && (await playsStatus(db)).rejected === 1, "a dead game stops being asked after " + MAX_TRIES + " tries and still shows as rejected");
console.log(fails ? `${fails} FAILED` : "ALL PASS"); process.exit(fails ? 1 : 0);
