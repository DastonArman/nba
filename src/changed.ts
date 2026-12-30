/**
 * Who changed most since last season, for /stats/changed (src/changedpage.ts): six stories, each with its own lesson, and every change behind them. Daston's pick "1. Stories first", Dec 29 2026.
 * Rules, never a model, and nothing is worked out twice: the numbers and percentiles are the saved seasons' (`season_marks`, stats/src/seasonmarks.ts). Points and shots created are per 75 possessions; offensive load is a share.
 * Only players with regular minutes in both seasons and `GAMES` games this season. Nobody is in two stories, and none says why he changed: we don't know that.
 *
 * LUCK, measured Dec 29 2026 on 268 players' odd and even games: at 28 games against a full season, a change that is nothing but luck is typically 1.7 points, 1.9 of offensive load and .6 shots created (.8 to 1 for playmakers). `REAL` is about twice that.
 * TS% (Daston, Dec 30 2026, on this page: "Can this page have TS%?") swings with how much a man shoots, so its line is his own (`tsLuck`): split into odd and even games, 240 players' TS% differed by 56 / sqrt(tries) of pure luck, the same for
 * low and high volume (55, 56 and 56 for 150 to 300, 300 to 500 and 500 or more tries). A change is black at twice that: 5 points for a star, 7.6 for a typical regular. 20 of 197 pass on Dec 30. No story is told from it.
 * The table has everyone and shows the ones below it gray. Saved in `kb_report` key `changed:latest`.
 */
import type { Env } from "./ingest";
import { seasonOf } from "./live";
import { seasonBefore } from "./pairs";
import { stepOf } from "./charts";
import { teamNick } from "./rows";
import { MARKS_V } from "../stats/src/seasonmarks";

const KEY = "changed:latest";
/** Raise when a rule or what is saved changes. */
export const CHANGED_V = 4;
export const TRACKED = ["pts", "ts", "load", "made"] as const;
export type Tracked = (typeof TRACKED)[number];
export const REAL: Record<Exclude<Tracked, "ts">, number> = { pts: 4, load: 4, made: 2 };
/** What luck alone typically does to a TS% change, from his tries to score in each season (shots plus 0.44 x free throws). */
const tsLuck = ([a, b]: [number, number]) => 56 * Math.sqrt(1 / Math.max(a, 1) + 1 / Math.max(b, 1));
const GAMES = 15, NEW = 80;

/** One man's season: the number and its percentile among that season's regulars. */
export type Year = Record<Tracked, [n: number, p: number]>;
export interface TwoYears { espn: string; pid: number; name: string; team: string; nick: string; /** last season's team, when he has moved since */ from: string; was: Year; now: Year; /** tries to score, last season and this one */ tries: [was: number, now: number] }
export interface Shift { espn: string; pid: number; name: string; team: string; from: string; title: string; stat: Exclude<Tracked, "ts">; was: number; now: number; /** his place in the league now, for points */ place: number | null }
export type ChangedMan = [espn: string, pid: number, name: string, team: string, nick: string, from: string];
/** The last two are the color steps of the two numbers: each among its own season's regulars. */
export type Every = [man: number, was: number, now: number, sure: 0 | 1, sw?: number, sn?: number];
export interface Changed { v: number; sig: string; season: string; through: string; stories: Shift[]; men: ChangedMan[]; /** a list saved before TS% was here has none */ all: Record<Exclude<Tracked, "ts">, Every[]> & { ts?: Every[] } }

const by = (m: TwoYears, k: Tracked) => m.now[k][0] - m.was[k][0], shown = (m: TwoYears, k: Tracked) => Math.round(m.now[k][0]) - Math.round(m.was[k][0]);
export const isShift = (m: TwoYears, k: Tracked): boolean => Math.abs(by(m, k)) >= (k === "ts" ? 2 * tsLuck(m.tries) : REAL[k]);

/** `rates`: every regular's points per 75 this season, for a place in the league; also men who weren't regulars last season. */
export function changedOf(men: TwoYears[], rates: { pid: number; pts: number }[]): Pick<Changed, "stories" | "men" | "all"> {
  const out: Shift[] = [], led = new Set<string>();
  const tell = (stat: Shift["stat"], up: boolean, title: (name: string, was: number) => string, fits: (was: number, now: number) => boolean) => {
    const m = men.filter((x) => !led.has(x.espn) && isShift(x, stat) && by(x, stat) > 0 === up && fits(x.was[stat][1], x.now[stat][1])).sort((a, b) => (up ? by(b, stat) - by(a, stat) : by(a, stat) - by(b, stat)))[0]; if (!m) return;
    led.add(m.espn); out.push({ espn: m.espn, pid: m.pid, name: m.name, team: m.team, from: m.from, title: title(m.name, m.was[stat][1]), stat, was: Math.round(m.was[stat][0]), now: Math.round(m.now[stat][0]), place: stat === "pts" && rates.length ? 1 + rates.filter((r) => r.pid !== m.pid && r.pts > m.now.pts[0]).length : null });
  };
  // A title says what he is now only when he wasn't close to it last season (`NEW`, out of 100). Anyone else does more or less of it, which is true wherever he started (Daston, Dec 30 2026: "became a scorer is weird for bones hyland since he already was a scorer and just started scoring even MORE").
  tell("pts", true, (a) => `${a} scores like a star now`, (was, now) => now >= 96 && was < NEW);
  tell("load", true, (a, was) => (was < NEW ? `${a} runs the offense now` : `${a} runs a lot more of the offense`), (was, now) => now >= 95 && was < 90);
  tell("load", false, (a) => `${a} has a smaller role`, (was) => was >= 80);
  tell("pts", true, (a) => `${a} scores a lot more`, (_, now) => now >= 75);
  tell("made", true, (a) => `${a} sets up more teammates`, (_, now) => now >= 75);
  tell("pts", false, (a) => `${a} scores a lot less`, (was) => was >= 80);
  const all = Object.fromEntries(TRACKED.map((k) => [k, men.map((m, i) => ({ m, i })).sort((a, b) => Math.abs(shown(b.m, k)) - Math.abs(shown(a.m, k)) || Math.abs(by(b.m, k)) - Math.abs(by(a.m, k))).map(({ m, i }) => [i, Math.round(m.was[k][0]), Math.round(m.now[k][0]), isShift(m, k) ? 1 : 0, stepOf(m.was[k][1]), stepOf(m.now[k][1])])])) as unknown as Changed["all"];
  return { stories: out, men: men.map((m) => [m.espn, m.pid, m.name, m.team, m.nick, m.from]), all };
}

const pick = (k: Tracked, i: 0 | 2) => `json_extract(data,'$.s.${k}[${i}]') ${k}, json_extract(data,'$.s.${k}[1]') ${k}_p`;
type Raw = Record<Tracked | `${Tracked}_p`, number> & { pid: number; season: string; gp: number; /** points a game */ ppg: number };
const triesOf = (r: Raw) => (r.ts > 0 ? (50 * r.ppg * r.gp) / r.ts : 0);
const year = (r: Raw): Year => ({ pts: [r.pts, r.pts_p], ts: [r.ts, r.ts_p], load: [r.load, r.load_p], made: [r.made, r.made_p] });
/** Cron: twice an hour, and only when a season has been worked out again or somebody has changed teams. */
export async function changedTick(env: Env, now = new Date()): Promise<"" | "built"> {
  const db = env.STATS_DB; if (!db || now.getUTCMinutes() % 30 !== 14) return ""; const season = seasonOf(now), before = seasonBefore(season);
  const [from, had, P] = await Promise.all([db.prepare("SELECT season, made_from f, (SELECT MAX(source_as_of) FROM snapshots WHERE snapshot_id = CAST(substr(made_from, instr(made_from,'/') + 1) AS INTEGER)) d FROM season_marks WHERE season IN (?,?) AND player_id = 0 AND made_from LIKE ? ORDER BY season DESC").bind(season, before, `${MARKS_V}/%`).all<{ season: string; f: string; d: string | null }>(),
    env.DB.prepare("SELECT json_extract(value,'$.sig') s FROM kb_report WHERE key = ?").bind(KEY).first<{ s: string }>(),
    db.prepare("SELECT p.player_id pid, p.espn_id espn, p.name, p.team_espn_id team, t.name club FROM players p JOIN teams t ON t.espn_id = p.team_espn_id WHERE p.active = 1 AND p.espn_id IS NOT NULL ORDER BY p.player_id").all<{ pid: number; espn: string; name: string; team: string; club: string }>()]);
  if (from.results.length !== 2) return "";
  const sig = `${CHANGED_V}:${from.results.map((r) => r.f).join(":")}:${P.results.reduce((h, p) => (Math.imul(h, 31) + p.pid * 101 + +p.team) | 0, 7)}`; if (had?.s === sig) return "";
  const [M, T] = await Promise.all([db.prepare(`SELECT player_id pid, season, json_extract(data,'$.gp') gp, json_extract(data,'$.s.pts[0]') ppg, ${pick("pts", 2)}, ${pick("ts", 0)}, ${pick("load", 0)}, ${pick("made", 2)} FROM season_marks WHERE season IN (?,?) AND player_id > 0 AND json_extract(data,'$.regular') = 1`).bind(season, before).all<Raw>(),
    db.prepare("SELECT p.player_id pid, t.espn_id team, t.name club FROM player_teams p JOIN teams t ON t.team_id = p.team_id WHERE p.season = ? ORDER BY p.minutes").bind(before).all<{ pid: number; team: string; club: string }>()]);
  const then = new Map(M.results.filter((r) => r.season === before).map((r) => [r.pid, r])), here = new Map(M.results.filter((r) => r.season === season).map((r) => [r.pid, r])), old = new Map(T.results.map((r) => [r.pid, r])); // the last one is where he played most
  const men = P.results.flatMap((p): TwoYears[] => { const a = then.get(p.pid), b = here.get(p.pid), o = old.get(p.pid); if (!a || !b || b.gp < GAMES) return [];
    const x = { was: year(a), now: year(b), tries: [triesOf(a), triesOf(b)] as [number, number] }; if ([...Object.values(x.was), ...Object.values(x.now)].some(([n, q]) => typeof n !== "number" || typeof q !== "number")) return [];
    return [{ espn: String(p.espn), pid: p.pid, name: p.name, team: String(p.team), nick: teamNick(p.club), from: o && String(o.team) !== String(p.team) ? teamNick(o.club) : "", ...x }]; });
  if (!men.length) return "";
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify({ v: CHANGED_V, sig, season, through: from.results[0].d ? new Date(Date.parse(from.results[0].d.slice(0, 10)) - 86400_000).toISOString().slice(0, 10) : "", ...changedOf(men, [...here.values()].map((r) => ({ pid: r.pid, pts: r.pts }))) } satisfies Changed)).run(); return "built";
}
/** An older list still shows until the next save: its words, and no TS% or colors if it was saved before those were here. */
export async function readChanged(env: Env, now = new Date()): Promise<Changed | null> {
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(), d: Changed | null = r ? JSON.parse(r.value) : null; return d && d.v <= CHANGED_V && d.season === seasonOf(now) ? d : null;
}
