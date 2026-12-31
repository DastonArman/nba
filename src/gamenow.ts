/**
 * What is going on in a game that has started, in one line, and which part of home it belongs in. Daston, Dec 28 2026: "at any given moment, im basically looking at the main page to
 * figure out: what games do i want to watch either now or later in the day; anything unexpected happening in any games otherwise I should be aware of or just normal course of business?"
 * The page does the comparing with what we expected before tip, and never prints our margin beside a score. Every word comes from the score, the lead so far and that saved margin: no model writes it.
 * A finished game follows the Last night rule (`surpriseOf`). A live one is replayed minute by minute, and each call is harder to earn than to keep, so a game doesn't hop between groups at every basket.
 * Checked on all 469 games of 2026-27 to Dec 27 (margins from each team's other games): 9% of games are called unexpected after a quarter, 18% at half, 26% after three, 29% at the end, 25% of finals; under one change a game.
 * An upset called at half or after three quarters came true 68% of the time. The first rules tried flagged 72% of games late.
 */
import type { LiveGame } from "./live";
import { nick } from "./rows";
import { routAt, surpriseOf } from "./surprise";

type G = Pick<LiveGame, "state" | "home" | "away">; type S = "home" | "away";
export interface Now { /** what stands out, or "" */ text: string; /** the same beside a clock and above the score, so it repeats neither: "Upset so far", "Close", or "" */ tag: string; /** null: no margin was saved, so nothing can be called expected or not */ odd: boolean | null; /** how much a live game asks for a look: 2 = close at the end, 1 = an upset or a comeback still in reach */ hot: 0 | 1 | 2; /** how a game that is close at the end got there, "The Bulls were down 15 in the 2nd.", or nothing when neither team was ever down 10 */ path?: string }

const FAVORITE = 3, /** points: to earn a call, and to keep it */ UPSET = [5, 1], SHORT = [20, 16], LATE = [5, 8], GONE = [18, 12], GONE_LATE = [12, 8], COMEBACK = 18, HOLE = 15, PATH = 10;
const FULL = 2880, QUARTER = 0.25, END = 0.875;
const an = (n: number) => (n === 8 || n === 11 || n === 18 || (n >= 80 && n < 90) ? "an" : "a");

/** "Upset so far: Nets by 10" without the part the score already says. */
const brief = (text: string) => text.replace(/: .*/, "");
/** The deepest hole of the game and when: the one line under a game that is close at the end. */
function pathOf(g: G, diff: { x: number; y: number }[]): string {
  const q = diff.reduce((a, b) => (Math.abs(b.y) >= Math.abs(a.y) ? b : a), { x: 0, y: 0 }); if (Math.abs(q.y) < PATH) return "";
  return `The ${nick(g[q.y > 0 ? "away" : "home"])} were down ${Math.abs(q.y)} in ${q.x > FULL ? "overtime" : `the ${["1st", "2nd", "3rd", "4th"][Math.max(0, Math.ceil(q.x / 720) - 1)]}`}.`;
}
/** `margin` = home minus away as saved before tip; `diff` = the lead over time, home minus away; `without` = the winner's biggest names who didn't play. */
export function nowOf(g: G, diff: { x: number; y: number }[], margin: number | null, without: string[] = []): Now {
  const m = g.home.score - g.away.score, A = Math.abs(m), lead: S = m >= 0 ? "home" : "away", N = nick(g[lead]), T = nick(g[lead === "home" ? "away" : "home"]);
  const far = (what: string) => `${routAt(margin!, m).favored ? `Much bigger ${what} than expected` : "Should have been close"}: ${N} by ${A}`; // says why it is a surprise, not only that it is
  if (g.state === "post") {
    if (margin === null) return { text: "", tag: "", odd: null, hot: 0 };
    const s = surpriseOf(margin, g), up = /pset/.test(s.tag), less = without.length ? ` without ${without.join(" and ")}` : "";
    const text = !s.big ? "" : up ? `${s.tag}: ${N} won${less}` : s.tag === "Blowout" ? far("win") : `Closer than expected: ${N} by ${A}`;
    return { text, tag: up && s.big ? s.tag + less : brief(text), odd: s.big, hot: 0 };
  }
  const last = diff.at(-1)?.x ?? 0, e = margin ?? 0, fav = margin === null || Math.round(Math.abs(e)) < FAVORITE ? 0 : Math.sign(e);
  if (diff.length < 2) return { text: "", tag: "", odd: margin === null ? null : false, hot: 0 }; // just started, or no plays from ESPN
  let up = false, rout = false, short = false, late = false, gone = false, back = 0, hi = 0, lo = 0, i = 0;
  const step = (x: number, y: number) => { const t = Math.min(1, x / FULL), a = Math.abs(y), keep = (on: boolean, [earn, stay]: number[], v: number) => v >= (on ? stay : earn);
    up = t >= QUARTER && !!fav && y * fav < 0 && keep(up, UPSET, -fav * (y + e * (1 - t)));
    rout = margin !== null && t >= QUARTER && a >= routAt(e, y).lead - (rout ? 4 : 0);
    short = margin !== null && t >= QUARTER && Math.abs(y) < Math.abs(e) * t && keep(short, SHORT, Math.abs(y - e * t)); // a heavy favorite that isn't pulling away
    late = t >= END && a <= LATE[+late]; gone = t >= QUARTER && a >= (t >= END ? GONE_LATE : GONE)[+gone];
    if (back * y < 0) back = 0; if (!back) back = lo <= -COMEBACK && y > 0 ? 1 : hi >= COMEBACK && y < 0 ? -1 : 0; };
  for (const q of diff) { hi = Math.max(hi, q.y); lo = Math.min(lo, q.y); }
  const top = hi, low = lo; hi = lo = 0;
  for (let x = 60, y = 0; x < last; x += 60) { while (i < diff.length && diff[i].x <= x) { y = diff[i++].y; hi = Math.max(hi, y); lo = Math.min(lo, y); } step(x, y); }
  hi = top; lo = low; step(last, m); // ends on the score the page prints, even when the play list is a basket behind
  const t = Math.min(1, last / FULL), hole = Math.max(0, m > 0 ? -lo : hi), most = m > 0 ? hi : -lo, half = t >= 0.5;
  const text = !m ? (t >= END ? "Tied late" : "Tied") : back ? `${N} came back from ${hole} down` : late ? `Close late: ${N} by ${A}` : up ? `Upset so far: ${N} by ${A}` : rout ? far("lead") : short ? `Closer than expected: ${N} by ${A}`
    : most >= HOLE && A <= 7 ? `${T} cut ${an(most)} ${most}-point hole to ${A}` : gone || A >= 15 ? (half ? `${N} running away with it` : `${N} off to a huge start`) : A <= 5 ? `Close: ${N} by ${A}` : `${N} by ${A}`;
  // a hole says where the game was, a lead or a quiet score nothing the score doesn't; close is news only once there is a game to be close
  const tag = back || up || rout || short || late || (t >= END && !m) ? brief(text) : text.includes("-point hole") ? `${T} were down ${most}` : half && A <= 5 ? "Close" : "";
  const hot = late || (t >= END && !m) ? 2 : (up || back) && !gone ? 1 : 0;
  return { text, tag, odd: margin === null ? null : up || rout || short || !!back, hot, ...(hot === 2 ? { path: pathOf(g, diff) } : {}) };
}

/** What a row needs to be placed. `want` = `lit` in src/gamelist.ts: what was tapped, or our pick when nobody has. */
export interface Placed<T> { g: T; now: Now | null; want: boolean; /** a yes someone tapped: it stays until it is over */ yes: boolean; no: boolean; /** can't be watched in New York */ dark: boolean; /** how good a game it is to watch, from src/picks.ts */ score: number }
export interface Groups<T> { live: Placed<T>[]; later: Placed<T>[]; odd: Placed<T>[]; usual: Placed<T>[]; /** no saved margin to judge by */ rest: Placed<T>[]; also: Placed<T>[] }
/** A game nobody asked for is offered only if it is worth it by itself; one close at the end always is. At most this many at once. */
const WORTH = 35, OFFERS = 2;
/**
 * What to watch, what is unexpected, and the rest: every game in exactly one group. In each, games on now come before finished ones, in tip order, except that a game close at the end leads what to watch (Daston's pick "2. The close one gets big", Dec 30 2026; home draws it large).
 * Our pick stays under Watch until it is over, a blowout too. It used to leave at an 18-point lead, and on Dec 29 2026 that took both of our picks that were on (Spurs-Grizzlies, Heat-Mavs) down among the rest
 * minutes before Daston opened the page, scrolled for exactly those two and marked them by hand: "Why weren't the active games that I wanted to watch at the top already".
 */
export function groupsOf<T extends Pick<LiveGame, "id" | "state" | "start">>(all: Placed<T>[]): Groups<T> {
  const l = [...all].sort((a, b) => a.g.start.localeCompare(b.g.start) || a.g.id.localeCompare(b.g.id)), on = l.filter((x) => x.g.state === "in"), pre = l.filter((x) => x.g.state === "pre");
  const mine = on.filter((x) => x.yes || (x.want && !x.dark));
  const offers = on.filter((x) => !mine.includes(x) && !x.no && !x.dark && (x.now?.hot === 2 || (x.now?.hot === 1 && x.score >= WORTH))).sort((a, b) => b.now!.hot - a.now!.hot || b.score - a.score).slice(0, OFFERS);
  const live = on.filter((x) => mine.includes(x) || offers.includes(x)).sort((a, b) => +(b.now?.hot === 2) - +(a.now?.hot === 2)), left = [...on.filter((x) => !live.includes(x)), ...l.filter((x) => x.g.state === "post")], is = (v: boolean | null) => left.filter((x) => (x.now?.odd ?? null) === v);
  return { live, later: pre.filter((x) => x.want), odd: is(true), usual: is(false), rest: is(null), also: pre.filter((x) => !x.want) };
}
/**
 * The games nobody asked for, as home lists them under Watch (Daston's pick "2. Watch, then also on now", Dec 29 2026): on now, with a close 4th quarter first and then the unexpected; and finished, the unexpected first.
 * They used to be split over the page by unexpected and expected, so a game on now could sit below one that was over.
 */
export const firstOf = ({ g, now }: Pick<Placed<Pick<LiveGame, "state" | "home" | "away" | "detail">>, "g" | "now">) => (g.state === "in" && /4th|OT/.test(g.detail) && Math.abs(g.home.score - g.away.score) <= 5 ? 0 : now?.odd ? 1 : 2);
export function alsoOf<T extends Pick<LiveGame, "id" | "state" | "start" | "home" | "away" | "detail">>(s: Groups<T>): { now: Placed<T>[]; done: Placed<T>[] } {
  const l = [...s.odd, ...s.usual, ...s.rest];
  const of = (state: LiveGame["state"]) => l.filter((x) => x.g.state === state).sort((a, b) => firstOf(a) - firstOf(b)); // a stable sort: tip order inside each
  return { now: of("in"), done: of("post") };
}
