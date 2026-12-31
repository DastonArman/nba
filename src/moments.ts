/**
 * The three or four moments that tell a finished game, numbered on its lead graph with a row each under "How it went" (Daston's pick "1. Numbered moments", Dec 30 2026, after
 * "effectively making the game into a narrative to simply understand"). The only home of which moments those are and of their words.
 *
 * Rules, never a model, from who scored what and when (`made`, saved with the report). Each kind of moment has a weight, the heaviest four stand in the order they happened, and a quiet game has fewer.
 * The man on the poster always has one when he scored enough in some quarter, so the poster and the story are about the same game (his words, Dec 31: "I just don't want the poster disconnected
 * from how the postgame page reads or emphasizes"). A row says what happened in the game first, then who, and never why the coach did it: that is the reasons' job.
 */
import { gameScore } from "./bestfive";
import type { LiveGame, PlayerLine } from "./live";
import { nick } from "./rows";

type S = "home" | "away";
/** One made shot or free throw: game second, both scores after it, who, his points, what it was, and who passed. */
export type Made = [t: number, home: number, away: number, who: string, pts: number, kind: "three" | "dunk" | "layup" | "floater" | "hook" | "jumper" | "ft", from: string];
const secs = (c: string) => { const m = /^(\d+):(\d+)/.exec(c); return m ? +m[1] * 60 + +m[2] : parseFloat(c) || 0; };
/** Every basket in ESPN's play list, in order. */
export function madeOf(j: any): Made[] {
  return (j?.plays ?? []).flatMap((p: any): Made[] => {
    const who = String(p.participants?.[0]?.athlete?.id ?? ""), pts = +p.scoreValue || 0; if (!p.scoringPlay || !who || !pts) return [];
    const type = String(p.type?.text ?? ""), text = String(p.text ?? ""), period = +(p.period?.number ?? 0) || 1, left = secs(String(p.clock?.displayValue ?? "0")), t = period <= 4 ? period * 720 - left : 2880 + (period - 4) * 300 - left;
    const kind = /^free throw/i.test(type) ? "ft" : pts === 3 ? "three" : /dunk/i.test(type) ? "dunk" : /layup|tip/i.test(type) ? "layup" : /floating/i.test(type) ? "floater" : /hook/i.test(type) ? "hook" : "jumper";
    return [[Math.round(t * 10) / 10, +p.homeScore || 0, +p.awayScore || 0, who, pts, kind, /assists\)/.test(text) ? String(p.participants?.[1]?.athlete?.id ?? "") : ""]];
  });
}

export interface GameMoment { t: number; /** whose moment it is */ side: S; /** ESPN id of the man in the picture */ man: string; head: string; line: string; home: number; away: number; /** "4th, 2:53", "Halftime", "7.7 sec left" */ when: string }
type G = Pick<LiveGame, "state" | "period" | "home" | "away" | "players"> & { made?: Made[] };
/** One trip: a basket with its free throw, or all free throws of one foul. */
interface Trip { t: number; m: number; side: S; who: string; pts: number; kind: Made[5]; fts: number; from: string; home: number; away: number }
interface Pick_ { at: number; kind: string; weight: number; man: string; head: string; line: string; side: S; t?: number; when?: string }
export const MOST_MOMENTS = 4;
const NTH = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"], NUM = ["", "A", "Two", "Three", "Four", "Five", "Six"], other = (s: S): S => (s === "home" ? "away" : "home");
const own = (n: string) => `${n}${n.endsWith("s") ? "’" : "’s"}`;
const quarter = (t: number) => (t <= 2880 ? Math.max(1, Math.ceil(t / 720)) : 4 + Math.ceil((t - 2880) / 300)), qName = (q: number) => (q <= 4 ? ["1st", "2nd", "3rd", "4th"][q - 1] : q === 5 ? "OT" : `${q - 4}OT`), endOf = (q: number) => (q <= 4 ? q * 720 : 2880 + (q - 4) * 300);

function tripsOf(made: Made[], players: PlayerLine[]): Trip[] {
  const side = new Map(players.map((p) => [p.id, p.side])), out: Trip[] = [];
  for (const [t, home, away, who, pts, kind, from] of made) {
    const s = side.get(who), l = out[out.length - 1]; if (!s) continue;
    if (l && l.who === who && l.t === t && kind === "ft") { l.pts += pts; l.fts++; l.home = home; l.away = away; l.m = home - away; } else out.push({ t, m: home - away, side: s, who, pts, kind, fts: kind === "ft" ? 1 : 0, from, home, away });
  }
  return out;
}

/** `star` = the man on the poster. Empty for a game in progress, one saved before `made`, or when the play list ends on the wrong team. */
export function momentsOf(g: G, star: string | null = null): GameMoment[] {
  const T = g.made ? tripsOf(g.made, g.players) : [], final = g.home.score - g.away.score; if (g.state !== "post" || !final || T.length < 20) return [];
  const sg = Math.sign(final), W: S = final > 0 ? "home" : "away", L = other(W), w = T.map((x) => x.m * sg), n = T.length, periods = Math.max(4, g.period, quarter(T[n - 1].t)), end = endOf(periods); if (w[n - 1] <= 0) return [];
  const man = new Map(g.players.map((p) => [p.id, p])), name = (id: string) => (man.get(id)?.name ?? "").replace(/'/g, "’"), team = (s: S) => nick(g[s]);
  const what = (x: Trip) => (x.kind === "ft" ? (x.fts === 1 ? "free throw" : "free throws") : x.fts ? (x.pts === 4 ? "four-point play" : "three-point play") : x.kind), did = (i: number) => `${own(name(T[i].who))} ${what(T[i])}`;
  const alone = (i: number) => { const x = T[i], a = x.kind === "ft" ? `${NUM[x.fts]} free throw${x.fts === 1 ? "" : "s"}` : `A ${what(x)}`; return `${a}${x.from && name(x.from) ? ` on ${own(name(x.from))} pass` : ""}`; };
  /** Who scored most for a side from trip a to b, and how many. */
  const top = (a: number, b: number, s: S) => { const by = new Map<string, number>(); for (let i = a; i <= b; i++) if (T[i].side === s) by.set(T[i].who, (by.get(T[i].who) ?? 0) + T[i].pts); const l = [...by].sort((x, y) => y[1] - x[1]); return { id: l[0]?.[0] ?? "", pts: l[0]?.[1] ?? 0, all: l.reduce((k, x) => k + x[1], 0), of: (id: string) => by.get(id) ?? 0 }; };
  const first = (f: (i: number) => boolean, from = 0, to = n) => { for (let i = from; i < to; i++) if (f(i)) return i; return -1; }, lastOf = (f: (i: number) => boolean, to = n - 1, from = 0) => { for (let i = to; i >= from; i--) if (f(i)) return i; return -1; };
  const C: Pick_[] = [], add = (kind: string, weight: number, at: number, who: string, side: S, head: string, line: string, more: Partial<Pick_> = {}) => { if (at >= 0 && name(who)) C.push({ kind, weight, at, man: who, side, head, line, ...more }); };
  const down = Math.max(0, ...w.map((x) => -x)), up = Math.max(...w), over = Math.max(0, lastOf((i) => w[i] <= 0) + 1), late = over > 0 && end - T[over].t <= 60; // `over`: the basket that put the winner ahead for good

  // the loser's best moment, and the way back
  if (down >= 8) { const i = first((k) => -w[k] === down); add("their lead", (down < 12 && T[i].t < 600 ? 35 : 60) + down, i, T[i].who, L, `${own(team(L))} biggest lead`, `${did(i)} made it ${down}`); }
  if (late) add("won", 200, over, T[over].who, W, `${name(T[over].who)} won it`, alone(over));
  else if (over > 0 && T[over].t > 480) add("lead", (T[over].t < 1080 ? 20 : 58) + Math.min(20, down), over, T[over].who, W, `${team(W)} took the lead`, `For good, on ${did(over)}`);
  if (down >= 10 && over > 0) {
    const low = lastOf((k) => -w[k] >= Math.max(8, down * 0.6), over), i = first((k) => w[k] >= -5 && T[k].side === W, low + 1, over), took = i > 0 ? T[i].t - T[low].t : 0;
    if (low >= 0 && i > 0 && w[i] - w[low] >= 7) { const m = Math.ceil(took / 60), s = top(low + 1, i, W); add("cut", 66, i, T[i].who, W, w[i] ? `${name(T[i].who)} cut it to ${-w[i]}` : `${name(T[i].who)} tied it`, m <= 6 ? `Down from ${-w[low]} in ${m < 2 ? "a minute" : `under ${m} minutes`}` : s.of(T[i].who) >= 6 ? `${s.of(T[i].who)} points of his own on the way back` : did(i)); }
    if (late) { const c = lastOf((k) => T[k].side === W && w[k] >= -3 && w[k] <= 0, over - 1, Math.max(0, low)); if (c >= 0) { const s = top(Math.max(0, low + 1), c, W), p = s.of(T[c].who); add("cut late", 90, c, T[c].who, W, w[c] ? `${name(T[c].who)} cut it to ${-w[c]}` : `${name(T[c].who)} tied it`, low >= 0 && p >= 5 && p >= s.all * 0.35 ? `${p} of the ${own(team(W))} last ${s.all} points` : alone(c)); } }
  }
  // the winner's lead that nearly went
  if (up >= 10) {
    const top_ = (() => { let best = -1, drop = 0, peak = 0; for (let i = 0; i < n; i++) { if (w[i] > w[peak]) peak = i; if (w[peak] >= 10 && T[i].side === L && T[i].t > 1440 && w[peak] - w[i] > drop) { drop = w[peak] - w[i]; best = i; } } return { i: best, drop }; })();
    if (top_.i > 0 && top_.drop >= 8 && w[top_.i] >= 0 && w[top_.i] <= 6) {
      let p = 0; for (let i = 0; i < top_.i; i++) if (w[i] > w[p]) p = i; const x = T[top_.i], threes = T.slice(0, top_.i + 1).filter((y) => y.who === x.who && y.kind === "three").length;
      add("our lead", 57 + Math.min(12, w[p] - 10), p, T[p].who, W, w[p] === up ? `${own(team(W))} biggest lead` : `${team(W)} went up ${w[p]}`, w[p] === up ? `${did(p)} made it ${up}` : did(p));
      add("within", 70, top_.i, x.who, L, w[top_.i] ? `${team(L)} got within ${w[top_.i]}` : `${team(L)} tied it`, x.kind === "three" && threes >= 3 && threes <= 10 ? `${own(name(x.who))} ${NTH[threes]} three` : did(top_.i));
    }
    // the other team came all the way back and led, and lost anyway: without it nobody knows why a 20-point lead needed a winner
    { let pk = 0, i = -1; for (let k = 1; k < n; k++) { if (w[k] > w[pk]) pk = k; if (w[pk] >= 10 && w[k] < 0 && T[k].t > 1440) { i = k; break; } } if (i > 0) { add("our lead", 57 + Math.min(12, w[pk] - 10), pk, T[pk].who, W, w[pk] === up ? `${own(team(W))} biggest lead` : `${team(W)} went up ${w[pk]}`, w[pk] === up ? `${did(pk)} made it ${up}` : did(pk)); add("back", 72, i, T[i].who, L, `${team(L)} came back to lead`, `From ${w[pk]} down, on ${did(i)}`); } }
    let p = lastOf((k) => w[k] <= 5); const i = p >= 0 ? first((k) => w[k] >= 10, p + 1) : -1; for (let k = i - 1; k >= 0 && T[i].t - T[k].t <= 300; k--) if (w[k] < w[p]) p = k;
    if (i > 0 && T[p].t >= 1440) { const s = top(p + 1, i, W), them = top(p + 1, i, L).all; if (s.all >= 7 && T[i].t <= end - 90) add("away", 65, i, s.id, W, `${team(W)} pulled away`, `${them ? `${s.all} of the next ${s.all + them} points` : `${s.all} points in a row`}${s.pts < s.all ? `, ${s.pts} by ${name(s.id)}` : ""}`); }
  }
  // a close one is closed at the end
  if (!late) { const i = lastOf((k) => T[k].side === W && T[k].t >= end - 60 && k > 0 && w[k - 1] <= 3 && w[k - 1] >= 0 && k > over); if (i > 0) { const l = T.filter((x) => x.who === T[i].who && x.t >= end - 60 && x.t <= T[i].t), ft = l.every((x) => x.kind === "ft"), k = l.reduce((a, x) => a + x.fts, 0); add("sealed", 80, i, T[i].who, W, `${name(T[i].who)} ${end - T[i].t > 30 && w[i] < 6 ? `made it a ${w[i]}-point game` : "sealed it"}`, ft && k > 1 ? `${NUM[k] ?? k} free throws in the last minute` : alone(i)); } }
  // runs without an answer
  for (const s of ["home", "away"] as const) {
    let best = { a: 0, b: -1, r: 0 }, a = 0, r = 0; for (let i = 0; i < n; i++) { if (T[i].side !== s) { r = 0; a = i + 1; continue; } r += T[i].pts; if (r > best.r) best = { a, b: i, r }; }
    const before = best.a ? w[best.a - 1] : 0, after = best.b >= 0 ? w[best.b] : 0; if (best.r >= 9 && (s === W ? before < 22 : after < (T[best.b].t > 2520 ? 9 : 14))) { const m = top(best.a, best.b, s); add("run", (s === W ? 48 : 38) + (best.r - 10) * 2, best.b, m.id, s, `${team(s)} scored ${best.r} in a row`, m.pts >= Math.max(5, best.r * 0.35) ? `${name(m.id)} had ${m.pts} of them` : `${name(m.id)} and ${new Set(T.slice(best.a, best.b + 1).map((x) => x.who)).size - 1} others scored`); }
  }
  // a game that was never close
  const h = lastOf((k) => T[k].t <= 1440); if (h > 0 && w[h] >= 8) { const m = top(0, h, W); add("half", w[h] >= 15 ? 45 + w[h] / 2 : 12, h, m.id, W, `Up ${w[h]} at halftime`, `${name(m.id)} had ${m.pts} points by then`, { t: 1440, when: "Halftime" }); }
  const h3 = lastOf((k) => T[k].t <= 2160), sum = (id: string, q: number) => { const l = T.filter((x) => quarter(x.t) === q); return { id, pts: l.filter((x) => x.who === id).reduce((k, x) => k + x.pts, 0), ast: l.filter((x) => x.from === id).length }; };
  if (h3 > 0 && w[h3] >= 12 && w[h3] >= w[h] + 6) { const m = g.players.filter((p) => p.side === W).map((p) => sum(p.id, 3)).sort((a, b) => b.pts + 1.5 * b.ast - (a.pts + 1.5 * a.ast))[0]; add("three", w[h3] >= 20 ? 54 : 14, h3, m.id, W, `Up ${w[h3]} after three quarters`, `${name(m.id)}: ${m.pts} points${m.ast > 1 ? `, ${m.ast} assists` : ""} in the 3rd`, { t: 2160, when: "End of 3rd" }); }
  if (up >= 12) { const i = w.indexOf(up); if (T[i].t <= end - 300) add("most", 30, i, T[i].who, W, `${own(team(W))} biggest lead`, `${did(i)} made it ${up}`); }
  // the poster's man: his best quarter
  const him = star ? man.get(star) : undefined;
  if (him) {
    let b = { q: 0, pts: 0, i: -1 }; for (let q = 1; q <= periods; q++) { let pts = 0, i = -1; T.forEach((x, k) => { if (x.who === star && quarter(x.t) === q) { pts += x.pts; i = k; } }); if (pts > b.pts) b = { q, pts, i }; }
    if (b.pts >= 7) { const inQ = T.filter((x) => quarter(x.t) === b.q), threes = inQ.filter((x) => x.who === star && x.kind === "three").length, ast = inQ.filter((x) => x.from === star).length; add("star", 10, b.i, star!, him.side, `${name(him.id)} scored ${b.pts} in ${b.q > 4 ? "overtime" : `the ${qName(b.q)}`}`, [threes >= 2 ? `${threes} threes` : "", ast >= 2 ? `${ast} assists` : ""].filter(Boolean).join(" and ") || "His best quarter"); }
  }

  const got: Pick_[] = [], at = (x: Pick_) => x.t ?? T[x.at].t, hard = new Set(["won", "cut late", "sealed"]);
  // the same lead told twice: "Up 30 at halftime", then a biggest lead of 32
  const same = (x: Pick_, y: Pick_) => { const l = new Set(["half", "three", "most"]); return x.kind !== y.kind && l.has(x.kind) && l.has(y.kind) && Math.abs(w[x.at] - w[y.at]) < 10; };
  const near = (x: Pick_) => got.some((y) => (x.at === y.at) || (Math.abs(at(x) - at(y)) < (hard.has(x.kind) && hard.has(y.kind) ? 0 : hard.has(x.kind) || hard.has(y.kind) ? 30 : T[x.at].t > 2160 && T[y.at].t > 2160 ? 60 : 100)) || x.head === y.head || same(x, y));
  C.sort((a, b) => b.weight - a.weight); for (const x of C) if (got.length < MOST_MOMENTS && x.kind !== "star" && (x.weight >= 25 || got.length < 3) && !near(x)) got.push(x);
  if (him && !got.some((x) => x.man === star)) {
    const x = C.find((c) => c.man === star && !got.includes(c) && c.kind !== "star" && !got.some((y) => Math.abs(at(c) - at(y)) < 30)) ?? C.find((c) => c.kind === "star");
    if (x) { const twice = got.findIndex((y) => y.kind === "three" && y.man === star); if (twice >= 0) got.splice(twice, 1); if (got.length === MOST_MOMENTS) got.pop(); const i = got.findIndex((y) => !hard.has(y.kind) && Math.abs(at(x) - at(y)) < 60); if (i >= 0) got.splice(i, 1); got.push(x); }
  }
  for (const x of C) if (got.length < 3 && x.kind === "star" && !got.includes(x) && !near(x) && !got.some((y) => y.kind === "three" && y.man === star)) got.push(x);
  return got.sort((a, b) => at(a) - at(b)).map((x) => {
    const c = T[x.at], q = quarter(c.t), left = endOf(q) - c.t, stop = q >= 4 && q === periods && left < 60;
    return { t: at(x), side: x.side, man: x.man, head: x.head, line: x.line, home: c.home, away: c.away, when: x.when ?? (stop ? `${left % 1 ? left.toFixed(1) : left} sec left` : `${qName(q)}, ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")}`) };
  });
}

/** Who stands for a game without a story: the winner's best man by game score, with a little more for points and for a moment that is in the game's story anyway, who has a moment to show and scored at least 60% of what its top scorer did. */
export function leadOf(g: G): string | null {
  const W: S = g.home.score > g.away.score ? "home" : "away", mine = g.players.filter((p) => p.side === W && p.min > 0), most = Math.max(0, ...mine.map((p) => p.pts)), own = momentsOf(g), size = (p: PlayerLine) => gameScore(p) + 0.3 * p.pts + (own.some((x) => x.man === p.id) ? 5 : 0) + (own.some((x) => x.man === p.id && / (?:won it|sealed it|made it \d)$/.test(x.head)) ? 5 : 0), l = mine.filter((p) => p.pts >= most * 0.6).sort((a, b) => size(b) - size(a)).slice(0, 4);
  return (l.find((p) => momentsOf(g, p.id).some((x) => x.man === p.id)) ?? l[0])?.id ?? null;
}
