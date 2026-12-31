/**
 * What stands beside or under a story on the News page (his picks, Dec 28 2026: "Something to look at", "Our own drawings", "Side by side").
 *  - a game: its line, with how far behind the winner was;
 *  - the story is about a star we have drawn: his poster (src/playerart.ts), once a page;
 *  - an injury to one player who has already missed games: his team's record without him and with him, in words;
 *  - a player leaving or losing his place: his minutes, in words, when they have really dropped.
 * The last two were tiny bar graphs for a day. "These graphs kinda random and not that helpful tbh" (Daston, Dec 29 2026): thirty bars nobody can read, for one number. Never bring them back.
 * Rules pick, never a model. Pure. Saved with the page.
 */
import type { Kind } from "./bigstories";
import { gameLine, lineLabel, thin, type LineTeam, type Pt } from "./gameline";
import type { TeamNight } from "./gamelog";
import type { GameReport } from "./gamereport";
import { poster } from "./playerart";
import { LEAD_SPAN, nick, wholeGame } from "./rows";
import { esc } from "./ui";

export type Pic =
  | { k: "face"; pid: number; /** ESPN id of the team he is on today */ team: string | null }
  | { k: "game"; home: LineTeam; away: LineTeam; pts: Pt[]; /** true when the team the story is about won */ won: boolean; by: number; /** the most the winner trailed by */ down: number };

/** Fewer games than this on either side and a record says nothing. */
const SOME = 3, EARLY = 10, LATE = 5, DROP = 0.7, COMEBACK = 10;
const LEAVING = /\b(away from|part(s|ing)? ways|future|bench\w*|role|minutes|trade|request\w*|buyout|sent home)\b/i;
const mean = (a: number[]) => Math.round(a.reduce((s, x) => s + x, 0) / a.length);
const record = (g: TeamNight[]): string => `${g.filter((x) => x.m > 0).length}‑${g.filter((x) => x.m < 0).length}`; // a hyphen that never ends a line: "4-9" is one thing

/** One line under the headline, or null. It names him, and a story about several injured players has none: one man's record would pass for all of theirs. `men`: how many players the story is about. */
export function playerFact(s: { kind: Kind; title: string }, men: number, who: string, nights: TeamNight[]): string | null {
  if (men !== 1) return null;
  const on = nights.filter((n) => n.min !== null), off = nights.filter((n) => n.min === null), mins = on.map((n) => n.min!);
  if (s.kind === "injury") return on.length >= SOME && off.length >= SOME ? `${record(off)} without ${who}, ${record(on)} with him` : null;
  if (!LEAVING.test(s.title) || on.length < EARLY + LATE) return null;
  const from = mean(mins.slice(0, EARLY)), to = mean(mins.slice(-LATE));
  return to <= from * DROP ? `${who} played ${from} minutes a game early on, ${to} lately` : null;
}
/** team: the short name of the team the story is about. */
export function gamePic(g: Pick<GameReport, "home" | "away" | "why">, team: string | null): Pic | null {
  const diff = g.why?.diff ?? []; if (diff.length < 3) return null;
  const pts = diff.map((d): Pt => [d.x, d.y]), t = (s: "home" | "away"): LineTeam => ({ short: nick(g[s]), color: g[s].color, alt: g[s].alt }), last = pts[pts.length - 1][1], w = last > 0 ? 1 : -1;
  return { k: "game", home: t("home"), away: t("away"), pts: thin(pts), won: team !== nick(g[last > 0 ? "away" : "home"]), by: Math.abs(last), down: Math.max(0, ...pts.map((p) => -p[1] * w)) };
}

/** The drawing with its caption. `id` is unique on the page. */
export function drawPic(p: Pic, id: string): string {
  if (p.k === "face") return poster(p, 92);
  if (p.k !== "game") return ""; // a page saved before Dec 29 2026
  const back = p.down >= COMEBACK, said = p.won ? `${back ? `down <b>${p.down}</b>, ` : ""}won by <b>${p.by}</b>` : `${back ? `up <b>${p.down}</b>, ` : ""}lost by <b>${p.by}</b>`;
  return `${gameLine(p.pts, { id: esc(id), home: p.home, away: p.away, height: 56, span: LEAD_SPAN, steps: true, end: wholeGame(p.pts[p.pts.length - 1][0]), live: false, label: lineLabel(p.pts, p.home.short, p.away.short) })}<span class="pc">${said}</span>`;
}
