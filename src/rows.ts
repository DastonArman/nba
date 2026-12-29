/** What every list of games shares: a team's short name, its color, and the line of the lead. The row itself, both teams with their stars, is `bothTeams` in src/gamelist.ts. */
import { gameLine, inks, lineLabel, type Pt } from "./gameline";
import type { LiveGame, Side } from "./live";

const NICK: Record<string, string> = { Timberwolves: "Wolves", "Trail Blazers": "Blazers", Cavaliers: "Cavs", Mavericks: "Mavs" };
/** The team name fans say, short enough for a phone. */
export const nick = (t: Pick<Side, "short">) => NICK[t.short] ?? t.short;
/** The same from a team's full name: "Portland Trail Blazers" is the Blazers. */
export const teamNick = (club: string) => nick({ short: club.replace(/^.* (?=Trail Blazers$)|^.* (?!Blazers)/, "") });
export const inksOf = (g: Pick<LiveGame, "home" | "away">) => inks({ short: g.home.short, color: g.home.color, alt: g.home.alt }, { short: g.away.short, color: g.away.color, alt: g.away.alt });
/** Seconds in the whole game, so a live line stops partway across and overtime still fits. */
export const wholeGame = (last: number) => (last <= 2880 ? 2880 : 2880 + 300 * Math.ceil((last - 2880) / 300));

/** Points each side of a lead graph always shows, in every list and on a game's page. A game whose lead passed it stretches that side to fit. In 467 games of 2026-27, 39% passed it at some point. */
export const LEAD_SPAN = 20;
type G = Pick<LiveGame, "id" | "state" | "home" | "away">;
/** The lead over time in a finished game's row. Nothing when ESPN sent no plays. A game in progress is drawn on its own page only (`gameChart` in src/live.ts). */
export function rowLine(g: G & Pick<LiveGame, "why">, height: number): string {
  const d: Pt[] = g.why?.diff.map((q) => [q.x, q.y]) ?? [], t = (s: "home" | "away") => ({ short: g[s].short, color: g[s].color, alt: g[s].alt });
  return d.length < 2 ? "" : gameLine(d, { id: `r${g.id}`, home: t("home"), away: t("away"), height, span: LEAD_SPAN, steps: true, end: wholeGame(d[d.length - 1][0]), live: false, label: lineLabel(d, nick(g.home), nick(g.away)) });
}
export const ROWS_CSS = `.w{display:flex;align-items:center;gap:8px;font-size:18px;letter-spacing:-.01em;line-height:1.4;white-space:nowrap}.w b{font-weight:600}.w small{color:var(--mut);font-size:14px;letter-spacing:0}.w strong{margin-left:auto;font-weight:700;font-size:22px;line-height:1.2}.lo{color:var(--mut);font-weight:500!important}
.gl{display:block;position:relative;width:100%;color:var(--fg)}.gl svg{display:block;background:var(--pale)}.now{position:absolute;width:14px;height:14px;margin:-7px;border-radius:50%;border:2.5px solid #fff;box-shadow:0 0 0 1px rgba(12,18,32,.25)}
@media(max-width:350px){.w{font-size:16px;gap:7px}}`;
