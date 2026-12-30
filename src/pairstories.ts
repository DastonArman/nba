/**
 * The league's most important teammate stories, and every change behind them, for /stats/with (src/withpage.ts).
 * Daston, Dec 29 2026, after two lists sorted by points or by who is hurt: "the most important stories that you could like learn something from... who are the most important people to look at and say, hey, they really changed with
 * and without a teammate... key synergy with them, positive or negative, that could inform something about their role or what they might look like in a different situation". And the data too: "I also always value just being able to
 * see the data in a reasonable table and like scroll through and see other stuff".
 *
 * Rules, never a model, and nothing is worked out twice: the numbers are src/pairs.ts's, a place in the league is counted among this season's regulars (stats/src/seasonmarks.ts). Five lessons, one story each, and nobody leads two.
 * A story needs a change bigger than luck (`isReal`); the table has everyone and says which changes could be luck: hiding those would hide nearly every drop, and he wants to "see both sides at once".
 * Say "without him", never "because of him". Saved in `kb_report` key `pairs:stories`.
 */
import { stepOf } from "./charts";
import type { Env } from "./ingest";
import { seasonOf } from "./live";
import { changeOf, isReal, readPairs, shownChange, type Half, type Pairs, type Stat } from "./pairs";
import { shortNames } from "./shortnames";
import { MARKS_V, placeAmong, type Cuts } from "../stats/src/seasonmarks";

const KEY = "pairs:stories";
/** Raise when a rule or what is saved changes. */
export const STORIES_V = 3;
/** Among the league's best, and a real scorer. */
const BEST = 10, SCORER = 30;

/** What a story may be about. */
export type Told = Exclude<Stat, "load">;
export type Lesson = "star" | "passer" | "less" | "help" | "room";
export interface Who { espn: string; pid: number; name: string; short: string }
export interface Story { lesson: Lesson; team: string; a: Who; /** the teammate; null when it is about all of them */ b: Who | null; title: string; stat: Told | "threes"; with: number; without: number; /** his place among the regulars without the teammate */ place: number | null }
/** One line of the table: him and his teammate as places in `men`, whole numbers as the page shows them, 1 when the change is bigger than luck, and the color step of each number among this season's regulars. */
export type Change = [me: number, mate: number, on: number, off: number, sure: 0 | 1, son?: number, soff?: number];
/** The table's stats, in order (his pick "1. Off. load for Shots", Dec 30 2026, after "Should we be looking at more stats here? TS% too or nah?"). Of 14 tested on odd and even games, load is the one that says most: it counts shots, set-ups and turnovers together. TS%, turnover rate and offensive rebounds with and without a teammate are luck: never add them. */
export const TABLED = ["pts", "load", "fta", "ast"] as const;
export type Tabled = (typeof TABLED)[number];
/** Where more is better or a bigger role, so a number may sit on a color. Shots stay plain: taking more of them is neither good nor bad (his pick for the page of two teammates, Dec 29 2026). */
export const JUDGED = new Set<Stat>(TABLED);
/** A rate's percentile among this season's regulars, null where it isn't judged: the one answer for every table of teammates. */
export const standsAt = (cuts: Cuts, k: Stat, x: number): number | null => (JUDGED.has(k) ? placeAmong(cuts, k as Tabled, x) : null);
export type TableMan = [espn: string, pid: number, name: string, team: string];
export interface Stories { v: number; sig: string; season: string; through: string; stories: Story[]; men: TableMan[]; /** a list saved before a stat was added lacks it */ all: Record<Tabled, Change[]> }
export interface Rate { pid: number; pts: number; ast: number }

interface Side { me: Half; mate: Half; team: string }
const who = (h: { espn: string; pid: number; name: string }, short: string): Who => ({ espn: h.espn, pid: h.pid, name: h.name, short });

export function storiesOf(d: Pairs, rates: Rate[], cuts: Cuts = {}): Pick<Stories, "stories" | "men" | "all"> {
  const sides: Side[] = d.pairs.flatMap((p) => [{ me: p.a, mate: p.b, team: p.team }, { me: p.b, mate: p.a, team: p.team }]), own = new Map(rates.map((r) => [r.pid, r]));
  /** Where a rate would stand among the other regulars, 1 = most. Null before there are regulars. */
  const place = (pid: number, k: "pts" | "ast", x: number) => (rates.length ? 1 + rates.filter((r) => r.pid !== pid && r[k] > x).length : null), top = (h: Half, k: "pts" | "ast", x: number, n: number) => (place(h.pid, k, x) ?? 999) <= n;
  const out: Story[] = [], led = new Set<string>();
  const tell = (lesson: Lesson, stat: Told, title: (a: string, b: string) => string, fits: (s: Side) => boolean, size: (s: Side) => number) => {
    const s = sides.filter((x) => !led.has(x.me.espn) && isReal(x.me, stat) && fits(x)).sort((x, y) => size(y) - size(x))[0]; if (!s) return;
    const n = shortNames([s.me.name, s.mate.name]), a = n.get(s.me.name)!, b = n.get(s.mate.name)!; led.add(s.me.espn);
    out.push({ lesson, team: s.team, a: who(s.me, a), b: who(s.mate, b), title: title(a, b), stat, with: Math.round(s.me.on[stat]), without: Math.round(s.me.off[stat]), place: stat === "pts" || stat === "ast" ? place(s.me.pid, stat, s.me.off[stat]) : null });
  };
  // becomes one of the league's best at it, and isn't with the teammate on
  const jumps = (k: "pts" | "ast") => (s: Side) => changeOf(s.me, k) > 0 && top(s.me, k, s.me.off[k], BEST) && !top(s.me, k, s.me.on[k], BEST);
  tell("star", "pts", (a, b) => `${a} scores like a star without ${b}`, jumps("pts"), (s) => changeOf(s.me, "pts"));
  tell("passer", "ast", (a, b) => `${a} becomes the passer without ${b}`, jumps("ast"), (s) => changeOf(s.me, "ast"));
  const n = out.length; tell("less", "pts", (a, b) => `${a} scores less without ${b}`, (s) => changeOf(s.me, "pts") < 0, (s) => -changeOf(s.me, "pts"));
  if (out.length === n) tell("less", "ast", (a, b) => `${a} passes less without ${b}`, (s) => changeOf(s.me, "ast") < 0, (s) => -changeOf(s.me, "ast"));
  // the same size: the bigger scorer
  const h = (d.help ?? []).filter((x) => !led.has(x.espn) && x.on[2] - x.off[2] >= 5).sort((x, y) => y.on[2] - y.off[2] - (x.on[2] - x.off[2]) || (own.get(y.pid)?.pts ?? 0) - (own.get(x.pid)?.pts ?? 0))[0], full = h && sides.find((s) => s.me.espn === h.espn)?.me.name;
  if (h && full) { const a = shortNames([full]).get(full)!; led.add(h.espn); out.push({ lesson: "help", team: h.team, a: who({ ...h, name: full }, a), b: null, title: `${a} gets his teammates more threes`, stat: "threes", with: h.on[2], without: h.off[2], place: null }); }
  // a real scorer who hands over the biggest part of his shots
  tell("room", "fga", (a, b) => `${a} gives up shots to play with ${b}`, (s) => changeOf(s.me, "fga") > 0 && top(s.me, "pts", s.me.off.pts, SCORER), (s) => changeOf(s.me, "fga") / s.me.off.fga);
  const at = new Map<string, number>(), men: TableMan[] = []; for (const { me, team } of sides) if (!at.has(me.espn)) { at.set(me.espn, men.length); men.push([me.espn, me.pid, me.name, team]); }
  const all = Object.fromEntries(TABLED.map((k) => [k, [...sides].sort((x, y) => Math.abs(shownChange(y.me, k)) - Math.abs(shownChange(x.me, k)) || Math.abs(changeOf(y.me, k)) - Math.abs(changeOf(x.me, k)))
    .map((s): Change => { const a = standsAt(cuts, k, s.me.on[k]), b = standsAt(cuts, k, s.me.off[k]); return [at.get(s.me.espn)!, at.get(s.mate.espn)!, Math.round(s.me.on[k]), Math.round(s.me.off[k]), isReal(s.me, k) ? 1 : 0, ...(a === null || b === null ? [] : [stepOf(a), stepOf(b)])] as Change; })])) as Stories["all"];
  return { stories: out, men, all };
}

/** Cron: right after the pairs, twice an hour, and only when they or the season's rates have changed. */
export async function storiesTick(env: Env, now = new Date()): Promise<"" | "built"> {
  if (!env.STATS_DB || now.getUTCMinutes() % 30 !== 28) return ""; const season = seasonOf(now);
  const [d, had, from] = await Promise.all([readPairs(env, now), env.DB.prepare("SELECT json_extract(value,'$.sig') s FROM kb_report WHERE key = ?").bind(KEY).first<{ s: string }>(),
    env.STATS_DB.prepare("SELECT made_from f, data cuts FROM season_marks WHERE season = ? AND player_id = 0 AND made_from LIKE ?").bind(season, `${MARKS_V}/%`).first<{ f: string; cuts: string }>()]);
  if (!d) return ""; const sig = `${STORIES_V}:${d.sig}:${from?.f ?? ""}`; if (had?.s === sig) return "";
  const rates = from ? (await env.STATS_DB.prepare("SELECT player_id pid, json_extract(data,'$.s.pts[2]') pts, json_extract(data,'$.s.ast[2]') ast FROM season_marks WHERE season = ? AND player_id > 0 AND json_extract(data,'$.regular') = 1").bind(season).all<Rate>()).results : [];
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify({ v: STORIES_V, sig, season: d.season, through: d.through, ...storiesOf(d, rates, JSON.parse(from?.cuts ?? "{}")) } satisfies Stories)).run(); return "built";
}
/** An older list still shows, without its colors, until the next save. */
export async function readStories(env: Env, now = new Date()): Promise<Stories | null> {
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(), s: Stories | null = r ? JSON.parse(r.value) : null; return s && s.v <= STORIES_V && s.season === seasonOf(now) ? s : null;
}
