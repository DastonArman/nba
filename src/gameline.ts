/**
 * One game drawn as its line: the site's signature picture (Daston's pick "The line", Dec 27 2026). Up is always the visiting team and down the home team, the order their names are stacked in (his ask, Dec 28 2026).
 * The same drawing is used small in a list of games and large on a game's own page, so a tap can grow one into the other.
 * Pure: points in, HTML out. The numbers come from the game report or the live game, never from here.
 */
import { esc } from "./ui";

/** [seconds of game clock, home minus away]. For win chance, home's chance in points above or below 50. */
export type Pt = [number, number];
export interface LineTeam { short: string; color: string; alt?: string }
export interface LineOpts {
  /** Unique on the page: names the clip shapes. */
  id: string; home: LineTeam; away: LineTeam; height: number;
  /** The least each side of the middle shows, the same for every game, so a close game looks flat beside one with big swings. A side grows only when the line passes it, so nothing is ever cut off (his asks, Dec 28 2026). */
  span: number;
  /** A score holds until the next basket; win chance moves between readings. */
  steps?: boolean;
  /** Seconds in the whole game: 2880, plus 300 for each overtime. */
  end?: number;
  live?: boolean; label: string; style?: "line" | "fill";
}

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (v: number[]) => "#" + v.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("");
const lum = (h: string) => rgb(h).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
export const onWhite = (h: string) => 1.05 / (lum(h) + 0.05);
/** A pale team color, darkened just until a thin line of it reads on white (3 to 1). */
export function readable(h: string, contrast = 3): string { let v = rgb(h); while (onWhite(hex(v)) < contrast) v = v.map((x) => x * 0.95); return hex(v); }
export const apart = (a: string, b: string) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
/** Two teams in nearly the same color: the visitor wears its second one, or near-black or gray when that is missing (games saved before Dec 27 2026) or no easier to tell apart. */
export function inks(home: LineTeam, away: LineTeam): { home: string; away: string } {
  const h = readable(home.color), a = readable(away.color); if (apart(h, a) >= 90) return { home: h, away: a };
  return { home: h, away: [...(away.alt ? [readable(away.alt)] : []), "#0c1220", "#7a8496"].find((c) => apart(h, c) >= 90) ?? a };
}
/** Small lines keep one reading every 48 seconds, and always the last one, so they end on the real score. */
export function thin(p: Pt[], every = 48): Pt[] {
  const last = p[p.length - 1], out: Pt[] = [];
  for (let t = p[0][0], i = 0; t < last[0]; t += every) { while (i + 1 < p.length && p[i + 1][0] <= t) i++; out.push([t, p[i][1]]); }
  return [...out, last];
}

const W = 400;
export function gameLine(points: Pt[], o: LineOpts): string {
  if (points.length < 2) return "";
  const big = o.height > 90, p = (big ? points : thin(points)).map(([t, v]): Pt => [t, -v]), last = p[p.length - 1], end = Math.max(o.end ?? 2880, last[0]);
  const c = inks(o.home, o.away), vs = p.map((q) => q[1]), hi = Math.max(o.span, ...vs), lo = Math.min(-o.span, ...vs);
  const pad = big ? 10 : 3, y = (v: number) => pad + ((hi - v) * (o.height - 2 * pad)) / (hi - lo), x = (t: number) => (t / end) * W * 0.985, mid = y(0), n = (v: number) => v.toFixed(1);
  let d = `M${n(x(p[0][0]))} ${n(y(p[0][1]))}`;
  for (const [t, v] of p.slice(1)) d += o.steps === false ? `L${n(x(t))} ${n(y(v))}` : `H${n(x(t))}V${n(y(v))}`;
  const fill = o.style === "fill", shut = `V${n(mid)}H${n(x(p[0][0]))}Z`, half = (k: "u" | "d", ink: string) => `<g clip-path="url(#${esc(o.id)}${k})"><path d="${d}${shut}" fill="${ink}"${fill ? "" : ` opacity=".1"`}/>${fill ? "" : `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${big ? 2.6 : 1.9}" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`}</g>`;
  return `<span class="gl" style="height:${o.height}px"><svg viewBox="0 0 ${W} ${o.height}" width="100%" height="${o.height}" preserveAspectRatio="none" role="img" aria-label="${esc(o.label)}"><defs><clipPath id="${esc(o.id)}u"><rect width="${W}" height="${n(mid)}"/></clipPath><clipPath id="${esc(o.id)}d"><rect y="${n(mid)}" width="${W}" height="${n(o.height - mid)}"/></clipPath></defs>${half("u", c.away)}${half("d", c.home)}<path d="M0 ${n(mid)}H${W}" stroke="currentColor" stroke-opacity=".2" vector-effect="non-scaling-stroke"/></svg>${o.live ? `<i class="now" style="left:${((x(last[0]) / W) * 100).toFixed(2)}%;top:${n(y(last[1]))}px;background:${last[1] > 0 ? c.away : c.home}"></i>` : ""}</span>`;
}
/** What the line says in words, for a screen reader. */
export function lineLabel(points: Pt[], home: string, away: string): string {
  if (points.length < 2) return "";
  const last = points[points.length - 1][1], top = Math.max(...points.map((q) => q[1])), low = -Math.min(...points.map((q) => q[1])), led = (t: string, v: number) => (v > 0 ? `${t} led by as many as ${v}.` : `${t} never led.`);
  return `${last ? `${last > 0 ? home : away} by ${Math.abs(last)}.` : "Tied."} ${led(home, top)} ${led(away, low)}`;
}
