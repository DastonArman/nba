/**
 * The picture beside a texted answer: the question in big letters and the player it is about, on his team's color. The short answer is the bold line the phone writes under it
 * (Daston's pick "1. Question on picture", Dec 29 2026, over just the player and the answer on the picture). iMessage shows a picture, a title and the address, never a description.
 * This file only lays it out. Turning it into a PNG is src/sharedraw.ts, because a phone's preview takes no SVG.
 */
import { ART } from "./playerart.data";
import { lion } from "./lion";
import { hasPoster, heroColors } from "./playerart";
import { WIDTHS } from "./sharefont";

/** Raise when the drawing changes: phones and Cloudflare keep a picture by its address. */
export const PIC_V = 1;
/** The picture is drawn again once the short version is in. */
export const picVersion = (c: { done: boolean }) => `${PIC_V}${c.done ? "" : "-0"}`;
export const W = 1200, H = 630;
const LEFT = 60, TOP = 56, TIGHT = 0.04, LINE = 1.06, SIZES = [106, 98, 90, 82, 74, 66, 58], MOST = 5, FACE = 564;
/** "Şengün" with letters the typeface has: an accent it lacks is dropped, one it has stays. */
export const drawable = (s: string) => [...s.replace(/\s+/g, " ").trim()].map((c) => (WIDTHS[c] ? c : [...c.normalize("NFD")].filter((x) => WIDTHS[x]).join("") || ({ ł: "l", Ł: "L", đ: "d", Đ: "D", ı: "i" } as Record<string, string>)[c] || "")).join("").replace(/ {2,}/g, " ").trim();
export const wide = (s: string, size: number) => ([...s].reduce((n, c) => n + (WIDTHS[c] ?? 0), 0) / 1000 - TIGHT * Math.max(0, s.length - 1)) * size;
/** Words into lines no wider than `max`, or null when one word alone is wider. */
function fill(words: string[], size: number, max: number): string[] | null {
  const out: string[] = []; for (const w of words) { if (wide(w, size) > max) return null; const l = out.length ? `${out[out.length - 1]} ${w}` : ""; if (l && wide(l, size) <= max) out[out.length - 1] = l; else out.push(w); } return out;
}
/** The largest letters that fit, in lines of about the same length. A question too long for the smallest is cut at a word. */
export function layout(text: string, max: number): { size: number; lines: string[] } {
  let words = drawable(text).split(" ");
  for (let cut = false; words.length; cut = true, words = words.slice(0, -1)) {
    const w = cut ? [...words.slice(0, -1), `${words[words.length - 1].replace(/[^\p{L}\p{N}]+$/u, "")}…`] : words;
    for (const size of cut ? SIZES.slice(-1) : SIZES) {
      const lines = fill(w, size, max); if (!lines || lines.length > MOST || lines.length * size * LINE > H - 2 * TOP) continue;
      let best = lines; for (let m = max - 10; m > max / 2; m -= 10) { const l = fill(w, size, m); if (!l || l.length > lines.length) break; best = l; }
      return { size, lines: best };
    }
  }
  const size = SIZES[SIZES.length - 1]; let one = drawable(text); while (one && wide(`${one}…`, size) > max) one = one.slice(0, -1); return { size, lines: [`${one}…`] }; // one endless word
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** The color of the picture and of the top of the page it opens. Without a team it is the one behind the logo wherever it meets the world (docs/brand.md). */
export const shareColors = (team: string) => (team ? heroColors(team) : { back: "#bfe1f6", jersey: "", ink: "#0c1220" });
/** Nobody to show: Lion asleep in the corner, as on every other texted link. */
const asleep = () => lion("nap", 300).replace("<svg ", `<svg x="${W - 420}" y="${H - 330}" `);
/** `art` is his picture as a data address, or "" when he has none. */
export function pictureSvg(p: { q: string; pid: number | null; team: string }, art = ""): string {
  const c = shareColors(p.team), him = hasPoster(p.pid) && art, { size, lines } = layout(p.q, him ? 610 : W - 2 * LEFT);
  const a = him ? ART[p.pid!] : null, man = a ? `<g transform="translate(${W - FACE + 10} ${H - FACE}) scale(${FACE / 100})"><path d="${a[0]}" fill="${c.jersey}"/><image href="${art}" width="100" height="100"/></g>` : asleep();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${c.back}"/>${man}<g font-family="Wix Madefor Display" font-weight="700" font-size="${size}" letter-spacing="${(-TIGHT * size).toFixed(2)}" fill="${c.ink}">${lines.map((l, i) => `<text x="${LEFT}" y="${(TOP + size * (0.8 + i * LINE)).toFixed(1)}">${esc(l)}</text>`).join("")}</g></svg>`;
}
