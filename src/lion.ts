/**
 * Lion, the site's own picture (Daston's picks, Dec 28 2026: "Lion", then "Orange cat"; round 1 and 2 in the project notes, brand-identity). She is his real cat and is also on the home screen icon.
 * The divider under a heading is one line that turns into her, and her pose says something: dribbling = watch, pushing the ball off the edge = unexpected, asleep = as expected or no games.
 * She appears only where the pose tells the reader something, never as decoration, and the words beside her always say the same thing.
 * Units: the divider is y = 0, up is negative, and a sitting cat is about 380 tall. Her orange is hers alone: no text, button or chart uses it.
 */
export type Pose = "watch" | "push" | "nap";
interface Drawing { /** how wide the drawing is */ w: number; eye: [number, number] | null; /** x, y, turn */ ball: [number, number, number] | null; line: string; /** tail and hind leg */ extra: string; body: string; stripes: string }
const INK = "#0c1220", FUR = "#ffb052", STRIPE = "#f0862a", BALL = "#e8501a", UNIT = 384, /** room under the divider for a ball on its way down */ BELOW = 78, R = 50;
const LION: Record<Pose, Drawing> = {
  watch: { w: 470, eye: [290, -292], ball: [400, -54, -18],
    line: "M0 0H168C122 0 98 -28 104 -70C108 -148 150 -210 192 -246C184 -264 184 -290 184 -308L190 -374L234 -338Q254 -344 272 -338L312 -370L314 -302C326 -286 338 -274 334 -260C328 -244 312 -240 296 -238C298 -222 300 -212 299 -200L370 -192C390 -188 388 -160 368 -160L286 -152C276 -124 270 -106 272 -76L276 -34Q278 0 306 0H470",
    extra: "M112 -14C62 -8 34 -46 50 -92C58 -118 82 -124 88 -146",
    body: "M168 0C122 0 98 -28 104 -70C108 -148 150 -210 192 -246C184 -264 184 -290 184 -308L190 -374L234 -338Q254 -344 272 -338L312 -370L314 -302C326 -286 338 -274 334 -260C328 -244 312 -240 296 -238C298 -222 300 -212 299 -200L370 -192C390 -188 388 -160 368 -160L286 -152C276 -124 270 -106 272 -76L276 -34Q278 0 306 0Z",
    stripes: "M128 -146Q158 -146 176 -124M108 -92Q142 -94 162 -74M112 -40Q140 -44 158 -30M240 -338V-312M264 -338V-314" },
  push: { w: 500, eye: [364, -172], ball: [442, 20, 24],
    line: "M0 0H62C48 -56 46 -122 70 -166C96 -210 160 -212 214 -198C236 -192 250 -190 264 -190L262 -262L304 -230Q326 -236 348 -230L388 -262L388 -190C404 -168 404 -142 390 -128C372 -110 342 -110 316 -114L384 -72C402 -58 386 -32 366 -42L292 -80C288 -56 286 -40 286 -20Q286 0 304 0H352",
    extra: "M66 -160C28 -190 22 -250 44 -290C54 -308 44 -326 26 -326M112 0C112 -52 136 -80 176 -80C214 -80 226 -50 228 0",
    body: "M62 0C48 -56 46 -122 70 -166C96 -210 160 -212 214 -198C236 -192 250 -190 264 -190L262 -262L304 -230Q326 -236 348 -230L388 -262L388 -190C404 -168 404 -142 390 -128C372 -110 342 -110 316 -114L384 -72C402 -58 386 -32 366 -42L292 -80C288 -56 286 -40 286 -20Q286 0 304 0H228C226 -50 214 -80 176 -80C136 -80 112 -52 112 0Z",
    stripes: "M112 -200Q124 -176 118 -150M156 -206Q168 -182 162 -152M202 -200Q212 -178 206 -152M318 -232V-208M340 -232V-210" },
  nap: { w: 470, eye: null, ball: null,
    line: "M0 0H96C52 -8 40 -62 66 -108C102 -170 190 -190 262 -168C284 -161 298 -150 308 -140L306 -196L346 -166Q368 -172 390 -166L430 -196L428 -132C446 -106 446 -72 426 -52C408 -34 380 -30 352 -32C330 -30 312 -20 306 0H470",
    extra: "M306 0C250 -4 200 -10 168 -44",
    body: "M96 0C52 -8 40 -62 66 -108C102 -170 190 -190 262 -168C284 -161 298 -150 308 -140L306 -196L346 -166Q368 -172 390 -166L430 -196L428 -132C446 -106 446 -72 426 -52C408 -34 380 -30 352 -32C330 -30 312 -20 306 0Z",
    stripes: "M116 -156Q134 -132 130 -104M168 -174Q184 -148 180 -116M222 -174Q236 -150 232 -122M360 -168V-146M382 -168V-148" },
};
const seams = (r: number) => `M0 ${-r}V${r}M${-r} 0H${r}M${-r * 0.72} ${-r * 0.7}Q${-r * 0.1} 0 ${-r * 0.72} ${r * 0.7}M${r * 0.72} ${-r * 0.7}Q${r * 0.1} 0 ${r * 0.72} ${r * 0.7}`;
const ballAt = (x: number, y: number, turn: number) => `<g transform="translate(${x} ${y}) rotate(${turn})"><circle r="${R}" fill="${BALL}" stroke="none"/><path d="${seams(R)}" stroke="#fff" stroke-width="7.5"/></g>`;

/** Her drawing at `h` pixels for a sitting cat. A screen reader skips it: the heading says the same. */
export function lion(pose: Pose, h: number): string {
  const c = LION[pose], s = h / UNIT;
  return `<svg class="lion" viewBox="0 -392 ${c.w} ${392 + BELOW}" width="${(c.w * s).toFixed(1)}" height="${((392 + BELOW) * s).toFixed(1)}" fill="none" stroke="${INK}" stroke-width="${(1.9 / s).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${c.body}" fill="${FUR}" stroke="none"/><path d="${c.stripes}" stroke="${STRIPE}"/><path d="${c.extra}"/><path d="${c.line}"/>${c.eye ? `<circle cx="${c.eye[0]}" cy="${c.eye[1]}" r="13" fill="${INK}" stroke="none"/>` : '<path d="M334 -104q12 12 24 0M384 -104q12 12 24 0"/>'}${c.ball ? ballAt(...c.ball) : ""}</svg>`;
}
/** Where the divider has to stop and how high it sits, so that it runs into her line. */
const fit = (pose: Pose, h: number) => `--cw:${((LION[pose].w * h) / UNIT).toFixed(1)}px;--fl:${((BELOW * h) / UNIT).toFixed(1)}px`;
/** A heading on the divider that turns into her. */
export const lionHead = (text: string, pose: Pose) => `<div class="lh" style="${fit(pose, 48)}"><h2 class="gh">${text}</h2>${lion(pose, 48)}</div>`;
/** A day with nothing on: she is asleep across the page. */
export const lionAsleep = () => `<div class="lz" style="${fit("nap", 240)}">${lion("nap", 240)}</div>`;
/** Her ball, where a game's lead stands: `left` in percent, `top` in pixels. */
export const lionBall = (left: string, top: string) => `<svg class="lb" style="left:${left}%;top:${top}px" viewBox="-52 -52 104 104" fill="none" aria-hidden="true">${ballAt(0, 0, -18)}</svg>`;

export const LION_CSS = `.lh{position:relative;height:60px;margin-top:12px}.lh h2.gh{position:absolute;left:0;bottom:12px;margin:0;min-height:0;line-height:1.5}.lion{position:absolute;right:0;bottom:0;overflow:visible}.lh:before,.lz:before,.lz:after{content:"";position:absolute;bottom:calc(var(--fl) - .95px);height:1.9px;background:${INK}}.lh:before{left:0;right:var(--cw)}
.lz{position:relative;height:190px;margin:12px 0 0}.lz .lion{right:auto;left:50%;transform:translateX(-50%)}.lz:before,.lz:after{width:calc(50% - var(--cw)/2 + 18px)}.lz:before{left:-18px}.lz:after{right:-18px}
.lb{position:absolute;width:17px;height:17px;margin:-8.5px}`;
