/**
 * "What to watch in the last minutes", on the Game tab in the same spot as the halftime part (src/halftime.ts), only while a game is close at the end: each team's top scorer of the 4th quarter, and who is one foul from being out.
 * His pick "1. What to watch" (Dec 31 2026), over the last four scores and over timeouts and fouls.
 * Rules, never a model. "Close at the end" is home's own call (`nowOf`: within 5 with 5 minutes left, and it stays until the lead passes 8), so a game under Close late there always has this part, and overtime does too.
 * A scorer needs 6 points since the 4th began (`HOT`) and 4 of 10 on his shots: "is hot" has to be true. His points here are the 4th's and the number says so, or it reads as his night. Three rows at most, every man in one row only. Counts are in the test's comment.
 */
import type { LiveGame, PlayerLine } from "./live";
import type { Ev } from "./livewhy";
import type { GameMen } from "./gamemen";
import { nowOf } from "./gamenow";
import { goFace, pageButtons } from "./nametap";
import { poster } from "./playerart";
import { nick } from "./rows";
import { esc, opens, typo } from "./ui";

const HOT = 6, GOOD = 0.4, LAST = 5, REGULAR = 20;
/** What each man has done since the 4th quarter began, from the plays. */
export type Since4 = Record<string, { pts: number; fgm: number; fga: number }>;
export function since4(evs: Ev[]): Since4 {
  const out: Since4 = {};
  for (const e of evs) if (e.period >= 4 && e.who && (e.k === "three" || e.k === "rim" || e.k === "mid" || e.k === "ft")) { const p = (out[e.who] ??= { pts: 0, fgm: 0, fga: 0 }); p.pts += e.pts; if (e.k !== "ft") { p.fga++; if (e.made) p.fgm++; } }
  return out;
}

export interface Last { scorers: PlayerLine[]; /** one foul from out, who plays most first; a scorer's own fouls stand on his line */ fouls: PlayerLine[] }
export function lastMinutes(g: LiveGame, men: GameMen): Last {
  const none = { scorers: [], fouls: [] }; if (g.state !== "in" || g.period < 4 || !g.late || !g.why || nowOf(g, g.why.diff, null).hot !== 2) return none;
  const by = g.late, start = new Set(g.rot?.rows.filter((r) => r.start).map((r) => r.id)), mpg = (p: PlayerLine) => men[p.id]?.mpg ?? 0;
  const scorers = (["away", "home"] as const).flatMap((s) => g.players.filter((p) => { const q = by[p.id]; return p.side === s && p.pf < 6 && q && q.pts >= HOT && (!q.fga || q.fgm / q.fga >= GOOD); }).sort((a, b) => by[b.id]!.pts - by[a.id]!.pts || b.pts - a.pts).slice(0, 1)).sort((a, b) => by[b.id]!.pts - by[a.id]!.pts);
  return { scorers, fouls: g.players.filter((p) => p.pf === LAST && !scorers.includes(p) && (start.has(p.id) || mpg(p) >= REGULAR)).sort((a, b) => mpg(b) - mpg(a) || b.pts - a.pts) };
}
/** Whose fouls it says, so the reasons leave them out. */
export const lastFouls = (g: LiveGame, men: GameMen) => { const l = lastMinutes(g, men); return [...l.fouls, ...l.scorers.filter((p) => p.pf === LAST)].map((p) => p.id); };

export function lastPart(g: LiveGame, men: GameMen): string {
  const { scorers, fouls } = lastMinutes(g, men); if (!scorers.length && !fouls.length) return "";
  const pid = (p: PlayerLine) => men[p.id]?.pid ?? null, face = (p: PlayerLine) => goFace(pid(p), poster({ pid: pid(p), team: g[p.side].id }, 48, true, true)), when = g.period > 4 ? "since the 3rd" : "in the 4th", name = (s: "away" | "home") => esc(nick(g[s]));
  const row = (p: PlayerLine, say: string, under: string, num: number, unit: string, card: string, who = [p]) => opens("hr rr", `${face(p)}<span><b>${typo(say)}</b><small>${under}</small></span><strong>${num}<small>${unit}</small></strong>`, typo(say), card + pageButtons(who));
  const night = (p: PlayerLine) => `${p.pts} point${p.pts === 1 ? "" : "s"} on ${p.fgm} of ${p.fga} shooting`;
  return `<div class="sec">What to watch in the last minutes</div>${scorers.map((p) => { const q = g.late![p.id]!, shot = q.fga ? `<span class="nb">${q.fgm} of ${q.fga}</span> shooting` : "all from free throws", last = p.pf === LAST; return row(p, `${p.name} is hot`, last ? `${name(p.side)}, but has 5 fouls` : `${name(p.side)}, ${shot}`, q.pts, g.period > 4 ? "pts since 3rd" : "pts in 4th", `<p>He has ${q.pts} points ${when}, ${q.fga ? `on ${shot}` : shot}. For the game he has ${night(p)}.${last ? " He also has 5 fouls, and a sixth ends his night." : ""}</p>`); }).join("")}${fouls.slice(0, 3 - scorers.length).map((p) => {
    const more = fouls.filter((x) => x !== p); return row(p, `${p.name} could foul out`, `${name(p.side)}, has ${p.pts} point${p.pts === 1 ? "" : "s"}`, p.pf, "fouls", `<p>${esc(p.name)} has 5 fouls, and a sixth ends his night. He has ${night(p)}.</p>${fouls.length > 3 - scorers.length && more.length ? `<p>${more.map((x) => esc(x.name)).join(" and ")} ${more.length > 1 ? "have" : "has"} 5 too.</p>` : ""}`, [p]);
  }).join("")}`;
}
