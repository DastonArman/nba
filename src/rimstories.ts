/**
 * What the numbers of rim defense come to: one lead story and up to five more, each with its own lesson, on top of the list of centers (/stats/rim, src/rimpage.ts).
 * Daston, Dec 30 2026: "Rim defense seems primed for adding stories at the top like the other stat pages Deanna liked". Same shape as With and without (src/pairstories.ts) and Most changed (src/changed.ts).
 * Rules, never a model, and nothing is worked out here: the numbers and places are src/rim.ts's, so a story can't disagree with the list under it. Nobody is in two stories, and a story with nobody in it is left out.
 *
 * The lessons are the experts' (Cody and Ben Taylor of Thinking Basketball, Nate Duncan): keeping teams from trying is worth more than blocks, and blocks alone can overstate a man.
 * LUCK: with as many possessions as a typical center here, a change that is only luck is about 2 points, 1 shot and 2 points of FG% (one standard error, from the 37 centers of Dec 28 2026). `REAL` is twice that.
 * Say "with him on the floor", never "because of him": how good his backup is counts too.
 * Points and shots are per 100 possessions, about a full game: the page says so once, on top, so the lines stay short.
 */
import type { RimMan } from "./rim";
import { ord } from "./posterpage";
import { shortNames } from "./shortnames";

export const REAL = { pts: 4, att: 2, fg: 4 } as const;
export type RimLesson = "best" | "away" | "miss" | "foul" | "fool" | "more";
export interface RimStory { lesson: RimLesson; man: RimMan; title: string; /** what the title rests on, whole */ under: string }

const r0 = Math.round, diff = (m: RimMan, k: keyof typeof REAL) => m.on[k] - m.off[k], own = (s: string) => (s.endsWith("s") ? `${s}’` : `${s}’s`);
export function rimStories(men: RimMan[]): RimStory[] {
  const out: RimStory[] = [], led = new Set<string>(), n = men.length, short = shortNames(men.map((m) => m.name)), fouls = men.map((m) => m.foul).sort((a, b) => a - b)[n >> 1];
  const tell = (lesson: RimLesson, fits: (m: RimMan) => boolean, by: (m: RimMan) => number, title: (name: string) => string, under: (m: RimMan) => string) => {
    const m = men.filter((x) => !led.has(x.espn) && fits(x)).sort((a, b) => by(a) - by(b))[0]; if (!m) return;
    led.add(m.espn); out.push({ lesson, man: m, title: title(short.get(m.name) ?? m.name), under: under(m) });
  };
  tell("best", (m) => m.place.pts === 1 && diff(m, "pts") <= -REAL.pts, (m) => m.place.pts, (a) => `${a} shuts down the rim`, (m) => `Opponents score ${r0(m.on.pts)} points there with him on the floor, ${r0(m.off.pts)} without him`);
  // few blocks, and still nobody goes there
  tell("away", (m) => m.place.att <= 5 && diff(m, "att") <= -REAL.att && m.place.blk > n / 2, (m) => m.place.att, (a) => `${a} scares shots away`, (m) => `Opponents take ${r0(m.on.att)} shots there with him on the floor, ${r0(m.off.att)} without him. He blocks only ${r0(m.blk)}% of them`);
  tell("miss", (m) => m.place.fg <= 5 && diff(m, "fg") <= -REAL.fg, (m) => m.place.fg, (a) => `${a} makes opponents miss`, (m) => `They hit ${r0(m.on.fg)}% of their shots there with him on the floor, ${r0(m.off.fg)}% without him`);
  tell("foul", (m) => m.place.foul === 1 && m.foul <= fouls * 0.7, (m) => m.place.foul, (a) => `${a} rarely fouls at the rim`, (m) => `${m.foul.toFixed(1)} shooting fouls at the rim per 75 possessions. A typical center has ${fouls.toFixed(1)}`);
  tell("fool", (m) => m.place.blk <= 10 && m.place.pts > (2 * n) / 3 && diff(m, "pts") > -1, (m) => -m.place.pts, (a) => `${own(a)} blocks don’t tell the whole story`, (m) => `He’s ${ord(m.place.blk)} in blocks, but opponents score ${r0(m.on.pts)} points there with him on the floor, ${r0(m.off.pts)} without him`);
  tell("more", (m) => m.place.att > n - 5 && diff(m, "att") >= REAL.att, (m) => -diff(m, "att"), (a) => `Teams go at the rim against ${a}`, (m) => `They take ${r0(m.on.att)} shots there with him on the floor, ${r0(m.off.att)} without him`);
  return out;
}
