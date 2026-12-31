/** The 30 coaches through Dec 30 2026 (scripts/fixtures/coaches-dec30.txt, explained in scripts/coaches-test.ts) as the site saves them. */
import * as fs from "node:fs";
import { numsOf, type Facts } from "../src/coachcase";
import type { TeamMarks } from "../stats/src/seasonmarks";
import type { Counts } from "../stats/src/teamnums";
import { COACH_V, HABITS, withSigns, type Coaches, type Habit, type Man } from "../src/coaches";
import { SIGNS, type RawSigns, type SignAvg } from "../src/coachsigns";

const kindOf = (does: string): Habit | null => (/changes players/.test(does) ? "subs" : /bench players/.test(does) ? "all" : /starters together/.test(does) ? "five" : /his bench|on his starters/.test(does) ? "bench" : /^plays/.test(does) ? null : "none");
export function coachFixture(): Coaches {
  const d: Coaches = { v: COACH_V, sig: "", season: "2026-27", through: "2026-12-30", avg: {} as any, coaches: [], stories: [] }, habitsOf = (x: string) => Object.fromEntries(x.split(",").map((v, i) => [HABITS[i], v === "" ? null : +v])) as any, man = (x: string, team: string): Man & { pct: number } => { const [espn, pid, name, pct] = x.split("|"); return { espn, pid: +pid, name, team, pct: +pct }; };
  const raw = new Map<string, RawSigns>(); let avg = {} as SignAvg; const last = new Map<string, TeamMarks>(), close = new Map<string, [number, number]>(), men: { name: string; espn: string; pid: number; abbr: string; now: string; was: string }[] = [];
  for (const [t, ...x] of fs.readFileSync("scripts/fixtures/coaches-dec30.txt", "utf8").trim().split("\n").map((l) => l.split("~"))) {
    if (t === "G") { const [won, of, ...v] = x[0].split(",").map(Number); avg = { won, of, ...Object.fromEntries(SIGNS.map((k, i) => [k, v[i]])) } as SignAvg; continue; }
    if (t === "g") { const [won, of, ...v] = x[1].split(","); raw.set(d.coaches.find((c) => c.team === x[0])!.id, { won: +won, of: +of, v: Object.fromEntries(SIGNS.map((k, i) => [k, v[i] === "" ? null : +v[i]])) as RawSigns["v"] }); continue; }
    // last season's places (offense, defense, offensive rebounds), close games won and lost under this coach, and the men the experts name with threes a game now and last season
    if (t === "L") { for (const l of x[0].split("|")) { const [a, ...n] = l.split(" "); last.set(a, { gp: 82, of: 30, s: Object.fromEntries(["off", "def", "oreb"].map((k, i) => [k, [0, +n[i]]])) } as unknown as TeamMarks); } continue; }
    if (t === "K") { for (const l of x[0].split(",")) { const [a, r] = l.split(" "); close.set(a, r.split("-").map(Number) as [number, number]); } continue; }
    if (t === "M") { for (const l of x[0].split(";")) { const [name, espn, pid, abbr, now, was] = l.split("|"); men.push({ name, espn, pid: +pid, abbr, now, was }); } continue; }
    const now = d.coaches.at(-1)!; if (t === "A") d.avg = habitsOf(x[0]); else if (t === "S") d.stories.push({ id: x[0], k: kindOf(x[1])!, does: x[1], under: x[2] });
    else if (t === "C") d.coaches.push({ id: x[0], name: x[1], team: x[2], abbr: x[3], nick: x[4], since: x[5] || null, games: +x[6], v: habitsOf(x[7]), place: habitsOf(x[8]), habits: [], finish: null, changed: [] });
    else if (t === "h") now.habits.push({ k: kindOf(x[0]), does: x[0], under: x[1], small: x[2], val: x[3], unit: x[4], men: x[5] ? x[5].split(";").map((m) => man(m, now.team)) : [] }); else if (t === "f") now.finish = { games: +x[0], title: x[1], under: x[2], men: x[3].split(";").map((m) => man(m, now.team)) };
    else if (t === "m") now.changed!.push({ ...man(x[0], now.team), was: +x[1], now: +x[2], under: x[3] }); else if (t === "n") now.changed = null;
  }
  const [H, ...R] = fs.readFileSync("scripts/fixtures/styles-dec30.csv", "utf8").trim().split("\n").map((l) => l.split(",")), own = new Map<string, Counts>(), opp = new Map<string, Counts>(); for (const r of R) (r[2] === "t" ? own : opp).set(r[0], Object.fromEntries(H.slice(3).map((h, i) => [h, +r[i + 3]])));
  const nums = numsOf(own, opp, last);
  for (const c of d.coaches) { const mine = men.filter((m) => m.abbr === c.abbr); c.close = close.get(c.abbr); c.facts = { nums: c.since ? null : nums.get(c.abbr) ?? null, here: mine.map((m) => m.name), threes: Object.fromEntries(mine.filter((m) => m.now).map((m) => [m.name, [+m.now, m.was ? +m.was : null, m.espn, m.pid]])) as Facts["threes"] }; }
  return withSigns(d, raw, avg);
}
