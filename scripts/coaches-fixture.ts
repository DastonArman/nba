/** The 30 coaches through Dec 30 2026 (scripts/fixtures/coaches-dec30.txt, explained in scripts/coaches-test.ts) as the site saves them. */
import * as fs from "node:fs";
import { COACH_V, HABITS, type Coaches, type Man } from "../src/coaches";

export function coachFixture(): Coaches {
  const d: Coaches = { v: COACH_V, sig: "", season: "2026-27", through: "2026-12-30", avg: {} as any, coaches: [], stories: [] }, nums = (x: string) => Object.fromEntries(x.split(",").map((v, i) => [HABITS[i], v === "" ? null : +v])) as any, man = (x: string, team: string): Man & { pct: number } => { const [espn, pid, name, pct] = x.split("|"); return { espn, pid: +pid, name, team, pct: +pct }; };
  for (const [t, ...x] of fs.readFileSync("scripts/fixtures/coaches-dec30.txt", "utf8").trim().split("\n").map((l) => l.split("~"))) {
    const now = d.coaches.at(-1)!; if (t === "A") d.avg = nums(x[0]); else if (t === "S") d.stories.push({ id: x[0], does: x[1], under: x[2] });
    else if (t === "C") d.coaches.push({ id: x[0], name: x[1], team: x[2], abbr: x[3], nick: x[4], since: x[5] || null, games: +x[6], v: nums(x[7]), place: nums(x[8]), habits: [], finish: null, changed: [] });
    else if (t === "h") now.habits.push({ does: x[0], under: x[1], small: x[2], val: x[3], unit: x[4], men: x[5] ? x[5].split(";").map((m) => man(m, now.team)) : [] }); else if (t === "f") now.finish = { games: +x[0], title: x[1], under: x[2], men: x[3].split(";").map((m) => man(m, now.team)) };
    else if (t === "m") now.changed!.push({ ...man(x[0], now.team), was: +x[1], now: +x[2], under: x[3] }); else if (t === "n") now.changed = null;
  }
  return d;
}
