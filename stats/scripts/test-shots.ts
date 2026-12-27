import { readFileSync } from "node:fs";
import { makeDb } from "./d1shim";
import { savePlays, type Play } from "../src/plays";
import { judge, readShots, value, type State } from "../src/shotmodel";
import { WEIGHTS } from "../src/shotweights";
import { runShots } from "../src/shotrun";
let fails = 0; const ok = (c: any, m: string) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const mig = (n: string) => readFileSync("migrations/" + n, "utf8");
const shot = (o: Partial<Play>): Play => ({ id: "x", type: "Jump Shot", team: "1", period: 1, clock: "8:00", home: 0, away: 0, scoring: false, pts: 0, shot: true, att: 3, who: ["10"], x: 25, y: 25, text: "", wp: null, ...o });
const teams = [{ id: "1", abbr: "A", home: true, score: 0, line: [] }, { id: "2", abbr: "B", home: false, score: 0, line: [] }];
const g = { home: "1", away: "2", season: "2026-27", day: 20800 }, none: State = new Map();

const s = readShots({ teams, plays: [
  shot({ type: "Defensive Rebound", shot: false, clock: "8:10" }), shot({}),
  shot({ att: 2, x: 25, y: 1, type: "Driving Layup Shot", text: "Big Man blocks Guard 's layup", clock: "7:40" }),
  shot({ att: 2, x: 25, y: 1, type: "Dunk Shot", scoring: true, pts: 2, clock: "7:20" }), shot({ type: "Free Throw - 1 of 1", att: 1, x: null, y: null, scoring: true, pts: 1, clock: "7:20" }),
  shot({ y: 60, clock: "0:01" }), shot({ type: "Jump Shot Bank", att: 2, x: 25, y: 16, team: "2", who: ["20"], clock: "0:01" })] });
ok(s.length === 6 && s.map((x) => x.kind).join() === "3,0,0,4,3,2", "each try gets its kind by spot, not by its label");
ok(s.map((x) => +x.fair).join() === "1,0,0,1,0,1", "a blocked shot, a make with a foul and a heave are not judged for luck");
ok(s[0].start === 1 && s[0].since === 10, "a shot knows how the play began and how long ago");
ok(s[5].type === 13, "a bank shot counts as the plain shot: the label is written after it goes in");

const p = (o: Partial<Play>, st = none) => value(st, WEIGHTS, readShots({ teams, plays: [shot(o)] })[0], g).p;
ok(p({}) > 0.27 && p({}) < 0.37 && Math.abs(p({ type: "Free Throw - 2 of 2", x: null, y: null }) - 0.78) < 0.06 && p({ att: 2, y: 1, type: "Dunk Shot" }) > 0.85, "an unknown shooter gets about the league's rates");
const good: State = new Map([["3:10", { r: 40, w: 200, d: 20790 }]]);
ok(p({}, good) > p({}) + 0.02, "a shooter with a good record is expected to make more");

const threes = (made: number, n: number, team = "1") => Array.from({ length: n }, (_, i) => shot({ team, who: [team + i % 5], scoring: i < made, pts: i < made ? 3 : 0 }));
const j = (plays: Play[]) => judge(none, WEIGHTS, readShots({ teams, plays }), g, { home: 100, away: 100 });
const hot = j([...threes(20, 30), ...threes(10, 30, "2")]);
ok(hot.home < 77 && hot.home > 68 && Math.abs(hot.away - 100) < 4, "20 of 30 threes loses most of the extra points; 10 of 30 hardly moves");
ok(hot.sd > 1 && hot.sd < 6, "the range is a few points");

const seed = async (n: number) => { const db = makeDb(["0001_init.sql", "0006_plays.sql", "0010_shot_model.sql"].map(mig).join("\n"));
  for (let i = 0; i < n; i++) await savePlays(db, { v: 1, event_id: "g" + i, tip: `2026-12-${String(10 + i)}T00:00Z`, season: "2026-27", phase: "regular-season", teams: teams.map((t) => ({ ...t, score: 100 })), players: [], plays: [...threes(8 + (i % 7), 30), ...threes(12 - (i % 5), 30, "2")] }, 0, "x");
  return db; };
const all = async (db: any) => JSON.stringify([(await db.prepare("SELECT event_id,away,home,sd,sides FROM shot_games ORDER BY event_id").all()).results, (await db.prepare("SELECT k,r,w,d FROM shot_totals ORDER BY k").all()).results]);
const a = await seed(9), b = await seed(9);
await runShots({ DB: a }); for (let i = 0; i < 5; i++) await runShots({ DB: b }, 2);
const done = await all(a);
ok(done === (await all(b)) && JSON.parse(done)[0].length === 9, "small runs and one big run give the same scores and totals");
ok((await runShots({ DB: a })).games === 0 && done === (await all(a)), "a game is never learned twice");
await a.prepare("UPDATE shot_games SET v=0 WHERE event_id='g3'").run(); await runShots({ DB: a });
ok(done === (await all(a)), "a new version judges every game again from the start");
console.log(fails ? `${fails} FAILED` : "ALL PASS"); process.exit(fails ? 1 : 0);
