/**
 * What the thirty newest chapters come to: who turned around, who is on a streak, whose record since then misleads, who is fine without a star, whom a trade changed. On top of /stats/chapters (Daston's pick "1. Poster and faces", Dec 31 2026).
 * Rules, never a model, from the chapters themselves (src/chapters.ts), so a story says what the row under it and the team's own page say. No team is in two stories, five at most.
 * It says when, never why ("since", never "because"), and says it when shooting luck did most of a turn.
 */
import type { Chapter, TeamSeason } from "./chapters";
import { seasonHref } from "./links";
import { day } from "./rankings";
import type { Lines, TopStory } from "./topstories";

/** Games a chapter needs before its record is a story, games before it to compare with, and how far the share of wins has to move. */
export const NEED = { games: 8, before: 8, turn: 0.35, streak: 7 } as const;
interface Now { s: TeamSeason; c: Chapter; n: number; /** share won in it, and before it */ is: number; was: number; before: string; margin: number }
const luckIn = (c: Chapter) => /Most of it was shooting luck/.test(c.text);
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;

export function chapterStories(teams: TeamSeason[]): TopStory[] {
  const L = teams.filter((s) => s.ch.length > 1).map((s): Now => { const c = s.ch[s.ch.length - 1], n = c.w + c.l, bw = s.w - c.w, bl = s.l - c.l; return { s, c, n, is: c.w / n, was: bw / (bw + bl), before: `${bw}-${bl}`, margin: mean(c.games.map((g) => g[4] - g[5])) }; }).filter((x) => x.s.w + x.s.l - x.n >= NEED.before);
  const out: TopStory[] = [], led = new Set<string>();
  const tell = (lesson: string, fits: (x: Now) => boolean, by: (x: Now) => number, say: (x: Now) => Pick<TopStory, "title" | "under"> & Partial<TopStory>) => {
    const x = L.filter((q) => !led.has(q.s.abbr) && fits(q)).sort((a, b) => by(b) - by(a))[0]; if (!x || out.length >= 5) return;
    led.add(x.s.abbr); const f = (x.c.kind === "out" ? x.c.off[0] : x.c.on[0]) ?? x.c.on[0] ?? x.c.off[0]; out.push({ lesson, href: seasonHref(x.s.abbr), pid: f?.pid ?? 0, team: x.s.id, ...say(x) });
  };
  const rec = (x: Now) => `${x.c.w}-${x.c.l}`, moved = (x: Now) => x.is - x.was, all = (x: Now, won: boolean) => x.c.kind === "run" && x.n >= NEED.streak && (won ? x.c.l === 0 : x.c.w === 0), odd = (x: Now) => x.n >= NEED.games && ((x.c.w < x.c.l && x.margin >= 0.5) || (x.c.w > x.c.l && x.margin <= -0.5));
  const by = (x: Now, won: boolean) => { const g = x.c.games.map((q) => q[4] - q[5]).filter((m) => m > 0 === won); return Math.round(Math.abs(mean(g))); };

  const records = (x: Now): Lines => ({ cap: "Record", rows: [[`Before ${day(x.c.a)}`, x.before, false], [`Since ${day(x.c.a)}`, rec(x), true]] });
  const pace = (x: Now) => { const m = Math.round(Math.abs(x.margin)); return m ? `They are ${x.margin > 0 ? "winning" : "losing"} by ${m} a game.` : "They are about even with the teams they played."; };
  tell("turn", (x) => x.n >= NEED.games && Math.abs(moved(x)) >= NEED.turn && !odd(x), (x) => Math.abs(moved(x)), (x) => { const up = moved(x) > 0, m = Math.round(Math.abs(x.margin)), luck = luckIn(x.c); return { title: `The ${x.s.nick} ${up ? "turned around" : "fell off"}${luck ? `, with a lot of ${up ? "luck" : "bad luck"}` : ""}`, under: `${rec(x)} since ${day(x.c.a)}, ${x.before} before.${luck ? ` They are ${up ? "winning" : "losing"} by ${m} a game, and most of that is shooting luck.` : ""}`, nums: records(x), note: `They are ${up ? "winning" : "losing"} by ${m} a game${luck ? ", and most of that is shooting luck" : ""}.` }; });
  tell("won", (x) => all(x, true), (x) => x.n, (x) => ({ title: `The ${x.s.nick} have won ${x.n} in a row`, under: `They were ${x.before} before that.`, nums: records(x), note: `They have won by ${by(x, true)} a game.` }));
  tell("odd", odd, (x) => Math.abs(x.margin), (x) => ({ title: `The ${x.s.nick} are${x.margin > 0 ? " better than" : "n’t as good as"} ${rec(x)}`, under: `They have ${x.margin > 0 ? "outscored teams" : "been outscored"} since ${day(x.c.a)}: wins by ${by(x, true)} on average, losses by ${by(x, false)}.`, nums: records(x) }));
  tell("fine", (x) => x.c.kind === "out" && x.n >= NEED.games && x.is >= 0.6 && moved(x) >= -0.05, (x) => x.is, (x) => ({ title: `The ${x.s.nick} haven’t slowed down without ${x.c.off[0].name}`, under: `${rec(x)} since ${day(x.c.a)}, ${x.before} before.`, nums: records(x), note: pace(x) }));
  tell("lost", (x) => all(x, false), (x) => x.n, (x) => ({ title: `The ${x.s.nick} have lost ${x.n} in a row`, under: `They were ${x.before} before that.`, nums: records(x), note: `They have lost by ${by(x, false)} a game.` }));
  tell("trade", (x) => x.c.kind === "trade" && x.n >= NEED.games && Math.abs(moved(x)) >= 0.15 && !!(x.c.on[0] ?? x.c.off[0]), (x) => Math.abs(moved(x)), (x) => ({ title: `The ${x.s.nick} are ${rec(x)} ${x.c.title.replace(/^Since/, "since")}`, under: `They were ${x.before} before the trade.`, nums: records(x), note: pace(x) }));
  tell("miss", (x) => x.c.kind === "out" && x.n >= NEED.games && moved(x) <= -0.25, (x) => -moved(x), (x) => ({ title: `The ${x.s.nick} are struggling without ${x.c.off[0].name}`, under: `${rec(x)} since ${day(x.c.a)}, ${x.before} before.`, nums: records(x), note: pace(x) }));
  return out;
}
