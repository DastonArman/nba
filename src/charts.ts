/**
 * The house charts: one drawing for each question a chart answers, used everywhere that question comes up. Pure: numbers in, HTML out.
 *
 * `leagueStrip`: where one team stands among all 30. Daston chose it over seven rounds on Dec 27 2026 ("This is great now!"). What each round settled:
 *  - Every team is a dot on a true scale, numbers rising to the right. Only the subject is flagged and in its color.
 *  - Outliers (more than 1.5 standard deviations from average, always at least the first and last) are dark and named under their end on one line, in the order of
 *    the dots, the most extreme in bold at the outside edge. Teams tied there are all bold.
 *  - A bracket joins a group, never a single team. One number at each end: the lowest and the highest, not a range.
 *  - The average is a small tick. When the subject stands alone at an end, nothing repeats it underneath.
 * Say the stat, the season and the last day counted, and which way is better in the line above the chart: the caller writes it.
 */
import { esc } from "./ui";
import { readable } from "./gameline";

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
export const STRIP_CSS = `.ls{container-type:inline-size;max-width:560px;margin:16px 0 0}.ls svg{display:none;width:100%;overflow:visible;touch-action:manipulation}.ls text{font:400 14px Wix,system-ui,sans-serif;font-variant-numeric:tabular-nums;fill:var(--mut)}.ls text.f{font-size:17px;font-weight:700;fill:var(--fg)}.ls .b{font-size:15px;font-weight:600;fill:var(--fg)}.ls tspan.o{fill:var(--body)}.ls .br{fill:none;stroke:var(--mut);stroke-width:1.5;stroke-linecap:round}.ls circle{fill:#ccd1d9;stroke:#fff;stroke-width:.5}.ls circle.o{fill:var(--mut)}.ls .ls-o{stroke:var(--fg)!important;stroke-width:2!important}.ls .ls-t .me{visibility:hidden}
${STRIP_WIDTHS.map((w, i) => `@container ${i ? `(min-width:${w}px)` : ""}${i && STRIP_WIDTHS[i + 1] ? " and " : ""}${STRIP_WIDTHS[i + 1] ? `(max-width:${STRIP_WIDTHS[i + 1] - 0.01}px)` : ""}{.ls svg:nth-child(${i + 1}){display:block}}`).join("")}`;

/** A tap on or near a dot names that team in place of the subject; the same tap again, or one on empty space, puts the subject back. Nothing moves; the class names carry "ls-" because the site already uses .pick and .on. */
export const STRIP_JS = `for(const l of document.querySelectorAll(".ls"))l.addEventListener("click",e=>{const s=e.target.closest("svg");if(!s)return;const o=s.querySelector(".ls-o"),W=s.viewBox.baseVal.width;let b=null,d=26;for(const c of s.querySelectorAll("circle")){const r=c.getBoundingClientRect(),q=Math.hypot(r.x+r.width/2-e.clientX,r.y+r.height/2-e.clientY);if(q<d){d=q;b=c}}
s.querySelector(".ls-n")?.remove();o?.classList.remove("ls-o");s.classList.remove("ls-t");if(!b||b===o)return;b.classList.add("ls-o");s.classList.add("ls-t");const t=document.createElementNS(s.namespaceURI,"text");t.setAttribute("class","f ls-n");t.setAttribute("y",18);t.textContent=b.dataset.t;s.append(t);const w=t.getComputedTextLength();t.setAttribute("x",Math.max(0,Math.min(W-w,b.cx.baseVal.value-w/2)))});`;
