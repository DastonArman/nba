/**
 * One coach's page as one case (his pick "1. Yes, build it", Dec 31 2026, after "it doesn't really make sense to say, hey, JJ Redick is one of the best coaches, and what stands out is just, I don't know, his lineup choices" and "Someone's going to read it top to bottom... not contradictory and, can kind of maybe build on each other"):
 * what the experts say (src/coachsaid.ts), whether our numbers agree, the other side, what else his team does. Rules, never a model: the words of every row follow the number, so they stay true as it moves. The verdict ("Partly") is counted from the checks, never typed.
 * A row agrees when its place points the way the experts do: 1 to 12 for good, 19 to 30 for bad, or `MOVED` places better or worse than last season and not at the wrong end. Whatever else they claimed is the other side, with what pulls hardest against their view.
 * A team's season numbers belong to whoever coached all of it, so a coach who took over is held only against his own games. Close games are few, and every such row says so.
 */
import { NAMED, NEW_HERE, sameName, saidOf, type Check, type Entry, type Stat } from "./coachsaid";
import type { SeasonMarks, TeamMarks } from "../stats/src/seasonmarks";
import { teamMarksOf } from "../stats/src/seasonmarks";
import { placeIn, type Counts } from "../stats/src/teamnums";
import type { Coaches, CoachView } from "./coaches";
import { ord } from "./rankings";

type Num = "off" | "def" | "oreb" | "stl" | "tpa";
/** One season number of his team: the number, its place, last season's place, the average team. */
export interface Fact { v: number; n: number; was: number | null; avg: number }
export interface Facts { nums: Record<Num, Fact> | null; /** men the experts name, with threes a game now and last season */ threes: Record<string, [now: number, was: number | null, espn: string, pid: number]>; /** men of `NAMED` who are on his team today */ here: string[] }
const r0 = Math.round, r1 = (n: number) => Math.round(n * 10) / 10, mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;

/** Each team's numbers, from the same totals and by the same rule as every other page (src/coachcase.ts only adds steals and threes a game). */
export function numsOf(own: Map<string, Counts>, opp: Map<string, Counts>, last: Map<string, TeamMarks>): Map<string, Record<Num, Fact>> {
  const names = [...own.keys()].filter((a) => opp.has(a)), by = (m: Map<string, Counts>) => new Map(names.map((a, i) => [i, m.get(a)!])), marks = teamMarksOf(by(own), by(opp)); if (names.length !== 30 || names.some((a) => own.get(a)!.GamesPlayed < 10)) return new Map();
  const a_game = (a: string, k: string) => r1(own.get(a)![k] / own.get(a)!.GamesPlayed), stl = names.map((a) => a_game(a, "Steals")), tpa = names.map((a) => a_game(a, "FG3A"));
  const avg = (k: "off" | "def" | "oreb") => mean([...marks.values()].map((m) => m.s[k]![0]));
  return new Map(names.map((a, i) => { const s = marks.get(i)!.s, was = last.get(a)?.s, of = (k: "off" | "def" | "oreb"): Fact => ({ v: s[k]![0], n: s[k]![1], was: was?.[k]?.[1] ?? null, avg: avg(k) }), per = (l: number[]): Fact => ({ v: l[i], n: placeIn(l, l[i], true), was: null, avg: mean(l) }); return [a, { off: of("off"), def: of("def"), oreb: of("oreb"), stl: per(stl), tpa: per(tpa) }]; }));
}
/** The men the experts name: who is where, and their threes. */
export const threesIn = (rows: { name: string; espn: string; pid: number; now: string | null; was: string | null }[]): Facts["threes"] => Object.fromEntries(rows.flatMap((r) => { const n = r.now && (JSON.parse(r.now) as SeasonMarks).s.tpa?.[0], w = r.was && (JSON.parse(r.was) as SeasonMarks).s.tpa?.[0]; return typeof n === "number" ? [[r.name, [n, typeof w === "number" ? w : null, r.espn, r.pid]]] : []; }));
/** What the cron needs from the stats database for all this, in one go. */
export async function readFacts(S: D1Database, season: string, before: string): Promise<{ sig: string; of: (c: { abbr: string; team: string; since: string | null }) => Facts }> {
  const [T, L, M] = await Promise.all([S.prepare("SELECT t.abbr, l.split, l.vals, l.snapshot_id snap FROM stat_latest l JOIN teams t ON t.team_id = l.entity_id WHERE l.source='pbpstats' AND l.dataset='team_totals' AND l.season=? AND l.phase='regular' AND l.entity_kind='team' AND l.split IN ('team','opponent')").bind(season).all<{ abbr: string; split: string; vals: string; snap: number }>(),
    S.prepare("SELECT t.abbr, m.data FROM team_marks m JOIN teams t ON t.team_id = m.team_id WHERE m.season = ?").bind(before).all<{ abbr: string; data: string }>(),
    S.prepare("SELECT p.name, p.espn_id espn, p.player_id pid, p.team_espn_id team, (SELECT data FROM season_marks WHERE player_id = p.player_id AND season = ?) now, (SELECT data FROM season_marks WHERE player_id = p.player_id AND season = ?) was FROM players p WHERE p.active = 1 AND p.team_espn_id IS NOT NULL AND p.name IN (SELECT value FROM json_each(?))").bind(season, before, JSON.stringify(NAMED)).all<{ name: string; espn: string; pid: number; team: string; now: string | null; was: string | null }>()]);
  const own = new Map<string, Counts>(), opp = new Map<string, Counts>(); for (const r of T.results) (r.split === "team" ? own : opp).set(r.abbr, JSON.parse(r.vals)); const nums = numsOf(own, opp, new Map(L.results.map((r) => [r.abbr, JSON.parse(r.data)])));
  return { sig: `${Math.max(0, ...T.results.map((r) => r.snap))}/${L.results.length}/${M.results.map((m) => `${m.pid}.${m.team}`).sort().join()}`, of: (c) => { const men = M.results.filter((m) => String(m.team) === c.team).map((m) => ({ ...m, espn: String(m.espn) })); return { nums: c.since ? null : nums.get(c.abbr) ?? null, threes: threesIn(men), here: men.map((m) => m.name) }; } };
}

/** A row of the case. `n` = the place in its colored block, else a man's face. `k` = what it is about, so nothing is said twice. */
export interface Row { k: string; n?: number; man?: { espn: string; pid: number; name: string }; title: string; under: string; /** for the card a tap opens */ means: string; val: string; unit: string; more: string; /** its card, when another file draws it */ card?: string }
export interface Case { said: Entry | null; /** "Yes", "Partly" or "Not so far", none when nothing could be checked */ verdict: string; agree: Row[]; /** a lineup habit belongs with the experts' words */ lineup: boolean; other: Row[]; /** for a coach without takes */ stands: Row[]; /** season places nobody claimed anything about, best first */ rest: Row[] }
const MOVED = 5, BIG = 8, GOOD = 12, BAD = 19, FAR = 6;
/** Places won since last season: + is better. */
const gain = (f: Fact) => (f.was === null ? 0 : f.was - f.n);
const got = (f: Fact) => (gain(f) >= MOVED && f.n <= 20 ? 1 : gain(f) <= -MOVED && f.n >= 11 ? -1 : 0);
const pick = (n: number, w: [first: string, top: string, good: string, mid: string, bad: string, far: string, last: string]) => w[n === 1 ? 0 : n <= FAR ? 1 : n <= GOOD ? 2 : n < BAD ? 3 : n < 31 - FAR ? 4 : n < 30 ? 5 : 6];
const TITLE: Record<Num, Parameters<typeof pick>[1]> = {
  off: ["Score better than any other team", "Score a lot", "Score well", "Average offense", "Score less than most", "Struggle to score", "Score less than any other team"],
  def: ["Defend better than any other team", "Defend very well", "Defend well", "Average defense", "Defend worse than most", "Struggle on defense", "Defend worse than any other team"],
  stl: ["Get the most steals", "Get a lot of steals", "Get steals", "Get an average number of steals", "Get few steals", "Get very few steals", "Get the fewest steals"],
  oreb: ["Rebound their own misses best", "Get a lot of second chances", "Get second chances", "Get an average number of second chances", "Get few second chances", "Get very few second chances", "Get the fewest second chances"],
  tpa: ["Take the most threes", "Take a lot of threes", "Take more threes than most", "Take an average number of threes", "Take few threes", "Take very few threes", "Take the fewest threes"] };
const MEANS: Record<Num, [means: string, unit: string]> = { off: ["Points they score for every 100 possessions, so a fast team doesn’t look better.", "points per 100 possessions"], def: ["Points they allow for every 100 possessions, so a slow team doesn’t look better. Fewer is better.", "points allowed per 100 possessions"], stl: ["How often they take the ball away. A steal often starts a fast break.", "steals a game"], oreb: ["The share of their own misses they get back.", "of their misses"], tpa: ["How many threes they take, made or missed. It says how they play, not how well.", "threes a game"] };
/** A season number as a row. A big change since last season is the title, because it says more than the place: "The offense got better". */
export function numRow(k: Num, f: Fact, isNew: boolean): Row {
  const ends = k === "off" || k === "def", moved = ends && f.n > 1 && f.n < 30 ? got(f) : 0, name = k === "off" ? "offense" : "defense", was = f.was === null ? "" : `was ${ord(f.was)} last season${isNew ? ", before he came" : ""}`;
  const under = ends ? (!was ? `${ord(f.n)} of 30 teams` : moved ? `It ${was}.` : f.was === f.n ? `The ${name} was also ${ord(f.n)} last season${isNew ? ", before he came" : ""}.` : `The ${name} ${was}.`) : k === "oreb" ? `They get back ${r0(f.v)}% of their misses. Average: ${r0(f.avg)}%` : k === "stl" ? `${f.v} a game. The average team gets ${r1(f.avg)}.` : `${r0(f.v)} a game. The average team takes ${r0(f.avg)}.`;
  return { k, n: f.n, title: moved ? `The ${name} got ${moved > 0 ? "better" : "worse"}` : pick(f.n, TITLE[k]), under, means: MEANS[k][0], val: k === "stl" || k === "tpa" ? `${f.v}` : k === "oreb" ? `${r0(f.v)}%` : `${r0(f.v)}`, unit: MEANS[k][1], more: `The average team: ${k === "stl" ? r1(f.avg) : r0(f.avg)}${k === "oreb" ? "%" : ""}.${was ? ` They were ${ord(f.was!)} last season${isNew ? ", before he came" : ""}.` : ""}` };
}
/** Close games: a record, and its place by the share won. None under five. */
function closeRow(d: Coaches, c: CoachView): Row | null {
  const t = c.close; if (!t || t[0] + t[1] < 5) return null; const share = (x: [number, number]) => x[0] / (x[0] + x[1]), all = d.coaches.flatMap((x) => (x.close && x.close[0] + x.close[1] >= 5 ? [share(x.close)] : [])), n = placeIn(all, share(t), true), few = t[0] + t[1], w = `${t[0]} win${t[0] === 1 ? "" : "s"}, ${t[1]} loss${t[1] === 1 ? "" : "es"}`;
  return { k: "close", n, title: t[0] > t[1] ? "Win most of their close games" : t[0] < t[1] ? "Lose most of their close games" : "Split their close games", under: `${w}. That is few games, so luck plays a part.`, means: "Games within 5 points for at least a minute of the last five, or that went to overtime that close.", val: `${t[0]}-${t[1]}`, unit: `in ${few} close games`, more: "A handful of games turns on a few shots, so this jumps around from season to season." };
}
/** `sign`: how the four team signs read, from the page that also ranks them. */
export function caseOf(d: Coaches, c: CoachView, now: Date, sign: (k: "hard" | "extra" | "ft") => Row | null): Case {
  const said = saidOf({ ...c, here: c.facts?.here }, now), N = c.facts?.nums ?? null, isNew = !!NEW_HERE[c.abbr] && sameName(NEW_HERE[c.abbr], c.name), row = (k: Exclude<Stat, "lineup">): Row | null => (k === "close" ? closeRow(d, c) : k === "hard" || k === "extra" || k === "ft" ? sign(k) : N && numRow(k, N[k], isNew));
  const points = (r: Row, way: "up" | "down"): boolean => { const m = r.k === "off" || r.k === "def" ? got(N![r.k]) : 0; if (r.k === "close") return way === "up" ? r.title.startsWith("Win") : r.title.startsWith("Lose"); return way === "up" ? m > 0 || (m === 0 && r.n! <= GOOD) : m < 0 || (m === 0 && r.n! >= BAD); };
  const agree: Row[] = [], against: Row[] = []; let lineup = false;
  for (const x of (said?.checks ?? []) as Check[]) {
    if (x[0] === "lineup") { lineup = true; continue; }
    if (x[0] === "threes") { const m = Object.entries(c.facts?.threes ?? {}).find(([n]) => sameName(n, x[1])); if (!m) continue; const [n, w, espn, pid] = m[1], up = w !== null && r0(n) !== r0(w); if (w !== null && n <= w && n < 8) continue; const last = x[1].split(" ").slice(1).join(" "), who = x[1] === "Luka Doncic" ? "Luka" : last; agree.push({ k: "threes", man: { espn, pid, name: m[0] }, title: `${who} takes ${r0(n)} threes a game`, under: [w === null ? (N ? `The whole team takes ${r0(N.tpa.v)}.` : "") : up ? `He took ${r0(w)} last season.` : "", said!.say.includes("open") ? "We can’t tell how open they are." : ""].filter(Boolean).join(" "), means: "Threes he takes in a game, made or missed.", val: `${n}`, unit: "threes a game", more: w === null ? "" : `Last season: ${w}.` }); continue; }
    const r = row(x[0]); if (r && (x[0] === "stl" || x[0] === "tpa" || x[0] === "oreb") && r.n! > FAR && r.n! < 31 - FAR) continue; /* 39 threes a game beside an average of 38 settles nothing */ if (r) (points(r, x[1]) ? agree : against).push(r);
  }
  const used = new Set([...agree, ...against].map((r) => r.k)), pool = (["off", "def", "hard", "extra", "close"] as const).flatMap((k) => { const r = used.has(k) ? null : row(k); return r ? [r] : []; }), far = (r: Row) => Math.abs(r.n! - 15.5) + (r.k === "off" || r.k === "def" ? 0.3 : 0);
  // what pulls against their view: a clear weakness of a coach they like, a clear strength of one they don't
  const swing = (r: Row) => (r.k === "off" || r.k === "def" ? gain(N![r.k]) : 0), pulls = !said ? [] : pool.filter((r) => (said.tone === "split" ? swing(r) <= -BIG && got(N![r.k as "off"]) < 0 : said.tone === "up" ? (r.n! >= 31 - FAR && (r.k !== "close" || r.title.startsWith("Lose"))) || (swing(r) <= -BIG && got(N![r.k as "off"]) < 0) : (r.n! <= FAR && (r.k !== "close" || r.title.startsWith("Win"))) || (swing(r) >= BIG && got(N![r.k as "off"]) > 0))).sort((a, b) => far(b) - far(a)), other = [...against, ...pulls.slice(0, Math.max(0, 2 - against.length))], told = new Set([...used, ...other.map((r) => r.k)]);
  const none = agree.length === 0, stands = said ? [] : pool.filter((r) => r.n! <= FAR || r.n! >= 31 - FAR || ((r.k === "off" || r.k === "def") && got(N![r.k]) !== 0)).sort((a, b) => far(b) - far(a)).slice(0, 3); for (const r of stands) told.add(r.k);
  // easy shots under a defense they praise: say why both are true
  for (const r of other) if (r.k === "hard" && r.n! >= BAD && N && N.def.n <= GOOD && N.stl.n <= FAR) r.under += " Steals help make up for it.";
  return { said, verdict: !agree.length && !against.length ? "" : none ? "Not so far" : against.length ? "Partly" : "Yes", agree: none ? against : agree, lineup, other: none ? other.filter((r) => !against.includes(r)) : other, stands, rest: (["off", "def"] as const).flatMap((k) => { const r = told.has(k) ? null : row(k); return r ? [r] : []; }) };
}
