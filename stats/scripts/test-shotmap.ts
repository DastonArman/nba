import { readFileSync } from "node:fs";
import { makeDb } from "./d1shim";
import { savePlays, type Play } from "../src/plays";
import { mapsOf, percentile, POOL, RANKED, runShotMaps, triesOf, type ShotMap, type Try } from "../src/shotmap";
let fails = 0; const ok = (c: any, m: string) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const play = (o: Partial<Play>): Play => ({ id: "x", type: "Jump Shot", team: "1", period: 1, clock: "8:00", home: 0, away: 0, scoring: false, pts: 0, shot: true, att: 2, who: ["10"], x: 25, y: 10, text: "", wp: null, ...o });
const foul = (o: Partial<Play>) => play({ type: "Shooting Foul", shot: false, who: ["99"], ...o }), ft = (k: number, of: number, made: boolean, o: Partial<Play> = {}) => play({ type: `Free Throw - ${k} of ${of}`, att: 1, x: null, y: null, scoring: made, pts: +made, ...o });

const T = triesOf([
  play({ clock: "9:00", x: 5, y: 3, att: 3 }),
  foul({ clock: "8:30", x: 27, y: 2 }), ft(1, 2, true, { clock: "8:30" }), play({ type: "Substitution", shot: false, who: ["5", "6"], clock: "8:30" }), ft(2, 2, false, { clock: "8:30" }),
  play({ clock: "8:00", scoring: true, pts: 2 }), foul({ clock: "8:00", x: 25, y: 10 }), ft(1, 1, true, { clock: "8:00" }),
  foul({ clock: "7:30", x: 40, y: 20 }), ft(1, 3, true, { clock: "7:30" }), ft(2, 3, true, { clock: "7:30" }), ft(3, 3, true, { clock: "7:30" }),
  play({ type: "Personal Foul", shot: false, who: ["99"], clock: "7:00" }), ft(1, 2, true, { clock: "7:00" }), ft(2, 2, true, { clock: "7:00" }), play({ clock: "6:00", x: null, y: null })]);
ok(T.length === 4, `a miss, a fouled miss, a make with a foul and a foul on a three are four shots; bonus free throws and a shot with no spot are none (${T.length})`);
ok(T[1].pts === 1 && T[1].x === -2 && T[1].y === 2, "a fouled miss is a shot from the foul's spot, worth the free throws that went in");
ok(T[2].pts === 3, "a make with a foul adds its free throw, once"); ok(T[3].three && T[3].pts === 3, "three free throws are a three");
ok(T[0].x === 20, "his left corner is on the right, seen from above with the hoop at the bottom");
ok(percentile([1, 2, 3, 4, 5], 5) === 100 && percentile([1, 2, 3, 4, 5], 1) === 0 && percentile([1, 2, 3, 4, 5], 3) === 50 && percentile([2, 2, 2], 2) === 50, "percentiles run from 0 to 100, ties in the middle");

/* one shooter who makes more at the rim than the rest, one with too few threes to rank */
const N = POOL + 5, shots = (k: number): Try[] => Array.from({ length: RANKED + 10 }, (_, i) => { const three = i % 2 === 1 && k !== 1; return { who: `p${k}`, x: three ? 0 : (i % 5) - 2, y: three ? 25 : 1, three, pts: three ? (i % 6 < 2 ? 3 : 0) : i % 100 < 40 + k / 2 + (k === 0 ? 50 : 0) ? 2 : 0 }; });
const all = Array.from({ length: N }, (_, k) => shots(k)).flat(), M = mapsOf(all), a = M.get("p0")!, b = M.get("p1")!;
ok(M.size === N && a.areas[0].pps!.p === 100 && a.areas[0].pps!.n > 1.5 && /[de]/.test(a.hex), "the best finisher is 100th at the rim and hot on the floor");
ok(b.areas[3].pps === null && b.areas[3].share.n === 0 && b.areas[0].share.p === 100, "too few threes: no percentile for how well");
ok([...M.values()].every((m) => Math.abs(m.areas.reduce((s, x) => s + x.share.n, 0) - 100) <= 2 && m.areas.every((x) => x.share.p >= 0 && x.share.p <= 100)), "shares add up, percentiles stay in range");
ok(mapsOf(all.slice(0, 20 * (RANKED + 10))).size === 0, "too few ranked players: no percentiles yet");
const spots = (m: ShotMap) => m.spots!.split("|").flatMap((r) => r.split(":")[1].split(" ").map((c) => /^(-?\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(c)!.slice(1).map(Number))), sum = (m: ShotMap, i: number) => spots(m).reduce((s, c) => s + c[i], 0), mine = shots(0);
ok([...M.values()].every((m) => sum(m, 1) === RANKED + 10) && sum(a, 2) === mine.reduce((s, t) => s + t.pts, 0), "every shot and every point is in a spot once");
ok(Math.abs([...M.values()].reduce((s, m) => s + sum(m, 3), 0) / 10 / all.reduce((s, t) => s + t.pts, 0) - 1) < 0.02 && sum(a, 2) > sum(a, 3) / 10, "what the league would score adds up to what it did, and the best finisher is above it");

/* the job */
const mig = (n: string) => readFileSync("migrations/" + n, "utf8"), db = makeDb(["0006_plays.sql", "0011_shot_maps.sql"].map(mig).join("\n")), teams = [{ id: "1", abbr: "A", home: true, score: 100, line: [] }, { id: "2", abbr: "B", home: false, score: 100, line: [] }];
const plays = (g: number) => Array.from({ length: N }, (_, k) => shots(k).filter((_, i) => i % 2 === g)).flat().map((t) => play({ who: [t.who], x: 25 - t.x, y: t.y, att: t.three ? 3 : 2, scoring: t.pts > 0, pts: t.pts }));
const save = (g: number) => savePlays(db, { v: 1, event_id: `g${g}`, tip: `2026-12-1${g}T00:30Z`, season: "2026-27", phase: "regular-season", teams, players: [], plays: plays(g) }, 0, "x");
await save(0); ok((await runShotMaps({ DB: db })).players === 0, "nobody has enough shots after one game");
await save(1); const ran = await runShotMaps({ DB: db }), row = db.raw.prepare("SELECT * FROM shot_maps WHERE espn_id='p0'").get() as any;
ok(ran.players === N && row.through === "2026-12-10" && (JSON.parse(row.data) as ShotMap).areas[0].pps!.p === 100, `each player gets a row, dated by the last game's day in New York (${ran.players}, ${row?.through})`);
ok((await runShotMaps({ DB: db })).players === 0, "nothing new: nothing worked out again");
console.log(fails ? `${fails} FAILED` : "ALL PASS"); process.exit(fails ? 1 : 0);
