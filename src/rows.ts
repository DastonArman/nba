/** A game as one tappable row: both teams and, once it has started, its line. Every list of games on the site is made of these. Home is always the top name, because up is home on the line. */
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
  return `<span class="tw">${one("home")}${one("away")}</span>`;
}
/** The line a row shows. Finished: the margin. Live: the win chance and the margin, one at a time, picked by the switch beside On now (`[data-chart]`, the lead first; Daston, Dec 27 2026). A live line always says what it is, with the team and the number: he took an unlabeled one for the score. Nothing when ESPN sent no plays. */
export function rowLine(g: G & Pick<LiveGame, "why">, height: number): string {
  const live = g.state === "in", d: Pt[] = g.why?.diff.map((q) => [q.x, q.y]) ?? [], w: Pt[] = live ? g.why?.line.map((q) => [q.x, q.p * 100 - 50]) ?? [] : [];
  const t = (s: "home" | "away") => ({ short: g[s].short, color: g[s].color, alt: g[s].alt }), draw = (k: string, pts: Pt[], wp: boolean, label: string) => gameLine(pts, { id: `${k}${g.id}`, home: t("home"), away: t("away"), height, span: wp ? 50 : LEAD_SPAN, steps: !wp, end: wholeGame(pts[pts.length - 1][0]), live, label });
  if (!live) return d.length < 2 ? "" : draw("r", d, false, lineLabel(d, nick(g.home), nick(g.away)));
  const now = w.length ? w[w.length - 1][1] : 0, by = g.home.score - g.away.score, m: Pt[] = d.length < 2 ? [] : [...d.slice(0, -1), [d[d.length - 1][0], by]]; // the lead ends on the score printed beside it, even when the play list is a basket behind
  const pct = `${nick(now >= 0 ? g.home : g.away)} ${Math.round(50 + Math.abs(now))}%`, lead = by ? `${nick(by > 0 ? g.home : g.away)} by ${Math.abs(by)}` : "";
  const both = w.length > 1 && m.length > 1, big = height > 90, part = (cls: string, words: string, line: string) => `<span class="lc${both ? cls : ""}"><span class="lt">${esc(words)}</span>${line}</span>`;
  return (w.length > 1 ? part(" vw", big ? `Chance to win: ${pct}` : `${pct} to win`, draw("w", w, true, `${pct} to win`)) : "") + (m.length > 1 ? part(" vm", lead ? (big ? `Lead: ${lead}` : lead) : "Tied", draw("m", m, false, lineLabel(m, nick(g.home), nick(g.away)))) : "");
}
/** Whether a row has both lines, so there is something to switch between. */
export const twoLines = (g: Pick<LiveGame, "why">) => (g.why?.line.length ?? 0) > 1 && (g.why?.diff.length ?? 0) > 1;
export const resultRow = (g: G & Pick<LiveGame, "why">, href: string, under: string, note = "") =>
  `<a class="f" href="${href}">${names(g)}<span class="ln">${rowLine(g, 58)}</span>${note || under ? `<span class="y">${note ? `<b>${esc(note)}</b> ` : ""}${under}</span>` : ""}</a>`;

export const ROWS_CSS = `.tw{display:grid;gap:3px;min-width:0}.w{display:flex;align-items:center;gap:8px;font-size:17px;letter-spacing:-.01em;line-height:1.4;white-space:nowrap}.w b{font-weight:600}.w small{color:var(--mut);font-size:14px;letter-spacing:0}.w strong{margin-left:auto;font-weight:700;font-size:20px;line-height:1.2}.lo{color:var(--mut);font-weight:500!important}
.gl{display:block;position:relative;width:100%;color:var(--fg)}.gl svg{display:block;background:var(--pale)}.now{position:absolute;width:14px;height:14px;margin:-7px;border-radius:50%;border:2.5px solid #fff;box-shadow:0 0 0 1px rgba(12,18,32,.25)}
.ln{min-width:0}.lc{display:block}.lt{display:block;font-size:14px;font-weight:600;line-height:1.35;white-space:nowrap;padding-bottom:4px}
.f{display:grid;grid-template-columns:142px minmax(0,1fr);gap:7px 16px;align-items:center;padding:14px 0;border-top:1px solid var(--line);text-decoration:none}.f:first-of-type{border-top:0}.f .gl svg{border-radius:7px}.f .y{grid-column:1/-1;font-size:15px;line-height:1.38;color:var(--body)}.f .y b{color:var(--fg);font-weight:600}
a.f:active,a.lg:active,a.nx:active{opacity:.55}
@media(max-width:350px){.f{grid-template-columns:130px minmax(0,1fr);gap:7px 12px}.w{font-size:16px;gap:7px}}`;
