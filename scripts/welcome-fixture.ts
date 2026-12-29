/** What the welcome was built from on the afternoon of Dec 29 2026, from the live databases (scripts/fixtures/welcome-dec29.json). Used by welcome-test and by the pages the browser checks open. */
import * as fs from "node:fs";
import type { FriendRow } from "../src/friendask";
import type { GameReport } from "../src/gamereport";
import type { GameRow } from "../src/live";
import { pickGames } from "../src/picks";
import type { Star } from "../src/stars";
import type { WelcomeFacts } from "../src/welcome";

export function welcomeFixture(): WelcomeFacts {
  const read = (n: string) => JSON.parse(fs.readFileSync(`scripts/fixtures/${n}.json`, "utf8")), j = read("welcome-dec29"), week = read("week-dec29"), games = week.nights[0].games as GameRow[], play = { p: "playing", m: "maybe", o: "out" } as const;
  const stars: Record<string, Star[]> = Object.fromEntries(j.stars.split(";").map((x: string) => { const at = x.indexOf(":"); return [x.slice(0, at), x.slice(at + 1).split(",").map((s) => { const [pid, name, short, power, p] = s.split("/"); return { pid: +pid, name, short: short || name, power: +power, followed: false, playing: play[p as "p"] }; })]; }));
  const all = [...games.flatMap((g) => [g.home, g.away]), ...j.last.flatMap((g: any) => [g.home, g.away])], ranks = j.ranks.split(";").map((x: string) => { const [abbr, name, place, byRecord] = x.split("|"); return { abbr, name, place: +place, byRecord: +byRecord }; });
  return {
    now: new Date(j.now), games, today: { picks: pickGames(games, stars, new Map()), stars, report: j.now, taps: new Map(), margins: new Map() },
    last: j.last.map((g: any) => ({ ...g, night: "2026-12-28", state: "post", players: g.played.map((full: string) => ({ side: "home", full, min: 36 })), why: { edges: g.edges, diff: g.diff ? g.diff.split(" ").map((d: string) => { const [x, y] = d.split(","); return { x: +x, y: +y }; }) : [] } })) as GameReport[],
    expected: new Map(j.last.map((g: any) => [g.id, g.margin])), brief: { day: j.brief.day, b: j.brief }, ranks: { teams: ranks }, ids: new Map(all.map((t: any) => [t.abbr, t.id])), ask: null,
  };
}
/** Finished answers as a friend sees them on Ask: questions the site really answered that week, shortened by hand for the pages the checks open. */
export const doneFixture = (): FriendRow[] => ([["Was AD worth losing Draymond?", "Analysts are split", 516, "27", ["Tim Legler", "Makes the Warriors contenders"], ["Sam Vecenie", "Better, but not a title team"], ["Dan Favale", "Would do it if Butler stays"]],
  ["Why are the Lakers good this year?", "Two stars who can run an offense", 233, "13", ["Nate Duncan", "Redick is coaching well"], ["Sam Vecenie", "Among the best coaching jobs"]], ["What is wrong with Jokic?", "His three isn’t falling", 134, "7", ["Nate Duncan", "Still elite"], ["Danny Leroux", "Worried about his defense"]],
  ["How have the Rockets changed this season?", "From defense first to an elite offense", 183, "10", ["Tim Legler", "Can defend at an elite level in stretches"]]] as [string, string, number, string, ...[string, string][]][])
  .map(([q, a, pid, team, ...t], i) => ({ run: i + 1, day: "2026-12-29", q, a, pid, team, takes: t.map(([name, says]) => ({ name, says })), note: i ? "" : "From their shows, before the trade", href: `/s/${i + 1}-x` }));
