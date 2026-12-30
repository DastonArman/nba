/**
 * Lion, the site's own picture (Daston's picks, Dec 28 2026: "Lion", then "Orange cat"; round 1 and 2 in the project notes, brand-identity). She is his real cat and is also on the home screen icon.
 * The divider under a heading is one line that turns into her, and her pose says something: standing up for the ball = watch, neck stretched out to sniff it = unexpected, curled up asleep with her tail around her = as expected (most nights) or no games (rare).
 * Each pose is drawn from its own photos of her, which stay out of the repo: standing from Aug 28 2026 (up on her hind legs for a treat), the sniff from his photo of Dec 28 2026, asleep from Dec 17 2025 (two of her curled on the gray blanket). Long only when she stands or stretches; asleep she is "a cute cinnamon roll" (Daston, Dec 28 2026), never a long loaf.
 * She appears only where the pose tells the reader something, never as decoration, and the words beside her always say the same thing.
 * She moves and can be touched (his picks, Dec 28 2026; project notes, lion-motion): src/lionlive.ts does that with the parts named here, and `reach` is her big stretch, a fourth drawing shown only while she stretches. Without that script, or with Reduce Motion on, this file's picture is the whole of her.
 * Units: the divider is y = 0, up is negative, 384 of them make the height asked for, and she stands about 490 tall, 4.5 times as tall as her body is wide, as in his photo. Her orange is hers alone: no text, button or chart uses it.
 */
export type Pose = "watch" | "sniff" | "nap";
/** `reach` is her big stretch out of the sniff: long and low, both front paws out. Never a pose of its own. */
type Fig = Pose | "reach";
interface Drawing {
  /** how wide the drawing is */ w: number; eye: [number, number] | null; nose: [number, number]; /** x, y, turn */ ball: [number, number, number] | null;
  /** her outline from `start` on; `before` and `after` are the divider either side, `close` goes back along her feet */ shape: string; start: string; before: string; after: string; close: string;
  /** lines inside her: legs, closed eyes */ extra: string; /** the arm in front of the ball, and its pale paw */ arm?: string; paw?: string; tail: string; /** muzzle, chest, belly, paws */ pale: string; stripes: string;
  /** curled up only: the tail lies in front of her and ends at `tip`, and her face rests on it */ tip?: [number, number]; face?: string; lids?: string; brow?: string;
}
export const INK = "#0c1220", FUR = "#ffb968", STRIPE = "#f6a350", PALE = "#ffe9cc", NOSE = "#ee7f7a", BALL = "#e8501a", UNIT = 384, /** room under the divider for a hanging tail */ BELOW = 78, R = 50, TAIL = 26, /** the same tail, nearer to us when she is curled up */ WRAP = 34;
export const LION: Record<Fig, Drawing> = {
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
  // from his video of Aug 2 2025: lying long on the printer with both front paws out to the bedroom door handle, rump high, head low between her arms
  reach: { w: 662, eye: [478, -104], nose: [511, -82], ball: [604, -246, -18],
    shape: "C62 -50 52 -120 64 -165C74 -204 100 -222 132 -216C200 -196 290 -140 372 -112C390 -108 400 -118 408 -130L424 -186Q442 -170 450 -150L478 -180Q490 -154 486 -130C504 -118 516 -98 514 -80C512 -62 498 -50 480 -48C500 -42 560 -36 600 -34C624 -34 626 -2 604 0",
    before: "M0 0H70", start: "M70 0", after: "H662", close: "H392C372 -8 300 -52 206 -94C186 -70 170 -34 160 0",
    extra: "M392 0C372 -8 300 -52 206 -94C186 -70 170 -34 160 0M474 -24C520 -19 566 -17 600 -17M140 -160C182 -158 212 -128 206 -94",
    tail: "M84 -190C60 -240 52 -300 78 -342C94 -368 122 -356 112 -332",
    pale: "M514 -80C512 -62 498 -50 480 -48L464 -50C466 -66 484 -80 510 -86ZM604 0C626 -2 624 -34 600 -34L572 -35L574 0Z",
    stripes: "M160 -190Q174 -178 174 -158M218 -168Q232 -156 231 -137M276 -143Q289 -132 288 -114M330 -119Q342 -109 341 -93M90 -150Q112 -146 124 -130M82 -100Q104 -98 116 -84M442 -148L440 -136" },
};
/** What each drawing can do that the still picture can't. `foot` is where she stands (she grows and leans from there), `end` where the divider picks up again, `flick` and `up` are her tail mid-flick and held high, `ears` swaps her ear tips for ones laid back, `happy` and `cross` are her eye closed in a squint and narrowed, `touch` is the part of the picture that takes a finger. */
export interface Move { foot: number; end?: number; flick: string; up: string; ears: [string, string][]; shoulder?: [number, number]; happy?: string; cross?: string; heart: [number, number]; z?: [number, number]; eye2?: [number, number]; touch: [number, number, number, number] }
export const MOVES: Record<Fig, Move> = {
  watch: { end: 230, foot: 175, flick: "M138 -226C122 -264 98 -314 64 -306C42 -300 42 -272 60 -262", up: "M138 -226C120 -272 104 -334 98 -378C94 -404 72 -404 70 -382",
    ears: [["L240 -490", "L228 -480"], ["L284 -474", "L296 -462"]], shoulder: [190, -318], happy: "M244 -392Q258 -410 272 -392", cross: "M243 -404L273 -390", heart: [262, -520], touch: [30, -520, 380, 540] },
  sniff: { end: 260, foot: 150, flick: "M36 -26C-12 -12 -48 -42 -44 -92C-40 -124 -10 -130 -6 -108", up: "M36 -26C2 -30 -24 -84 -22 -146C-20 -178 8 -180 8 -158",
    ears: [["L388 -402", "L376 -394"], ["L436 -382", "L448 -370"]], happy: "M414 -290Q428 -308 442 -290", cross: "M413 -302L443 -288", heart: [420, -430], touch: [-40, -420, 640, 440] },
  nap: { foot: 230, flick: "M58 -78C62 -34 92 -17 150 -17L320 -17C362 -17 394 -32 408 -66", up: "M58 -78C62 -34 92 -17 150 -17L320 -17C364 -17 398 -36 404 -74",
    ears: [["L288 -189", "L272 -178"], ["L409 -163", "L422 -142"]], heart: [340, -230], z: [372, -200], eye2: [362, -86], touch: [20, -230, 420, 250] },
  reach: { end: 604, foot: 115, flick: "M84 -190C56 -236 40 -296 62 -340C78 -368 108 -362 100 -336", up: "M84 -190C72 -250 70 -320 84 -372C92 -398 118 -392 112 -368",
    ears: [["L424 -186", "L412 -176"], ["L478 -180", "L490 -168"]], happy: "M465 -100Q478 -115 491 -102", cross: "M466 -108L492 -98", heart: [470, -250], touch: [0, 0, 0, 0] },
};
const seams = (r: number) => `M0 ${-r}V${r}M${-r} 0H${r}M${-r * 0.72} ${-r * 0.7}Q${-r * 0.1} 0 ${-r * 0.72} ${r * 0.7}M${r * 0.72} ${-r * 0.7}Q${r * 0.1} 0 ${r * 0.72} ${r * 0.7}`;
const ballAt = (x: number, y: number, turn: number) => `<g transform="translate(${x} ${y}) rotate(${turn})"><circle r="${R}" fill="${BALL}" stroke="none"/><path d="${seams(R)}" stroke="#fff" stroke-width="7.5"/></g>`;

const HEART = "M0 20C-34 -4 -28 -32 -10 -32C-4 -32 0 -27 0 -22C0 -27 4 -32 10 -32C28 -32 34 -4 0 20Z";
/** One drawing. It looks the same as it always has; the groups and class names are there for src/lionlive.ts to move: `la` all of her, `lf` what fades in after her outline is drawn, `lt` her tail, `lln` her outline, `ldv` the divider beside her. */
function figure(fig: Fig, h: number, more = ""): string {
  const c = LION[fig], m = MOVES[fig], s = h / UNIT, line = 1.9 / s, nap = fig === "nap", wide = nap ? WRAP : TAIL, flat = ' stroke-linecap="butt"';
  const dot = (cls: string, at: [number, number], r: number, color: string, tf = "") => `<circle${cls && ` class="${cls}"`} cx="${at[0]}" cy="${at[1]}" r="${r}" fill="${color}" stroke="none"${tf}/>`;
  const tail = (color: string, w: number, x = "") => `<path class="lt" d="${c.tail}" stroke="${color}" stroke-width="${w.toFixed(1)}"${x}/>`, rings = tail(STRIPE, wide, ` stroke-dasharray="14 24" stroke-dashoffset="-24"${flat}`);
  const pale = `<path d="${c.pale}" fill="${PALE}" stroke="none"/>`, bands = (d: string) => `<path d="${d}" stroke="${STRIPE}" stroke-width="19"/>`, fur = `<path class="lfur" d="${c.start + c.shape + c.close}Z" fill="${FUR}" stroke="none"/>`;
  const ball = c.ball ? `<g class="lbl" transform="translate(${c.ball[0]} ${c.ball[1]}) rotate(${c.ball[2]})"><circle r="${R}" fill="${BALL}" stroke="none"/><path d="${seams(R)}" stroke="#fff" stroke-width="7.5"/></g>` : "";
  // only seen when she is touched: one heart, and the z's of her sleep
  const heart = `<g class="lhr" opacity="0"><path d="${HEART}" fill="${NOSE}"/></g>`, zs = nap ? [(8 + h * 0.03) / s, (11 + h * 0.04) / s].map((f) => `<text class="lzz" font-size="${f.toFixed(0)}" font-weight="700" fill="${INK}" stroke="none" opacity="0">z</text>`).join("") : "";
  let parts: string;
  if (nap && c.face && c.tip && m.eye2) {
    const [l1, l2] = (c.lids ?? "").split("M").filter(Boolean).map((x) => `M${x}`), shut = ` transform="translate(${m.eye2[0]} ${m.eye2[1]}) scale(1 0) translate(${-m.eye2[0]} ${-m.eye2[1]})"`;
    // her back starts on the outer edge of her tail's line, however thick the line is at this size
    parts = `<path class="ldv" d="${c.before}"/><g class="la"><g class="lbd lf">${fur}${bands(c.stripes)}<path d="${c.extra}"/></g><g class="lf">${tail(INK, WRAP + line * 2, flat)}<circle class="ltp" cx="${c.tip[0]}" cy="${c.tip[1]}" r="${(WRAP / 2 + line).toFixed(1)}" fill="${INK}" stroke="none"/>${tail(FUR, WRAP)}${rings}</g><g class="lbd"><path class="lln" d="M${(41 - line / 2).toFixed(1)} -78${c.shape}"/></g>`
      + `<g class="lfc lf"><path class="lfp" d="${c.face}" fill="${FUR}"/>${pale}${bands(c.brow ?? "")}<path d="${l1}"/><path class="lld" d="${l2}"/>${dot("ley", m.eye2, 11, INK, shut)}${dot("", c.nose, 9, NOSE)}</g>${heart}${zs}</g>`;
  } else {
    const eye = c.eye ? dot("ley", c.eye, 13, INK) + `<path class="lhp" d="${m.happy}" stroke-width="${Math.max(line, 7).toFixed(1)}" opacity="0"/>` : "", arm = c.arm ? `<g class="larm"><path d="${c.arm}" fill="${FUR}"/><path d="${c.paw}" fill="${PALE}" stroke="none"/><path d="${c.arm}"/></g>` : "";
    // her ball stays out of the stretch drawing's group, so it keeps its shape while she grows
    parts = `<path class="ldv2" d="M0 0H${c.w}" opacity="0"/><g class="la"><g class="lf">${tail(INK, TAIL + line * 1.6)}${tail(FUR, TAIL)}${rings}${fur}${pale}${bands(c.stripes)}${fig === "reach" ? "" : ball}<path d="${c.extra}"/></g><path class="lln" d="${c.start}${c.shape}"/><g class="lf">${dot("", c.nose, 9, NOSE)}${eye}${arm}</g>${heart}</g>${fig === "reach" ? ball : ""}<path class="ldv" d="${c.before}M${m.end} 0${c.after}"/>`;
  }
  const [x, y, w, t] = m.touch;
  return `<svg class="lion${fig === "reach" ? " alt" : ""}" data-pose="${fig}" data-h="${h}" viewBox="0 -392 ${c.w} ${392 + BELOW}" width="${(c.w * s).toFixed(1)}" height="${((392 + BELOW) * s).toFixed(1)}" fill="none" stroke="${INK}" stroke-width="${line.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${more}>${parts}${w ? `<rect class="ltc" x="${x}" y="${y}" width="${w}" height="${t}" fill="transparent" stroke="none"/>` : ""}</svg>`;
}
/** Her drawing at `h` pixels for a sitting cat. A screen reader skips it: the heading says the same. Sniffing, her stretch comes with her, unseen until she stretches. */
export const lion = (pose: Pose, h: number): string => figure(pose, h) + (pose === "sniff" ? figure("reach", h, ' style="opacity:0"') : "");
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

export const LION_CSS = `.lh{position:relative;height:60px;margin-top:22px}.lh h2.gh{position:absolute;left:0;bottom:12px;margin:0;min-height:0;line-height:1.5}.lion{position:absolute;right:0;bottom:0;overflow:visible;pointer-events:none}.lh:before,.lz:before,.lz:after{content:"";position:absolute;bottom:calc(var(--fl) - .95px);height:1.9px;background:${INK}}.lh:before{left:0;right:var(--cw);transform-origin:left}.lh.draw:before{transform:scaleX(0)}.lh.draw.go:before{transform:none;transition:transform .33s ease-in}
.lh,.lz{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}.lion{will-change:transform;touch-action:manipulation;-webkit-tap-highlight-color:transparent}.lion text{font-family:inherit}.lion .ltc.on{pointer-events:all;cursor:pointer}
.lz{position:relative;height:190px;margin:12px 0 0}.lz .lion{right:auto;left:50%;transform:translateX(-50%)}.lz:before,.lz:after{width:calc(50% - var(--cw)/2 + 18px)}.lz:before{left:-18px}.lz:after{right:-18px}
.lb{position:absolute;width:17px;height:17px;margin:-8.5px}`;
