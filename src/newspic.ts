/**
 * The small drawing beside a story on the News page, and the few words under it (his picks, Dec 28 2026: "Something to look at", "Our own drawings", "Side by side").
 * A drawing is there only when it says something the headline doesn't, so most small stories have none. Which one is a rule here, never a model:
 *  - a game: its line, with how far behind the winner was;
 *  - an injury to a player who has already missed games: the season with and without him, and the record without him;
 *  - a player leaving or losing his place: his minutes, when they have really dropped;
 *  - none of these, but the story is about a star we have drawn: his poster (src/playerart.ts), once a page.
 * Pure. Saved as numbers with the page, drawn when it opens.
 */
import type { Kind } from "./bigstories";
import { minuteBars, seasonBars } from "./charts";
import { gameLine, lineLabel, thin, type LineTeam, type Pt } from "./gameline";
import type { TeamNight } from "./gamelog";
import type { GameReport } from "./gamereport";
import { poster } from "./playerart";
import { LEAD_SPAN, nick, wholeGame } from "./rows";
import { esc } from "./ui";

export type Pic =
  | { k: "season"; who: string; color: string | null; games: [number, boolean][] }
  | { k: "minutes"; who: string; color: string | null; mins: (number | null)[]; from: number; to: number }
  | { k: "face"; pid: number; /** ESPN id of the team he is on today */ team: string | null }
  | { k: "game"; home: LineTeam; away: LineTeam; pts: Pt[]; /** true when the team the story is about won */ won: boolean; by: number; /** the most the winner trailed by */ down: number };

/** Fewer games than this on either side and a record says nothing. */
const SOME = 3, EARLY = 10, LATE = 5, DROP = 0.7, COMEBACK = 10;
const LEAVING = /\b(away from|part(s|ing)? ways|future|bench\w*|role|minutes|trade|request\w*|buyout|sent home)\b/i;
const mean = (a: number[]) => Math.round(a.reduce((s, x) => s + x, 0) / a.length);
export const record = (g: [number, boolean][], on: boolean): string => { const s = g.filter((x) => x[1] === on); return `${s.filter((x) => x[0] > 0).length}-${s.filter((x) => x[0] < 0).length}`; };

export function playerPic(s: { kind: Kind; title: string }, who: string, color: string | null, nights: TeamNight[]): Pic | null {
  const on = nights.flatMap((n) => (n.min === null ? [] : [n.min]));
  if (s.kind === "injury") return on.length >= SOME && nights.length - on.length >= SOME ? { k: "season", who, color, games: nights.map((n) => [n.m, n.min !== null]) } : null;
  if (!LEAVING.test(s.title) || on.length < EARLY + LATE) return null;
  const from = mean(on.slice(0, EARLY)), to = mean(on.slice(-LATE));
  return to <= from * DROP ? { k: "minutes", who, color, mins: nights.map((n) => n.min), from, to } : null;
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
  if (p.k === "season") { const out = record(p.games, false); return `${seasonBars(p.games, p.color, `Every game this season, wins up and losses down. ${record(p.games, true)} with ${p.who}, ${out} without.`)}<span class="pc"><b>${out}</b> without him</span>`; }
  if (p.k === "minutes") return `${minuteBars(p.mins, p.color, `${p.who}'s minutes in each game: about ${p.from} early in the season, ${p.to} lately.`)}<span class="pc"><b>${p.from}</b> minutes a game, now <b>${p.to}</b></span>`;
  const back = p.down >= COMEBACK, said = p.won ? `${back ? `down <b>${p.down}</b>, ` : ""}won by <b>${p.by}</b>` : `${back ? `up <b>${p.down}</b>, ` : ""}lost by <b>${p.by}</b>`;
  return `${gameLine(p.pts, { id: esc(id), home: p.home, away: p.away, height: 56, span: LEAD_SPAN, steps: true, end: wholeGame(p.pts[p.pts.length - 1][0]), live: false, label: lineLabel(p.pts, p.home.short, p.away.short) })}<span class="pc">${said}</span>`;
}
/** How to read the drawing, for the card the story opens. A game's line opens its own page instead. */
export const picNote = (p: Pic): string => p.k === "season" ? `In the drawing each bar is a game: up is a win, down is a loss, gray is a game he missed. The team is ${record(p.games, true)} with him and ${record(p.games, false)} without him.` : p.k === "minutes" ? `In the drawing each bar is his minutes in a game, and gray is a game he didn't play. He averaged ${p.from} in his first ${EARLY} games and ${p.to} in his last ${LATE}.` : "";
