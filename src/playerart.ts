/**
 * Our own drawings of players: a calm cut-paper poster, head and shoulders, in the colors of the team he is on today (Daston's pick "Posters", Dec 28 2026, over signature moves and
 * comic faces; his ask: "stylized branding of players... We should develop our own similar"). The only home of a player's picture: anything that shows one calls `poster`.
 * A picture holds no team: its background and jersey are clear, and the two colors are drawn behind it from `team`, so a trade needs no new drawing. Pass the team from `players.team_espn_id`.
 * Since Dec 29 2026 these are the second set (his "Yes, all 65 live"): the same look, redrawn richer from each man's current photo.
 * No drawing yet: a small picture is his team's jersey, drawn here (his pick "Team jersey" over initials, a blank figure and an empty spot, Dec 29 2026, after "I hate missing photos"). Large ones (`standing`) and a News story's stay empty. Who still needs drawing is src/facegaps.ts. Never a league or team logo, a number, a grin or a frown: the same picture stands beside an injury.
 * Head coaches are drawn the same way (his ask, Dec 31 2026: "I want to add coaches, any NBA figures"), in a zip top in the team's color where a player has a jersey: `coachPid`.
 * Voices from the shows too, in a dark sweater on light blue: src/voiceface.ts.
 * A new player: look at his current ESPN photo (never copy or trace one), draw him with the words in the project notes (player-art), then run scripts/playerart.py.
 */
import { onWhite } from "./gameline";
import { ART } from "./playerart.data";
import { FACING } from "./playerfacing.data";

/** Raise it when a picture changes, then run the script: phones keep each one for a year. The files are in public/f and Cloudflare serves them itself, without this Worker and without a login: they say nothing about who is looking. */
const ART_V = 2;
/** One man drawn again on his own: his player_id and a number no earlier picture of his had. Raise ART_V instead when the whole set changes. */
const REDRAWN: Record<number, number> = { 4: 4, 8: 4, 9: 3, 11: 3, 12: 4, 13: 3, 14: 3, 16: 3, 17: 4, 21: 3, 24: 3, 25: 3, 26: 3, 28: 4, 34: 3, 39: 3, 40: 3, 42: 4, 43: 3, 46: 3, 48: 4, 51: 4, 52: 4, 61: 4, 62: 4, 64: 4, 65: 3, 66: 3, 67: 3, 69: 3, 70: 4, 71: 3, 74: 3, 75: 3, 78: 3, 79: 3, 85: 3, 90: 3, 95: 4, 99: 3, 100: 5, 103: 3, 104: 3, 109: 3, 111: 3, 114: 3, 115: 3, 118: 3, 119: 3, 120: 3, 121: 3, 122: 3, 123: 4, 126: 4, 128: 3, 132: 3, 133: 3, 135: 4, 136: 3, 138: 3, 143: 3, 145: 4, 146: 3, 147: 4, 150: 3, 152: 4, 153: 3, 155: 3, 156: 3, 158: 4, 159: 3, 162: 3, 164: 3, 166: 3, 168: 3, 170: 3, 171: 3, 172: 3, 173: 4, 174: 3, 177: 4, 179: 3, 186: 4, 187: 4, 194: 3, 195: 3, 198: 3, 199: 3, 200: 3, 203: 3, 205: 3, 207: 4, 209: 3, 210: 4, 211: 3, 212: 3, 213: 4, 218: 3, 223: 4, 224: 4, 225: 3, 226: 3, 227: 4, 228: 3, 229: 4, 230: 3, 231: 3, 239: 4, 246: 3, 247: 3, 249: 3, 250: 3, 253: 4, 254: 4, 255: 3, 257: 3, 259: 4, 261: 3, 262: 3, 263: 3, 264: 3, 265: 3, 273: 3, 274: 4, 280: 4, 283: 4, 286: 4, 287: 4, 288: 3, 290: 3, 292: 3, 294: 4, 295: 3, 297: 3, 298: 4, 300: 3, 301: 3, 304: 3, 305: 3, 307: 3, 308: 3, 313: 3, 316: 3, 317: 4, 319: 3, 321: 3, 323: 3, 324: 3, 326: 3, 327: 3, 332: 3, 334: 3, 335: 3, 340: 3, 342: 3, 343: 3, 345: 3, 350: 4, 351: 3, 354: 3, 356: 4, 358: 4, 359: 3, 366: 4, 367: 3, 368: 4, 369: 3, 371: 3, 376: 3, 378: 4, 379: 3, 382: 3, 383: 3, 384: 4, 385: 3, 386: 3, 387: 4, 388: 4, 389: 3, 390: 3, 392: 4, 393: 3, 397: 4, 404: 4, 408: 3, 409: 3, 411: 3, 412: 3, 413: 4, 414: 3, 415: 4, 416: 4, 417: 4, 421: 3, 425: 3, 427: 3, 428: 3, 430: 3, 431: 3, 433: 4, 434: 4, 435: 3, 437: 3, 438: 3, 439: 3, 442: 3, 444: 3, 445: 3, 446: 4, 447: 3, 449: 3, 451: 3, 452: 3, 455: 3, 457: 4, 458: 3, 459: 3, 463: 3, 464: 3, 466: 3, 468: 3, 471: 3, 473: 3, 475: 3, 477: 3, 478: 3, 479: 3, 484: 4, 485: 3, 488: 3, 489: 4, 490: 3, 491: 3, 492: 3, 493: 4, 495: 3, 499: 3, 500: 3, 501: 4, 502: 3, 507: 4, 508: 3, 511: 3, 513: 3, 514: 3, 516: 3, 520: 3, 522: 3, 524: 4, 525: 3, 527: 3, 528: 3, 529: 4, "-1000000001": 3, "-1000000002": 3, "-1000000003": 3, "-1000000004": 3, "-1000000005": 3, "-1000000006": 3, "-1000000007": 3, "-1000000008": 3, "-1000000009": 3, "-1000000010": 3, "-1000000011": 3, "-1000000012": 3, "-1000000014": 3, "-1000000015": 3, "-1000000017": 3, "-1000000018": 3, "-1000000019": 3, "-1000000021": 3, "-1000000022": 3, "-1000000023": 3, "-1000000024": 3, "-1000000028": 3, "-1000000029": 3, "-1000000031": 3, "-1000000032": 3, "-1000000033": 3, "-1000000035": 3, "-1000000036": 3, "-1000000037": 3, "-1000000038": 3, "-1000000040": 3, "-1000000041": 3, "-1000000042": 3, "-1000000043": 3, "-1000000044": 3, "-1000000045": 3, "-1000000046": 3 };
/** A head coach, by ESPN's coach id, as a number to pass wherever a player_id goes in this file. Below zero, so it is never a player's and never opens a player's page. */
export const coachPid = (espn: string | number): number => -Number(espn);
/** A voice from the shows, by his place in src/voiceface.data.ts, in the same way. Only src/voiceface.ts asks: it knows who a name is. */
const VOICE = 1e9;
export const voicePid = (n: number): number => -(VOICE + n);
const isVoice = (pid: number | null | undefined) => pid != null && pid < -VOICE;
export const artPath = (pid: number, big = false) => `/f/player-${isVoice(pid) ? `v${-pid - VOICE}` : pid < 0 ? `c${-pid}` : pid}${big ? "-big" : ""}-${REDRAWN[pid] ?? ART_V}.webp`;

/** [behind him, his jersey] by ESPN team id. Picked by eye from each team's own colors: light enough behind black hair, and the two far enough apart. Never a light gray: the Mavericks, Rockets and Kings stand on their own color and the Nets and Spurs on a darker gray (his pick "2. A darker gray for two as well", Dec 31 2026). No white jersey: on a white page it eats the bottom of the circle. */
export const POSTER_COLORS: Record<string, [back: string, jersey: string]> = {
  1: ["#bdce34", "#c8102e"], 2: ["#228f54", "#111111"], 3: ["#c8a45c", "#0c2340"], 4: ["#ca2d47", "#111111"], 5: ["#dfb04e", "#860038"], 6: ["#4a90dc", "#002b5e"],
  7: ["#deb644", "#0e2240"], 8: ["#c82d44", "#1d42ba"], 9: ["#dfb84c", "#1d428a"], 10: ["#cf2f48", "#4a0718"], 11: ["#dfb04e", "#002d62"], 12: ["#72acde", "#c8102e"],
  13: ["#deae46", "#552583"], 14: ["#da9a3a", "#98002e"], 15: ["#eee1c6", "#00471b"], 16: ["#77b529", "#0c2340"], 17: ["#8b929d", "#111111"], 18: ["#da8641", "#006bb6"],
  19: ["#4395d3", "#101820"], 20: ["#d52f58", "#003f7d"], 21: ["#d36632", "#1d1160"], 22: ["#d54548", "#111111"], 23: ["#8f68c0", "#2c1345"], 24: ["#8b929d", "#111111"],
  25: ["#dd7457", "#007ac1"], 26: ["#79a3dc", "#4e008e"], 27: ["#cf2c45", "#002b5c"], 28: ["#cfb587", "#ce1141"], 29: ["#8fb0dc", "#12173f"], 30: ["#30b4bf", "#1d1160"],
};
/** Someone without a team: no team's color. */
const NO_TEAM: [string, string] = ["#dfe4ea", "#5b6472"];
/** Behind a voice from the shows, and his sweater: he belongs to no team, whoever he talks about (Daston's pick "Light blue", Dec 31 2026). */
const MEDIA: [string, string] = ["#bfe1f6", "#2f3a4d"];

/** The jersey's trim: a darker shade of the jersey, or a lighter one when it is nearly black. */
const trim = (jersey: string) => { const c = [1, 3, 5].map((i) => parseInt(jersey.slice(i, i + 2), 16)), dark = c[0] + c[1] + c[2] <= 120; return "#" + c.map((v) => (dark ? v + 34 : Math.round(v * 0.68)).toString(16).padStart(2, "0")).join(""); };
/** What both sizes share: his jersey in the team's color, and him over it. */
const drawn = (pid: number, jersey: string, big: boolean) => `<path d="${ART[pid][0]}" fill="${jersey}"/><path d="${ART[pid][1]}" fill="${trim(jersey)}"/><image href="${artPath(pid, big)}" width="100" height="100"/>`;

/** A jersey from the front with nobody in it, and its trim: neck and armholes. */
const EMPTY = "M27 25C31 24 34 21 35 17L42 15C43 27 57 27 58 15L65 17C66 21 69 24 73 25C71 36 74 45 82 50V122H18V50C26 45 29 36 27 25Z", EMPTY_TRIM = "M27 25C29 36 26 45 18 50V56C30 50 34 37 32 23.2C30 24.4 28.5 24.8 27 25ZM73 25C71 36 74 45 82 50V56C70 50 66 37 68 23.2C70 24.4 71.5 24.8 73 25ZM42 15C43 27 57 27 58 15L63 16.3C61.5 34 38.5 34 37 16.3Z";
const jerseyOnly = (jersey: string) => `<g transform="translate(9 11) scale(.82)"><path d="${EMPTY}" fill="${jersey}"/><path d="${EMPTY_TRIM}" fill="${trim(jersey)}"/></g>`;

/** Every jersey's shape, for a page that draws faces on the phone (src/search.ts) and would be 200 KB with the shapes in it: one file, kept for good, in one unit of a hundred. "0" is the empty one. Its address changes with the drawings. */
export const JERSEYS_PATH = `/f/jerseys-${Object.keys(ART).length}-${Object.values(ART).reduce((n, a) => n + a[0].length + a[1].length, 0)}.json`;
const coarse = (d: string) => d.replace(/-?\d+\.\d+/g, (x) => String(Math.round(+x)));
export const jerseysFile = (path: string): Response | null => path !== JERSEYS_PATH ? null : new Response(JSON.stringify({ 0: [EMPTY, EMPTY_TRIM], ...Object.fromEntries(Object.entries(ART).filter(([pid]) => !isVoice(+pid)).map(([pid, [a, b]]) => [pid, [coarse(a), coarse(b)]])) }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=31536000, immutable" } });
/** A team's colors as one draws a face with them: behind him, his jersey, its trim. */
export const kitOf = (team: string): [back: string, jersey: string, trim: string] => { const [back, jersey] = POSTER_COLORS[team] ?? NO_TEAM; return [back, jersey, trim(jersey)]; };

/** How many players have one. */
export const POSTERS = Object.keys(ART).length;
export const hasPoster = (pid: number | null | undefined) => pid != null && Object.hasOwn(ART, pid);
/** His picture, `size` pixels square, or his team's jersey until he is drawn. `round` cuts it to a circle. `close` moves in on the face, for a small picture that has to be recognized. A screen reader skips it: his name is always beside it. */
export function poster(p: { pid: number | null | undefined; team: string | number | null | undefined }, size: number, round = true, close = false): string {
  const him = hasPoster(p.pid), [back, jersey] = isVoice(p.pid) ? MEDIA : POSTER_COLORS[String(p.team ?? "")] ?? NO_TEAM;
  return `<svg class="pl" viewBox="${close && him ? "5 2 90 90" : "0 0 100 100"}" width="${size}" height="${size}" style="background:${back};border-radius:${round ? "50%" : "0"};flex:none;min-width:0;padding:0;border-top:0" aria-hidden="true">${him ? drawn(p.pid!, jersey, false) : jerseyOnly(jersey)}</svg>`;
}
/** Two men in the spot one takes, neither in front of the other ("not one guy blocked", his words on the page before tip, Dec 30 2026): the first top left, the second bottom right. (his pick "1. Two faces", Dec 30 2026, for a team's reason nobody carried alone, after "that generic image sucks to see"). */
export const duo = (a: number | null | undefined, b: number | null | undefined, team: string | number | null | undefined, /** makes a picture open his page (`goFace`) */ go: (pid: number | null | undefined, svg: string) => string = (_, s) => s): string => `<span class="pl2">${go(a, poster({ pid: a, team }, 28, true, true))}${go(b, poster({ pid: b, team }, 28, true, true))}</span>`;

/**
 * The top of a player's or team's page is one big block of the team's color. Where the small picture's color is a lighter one than the team's own, the block takes the team's main color (his pick, Dec 28 2026: "Team's main color, not gray"),
 * with a jersey dark enough to show on it. The Nets' and Spurs' main color is black, which would swallow black hair, so theirs is as dark as hair still shows on.
 */
const MAIN: Record<string, [back: string, jersey: string]> = { 6: ["#0064b1", "#002b5e"], 10: ["#ce1141", "#4a0718"], 17: ["#6a717c", "#111111"], 22: ["#c8323a", "#111111"], 23: ["#6a3c98", "#2c1345"], 24: ["#6f7680", "#111111"] };
export function heroColors(team: string | number | null | undefined): { back: string; jersey: string; ink: string } {
  const [back, jersey] = MAIN[String(team ?? "")] ?? POSTER_COLORS[String(team ?? "")] ?? NO_TEAM;
  return { back, jersey, ink: onWhite(back) >= 4.5 ? "#fff" : "#0c1220" };
}
/** A team's own color for a line on a graph: the jersey, or the main color where the jersey behind a small picture is a shade too dark to tell whose it is. */
export const lineColor = (team: string | number | null | undefined): string => { const t = String(team ?? ""); return (["6", "10", "23"].includes(t) ? MAIN[t][0] : POSTER_COLORS[t]?.[1]) ?? NO_TEAM[1]; };
/** The small picture with nothing behind it, or the empty jersey until he is drawn: for someone standing in a scene in a list (src/pressquotes.ts). */
export const cutout = (p: { pid: number | null | undefined }, jersey: string, size: number): string => `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">${hasPoster(p.pid) ? drawn(p.pid!, jersey, false) : jerseyOnly(jersey)}</svg>`;
/** The same picture drawn large, with nothing behind it: it stands on the block of color. `gray`: he is hurt (his pick over a faded one). "" when he has none. */
export const standing = (pid: number | null | undefined, jersey: string, size: number, gray = false): string =>
  hasPoster(pid) ? `<svg class="st${gray ? " hurt" : ""}" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">${drawn(pid!, jersey, true)}</svg>` : "";
/** Which way his drawing looks. An empty jersey looks nowhere. */
export const looks = (pid: number | null | undefined): "left" | "right" | null => (!hasPoster(pid) || !FACING[pid!] ? null : FACING[pid!] > 0 ? "right" : "left");
