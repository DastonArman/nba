/**
 * Lion, the site's own picture (Daston's picks, Dec 28 2026: "Lion", then "Orange cat"; round 1 and 2 in the project notes, brand-identity). She is his real cat and is also on the home screen icon.
 * The divider under a heading is one line that turns into her, and her pose says something: standing up for the ball = watch, neck stretched out to sniff it = unexpected, curled up asleep with her tail around her = as expected (most nights) or no games (rare).
 * Each pose is drawn from its own photos of her, which stay out of the repo: standing from Aug 28 2026 (up on her hind legs for a treat), the sniff from his photo of Dec 28 2026, asleep from Dec 17 2025 (two of her curled on the gray blanket). Long only when she stands or stretches; asleep she is "a cute cinnamon roll" (Daston, Dec 28 2026), never a long loaf.
 * She appears only where the pose tells the reader something, never as decoration, and the words beside her always say the same thing.
 * Units: the divider is y = 0, up is negative, 384 of them make the height asked for, and she stands about 490 tall, 4.5 times as tall as her body is wide, as in his photo. Her orange is hers alone: no text, button or chart uses it.
 */
export type Pose = "watch" | "sniff" | "nap";
interface Drawing {
  /** how wide the drawing is */ w: number; eye: [number, number] | null; nose: [number, number]; /** x, y, turn */ ball: [number, number, number] | null;
  /** her outline from `start` on; `before` and `after` are the divider either side, `close` goes back along her feet */ shape: string; start: string; before: string; after: string; close: string;
  /** lines inside her: legs, closed eyes */ extra: string; /** the arm in front of the ball, and its pale paw */ arm?: string; paw?: string; tail: string; /** muzzle, chest, belly, paws */ pale: string; stripes: string;
  /** curled up only: the tail lies in front of her and ends at `tip`, and her face rests on it */ tip?: [number, number]; face?: string; lids?: string; brow?: string;
}
const INK = "#0c1220", FUR = "#ffb968", STRIPE = "#f6a350", PALE = "#ffe9cc", NOSE = "#ee7f7a", BALL = "#e8501a", UNIT = 384, /** room under the divider for a hanging tail */ BELOW = 78, R = 50, TAIL = 26, /** the same tail, nearer to us when she is curled up */ WRAP = 34;
const LION: Record<Pose, Drawing> = {
  watch: { w: 440, eye: [258, -396], nose: [270, -364], ball: [328, -348, -18],
    shape: "C130 -18 132 -38 131 -56C127 -80 128 -98 129 -116C127 -180 127 -250 131 -305C134 -345 140 -375 152 -400C164 -426 186 -444 212 -452L240 -490Q256 -472 262 -446L284 -474Q292 -446 283 -422C288 -408 288 -390 280 -374C276 -358 264 -348 250 -346C262 -334 246 -315 241 -298C236 -250 230 -210 232 -178C240 -150 242 -120 236 -98C228 -76 212 -66 211 -40C224 -36 232 -18 230 0",
    before: "M0 0H119", start: "M119 0", after: "H440", close: "H190C192 -30 192 -50 188 -66C184 -84 184 -96 188 -108C172 -76 150 -66 144 -44C154 -34 156 -14 154 0",
    extra: "M154 0C156 -14 154 -34 144 -44C150 -66 172 -76 188 -108C184 -96 184 -84 188 -66C192 -50 192 -30 190 0",
    arm: "M172 -326C180 -292 216 -282 246 -294C268 -304 288 -314 300 -324C314 -338 298 -360 280 -350C258 -336 236 -328 212 -330", paw: "M300 -324C314 -338 298 -360 280 -350L262 -340L280 -311Z",
    tail: "M138 -226C126 -262 112 -306 80 -310C58 -312 50 -290 58 -272",
    pale: "M196 -292C184 -240 186 -190 196 -140L188 -108L212 -112C228 -130 238 -150 232 -178C230 -210 236 -250 241 -298L236 -304ZM280 -374C276 -358 264 -348 250 -346L238 -344C236 -362 250 -376 276 -378ZM230 0C232 -18 224 -36 211 -40L190 -32L190 0ZM154 0C156 -14 154 -34 144 -44L128 -30L119 0Z",
    stripes: "M162 -392Q182 -388 198 -374M148 -346Q166 -342 180 -330M142 -262Q158 -258 172 -246M142 -214Q158 -210 172 -198M142 -166Q158 -162 172 -150M142 -116L156 -112" },
  sniff: { w: 580, eye: [428, -294], nose: [461, -268], ball: [522, -246, -18],
    shape: "C14 -18 0 -56 4 -92C8 -160 44 -214 92 -240C150 -268 200 -292 262 -298C300 -300 330 -312 364 -346L388 -402Q410 -376 418 -344L436 -382Q444 -350 440 -322C450 -308 458 -292 463 -274C464 -256 452 -240 434 -240C416 -236 400 -238 388 -240C368 -236 350 -226 338 -210C318 -170 288 -140 262 -120C246 -106 240 -84 240 -60L240 -24C250 -24 262 -16 260 0",
    before: "M0 0H44", start: "M44 0", after: "H580", close: "",
    extra: "M200 0C204 -20 204 -44 198 -70M150 0H176C190 0 192 -18 178 -22C196 -50 188 -92 156 -106",
    tail: "M36 -26C-6 -18 -34 -52 -26 -98C-20 -126 8 -124 8 -104",
    pale: "M388 -240C368 -236 350 -226 338 -210C318 -170 288 -140 262 -120C246 -106 240 -84 240 -60L236 -84C230 -120 250 -150 280 -176C310 -204 340 -232 388 -240ZM463 -274C464 -256 452 -240 434 -240C426 -238 416 -238 410 -238C410 -254 424 -270 446 -276ZM240 -24C250 -24 262 -16 260 0L200 0L204 -20Z",
    stripes: "M112 -222Q136 -206 142 -180M176 -250Q200 -232 204 -204M240 -268Q262 -250 264 -226M56 -178Q86 -166 100 -140M32 -118Q64 -110 82 -88M214 -84L226 -84M214 -54L226 -54M302 -276Q318 -264 320 -248" },
  nap: { w: 460, eye: null, nose: [327, -76], ball: null,
    shape: "C44 -140 100 -206 200 -208C270 -209 330 -184 350 -140",
    before: "M0 0H460", start: "M40 -78", after: "", close: "L330 -10L120 -10Q60 -20 40 -78",
    extra: "M156 -36C112 -62 120 -136 182 -140C220 -141 246 -118 246 -92",
    tail: "M58 -78C62 -34 92 -17 150 -17L320 -17C360 -17 386 -24 404 -46", tip: [404, -46],
    face: "M278 -132L288 -189L317 -156Q344 -157 368 -145L409 -163L395 -107C406 -82 395 -50 370 -39C348 -29 289 -41 272 -59C254 -80 257 -114 278 -132Z",
    lids: "M288 -103Q297 -87 311 -98M350 -90Q359 -74 374 -85",
    pale: "M276 -57C294 -83 311 -86 328 -82C346 -78 360 -69 366 -37C346 -30 291 -42 276 -57Z",
    stripes: "M70 -116Q90 -114 102 -100M108 -160Q128 -150 134 -132M166 -186Q184 -178 188 -164M230 -188Q246 -176 248 -158", brow: "M326 -140L324 -128M354 -134L351 -122" },
};
const seams = (r: number) => `M0 ${-r}V${r}M${-r} 0H${r}M${-r * 0.72} ${-r * 0.7}Q${-r * 0.1} 0 ${-r * 0.72} ${r * 0.7}M${r * 0.72} ${-r * 0.7}Q${r * 0.1} 0 ${r * 0.72} ${r * 0.7}`;
const ballAt = (x: number, y: number, turn: number) => `<g transform="translate(${x} ${y}) rotate(${turn})"><circle r="${R}" fill="${BALL}" stroke="none"/><path d="${seams(R)}" stroke="#fff" stroke-width="7.5"/></g>`;

/** Her drawing at `h` pixels for a sitting cat. A screen reader skips it: the heading says the same. */
export function lion(pose: Pose, h: number): string {
  const c = LION[pose], s = h / UNIT, line = 1.9 / s;
  const dot = (at: [number, number], r: number, color: string) => `<circle cx="${at[0]}" cy="${at[1]}" r="${r}" fill="${color}" stroke="none"/>`;
  const tail = (color: string, wide: number, more = "") => `<path d="${c.tail}" stroke="${color}" stroke-width="${wide.toFixed(1)}"${more}/>`, flat = ' stroke-linecap="butt"';
  const rings = (wide: number) => tail(STRIPE, wide, ` stroke-dasharray="14 24" stroke-dashoffset="-24"${flat}`);
  const fur = (d: string) => `<path d="${d}" fill="${FUR}" stroke="none"/>`, pale = `<path d="${c.pale}" fill="${PALE}" stroke="none"/>`, bands = (d: string) => `<path d="${d}" stroke="${STRIPE}" stroke-width="19"/>`;
  const parts = c.face && c.tip
    // her back starts on the outer edge of her tail's line, however thick the line is at this size
    ? fur(c.start + c.shape + c.close + "Z") + bands(c.stripes) + `<path d="${c.before}${c.extra}"/>` + tail(INK, WRAP + line * 2, flat) + dot(c.tip, WRAP / 2 + line, INK) + tail(FUR, WRAP) + rings(WRAP) + `<path d="M${(41 - line / 2).toFixed(1)} -78${c.shape}"/><path d="${c.face}" fill="${FUR}"/>` + pale + bands(c.brow ?? "") + `<path d="${c.lids}"/>` + dot(c.nose, 9, NOSE)
    : tail(INK, TAIL + line * 1.6) + tail(FUR, TAIL) + rings(TAIL) + fur(c.start + c.shape + c.close + "Z") + pale + bands(c.stripes) + (c.ball ? ballAt(...c.ball) : "") + `<path d="${c.extra}"/><path d="${c.before}${c.shape}${c.after}"/>` + dot(c.nose, 9, NOSE) + (c.eye ? dot(c.eye, 13, INK) : "") + (c.arm ? `<path d="${c.arm}" fill="${FUR}"/><path d="${c.paw}" fill="${PALE}" stroke="none"/><path d="${c.arm}"/>` : "");
  return `<svg class="lion" viewBox="0 -392 ${c.w} ${392 + BELOW}" width="${(c.w * s).toFixed(1)}" height="${((392 + BELOW) * s).toFixed(1)}" fill="none" stroke="${INK}" stroke-width="${line.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${parts}</svg>`;
}
/** Where the divider has to stop and how high it sits, so that it runs into her line. */
const fit = (pose: Pose, h: number) => `--cw:${((LION[pose].w * h) / UNIT).toFixed(1)}px;--fl:${((BELOW * h) / UNIT).toFixed(1)}px`;
/** A heading on the divider that turns into her. */
export const lionHead = (text: string, pose: Pose) => `<div class="lh" style="${fit(pose, 48)}"><h2 class="gh">${text}</h2>${lion(pose, 48)}</div>`;
/** A page with nothing on it, or a day with no games: she is asleep across the page. The empty top of her picture reaches over what is above it, so it must never catch a tap. */
export const lionAsleep = () => `<div class="lz" style="${fit("nap", 240)}">${lion("nap", 240)}</div>`;
/** Her ball, where a game's lead stands: `left` in percent, `top` in pixels. */
export const lionBall = (left: string, top: string) => `<svg class="lb" style="left:${left}%;top:${top}px" viewBox="-52 -52 104 104" fill="none" aria-hidden="true">${ballAt(0, 0, -18)}</svg>`;

/** Her ball as the one mark for "worth watching" (Daston's pick, Dec 28 2026). Orange = worth watching; without `.hit` around it, MARK_CSS in src/gamelist.ts draws the same ball empty. */
export const lionMark = `<svg class="mb" viewBox="-54 -54 108 108" width="27" height="27" fill="none" aria-hidden="true">${ballAt(0, 0, 0)}</svg>`;

export const LION_CSS = `.lh{position:relative;height:60px;margin-top:22px}.lh h2.gh{position:absolute;left:0;bottom:12px;margin:0;min-height:0;line-height:1.5}.lion{position:absolute;right:0;bottom:0;overflow:visible;pointer-events:none}.lh:before,.lz:before,.lz:after{content:"";position:absolute;bottom:calc(var(--fl) - .95px);height:1.9px;background:${INK}}.lh:before{left:0;right:var(--cw)}
.lz{position:relative;height:190px;margin:12px 0 0}.lz .lion{right:auto;left:50%;transform:translateX(-50%)}.lz:before,.lz:after{width:calc(50% - var(--cw)/2 + 18px)}.lz:before{left:-18px}.lz:after{right:-18px}
.lb{position:absolute;width:17px;height:17px;margin:-8.5px}`;
