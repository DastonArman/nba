/**
 * Live game view ("Glance"): tonight's games list + one calm page per game.
 * Live data comes only from ESPN's keyless site API (the NBA's own CDN blocks cloud egress).
 * Season baselines come from the nba-stats D1 (PBPStats totals). The pregame read (src/livepre.ts) is built once, on the first open.
 * Nothing here runs on a schedule: opening a page is the only trigger.
 * Pure parsers/renderers are exported for scripts/live-test.ts.
 */
import { readable } from "./gameline";
import { NAME } from "./appicon";
import { playerHref, previewRow, teamHref } from "./links";
import { shortNames } from "./shortnames";
import { caught } from "./log";
import type { Env } from "./ingest";
import { back, emptyPage, esc, FIND, goRows, ME, nav, opens, page, teamDot } from "./ui";
import { LION_CSS, lionAsleep, lionHead, lionBall, lionMark } from "./lion";
import { livePart } from "./offline";
import { MOTION_CSS, MOTION_JS } from "./motion";
import { LEAD_SPAN, inksOf, nick, ROWS_CSS, wholeGame } from "./rows";
import { planHtml, readPlan, PLAN_CSS } from "./gameplan";
import { ideaFor, ideaLine, LINE_CSS } from "./weekidea";
import { COST_CSS, costRows } from "./injurycost";
import { STEP_CSS, stepLine } from "./pairpage";
import { readPairs, stepsUp } from "./pairs";
import { readNow } from "./teamsnow";
import { type Costs, BUILD_S, buildRead, freshenTick, whosOut, queuedReads, unwritten, queueRead, readParts, renderRead, storedRead, READ_CSS, type PreRead } from "./livepre";
import { shortHurt } from "./hurt";
import { PREVIEW_CSS, previewHtml } from "./previewpage";
import { readReport } from "./gamereport";
import { pageStory, type GameStory } from "./gamestory";
import { BEST_CSS, bestTonight, earlier } from "./bestfive";
import { STORIES_CSS, storiesMorning, storiesTonight, storyOf } from "./nightstories";
import { lastNight, nightResults, nightTitle, carryOver, storyRows, reasonRows, storyLast, storyNames, storyPlayers, storySources, STORY_CSS } from "./gamestoryview";
import { readMargin } from "./winchance";
import { tvChips } from "./watch";
import { COMEBACK, COMEBACK_CSS } from "./comeback";
import { dayLine, dayWord, heroHead, HOMETOP_CSS } from "./hometop";
import { EDGE_CSS } from "./charts";
import { placeSheet, seasonPlaces } from "./gamesheet";
import { BEFORE_CSS, beforeTip, menFor, pidsFor, readTired, type Tonight } from "./gamebefore";
import { starsThen, todaysStars } from "./stars";
import { readPeople } from "./statspage";
import { teamsTab, TEAMS_CSS } from "./gameteams";
import { SPLIT_CSS, withSplit } from "./leadsplit";
import { finalOf, finalPoster, markHtml, markSpots, momentRows, numInk } from "./finalgame";
import { madeOf, type GameMoment, type Made } from "./moments";
import { gameMen, MEN_CSS, MEN_JS, playersTab, type GameMen } from "./gamemen";
import { reasonList } from "./gamereasons";
import { FINAL_CSS, headSpace, SHEET_CSS, tabBar, tabPart, TABS_JS } from "./gametabs";
import { foulsSaid, halftime } from "./halftime";
import { readNorms, type Norms } from "./norms";
import { BREAKS_CSS, howOf, matchup, readBreaks, type GameHow, type SeasonBreaks } from "./breaks";
import { HURT_CARD_CSS, hurtTap, type HurtTap } from "./hurtcard";
import { heroColors } from "./playerart";
import { hurtOn } from "./hurtlist";
import { readStyles } from "./stylespage";
import { gameGroups, injuryNote, lit, LIST_CSS, LIST_JS, DUO_CSS, MARK_CSS, tipShort } from "./gamelist";
import { isOurs, outlooks, seenNow, todaysPicks, type Today } from "./picks";
import { ASK_BOX_CSS, ASK_BOX_JS, boxFor } from "./gameask";
import { askers } from "./account";
import { PERSON_JS } from "./chatui";
import { TAIL_JS } from "./lionlive";
import { saveTap, tapsOn } from "./taps";
import { ownerOf } from "./house";
import { getSetting } from "./jobs";
import { aheadOf, farAhead, pastNights, readAhead, readWeek, WEEK_CSS, type Ahead, type Week } from "./week";
import { nightWith } from "./nextgame";
import { finalLuck, modelGame, SHOT_MODEL, shotBeliefs } from "./luckmodel";
import { luckSwitch } from "./luckswitch";
import { rotationChart, rotationOf, ROT_CSS, ROT_JS, type Rotation } from "./rotation";
import { bigFact, boxFrom, luckScore, matchBox, topLines, parsePlays, who, whyNow, sources, LEAGUE_DEFAULT, type LuckScore, type Sources, type Why, type PlayerBase, type WhyBase, type TeamBase } from "./livewhy";

export const ESPN = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba";
const TTL_MS = 15_000; // two viewers polling every 20s still mean at most one ESPN fetch per 15s per isolate
const mem = new Map<string, { at: number; j: unknown }>();

export async function espnJson(url: string, fetcher: typeof fetch = fetch, now = Date.now()): Promise<any> {
  const hit = mem.get(url);
  if (hit && now - hit.at < TTL_MS) return hit.j;
  const r = await fetcher(url, { headers: { accept: "application/json" }, cf: { cacheTtl: 15, cacheEverything: true } } as RequestInit);
  if (!r.ok) throw new Error(`ESPN answered ${r.status}`);
  const j = await r.json();
  mem.set(url, { at: now, j });
  if (mem.size > 40) mem.delete(mem.keys().next().value as string);
  return j;
}

/* ---------- time helpers ---------- */
const etParts = (d: Date) => Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(d).map((p) => [p.type, p.value]));
/**
 * The day the site is on, in ET: it ends at 6 AM, never at midnight and never when the last game ends (Daston, Dec 29 2026: "I hate when after midnight stuff changes or after the last game ends it instantly goes to next day, we night owls lol").
 * 6 AM is ours: of the 128 questions they had asked by then, 45 came between 1 and 4 AM and none between 4 and 9.
 */
export function nightOf(now: Date): string {
  const p = etParts(new Date(now.getTime() - 6 * 3600_000));
  return `${p.year}${p.month}${p.day}`;
}
export function seasonOf(now: Date): string {
  const p = etParts(now), y = +p.year, m = +p.month;
  const start = m >= 8 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}
export const tipET = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }) + " ET";
const clockSecs = (c: string) => { const m = /^(\d+):(\d+)/.exec(c ?? ""); if (m) return +m[1] * 60 + +m[2]; const s = parseFloat(c); return Number.isFinite(s) ? s : 0; };
/** Share of regulation played (0-1), from period + clock. */
export function elapsedFrac(period: number, clock: string): number {
  if (!period) return 0;
  const rem = clockSecs(clock);
  const sec = period <= 4 ? (period - 1) * 720 + (720 - rem) : 2880 + (period - 5) * 300 + (300 - rem);
  return Math.max(0, Math.min(1, sec / 2880));
}
const ORD = (p: number) => (p <= 4 ? ["1st", "2nd", "3rd", "4th"][p - 1] ?? "" : p === 5 ? "OT" : `${p - 4}OT`);
const periodName = (p: number) => (p <= 4 ? `Q${p}` : p === 5 ? "OT" : `${p - 4}OT`);

/* ---------- scoreboard ---------- */
export interface Side { id: string; abbr: string; name: string; short: string; score: number; record: string; color: string; /** the second color, for two teams that look alike */ alt?: string }
export interface GameRow { id: string; state: "pre" | "in" | "post"; detail: string; start: string; away: Side; home: Side; tv: string[] }

function side(c: any): Side {
  const t = c?.team ?? {};
  const rec = (c?.records ?? c?.record ?? []).find((r: any) => (r.type ?? "total") === "total") ?? (c?.records ?? c?.record ?? [])[0];
  return { id: String(t.id ?? ""), abbr: String(t.abbreviation ?? "?"), name: String(t.displayName ?? t.name ?? "?"), short: String(t.shortDisplayName ?? t.name ?? t.abbreviation ?? "?"),
    score: parseInt(c?.score?.displayValue ?? c?.score ?? "0") || 0, record: String(rec?.summary ?? rec?.displayValue ?? ""), color: /^[0-9a-f]{6}$/i.test(t.color ?? "") ? "#" + t.color : "#6f6a5f", ...(/^[0-9a-f]{6}$/i.test(t.alternateColor ?? "") ? { alt: "#" + t.alternateColor } : {}) };
}
function tvOf(comp: any): string[] {
  const names = new Set<string>();
  for (const b of comp?.broadcasts ?? []) { for (const n of b.names ?? []) names.add(String(n)); if (b.media?.shortName) names.add(String(b.media.shortName)); }
  for (const g of comp?.geoBroadcasts ?? []) if (g?.media?.shortName) names.add(String(g.media.shortName));
  return [...names].filter((n) => n.trim()).slice(0, 6);
}
export function parseScoreboard(sb: any): GameRow[] {
  const out: GameRow[] = [];
  for (const e of sb?.events ?? []) {
    const comp = e.competitions?.[0]; if (!comp) continue;
    const cs = comp.competitors ?? [];
    const home = cs.find((c: any) => c.homeAway === "home"), away = cs.find((c: any) => c.homeAway === "away");
    if (!home || !away) continue;
    const st = comp.status ?? e.status ?? {};
    const state = st.type?.state === "in" ? "in" : st.type?.state === "post" ? "post" : "pre";
    out.push({ id: String(e.id), state, detail: String(st.type?.shortDetail ?? st.type?.detail ?? ""), start: String(e.date ?? comp.date ?? ""), away: side(away), home: side(home), tv: tvOf(comp) });
  }
  return out;
}
/* ---------- one game ---------- */
export interface PlayerLine { id: string; name: string; /** first and last name, for writers */ full: string; side: "home" | "away"; min: number; pts: number; reb: number; /** offensive rebounds, counted in `reb` too */ oreb: number; ast: number; stl: number; blk: number; to: number; pf: number; fgm: number; fga: number; tpm: number; tpa: number; ftm: number; fta: number; pm: number }
export interface Baseline { ppg: number; fg: number | null; tp: number | null; tpa: number; gp: number }
export interface Moment { side: "home" | "away"; html: string; pri: number; kind: string; who?: string }
/** ESPN's team line for one side, plus the makes and tries the four factors need. */
export interface TeamLine { fgm: number; fga: number; tpm: number; tpa: number; ftm: number; fta: number; oreb: number; dreb: number; ast: number; to: number; stl: number; blk: number; paint: number; /** ESPN's own fast-break points. Not shown: ours is `LiveGame.how` */ fast: number; offTo: number; pf: number; big: number }
export interface LiveGame {
  teams: { home: TeamLine; away: TeamLine } | null;
  points: Record<"home" | "away", Sources> | null;
  /** Second-chance points: scored after an offensive rebound, before the other team gets the ball. ESPN has no such number, so it is counted from the plays. */
  second: Record<"home" | "away", number> | null;
  /** Points from the half court, fast breaks and putbacks (src/breaks.ts). Null before tip, and when the plays don't add up to the score. */
  how: GameHow | null;
  /** Every basket of a finished game, for the moments that tell it (src/moments.ts). Missing on a report saved before version 27. */
  made?: Made[];
  /** The shooting luck-adjusted score (luckScore in src/livewhy.ts), now and at each break. Null until there is enough to say. */
  luck: (LuckScore & { breaks: { period: number; real: LuckScore; luck: LuckScore }[] }) | null;
  id: string; state: "pre" | "in" | "post"; detail: string; period: number; clock: string; start: string;
  away: Side; home: Side; tv: string[]; lines: { away: string[]; home: string[] };
  players: PlayerLine[]; wp: number[]; moments: Moment[];
  baseAsOf: string | null; fetchedAt: number;
  /** The read (src/livewhy.ts). Null when ESPN sends no usable play-by-play; the page then falls back to `moments`. */
  why: (Why & { asOf: string | null }) | null;
  /** Who was on the floor when (src/rotation.ts). Null before tip, and when the play list can't be trusted for it. */
  rot: Rotation | null;
}

const num = (s: unknown) => { const n = parseFloat(String(s ?? "")); return Number.isFinite(n) ? n : 0; };
/** A player as ESPN names him in full, and what everyone in this game is called on the page (src/shortnames.ts). */
const fullOf = (a: any) => String(a?.displayName ?? a?.shortName ?? "?");
const namesOf = (j: any) => shortNames((j?.boxscore?.players ?? []).flatMap((t: any) => t.statistics?.[0]?.athletes ?? []).map((x: any) => fullOf(x.athlete)));
export function parseBoxLines(j: any, homeId: string): PlayerLine[] {
  const out: PlayerLine[] = [], called = namesOf(j);
  for (const t of j?.boxscore?.players ?? []) {
    const st = t.statistics?.[0]; if (!st) continue;
    const labels: string[] = (st.labels ?? st.names ?? []).map((l: string) => String(l).toUpperCase());
    const ix = (l: string) => labels.indexOf(l);
    const s = String(t.team?.id) === homeId ? "home" : "away";
    for (const a of st.athletes ?? []) {
      const v: string[] = a.stats ?? []; if (!v.length || a.didNotPlay) continue;
      const pair = (l: string) => { const m = /^(\d+)-(\d+)$/.exec(v[ix(l)] ?? ""); return m ? [+m[1], +m[2]] : [0, 0]; };
      const [fgm, fga] = pair("FG"), [tpm, tpa] = pair("3PT"), [ftm, fta] = pair("FT");
      out.push({ id: String(a.athlete?.id ?? ""), name: called.get(fullOf(a.athlete))!, full: fullOf(a.athlete), side: s,
        min: num(v[ix("MIN")]), pts: num(v[ix("PTS")]), reb: num(v[ix("REB")]), oreb: num(v[ix("OREB")]), ast: num(v[ix("AST")]), stl: num(v[ix("STL")]), blk: num(v[ix("BLK")]), to: num(v[ix("TO")]), pf: num(v[ix("PF")]),
        fgm, fga, tpm, tpa, ftm, fta, pm: num(String(v[ix("+/-")] ?? "0").replace("+", "")) });
    }
  }
  return out;
}

export function parseTeamLines(j: any, homeId: string): LiveGame["teams"] {
  const out: Partial<Record<"home" | "away", TeamLine>> = {};
  for (const t of j?.boxscore?.teams ?? []) {
    const m = new Map<string, string>((t.statistics ?? []).map((x: any) => [String(x.name), String(x.displayValue ?? "")])), n = (k: string) => num(m.get(k));
    const pair = (k: string) => { const x = /^(\d+)-(\d+)$/.exec(m.get(k) ?? ""); return x ? [+x[1], +x[2]] : null; };
    const fg = pair("fieldGoalsMade-fieldGoalsAttempted"), tp = pair("threePointFieldGoalsMade-threePointFieldGoalsAttempted"), ft = pair("freeThrowsMade-freeThrowsAttempted");
    if (!fg || !tp || !ft || !fg[1]) continue;
    out[String(t.team?.id) === homeId ? "home" : "away"] = { fgm: fg[0], fga: fg[1], tpm: tp[0], tpa: tp[1], ftm: ft[0], fta: ft[1], oreb: n("offensiveRebounds"), dreb: n("defensiveRebounds"), ast: n("assists"), to: m.has("totalTurnovers") ? n("totalTurnovers") : n("turnovers"), stl: n("steals"), blk: n("blocks"), paint: n("pointsInPaint"), fast: n("fastBreakPoints"), offTo: n("turnoverPoints"), pf: n("fouls"), big: n("largestLead") };
  }
  if (!out.home || !out.away) return null;
  [out.home.offTo, out.away.offTo] = [out.away.offTo, out.home.offTo]; // ESPN's "turnoverPoints" is what a team gave up off its own turnovers
  return out as { home: TeamLine; away: TeamLine };
}

interface Play { team: string; pts: number; period: number; clock: string; home: number; away: number }
function scoringPlays(j: any): Play[] {
  return (j?.plays ?? []).filter((p: any) => p.scoringPlay && num(p.scoreValue) > 0).map((p: any) => ({
    team: String(p.team?.id ?? ""), pts: num(p.scoreValue), period: num(p.period?.number), clock: String(p.clock?.displayValue ?? ""), home: num(p.homeScore), away: num(p.awayScore) }));
}
const pct = (m: number, a: number) => (a ? Math.round((100 * m) / a) : 0);
const at = (p: Play) => `${periodName(p.period)} ${p.clock}`;

/** Rule-picked moments, no AI. Returns at most 3, best first, max 2 of one kind, one per player. */
export function pickMoments(g: { state: string; period: number; clock: string; home: Side; away: Side }, plays: Play[], players: PlayerLine[], base: Map<string, Baseline>): Moment[] {
  const out: Moment[] = [];
  const sideOf = (team: string): "home" | "away" => (team === g.home.id ? "home" : "away");
  const abbr = (s: "home" | "away") => esc(g[s].abbr);
  const live = g.state === "in";
  // 1. runs: unanswered (7+), else a lopsided stretch (lead team 10+ more, other team at most a third)
  if (live && plays.length) {
    const last = plays[plays.length - 1].team;
    let run = 0, i = plays.length - 1;
    for (; i >= 0 && plays[i].team === last; i--) run += plays[i].pts;
    if (run >= 7) out.push({ side: sideOf(last), kind: "run", pri: 100, html: `${abbr(sideOf(last))} on a <b>${run}-0 run</b> since ${at(plays[i + 1])}` });
    else {
      let best: { a: number; b: number; team: string; from: Play } | null = null;
      for (let k = 3; k <= Math.min(24, plays.length); k++) {
        const w = plays.slice(-k);
        const sums = new Map<string, number>(); for (const p of w) sums.set(p.team, (sums.get(p.team) ?? 0) + p.pts);
        const [lt, la] = [...sums.entries()].sort((x, y) => y[1] - x[1])[0];
        const lb = [...sums.entries()].filter(([tt]) => tt !== lt).reduce((s, [, v]) => s + v, 0);
        if (la - lb >= 10 && lb * 3 <= la && (!best || la - lb > best.a - best.b)) best = { a: la, b: lb, team: lt, from: w[0] };
      }
      if (best) out.push({ side: sideOf(best.team), kind: "run", pri: 95, html: `${abbr(sideOf(best.team))} on a <b>${best.a}-${best.b} run</b> since ${at(best.from)}` });
    }
  }
  // 2. blown leads / comebacks
  if (plays.length) {
    let maxH = 0, maxA = 0;
    for (const p of plays) { maxH = Math.max(maxH, p.home - p.away); maxA = Math.max(maxA, p.away - p.home); }
    const cur = g.home.score - g.away.score;
    for (const [s, L, m] of [["home", maxH, cur], ["away", maxA, -cur]] as const) {
      if (L >= 12 && m <= L - 10) {
        const now = m > 0 ? `now up ${m}` : m === 0 ? "now tied" : live ? `now down ${-m}` : `lost by ${-m}`;
        out.push({ side: s, kind: "swing", pri: 90, html: `${abbr(s)} led by <b>${L}</b>, ${now}` });
      }
    }
  }
  const frac = elapsedFrac(g.period, g.clock);
  for (const p of players) {
    const b = base.get(p.id), who = esc(p.name);
    // 3. big scoring night vs season
    if (b && b.gp >= 5) {
      if (live && frac >= 0.3 && p.pts >= 12) {
        const pace = Math.round(p.pts / frac);
        if (pace >= b.ppg + 8) out.push({ side: p.side, who: p.id, kind: "scoring", pri: 80, html: `${who} <b>${p.pts} pts</b>, on pace for ${pace} (season ${Math.round(b.ppg)})` });
      } else if (!live && p.pts >= b.ppg + 10 && p.pts >= 20) out.push({ side: p.side, who: p.id, kind: "scoring", pri: 80, html: `${who} <b>${p.pts} pts</b> (season ${Math.round(b.ppg)})` });
    }
    // 4. hot from three
    if (p.tpm >= 3 && p.tpa >= 4) {
      const gp = pct(p.tpm, p.tpa);
      if (b?.tp != null && b.tpa >= 20 && gp - b.tp >= 25) out.push({ side: p.side, who: p.id, kind: "hot", pri: 70 + p.tpm, html: `${who} <b class="hot">${p.tpm}-${p.tpa} from 3</b>, season ${b.tp}%` });
      else if (!b?.tp && p.tpm >= 5) out.push({ side: p.side, who: p.id, kind: "hot", pri: 70 + p.tpm, html: `${who} <b class="hot">${p.tpm}-${p.tpa} from 3</b>` });
    }
    // 5. foul trouble (live only)
    const limit = g.period <= 1 ? 2 : g.period === 2 ? 3 : g.period === 3 ? 4 : 5;
    if (live && p.pf >= limit) out.push({ side: p.side, who: p.id, kind: "fouls", pri: 60 + p.pf, html: `${who} <b>${p.pf} fouls</b> in ${periodName(g.period)}` });
    // 6. cold shooting
    if (p.fga >= 8 && p.fgm / p.fga <= 0.25) out.push({ side: p.side, who: p.id, kind: "cold", pri: 50 + p.fga, html: `${who} <b>${p.fgm}-${p.fga} FG</b>${b?.fg != null ? `, season ${b.fg}%` : ""}` });
  }
  out.sort((a, b) => b.pri - a.pri);
  const kinds = new Map<string, number>(), pick: Moment[] = [];
  const used = new Set<string>();
  for (const m of out) { const n = kinds.get(m.kind) ?? 0; if (n >= 2 || (m.who && used.has(m.who))) continue; if (m.who) used.add(m.who); kinds.set(m.kind, n + 1); pick.push(m); if (pick.length === 3) break; }
  return pick;
}

/** The ten ESPN marks as starters, by player id. */
export const startersOf = (j: any) => new Set<string>((j?.boxscore?.players ?? []).flatMap((t: any) => (t.statistics?.[0]?.athletes ?? []).filter((a: any) => a.starter).map((a: any) => String(a.athlete?.id))));

export function parseSummary(j: any, base: Map<string, Baseline>, fetchedAt = Date.now(), whyBase: WhyBase = emptyBase()): LiveGame {
  const comp = j?.header?.competitions?.[0];
  if (!comp) throw new Error("ESPN summary has no header");
  const cs = comp.competitors ?? [];
  const hc = cs.find((c: any) => c.homeAway === "home"), ac = cs.find((c: any) => c.homeAway === "away");
  if (!hc || !ac) throw new Error("ESPN summary has no home/away teams");
  const home = side(hc), away = side(ac);
  const st = comp.status ?? {};
  const state: LiveGame["state"] = st.type?.state === "in" ? "in" : st.type?.state === "post" ? "post" : "pre";
  const period = num(st.period), brk = /HALFTIME|END_PERIOD/.test(String(st.type?.name ?? ""));
  const clock = brk ? "0.0" : String(st.displayClock ?? ""); // ESPN can leave "0.1" on the clock all through halftime, which held back the halftime read
  const players = state === "pre" ? [] : parseBoxLines(j, home.id);
  const wp = (j?.winprobability ?? []).map((w: any) => num(w.homeWinPercentage)).filter((x: number) => x >= 0 && x <= 1);
  const g = { state, period, clock, home, away };
  const names = new Map<string, string>(), called = namesOf(j);
  for (const t of j?.boxscore?.players ?? []) for (const a of t.statistics?.[0]?.athletes ?? []) if (a.athlete?.id) names.set(String(a.athlete.id), called.get(fullOf(a.athlete))!);
  const evs = state === "pre" ? [] : parsePlays(j, home.id), le = evs[evs.length - 1];
  const matched = evs.length && players.some((p) => p.fga > 0) ? matchBox(evs, players) : null, counted = matched && (state === "post" || matched.off <= 8) ? matched.evs : evs; // during a game a box score far from the plays is stuck, not right
  // the plays can trail the score box by a basket, so a live read always takes the score the page shows: it once said "Tied" beside 105-102
  const teams = state === "pre" ? null : parseTeamLines(j, home.id), offTo = teams && teams.home.offTo + teams.away.offTo > 0 ? { home: teams.home.offTo, away: teams.away.offTo } : undefined;
  const now = { home: home.score, away: away.score }, sb = whyBase.shots, model = sb?.known && le ? modelGame(j, sb.known, { home: home.id, away: away.id, season: seasonOf(new Date(comp.date)), tip: String(comp.date) }) : null;
  const adj = (state === "post" && sb?.final) || (model && model(now, undefined, state === "in" ? { period: period || le!.period, left: period ? clockSecs(clock) : clockSecs(le!.clock) } : undefined)) || null;
  const why = state === "pre" || !le ? null : whyNow({ luck: adj ?? undefined, lines: players, state, period: period || le.period, clock: period ? clock : le.clock, home: { ...home, score: state === "in" || counted !== evs ? home.score : le.home }, away: { ...away, score: state === "in" || counted !== evs ? away.score : le.away }, names, wp: (j?.winprobability ?? []).map((w: any) => ({ id: String(w.playId ?? ""), p: num(w.homeWinPercentage) })), evs, counted, offTo, base: whyBase });
  // same leader, one basket apart: the headline follows the score box above it
  const box = home.score - away.score, last = why ? why.diff[why.diff.length - 1].y : 0; if (why && box && Math.sign(box) === Math.sign(last) && Math.abs(box - last) <= 4) why.verdict = why.verdict.replace(/\bby \d+/, `by ${Math.abs(box)}`);
  const enough = le && (state === "post" || le.t >= 360) && why, luck: LiveGame["luck"] = enough ? { ...(adj ?? luckScore(boxFrom(counted), whyBase, now)), breaks: adj && !model ? [] : Array.from({ length: le.period - 1 }, (_, i) => { const past = evs.filter((e) => e.period <= i + 1), end = past[past.length - 1], real = { home: end?.home ?? 0, away: end?.away ?? 0 }; return { period: i + 1, real, luck: model ? model(real, i + 1) : luckScore(boxFrom(past), whyBase, real) }; }) } : null;
  return {
    luck, teams, points: evs.length ? sources(counted) : null, second: evs.length ? boxFrom(counted).second : null, why, id: String(j?.header?.id ?? ""), state, detail: String(st.type?.shortDetail ?? st.type?.detail ?? ""), period, clock, start: String(comp.date ?? ""),
    home, away, tv: tvOf(comp), lines: { home: (hc.linescores ?? []).map((l: any) => String(l.displayValue ?? l.value ?? "")), away: (ac.linescores ?? []).map((l: any) => String(l.displayValue ?? l.value ?? "")) },
    players, wp, moments: state === "pre" ? [] : pickMoments(g, scoringPlays(j), players, base), baseAsOf: null, fetchedAt,
    how: howOf(j, home, away, teams), ...(state === "post" ? { made: madeOf(j) } : {}), rot: state === "pre" ? null : rotationOf(evs, players, startersOf(j)),
  };
}

const emptyBase = (): WhyBase => ({ players: new Map(), teams: new Map(), league: LEAGUE_DEFAULT });
/** A player's season shooting as the older "moments" rules read it. */
export function lineOf(p: PlayerBase): Baseline {
  const fgm = p.three.m + p.rim.m + p.mid.m, fga = p.three.a + p.rim.a + p.mid.a;
  return { ppg: p.ppg, fg: fga >= 40 ? pct(fgm, fga) : null, tp: p.three.a >= 20 ? pct(p.three.m, p.three.a) : null, tpa: p.three.a, gp: p.gp };
}
/** Season per-game baselines from nba-stats (PBPStats totals), keyed by ESPN athlete id. */
export async function baselines(db: D1Database | undefined, espnIds: string[], season: string): Promise<{ map: Map<string, Baseline>; asOf: string | null; why: WhyBase }> {
  const map = new Map<string, Baseline>(), why = emptyBase(); if (!db || !espnIds.length) return { map, asOf: null, why };
  const rows = (await db.prepare(`SELECT p.espn_id, l.vals, s.source_as_of FROM players p
    JOIN stat_latest l ON l.entity_id = p.player_id AND l.entity_kind = 'player' AND l.source = 'pbpstats' AND l.dataset = 'totals' AND l.phase = 'regular' AND l.split = 'player' AND l.season = ?
    JOIN snapshots s ON s.snapshot_id = l.snapshot_id WHERE p.espn_id IN (SELECT value FROM json_each(?))`).bind(season, JSON.stringify(espnIds)).all<{ espn_id: string; vals: string; source_as_of: string }>()).results;
  let asOf: string | null = null;
  for (const r of rows) {
    const v = JSON.parse(r.vals) as Record<string, number>, gp = v.GamesPlayed ?? 0;
    if (!gp) continue;
    if (!asOf || r.source_as_of > asOf) asOf = r.source_as_of;
    const n = (k: string) => v[k] ?? 0;
    why.players.set(String(r.espn_id), { three: { m: n("FG3M"), a: n("FG3A") }, rim: { m: n("AtRimFGM"), a: n("AtRimFGA") }, mid: { m: n("ShortMidRangeFGM") + n("LongMidRangeFGM"), a: n("ShortMidRangeFGA") + n("LongMidRangeFGA") }, ft: { m: n("FtPoints"), a: n("FTA") }, ppg: n("Points") / gp, mpg: n("Minutes") / gp, gp });
    map.set(String(r.espn_id), lineOf(why.players.get(String(r.espn_id))!));
  }
  // team habits per game + league shooting by zone, all 30 teams
  const tt = (await db.prepare("SELECT t.espn_id, l.vals FROM stat_latest l JOIN teams t ON t.team_id = l.entity_id WHERE l.source='pbpstats' AND l.dataset='team_totals' AND l.season=? AND l.phase='regular' AND l.split='team' AND l.entity_kind='team'").bind(season).all<{ espn_id: string; vals: string }>()).results;
  const L: Record<string, number> = {};
  for (const r of tt) {
    const v = JSON.parse(r.vals) as Record<string, number>, gp = v.GamesPlayed ?? 0; if (!gp) continue;
    for (const k in v) L[k] = (L[k] ?? 0) + v[k];
    why.teams.set(String(r.espn_id), { to: (v.Turnovers ?? 0) / gp, fta: (v.FTA ?? 0) / gp, gp } satisfies TeamBase);
  }
  const share = (m: number, a: number, d: number) => (a > 500 ? m / a : d), D = LEAGUE_DEFAULT;
  why.league = { three: share(L.FG3M, L.FG3A, D.three), rim: share(L.AtRimFGM, L.AtRimFGA, D.rim), mid: share(L.ShortMidRangeFGM + L.LongMidRangeFGM, L.ShortMidRangeFGA + L.LongMidRangeFGA, D.mid), ft: share(L.FtPoints, L.FTA, D.ft) };
  return { map, asOf, why };
}
const baseCache = new Map<string, { at: number; v: Awaited<ReturnType<typeof baselines>> }>();

/** Season shooting and minutes of everyone in a game that loadGame has just read, by ESPN id. */
export const seasonLines = (id: string): Map<string, PlayerBase> => baseCache.get(id)?.v.why.players ?? new Map();

/** ESPN ids of everyone in a game's box score. */
export const idsIn = (j: any): string[] => (j?.boxscore?.players ?? []).flatMap((t: any) => (t.statistics?.[0]?.athletes ?? []).map((a: any) => String(a.athlete?.id ?? ""))).filter(Boolean);
/** The shot model's side of one game; undefined while it is switched off, or when it can't be read (the page then shows the simple score). */
export async function shotBase(db: D1Database | undefined, j: any, on = SHOT_MODEL): Promise<WhyBase["shots"]> {
  const c = j?.header?.competitions?.[0], team = (s: string) => String((c?.competitors ?? []).find((t: any) => t.homeAway === s)?.team?.id ?? "");
  if (!on || !db || !c?.date) return undefined;
  try {
    const [known, final] = await Promise.all([shotBeliefs(db, idsIn(j), team("home"), team("away")), finalLuck(db, String(j.header.id ?? ""))]);
    return known || final ? { known, final } : undefined;
  } catch (e) { console.warn("shot model not read:", e); return undefined; }
}
export async function loadGame(env: Env, id: string, fetcher: typeof fetch = fetch, now = new Date()): Promise<LiveGame> {
  const j = await espnJson(`${ESPN}/summary?event=${encodeURIComponent(id)}`, fetcher, now.getTime());
  const ids = idsIn(j);
  let b = baseCache.get(id);
  if (!b || now.getTime() - b.at > 600_000 || b.v.map.size === 0) {
    b = { at: now.getTime(), v: await baselines(env.STATS_DB, ids, seasonOf(now)).then(async (v) => { v.why.shots = await shotBase(env.STATS_DB, j); return v; }).catch(() => ({ map: new Map<string, Baseline>(), asOf: null, why: emptyBase() })) };
    baseCache.set(id, b);
  }
  const g = parseSummary(j, b.v.map, now.getTime(), b.v.why);
  g.baseAsOf = b.v.asOf;
  return (await luckSwitch(env, [g]))[0];
}

export function trimQuote(t: string, max = 260): string {
  const s = t.replace(/\s+/g, " ").trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max), end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
  return (end > 80 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, "")) + " …";
}
/* ---------- rendering ---------- */
export const LIVE_CSS = `${ROWS_CSS}${ROT_CSS}${BREAKS_CSS}${SHEET_CSS}${FINAL_CSS}${EDGE_CSS}${TEAMS_CSS}${MEN_CSS}${SPLIT_CSS}${BEFORE_CSS}
${LION_CSS}
${MOTION_CSS}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px;min-height:44px;margin-bottom:6px}.top h1{margin:0}.top span{color:var(--mut);font-size:16px;white-space:nowrap}
.gh{all:unset;display:flex;align-items:center;min-height:44px;margin-top:14px;font-size:18px;font-weight:600;letter-spacing:-.01em;cursor:pointer}.gh:focus-visible{outline:3px solid #2f6bff}h2.gh{cursor:default}
.nx{display:flex;align-items:center;justify-content:space-between;gap:18px;padding:12px 0;border-top:1px solid var(--line);text-decoration:none}.gh+template+.nx,.gh+.nx{border-top:0}
.whys{margin:0;padding:0;list-style:none}.whys li{padding:10px 0;border-top:1px solid var(--line);font-size:16px;line-height:1.4;color:var(--body)}.whys li:first-child{border:0;padding-top:0}.whys b{display:block;color:var(--fg);font-weight:600}
.sc{position:sticky;top:env(safe-area-inset-top);z-index:4;background:#fff;display:flex;align-items:center;margin:-16px -18px 0;padding:6px 18px 6px 6px;min-height:62px}.sc .back{margin:0;flex:none}.sr{flex:1;min-width:0;display:flex;align-items:center;justify-content:space-between;gap:6px}.tm{display:flex;align-items:center;gap:7px;min-height:44px;font-weight:600;font-size:16px;white-space:nowrap;text-decoration:none}.tm:active,a.pl:active{opacity:.55}.tm small{color:var(--mut);font-weight:400;font-size:14px}.sr strong{font-size:36px;font-weight:700;letter-spacing:-.045em;line-height:1.1}.clk{font-size:14px;line-height:1.25;color:var(--mut);text-align:center;min-width:36px}.sr.tight{gap:4px}.tight .tm{font-size:14px;gap:5px;letter-spacing:-.01em}.tight strong{font-size:28px}@media(max-width:350px){.tight .tm{font-size:14px;gap:3px}.tight strong{font-size:22px}.tight .clk{min-width:0;font-size:14px}}.clk b{display:block;font-weight:500;white-space:nowrap}
.pre0 .tm{display:block;line-height:1.3}.pre0 .tm small{display:block}.pre0 .tm:last-child{text-align:right}.pre0 .clk b{color:var(--fg);font-size:18px;font-weight:600}

.sec{font-size:22px;font-weight:700;letter-spacing:-.02em;margin:32px 0 8px}
.nb{white-space:nowrap}.wh0{margin-top:22px}.vb{margin:24px 0 0}.vd{font-size:28px;font-weight:700;line-height:1.15;letter-spacing:-.03em;margin:0;text-wrap:pretty}.vb .dk{font-size:18px;line-height:1.42;color:var(--body);margin:9px 0 0}.vb .dk b{color:var(--fg);font-weight:600}.vb .nt{font-size:16px;color:var(--mut);margin:9px 0 0}
.why table{font-size:16px}.why tr{display:block;border-top:1px solid var(--line);padding:13px 0}.why td{display:block;padding:0;border:0;line-height:1.42;color:var(--body)}.why td b{color:var(--fg);font-weight:600}.why td.k{color:var(--mut);font-size:14px;margin-bottom:2px}.why td.k:empty{display:none}.why td.k em{font-style:normal;background:var(--pale);color:var(--fg);font-weight:600;padding:1px 6px;border-radius:4px;margin-left:7px;white-space:nowrap}
.why tr.g{border:0;padding:18px 0 4px}.why tr.g:first-child{padding-top:4px}.why tr.g th{padding:0;border:0;font-size:18px;font-weight:700;color:var(--fg)}.why tr.g+tr{border-top:0;padding-top:6px}.why td.none{color:var(--mut)}
.gc{margin:0}.gc.soon{min-height:355px;border-radius:12px;display:grid;place-items:center;text-align:center;color:var(--mut);font-size:16px}@media(max-width:350px){.gc .ct{font-size:16px}}
.cv+.cv{margin-top:26px}
.ct{font-size:18px;font-weight:700;letter-spacing:-.015em;line-height:1.3;margin:0 0 10px;min-height:23px;font-variant-numeric:tabular-nums}
.wpb,.wp{border-radius:12px}.wpb{position:relative;background:var(--pale);touch-action:pan-y;cursor:ew-resize;user-select:none;-webkit-user-select:none;}.wp{display:block;width:100%}.wpb .an{position:absolute;transform:translateX(-50%);font-size:14px;font-weight:500;color:var(--mut);line-height:16px;white-space:nowrap}.wpb .sd{transform:none;padding-left:12px;font-weight:600}
.wpb .tn{position:absolute;right:8px;transform:translateY(-50%);font-size:14px;line-height:12px;color:var(--mut)}.wpb .an,.wpb .tn{transition:opacity .15s}.wpb.on .an,.wpb.on .tn{opacity:0}
.cur{position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;background:var(--fg);box-shadow:0 0 0 1px #fff;display:none;pointer-events:none}.on .cur{display:block}.cv+.cv .cur span{display:none}.cur span{position:absolute;top:4px;left:0;background:var(--fg);color:#fff;font-size:14px;font-weight:600;line-height:20px;padding:3px 8px;border-radius:6px;white-space:nowrap}
.qt4{position:relative;height:22px;font-size:14px;line-height:22px;color:var(--mut)}.qt4 span{position:absolute;white-space:nowrap;transform:translateX(-50%)}
.lab{font-size:16px;font-weight:600;margin-bottom:4px}
.pl{display:flex;align-items:center;gap:10px;text-decoration:none;padding:10px 0;border-top:1px solid var(--line)}.pl:first-child{border-top:0}.pl>span{flex:1;min-width:0;line-height:1.3}.pl>span b{font-weight:600}.pl small{display:block;color:var(--mut);font-size:16px}.pl strong{font-size:28px;letter-spacing:-.03em;line-height:1}.pl strong small{display:inline;font-size:16px;font-weight:500;letter-spacing:0;margin-left:4px}
.full{white-space:nowrap}.full td:first-child,.full th:first-child{text-align:left}.full td,.full th{box-sizing:border-box;height:44px;padding:0 7px;font-size:16px;text-align:right;font-variant-numeric:tabular-nums}.full tr:first-child>*{height:32px;font-size:14px;border:0}.full td.b{font-weight:700}.boxh{all:unset;box-sizing:border-box;cursor:pointer;padding:12px 7px;margin:-12px -7px;touch-action:manipulation}.boxh:active,.ct[data-sheet]:active{opacity:.55}.boxh:focus-visible{outline:2px solid var(--fg);outline-offset:-2px}.ct[data-sheet]{display:block;cursor:pointer}
/* the names stand beside the part that slides, never on top of it (his words on the season table: "Fix the UI scrolling overlapping issues") */
.pbx{display:flex}.pbn{flex:none;max-width:44%;padding-top:32px;margin-right:6px}.pbn a{display:flex;align-items:center;box-sizing:border-box;height:44px;border-top:1px solid var(--line);font-size:16px;line-height:1.15;font-weight:600;color:var(--fg);text-decoration:none}.pbs{flex:1;min-width:0;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none;-webkit-mask:linear-gradient(270deg,transparent,#000 22px);mask:linear-gradient(270deg,transparent,#000 22px)}.pbs::-webkit-scrollbar{display:none}.pbs table{width:auto;min-width:100%}.pbs td:last-child,.pbs tr:first-child th:last-child{padding-right:24px}.pbs tr>:first-child{padding:0;width:0;max-width:0}.pbs th span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.err{background:var(--pale);border-radius:14px;padding:14px 16px;margin-top:12px}
details.more{border-top:1px solid var(--line)}details.more:last-of-type{border-bottom:1px solid var(--line)}details.more>summary{cursor:pointer;font-weight:600;font-size:18px;min-height:56px;list-style:none;display:flex;align-items:center;justify-content:space-between}.gm>.gc~details.more:first-of-type{margin-top:28px}
details.more>summary::-webkit-details-marker{display:none}details.more>summary:after{content:"";width:9px;height:9px;border:solid var(--mut);border-width:0 2.2px 2.2px 0;transform:rotate(45deg);margin:-5px 5px 0 0;transition:transform .2s}details.more[open]>summary:after{transform:rotate(225deg);margin-top:5px}
details.more>.inner{padding:0 0 18px}
@media(max-width:350px){.tm{font-size:14px;gap:5px}.tm .t{display:none}.sr strong{font-size:28px}.vd{font-size:28px}}
`;

const ago = (ms: number) => `<span class="ago" data-at="${ms}">just now</span>`;

/**
 * The game as one drawn line, x = the whole game's clock, the visitors above and home below, in the color of whoever is ahead (his pick, Dec 27).
 * "margin" = score margin, basket by basket: the quarter-by-quarter story. "wp" = ESPN's win chance. Labels sit on the biggest runs.
 * `second` = the graph under another one on the same clock: the runs and the quarters are already named above it.
 */
function chartBox(g: LiveGame, view: "margin" | "wp", bands: { from: number; to: number }[], H: number, second = false, /** numbered on the line of a finished game; they take the place of the runs, the scale and the ball */ marks: GameMoment[] = []): string {
  const w = g.why, md = w && w.diff.length > 2 ? w.diff : null; if (view === "margin" ? !md : g.wp.length < 2) return "";
  const M = view === "margin", W = 300, IN = 0.955, ink = inksOf(g), ln = M ? md!.map((q) => ({ x: q.x, y: -q.y })) : w && w.line.length > 1 ? w.line.map((q) => ({ x: q.x, y: 1 - q.p })) : null; // from here up is the visitors
  const end = (ln ? wholeGame(ln[ln.length - 1].x) : 1) / IN; // the line stops short of the edge, so its end can be seen
  // margin: each side gets the same 20 points as the lists, so a game keeps its shape when it opens, and more only when a lead passed that, plus a little air; win chance is always 0 to 100
  const up = M ? Math.max(LEAD_SPAN, ...ln!.map((q) => q.y)) * 1.15 : 1.05, dn = M ? Math.max(LEAD_SPAN, ...ln!.map((q) => -q.y)) * 1.15 : 0.05;
  const hi = M ? Math.max(up, dn / 4) : up, lo = M ? Math.max(dn, up / 4) : dn, yOf = (v: number) => ((hi - v) / (hi + lo)) * H, mid = yOf(M ? 0 : 0.5);
  const xy: [number, number][] = [];
  if (!ln) g.wp.forEach((v, i) => xy.push([(i / (g.wp.length - 1)) * W * IN, yOf(1 - v)]));
  else for (const q of ln) { const x = (q.x / end) * W; if (M && xy.length) xy.push([x, xy[xy.length - 1][1]]); xy.push([x, yOf(q.y)]); } // a margin holds until the next basket
  const pts = xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" "), area = `${xy[0][0].toFixed(1)},${mid.toFixed(1)} ${pts} ${xy[xy.length - 1][0].toFixed(1)},${mid.toFixed(1)}`;
  const over = ln ? wholeGame(ln[ln.length - 1].x) : 0, qs = ln ? [0, 720, 1440, 2160, ...Array.from({ length: (over - 2880) / 300 }, (_, i) => 2880 + 300 * i)] : [], breaks = qs.slice(1).map((t) => ({ x: t / end }));
  const tens = M ? [-40, -30, -20, -10, 10, 20, 30, 40].filter((v) => v < hi && v > -lo) : [];
  // each label takes the spot nearest its run that covers the least line and no earlier label (a label is about 31% wide, 13px tall)
  const put: [number, number, number][] = [], seen = Array.from({ length: 100 }, () => [Infinity, -Infinity]);
  for (let i = 1; i < xy.length; i++) for (let k = Math.floor(xy[i - 1][0] / 3); k <= Math.min(99, Math.floor(xy[i][0] / 3)); k++) { seen[k][0] = Math.min(seen[k][0], xy[i - 1][1], xy[i][1]); seen[k][1] = Math.max(seen[k][1], xy[i - 1][1], xy[i][1]); }
  const spots = markSpots(marks.map((m) => ({ x: (100 * m.t) / end, y: yOf(m.away - m.home), up: m.side === "away" })), H); // the dot is at the score its row says, never at a basket scored a second later
  for (const s of spots) for (let k = Math.max(0, Math.floor(s.x) - 4); k <= Math.min(99, Math.floor(s.x) + 4); k++) { seen[k][0] = Math.min(seen[k][0], s.top - 12); seen[k][1] = Math.max(seen[k][1], s.top + 12); } // no name under a number
  // each team's label sits inside its own half: the outer left corner, or the nearest spot there that is clear of the line
  const side = (t: LiveGame["home"], a: number, b: number, edge: number) => {
    const wide = Math.ceil(5 + 2.3 * nick(t).length); let best = { x: 0, top: 0, n: Infinity };
    for (let x = 0; x <= 75; x += 5) for (let top = a; top <= Math.max(a, b - 16); top += 1) {
      const n = seen.slice(x, x + wide).filter(([p, q]) => q > top - 1 && p < top + 17).length * 10 + x / 5 + Math.abs(top - edge) / 6 + (x < 8 && tens.some((v) => yOf(v) > 10 && yOf(v) - 11 < top + 13 && yOf(v) > top) ? 1.5 : 0);
      if (n < best.n) best = { x, top, n };
    }
    put.push([best.x + wide / 2, best.top, wide / 2]);
    return `<span class="an sd" style="left:${best.x}%;top:${best.top.toFixed(1)}px;color:${readable(t === g.home ? ink.home : ink.away, 5.2)}">${esc(nick(t))}</span>`; // a name is text on pale gray: a pale team's line color is too faint for it
  };
  const sides = side(g.away, 1, mid - 1, 1) + side(g.home, mid + 1, H - 1, H - 17);
  const nums = tens.filter((v) => !marks.length && yOf(v) > 10 && !(M && Math.abs(yOf(v) - xy[xy.length - 1][1]) < 17 && xy[xy.length - 1][0] > 0.9 * W) && !put.some(([a, b, h]) => a - h < 8 && yOf(v) - 11 < b + 13 && yOf(v) > b)); // a gridline number never sits under a team name
  const played = g.state === "in" ? Math.max(35, (100 * xy[xy.length - 1][0]) / W) : 100; // a run is never named over the part of a game still to be played, once there is room for the words
  const runs: number[] = [], labels = ln && !second && !marks.length ? w!.labels.map((l) => { // the bigger run first, and never two on top of each other: stacked, nobody could tell which part of the line each one meant (Heat at Mavs, Dec 29 2026)
    const c = Math.min(82, Math.max(18, (100 * l.x) / end)), at = seen[Math.min(99, Math.floor((100 * l.x) / end))], y0 = Number.isFinite(at[0]) ? (at[0] + at[1]) / 2 : mid; let best = { x: c, top: 0, n: Infinity };
    for (const x of [c, c - 8, c + 8, c - 16, c + 16, c - 24, c + 24]) for (let top = 0; top <= H - 16; top += 3) {
      if (x < 17 || x > 83) continue;
      const n = seen.filter(([a, b], k) => Math.abs(k - x) < 16 && b > top - 1 && a < top + 17).length + (put.some(([a, b, h]) => Math.abs(a - x) < h + 16.5 && Math.abs(b - top) < 19) ? 1e4 : 0) + (mid > top && mid < top + 13 ? 2 : 0) + (x + 16 > played ? 40 : 0) + Math.abs(x - c) / 20 + Math.abs(top + 6 - y0) / 30;
      if (n < best.n) best = { x, top, n };
    }
    if (best.x + 16 > played || runs.some((x) => Math.abs(x - best.x) < 20)) return ""; // no room yet: the reasons under the graphs still name the run
    runs.push(best.x); put.push([best.x, best.top, 16.5]);
    return `<span class="an" style="left:${best.x.toFixed(1)}%;top:${best.top}px">${esc(l.text.replace(g[l.side].abbr, nick(g[l.side])))}</span>`; }).join("") : ""; // saved with the short code: "UTAH 10-0 run" beside a graph that says Jazz
  const { lead, p } = wpNow(g), title = M ? w!.title : wpTitle(g);
  const k = `${M ? "m" : "w"}${esc(g.id)}`, hl = (y: number, o: number) => `<line x1="0" y1="${y.toFixed(1)}" x2="${W}" y2="${y.toFixed(1)}" stroke="var(--fg)" stroke-opacity="${o}" stroke-width="1" vector-effect="non-scaling-stroke"/>`, tail = xy[xy.length - 1];
  const half = (w: "u" | "d", col: string) => `<g clip-path="url(#${k}${w})"><polygon points="${area}" fill="${col}" opacity=".12"/><polyline fill="none" stroke="${col}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" points="${pts}"/></g>`;
  return `<div class="cv">${M && ((g.state === "in" && w!.edges) || g.state === "post") ? "" : M ? `<p class="ct">${esc(title)}</p>` : opens("ct", esc(title), "Win chance", "<p>How likely a team is to win at that moment. ESPN’s estimate. 50% is a coin flip.</p>", true)}<div class="wpb"><svg class="wp" style="height:${H}px" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${M ? `Score margin over time, now ${g.home.score === g.away.score ? "tied" : `${esc((g.home.score > g.away.score ? g.home : g.away).abbr)} by ${Math.abs(g.home.score - g.away.score)}`}` : `Win chance: ${esc(lead.abbr)} ${p}%`}">
<defs><clipPath id="${k}u"><rect width="${W}" height="${mid.toFixed(1)}"/></clipPath><clipPath id="${k}d"><rect y="${mid.toFixed(1)}" width="${W}" height="${(H - mid).toFixed(1)}"/></clipPath></defs>${ln ? bands.map((b) => `<rect x="${((b.from / end) * W).toFixed(1)}" width="${(((b.to - b.from) / end) * W).toFixed(1)}" y="0" height="${H}" fill="var(--fg)" opacity=".09"/>`).join("") : ""}
${breaks.map((b) => `<line x1="${(b.x * W).toFixed(1)}" x2="${(b.x * W).toFixed(1)}" y1="0" y2="${H}" stroke="#fff" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`).join("")}${tens.map((v) => hl(yOf(v), 0.08)).join("")}${hl(mid, 0.25)}${half("u", ink.away)}${half("d", ink.home)}</svg>${nums.map((v) => `<span class="tn" style="top:${yOf(v).toFixed(1)}px">${Math.abs(v)}</span>`).join("")}${sides}${labels}${marks.length ? markHtml(spots, marks.map((m) => numInk(ink[m.side]))) : M || g.state === "in" ? lionBall(((100 * tail[0]) / W).toFixed(2), tail[1].toFixed(1)) : ""}<div class="cur"><span></span></div></div>
${qs.length && !second ? `<div class="qt4">${qs.map((t, i) => `<span style="left:${((100 * (t + (i < 4 ? 360 : 150))) / end).toFixed(1)}%">${i < 4 ? ["1st", "2nd", "3rd", "4th"][i] : i === 4 ? "OT" : `${i - 3}OT`}</span>`).join("")}</div>` : ""}</div>`;
}
/** Win chances in game order. ESPN appends late corrections to its own list, so that list's last entry can be a quarter old. */
const wps = (g: LiveGame) => (g.why && g.why.line.length > 1 ? g.why.line.map((q) => q.p) : g.wp);
const wpNow = (g: LiveGame) => { const v = wps(g)[wps(g).length - 1] ?? 0.5; return { lead: v >= 0.5 ? g.home : g.away, p: Math.round(Math.max(v, 1 - v) * 100) }; };
/** Live: where the model stands. Final: how close the loser got, by the model. */
function wpTitle(g: LiveGame): string {
  const nm = (s: "home" | "away") => { const t = g[s], x = who(t); return { n: x.n[0].toUpperCase() + x.n.slice(1), have: x.pl ? "have" : "has", ps: x.n.endsWith("s") ? "’" : "’s" }; };
  if (g.state !== "post") { const { lead, p } = wpNow(g), t = nm(lead === g.home ? "home" : "away"); return p <= 52 ? "About a coin flip right now" : `${t.n} ${t.have} ${p === 8 || p === 11 || p === 18 || (p >= 80 && p < 90) ? "an" : "a"} ${p}% chance to win`; }
  const t = nm(g.home.score > g.away.score ? "away" : "home"), best = Math.round(100 * Math.max(...wps(g).map((v) => (g.home.score > g.away.score ? 1 - v : v))));
  return `${t.n}${t.ps} win chance ${best > 50 ? "peaked at" : "never topped"} ${best}%`;
}
/** A game's page shows both graphs on one clock: the lead, then a shorter win chance under it (his pick over a switch, Dec 28 2026). One thumb reads both. */
/** `bands` shades stretches of the game, the same in both views. */
export function gameChart(g: LiveGame, bands: { from: number; to: number }[] = [], marks: GameMoment[] = []): string {
  const hasM = !!g.why && g.why.diff.length > 2, hasWp = g.wp.length > 1 && !(hasM && g.state === "post"); // once a game is over nobody asks who will win: its win chance is gone (his pick, Dec 30 2026)
  const m = chartBox(g, "margin", bands, hasWp || marks.length ? 170 : 210, false, marks), w = !hasWp ? "" : chartBox(g, "wp", bands, hasM ? 104 : 210, hasM);
  if (!m) { const soon = g.state === "in" && g.period <= 1; if (!w || soon) return soon ? `<div class="gc soon"><p>The lead is drawn here after the first few baskets.</p></div>` : ""; } // the table under it must not jump when the graphs arrive
  // what a thumb on the line reads out: the margin after every basket and the win chance, by game second
  const t = (s: "home" | "away") => nick(g[s]), drag = g.why && g.why.diff.length > 2 ? ` data-drag="${esc(JSON.stringify({ home: t("home"), away: t("away"), end: wholeGame(g.why.diff[g.why.diff.length - 1].x) / 0.955, m: g.why.diff.map((q) => [Math.round(q.x), q.y]), w: (hasWp ? g.why.line : []).map((q) => [Math.round(q.x), Math.round(q.p * 100)]) }))}"` : "";
  return `<div class="gc"${drag}>${m}${w}</div>`;
}

const KIND: Record<string, string> = { run: "Run", swing: "Swing", scoring: "Scoring", hot: "Shooting", cold: "Shooting", fouls: "Fouls" };
/** One why-row: kind tag on the left. */
export function whyRow(m: Moment): string {
  return `<tr><td class="k">${esc(KIND[m.kind] ?? m.kind)}</td><td>${m.html}</td></tr>`;
}

function secondary(p: PlayerLine): string {
  if (p.tpm >= 3) return `${p.tpm}-${p.tpa} 3P`;
  if (p.ast >= 5) return `${p.ast} ast`;
  if (p.reb >= 8) return `${p.reb} reb`;
  return `${p.fgm}-${p.fga} FG`;
}
export function top3(players: PlayerLine[], s: "home" | "away"): PlayerLine[] {
  return players.filter((p) => p.side === s).sort((a, b) => b.pts - a.pts || b.min - a.min).slice(0, 3);
}

/** The luck-adjusted score, right under the real one so the two read together. */
/** What the page says first after the score, in a space that never changes size, and what goes with it further down: the other side's case. A finished game with a story leads with it, the same one its tile on home tells (`storyOf` in src/nightstories.ts), and the written verdict follows whole; without one, the verdict's first sentence is the headline. */
function headline(g: LiveGame, story: GameStory | null, expected?: number): { head: string; under: string } {
  const own = g.state === "post" ? storyOf(g, expected) : null; if (own && story) return { head: own.page, under: `<p class="dk">${esc(story.verdict)}</p>` };
  if (story) { const m = /^(.+?[.!?])\s+(?=[A-Z])(.+)$/s.exec(story.verdict); return { head: m ? m[1] : story.verdict, under: m ? `<p class="dk">${esc(m[2])}</p>` : "" }; }
  const w = g.why; if (!w) return { head: "", under: "" }; if (!w.edges) return { head: w.verdict, under: "" }; // a report saved before edges, until it is reworked
  const man = own && g.players.find((p) => p.id === own.man), t = topLines(g, w.edges, own ? { side: own.side, back: null, late: null, star: man && own.page.includes(man.name) ? { name: man.name, pts: man.pts } : null, text: own.page } : bigFact(g), w.moved), said0 = g.state === "post" ? w.note.replace(/Threes were the whole difference\.\s*/, "") : w.note, note = g.wp.length > 1 ? said0.replace(/\s*ESPN's model[^.]*\./, "") : said0; // the win chance graph already says who the model favors; once it is over the reasons and the luck box say what the threes did
  const said = new Set(w.rows.map((r) => w.heads[r.side])); if (w.rows.some((r) => ahead(g, r.side))) { said.add("Thanks to"); said.add("What won it"); } // the rows under that heading already make the case
  return { head: t.head, under: `${t.under.filter((x) => !said.has(x.label)).map((x) => `<p class="dk"><b>${esc(x.label)}:</b> ${esc(x.text)}</p>`).join("")}${note ? `<p class="nt">${esc(note)}</p>` : ""}` };
}

const shortDay = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const ahead = (g: LiveGame, s: "home" | "away") => g[s].score > g[s === "home" ? "away" : "home"].score;
/** A hyphenated word in a headline stays on one line. */
const whole = (html: string) => html.replace(/[\w’]+(?:-[\w’]+)+/g, (x) => `<span class="nb">${x}</span>`);
/** What each of the three tabs holds before tip (src/gamebefore.ts makes the first). Safe HTML. */
export interface Before { game: string; teams: string; players: string }
/** The refreshable part of a game page: the score and three tabs (src/gamesheet.ts), each thing always in the same tab and in the same order. data-state lets the page stop polling after the final. */
export function renderGame(g: LiveGame, /** before tip, its three parts; after, the read as it was, for a card */ pre: Before | string = "", story: GameStory | null = null, /** the ask box, always the last thing on the page */ box = "", /** what each team usually scores in the half court and on the break */ season: SeasonBreaks | null = null, /** tonight's questions and their answers so far (src/gameplan.ts) */ plan = "", /** what is normal in a game this season */ norms: Norms | null = null, /** what the page knows about each player: his picture, his usual, how much he adds */ men: GameMen = {}, /** home minus away as saved before tip: a finished game far from it says so first */ expected?: number): string {
  if (story) story = storyNames(story, g);
  const status = g.state === "in" ? `<b>${clockSecs(g.clock) > 0 || g.period > 4 ? `${esc(ORD(g.period))}</b><b>${esc(g.clock)}` : g.period === 2 ? "Half" : `End</b><b>${esc(ORD(g.period))}`}</b>` : g.state === "post" ? `<b>${esc(g.detail || "Final")}</b>` : `<b>${esc(tipET(g.start))}</b>${esc(tvChips(g).chips.join(" · "))}`;
  const ink = inksOf(g), pre0 = g.state === "pre", ahead = (s: "home" | "away") => g[s].score >= g[s === "home" ? "away" : "home"].score, team = (s: "home" | "away") => pre0 ? `<a class="tm" href="${teamHref(g[s].abbr)}">${teamDot(heroColors(g[s].id).back)} ${esc(nick(g[s]))}<small>${esc(g[s].record)}</small></a>` : s === "away" ? `<a class="tm" href="${teamHref(g.away.abbr)}">${teamDot(ink.away)}${esc(nick(g.away))}</a><strong${ahead("away") ? "" : ' class="lo"'}>${g.away.score}</strong>` : `<strong${ahead("home") ? "" : ' class="lo"'}>${g.home.score}</strong><a class="tm" href="${teamHref(g.home.abbr)}">${esc(nick(g.home))}${teamDot(ink.home)}</a>`;
  let part: Record<"game" | "teams" | "players", string>;
  if (g.state === "pre") part = typeof pre === "string" ? { game: pre, teams: "", players: "" } : pre;
  else {
    const w = g.why, st = g.state === "post" ? story : null, end = finalOf(g, expected), said = headline(g, st, expected), head = said.head, under = end && st ? `<p class="dk">${esc(st.verdict)}</p>` : said.under, foul = foulsSaid(g, men);
    // the written explanation takes the place of the automatic reasons, which it was written from
    const rows = !!st?.reasons.some((x) => x.side), before = plan + (typeof pre === "string" ? pre : ""), over = g.state === "post"; // a story written before Dec 31 2026 has no rows
    const why = st && rows ? storyRows(st, g, men, norms) : st ? `<div class="sec">${end && w ? esc(w.heads[g.home.score > g.away.score ? "home" : "away"]) : "How it was won"}</div>${under}${reasonRows(st)}` : w ? `${reasonList(foul.size ? { ...w, rows: w.rows.filter((r) => r.tag !== "Fouls" || !foul.has(r.key.split(":")[1]!)) } : w, g, men, norms) || `<div class="sec">${g.state === "in" ? "What matters right now" : "What mattered"}</div><p class="none">Nothing is standing out yet.</p>`}${under}`
      : `<div class="sec">${g.state === "in" ? "What matters right now" : "What mattered"}</div><div class="why"><table>${g.moments.length ? g.moments.map(whyRow).join("") : `<tr><td class="none" colspan="2">Nothing unusual yet.</td></tr>`}</table></div>`;
    part = {
      game: `${end ? finalPoster(end, g, men) : headSpace(head, whole)}${gameChart(g, st?.shade?.bands ?? [], end?.moments)}${st?.shade ? `<p class="shc">${esc(st.shade.caption)}</p>` : ""}${end ? momentRows(end, g, men) : ""}${halftime(g, men)}${withSplit(g, why)}${over ? "" : plan}${st ? (rows ? carryOver(st) : storyLast(st, g)) : ""}${over ? (before ? previewRow(g.id, "What we said before tip") : "") : typeof pre === "string" && pre ? previewRow(g.id, "What we said before tip") : ""}${st ? storySources(st) : ""}`,
      teams: teamsTab(g, norms, season),
      players: playersTab(g, men, rotationChart(g), st ? storyPlayers(st, g) : ""),
    };
  }
  // one line, only what changes how a number is read: how fresh it is, and whose the win chance is
  const cite = `${g.state === "in" ? `Updated ${ago(g.fetchedAt)}. ` : ""}${g.baseAsOf && !(g.state === "post" && story?.asOf) ? `Season numbers through ${shortDay(g.baseAsOf)}. ` : ""}${g.wp.length > 1 && g.state !== "post" ? "Win chance is ESPN’s. " : ""}`;
  const note = cite && `<p class="src">${cite}</p>`, espn = `<a class="er" href="https://www.espn.com/nba/game/_/gameId/${esc(g.id)}" rel="noopener">See it on ESPN</a>`; // before tip the page ends in one list of rows, and the note stands under it, never between two of them
  return `<div class="gm" data-state="${g.state}"><div class="hdr"><div class="sc${pre0 ? " pre0" : ""}">${back("/", "All games")}<div class="sr${`${nick(g.home)}${nick(g.away)}${g.home.score}${g.away.score}`.length > 18 || pre0 && `${nick(g.home)}${nick(g.away)}`.length > 13 ? " tight" : ""}">${team("away")}<div class="clk">${status}</div>${team("home")}</div></div>${tabBar()}</div>${tabPart("game", part.game)}${tabPart("teams", part.teams)}${tabPart("players", part.players)}${pre0 ? espn + note : note + espn}${box}</div>`;
}

/**
 * The Games page. Before the first tip the games worth watching, then the rest; once a game has started, what to watch, what else is on, what is later and what is finished (`gameGroups` in src/gamelist.ts).
 * `full` holds the games that have more to show than a score. `today` = picks, stars, taps and saved margins; null when they couldn't be read, and the list then shows teams and times only. `best` = the night's best performances so far, last on the page so that nothing under a thumb moves when it changes. `top` = the line with the day (src/hometop.ts), `from` = the night home is about. A later night (`today.ahead`) is the same list, with nothing to open yet.
 */
export function renderBoard(games: GameRow[], night: string, fetchedAt: number, today: Today | null = null, full: Map<string, LiveGame> = new Map(), who: string | null = null, best = "", top = dayLine(null, night, night), /** the night in three stories, tonight's once every game is over or last night's in the morning (src/nightstories.ts) */ stories = "", from = night): string {
  const day = dayWord(night, from);
  if (today?.ahead) return `<div data-state="in" data-night="${night}" data-ahead>${top}${games.length ? gameGroups(games, today, new Map(), who, false, day, injuryNote(today, fetchedAt)) : heroHead(`No games ${day}`, "nap")}</div>`;
  if (!games.length) return `<div data-state="post" data-night="${night}">${top}${stories}${stories ? `<h2 class="gh">No games today</h2>` : heroHead("No games today", "nap")}</div>`;
  const over = games.every((g) => g.state === "post"), begun = games.some((g) => g.state !== "pre"), back = begun && !over ? "" : stories || (over ? heroHead("Every game is over") : "");
  return `<div data-state="${over ? "post" : "in"}" data-night="${night}"${begun ? " data-begun" : ""}>${top}${back}${gameGroups(games, today, full, who, !over && !!back, day, over ? "" : injuryNote(today, fetchedAt))}${best}</div>`;
}

export const POLL = `${MOTION_JS}{const el=document.getElementById("live"),src=el.dataset.src;
// a thumb on either graph reads out that moment on both; they stay put while one is held
let held=null;const say=e=>{const {box,d,all}=held,r=box.getBoundingClientRect(),last=d.m[d.m.length-1][0],t=Math.max(0,Math.min(last,(e.clientX-r.left)/r.width*d.end)),at=a=>{let v=a[0];for(const q of a){if(q[0]>t)break;v=q}return v[1]},m=at(d.m),i=t<2880?Math.min(3,Math.floor(t/720)):4+Math.floor((Math.min(t,last-1)-2880)/300),l=i<4?720-(t-i*720):300-(t-2880-(i-4)*300),w=d.w.length>1?at(d.w):null,lead=m?(m>0?d.home:d.away)+" by "+Math.abs(m):"Tied",win=w===null?"":w===50?"Even odds":(w>50?d.home:d.away)+" "+Math.max(w,100-w)+"% to win";
all.forEach((x,k)=>{const c=x.box.querySelector(".cur"),tag=c.firstElementChild;c.style.left=t/d.end*100+"%";tag.textContent=(i<4?["1st","2nd","3rd","4th"][i]:i===4?"OT":i-3+"OT")+" "+Math.floor(l/60)+":"+String(Math.floor(l%60)).padStart(2,"0");tag.style.transform="translateX("+-t/d.end*100+"%)";if(x.out)x.out.textContent=k?win:lead;else tag.textContent+=" · "+lead})};
el.addEventListener("pointerdown",e=>{const box=e.target.closest(".wpb"),g=box&&box.closest("[data-drag]");if(!g||e.pointerType==="touch"&&e.clientX<26)return;/* that close to the edge it is a swipe back */const all=[...g.querySelectorAll(".wpb")].map(b=>{let out=b.previousElementSibling;if(out?.localName==="template")out=out.previousElementSibling;/* the card its title opens */if(out)out.style.minHeight=out.offsetHeight+"px";b.classList.add("on");return{box:b,out,was:out&&out.textContent}});held={box,all,d:JSON.parse(g.dataset.drag)};box.setPointerCapture(e.pointerId);say(e)});
el.addEventListener("pointermove",e=>{if(held)say(e)});const drop=()=>{if(!held)return;held.all.forEach(x=>{if(x.out){x.out.textContent=x.was;x.out.style.minHeight=""}x.box.classList.remove("on")});held=null};el.addEventListener("pointerup",drop);el.addEventListener("pointercancel",drop);
${ROT_JS}
${TABS_JS}
${MEN_JS}
const mine=document.querySelector('meta[name=build]')?.content;let busy=false,seen=0,touched=0;const t0=Date.now();
// games change places as they go, so home is never redrawn under a moving or resting thumb: it waits a moment
if(el.dataset.home!==undefined){let down=0;const hand=()=>{touched=Date.now()};when(window,"scroll",hand);when(document,"pointerdown",()=>{down=Date.now()});el.addEventListener("scroll",()=>{if(Date.now()-down<3000)hand()},true);when(document,"pointerdown",hand)}
const bar=()=>{if(document.getElementById("newv"))return;const d=document.createElement("div");d.id="newv";d.style.cssText="position:fixed;left:12px;right:12px;top:calc(12px + env(safe-area-inset-top));z-index:9;background:#0c1220;color:#fff;border-radius:22px;padding:12px 16px;font-size:16px;text-align:center;cursor:pointer";d.innerHTML="New version ready. <b style='text-decoration:underline'>Tap to refresh</b>";d.onclick=()=>location.reload();document.body.appendChild(d)};
const fresh=v=>{if(!mine||!v||v===mine||mine==="dev"||!el.isConnected)return;if(app.busy())bar();else location.reload()};
// what comes or goes at halftime never moves the reasons someone is reading
const spot=()=>{const c=el.querySelector(".gc"),s=el.querySelector(".sp");return c&&s&&c.getBoundingClientRect().bottom<0?s.getBoundingClientRect().top:null};
// the ask box is never replaced: someone may be typing in it or reading an answer. Everything above it is, and the page is moved by as much as that grew, so the box stays under the thumb
const put=html=>{const z=spot(),b=el.querySelector("#box");if(!b){el.innerHTML=html;return}const t=document.createElement("template");t.innerHTML=html;const n=t.content.querySelector(".gm"),o=b.parentNode;if(!n)return;const nb=n.querySelector("#box"),y=b.getBoundingClientRect().top;
[...o.childNodes].forEach(c=>{if(c!==b)c.remove()});o.dataset.state=n.dataset.state;[...n.childNodes].forEach(c=>{if(c!==nb)o.insertBefore(c,b)});const y2=b.getBoundingClientRect().top;if(y<innerHeight){if(y2!==y)scrollBy(0,y2-y)}else if(z!==null){const s=el.querySelector(".sp"),d=s?s.getBoundingClientRect().top-z:0;if(d)scrollBy(0,d)}};
let again=false,miss=0,ac;const tick=async(force)=>{if(busy&&force==="day")again=true;if(busy&&force==="online"){again=true;ac.abort()}/* a try from before the signal came back is given up */if(busy||held||rot||(document.hidden&&!force))return;const day=el.dataset.day||"";const fin=el.firstElementChild?.dataset.state==="post";if(!force&&fin&&seen&&el.dataset.home===undefined&&Date.now()-t0>900000)return;/* home goes on: the next day starts at 6 AM */if(!force&&fin&&Date.now()-seen<300000)return;busy=true;ac=new AbortController();const to=setTimeout((a=>()=>a.abort())(ac),10000);try{const r=await fetch(src+(day?"?day="+day:""),{cache:"no-store",signal:ac.signal});if(r.ok){const html=await r.text();while(Date.now()-touched<1500||Date.now()-(el.dataset.hop||0)<750)await new Promise(k=>setTimeout(k,50));if(held||rot||day!==(el.dataset.day||""))return;const open=[...el.querySelectorAll("details[open] > summary")].map(x=>x.textContent);const was=motion.before(el);miss=0;app.line(el.closest("main"),0);put(html);tabs();motion.after(el,was);seen=Date.now();if(open.length)el.querySelectorAll("details > summary").forEach(x=>{if(open.includes(x.textContent))x.parentElement.open=true});fresh(r.headers.get("x-build"))}}catch(e){/* one miss can be a phone waking up; two in a row, or a phone that knows it has no signal, is said on the page */if(++miss>1||!navigator.onLine)app.line(el.closest("main"),seen||t0)}finally{clearTimeout(to);busy=false;if(again){again=false;tick(true)}}};
// another night was tapped on home: LIST_JS has already shown what it had, this gets the newest
el.addEventListener("day",()=>{touched=0;tick("day")});
const ages=()=>document.querySelectorAll(".ago").forEach(s=>{const d=Math.round((Date.now()-+s.dataset.at)/1000);s.textContent=d<5?"just now":d<90?d+"s ago":Math.round(d/60)+" min ago"});
every(tick,20000);every(ages,5000);ages();motion.pull(el.closest("main"),${JSON.stringify(lionMark)},()=>{touched=0;return tick(true)});when(document,"visibilitychange",()=>{if(!document.hidden)tick(true)});when(window,"pageshow",()=>{ages();tick(true)});when(window,"online",()=>tick("online"));tick(true)}`;

/** A game's page: the live updates, and the ask box. */
export const GAME_JS = `${POLL}{const el=document.getElementById("live");${TAIL_JS}${PERSON_JS}${ASK_BOX_JS}}`;

const errBox = (e: unknown) => `<div data-state="in"><div class="top dayl"><h1>${NAME}</h1>${FIND}${ME}</div><div class="err"><b>ESPN isn't answering.</b> This page tries again every 20 seconds by itself. (${esc(String((e as Error)?.message ?? e))})</div></div>`;

const etHour = (d: Date) => +new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }).format(d);
const nextDay = (ymd: string) => { const d = new Date(`${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6)}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10).replace(/-/g, ""); };
/** What a row shows beyond the score: a live game read now, a finished one from its saved report. One that can't be read is just a score. */
export async function fullGames(env: Env, games: GameRow[], fetcher: typeof fetch, now: Date): Promise<Map<string, LiveGame>> {
  const out = new Map<string, LiveGame>();
  await Promise.all(games.filter((g) => g.state !== "pre").map(async (g) => { const f = (g.state === "post" ? await readReport(env, g.id).catch(() => null) : null) ?? (g.state === "in" ? await loadGame(env, g.id, fetcher, now).catch(() => null) : null); if (f) out.set(g.id, f); }));
  return out;
}
/** Who among these games' teams is hurt, ready to open his card. The page does without when the list can't be read. */
const tapsFor = async (env: Env, games: { home: { id: string }; away: { id: string } }[], now: Date, visitor: boolean) => hurtTap((await hurtOn(env, [...new Set(games.flatMap((g) => [String(g.home.id), String(g.away.id)]))]).catch((e) => { console.warn("injury cards:", e); return []; })), now, visitor);
/** A later night, as saved. Null when it is the night home is about, over, or not known. `done` = tonight's games are all over: tomorrow's then open their pages. */
export const aheadBoard = (a: Ahead, w: Week, night: string, from: string, who: string | null, done: boolean, hurt?: HurtTap): string | null => { const n = night > from ? aheadOf(a, w, night) : null; return n && w.strip.nights.some((x) => x.night === from) ? renderBoard(n.games, night, Date.parse(a.at), { ...n.today, hurt, opens: done && night === nextDay(from) }, new Map(), who, "", dayLine(w, from, night), "", from) : null; };
/** A night gone by, in place under the line on top: its results, as on its own page (/games/2026-12-28). Null when it isn't one we have. */
export async function pastBoard(env: Env, week: Week | null, night: string, from: string, who: string | null): Promise<string | null> {
  if (!week?.strip.nights.some((n) => n.night === from) || !pastNights(week, from).includes(night)) return null;
  const l = await nightResults(env, `${night.slice(0, 4)}-${night.slice(4, 6)}-${night.slice(6)}`, false, "", who, dayWord(night, from));
  return `<div data-state="post" data-night="${night}" data-ahead data-past>${dayLine(week, from, night)}${l || heroHead("No finished games saved", "nap")}</div>`;
}
/** Whose marks a list shows: the reader's own (Daston and Deanna share theirs), nobody's for a visitor. */
const marksOf = (who: string | null) => ownerOf(who ?? "");
const weekOf = (env: Env, now: Date, who: string | null) => readWeek(env, now, marksOf(who)).catch((e) => { console.warn("the week ahead:", e); return null; });
/** Every later night at once, by date: home asks for them once it has loaded, so a tap on a day shows it at once. */
export async function weekBoards(env: Env, who: string | null = null, fetcher: typeof fetch = fetch, now = new Date()): Promise<Record<string, string>> {
  const [w, a, done] = await Promise.all([weekOf(env, now, who), readAhead(env, now), slateNow(fetcher, now).then((s) => s.games.length > 0 && s.games.every((g) => g.state === "post"), () => false)]), from = nightOf(now); if (!w || !a) return {};
  const hurt = await tapsFor(env, a.nights.flatMap((n) => n.games), now, !who);
  return Object.fromEntries(a.nights.flatMap((n) => { const b = aheadBoard(a, w, n.night, from, who, done, hurt); return b ? [[n.night, b]] : []; }));
}
/** A night after the coming week, up to the last game on the schedule. */
async function farBoard(env: Env, who: string | null, night: string, now: Date): Promise<string | null> {
  const [w, week] = await Promise.all([weekOf(env, now, who), readAhead(env, now)]), a = w && week && (await farAhead(env, week, night, now)); if (!w || !a) return null;
  return aheadBoard(a, w, night, nightOf(now), who, false, await tapsFor(env, a.nights[0].games, now, !who));
}
/** `who` = the signed-in person, or null for a visitor: only a signed-in person can tap a game. `night` = another night, later this season or gone by, "20270102"; one we don't have gives tonight. */
export async function boardFragment(env: Env, who: string | null = null, fetcher: typeof fetch = fetch, now = new Date(), night: string | null = null): Promise<string> {
  if (night && /^\d{8}$/.test(night) && night < nightOf(now)) { const b = await pastBoard(env, await weekOf(env, now, who), night, nightOf(now), who); if (b) return b; }
  else if (night && /^\d{8}$/.test(night)) { const b = (await farBoard(env, who, night, now).catch((e) => { console.warn("a night weeks away:", e); return null; })) ?? (await weekBoards(env, who, fetcher, now).catch((e) => { console.warn("a later night:", e); return {} as Record<string, string>; }))[night]; if (b) return b; }
  try {
    const [{ games, day }, week] = await Promise.all([slateNow(fetcher, now), weekOf(env, now, who)]);
    const begun = games.some((g) => g.state !== "pre"), [today, hurt, full, before, past] = await Promise.all([todaysPicks(env, games, now, marksOf(who)).catch((e) => { console.warn("picks for the list:", e); return null; }), tapsFor(env, games, now, !who), fullGames(env, games, fetcher, now), begun ? earlier(env, day, now).catch((e) => { console.warn("best performances tonight:", e); return null; }) : null, begun ? "" : storiesMorning(env, now).catch((e) => { console.warn("last night's stories:", e); return ""; })]);
    if (today) today.hurt = hurt;
    const over = games.length > 0 && games.every((g) => g.state === "post");
    return renderBoard(games, day, now.getTime(), today, full, who, before ? bestTonight([...full.values()], before, now, over) : "", dayLine(week, day, day, begun), over ? storiesTonight([...full.values()], games.length, today?.margins ?? new Map(), before?.faces ?? {}) : past);
  } catch (e) { return errBox(e); }
}

/** Tonight's games, finished or not, until 6 AM (`nightOf`): the one answer to "which games is the list about". Tomorrow's are a tap away in the top line. */
export async function slateNow(fetcher: typeof fetch, now: Date): Promise<{ games: GameRow[]; day: string }> {
  const day = nightOf(now); return { games: parseScoreboard(await espnJson(`${ESPN}/scoreboard?dates=${day}`, fetcher, now.getTime())), day };
}
/** POST {id, tap}: want to watch (1), not for us (-1) or neither (0). Signed-in people only; the row's final state, not every touch on the way. */
export async function tapRoute(req: Request, env: Env, who: string, fetcher: typeof fetch = fetch, now = new Date()): Promise<Response> {
  const no = (status: number, error: string) => Response.json({ error }, { status, headers: { "cache-control": "no-store" } });
  if (req.method !== "POST" || !(req.headers.get("content-type") ?? "").includes("application/json")) return no(400, "bad request");
  const d = (await req.json().catch(() => null)) as { id?: unknown; tap?: unknown } | null, id = String(d?.id ?? ""), tap = d?.tap;
  if (!/^\d{6,12}$/.test(id) || (tap !== 1 && tap !== -1 && tap !== 0)) return no(400, "bad request");
  const r = await tapGame(env, who, id, tap, fetcher, now);
  return "error" in r ? no(r.status, r.error) : Response.json({ ok: true, taps: r.taps }, { headers: { "cache-control": "no-store" } });
}
/** Saves one tap, from home or from the iPhone widget. `taps` = this person's and whoever shares marks with them, by game. */
export async function tapGame(env: Env, who: string, id: string, tap: 1 | -1 | 0, fetcher: typeof fetch, now: Date): Promise<{ taps: Record<string, Record<string, number>> } | { status: number; error: string }> {
  let slate: Awaited<ReturnType<typeof slateNow>>; try { slate = await slateNow(fetcher, now); } catch (e) { console.warn("tap not saved, no list of games:", e); return { status: 502, error: "ESPN isn’t answering. Try again in a minute." }; } // the page says the tap wasn't saved
  let { games, day } = slate, picks: Today["picks"] | null = null;
  if (!games.some((g) => g.id === id)) { const a = await readAhead(env, now), has = (l: Ahead | null) => l?.nights.find((x) => x.night > day && x.games.some((g) => g.id === id)), far = a && !has(a) ? await nightWith(env, id, a.nights.at(-1)!.night) : null, n = has(a) ?? (far ? has(await farAhead(env, a!, far, now)) : undefined); if (n) ({ games, night: day } = n), picks = new Map(n.picks); } // a game on a later day
  picks ??= (await todaysPicks(env, games, now, marksOf(who))).picks;
  const ok = await saveTap(env, who, id, tap, { night: day, tips: new Map(games.map((g) => [g.id, g.start])), seen: seenNow(games, picks) }, now);
  return ok ? { taps: Object.fromEntries(await tapsOn(env, games.map((g) => g.id), ownerOf(who))) } : { status: 404, error: "That game isn't on today's list." };
}

/* ---------- Live starts by itself. Only games on the scoreboard (tonight or the next day) are loaded, so a made-up game id never costs an ESPN fetch or a pregame read. ---------- */
export async function onBoard(id: string, fetcher: typeof fetch, now: Date): Promise<boolean> {
  const night = nightOf(now);
  for (const day of [night, nextDay(night)]) {
    try { if (parseScoreboard(await espnJson(`${ESPN}/scoreboard?dates=${day}`, fetcher, now.getTime())).some((x) => x.id === id)) return true; } catch { return true; } // ESPN down: let the game load show its own error
  }
  return false;
}
const NOT_TONIGHT = `<div class="gm" data-state="post">${back("/", "All games")}<h1>This game isn't on tonight's list</h1><p class="sub"><a href="/">See tonight's games</a></p>${lionAsleep()}</div>`;

/** Opening a game queues its pregame read once (Haiku, saved once, only inside the chat budget), however many people open it. Finished games never build one. */
const WRITING = "Writing the pregame read. It takes a minute or two and shows up here by itself.";
export const gameFragment = async (env: Env, id: string, opts: GameOpts = {}): Promise<string> => (await gameView(env, id, opts)).html;
type GameOpts = { fetcher?: typeof fetch; now?: Date; waitUntil?: (p: Promise<unknown>) => void; budgetOk?: () => Promise<boolean>; visitor?: boolean; /** show an explanation that is not live yet */ peek?: boolean };
/** A game's page, the game it read (none when it can't be read), and `full`: what its preview page holds. */
async function gameView(env: Env, id: string, opts: GameOpts): Promise<{ html: string; g?: LiveGame; /** before tip, for the preview page */ t?: Tonight; read?: PreRead | null }> {
  const now = opts.now ?? new Date();
  // A finished game is worked out once and saved (gamereport.ts): no fetch, and the numbers never drift with the season averages.
  // Asked for together, because every wait for the database is time the tapped page isn't there.
  const read = storedRead(env, id).catch(() => null), story = pageStory(env, id, opts.peek).catch(() => null), done = await readReport(env, id).catch(() => null);
  const asks = readPlan(env.DB, id).catch(caught("game plan")), looked = outlooks(env.DB, [id]).catch(caught("game page margin"));
  const men = (g: LiveGame) => gameMen(env, g, done?.season ?? seasonOf(now)).catch((e) => { console.warn("players on a game page:", e); return {}; });
  const norms = readNorms(env, done?.season ?? seasonOf(now)).catch(caught("game norms"));
  const breaks = readBreaks(env, done?.season ?? seasonOf(now)).catch(caught("season breaks"));
  if (done) { const week = ideaFor(env, done.start).catch(caught("game page week idea")), st = await read, plan = planHtml(await asks, done), idea = ideaLine(await week, done); const pre = st?.status === "ok" && st.read ? renderRead(st.read, done, opts.visitor, undefined, !!plan) : ""; return { g: done, html: renderGame(done, pre, await story, "", (await breaks) ?? null, idea + plan, (await norms) ?? null, await men(done), (await looked)?.get(id)?.margin) }; }
  // Everything else at once, because each wait after another is time on the page he tapped from (2.5 seconds for Celtics at Bulls, Dec 30 2026). A game with a saved margin is on today's list, so the scoreboard isn't asked first.
  const saved = readMargin(env.DB, id).catch(caught("chance to win")), fetcher = opts.fetcher ?? fetch;
  const absent = readNow(env, now).catch(caught("game page absences")); const pairs = readPairs(env, now).catch(caught("game page pairs"));
  const places = seasonPlaces(env, seasonOf(now)).catch(caught("game page places")), tired = readTired(env.DB, id).catch(caught("game page rest")), stars0 = todaysStars(env, now).catch(caught("game page stars")), people0 = readPeople(env, now).catch(caught("game page people")), styles0 = readStyles(env, now).catch(caught("game page styles")), faces = asks.then((a) => pidsFor(env, a)).catch(caught("game page faces"));
  if ((await saved) == null && !(await onBoard(id, fetcher, now))) return { html: NOT_TONIGHT };
  try {
    const g = await loadGame(env, id, fetcher, now);
    const [st, teams, duos, hurt, week] = await Promise.all([read, absent, pairs, g.state === "post" ? undefined : tapsFor(env, [g], now, !!opts.visitor), ideaFor(env, g.start).catch(caught("game page week idea"))]), side = (s: "away" | "home") => ({ id: g[s].id, abbr: g[s].abbr, name: nick(g[s]) }), before = g.state === "pre", has = st?.status === "ok" && st.read ? st.read : null;
    const costs: Costs | undefined = before && teams ? (out) => costRows(teams, { away: side("away"), home: side("home") }, out, (abbr, men) => (duos ? stepLine(stepsUp(duos, String(g[g.away.abbr === abbr ? "away" : "home"].id), men.map((m) => ({ name: m.name, out: m.avail === "out" || m.avail === "doubtful" })))) : ""), hurt) : undefined; // once it starts the list is just who isn't playing
    const plan = planHtml(await asks, g, before ? st?.read?.out : []); let note = "";
    if (has) note = "";
    else if ((st?.status === "building" || st?.status === "queued") && now.getTime() / 1000 - st.at < BUILD_S) note = WRITING;
    else if (g.state !== "post" && opts.waitUntil && opts.budgetOk && (st?.status !== "failed" || now.getTime() / 1000 - st.at > 600)) {
      opts.waitUntil(queueRead(env, id, now).catch(caught("pregame read queue")));
      note = WRITING;
    } else if (st?.status === "failed" && g.state !== "post") note = `<div class="src">Pregame read failed to build; live stats are unaffected.</div>`;
    if (before) {
      const p = has ? readParts(has, g, opts.visitor, costs, !!plan, hurt) : null;
      const [seats, margin, b2b, stars, people, pids, both, styles, out] = await Promise.all([places, saved, tired, stars0, people0, faces, menFor(env, [g.away.id, g.home.id], seasonOf(now)).catch(caught("game page men")), styles0, p ? p.out : whosOut(env, g, now, costs, hurt).catch((e) => { console.warn("who's out:", e); return ""; })]);
      const t: Tonight = { margin: margin ?? null, b2b: b2b ?? null, asks: (await asks) ?? null, pids: pids ?? {}, stars: stars?.teams ?? null, best: people?.best ?? [], now: teams ?? null, men: both ?? null, styles: styles ?? null, tap: hurt, said: /^.+?[.!?](?=\s+[A-Z]|$)/s.exec(p?.verdict ?? "")?.[0] }, game = beforeTip(g, t, p?.verdict || plan || margin != null ? previewRow(g.id, "Full preview") : "", ideaLine(week, g, Object.values(stars?.teams ?? {}).flat().some((s) => s.pid === week?.found.pid && (s.playing === "out" || s.playing === "doubtful"))));
      return { g, t, read: has, html: renderGame(g, { game, teams: placeSheet(g, seats ?? null) + (p?.season ?? "") + matchup(g, (await breaks) ?? null), players: out + (p?.players ?? "") }) };
    }
    const pre = has ? renderRead(has, g, opts.visitor, undefined, !!plan, hurt) : "";
    return { g, html: renderGame(g, pre, null, await boxFor(env, g, opts.fetcher ?? fetch, now), null, ideaLine(week, g) + plan + (note === WRITING ? `<div class="src">${WRITING}</div>` : note), (await norms) ?? null, await men(g), (await looked)?.get(id)?.margin) };
  } catch (e) { return { html: errBox(e) }; }
}

/** Every minute: writes the pregame reads that opened games asked for. */
export async function queuedReadTick(env: Env, budgetOk: () => Promise<boolean>, fetcher: typeof fetch = fetch, build: typeof buildRead = buildRead): Promise<number> {
  const ids = await queuedReads(env); if (!ids.length || !(await budgetOk())) return 0;
  const done = await Promise.allSettled(ids.map(async (id) => build(env, await loadGame(env, id, fetcher), budgetOk)));
  for (const d of done) if (d.status === "rejected") console.warn("queued pregame read:", d.reason); // still queued, so the next minute tries again
  return ids.length;
}
/**
 * The reads he is most likely to open are written before he does (his rule: nothing makes him wait). From 7 AM in New York, once the night's numbers are in: tonight's picks and any game with an orange ball,
 * two at a time. Not every game: at about 2 cents each that would pass the $3 a month these reads may use, and then none would be written. The rest are still written when opened.
 */
export async function readyReadTick(env: Env, budgetOk: () => Promise<boolean>, fetcher: typeof fetch = fetch, now = new Date()): Promise<string[]> {
  if (now.getUTCMinutes() % 10 !== 7 || +now.toLocaleString("en-US", { hour: "numeric", hourCycle: "h23", timeZone: "America/New_York" }) < 7 || (await getSetting(env, "reads_ready")) === "off") return [];
  const games = (await slateNow(fetcher, now)).games, open = games.filter((g) => g.state === "pre"); if (!open.length) return [];
  const t = await todaysPicks(env, games, now, ownerOf("daston")), want = open.filter((g) => lit(isOurs(g, t.picks, games.length), t.taps.get(g.id), "daston")).map((g) => g.id), ids = (await unwritten(env, want, now)).slice(0, 2);
  if (!ids.length || !(await budgetOk())) return [];
  for (const id of ids) await queueRead(env, id, now);
  return ids;
}
/** Keeps every saved read right until tip (freshenTick in livepre.ts). */
export const keepReadsFresh = (env: Env, budgetOk: () => Promise<boolean>, now = new Date()) => freshenTick(env, budgetOk, (id) => loadGame(env, id), now);
/** Cron hook: jobs_settings live_read_build=<event id> rebuilds that game's pregame read once (real Haiku call), then clears itself. */
export async function liveReadTick(env: Env, budgetOk: () => Promise<boolean>): Promise<void> {
  const id = (await env.DB.prepare("SELECT value FROM jobs_settings WHERE key='live_read_build'").first<{ value: string }>().catch(() => null))?.value;
  if (!id || id === "0") return;
  await env.DB.prepare("UPDATE jobs_settings SET value='0' WHERE key='live_read_build'").run();
  const g = await loadGame(env, id);
  const old = await env.DB.prepare("SELECT status, read FROM live_reads WHERE event_id = ?").bind(id).first<{ status: string; read: string | null }>();
  if (old) await env.DB.prepare("UPDATE live_reads SET status = 'redo' WHERE event_id = ?").bind(id).run(); // its cost stays on the row
  if (!(await buildRead(env, g, budgetOk)) && old?.status === "ok") await env.DB.prepare("UPDATE live_reads SET status = 'ok', read = ? WHERE event_id = ?").bind(old.read, id).run(); // a failed redo keeps the read it had
}

/** The Games page, which is home: today's games, and under them the last finished night until the first tip (his pick "Under tonight" over a switch, Dec 28 2026). */
export async function gamesPage(env: Env, who: string | null = null, peek = false) {
  const [board, note] = await Promise.all([boardFragment(env, who), who === "daston" ? askers(env).catch(caught("people waiting")) : ""]), n = /data-night="(\d{4})(\d\d)(\d\d)"/.exec(board), before = n ? n.slice(1).join("-") : new Date(Date.now() + 86400_000).toISOString().slice(0, 10);
  const last = await lastNight(env, before, peek).catch(() => "");
  return homeHtml(board, last, before, note ?? "");
}
/** `note` = who wants to join, for Daston: a dot on the way to the account, which says who. `before` = the night on the list, so the page can tell when the list has moved on and last night with it (LIST_JS). */
export const homeHtml = (board: string, last: string, before: string, note = "") => page(NAME, `${nav("games")}<div id="days"${note ? ` data-ask="${esc(note)}"` : ""}>${COMEBACK}<div id="live" data-src="/api/live/board" data-home>${livePart(board)}</div><section class="last" data-b="${before.replace(/-/g, "")}">${last}</section><p class="yp" id="yp" aria-live="polite"></p></div>`, { link: "Tonight’s NBA games", css: HURT_CARD_CSS + LIVE_CSS + STORY_CSS + LIST_CSS + BEST_CSS + STORIES_CSS + WEEK_CSS + COMEBACK_CSS + HOMETOP_CSS, script: HASH + POLL + LIST_JS, lion: true });
/** Links made before Ask had its own page (Dec 27 2026) point at /#ask. */
const HASH = `if(location.hash.startsWith("#ask"))location.replace("/ask"+location.hash);`;
/** An earlier night's results. */
export async function nightPage(env: Env, night: string, peek = false, who: string | null = null) {
  if (Number.isNaN(Date.parse(`${night}T12:00:00Z`))) return emptyPage("Not found", `${nav("games")}${back("/games", "All games")}<h1>There’s no such night</h1>`); // /games/9999-99-99 used to be titled "Invalid Date"
  const h = `<h1>${nightTitle(night)}</h1>`, l = await nightResults(env, night, peek, h, who).catch(() => "");
  return page(`Games, ${nightTitle(night)}`, `${nav("games")}${back(`/games${peek ? "?story=1" : ""}`, "All games")}${l || `${h}<p class="sub">No finished games saved for this night.</p>${lionAsleep()}`}`, { css: LIVE_CSS + STORY_CSS + MARK_CSS + DUO_CSS + BEST_CSS });
}
/** A game's title in a text message: "Cavs vs Celtics, 8:00 tonight" until it starts, then the date. Never the score: the message would keep an old one, or give away how it ended. */
export function gameLink(g: Pick<LiveGame, "home" | "away" | "state" | "start">, now: Date): string {
  const at = new Date(g.start), ny = (o: Intl.DateTimeFormatOptions, d = at) => d.toLocaleString("en-US", { ...o, timeZone: "America/New_York" }), day = { month: "short", day: "numeric" } as const;
  const time = tipShort(g.start), today = nightOf(at) === nightOf(now);
  return `${g.away.short} vs ${g.home.short}, ${g.state !== "pre" ? ny(day) : `${time} ${today ? (etHour(at) >= 17 ? "tonight" : "today") : `on ${ny(day)}`}`}`;
}
/** The long read before a game, on a page of its own (his pick "2. A page of its own", Dec 31 2026, over opening it under its row and over always writing it out): "Full preview" until tip, the same address after it, "What we said before tip". */
export async function previewPage(env: Env, id: string, opts: GameOpts = {}) {
  const now = opts.now ?? new Date(), { g, t, read } = await gameView(env, id, opts), to = `/game/${id}`; let html = "";
  if (g && t) html = previewHtml(g, t, read ?? null, gameLink(g, now), { bare: opts.visitor });
  else if (g) {
    // it has started: what was saved before tip, with the men who played
    const night = nightOf(new Date(g.start)).replace(/^(\d{4})(\d\d)/, "$1-$2-"), [st, asks, margin, men, then] = await Promise.all([storedRead(env, id).catch(() => null), readPlan(env.DB, id), readMargin(env.DB, id), menFor(env, [g.away.id, g.home.id], seasonOf(new Date(g.start))), starsThen(env, night)]), r = st?.status === "ok" ? st.read : null, played = new Set(g.players.filter((p) => p.min > 0).map((p) => p.full));
    const all = Object.values(men).flat(), pidOf = (n: string) => all.find((m) => m.name === n)?.pid ?? null, here = Object.fromEntries(Object.entries(men).map(([k, l]) => [k, g.state === "post" ? l.filter((m) => played.has(m.name)) : l]));
    html = previewHtml(g, { margin, b2b: null, asks, pids: (await pidsFor(env, asks)) ?? {}, stars: { [g.away.id]: then(g, "away"), [g.home.id]: then(g, "home") }, best: [], now: null, men: here }, r, `${nick(g.away)} at ${nick(g.home)}`,
      { bare: opts.visitor, out: (r?.out ?? []).filter((x) => x.regular && x.avail === "out").map((x) => ({ pid: pidOf(x.name), name: x.name, side: x.side, what: shortHurt(x.what ?? ""), out: true, worth: 0 })) });
  }
  if (!g || !html) return emptyPage("No preview", `${nav("games")}${back(to, "The game")}<h1>There’s no preview for this game yet</h1>${goRows([to, "Back to the game"])}`);
  return page(`${g.away.short} vs ${g.home.short} preview`, `${nav("games")}${back(to, "The game")}<div class="pv1">${html}</div>`, { link: `${gameLink(g, now)}: ${g.state === "pre" ? "the full preview" : "what we said before tip"}`, css: PREVIEW_CSS });
}
export async function gamePage(env: Env, id: string, opts: GameOpts = {}) {
  const { html: frag, g } = await gameView(env, id, opts), q = opts.peek ? "?story=1" : "";
  return page(g ? `${g.away.short} vs ${g.home.short}` : "Game", `${nav("games")}<div id="live" data-src="/api/live/game/${esc(id)}${q}">${livePart(frag)}</div>`, { link: g && gameLink(g, opts.now ?? new Date()), css: LIVE_CSS + READ_CSS + HURT_CARD_CSS + COST_CSS + STEP_CSS + PLAN_CSS + LINE_CSS + STORY_CSS + ASK_BOX_CSS, script: GAME_JS });
}
