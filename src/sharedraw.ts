/** Turns the layout of src/sharepic.ts into a PNG inside the Worker, about a tenth of a second and no outside service. Only src/index.ts imports this file: tests can't load the two .wasm files the way a Worker does. */
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import resvgWasm from "@resvg/resvg-wasm/index_bg.wasm";
import decodeWebp, { init as initWebp } from "@jsquash/webp/decode";
import webpWasm from "@jsquash/webp/codec/dec/webp_dec.wasm";
import type { Env } from "./ingest";
import { caught } from "./log";
import { artPath, hasPoster } from "./playerart";
import { pngOf } from "./png";
import { boldFile } from "./sharefont";
import type { ShareCard } from "./sharecard";
import { pictureSvg, picVersion } from "./sharepic";

let ready: Promise<unknown> | null = null;
const wasm = () => (ready ??= Promise.all([initWasm(resvgWasm), initWebp(webpWasm)]).catch((e) => { ready = null; throw e; }));
/** The decoder hands its pixels over in a browser's ImageData, which a Worker doesn't have. */
const g = globalThis as unknown as { ImageData?: unknown };
g.ImageData ??= class { constructor(public data: Uint8ClampedArray, public width: number, public height: number) {} };

/** His drawing as a PNG address: the site keeps them as WebP, which the renderer can't read. */
const artOf = async (env: Env, pid: number | null): Promise<string> => (hasPoster(pid) ? asPng(env, artPath(pid!, true)) : "");
async function asPng(env: Env, path: string): Promise<string> {
  if (!env.ASSETS) return "";
  const r = await env.ASSETS.fetch(`https://dastonarman.com${path}`); if (!r.ok) throw new Error(`player picture: ${r.status}`);
  const i = await decodeWebp(await r.arrayBuffer()), b = await pngOf(i.data, i.width, i.height);
  let s = ""; for (let k = 0; k < b.length; k += 8192) s += String.fromCharCode(...b.subarray(k, k + 8192)); return `data:image/png;base64,${btoa(s)}`;
}
export async function drawPicture(env: Env, p: { q: string; pid: number | null; team: string }): Promise<Uint8Array> {
  await wasm(); const art = await artOf(env, p.pid).catch(caught("player on a shared answer")); // without him the question still stands alone
  const r = new Resvg(pictureSvg(p, art || ""), { font: { fontBuffers: [boldFile()], defaultFontFamily: "Wix Madefor Display" } });
  try { const x = r.render(); try { return x.asPng(); } finally { x.free(); } } finally { r.free(); }
}
/** The picture at a shared link's own address plus ".png". Only a link that opens gets here (src/index.ts), and it is drawn once: the version in the address is ours, whatever was asked for. */
export async function sharedPicture(env: Env, ctx: ExecutionContext, url: URL, card: ShareCard): Promise<Response> {
  const key = new Request(`${url.origin}${url.pathname}?v=${picVersion(card)}`), had = await caches.default.match(key); if (had) return had;
  const r = new Response(await drawPicture(env, card), { headers: { "content-type": "image/png", "cache-control": card.done ? "public, max-age=604800" : "public, max-age=60", "x-robots-tag": "noindex" } });
  ctx.waitUntil(caches.default.put(key, r.clone())); return r;
}
/** A face for the iPhone widget (src/widgetface.ts): drawn four times too large, then each point is the average of its sixteen, so a small one stays clear. */
export async function facePixels(env: Env, svg: string, art: string, side: number): Promise<Uint8Array> {
  await wasm(); const pic = art ? await asPng(env, art) : ""; if (art && !pic) throw new Error("no picture files here");
  const r = new Resvg(art ? svg.replace(art, pic) : svg, { fitTo: { mode: "width", value: side * 4 } });
  try { const x = r.render(); try { const p = x.pixels, w = x.width, o = new Uint8Array(side * side * 4); for (let i = 0; i < side * side; i++) for (let c = 0; c < 4; c++) { let s = 0; for (let k = 0; k < 16; k++) s += p[((Math.floor(i / side) * 4 + (k >> 2)) * w + (i % side) * 4 + (k & 3)) * 4 + c]; o[i * 4 + c] = Math.round(s / 16); } return o; } finally { x.free(); } } finally { r.free(); }
}
