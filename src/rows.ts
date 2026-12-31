/** What every list of games shares: a team's short name, its color, and the line of the lead. The row itself, both teams with their stars, is `bothTeams` in src/gamelist.ts. */
import { apart, gameLine, inks, lineLabel, readable, type Pt } from "./gameline";
import type { LiveGame, Side } from "./live";
import { POSTER_COLORS } from "./playerart";

const NICK: Record<string, string> = { Timberwolves: "Wolves", "Trail Blazers": "Blazers", Cavaliers: "Cavs", Mavericks: "Mavs" };
/** The team name fans say, short enough for a phone. */
export const nick = (t: Pick<Side, "short">) => NICK[t.short] ?? t.short;
/** The same from a team's full name: "Portland Trail Blazers" is the Blazers. */
export const teamNick = (club: string) => nick({ short: club.replace(/^.* (?=Trail Blazers$)|^.* (?!Blazers)/, "") });
/**
 * The two teams' lines and dots on a page. Never a color a reader takes for the other team's: the Hawks' own red beside the Bulls' pictures, which are red too (8% of matchups, Dec 30 2026).
 * There a team takes a color of its own pictures instead, what stands behind its players or their jersey, whichever pair is clear with the least changed.
 */
export function inksOf(g: { home: Pick<Side, "id" | "short" | "color" | "alt">; away: Pick<Side, "id" | "short" | "color" | "alt"> }): { home: string; away: string } {
  const own = inks({ short: g.home.short, color: g.home.color, alt: g.home.alt }, { short: g.away.short, color: g.away.color, alt: g.away.alt }), [h, a] = [g.home, g.away].map((t) => POSTER_COLORS[t.id]?.map((c) => readable(c)));
  if (!h || !a) return own;
  const near = (x: string, y: string) => apart(x, y) < 90, taken = (line: string, mine: string[], theirs: string[]) => near(line, theirs[0]) && apart(line, mine[0]) > apart(line, theirs[0]), clear = (k: typeof own) => !near(k.home, k.away) && !taken(k.home, h, a) && !taken(k.away, a, h);
  if (clear(own)) return own;
  const H = [readable(g.home.color), ...h], A = [readable(g.away.color), ...a], pairs = H.flatMap((home, i) => A.map((away, j) => ({ home, away, n: i * 1.1 + j }))).sort((x, y) => x.n - y.n), k = pairs.find(clear);
  return k ? { home: k.home, away: k.away } : own;
}
/** Seconds in the whole game, so a live line stops partway across and overtime still fits. */
export const wholeGame = (last: number) => (last <= 2880 ? 2880 : 2880 + 300 * Math.ceil((last - 2880) / 300));

/** Points each side of a lead graph always shows, in every list and on a game's page. A game whose lead passed it stretches that side to fit. In 467 games of 2026-27, 39% passed it at some point. */
export const LEAD_SPAN = 20;
type G = Pick<LiveGame, "id" | "state" | "home" | "away">;
/** The lead over time in a finished game's row. Nothing when ESPN sent no plays. A game in progress is drawn on its own page only (`gameChart` in src/live.ts). */
export function rowLine(g: G & Pick<LiveGame, "why">, height: number): string {
  const d: Pt[] = g.why?.diff.map((q) => [q.x, q.y]) ?? [], ink = inksOf(g), t = (s: "home" | "away") => ({ short: g[s].short, color: ink[s] });
  return d.length < 2 ? "" : gameLine(d, { id: `r${g.id}`, home: t("home"), away: t("away"), height, span: LEAD_SPAN, steps: true, end: wholeGame(d[d.length - 1][0]), live: false, label: lineLabel(d, nick(g.home), nick(g.away)) });
}
export const ROWS_CSS = `.w{display:flex;align-items:center;gap:8px;font-size:18px;letter-spacing:-.01em;line-height:1.4;white-space:nowrap}.w b{font-weight:600}.w small{color:var(--mut);font-size:14px;letter-spacing:0}.w strong{margin-left:auto;font-weight:700;font-size:22px;line-height:1.2}.lo{color:var(--mut);font-weight:500!important}
.gl{display:block;position:relative;width:100%;color:var(--fg)}.gl svg{display:block;background:var(--pale)}.now{position:absolute;width:14px;height:14px;margin:-7px;border-radius:50%;border:2.5px solid #fff;box-shadow:0 0 0 1px rgba(12,18,32,.25)}
@media(max-width:350px){.w{font-size:16px;gap:7px}}`;
