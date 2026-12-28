/** A game as one tappable row: both teams and, once it has started, its line. Every list of games on the site is made of these. The home team is always the bottom name, as on any US scoreboard (his ask, Dec 28 2026), and down is home on the line. */
import { esc, teamDot } from "./ui";
import { gameLine, inks, lineLabel, type Pt } from "./gameline";
import type { LiveGame, Side } from "./live";

const NICK: Record<string, string> = { Timberwolves: "Wolves", "Trail Blazers": "Blazers", Cavaliers: "Cavs", Mavericks: "Mavs" };
/** The team name fans say, short enough for a phone. */
export const nick = (t: Pick<Side, "short">) => NICK[t.short] ?? t.short;
export const inksOf = (g: Pick<LiveGame, "home" | "away">) => inks({ short: g.home.short, color: g.home.color, alt: g.home.alt }, { short: g.away.short, color: g.away.color, alt: g.away.alt });
/** Seconds in the whole game, so a live line stops partway across and overtime still fits. */
export const wholeGame = (last: number) => (last <= 2880 ? 2880 : 2880 + 300 * Math.ceil((last - 2880) / 300));

/** Points each side of a lead graph always shows, in every list and on a game's page. A game whose lead passed it stretches that side to fit. In 467 games of 2026-27, 39% passed it at some point. */
export const LEAD_SPAN = 20;
type G = Pick<LiveGame, "id" | "state" | "home" | "away">;
export function names(g: G): string {
  const c = inksOf(g), on = g.state !== "pre";
  const one = (s: "home" | "away") => `<span class="w">${teamDot(c[s])}<b>${esc(nick(g[s]))}</b>${on ? `<strong${g[s].score < g[s === "home" ? "away" : "home"].score ? ' class="lo"' : ""}>${g[s].score}</strong>` : `<small>${esc(g[s].record)}</small>`}</span>`;
  return `<span class="tw">${one("away")}${one("home")}</span>`;
}
/** The lead over time in a finished game's row. Nothing when ESPN sent no plays. A game in progress is drawn on its own page only (`gameChart` in src/live.ts). */
export function rowLine(g: G & Pick<LiveGame, "why">, height: number): string {
  const d: Pt[] = g.why?.diff.map((q) => [q.x, q.y]) ?? [], t = (s: "home" | "away") => ({ short: g[s].short, color: g[s].color, alt: g[s].alt });
  return d.length < 2 ? "" : gameLine(d, { id: `r${g.id}`, home: t("home"), away: t("away"), height, span: LEAD_SPAN, steps: true, end: wholeGame(d[d.length - 1][0]), live: false, label: lineLabel(d, nick(g.home), nick(g.away)) });
}
export const resultRow = (g: G & Pick<LiveGame, "why">, href: string, under: string, note = "", mark = "") =>
  `<a class="f" href="${href}">${names(g)}<span class="ln">${rowLine(g, 58)}</span>${note || under ? `<span class="y">${note ? `<b>${esc(note)}</b> ` : ""}${under}</span>` : ""}${mark}</a>`;

export const ROWS_CSS = `.tw{display:grid;gap:3px;min-width:0}.w{display:flex;align-items:center;gap:8px;font-size:17px;letter-spacing:-.01em;line-height:1.4;white-space:nowrap}.w b{font-weight:600}.w small{color:var(--mut);font-size:14px;letter-spacing:0}.w strong{margin-left:auto;font-weight:700;font-size:20px;line-height:1.2}.lo{color:var(--mut);font-weight:500!important}
.gl{display:block;position:relative;width:100%;color:var(--fg)}.gl svg{display:block;background:var(--pale)}.now{position:absolute;width:14px;height:14px;margin:-7px;border-radius:50%;border:2.5px solid #fff;box-shadow:0 0 0 1px rgba(12,18,32,.25)}
.ln{min-width:0}
.f{display:grid;grid-template-columns:142px minmax(0,1fr);gap:7px 16px;align-items:center;padding:14px 0;border-top:1px solid var(--line);text-decoration:none}.f:first-of-type{border-top:0}.f .gl svg{border-radius:7px}.f .y{grid-column:1/-1;font-size:15px;line-height:1.38;color:var(--body)}.f .y b{color:var(--fg);font-weight:600}
a.f:active,a.nx:active{opacity:.55}
@media(max-width:350px){.f{grid-template-columns:130px minmax(0,1fr);gap:7px 12px}.w{font-size:16px;gap:7px}}`;
