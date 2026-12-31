/**
 * Who is best at each skill: threes, passing, getting his own shot, finishing at the rim, and mid-range, from the saved season totals, for /stats/best (src/bestpage.ts). Protecting the rim is src/rim.ts, guarding the ball only what the experts say (src/bestsaid.ts).
 * Daston, Dec 31 2026: the site should answer "who are the best shooters"; his picks the same day: "1. A poster a skill", then "3. With the next two". Rules, never a model, $0.
 *
 * TESTED Dec 31 2026 on every pair of seasons since 2011-12 (regulars both years):
 * - Threes and shots at the rim: makes above the league's average, his last two seasons counted at less weight and pulled toward average (`PULL` average shots added), times his tries a game. Against next season's points added a night: threes .55 (one season alone .49, n 2,063), rim .75 (.72, n 2,149). Free throws, volume and how many he makes for himself added nothing.
 * - PER GAME ON PURPOSE, not per 75 as elsewhere: per 75 a bench shooter with five threes a night stands second, and no expert puts him there.
 * - His own shot: points a game from baskets no teammate assisted (.91 from one season to the next).
 * - Passing: Ben Taylor's Passer Rating, an estimate from the box score. His article leaves open how turnovers are counted; read two ways (all of them and only bad passes) the same six men are on top, but in another order. So the numbers pick the `SIX` and the experts' lines decide who comes first among them (`passers`).
 * How open a man was needs the NBA's cameras, whose terms don't allow it: never estimate it.
 */
import { NOTES, notesNow, type Skill } from "./bestsaid";
import type { Env } from "./ingest";
import { seasonOf } from "./live";
import { seasonBefore } from "./pairs";
import { createdOf, loadOf, MARKS_V } from "../stats/src/seasonmarks";

const KEY = "best:skills";
/** Raise when a rule or what is saved changes. */
export const BEST_V = 1;
export type Ranked = Exclude<Skill, "guarding"> | "mid";
const FIELDS = ["GamesPlayed", "OffPoss", "Points", "FG2M", "FG2A", "FG3M", "FG3A", "FTA", "AtRimFGM", "AtRimFGA", "ShortMidRangeFGM", "ShortMidRangeFGA", "LongMidRangeFGM", "LongMidRangeFGA", "Assists", "AtRimAssists", "Corner3Assists", "Arc3Assists", "AssistPoints", "PtsUnassisted2s", "PtsUnassisted3s", "Turnovers", "BadPassTurnovers"] as const;
export type Sums = Record<(typeof FIELDS)[number], number>;
export interface Man { pid: number; espn: string; name: string; /** ESPN's team id, and its abbreviation */ team: string; abbr: string; born: string | null; inches: number | null; center: boolean; /** this season first, then the two before it */ s: (Sums | undefined)[] }
/** What the words may use, all as shown. */
export type Nums = Record<"p3" | "a3" | "self3" | "ast" | "astWas" | "astRim" | "astPts" | "own" | "own2" | "pr" | "ar" | "pm" | "pmLong", number>;
export interface Face { pid: number; espn: string; name: string; team: string; abbr: string; age: number | null; center: boolean; n: Nums }
export interface Avg { p3: number; self3: number; pr: number; pm: number; /** assists a game of a center with regular minutes, and of anyone */ astC: number; ast: number; /** the most points anyone’s assists lead to a game */ astPts: number }
export interface BestAt { v: number; sig: string; season: string; through: string; avg: Avg; lists: Record<Ranked, Face[]>; /** the men named for guarding the ball, on today's teams */ guards: Face[] }

const mid = (c: Sums) => c.ShortMidRangeFGA + c.LongMidRangeFGA, midM = (c: Sums) => c.ShortMidRangeFGM + c.LongMidRangeFGM;
type Zone = [made: (c: Sums) => number, tries: (c: Sums) => number, weight: number[], pull: number];
const ZONE: Record<"shooting" | "finishing" | "mid", Zone> = { shooting: [(c) => c.FG3M, (c) => c.FG3A, [1, 0.8, 0.64], 250], finishing: [(c) => c.AtRimFGM, (c) => c.AtRimFGA, [1, 0.5, 0.25], 75], mid: [midM, mid, [1, 0.8, 0.64], 150] };
const SHOWN = 8, SIX = 6;
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0);

/** X in Ben Taylor's formula; more is better, and the curve he puts over it changes no order. */
export function passing(c: Sums, inches: number): number {
  const per = (n: number) => (100 * n) / c.OffPoss, made = createdOf(c as never), load = loadOf(c as never), al = per(c.Assists) / load, lay = c.Assists ? c.AtRimAssists / c.Assists : 0, inside = c.Assists ? (made * (1 - (c.Corner3Assists + c.Arc3Assists) / c.Assists)) / per(c.Assists) : 0;
  const x = (tov: number) => 4.79 + 6.48 * lay + 0.19 * load - 76.71 * al - 0.07 * inches - 0.08 * tov * tov - 2.71 * inside + 1.19 * inches * al - 5.6;
  return (x(per(c.Turnovers)) + x(per(c.BadPassTurnovers))) / 2;
}
const ageOf = (born: string | null, now: Date) => (born ? Math.floor((now.getTime() - Date.parse(born)) / 31556952e3) : null);
function face(m: Man, now: Date): Face {
  const c = m.s[0]!, w = m.s[1], g = c.GamesPlayed, d = (n: number) => Math.round(n / g), all = m.s.filter((x): x is Sums => !!x);
  return { pid: m.pid, espn: m.espn, name: m.name, team: m.team, abbr: m.abbr, age: ageOf(m.born, now), center: m.center, n: { p3: pct(c.FG3M, c.FG3A), a3: d(c.FG3A), self3: pct(c.PtsUnassisted3s, 3 * c.FG3M), ast: d(c.Assists), astWas: w?.GamesPlayed ? Math.round(w.Assists / w.GamesPlayed) : 0, astRim: d(c.AtRimAssists), astPts: +(c.AssistPoints / g).toFixed(1), own: +((c.PtsUnassisted2s + c.PtsUnassisted3s) / g).toFixed(1), own2: d(c.PtsUnassisted2s), pr: pct(c.AtRimFGM, c.AtRimFGA), ar: d(c.AtRimFGA), pm: pct(midM(c), mid(c)), pmLong: pct(all.reduce((a, x) => a + midM(x), 0), all.reduce((a, x) => a + mid(x), 0)) } };
}
/** The six the numbers put on top, those an expert speaks for first (in the order of the notes), then the rest by the numbers. */
export function passers<T extends { name: string }>(six: T[], spoken: string[]): T[] { const at = (m: T) => { const i = spoken.indexOf(m.name); return i < 0 ? 99 : i; }; return six.map((m, i) => ({ m, i })).sort((a, b) => at(a.m) - at(b.m) || a.i - b.i).map((x) => x.m); }

/** `men`: everyone with regular minutes this season. `league`: the whole league's totals, this season first. */
export function bestOf(men: Man[], league: Sums[], now: Date): Pick<BestAt, "avg" | "lists"> {
  const M = men.filter((m) => m.s[0] && m.s[0].GamesPlayed > 0 && m.s[0].OffPoss > 0);
  const top = (of: (m: Man) => number, n = SHOWN) => M.map((m) => ({ m, v: of(m) })).filter((x) => Number.isFinite(x.v)).sort((a, b) => b.v - a.v).slice(0, n).map((x) => face(x.m, now));
  const zone = ([made, tries, weight, pull]: Zone) => (m: Man) => { let up = 0, of = pull; m.s.forEach((c, i) => { if (!c || !league[i]) return; up += weight[i] * (made(c) - (made(league[i]) / tries(league[i])) * tries(c)); of += weight[i] * tries(c); }); return ((up / of) * tries(m.s[0]!)) / m.s[0]!.GamesPlayed; };
  const L = league[0], avgAst = (l: Man[]) => +(l.reduce((s, m) => s + m.s[0]!.Assists / m.s[0]!.GamesPlayed, 0) / Math.max(1, l.length)).toFixed(1);
  return { avg: { p3: pct(L.FG3M, L.FG3A), self3: pct(L.PtsUnassisted3s, 3 * L.FG3M), pr: pct(L.AtRimFGM, L.AtRimFGA), pm: pct(midM(L), mid(L)), astC: avgAst(M.filter((m) => m.center)), ast: avgAst(M), astPts: Math.max(0, ...M.map((m) => m.s[0]!.AssistPoints / m.s[0]!.GamesPlayed)) },
    lists: { shooting: top(zone(ZONE.shooting)), finishing: top(zone(ZONE.finishing)), mid: top(zone(ZONE.mid)), own: top((m) => (m.s[0]!.PtsUnassisted2s + m.s[0]!.PtsUnassisted3s) / m.s[0]!.GamesPlayed), passing: top((m) => (m.inches ? passing(m.s[0]!, m.inches) : NaN), SIX) } };
}

const inches = (h: string | null) => { const m = /(\d+)\D+(\d+)/.exec(h ?? ""); return m ? 12 * +m[1] + +m[2] : null; };
/** Cron: twice an hour, and only when the totals are new, somebody has changed teams, or a day has passed. */
export async function skillsTick(env: Env, now = new Date()): Promise<"" | "built"> {
  const db = env.STATS_DB; if (!db || now.getUTCMinutes() % 30 !== 26) return ""; const season = seasonOf(now), s1 = seasonBefore(season), seasons = [season, s1, seasonBefore(s1)];
  const [had, from, P] = await Promise.all([env.DB.prepare("SELECT json_extract(value,'$.sig') s FROM kb_report WHERE key = ?").bind(KEY).first<{ s: string }>(),
    db.prepare("SELECT made_from f, (SELECT MAX(source_as_of) FROM snapshots WHERE snapshot_id = CAST(substr(made_from, instr(made_from,'/') + 1) AS INTEGER)) d FROM season_marks WHERE season = ? AND player_id = 0 AND made_from LIKE ?").bind(season, `${MARKS_V}/%`).first<{ f: string; d: string | null }>(),
    db.prepare("SELECT p.player_id pid, p.espn_id espn, p.name, p.team_espn_id team, t.abbr, p.birth_date born, p.height, p.position pos, (SELECT json_extract(m.data,'$.regular') FROM season_marks m WHERE m.season = ? AND m.player_id = p.player_id) reg FROM players p JOIN teams t ON t.espn_id = p.team_espn_id WHERE p.active = 1 AND p.espn_id IS NOT NULL ORDER BY p.player_id").bind(season).all<{ pid: number; espn: string; name: string; team: string; abbr: string; born: string | null; height: string | null; pos: string | null; reg: number | null }>()]);
  if (!from) return "";
  const sig = `${BEST_V}:${from.f}:${now.toISOString().slice(0, 10)}:${P.results.reduce((h, p) => (Math.imul(h, 31) + p.pid * 101 + +p.team) | 0, 7)}`; if (had?.s === sig) return "";
  const T = await db.prepare(`SELECT season, entity_id pid, ${FIELDS.map((f) => `COALESCE(json_extract(vals,'$.${f}'),0) ${f}`).join(", ")} FROM stat_latest WHERE source='pbpstats' AND dataset='totals' AND split='player' AND phase='regular' AND entity_kind='player' AND season IN (?,?,?)`).bind(...seasons).all<Sums & { season: string; pid: number }>();
  const of = new Map(T.results.map((r) => [`${r.season}|${r.pid}`, r])), league = seasons.map((s) => { const t = Object.fromEntries(FIELDS.map((f) => [f, 0])) as Sums; for (const r of T.results) if (r.season === s) for (const f of FIELDS) t[f] += r[f]; return t; });
  if (!league[0].FG3A) return "";
  const all: (Man & { reg: boolean })[] = P.results.map((p) => ({ pid: p.pid, espn: String(p.espn), name: p.name, team: String(p.team), abbr: p.abbr, born: p.born, inches: inches(p.height), center: p.pos === "C", reg: !!p.reg, s: seasons.map((s) => of.get(`${s}|${p.pid}`)) }));
  const men = all.filter((m) => m.reg); if (men.length < SHOWN) return "";
  const r = bestOf(men, league, now), named = new Set(NOTES.guarding.map((n) => n.man));
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify({ v: BEST_V, sig, season, through: from.d ? new Date(Date.parse(from.d.slice(0, 10)) - 86400_000).toISOString().slice(0, 10) : "", ...r, guards: all.filter((m) => named.has(m.name) && m.s[0]?.GamesPlayed).map((m) => face(m, now)) } satisfies BestAt)).run(); return "built";
}
export async function readBestAt(env: Env, now = new Date()): Promise<BestAt | null> {
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(), d: BestAt | null = r ? JSON.parse(r.value) : null; return d && d.v === BEST_V && d.season === seasonOf(now) ? d : null;
}
/** The men named for guarding the ball whose lines still count, the most named first, then the newest. */
export function guardsNow(d: BestAt, now: Date): Face[] {
  const f = new Map(d.guards.map((g) => [g.name, g])), notes = [...notesNow("guarding", (m) => f.get(m)?.abbr, now).values()], newest = (n: (typeof notes)[0]) => n.who.map((w) => w[1]).sort().pop()!;
  return notes.sort((a, b) => b.who.length - a.who.length || newest(b).localeCompare(newest(a))).map((n) => f.get(n.man)!);
}
