/**
 * Lion, the site's own picture (Daston's picks, Dec 28 2026: "Lion", then "Orange cat"; round 1 and 2 in the project notes, brand-identity). She is his real cat and is also on the home screen icon.
 * The divider under a heading is one line that turns into her, and her pose says something: standing up for the ball = watch, pushing it off the edge = unexpected, asleep with her tail over the edge = as expected (most nights) or no games (rare).
 * Her looks come from his own photos, in words only: light orange, soft stripes, a ringed tail that curls at the tip, pale muzzle, chest and paws, big ears, long neck. She does stand like that, for treats.
 * She appears only where the pose tells the reader something, never as decoration, and the words beside her always say the same thing.
 * Units: the divider is y = 0, up is negative, and a sitting cat is about 380 tall. Her orange is hers alone: no text, button or chart uses it.
 */
export type Pose = "watch" | "push" | "nap";
interface Drawing {
  /** how wide the drawing is */ w: number; eye: [number, number] | null; nose: [number, number]; /** x, y, turn */ ball: [number, number, number] | null;
  /** her outline from `start` on; `before` and `after` are the divider either side, `close` goes back along her feet */ shape: string; start: string; before: string; after: string; close: string;
  /** lines inside her: legs, chin */ extra: string; tail: string; /** muzzle, chest, belly, paws */ pale: string; stripes: string;
}
const INK = "#0c1220", FUR = "#ffb968", STRIPE = "#f39a45", PALE = "#ffe9cc", NOSE = "#ee7f7a", BALL = "#e8501a", UNIT = 384, /** room under the divider for a falling ball or a hanging tail */ BELOW = 78, R = 50, TAIL = 26;
const LION: Record<Pose, Drawing> = {
  watch: { w: 470, eye: [280, -294], nose: [320, -270], ball: [392, -318, -18],
    shape: "C140 -40 134 -78 138 -124C142 -172 162 -206 172 -246C180 -266 174 -290 174 -308L180 -376L222 -340Q242 -346 260 -340L300 -374L302 -304C314 -290 330 -278 326 -262C320 -246 304 -243 286 -240C288 -232 290 -230 294 -230C318 -232 336 -244 352 -258C368 -270 390 -254 378 -238C360 -208 322 -190 288 -184C294 -146 292 -120 280 -96C268 -70 264 -44 266 -28C284 -28 302 -20 302 0",
    before: "M0 0H132", start: "M132 0", after: "H470", close: "H232C236 -34 226 -62 208 -72C196 -56 190 -38 190 -26C200 -22 204 -12 202 0",
    extra: "M202 0C204 -12 200 -22 190 -26C190 -38 196 -56 208 -72C226 -62 236 -34 232 0M294 -230C284 -226 276 -220 270 -212",
    tail: "M146 -96C96 -84 50 -108 40 -158C36 -190 64 -202 74 -182",
    pale: "M286 -240C268 -232 256 -214 248 -190C238 -154 238 -116 250 -84L274 -84C292 -112 294 -146 288 -184C282 -196 282 -214 294 -230ZM326 -262C320 -246 304 -243 286 -240C278 -252 284 -266 300 -270ZM352 -258C368 -270 390 -254 378 -238L364 -222L342 -248ZM302 0C302 -20 284 -28 266 -28L234 -18L232 0ZM202 0C204 -12 200 -22 190 -26L144 -18L132 0Z",
    stripes: "M232 -324V-306M254 -324V-306M190 -230Q208 -226 222 -212M174 -192Q200 -190 218 -174M160 -154Q188 -152 208 -136M156 -114Q178 -112 194 -100M324 -226L332 -212M154 -58H176M154 -36H174M250 -56H252" },
  push: { w: 500, eye: [364, -172], nose: [400, -152], ball: [446, 20, 24],
    shape: "C48 -56 46 -122 70 -166C96 -210 160 -212 214 -198C236 -192 250 -190 264 -190L262 -262L304 -230Q326 -236 348 -230L388 -262L388 -190C404 -168 404 -142 390 -128C372 -110 342 -110 316 -114L384 -72C402 -58 386 -32 366 -42L292 -80C288 -56 286 -40 286 -20Q286 0 304 0",
    before: "M0 0H62", start: "M62 0", after: "H352", close: "H228C226 -50 214 -80 176 -80C136 -80 112 -52 112 0",
    extra: "M112 0C112 -52 136 -80 176 -80C214 -80 226 -50 228 0",
    tail: "M72 -158C30 -180 14 -236 34 -282C46 -308 74 -298 64 -276",
    pale: "M316 -114C290 -120 262 -110 250 -84C240 -60 240 -30 240 0H304Q286 0 286 -20C286 -40 288 -56 292 -80ZM400 -160C404 -142 398 -134 390 -128C376 -114 360 -112 344 -112C346 -132 366 -146 400 -160ZM384 -72C402 -58 386 -32 366 -42L350 -50L364 -84Z",
    stripes: "M316 -216V-200M338 -216V-200M102 -172Q116 -154 112 -132M142 -186Q156 -166 152 -142M184 -188Q198 -168 194 -144M224 -180Q236 -164 232 -144M328 -92L324 -82M74 -58H98M72 -94H94" },
  nap: { w: 470, eye: null, nose: [364, -78], ball: null,
    shape: "C36 -10 26 -62 60 -100C104 -148 196 -154 262 -136C284 -130 298 -126 308 -122L306 -186L346 -154Q368 -160 390 -154L430 -186L428 -120C446 -96 446 -62 426 -42C408 -26 390 -24 372 -22C392 -22 400 0 384 0",
    before: "M0 0H70", start: "M70 0", after: "M0 0H470", close: "",
    extra: "M372 -22C340 -20 314 -26 300 -44M262 0C230 -2 204 -14 190 -36",
    tail: "M84 -20C36 -30 22 6 32 38C40 66 70 64 66 42",
    pale: "M426 -42C408 -26 390 -24 372 -22C340 -20 322 -26 308 -40C322 -70 346 -82 368 -82C392 -82 414 -66 426 -42ZM372 -22C392 -22 400 0 384 0H262C290 -4 300 -20 304 -38Q330 -20 372 -22Z",
    stripes: "M358 -140V-124M380 -140V-124M110 -112Q124 -92 120 -68M156 -126Q170 -104 166 -78M204 -128Q218 -108 214 -82M248 -120Q260 -102 256 -80" },
};
const seams = (r: number) => `M0 ${-r}V${r}M${-r} 0H${r}M${-r * 0.72} ${-r * 0.7}Q${-r * 0.1} 0 ${-r * 0.72} ${r * 0.7}M${r * 0.72} ${-r * 0.7}Q${r * 0.1} 0 ${r * 0.72} ${r * 0.7}`;
const ballAt = (x: number, y: number, turn: number) => `<g transform="translate(${x} ${y}) rotate(${turn})"><circle r="${R}" fill="${BALL}" stroke="none"/><path d="${seams(R)}" stroke="#fff" stroke-width="7.5"/></g>`;

/** Her drawing at `h` pixels for a sitting cat. A screen reader skips it: the heading says the same. */
export function lion(pose: Pose, h: number): string {
  const c = LION[pose], s = h / UNIT, line = 1.9 / s, body = c.start + c.shape;
  const tail = (color: string, wide: number, more = "") => `<path d="${c.tail}" stroke="${color}" stroke-width="${wide.toFixed(1)}"${more}/>`, dot = (at: [number, number], r: number, color: string) => `<circle cx="${at[0]}" cy="${at[1]}" r="${r}" fill="${color}" stroke="none"/>`;
  return `<svg class="lion" viewBox="0 -392 ${c.w} ${392 + BELOW}" width="${(c.w * s).toFixed(1)}" height="${((392 + BELOW) * s).toFixed(1)}" fill="none" stroke="${INK}" stroke-width="${line.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${tail(INK, TAIL + line * 1.6)}${tail(FUR, TAIL)}${tail(STRIPE, TAIL, ' stroke-dasharray="14 24" stroke-dashoffset="-24" stroke-linecap="butt"')}<path d="${body}${c.close}Z" fill="${FUR}" stroke="none"/><path d="${c.pale}" fill="${PALE}" stroke="none"/><path d="${c.stripes}" stroke="${STRIPE}" stroke-width="13"/>${c.ball ? ballAt(...c.ball) : ""}<path d="${c.extra}"/><path d="${c.before}${c.shape}${c.after}"/>${dot(c.nose, 9, NOSE)}${c.eye ? dot(c.eye, 13, INK) : '<path d="M326 -92q12 12 24 0M378 -92q12 12 24 0"/>'}</svg>`;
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
