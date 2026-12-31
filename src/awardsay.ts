/**
 * What an award race comes down to, in words: a verdict of two or three words for its poster ("Clear favorite"), the sentence that opens its own page, and why the favorite is there.
 * From Deanna's comments, passed on by Daston Dec 30 2026: "less a big table of text", and "doing the work for the viewer instead of making them read a ton of numbers". His pick the same day: posters, with the sentence and the why on the page behind each.
 * Rules, never a model. The chances come from the race itself (src/awards.ts), his numbers from the saved seasons (`season_marks`), a coach's from the team rankings. Nothing here explains what voters think: it says what he has done.
 */
import type { Man, Race } from "./awards";
import type { Env } from "./ingest";
import { caught } from "./log";
import { readRankings } from "./rankings";
import { shortNames } from "./shortnames";
import { METRIC } from "./statnames";

/** The name as it stands in a sentence and on a poster; the page's own heading is the full one. */
export const SHORT: Record<string, string> = { MVP: "MVP", ROY: "Rookie of the Year", DPOY: "Defensive Player", MIP: "Most Improved", "6MOY": "Sixth Man", COY: "Coach of the Year", CLUTCH: "Clutch Player" };
type State = "decided" | "away" | "clear" | "level" | "race" | "open";
/** Cutoffs on the chance to win, by eye on the seven races of Dec 29 2026: 83% and 72% for Wembanyama, 47%, 42%, 36%, 24%, 17%. */
export function stateOf(r: Pick<Race, "men">): State {
  const [a, b] = r.men, now = a.now ?? 0, gap = now - (b?.now ?? 0);
  return now >= 0.8 ? "decided" : now >= 0.6 ? "away" : now >= 0.25 && gap < 0.08 ? "level" : now >= 0.4 && gap >= 0.2 ? "clear" : now >= 0.3 ? "race" : "open";
}
const VERDICT: Record<State, string> = { decided: "Almost decided", away: "Running away with it", clear: "Clear favorite", level: "Neck and neck", race: "Real race", open: "Wide open" };
export const verdict = (r: Pick<Race, "men">): string => VERDICT[stateOf(r)];

const DAY = 86400_000, COUNT = ["", "", "two", "three", "four", "five"];
/** One sentence, without its period. */
export function headline(r: Race): string {
  const short = shortNames(r.men.map((m) => m.name)), N = (m: Man) => short.get(m.name) ?? m.name, [a, b] = r.men, A = N(a), it = SHORT[r.key], s = stateOf(r);
  if (s === "decided") return `${A} has ${it} almost locked up`;
  if (s === "away") return `${A} is running away with ${it}`;
  if (s === "level") return `${A} and ${N(b)} are neck and neck for ${it}`;
  if (s === "open") return `Wide open, with ${A} ahead`; // the page's title already names the award;
  if (s === "race") { const near = r.men.filter((m) => (m.now ?? 0) >= 0.1).length; return near === 2 ? `${A} leads ${N(b)} for ${it}` : COUNT[near] ? `${A} leads a ${COUNT[near]}-way race for ${it}` : `${A} leads the race for ${it}`; }
  if (a.pts.some(([, v]) => v <= 0.05)) return `${A} came from nowhere to lead ${it}`;
  // two weeks or more ago, on the last day there is: how far ahead of everyone else he was then
  const last = Date.parse(r.days.at(-1)!), i = r.days.filter((d) => last - Date.parse(d) >= 14 * DAY).length - 1, then = (m: Man) => m.pts.find((p) => p[0] === i)?.[1];
  const was = i < 0 ? undefined : then(a); if (was !== undefined && (a.now ?? 0) - (b?.now ?? 0) - (was - Math.max(0, ...r.men.slice(1).map((m) => then(m) ?? 0))) >= 0.1) return `${A} is pulling away for ${it}`;
  return `${A} is the clear favorite for ${it}`;
}

type Mark = [avg: number, pct: number | null, rate?: number];
export interface Season { s: Record<string, Mark | undefined>; epm?: { tot?: { place: number }; def?: { place: number } } }
const UNIT: Record<string, string> = { pts: "points", reb: "rebounds", ast: "assists", stl: "steals", blk: "blocks" };
const said = (s: Season, k: string) => `${s.s[k]![0]} ${UNIT[k]}`, better = (s: Season, a: string, b: string) => ((s.s[a]?.[1] ?? 0) >= (s.s[b]?.[1] ?? 0) ? a : b);
/** What the favorite has done this season, with a number a fan knows. "" when there is nothing honest to say: no saved season, or an award our numbers don't cover (Clutch Player). */
export function whyMan(key: string, now: Season | undefined, before: Season | undefined): string {
  if (!now?.s.pts || key === "CLUTCH") return "";
  const place = (n: number | undefined, name: string) => (n !== undefined && n <= 10 ? `, and is #${n} in the league in ${name}` : "");
  if (key === "DPOY") { const k = better(now, "blk", "stl"); return now.s[k] ? `He averages ${said(now, k)} a game${place(now.epm?.def?.place, METRIC.depm[0])}.` : ""; }
  const k = better(now, "reb", "ast"), both = now.s[k] ? [ "pts", k ] : ["pts"];
  if (key === "MIP") { // only what went up, or the plain line
    const up = before ? ["pts", "reb", "ast"].filter((x) => now.s[x] && before.s[x] && now.s[x]![0] - before.s[x]![0] >= 1) : [];
    if (up.length) return `He averages ${list(up.map((x) => said(now, x)))} a game, up from ${list(up.map((x) => String(before!.s[x]![0])))} last season.`;
  }
  return `He averages ${list(both.map((x) => said(now, x)))} a game${key === "MVP" ? place(now.epm?.tot?.place, METRIC.epm[0]) : ""}.`;
}
const list = (x: string[]) => (x.length < 3 ? x.join(" and ") : `${x.slice(0, -1).join(", ")} and ${x.at(-1)}`);
export interface Ends { name: string; off: number | null; def: number | null; was?: { off: number; def: number } }
/** A coach: how far his team climbed since last season, or where it stands when it didn't. */
export function whyCoach(t: Ends | undefined): string {
  if (!t || t.off === null || t.def === null) return "";
  const up = ([["off", "offense"], ["def", "defense"]] as const).filter(([k]) => t.was && t.was[k] - t[k]! >= 5);
  return up.length ? `The ${t.name} went from ${up.map(([k, n]) => `#${t.was![k]} to #${t[k]} on ${n}`).join(" and ")} since last season.` : `The ${t.name} are #${t.off} on offense and #${t.def} on defense.`;
}
/** The why for each race's favorite, by award. What can't be read is left out: the odds still show. */
export async function whys(env: Env, races: Race[], season: string, now: Date): Promise<Record<string, string>> {
  const db = env.STATS_DB!, y = +season.slice(0, 4), prev = `${y - 1}-${String(y).slice(2)}`, men = [...new Set(races.flatMap((r) => r.men[0].pid ?? []))], coach = races.find((r) => r.key === "COY")?.men[0];
  const [marks, club, rank] = await Promise.all([
    men.length ? db.prepare(`SELECT season, player_id pid, data FROM season_marks WHERE season IN (?,?) AND player_id IN (${men.map(() => "?").join()})`).bind(season, prev, ...men).all<{ season: string; pid: number; data: string }>().then((x) => x.results).catch(caught("award whys")) : [],
    coach ? db.prepare("SELECT t.abbr, m.data FROM teams t LEFT JOIN team_marks m ON m.team_id = t.team_id AND m.season = ? WHERE t.espn_id = ?").bind(prev, coach.team).first<{ abbr: string; data: string | null }>().catch(caught("award coach")) : null,
    coach ? readRankings(env, now).catch(caught("award rankings")) : null]);
  const of = (pid: number | null, s: string): Season | undefined => { const m = (marks ?? []).find((x) => x.pid === pid && x.season === s); return m && JSON.parse(m.data); };
  const t = club && rank?.teams.find((x) => x.abbr === club.abbr), old = club?.data ? JSON.parse(club.data).s : null;
  return Object.fromEntries(races.map((r) => [r.key, r.key === "COY" ? whyCoach(t ? { name: t.name, off: t.off, def: t.def, was: old?.off && old?.def ? { off: old.off[1], def: old.def[1] } : undefined } : undefined) : whyMan(r.key, of(r.men[0].pid, season), of(r.men[0].pid, prev))]));
}
