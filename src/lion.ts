/**
 * Lion, the site's own picture (Daston's picks, Dec 28 2026: "Lion", then "Orange cat"; round 1 and 2 in the project notes, brand-identity). She is his real cat and is also on the home screen icon.
 * The divider under a heading is one line that turns into her, and her pose says something: standing up for the ball = watch, pushing it off the edge = unexpected, asleep with her tail over the edge = as expected (most nights) or no games (rare).
 * Her looks come from his own photos, in words only: light orange, soft stripes, a ringed tail that curls at the tip, pale muzzle, chest and paws, big ears, long neck. She does stand like that, for treats.
 * She appears only where the pose tells the reader something, never as decoration, and the words beside her always say the same thing.
 * Units: the divider is y = 0, up is negative, 384 of them make the height asked for, and she stands about 490 tall, 4.5 times as tall as her body is wide, as in his photo. Her orange is hers alone: no text, button or chart uses it.
 */
export type Pose = "watch" | "push" | "nap";
interface Drawing {
  /** how wide the drawing is */ w: number; eye: [number, number] | null; nose: [number, number]; /** x, y, turn */ ball: [number, number, number] | null;
  /** her outline from `start` on; `before` and `after` are the divider either side, `close` goes back along her feet */ shape: string; start: string; before: string; after: string; close: string;
  /** lines inside her: legs, closed eyes */ extra: string; /** the arm in front of the ball, and its pale paw */ arm?: string; paw?: string; tail: string; /** muzzle, chest, belly, paws */ pale: string; stripes: string;
}
const INK = "#0c1220", FUR = "#ffb968", STRIPE = "#f6a350", PALE = "#ffe9cc", NOSE = "#ee7f7a", BALL = "#e8501a", UNIT = 384, /** room under the divider for a falling ball or a hanging tail */ BELOW = 78, R = 50, TAIL = 26;
const LION: Record<Pose, Drawing> = {
  watch: { w: 440, eye: [258, -396], nose: [270, -364], ball: [328, -348, -18],
    shape: "C130 -18 132 -38 131 -56C127 -80 128 -98 129 -116C127 -180 127 -250 131 -305C134 -345 140 -375 152 -400C164 -426 186 -444 212 -452L240 -490Q256 -472 262 -446L284 -474Q292 -446 283 -422C288 -408 288 -390 280 -374C276 -358 264 -348 250 -346C262 -334 246 -315 241 -298C236 -250 230 -210 232 -178C240 -150 242 -120 236 -98C228 -76 212 -66 211 -40C224 -36 232 -18 230 0",
    before: "M0 0H119", start: "M119 0", after: "H440", close: "H190C192 -30 192 -50 188 -66C184 -84 184 -96 188 -108C172 -76 150 -66 144 -44C154 -34 156 -14 154 0",
    extra: "M154 0C156 -14 154 -34 144 -44C150 -66 172 -76 188 -108C184 -96 184 -84 188 -66C192 -50 192 -30 190 0",
    arm: "M172 -326C180 -292 216 -282 246 -294C268 -304 288 -314 300 -324C314 -338 298 -360 280 -350C258 -336 236 -328 212 -330", paw: "M300 -324C314 -338 298 -360 280 -350L262 -340L280 -311Z",
    tail: "M138 -226C126 -262 112 -306 80 -310C58 -312 50 -290 58 -272",
    pale: "M196 -292C184 -240 186 -190 196 -140L188 -108L212 -112C228 -130 238 -150 232 -178C230 -210 236 -250 241 -298L236 -304ZM280 -374C276 -358 264 -348 250 -346L238 -344C236 -362 250 -376 276 -378ZM230 0C232 -18 224 -36 211 -40L190 -32L190 0ZM154 0C156 -14 154 -34 144 -44L128 -30L119 0Z",
    stripes: "M162 -392Q182 -388 198 -374M148 -346Q166 -342 180 -330M142 -262Q158 -258 172 -246M142 -214Q158 -210 172 -198M142 -166Q158 -162 172 -150M142 -116L156 -112" },
  push: { w: 550, eye: [394, -198], nose: [424, -170], ball: [494, 20, 24],
    shape: "C50 -56 46 -126 66 -166C88 -206 156 -208 216 -202C256 -198 290 -196 308 -214C313 -228 320 -237 334 -244L359 -295Q380 -272 389 -242L407 -276Q413 -247 409 -221C417 -207 422 -189 426 -172C428 -159 417 -149 400 -145C391 -144 384 -142 377 -138C372 -140 366 -142 362 -142L430 -104C448 -90 432 -64 412 -74L334 -112C328 -80 324 -50 324 -20Q324 0 342 0",
    before: "M0 0H62", start: "M62 0", after: "H400", close: "H278C278 -60 266 -106 236 -110L150 -110C122 -106 112 -60 112 0",
    extra: "M112 0C112 -60 122 -106 150 -110L236 -110C266 -106 278 -60 278 0",
    tail: "M68 -160C26 -184 12 -242 34 -290C46 -316 74 -306 64 -284",
    pale: "M377 -142C340 -150 300 -140 290 -112C282 -80 282 -40 278 0L342 0Q324 0 324 -20C324 -50 328 -80 334 -112ZM426 -172C428 -159 417 -149 400 -145C392 -144 387 -144 382 -142C380 -156 392 -174 412 -177ZM430 -104C448 -90 432 -64 412 -74L394 -83L410 -116Z",
    stripes: "M100 -168Q114 -154 110 -134M156 -184Q172 -166 166 -142M214 -182Q230 -166 224 -140M270 -178Q284 -164 280 -148M386 -112L381 -104M76 -78L92 -78M76 -40L90 -40" },
  nap: { w: 530, eye: null, nose: [425, -70], ball: null,
    shape: "C34 -8 28 -56 66 -84C116 -118 230 -122 310 -110C340 -106 362 -106 376 -108L375 -163L409 -136Q428 -141 447 -136L481 -163L480 -106C495 -86 495 -56 478 -39C462 -25 447 -24 431 -22C450 -22 458 0 442 0",
    before: "M0 0H70", start: "M70 0", after: "M0 0H530", close: "",
    extra: "M431 -22C404 -20 382 -26 370 -40M322 0C290 -2 264 -12 250 -30M392 -82Q402 -72 413 -82M437 -82Q447 -72 457 -82",
    tail: "M84 -20C36 -30 22 6 32 38C40 66 70 64 66 42",
    pale: "M478 -39C462 -25 447 -24 431 -22C404 -20 388 -25 376 -37C388 -63 409 -74 428 -74C449 -74 468 -60 478 -39ZM431 -22C450 -22 458 0 442 0L322 0C350 -4 362 -18 368 -36Q392 -20 431 -22Z",
    stripes: "M415 -122L415 -113M441 -122L441 -113M116 -82Q130 -66 124 -44M176 -98Q192 -78 186 -52M238 -100Q254 -82 248 -54M298 -94Q314 -78 308 -54" },
};
const seams = (r: number) => `M0 ${-r}V${r}M${-r} 0H${r}M${-r * 0.72} ${-r * 0.7}Q${-r * 0.1} 0 ${-r * 0.72} ${r * 0.7}M${r * 0.72} ${-r * 0.7}Q${r * 0.1} 0 ${r * 0.72} ${r * 0.7}`;
const ballAt = (x: number, y: number, turn: number) => `<g transform="translate(${x} ${y}) rotate(${turn})"><circle r="${R}" fill="${BALL}" stroke="none"/><path d="${seams(R)}" stroke="#fff" stroke-width="7.5"/></g>`;

/** Her drawing at `h` pixels for a sitting cat. A screen reader skips it: the heading says the same. */
export function lion(pose: Pose, h: number): string {
  const c = LION[pose], s = h / UNIT, line = 1.9 / s, body = c.start + c.shape;
  const tail = (color: string, wide: number, more = "") => `<path d="${c.tail}" stroke="${color}" stroke-width="${wide.toFixed(1)}"${more}/>`, dot = (at: [number, number], r: number, color: string) => `<circle cx="${at[0]}" cy="${at[1]}" r="${r}" fill="${color}" stroke="none"/>`;
  return `<svg class="lion" viewBox="0 -392 ${c.w} ${392 + BELOW}" width="${(c.w * s).toFixed(1)}" height="${((392 + BELOW) * s).toFixed(1)}" fill="none" stroke="${INK}" stroke-width="${line.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${tail(INK, TAIL + line * 1.6)}${tail(FUR, TAIL)}${tail(STRIPE, TAIL, ' stroke-dasharray="14 24" stroke-dashoffset="-24" stroke-linecap="butt"')}<path d="${body}${c.close}Z" fill="${FUR}" stroke="none"/><path d="${c.pale}" fill="${PALE}" stroke="none"/><path d="${c.stripes}" stroke="${STRIPE}" stroke-width="19"/>${c.ball ? ballAt(...c.ball) : ""}<path d="${c.extra}"/><path d="${c.before}${c.shape}${c.after}"/>${dot(c.nose, 9, NOSE)}${c.eye ? dot(c.eye, 13, INK) : ""}${c.arm ? `<path d="${c.arm}" fill="${FUR}"/><path d="${c.paw}" fill="${PALE}" stroke="none"/><path d="${c.arm}"/>` : ""}</svg>`;
}
/** Where the divider has to stop and how high it sits, so that it runs into her line. */
const fit = (pose: Pose, h: number) => `--cw:${((LION[pose].w * h) / UNIT).toFixed(1)}px;--fl:${((BELOW * h) / UNIT).toFixed(1)}px`;
/** A heading on the divider that turns into her. */
export const lionHead = (text: string, pose: Pose) => `<div class="lh" style="${fit(pose, 48)}"><h2 class="gh">${text}</h2>${lion(pose, 48)}</div>`;
/** A day with nothing on: she is asleep across the page. */
export const lionAsleep = () => `<div class="lz" style="${fit("nap", 240)}">${lion("nap", 240)}</div>`;
/** Her ball, where a game's lead stands: `left` in percent, `top` in pixels. */
export const lionBall = (left: string, top: string) => `<svg class="lb" style="left:${left}%;top:${top}px" viewBox="-52 -52 104 104" fill="none" aria-hidden="true">${ballAt(0, 0, -18)}</svg>`;

export const LION_CSS = `.lh{position:relative;height:60px;margin-top:22px}.lh h2.gh{position:absolute;left:0;bottom:12px;margin:0;min-height:0;line-height:1.5}.lion{position:absolute;right:0;bottom:0;overflow:visible}.lh:before,.lz:before,.lz:after{content:"";position:absolute;bottom:calc(var(--fl) - .95px);height:1.9px;background:${INK}}.lh:before{left:0;right:var(--cw)}
.lz{position:relative;height:190px;margin:12px 0 0}.lz .lion{right:auto;left:50%;transform:translateX(-50%)}.lz:before,.lz:after{width:calc(50% - var(--cw)/2 + 18px)}.lz:before{left:-18px}.lz:after{right:-18px}
.lb{position:absolute;width:17px;height:17px;margin:-8.5px}`;
