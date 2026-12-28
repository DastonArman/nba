/** The Ask page's facts on Dec 28 2026, from the live databases (scripts/fixtures/ask-dec28.json; the rosters are a part of each). Used by ask-test and by the pages the browser checks open. */
import * as fs from "node:fs";
import type { Facts } from "../src/askstart";
import { nick } from "../src/rows";

export function askFixture(): Facts {
  const j = JSON.parse(fs.readFileSync("scripts/fixtures/ask-dec28.json", "utf8")), full = { p: "playing", m: "maybe", d: "doubtful", o: "out" } as Record<string, string>;
  const team = Object.fromEntries(Object.entries(j.teams as Record<string, string>).map(([id, v]) => { const [name, short, abbr, color] = v.split("|"); return [id, { id, name, short, abbr, color, record: "", score: 0 }]; }));
  return {
    now: new Date(j.now), night: j.night, players: j.players.split(";").map((x: string) => { const [name, t] = x.split("|"); return { name, team: t }; }), news: j.news.map((people: string[]) => ({ people, game: null })),
    games: j.tonight.map((x: string) => { const [id, start, h, a] = x.split("|"); return { id, start, state: "pre", detail: "", tv: [], home: team[h], away: team[a] }; }),
    reports: j.last.map((x: string) => { const [id, night, start, h, hs, a, as] = x.split("|"); return { id, night, start, home: { ...team[h], score: +hs }, away: { ...team[a], score: +as } }; }), expected: new Map(j.last.map((x: string) => { const v = x.split("|"); return [v[0], +v[7]]; })),
    stars: { at: j.now, report: j.now, teams: Object.fromEntries(j.stars.split(";").map((x: string) => { const [t, l] = x.split(":"); return [t, l.split(",").map((s) => { const [name, power, playing] = s.split("/"); return { pid: 0, name, short: name, power: +power, followed: false, playing: full[playing] }; })]; })) } as Facts["stars"],
    teams: new Map(Object.values(team).map((t: any) => [t.name.toLowerCase(), { id: t.id, nick: nick(t), abbr: t.abbr, color: t.color }])),
  };
}
