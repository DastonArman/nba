/**
 * What each head coach does differently this season: five habits with his place among the 30, who finishes his close games, and whose minutes changed.
 * Daston, Dec 31 2026: "I do LOVE the idea of showing stats for coaches comparing them to each other on various attributes". Drawn by src/coachpage.ts (/stats/coaches, /coach/ID) and one row on the team page.
 * His picks the same day: what he does differently comes first; WE DESCRIBE, NEVER JUDGE (whether he is any good is for the experts' summary, once it is written); this season only, and later a line when a habit is years old.
 *
 * Everything is counted from who was on the floor in each saved game (`rot` in the game report, src/rotation.ts), and what came after a game was decided is left out. Rules, never a model.
 *   subs: men who come in, per 48 minutes. bench: the part of all minutes that goes to men who didn't start. five: minutes with all five starters on. all: minutes with no starter on. none: minutes with neither of his top two scorers on.
 * TESTED Dec 31 2026 on 480 games, odd against even games, 30 teams (1 = the same both times): subs .98, bench .97, five .94, all .95, none .93. A little of that is the roster and not the coach, so a page says what he does and never why.
 * Left out: how he handles early foul trouble (.56). Challenges, scoring after timeouts and the other signs of good coaching: src/coachsigns.ts, joined on here by `withSigns`.
 * The top two scorers are among the men on the team today, and `none` waits until both have played `BOTH` games together: before that it is one lineup's accident.
 */
import { placeSigns, signGames, signsOf, type SignAvg, type RawSigns, type Signs } from "./coachsigns";
import { readFacts, type Facts } from "./coachcase";
import type { Env } from "./ingest";
import { seasonOf } from "./live";
import { seasonBefore } from "./pairs";
import { teamNick } from "./rows";
import { shortNames } from "./shortnames";

/** Raise when the counting, the words or what is saved changes. */
export const COACH_V = 4;
const KEY = "coaches:latest", MIN = 10, BOTH = 15, END = 2580, LAST = 10;
/** ESPN's list of head coaches is saved from this day on; a man it names later starts then. */
const LISTED = "2026-12-27";
/** Coaches who took over during a season before that day, and the first night that is theirs (ESPN team id). Brian Keefe was fired Nov 28 and Doug Christie Dec 3: https://en.wikipedia.org/wiki/2026–27_NBA_season */
const TOOK_OVER: Record<string, string> = { "27": "2026-11-29", "23": "2026-12-03" };

export const HABITS = ["subs", "bench", "five", "all", "none"] as const;
export type Habit = (typeof HABITS)[number];
export interface GameIn { /** the side that won */ won?: "home" | "away" | null; night: string; home: string; away: string; decided: number | null; rot: { now: number; rows: { id: string; start: boolean; st: [number, number][] }[] }; players: [id: string, side: string, pts: number][]; diff: { x: number; y: number }[] }
interface ManIn { start: boolean; pts: number; secs: number; /** minutes in each of the first three quarters */ q: number[]; /** seconds on the floor in the first two minutes of the 2nd, 3rd and 4th */ open: number[]; /** the part of a close finish he was on for */ end: number | null }
interface TeamGame { night: string; len: number; subs: number; bench: number; five: number; all: number; /** seconds counted, and those with each pair of men both off */ off: (a: string, b: string) => number; men: Map<string, ManIn>; close: boolean; won: boolean | null }
export interface Coach { id: string; name: string; team: string; abbr: string; nick: string }
export interface Man { espn: string; pid: number; name: string; team: string }
export interface HabitRow { /** null: a man who plays a whole quarter, which isn’t one of the five */ k: Habit | null; /** without a subject: "sends out five bench players at once" */ does: string; under: string; /** the short form, when it isn't the headline */ small: string; val: string; unit: string; men: Man[] }
export interface CoachView extends Coach {
  games: number; /** he took over during the season */ since: string | null; v: Record<Habit, number | null>; place: Record<Habit, number | null>;
  /** what he does most differently, then up to two more; none when nothing stands out or he has too few games */ habits: HabitRow[];
  /** who is on for the last five minutes of close games */ finish: { games: number; title: string; under: string; men: (Man & { pct: number })[] } | null;
  /** null: too few games to compare */ changed: (Man & { was: number; now: number; under: string })[] | null;
  /** none before ten games, or while the plays are still being read */ signs?: Signs | null;
  /** wins and losses in his close games */ close?: [won: number, lost: number]; /** what the experts’ words are held against (src/coachcase.ts) */ facts?: Facts;
}
export interface CoachStory { id: string; k: Habit | "ch"; does: string; under: string }
export interface Coaches { v: number; sig: string; season: string; through: string; avg: Record<Habit, number>; coaches: CoachView[]; stories: CoachStory[]; /** the league's average for each sign */ signs?: SignAvg | null }

const on = (st: [number, number][], from: number, to: number) => st.reduce((n, [a, b]) => n + Math.max(0, Math.min(b, to) - Math.max(a, from)), 0);
/** Seconds between `from` and the end with the margin at `by` or less. */
function near(diff: { x: number; y: number }[], from: number, end: number, by: number): number {
  let n = 0; for (let i = 0; i < diff.length; i++) { const a = Math.max(from, diff[i].x), b = Math.min(end, diff[i + 1]?.x ?? end); if (b > a && Math.abs(diff[i].y) <= by) n += b - a; } return n;
}
/** One team's side of one game. Null when nobody's stretches are known. */
export function sideOf(g: GameIn, side: "home" | "away"): TeamGame | null {
  const mine = new Map(g.players.filter((p) => p[1] === side).map((p) => [p[0], p[2]])), rows = g.rot.rows.filter((r) => mine.has(r.id)), end = g.rot.now, cut = Math.min(end, g.decided ?? end); if (rows.length < 5 || cut < 1200) return null;
  const starters = new Set(rows.filter((r) => r.start).map((r) => r.id)), marks = [...new Set([0, cut, ...rows.flatMap((r) => r.st.flat())])].filter((t) => t >= 0 && t <= cut).sort((a, b) => a - b), parts: { s: number; ids: Set<string> }[] = [];
  let len = 0, five = 0, all = 0;
  for (let i = 1; i < marks.length; i++) {
    const a = marks[i - 1], s = marks[i] - a, ids = new Set(rows.filter((r) => r.st.some(([x, y]) => x <= a && a < y)).map((r) => r.id)); if (ids.size !== 5) continue; // a change ESPN never logged
    const n = [...ids].filter((x) => starters.has(x)).length; len += s; parts.push({ s, ids }); if (n === 5) five += s; if (!n) all += s;
  }
  if (len < 1200) return null; const per = 2880 / cut, close = near(g.diff, END, end, 5) >= 60;
  return { night: g.night, len, five: (48 * five) / len, all: (48 * all) / len, subs: per * rows.reduce((n, r) => n + r.st.filter(([a]) => a > 0 && a < cut).length, 0), bench: (100 * rows.filter((r) => !r.start).reduce((n, r) => n + on(r.st, 0, cut), 0)) / (5 * cut), close, won: g.won ? g.won === side : null,
    off: (a, b) => (48 * parts.filter((p) => !p.ids.has(a) && !p.ids.has(b)).reduce((n, p) => n + p.s, 0)) / len,
    men: new Map(rows.map((r) => [r.id, { start: r.start, pts: mine.get(r.id)!, secs: on(r.st, 0, end), q: [0, 1, 2].map((q) => on(r.st, q * 720, (q + 1) * 720) / 60), open: [1, 2, 3].map((q) => on(r.st, q * 720, q * 720 + 120)), end: close ? on(r.st, END, end) / (end - END) : null }])) };
}

const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length, r0 = Math.round, w = (n: number) => (n < 0.5 ? "less than a minute" : r0(n) === 1 ? "1 minute" : `${r0(n)} minutes`);
const spread = (a: number[]) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1)); };
/** How a habit's number reads: "48", "43%", "6 min". `short`: in a list, under its heading. */
export const shown = (k: Habit, n: number): string => (k === "subs" ? `${r0(n)}` : k === "bench" ? `${r0(n)}%` : n < 0.5 ? "under 1 min" : `${r0(n)} min`);
const UNIT: Record<Habit, string> = { subs: "subs a game", bench: "of all minutes", five: "a game", all: "a game", none: "a game" };
/** What he does, when he is at one end of the league. `first`: nobody does it more. */
function says(k: Habit, high: boolean, first: boolean, pair: string): string {
  if (k === "subs") return high ? (first ? "changes players the most" : "changes players a lot") : first ? "changes players the least" : "rarely changes players";
  if (k === "bench") return high ? (first ? "plays his bench the most" : "plays his bench a lot") : first ? "leans on his starters the most" : "leans on his starters";
  if (k === "five") return high ? (first ? "keeps his starters together longest" : "keeps his starters together") : "rarely plays all five starters together";
  if (k === "all") return "sends out five bench players at once";
  return high ? `often rests ${pair} together` : `almost always keeps ${pair.replace(" and ", " or ")} on the floor`;
}
function under(k: Habit, n: number, avg: number): string {
  if (k === "subs") return `${r0(n)} substitutions a game. The average coach makes ${r0(avg)}.`;
  if (k === "bench") return `His bench gets ${r0(n)}% of all minutes. The average bench gets ${r0(avg)}%.`;
  return `${k === "none" ? "Both are on the bench at once for " : k === "all" ? "All his starters sit at once for " : "All five play together for "}${w(n)} a game. The average is ${w(avg)}.`;
}
const Q = ["1st", "2nd", "3rd", "4th"];

/** `men`: everyone on a roster today. */
export function coachesOf(list: (Coach & { since: string | null })[], men: Man[], games: GameIn[]): Pick<Coaches, "avg" | "coaches" | "stories"> {
  const who = new Map(men.map((m) => [m.espn, m])), short = shortNames(men.map((m) => m.name)), called = (e: string) => short.get(who.get(e)!.name) ?? who.get(e)!.name;
  const base = list.map((c) => {
    const G = games.flatMap((g) => { const s = g.home === c.abbr ? "home" : g.away === c.abbr ? "away" : null, x = s && (!c.since || g.night >= c.since) ? sideOf(g, s) : null; return x ? [x] : []; }).sort((a, b) => (a.night < b.night ? -1 : 1));
    const here = new Map<string, ManIn[]>(); for (const g of G) for (const [id, m] of g.men) if (who.get(id)?.team === c.team) (here.get(id) ?? here.set(id, []).get(id)!).push(m);
    const pair = [...here].filter(([, l]) => l.length >= 8).sort((a, b) => mean(b[1].map((m) => m.pts)) - mean(a[1].map((m) => m.pts))).slice(0, 2).map(([id]) => id), both = pair.length === 2 ? G.filter((g) => pair.every((p) => g.men.has(p))) : [], fair = G.length >= MIN, of = (k: "subs" | "bench" | "five" | "all") => (fair ? mean(G.map((g) => g[k])) : null);
    return { c, G, here, pair, v: { subs: of("subs"), bench: of("bench"), five: of("five"), all: of("all"), none: both.length >= BOTH ? mean(both.map((g) => g.off(pair[0], pair[1]))) : null } as Record<Habit, number | null> };
  });
  const col = Object.fromEntries(HABITS.map((k) => [k, base.flatMap((b) => (b.v[k] === null ? [] : [b.v[k]!]))])) as Record<Habit, number[]>, avg = Object.fromEntries(HABITS.map((k) => [k, col[k].length ? mean(col[k]) : 0])) as Record<Habit, number>;
  const far = (k: Habit, n: number) => (n - avg[k]) / (spread(col[k]) || 1), names = (p: string[]) => p.map(called).join(" and ");
  const coaches = base.map(({ c, G, here, pair, v }): CoachView => {
    const place = Object.fromEntries(HABITS.map((k) => [k, v[k] === null ? null : 1 + col[k].filter((x) => x > v[k]!).length])) as CoachView["place"];
    // one of the five furthest at either end, different from the average as printed, and not the same printed number as half the league
    const ends = HABITS.flatMap((k) => {
      const n = v[k]; if (n === null || col[k].length < 20) return []; const high = n > avg[k], at = high ? place[k]! : 1 + col[k].filter((x) => x < n).length, alike = col[k].filter((x) => (high ? r0(x) >= r0(n) : r0(x) <= r0(n))).length;
      if (at > 5 || alike > 7 || r0(n) === r0(avg[k]) || (k === "all" && (!high || n < 2)) || (k === "none" && !high && n >= 1.5)) return [];
      return [{ k, z: Math.abs(far(k, n)), row: { k, does: says(k, high, at === 1, names(pair)), under: under(k, n, avg[k]), small: `The average: ${k === "subs" ? r0(avg[k]) : shown(k, avg[k])}.`, val: k === "subs" ? `${r0(n)}` : shown(k, n), unit: UNIT[k], men: k === "none" ? pair.map((p) => who.get(p)!) : [] } }];
    }).sort((a, b) => b.z - a.z).filter((x, i, l) => !((x.k === "all" || x.k === "bench") && l.slice(0, i).some((y) => y.k === "all" || y.k === "bench")));
    // a man who plays a whole quarter nearly every night, and what happens right after
    const quarter = [...here].flatMap(([id, l]) => { const L = l.slice(-15); return L.length < MIN ? [] : [0, 1, 2].map((q) => ({ id, q, n: mean(L.map((m) => m.q[q])), rest: mean(L.map((m) => m.open[q])) <= 30 })); }).filter((x) => x.n >= 11).sort((a, b) => +b.rest - +a.rest || b.n - a.n)[0], habits: HabitRow[] = ends.slice(0, 3).map((x) => x.row);
    if (quarter && G.length >= MIN) habits.splice(habits.length ? 1 : 0, 0, { k: null, does: `plays ${called(quarter.id)} for ${quarter.n >= 11.5 ? "the whole" : "almost all of the"} ${Q[quarter.q]} quarter`, under: `${quarter.n >= 11.5 ? "All" : `${r0(quarter.n)} of its`} 12 minutes, over the last 15 games.${quarter.rest ? ` Then he sits to start the ${Q[quarter.q + 1]}.` : ""}`, small: quarter.rest ? `Then he sits to start the ${Q[quarter.q + 1]}.` : "In his last 15 games.", val: `${r0(quarter.n)} min`, unit: `of the ${Q[quarter.q]}`, men: [who.get(quarter.id)!] });
    const tight = G.filter((g) => g.close).length, fin = tight < 5 ? [] : [...here].flatMap(([id, l]) => { const e = l.flatMap((m) => (m.end === null ? [] : [m.end])); return e.length >= tight / 2 ? [{ id, share: mean(e), starts: l.filter((m) => m.start).length, of: l.length }] : []; }).sort((a, b) => b.share - a.share), five = fin.filter((m) => m.share >= 0.4).slice(0, 5);
    const extra = five.filter((m) => m.share >= 0.6 && m.starts <= m.of * 0.67 && m.of >= MIN).sort((a, b) => a.starts / a.of - b.starts / b.of)[0], sits = fin.filter((m) => m.share <= 0.5 && m.starts >= m.of * 0.8 && m.of >= MIN).sort((a, b) => a.share - b.share)[0];
    const finish = five.length < 3 ? null : { games: tight, men: five.map((m) => ({ ...who.get(m.id)!, pct: r0(100 * m.share) })),
      title: extra ? `${called(extra.id)} ${extra.share >= 0.85 ? "finishes" : "often finishes"} close games` : sits ? `${called(sits.id)} often sits at the end` : "Who finishes close games", under: extra ? `Usually off the bench: ${extra.starts || "no"} start${extra.starts === 1 ? "" : "s"} in ${extra.of} games.` : sits ? `He starts almost every game, but is on the floor for only ${r0(100 * sits.share)}% of the finish.` : "" };
    const nights = G.slice(-LAST).map((g) => g.night)[0], changed = G.length < LAST + 8 ? null : [...here.keys()].flatMap((id) => {
      const L = G.flatMap((g) => { const m = g.men.get(id); return m ? [{ m, late: g.night >= nights }] : []; }), a = L.filter((x) => !x.late).map((x) => x.m), b = L.filter((x) => x.late).map((x) => x.m); if (a.length < 8 || b.length < 5) return [];
      const A = a.map((m) => m.secs / 60), B = b.map((m) => m.secs / 60), d = mean(B) - mean(A), se = Math.sqrt(spread(A) ** 2 / A.length + spread(B) ** 2 / B.length), sa = a.filter((m) => m.start).length, sb = b.filter((m) => m.start).length; if (Math.abs(d) < 4 || Math.abs(d) < 2.5 * se) return [];
      const say = !sa && !sb ? "Always off the bench" : sa === a.length && sb === b.length ? "Always a starter" : `Started ${sb} of the last ${b.length}, ${sa} of ${a.length} before`; return [{ ...who.get(id)!, was: r0(mean(A)), now: r0(mean(B)), under: say, d }];
    }).sort((x, y) => Math.abs(y.d) - Math.abs(x.d)).slice(0, 3).map(({ d: _, ...m }) => m);
    const { since, ...me } = c; return { ...me, since, close: [G.filter((g) => g.close && g.won === true).length, G.filter((g) => g.close && g.won === false).length], games: G.length, v, place, habits, finish, changed };
  });
  // one story a habit, about the coach furthest out; nobody twice
  const told = new Set<string>(), stories = ([["subs", 1], ["all", 1], ["none", -1], ["five", 1], ["bench", 1]] as [Habit, 1 | -1][]).map(([k, up]) => ({ k, up, z: Math.max(0, ...col[k].map((n) => up * far(k, n))) })).sort((a, b) => b.z - a.z).flatMap(({ k, up }): CoachStory[] => {
    const l = base.filter((b) => b.v[k] !== null).sort((a, b) => up * (b.v[k]! - a.v[k]!)), b = l[0]; if (l.length < 20 || told.has(b.c.id) || r0(b.v[k]!) === r0(avg[k])) return []; told.add(b.c.id);
    const as = l.slice(1).filter((x) => r0(x.v[k]!) === r0(b.v[k]!)); return [{ id: b.c.id, k, does: says(k, up > 0, true, names(b.pair)), under: `${under(k, b.v[k]!, avg[k])}${k === "all" && as.length === 1 ? ` Only ${lastName(as[0].c.name)} does it as much.` : ""}` }];
  });
  return { avg, coaches, stories };
}
/** Puts the signs of good coaching on each coach, and the one who gains the most from challenges on top of the stories, in place of the weakest. */
export function withSigns<T extends Pick<Coaches, "coaches" | "stories">>(d: T, raw: Map<string, RawSigns>, avg: SignAvg): T & { signs: SignAvg } {
  const placed = placeSigns(d.coaches, raw), coaches = d.coaches.map((c) => ({ ...c, signs: placed.get(c.id) ?? null })), top = coaches.filter((c) => c.signs?.place.ch === 1), s = top[0]?.signs;
  const stories = top.length !== 1 || placed.size < 20 ? d.stories : [{ id: top[0].id, k: "ch" as const, does: "gains the most from challenges", under: `He has won ${s!.won} of ${s!.of}, worth about ${r0(s!.v.ch!)} points. The average coach has gained ${r0(avg.ch)}.` }, ...d.stories.filter((x) => x.id !== top[0].id).slice(0, 4)];
  return { ...d, coaches, stories, signs: avg };
}
export const lastName = (full: string) => full.split(" ").slice(1).join(" ") || full;

const saved = async (env: Env): Promise<Coaches | null> => { const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(); return r ? JSON.parse(r.value) : null; };
/** Cron, every ten minutes: counted again when a game has been saved, a man has moved or a team has a new coach. $0: database reads. */
export async function coachTick(env: Env, now = new Date()): Promise<boolean> {
  const S = env.STATS_DB; if (!S || now.getUTCMinutes() % 10 !== 6) return false; const season = seasonOf(now);
  const [seen, C, P, G] = await Promise.all([env.DB.prepare("SELECT COUNT(*) n, MAX(saved_at) at, MAX(night) night FROM game_reports WHERE status='ok' AND season=? AND phase='regular'").bind(season).first<{ n: number; at: number; night: string | null }>(),
    S.prepare("SELECT c.espn_id id, c.name, c.team_espn_id team, c.first_seen first, t.abbr, t.name club FROM coaches c JOIN teams t ON t.espn_id = c.team_espn_id WHERE c.last_seen = (SELECT MAX(last_seen) FROM coaches x WHERE x.team_espn_id = c.team_espn_id) ORDER BY c.first_seen").all<{ id: string; name: string; team: string; first: string; abbr: string; club: string }>(),
    S.prepare("SELECT espn_id espn, player_id pid, name, team_espn_id team FROM players WHERE active = 1 AND espn_id IS NOT NULL AND team_espn_id IS NOT NULL ORDER BY player_id").all<Man>(), signGames(env, season)]), F = await readFacts(S, season, seasonBefore(season));
  if (!seen?.night || !C.results.length) return false;
  const start = season.slice(0, 4), list = [...new Map(C.results.map((c) => [String(c.team), c])).values()].map((c) => ({ id: String(c.id), name: c.name, team: String(c.team), abbr: c.abbr, nick: teamNick(c.club), since: c.first > `${start}-10-31` && c.first > LISTED ? c.first : season === "2026-27" && c.first === LISTED ? TOOK_OVER[String(c.team)] ?? null : null }));
  const men = P.results.map((m) => ({ ...m, espn: String(m.espn), team: String(m.team) })), hash = [...list.map((c) => +c.id * 7 + +c.team), ...men.map((m) => m.pid * 101 + +m.team)].reduce((h, x) => (Math.imul(h, 31) + x) | 0, 7), sig = `${COACH_V}:${season}:${seen.n}:${seen.at}:${hash}:${G?.sig ?? ""}:${F.sig}`; if ((await saved(env))?.sig === sig) return false;
  const rows = (await env.DB.prepare("SELECT night, home, away, CASE WHEN home_score > away_score THEN 'home' WHEN home_score < away_score THEN 'away' END won, json_extract(facts,'$.decided.t') decided, json_extract(facts,'$.rot') rot, json_extract(facts,'$.why.diff') diff, (SELECT json_group_array(json_array(json_extract(value,'$.id'), json_extract(value,'$.side'), json_extract(value,'$.pts'))) FROM json_each(facts,'$.players')) players FROM game_reports WHERE status='ok' AND season=? AND phase='regular'").bind(season).all<{ night: string; home: string; away: string; won: "home" | "away" | null; decided: number | null; rot: string | null; diff: string | null; players: string }>()).results;
  const games = rows.flatMap((g): GameIn[] => (g.rot && g.diff ? [{ ...g, rot: JSON.parse(g.rot), diff: JSON.parse(g.diff), players: JSON.parse(g.players) }] : []));
  const counted = coachesOf(list, men, games), base = { ...counted, coaches: counted.coaches.map((c) => ({ ...c, facts: F.of(c) })) }, S5 = G && signsOf(list, await G.load());
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify({ v: COACH_V, sig, season, through: seen.night, ...(S5 ? withSigns(base, S5.signs, S5.avg) : base) } satisfies Coaches)).run();
  return true;
}
/** Null until 20 coaches have the games: fewer is no ranking. */
export async function readCoaches(env: Env, now = new Date()): Promise<Coaches | null> { const d = await saved(env); return d && d.v === COACH_V && d.season === seasonOf(now) && d.coaches.filter((c) => c.v.subs !== null).length >= 20 ? d : null; }
