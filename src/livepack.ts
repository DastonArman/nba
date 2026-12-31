import { planOf, type Ask, type PlanEdge, type PlanMan } from "./gameplan";
import { placeOf, teamNumbers, type TeamNums } from "../stats/src/teamnums";
import { teamRatings, TIRED } from "./teamrating";
import { fold, FOLD_SQL, personKey, ratingsFrom } from "./answerpack";
import { injuryLine } from "./answernow";
import { hurtIs, onlyTraded } from "./hurt";
import { isFeed, saidSummary } from "./kbnames";
import { applyGlossary } from "./kbglossary";
/**
 * Evidence pack for the pregame read (v3). Code does the analysis: which side is better on paper, which absences are news, where one team's strength meets
 * the other's weakness, whose shooting is far from the usual, and which 3 or 4 players are worth a line. Every fact gets an id ([T-HOU] team, [I-HOU-1] absence,
 * [M1] matchup, [S1] shooting luck, [P3] player, [L5] library take), so the model only writes the sentences and the checker can hold each one to its evidence.
 * On/off numbers are left out on purpose: they never carry a point alone (Daston, Dec 22 2026).
 * No Worker bindings on purpose: the same code runs in the Worker and, bundled, in offline sample runs.
 */
export type Q = (sql: string, binds?: unknown[]) => Promise<any[]>;
type V = Record<string, number>;
export interface PackSide { espn_id: string; abbr: string; name: string; short: string; record: string }
type S = "away" | "home";
export type Avail = "out" | "doubtful" | "questionable" | "probable" | "unclear";
export interface PackItem { id: string; side: S | null; kind: "paper" | "team" | "injury" | "matchup" | "luck" | "player" | "take"; text: string; chip?: string; call?: string; must?: boolean; speaker?: string; tier?: number; quote?: string; name?: string; show?: string; episode?: string; date?: string; link?: string | null }
/** One man's status for tonight. Every place that shows or uses it (the list, the written lines, the expected margin) reads this row, never ESPN's own label. */
export interface OutRow { side: S; name: string; avail: Avail; what: string; regular: boolean; reported: string | null; since: "new" | "long" }
export interface Pack { items: PackItem[]; out: OutRow[]; people: string[]; /** The expected margin behind [PAPER]. Never shown; src/pregame.ts saves it before tip. */ paper: Paper | null; /** Tonight's questions (src/gameplan.ts), saved with it. */ asks?: Ask[]; stats_as_of: string | null; players_as_of: string | null; regulars: { side: S; name: string }[]; season: string; prev: string; league_ts: number | null; built_for: string }

/** A regular who may miss tonight. `worth` = points a night he adds (src/teamrating.ts). `played` = share of the team's games he was in: the season numbers already miss him for the rest. */
export interface PaperMan { name?: string; avail: Avail; worth: number; played: number }
/** `rating` = points better than an average team with every regular in. */
export interface PaperSide { rating: number; b2b: boolean; men: PaperMan[] }
export interface Paper { v: number; /** home minus away */ margin: number; home_edge: number; lost: Record<S, number>; sides: Record<S, PaperSide> }
/** Raise when the formula changes, so saved estimates from two formulas are never mixed. 1 = season net rating (until Dec 2026); 2 = schedule-adjusted rating, absences taken off in past games too; 3 = the same, blowout minutes left out of the rating; 4 = a man back from a long absence counts from the start (`rateTeams`); 5 = today's roster: a man who came in a trade counts at once, one who left doesn't. */
export const PAPER_V = 5;
/** Points a night the team loses without him tonight: half when nobody knows yet, nothing when he is likely to play. */
export const manCost = (p: PaperMan) => p.worth * (p.avail === "out" || p.avail === "doubtful" ? 1 : p.avail === "probable" ? 0 : 0.5);
/** Expected margin: team ratings, home court, rest, and what the absences take away. Tested on four seasons: a typical miss of 14.1 points. */
export function paperOf(away: PaperSide, home: PaperSide, homeEdge: number): Paper {
  const cost = (s: PaperSide) => s.men.reduce((a, p) => a + manCost(p), 0), lost = { away: cost(away), home: cost(home) };
  return { v: PAPER_V, margin: home.rating - lost.home - (away.rating - lost.away) + homeEdge - (home.b2b ? TIRED : 0) + (away.b2b ? TIRED : 0), home_edge: homeEdge, lost, sides: { away, home } };
}

const whole = (x: number) => Math.round(x);
const sgn = (x: number) => (whole(x) > 0 ? "+" : whole(x) < 0 ? "−" : "") + Math.abs(whole(x));
const ord = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th");
const mon = (d: string) => (d ? new Date(d.slice(0, 10) + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "");
const fga = (x: V) => (x.FG2A ?? 0) + (x.FG3A ?? 0);
const tsPct = (x: V) => { const d = 2 * (fga(x) + 0.44 * (x.FTA ?? 0)); return d > 0 ? (100 * (x.Points ?? 0)) / d : null; };
const per75 = (x: V) => (x.OffPoss > 0 ? ((x.Points ?? 0) / x.OffPoss) * 75 : null);

export function seasonFor(now: Date): { season: string; prev: string } {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "numeric" }).formatToParts(now).map((x) => [x.type, x.value]));
  const start = +p.month >= 8 ? +p.year : +p.year - 1, s = (y: number) => `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
  return { season: s(start), prev: s(start - 1) };
}
// Takes about hypotheticals, business or other teams' storylines rarely help a pregame read.
const SKIP_FACET = /protect|draft|mock|expansion|hypothetical|fantasy|trade|redraft|cap_space|cap space|salary|contract|free.?agen|deal|owner|oversight|media|broadcast|conference|alignment|fan|carrying|officiat|award|all.?star|mvp|rookie|tank|lottery|ranking_of_others|business|title_odds|seeding|tax|broadcast/i;
// A take has to be about the game itself to help before tip.
const BALL = /\b(?:defen[sc]\w*|offen[sc]\w*|shoot\w*|shots?|threes?|three-point\w*|rim|paint|rebound\w*|glass|pass\w*|turnovers?|scor\w*|usage|role|minutes|rotation|lineups?|starting|bench|pace|transition|pick-and-roll|post|guard(?:ed|ing|s)?|switch\w*|injur\w*|healthy|efficien\w*|creat\w*|spac\w*|matchup\w*|fouls?|clutch|closing|rhythm|screens?|drives?|playmak\w*|point guard|center)\b/i;
const SKIP_TAKE = /\b(?:trade[sd]?|contract|extension|draft|expansion|MVP|All-Star|all-NBA|award|title odds|\d%? ?club|tax|cap space|sign(?:ed|ing)|Christmas|hole-in-ones?|must-watch|penalty|forfeit\w*|salary|All-Defen\w*|reserves? (?:spot|pick)|a reserve because|all-time)\b/i;
// Topics that speak to how a team or player is actually playing go first.
const GOOD_FACET = /perform|eval|offen|defen|injur|rotation|coach|schedule|conten|impact|role|approach|season|shoot|rebound|lineup|matchup|usage|efficien|power.?rank|playoff|form|health|minutes|pace|turnover/i;
// "Gold for basketball IQ": only the speaker's best tier, so the label stays short.
function ratedLabel(rated: unknown): string {
  if (!rated) return "";
  const xs = String(rated).split(",").map((x) => { const [rt, st] = x.split(" "); return { rt: rt.toLowerCase(), st }; });
  const best = xs.some((x) => x.rt === "gold") ? "gold" : "expert";
  return `, rated ${best === "gold" ? "Gold" : "Expert"} for ${xs.filter((x) => x.rt === best).map((x) => STRENGTH[x.st] ?? x.st).join(" and ")}`;
}
const STRENGTH: Record<string, string> = { iq: "basketball IQ", trade_cap: "trades and cap", insider: "insider news", off_court: "off-court", analytics: "analytics" };


/* ---------- recent games, from the stored ESPN box scores ---------- */
interface Recent { date: string; tip: string | null; margin: number; mins: Map<number, V>; gone: number[] }
/** One entry per stored game of this team, newest first. A box row has no team, so a player who has since been traded is placed on the side that makes points and plus-minus agree; a game that never agrees is skipped. */
export function recentGames(rows: { split: string; d: string; tip?: string | null; pid: number; team: string | null; vals: string }[], team: string): Recent[] {
  const games = new Map<string, typeof rows>(); for (const r of rows) games.set(r.split, [...(games.get(r.split) ?? []), r]);
  const out: Recent[] = [];
  for (const rs of games.values()) {
    const ps = rs.map((r) => ({ pid: r.pid, team: r.team, v: JSON.parse(r.vals) as V })), count = new Map<string, number>();
    for (const p of ps) if (p.team) count.set(p.team, (count.get(p.team) ?? 0) + 1);
    const [a, b] = [...count].sort((x, y) => y[1] - x[1]).map((x) => x[0]); if (a !== team && b !== team) continue;
    const mine = ps.filter((p) => p.team === team), other = ps.filter((p) => p.team === (a === team ? b : a)), stray = ps.filter((p) => p.team !== a && p.team !== b).slice(0, 8);
    const sum = (xs: typeof ps, k: string) => xs.reduce((t, p) => t + (p.v[k] ?? 0), 0);
    for (let m = 0; m < 1 << stray.length; m++) {
      const us = [...mine, ...stray.filter((_, i) => m & (1 << i))], them = [...other, ...stray.filter((_, i) => !(m & (1 << i)))];
      const margin = sum(us, "PTS") - sum(them, "PTS"); if (!margin || sum(us, "+/-") !== margin * 5) continue;
      out.push({ date: rs[0].d, tip: rs[0].tip ?? null, margin, mins: new Map(us.map((p) => [p.pid, p.v])), gone: us.filter((p) => p.team !== team).map((p) => p.pid) }); break;
    }
  }
  return out.sort((x, y) => y.date.localeCompare(x.date));
}
/** The last date each man played, for whatever team, and how many of a team's games came after it: a man who came in a trade yesterday hasn't missed his new team's last ten. */
export const lastDates = (rows: { d: string; pid: number }[]) => { const out = new Map<number, string>(); for (const r of rows) if (r.d > (out.get(r.pid) ?? "")) out.set(r.pid, r.d); return out; };
export const missedLately = (games: Pick<Recent, "date">[], last: string | undefined) => (last ? games.filter((g) => g.date > last).length : games.length);
/** Players now on this team who were still playing for someone else inside the stored window, and players who left it. Season team numbers mostly describe the roster before the move. */
export function rosterMoves(rows: { split: string; d: string; pid: number; team: string | null; vals: string }[], team: string, games: Recent[]): { joined: number[]; left: number[] } {
  const size = new Map<string, number>(), biggest = new Map<string, number>(), per = new Map<string, Map<string, number>>();
  for (const r of rows) { const m = per.get(r.split) ?? new Map<string, number>(); m.set(r.team ?? "", (m.get(r.team ?? "") ?? 0) + 1); per.set(r.split, m); }
  for (const [k, m] of per) { size.set(k, m.get(team) ?? 0); biggest.set(k, [...m.values()].sort((a, b) => b - a)[1] ?? 0); }
  const joined = new Set(rows.filter((r) => r.team === team && size.get(r.split)! < biggest.get(r.split)! && size.get(r.split)! <= 4).map((r) => r.pid));
  return { joined: [...joined], left: [...new Set(games.flatMap((g) => g.gone))] };
}
const etDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const dayBefore = (d: string | null) => (d ? new Date(Date.parse(d.slice(0, 10) + "T12:00:00Z") - 86400_000).toISOString().slice(0, 10) : null);

/** What ESPN's line says about tonight. "Out for Tuesday's game" on a Wednesday says nothing about tonight, so that is "unclear", not "out". */
export function availOf(status: string, comment: string, now: Date, reported: string | null, missed = 0): Avail {
  if (/that game has been played/.test(injuryLine(comment, now, reported))) return status === "Out" && missed >= 5 ? "out" : "unclear"; // out for weeks is still out; one or two missed games could end tonight
  if (/\bdoubtful\b/i.test(comment) && !/upgraded (?:from doubtful|to)|\bnow questionable\b/i.test(comment)) return "doubtful";
  if (/\bprobable\b/i.test(comment)) return "probable";
  if (/\b(?:is|has been ruled|ruled|remains?) out\b|won't play|will not play/i.test(comment)) return "out";
  if (status === "Out" && !/\b(?:is|listed as|now) questionable\b/i.test(comment)) return "out"; // ESPN can leave "Out" up after its own note says he may play tonight
  return "questionable";
}
/**
 * The same man on a later night, for the week ahead (src/week.ts): out stays out unless ESPN's note leaves the door open, and nobody is ruled out for next week by being doubtful tonight.
 * Open = "day-to-day", "his next chance to play", or a note about one game from someone who has missed only a few. "Week-to-week" and "without a timetable" keep him out. Checked by eye on the 40 newest notes of Dec 28 2026.
 */
export function laterOf(avail: Avail, short: string, long: string, missed: number): Avail {
  if (avail === "probable" || avail === "questionable") return avail;
  const t = `${short} ${long}`; if (/\bday-to-day\b/i.test(t)) return "questionable";
  if (/week-to-week|month-to-month|indefinitely|further notice|re-?evaluated|\b(?:without|no|not|yet to) (?:[\w'-]+ ){0,5}(?:timetables?|timelines?|return date|season debut)\b|rest of the season|season-ending/i.test(t)) return "out";
  if (avail !== "out" || /\bnext (?:chance|opportunity)\b/i.test(t)) return "questionable";
  return missed < 5 && /\b(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day's (?:game|matchup|contest|meeting|tilt)\b/.test(short) ? "questionable" : "out";
}
/** Hurt for the rest of the season, by ESPN's note: the one thing known about a night weeks away. */
export const doneFor = (short: string, long: string) => /(?<!not )(?<!avoid )season-ending|\b(?:rest|remainder) of the (?:[\w-]+ )?(?:season|campaign)\b|\bout for the (?:season|year)\b|\bmiss the (?:entire|whole) (?:[\w-]+ )?(?:season|campaign)\b/i.test(`${short} ${long}`);
export const lastName = (n: string) => { const p = n.replace(/\s+(?:Jr\.?|Sr\.?|II|III|IV)$/, "").split(" "); return p.length > 1 ? p.slice(1).join(" ") : n; };
const plays = (v: V) => fga(v) + 0.44 * (v.FTA ?? 0) + (v.Turnovers ?? 0);
const threes = (v: V) => ({ a: v.FG3A ?? 0, p: v.FG3A ? (100 * (v.FG3M ?? 0)) / v.FG3A : 0 });
const moved = (x: number, was: number) => (whole(x) > whole(was) ? "up from" : whole(x) < whole(was) ? "down from" : "same as");

/**
 * Why a player's scoring per shot moved from last season, split by where he shoots. Each zone's part = the change in points it gives per 100 shots (attempts and free throws together).
 * Threes and long twos swing with luck; the rim, free throws and shot choice say more about the player.
 */
export function whyShooting(v: V, pv: V): string {
  const zone = (x: V, m: number, a: number, w: number) => ({ share: a / (fga(x) || 1), pct: a ? m / a : 0, a, w });
  const zs = (x: V) => { const mid = (x.ShortMidRangeFGA ?? 0) + (x.LongMidRangeFGA ?? 0), midM = (x.ShortMidRangeFGM ?? 0) + (x.LongMidRangeFGM ?? 0); return { rim: zone(x, x.AtRimFGM ?? 0, x.AtRimFGA ?? 0, 2), mid: zone(x, midM, mid, 2), three: zone(x, x.FG3M ?? 0, x.FG3A ?? 0, 3) }; };
  if (fga(v) < 120 || fga(pv) < 250 || !v.AtRimFGA || !pv.AtRimFGA) return "";
  const a = zs(v), b = zs(pv), avg = [...Object.values(b)].reduce((t, z) => t + z.share * z.pct * z.w, 0), ft = (x: V) => (100 * (x.FTA ?? 0)) / fga(x);
  const names = { rim: "at the rim", mid: "on twos away from the rim", three: "on threes" } as const, parts: { size: number; text: string }[] = [];
  for (const k of ["rim", "mid", "three"] as const) {
    const make = (a[k].pct - b[k].pct) * a[k].w * a[k].share * 100, n = whole(100 * a[k].pct), was = whole(100 * b[k].pct);
    if (Math.abs(make) >= 1.5 && n !== was) parts.push({ size: make, text: `${make > 0 ? "better" : "worse"} ${names[k]} (makes ${n}%, ${moved(n, was)} ${was}% last season, ${a[k].a} shots; ${a[k].a < 60 ? "noise" : k === "three" ? "luck" : k === "mid" ? "part luck" : "lasts"})` });
  }
  const mix = (["rim", "mid", "three"] as const).reduce((t, k) => t + (a[k].share - b[k].share) * (b[k].pct * b[k].w - avg), 0) * 100, rs = whole(100 * a.rim.share), rw = whole(100 * b.rim.share), ts3 = whole(100 * a.three.share), tw = whole(100 * b.three.share);
  if (Math.abs(mix) >= 1.5 || Math.abs(rs - rw) >= 6 || Math.abs(ts3 - tw) >= 8) parts.push({ size: mix, text: `${Math.abs(rs - rw) >= Math.abs(ts3 - tw) ? `${rs > rw ? "goes to the rim more often" : "goes to the rim less often"} (${rs}% of his shots, ${moved(rs, rw)} ${rw}%; lasts)` : `${ts3 > tw ? "takes more of his shots from three" : "takes fewer of his shots from three"} (${ts3}% of them, ${moved(ts3, tw)} ${tw}%; lasts)`}` });
  const f = whole(ft(v)), fw = whole(ft(pv)); if (Math.abs(f - fw) >= 7) parts.push({ size: (f - fw) * 0.4, text: `${f > fw ? "more" : "fewer"} free throws (${f} per 100 shots, ${moved(f, fw)} ${fw}; lasts)` });
  return parts.length ? `What changed, biggest first: ${parts.sort((x, y) => Math.abs(y.size) - Math.abs(x.size)).slice(0, 2).map((x) => x.text).join("; then ")}` : "";
}

/** Speech-to-text spells names by ear ("Zubats"). A capitalized word inside a sentence that is two letters or fewer off exactly one player's last name in this game gets the real spelling. */
export function fixSpelling(quote: string, names: string[]): string {
  const lasts = [...new Set(names.map((n) => lastName(n)).filter((n) => /^[A-Za-z]{5,}$/.test(n)))], known = new Set(names.flatMap((n) => fold(n).split(" ")));
  const dist = (a: string, b: string) => { let row = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const nx = [i]; for (let j = 1; j <= b.length; j++) nx[j] = Math.min(row[j] + 1, nx[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = nx; } return row[b.length]; };
  return quote.replace(/[A-Z][a-z]{4,}/g, (w, at: number) => {
    if (known.has(fold(w)) || (at > 0 && /[.!?]\s*$/.test(quote.slice(0, at)))) return w;
    const hit = lasts.filter((l) => l[0] === w[0] && l.slice(0, 3).toLowerCase() === w.slice(0, 3).toLowerCase() && dist(fold(l), fold(w)) <= 2);
    return hit.length === 1 ? hit[0] : w;
  });
}
/** Only links that open the episode: a show's homepage helps nobody, and a podcast feed opens as raw code (a paid show's feed address is also private to the subscriber). */
export const episodeLink = (url: string | null | undefined, start: number | null | undefined): string | null => {
  try { const u = new URL(String(url)); if (u.protocol !== "https:" || (u.pathname.replace(/\/+$/, "") === "" && !u.search) || isFeed(u.toString())) return null; if (start != null && /youtu/.test(u.hostname)) u.searchParams.set("t", String(Math.floor(start))); return u.toString(); } catch { return null; }
};

export async function buildPack(qs: Q, qk: Q, g: { away: PackSide; home: PackSide }, now = new Date(), opts: { takes?: number; leadDays?: number; sinceDays?: number; /** stop after the margin on paper: no library reads */ paperOnly?: boolean } = {}): Promise<Pack> {
  const { season, prev } = seasonFor(now), today = etDay(now);
  const nTakes = opts.takes ?? 6, ago = (n: number) => etDay(new Date(now.getTime() - n * 86400_000)), since = ago(opts.sinceDays ?? 30), lead = ago(opts.leadDays ?? 14);
  const items: PackItem[] = [], out: OutRow[] = [], SIDES = ["away", "home"] as const, other = (s: S): S => (s === "away" ? "home" : "away");
  const done = (regulars: Pack["regulars"]): Pack => ({ items, out, people, paper: onPaper, asks, stats_as_of: dayBefore(asOf), players_as_of: dayBefore(playersAsOf), regulars, season, prev, league_ts: leagueTs == null ? null : whole(leagueTs), built_for: `${g.away.abbr} at ${g.home.abbr}` });
  let onPaper: Paper | null = null, asks: Ask[] = [];
  // ---- teams: ratings + four factors + shot mix ranked among all 30 (PBPStats) ----
  const tt = await qs("SELECT t.espn_id, l.split, l.vals, s.source_as_of FROM stat_latest l JOIN teams t ON t.team_id = l.entity_id JOIN snapshots s ON s.snapshot_id = l.snapshot_id WHERE l.source='pbpstats' AND l.dataset='team_totals' AND l.season=? AND l.phase='regular' AND l.entity_kind='team'", [season]);
  const own = new Map<string, V>(), opp = new Map<string, V>(); let asOf: string | null = null;
  for (const r of tt) { (r.split === "team" ? own : opp).set(String(r.espn_id), JSON.parse(r.vals)); if (!asOf || r.source_as_of > asOf) asOf = r.source_as_of; }
  type Nums = TeamNums; type K = keyof Nums;
  const nums = new Map<string, Nums>();
  for (const [id, v] of own) { const o = opp.get(id); if (o) nums.set(id, teamNumbers(v, o)); }
  const col = (k: K) => [...nums.values()].map((n) => n[k]).filter(Number.isFinite), nT = nums.size;
  const mean = (k: K) => { const c = col(k); return c.reduce((a, b) => a + b, 0) / (c.length || 1); };
  const sd = (k: K) => { const c = col(k), m = mean(k); return Math.sqrt(c.reduce((a, b) => a + (b - m) ** 2, 0) / (c.length || 1)) || 1; };
  const N = { away: nums.get(g.away.espn_id), home: nums.get(g.home.espn_id) };
  const rk = (s: S, k: K) => placeOf([...nums.values()], N[s]!, k);
  // ---- recent games ----
  const box = await qs(`SELECT s.split, s.source_as_of d, g.tip_utc tip, r.entity_id pid, p.team_espn_id team, r.vals FROM snapshots s LEFT JOIN game_plays g ON g.event_id = s.split JOIN stat_rows r ON r.snapshot_id = s.snapshot_id JOIN players p ON p.player_id = r.entity_id
    WHERE s.source='espn' AND s.dataset='boxscore' AND s.status='ok' AND s.source_as_of >= ? AND s.source_as_of <= ? AND s.snapshot_id IN (SELECT r2.snapshot_id FROM stat_rows r2 JOIN players p2 ON p2.player_id = r2.entity_id WHERE p2.team_espn_id IN (?, ?))`, [ago(21), today, g.away.espn_id, g.home.espn_id]);
  const games = { away: recentGames(box, g.away.espn_id), home: recentGames(box, g.home.espn_id) };
  const lastPlayed = lastDates(box), moves = { away: rosterMoves(box, g.away.espn_id, games.away), home: rosterMoves(box, g.home.espn_id, games.home) };
  const goneIds = [...moves.away.left, ...moves.home.left], goneNames = goneIds.length ? new Map((await qs("SELECT player_id, name FROM players WHERE player_id IN (SELECT value FROM json_each(?))", [JSON.stringify(goneIds)])).map((r) => [r.player_id as number, r.name as string])) : new Map<number, string>();
  // the box score's date is the UTC date of tip: right for a night game (it carries today's date), a day early for an afternoon one, so the saved tip time decides when there is one
  const yesterday = dayBefore(today), b2b = (s: S) => { const last = games[s][0]; return !!last && (last.tip ? etDay(new Date(last.tip)) === yesterday : last.date === today); };
  // ---- players on tonight's rosters ----
  const all = await qs("SELECT vals FROM stat_latest WHERE source='pbpstats' AND dataset='totals' AND season=? AND phase='regular' AND split='player' AND entity_kind='player'", [season]);
  let lp = 0, ld = 0, l3 = 0, l3a = 0, lu = 0, lo = 0; for (const r of all) { const v = JSON.parse(r.vals) as V; lp += v.Points ?? 0; ld += 2 * (fga(v) + 0.44 * (v.FTA ?? 0)); l3 += v.FG3M ?? 0; l3a += v.FG3A ?? 0; lu += plays(v); lo += v.OffPoss ?? 0; }
  const leagueTs = ld > 0 ? (100 * lp) / ld : null, league3 = l3a > 0 ? (100 * l3) / l3a : 36;
  const usage = (v: V) => (v.OffPoss > 0 && lu > 0 ? (20 * plays(v) * lo) / (v.OffPoss * lu) : 0); // 20% = an equal share, as in every published usage rate
  const asOfs = await qs("SELECT source, MAX(source_as_of) d FROM snapshots WHERE source IN ('dunksandthrees','darko') AND status='ok' GROUP BY source");
  const dOf = (src: string) => mon(asOfs.find((x) => x.source === src)?.d ?? "");
  const playersAsOf: string | null = (await qs("SELECT MAX(source_as_of) d FROM snapshots WHERE source='pbpstats' AND dataset='totals' AND season=? AND status='ok'", [season]))[0]?.d ?? null;
  interface Pl { pid: number; espn: string; name: string; side: S; v: V; pv: V | null; epm: number | null; dpm: number | null; avail: Avail | null; why: string[]; score: number }
  const pls: Pl[] = [], people: string[] = [];
  for (const s of SIDES) {
    const rows = await qs(`SELECT p.player_id, p.espn_id, p.name, l.vals,
        (SELECT vals FROM stat_latest WHERE source='pbpstats' AND dataset='totals' AND season=? AND phase='regular' AND split='player' AND entity_kind='player' AND entity_id=p.player_id) prev,
        (SELECT vals FROM stat_latest WHERE source='dunksandthrees' AND dataset='epm' AND season=? AND entity_kind='player' AND entity_id=p.player_id) epm,
        (SELECT vals FROM stat_latest WHERE source='darko' AND dataset='dpm' AND season=? AND entity_kind='player' AND entity_id=p.player_id) dpm,
        i.status, i.short_comment, i.long_comment, i.reported_at
      FROM players p LEFT JOIN stat_latest l ON l.entity_id = p.player_id AND l.entity_kind='player' AND l.source='pbpstats' AND l.dataset='totals' AND l.phase='regular' AND l.split='player' AND l.season = ?
      LEFT JOIN injury_latest i ON i.player_id = p.player_id
      WHERE p.team_espn_id = ? AND p.active = 1`, [prev, season, season, season, g[s].espn_id]);
    const teamGp = N[s]?.games ?? 0; let k = 0;
    const lines: { w: number; row: OutRow; text: string; must: boolean }[] = [], small: string[] = [];
    for (const r of rows) {
      people.push(r.name);
      const v: V = r.vals ? JSON.parse(r.vals) : {}, pv: V | null = r.prev ? JSON.parse(r.prev) : null, gp = v.GamesPlayed ?? 0, mpg = gp ? v.Minutes / gp : 0, pmpg = pv?.GamesPlayed ? pv.Minutes / pv.GamesPlayed : 0;
      const epm = r.epm ? JSON.parse(r.epm).tot : null, dpm = r.dpm ? JSON.parse(r.dpm).dpm : null;
      const missedN = missedLately(games[s], lastPlayed.get(r.player_id)), isNew = lastPlayed.has(r.player_id) && !games[s].some((x) => x.mins.has(r.player_id));
      const avail = r.status ? availOf(String(r.status), String(r.short_comment ?? ""), now, r.reported_at, missedN) : null;
      pls.push({ pid: r.player_id, espn: String(r.espn_id ?? ""), name: r.name, side: s, v, pv, epm, dpm, avail, why: [], score: 0 });
      if (!avail) continue;
      const regular = (gp >= 3 && mpg >= 18) || (gp < 3 && pmpg >= 24), what = hurtIs(r.short_comment, r.long_comment) || (onlyTraded(r.short_comment, r.long_comment) ? "just traded" : "");
      const share = teamGp ? gp / teamGp : 0, stale = r.reported_at && Date.parse(r.reported_at) < now.getTime() - 14 * 86400_000;
      const note = injuryLine(r.short_comment, now, r.reported_at) + (stale ? ` [an old report: give its date if you use it]` : "");
      const effect = isNew ? "just joined this team and has not played for it yet, so the team numbers above never included him" : !gp ? "has not played this season, so the team's numbers never included him" : share < 0.4 ? `played only ${gp} of the team's ${teamGp} games, so the season numbers already show the team mostly without him, and tonight is nothing new`
        : `played ${gp} of ${teamGp} games${missedN ? `, missed the last ${missedN}` : ""}${avail === "out" && missedN <= 5 ? ". The team numbers above were mostly built with him" : ""}`;
      const perGame = (x: any, k: string) => { const y: V = x.vals ? JSON.parse(x.vals) : {}; return y.GamesPlayed >= 3 ? (y[k] ?? 0) / y.GamesPlayed : 0; };
      const gives = gp >= 3 && !isNew ? ([["Points", "scorer", "points"], ["Rebounds", "rebounder", "rebounds"], ["Assists", "passer", "assists"], ["FG3M", "three-point shooter", "threes made"], ["Blocks", "shot blocker", "blocks"]] as const).map(([k, role, unit]) => ({ k: 1 + rows.filter((x) => perGame(x, k) > perGame(r, k)).length, role, unit, n: whole(perGame(r, k)) })).filter((x) => x.k <= (x.unit === "blocks" ? 1 : 2) && x.n >= 1).slice(0, 3).map((x) => `${x.k === 1 ? "top" : "second"} ${x.role} (${x.n} ${x.unit} a game)`) : [];
      const absentGames = isNew ? [] : games[s].filter((x) => !x.mins.has(r.player_id)).slice(0, 8), n0 = absentGames.length;
      const more = n0 >= 2 && gp >= 3 ? rows.filter((x) => x.player_id !== r.player_id).map((x) => { const in0 = absentGames.filter((y) => y.mins.has(x.player_id)); return { name: x.name as string, n: in0.length, up: in0.length ? in0.reduce((t, y) => t + (y.mins.get(x.player_id)!.PTS ?? 0), 0) / in0.length - perGame(x, "Points") : 0, to: in0.length ? in0.reduce((t, y) => t + (y.mins.get(x.player_id)!.PTS ?? 0), 0) / in0.length : 0 }; }).filter((x) => x.n >= Math.max(2, n0 / 2) && x.up >= 3).sort((x, y) => y.up - x.up).slice(0, 2) : [];
      const wn = absentGames.filter((x) => x.margin > 0).length, without = n0 >= 2 && share >= 0.4 ? ` In the ${n0} most recent games without him the team went ${wn}-${n0 - wn}${more.length ? `, and the extra scoring came from ${more.map((x) => `${x.name} (averaged ${whole(x.to)} in those games, ${whole(x.to - x.up)} for the season)`).join(" and ")}` : ""} (small sample).` : "";
      const row: OutRow = { side: s, name: r.name, avail, what, regular, reported: r.reported_at ? mon(etDay(new Date(r.reported_at))) : null, since: !gp || share < 0.4 ? "long" : "new" };
      out.push(row);
      if (regular && gp && !gives.length && mpg < 24 && (epm ?? dpm ?? 0) < 0) small.push(r.name); // a bench player who rates below average decides nothing
      else if (regular && (gp || missedN === 0)) lines.push({ w: (gp ? mpg : pmpg) * (1 + Math.max(0, epm ?? dpm ?? 0) / 4) * (avail === "probable" ? 0.3 : 1), row, must: avail === "out" && row.since === "new" && missedN <= 10 && mpg >= 28 && (epm ?? dpm ?? 0) >= 2.5, text: `${r.name} (${g[s].abbr}) is ${avail === "unclear" ? "a question mark: ESPN has not said anything about tonight yet" : avail} (ESPN${row.reported ? `, reported ${row.reported}` : ""}). ${note} He ${effect}.${gp ? ` ${whole(mpg)} min a game, uses ${whole(usage(v))}% of possessions.${gives.length ? ` The team's ${gives.join(", ")}.` : ""}${without}` : ""}${epm != null ? ` EPM ${sgn(epm)} (${dOf("dunksandthrees")}).` : ""}${dpm != null ? ` DARKO ${sgn(dpm)} (${dOf("darko")}).` : ""}` });
    }
    for (const l of lines.sort((a, b) => b.w - a.w).slice(0, 5)) items.push({ id: `I-${g[s].abbr}-${++k}`, side: s, kind: "injury", chip: "Injury", name: l.row.name, text: l.text, ...(l.must ? { must: true } : {}) });
    if (!lines.length) items.push({ id: `I-${g[s].abbr}`, side: s, kind: "injury", chip: "Injury", text: small.length ? `${g[s].abbr}: only smaller bench roles are on ESPN's injury report (${small.slice(0, 3).join(", ")}). Not worth a point.` : `${g[s].abbr}: no regular rotation player is on ESPN's injury report.` });
  }
  // ---- tonight's questions, by rule (src/gameplan.ts) ----
  if (N.away && N.home) {
    const men = pls.filter((p) => p.espn).map((p): PlanMan => { const gp = p.v.GamesPlayed ?? 0; return { id: p.espn, name: p.name, side: p.side, ppg: gp ? (p.v.Points ?? 0) / gp : 0, gp, share: gp / N[p.side]!.games, here: !p.avail || p.avail === "probable", gone: p.avail === "out" || p.avail === "doubtful", lately: games[p.side].map((x) => (x.mins.has(p.pid) ? x.mins.get(p.pid)!.PTS ?? 0 : null)) }; });
    const at = (s: S, k: K, hi = true) => ((N[s]![k] - mean(k)) / sd(k)) * (hi ? 1 : -1), edges: PlanEdge[] = [];
    for (const s of SIDES) for (const [k, o, d, oHi, dHi] of [["to", "tov", "otov", false, true], ["ft", "ftr", "oftr", true, false], ["or", "oreb", "dreb", true, true], ["tp", "threes", "othrees", true, false]] as const) {
      const t = other(s), r: [number, number] = [rk(s, o), rk(t, d)], z = Math.abs(at(s, o, oHi) - at(t, d, dHi)), own3 = own.get(g[s].espn_id)!;
      const top = Math.max(r[0], nT + 1 - r[1]), low = Math.max(nT + 1 - r[0], r[1]); // the less extreme of the two places
      if (top <= 13) edges.push({ k: `${k}+`, side: s, r, z, weak: top > 10, ...(k === "tp" ? { usual: (own3.FG3A ?? 0) / N[s]!.games } : {}) });
      else if (k !== "tp" && low <= 13) edges.push({ k: `${k}-`, side: s, r, z, weak: low > 10 }); // few threes is a choice, not a weakness
    }
    asks = planOf(men, edges);
  }
  // ---- the teams' own lines ----
  for (const s of SIDES) {
    const n = N[s], gs = games[s], last = gs.slice(0, 5), w = last.filter((x) => x.margin > 0).length, r = (k: K) => ord(rk(s, k));
    const min = (id: number) => { const p = pls.find((x) => x.pid === id); return p?.v.GamesPlayed ? p.v.Minutes / p.v.GamesPlayed : 0; };
    const came = moves[s].joined.filter((id) => min(id) >= 15).sort((a, b) => min(b) - min(a)).map((id) => pls.find((p) => p.pid === id)!.name), left = moves[s].left.map((id) => goneNames.get(id)).filter(Boolean);
    const trade = came.length ? ` ROSTER CHANGE in the last three weeks: ${came.join(", ")} joined${left.length ? `; ${left.join(", ")} left` : ""}. The season numbers above mostly describe the team before that.` : "";
    const form = last.length >= 3 ? ` Last ${last.length} games on file: ${w}-${last.length - w}, average margin ${sgn(last.reduce((a, x) => a + x.margin, 0) / last.length)}.` : "";
    items.push({ id: `T-${g[s].abbr}`, side: s, kind: "team", text: (n
      ? `${g[s].name}: record ${g[s].record || "n/a"} (ESPN). Over ${n.games} games (PBPStats): net rating ${r("net")} of ${nT} (${sgn(n.net)}), offense ${r("off")} (${whole(n.off)}), defense ${r("def")} (${whole(n.def)}). 1st is always best. With the ball: shooting ${r("ts")} (${whole(n.ts)}% true shooting), avoiding turnovers ${r("tov")} (${whole(n.tov)}% of plays), offensive rebounding ${r("oreb")} (${whole(n.oreb)}%), getting to the line ${r("ftr")} (${whole(n.ftr)} free throws per 100 shots). Without it: holding down opponents' shooting ${r("ots")} (${whole(n.ots)}% true shooting), forcing turnovers ${r("otov")} (${whole(n.otov)}% of plays), defensive rebounding ${r("dreb")} (${whole(n.dreb)}%), keeping opponents off the line ${r("oftr")} (${whole(n.oftr)} free throws per 100 shots).${n.games < 10 ? " Under 10 games: team ratings are still noisy." : ""}`
      : `${g[s].name}: record ${g[s].record || "n/a"} (ESPN). No PBPStats team data stored.`) + form + (b2b(s) ? " Played last night, so this is the second game in two nights." : "") + trade });
    const [won, lostN] = (g[s].record.match(/\d+/g) ?? []).map(Number), gpAll = (won ?? 0) + (lostN ?? 0);
    if (n && gpAll >= 15) { const fair = gpAll * Math.min(0.95, Math.max(0.05, 0.5 + n.net / 31)), extra = won - fair; // one point of margin per 100 possessions is worth about 2.6 wins over 82 games
      if (Math.abs(extra) >= 3.5) items.push({ id: `R-${g[s].abbr}`, side: s, kind: "luck", chip: "Record", call: extra > 0 ? "flatters them" : "undersells them", text: `${g[s].abbr}'s ${g[s].record} record is about ${whole(Math.abs(extra))} wins ${extra > 0 ? "better" : "worse"} than its point margin normally produces. That usually comes from close games, which even out. The margin is the better guide to how good the team is.` }); }
  }
  // ---- on paper: team ratings + home court + rest + what the absences take away. A label, never a predicted score. ----
  const rated = await teamRatings(qs, qk, season, undefined, now), R = { away: rated.teams.get(g.away.espn_id), home: rated.teams.get(g.home.espn_id) };
  if (opts.paperOnly && !(N.away && N.home && R.away && R.home)) return done([]); // nothing played yet: no margin
  if (N.away && N.home && R.away && R.home) {
    const men = (s: S): PaperMan[] => [...R[s]!.regulars].flatMap(([pid, w]): PaperMan[] => {
      const go = rated.moving?.get(pid); if (go) return [{ name: go.name, avail: "out", worth: w, played: 0 }]; // his trade is reported, not made
      const p = pls.find((x) => x.pid === pid); return p?.avail ? [{ name: p.name, avail: p.avail, worth: w, played: Math.min(1, (p.v.GamesPlayed ?? 0) / N[s]!.games) }] : [];
    });
    const sideOf = (s: S): PaperSide => ({ rating: R[s]!.healthy, b2b: b2b(s), men: men(s) });
    onPaper = paperOf(sideOf("away"), sideOf("home"), rated.home);
    // the sentence below sits beside season net ratings, which already miss a man for the games he missed
    const lost = (s: S) => onPaper!.sides[s].men.reduce((a, p) => a + manCost(p) * p.played, 0), m = onPaper.margin, fav: S = m >= 0 ? "home" : "away", a = Math.abs(m);
    const gap = N.home.net - N.away.net, better: S = gap >= 0 ? "home" : "away";
    items.push({ id: "PAPER", side: a < 3 ? null : fav, kind: "paper", text: `On paper: ${a < 3 ? "close to even, neither side has a real edge" : `${g[fav].abbr} ${a < 7 ? "has a modest edge" : a < 12 ? "is the clear favorite" : "is a heavy favorite"}`}. ${whole(Math.abs(gap)) < 1 ? "The two season net ratings are about the same" : `${g[better].abbr} has the better season net rating, ${ord(rk(better, "net"))} of ${nT} (${sgn(N[better]!.net)}) against ${ord(rk(other(better), "net"))} (${sgn(N[other(better)]!.net)})`}.${lost("away") - lost("home") > 1.5 ? ` ${g.away.abbr} loses more to injury tonight.` : lost("home") - lost("away") > 1.5 ? ` ${g.home.abbr} loses more to injury tonight.` : ""}` });
    if (opts.paperOnly) return done([]);
    // ---- matchups: one side's habit against what the other allows ----
    // o and d arrive as "3rd (34%)": the rank says how good that is, the number how much.
    const F: { chip: string; o: K; d: K; oGood: boolean; dGood: boolean; say: (o: string, d: string, on: string, dn: string) => string }[] = [
      { chip: "Rebounding", o: "oreb", d: "dreb", oGood: true, dGood: true, say: (o, d, on, dn) => `${on}'s rank at rebounding its own misses is ${o}; ${dn}'s rank at grabbing defensive rebounds is ${d}` },
      { chip: "Turnovers", o: "tov", d: "otov", oGood: false, dGood: true, say: (o, d, on, dn) => `${on}'s rank at avoiding turnovers is ${o}; ${dn}'s rank at forcing them is ${d}` },
      { chip: "Free throws", o: "ftr", d: "oftr", oGood: true, dGood: false, say: (o, d, on, dn) => `${on}'s rank at getting to the line is ${o.replace("%", " free throws per 100 shots")}; ${dn}'s rank at keeping opponents off it is ${d.replace("%", "")}` },
      { chip: "Paint", o: "rim", d: "orim", oGood: true, dGood: false, say: (o, d, on, dn) => `${on}'s rank in share of its shots taken at the rim is ${o}; ${dn}'s rank at keeping opponents away from it is ${d}` },
      { chip: "Threes", o: "threes", d: "othrees", oGood: true, dGood: false, say: (o, d, on, dn) => `${on}'s rank in share of its shots taken from three is ${o}; ${dn}'s rank at limiting opponents' threes is ${d}` },
    ];
    const dogOf = (): S => other(fav);
    const found: { z: number; it: Omit<PackItem, "id"> }[] = [];
    for (const s of SIDES) for (const f of F) {
      const d = other(s), zo = ((N[s]![f.o] - mean(f.o)) / sd(f.o)) * (f.oGood ? 1 : -1), zd = ((N[d]![f.d] - mean(f.d)) / sd(f.d)) * (f.dGood ? -1 : 1); // both positive = good for the team with the ball
      const ro = rk(s, f.o), rd = rk(d, f.d), hi = 10, lo = nT - 9;
      const style = f.o === "rim" || f.o === "threes"; // a low share of threes is a choice, not a weakness, so shot mix only counts when a habit meets a hole
      const edge = ro <= hi && rd >= lo ? s : !style && ro >= lo && rd <= hi ? d : null, clash = !style && ro <= 5 && rd <= 5;
      if (!edge && !clash) continue;
      const what = f.say(`${ord(ro)} of ${nT} (${whole(N[s]![f.o])}%)`, `${ord(rd)} (${whole(N[d]![f.d])}%)`, g[s].abbr, g[d].abbr);
      found.push({ z: Math.abs(zo + zd) + (clash ? 2 : 0), it: { side: edge, kind: "matchup", chip: f.chip, text: `When ${g[s].abbr} has the ball: ${what}. ${edge ? `Edge ${g[edge].abbr}: ${edge === s ? "its strength meets a weakness" : `${g[s].abbr}'s weakness meets a strength`}` : `Strength against strength: ${g[s].abbr} is one of the five best at its side of this and ${g[d].abbr} one of the five best at the other`}.` } });
    }
    found.sort((x, y) => y.z - x.z).filter((x, i, xs) => i < 3 || x === xs.find((y) => y.it.side === dogOf())).slice(0, 4).forEach((x, i) => items.push({ id: `M${i + 1}`, ...x.it }));
    const zs = (k: K, n: Nums) => (n[k] - mean(k)) / sd(k), F0 = N[fav]!, D0 = N[other(fav)]!, attack = zs("off", F0) + zs("def", D0), stop = -zs("def", F0) - zs("off", D0);
    const dog = other(fav), mine = found.filter((x) => x.it.side === dog).sort((x, y) => y.z - x.z)[0], paper = items.find((i) => i.kind === "paper")!;
    const fine = (id: number) => { const xs = games[fav].filter((x) => !x.mins.has(id)); return xs.length >= 3 && xs.filter((x) => x.margin > 0).length / xs.length > 0.6; }; // winning without him: his absence is no opening
    const shaky = pls.filter((p) => p.side === fav && !fine(p.pid) && p.avail && p.avail !== "probable" && (p.v.GamesPlayed ?? 0) >= 3 && p.v.Minutes / p.v.GamesPlayed >= 28 && (p.epm ?? 0) >= 1 && p.v.GamesPlayed / N[fav]!.games >= 0.4).sort((x, y) => (y.epm ?? 0) - (x.epm ?? 0))[0];
    if (a >= 3) paper.text += attack >= stop ? ` Where the gap is widest: ${g[fav].abbr}'s offense (${ord(rk(fav, "off"))}) against ${g[dog].abbr}'s defense (${ord(rk(dog, "def"))}).` : ` Where the gap is widest: ${g[fav].abbr}'s defense (${ord(rk(fav, "def"))}) against ${g[dog].abbr}'s offense (${ord(rk(dog, "off"))}).`;
    if (a >= 3) paper.text += ` ${g[dog].abbr}'s best route to an upset: ${[mine && `its edge in ${mine.it.chip === "Threes" ? "how many threes it gets" : mine.it.chip === "Paint" ? "shots at the rim" : mine.it.chip!.toLowerCase()} (${edgeWords(mine.it.text)})`, shaky && `${g[fav].abbr} ${shaky.avail === "out" || shaky.avail === "doubtful" ? "playing without" : "possibly playing without"} ${shaky.name}`].filter(Boolean).join(", and ") || `none stands out in the numbers. Do not name one: say what the favorite would have to get wrong`}.`;
    // ---- three-point luck: a season's opponents mostly decide their own three-point percentage, so a big gap from average says little about the defense. Never a forecast (FORECAST below) ----
    let sn = 0; const lg3 = mean("otp");
    for (const s of SIDES) {
      const n = N[s]!, onD = ((lg3 - n.otp) / 100) * n.otpa100 * 3, onO = ((n.tp - lg3) / 100) * n.tpa100 * 3;
      if (Math.abs(onD) >= 1.5) items.push({ id: `S${++sn}`, side: s, kind: "luck", chip: "Shooting", call: "mostly luck", text: `Opponents have made ${whole(n.otp)}% of their threes against ${g[s].abbr} (${ord(rk(s, "otp"))} of ${nT}, 1st = lowest; league average ${whole(lg3)}%), worth about ${whole(Math.abs(onD))} points per 100 possessions ${onD > 0 ? "in its favor" : "against it"}. Mostly luck: ${g[s].abbr}'s defense is likely ${onD > 0 ? "a bit worse than its numbers" : "a bit better than its numbers"}.` });
      if (Math.abs(onO) >= 2.5) items.push({ id: `S${++sn}`, side: s, kind: "luck", chip: "Shooting", call: onO > 0 ? "above average" : "below average", text: `${g[s].abbr} has made ${whole(n.tp)}% of its own threes (${ord(rk(s, "tp"))}; league average ${whole(lg3)}%), worth about ${whole(Math.abs(onO))} points per 100 possessions ${onO > 0 ? "above" : "below"} an average shooting team. Part skill, part luck this early.` });
    }
  }
  // ---- library takes: what the best-rated voices say about these teams and players, last two weeks first ----
  const reg = (s: S) => pls.filter((p) => p.side === s && (p.v.GamesPlayed ?? 0) >= 3).sort((a, b) => b.v.Minutes - a.v.Minutes).slice(0, 8);
  const rate = ratingsFrom(await qk("SELECT person, strength, rating FROM source_ratings WHERE strength IN ('iq','analytics')"));
  const buzz = new Map<string, number>(), usedPos = new Set<number>(), gone = [...goneNames.values()].map((n) => fold(lastName(n))); let ln = 0;
  for (const s of SIDES) {
    const who = new Map<string, string>([[fold(g[s].name), g[s].name], ...reg(s).map((p) => [fold(p.name), p.name] as [string, string]), ...items.filter((i) => i.kind === "injury" && i.side === s && i.name).map((i) => [fold(i.name!), i.name!] as [string, string])]);
    const rows = await qk(`SELECT p.id, p.item_id, p.speaker, p.facet, p.conviction, p.polarity, p.polarity_basis, p.centrality, ${saidSummary()} summary, p.said_at, s.name show, i.title, i.url,
        (SELECT group_concat(e.entity || '|' || e.role, ';') FROM position_entities e WHERE e.position_id = p.id) ents,
        (SELECT q.quote FROM position_quotes q WHERE q.position_id = p.id AND q.role = 'thesis' LIMIT 1) quote,
        (SELECT sg.start_s FROM position_quotes q JOIN segments sg ON sg.id = q.segment_id WHERE q.position_id = p.id AND q.role = 'thesis' LIMIT 1) start_s
      FROM positions p JOIN items i ON i.id = p.item_id JOIN sources s ON s.id = i.source_id
      WHERE i.ep_status = 'live' AND p.variant = 'main' AND p.status != 'held' AND p.speech_act = 'genuine' AND p.said_at >= ? AND p.said_at <= ?
        AND +p.id IN (SELECT position_id FROM position_entities WHERE role = 'primary' AND ${FOLD_SQL("lower(entity)")} IN (SELECT value FROM json_each(?)))
      ORDER BY p.said_at DESC LIMIT 400`, [since, today, JSON.stringify([...who.keys()])]);
    const scored = rows.filter((r) => r.speaker && r.summary && !SKIP_FACET.test(String(r.facet ?? "")) && !SKIP_TAKE.test(String(r.summary))).map((r) => {
      const days = (Date.parse(today) - Date.parse(String(r.said_at).slice(0, 10))) / 86400_000, rated = rate.get(personKey(r.speaker)) ?? {}, levels = Object.values(rated), tier = levels.includes("Gold") ? 0 : levels.includes("Expert") ? 1 : 2;
      const main = String(r.ents ?? "").split(";").map((x) => x.split("|")).filter((x) => x[1] === "primary").map((x) => fold(x[0]));
      const about = String(r.ents ?? "").split(";").map((x) => x.split("|")).filter((x) => x[1] === "primary").map((x) => who.get(fold(x[0]))).filter((x): x is string => !!x);
      const vs = fold(String(r.summary)).includes(fold(g[other(s)].short));
      return { r, tier, about, main, z: [3, 2, 0][tier] + (r.centrality === "headline" ? 1 : r.centrality === "passing" ? -1 : 0) + (GOOD_FACET.test(String(r.facet ?? "")) ? 1 : 0) + (BALL.test(String(r.summary)) ? 1.5 : -2.5) + (about.includes(g[s].name) ? 1 : 0) + (vs ? 1.5 : 0) - days / 10 - (String(r.said_at).slice(0, 10) < lead ? 3 : 0) };
    }).filter((x) => !gone.some((n) => fold(String(x.r.summary)).includes(n))).sort((a, b) => b.z - a.z);
    for (const x of scored) if (x.tier < 2) for (const n of x.about) buzz.set(n, (buzz.get(n) ?? 0) + (x.tier === 0 ? 2 : 1));
    const perSpeaker = new Map<string, number>(), perAbout = new Map<string, number>(), seen = new Set<string>(); let took = 0;
    for (const { r, tier, about, main } of scored) {
      if (took >= nTakes) break;
      if (usedPos.has(r.id) || !main.length) continue;
      const top = about[0] ?? "", key = `${r.item_id}|${r.speaker}|${top}`;
      if (seen.has(key) || (perSpeaker.get(r.speaker) ?? 0) >= 2 || (perAbout.get(top) ?? 0) >= (top === g[s].name ? 3 : 2)) continue;
      seen.add(key); perSpeaker.set(r.speaker, (perSpeaker.get(r.speaker) ?? 0) + 1); perAbout.set(top, (perAbout.get(top) ?? 0) + 1); took++; usedPos.add(r.id);
      const quote = r.quote ? fixSpelling(applyGlossary(String(r.quote).replace(/\s+/g, " ")).text, people).slice(0, 260) : "", old = String(r.said_at).slice(0, 10) < lead;
      items.push({ id: `L${++ln}`, side: s, kind: "take", speaker: r.speaker, tier, show: r.show, episode: r.title ?? "", date: mon(r.said_at), quote, link: episodeLink(r.url, r.start_s),
        text: `${r.speaker}, ${mon(r.said_at)}${old ? " (OLDER THAN TWO WEEKS: give the date if you use it)" : ""}${ratedLabel(Object.entries(rate.get(personKey(r.speaker)) ?? {}).filter(([, v]) => v === "Gold" || v === "Expert").map(([k, v]) => `${v} ${k}`).join(","))}, ${r.conviction ?? "hedged"} view, about ${about.join(" and ") || g[s].name}: ${r.summary}${quote ? ` Exact words: "${quote}"` : ""}` });
    }
  }
  // ---- players who matter: code picks up to two a side, for a reason it can state ----
  const picked: Pl[] = [];
  for (const s of SIDES) {
    const absent = pls.filter((p) => p.side === s && p.avail && p.avail !== "probable" && (p.v.GamesPlayed ?? 0) >= 3 && p.v.Minutes / p.v.GamesPlayed >= 22);
    for (const p of reg(s)) {
      if (p.avail === "out" || p.avail === "doubtful") continue;
      const v = p.v, u = usage(v), mpg = v.Minutes / v.GamesPlayed;
      p.score = Math.max(0, (p.epm ?? 0) + (p.dpm ?? 0)) / 2 + Math.max(0, u - 18) / 5 + mpg / 20;
      if (p.pv && (p.pv.Minutes ?? 0) >= 800 && v.Minutes >= 300) {
        const dv = per75(v)! - per75(p.pv)!, dt = tsPct(v)! - tsPct(p.pv)!, size = Math.abs(dv) / 2.5 + Math.abs(dt) / 3;
        if (size >= 2) { p.score += Math.min(2.5, size - 0.5); p.why.push("one of the bigger changes from last season"); }
      }
      const gap = games[s].filter((x) => x.mins.has(p.pid) && absent.some((a) => !x.mins.has(a.pid)));
      if (gap.length >= 2) {
        const avg = (k: string) => gap.reduce((a, x) => a + (x.mins.get(p.pid)![k] ?? 0), 0) / gap.length, ppg = v.Points / v.GamesPlayed, who = absent.filter((a) => gap.some((x) => !x.mins.has(a.pid))).map((a) => lastName(a.name));
        if (avg("PTS") - ppg >= 3 || avg("MIN") - mpg >= 4) { p.score += 2; p.why.push(`in ${gap.length} recent games without ${who.slice(0, 2).join(" or ")}: ${whole(avg("PTS"))} points in ${whole(avg("MIN"))} minutes, against ${whole(ppg)} in ${whole(mpg)} for the season (small sample)`); }
      }
      if (p.avail === "questionable" || p.avail === "unclear") p.score -= 1;
      const bz = buzz.get(p.name) ?? 0; if (bz >= 2) { p.score += Math.min(1.5, bz / 3); }
    }
    picked.push(...reg(s).filter((p) => p.score > 0).sort((a, b) => b.score - a.score).slice(0, 2));
  }
  picked.forEach((p, i) => {
    const v = p.v, ts = tsPct(v), p75 = per75(v), pv = p.pv && (p.pv.GamesPlayed ?? 0) >= 10 ? p.pv : null, pts = pv ? tsPct(pv) : null, pp = pv ? per75(pv) : null, t = threes(v), pt = pv ? threes(pv) : null;
    const base3 = pt && pt.a >= 150 ? pt.p : league3, offNorm = t.a >= 40 && t.a <= 300 && Math.abs(t.p - base3) >= 4,
      level = `${t.p > base3 ? "above" : "below"} ${pt && pt.a >= 150 ? "his usual" : "the league average"}`; // what went in beside what usually does, never what will
    const o = other(p.side), rimShare = (100 * (v.AtRimFGA ?? 0)) / (fga(v) || 1), ftr = (100 * (v.FTA ?? 0)) / (fga(v) || 1), edge = (k: K) => (N[o] ? rk(o, k) : 15), soft = (k: K) => edge(k) >= 23, hard = (k: K) => edge(k) <= 8;
    const mate = pls.filter((x) => x.side === p.side && x !== p && (x.avail === "out" || x.avail === "doubtful") && (x.v.GamesPlayed ?? 0) / (N[p.side]?.games || 1) >= 0.4 && usage(x.v) >= 22 && x.v.Minutes / x.v.GamesPlayed >= 24).sort((x, y) => usage(y.v) - usage(x.v))[0];
    const tonight = [p.avail ? `he is ${p.avail === "unclear" ? "a question mark himself" : p.avail}` : "", mate && usage(v) >= 18 ? moreShots(mate.name, mate.avail) : "",
      rimShare >= 35 && (soft("orim") || hard("orim")) ? `he gets ${whole(rimShare)}% of his shots at the rim, and ${g[o].abbr} is ${soft("orim") ? "bad" : "good"} at keeping teams away from it (${ord(edge("orim"))})` : "",
      ftr >= 35 && (soft("oftr") || hard("oftr")) ? `he lives at the free-throw line, and ${g[o].abbr} ${soft("oftr") ? "fouls a lot" : "rarely fouls"} (${ord(edge("oftr"))} at avoiding it)` : "",
      (100 * t.a) / (fga(v) || 1) >= 50 && (soft("othrees") || hard("othrees")) ? `most of his shots are threes, and ${g[o].abbr} ${soft("othrees") ? "gives up a lot of them" : "gives up few of them"} (${ord(edge("othrees"))} at limiting them)` : ""].filter(Boolean).slice(0, 2);
    const parts = [`${p.name} (${g[p.side].abbr}): ${p.why.length ? `WHY HIM: ${p.why.join("; ")}. ` : ""}${v.GamesPlayed} games, ${whole(v.Minutes / v.GamesPlayed)} min a game, uses ${whole(usage(v))}% of possessions${pv && Math.abs(usage(v) - usage(pv)) >= 3 ? `, ${moved(usage(v), usage(pv))} ${whole(usage(pv))}% last season` : ""}`,
      p75 != null ? `per 75 possessions (about a star's full night): ${whole(p75)} points${pp != null ? `, ${moved(p75, pp)} ${whole(pp)} last season` : ""}, ${whole((75 * (v.Rebounds ?? 0)) / v.OffPoss)} rebounds and ${whole((75 * (v.Assists ?? 0)) / v.OffPoss)} assists` : "",
      ts != null ? `true shooting ${whole(ts)}%${leagueTs != null ? ` (${sgn(ts - leagueTs)} against the league)` : ""}${pts != null ? `, ${moved(ts, pts)} ${whole(pts)}% last season` : ""}` : "",
      t.a >= 40 ? `${whole(t.p)}% from three on ${t.a} attempts${pt && pt.a >= 40 ? `, ${moved(t.p, pt.p)} ${whole(pt.p)}% last season` : ""}${offNorm ? `, ${level}` : ""}` : "",
      pv ? "" : `no full ${prev} season to compare with`, p.epm != null ? `EPM ${sgn(p.epm)} (${dOf("dunksandthrees")})` : "", p.dpm != null ? `DARKO ${sgn(p.dpm)} (${dOf("darko")})` : "",
      pv ? whyShooting(v, pv) : "", v.Minutes < 500 ? "small sample" : "", tonight.length ? `TONIGHT: ${tonight.join("; ")}` : ""].filter(Boolean);
    items.push({ id: `P${i + 1}`, side: p.side, kind: "player", name: p.name, call: offNorm ? level : undefined, text: parts.join("; ") + "." });
  });
  out.sort((a, b) => Number(b.regular) - Number(a.regular) || ORDER.indexOf(a.avail) - ORDER.indexOf(b.avail));
  return done(SIDES.flatMap((s) => reg(s).map((p) => ({ side: s, name: p.name }))));
}
const ORDER: Avail[] = ["out", "doubtful", "questionable", "unclear", "probable"];

export function packText(p: Pack, g: { away: PackSide; home: PackSide }): string {
  const sec = (title: string, f: (i: PackItem) => boolean) => { const xs = p.items.filter(f); return xs.length ? `## ${title}\n${xs.map((i) => `[${i.id}] ${i.text}`).join("\n")}` : ""; };
  return [`Game: ${g.away.name} at ${g.home.name}. Season ${p.season}. Team stats run through ${mon(p.stats_as_of ?? "")}, player stats through ${mon(p.players_as_of ?? "")}.`,
    sec("On paper", (i) => i.kind === "paper"), sec("Teams", (i) => i.kind === "team"), sec("Absences (regulars only, biggest first)", (i) => i.kind === "injury"),
    sec("Matchups where one side has an edge (team habits, so they tend to hold from game to game)", (i) => i.kind === "matchup"), sec("Luck: records and shooting that say more or less than the team is", (i) => i.kind === "luck"),
    sec("Players to write about", (i) => i.kind === "player"), ...(["away", "home"] as const).map((s) => sec(`What analysts say about ${g[s].abbr}`, (i) => i.kind === "take" && i.side === s))].filter(Boolean).join("\n\n");
}

/* ---------- the model's job ---------- */
const LINE = { type: "object", additionalProperties: false, required: ["lead", "text", "refs"], properties: { lead: { type: "string" }, text: { type: "string" }, refs: { type: "array", items: { type: "string" } } } };
export const READ_SCHEMA = {
  type: "object", additionalProperties: false, required: ["verdict", "season", "watch", "players"],
  properties: {
    verdict: { type: "object", additionalProperties: false, required: ["text", "refs"], properties: { text: { type: "string" }, refs: { type: "array", items: { type: "string" } } } },
    season: { type: "array", items: { type: "object", additionalProperties: false, required: ["side", "text", "refs"], properties: { side: { type: "string", enum: ["away", "home"] }, text: { type: "string" }, refs: { type: "array", items: { type: "string" } } } } },
    watch: { type: "array", items: LINE },
    players: { type: "array", items: { type: "object", additionalProperties: false, required: ["ref", "text", "refs"], properties: { ref: { type: "string" }, text: { type: "string" }, refs: { type: "array", items: { type: "string" } } } } },
  },
};

export const READ_SYSTEM = `You write the pregame read for one NBA game, for two people who follow the league closely. It is what the sharpest analyst they know would say in 30 seconds before tip: who should win, what decides it, and what in the season so far is real and what is luck.

Everything you may use is in the evidence, each piece with an id like [T-HOU], [I-HOU-1], [M1], [S1], [R-HOU], [P3] or [L5]. Use nothing from memory: no stats, injuries, trades, history, positions or rosters. Before you write, decide which two or three things this game turns on. Then write JSON:

1. verdict: one or two short sentences, 34 words at most. The first says which side should win and how clear that is, following [PAPER]. The reason is a basketball reason (what one team does that the other cannot handle), never "a better net rating". If [PAPER] says close to even, call it a toss-up and say what tips it. The rest says what decides it, or what the underdog would need, which must be the route named in [PAPER] or something stronger in the evidence. If [PAPER] names no route, give none. A team's weakness is never its route, nor is its own missing player, nor the thing the other side is best at stopping. One number at most.
2. season: exactly two lines, one "away" and one "home", 26 words at most each. What kind of team this is and why, led by the most telling thing: a real strength or weakness with its rank, a record that is better or worse than the team, a roster change, or recent form. The record is already printed next to the line, so do not repeat it.
3. watch: two or three points that could swing tonight, the biggest first. "lead" is the point itself in 3 to 8 words. "text" is the reason and what it changes tonight, 28 words at most. For an absence, say what goes with him (scoring, rebounding, passing, spacing) and who picks it up, not his share of possessions. Choose from: a fresh absence and what it takes away; a matchup edge; a record or shooting that makes a team look better or worse than it is; something the analysts see on film that bears on tonight. Join two pieces of evidence whenever they belong together, such as what is seen on film and the number that shows it. Each point must be about something different, and never only about one healthy player: he has his own line below.
4. players: one line for each [P..] item, 22 words at most, "ref" is that id and "refs" lists every id you used. What a fan should understand about him tonight. Lead with the main reason his season looks the way it does, then what it means tonight (his TONIGHT evidence). In "What changed", the last word in each bracket is a note to you: "lasts" (choices, skill, fouls drawn), "luck" (says little about how good he is), "part luck", "noise" (too few shots to say). Turn it into a plain judgment in your own words, and only when it adds something: a fan does not need "that should last" four times. At most one pair of numbers. If nothing changed, say what makes him hard to deal with. Never use the words "habit", "lasting" or "for real". No two lines may be built the same way. The name is already printed in front, so do not start with it.

How to think
- Before you finish, read each line as a fan would: does the reason actually lead to the conclusion, and does it agree with your other lines? If a team rarely gets to the line and the opponent rarely fouls, the line is closed to them, not their hope.
- Strength against strength favors nobody. Say what gives if one of them wins it.
- "Best", "worst" and "of anyone" are only for 1st and 30th. A top-ten rank is a real strength.
- A top player who is newly out always gets a watch point or a place in the verdict.
- An absence is news only if the team was built with him until recently. If the evidence says the season numbers already show the team without him, do not sell it as a loss tonight.
- "Questionable" and "unclear" are not "out". Say what changes if he sits.
- Who is out and who is in doubt is printed right above your points, so never write that a status is unknown or that ESPN has not said. Write only what his absence changes on the court. At most one injury point for each team, and put two absences on one team into the same point.
- Separate luck from what lasts. Records from close games and three-point shooting say less about a team than its margin does. Rebounding, turnovers, shots at the rim and free throws are habits.
- Never forecast shooting from makes and misses, tonight or later, and never call anyone hot, cold or due. Nobody "should cool off", "will warm up" or "comes back to earth". Say what has gone in and what usually does: "40% from three, up from 35% last season".
- If the season numbers mostly describe a roster that has since changed, say so.
- Labels like WHY HIM, TONIGHT and ROSTER CHANGE are notes to you, and so is the wording around them. Say the thing itself.
- When the evidence points both ways, say that plainly and say which way you lean.
- EPM and DARKO are two separate estimates. Name the one you use, never mix them, never make one number the whole case. One mention in the whole read is plenty.
- A few recent games are noisy. Say so when you use them.

How to write
- State the analysis as things you know. Never report who said it: no "X says", no "analysts think", no show names. At most one name in the whole read, only a Gold voice whose judgment is the point.
- One person's opinion must not sound like a settled fact: "it looks like", "the case against it is".
- Compare teams by where they rank among the 30. A fan can't tell whether forcing turnovers on 15% of plays is good; "28th at forcing turnovers" says it. So lead with the rank, and add the number itself only when its size is the point: a near tie, a huge gap, a change over time, or shooting luck. That is the usual way, not a law. Say what the rank is for, and if it is in the middle (11th to 20th) call it average, never a strength or a hole.
- Copy numbers and ranks exactly as the evidence writes them ("29th", not "2nd-worst"). Do no arithmetic. Keep the unit: "33 free throws per 100 shots" is not a percent. One or two numbers a line.
- Call a team by its nickname ("the Spurs"), never by its city.
- Plain, everyday words. Say "shoots well" rather than stat names a fan would have to decode. "True shooting" is fine, and its percent is never "of its shots": free throws and threes are counted in.
- Whole numbers. No hype, no filler, no em dashes, no words like "key", "crucial", "will look to", "on paper", "swing". Never think out loud or correct yourself in the text.
- "refs" lists every id the line draws on, copied from the evidence. Not every team has every kind: use an [R-..] id only if you can see it there. A line whose facts are not in its refs gets deleted.

The shape, with an invented game:
{"verdict":{"text":"Fairview should win, and it isn't especially close. Dunmore's path is the offensive glass, because without Hale nobody on Fairview clears out big men.","refs":["PAPER","M1","I-FAI-1"]},
"season":[{"side":"away","text":"Good defense, no offense: 4th at stopping people and 27th at scoring, mostly because they never get to the line.","refs":["T-DUN"]},{"side":"home","text":"The offense is real, but the record flatters them. They have won far more close games than teams usually do.","refs":["T-FAI","R-FAI"]}],
"watch":[{"lead":"Hale's absence opens the glass","text":"He cleared out big men, and Dunmore is already 3rd at rebounding its own misses. Fairview was only 14th at stopping that with him.","refs":["I-FAI-1","M1"]}],
"players":[{"ref":"P1","text":"Getting to the rim more is what turned him around (31% of his shots, up from 22%), and Fairview is one of the worst teams at stopping that.","refs":["P1","L3"]}]}`;

/** A slow second reading of the draft (jobs_settings pregame_second = 1). The checker proves that facts are real, not that a reason leads to its conclusion: on Christmas about 14 of 49 lines were true and still made no sense. Each question below is a mistake from those reads. */
export const SECOND_NOTE = `## Second reading
Above is the evidence and a finished draft. You are the editor who didn't write it. Take each line on its own, slowly, and ask:
1. Which team or player does each fact belong to? A strength of one side must never be sold as the other side's hope.
2. Does the reason lead to the conclusion? Two true facts joined by "so", "but", "with" or "where" must bear on each other. A team's rank at drawing fouls says nothing about one player's scoring. If the link is missing, use a fact that has it, or keep only the fact that matters.
3. Is the route open? What a team is poor at, or what the other side is best at stopping, is not its way to win. "They need to shoot well" is true of anyone: name the kind of shot, and why it is there tonight.
4. Do two lines disagree, about who is better, who is out, or whether something will last?
5. Would a fan understand it on first reading? Spell out squeezed phrases: "3rd at its own misses" is "3rd at rebounding its own misses".
Fix only the lines that fail, with facts from the evidence and the ids they come from. Copy every other line and its refs unchanged. If nothing fails, return the draft as it is: finding nothing is a fine result. Return the whole JSON.`;

/** Daston, Dec 31 2026: "I don't want to fall into hot hand fallacy". Nobody is hot, cold or due, and makes forecast nothing. The checker drops such a line, and the page leaves it out of a read saved before the rule (src/livepre.ts). */
export const FORECAST = /\b(?:red|white|ice)?[- ]?(?:hot|cold)\b|\b(?:over)?due\b(?! to (?!cool|warm|fall|drop|rise|improve|fade|regress))|\b(?:cool|warm)(?:s|ed|ing)?(?: (?:off|down|up)|(?= *$|[.,;]))|\b(?:likely|should|will|may|might|could|bound|tends?) (?:to )?(?:cool|warm|fade|regress|(?:drift|swing|bounce|come|fall) back)\b|\bregress(?:es|ion)?\b|\bback (?:down )?to earth\b|\b(?:drift|swing)(?:s|ing)? back\b/i;

/* ---------- the checker: drops any line the evidence does not support ---------- */
const NUM = /[−+-]?\d+(?:\.\d+)?/g, ORD = /\b\d+(?:st|nd|rd|th)\b/gi;
const numsIn = (s: string) => new Set((s.replace(/,(?=\d{3})/g, "").replace(/76ers/gi, "Sixers").match(NUM) ?? []).map((x) => x.replace(/^[−+-]/, "")));
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const RULES: [RegExp, string][] = [
  [/\bno[:,] (?:it's|that's|\d)|\.\.\.|…|\b(?:wait|correction|scratch that|let me|to be precise|or rather|i mean)\b/i, "thinks out loud"],
  [/\bfair but not clear\b|\bremains to be seen\b|\bwill look to\b|\bcould go either way\b|\bshould be (?:a )?(?:fun|interesting|good)\b|\bkey (?:factor|matchup|storyline)\b|\bworth watching\b|\ball eyes\b|\bX-factor\b/i, "filler"],
  [/\bon[- ]off\b|\bon\/off\b|\bwith (?:him|her) (?:on|off) the (?:floor|court)\b|\bwhen he(?:'s| is) (?:on|off)\b/i, "on/off number"],
  [FORECAST, "calls someone hot, cold or due, or forecasts shooting from makes"],
  [/\bnoise on (?:a )?(?:few|small)|\bthrees weighted\b|\bseason numbers (?:do not|don't|miss)|\bpaper case\b|\bpossessions (?:have to )?go elsewhere\b|\bWHY HIM\b|\bfresh loss\b|\bon net rating\b|\breal choice\b|\bsame kind of thing\b/i, "copies a note"],
  [/\b[Ee]vidence\b|\b\p{Lu}\p{L}+ credits (?:him|them|her)\b|\brefs?\b|\b[Ll]ibrary\b|\b[Pp]odcasts?\b|\b(?:Gold|Expert)[- ]rated\b|\b[Aa]nalysts? (?:say|think|see|believe|are)\b|\[[A-Z]/u, "talks about its sources"],
  [/\b\d+(?:st|nd|rd|th)[- ](?:worst|lowest|weakest|poorest|from (?:the )?bottom)\b/i, "turned a rank around"],
];
export interface Line { text: string; refs: string[] }
export interface Checked {
  verdict: Line | null; season: (Line & { side: S })[]; watch: (Line & { lead: string; chip: string; call: string | null })[];
  players: (Line & { ref: string; name: string; call: string | null })[]; dropped: { where: string; text: string; why: string }[];
}
/** The verdict must match [PAPER]'s size of edge. Dec 25 2026: "not especially close" for a modest edge, lifted from the example. */
export function verdictProblem(text: string, p: Pack): string {
  const paper = p.items.find((i) => i.kind === "paper"); if (!paper) return "";
  if (/close to even|modest edge/.test(paper.text) && /(?:n't|not|never) (?:\w+ )?close\b|\b(?:clear|heavy|big|strong|huge) (?:favorite|edge)|\b(?:comfortabl[ey]|easily|handily)\b/i.test(text)) return `oversells the edge: the evidence says ${/close to even/.test(paper.text) ? "close to even" : "a modest edge"}`;
  return "";
}
/** Which side a phrase belongs to: the last team named in it. */
function sideNamed(text: string, p: Pack): S | null {
  let best = -1, side: S | null = null;
  for (const t of p.items) if (t.kind === "team" && t.side) {
    const full = t.text.split(":")[0], w = full.split(" "), city = w.slice(0, -1).join(" ");
    for (const n of [full, city, w[w.length - 1], t.id.replace(/^T-/, ""), ...(city === "Philadelphia" ? ["Philly", "Sixers"] : city === "Portland Trail" ? ["Portland"] : [])]) { const at = n ? text.lastIndexOf(n) : -1; if (at > best) { best = at; side = t.side; } }
  }
  return side;
}
/** Doubtful is not out. Dec 27 2026: the notes for Hawks at Spurs told the writer "Wembanyama is out" on one line and "doubtful" on another. */
export const moreShots = (name: string, avail: string | null | undefined) => `${lastName(name)} ${avail === "out" ? "is out, which leaves" : "is doubtful, which would leave"} more shots for him`;
/** The underdog's edge in words the writer can't turn around: "its edge in turnovers" was read as forcing them, when the edge was not losing the ball. */
export const edgeWords = (matchup: string) => matchup.replace(/^When \w+ has the ball: /, "").replace(/\. (?:Edge|Strength)[\s\S]*$/, "");
const HABITS: [RegExp, string][] = [
  [/offensive (?:glass|rebound)|second chance|own misses/i, "offensive rebounding"], [/forc\w+ (?:\w+ )?turnovers/i, "forcing turnovers"],
  [/(?:free.throw|foul|(?:getting|living) (?:to|at) the) line|free throws/i, "getting to the line"], [/protecting the ball|avoid\w+ turnovers|taking care of the ball/i, "avoiding turnovers"],
];
const rankAt = (team: PackItem | undefined, what: string) => Number(new RegExp(`${what} (\\d+)`).exec(team?.text ?? "")?.[1]);
/** Lines whose facts are true but whose reasoning is not. Each rule is a mistake from the first real reads, Dec 25 2026. */
export function reasonProblem(where: string, text: string, cited: PackItem[], p: Pack): string {
  const team = (s: S | null) => p.items.find((i) => i.kind === "team" && i.side === s), paper = p.items.find((i) => i.kind === "paper");
  if (where === "verdict" || where === "watch") for (const m of text.matchAll(/\b(?:path|route)\b[^.;]*/gi)) {
    const owner = sideNamed(text.slice(0, m.index), p) ?? (paper?.side ? (paper.side === "home" ? "away" : "home") : null); if (!owner) continue;
    const lead = /[^.;]*$/.exec(text.slice(0, m.index))![0], is = /^(.*)\bis (?:the|their|its|one)\b[^.;]*$/i.exec(lead)?.[1]; // "Towns at the line is the one route": what comes before is the route
    const path = (is ?? m[0].split(/:|, (?:against|where|while|with|and)\b/)[0]).split(/\bbut\b|\bthough\b|\bsince\b|\bbecause\b/)[0]; // what follows is the other team's side of it: "Indiana's route is the glass: Denver is 27th at its own misses" is not about Indiana's misses
    if (/\b(?:no|lacks? an?|without an?) (?:\w+ )?$/i.test(text.slice(0, m.index))) continue; // "Golden State has no clear route, so Minnesota would have to give the ball away": nothing is named as its path
    const own = path.replace(/\b(?:deny|limit|prevent|cut|stop|allow|give|giving)\w*\b[^,;.]{0,30}\bsecond chances?\b/gi, ""); // denying the other team second chances is defensive rebounding
    for (const o of p.out) if (o.side === owner && new RegExp(`${lastName(o.name)}'s absence|without ${lastName(o.name)}`).test(path)) return `makes a team's own missing player (${o.name}) its route to winning`;
    for (const [re, what] of HABITS) { const at = rankAt(team(owner), what); if (re.test(own) && at >= 21) return `names ${what} as a team's path, but it ranks ${ord(at)} at that`; }
  }
  // Dec 28 2026: "Boston's path to losing is its own three-point shooting, where Cleveland is 24th at limiting threes": the other side's weakness sold as the favorite's danger
  if (/\b(?:path|route|way) to (?:losing|lose|a loss|defeat|an upset loss)\b/i.test(text)) return "gives the favorite a way to lose: name what the underdog does well, or name no route";
  for (const part of text.split(/[.;]\s/)) if (/\b(?:of|than) (?:anyone|anybody|any team)\b/i.test(part) && (part.match(ORD) ?? []).some((o) => !/^(?:1st|30th)$/i.test(o))) return "says most or least of anyone about a rank that is neither 1st nor 30th";
  const absent = new Set(p.out.filter((o) => o.avail === "out" || o.avail === "doubtful").map((o) => lastName(o.name))), playing = new Set(p.people.map(lastName).filter((l) => !p.out.some((o) => lastName(o.name) === l)));
  const pair = /([\p{Lu}][\p{L}'-]+)(?:,? and |, )([\p{Lu}][\p{L}-]+)'s absence/u.exec(text); if (pair && absent.has(pair[2]) && playing.has(pair[1])) return `reads as if ${pair[1]} is out, but he is not`;
  if (/\broster change\b/i.test(text) && !cited.some((c) => /ROSTER CHANGE/.test(c.text))) return "calls something a roster change that is not one";
  if (/\bclose[- ]games?\b/i.test(text) && !cited.some((c) => /\bclose\b/i.test(c.text))) return "talks about close games with no evidence for it";
  if (cited.some((c) => c.kind === "matchup" && c.text.includes("Strength against strength")) && /(?<!\b(?:no|neither|nor|not|nobody|without an?)\b[^.;]{0,30})\b(?:edge|favou?rs)\b/i.test(text) && where === "watch") return "gives one side an edge where strength meets strength";
  if (where.startsWith("season")) {
    const t = team(where.endsWith("away") ? "away" : "home"), good = /\b(?:good|great|strong|elite|excellent) at\b(.*?)(?:\bbut\b|[.;]|$)/i.exec(text)?.[1] ?? "";
    for (const [re, what] of HABITS) { const at = rankAt(t, what); if (re.test(good) && at >= 13) return `calls a team good at ${what}, but it ranks ${ord(at)}`; }
    if (/\bno real (?:strength|edge)/i.test(text) && (text.match(ORD) ?? []).some((o) => parseInt(o) <= 10)) return "says there is no strength next to a top-ten rank";
  }
  return "";
}
/** Whether a line leaves open if he plays. */
const undecided = (text: string, last: string) => new RegExp(`${last}(?: \\w+\\.?)? (?:is|remains|listed as) (?:listed as )?(?:questionable|doubtful|uncertain|unclear|a question mark)\\b|\\bif ${last} (?:sits|plays|can't|cannot|misses|is out|is in|goes|returns)\\b|${last} sitting\\b|${last}'s status\\b`, "i").test(text);
/** Who is out and who is in doubt is printed by code above the points, from the newest report. A point that only repeats it wastes the reader's time (Daston, Dec 27 2026: the same injury stood in four places). */
const STATUS_ONLY = /\bESPN (?:has|hasn't|says|lists)\b|\bstatus is (?:still )?(?:un\w+|not known|up in the air)|\bno word\b/i;
export function checkRead(raw: any, p: Pack): Checked {
  const byId = new Map(p.items.map((i) => [i.id, i])), dropped: Checked["dropped"] = [];
  const clean = (t: unknown) => String(t ?? "").replace(/\s*[—–]\s*(?=\D)/g, ", ").replace(/\s+/g, " ").trim(), all = (x: any): string[] => [...new Set(((x?.refs ?? []) as unknown[]).map((r) => String(r).replace(/[[\]]/g, "")))];
  // One made-up id must not sink a line its real ids support: every number, rank and name is still checked against those. A line with only made-up ids is dropped.
  const refsOf = (x: any): string[] => { const ids = all(x), real = ids.filter((r) => byId.has(r)); return real.length ? real : ids; };
  const lasts = new Map<string, string[]>(); for (const n of p.people) lasts.set(lastName(n), [...(lasts.get(lastName(n)) ?? []), n]);
  const has = (text: string, w: string) => new RegExp(`(?<![\\p{L}])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}])`, "u").test(text);
  const speakers = new Map(p.items.filter((i) => i.kind === "take").map((i) => [lastName(i.speaker!), i])); let named = 0;
  const ok = (where: string, text: string, refs: string[], cap: number): boolean => {
    const why = (() => {
      if (!text) return "empty";
      if (!refs.length) return "no evidence cited";
      const bad = refs.filter((r) => !byId.has(r)); if (bad.length) return `unknown ref ${bad.join(",")}`;
      const cited = refs.map((r) => byId.get(r)!), pool = cited.map((c) => c.text).join(" "), low = pool.toLowerCase();
      const have = numsIn(pool), extra = [...numsIn(text)].filter((n) => !have.has(n)); if (extra.length) return `number not in cited evidence: ${extra.join(",")}`;
      const rank = (text.match(ORD) ?? []).find((o) => !low.includes(o.toLowerCase())); if (rank) return `rank not in cited evidence: ${rank}`;
      for (const [re, w] of RULES) if (re.test(text)) return w;
      // Dec 25 2026: a read called the Lakers poor at forcing turnovers. They were 3rd.
      if (cited.some((c) => c.kind === "matchup" && c.text.includes("Strength against strength")) && /(?<!\b(?:neither|not|no|nor|isn't|never)\b[^.;,]{0,20})\b(?:poor|weak\w*|bad|struggl\w+|hole|(?:forc\w+|creat\w+) few|only (?:average|middling))\b/i.test(text)) return "calls a top-five strength a weakness";
      for (const m of text.matchAll(/\b(up|down) from (\d+)/gi)) if (!low.includes(`${m[1].toLowerCase()} from ${m[2]}`)) return `direction not in evidence: ${m[0]}`;
      for (const [l, full] of lasts) if (has(text, l) && !cited.some((c) => has(c.text, l))) return `names ${full[0]} without citing him`;
      for (const o of p.out) {
        const l = lastName(o.name); if (o.avail === "out" || !has(text, l) || (lasts.get(l)?.length ?? 0) > 1) continue;
        if (new RegExp(`${l}(?: \\w+\\.?)? (?:is|remains) (?:out|sidelined)\\b|\\b(?:without|missing) ${l}\\b|\\b[Ww]ith ${l} (?:out|sidelined)\\b|${l}'s absence`).test(text) && !/\bif\b|\bcould\b|\bmight\b|\bmay\b|\b(?:games?|sample|went \d)\b/i.test(text)) return `calls ${o.name} out, but he is ${o.avail}`;
      }
      const settled = p.out.find((o) => o.avail === "out" && (lasts.get(lastName(o.name))?.length ?? 0) === 1 && undecided(text, lastName(o.name))); if (settled) return `treats ${settled.name} as undecided, but he is out`;
      for (const c of cited) if (c.kind === "take" && /OLDER THAN TWO WEEKS/.test(c.text) && !text.includes(c.date!)) return `uses ${c.id} without its date`;
      for (const [l, c] of speakers) if (has(text, l) && !lasts.has(l)) { if (c.tier !== 0) return `names ${c.speaker}, who is not Gold`; if (!refs.includes(c.id)) return `names ${c.speaker} without citing him`; if (named >= 1) return "names a second analyst"; named++; }
      for (const m of text.matchAll(/["“]([^"”]{4,})["”]/g)) { const qt = m[1].toLowerCase().replace(/\s+/g, " ").replace(/[.,;:!?]+$/, "").trim(); if (!cited.some((c) => c.kind === "take" && (c.quote ?? "").toLowerCase().includes(qt))) return "quote not found in cited take"; }
      const muddled = (where === "verdict" && verdictProblem(text, p)) || reasonProblem(where, text, cited, p); if (muddled) return muddled;
      if (words(text) > cap) return `too long: ${words(text)} words, limit ${cap}`;
      return "";
    })();
    if (why) dropped.push({ where, text, why });
    return !why;
  };
  const v = { text: clean(raw?.verdict?.text), refs: refsOf(raw?.verdict) }, verdict = ok("verdict", v.text, v.refs, 44) ? v : null;
  const season: Checked["season"] = [];
  for (const s of ["away", "home"] as const) { const x = (raw?.season ?? []).find((y: any) => y?.side === s); if (!x) { dropped.push({ where: `season ${s}`, text: "", why: "missing" }); continue; } const text = clean(x.text), refs = refsOf(x); if (ok(`season ${s}`, text, refs, 40)) season.push({ side: s, text, refs }); }
  const watch: Checked["watch"] = [], points = new Set<string>(), hurt = new Set<S>();
  for (const x of (raw?.watch ?? []).slice(0, 4)) {
    const lead = clean(x?.lead).replace(/[.:]+$/, ""), text = clean(x?.text), refs = refsOf(x); if (!ok("watch", `${lead}: ${text}`, refs, 48) || watch.length >= 3) continue;
    const cited = refs.map((r) => byId.get(r)!); if (cited.every((c) => c.kind === "player")) { dropped.push({ where: "watch", text: lead, why: "about one player, who has his own line" }); continue; }
    const main = cited.find((c) => c.chip) ?? cited[0], luck = cited.find((c) => c.kind === "luck");
    if (main.kind === "injury" && STATUS_ONLY.test(`${lead}. ${text}`)) { dropped.push({ where: "watch", text: `${lead}: ${text}`, why: "repeats the injury list: say only what changes on the court" }); continue; }
    if (main.kind === "injury" && main.side) { if (hurt.has(main.side)) { dropped.push({ where: "watch", text: lead, why: "a second injury point on the same team" }); continue; } hurt.add(main.side); }
    if (points.has(main.id)) { dropped.push({ where: "watch", text: lead, why: `second point on ${main.id}` }); continue; } points.add(main.id);
    watch.push({ lead, text, refs, chip: main.chip ?? (main.kind === "take" ? "On film" : main.kind === "player" ? "Player" : "Form"), call: main.kind === "luck" ? luck!.call ?? null : null });
  }
  const players: Checked["players"] = [];
  for (const x of raw?.players ?? []) {
    const it = byId.get(String(x?.ref ?? "").replace(/[[\]]/g, "")); if (it?.kind !== "player" || players.some((y) => y.ref === it.id)) continue;
    const text = clean(x.text), refs = [...new Set([it.id, ...refsOf(x)])];
    if (ok(`player ${it.name}`, text, refs, 38)) players.push({ ref: it.id, name: it.name!, text, refs, call: it.call && /\bthrees?\b|\bfrom deep\b|\bthree-point/i.test(text) ? it.call : null });
  }
  return { verdict, season, watch, players, dropped };
}
/** What the one repair try is told. Null = the read is whole. A dropped extra point is not worth a second call. */
export function repairNote(c: Checked, p: Pack): string | null {
  const cited = new Set([c.verdict, ...c.watch].flatMap((x) => x?.refs ?? [])), silent = p.items.filter((i) => i.must && !cited.has(i.id)); // a star who is newly out can't go unmentioned
  const need = [!c.verdict && "the verdict", ...(["away", "home"] as const).map((s) => !c.season.some((x) => x.side === s) && `the ${s} season line`), c.watch.length < 2 && "at least two watch points", c.players.length < Math.min(3, p.items.filter((i) => i.kind === "player").length) && "the player lines", ...silent.map((i) => `a watch point on ${i.name} being out [${i.id}]`)].filter(Boolean);
  return need.length ? `Your last draft was missing ${need.join(", ")} after the check.${c.dropped.length ? ` These lines were deleted:\n${c.dropped.map((d) => `- ${d.where}: "${d.text}" (${d.why})`).join("\n")}` : ""}\nWrite the whole JSON again with those fixed. Keep the other lines as they were, and never more than three watch points.` : null;
}
/** Two tries, best parts of each. */
export const mergeChecked = (a: Checked, b: Checked): Checked => ({ verdict: b.verdict ?? a.verdict, season: (["away", "home"] as const).flatMap((s) => b.season.find((x) => x.side === s) ?? a.season.find((x) => x.side === s) ?? []), watch: b.watch.length >= a.watch.length ? b.watch : a.watch, players: b.players.length >= a.players.length ? b.players : a.players, dropped: [...a.dropped, ...b.dropped] });
/** If the model never got a part right, code writes a plain one, so a read is never missing its verdict or a team. */
export function fillGaps(c: Checked, p: Pack, g: { away: PackSide; home: PackSide }): Checked {
  const paper = p.items.find((i) => i.kind === "paper"), side = (s: S) => p.items.find((i) => i.kind === "team" && i.side === s);
  const net = (t: string) => /net rating (\w+) of 30 \(([−+]?\d+)\), offense (\w+) \(\d+\), defense (\w+) \(\d+\)/.exec(t);
  return { ...c, verdict: c.verdict ?? (paper ? { text: paper.text.replace(/^On paper: /, "On paper, ").split(". ")[0] + ".", refs: [paper.id] } : null),
    season: (["away", "home"] as const).flatMap((s) => { const have = c.season.find((x) => x.side === s); if (have) return have; const t = side(s), m = t && net(t.text); return m ? { side: s, text: `${g[s].short} rank ${m[1]} in net rating (${m[2]}), ${m[3]} on offense and ${m[4]} on defense.`, refs: [t.id] } : []; }) };
}
