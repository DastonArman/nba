/**
 * "Want to watch" and "not for us", one tap on a game in the list (his ask, Dec 27 2026: "if we're thinking this is stupid ranking, I want to be able to give that
 * feedback right then and there"), and what the picks learn from them. Only Daston and Deanna: the route sits behind the sign-in, so a visitor has none.
 * Rules: optional; a game nobody tapped is never a no; the last state counts, so undoing leaves nothing behind; a tap after tip-off is kept but teaches nothing,
 * because by then the score is known; when the two of them disagree on a game, it teaches nothing.
 * The learning starts from the hand-set weights in src/picks.ts and is worked out again from every tap each time, so the order of taps never matters:
 * pairs of games from one night, "this one over that one", a logistic model, and a pull back to the hand-set weights. Checked with Gemini (Dec 27 2026).
 */
import type { Env } from "./ingest";
import type { Pick } from "./picks";
import { homeSql, isHome } from "./house";

export type Parts = Pick["parts"];
/** How much each part of the score counts: 1 = as set by hand. `late` = points for a tip at 10 PM Eastern or later. TV is a fact, not a taste, so it never moves. */
export interface Learned { good: number; close: number; stars: number; follow: number; late: number; /** pairs behind it, in full-weight units */ from: number }
export const NOTHING_LEARNED: Learned = { good: 1, close: 1, stars: 1, follow: 1, late: 0, from: 0 };
export const scoreWith = (l: Learned, p: Parts, late: boolean) => p.good * l.good + p.close * l.close + p.stars * l.stars + p.follow * l.follow + p.tv + (late ? l.late : 0);
export const isLate = (tip: string) => { const h = +new Date(tip).toLocaleString("en-US", { hour: "numeric", hourCycle: "h23", timeZone: "America/New_York" }); return h >= 22 || h < 4; };

export type Tap = 1 | -1;
/** One game as it stood when somebody tapped that night. */
export interface Seen { id: string; parts: Parts; late: boolean; pick: boolean }
export interface TapRow { night: string; event_id: string; who: string; tap: Tap; late_tap: number }

/** 15 points apart = about 3 to 1 that the better one is wanted. */
const SCALE = 15;
/** How far taps may pull a weight: small, so a few taps only settle close calls. */
const PULL = 0.25, NIGHT_MOST = 1.5, HINT = 0.2;
interface Pair { x: number[]; w: number; /** one wanted, one not: both said out loud */ clear: boolean }
const KEYS = ["good", "close", "stars", "follow"] as const;

/** "Wanted over not wanted" counts fully. A wanted game we hadn't picked also beats the picks nobody touched, and those beat a "not for us", each at a fifth. */
export function pairsOf(nights: Map<string, Seen[]>, taps: TapRow[]): Pair[] {
  const out: Pair[] = [];
  for (const [night, games] of nights) {
    const said = new Map<string, number | null>();
    for (const t of taps) if (t.night === night && !t.late_tap) said.set(t.event_id, said.has(t.event_id) && said.get(t.event_id) !== t.tap ? null : t.tap);
    const yes = games.filter((g) => said.get(g.id) === 1), no = games.filter((g) => said.get(g.id) === -1), quiet = games.filter((g) => g.pick && !said.has(g.id)), pairs: Pair[] = [];
    const add = (a: Seen, b: Seen, w: number) => pairs.push({ w, clear: w === 1, x: [...KEYS.map((k) => (a.parts[k] - b.parts[k]) / SCALE), +a.late - +b.late, (a.parts.tv - b.parts.tv) / SCALE] });
    for (const a of yes) for (const b of no) add(a, b, 1);
    for (const a of yes) if (!a.pick) for (const b of quiet) add(a, b, HINT);
    for (const b of no) for (const a of quiet) add(a, b, HINT);
    const sum = pairs.reduce((t, p) => t + p.w, 0), cut = sum > NIGHT_MOST ? NIGHT_MOST / sum : 1; // one busy night can't outweigh a normal week
    out.push(...pairs.map((p) => ({ ...p, w: p.w * cut })));
  }
  return out;
}

/** The weights that fit the taps best while staying near the hand-set ones. Gradient steps on a convex function: a few hundred settle it, well under a millisecond a pair. */
export function learn(nights: Map<string, Seen[]>, taps: TapRow[]): Learned {
  const pairs = pairsOf(nights, taps); if (!pairs.length) return NOTHING_LEARNED;
  const start = [1, 1, 1, 1, 0], m = [...start], hold = 1 / PULL ** 2, step = 1 / (hold + pairs.reduce((t, p) => t + (p.w * p.x.slice(0, 5).reduce((s, v) => s + v * v, 0)) / 4, 0));
  for (let i = 0; i < 400; i++) {
    const grad = m.map((v, k) => hold * (v - start[k]));
    for (const p of pairs) { const z = p.x[5] + m.reduce((s, v, k) => s + v * p.x[k], 0), miss = p.w / (1 + Math.exp(z)); for (let k = 0; k < 5; k++) grad[k] -= miss * p.x[k]; }
    for (let k = 0; k < 5; k++) { m[k] -= step * grad[k]; if (k < 4) m[k] = Math.max(0, m[k]); }
  }
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return { good: r(m[0]), close: r(m[1]), stars: r(m[2]), follow: r(m[3]), late: r(m[4] * SCALE), from: r(pairs.reduce((t, p) => t + p.w, 0)) };
}

/**
 * Is it getting better? For each night, the weights learned from the nights before it against the hand-set ones, on that night's clear pairs (one wanted, one not).
 * `learned` and `byHand` = share of those pairs put the right way round. Nothing to say before about 45 nights with taps.
 */
export function gettingBetter(nights: Map<string, Seen[]>, taps: TapRow[]): { pairs: number; learned: number; byHand: number } {
  let pairs = 0, a = 0, b = 0;
  for (const night of [...nights.keys()].sort()) {
    const l = learn(new Map([...nights].filter(([n]) => n < night)), taps), tonight = new Map([[night, nights.get(night)!]]);
    for (const p of pairsOf(tonight, taps)) {
      if (!p.clear) continue;
      const z = (m: number[]) => p.x[5] + m.reduce((s, v, k) => s + v * p.x[k], 0); pairs++; a += +(z([l.good, l.close, l.stars, l.follow, l.late / SCALE]) > 0); b += +(z([1, 1, 1, 1, 0]) > 0);
    }
  }
  return { pairs, learned: pairs ? a / pairs : 0, byHand: pairs ? b / pairs : 0 };
}

/* ---------- saving and reading ---------- */
const DDL = ["CREATE TABLE IF NOT EXISTS game_taps (event_id TEXT NOT NULL, who TEXT NOT NULL, night TEXT NOT NULL, tap INTEGER NOT NULL CHECK (tap IN (1, -1)), late_tap INTEGER NOT NULL, at TEXT NOT NULL, PRIMARY KEY (event_id, who))",
  "CREATE TABLE IF NOT EXISTS tap_nights (night TEXT PRIMARY KEY, games TEXT NOT NULL, at TEXT NOT NULL)"];
const none = (e: unknown) => { if (/no such table/.test(String(e))) return []; throw e; };
/** What the picks have learned so far, from Daston's and Deanna's taps only: the picks are the site's, and nobody else's taps move them. Small tables: a season is under a thousand taps. `today` = games on the list now: a tap on one teaches tomorrow's picks, so tapping one game never re-marks another. `night` = tonight: a tap on a later night of the week (src/week.ts) teaches nothing until that night is over. */
export async function learnedNow(env: Env, today: string[] = [], night = "99999999"): Promise<Learned> {
  const [taps, nights] = await Promise.all([env.DB.prepare(`SELECT night, event_id, who, tap, late_tap FROM game_taps WHERE ${homeSql("who")}`).all<TapRow>().then((r) => r.results).catch(none), env.DB.prepare("SELECT night, games FROM tap_nights").all<{ night: string; games: string }>().then((r) => r.results).catch(none)]);
  return learn(new Map(nights.map((n) => [n.night, JSON.parse(n.games) as Seen[]])), (taps as TapRow[]).filter((t) => !today.includes(t.event_id) && t.night <= night));
}
/** Whose taps to read: "home" = the two of them together, anything else = that one person's. */
const whose = (owner: string) => (owner === "home" ? `(${homeSql("who")} OR ? IS NULL)` : "who = ?");
/** One owner's taps on these games (`ownerOf` in src/house.ts): event id, then who, oldest tap first, because the last one is the one that counts (`lit` in src/gamelist.ts). */
export async function tapsOn(env: Env, ids: string[], owner = "home"): Promise<Map<string, Record<string, Tap>>> {
  const out = new Map<string, Record<string, Tap>>(); if (!ids.length) return out;
  const rows = await env.DB.prepare(`SELECT event_id, who, tap FROM game_taps WHERE event_id IN (SELECT value FROM json_each(?)) AND ${whose(owner)} ORDER BY at, who`).bind(JSON.stringify(ids), owner).all<{ event_id: string; who: string; tap: Tap }>().then((r) => r.results).catch(none);
  for (const r of rows as { event_id: string; who: string; tap: Tap }[]) out.set(r.event_id, { ...out.get(r.event_id), [r.who]: r.tap });
  return out;
}
/** One owner's taps from this night on, for the week ahead, oldest first too. */
export async function tapsFrom(env: Env, night: string, owner = "home"): Promise<Map<string, Record<string, Tap>>> {
  const out = new Map<string, Record<string, Tap>>(), rows = await env.DB.prepare(`SELECT event_id, who, tap FROM game_taps WHERE night >= ? AND ${whose(owner)} ORDER BY at, who`).bind(night, owner).all<{ event_id: string; who: string; tap: Tap }>().then((r) => r.results).catch(none);
  for (const r of rows as { event_id: string; who: string; tap: Tap }[]) out.set(r.event_id, { ...out.get(r.event_id), [r.who]: r.tap });
  return out;
}
/** Saves where a row ended up: 1 want to watch, -1 not for us, 0 nothing. `slate` = every game of that night as rated before tip. */
export async function saveTap(env: Env, who: string, id: string, tap: Tap | 0, slate: { night: string; tips: Map<string, string>; seen: Seen[] }, now = new Date()): Promise<boolean> {
  const tip = slate.tips.get(id); if (!tip) return false;
  await env.DB.batch(DDL.map((d) => env.DB.prepare(d)));
  if (!tap) { await env.DB.prepare("DELETE FROM game_taps WHERE event_id = ? AND who = ?").bind(id, who).run(); return true; }
  const at = now.toISOString(), late = now.getTime() >= Date.parse(tip);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO game_taps (event_id, who, night, tap, late_tap, at) VALUES (?,?,?,?,?,?) ON CONFLICT(event_id, who) DO UPDATE SET tap = excluded.tap, late_tap = excluded.late_tap, at = excluded.at").bind(id, who, slate.night, tap, +late, at),
    // the night as the first tap of that day found it: later the same day a star is ruled out, and the numbers would no longer be the ones that were judged. What a tap days ahead saw is replaced: 11:00 UTC is 6 AM in New York, when the night becomes "tonight"
    ...(late || !isHome(who) ? [] : [env.DB.prepare("INSERT INTO tap_nights (night, games, at) VALUES (?,?,?) ON CONFLICT(night) DO UPDATE SET games = excluded.games, at = excluded.at WHERE tap_nights.at < ?").bind(slate.night, JSON.stringify(slate.seen), at, `${slate.night.slice(0, 4)}-${slate.night.slice(4, 6)}-${slate.night.slice(6)}T11:00`)]),
  ]);
  return true;
}
