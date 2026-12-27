import { readFileSync } from "node:fs";
import { makeDb } from "./d1shim";
import { fillPast, pastStatus, PAST } from "../src/pastplays";
import { fillPlays, playsStatus, savePlays } from "../src/plays";
let fails = 0; const ok = (c: any, m: string) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const mig = (n: string) => readFileSync("migrations/" + n, "utf8");
const TYPES = Array.from({ length: 22 }, (_, i) => "Shot type " + i);
const old = Object.keys(PAST)[2];

const fresh = async () => {
  const db = makeDb(["0001_init.sql", "0006_plays.sql", "0009_past_plays.sql"].map(mig).join("\n"));
  for (const id of ["1", "2"]) await db.prepare("INSERT INTO teams(espn_id,abbr,name,updated_at) VALUES(?,?,?,'x')").bind(id, "T" + id, "Team " + id).run();
  const plays = TYPES.map((type, i) => ({ id: "n" + i, type, team: "1", period: 1, clock: "5:00", home: 0, away: 0, scoring: false, pts: 0, shot: true, att: 2, who: ["10"], x: 25, y: 1, text: "", wp: null }));
  await savePlays(db, { v: 1, event_id: "now", tip: "2026-12-20", season: "2026-27", phase: "regular-season", teams: [{ id: "1", abbr: "A", home: true, score: 1, line: [] }, { id: "2", abbr: "B", home: false, score: 0, line: [] }], players: [], plays }, 0, "2026-12-20");
  return db;
};
const summary = (type: string, x: number) => ({ header: { season: { type: 2 }, competitions: [{ date: "2025-01-01T00:00Z", status: { type: { completed: true } }, competitors: [{ id: "1", homeAway: "home", score: "0" }, { id: "2", homeAway: "away", score: "0" }] }] },
  plays: Array.from({ length: 220 }, (_, i) => ({ id: String(i), type: { text: i % 4 ? type : "Free Throw - 1 of 2" }, shootingPlay: true, participants: [{ athlete: { id: "10" } }], period: { number: 1 }, clock: { displayValue: "5:00" }, coordinate: { x: i % 4 ? x : -214748340, y: 5 } })) });
let asked: string[] = [], broken = new Set<string>(), noSpot = (_id: string) => false;
/** One game a day (id = the day), plus an All-Star game that must be skipped. */
const getJson = async (u: string) => {
  const day = /dates=(\d+)/.exec(u)?.[1];
  if (day) return { events: [["1", "2", day], ["98", "99", "star" + day]].map(([h, a, id]) => ({ id, season: { type: 2 }, status: { type: { completed: true, name: "STATUS_FINAL" } }, competitions: [{ competitors: [{ id: h }, { id: a }] }] })) };
  const id = u.split("event=")[1]; asked.push(id);
  if (broken.has(id)) throw new Error("HTTP 502");
  return summary(TYPES[3], noSpot(id) ? -214748340 : 25);
};
const run = async (db: any, max = 60) => { asked = []; return fillPast({ DB: db }, getJson, { max, gapMs: 0 }); };

let db = await fresh();
await run(db);
ok(asked.length === 9 && !asked.some((a) => a.startsWith("star")), "first run asks only the sample days, three a season, and skips the All-Star game");
let st = await pastStatus(db);
ok(st.length === 3 && st.every((s) => s.pass === true && s.shots === 3 * 165 && s.spots === s.shots), "free throws have no spot and don't count against a season");
await run(db, 20);
ok(asked.length === 20 && asked.every((a) => a >= "20251021"), "then the newest season that passed, and the limit holds");
await run(db, 1);
ok(asked.length === 1, "a small limit is respected");
broken = new Set(["20251120"]); for (let i = 0; i < 40; i++) await run(db);
st = await pastStatus(db);
ok(st.every((s) => s.done === s.days) && st[0].games - st[0].saved === 1, "runs until every day is in; a dead game is given up on, not waited for");
const r = await run(db); ok(asked.length === 0 && "finished" in r, "a finished load asks for nothing");
ok((await playsStatus(db)).games === 0 && (await fillPlays({ DB: db }, getJson)).saved === 0, "this season's job and its counts ignore past games");

db = await fresh(); broken = new Set(); noSpot = (id) => id < "20240701";
await run(db); const h: any = await run(db, 5);
st = await pastStatus(db);
ok(st.find((s) => s.season === old)!.pass === false && h.held.join() === old, "a season whose shots have no spot is held after its sample");
for (let i = 0; i < 12; i++) await run(db);
ok((await pastStatus(db)).find((s) => s.season === old)!.done === 3, "and stays held while the others load");

db = await fresh(); noSpot = () => false; await run(db);
asked = []; const dead = async (u: string) => { asked.push(u); if (u.includes("event=")) throw new Error("HTTP 403"); return getJson(u); };
await fillPast({ DB: db }, dead, { max: 60, gapMs: 0 });
ok(asked.filter((u) => u.includes("event=")).length === 4, "ESPN refusing requests ends the run after four in a row");
for (let i = 0; i < 60; i++) await run(db);
ok((await pastStatus(db)).every((s) => s.done === s.days && s.saved === s.games), "and nothing is lost once it answers again");
console.log(fails ? `${fails} FAILED` : "ALL PASS"); process.exit(fails ? 1 : 0);
