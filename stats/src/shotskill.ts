import type { GamePlays, Play } from "./plays";

/**
 * What each shot was worth when it left the shooter's hand, and a game's score without the luck of makes and misses.
 * Pure math: no database here. Built and tested in the "Fable" session; spec, tests and the reasons for every number: shot-quality/fable/mine/SPEC.md and log.md in the project files.
 *
 * A shot's chance = league weights for its spot, type and timing (shotleague.ts) + the shooter + the defense + the offense + the building + how good the two teams are.
 * Every person, team and building carries what we believe about each skill and how sure we are. A game is judged on what was known before it plus the game itself: a team that
 * makes far more than chance would is given part of that as real. Then two things the older model lacked:
 *   - early luck counts for less, because a lucky lead partly gives itself back over the rest of the game (measured on five seasons);
 *   - a better team's shot of the same kind is a slightly better shot (fitted on makes, not on results).
 */
export type Family = 0 | 1 | 2 | 3 | 4 | 5;
export const FAMILIES = ["finishing", "floaters and hooks", "two-point jumpers", "catch-and-shoot threes", "off-dribble threes", "free throws"] as const;
export interface League { b0: number; w: Record<string, number> }
export interface Try { who: string; home: boolean; made: boolean; /** not blocked, not a make with a foul (a foul on a miss isn't a shot), not a heave */ fair: boolean; fam: Family; /** league part, log-odds */ base: number;
  /** last free throw of a trip */ last: boolean; period: number; /** seconds left in the period */ left: number }

/* ---------- reading a game ---------- */
const secs = (c: string) => { const p = c.split(":"); return p.length > 1 ? +p[0] * 60 + +p[1] : +p[0] || 0; };
const SAME: Record<string, string> = { "Hook Driving": "Driving Hook Shot", "Hook Turnaround": "Turnaround Hook Shot", "Driving Jump Shot": "Driving Floating Jump Shot", "Layup Driving Reverse": "Driving Reverse Layup", "Heave Jump Shot": "Jump Shot", "No Shot (Default Shot)": "Jump Shot", "Layup Running Reverse": "Running Reverse Layup" };
/** "Bank" and "Heave" are written after the result is known, so they count as the plain shot. */
export const cleanType = (t: string) => { const c = t.replace(/\bBank\b/g, "").replace(/Fadeaway/g, "Fade Away").replace(/\s+/g, " ").trim(); return SAME[c] ?? c; };
const family = (t: string, pts: number): Family => pts === 1 ? 5 : pts === 3 ? (/Pullup|Step Back|Driving|Fade|Turnaround|Floating/.test(t) ? 4 : 3) : /Dunk|Layup|Tip|Alley|Finger Roll|Putback/.test(t) ? 0 : /Hook|Floating/.test(t) ? 1 : 2;
const clip = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
type Start = "dead_or_make" | "def_rebound" | "off_rebound" | "steal" | "period";

export function readTries(g: Pick<GamePlays, "teams" | "plays">, L: League[]): Try[] {
  const homeId = g.teams.find((t) => t.home)!.id, P = g.plays, out: Try[] = [];
  let start: Start = "period", from = 720, per = 0, sh = 0, sa = 0;
  for (let i = 0; i < P.length; i++) {
    const p = P[i], c = secs(p.clock), ft = p.type.startsWith("Free Throw"), of = ft ? /(\d) of (\d)/.exec(p.type) : null;
    if (p.period !== per) { per = p.period; start = "period"; from = per > 4 ? 300 : 720; }
    if (p.shot && p.who[0]) {
      const pts = ft ? 1 : p.att === 3 ? 3 : 2, type = cleanType(p.type), fam = family(type, pts), home = p.team === homeId, lead = home ? sh - sa : sa - sh;
      const dist = !ft && p.x !== null && p.y !== null ? Math.hypot(p.x - 25, p.y) : 0;
      out.push({ who: p.who[0], home, made: p.scoring, fair: !(p.text.includes(" blocks ") || dist > (pts === 3 ? 32 : 40) || (p.scoring && !ft && fouled(P, i))), fam, last: !!of && of[1] === of[2] && !/Technical/.test(p.type), period: per, left: c,
        base: league(L[fam], fam, { type, home, lead, period: per, left: c, since: clip(from - c, 0, 30), start, dist, x: ft ? null : p.x, y: ft ? null : p.y, ftNum: of ? +of[1] : 1, ftOf: of ? +of[2] : 1, tech: /Technical/.test(p.type) }) });
    }
    sh = p.home; sa = p.away;
    if (ft ? p.scoring && of && of[1] === of[2] : p.shot && p.scoring) { start = "dead_or_make"; from = c; }
    else if (p.type === "Defensive Rebound") { start = "def_rebound"; from = c; }
    else if (p.type === "Offensive Rebound") { start = "off_rebound"; from = c; }
    else if (/Turnover/.test(p.type)) { start = /^(Lost Ball|Bad Pass\s)/.test(p.type) ? "steal" : "dead_or_make"; from = c; }
  }
  return out;
}
function fouled(P: Play[], i: number): boolean {
  const p = P[i];
  for (let m = i + 1; m < Math.min(P.length, i + 9) && P[m].period === p.period && P[m].clock === p.clock; m++) if (P[m].type === "Free Throw - 1 of 1" && P[m].who[0] === p.who[0]) return true;
  return false;
}
interface Look { type: string; home: boolean; lead: number; period: number; left: number; since: number; start: Start; dist: number; x: number | null; y: number | null; ftNum: number; ftOf: number; tech: boolean }
/** The league's part of a shot's chance, in log-odds. */
function league(L: League, fam: Family, s: Look): number {
  let z = L.b0; const add = (k: string, v: number | boolean = 1) => { z += (L.w[k] ?? 0) * +v; };
  const line = (k: string, x: number, knots: number[], by: number) => { add(k + "0", x / by); knots.forEach((q, i) => add(`${k}${i + 1}`, Math.max(x - q, 0) / by)); };
  const late = s.period >= 4, ang = Math.abs((s.x ?? 25) - 25), low = (s.y ?? 9) < 8.5;
  add("home", s.home); add("garbage", late && Math.abs(s.lead) >= 18); add("marg", clip(s.lead, -25, 25) / 10);
  if (fam === 5) { add("first", s.ftNum === 1); add("third", s.ftNum === 3); add("of3", s.ftOf === 3); add("of1", s.ftOf === 1); add("tech", s.tech); add("clutch", late && Math.abs(s.lead) <= 5); return z; }
  add("endp", s.left <= 4); add("st_" + s.start);
  if (s.start !== "period") line(`ss_${s.start}_`, s.since, [3, 7, 14, 20], 10);
  if (fam >= 3) { add("corner", s.y !== null && low && ang > 20); line("d", clip(s.dist, 21, 45) - 24, [1.5, 3, 5, 8], 5); }
  else if (fam === 0) { line("d", clip(s.dist, 0, 12), [1.5, 3, 5], 5); add("ang", clip(ang, 0, 8) / 5); if (s.type.includes("Dunk")) add("dunk_d", clip(s.dist, 0, 8) / 5); }
  else if (fam === 1) line("d", clip(s.dist, 0, 22), [4, 8, 12], 5);
  else { line("d", clip(s.dist, 0, 26), [8, 13, 18], 5); add("base", low && ang > 20); }
  add("t_" + s.type);
  return z;
}

/* ---------- what we believe about each player, team and building ---------- */
/** m = the belief per skill (log-odds), S = how unsure, as a covariance (rows of the lower triangle), d = day it was last updated, o = first seen as a newcomer. */
export interface Belief { m: number[]; S: number[]; d: number; o?: 1 }
export type Beliefs = Map<string, Belief>;
interface Sort { /** how far apart they are, per skill */ sd: number[]; /** half-life of what we learned, days */ half: number; R?: number[][]; /** where a newcomer starts */ fresh?: number[]; skill: (f: Family) => number }
const SHOOTER_R = [[1, 0.222, 0.522, 0.57, 0.57, 0.45], [0.222, 1, 0.3219, 0.3515, 0.3515, 0.2775], [0.522, 0.3219, 1, 0.8265, 0.8265, 0.6525], [0.57, 0.3515, 0.8265, 1, 0.9025, 0.7125], [0.57, 0.3515, 0.8265, 0.9025, 1, 0.7125], [0.45, 0.2775, 0.6525, 0.7125, 0.7125, 1]];
const four = (f: Family) => [0, 1, 2, 3, 3, -1][f];
/** In the order a game is read: shooter, defense, offense, building, and the team's night (kept for one game only). */
const SORTS: Sort[] = [
  { sd: [0.20833333, 0.23660714, 0.17745536, 0.15, 0.10143396, 0.45], half: 3543.75, R: SHOOTER_R, fresh: [-0.17, -0.1, -0.15, -0.17, -0.27, -0.25], skill: (f) => f },
  { sd: [0.0848, 0.0148148148, 0.078125, 0.0416666667], half: 15.6770527, skill: four },
  { sd: [0.0170666667, 0.0625, 0.0672, 0.0109226667], half: 133.333333, skill: four },
  { sd: [0.1989976415, 0.0065843621], half: 3000, skill: (f) => (f < 2 ? f : -1) },
  { sd: [0.136, 0.07, 0, 0.024], half: 1, skill: four },
];
/** Shooters first seen after this day are newcomers; before it everyone was new to us (Dec 23 2023, 60 days into the data). */
const NEW_AFTER = 19714;
/** Points a make adds over a miss, by family (a miss still earns some offensive rebounds). */
const WORTH = [1.59, 1.63, 1.75, 2.75, 2.76, 1], LAST_FT = 0.85;
/** How far apart two shots of the same kind are in openness, which no play list shows (log-odds, one standard deviation). */
const OPEN = [0.4, 0.3, 0.22, 0.15, 0.15, 0];
/** Share of a lead given back: per minute played since, and extra over the last six minutes. */
const BACK = 0.0062, BACK_END = 0.045;
const TEAM = 0.00232, SPREAD = 0.3927;

const at = (i: number, j: number) => (i >= j ? (i * (i + 1)) / 2 + j : (j * (j + 1)) / 2 + i);
const start = (s: Sort): number[] => s.sd.flatMap((a, i) => s.sd.slice(0, i + 1).map((b, j) => (i === j ? Math.max(a * a, 1e-10) : (s.R?.[i][j] ?? 0) * a * b)));
const STARTS = SORTS.map(start);
/** The belief on the day of a game: what we learned fades toward where he started. */
function today(b: Belief | undefined, e: number, day: number): Belief {
  const s = SORTS[e], S0 = STARTS[e], from = (o?: 1) => (o ? s.fresh! : s.sd.map(() => 0));
  if (!b) { const o = s.fresh && day > NEW_AFTER ? 1 : undefined; return { m: [...from(o)], S: [...S0], d: day, ...(o && { o }) }; }
  const f = 0.5 ** (Math.max(0, day - b.d) / s.half), m0 = from(b.o);
  return { ...b, m: b.m.map((x, k) => m0[k] + f * (x - m0[k])), S: b.S.map((x, k) => f * f * x + (1 - f * f) * S0[k]), d: Math.max(b.d, day) };
}
/** Folds in one game: per skill, makes above expected (g) and how much there was to learn (c). */
function fold(b: Belief, g: number[], c: number[]): Belief {
  const n = b.m.length, S = [...b.S];
  for (let k = 0; k < n; k++) if (c[k] > 0) { const col = Array.from({ length: n }, (_, i) => S[at(i, k)]), q = c[k] / (1 + c[k] * col[k]); for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) S[at(i, j)] -= q * col[i] * col[j]; }
  return { ...b, S, m: b.m.map((x, i) => x + g.reduce((z, v, k) => z + S[at(i, k)] * v, 0)) };
}

/* ---------- team ratings: only to say whose shot is a little better ---------- */
/** Ridge on this season's adjusted margins, starting from half of last season's rating. `r` is what was known before `day`; the sums already hold that day's games. */
export interface Ratings { season: string; day: number; r: Record<string, number>; prior: Record<string, number>; ids: string[]; A: number[]; b: number[] }
const PAD = 8;
function solve(R: Ratings): Record<string, number> {
  const n = R.ids.length + 1, M = Array.from({ length: n }, (_, i) => [...R.A.slice(i * n, (i + 1) * n), R.b[i]]);
  for (let i = 0; i < n; i++) M[i][i] += i < n - 1 ? PAD : 1e-6;
  for (let c = 0; c < n; c++) for (let i = 0; i < n; i++) if (i !== c) { const f = M[i][c] / M[c][c]; if (f) for (let j = c; j <= n; j++) M[i][j] -= f * M[c][j]; }
  return { ...R.prior, ...Object.fromEntries(R.ids.map((t, i) => [t, (R.prior[t] ?? 0) + M[i][n] / M[i][i]])) };
}
/** The ratings to use for a game on this day. */
export function ratingsOn(R: Ratings | null, season: string, day: number): Ratings {
  if (R && R.season === season) return day > R.day ? { ...R, r: solve(R), day } : R;
  const last = R ? solve(R) : {}, prior = Object.fromEntries(Object.entries(last).map(([t, x]) => [t, x / 2]));
  return { season, day, r: { ...prior }, prior, ids: [], A: [0], b: [0] };
}
function rate(R: Ratings, home: string, away: string, margin: number): Ratings {
  let { ids, A, b } = R; const fresh = [home, away].filter((t) => !ids.includes(t));
  if (fresh.length) { const o = ids.length + 1, n = o + fresh.length, move = (i: number) => (i === o - 1 ? n - 1 : i), A2 = Array(n * n).fill(0), b2 = Array(n).fill(0);
    for (let i = 0; i < o; i++) { b2[move(i)] = b[i]; for (let j = 0; j < o; j++) A2[move(i) * n + move(j)] = A[i * o + j]; } ids = [...ids, ...fresh]; A = A2; b = b2; } else { A = [...A]; b = [...b]; }
  const n = ids.length + 1, x: [number, number][] = [[ids.indexOf(home), 1], [ids.indexOf(away), -1], [n - 1, 1]], m = margin - ((R.prior[home] ?? 0) - (R.prior[away] ?? 0));
  for (const [i, u] of x) { b[i] += u * m; for (const [j, v] of x) A[i * n + j] += u * v; }
  return { ...R, ids, A, b };
}

/* ---------- one game ---------- */
export interface Where { home: string; away: string; season: string; /** the night it belongs to, see `night` */ day: number }
/** Days since 1970 for the night a game belongs to: a tip after midnight UTC is still that evening in New York. */
export const night = (tip: string) => Math.floor((Date.parse(tip) - 9 * 36e5) / 864e5);
export interface Known { beliefs: Beliefs; ratings: Ratings | null }
/** Every belief a game reads. */
export const keysOf = (who: Iterable<string>, g: { home: string; away: string }) => [...new Set(who)].map((p) => "p:" + p).concat([g.home, g.away].flatMap((t) => ["d:" + t, "o:" + t]), "b:" + g.home);
/** How far a game has got: a finished one has no `now`. */
export interface Now { period: number; left: number }
export interface Judged { home: number; away: number; /** how far off the margin could be, one standard deviation */ sd: number; /** each shot's chance before the game was seen */ p: number[]; after: Beliefs }

/** Minutes into its stretch (regulation, or one overtime) and that stretch's length. */
const clock = (period: number, left: number): [number, number] => (period <= 4 ? [period * 12 - left / 60, 48] : [5 - left / 60, 5]);
/** The part of a shot's luck still in the margin: the rest was given back since, because a team that is ahead eases off. */
export function kept(s: { period: number; left: number }, now?: Now): number {
  const [t, end] = clock(s.period, s.left), same = !now || Math.max(4, now.period) === Math.max(4, s.period), T = now && same ? Math.max(t, clock(now.period, now.left)[0]) : end;
  return 1 - (BACK * (T - t) + BACK_END * clip((T - end + 6) / 6, 0, 1));
}

export function judge(K: Known, tries: Try[], g: Where, score: { home: number; away: number }, now?: Now): Judged {
  const r = ratingsOn(K.ratings, g.season, g.day).r, gap = TEAM * ((r[g.home] ?? 0) - (r[g.away] ?? 0)), n = tries.length;
  const ent = tries.map((s) => { const own = s.home ? g.home : g.away, opp = s.home ? g.away : g.home; return ["p:" + s.who, "d:" + opp, "o:" + own, "b:" + g.home, "n:" + own]; });
  const skill = tries.map((s) => SORTS.map((x) => x.skill(s.fam))), z0 = tries.map((s) => s.base + (s.fam < 5 ? (s.home ? gap : -gap) : 0)), y = tries.map((s) => +s.made);
  const B: Beliefs = new Map(), sort = new Map<string, number>(); for (const e of ent) e.forEach((k, i) => { if (!B.has(k)) { B.set(k, today(i < 4 ? K.beliefs.get(k) : undefined, i, g.day)); sort.set(k, i); } });
  const chance = () => tries.map((_, i) => { let z = z0[i], v = 0; ent[i].forEach((k, e) => { const q = skill[i][e]; if (q >= 0) { const b = B.get(k)!; z += b.m[q]; v += b.S[at(q, q)]; } }); return 1 / (1 + Math.exp(-z / Math.sqrt(1 + SPREAD * v))); });
  const p = chance(); let q = p;
  for (let e = 0; e < SORTS.length; e++) {
    const add = new Map<string, { g: number[]; c: number[] }>(), zero = () => SORTS[e].sd.map(() => 0);
    for (let i = 0; i < n; i++) { const k = skill[i][e]; if (k < 0 || !tries[i].fair) continue; const id = ent[i][e], a = add.get(id) ?? { g: zero(), c: zero() }; a.g[k] += y[i] - q[i]; a.c[k] += q[i] * (1 - q[i]); add.set(id, a); }
    for (const [id, a] of add) B.set(id, fold(B.get(id)!, a.g, a.c));
    q = chance();
  }
  const luck = { home: 0, away: 0 }, pull = new Map<string, number[]>(); let vr = 0;
  tries.forEach((s, i) => { if (!s.fair) return; const d = q[i] * (1 - q[i]), w = (s.last ? LAST_FT : WORTH[s.fam]) * kept(s, now), o = OPEN[s.fam], shrink = 1 - d * o * o;
    luck[s.home ? "home" : "away"] += w * shrink * (y[i] - q[i]); vr += (w * d * o) ** 2 * shrink;
    ent[i].forEach((k, e) => { const j = skill[i][e]; if (j < 0) return; const a = pull.get(k) ?? SORTS[e].sd.map(() => 0); a[j] += (s.home ? 1 : -1) * w * d; pull.set(k, a); }); });
  for (const [k, a] of pull) { const S = B.get(k)!.S; for (let i = 0; i < a.length; i++) for (let j = 0; j < a.length; j++) vr += a[i] * a[j] * S[at(i, j)]; }
  for (const [k, e] of sort) if (e === 4) B.delete(k);
  return { home: score.home - luck.home, away: score.away - luck.away, sd: Math.sqrt(vr), p, after: B };
}

const tidy = (a: number[]) => a.map((x) => +x.toPrecision(9));
/** Adds a finished game to what we know. Returns the beliefs that changed. Numbers are rounded here, so a saved belief is the same as one still in memory. */
export function learn(K: Known, g: Where, j: Judged): string[] {
  for (const [k, b] of j.after) K.beliefs.set(k, { ...b, m: tidy(b.m), S: tidy(b.S) });
  K.ratings = rate(ratingsOn(K.ratings, g.season, g.day), g.home, g.away, j.home - j.away);
  return [...j.after.keys()];
}
