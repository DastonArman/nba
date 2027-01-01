/**
 * A player's face for the iPhone widget, as colored points. A widget that reads through a connector may load no picture, so the site sends the points of our own drawing with the games:
 * the colors first (six letters each), then one letter a point, row by row: "deb6440e2240...|00012...". The first point is always the color behind him.
 * Made once for a man on his team and kept in `widget_faces`; a new drawing has a new address (`artPath`), so it is made again by itself. Drawing needs the .wasm files of src/sharedraw.ts, so the pixels come in from there.
 */
import type { Env } from "./ingest";
import { caught } from "./log";
import { once } from "./once";
import { artPath, hasPoster, poster } from "./playerart";

/** Points a side: a widget node holds 2,000 at most. Raise `FACE_V` when what is saved changes. */
export const SIDE = 44; const COLORS = 40, FACE_V = 2, ABC = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
export interface Man { pid: number; team: string }
/** RGBA, `side` x `side`, of one drawing. */
export type Pixels = (env: Env, svg: string, art: string, side: number) => Promise<Uint8Array>;

/** The round picture the site shows everywhere, as a square with his team's color to the corners. */
export const faceSvg = (m: Man) => { const s = poster(m, 100, false, true), back = /background:(#[0-9a-f]{6})/i.exec(s)?.[1] ?? "#c9ccd1"; return s.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ').replace(/>/, `><rect x="-10" y="-10" width="120" height="120" fill="${back}"/>`); };

/** Pixels to at most 40 colors (median cut), written as one line of text. */
export function pack(rgba: Uint8Array, side = SIDE): string {
  const n = side * side, at = (i: number) => (rgba[i * 4] << 16) | (rgba[i * 4 + 1] << 8) | rgba[i * 4 + 2], back = at(0), rest: number[] = []; for (let i = 0; i < n; i++) if (at(i) !== back) rest.push(i);
  const span = (b: number[]) => { let w = -1, ch = 0; for (let c = 0; c < 3; c++) { let lo = 255, hi = 0; for (const i of b) { const v = rgba[i * 4 + c]; if (v < lo) lo = v; if (v > hi) hi = v; } if (hi - lo > w) { w = hi - lo; ch = c; } } return { w, ch }; };
  const boxes = rest.length ? [{ b: rest, ...span(rest) }] : [];
  while (boxes.length && boxes.length < COLORS - 1) { const k = boxes.reduce((m, x, i) => (x.w * Math.sqrt(x.b.length) > boxes[m].w * Math.sqrt(boxes[m].b.length) ? i : m), 0), { b, w, ch } = boxes[k]; if (w < 2 || b.length < 2) break;
    b.sort((x, y) => rgba[x * 4 + ch] - rgba[y * 4 + ch]); const h = b.length >> 1, l = b.slice(0, h), r = b.slice(h); boxes.splice(k, 1, { b: l, ...span(l) }, { b: r, ...span(r) }); }
  const px = new Array<string>(n).fill(ABC[0]), hex = (v: number) => Math.round(v).toString(16).padStart(2, "0"), pal = [back.toString(16).padStart(6, "0")];
  boxes.forEach(({ b }, k) => { pal.push([0, 1, 2].map((c) => hex(b.reduce((s, i) => s + rgba[i * 4 + c], 0) / b.length)).join("")); for (const i of b) px[i] = ABC[k + 1]; });
  if (pal.length < 2) pal.push(pal[0]); return `${pal.join("")}|${px.join("")}`;
}

const table = (env: Env) => once(env.DB, "widget_faces", () => env.DB.prepare("CREATE TABLE IF NOT EXISTS widget_faces (k TEXT PRIMARY KEY, v TEXT NOT NULL)").run());
/** The faces of these men by player_id. One that can't be drawn is left out, and the widget shows that game with names. */
export async function facesOf(env: Env, men: Man[], pixels: Pixels): Promise<Record<string, string>> {
  if (!men.length) return {}; await table(env);
  const key = (m: Man) => `${FACE_V}:${m.pid}:${m.team}:${hasPoster(m.pid) ? artPath(m.pid) : "jersey"}`, had = new Map((await env.DB.prepare(`SELECT k, v FROM widget_faces WHERE k IN (${men.map(() => "?").join()})`).bind(...men.map(key)).all<{ k: string; v: string }>()).results.map((r) => [r.k, r.v])), out: Record<string, string> = {};
  for (const m of men) { let v = had.get(key(m)); if (!v) { v = await pixels(env, faceSvg(m), hasPoster(m.pid) ? artPath(m.pid) : "", SIDE).then((p) => pack(p)).catch(caught("face for the widget")) || undefined; if (v) await env.DB.prepare("INSERT OR REPLACE INTO widget_faces (k, v) VALUES (?, ?)").bind(key(m), v).run().catch(caught("saving a face for the widget")); }
    if (v) out[m.pid] = v; }
  return out;
}
