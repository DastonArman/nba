/**
 * The house charts: one drawing for each question a chart answers, used everywhere that question comes up. Pure: numbers in, HTML out.
 *
 * `leagueStrip`: where one team stands among all 30. Daston chose it over seven rounds on Dec 27 2026 ("This is great now!"). What each round settled:
 *  - Every team is a dot on a true scale, numbers rising to the right. Only the subject is flagged and in its color.
 *  - Outliers (more than 1.5 standard deviations from average, always at least the first and last) are dark and named under their end on one line, in the order of
 *    the dots, the most extreme in bold at the outside edge. Teams tied there are all bold.
 *  - A bracket joins a group, never a single team. One number at each end: the lowest and the highest, not a range.
 *  - The average is a small tick. When the subject stands alone at an end, nothing repeats it underneath.
 *
 * `trendChart`: how one team or player has changed, a dot per game under the average of the last 10, or one point per season. Daston chose it over three rounds the
 * same day (every game, lines across, then "1 and 2" of five small changes):
 *  - Light lines across at round numbers, months along the bottom, no vertical line.
 *  - The latest number and the league average sit past the right edge, off the dots. An open circle and its number show where the line started.
 *  - The scale is never tighter than `span`, so a steady team looks steady. More than two weeks away is a dotted stretch that says how long.
 *
 * `shotChart`: where a player shoots from and how well, a shot chart in Kirk Goldsberry's style over a table of percentiles. Daston chose it over eight rounds the
 * same day. What they settled:
 *  - A bigger hexagon is more shots, a warmer one more points per shot than the league from that spot. Fouls count. Spots with one shot are left out.
 *  - Percentiles among all players lead, the plain numbers are small. A bar grows from the middle player to a small dot, its number above.
 *  - A percentile's dot has one of five soft colors, whatever the stat (`percentColor`). Where lower is better, turn the percentile around: 100 is always best.
 *
 * `seasonDots`: one stat of one game against his other games (part of his picks "His season", Dec 28 2026, and "2 + 3" of the next round, Dec 30). A gray dot per earlier game, more of the stat
 * further right, the big dot in the team's color is this one. The scale is the player's own.
 *
 * A finger on any of them is src/touch.ts.
 *
 * Say the stat, the season and the last day counted, and which way is better in the line above the chart: the caller writes it.
 */
import { CUTS, levelOf, namesOf, pctWord, type End } from "./levels";
import { esc, opens, tapNote } from "./ui";
import { readable } from "./gameline";
import type { ShotMap } from "../stats/src/shotmap";

export interface Strip { /** short team names with their values, any order */ rows: [name: string, value: number][]; me: string; color?: string | null; pct?: boolean; /** a plus sign above zero */ signed?: boolean; /** read out before the numbers: "Points allowed per 100 possessions" */ label: string }

/** Letter widths in the site's font, in hundredths of the text size (measured in Chromium, Dec 27 2026), so labels are placed without a browser. Digits are all one width (tabular). */
const LETTERS = " %+,-.ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz−";
const WIDTHS: Record<number, number[]> = Object.fromEntries(Object.entries({
  400: "19 76 66 22 33 22 73 67 74 74 60 58 80 74 25 64 69 56 90 74 85 64 85 69 68 62 72 71 105 67 65 61 55 63 54 63 60 38 63 58 21 21 55 21 92 58 61 63 63 36 51 39 58 54 77 51 54 49 66",
  600: "19 79 66 25 34 25 76 67 75 75 61 59 81 75 27 66 72 57 91 75 86 65 86 70 69 64 73 74 106 70 69 63 57 64 56 64 61 40 64 59 24 24 58 24 92 59 63 64 64 39 53 41 59 57 81 55 57 51 66",
  700: "19 80 66 26 34 26 77 67 75 75 62 59 81 75 28 68 74 58 92 76 86 66 86 71 70 65 74 76 107 72 71 64 57 65 57 65 61 41 65 60 25 25 60 25 92 60 64 65 65 40 54 42 60 59 83 57 59 52 66",
}).map(([w, s]) => [w, s.split(" ").map(Number)]));
export const textWidth = (s: string, size: number, weight: 400 | 600 | 700 = 400) => ([...s].reduce((n, c) => n + (WIDTHS[weight][LETTERS.indexOf(c)] ?? 67), 0) * size) / 100;

/** Drawn once for each of these widths and the closest one that fits is shown, so letters never shrink below 14 px and no script is needed. Between two sizes a drawing grows by a tenth at most. */
export const STRIP_WIDTHS = [280, 304, 330, 360, 392, 428, 468, 512];
const R = 6.5, GAP = 14; // dot radius; the least room between the two lists of names

const show = (s: Strip, v: number) => { const t = v.toFixed(1).replace(/^-(?=0\.0$)/, ""); return `${s.signed && +t > 0 ? "+" : ""}${t.replace("-", "−")}${s.pct ? "%" : ""}`; };
type Dot = { name: string; v: number; out: boolean };

function draw(s: Strip, W: number): string {
  const T: Dot[] = s.rows.map(([name, v]) => ({ name, v, out: false })).sort((a, b) => a.v - b.v), lo = T[0], hi = T[T.length - 1], avg = T.reduce((n, t) => n + t.v, 0) / T.length, sd = Math.sqrt(T.reduce((n, t) => n + (t.v - avg) ** 2, 0) / T.length);
  for (const t of T) t.out = t === lo || t === hi || Math.abs(t.v - avg) > 1.5 * sd;
  const me = T.find((t) => t.name === s.me)!, ink = s.color ? readable(s.color) : "#0c1220", X = (v: number) => R + 2 + ((v - lo.v) / (hi.v - lo.v || 1)) * (W - 2 * R - 4), n = (x: number) => String(+x.toFixed(1));
  // outliers settle on the line first, so each group stays together; within a group the subject goes last, on top
  const P: { t: Dot; x: number; y: number }[] = [];
  for (const t of [...T].sort((a, b) => +b.out - +a.out || +(a === me) - +(b === me))) { const x = X(t.v); let y = R; while (P.some((p) => Math.hypot(p.x - x, p.y - y) < 2 * R)) y += 2 * R + 0.5; P.push({ t, x, y }); }
  const base = 32 + R + Math.max(...P.map((p) => p.y)), under = base + 31, text = (x: number, y: number, t: string, o = "") => `<text x="${n(x)}" y="${n(y)}"${o}>${t}</text>`, END = ' text-anchor="end"';
  let g = "", left = 0, right = W;

  /* the two ends: `first` is the most extreme team */
  const ends = [T.filter((t) => t.out && t.v <= avg), T.filter((t) => t.out && t.v > avg).reverse()].map((all) => ({ all, names: [...all], cut: 0 }));
  const bold = (e: (typeof ends)[0], t: Dot) => show(s, t.v) === show(s, e.all[0].v);
  const wide = (e: (typeof ends)[0]) => e.names.reduce((w, t, i) => w + (bold(e, t) ? textWidth(t.name, 15, 600) : textWidth(t.name, 14)) + (i ? textWidth(", ", 14) : 0), 0) + (e.cut ? textWidth(`, +${e.cut}`, 14) : 0);
  while (wide(ends[0]) + wide(ends[1]) + GAP > W) { const e = ends[0].names.length >= ends[1].names.length ? ends[0] : ends[1]; if (e.names.length < 2) break; e.names.pop(); e.cut++; } // too long for a narrow phone: the least extreme fold into "+1"
  ends.forEach((e, side) => {
    if (!e.all.length || (e.all.length === 1 && e.all[0] === me)) return;
    if (e.all.length > 1) { const xs = P.filter((p) => e.all.includes(p.t)).map((p) => p.x), a = Math.min(...xs) - R + 0.75, b = Math.max(...xs) + R - 0.75; g += `<path class="br" d="M${n(a)} ${n(base + 4)}v1a5 5 0 0 0 5 5H${n(b - 5)}a5 5 0 0 0 5-5v-1"/>`; }
    const num = show(s, e.all[0].v), names = [...e.names.map((t) => (bold(e, t) ? `<tspan class="b">${esc(t.name)}</tspan>` : `<tspan class="o">${esc(t.name)}</tspan>`)), ...(e.cut ? [`+${e.cut}`] : [])], w = textWidth(num, 14) + 9;
    if (side) { right = W - w; names.reverse(); } else left = w;
    g += text(side ? W : 0, under, num, side ? END : "") + text(side ? W : 0, under + 20, names.join(", "), side ? END : "");
  });

  const avgText = `avg ${(Math.round(avg) || 0).toString().replace("-", "−")}${s.pct ? "%" : ""}`, half = textWidth(avgText, 14) / 2;
  g += `<path class="br" d="M${n(X(avg))} ${n(base + 4)}v11"/>` + text(Math.max(left + half, Math.min(right - half, X(avg))), under, avgText, ' text-anchor="middle"');
  const flag = `${s.me} ${show(s, me.v)}`, fw = textWidth(flag, 17, 700), my = P.find((p) => p.t === me)!, a = my.x < fw / 2 ? 0 : my.x > W - fw / 2 ? 2 : 1;
  g += `<g class="me"><path d="M${n(my.x)} 24V${n(base - my.y)}" stroke="${ink}" stroke-width="1.5"/>${text([0, my.x, W][a], 18, esc(flag), ` class="f"${["", ' text-anchor="middle"', END][a]}`)}</g>`;
  g += [...P.filter((p) => p !== my), my].map((p) => `<circle cx="${n(p.x)}" cy="${n(base - p.y)}" r="${p.t === me ? R + 1.5 : R}"${p.t === me ? ` style="fill:${ink};stroke-width:1.5"` : p.t.out ? ' class="o"' : ""} data-t="${esc(p.t.name)} ${show(s, p.t.v)}"/>`).join("");
  const H = under + 26;
  return `<svg viewBox="0 0 ${W} ${n(H)}" role="img" aria-label="${esc(`${s.label}: ${s.me} ${show(s, me.v)}. Lowest ${lo.name} ${show(s, lo.v)}, highest ${hi.name} ${show(s, hi.v)}, average ${avgText.slice(4)}.`)}">${g}</svg>`;
}

export const leagueStrip = (s: Strip): string => `<div class="ls">${STRIP_WIDTHS.map((w) => draw(s, w)).join("")}</div>`;

/** Shows the largest drawing that fits. */
export const STRIP_CSS = `.ls{container-type:inline-size;max-width:560px;margin:16px 0 0}.ls svg{display:none;width:100%;overflow:visible}.ls text{font:400 14px Wix,system-ui,sans-serif;font-variant-numeric:tabular-nums;fill:var(--mut)}.ls text.f{font-size:18px;font-weight:700;fill:var(--fg)}.ls .b{font-size:16px;font-weight:600;fill:var(--fg)}.ls tspan.o{fill:var(--body)}.ls .br{fill:none;stroke:var(--mut);stroke-width:1.5;stroke-linecap:round}.ls circle[data-t]{fill:#ccd1d9;stroke:#fff;stroke-width:.5}.ls circle.o{fill:var(--mut)}.ls .ls-o{stroke:var(--fg)!important;stroke-width:2!important}.ls .ls-t .me{visibility:hidden}
${STRIP_WIDTHS.map((w, i) => `@container ${i ? `(min-width:${w}px)` : ""}${i && STRIP_WIDTHS[i + 1] ? " and " : ""}${STRIP_WIDTHS[i + 1] ? `(max-width:${STRIP_WIDTHS[i + 1] - 0.01}px)` : ""}{.ls svg:nth-child(${i + 1}){display:block}}`).join("")}`;


// ---------- a trend ----------
export interface Trend {
  /** in order. `at` is a day (2026-12-26) or, with `seasons`, a season (25-26). The value is mul x n / k, so ten games average the way the season does: makes over attempts, points over possessions */ pts: { at: string; n: number; k?: number }[];
  mul?: number; seasons?: boolean; color?: string | null; pct?: boolean; signed?: boolean; /** decimals on the numbers */ dec?: number; /** the least the scale covers */ span: number;
  /** what it is measured against: one number, or one per season */ ref?: { name: string; v: number | number[]; /** the name says it all ("even") */ bare?: boolean } | null;
  /** read out before the numbers */ label: string;
  /** a team's graph: the value its ten games have to beat for a place in the top 10, and in the top 20 (`thirdsOf` in src/teampage.ts). The line then runs through Top 10, Middle 10 and Bottom 10, best on top, and single games are left out (his pick "1. Top, middle, bottom", Jan 1 2027: nobody knows if 116 points is good) */ thirds?: [top: number, middle: number];
}
/** Games behind each point of the line, and so the fewest a trend needs before it can start. */
export const TREND_OVER = 10;
const AWAY = 14, MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" "), dayOf = (d: string) => Date.parse(`${d}T00:00:00Z`) / 864e5;

export const averageOf = (t: Trend, from: number, to: number) => { const p = t.pts.slice(from, to); return ((t.mul ?? 1) * p.reduce((s, x) => s + x.n, 0)) / p.reduce((s, x) => s + (x.k ?? 1), 0); };
const written = (t: Trend, v: number) => { const s = v.toFixed(t.dec ?? 0).replace(/^-(?=0(\.0+)?$)/, ""); return `${t.signed && +s > 0 ? "+" : ""}${s.replace("-", "−")}${t.pct ? "%" : ""}`; };

/** Each point as a finger reads it: the game's own number and the average up to then, "" where there is none. */
export const trendRead = (t: Trend): [string, string][] => t.pts.map((p, i) => { const v = ((t.mul ?? 1) * p.n) / (p.k ?? 1), a = i >= TREND_OVER - 1 ? averageOf(t, i + 1 - TREND_OVER, i + 1) : NaN; return [Number.isFinite(v) ? written(t, v) : "", Number.isFinite(a) ? written(t, a) : ""]; });
const THIRDS = [["Top 10", "#fcdcc3"], ["Middle 10", "#f1f3f6"], ["Bottom 10", "#dfeaf6"]] as const;
function drawThirds(c: Trend, W: number): string {
  const [a, b] = c.thirds!, up = a >= b ? 1 : -1, n = (x: number) => String(+x.toFixed(1)), ink = c.color ? readable(c.color) : "#0c1220", P = c.pts.flatMap((p, i) => (i < TREND_OVER - 1 ? [] : [{ t: dayOf(p.at), at: p.at, v: averageOf(c, i + 1 - TREND_OVER, i + 1) * up }])).filter((p) => Number.isFinite(p.v));
  const hi = a * up, lo = b * up, gap = Math.max(hi - lo, 1e-6), y1 = Math.max(hi + gap, ...P.map((p) => p.v + gap * 0.25)), y0 = Math.min(lo - gap, ...P.map((p) => p.v - gap * 0.25)), L = Math.ceil(Math.max(...THIRDS.map((x) => textWidth(x[0], 14, 700)))) + 9, top = 8, bot = 196, base = bot + 21, e = P[P.length - 1];
  const X = (t: number) => L + 10 + ((t - P[0].t) / (e.t - P[0].t || 1)) * (W - L - 20), Y = (v: number) => bot - ((v - y0) / (y1 - y0)) * (bot - top), E = [y1, hi, lo, y0], at = e.v >= hi ? 0 : e.v >= lo ? 1 : 2, d = P.map((p, i) => `${i ? "L" : "M"}${n(X(p.t))} ${n(Y(p.v))}`).join("");
  let g = THIRDS.map(([w, fill], k) => `<rect x="${L}" y="${n(Y(E[k]))}" width="${n(W - L)}" height="${n(Math.max(2, Y(E[k + 1]) - Y(E[k]) - 1.5))}" rx="3" fill="${fill}"/><text x="0" y="${n((Y(E[k]) + Y(E[k + 1])) / 2 + 5)}"${k === at ? ' class="on"' : ""}>${w}</text>`).join("") + `<path class="ax th" d="M${L} ${bot}H${W}"/><path class="ln" stroke="#fff" stroke-width="5.5" d="${d}"/><path class="ln" stroke="${ink}" stroke-width="2.8" d="${d}"/><circle cx="${n(X(e.t))}" cy="${n(Y(e.v))}" r="5.5" fill="${ink}" stroke="#fff" stroke-width="1.5"/>`;
  // a month stands under its first game, and under nothing when there is no room
  let end = -99; P.forEach((p, i) => { const m = p.at.slice(5, 7); if (i && P[i - 1].at.slice(5, 7) === m) return; const s = MONTHS[+m - 1], w = textWidth(s, 14), x = Math.min(W - w, Math.max(L, X(p.t) - w / 2)); if (x < end + 10) return; g += `<text x="${n(x)}" y="${base}">${s}</text>`; end = x + w; });
  return `<svg viewBox="0 0 ${W} ${base + 7}" role="img" aria-label="${esc(`${c.label}: ${written(c, e.v * up)} over the last ${TREND_OVER} games, ${THIRDS[at][0].toLowerCase()} in the league.`)}">${g}<text class="f" x="${W}" y="0"></text></svg>`;
}
function drawTrend(c: Trend, W: number): string {
  if (c.thirds) return drawThirds(c, W);
  const one = !!c.seasons, ink = c.color ? readable(c.color) : "#0c1220", n = (x: number) => String(+x.toFixed(1)), num = (v: number) => written(c, v);
  const G = c.pts.map((p, i) => ({ t: one ? i : dayOf(p.at), v: ((c.mul ?? 1) * p.n) / (p.k ?? 1), r: one ? averageOf(c, i, i + 1) : i >= TREND_OVER - 1 ? averageOf(c, i + 1 - TREND_OVER, i + 1) : NaN })).filter((g) => one || Number.isFinite(g.t));
  const roll = G.filter((g) => Number.isFinite(g.r)), seen = G.filter((g) => Number.isFinite(g.v)), refs = !c.ref ? [] : Array.isArray(c.ref.v) ? c.ref.v : G.map(() => c.ref!.v as number), ref = refs.at(-1) ?? null, few = G.length < 50, e = roll[roll.length - 1];
  const vs = [...seen.map((g) => g.v), ...refs]; let lo = Math.min(...vs), hi = Math.max(...vs); if (hi - lo < c.span) { const low = lo, high = hi; hi += (c.span - hi + lo) / 2; lo = hi - c.span; /* the room around it never runs past what the stat can be: a count has no −1, a share no 110% */ if (!c.signed && low >= 0 && lo < 0) { lo = 0; hi = c.span; } else if (c.pct && !c.signed && high <= 100 && hi > 100) { hi = 100; lo = Math.max(0, 100 - c.span); } }
  const step = [1, 2, 5, 10, 20, 25, 50].find((s) => Math.ceil(hi / s) - Math.floor(lo / s) <= 5) ?? 100, y0 = Math.floor(lo / step) * step, y1 = Math.ceil(hi / step) * step, whole = (v: number) => written({ ...c, dec: 0 }, v), ticks: number[] = []; for (let v = y0; v <= y1; v += step) ticks.push(v);

  const last = num(e.r), beside = ref == null ? [] : c.ref!.bare ? [c.ref!.name] : [c.ref!.name, `avg ${num(ref)}`];
  const PW = W - Math.max(textWidth(last, 17, 700), ...beside.map((x) => textWidth(x, 14))) - 9, L = Math.max(...ticks.map((v) => textWidth(whole(v), 14))) + 9, top = 10, bot = 196, base = bot + 19, H = base + 7, pad = one ? 6 : 5, t0 = G[0].t, t1 = G[G.length - 1].t;
  const X = (t: number) => L + pad + ((t - t0) / (t1 - t0 || 1)) * (PW - L - 2 * pad - 2), Y = (v: number) => top + ((y1 - v) / (y1 - y0)) * (bot - top), text = (x: number, y: number, s: string, o = "") => `<text x="${n(x)}" y="${n(y)}"${o}>${esc(s)}</text>`, MID = ' text-anchor="middle"';
  let g = "", words = "";
  for (const v of ticks) { g += `<path class="gr" d="M${n(L)} ${n(Y(v))}H${n(PW)}"/>`; words += text(L - 8, Y(v) + 5, whole(v), ' text-anchor="end"'); }

  /* along the bottom: months, or every few seasons */
  let end = -99; const mark = (x: number) => { g += `<path class="ax" d="M${n(x)} ${bot}v5"/>`; }, name = (mid: number, s: string) => { const w = textWidth(s, 14), x = Math.max(L + w / 2, Math.min(PW - w / 2, mid)); if (x - w / 2 < end + 7) return; words += text(x, base, s, MID); end = x + w / 2; };
  if (one) { const every = Math.ceil(50 / ((PW - L) / Math.max(1, G.length - 1))); G.forEach((_, i) => { if ((G.length - 1 - i) % every) return; mark(X(i)); name(X(i), `’${c.pts[i].at.slice(-2)}`); }); }
  else {
    const M: { m: string; t: number }[] = []; for (const p of c.pts) { const m = p.at.slice(0, 7); if (M[M.length - 1]?.m !== m) M.push({ m, t: M.length ? dayOf(`${m}-01`) : t0 }); }
    M.forEach((q, i) => { const a = i ? X(q.t) : L, b = M[i + 1] ? X(M[i + 1].t) : PW; if (i) mark(a); name((a + b) / 2, MONTHS[+q.m.slice(5) - 1]); });
  }
  g += `<path class="ax" d="M${n(L)} ${bot}H${n(PW)}"/>`;
  if (refs.length) g += `<path class="rf" d="${Array.isArray(c.ref!.v) ? `M${refs.map((v, i) => `${n(X(G[i].t))} ${n(Y(v))}`).join("L")}` : `M${n(L)} ${n(Y(ref!))}H${n(PW)}`}"/>`;
  if (!one) g += `<path class="gm" d="${seen.map((p) => `M${n(X(p.t))} ${n(Y(p.v))}h0`).join("")}" stroke-width="${few ? 7 : 6}"/>`;

  /* the line, dotted across a long absence */
  const gone = (i: number) => !one && few && i > 0 && roll[i].t - roll[i - 1].t > AWAY; let d = "", gaps = "";
  roll.forEach((p, i) => { const at = `${n(X(p.t))} ${n(Y(p.r))}`; if (gone(i)) gaps += `M${n(X(roll[i - 1].t))} ${n(Y(roll[i - 1].r))}L${at}`; d += (i && !gone(i) ? "L" : "M") + at; });
  if (gaps) g += `<path class="ln" stroke="${ink}" stroke-width="2" stroke-dasharray="2 5" d="${gaps}"/>`;
  g += `<path class="ln" stroke="#fff" stroke-width="5.5" d="${d}"/><path class="ln" stroke="${ink}" stroke-width="2.8" d="${d}"/>`;
  if (one) g += roll.map((p) => `<circle cx="${n(X(p.t))}" cy="${n(Y(p.r))}" r="3.5" fill="${ink}" stroke="#fff"/>`).join("");
  const ey = Y(e.r); g += `<circle cx="${n(X(e.t))}" cy="${n(ey)}" r="5.5" fill="${ink}" stroke="#fff" stroke-width="1.5"/>`;

  /* past the right edge: the latest number, and the average pushed clear of it */
  let ny = ey + 6;
  if (ref != null) {
    const h = beside.length > 1 ? 33 : 16; let ry = Y(ref) + (beside.length > 1 ? -3 : 5);
    if (ny - 14 < ry - 12 + h + 3 && ry - 12 < ny + 6) {
      if (ey <= Y(ref)) { const m = ny + 6 - (ry - 12); ry += m * 0.6; ny -= m * 0.4; } else { const m = ry - 12 + h + 3 - (ny - 14); ry -= m * 0.6; ny += m * 0.4; }
      const low = ry - 12 + h - bot - 4; if (low > 0 && ry > ny) { ry -= low; ny -= low; }
      if (ny < 13 && ny < ry) { ry += 13 - ny; ny = 13; }
    }
    beside.forEach((s, i) => { words += text(PW + 8, ry + i * 16, s); });
  }
  words += text(PW + 8, ny, last, ' class="f"');

  /* labels inside the plot take the spot that covers the fewest dots and never sits on the line */
  const curve: number[][] = []; roll.forEach((p, i) => { const q = roll[i - 1]; if (q) for (let k = 0; k <= 10; k++) curve.push([X(q.t) + ((X(p.t) - X(q.t)) * k) / 10, Y(q.r) + ((Y(p.r) - Y(q.r)) * k) / 10]); });
  const used: number[][] = [], within = (p: number[], b: number[], m: number) => p[0] > b[0] - m && p[0] < b[1] + m && p[1] > b[2] - m && p[1] < b[3] + m;
  const put = (spots: number[][], s: string, size: number, weight: 400 | 600, cls = "") => {
    const w = textWidth(s, size, weight); let best: { cost: number; b: number[] } | null = null;
    spots.forEach(([x, y], i) => {
      const b = [x, x + w, y - size * 0.74, y]; if (b[0] < L + 2 || b[1] > PW + 1 || b[2] < top - 8 || b[3] > bot - 3) return;
      const cost = curve.filter((p) => within(p, b, 3)).length * 50 + seen.filter((p) => within([X(p.t), Y(p.v)], b, 4)).length * 3 + (ref == null || Y(ref) < b[2] - 1 || Y(ref) > b[3] + 1 ? 0 : 6) + used.filter((u) => u[0] < b[1] + 4 && b[0] < u[1] + 4 && u[2] < b[3] + 2 && b[2] < u[3] + 2).length * 900 + i * 0.2;
      if (!best || cost < best.cost) best = { cost, b };
    });
    const at = best as { cost: number; b: number[] } | null; if (!at || at.cost >= 50) return; // no clear spot: better unsaid than on top of the line
    used.push(at.b); words += text(at.b[0], at.b[3], s, cls);
  };
  if (!one && roll.length > 1) {
    const f = roll[0], x = X(f.t), y = Y(f.r), s = num(f.r), w = textWidth(s, 15, 600); g += `<circle cx="${n(x)}" cy="${n(y)}" r="4.5" fill="#fff" stroke="${ink}" stroke-width="2.2"/>`;
    put([[-w / 2, 22], [-w / 2, -11], [-w - 9, 5], [-w, 22], [-w, -11], [-w / 2, 28], [-w / 2, -18], [-w - 9, 14], [-w - 9, -6], [-w / 2, 36], [-w / 2, -28], [-w, 32], [-w, -24]].map(([a, b]) => [x + a, y + b]), s, 15, 600, ' class="st"');
  }
  roll.forEach((q, i) => { if (!gone(i)) return; const p = roll[i - 1], s = `out ${q.t - p.t - 1} days`, m = (X(p.t) + X(q.t)) / 2 - textWidth(s, 14) / 2, y = (Y(p.r) + Y(q.r)) / 2; put([20, -10, 28, -18, 36, -26, 46, -36].flatMap((dy) => [0, -10, 10, -22, 22].map((dx) => [m + dx, y + dy])), s, 14, 400); });
  const told = `${c.label}: ${num(roll[0].r)} ${one ? `in ${c.pts[0].at}` : `over the first ${TREND_OVER} games`}, ${last} ${one ? `in ${c.pts[c.pts.length - 1].at}` : `over the last ${TREND_OVER}`}${ref == null || c.ref!.bare ? "" : `, ${c.ref!.name} average ${num(ref)}`}.`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(told)}">${g}${words}</svg>`;
}

/** What a finger on a chart that stands alone reads: the day or season, its number, and the average up to then or the league's that season. */
function trendTold(t: Trend): string {
  const day = (d: string) => `${MONTHS[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}`, ref = t.seasons && Array.isArray(t.ref?.v) ? t.ref.v : null;
  const rows = trendRead(t).map(([v, avg], i) => [t.seasons ? `20${t.pts[i].at}` : day(t.pts[i].at), t.seasons ? written(t, averageOf(t, i, i + 1)) : v, t.seasons ? (ref ? written(t, ref[i]) : "") : avg]).filter((r) => r[1] !== "");
  return ` data-t="${esc(JSON.stringify(rows))}"${t.seasons ? ' data-one="1"' : ""}`;
}
// ---------- a career ----------
/**
 * One stat over a player's career, a dot per season (Daston's picks, Dec 29 2026: "1. One stat at a time", age along the bottom, one line and never offense and defense laid over the whole).
 * A percentile runs from 0 to 100 and wears its five colors; a rating in points (DARKO) is in his team's color around 0, an average player. A season without a number leaves a gap, dotted across.
 * `x` is the year each season began in, so a year away from the league takes its room. `data-x` and `data-y` are where a finger finds the dots (CAREER_JS in src/touch.ts).
 */
export interface Career { x: number[]; /** what stands under a season: his age, or ’26 when we don't know it */ under: string[]; aged: boolean; v: (number | null)[]; /** null: a percentile */ color: string | null; label: string; /** DARKO: levels a fan knows stand behind the line (src/levels.ts) */ end?: End }
export const careerSigned = (v: number, dec = 1) => { const s = Math.abs(v).toFixed(dec); return `${+s === 0 ? "" : v < 0 ? "−" : "+"}${s}`; };
/** The five pastels of a percentile (HEAT) a few steps deeper, so a thin line and the rim of a dot show on white. */
const DEEP = ["#5b97cf", "#8ab4de", "#a9b1bd", "#eeaa78", "#e8823b"];
/** The levels behind a career's line, best first: quieter than a color behind a number, because they fill the whole chart (his pick "1. Colored levels", Jan 1 2027, over plain lines and steps). */
const BANDS: Record<"all" | "end", string[]> = { all: ["#f9c49b", "#fcdcc3", "#feeee1", "#fff9f4", "#f4f7fa", "#e3edf7"], end: ["#f9c49b", "#fcdcc3", "#feeee1", "#f6f7f9", "#e9f0f8", "#d3e3f3"] };
function drawLevels(c: Career, W: number): string {
  const end = c.end!, N = namesOf(end), C = CUTS[end], n = (x: number) => String(+x.toFixed(1)), H = 242, top = 2, bot = H - 30, L = Math.ceil(Math.max(...N.map((x) => textWidth(x[0], 14, 700)))) + 9, R = W - 1, n0 = c.x[0], last = c.x.length - 1, step = (R - L - 26) / Math.max(1, c.x[last] - n0), X = (i: number) => L + 13 + (c.x[i] - n0) * step;
  const seen = c.v.filter((v): v is number => v != null), lo = Math.min(C[C.length - 1] - 1.5, Math.min(...seen) - 0.4), hi = Math.max(C[0] + (end === "all" ? 2 : 1.4), Math.max(...seen) + 0.4), E = [hi, ...C, lo], Y = (v: number) => bot - ((v - lo) / (hi - lo)) * (bot - top), at = levelOf(seen[seen.length - 1], end);
  let g = N.map(([w], k) => `<rect x="${L}" y="${n(Y(E[k]))}" width="${n(R - L)}" height="${n(Y(E[k + 1]) - Y(E[k]) - 1.5)}" rx="3" fill="${BANDS[end === "all" ? "all" : "end"][k]}"/><text${k === at ? ' class="on"' : ""} x="0" y="${n((Y(E[k]) + Y(E[k + 1])) / 2 + 4.5)}">${w}</text>`).join("");
  const ink = readable(c.color ?? "#0c1220"); let d = "", gap = "", was = -1; c.v.forEach((v, i) => { if (v == null) return; const p = `${n(X(i))} ${n(Y(v))}`, on = was >= 0 && c.x[i] - c.x[was] === 1; if (was >= 0 && !on) gap += `M${n(X(was))} ${n(Y(c.v[was]!))}L${p}`; d += (on ? "L" : "M") + p; was = i; });
  g += `<path class="cl" stroke="${ink}" d="${d}"/>${gap ? `<path class="cl" stroke="${ink}" stroke-dasharray="2 5" d="${gap}"/>` : ""}`; const r = step < 17 ? 4 : 6; c.v.forEach((v, i) => { if (v != null) g += `<circle cx="${n(X(i))}" cy="${n(Y(v))}" r="${i === was ? r + 1 : r}" fill="${ink}"/>`; });
  if (c.aged) g += `<text x="0" y="${H - 5}">Age</text>`; const each = Math.ceil(28 / step); c.x.forEach((x, i) => { const w = textWidth(c.under[i], 14) / 2; if ((c.x[last] - x) % each === 0 && X(i) - w > (c.aged ? textWidth("Age", 14) + 8 : 0)) g += `<text x="${n(Math.min(X(i), W - w))}" y="${H - 5}" text-anchor="middle">${esc(c.under[i])}</text>`; });
  return `<svg viewBox="0 0 ${W} ${H}" data-x="${c.v.map((v, i) => (v == null ? "" : n(X(i)))).join(" ")}" data-y="${c.v.map((v) => (v == null ? "" : n(Y(v)))).join(" ")}" role="img" aria-label="${esc(c.label)}">${g}</svg>`;
}
function drawCareer(c: Career, W: number, id: string): string {
  if (c.end) return drawLevels(c, W);
  const pct = c.color == null, H = 222, top = 12, bot = H - 28, /* the words of the mark above the line: bare numbers here were read as the stat itself */ L = pct ? Math.ceil(textWidth("Average", 14)) + 7 : 38, R = W - 10, n = (x: number) => String(+x.toFixed(1)), n0 = c.x[0], N = c.x.length, X = (i: number) => L + 8 + ((c.x[i] - n0) / Math.max(1, c.x[N - 1] - n0)) * (R - L - 16);
  const seen = c.v.filter((v): v is number => v != null), lo = pct ? 0 : Math.min(-2, Math.floor(Math.min(...seen) / 2) * 2), hi = pct ? 100 : Math.max(4, Math.ceil(Math.max(...seen) / 2) * 2), Y = (v: number) => bot - ((v - lo) / (hi - lo)) * (bot - top), step = hi - lo > 8 ? 4 : 2;
  const ticks: [number, string][] = pct ? [90, 50, 10].map((v) => [v, pctWord(v)]) : [...Array((hi - lo) / 2 + 1)].map((_, k) => lo + 2 * k).filter((v) => v % step === 0).map((v) => [v, careerSigned(v, 0)]);
  let g = ""; for (const [v, t] of ticks) g += `<path class="${v === (pct ? 50 : 0) ? "md" : "gr"}" d="M${L} ${n(Y(v))}H${R}"/><text x="${L - 7}" y="${n(Y(v) + 5)}" text-anchor="end">${t}</text>`;
  if (pct) g += `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${n(Y(0))}" y2="${n(Y(100))}">${DEEP.map((q, k) => `<stop offset="${k / 5}" stop-color="${q}"/><stop offset="${(k + 1) / 5}" stop-color="${q}"/>`).join("")}</linearGradient>`;
  const ink = pct ? `url(#${id})` : readable(c.color!); let d = "", gap = "", last = -1; c.v.forEach((v, i) => { if (v == null) return; const at = `${n(X(i))} ${n(Y(v))}`, on = last >= 0 && c.x[i] - c.x[last] === 1; if (last >= 0 && !on) gap += `M${n(X(last))} ${n(Y(c.v[last]!))}L${at}`; d += (on ? "L" : "M") + at; last = i; });
  g += `<path class="cl" stroke="${ink}" d="${d}"/>${gap ? `<path class="cl" stroke="${ink}" stroke-dasharray="2 5" d="${gap}"/>` : ""}`;
  const r = (R - L) / N < 17 ? 4.5 : 6; c.v.forEach((v, i) => { if (v != null) g += `<circle cx="${n(X(i))}" cy="${n(Y(v))}" r="${i === N - 1 ? r + 1 : r}" ${pct ? `fill="${percentColor(v)}" style="stroke:${DEEP[Math.min(4, Math.floor(v / 20))]};stroke-width:2"` : `fill="${ink}"`}/>`; });
  let end = Infinity, words = c.aged ? textWidth("Age", 14) : 0; if (c.aged) g += `<text x="${L - 7}" y="${H - 5}" text-anchor="end">Age</text>`;
  const each = Math.ceil(28 / ((R - L - 16) / Math.max(1, c.x[N - 1] - n0))); for (let i = N - 1; i >= 0; i--) { const w = textWidth(c.under[i], 14) / 2; if ((c.x[N - 1] - c.x[i]) % each || X(i) + w > end - 8 || (words && X(i) - w < L - 3)) continue; g += `<text x="${n(X(i))}" y="${H - 5}" text-anchor="middle">${esc(c.under[i])}</text>`; end = X(i) - w; }
  return `<svg viewBox="0 0 ${W} ${H}" data-x="${c.v.map((v, i) => (v == null ? "" : n(X(i)))).join(" ")}" data-y="${c.v.map((v) => (v == null ? "" : n(Y(v)))).join(" ")}" role="img" aria-label="${esc(c.label)}">${g}</svg>`;
}
/** Empty with fewer than two seasons to join. `id` must be its own on the page. */
export const careerChart = (c: Career, id: string): string => c.v.filter((v) => v != null).length < 2 ? "" : `<div class="ls cr">${STRIP_WIDTHS.map((w) => drawCareer(c, w, `${id}-${w}`)).join("")}</div>`;
export const CAREER_CSS = `.ls.cr{margin:0}.ls.cr text.on{font-weight:700;fill:var(--fg)}.cr .gr{stroke:#e3e7ec;fill:none}.cr .md{stroke:#a9b1bd;fill:none}.cr .cl{fill:none;stroke-width:2.6;stroke-linejoin:round;stroke-linecap:round}.cr circle{stroke:#fff;stroke-width:1.2}`;

/** Empty when there are too few games for a line. `alone`: a finger reads it by itself; on a player's or team's page the line of words above it does that (src/overtime.ts). */
export const trendChart = (t: Trend, alone = false): string => t.pts.length < (t.seasons ? 2 : TREND_OVER + 1) ? "" : `${t.seasons ? "" : `<p class="tr-k">${t.thirds ? "" : "<i></i>one game"}<b style="background:${t.color ? readable(t.color) : "#0c1220"}"></b>average of ${t.thirds ? `${TREND_OVER} games` : `the last ${TREND_OVER}`}</p>`}<div class="ls tr"${alone ? trendTold(t) : ""}>${STRIP_WIDTHS.map((w) => drawTrend(t, w)).join("")}</div>`;

/** Goes after STRIP_CSS, which picks the drawing that fits. */
export const TREND_CSS = `.ls.tr{margin:0}.tr text{paint-order:stroke;stroke:#fff;stroke-width:3.5px;stroke-linejoin:round}.tr text.st{font-size:16px;font-weight:600;fill:var(--body)}.tr path{fill:none;stroke-linejoin:round;stroke-linecap:round}.tr .gr{stroke:#e3e7ec}.tr .ax{stroke:#8a94a3;stroke-width:1.5;stroke-linecap:butt}.tr .rf{stroke:var(--mut);stroke-width:1.5;stroke-dasharray:5 4;stroke-linecap:butt}.tr .gm{stroke:#b4bbc7}.tr-k{display:flex;align-items:center;font-size:14px;color:var(--mut);margin:0 0 12px}.tr-k i{width:8px;height:8px;border-radius:4px;background:#b4bbc7;margin-right:7px}.tr-k b{width:20px;height:3px;border-radius:2px;margin:0 7px 0 14px}.tr-k b:first-child{margin-left:0}.tr text.on{font-weight:700;fill:var(--fg)}.tr .ax.th{stroke:none}`;


// ---------- a player's shots ----------
/** The five colors of a dot, 20 percentile points each, from cold to hot: a shot chart and the dots of a percentile, which have no number on them. */
export const HEAT = ["#8db9e4", "#cfe1f3", "#e6e9ee", "#fbd9bd", "#f5a469"];
export const percentColor = (p: number) => HEAT[Math.max(0, Math.min(4, Math.floor(p / 20)))];
/**
 * THE ONE PLACE for the color behind a number, on every page: four pastel steps, 20 percentile points each, and nothing behind the middle fifth, so plain means average.
 * His pick "Pastel" (Dec 29 2026, over color on the best and worst fifth only, and over colored numbers without a box), after "I do want to maybe iterate on the intensity of our color coding color itself so the site isn't too much to look at,
 * I don't want to make our site just a wall of dark color or whatever haha". Change it here and it changes everywhere.
 */
const BEHIND = ["#8db9e4", "#d6e6f5", "", "#fde0c8", "#f5a469"];
export const KEY_COLORS = { good: BEHIND[4], bad: BEHIND[0] };
/** Which of the five steps a percentile is on, lowest first; 2 is the plain middle. For a long table whose rows a script draws (src/changetable.ts): the number carries the step as a class, `tint`, and TINT_CSS colors it. */
export const stepOf = (p: number): number => Math.max(0, Math.min(4, Math.floor(p / 20)));
export const tint = (step: number | null | undefined): string => (step == null ? "" : ` class="tn${step}"`);
export const TINT_CSS = BEHIND.map((c, i) => (c ? `.tn${i}{background:${c};color:#0c1220}` : "")).join("");
const behind = (p: number) => { const c = BEHIND[stepOf(p)]; return c ? ` style="background:${c};color:#0c1220"` : ""; };
/**
 * Three kinds of number, three looks, everywhere (Daston, Dec 29 2026: "How can we be more clear when someone sees a number it is a percentile or absolute value?").
 * A percentile is always the number on its color with a word under it, "98th" over "Elite" (his pick "1. Number and a word", Jan 1 2027, after he wanted percentiles "as intuitive as league places"; over 98/100 and a line. Never "better than 98%" or "Top 2%" as its label). A place is always "#8" on its color (`placeMark`). A real number is plain ink with its unit,
 * and sits on a color only where that says how it compares with the league: a color behind a number always means where it stands (his picks the same day, so that anyone can tell high from low "without needing to see a hundred examples of that number before").
 * The "th" is his ask the same day ("something that makes it clear that the number is a percentile"). Alone it was read as 19th best in the league, so "Percentile" stands once over every list of them (`twoLists`), or in the switch over a table.
 */
export const pctMark = (p: number): string => `<span class="pw"><b class="pl"${behind(p)}>${p}<i>${nth(p).slice(String(p).length)}</i><span class="vh"> percentile, </span></b><small>${pctWord(p)}</small></span>`;
/** The same number without its word, for a table full of them: the color says it there ("Way too many words here. Feels not easy to glance through.", Daston, Jan 1 2027). "Percentile" has to stand over the table, and a tap on a number says the rest. */
export const pctCell = (p: number): string => pctMark(p).replace(/<small>.*?<\/small>/, "").replace("percentile, ", "percentile");
/** A place as a percentile: 1st is 100. */
export const placeP = (n: number, of = 30): number => Math.round((100 * (of - n)) / Math.max(1, of - 1));
/** A real number on the color of where it stands, in the shape of the marks beside it. */
export const numMark = (text: string, p: number): string => `<b class="pl"${behind(p)}>${text}</b>`;
/** 1 is best. `of`: how many teams or players. */
/** Which of the five steps a place gets, for a script that draws one itself (a rank inside a sentence, src/chatui.ts). */
export const placeStep = (n: number, of = 30): number => stepOf(placeP(n, of));
export const placeMark = (n: number, of = 30): string => { const p = placeP(n, of); return `<b class="pl"${behind(p)}>#${n}</b>`; };
/** A real number on the color of a percentile. */
export const shareMark = (text: string, p: number): string => `<em${behind(p)}>${text}</em>`;
/** A number that is on a color only when it is among the best or the worst fifth, and plain otherwise: a game's numbers (`standing` in src/norms.ts), where most of a page is normal and should look it. */
export const edgeMark = (text: string, p: number | null): string => (p === null || (p >= 20 && p < 80) ? text : `<em class="cx"${behind(p)}>${text}</em>`);
export const EDGE_CSS = ".cx{display:inline-block;box-sizing:border-box;min-width:46px;text-align:center;border-radius:7px;padding:3px 7px;font-size:18px;font-style:normal;font-weight:700;line-height:1;letter-spacing:0}";
export const MARK_CSS = `.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.pl{color:var(--fg);display:inline-block;box-sizing:border-box;flex:none;min-width:44px;text-align:center;border-radius:7px;padding:5px 7px;font-size:16px;font-weight:700;line-height:1;white-space:nowrap;letter-spacing:0}.pw{flex:none;display:inline-block;width:64px;text-align:center}.pw .pl{min-width:52px;padding:5px 4px}.pw .pl i{font-style:normal;font-size:14px;font-weight:600}.pw small{display:block;margin-top:4px;font-size:14px;font-weight:400;line-height:1.1;letter-spacing:0;white-space:normal;color:var(--mut)}.rd .pw{width:92px}.rd .pw small{white-space:nowrap}.rd .pw .pl{padding:7px 8px;min-width:72px}.rd .pl{font-size:22px;padding:7px 8px;min-width:64px;border-radius:10px}`;
export const SHOT_AREAS = ["Rim", "Short twos", "Long twos", "Threes"];
const hexagon = (x: number, y: number, r: number) => { const n = (v: number) => String(+v.toFixed(2)); return `M${[0, 1, 2, 3, 4, 5].map((i) => { const t = Math.PI / 6 + (i * Math.PI) / 3; return `${n(x + r * Math.cos(t))} ${n(y + r * Math.sin(t))}`; }).join("L")}Z`; };

/** Half a court in feet, hoop at the bottom, seen from above. */
function court(hex: string): string {
  const paths = HEAT.map(() => "");
  for (const row of hex ? hex.split("|") : []) {
    const [r, list] = row.split(":");
    for (const cell of list.split(" ")) { const m = /^(-?\d+)\.(\d+)([a-e])$/.exec(cell); if (!m) continue; const x = +m[1] * 2 + Math.abs(+r % 2), y = +r * Math.sqrt(3), n = +m[2]; if (y > -5) paths["abcde".indexOf(m[3])] += hexagon(x, -y, n >= 5 ? 1.1 : n >= 3 ? 0.9 : 0.7); }
  }
  const arc = Math.sqrt(23.75 ** 2 - 22 ** 2).toFixed(2);
  return `<svg class="sc" viewBox="-26.5 -31.6 53 37" aria-hidden="true"><path d="M-25 5.25H25M-22 5.25V-${arc}A23.75 23.75 0 0 1 22 -${arc}V5.25M-8 5.25V-13.75H8V5.25M-6 -13.75A6 6 0 0 1 6 -13.75M-4 0A4 4 0 0 1 4 0"/>${paths.map((d, i) => (d ? `<path class="hx" fill="${HEAT[i]}" d="${d}"/>` : "")).join("")}<path class="rim" d="M-3 1.25H3M-.75 0a.75 .75 0 1 0 1.5 0a.75 .75 0 1 0 -1.5 0"/></svg>`;
}
const nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;

/** The key to the court, then a line per area: how much he shoots there and how well. */
function shotRows(m: ShotMap, W: number): string {
  const n = (v: number) => String(+v.toFixed(1)), text = (x: number, y: number, s: string, o = "") => `<text x="${n(x)}" y="${n(y)}"${o}>${s}</text>`, END = ' text-anchor="end"', small = W < 340;
  let g = "", x = 5; for (const r of small ? [5, 8] : [5, 6.6, 8]) { g += `<path fill="#aab1bd" d="${hexagon(x + r / 2, 9, r)}"/>`; x += r + 10; } g += text(x + 2, 14, "more shots") + text(W, 14, "hot", END);
  let e = W - textWidth("hot", 14); for (const c of [...HEAT].reverse()) { e -= small ? 14.5 : 17; g += `<path fill="${c}" d="${hexagon(e, 9, small ? 7 : 8)}"/>`; } g += text(e - 15, 14, "cold", END);
  const gap = small ? 12 : 20, L = small ? 76 : 84, G = (W - L - gap) / 2, B = L + G + gap, tail = textWidth("100%", 15) + 2, H = 44, top = 62; g += text(L, 50, "Share of shots", ' class="h"') + text(B, 50, small ? "Pts per shot" : "Points per shot", ' class="h"');
  const cell = (x: number, y: number, p: number | null, v: string) => {
    if (p === null) { g += text(x, y + 27, "too few shots"); return; }
    const R = x + G - tail, X = (q: number) => x + 6 + (q / 100) * (R - x - 12), at = X(p), mid = X(50), Y = y + 30, c = percentColor(p), half = textWidth(String(p), 14, 700) / 2;
    g += `<path class="tk" d="M${n(x + 2)} ${Y}H${n(R - 2)}"/><path class="md" d="M${n(mid)} ${Y - 8}V${Y + 8}"/><path stroke="${c}" stroke-width="6" d="M${n(mid)} ${Y}H${n(at)}"/><circle cx="${n(at)}" cy="${Y}" r="7" fill="${c}"/>` + text(Math.max(x + half, Math.min(R - half, at)), Y - 12, String(p), ' class="p" text-anchor="middle"') + text(x + G, Y + 5, v, `${END} class="v"`);
  };
  m.areas.forEach((a, i) => { const y = top + i * H; g += `<path class="ru" d="M0 ${y}H${W}"/>` + text(0, y + 30, SHOT_AREAS[i], small ? ' class="a s"' : ' class="a"'); cell(L, y, a.share.p, `${a.share.n}%`); cell(B, y, a.pps?.p ?? null, a.pps?.n.toFixed(2) ?? ""); });
  return `<svg viewBox="0 0 ${W} ${top + 4 * H}" role="img" aria-label="${esc(shotsSaid(m))}">${g}</svg>`;
}
/** The table in words, for a screen reader and for whoever writes about the chart. */
export const shotsSaid = (m: ShotMap): string => m.areas.map((a, i) => `${SHOT_AREAS[i]}: ${a.share.n}% of his shots (${nth(a.share.p)} percentile)${a.pps ? `, ${a.pps.n.toFixed(2)} points per shot (${nth(a.pps.p)} percentile)` : ", too few to rank how well"}`).join("; ");

/** The line under the title. through: the last day counted. */
/** The caption as a page shows it: the day, and the rest on a tap. Takes the saved caption, so answers and briefs written earlier get it too. */
export const shotNote = (sub: string): string => { const at = sub.indexOf(", counting "); return at < 0 ? esc(sub) : tapNote(sub.slice(0, at), "Where he shoots from", `C${sub.slice(at + 3)}`); };
export const shotSub = (through: string) => `This season through ${new Date(`${through}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).replace(" ", "\u00a0")}, counting shots he was fouled on and leaving out spots with only one. Color is his points per shot, free throws included, against the league’s from the same spots. The bold number is his percentile among all players.`;
/** What some words are about: one area or none, and how much he shoots there or how well. */
export interface ShotAbout { area?: number; k?: "share" | "pps" }
export function shotAbout(t: string): ShotAbout {
  const at = [/\brim\b|\blayups?\b|\bdunks?\b|\bpaint\b/i, /\bfloaters?\b|\bshort (?:twos|mid)/i, /\blong (?:twos|mid)|\bmid-?range\b/i, /\bthrees?\b|\b3s\b|\bfrom deep\b/i].map((r) => t.search(r)), first = at.filter((x) => x >= 0).sort((a, b) => a - b)[0];
  return { area: first === undefined ? undefined : at.indexOf(first), k: /\bfinish|\bmak(?:es|ing)\b|\bmiss|\bpercent|\befficien|\bshoot(?:s|ing)?\b|points per shot/i.test(t) ? "pps" : /\bshare\b|\bdiet\b|\bmix\b|\bselection\b|\bcome from\b|\b(?:more|fewer) (?:threes|shots|midrange)|\btak(?:es|ing)\b/i.test(t) ? "share" : undefined };
}
/** What stands out most: his percentile furthest from the middle, among what the page is about when it has enough shots. */
export function shotTitle(name: string, m: ShotMap, about: ShotAbout = {}): string {
  const all = m.areas.flatMap((a, i) => [{ k: "share", i, p: a.share.p }, ...(a.pps ? [{ k: "pps", i, p: a.pps.p }] : [])]), fits = (a: ShotAbout) => all.filter((x) => (a.k === undefined || x.k === a.k) && (a.area === undefined || x.i === a.area)), b = [about, { area: about.area }, { k: about.k }, {}].map(fits).find((x) => x.length)!.reduce((a, x) => (Math.abs(x.p - 50) > Math.abs(a.p - 50) ? x : a));
  const up = b.p >= 50, share = up ? b.p : 100 - b.p, who = share > 98 ? "almost every player" : `${share}% of players`, where = ["at the rim", "on short twos", "on long twos", "on threes"][b.i];
  return b.k === "pps" ? `${name} ${where}: ${up ? "more" : "fewer"} points per shot than ${who}` : `${name} takes a ${up ? "bigger" : "smaller"} share of his shots ${where} than ${who}`;
}
/** What the table under the court means, opened by a tap anywhere on it (`data-row`, src/ui.ts). */
const SHOT_ROWS_TAP = `<span hidden>${opens("", "", "Where he shoots from", "<p>Share of shots: how many of his shots he takes from there.</p><p>Pts per shot: points he scores each time he shoots from there, free throws included.</p><p>The bold number is his percentile among all players: 99 is the highest and 50 is the middle.</p>")}</span>`;
export const shotChart = (m: ShotMap): string => `<div class="sw"${m.spots ? ` data-s="${esc(m.spots)}"` : ""}>${court(m.hex)}<div class="ls sh" data-row>${STRIP_WIDTHS.map((w) => shotRows(m, w)).join("")}${SHOT_ROWS_TAP}</div></div>`;

/** Goes after STRIP_CSS, which picks the table that fits. */
export const SHOT_CSS = `.sw{max-width:560px}.sc{display:block;width:100%;max-width:420px;margin:0 auto;overflow:visible}.sc path{fill:none;stroke:#c3c9d2;stroke-width:1.5;vector-effect:non-scaling-stroke}.sc .hx{stroke:none}${HEAT.map((c) => `.sc .hx[fill="${c}"]{fill:${c}}`).join("")}.sc .rim{stroke:#0c1220;stroke-width:2}.ls.sh{margin:10px 0 0}.sh text.h{font-size:16px;font-weight:600;fill:var(--fg)}.sh text.a{font-size:16px;fill:var(--fg)}.sh text.a.s{font-size:14px}.sh text.v{font-size:16px;fill:var(--body)}.sh text.p{font-weight:700;fill:var(--fg)}.sh .ru{stroke:#e8eaee}.sh .tk{stroke:#dfe3e9;stroke-width:4;stroke-linecap:round}.sh .md{stroke:#8a94a3;stroke-width:1.5}.sh circle{stroke:#fff;stroke-width:1.5}`;

const DOT = 3, BIG = 8, DOTS_LINE = 59, DOTS_H = 84;
/**
 * `games`: one stat in each of his earlier games, `me`: the same stat in this one, `unit`: its name, one of it ("rebound"). The graph says itself what it shows: the number stands over the big dot
 * and "usually 8 rebounds" under the line (Daston, Dec 30 2026: "I'm confused if each graph what stat it is even"). Placed in percent, so on a wider phone the dots only move apart.
 * Always the same height ("I also don't like how different rows have varying height", Dec 29 2026): when a stack is too tall to fit, by spring most are, the row's dots sit closer together, each
 * with a thin white edge so they can still be told apart. A game with exactly as many stands on top of the big dot, so a tie can be seen.
 */
export function seasonDots(games: number[], me: number, color: string | null, unit: string): string {
  const max = Math.max(1, me, ...games), bin = max > 28 ? 1.5 : 1, x = (v: number) => 4 + (Math.min(v, max) / max) * 89, same = games.filter((v) => v === me).length, usual = Math.round(games.reduce((a, b) => a + b, 0) / Math.max(1, games.length));
  const stacks = new Map<number, number>(); for (const v of games) if (v !== me) { const n = Math.round(v / bin); stacks.set(n, (stacks.get(n) ?? 0) + 1); }
  const most = Math.max(1, ...stacks.values()), step = Math.min(2 * DOT + 0.6, 46 / Math.max(1, most - 1)), tight = step < 2 * DOT, dot = (at: number, y: number) => `<circle cx="${x(at).toFixed(2)}%" cy="${y.toFixed(1)}" r="${DOT}"/>`;
  const dots = [...stacks].sort((a, b) => a[0] - b[0]).flatMap(([n, k]) => Array.from({ length: k }, (_, i) => dot(n * bin, DOTS_LINE - DOT - 2 - i * step))), up = Math.min(2 * DOT + 0.6, 18 / Math.max(1, same)), over = DOTS_LINE - 2 * BIG - DOT - 3;
  const u = x(usual), [tx, end] = u < 24 ? ["0", "start"] : u > 76 ? ["100%", "end"] : [`${u.toFixed(2)}%`, "middle"], named = `usually ${usual} ${unit}${usual === 1 ? "" : "s"}`;
  return `<svg class="sdt${tight ? " tt" : ""}" width="100%" height="${DOTS_H}" role="img" aria-label="${esc(`${me} ${unit}${me === 1 ? "" : "s"}, ${named}`)}"><line x1="0" x2="100%" y1="${DOTS_LINE}" y2="${DOTS_LINE}"/>${dots.join("")}${Array.from({ length: same }, (_, i) => dot(me, over - i * up)).join("")}<line class="us" x1="${u.toFixed(2)}%" x2="${u.toFixed(2)}%" y1="${DOTS_LINE}" y2="${DOTS_LINE + 6}"/><text x="${tx}" y="${DOTS_LINE + 21}" text-anchor="${end}">${named}</text><circle class="me" cx="${x(me).toFixed(2)}%" cy="${DOTS_LINE - BIG}" r="${BIG}" fill="${color ? readable(color) : "#0c1220"}"/><text class="mt" x="${x(me).toFixed(2)}%" y="${(DOTS_LINE - 2 * BIG - 7 - (same ? same * up + 2 : 0)).toFixed(1)}" text-anchor="middle">${me}</text></svg>`;
}
export const DOTS_CSS = `.sdt{display:block;margin:6px 0 0;overflow:visible}.sdt line{stroke:#d5dae1}.sdt .us{stroke:#5b6472;stroke-width:2}.sdt circle:not(.me){fill:#b9c0cb}.sdt.tt circle:not(.me){stroke:#fff;stroke-width:.7}.sdt .me{stroke:#fff;stroke-width:2}.sdt text{font-size:14px;fill:var(--mut)}.sdt .mt{font-size:16px;font-weight:600;fill:var(--fg)}`;
