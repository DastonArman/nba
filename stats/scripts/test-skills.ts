import { readFileSync } from "node:fs";
import { makeDb } from "./d1shim";
import { savePlays, type Play } from "../src/plays";
import { LEAGUE } from "../src/shotleague";
import { cleanType, judge, kept, learn, night, readTries, type Known } from "../src/shotskill";
import { runSkills } from "../src/skillrun";
let fails = 0; const ok = (c: any, m: string) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const near = (a: number, b: number, by: number) => Math.abs(a - b) <= by;
const mig = (n: string) => readFileSync("migrations/" + n, "utf8");
const shot = (o: Partial<Play>): Play => ({ id: "x", type: "Jump Shot", team: "1", period: 1, clock: "8:00", home: 0, away: 0, scoring: false, pts: 0, shot: true, att: 3, who: ["10"], x: 25, y: 25, text: "", wp: null, ...o });
const teams = [{ id: "1", abbr: "A", home: true, score: 0, line: [] }, { id: "2", abbr: "B", home: false, score: 0, line: [] }];
const g = { home: "1", away: "2", season: "2026-27", day: 20800 }, none = (): Known => ({ beliefs: new Map(), ratings: null });
const read = (plays: Play[]) => readTries({ teams, plays }, LEAGUE);

const s = read([shot({}), shot({ att: 2, x: 25, y: 1, type: "Driving Layup Shot", text: "Big Man blocks Guard 's layup", clock: "7:40" }),
  shot({ att: 2, x: 25, y: 1, type: "Dunk Shot", scoring: true, pts: 2, clock: "7:20" }), shot({ type: "Free Throw - 1 of 1", att: 1, x: null, y: null, scoring: true, pts: 1, clock: "7:20" }),
  shot({ y: 60, clock: "0:01" }), shot({ type: "Jump Shot Bank", att: 2, x: 25, y: 16, team: "2", who: ["20"], clock: "0:01" }), shot({ type: "Pullup Jump Shot" }), shot({ type: "Hook Shot", att: 2, y: 8 })]);
ok(s.map((x) => x.fam).join() === "3,0,0,5,3,2,4,1", "each try goes to its family");
ok(s.map((x) => +x.fair).join() === "1,0,0,1,0,1,1,1", "a blocked shot, a make with a foul and a heave are left alone");
ok(cleanType("Jump Shot Bank") === "Jump Shot" && cleanType("Driving Bank Hook Shot") === "Driving Hook Shot", "a bank shot counts as the plain shot: the label is written after it goes in");
ok(s[3].last && !read([shot({ type: "Free Throw - 1 of 2", att: 1 })])[0].last, "the last free throw of a trip is marked");

ok(near(kept({ period: 4, left: 0 }), 0.955, 1e-9) && near(kept({ period: 1, left: 720 }), 1 - 0.045 - 0.0062 * 48, 1e-9), "at the final whistle early luck counts for less than late luck");
ok(kept({ period: 2, left: 300 }, { period: 2, left: 300 }) === 1 && near(kept({ period: 1, left: 720 }, { period: 3, left: 720 }), 1 - 0.0062 * 24, 1e-9), "during a game, only the time already played since a shot counts");
ok(near(kept({ period: 1, left: 720 }, { period: 4, left: 0 }), kept({ period: 1, left: 720 }), 1e-9) && near(kept({ period: 3, left: 100 }, { period: 5, left: 200 }), kept({ period: 3, left: 100 }), 1e-9) && near(kept({ period: 5, left: 60 }, { period: 5, left: 0 }), kept({ period: 5, left: 60 }), 1e-9), "a live score ends exactly on the finished one, overtime too");

const chance = (o: Partial<Play>, K = none()) => judge(K, read([shot(o)]), g, { home: 0, away: 0 }).p[0];
ok(near(chance({}), 0.33, 0.05) && near(chance({ type: "Free Throw - 2 of 2", att: 1, x: null, y: null }), 0.74, 0.06) && chance({ att: 2, y: 1, type: "Dunk Shot" }) > 0.8, "an unknown shooter gets a bit under the league's rates");
const threes = (made: number, n: number, team = "1", o: Partial<Play> = {}) => Array.from({ length: n }, (_, i) => [shot({ type: "Defensive Rebound", shot: false, clock: "8:12", ...o }), shot({ team, who: [team + i % 5], scoring: i < made, pts: i < made ? 3 : 0, ...o })]).flat();
const j = (plays: Play[], K = none()) => judge(K, read(plays), g, { home: 100, away: 100 });
const hot = j([...threes(20, 30), ...threes(10, 30, "2")]), late = j([...threes(20, 30, "1", { period: 4 }), ...threes(10, 30, "2", { period: 4 })]);
ok(hot.home < 87 && hot.home > 78 && near(hot.away, 100, 4), "20 of 30 threes loses most of the extra points; 10 of 30 hardly moves");
ok(late.home < hot.home - 3, "the same hot shooting in the fourth quarter moves the score more");
ok(hot.sd > 1 && hot.sd < 6, "the range is a few points");
const K1 = none(), g1 = { ...g, day: 20790 }; learn(K1, g1, judge(K1, read(threes(20, 30)), g1, { home: 100, away: 100 }));
ok(chance({}, K1) > chance({}) + 0.01 && chance({ type: "Free Throw - 2 of 2", att: 1, x: null, y: null }, K1) > chance({ type: "Free Throw - 2 of 2", att: 1, x: null, y: null }) + 0.005, "a hot night makes us think a little better of him, his free throws too");
ok(night("2026-12-28T03:30Z") === night("2026-12-27T20:00Z") && night("2026-12-28T17:00Z") === night("2026-12-27T20:00Z") + 1, "a late tip belongs to the evening it started");
const K2 = none(); for (let d = 0; d < 8; d++) { const up = d % 2 === 0, w = { ...g, ...(up ? {} : { home: "2", away: "1" }), day: 20700 + d }; learn(K2, w, judge(K2, [], w, up ? { home: 110, away: 90 } : { home: 90, away: 110 })); }
ok(judge(K2, read([shot({})]), g, { home: 0, away: 0 }).p[0] > chance({}) + 0.001 && judge(K2, read([shot({ type: "Free Throw - 2 of 2", att: 1 })]), g, { home: 0, away: 0 }).p[0] === chance({ type: "Free Throw - 2 of 2", att: 1 }), "a much better team's shots are slightly better looks, free throws aren't");

const seed = async (n: number) => { const db = makeDb(["0001_init.sql", "0006_plays.sql", "0012_shot_skills.sql"].map(mig).join("\n"));
  for (let i = 0; i < n; i++) await savePlays(db, { v: 1, event_id: "g" + i, tip: `2026-12-${String(10 + i)}T00:00Z`, season: "2026-27", phase: "regular-season", teams: teams.map((t) => ({ ...t, score: 100 })), players: [], plays: [...threes(8 + (i % 7), 30), ...threes(12 - (i % 5), 30, "2")] }, 0, "x");
  return db; };
const all = async (db: any) => JSON.stringify([(await db.prepare("SELECT event_id,away,home,sd FROM shot_luck ORDER BY event_id").all()).results, (await db.prepare("SELECT k,data FROM shot_beliefs ORDER BY k").all()).results]);
const a = await seed(9), b = await seed(9);
await runSkills({ DB: a }); for (let i = 0; i < 5; i++) await runSkills({ DB: b }, 2);
const done = await all(a);
ok(done === (await all(b)) && JSON.parse(done)[0].length === 9, "small runs and one big run give the same scores and beliefs");
ok((await runSkills({ DB: a })).games === 0 && done === (await all(a)), "a game is never learned twice");
await a.prepare("UPDATE shot_luck SET v=0 WHERE event_id='g3'").run(); await runSkills({ DB: a });
ok(done === (await all(a)), "a new version judges every game again from the start");
console.log(fails ? `${fails} FAILED` : "ALL PASS"); process.exit(fails ? 1 : 0);
