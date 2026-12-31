/**
 * What a game's page opens with once the game is over: the same story its tile on home told, grown into a poster, and under the lead graph the moments that tell the game, numbered on both.
 * His picks "1. The poster opens it", Dec 30 2026, after "I just don't want the poster disconnected from how the postgame page reads or emphasizes", and "1. Numbered moments" the same night, after
 * "effectively making the game into a narrative to simply understand". It works out nothing another file owns: the story is `storyOf` (src/nightstories.ts), the moments are `momentsOf` (src/moments.ts).
 * The words on the poster and its picture are always about the same man, and he always has a moment when he has one to show.
 */
import type { LiveGame, PlayerLine } from "./live";
import type { GameMen } from "./gamemen";
import { leadOf, momentsOf, type GameMoment } from "./moments";
import { goFace } from "./nametap";
import { storyOf } from "./nightstories";
import { cutout, hasPoster, heroColors, looks, poster, standing } from "./playerart";
import { inksOf, nick } from "./rows";
import { typo } from "./ui";

type S = "home" | "away";
const other = (s: S): S => (s === "home" ? "away" : "home");
export interface Final { man: PlayerLine; head: string; line: string; moments: GameMoment[] }

/** How a game without a story went, in one headline: it only says what the lead did. */
function plainHead(g: LiveGame, W: S): string {
  const w = nick(g[W]), l = nick(g[other(W)]), by = Math.abs(g.home.score - g.away.score), sg = W === "home" ? 1 : -1, d = (g.why?.diff ?? []).map((q) => ({ t: q.x, m: q.y * sg })), late = d.filter((q) => q.t >= 2160), low = Math.min(by, ...late.map((q) => q.m)), up = Math.max(0, ...d.map((q) => q.m)), down = Math.max(0, ...d.map((q) => -q.m));
  if (down >= 10) return `${w} won from ${down} down`;
  if (g.period > 4) return `${w} won it in ${g.period > 5 ? `${g.period - 4} overtimes` : "overtime"}`;
  if (by >= 20) return `${w} won by ${by}`;
  if (low > 0 && up >= 10 && low <= 6 && by <= 12) return `${w} held off the ${l}`;
  if (by <= 5) return `${w} edged the ${l}`;
  if (low <= 5 && by >= 9) return `${w} pulled away from the ${l} late`;
  return `${w} beat the ${l} by ${by}`;
}
/** His night in one line. `named` = the headline already says his name and his points. */
function manLine(g: LiveGame, p: PlayerLine, named: boolean): string {
  const nm = named ? "" : p.name, big = [p.reb >= 10 ? `${p.reb} rebounds` : "", p.ast >= 10 ? `${p.ast} assists` : ""].filter(Boolean);
  const q = new Map<number, number>(); for (const [t, , , who, pts] of g.made ?? []) if (who === p.id && t <= 2880) { const k = Math.max(1, Math.ceil(t / 720)); q.set(k, (q.get(k) ?? 0) + pts); }
  const best = [...q].sort((a, b) => b[1] - a[1])[0], shots = p.fga ? `${p.fgm} of ${p.fga} shots` : "";
  if (named) return big.length ? big.join(" and ") : best && best[1] >= 14 ? `${best[1]} of them in the ${["1st", "2nd", "3rd", "4th"][best[0] - 1]} quarter` : shots ? `He made ${shots}` : "";
  if (big.length) return `${nm} had ${[`${p.pts} points`, ...big].join(", ").replace(/, ([^,]*)$/, " and $1")}`;
  if (best && best[1] >= 12 && best[1] >= p.pts * 0.45) return `${nm} scored ${best[1]} of his ${p.pts} in the ${["1st", "2nd", "3rd", "4th"][best[0] - 1]}`;
  return `${nm} scored ${p.pts}${p.fga >= 8 && p.fgm / p.fga >= 0.5 ? ` on ${shots}` : ""}`;
}
/** Null for a game that isn't over, or has no box score. */
export function finalOf(g: LiveGame, expected?: number): Final | null {
  if (g.state !== "post" || g.home.score === g.away.score) return null;
  const s = storyOf(g, expected), id = s?.man ?? leadOf(g), man = g.players.find((p) => p.id === id); if (!man) return null;
  const W: S = g.home.score > g.away.score ? "home" : "away", head = s?.short ?? plainHead(g, W), named = head.includes(man.name), by = Math.abs(g.home.score - g.away.score);
  return { man, head, line: named && man.side !== W ? `The ${nick(g[man.side])} still lost by ${by}` : manLine(g, man, named), moments: momentsOf(g, man.id) };
}

/** "39-point" and "triple-double" never break at the hyphen. */
const hold = (t: string) => typo(t).replace(/(?<=\d|triple)-(?=\w)/g, "\u2011");
export function finalPoster(f: Final, g: LiveGame, men: GameMen): string {
  const team = g[f.man.side].id, c = heroColors(team), pid = men[f.man.id]?.pid ?? null, art = hasPoster(pid) ? standing(pid, c.jersey, 212) : "";
  return `<div class="fp" style="background:${c.back};color:${c.ink}"><div><b>${hold(f.head)}</b>${f.line ? `<p>${hold(f.line)}</p>` : ""}</div><i${looks(pid) === "right" ? ` class="turn"` : ""}>${art ? goFace(pid, art) : cutout({ pid: null }, c.jersey, 170)}</i></div>`;
}
/** "How it went": one row a moment, in order, each with the number it has on the graph. */
export function momentRows(f: Final, g: LiveGame, men: GameMen): string {
  if (!f.moments.length) return "";
  const ink = inksOf(g), lo = (n: number, m: number) => `<span${n < m ? ` class="lo"` : ""}>${n}</span>`;
  return `<div class="sec">How it went</div>${f.moments.map((m, i) => { const pid = men[m.man]?.pid ?? null; return `<div class="hr rr bt">${goFace(hasPoster(pid) ? pid : null, poster({ pid: hasPoster(pid) ? pid : null, team: g[m.side].id }, 48, true, true))}<span><b><em class="no" style="background:${ink[m.side]}">${i + 1}</em>${typo(m.head)}</b><small>${typo(m.line)}</small></span><strong>${lo(m.away, m.home)}\u2011${lo(m.home, m.away)}<small>${m.when}</small></strong></div>`; }).join("")}`;
}
/** Where the numbers stand on the lead graph: a dot on the line at the moment, the number beside it on a short stem, a longer one where two moments are close. `x` in % of the width, the rest in px. */
export function markSpots(l: { x: number; y: number; up: boolean }[], H: number): { x: number; y: number; top: number }[] {
  const at = l.map((q) => ({ ...q, x: Math.min(96.5, Math.max(3.5, q.x)) })), out: { x: number; y: number; top: number }[] = [], WIDE = 2.84; // px in 1% of the narrowest phone's graph
  for (const q of at) {
    const s = q.up ? -1 : 1, tries = [27, -27, 50, -50, 73, -73].map((d) => q.y + s * d).filter((t) => t >= 12 && t <= H - 12), far = (t: number, p: { x: number }, y: number) => Math.hypot((p.x - q.x) * WIDE, y - t);
    const free = tries.find((t) => out.every((o) => far(t, o, o.top) >= 25) && at.every((o) => o === q || far(t, o, o.y) >= 16)) ?? tries.find((t) => out.every((o) => far(t, o, o.top) >= 24)) ?? tries[0] ?? q.y;
    out.push({ x: q.x, y: q.y, top: free });
  }
  return out;
}
export const markHtml = (s: { x: number; y: number; top: number }[], ink: string[]) => s.map((q, i) => { const at = (cls: string, css: string, t = "") => `<span class="${cls}" style="background:${ink[i]};left:${q.x.toFixed(2)}%;${css}">${t}</span>`; return at("mk st", `top:${Math.min(q.y, q.top).toFixed(1)}px;height:${Math.abs(q.y - q.top).toFixed(1)}px`) + at("mk pt", `top:${q.y.toFixed(1)}px`) + at("mk", `top:${q.top.toFixed(1)}px`, String(i + 1)); }).join("");
