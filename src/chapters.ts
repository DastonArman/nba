/**
 * Each team's season in chapters: where one ends and the next begins, and what is said about it. The only home of both; the pages are src/chapterspage.ts.
 * Daston's yes, Dec 31 2026 (idea 11 of the brainstorm: a team's season told as a story that grows by itself, big trades inside it). Rules, never a model, from the finished games in `game_reports`.
 *
 * WHAT OPENS A CHAPTER (his picks the same day, "2. Also swings with no known reason" and "1. One long chapter" for a quiet team): a star (src/stars.ts) misses six in a row or is back from that, a trade of a man worth 1.5 points a night,
 * seven wins or losses in a row, or a swing. Everything within four games is one change, and a piece shorter than six games after a streak belongs to the streak.
 * A man back for a game or two between two long absences is still out (Duren, Dec 14 2026). A trade's chapter starts with the first game of a man from that very deal.
 *
 * A SWING is a season that splits in two by itself: margins with the opponent and the court taken out, under 1 in 20 in shuffled seasons on three games in a row; then it stays, one a team. Under 1 in 10 on a single day flickered: 18 of 30 teams had
 * one on some night and 13 were gone by Dec 30. Even so shuffled seasons give the league about two, and he was told.
 * NEVER SAY WHY WITHOUT A FACT: on 492 games streaks were no more common than in shuffled seasons, and teams were only 2.6 +/- 1.3 points worse without a star (worse in 14 of 23), so it is always "without him", never "because", and a streak is never called getting better.
 */
import { chapterStories } from "./chapterstories";
import type { TopStory } from "./topstories";
import type { Env } from "./ingest";
import { seasonOf } from "./live";
import { luckOff } from "./luckswitch";
import { readRankings } from "./rankings";
import { teamNick } from "./rows";
import { shortName } from "./shortnames";
import { OWN_KEY, todaysStars, type Own } from "./stars";
import { knownMen, seasonGames, worth } from "./teamrating";

const KEY = "chapters:latest";
/** Raise when a rule, a word or what is saved changes. */
export const CHAPTERS_V = 3;
const OUT = 6, RUN = 7, LEAST = 4, REST = 6, BIG = 1.5, /** his part of a deal that is worth a face */ FACE = 0.3, COURT = 2;

/** One finished game. `men`: ESPN id, side, minutes, points. `d` = the margin when it was decided, `luck` = without shooting luck; home minus away, both. */
export interface RawGame { id: string; night: string; home: string; away: string; hs: number; aws: number; d: number | null; luck: number | null; /** the Cup final: played, but in no record or streak, so it is in no chapter (the standings say 24-8 where every finished game says 25-8) */ off?: boolean; men: [espn: string, side: "h" | "a", min: number, pts: number][] }
export interface StarNow { espn: string; name: string; short: string; power: number }
export interface Note { c: string | null; lc: string | null; ra: string | null; status?: string }
export interface Input {
  games: RawGame[]; teams: { id: string; abbr: string; name: string }[]; /** points a game against an average team, by abbreviation */ rating: Map<string, number>; men: Map<string, { pid: number; name: string }>; worth: (pid: number, mpg: number) => number;
  /** each team's stars, by abbreviation, biggest first: today's, and any the team had earlier this season */ stars: Map<string, StarNow[]>;
  /** swings that opened before: one that no longer shows stays */ swings: Record<string, string>; luck: boolean;
  /** a reported trade not made yet (src/reported.ts), by abbreviation */ moves?: { espn: string; from: string; to: string; at: string }[]; /** the team each man is on today, by ESPN id: one who has come and not played yet is what comes next */ on?: Map<string, string>; /** the injury report's line on a man, by ESPN id */ notes?: Map<string, Note>;
}
interface G { id: string; n: string; home: boolean; op: string; us: number; them: number; m: number; /** opponent and court taken out */ x: number; l: number; men: Map<string, [min: number, pts: number]> }
type Moved = { espn: string; came: boolean; other: string; w: number };
type Ev = { k: "out"; espn: string } | { k: "back"; espn: string } | { k: "trade"; men: Moved[] } | { k: "run"; won: boolean; n: number } | { k: "after"; won: boolean; n: number } | { k: "swing" };
interface Seg { a: number; b: number; ev: Ev[] }

export interface Face { pid: number; espn: string; name: string }
export type GameRow = [id: string, night: string, home: boolean, opp: string, us: number, them: number, who: string, pts: number, without: string];
export interface Chapter {
  /** its first and last night; `b` is the newest game while it is going on */ a: string; b: string; w: number; l: number; title: string; text: string; kind: Ev["k"] | "start";
  /** who stands on it, and who is gray beside him with what stands over each group */ on: Face[]; off: Face[]; heads: [on: string, off: string]; games: GameRow[];
}
export interface TeamSeason { id: string; abbr: string; nick: string; w: number; l: number; ch: Chapter[]; next: { pid: number; title: string; /** said by the page, the day it is read */ note?: Note; under?: string } | null }
/** One team's line on the page of all thirty. */
export interface LeagueRow { id: string; abbr: string; nick: string; a: string; /** which group it is in */ kind: Chapter["kind"]; /** the chapter in one line, the same shape for all of a group */ line: string; w: number; l: number; /** the record before it, null when it is the whole season */ was: string | null; pid: number; gray: boolean; /** most of it was shooting luck */ luck?: true }
export interface Chapters { v: number; sig: string; season: string; through: string; swings: Record<string, string>; stars: Record<string, StarNow[]>; league: LeagueRow[]; /** the stories on top of the page of all thirty (src/chapterstories.ts) */ told?: TopStory[]; teams: Record<string, TeamSeason> }

const W = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(" "), num = (n: number) => W[n] ?? String(n), /** inside a sentence */ few = (n: number) => (n <= 10 ? W[n] : String(n)), cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const day = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }), mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;

function gamesOf(d: Input): Map<string, G[]> {
  const out = new Map<string, G[]>();
  for (const g of d.games.filter((g) => !g.off).sort((a, b) => a.night.localeCompare(b.night))) for (const s of ["h", "a"] as const) {
    const me = s === "h" ? g.home : g.away, op = s === "h" ? g.away : g.home, k = s === "h" ? 1 : -1, m = g.hs - g.aws;
    (out.get(me) ?? out.set(me, []).get(me)!).push({ id: g.id, n: g.night, home: s === "h", op, us: s === "h" ? g.hs : g.aws, them: s === "h" ? g.aws : g.hs, m: k * m, x: k * ((g.d ?? m) - COURT) + (d.rating.get(op) ?? 0), l: k * (g.luck ?? m), men: new Map(g.men.filter((p) => p[1] === s && p[2] > 0).map((p) => [p[0], [p[2], p[3]]])) });
  }
  return out;
}

/** Best place to cut a season in two, at least six games a side, and how clear it is. */
function best(x: number[], mn = 6): { z: number; k: number } {
  const n = x.length, all = x.reduce((a, b) => a + b, 0), mu = all / n, sd = Math.sqrt(x.reduce((a, b) => a + (b - mu) ** 2, 0) / n) || 1; let c = 0, z = -1, at = mn;
  for (let k = 1; k <= n - mn; k++) { c += x[k - 1]; if (k < mn) continue; const q = Math.abs(c / k - (all - c) / (n - k)) / Math.sqrt(1 / k + 1 / (n - k)) / sd; if (q > z) { z = q; at = k; } }
  return { z, k: at };
}
/** The same numbers every time for the same games, so a chapter never comes and goes by chance. */
const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const SHUFFLES = 1000, SURE = 0.05, HOLDS = 3, SHORTEST = 14;
/** The newest swing that held for three games, looking back through the season game by game: the game it starts with. A clearer one later takes its place. */
export function swingOf(x: number[]): number | null {
  let held = 0, at: number | null = null;
  for (let n = SHORTEST; n <= x.length; n++) {
    const y = x.slice(0, n), { z, k } = best(y), roll = dice(n * 7919), rare = SHUFFLES * SURE; let more = 0;
    for (let i = 0; i < SHUFFLES && more < rare; i++) { for (let j = n - 1; j > 0; j--) { const r = Math.floor(roll() * (j + 1)), t = y[j]; y[j] = y[r]; y[r] = t; } if (best(y).z >= z) more++; }
    held = more < rare ? held + 1 : 0; if (held >= HOLDS) at = k;
  }
  return at;
}

/** Everyone's games in order, whatever the team. */
type Where = Map<string, { n: string; t: string }[]>;
function deals(d: Input, t: string, L: G[], where: Where, mpg: (e: string) => number): Moved[][] {
  const by = new Map<string, Moved[]>();
  for (const [espn, w] of where) {
    const mine = w.filter((x) => x.t === t), oth = w.filter((x) => x.t !== t); if (!mine.length || !oth.length || !d.men.has(espn)) continue;
    const came = mine[0].n > oth[oth.length - 1].n, other = (came ? oth[oth.length - 1] : oth[0]).t; (by.get(other) ?? by.set(other, []).get(other)!).push({ espn, came, other, w: d.worth(d.men.get(espn)!.pid, mpg(espn)) });
  }
  return [...by.values()].filter((m) => m.some((x) => x.w >= BIG));
}
function absences(L: G[], espn: string, lo: number, hi: number): [number, number][] {
  const r: [number, number][] = []; for (let i = lo; i <= hi; i++) { if (L[i].men.has(espn)) continue; const p = r[r.length - 1]; if (p && p[1] === i - 1) p[1] = i; else r.push([i, i]); }
  const m: [number, number][] = []; for (const [a, b] of r) { const p = m[m.length - 1]; if (p && a - p[1] - 1 < 3 && Math.min(b - a, p[1] - p[0]) + 1 >= OUT) p[1] = b; else m.push([a, b]); }
  return m.filter(([a, b]) => b - a + 1 >= OUT);
}
const runs = (L: G[]) => { const r: { won: boolean; i: number; n: number }[] = []; L.forEach((g, i) => { const won = g.m > 0, p = r[r.length - 1]; if (p && p.won === won) p.n++; else r.push({ won, i, n: 1 }); }); return r; };

function segments(d: Input, t: string, L: G[], where: Where, mpg: (e: string) => number, swing: number | null): Seg[] {
  const n = L.length, ev = new Map<number, Ev[]>(), put = (i: number, e: Ev) => (ev.get(i) ?? ev.set(i, []).get(i)!).push(e);
  for (const men of deals(d, t, L, where, mpg)) {
    const nights = men.map((m) => (m.came ? { came: true, i: L.findIndex((g) => g.men.has(m.espn)) } : { came: false, i: L.map((g) => g.men.has(m.espn)).lastIndexOf(true) + 1 })), came = nights.filter((x) => x.came), i = Math.min(...(came.length ? came : nights).map((x) => x.i));
    if (i < n) put(i, { k: "trade", men });
  }
  for (const { espn } of d.stars.get(t) ?? []) {
    const w = where.get(espn); if (!w?.some((x) => x.t === t)) continue;
    const first = L.findIndex((g) => g.men.has(espn)), last = L.map((g) => g.men.has(espn)).lastIndexOf(true), lo = w[0].t === t ? 0 : first, hi = w[w.length - 1].t === t ? n - 1 : last;
    for (const [a, b] of absences(L, espn, lo, hi)) { put(a, { k: "out", espn }); if (b + 1 < n) put(b + 1, { k: "back", espn }); }
  }
  // a swing beside a change that has a name is that change (the Pacers' in December was Haliburton's return)
  if (swing !== null && ![...ev.keys()].some((k) => Math.abs(k - swing) < LEAST)) put(swing, { k: "swing" });
  const segs: { a: number; ev: Ev[] }[] = [{ a: 0, ev: ev.get(0) ?? [] }];
  for (const c of [...ev.keys()].filter((k) => k > 0 && k < n).sort((a, b) => a - b)) { const p = segs[segs.length - 1]; if (c - p.a < LEAST) p.ev.push(...ev.get(c)!); else segs.push({ a: c, ev: ev.get(c)! }); }
  const out: Seg[] = [];
  segs.forEach(({ a, ev: e }, j) => {
    const b = j + 1 < segs.length ? segs[j + 1].a - 1 : n - 1; let at = a, first = true, was: { won: boolean; n: number } | null = null; const from = out.length;
    for (const r of runs(L.slice(a, b + 1)).filter((q) => q.n >= RUN)) {
      let s = a + r.i, f = s + r.n - 1; if (s - at < LEAST) s = at; if (b - f < LEAST) f = b;
      if (s === at && f === b && first && e.length) continue; // the whole of a chapter that has a name already
      if (s > at) out.push({ a: at, b: s - 1, ev: first ? e : [{ k: "after", ...was! }] });
      out.push({ a: s, b: f, ev: [...(first && s === a ? e : []), { k: "run", won: r.won, n: r.n }] }); first = false; at = f + 1; was = { won: r.won, n: r.n };
    }
    if (at <= b) out.push({ a: at, b, ev: first ? e : [{ k: "after", ...was! }] });
    // a short piece after a streak belongs to it, unless it is still going on
    for (let i = out.length - 1; i > from; i--) { const s = out[i]; if (s.ev[0]?.k === "after" && s.b - s.a + 1 < REST && s.b < n - 1) { out[i - 1].b = s.b; out.splice(i, 1); } }
  });
  return out;
}

const record = (g: G[]) => `${g.filter((x) => x.m > 0).length}-${g.filter((x) => x.m < 0).length}`;
/** Said only for six games or more: how good the average NBA team would have to be to play like that. */
const level = (place: number) => (place <= 5 ? "like a top 5 team" : place <= 10 ? "like a top 10 team" : place <= 20 ? "about like an average team" : place <= 26 ? "like a bottom 10 team" : "like one of the worst teams");
const and = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}` : l[0] ?? "");

/** What came after a streak, from the record alone: "since the seven game winning streak" said nothing about the games in it (his recording, Dec 31 2026). */
const since = (won: boolean, pct: number, now: boolean) => (won ? (pct >= 0.6 ? (now ? "Still winning" : "Kept winning") : pct >= 0.45 ? "Up and down" : "Losing more") : pct <= 0.35 ? (now ? "Still losing" : "Kept losing") : pct >= 0.5 ? "Winning again" : "Winning more");

/** One team's season, told. */
export function tell(d: Input, team: { id: string; abbr: string; name: string }, all: Map<string, G[]>, where: Where, swing: number | null): TeamSeason | null {
  const t = team.abbr, L = all.get(t) ?? []; if (L.length < LEAST) return null;
  const mins = new Map<string, number[]>(); for (const g of [...all.values()].flat()) for (const [e, v] of g.men) (mins.get(e) ?? mins.set(e, []).get(e)!).push(v[0]);
  const segs = segments(d, t, L, where, (e) => mean(mins.get(e) ?? [0]), swing), stars = d.stars.get(t) ?? [], nicks = new Map(d.teams.map((x) => [x.abbr, teamNick(x.name)])), rates = [...d.rating.values()];
  const short = (e: string) => stars.find((s) => s.espn === e)?.short ?? shortName(d.men.get(e)?.name ?? ""), face = (e: string): Face => ({ pid: d.men.get(e)?.pid ?? 0, espn: e, name: short(e) });
  const G_ = segs.map((s) => L.slice(s.a, s.b + 1)), here = (e: string, g: G[]) => g.filter((x) => x.men.has(e)).length;
  /** the stars who missed this whole chapter, or all but a game or two of it */
  const missing = (i: number) => stars.filter((s) => where.get(s.espn)?.some((x) => x.t === t) && here(s.espn, G_[i]) <= G_[i].length * 0.1 && (where.get(s.espn)![0].t === t || where.get(s.espn)!.some((x) => x.t === t && x.n < L[segs[i].a].n)) && where.get(s.espn)!.slice(-1)[0].t === t).map((s) => s.espn);
  const of = <K extends Ev["k"]>(i: number, k: K) => segs[i]?.ev.find((e): e is Extract<Ev, { k: K }> => e.k === k), outOf = (i: number) => (of(i, "out") ? missing(i) : []);
  const backOf = (i: number) => segs[i]?.ev.filter((e): e is Extract<Ev, { k: "back" }> => e.k === "back").map((e) => e.espn).filter((e) => here(e, G_[i]) >= G_[i].length / 2).sort((a, b) => (stars.find((s) => s.espn === b)?.power ?? 0) - (stars.find((s) => s.espn === a)?.power ?? 0))[0];
  const kindOf = (i: number): Chapter["kind"] => (of(i, "trade") ? "trade" : outOf(i).length ? "out" : backOf(i) ? "back" : of(i, "run") ? "run" : of(i, "after") ? "after" : of(i, "swing") ? "swing" : "start");
  const bigMan = (i: number) => { const m = [...(of(i, "trade")?.men ?? [])].sort((a, b) => b.w - a.w), came = m.find((x) => x.came); return came ?? m[0]; };

  /** the other team in a deal, when there is one */ const partner = (i: number) => { const l = [...new Set((of(i, "trade")?.men ?? []).map((m) => m.other))]; return l.length === 1 ? nicks.get(l[0]) ?? null : null; };

  const ch = segs.map((s, i): Chapter => {
    const g = G_[i], n = g.length, now = i === segs.length - 1, k = kindOf(i), w = g.filter((x) => x.m > 0).length, l = n - w, avg = mean(g.map((x) => x.m)), adj = mean(g.map((x) => x.x)), place = 1 + rates.filter((r) => r > adj).length, sure = n >= REST && rates.length === 30;
    const pts = new Map<string, number[]>(); for (const x of g) for (const [e, v] of x.men) (pts.get(e) ?? pts.set(e, []).get(e)!).push(v[1]);
    const most = [...pts].filter(([e, v]) => v.length >= n / 2 && d.men.has(e)).sort((a, b) => mean(b[1]) - mean(a[1]))[0]?.[0] ?? null, star = stars.find((q) => here(q.espn, g) >= n / 2)?.espn ?? null, ppg = (e: string) => Math.round(mean(pts.get(e)!));
    const out = outOf(i), him = backOf(i), big = bigMan(i), run = of(i, "run"), after = of(i, "after"), quiet = segs.length === 1 && k === "start", cut = quiet && n >= SHORTEST ? best(g.map((x) => x.x)).k : 0;
    const turn = cut && Math.abs(g.slice(0, cut).filter((x) => x.m > 0).length / cut - g.slice(cut).filter((x) => x.m > 0).length / (n - cut)) >= 0.3;
    const again = k === "out" && segs.some((_, j) => j < i && kindOf(j) === "out" && outOf(j)[0] === out[0] && kindOf(i - 1) !== "out"), before = () => { const q = kindOf(i + 1), o = outOf(i + 1); return now ? "" : q === "out" ? `Before ${short(o[0])} was out` : q === "trade" && bigMan(i + 1) ? `Before the trade${partner(i + 1) ? ` with the ${partner(i + 1)}` : ""}` : ""; };
    /** a man who played even once in it isn't in its title */ const gone = ((l) => (l.length ? l : out.slice(0, 2)))(out.slice(0, 2).filter((e) => !here(e, g)));
    const title = k === "trade" ? `${now ? "Since" : "After"} ${short(big!.espn)} ${big!.came ? "arrived" : "left"}` : k === "out" ? `${now || again ? "Without" : `${cap(num(n))} games without`} ${and(gone.map(short))}${again ? " again" : ""}` : k === "back" ? (now ? `Since ${short(him!)} came back` : `${outOf(i + 1).includes(him!) ? "While" : "After"} ${short(him!)} ${outOf(i + 1).includes(him!) ? "was" : "came"} back`)
      : k === "run" ? (run!.n < n * 0.75 && before() ? before() : run!.n === n ? `${cap(num(n))} ${run!.won ? "wins" : "losses"} in a row` : `${cap(num(Math.max(w, l)))} ${w > l ? "wins" : "losses"} in ${num(n)} games`) : k === "after" ? `${since(after!.won, w / n, now)} after ${num(after!.n)} ${after!.won ? "wins" : "losses"} in a row`
      : k === "swing" ? (now && Math.abs(avg) >= 1 ? `${avg > 0 ? "Winning" : "Losing"} by ${Math.round(Math.abs(avg))} a game` : `${cap(num(Math.max(w, l)))} ${w > l ? "wins" : "losses"} in ${num(n)} games`) : quiet ? (turn ? `${record(g.slice(0, cut))}, then ${record(g.slice(cut))}` : "Nothing big has changed") : before() || `The first ${num(n)} games`;

    const say: string[] = [], a = Math.round(Math.abs(avg)), swingNow = k === "swing" && title.includes(" by ");
    // a record that doesn't fit the points is explained in one sentence, without "like a top 5 team" beside 3-6
    const won = g.filter((x) => x.m > 0).map((x) => x.m), lost = g.filter((x) => x.m < 0).map((x) => -x.m), odd = n >= REST && ((w > l && avg <= -0.5) || (w < l && avg >= 0.5));
    if (odd) say.push(`They ${now ? "have " : ""}${w > l ? "won" : "lost"} more than they ${now ? "have " : ""}${w > l ? "lost" : "won"}, though they ${avg > 0 ? `${now ? "have " : ""}outscored teams` : now ? "have been outscored" : "were outscored"} by ${a} point${a > 1 ? "s" : ""} a game: they ${now ? "have " : ""}won by ${Math.round(mean(won))} on average and lost by ${Math.round(mean(lost))}.`);
    else if (n === 1) say.push(`They ${avg > 0 ? "won" : "lost"} by ${a}.`); else say.push(swingNow ? (sure ? `They have played ${level(place)}.` : "") : `They ${Math.abs(avg) < 0.5 ? (now ? "have scored about as much as they have given up" : "scored about as much as they gave up") : `${avg > 0 ? `${now ? "have " : ""}outscored teams` : now ? "have been outscored" : "were outscored"} by ${a} point${a > 1 ? "s" : ""} a game`}${sure ? `${Math.abs(adj - avg) >= 2.5 ? ` against ${adj > avg ? "a hard" : "an easy"} schedule` : ""}, ${level(place)}` : ""}.`);
    if (run && run.n < n) say.push(`They ${run.won ? "won" : "lost"} ${few(run.n)} in a row.`);
    if (quiet) say.push(turn ? `The turn came on ${day(g[cut].n)}. No trade or long injury to a star explains it.` : "No trade, long streak or long injury to a star so far.");
    if (k === "swing") { say.push("No trade or star’s return explains it."); if (d.luck && Math.abs(avg) >= 3) { const part = 1 - mean(g.map((x) => x.l)) / avg; if (part >= 0.5) say.push("Most of it was shooting luck, theirs and their opponents’."); else if (part >= 0.25) say.push("Part of it was shooting luck, theirs and their opponents’."); } }
    if (k === "back") { const on = g.filter((x) => x.men.has(him!)), off = g.filter((x) => !x.men.has(him!)); if (off.length) say.push(`They ${now ? "are" : "were"} ${record(on)} in the ${few(on.length)} games ${short(him!)} played and ${record(off)} in the ${few(off.length)} he missed.`); }
    if (k === "out") {
      const some = out.slice(0, 2).filter((e) => here(e, g)), alike = some.length === 2 && here(some[0], g) === here(some[1], g); for (const l of alike ? [some] : some.map((e) => [e])) say.push(`${and(l.map(short))}${alike ? " each" : ""} played in ${few(here(l[0], g))} of the ${few(n)}.`);
      if (again) { const p = G_[segs.map((_, j) => j).filter((j) => j < i && kindOf(j) === "out" && outOf(j)[0] === out[0]).pop()!], r = w / n, q = p.filter((x) => x.m > 0).length / p.length; say.push(`${r > q + 0.1 ? `They ${now ? "are doing" : "did"} better` : r < q - 0.1 ? `They ${now ? "are doing" : "did"} worse` : "About the same"} than in the first stretch without him, ${record(p)}.`.replace("About the same than", "About the same as")); }
    }
    // who was missing, when the title doesn't say
    if (["run", "after", "start"].includes(k) && !quiet) { const sat = stars.filter((q) => where.get(q.espn)?.some((x) => x.t === t) && where.get(q.espn)![0].t === t && n - here(q.espn, g) >= 3 && n - here(q.espn, g) >= n * 0.4).slice(0, 2); if (sat.length) say.push(...sat.map((q) => (here(q.espn, g) ? `${q.short} missed ${few(n - here(q.espn, g))} of the ${few(n)}.` : `${q.short} missed all ${few(n)}.`))); else if (k === "run" && !run!.won && stars.length) say.push("No star was out for long, and there was no trade."); }
    const leaves = title.startsWith("Before") ? outOf(i + 1).find((e) => here(e, g) >= n / 2) : undefined;
    const shown = him ?? leaves, also = shown && shown !== most && pts.has(shown) ? shown : star && star !== most && k !== "trade" && k !== "out" && ppg(star) >= 15 ? star : null, lead = (rest: string) => say.push(`${short(most!)} ${now && n > 1 ? "has led" : "led"} them with ${ppg(most!)}${rest}.`), per = n > 1 ? " a game" : "";
    // the man on the picture comes first, so his face and the first number belong together
    if (also) say.push(`${short(also)} ${n > 1 ? `${now ? "has " : ""}averaged` : "had"} ${ppg(also)} points${per}.`); if (most) lead(also ? "" : ` points${per}`);

    const deal = of(i, "trade")?.men.filter((m) => m.w > FACE).sort((x, y) => y.w - x.w) ?? [], other = partner(i), stand = him ?? leaves ?? (star && (star === most || ppg(star) >= 15) ? star : most);
    return { a: g[0].n, b: g[n - 1].n, w, l, title, text: say.filter(Boolean).join(" "), kind: k,
      on: k === "trade" ? deal.filter((m) => m.came).slice(0, 3).map((m) => face(m.espn)) : k === "out" ? (most ? [face(most)] : []) : stand ? [face(stand)] : [], off: k === "trade" ? deal.filter((m) => !m.came).slice(0, 2).map((m) => face(m.espn)) : k === "out" ? out.slice(0, 2).map(face) : [],
      heads: k === "trade" ? [other ? `From the ${other}` : "Came", other ? `To the ${other}` : "Left"] : ["Led them", "Out"],
      games: g.map((x): GameRow => { const top = [...x.men].filter(([e]) => d.men.has(e)).sort((p, q) => q[1][1] - p[1][1])[0]; return [x.id, x.n, x.home, nicks.get(x.op) ?? x.op, x.us, x.them, top ? short(top[0]) : "", top?.[1][1] ?? 0, k === "back" && !x.men.has(him!) ? short(him!) : ""]; }) };
  });
  // what comes next: a trade that is reported, else the return of the man they are without
  const w = (e: string) => d.worth(d.men.get(e)?.pid ?? 0, mean(mins.get(e) ?? [0])), come = [...(d.on ?? [])].flatMap(([e, to]) => { const last = where.get(e)?.slice(-1)[0].t; return to === t && last && last !== t ? [{ espn: e, from: last, to, at: "" }] : []; }), mv = [...(d.moves ?? []), ...come].filter((m) => (m.to === t || m.from === t) && d.men.has(m.espn) && w(m.espn) >= BIG).sort((a, b) => Number(b.to === t) - Number(a.to === t) || w(b.espn) - w(a.espn))[0], lastOut = kindOf(segs.length - 1) === "out" ? outOf(segs.length - 1)[0] : null, note = lastOut ? d.notes?.get(lastOut) : undefined;
  const next = mv ? { pid: d.men.get(mv.espn)!.pid, title: `Next: ${short(mv.espn)} ${mv.to === t ? "joins" : "leaves"}`, under: mv.at ? `Trade with the ${nicks.get(mv.to === t ? mv.from : mv.to)} reported ${day(new Date(Date.parse(mv.at) - 5 * 3600_000).toISOString().slice(0, 10))}` : `Hasn’t played yet since leaving the ${nicks.get(mv.from)}` } : lastOut && note ? { pid: d.men.get(lastOut)!.pid, title: `Next: ${short(lastOut)} comes back`, note } : null;
  return { id: team.id, abbr: t, nick: nicks.get(t)!, w: L.filter((x) => x.m > 0).length, l: L.filter((x) => x.m < 0).length, ch, next };
}

/** The newest chapter on the page of all thirty: "Steph back since Dec 7", "With Murphy since Dec 13". */
function lineOf(c: Chapter, whole: boolean): string {
  const m = /^Since (.+) (came back|arrived|left)$/.exec(c.title), since = ` since ${day(c.a)}`;
  return m ? `${m[2] === "came back" ? `${m[1]} back` : m[2] === "left" ? `${m[1]} gone` : `With ${m[1]}`}${since}` : c.kind === "out" ? `${c.title}${whole ? " most of the season" : since}` : c.title;
}
/** Every team's season. `swings` comes back with the new ones in it. */
export function chaptersOf(d: Input): Pick<Chapters, "teams" | "league" | "swings" | "told"> {
  const all = gamesOf(d), where: Where = new Map(); for (const [t, L] of all) for (const g of L) for (const e of g.men.keys()) (where.get(e) ?? where.set(e, []).get(e)!).push({ n: g.n, t }); for (const w of where.values()) w.sort((a, b) => a.n.localeCompare(b.n));
  const swings = { ...d.swings }, teams: Record<string, TeamSeason> = {};
  for (const team of d.teams) {
    const L = all.get(team.abbr); if (!L) continue; if (d.rating.size === 30) { const k = swingOf(L.map((g) => g.x)); if (k !== null) swings[team.abbr] = L[k].n; }
    const k = swings[team.abbr] ? L.findIndex((g) => g.n >= swings[team.abbr]) : -1, s = tell(d, team, all, where, k > 0 ? k : null); if (s) teams[team.abbr] = s;
  }
  const league = Object.values(teams).map((s): LeagueRow => { const c = s.ch[s.ch.length - 1], gray = c.kind === "out", f = (gray ? c.off[0] : c.on[0]) ?? c.off[0]; return { id: s.id, abbr: s.abbr, nick: s.nick, a: c.a, kind: c.kind, line: lineOf(c, s.ch.length === 1), w: c.w, l: c.l, was: s.ch.length === 1 ? null : `${s.w - c.w}-${s.l - c.l}`, pid: f?.pid ?? 0, gray, ...(/Most of it was shooting luck/.test(c.text) ? { luck: true as const } : {}) }; }).sort((a, b) => b.w / (b.w + b.l) - a.w / (a.w + a.l) || b.w + b.l - a.w - a.l || a.nick.localeCompare(b.nick));
  return { teams, league, swings, told: chapterStories(Object.values(teams)) };
}

const yearBefore = (s: string) => { const y = +s.slice(0, 4) - 1; return `${y}-${String((y + 1) % 100).padStart(2, "0")}`; };
/** Cron: twice an hour, and only when a game, a star, the injury report or a reported trade has changed. */
export async function chaptersTick(env: Env, now = new Date()): Promise<"" | "built"> {
  const db = env.STATS_DB; if (!db || now.getUTCMinutes() % 30 !== 23) return ""; const season = seasonOf(now);
  const qk = async (sql: string, b: unknown[] = []) => (await env.DB.prepare(sql).bind(...b).all<any>()).results, qs = async (sql: string, b: unknown[] = []) => (await db.prepare(sql).bind(...b).all<any>()).results;
  const [done, had, stars, ranks, off, hurt] = await Promise.all([qk("SELECT count(*) n, max(night) night, max(saved_at) at FROM game_reports WHERE status='ok' AND season=? AND phase='regular'", [season]), env.DB.prepare("SELECT json_remove(value,'$.teams','$.league','$.told') v FROM kb_report WHERE key = ?").bind(KEY).first<{ v: string }>(), todaysStars(env, now), readRankings(env, now), luckOff(env), qs("SELECT count(*) n, max(reported_at) at FROM injury_latest")]);
  if (!done[0]?.n || !stars) return ""; // without today's stars nobody can be called missing: the last one stays
  const old = had ? (JSON.parse(had.v) as Pick<Chapters, "v" | "sig" | "season" | "swings" | "stars">) : null, same = old?.season === season, sig = [CHAPTERS_V, season, done[0].n, done[0].night, done[0].at, ranks?.sig ?? "", off, hurt[0]?.n, hurt[0]?.at, Object.values(stars.teams).flat().filter((s) => !s.fill).map((s) => s.pid).sort().join(",")].join(":"); if (old?.sig === sig) return "";
  const [rows, T, P, sg] = await Promise.all([qk("SELECT event_id id, night, home, away, home_score hs, away_score aws, json_extract(facts,'$.decided.full') d, json_extract(facts,'$.luck.home') - json_extract(facts,'$.luck.away') luck, json_extract(facts,'$.home.record') rec, (SELECT group_concat(json_extract(p.value,'$.id') || ':' || substr(json_extract(p.value,'$.side'),1,1) || ':' || json_extract(p.value,'$.min') || ':' || json_extract(p.value,'$.pts')) FROM json_each(facts,'$.players') p) men FROM game_reports WHERE status='ok' AND season=? AND phase='regular' ORDER BY night", [season]),
    qs("SELECT espn_id id, abbr, name FROM teams WHERE espn_id IS NOT NULL"), qs("SELECT player_id pid, espn_id espn, name FROM players WHERE espn_id IS NOT NULL"), seasonGames(qs, qk, season)]);
  const { roster, moving } = await knownMen(qs, sg.games, yearBefore(season), now), abbr = new Map(T.map((t) => [String(t.id), t.abbr as string])), espn = new Map(P.map((p) => [p.pid as number, String(p.espn)]));
  // a star keeps his chapters when he is traded or falls off today's list, but not when Daston left him out of his own (src/mystars.ts)
  const own = new Map((await qk("SELECT key, value FROM kb_report WHERE key >= ? AND key < ?", [OWN_KEY, `${OWN_KEY}~`])).map((r) => [abbr.get(r.key.slice(OWN_KEY.length)), JSON.parse(r.value) as Own])), out = (t: string, e: string) => { const o = own.get(t), pid = P.find((p) => String(p.espn) === e)?.pid; return !!o && o.roster.includes(pid) && !o.pids.includes(pid); };
  const kept: Record<string, StarNow[]> = same ? { ...old!.stars } : {}; for (const [id, l] of Object.entries(stars.teams)) { const t = abbr.get(id); if (!t) continue; const today = l.filter((s) => !s.fill && espn.has(s.pid)).map((s): StarNow => ({ espn: espn.get(s.pid)!, name: s.name, short: s.short, power: s.power })); kept[t] = [...today, ...(kept[t] ?? []).filter((s) => !today.some((x) => x.espn === s.espn) && !out(t, s.espn))]; }
  const input: Input = { games: rows.map((r) => ({ id: String(r.id), night: r.night, home: r.home, away: r.away, hs: r.hs, aws: r.aws, d: r.d, luck: r.luck, ...(r.rec ? {} : { off: true }), men: String(r.men ?? "").split(",").filter(Boolean).map((x) => { const [e, s, m, p] = x.split(":"); return [e, s as "h" | "a", +m || 0, +p || 0]; }) })), teams: T.map((t) => ({ id: String(t.id), abbr: t.abbr, name: t.name })), rating: new Map((ranks?.teams ?? []).map((t) => [t.abbr, t.rating])),
    men: new Map(P.map((p) => [String(p.espn), { pid: p.pid, name: p.name }])), worth: (pid, mpg) => worth(sg.epm.get(pid), sg.dpm.get(pid), mpg), stars: new Map(Object.entries(kept)), swings: same && old!.v === CHAPTERS_V ? old!.swings : {}, luck: !off,
    moves: [...moving].flatMap(([pid, m]) => (espn.has(pid) && abbr.has(m.from) && abbr.has(m.to) ? [{ espn: espn.get(pid)!, from: abbr.get(m.from)!, to: abbr.get(m.to)!, at: m.at }] : [])), on: new Map(roster.filter((r) => espn.has(r.pid) && abbr.has(String(r.team)) && !moving.has(r.pid)).map((r) => [espn.get(r.pid)!, abbr.get(String(r.team))!])), notes: new Map(roster.filter((r) => r.status && espn.has(r.pid)).map((r) => [espn.get(r.pid)!, { c: r.c ?? null, lc: r.lc ?? null, ra: r.ra ?? null, status: r.status }])) };
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify({ v: CHAPTERS_V, sig, season, through: done[0].night, stars: kept, ...chaptersOf(input) } satisfies Chapters)).run(); return "built";
}
const read = async <T>(env: Env, path: string, now: Date): Promise<{ through: string; x: T } | null> => {
  const get = () => env.DB.prepare("SELECT json_extract(value,'$.season') season, json_extract(value,'$.v') v, json_extract(value,'$.through') through, json_extract(value, ?2) x FROM kb_report WHERE key = ?1").bind(KEY, path).first<{ season: string; v: number; through: string; x: string | null }>();
  let r = await get(); if (!r && env.TEST_COPY === "1" && (await chaptersTick(env, new Date(Math.floor(+now / 3600_000) * 3600_000 + 23 * 60_000)))) r = await get(); // no cron runs in a test copy (docs/test-copies.md)
  return r?.x && r.season === seasonOf(now) && r.v <= CHAPTERS_V ? { through: r.through, x: JSON.parse(r.x) } : null;
};
export const readSeason = async (env: Env, abbr: string, now = new Date()): Promise<TeamSeason | null> => (/^[A-Z]{2,4}$/.test(abbr) ? (await read<TeamSeason>(env, `$.teams.${abbr}`, now))?.x ?? null : null);
export const readLeague = async (env: Env, now = new Date()): Promise<{ through: string; rows: LeagueRow[]; told: TopStory[] } | null> => { const [r, t] = await Promise.all([read<LeagueRow[]>(env, "$.league", now), read<TopStory[]>(env, "$.told", now)]); return r ? { through: r.through, rows: r.x, told: t?.x ?? [] } : null; };
