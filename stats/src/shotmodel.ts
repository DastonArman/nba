import type { GamePlays } from "./plays";

/**
 * What each shot was worth when it left the shooter's hand, and what a finished game's score would be without the luck of makes and misses.
 * Pure math: no database here. Method, tests and results: https://claude.ai/artifact/TiRMiq6UoqMMGc8EcXxU3p
 *
 * A shot's value = league weights for its spot, type and timing (shotweights.ts, fitted on past seasons)
 *   + how the league is shooting lately + the shooter + the building (scorers record spots differently) + the opponent (at the rim only).
 * The last four are running totals that move after every game and fade with time, so a game is always judged on what was known before it.
 */
export type Kind = 0 | 1 | 2 | 3 | 4; // rim (under 4.5 ft), short two (4.5-14), long two, three, free throw
export const KINDS = ["rim", "short two", "long two", "three", "free throw"] as const;
export interface Shot { kind: Kind; who: string; home: boolean; made: boolean; /** judged for luck: not blocked, not a make with a foul (a foul on a miss isn't a shot, so those would look like good luck), not a heave */ fair: boolean; dist: number; type: number; corner: boolean; /** seconds since the team got the ball or the last rebound */ since: number; /** 0 dead ball or a make, 1 defensive rebound, 2 steal, 3 offensive rebound, 4 start of a period */ start: number; left: number }
/** Running totals: r / (w + padding) is the effect on the log-odds, d = day of the last game. */
export interface Total { r: number; w: number; d: number }
export type State = Map<string, Total>;

/** Padding (in p(1-p) units), half-life in days, and where a shooter nobody has seen starts, per kind. Chosen on 2024-25. */
export const PAD = [15, 25, 60, 40, 5], HALF = [800, 800, 400, 800, 400];
/** Day the "nobody has seen him" start applies from (July 2024). Before it every shooter was new to us, so it would only have shifted the league. */
const NEW_FROM = 19905;
const ROOM_PAD = 100, LEAGUE_PAD = 100, LEAGUE_FADE = 0.998, FT_HINT = 0.2;
/** Spread of a team's one-night shooting that isn't chance (log of tests in the write-up): rim, short twos and threes. None found on long twos or free throws. */
const REAL = [10e-4, 6.4e-4, 0, 1.8e-4, 0];
/** Points one more make adds: its own value less the chance of an offensive rebound a miss would have had. */
export const WORTH = [1.53, 1.67, 1.67, 2.71, 0.95];

const secs = (c: string) => { const p = c.split(":"); return p.length > 1 ? +p[0] * 60 + +p[1] : +p[0] || 0; };
/** "Bank" and "Heave" are written after the result is known, so they count as the plain shot. */
export const shotType = (t: string) => (/Dunk/.test(t) ? 0 : /Alley/.test(t) ? 1 : /Tip Shot|Putback/.test(t) ? 2 : /Cutting/.test(t) ? 3 : /Layup|Finger/.test(t) ? (/Running/.test(t) ? 4 : /Driving/.test(t) ? 5 : 6) : /Float/.test(t) ? 7 : /Hook/.test(t) ? 8 : /Fade|Turnaround/.test(t) ? 9 : /Step ?Back/.test(t) ? 10 : /Pullup/.test(t) ? 11 : /Running|Driving/.test(t) ? 12 : 13);

export function readShots(g: Pick<GamePlays, "teams" | "plays">): Shot[] {
  const home = g.teams.find((t) => t.home)!.id, P = g.plays, out: Shot[] = [];
  let start = 0, from = 720, per = 0;
  for (let i = 0; i < P.length; i++) {
    const p = P[i], c = secs(p.clock), ft = /^Free Throw/.test(p.type);
    if (p.period !== per) { per = p.period; start = 4; from = per > 4 ? 300 : 720; }
    if (p.shot && p.who[0] && (ft || (p.x !== null && p.y !== null))) {
      const three = !ft && p.att === 3, dist = ft ? 0 : Math.hypot(p.x! - 25, p.y!);
      let fouled = false;
      if (!ft && p.scoring) for (let m = i + 1; m < Math.min(P.length, i + 9) && P[m].period === per && P[m].clock === p.clock; m++) if (P[m].type === "Free Throw - 1 of 1" && P[m].who[0] === p.who[0]) fouled = true;
      out.push({ kind: ft ? 4 : three ? 3 : dist < 4.5 ? 0 : dist < 14 ? 1 : 2, who: p.who[0], home: p.team === home, made: p.scoring, fair: !(/ blocks /.test(p.text) || fouled || (three && dist > 32)), dist,
        type: ft ? (/Technical/.test(p.type) ? 2 : /1 of/.test(p.type) ? 0 : 1) : shotType(p.type), corner: three && p.y! < 8.5 && Math.abs(p.x! - 25) > 20, since: Math.max(0, from - c), start, left: c });
    }
    if (ft ? p.scoring && /(\d) of \1/.test(p.type) : p.shot && p.scoring) { start = 0; from = c; }
    else if (p.type === "Defensive Rebound") { start = 1; from = c; }
    else if (p.type === "Offensive Rebound") { start = 3; from = c; }
    else if (/Turnover/.test(p.type)) { start = /^(Lost Ball|Bad Pass\s)/.test(p.type) ? 2 : 0; from = c; }
  }
  return out;
}

export const WIDTH = 34;
const KNOTS = [[0, 1, 2, 3, 4, 4.5], [4.5, 6, 8, 10, 12, 14], [14, 16, 18, 20, 22, 24], [22, 23.5, 25, 26.5, 28, 32]];
/** The league weights a shot uses: [index, amount] pairs. */
export function features(s: Shot): [number, number][] {
  const f: [number, number][] = [[0, 1]];
  if (s.kind === 4) { if (s.type) f.push([s.type, 1]); return f; }
  const k = KNOTS[s.kind]; let m = 0; while (m < k.length - 2 && s.dist > k[m + 1]) m++;
  const w = Math.max(0, Math.min(1, (s.dist - k[m]) / (k[m + 1] - k[m])));
  if (m) f.push([m, 1 - w]); f.push([m + 1, w]);
  if (s.type !== 13) f.push([6 + s.type, 1]);
  if (s.corner) f.push([20, 1]);
  const t = s.since; f.push([21 + (t < 4 ? 0 : t < 8 ? 1 : t < 12 ? 2 : t < 16 ? 3 : t < 20 ? 4 : t < 23 ? 5 : 6), 1], [28 + s.start, 1]);
  if (s.left <= 3) f.push([33, 1]);
  return f;
}
const sig = (x: number) => 1 / (1 + Math.exp(-x));
export interface Weights { w: number[][]; /** how far below the league's average shot a shooter nobody has seen starts, in log-odds */ fresh: number[] }
export interface Where { home: string; away: string; season: string; /** days since 1970 */ day: number }

const fade = (t: Total | undefined, half: number, day: number) => (t ? 0.5 ** (Math.min(100, Math.max(0, day - t.d)) / half) : 0);
const keys = (s: Shot, g: Where) => ({ shooter: `${s.kind}:${s.who}`, league: `league:${s.kind}`, room: s.kind < 2 ? `room${s.kind}:${g.home}` : null, opp: s.kind === 0 ? `opp:${g.season}:${s.home ? g.away : g.home}` : null });
/** Chance the shot goes in, from what was known before the game: after each layer, plus how sure the shooter's part is. */
export function value(st: State, W: Weights, s: Shot, g: Where): { p: number; layers: [number, number, number]; /** the shooter's part, in log-odds */ me: number; sure: number } {
  const k = keys(s, g), lg = st.get(k.league), me = st.get(k.shooter), f = fade(me, HALF[s.kind], g.day), pad = PAD[s.kind];
  let hint = 0; if (s.kind && s.kind < 4) { const x = st.get(`4:${s.who}`), q = fade(x, HALF[4], g.day); if (x) hint = (FT_HINT * x.r * q) / (x.w * q + PAD[4]); }
  const w = (me?.w ?? 0) * f, base = features(s).reduce((z, [i, v]) => z + W.w[s.kind][i] * v, 0) + (lg ? lg.r / (lg.w + LEAGUE_PAD) : 0);
  const mine = ((me?.r ?? 0) * f + pad * (hint - (g.day >= NEW_FROM ? W.fresh[s.kind] : 0))) / (w + pad), a = base + mine, room = k.room ? st.get(k.room) : undefined, opp = k.opp ? st.get(k.opp) : undefined;
  const b = a + (room ? room.r / (room.w + ROOM_PAD) : 0), c = b + (opp ? opp.r / (opp.w + ROOM_PAD) : 0);
  return { p: sig(c), layers: [sig(a), sig(b), sig(c)], me: mine, sure: w + pad };
}

export interface Side { /** per kind: fair shots, makes above expected, chance's variance, variance from not knowing the shooters exactly */ n: number[]; over: number[]; pq: number[]; unsure: number[] }
export interface Judged { home: number; away: number; /** how far off the margin could be, one standard deviation */ sd: number; sides: { home: Side; away: Side } }
/** The score with make-or-miss luck taken out. Everything else stays as it happened: shot choice, blocks, turnovers, rebounds, free throws earned. */
export function judge(st: State, W: Weights, shots: Shot[], g: Where, score: { home: number; away: number }): Judged {
  const side = (home: boolean) => {
    const s: Side = { n: [0, 0, 0, 0, 0], over: [0, 0, 0, 0, 0], pq: [0, 0, 0, 0, 0], unsure: [0, 0, 0, 0, 0] }, by = new Map<string, { k: number; v: number; sure: number }>();
    for (const x of shots) if (x.home === home && x.fair) { const { p, sure } = value(st, W, x, g), v = p * (1 - p), k = x.kind, b = by.get(k + x.who) ?? { k, v: 0, sure }; s.n[k]++; s.over[k] += +x.made - p; s.pq[k] += v; b.v += v; by.set(k + x.who, b); }
    for (const b of by.values()) s.unsure[b.k] += b.v ** 2 / b.sure;
    let luck = 0, vr = 0;
    for (let k = 0; k < 5; k++) if (s.n[k]) { const t = s.n[k] ** 2 * REAL[k], real = t / (t + s.pq[k]); luck += (1 - real) * s.over[k] * WORTH[k]; vr += WORTH[k] ** 2 * (t * (1 - real) + s.unsure[k]); }
    return { s, luck, vr };
  };
  const h = side(true), a = side(false);
  return { home: score.home - h.luck, away: score.away - a.luck, sd: Math.sqrt(h.vr + a.vr), sides: { home: h.s, away: a.s } };
}
/** Adds a finished game to the running totals. Returns the keys that changed. */
export function learn(st: State, W: Weights, shots: Shot[], g: Where): Set<string> {
  const add = new Map<string, { r: number; w: number; half: number }>(), put = (k: string, r: number, w: number, half: number) => { const x = add.get(k) ?? { r: 0, w: 0, half }; x.r += r; x.w += w; add.set(k, x); };
  const at = (k: string, pad: number) => { const t = st.get(k); return t ? t.r / (t.w + pad) : 0; };
  for (const s of shots) {
    if (!s.fair) continue;
    const k = keys(s, g), { layers, me } = value(st, W, s, g), e = layers.map((p) => +s.made - p), v = layers.map((p) => p * (1 - p));
    put(k.shooter, e[0] + me * v[0], v[0], HALF[s.kind]); put(k.league, e[0] + at(k.league, LEAGUE_PAD) * v[0], v[0], 0);
    if (k.room) put(k.room, e[1] + at(k.room, ROOM_PAD) * v[1], v[1], 2000);
    if (k.opp) put(k.opp, e[2] + at(k.opp, ROOM_PAD) * v[2], v[2], 2000);
  }
  for (const [k, x] of add) { const t = st.get(k), f = x.half ? fade(t, x.half, g.day) : 1; let r = (t?.r ?? 0) * f + x.r, w = (t?.w ?? 0) * f + x.w; if (!x.half) { r *= LEAGUE_FADE; w *= LEAGUE_FADE; } st.set(k, { r, w, d: Math.max(t?.d ?? 0, g.day) }); }
  return new Set(add.keys());
}
