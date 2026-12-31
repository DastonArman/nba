/**
 * "Why it's going this way": the live page's bullets, its one-line verdict and the win line's title.
 * Pure rules over ESPN's play-by-play plus season baselines. No AI, no cost, no invented detail: every number is counted from plays.
 *
 * The engine splits the current margin into parts that add up to it exactly (home minus away):
 *   threes + twos   points made above what these shooters usually make on these shots
 *   mix             better shots (rim and threes instead of long twos)
 *   oreb, to, ft    extra shots from offensive rebounds, shots lost to turnovers, points from free-throw trips
 *   ftmake          free throws made above the shooters' usual rate
 *   pace            leftover possessions (quarter ends, team rebounds)
 * Bullets are ranked by how many points of margin they explain, so a loud stat that isn't moving the game stays out.
 */
import type { ModelBase } from "./luckmodel";
import { nick } from "./rows";

export type HA = "home" | "away";
export interface WhySide { id: string; abbr: string; name: string; short: string; score: number }
export interface ShotBase { m: number; a: number }
export interface PlayerBase { three: ShotBase; rim: ShotBase; mid: ShotBase; ft: ShotBase; ppg: number; mpg: number; gp: number }
/** Per-game team habits, so "tonight vs usual" is one multiplication by the share of the game played. */
export interface TeamBase { to: number; fta: number; gp: number }
export interface LeagueBase { three: number; rim: number; mid: number; ft: number }
export interface WhyBase { players: Map<string, PlayerBase>; teams: Map<string, TeamBase>; league: LeagueBase; /** the shot model's side (src/luckmodel.ts); absent while it is switched off */ shots?: ModelBase }
export const LEAGUE_DEFAULT: LeagueBase = { three: 0.36, rim: 0.66, mid: 0.43, ft: 0.78 };

type F = "threes" | "twos" | "mix" | "oreb" | "to" | "ftall";
export interface WhyRow { /** a man far above his usual (`farAbove`) */ far?: boolean; side: HA; tag: string; /** what happened, in a sentence: the row on the page opens with it (his pick "Yes, say what happened", Dec 29 2026) */ say?: string; /** the one number behind it, on the right, and what it counts, always printed with it (his words, Dec 29 2026: "You have to say what a number is") */ num?: string; unit?: string; /** the gray line under what happened: the other team's number, or his usual */ under?: string; /** whose number it is, when it is a team's: the jersey beside the row */ of?: HA; /** the stat whose color it takes when it is unusual for an NBA game (src/norms.ts), and whether the row says it is good */ norm?: { k: "three" | "rim" | "rest" | "twos" | "ft" | "to" | "orb"; good: boolean }; /** both teams' numbers in one line, for the slide-up card, chat and the writers */ fact: string; sub: string; call?: string; pts: number; key: string; f?: F; /** a big game by one player: how far past the bar he is (1 = just there) */ big?: number; /** a team's reason: the men behind it, for the picture beside it */ led?: Led }
/** The two men who did most of what a team's row counts, biggest first, and the gray line for each picture. `one` is there only when the first did about a third of it by himself (`ALONE`) and more than anyone else. */
export interface Led { ids: string[]; one?: string; two?: string }
export interface SwingLabel { x: number; text: string; side: HA }
/** `side` = who the lead belongs to (null = tied). `mid` goes after "leads by 5"; `took` replaces "leads by" when the lead is minutes old. */
export interface Moved { side: HA | null; mid: string; took?: "took" | "retook" }
export interface Why { verdict: string; heads: Record<HA, string>; /** each team's biggest edges in a few words, and one line that belongs to neither */ edges: Record<HA, string[]>; note: string; cites: { f: F; side: HA }[]; rows: WhyRow[]; title: string; /** live only: how the lead got here, for the headline (`topLines`) */ moved?: Moved | null; labels: SwingLabel[]; line: { x: number; p: number }[]; diff: { x: number; y: number }[]; parts: Record<string, number>; margin: number }

/* ---------- plays ---------- */
export type Kind = "three" | "rim" | "mid" | "ft" | "to" | "oreb" | "dreb" | "foul" | "other";
export interface Ev { id: string; k: Kind; side: HA | null; who: string; made: boolean; pts: number; /** a two inside the lane but not at the rim */ paint?: boolean; /** a substitution: who came in for whom */ sub?: [string, string]; t: number; period: number; clock: string; home: number; away: number }
const other = (s: HA): HA => (s === "home" ? "away" : "home");
const secs = (c: string) => { const m = /^(\d+):(\d+)/.exec(c); return m ? +m[1] * 60 + +m[2] : parseFloat(c) || 0; };
const tOf = (period: number, clock: string) => (period <= 4 ? (period - 1) * 720 + 720 - secs(clock) : 2880 + (period - 5) * 300 + 300 - secs(clock));
const TO = /turnover|^traveling|^palming|double dribble/i;
export function parsePlays(j: any, homeId: string): Ev[] {
  const out: Ev[] = [];
  for (const p of j?.plays ?? []) {
    const type = String(p.type?.text ?? "").replace(/\s+/g, " "), text = String(p.text ?? "");
    const tid = String(p.team?.id ?? ""), side: HA | null = tid ? (tid === homeId ? "home" : "away") : null;
    const who = String(p.participants?.[0]?.athlete?.id ?? "");
    let k: Kind = "other", paint = false;
    if (/^free throw/i.test(type)) k = "ft";
    else if (/heave/i.test(type) && !p.scoringPlay) k = "other"; // missed end-of-quarter heaves no longer count as attempts
    else if (p.shootingPlay) {
      const c = p.coordinate, d = c && c.x > -100 ? Math.hypot(c.x - 25, c.y) : NaN, ft = /(\d+)-foot/.exec(text);
      const three = p.pointsAttempted === 3 || p.scoreValue === 3 || /three point/i.test(text);
      k = three ? "three" : (ft ? +ft[1] : Number.isFinite(d) ? d : /dunk|layup/i.test(type) ? 1 : 10) <= 4 || /dunk|layup|tip/i.test(type) ? "rim" : "mid";
      paint = k === "mid" && !!c && Math.abs(c.x - 25) <= 8 && c.y <= 13; // feet from the rim's center: the lane is 16 wide. Matches ESPN's paint points exactly for 25 of 28 teams checked, one shot off for the rest
    } else if (/offensive rebound/i.test(type)) k = "oreb";
    else if (/defensive rebound/i.test(type)) k = "dreb";
    else if (TO.test(type)) k = "to";
    else if (/foul|^offensive charge/i.test(type) && !/technical/i.test(type)) k = "foul";
    const sub: Ev["sub"] = /substitution/i.test(type) && p.participants?.length === 2 ? [who, String(p.participants[1]?.athlete?.id ?? "")] : undefined;
    const period = +(p.period?.number ?? 0) || 1, clock = String(p.clock?.displayValue ?? "0:00");
    out.push({ id: String(p.id ?? ""), k, side, who, made: !!p.scoringPlay, pts: p.scoringPlay ? +p.scoreValue || 0 : 0, paint, sub, t: tOf(period, clock), period, clock, home: +p.homeScore || 0, away: +p.awayScore || 0 });
  }
  return out;
}

/** Makes and tries by where the points came from. The five parts add up to the score in the plays. */
export type Sources = Record<"rim" | "paint" | "mid" | "three" | "ft", ShotBase>;
export function sources(evs: Ev[]): Record<HA, Sources> {
  const z = (): Sources => ({ rim: { m: 0, a: 0 }, paint: { m: 0, a: 0 }, mid: { m: 0, a: 0 }, three: { m: 0, a: 0 }, ft: { m: 0, a: 0 } }), out = { home: z(), away: z() };
  for (const e of evs) if (e.side && (e.k === "rim" || e.k === "mid" || e.k === "three" || e.k === "ft")) { const s = out[e.side][e.k === "mid" && e.paint ? "paint" : e.k]; s.a++; if (e.made) s.m++; }
  return out;
}

interface Tally { three: ShotBase; rim: ShotBase; mid: ShotBase; ft: ShotBase; oreb: number; to: number; pf: number; pts: number }
const tally = (): Tally => ({ three: { m: 0, a: 0 }, rim: { m: 0, a: 0 }, mid: { m: 0, a: 0 }, ft: { m: 0, a: 0 }, oreb: 0, to: 0, pf: 0, pts: 0 });
interface Box { teams: Record<HA, Tally>; players: Map<string, Tally & { side: HA }>; second: Record<HA, number>; offTo: Record<HA, number> }
export function boxFrom(evs: Ev[]): Box {
  const teams = { home: tally(), away: tally() }, players: Box["players"] = new Map(), second = { home: 0, away: 0 }, offTo = { home: 0, away: 0 };
  let poss: HA | null = null, chance = false, afterTo = false;
  for (const e of evs) {
    if (!e.side) continue;
    let p = players.get(e.who);
    if (e.who && !p) players.set(e.who, (p = { ...tally(), side: e.side }));
    const both = p ? [teams[e.side], p] : [teams[e.side]];
    const off = e.k === "three" || e.k === "rim" || e.k === "mid" || e.k === "ft" || e.k === "oreb" || e.k === "to";
    if (off && e.side !== poss) { poss = e.side; chance = false; afterTo = false; }
    if (e.k === "dreb") { poss = e.side; chance = false; afterTo = false; }
    if (e.k === "three" || e.k === "rim" || e.k === "mid" || e.k === "ft") {
      for (const b of both) { b[e.k].a++; if (e.made) b[e.k].m++; b.pts += e.pts; }
      if (chance) second[e.side] += e.pts;
      if (afterTo) offTo[e.side] += e.pts;
    } else if (e.k === "oreb") { if (e.who) for (const b of both) b.oreb++; chance = true; }
    else if (e.k === "to") { for (const b of both) b.to++; poss = other(e.side); chance = false; afterTo = true; }
    else if (e.k === "foul") for (const b of both) b.pf++;
  }
  return { teams, players, second, offTo };
}

/** One player's box score shooting line. */
export interface BoxShots { id: string; side: HA; fgm: number; fga: number; tpm: number; tpa: number; ftm: number; fta: number }
/**
 * A finished game's plays with every shot count made to match the box score, for counting only. ESPN's play list sometimes leaves a basket out or
 * keeps one that was taken back. Missing shots go in front, where they can't touch second-chance points or runs; a missing two has no spot, so it counts
 * as a two away from the rim. `off` = how many shots had to be added or dropped.
 */
export function matchBox(evs: Ev[], box: BoxShots[]): { evs: Ev[]; off: number } {
  const add: Ev[] = [], drop = new Set<Ev>(), kind = (e: Ev) => (e.k === "rim" || e.k === "mid" ? "two" : e.k);
  for (const p of box) {
    const own = evs.filter((e) => e.who === p.id && e.side === p.side);
    const want: [string, Kind, number, number, number][] = [["three", "three", 3, p.tpm, p.tpa], ["two", "mid", 2, p.fgm - p.tpm, p.fga - p.tpa], ["ft", "ft", 1, p.ftm, p.fta]];
    for (const [k, as, worth, m, a] of want) for (const made of [true, false]) {
      const have = own.filter((e) => kind(e) === k && e.made === made), gap = (made ? m : a - m) - have.length;
      for (let i = 0; i < gap; i++) add.push({ id: `box:${p.id}:${k}:${made}:${i}`, k: as, side: p.side, who: p.id, made, pts: made ? worth : 0, t: 0, period: 1, clock: "12:00", home: 0, away: 0 });
      if (gap < 0) for (const e of have.slice(gap)) drop.add(e);
    }
  }
  return { evs: add.length || drop.size ? [...add, ...evs.filter((e) => !drop.has(e))] : evs, off: add.length + drop.size };
}

/** When each player was on the floor, as [start, end] in game seconds, from substitutions. ESPN logs no changes made between quarters, so a player who
 *  does something (or is taken out) before coming in must have started that quarter. About one game in thirteen also has a change ESPN never logged
 *  (3 of the first 40 games checked, Dec 2026): then a side seems to start a quarter with six. `unlogged` finds who really came in later, and for whom; checked on 60 games against box-score minutes: 1,317 of 1,318 players within a minute, and always five a side. */
export function stints(evs: Ev[], now: number): Map<string, [number, number][]> {
  const out = new Map<string, [number, number][]>(), qs = [...new Set(evs.map((e) => e.period))];
  for (const q of qs) {
    const start = tOf(q, q <= 4 ? "12:00" : "5:00"), end = Math.min(now, tOf(q, "0:00")), on = new Map<string, number | null>(); // null = on the bench
    const put = (id: string, t: number) => { const s = on.get(id); if (s == null) return; const l = out.get(id) ?? out.set(id, []).get(id)!, z = l[l.length - 1]; if (t <= s) return; if (z && z[1] === s) z[1] = t; else l.push([s, t]); };
    for (const e of unlogged(evs.filter((x) => x.period === q), start)) {
      if (e.sub) { const [a, b] = e.sub; if (!on.has(b)) on.set(b, start); put(b, e.t); on.set(b, null); if (on.get(a) == null) on.set(a, e.t); }
      else if (e.who && e.k !== "other" && !on.has(e.who)) on.set(e.who, start);
    }
    for (const id of on.keys()) put(id, end);
  }
  return out;
}
/** One quarter's plays, with a change added for each player who can't have started it: a side has five starters, so the sixth to show up came in at a whistle
 *  nobody logged. He came in for the teammate who had gone quiet the longest (best of all, one who is later "sent in" while supposedly still on the floor). */
/** One quarter's plays with the changes ESPN never logged put back, and a change with the wrong name on it corrected. */
export function unlogged(q: Ev[], start: number): Ev[] {
  for (let pass = 0; pass < 4; pass++) {
    // for each side: who seems to have started, when each was first seen, and each player's sightings
    const began = { home: new Map<string, number>(), away: new Map<string, number>() }, seen = new Map<string, number[]>(), known = new Set<string>(), inAt = new Map<string, number[]>(), outAt = new Map<string, number[]>();
    const note = (id: string, t: number) => seen.set(id, [...(seen.get(id) ?? []), t]);
    for (const e of q) {
      if (!e.side) continue;
      if (e.sub) { const [a, b] = e.sub; if (!known.has(b)) began[e.side].set(b, e.t); known.add(a); known.add(b); note(a, e.t); note(b, e.t); inAt.set(a, [...(inAt.get(a) ?? []), e.t]); outAt.set(b, [...(outAt.get(b) ?? []), e.t]); }
      else if (e.who && e.k !== "other") { if (!known.has(e.who)) began[e.side].set(e.who, e.t); known.add(e.who); note(e.who, e.t); }
    }
    const side = (["home", "away"] as const).find((s) => began[s].size > 5); if (!side) return q;
    const [late, at] = [...began[side]].sort((a, b) => b[1] - a[1])[0]; if (at <= start) return q;
    // a change that sends in someone already on the floor has the wrong name on it: the late one is who really came in
    const floor = new Set<string>(), wrong = q.findIndex((e) => { if (e.side !== side || !e.sub || e.t > at) return false; const [x, y] = e.sub, dup = x !== late && (floor.has(x) || (began[side].has(x) && began[side].get(x)! < e.t && !floor.has(`out:${x}`))); floor.add(x); floor.delete(`out:${x}`); floor.delete(y); floor.add(`out:${y}`); return dup; });
    if (wrong >= 0) { q = q.map((e, i) => (i === wrong ? { ...e, who: late, sub: [late, e.sub![1]] as [string, string] } : e)); continue; }
    // on the floor at that moment, as far as the log says: the other starters not yet taken out, and anyone sent in and not yet taken out
    const there = (id: string) => { const i = (inAt.get(id) ?? []).filter((t) => t <= at), o = (outAt.get(id) ?? []).filter((t) => t <= at); return began[side].has(id) ? o.length <= i.length : i.length > o.length; };
    const quiet = [...known].filter((id) => id !== late && (began[side].has(id) || q.some((e) => e.side === side && e.sub?.[0] === id)) && there(id)).map((id) => {
      const s = seen.get(id) ?? [], before = Math.max(start, ...s.filter((t) => t < at)), next = s.find((t) => t >= at), back = next != null && (inAt.get(id) ?? []).includes(next) && !(outAt.get(id) ?? []).some((t) => t >= at && t < next);
      return { id, before, score: (back ? 1e6 : 0) + (next == null ? 1e5 : 0) + (at - before) + ((next ?? at) - at) };
    }).sort((a, b) => b.score - a.score)[0];
    if (!quiet) return q;
    const whistle = Math.max(quiet.before, ...q.filter((e) => (e.sub || e.k === "foul" || e.k === "ft") && e.t >= quiet.before && e.t <= at).map((e) => e.t)), i = q.findIndex((e) => e.t >= whistle && (e.t > whistle || e.who === late || e.sub?.[1] === late));
    const add: Ev = { id: `unlogged:${late}:${whistle}`, k: "other", side, who: late, made: false, pts: 0, sub: [late, quiet.id], t: whistle, period: q[0].period, clock: "", home: q[Math.max(0, i - 1)]?.home ?? 0, away: q[Math.max(0, i - 1)]?.away ?? 0 };
    q = i < 0 ? [...q, add] : [...q.slice(0, i), add, ...q.slice(i)];
  }
  return q;
}
/** Minutes on the floor so far. */
export const minutes = (evs: Ev[], now: number): Map<string, number> => new Map([...stints(evs, now)].map(([id, l]) => [id, l.reduce((n, [a, b]) => n + b - a, 0) / 60]));

/* ---------- expected makes: season rate pulled toward the league by sample size (k = p(1-p) / spread of true talent^2) ---------- */
const K = { three: 250, rim: 90, mid: 120, ft: 30 };
type Zone = keyof typeof K;
export const rate = (b: WhyBase, who: string, z: Zone) => { const s = b.players.get(who)?.[z] ?? { m: 0, a: 0 }; return (s.m + b.league[z] * K[z]) / (s.a + K[z]); };
/** Chance of at least m makes in n tries at rate p. */
export function tail(m: number, n: number, p: number): number {
  let s = 0, c = 1;
  for (let i = 0; i <= n; i++) { if (i >= m) s += c * p ** i * (1 - p) ** (n - i); c = (c * (n - i)) / (i + 1); }
  return s;
}

export function decompose(box: Box, b: WhyBase): Record<string, number> {
  const one = (s: HA) => {
    const T = box.teams[s], exp = { three: 0, rim: 0, mid: 0, ft: 0 };
    for (const [id, p] of box.players) if (p.side === s) for (const z of ["three", "rim", "mid", "ft"] as Zone[]) exp[z] += p[z].a * rate(b, id, z);
    const fga = T.three.a + T.rim.a + T.mid.a, x = 3 * exp.three + 2 * (exp.rim + exp.mid);
    return { fga, x, three: 3 * (T.three.m - exp.three), twos: 2 * (T.rim.m + T.mid.m - exp.rim - exp.mid), ftx: exp.ft, ftmake: T.ft.m - exp.ft, fta: T.ft.a, oreb: T.oreb, to: T.to, poss: fga + 0.44 * T.ft.a - T.oreb + T.to };
  };
  const h = one("home"), a = one("away"), fga = (h.fga + a.fga) / 2, v = h.fga && a.fga ? (h.x / h.fga + a.x / a.fga) / 2 : 1.1;
  return {
    threes: h.three - a.three, twos: h.twos - a.twos, mix: h.fga && a.fga ? fga * (h.x / h.fga - a.x / a.fga) : 0,
    oreb: v * (h.oreb - a.oreb), to: -v * (h.to - a.to), ft: h.ftx - a.ftx - v * 0.44 * (h.fta - a.fta), ftmake: h.ftmake - a.ftmake, pace: v * (h.poss - a.poss),
  };
}

/* ---------- the shooting luck-adjusted score ---------- */
export type LuckScore = Record<HA, number> & { /** how far off the margin could be, one standard deviation. Only the shot model knows it */ sd?: number };
/** How wide a range the page shows, in standard deviations: 8 times in 10 (his pick, Dec 27 2026). This also sets how often a game is called "could have gone either way": 22% of games. */
const RANGE_Z = 1.2816;
/** The margins the shot model finds likely (RANGE_Z), for the team ahead without luck. Null when they include both teams, undefined without a model. */
export function luckRange(l: LuckScore): [number, number] | null | undefined {
  if (l.sd === undefined) return undefined;
  const m = Math.abs(l.home - l.away), z = RANGE_Z * l.sd;
  return m <= z ? null : [Math.max(1, Math.round(m - z)), Math.round(m + z)];
}
/** What LuckScore changes, in the words the page shows. */
const LUCK_NOTE = "What the score would be if both teams had made threes and free throws at their usual rates. A rough estimate: it doesn’t account for defense.";
const MODEL_NOTE = "What the score would be if every shot had been worth its usual value: who took it, from where, what kind of shot and how late in the play. Hot shooting early in a game counts for less than late, because a team that gets ahead tends to ease off. Blocked shots stay misses. Turnovers, rebounds and trips to the line stay as they happened. It can't see how open a shot was, so it comes with a range.";
export const luckNote = (l: LuckScore) => (l.sd === undefined ? LUCK_NOTE : MODEL_NOTE);
/**
 * The score if every three and free throw had gone in at the shooter's season rate, on the same shots. Twos stay as they were: the defense has a big say in those.
 * The only home of this number. A better model of each shot's value goes in here, and every page, note and test follows.
 */
export function luckScore(box: Pick<Box, "players">, b: WhyBase, real: Record<HA, number>): LuckScore {
  const d = { home: 0, away: 0 };
  for (const [id, p] of box.players) d[p.side] += 3 * (p.three.a * rate(b, id, "three") - p.three.m) + p.ft.a * rate(b, id, "ft") - p.ft.m;
  return { home: Math.round(real.home + d.home), away: Math.round(real.away + d.away) };
}
/** "Knicks 103, Spurs 102", the higher score first. */
export const luckText = (l: LuckScore, n: Record<HA, string>) => (l.home >= l.away ? (["home", "away"] as const) : (["away", "home"] as const)).map((s) => `${n[s]} ${l[s]}`).join(", ");
/** The takeaway beside the two scores, for someone who has never seen the number: who luck is helping, and what the game would be without it. */
export function luckTake(l: LuckScore, real: Record<HA, number>, n: Record<HA, string>, live: boolean): string {
  const m = real.home - real.away, s: HA = m > 0 || (!m && l.home < l.away) ? "home" : "away", o = other(s), was = Math.abs(m), is = l[s] - l[o];
  if (Math.abs(is - was) <= 2) return live ? "Shooting luck is about even so far." : "Shooting luck was about even.";
  const by = luckRange(l), without = by === null ? (live ? "Without it, too close to call." : "Without it, it could have gone either way.") : by ? `Without it, ${n[is > 0 ? s : o]} by ${by[0]} to ${by[1]}.` : `Without it, ${Math.abs(is) <= 2 ? "a toss-up" : `${n[is > 0 ? s : o]} by ${Math.abs(is)}`}.`;
  return is > was ? `Bad luck ${live ? "is hurting" : "hurt"} ${n[s]} more. ${without}` : `Luck ${live ? "is helping" : "helped"} ${n[s]} more. ${without}`;
}
/** What the estimate says about a finished game: who shot well or badly, and whether it changed the result. */
export function luckVerdict(l: LuckScore, real: Record<HA, number>, n: Record<HA, string>): string {
  const w: HA = real.home > real.away ? "home" : "away", o = other(w), was = real[w] - real[o], is = l[w] - l[o], score = luckText(l, n), up = (s: HA) => real[s] - l[s], hot = (s: HA) => (up(s) >= 4 ? 1 : up(s) <= -4 ? -1 : 0);
  const word = (s: HA) => (hot(s) > 0 ? "hot" : "cold"), a: HA = Math.abs(up(w)) >= Math.abs(up(o)) ? w : o, b = other(a);
  const how = !hot(w) && !hot(o) ? "Neither team was far from its usual shooting." : hot(w) === hot(o) ? `Both teams shot ${word(w)}${Math.abs(up(a) - up(b)) >= 2 ? `, the ${n[a]} more so` : ""}.` : hot(a) && hot(b) ? `The ${n[a]} shot ${word(a)} and the ${n[b]} shot ${word(b)}.` : `The ${n[a]} shot ${word(a)}.`;
  const by = luckRange(l), then = by === null ? `Adjusted for shooting luck, it could have gone either way: ${score}.` : by ? `Adjusted for shooting luck, the ${n[is < 0 ? o : w]} ${is < 0 ? "probably win" : "still win"}, by about ${by[0]} to ${by[1]}: ${score}.` : Math.abs(is) <= 2 ? `Adjusted for shooting luck, it is close to even: ${score}.` : is < 0 ? `Adjusted for shooting luck, the ${n[o]} probably win: ${score}.` : `Adjusted for shooting luck, the ${n[w]} still win${Math.abs(is - was) <= 2 ? " by about the same" : is < was ? ", but it is closer" : ", and by more"}: ${score}.`;
  return `${how} ${then} ${by === undefined ? "This is a rough estimate that ignores defense." : "This is an estimate: it can't see how open each shot was."}`;
}

/* ---------- words ---------- */
/** A team in a sentence: "the Spurs", the name the score, the graphs and the reasons use (his pick "One name", Dec 31 2026: never "San Antonio" on a page that says Spurs). */
export const who = (s: Pick<WhySide, "short">): { n: string; pl: boolean } => ({ n: `the ${nick(s)}`, pl: true });
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const has = (w: { pl: boolean }, one: string, many: string) => (w.pl ? many : one);
const poss = (w: { n: string }) => (w.n.endsWith("s") ? w.n + "'" : w.n + "'s");
const pc = (x: number) => Math.round(100 * x);
const ORDQ = (p: number) => (p <= 4 ? `${["1st", "2nd", "3rd", "4th"][p - 1]} quarter` : `start of ${pn(p)}`);
const pn = (p: number) => (p <= 4 ? `Q${p}` : p === 5 ? "OT" : `${p - 4}OT`);

export interface WhyInput { state: "in" | "post"; period: number; clock: string; home: WhySide; away: WhySide; names: Map<string, string>; wp: { id: string; p: number }[]; evs: Ev[]; /** the plays with shot counts matched to the box score ; see matchBox */ counted?: Ev[]; /** points off turnovers from the box score, so the reasons say what the comparison table says; the play list counts them a little differently */ offTo?: Record<HA, number>; /** the shot model's luck-adjusted score right now, when it is on */ luck?: LuckScore; /** box score lines: a man's turnovers and offensive rebounds, so a row says what the Players tab says */ lines?: { id: string; oreb: number; to: number }[]; base: WhyBase }

/* ---------- runs ---------- */
interface Run { side: HA; a: number; b: number; i: number; j: number }
/** Most lopsided stretch between two scoring plays; `from` limits how far back it may start. */
function bestRun(sc: Ev[], from: number, maxSecs: number): Run | null {
  let best: Run | null = null, bestV = 0;
  for (let i = 0; i < sc.length; i++) {
    if (sc[i].t < from) continue;
    let h = 0, a = 0;
    for (let j = i; j < sc.length && sc[j].t - sc[i].t <= maxSecs; j++) {
      if (sc[j].side === "home") h += sc[j].pts; else a += sc[j].pts;
      const d = Math.abs(h - a), lo = Math.min(h, a), hi = Math.max(h, a), v = d - 0.5 * lo;
      if (d >= 8 && lo * 3 <= hi && v > bestV) { bestV = v; best = { side: h > a ? "home" : "away", a: hi, b: lo, i, j }; }
    }
  }
  return best;
}
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

/** Free throws rank a little below their points (his taste: less interesting, not irrelevant). Order only; the points themselves stay true. */
const FT_RANK = 0.75, weigh = (f: F | undefined, v: number) => (f === "ftall" ? FT_RANK * v : v);
/** A line about both teams, not one player or one stretch: the only kind that can back a reason in the headline. */
const teamRow = (r: WhyRow) => !!r.f && !r.key.includes(":");

/** The luck-adjusted score as the threes row says it. */
const luckLine = (g: WhyInput) => `Shooting luck-adjusted score: ${luckText(g.luck ?? luckScore(boxFrom(g.counted ?? g.evs), g.base, { home: g.home.score, away: g.away.score }), { home: g.home.abbr, away: g.away.abbr })}.`;

/** From this share of it one man stands alone beside a team's reason: "a face when one man did about a third of it", his pick "3. A player, or what happened" and then "1. Two faces" when nobody did, Dec 30 2026. */
const ALONE = 0.3;
type Shots = "three" | "rim" | "mid" | "ft";
/** Who is behind a team's row: makes when it says the shots fall, misses when they don't (and only men who shot above or below their usual), tries, turnovers, rebounds or a run's points otherwise. */
function ledBy(r: WhyRow, g: WhyInput, box: Box, run: Map<string, number> | null, live: boolean): Led | undefined {
  if (!r.of) return undefined;
  const k = r.norm?.k, zs: Shots[] = k === "three" || r.unit === "threes taken" ? ["three"] : k === "rim" || r.unit === "rim shots" ? ["rim"] : k === "rest" || r.unit === "mid-range" ? ["mid"] : k === "ft" ? ["ft"] : k === "twos" ? ["rim", "mid"] : [];
  const tries = r.key === "mix" || (k === "ft" && /more free throws$/.test(r.say ?? "")), good = r.norm?.good !== false, line = new Map(g.lines?.map((x) => [x.id, x]));
  const men = [...box.players].filter(([, p]) => p.side === r.of).map(([id, p]) => {
    const m = zs.reduce((n, z) => n + p[z].m, 0), a = zs.reduce((n, z) => n + p[z].a, 0), over = m - zs.reduce((n, z) => n + p[z].a * rate(g.base, id, z), 0);
    const n = run ? run.get(id) ?? 0 : k === "to" ? line.get(id)?.to ?? p.to : k === "orb" ? line.get(id)?.oreb ?? p.oreb : tries ? a : good ? m : a - m;
    return { id, m, a, n, fits: !zs.length || tries || (good ? over > 0 : over < 0), over: Math.abs(over), pts: p.pts };
  }).filter((x) => x.n > 0 && g.names.has(x.id)), all = men.reduce((n, x) => n + x.n, 0);
  const l = men.filter((x) => x.fits).sort((a, b) => b.n - a.n || b.over - a.over || b.pts - a.pts || a.id.localeCompare(b.id)), [x, y] = l; if (!x) return undefined;
  const nm = (q: { id: string }) => g.names.get(q.id)!, both = y ? `${nm(x)} and ${nm(y)}` : "", shot = zs.length && !(tries && r.key === "mix");
  const one = x.n < 2 || x.n < ALONE * all || (y && y.n === x.n) ? undefined : run ? `${r.under}, with ${x.n} points by ${nm(x)}` : shot ? `${nm(x)} ${live ? "is" : "went"} ${x.m} of ${x.a}` : `${nm(x)} ${live ? "has" : "had"} ${x.n} of them`;
  const two = !y ? undefined : run ? `${r.under}, with ${x.n + y.n} points by ${both}` : !shot ? `${both} ${live ? "have" : "had"} ${x.n + y.n} of them` : x.m === y.m && x.a === y.a ? `${both} ${live ? "are" : "went"} ${x.m} of ${x.a} each` : `${x.m + y.m} of ${x.a + y.a} from ${both}`;
  return one || two ? { ids: l.slice(0, 2).map((q) => q.id), ...(one ? { one } : {}), ...(two ? { two } : {}) } : undefined;
}

/* ---------- main ---------- */
export function explain(g: WhyInput): Why | null {
  const { evs, base } = g, live = g.state === "in";
  if (evs.filter((e) => e.k !== "other").length < 12) return null;
  const now = live ? tOf(g.period, g.clock) : evs[evs.length - 1].t;
  const frac = Math.max(0.02, now / 2880), left = Math.max(0, (g.period <= 4 ? 2880 : 2880 + (g.period - 4) * 300) - now);
  const box = boxFrom(g.counted ?? evs), parts = decompose(box, base), margin = g.home.score - g.away.score;
  const W = { home: who(g.home), away: who(g.away) }, nm = (id: string) => g.names.get(id) ?? "?";
  const line = winLine(g, evs), wpNow = line.length ? line[line.length - 1].p : null; // not g.wp's last entry: ESPN adds late corrections there with old numbers
  const sure = wpNow == null ? 0 : Math.max(wpNow, 1 - wpNow), am = Math.abs(margin);
  // "All but over" needs a lead the clock can't give back: (lead - 3)^2 past half the seconds left. ESPN's model alone called a 14-point lead that got tied.
  const over = live && frac > 0.5 && am >= 7 && (am - 3) ** 2 > 0.5 * left && (sure >= 0.985 || am >= 25);
  const callable = live && !over && left >= 180;
  const rows: WhyRow[] = [], usual = (s: HA, k: "to" | "fta") => { const t = base.teams.get(g[s].id); return t && t.gp >= 5 ? t[k] * Math.min(1.1, frac) : null; };
  const push = (r: WhyRow) => { if (Math.abs(r.pts) > 0) rows.push(r); };
  const floor = frac < 0.12 ? 5 : frac < 0.3 ? 2 : 3; // points a reason must explain to get a row
  const byNow = live ? "by now" : "in a game";

  /* shooting: name the player when one shooter is most of it, else the team */
  const flags = (evs2: Ev[]) => { // who looked hot or cold through these plays
    const f = new Map<string, "hot" | "cold">();
    for (const [id, p] of boxFrom(evs2).players) { const r = rate(base, id, "three"), { m, a } = p.three; if (a >= 3 && tail(m, a, r) < 0.12 && r < 0.4) f.set(id, "hot"); else if (a >= 5 && 1 - tail(m + 1, a, r) < 0.2) f.set(id, "cold"); }
    return f;
  };
  const nowF = flags(evs), before = live ? null : flags(evs.filter((e) => e.t <= 2160));
  const callFor = (id: string): string | undefined => {
    if (live) { const f = nowF.get(id); return callable && f ? (f === "hot" ? "likely to cool" : "likely to warm up") : undefined; }
    const f = before?.get(id); if (!f) return undefined;
    const q4 = evs.filter((e) => e.t > 2160 && e.k === "three" && e.who === id), m = q4.filter((e) => e.made).length, r = rate(base, id, "three");
    if (q4.length < 2) return undefined;
    return f === "hot" ? (m / q4.length >= r + 0.1 ? "stayed hot" : m / q4.length < r ? "cooled off" : undefined) : m / q4.length >= r ? "warmed up late" : m / q4.length < 0.2 ? "never warmed up" : undefined;
  };
  const resid3 = [...box.players].map(([id, p]) => ({ id, p, d: 3 * (p.three.m - p.three.a * rate(base, id, "three")) }));
  const line3 = (id: string) => {
    const s = base.players.get(id)?.three;
    if (!s || s.a < 20) return "Few threes on record this season.";
    const c = pc(s.m / s.a), r = rate(base, id, "three");
    return `${c}% on ${s.a} threes this season${r >= 0.4 ? ", so less of a fluke for him" : s.a < 80 ? ", a small sample" : ""}.`;
  };
  /** What the rows on the page say. A team is its nickname here, as on every table, without "the" (one line beside a face and a number), and always takes a plural verb. */
  const T = { home: nick(g.home), away: nick(g.away) }, t2 = (now: string, then: string) => (live ? now : then), of = (x: ShotBase) => `${x.m} of ${x.a}`;
  /** Shots that explain a lead: the team furthest from what its shooters usually make is the one to name, and the words follow how far. `hs` and `ho` are points above usual for the team it helps and for the other one. */
  /** What a shooting number counts, under it, and the same in a sentence. */
  const ON = { three: { unit: "threes", at: "from three" }, rim: { unit: "at the rim", at: "at the rim" }, rest: { unit: "mid-range", at: "from mid-range" }, twos: { unit: "twos", at: "on twos" }, ft: { unit: "free throws", at: "at the line" } };
  const shots = (s: HA, hs: number, ho: number, A: ShotBase, B: ShotBase, w: { hot: string; cold: string; worst?: string; what: string }, k: keyof typeof ON) => {
    const o = other(s), good = hs >= -ho, x = good ? s : o, big = Math.abs(good ? hs : ho) >= 4, [a, b] = good ? [A, B] : [B, A];
    const say = big ? `${T[x]} ${good ? w.hot : w.worst && a.a >= 8 && a.m / a.a < 0.25 ? w.worst : w.cold}` : `${T[x]}${/s$/.test(T[x]) ? "'" : "'s"} ${w.what} ${good ? t2("are falling", "were falling") : t2("aren't falling", "weren't falling")}`;
    return { say, num: of(a), unit: ON[k].unit, under: `${T[other(x)]} ${t2("are", "went")} ${of(b)} ${ON[k].at}`, of: x, norm: { k, good } };
  };
  const N = { home: W.home.n.replace(/^the /, ""), away: W.away.n.replace(/^the /, "") };
  const expZ = (s: HA, z: Zone) => [...box.players].reduce((n, [id, p]) => (p.side === s ? n + p[z].a * rate(base, id, z) : n), 0);
  const residAll = (id: string, p: Tally) => 3 * (p.three.m - p.three.a * rate(base, id, "three")) + 2 * (p.rim.m - p.rim.a * rate(base, id, "rim") + p.mid.m - p.mid.a * rate(base, id, "mid"));
  // threes, one shooter at a time
  for (const s of ["home", "away"] as HA[]) for (const x of resid3.filter((x) => x.p.side === s && Math.abs(x.d) >= (frac < 0.3 ? 3 : 4) && (x.d > 0 ? x.p.three.m >= 3 : x.p.three.a >= 5)).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 2)) {
    const { m, a } = x.p.three, hot = x.d > 0;
    push({ side: hot ? s : other(s), tag: "Shooting", f: "threes", key: `p3:${x.id}`, pts: Math.abs(x.d), say: hot ? `${nm(x.id)} ${t2("is", "was")} hot from three` : `${nm(x.id)} ${t2("can't", "couldn't")} hit a three`, num: `${m} of ${a}`, unit: "threes", under: `${x.p.pts} points`, fact: `${nm(x.id)} ${hot ? `${x.p.pts} pts, ` : ""}${m} of ${a} from three.`, sub: line3(x.id), call: callFor(x.id) });
  }
  // a high-volume scorer missing everything: his whole night, not just the threes
  for (const [id, p] of box.players) {
    const m = p.three.m + p.rim.m + p.mid.m, a = p.three.a + p.rim.a + p.mid.a, d = residAll(id, p); if (a < 10 || d > -7) continue;
    const ex = rows.findIndex((r) => r.key === `p3:${id}`), was = ex >= 0 ? rows[ex].call : undefined, call = was === "warmed up late" ? undefined : was, d3 = 3 * (p.three.m - p.three.a * rate(base, id, "three")); if (ex >= 0) rows.splice(ex, 1);
    push({ side: other(p.side), tag: "Shooting", f: d3 < d / 2 ? "threes" : "twos", key: `cold:${id}`, pts: -d, say: `${nm(id)} ${t2("can't", "couldn't")} find his shot`, num: `${m} of ${a}`, unit: "shooting", under: `${p.pts} points${(base.players.get(id)?.gp ?? 0) >= 5 ? `, ${besideUsual(base.players.get(id)!.ppg, Math.min(1, frac), !live)}` : ""}`, fact: `${nm(id)} ${m} of ${a} from the floor.`, sub: p.ft.m >= 8 ? `${p.ft.m} of ${p.ft.a} at the line is how he has ${p.pts}.` : `That cost ${W[p.side].n} about ${Math.round(-d)} points compared with ${poss({ n: nm(id) })} usual shooting.`, call });
  }
  // threes, both teams side by side: always a candidate, because a headline that credits the threes must show them
  const luck = luckLine(g);
  /** Twos as shares, next to what these shooters make on such shots, so there is nothing to work out. */
  const share = (s: HA, ...zs: Zone[]) => { const of = (x: HA) => zs.reduce((n, z) => ({ m: n.m + box.teams[x][z].m, a: n.a + box.teams[x][z].a }), { m: 0, a: 0 }), A = of(s), B = of(other(s)); if (!A.a || !B.a) return ""; return `${pc(A.m / A.a)}% against ${pc(B.m / B.a)}%. About ${pc(zs.reduce((n, z) => n + expZ("home", z) + expZ("away", z), 0) / (A.a + B.a))}% is usual for these shooters.`; };
  const t3 = threesSeen(parts.threes, margin, (s) => box.teams[s].three, (s) => 3 * (box.teams[s].three.m - expZ(s, "three")));
  { const v = parts.threes, s: HA = v > 0 ? "home" : "away", o = other(s), A = box.teams[s].three, B = box.teams[o].three;
    if (t3.pts >= 2 && A.a + B.a >= 3) push({ side: s, tag: "Threes", f: "threes", key: "threes", pts: t3.pts, ...(t3.alike && !(B.a >= 8 && B.m / B.a < 0.25) ? { say: `${T[s]} ${t2("are shooting", "shot")} better from three`, num: of(A), unit: "threes", under: `${T[o]} ${t2("are", "went")} ${of(B)} from three`, of: s, norm: { k: "three" as const, good: true } } : shots(s, 3 * (A.m - expZ(s, "three")), 3 * (B.m - expZ(o, "three")), A, B, { hot: t2("are hot from three", "were hot from three"), cold: t2("are cold from three", "were cold from three"), worst: t2("can't hit a three", "couldn't hit a three"), what: "threes" }, "three")), fact: `${N[s]} ${A.m} of ${A.a} from three, ${N[o]} ${B.m} of ${B.a}.`, sub: luck, call: callable && !t3.alike && t3.pts >= 4 ? "likely to even out" : undefined }); }
  /* one row about threes: when the teams' line is there, the shooters go inside it instead of getting rows of their own (his ask). A player's big
     game keeps its row, which is about all his points. */
  const byTeam = rows.find((r) => r.key === "threes"), folded: WhyRow[] = [];
  if (byTeam) {
    for (let i = rows.length; i--; ) if (rows[i].f === "threes" && rows[i] !== byTeam) folded.push(...rows.splice(i, 1));
    // the line stands where its biggest shooter would have, so a big night isn't lost when teammates missed enough to nearly cancel it
    for (const r of folded) if (r.pts >= floor) byTeam.pts = Math.max(byTeam.pts, r.side === byTeam.side ? r.pts : floor);
  }
  // twos, by where they came from
  for (const z of ["rim", "mid"] as const) {
    const dh = 2 * (box.teams.home[z].m - expZ("home", z)), da = 2 * (box.teams.away[z].m - expZ("away", z)), v = dh - da, s: HA = v > 0 ? "home" : "away", o = other(s), A = box.teams[s][z], B = box.teams[o][z];
    const size = Math.min(Math.abs(v) * 0.95, seenGap(A, B, 2)); if (size < 2.85 || A.a + B.a < 6) continue;
    push({ side: s, tag: z === "rim" ? "Finishing" : "Shooting", f: "twos", key: z, pts: size, ...shots(s, s === "home" ? dh : da, s === "home" ? da : dh, A, B, z === "rim" ? { hot: t2("score at the rim", "scored at the rim"), cold: t2("keep missing at the rim", "kept missing at the rim"), what: "shots at the rim" } : { hot: t2("hit from mid-range", "hit from mid-range"), cold: t2("keep missing from mid-range", "kept missing from mid-range"), what: "mid-range shots" }, z === "rim" ? "rim" : "rest"), fact: `${N[s]} ${A.m} of ${A.a} ${z === "rim" ? "at the rim" : "from mid-range"}, ${N[o]} ${B.m} of ${B.a}.`, sub: share(s, z) });
  }

  const twoOf = (x: HA): ShotBase => { const t = box.teams[x]; return { m: t.rim.m + t.mid.m, a: t.rim.a + t.mid.a }; }, up2: HA = parts.twos > 0 ? "home" : "away", twos = Math.sign(parts.twos) * Math.min(Math.abs(parts.twos), seenGap(twoOf(up2), twoOf(other(up2)), 2)); // like the threes, never more than a fan can see
  { // a small edge at the rim plus a small one from mid-range: show the twos as one line
    const v = twos, s: HA = v > 0 ? "home" : "away", o = other(s), two = (x: HA) => of(twoOf(x)), above2 = (x: HA) => 2 * (twoOf(x).m - expZ(x, "rim") - expZ(x, "mid"));
    if (Math.abs(v) >= 3 && !rows.some((r) => teamRow(r) && r.f === "twos" && r.side === s && r.pts >= 3)) for (let i = rows.length; i--; ) if (rows[i].key === "rim" || rows[i].key === "mid") rows.splice(i, 1);
    if (Math.abs(v) >= 3 && !rows.some((r) => teamRow(r) && r.f === "twos" && r.side === s)) push({ side: s, tag: "Shooting", f: "twos", key: "twos", pts: Math.abs(v), ...shots(s, above2(s), above2(o), twoOf(s), twoOf(o), { hot: t2("make their twos", "made their twos"), cold: t2("keep missing their twos", "kept missing their twos"), what: "twos" }, "twos"), fact: `${N[s]} ${two(s)} on twos, ${N[o]} ${two(o)}.`, sub: share(s, "rim", "mid") });
  }

  /* turnovers, offensive glass, free throws, shot mix */
  const team = (k: "to" | "oreb" | "ft" | "mix", mk: (s: HA, o: HA) => Pick<WhyRow, "say" | "num" | "under" | "of" | "norm" | "fact" | "sub" | "tag"> | null) => { const v = parts[k]; const s: HA = v > 0 ? "home" : "away", r = mk(s, other(s)); if (r) push({ side: s, key: k, f: k === "ft" ? "ftall" : k, pts: Math.abs(v), ...r }); };
  /** Only when it backs the row up: "8 of 9 at the line, usually about 13" argues against its own row. */
  const vsUsual = (s: HA, k: "to" | "fta", n: number) => { const u = usual(s, k); return u == null || n - u < Math.max(1.5, 0.15 * u) ? "" : ` ${cap(W[s].n)} usually ${has(W[s], "has", "have")} about ${Math.round(u)} ${byNow}.`; };
  // the count favors one side but the points don't: say both instead of letting them contradict
  const points = (s: HA, o: HA, x: Record<HA, number>, what: string) => { const t = `${g[s].abbr} ${x[s]}, ${g[o].abbr} ${x[o]}`; return x[s] < x[o] ? `But ${what} say otherwise: ${t}.` : `${cap(what)}: ${t}.`; };
  team("to", (s, o) => { const a = box.teams[o].to, b = box.teams[s].to; if (a - b < 2) return null;
    return { tag: "Turnovers", say: `${T[o]} ${a - b >= 5 ? t2("keep turning it over", "kept turning it over") : t2("turn it over more", "turned it over more")}`, num: String(a), unit: "turnovers", under: `${T[s]} ${t2("have", "had")} ${b} turnover${b === 1 ? "" : "s"}`, of: o, norm: { k: "to", good: false }, fact: `${N[o]} ${a} turnovers, ${N[s]} ${b}.`, sub: `${points(s, o, g.offTo ?? box.offTo, "points off turnovers")}${vsUsual(o, "to", a)}` }; });
  team("oreb", (s, o) => { const a = box.teams[s].oreb, b = box.teams[o].oreb; if (a - b < 2) return null;
    return { tag: "Rebounding", say: `${T[s]} ${t2("win", "won")} the offensive glass`, num: String(a), unit: "off. rebounds", under: `${T[o]} ${t2("have", "had")} ${b} off. rebound${b === 1 ? "" : "s"}`, of: s, norm: { k: "orb", good: true }, fact: `${N[s]} ${a} offensive rebounds, ${N[o]} ${b}.`, sub: `${points(s, o, box.second, "second-chance points")}` }; });
  /** Free throws in the same two cases the headline knows (`ftEdge`): they got there more, or one team made more of them. */
  const lineSay = (s: HA, a: ShotBase, b: ShotBase, trips: number) => {
    const o = other(s), miss = b.a > 0 && b.m / b.a < 0.65 && b.a - b.m >= 3, how = ftEdge(a, b, trips), x = /trips/.test(how) || !miss ? s : o, [p, q] = x === s ? [a, b] : [b, a];
    const say = /trips/.test(how) ? t2("get more free throws", "got more free throws") : miss ? t2("keep missing free throws", "kept missing free throws") : t2("make more of their free throws", "made more of their free throws");
    return { say: `${T[x]} ${say}`, num: of(p), unit: "free throws", under: `${T[other(x)]} ${t2("are", "went")} ${of(q)} at the line`, of: x, norm: { k: "ft" as const, good: x === s } };
  };
  { // free throws: trips and makes together, since that is how anyone reads the line
    const v = parts.ft + parts.ftmake, s: HA = v > 0 ? "home" : "away", o = other(s), a = box.teams[s].ft, b = box.teams[o].ft;
    const u = usual(s, "fta"), quiet = u != null && u - a.a >= Math.max(1.5, 0.15 * u) && Math.abs(v) < 5; // fewer trips than they usually get isn't working for them, unless the other side is throwing points away
    if (!quiet && a.a + b.a >= 6 && (Math.abs(a.m - b.m) >= 4 || Math.abs(v) >= 3)) push({ side: s, key: "ft", f: "ftall", tag: "Free throws", pts: Math.max(Math.abs(v), 0.6 * Math.abs(a.m - b.m)), ...lineSay(s, a, b, (s === "home" ? 1 : -1) * (parts.ft - parts.ftmake)), fact: `${N[s]} ${a.m} of ${a.a} at the line, ${N[o]} ${b.m} of ${b.a}.`,
      sub: b.a - b.m >= 5 && b.a >= a.a - 3 ? `${cap(W[o].n)} ${has(W[o], "is", "are")} getting there but missing.` : a.a > b.a ? vsUsual(s, "fta", a.a).trim() : "" });
  }
  team("mix", (s, o) => { const x = box.teams[s], y = box.teams[o], d3 = x.three.a - y.three.a, dr = x.rim.a - y.rim.a, dm = y.mid.a - x.mid.a;
    if (Math.max(dm, d3, dr) < 3) return null;
    const more = [dr >= 3 ? `at the rim (${x.rim.a} to ${y.rim.a})` : "", d3 >= 3 ? `from three (${x.three.a} to ${y.three.a})` : ""].filter(Boolean).join(" and ");
    const mid = { say: `${T[o]} ${t2("settle", "settled")} for mid-range shots`, num: String(y.mid.a), unit: "mid-range", under: `${T[s]} ${t2("have taken", "took")} ${x.mid.a} mid-range shots`, of: o };
    if (dm >= Math.max(d3, dr, 4)) return { tag: "Shot selection", ...mid, fact: `${N[o]} ${y.mid.a} mid-range shots, ${N[s]} ${x.mid.a}.`, sub: more ? `${cap(W[s].n)} ${has(W[s], live ? "has" : "had", live ? "have" : "had")} more tries ${more}.` : "" };
    const by = dr >= d3 ? `${N[s]} ${x.rim.a} shots at the rim, ${N[o]} ${y.rim.a}.` : `${N[s]} ${x.three.a} threes taken, ${N[o]} ${y.three.a}.`;
    const more2 = Math.max(d3, dr) < 3 ? mid : dr >= d3 ? { say: `${T[s]} ${t2("get", "got")} to the rim more`, num: String(x.rim.a), unit: "rim shots", under: `${T[o]} ${t2("have", "had")} ${y.rim.a} shots there`, of: s } : { say: `${T[s]} ${t2("take", "took")} more threes`, num: String(x.three.a), unit: "threes taken", under: `${T[o]} ${t2("have taken", "took")} ${y.three.a} threes`, of: s };
    return { tag: "Shot selection", ...more2, fact: by, sub: dm >= 3 ? `${cap(W[o].n)} ${has(W[o], live ? "has" : "had", live ? "have" : "had")} more from mid-range (${y.mid.a} to ${x.mid.a}).` : "" }; });

  /* a big game by one player: well past his usual scoring for the minutes he has played, on good shooting. Minutes, not game time, because
     stars play most of the first quarter and sit out blowouts. The bar grows with the square root of his minutes, the way scoring swings
     do: about 5 points past usual at the half, 7 by the end. A star carrying his team counts too, even when it's close to a normal night for him
     (Daston, Dec 29 2026, on Flagg's 31 in three quarters: "Why wasn't Flagg mentioned here as a key reason?"): `CARRY` points, also on good shooting. */
  const mins = minutes(evs, now), now1 = Math.min(1, frac), carry = CARRY(now1), next = (id: string, s: HA) => Math.max(0, ...[...box.players].filter(([i, p]) => i !== id && p.side === s).map(([, p]) => p.pts));
  const head: { id: string; side: HA; pts: number }[] = []; // who the headline can name, one a team
  const must = new Set<string>(); // far above their usual: each has a row
  for (const [id, p] of box.players) {
    const b = base.players.get(id), min = mins.get(id) ?? 0; if (!b || b.gp < 5 || frac < 0.2 || min < 8 || b.mpg < 5) continue;
    const usualPts = (b.ppg * min) / b.mpg, extra = p.pts - usualPts, grow = Math.sqrt(min / 36), bar = 7 * grow, carries = p.pts >= carry - (3 * p.pts >= g[p.side].score ? 4 : 0) && p.pts > next(id, p.side); // a third of his team's points counts a little sooner: 29 of 79 is carrying them
    const far = farAbove(p.pts, b.ppg, now1);
    if ((!carries && !far && extra < bar) || p.pts < 12 + 8 * Math.max(0, (now1 - 0.25) / 0.75)) continue; // at least 12 in Q1, 15 by the half, 20 by the end
    const fg = { m: p.three.m + p.rim.m + p.mid.m, a: p.three.a + p.rim.a + p.mid.a };
    const tries = fg.a + 0.44 * p.ft.a; if (carries || far ? p.pts < tries : p.pts - 1.14 * tries < 3 * grow) continue; // the biggest nights only have to be near average, a point a try. 1.14 = league points per scoring try; lots of points on lots of misses isn't why a team is ahead
    const above = extra >= bar || far, sub = `He averages ${Math.round(b.ppg)}.${p.ft.a >= 6 ? ` ${p.ft.m} of ${p.ft.a} at the line.` : p.rim.m >= 5 ? ` ${p.rim.m} makes at the rim.` : ""}`;
    const ex = rows.find((r) => r.key === `p3:${id}`);
    const lead1 = carries || (extra >= 1.5 * bar && p.pts >= carry - 4); if (far) must.add(id); const pts = Math.max(extra * 0.6, p.pts - 1.14 * (fg.a + 0.44 * p.ft.a)); if (lead1) head.push({ id, side: p.side, pts: p.pts });
    if (ex && !byTeam) { ex.pts = Math.max(ex.pts, pts); ex.big = Math.max(0.1, extra / bar); ex.far = far; if (!ex.call) ex.sub = sub; if (far) { ex.say = `${nm(id)} ${t2("is", "was")} hot`; ex.under = `${cap(besideUsual(b.ppg, now1, !live, " points"))}, ${ex.num} from three`; ex.num = String(p.pts); ex.unit = "points"; } continue; }
    push({ side: p.side, key: `sc:${id}`, tag: "Scoring", pts, big: Math.max(0.1, extra / bar), far, say: above ? `${nm(id)}'s big game` : `${nm(id)} ${t2("is carrying", "carried")} the scoring`, num: String(p.pts), unit: "points", under: Math.round(p.pts) >= Math.round(usualBy(b.ppg, now1)) + 3 ? cap(besideUsual(b.ppg, now1, !live, " points")) : next(id, p.side) > 0.67 * p.pts ? `${of(fg)} shooting` : `Nobody else ${t2("has", "had")} more than ${next(id, p.side)} points`, fact: `${nm(id)} ${p.pts} pts on ${fg.m} of ${fg.a} shooting.`, sub });
  }

  /* fouls that change who can play: rotation regulars only */
  if (live && !over) for (const [id, p] of box.players) {
    const b = base.players.get(id), lim = g.period <= 1 ? 2 : g.period === 2 ? 3 : g.period === 3 ? 4 : 5;
    if (!b || b.mpg < 26 || p.pf < lim || (g.period === 1 && p.pf < 3 && left < 2200)) continue;
    push({ side: other(p.side), key: `pf:${id}`, tag: "Fouls", pts: p.pf >= 5 ? 5 : 3 + b.ppg / 15, say: `${nm(id)} ${p.pf >= 6 ? "has fouled out" : "is in foul trouble"}`, num: String(p.pf), unit: "fouls", under: p.pf >= 6 ? `Averages ${Math.round(b.mpg)} minutes` : p.pf === 5 ? "One more and he's out" : `Averages ${Math.round(b.mpg)} minutes`, fact: `${nm(id)} ${has({ pl: false }, "has", "have")} ${p.pf} fouls.`, sub: p.pf >= 6 ? "He's out of the game." : p.pf === 5 ? `One more and he's out, with ${mmss(left)} left.` : `He averages ${Math.round(b.mpg)} minutes.` });
  }

  /* momentum: the last few minutes live, the stretch that decided it after the final */
  const sc = evs.filter((e) => e.pts > 0 && e.side);
  const run = live ? bestRun(sc, now - 300, 300) : bestRun(sc, 0, 420);
  const runMen = (r: Run) => { const m = new Map<string, number>(); for (const e of sc.slice(r.i, r.j + 1)) if (e.side === r.side) m.set(e.who, (m.get(e.who) ?? 0) + e.pts); return m; };
  const runWho = (r: Run) => { const m = runMen(r), [id, n] = [...m].sort((x, y) => y[1] - x[1])[0]; return n >= 0.45 * r.a && n >= 5 ? ` ${nm(id)} had ${n} of the ${r.a}.` : ""; };
  if (run && !over) {
    const s = run.side, st = sc[run.i], en = sc[run.j], pre = run.i ? sc[run.i - 1] : null, was = pre ? (s === "home" ? pre.home - pre.away : pre.away - pre.home) : 0, is = s === "home" ? en.home - en.away : en.away - en.home;
    const lead = (x: number) => (x > 0 ? `up ${x}` : x < 0 ? `down ${-x}` : "tied");
    const fresh = live && now - en.t <= 100, won = (margin > 0) === (s === "home");
    if (live ? fresh : won || run.a - run.b >= 14) push({ side: s, key: "run", tag: live ? "Run" : "Swing", pts: live ? 4 + (run.a - run.b) / 2 : 3 + (run.a - run.b) / 3,
      say: live ? `${T[s]} are on a run` : `${T[s]} made a run`, num: `${run.a}–${run.b}`, unit: "run", under: live ? `Since ${st.period === g.period ? "" : pn(st.period) + " "}${pre && pre.period === st.period ? pre.clock : "the start of the quarter"}` : en.period !== st.period ? `From ${pn(st.period)} into ${pn(en.period)}` : `In ${pn(st.period)}`, of: s,
      fact: `${N[s]} ${run.a}-${run.b} ${live ? `since ${st.period === g.period ? "" : pn(st.period) + " "}${pre && pre.period === st.period ? pre.clock : "the start of the quarter"}` : `run in ${pn(st.period)}${en.period !== st.period ? ` into ${pn(en.period)}` : ""}`}.`,
      sub: `From ${lead(was)} to ${lead(is)}.${runWho(run)}` });
  }

  /* pick: every reason the verdict names gets its own team line, then each side's best case, then the biggest left */
  const zone = (z: Zone) => 2 * (box.teams.home[z].m - expZ("home", z) - box.teams.away[z].m + expZ("away", z));
  // which twos, in the words of the row under it: "really it's better to say things like better rim finishing or midrange shot making" (his words, Dec 29 2026)
  const TWOS: Record<string, string> = { rim: "finishing at the rim", mid: "mid-range shooting", twos: "two-point shooting" }, share2 = zone("rim") / (parts.twos || 1);
  const twosBy = Object.fromEntries((["home", "away"] as const).map((s) => [s, TWOS[rows.filter((r) => teamRow(r) && r.f === "twos" && r.side === s).sort((a, b) => b.pts - a.pts)[0]?.key ?? (share2 >= 0.7 ? "rim" : share2 <= 0.3 ? "mid" : "twos")]])) as Record<HA, string>;
  const V = verdict(g, { ...parts, threes: Math.sign(parts.threes) * t3.pts, twos }, margin, frac, left, over, wpNow, W, resid3.map((x) => ({ side: x.p.side, d: x.d })), (f, s) => rows.some((r) => teamRow(r) && r.f === f && r.side === s), twosBy, { home: box.teams.home.three.m / (box.teams.home.three.a || 1), away: box.teams.away.three.m / (box.teams.away.three.a || 1) });
  const min = floor, size = (r: WhyRow) => weigh(r.f, r.pts), bySize = [...rows].sort((a, b) => size(b) - size(a)), cand = bySize.filter((r) => r.pts >= min), pick: WhyRow[] = [], n = new Map<string, number>();
  const kind = (r: WhyRow) => (r.tag === "Threes" ? "Shooting" : r.tag), named = new Set<WhyRow>();
  const add = (r: WhyRow | undefined, must = false) => { if (!r || pick.includes(r) || pick.length >= 5) return; const c = n.get(kind(r)) ?? 0; if (!must && c >= (r.tag === "Scoring" ? 1 : 2)) return; n.set(kind(r), c + 1); pick.push(r); };
  head.sort((a, b) => b.pts - a.pts); const stars = (["home", "away"] as const).flatMap((s) => head.find((h) => h.side === s) ?? []), starRow = (h: { id: string }) => rows.find((r) => r.big && r.key.split(":")[1] === h.id), opens = new Set(stars.map(starRow));
  for (const h of stars) add(starRow(h), true); // whoever the headline names has a row
  for (const id of must) add(starRow({ id }), true);
  for (const c of V.cites) { const x = bySize.find((r) => teamRow(r) && r.f === c.f && r.side === c.side); if (x) named.add(x); add(x, true); }
  const star = rows.filter((r) => r.big).sort((a, b) => b.big! - a.big!)[0]; add(star, !stars.length || head.some((h) => starRow(h) === star)); // the biggest individual game always gets a row, unless it is a small one beside a star's
  const ahead: HA = margin >= 0 ? "home" : "away", more = (s: HA) => cand.find((r) => r.side === s && r.tag !== "Fouls" && !pick.includes(r));
  if (margin && !over && !pick.some((r) => r.side !== ahead)) add(more(other(ahead)));
  if (margin && pick.filter((r) => r.side === ahead).length < 2) add(more(ahead));
  for (const r of cand) if (pick.length < 4) add(r);
  { // the shooters behind the threes line, then any whose shooting goes against it
    const x = pick.find((r) => r.key === "threes"), id = (r: WhyRow) => r.key.split(":")[1], has3 = new Set(folded.map(id));
    if (x) {
      const by = (q: typeof resid3) => q.sort((a, b) => Math.abs(b.d) - Math.abs(a.d)), helps = (q: (typeof resid3)[number]) => (q.p.side === x.side) === q.d > 0;
      const say = (q: (typeof resid3)[number]) => { const c = live ? undefined : callFor(q.id); return `${nm(q.id)} ${q.p.three.m} of ${q.p.three.a}${q.p.side === x.side ? "" : ` for ${W[q.p.side].n}`}${c ? ` (${c})` : ""}`; };
      const f = by(resid3.filter((q) => helps(q) && Math.abs(q.d) >= 3 && (q.d > 0 ? q.p.three.m >= 3 : q.p.three.a >= 4))).slice(0, 2), but = by(resid3.filter((q) => !helps(q) && has3.has(q.id))).slice(0, 1);
      const c = live && !x.call ? f.find((q) => callFor(q.id)) : undefined; if (c) x.call = `${nm(c.id)} ${callFor(c.id)}`;
      if (f.length) x.sub += ` ${f.map(say).join(", ")}.`;
      if (but.length) x.sub += ` ${f.length ? "But " : ""}${say(but[0])}.`;
    } }
  for (const r of pick) if (r.of) { const led = ledBy(r, g, box, r.key === "run" && run ? runMen(run) : null, live); if (led) r.led = led; }
  // leader's reasons first, then the other side's, then fouls; what the headline names opens its group
  const ord = (r: WhyRow) => (r.tag === "Fouls" ? 2 : r.side === ahead ? 0 : 1);
  pick.sort((a, b) => ord(a) - ord(b) || +opens.has(b) - +opens.has(a) || +named.has(b) - +named.has(a) || size(b) - size(a));
  const heads = { home: "", away: "" }, tr = other(ahead), aw = W[ahead];
  heads[ahead] = !margin ? `What's working for ${W[ahead].n}` : live ? `Why ${aw.n} ${has(aw, "leads", "lead")}` : `Why ${aw.n} won`;

  const diff = [{ x: 0, y: 0 }]; // home margin after every basket
  for (const e of sc) if (e.t >= diff[diff.length - 1].x) diff.push({ x: e.t, y: e.home - e.away });
  diff.push({ x: Math.max(now, diff[diff.length - 1].x), y: margin });
  const led = live ? 0 : Math.max(0, ...diff.map((q) => (tr === "home" ? q.y : -q.y))); // a team that led by a lot and lost wasn't "kept close"
  heads[tr] = margin && led >= 12 ? `How ${W[tr].n} got ahead` : margin && Math.abs(margin) <= 8 ? `${live ? "Keeping" : "Kept"} ${W[tr].n} close` : `What${live ? "'s working" : " worked"} for ${W[tr].n}`;
  const top = [...stars].sort((a, b) => b.pts - a.pts)[0], text = top ? `${V.text} ${nm(top.id)} ${live ? "has" : "had"} ${top.pts} for ${W[top.side].n}.` : V.text;
  const edges: Record<HA, string[]> = { home: [], away: [] };
  for (const c of V.cites) { const o = other(c.side), t = c.f === "mix" ? mixEdge(W[o].n, rows.find((r) => r.tag === "Shot selection" && r.side === c.side)?.fact) : c.f === "ftall" ? ftEdge(box.teams[c.side].ft, box.teams[o].ft, (c.side === "home" ? 1 : -1) * (parts.ft - parts.ftmake)) : c.text; if (!edges[c.side].includes(t)) edges[c.side].push(t); }
  for (const h of stars) edges[h.side].unshift(`${nm(h.id)}'s ${h.pts} points`); // first: the headline has room for two reasons, and he was the one it left out
  const none = !edges.home.length && !edges.away.length, note = [/^Too early/.test(V.text) ? "It's too early to say why." : / all but over\./.test(V.text) ? "It's all but over." : /the whole gap/.test(V.text) ? `Threes ${live ? "are" : "were"} the whole difference.` : none ? (Math.abs(margin) <= 3 ? "Neither team has a real edge anywhere." : "No single big reason.") : "", V.text.match(/ESPN's model[^.]*\./)?.[0] ?? ""].filter(Boolean).join(" ");
  return { verdict: text, edges, note, heads, cites: V.cites.map(({ f, side }) => ({ f, side })), rows: pick, ...lineTitle(g, evs, sc, W), line, diff, parts, margin };
}

/** Points between two teams' shooting as anyone can see it, on as many tries as they had on average; 0 when `a` shot no better. */
export const seenGap = (a: ShotBase, b: ShotBase, worth: number) => (a.a && b.a ? Math.max(0, worth * (a.m / a.a - b.m / b.a) * ((a.a + b.a) / 2)) : 0);
/** A player's usual points by this point of a game, `share` of it played: the one number every part of the page measures his night against (Daston, Dec 29 2026: "all elements ... aware of each other and in sync, not in isolation ever"). */
export const usualBy = (avg: number, share: number) => avg * Math.min(1, share);
export const besideUsual = (avg: number, share: number, done: boolean, unit = "") => (done ? `averages ${Math.round(avg)}${unit}` : `usually ${Math.round(usualBy(avg, share))}${unit} by now`);
/** Far above his usual: the reasons can't leave him out, unless he needed more shots than points. 8 points by the end of a game, about 6 at the half. */
export const farAbove = (pts: number, avg: number, share: number) => pts >= 12 + 8 * Math.max(0, (Math.min(1, share) - 0.25) / 0.75) && pts - usualBy(avg, share) >= 8 * Math.sqrt(Math.min(1, share));
/** The same gap the other way, for a man who usually has at least 12 by now: for anyone else a quiet night is ordinary. */
export const farBelow = (pts: number, avg: number, share: number) => usualBy(avg, share) >= 12 && usualBy(avg, share) - pts >= 8 * Math.sqrt(Math.min(1, share));
/** Points that put a player in the headline by themselves, on good shooting: 24 by the half, 28 after three quarters, 32 by the end. */
const CARRY = (share: number) => 16 + 16 * share;
/**
 * What the threes are worth as a reason. The math compares each team with its own shooters' usual rates; a fan compares the two teams, so a reason is never bigger than the gap
 * he can see. When both teams are hot (or both cold) their threes are alike, and that gap has to be a real share of the lead: 13 of 24 against 11 of 24 is not why a team is up
 * 18 (Heat at Mavs, Dec 29 2026; his words: "Are you kidding me..."). Nor is it when the team that shot better made no more of them: 16 of 30 against 17 of 37, the same game's final.
 */
export function threesSeen(v: number, margin: number, three: (s: HA) => ShotBase, above: (s: HA) => number): { pts: number; alike: boolean } {
  const s: HA = v > 0 ? "home" : "away", o = other(s), A = three(s), B = three(o); if (!A.a || !B.a) return { pts: Math.abs(v), alike: false }; // one team hasn't tried any
  const seen = seenGap(A, B, 3), x = above(s), y = above(o), alike = (x >= 2 && y >= 2) || (x <= -2 && y <= -2), leads = (margin > 0) === (s === "home");
  return { pts: !seen || (alike && (A.m <= B.m || seen < 4.5 || (leads && seen < Math.min(12, 0.4 * Math.abs(margin))))) ? 0 : Math.min(Math.abs(v), seen), alike };
}

/* ---------- verdict ---------- */
interface Cite { f: F; side: HA; /** the edge on its own, for the line under the headline */ text: string }
/** "Better shots" reads as shots that went in, so say which shots: taken from the row under it, so the two can't differ. */
function mixEdge(them: string, fact?: string): string {
  const n = (fact?.match(/\d+(?= |\.)/g) ?? []).map(Number); if (!fact || n.length < 2 || n[0] <= n[1]) return EDGE.mix;
  return /at the rim/.test(fact) ? "More shots at the rim" : /threes taken/.test(fact) ? "More three-point attempts" : `${cap(them)} settling for mid-range shots`;
}
/** Free throws the way a fan says it: did they get there more, or make more of them? `trips` is how much more of the edge came from getting there. */
export function ftEdge(us: ShotBase, them: ShotBase, trips: number): string {
  const more = us.a > them.a, better = us.m * them.a > them.m * us.a;
  return more && (trips >= 0 || !better) ? "More trips to the line" : better ? "Better free-throw shooting" : EDGE.ftall;
}
const EDGE: Record<Exclude<F, "threes" | "twos">, string> = { mix: "Better shot selection", oreb: "More offensive rebounds", to: "Fewer turnovers", ftall: "More made free throws" };
const FACT: F[] = ["threes", "twos", "mix", "oreb", "to", "ftall"];
function verdict(g: WhyInput, raw: Record<string, number>, margin: number, frac: number, left: number, over: boolean, wp: number | null, W: Record<HA, { n: string; pl: boolean }>, r3: { side: HA; d: number }[], hasRow: (f: F, s: HA) => boolean, twosBy: Record<HA, string>, p3: Record<HA, number>): { text: string; cites: Cite[] } {
  const cites: Cite[] = [];
  const live = g.state === "in", L: HA = margin >= 0 ? "home" : "away", T = other(L), m = Math.abs(margin), sg = L === "home" ? 1 : -1;
  const p: Record<F, number> = { threes: raw.threes * sg, twos: raw.twos * sg, mix: raw.mix * sg, oreb: raw.oreb * sg, to: raw.to * sg, ftall: (raw.ft + raw.ftmake) * sg };
  const res = (s: HA) => r3.filter((x) => x.side === s).reduce((n, x) => n + x.d, 0);
  const phrase = (f: F, s: HA): string => { // the edge f, described as belonging to side s
    const o = other(s);
    const say = (text: string, edge = cap(text)) => { cites.push({ f, side: s, text: edge }); return text; };
    if (f === "threes") { // both teams hot, or both cold: naming one side's shooting would contradict the row under it
      const hot = res(s) >= -res(o); if ((hot ? res(o) >= 2 : res(s) <= -2) && p3[s] > p3[o]) return say("better three-point shooting");
      return hot ? say("hot threes", "Hot three-point shooting") : say(`${poss(W[o])} cold threes`, `${cap(W[o].n)} going cold from three`); }
    if (f === "twos") return say(`better ${twosBy[s]}`);
    if (f === "mix") return say("better shot selection", EDGE.mix);
    if (f === "oreb") return say("the offensive glass", EDGE.oreb);
    if (f === "to") return say(`${poss(W[o])} turnovers`, EDGE.to);
    return say("free throws", EDGE.ftall);
  };
  const rank = (sign: 1 | -1, floor: number) => FACT.map((f) => ({ f, v: p[f] * sign })).filter((x) => x.v >= floor).sort((a, b) => weigh(b.f, b.v) - weigh(a.f, a.v));
  const list = (xs: { f: F }[], s: HA) => { const y = xs.slice(0, 2).map((x) => phrase(x.f, s)); return y.join(" and "); };
  const out = (text: string) => ({ text, cites });
  const l = W[L], t = W[T], lp = wp == null ? null : L === "home" ? wp : 1 - wp;
  const model = !live || lp == null || frac > 0.9 ? "" : lp <= 0.45 && m >= 3 ? ` ESPN's model still favors ${t.n}.` : m <= 5 && Math.max(lp, 1 - lp) >= 0.78 && frac < 0.75 ? ` ESPN's model strongly favors ${lp > 0.5 ? l.n : t.n}.` : "";
  if (live && frac < 0.12) return out(`Too early to read much into it.${model}`);
  if (over) { const xs = rank(1, 5); return out(`${cap(l.n)} by ${m}, and it's all but over.${xs.length ? ` ${cap(list(xs, L))} did the damage.` : ""}`); }
  const up = rank(1, 3), dn = rank(-1, 3);
  const pct3 = p.threes, rest = m - pct3;
  if (live && m <= 3) {
    const head = m === 0 ? (left <= 300 ? `Tied with ${mmss(left)} left.` : "Tied.") : left <= 300 ? `${cap(l.n)} by ${m} with ${mmss(left)} left.` : `Close to even: ${l.n} by ${m}.`;
    if (model && up[0]) return out(`${head.replace(/^Close to even: /, "").replace(/^(.)/, (c) => c.toUpperCase())}${model} ${cap(poss(l))} edge is ${phrase(up[0].f, L)}.`);
    const a = up[0] ? `${cap(poss(l))} edge is ${phrase(up[0].f, L)}` : "", b = dn[0] ? `${poss(t)} is ${phrase(dn[0].f, T)}` : "";
    return out(`${head}${a && b ? ` ${a}; ${b}.` : a ? ` ${a}.` : b ? ` ${cap(poss(t))} edge is ${phrase(dn[0].f, T)}.` : " Neither side has a real edge anywhere."}${model}`);
  }
  const lead = live ? `${cap(l.n)} ${has(l, "leads", "lead")} by ${m}` : `${cap(l.n)} won by ${m}`, is = live ? "is" : "was", are = live ? "are" : "were";
  const plural = (x: string) => /(turnovers|throws|threes)$/.test(x);
  const k = dn[0] && dn[0].v >= 4 && (live || m < 15) ? dn[0].f : null;
  const keeps = () => { if (!k) return ""; const x = phrase(k, T); return ` ${cap(x)} ${live ? `${plural(x) ? "are" : "is"} keeping ${t.n} in it` : `kept ${t.n} close`}.`; };
  const top3 = pct3 >= Math.max(...FACT.map((f) => p[f])); // the threes only get top billing when nothing else is bigger
  if (top3 && pct3 >= m && pct3 >= 5) { const w = phrase("threes", L); return out(`${lead}, and ${w} ${plural(w) ? are : is} the whole gap. ${keeps().trim() || (rest <= -4 ? `The rest of the game ${live ? "favors" : "favored"} ${t.n}.` : `The rest ${is} about even.`)}${model}`); }
  if (top3 && pct3 >= 0.55 * m && pct3 >= 4) { const w = phrase("threes", L), o = up.find((x) => x.f !== "threes" && x.v >= 4), x = o && !k ? phrase(o.f, L) : ""; return out(`${lead}, and ${w} ${live ? (plural(w) ? "explain" : "explains") : "explained"} most of it.${x ? ` ${cap(x)} ${plural(x) ? are : is} the next biggest reason.` : ""}${keeps()}${model}`); }
  const enough = up.slice(0, 2).reduce((n, x) => n + x.v, 0) >= 0.45 * m; if (!enough) up.length = 0;
  const small = up.length ? [] : rank(1, 2).filter((x) => hasRow(x.f, L));
  const why = up.length ? ` on ${list(up, L)}` : small.length ? ` on small edges, led by ${list(small, L)}` : ", with no single big reason";
  // big hot and cold nights that cancel are worth saying: the threes look loud but aren't the gap
  const loud = r3.reduce((n, x) => n + Math.max(0, Math.abs(x.d) - 3), 0), wash = !up.length && !cites.some((c) => c.f === "threes") && Math.abs(pct3) < 3 && loud >= 8 ? ` The hot and cold threes ${live ? "cancel" : "canceled"} out.` : "";
  return out(`${lead}${why}.${keeps()}${wash}${model}`);
}

/**
 * The top of the page in words: the score's leader and why, then what the other side has going. Made from the score the page is showing, never from the
 * play list, which can be a basket behind.
 */
export function topLines(g: { state: string; home: WhySide; away: WhySide; why?: { heads?: Record<HA, string> } | null }, edges: Record<HA, string[]>, /** a finished game's biggest fact, from `bigFact`: it takes the headline and the reasons move under it */ fact: BigFact | null = null, /** how the lead got here (his pick "Yes, one headline", Dec 29 2026: one sentence, where the graph's title used to say the lead a second time) */ moved: Moved | null = null): { head: string; under: { label: string; text: string }[] } {
  const m = g.home.score - g.away.score, live = g.state === "in", L: HA = m > 0 ? "home" : "away", n = Math.abs(m), low = (x: string) => (EDGE_WORDS.test(x) ? x[0].toLowerCase() + x.slice(1) : x);
  const said = (s: HA) => edges[s].filter((x) => !fact?.star || x !== `${fact.star.name}'s ${fact.star.pts} points`), last = (x: string) => +/ (going cold|settling) /.test(x), list = (s: HA) => said(s).slice(0, 2).sort((a, b) => last(a) - last(b)).map((x, i, all) => { const t = `${cap(who(g[other(s)]).n)} `; return i && all[0].startsWith(t) && x.startsWith(t) ? x.slice(t.length) : low(x); }).join(" and "), line = (s: HA, label: string) => (said(s).length ? [{ label, text: cap(list(s)) }] : []);
  if (!m) return { head: `Tied game${live && moved?.side === null ? ` ${moved.mid}` : ""}`, under: (["away", "home"] as const).flatMap((s) => line(s, `What's working for ${who(g[s]).n}`)) };
  const l = who(g[L]), t = who(g[other(L)]).n, them = line(other(L), !live && g.why?.heads?.[other(L)] ? g.why.heads[other(L)]! : n <= 8 ? `${live ? "Keeping" : "Kept"} ${t} close` : `What${live ? "'s working" : " worked"} for ${t}`);
  if (fact && !live) return { head: fact.text, under: [...line(L, fact.side === L ? "Thanks to" : "What won it"), ...them] };
  const mv = live && moved?.side === L ? moved : null, and = mv?.mid.startsWith("and "), why = edges[L].length ? ` thanks to ${list(L)}` : ""; // the play list can be a basket behind: a story about the other team waits
  if (mv?.took) return { head: `${cap(l.n)} just ${mv.took} the lead and ${has(l, "is", "are")} up ${n}${why && `,${why}`}`, under: them };
  return { head: `${cap(l.n)} ${live ? has(l, "leads", "lead") : "won"} by ${n}${mv ? `${and ? "" : ","} ${mv.mid}${why && ","}` : ""}${why}`, under: them };
}
export interface BigFact { text: string; star: { name: string; pts: number } | null; /** whose fact it is: the winner, or in a story of the loser the loser */ side: HA; /** points they were down, when it was a comeback */ back: number | null; /** "with 7 seconds left", when they took the lead for good in the last minute */ late: string | null }
/**
 * What people will say about a finished game, when there is such a thing (about 3 games in 10): a comeback, a lead taken in the last minute, or a 40-point night or a big triple-double
 * by a winner. Everything else keeps "won by N thanks to ...". A comeback is 15 down, or 8 down with a win chance of 10% or less at some point.
 */
export function bigFact(g: { state: string; period: number; home: WhySide; away: WhySide; why: Pick<Why, "diff" | "line"> | null; players: { side: HA; name: string; pts: number; reb: number; ast: number }[] }): BigFact | null {
  const m = g.home.score - g.away.score; if (g.state !== "post" || !m || !g.why?.diff.length) return null;
  const sg = Math.sign(m), L: HA = m > 0 ? "home" : "away", n = Math.abs(m), l = who(g[L]), T = cap(l.n), d = g.why.diff; if (Math.sign(d[d.length - 1].y) !== sg) return null; // the play list ends on the wrong team: say nothing from it
  const down = Math.max(0, ...d.map((x) => -x.y * sg)), low = Math.min(1, ...g.why.line.map((x) => (sg > 0 ? x.p : 1 - x.p)));
  let i = d.length - 1; while (i > 0 && Math.sign(d[i - 1].y) === sg) i--;
  const end = 2880 + 300 * Math.max(0, g.period - 4), left = Math.floor(end - d[i].x), back = down >= 15 || (down >= 8 && low <= 0.1), late = i > 0 && left <= 60;
  const p = g.players.filter((x) => x.side === L).sort((a, b) => b.pts - a.pts), big = p.find((x) => x.pts >= 40) ?? p.find((x) => x.pts >= 25 && x.reb >= 10 && x.ast >= 10) ?? null, star = big && { name: big.name, pts: big.pts };
  const did = !big ? "" : big.reb >= 10 && big.ast >= 10 ? `${big.name} had a ${big.pts}-point triple-double` : big.ast >= 12 ? `${big.name} had ${big.pts} points and ${big.ast} assists` : `${big.name} scored ${big.pts}`;
  const when = `${left < 1 ? "in the last second" : `with ${left} second${left === 1 ? "" : "s"} left`}${g.period > 4 ? " in overtime" : ""}`; // the final margin is left out where the line is long: the score is right above it
  const more = { star, side: L, back: back ? down : null, late: late ? when : null };
  if (back) return { text: big ? `${did} as ${l.n} came back from ${down} down` : `${T} came back from ${down} down ${late ? `and took the lead ${when}` : `to win by ${n}`}`, ...more };
  if (late) return { text: big ? `${did} as ${l.n} took the lead ${when}` : `${T} took the lead ${when} and won by ${n}`, ...more };
  return big ? { text: `${did} as ${l.n} won by ${n}`, ...more } : null;
}
const EDGE_WORDS = /^(?:Better|More|Fewer|Hot|The) /;
/* ---------- win line: x by game clock, title = its takeaway, labels on the swings ---------- */
function winLine(g: WhyInput, evs: Ev[]): { x: number; p: number }[] {
  const at = new Map(evs.map((e) => [e.id, e.t])), out: { x: number; p: number }[] = [];
  for (const w of g.wp) { const t = at.get(w.id); if (t != null && t >= (out[out.length - 1]?.x ?? 0)) out.push({ x: t, p: w.p }); } // ESPN logs some corrections late; drop them
  return out;
}
function lineTitle(g: WhyInput, evs: Ev[], sc: Ev[], W: Record<HA, { n: string; pl: boolean }>): { title: string; moved: Moved | null; labels: SwingLabel[] } {
  const live = g.state === "in", cur = g.home.score - g.away.score, end = evs[evs.length - 1].t;
  let maxH = 0, maxA = 0, changes = 0, prev = 0, since = 0;
  for (const e of sc) { const d = e.home - e.away; maxH = Math.max(maxH, d); maxA = Math.max(maxA, -d); const s = Math.sign(d); if (s && prev && s !== prev) changes++; if (s && s !== prev) { since = e.t; prev = s; } }
  const L: HA = cur >= 0 ? "home" : "away", T = other(L), l = W[L], t = W[T], mL = L === "home" ? maxH : maxA, mT = L === "home" ? maxA : maxH;
  // lead now held without a tie or change since
  let hold = 0; for (const e of sc) if (Math.sign(e.home - e.away) !== Math.sign(cur)) hold = e.t;
  const when = (s: number) => { const p = s < 2880 ? Math.floor(s / 720) + 1 : 5 + Math.floor((s - 2880) / 300); return p; };
  let title: string;
  const m = Math.abs(cur);
  // the same story as the title, in the order the title tells it, as words that fit inside the headline
  const go = (mid: string, took?: Moved["took"]): Moved => ({ side: cur ? L : null, mid, ...(took ? { took } : {}) }), again = sc.some((e) => e.t < hold && Math.sign(e.home - e.away) === Math.sign(cur)) ? "retook" : "took";
  const moved: Moved | null = !live ? null : !cur ? (changes >= 8 ? go(`after ${changes} lead changes`) : Math.max(maxH, maxA) >= 10 ? go(`after ${W[maxH > maxA ? "home" : "away"].n} led by ${Math.max(maxH, maxA)}`) : null)
    : mT === 0 && end > 600 ? go(`and ${has(l, "has", "have")} never trailed`) : mT >= 12 ? go(`after trailing by ${mT}`) : mL - m >= 10 && mL >= 14 ? go(`down from ${mL}`) : changes >= 8 && m <= 8 ? go(`after ${changes} lead changes`)
    : hold && m >= 5 && end - hold > 240 ? go(`ahead since the ${ORDQ(when(hold))}`) : hold && end - hold <= 240 && end > 1000 ? go("", again) : null;
  if (!cur) title = changes >= 8 ? `${changes} lead changes so far` : Math.max(maxH, maxA) >= 10 ? `${cap(W[maxH > maxA ? "home" : "away"].n)} led by ${Math.max(maxH, maxA)} earlier` : "Neither side can pull away";
  else if (mT === 0 && end > 600) title = `${cap(t.n)} ${has(t, live ? "hasn't" : "never", live ? "haven't" : "never")} led${live ? " all game" : ""}`;
  else if (mT >= 12) title = live ? `${cap(l.n)} ${has(l, "has", "have")} erased a ${mT}-point deficit` : `${cap(l.n)} came back from ${mT} down`;
  else if (mL - m >= 10 && mL >= 14 && (live || m <= 10)) title = live ? `${poss({ n: cap(l.n) })} ${mL}-point lead is down to ${m}` : `${cap(l.n)} held on after leading by ${mL}`;
  else if (changes >= 8 && m <= 8) title = live ? `${changes} lead changes so far` : `${changes} lead changes before ${l.n} got away`;
  else if (hold && m >= 5 && end - hold > 240) title = live ? `${cap(l.n)} ${has(l, "has", "have")} led since ${pn(when(hold))}` : `${cap(l.n)} took the lead for good in ${pn(when(hold))}`;
  else if (hold && end - hold <= 240 && end > 1000) { const n = Math.max(1, Math.ceil((end - hold) / 60)), back = sc.some((e) => e.t < hold && Math.sign(e.home - e.away) === Math.sign(cur)) ? "retook" : "took"; title = `${cap(l.n)} ${live ? `just ${back} the lead` : `${back} the lead for good in the last ${n > 1 ? `${n} minutes` : "minute"}`}`; }
  else title = m <= 5 ? "Neither side has pulled away" : `${cap(l.n)} ${has(l, "has", "have")} led since ${pn(when(hold || since))}`;
  // labels: the one or two biggest separate runs
  const labels: SwingLabel[] = []; let pool = sc.slice();
  for (let k = 0; k < 2; k++) {
    const r = bestRun(pool, 0, 420); if (!r) break;
    const a = pool[r.i], b = pool[r.j]; labels.push({ x: (a.t + b.t) / 2, text: `${g[r.side].abbr} ${r.a}-${r.b} run`, side: r.side });
    pool = pool.filter((e) => e.t < a.t - 420 || e.t > b.t + 200);
  }
  return { title, moved, labels };
}

/** Margin change that forces a new read between checkpoints. */
const MOVE = 6;
/**
 * What the page shows. Rechecking every basket made the verdict flip back and forth (4 of 10 changes undid the last one), so the
 * verdict and the choice of rows are read every 3 game minutes, at every quarter break, right away when the margin has moved 6+, the leader changed or a close game opened up (and the reverse), and on every play in the
 * last 3 minutes. The chart, its title and every number in the rows are always current, so the page never needs a note that something on it is older. `asOf` says when the choice was made, for tests only. Worked out from the clock alone, so every viewer sees the same read.
 */
export function whyNow(g: WhyInput): (Why & { asOf: string | null }) | null {
  const full = explain(g); if (!full || g.state !== "in") return full && { ...full, asOf: null };
  const now = tOf(g.period, g.clock), cut = Math.floor(now / 180) * 180, len = g.period <= 4 ? 720 * g.period : 2880 + 300 * (g.period - 4);
  if (len - now <= 180 && g.period >= 4) return { ...full, asOf: null };
  const evs = g.evs.filter((e) => e.t <= cut), l = evs[evs.length - 1]; if (!l || cut < 180) return { ...full, asOf: null };
  const cur = g.home.score - g.away.score, old = l.home - l.away, fresh = { ...full, asOf: null };
  if (Math.abs(cur - old) >= MOVE || Math.sign(cur) !== Math.sign(old) || (Math.abs(old) <= 3 ? Math.abs(cur) > 5 : Math.abs(cur) <= 1)) return fresh;
  const ids = new Set(evs.map((e) => e.id)), brk = cut % 720 === 0 && cut <= 2880, period = cut < 2880 ? Math.floor(cut / 720) + (brk ? 0 : 1) : brk ? 4 : 5 + Math.floor((cut - 2880) / 300);
  const left = period <= 4 ? period * 720 - cut : 2880 + (period - 4) * 300 - cut, clock = mmss(left);
  const at = explain({ ...g, period, clock, evs, counted: undefined /* live it is every play so far, which made this read a new one on every basket */, offTo: undefined /* the box score is about now, not then */, wp: g.wp.filter((w) => ids.has(w.id)), home: { ...g.home, score: l.home }, away: { ...g.away, score: l.away } });
  if (!at || (/whole gap/.test(at.verdict) && full.parts.threes * Math.sign(cur) < Math.abs(cur))) return fresh;
  // the live win chance is on the page, so a model line that no longer matches it can't wait either
  const model = (v: string) => v.match(/ESPN's model[^.]*\./)?.[0]; if (model(at.verdict) && model(at.verdict) !== model(full.verdict)) return fresh;
  const verdict = at.verdict.replace(/\bby \d+/, `by ${Math.abs(cur)}`).replace(/\bwith \d+:\d\d left/, `with ${g.clock} left`); // the lead and the clock are always the live ones; only the reasons wait
  // so are the numbers: which reasons are shown waits, what each one says doesn't. A reason that no longer holds is gone, and if the headline rests on it the whole read is done again
  const current = new Map(full.rows.map((r) => [`${r.side} ${r.key}`, r])), rows = at.rows.flatMap((r) => current.get(`${r.side} ${r.key}`) ?? []);
  const names = (l: Record<HA, string[]>) => [...l.home, ...l.away].flatMap((t) => /^(.+)'s \d+ points$/.exec(t)?.[1] ?? []).join(); if (names(at.edges) !== names(full.edges)) return fresh; // a player's big night never waits
  for (const r of full.rows) if (r.far && !rows.some((x) => x.side === r.side && x.key === r.key)) { const i = rows.findIndex((x) => x.side === r.side); if (i < 0 && r.side !== (cur > 0 ? "home" : "away")) rows.push(r); else rows.splice(Math.max(0, i), 0, r); }
  if (!rows.length || at.cites.some((c) => !rows.some((r) => r.f === c.f && r.side === c.side))) return fresh;
  // a monster game's points are a number too: the headline and the verdict carry the ones in the rows, not the ones at the last read
  const STAR = /^(.+)'s \d+ points$/, star = (who: string) => [...full.edges.home, ...full.edges.away].find((t) => STAR.exec(t)?.[1] === who), nowPts = (l: string[]) => l.flatMap((t) => { const m = STAR.exec(t); return m ? star(m[1]) ?? [] : t; });
  const HAS = / (\S[^.]*?) has \d+ for [^.]+\.$/, was = HAS.exec(verdict), is = HAS.exec(full.verdict), said = was ? verdict.replace(HAS, is && is[1] === was[1] ? is[0] : "") : verdict;
  return { ...full, verdict: said, edges: { home: nowPts(at.edges.home), away: nowPts(at.edges.away) }, note: at.note, rows, cites: at.cites, parts: at.parts, margin: at.margin, asOf: now - cut < 1 ? null : brk ? (period === 2 ? "read at the half" : `read at the end of ${pn(period)}`) : `read at ${clock} ${pn(period)}` };
}

