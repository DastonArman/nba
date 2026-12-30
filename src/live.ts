/**
 * Live game view ("Glance"): tonight's games list + one calm page per game.
 * Live data comes only from ESPN's keyless site API (the NBA's own CDN blocks cloud egress).
 * Season baselines come from the nba-stats D1 (PBPStats totals). The pregame read (src/livepre.ts) is built once, on the first open.
 * Nothing here runs on a schedule: opening a page is the only trigger.
 * Pure parsers/renderers are exported for scripts/live-test.ts.
 */
import { NAME } from "./appicon";
import { playerHref, teamHref } from "./links";
import { shortNames } from "./shortnames";
import { caught } from "./log";
import type { Env } from "./ingest";
import { back, emptyPage, esc, nav, opens, page, teamDot } from "./ui";
import { LION_CSS, lionAsleep, lionHead, lionBall, lionMark } from "./lion";
import { livePart } from "./offline";
import { MOTION_CSS, MOTION_JS } from "./motion";
import { LEAD_SPAN, inksOf, nick, ROWS_CSS, wholeGame } from "./rows";
import { planHtml, readPlan, PLAN_CSS } from "./gameplan";
import { COST_CSS, costRows } from "./injurycost";
import { STEP_CSS, stepLine } from "./pairpage";
import { readPairs, stepsUp } from "./pairs";
import { readNow } from "./teamsnow";
import { type Costs, BUILD_S, buildRead, freshenTick, whosOut, queuedReads, queueRead, readParts, renderRead, storedRead, READ_CSS } from "./livepre";
import { readReport } from "./gamereport";
import { readStory, type GameStory } from "./gamestory";
import { BEST_CSS, bestTonight, earlier } from "./bestfive";
import { lastNight, nightResults, nightTitle, reasonRows, storyLast, storyNames, storyPlayers, storySources, STORY_CSS } from "./gamestoryview";
import { chanceOf, chanceRow, readMargin } from "./winchance";
import { tvChips } from "./watch";
import { COMEBACK, COMEBACK_CSS } from "./comeback";
import { TEAM, TS, type Named } from "./statnames";
import { EDGE_CSS } from "./charts";
import { boards, gameNumbers, placeSheet, seasonPlaces, usually } from "./gamesheet";
import { gameFaces, reasonList, type GameFaces } from "./gamereasons";
import { headSpace, SHEET_CSS, tabBar, tabPart, TABS_JS } from "./gametabs";
import { judged, NORM_CSS, normKey, readNorms, type NormKey, type Norms } from "./norms";
import { BREAKS_CSS, howOf, howTitle, KINDS, matchup, MEANING, NAMES, readBreaks, techNote, type GameHow, type SeasonBreaks } from "./breaks";
import { HURT_CARD_CSS, hurtTap, type HurtTap } from "./hurtcard";
import { hurtOn } from "./hurtlist";
import { comingUp, injuryNote, nightHead, onNow, LIST_CSS, LIST_JS, DUO_CSS, MARK_CSS, tipShort } from "./gamelist";
import { seenNow, todaysPicks, type Today } from "./picks";
import { ASK_BOX_CSS, ASK_BOX_JS, boxFor } from "./gameask";
import { askers } from "./account";
import { PERSON_JS } from "./chatui";
import { TAIL_JS } from "./lionlive";
import { saveTap, tapsOn } from "./taps";
import { ownerOf } from "./house";
import { aheadOf, bigOf, readAhead, readWeek, weekStrip, WEEK_CSS, type Ahead, type Week } from "./week";
import { finalLuck, modelGame, SHOT_MODEL, shotBeliefs } from "./luckmodel";
import { luckSwitch } from "./luckswitch";
import { rotationChart, rotationOf, ROT_CSS, ROT_JS, type Rotation } from "./rotation";
import { bigFact, boxFrom, luckScore, luckNote, luckTake, matchBox, topLines, parsePlays, who, whyNow, sources, LEAGUE_DEFAULT, type LuckScore, type Sources, type Why, type PlayerBase, type WhyBase, type TeamBase } from "./livewhy";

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
export interface Moment { side: "home" | "away"; html: string; pri: number; kind: string; who?: string; call?: string }
/** ESPN's team line for one side, plus the makes and tries the four factors need. */
export interface TeamLine { fgm: number; fga: number; tpm: number; tpa: number; ftm: number; fta: number; oreb: number; dreb: number; ast: number; to: number; stl: number; blk: number; paint: number; /** ESPN's own fast-break points. Not shown: ours is `LiveGame.how` */ fast: number; offTo: number; pf: number; big: number }
export interface LiveGame {
  teams: { home: TeamLine; away: TeamLine } | null;
  points: Record<"home" | "away", Sources> | null;
  /** Second-chance points: scored after an offensive rebound, before the other team gets the ball. ESPN has no such number, so it is counted from the plays. */
  second: Record<"home" | "away", number> | null;
  /** Points from the half court, fast breaks and putbacks (src/breaks.ts). Null before tip, and when the plays don't add up to the score. */
  how: GameHow | null;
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
      if (b?.tp != null && b.tpa >= 20 && gp - b.tp >= 25) out.push({ side: p.side, who: p.id, kind: "hot", pri: 70 + p.tpm, html: `${who} <b class="hot">${p.tpm}-${p.tpa} from 3</b>, season ${b.tp}%`, ...(live ? { call: "likely to cool" } : {}) });
      else if (!b?.tp && p.tpm >= 5) out.push({ side: p.side, who: p.id, kind: "hot", pri: 70 + p.tpm, html: `${who} <b class="hot">${p.tpm}-${p.tpa} from 3</b>` });
    }
    // 5. foul trouble (live only)
    const limit = g.period <= 1 ? 2 : g.period === 2 ? 3 : g.period === 3 ? 4 : 5;
    if (live && p.pf >= limit) out.push({ side: p.side, who: p.id, kind: "fouls", pri: 60 + p.pf, html: `${who} <b>${p.pf} fouls</b> in ${periodName(g.period)}` });
    // 6. cold shooting
    if (p.fga >= 8 && p.fgm / p.fga <= 0.25) out.push({ side: p.side, who: p.id, kind: "cold", pri: 50 + p.fga, html: `${who} <b>${p.fgm}-${p.fga} FG</b>${b?.fg != null ? `, season ${b.fg}%` : ""}`, ...(live && b?.fg != null && b.fg >= 40 ? { call: "likely to warm up" } : {}) });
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
  const why = state === "pre" || !le ? null : whyNow({ luck: adj ?? undefined, state, period: period || le.period, clock: period ? clock : le.clock, home: { ...home, score: state === "in" || counted !== evs ? home.score : le.home }, away: { ...away, score: state === "in" || counted !== evs ? away.score : le.away }, names, wp: (j?.winprobability ?? []).map((w: any) => ({ id: String(w.playId ?? ""), p: num(w.homeWinPercentage) })), evs, counted, offTo, base: whyBase });
  // same leader, one basket apart: the headline follows the score box above it
  const box = home.score - away.score, last = why ? why.diff[why.diff.length - 1].y : 0; if (why && box && Math.sign(box) === Math.sign(last) && Math.abs(box - last) <= 4) why.verdict = why.verdict.replace(/\bby \d+/, `by ${Math.abs(box)}`);
  const enough = le && (state === "post" || le.t >= 360) && why, luck: LiveGame["luck"] = enough ? { ...(adj ?? luckScore(boxFrom(counted), whyBase, now)), breaks: adj && !model ? [] : Array.from({ length: le.period - 1 }, (_, i) => { const past = evs.filter((e) => e.period <= i + 1), end = past[past.length - 1], real = { home: end?.home ?? 0, away: end?.away ?? 0 }; return { period: i + 1, real, luck: model ? model(real, i + 1) : luckScore(boxFrom(past), whyBase, real) }; }) } : null;
  return {
    luck, teams, points: evs.length ? sources(counted) : null, second: evs.length ? boxFrom(counted).second : null, why, id: String(j?.header?.id ?? ""), state, detail: String(st.type?.shortDetail ?? st.type?.detail ?? ""), period, clock, start: String(comp.date ?? ""),
    home, away, tv: tvOf(comp), lines: { home: (hc.linescores ?? []).map((l: any) => String(l.displayValue ?? l.value ?? "")), away: (ac.linescores ?? []).map((l: any) => String(l.displayValue ?? l.value ?? "")) },
    players, wp, moments: state === "pre" ? [] : pickMoments(g, scoringPlays(j), players, base), baseAsOf: null, fetchedAt,
    how: howOf(j, home, away, teams), rot: state === "pre" ? null : rotationOf(evs, players, startersOf(j)),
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
export const LIVE_CSS = `${ROWS_CSS}${ROT_CSS}${BREAKS_CSS}${SHEET_CSS}${EDGE_CSS}${NORM_CSS}
${LION_CSS}
${MOTION_CSS}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px;min-height:44px;margin-bottom:6px}.top h1{margin:0}.top>span,.top>a{color:var(--mut);font-size:16px;white-space:nowrap}
.gh{all:unset;display:flex;align-items:center;min-height:44px;margin-top:14px;font-size:18px;font-weight:600;letter-spacing:-.01em;cursor:pointer}.gh:focus-visible{outline:3px solid #2f6bff}h2.gh{cursor:default}
.nx{display:flex;align-items:center;justify-content:space-between;gap:18px;padding:12px 0;border-top:1px solid var(--line);text-decoration:none}.gh+template+.nx,.gh+.nx{border-top:0}
.whys{margin:0;padding:0;list-style:none}.whys li{padding:10px 0;border-top:1px solid var(--line);font-size:16px;line-height:1.4;color:var(--body)}.whys li:first-child{border:0;padding-top:0}.whys b{display:block;color:var(--fg);font-weight:600}
.sc{position:sticky;top:env(safe-area-inset-top);z-index:4;background:#fff;display:flex;align-items:center;margin:-16px -18px 0;padding:6px 18px 6px 6px;min-height:62px}.sc .back{margin:0;flex:none}.sr{flex:1;min-width:0;display:flex;align-items:center;justify-content:space-between;gap:6px}.tm{display:flex;align-items:center;gap:7px;min-height:44px;font-weight:600;font-size:16px;white-space:nowrap;text-decoration:none}.tm:active,a.pl:active{opacity:.55}.tm small{color:var(--mut);font-weight:400;font-size:14px}.sr strong{font-size:36px;font-weight:700;letter-spacing:-.045em;line-height:1.1}.clk{font-size:14px;line-height:1.25;color:var(--mut);text-align:center;min-width:36px}.sr.tight{gap:4px}.tight .tm{font-size:14px;gap:5px;letter-spacing:-.01em}.tight strong{font-size:28px}@media(max-width:350px){.tight .tm{font-size:14px;gap:3px}.tight strong{font-size:22px}.tight .clk{min-width:0;font-size:14px}}.clk b{display:block;font-weight:500;white-space:nowrap}
.pre0 .tm{display:block;line-height:1.3}.pre0 .tm small{display:block}.pre0 .tm:last-child{text-align:right}.pre0 .clk b{color:var(--fg);font-size:18px;font-weight:600}
.lk{display:flex;align-items:center;justify-content:center;gap:12px;margin:0 auto 6px;padding:4px 12px;min-height:44px;background:none;color:var(--mut);font-weight:400;font-size:16px;border-radius:12px}.lk b{font-size:18px;font-weight:600;letter-spacing:-.02em}.lk i{display:inline-grid;place-items:center;width:17px;height:17px;margin-left:6px;border:1.3px solid;border-radius:50%;font-size:14px;line-height:1;font-weight:600;font-style:normal}
.sec{font-size:22px;font-weight:700;letter-spacing:-.02em;margin:32px 0 8px}
.nb{white-space:nowrap}.wh0{margin-top:22px}.vb{margin:24px 0 0}.vd{font-size:28px;font-weight:700;line-height:1.15;letter-spacing:-.03em;margin:0;text-wrap:pretty}.vb .dk{font-size:18px;line-height:1.42;color:var(--body);margin:9px 0 0}.vb .dk b{color:var(--fg);font-weight:600}.vb .nt{font-size:16px;color:var(--mut);margin:9px 0 0}
.why table{font-size:16px}.why tr{display:block;border-top:1px solid var(--line);padding:13px 0}.why td{display:block;padding:0;border:0;line-height:1.42;color:var(--body)}.why td b{color:var(--fg);font-weight:600}.why td.k{color:var(--mut);font-size:14px;margin-bottom:2px}.why td.k:empty{display:none}.why td.k em{font-style:normal;background:var(--pale);color:var(--fg);font-weight:600;padding:1px 6px;border-radius:4px;margin-left:7px;white-space:nowrap}
.why tr.g{border:0;padding:18px 0 4px}.why tr.g:first-child{padding-top:4px}.why tr.g th{padding:0;border:0;font-size:18px;font-weight:700;color:var(--fg)}.why tr.g+tr{border-top:0;padding-top:6px}.why td.none{color:var(--mut)}
.gc{margin:0 -18px}.gc.soon{min-height:337px;display:grid;place-items:center;text-align:center;color:var(--mut);font-size:16px}@media(max-width:350px){.gc .ct{font-size:16px}}
.cv+.cv{margin-top:12px}
.ct{font-size:16px;font-weight:600;line-height:1.3;margin:0 18px 8px;min-height:21px;font-variant-numeric:tabular-nums}
.wpb{position:relative;background:var(--pale);touch-action:pan-y;cursor:ew-resize;user-select:none;-webkit-user-select:none;}.wp{display:block;width:100%}.wpb .an{position:absolute;transform:translateX(-50%);font-size:14px;font-weight:600;line-height:16px;white-space:nowrap}.wpb .sd{transform:none;padding-left:18px;font-size:14px}
.wpb .tn{position:absolute;right:4px;transform:translateY(-50%);font-size:14px;line-height:12px;color:var(--mut)}.wpb .an,.wpb .tn{transition:opacity .15s}.wpb.on .an,.wpb.on .tn{opacity:0}
.cur{position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;background:var(--fg);box-shadow:0 0 0 1px #fff;display:none;pointer-events:none}.on .cur{display:block}.cv+.cv .cur span{display:none}.cur span{position:absolute;top:4px;left:0;background:var(--fg);color:#fff;font-size:14px;font-weight:600;line-height:20px;padding:3px 8px;border-radius:6px;white-space:nowrap}
.qt4{position:relative;height:22px;font-size:14px;line-height:22px;color:var(--mut)}.qt4 span{position:absolute;white-space:nowrap;transform:translateX(-50%)}
.tc table{table-layout:fixed;font-size:16px}.tc col.n{width:74px}.tc tr{display:table-row}.tc td,.tc th{display:table-cell;padding:3px 0;border:0;border-top:1px solid var(--line);vertical-align:middle}.tc tr.g th,.tc tr.g td{border:0;padding:14px 0 4px;font-size:14px;font-weight:400;color:var(--mut)}.tc tr.g th+th{text-align:center}.tc tr.g+tr th,.tc tr.g+tr td{border-top:0}.tc tr.g th:first-child{color:var(--fg);font-size:16px;font-weight:600}
.tc td{text-align:center;color:var(--mut);font-variant-numeric:tabular-nums}.tc td span{display:block;padding:6px 0;font-size:18px;line-height:1.25}.tc td small{display:block;font-size:14px;font-weight:400;line-height:1.2}.tc td.up{color:var(--fg);font-weight:700}.tc .pt th{padding-left:16px}.tc .pt th button{color:var(--mut)}
.tc th button{all:unset;display:flex;align-items:center;width:100%;min-height:44px;color:var(--fg);font-size:16px;line-height:1.25;cursor:pointer}.tc th button:focus-visible{outline:3px solid #2f6bff}.hint{color:var(--mut);font-size:16px;margin:-4px 0 0}
.lab{font-size:16px;font-weight:600;margin-bottom:4px}
.pl{display:flex;align-items:center;gap:10px;text-decoration:none;padding:10px 0;border-top:1px solid var(--line)}.pl:first-child{border-top:0}.pl>span{flex:1;min-width:0;line-height:1.3}.pl>span b{font-weight:600}.pl small{display:block;color:var(--mut);font-size:16px}.pl strong{font-size:28px;letter-spacing:-.03em;line-height:1}.pl strong small{display:inline;font-size:16px;font-weight:500;letter-spacing:0;margin-left:4px}
.ls,.full{white-space:nowrap}.ls td,.ls th{padding:6px;text-align:center}.ls td:first-child,.ls th:first-child,.full td:first-child,.full th:first-child{text-align:left}.full td,.full th{box-sizing:border-box;height:44px;padding:0 7px;font-size:16px;text-align:right;font-variant-numeric:tabular-nums}.full tr:first-child>*{height:32px;font-size:14px;border:0}.full td.b{font-weight:700}
/* the names stand beside the part that slides, never on top of it (his words on the season table: "Fix the UI scrolling overlapping issues") */
.pbx{display:flex}.pbn{flex:none;max-width:44%;padding-top:32px;margin-right:6px}.pbn a{display:flex;align-items:center;box-sizing:border-box;height:44px;border-top:1px solid var(--line);font-size:16px;line-height:1.15;font-weight:600;color:var(--fg);text-decoration:none}.pbs{flex:1;min-width:0;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none;-webkit-mask:linear-gradient(270deg,transparent,#000 22px);mask:linear-gradient(270deg,transparent,#000 22px)}.pbs::-webkit-scrollbar{display:none}.pbs table{width:auto;min-width:100%}.pbs td:last-child,.pbs tr:first-child th:last-child{padding-right:24px}.pbs tr>:first-child{padding:0;width:0;max-width:0}.pbs th span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.err{background:var(--pale);border-radius:14px;padding:14px 16px;margin-top:12px}
details.more{border-top:1px solid var(--line)}details.more:last-of-type{border-bottom:1px solid var(--line)}details.more>summary{cursor:pointer;font-weight:600;font-size:18px;min-height:56px;list-style:none;display:flex;align-items:center;justify-content:space-between}.gm>.gc~details.more:first-of-type{margin-top:28px}
details.more>summary::-webkit-details-marker{display:none}details.more>summary:after{content:"";width:9px;height:9px;border:solid var(--mut);border-width:0 2.2px 2.2px 0;transform:rotate(45deg);margin:-5px 5px 0 0;transition:transform .2s}details.more[open]>summary:after{transform:rotate(225deg);margin-top:5px}
details.more>.inner{padding:0 0 18px}
@media(max-width:350px){.tm{font-size:14px;gap:5px}.tm .t{display:none}.sr strong{font-size:28px}.vd{font-size:28px}.tc col.n{width:64px}.lk{gap:8px;padding:4px 0;font-size:14px}}
`;

const ago = (ms: number) => `<span class="ago" data-at="${ms}">just now</span>`;

/**
 * The game as one drawn line, x = the whole game's clock, the visitors above and home below, in the color of whoever is ahead (his pick, Dec 27).
 * "margin" = score margin, basket by basket: the quarter-by-quarter story. "wp" = ESPN's win chance. Labels sit on the biggest runs.
 * `second` = the graph under another one on the same clock: the runs and the quarters are already named above it.
 */
function chartBox(g: LiveGame, view: "margin" | "wp", bands: { from: number; to: number }[], H: number, second = false): string {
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
  // each team's label sits inside its own half: the outer left corner, or the nearest spot there that is clear of the line
  const side = (t: LiveGame["home"], a: number, b: number, edge: number, text: string) => {
    let best = { x: 0, top: 0, n: Infinity };
    for (let x = 0; x <= 75; x += 5) for (let top = a; top <= Math.max(a, b - 16); top += 1) {
      const n = seen.slice(x, x + 26).filter(([p, q]) => q > top - 1 && p < top + 17).length * 10 + x / 5 + Math.abs(top - edge) / 6 + (x < 8 && tens.some((v) => yOf(v) > 10 && yOf(v) - 11 < top + 13 && yOf(v) > top) ? 1.5 : 0);
      if (n < best.n) best = { x, top, n };
    }
    put.push([best.x + 14, best.top, 14]);
    return `<span class="an sd" style="left:${best.x}%;top:${best.top.toFixed(1)}px;color:${t === g.home ? ink.home : ink.away}">${esc(nick(t))}${text}</span>`;
  };
  const sides = side(g.away, 1, mid - 1, 1, M ? " ahead" : "") + side(g.home, mid + 1, H - 1, H - 17, M ? " ahead" : "");
  const nums = tens.filter((v) => yOf(v) > 10 && !(M && Math.abs(yOf(v) - xy[xy.length - 1][1]) < 17 && xy[xy.length - 1][0] > 0.9 * W) && !put.some(([a, b, h]) => a - h < 8 && yOf(v) - 11 < b + 13 && yOf(v) > b)); // a gridline number never sits under a team name
  const played = g.state === "in" ? Math.max(35, (100 * xy[xy.length - 1][0]) / W) : 100; // a run is never named over the part of a game still to be played, once there is room for the words
  const runs: number[] = [], labels = ln && !second ? w!.labels.map((l) => { // the bigger run first, and never two on top of each other: stacked, nobody could tell which part of the line each one meant (Heat at Mavs, Dec 29 2026)
    const c = Math.min(82, Math.max(18, (100 * l.x) / end)), at = seen[Math.min(99, Math.floor((100 * l.x) / end))], y0 = Number.isFinite(at[0]) ? (at[0] + at[1]) / 2 : mid; let best = { x: c, top: 0, n: Infinity };
    for (const x of [c, c - 8, c + 8, c - 16, c + 16, c - 24, c + 24]) for (let top = 0; top <= H - 16; top += 3) {
      if (x < 17 || x > 83) continue;
      const n = seen.filter(([a, b], k) => Math.abs(k - x) < 16 && b > top - 1 && a < top + 17).length + (put.some(([a, b, h]) => Math.abs(a - x) < h + 16.5 && Math.abs(b - top) < 19) ? 1e4 : 0) + (mid > top && mid < top + 13 ? 2 : 0) + (x + 16 > played ? 40 : 0) + Math.abs(x - c) / 20 + Math.abs(top + 6 - y0) / 30;
      if (n < best.n) best = { x, top, n };
    }
    if (best.x + 16 > played || runs.some((x) => Math.abs(x - best.x) < 20)) return ""; // no room yet: the reasons under the graphs still name the run
    runs.push(best.x); put.push([best.x, best.top, 16.5]);
    return `<span class="an" style="left:${best.x.toFixed(1)}%;top:${best.top}px">${esc(l.text)}</span>`; }).join("") : "";
  const { lead, p } = wpNow(g), title = M ? w!.title : wpTitle(g);
  const k = `${M ? "m" : "w"}${esc(g.id)}`, hl = (y: number, o: number) => `<line x1="0" y1="${y.toFixed(1)}" x2="${W}" y2="${y.toFixed(1)}" stroke="var(--fg)" stroke-opacity="${o}" stroke-width="1" vector-effect="non-scaling-stroke"/>`, tail = xy[xy.length - 1];
  const half = (w: "u" | "d", col: string) => `<g clip-path="url(#${k}${w})"><polygon points="${area}" fill="${col}" opacity=".12"/><polyline fill="none" stroke="${col}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" points="${pts}"/></g>`;
  return `<div class="cv">${M && g.state === "in" && w!.edges ? "" : `<p class="ct">${esc(title)}</p>`}<div class="wpb"><svg class="wp" style="height:${H}px" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${M ? `Score margin over time, now ${g.home.score === g.away.score ? "tied" : `${esc((g.home.score > g.away.score ? g.home : g.away).abbr)} by ${Math.abs(g.home.score - g.away.score)}`}` : `Win chance: ${esc(lead.abbr)} ${p}%`}">
<defs><clipPath id="${k}u"><rect width="${W}" height="${mid.toFixed(1)}"/></clipPath><clipPath id="${k}d"><rect y="${mid.toFixed(1)}" width="${W}" height="${(H - mid).toFixed(1)}"/></clipPath></defs>${ln ? bands.map((b) => `<rect x="${((b.from / end) * W).toFixed(1)}" width="${(((b.to - b.from) / end) * W).toFixed(1)}" y="0" height="${H}" fill="var(--fg)" opacity=".09"/>`).join("") : ""}
${breaks.map((b) => `<line x1="${(b.x * W).toFixed(1)}" x2="${(b.x * W).toFixed(1)}" y1="0" y2="${H}" stroke="#fff" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`).join("")}${tens.map((v) => hl(yOf(v), 0.08)).join("")}${hl(mid, 0.25)}${half("u", ink.away)}${half("d", ink.home)}</svg>${nums.map((v) => `<span class="tn" style="top:${yOf(v).toFixed(1)}px">${Math.abs(v)}</span>`).join("")}${sides}${labels}${M ? lionBall(((100 * tail[0]) / W).toFixed(2), tail[1].toFixed(1)) : g.state === "in" ? `<i class="now" style="left:${((100 * tail[0]) / W).toFixed(2)}%;top:${tail[1].toFixed(1)}px;background:${tail[1] < mid ? ink.away : ink.home}"></i>` : ""}<div class="cur"><span></span></div></div>
${qs.length && !second ? `<div class="qt4">${qs.map((t, i) => `<span style="left:${((100 * (t + (i < 4 ? 360 : 150))) / end).toFixed(1)}%">${i < 4 ? ["1st", "2nd", "3rd", "4th"][i] : i === 4 ? "OT" : `${i - 3}OT`}</span>`).join("")}</div>` : ""}</div>`;
}
/** Win chances in game order. ESPN appends late corrections to its own list, so that list's last entry can be a quarter old. */
const wps = (g: LiveGame) => (g.why && g.why.line.length > 1 ? g.why.line.map((q) => q.p) : g.wp);
const wpNow = (g: LiveGame) => { const v = wps(g)[wps(g).length - 1] ?? 0.5; return { lead: v >= 0.5 ? g.home : g.away, p: Math.round(Math.max(v, 1 - v) * 100) }; };
/** Live: where the model stands. Final: how close the loser got, by the model. */
function wpTitle(g: LiveGame): string {
  const nm = (s: "home" | "away") => { const t = g[s], x = who({ id: t.id, abbr: t.abbr, name: t.name, short: t.short, score: t.score }); return { n: x.n[0].toUpperCase() + x.n.slice(1), have: x.pl ? "have" : "has", ps: x.n.endsWith("s") ? "'" : "'s" }; };
  if (g.state !== "post") { const { lead, p } = wpNow(g), t = nm(lead === g.home ? "home" : "away"); return p <= 52 ? "About a coin flip right now" : `${t.n} ${t.have} ${p === 8 || p === 11 || p === 18 || (p >= 80 && p < 90) ? "an" : "a"} ${p}% chance to win`; }
  const t = nm(g.home.score > g.away.score ? "away" : "home"), best = Math.round(100 * Math.max(...wps(g).map((v) => (g.home.score > g.away.score ? 1 - v : v))));
  return `${t.n}${t.ps} win chance ${best > 50 ? "peaked at" : "never topped"} ${best}%`;
}
/** A game's page shows both graphs on one clock: the lead, then a shorter win chance under it (his pick over a switch, Dec 28 2026). One thumb reads both. */
/** `bands` shades stretches of the game, the same in both views. */
export function gameChart(g: LiveGame, bands: { from: number; to: number }[] = []): string {
  const hasWp = g.wp.length > 1, hasM = !!g.why && g.why.diff.length > 2;
  const m = chartBox(g, "margin", bands, hasWp ? 170 : 210), w = chartBox(g, "wp", bands, hasM ? 104 : 210, hasM);
  if (!m) { const soon = g.state === "in" && g.period <= 1; if (!w || soon) return soon ? `<div class="gc soon"><p>The lead is drawn here after the first few baskets.</p></div>` : ""; } // the table under it must not jump when the graphs arrive
  // what a thumb on the line reads out: the margin after every basket and the win chance, by game second
  const t = (s: "home" | "away") => nick(g[s]), drag = g.why && g.why.diff.length > 2 ? ` data-drag="${esc(JSON.stringify({ home: t("home"), away: t("away"), end: wholeGame(g.why.diff[g.why.diff.length - 1].x) / 0.955, m: g.why.diff.map((q) => [Math.round(q.x), q.y]), w: g.why.line.map((q) => [Math.round(q.x), Math.round(q.p * 100)]) }))}"` : "";
  return `<div class="gc"${drag}>${m}${w}</div>`;
}

/** Where points come from, in his words (Dec 29 2026). `Twos` stands for the first three when ESPN gives no spots. */
const SPOTS = { rim: "Rim", paint: "Non-Rim Paint 2s", mid: "Non-Paint 2s", three: "Threes", ft: "Free Throws" };
/** The same stat is called what the team page calls it (src/statnames.ts). `REST` = the two kinds of twos away from the rim, together. */
const ORB = TEAM.oreb[0], REST = "Non-rim 2s";
/** One sentence on every stat in the table, shown in the slide-up card. */
const MEANS: Record<string, string> = {
  [SPOTS.rim]: "Points from layups, dunks and shots right by the basket.", [SPOTS.paint]: "Points from two-pointers inside the painted lane, but not right at the basket.", [SPOTS.mid]: "Points from two-pointers outside the painted lane, like mid-range jumpers.", Twos: "Points from every shot inside the three-point line.",
  [NAMES.half]: MEANING.half, [NAMES.fast]: MEANING.fast, [NAMES.put]: MEANING.put,
  [SPOTS.three]: "Points from shots behind the three-point line.", [SPOTS.ft]: "Points from the foul line, one for each make.", [TS]: "True shooting. What a team makes of its shots, with threes and free throws counted.",
  [ORB]: "How often a team got its own miss back.", [REST]: "Points from every other two-pointer, inside the painted lane and outside it.", Rebounds: "Missed shots a team grabbed, at either end.", Assists: "Passes that led straight to a made basket.", Turnovers: "Times a team lost the ball without getting a shot up. Fewer is better.", "Steals + blocks": "Times a team took the ball away or swatted a shot.",
  "Points off turnovers": "Points a team scored after the other team lost the ball.", "Second-chance points": "Points scored after a team got its own miss back.", Fouls: "Fouls called on a team. Fewer is better.",
};
/** One row of a two-team table: the better number is bold, and one that is unusual for an NBA game sits on a color (src/norms.ts). */
function rowOf(g: LiveGame, norms: Norms | null) {
  const { away: a, home: h } = g.teams!, ink = inksOf(g);
  return (name: string, k: NormKey, f: (t: TeamLine, o: TeamLine) => number, o: { less?: boolean; pct?: boolean; /** one of the parts of the row above it */ part?: boolean; shots?: (t: TeamLine) => { m: number; a: number }; under?: (t: TeamLine) => string } = {}) => {
    const x = f(a, h), y = f(h, a), t = (v: number) => `${Math.round(v)}${o.pct ? "%" : ""}`, d = t(x) === t(y) ? 0 : (x - y) * (o.less ? -1 : 1);
    const td = (v: number, on: boolean, s: Side, q = o.shots?.(s === g.away ? a : h)) => `<td${on ? ' class="up"' : ""}><span>${judged(norms, g, k, v, t(v))}${q ? `<small>${q.m} of ${q.a}</small>` : o.under ? `<small>${o.under(s === g.away ? a : h)}</small>` : ""}</span></td>`;
    const big = (v: number, s: Side) => `<div><b>${t(v)}</b><span>${teamDot(s === g.home ? ink.home : ink.away)}${esc(nick(s))}</span></div>`;
    return `<tr${o.part ? ' class="pt"' : ""}><th scope="row">${opens("", name, name, `<div class="sv">${big(x, g.away)}${big(y, g.home)}</div><p>${usually([name, MEANS[name] ?? ""], norms, k, o.pct ? "%" : "")[1]}</p>`)}</th>${td(x, d > 0, g.away)}${td(y, d < 0, g.home)}</tr>`;
  };
}
/** How each team scored (src/breaks.ts), in the look of the table under it. What each usually scores that way shows once the game is over: beside half a game's points it would mislead. */
export function howTable(g: LiveGame, season: SeasonBreaks | null = null, norms: Norms | null = null): string {
  if (!g.how || !g.teams) return "";
  const row = rowOf(g, norms), us = (t: TeamLine) => (t === g.teams!.away ? "away" : "home"), hd = (t: Side) => `<th scope="col">${esc(nick(t))}</th>`, usual = g.state === "post" ? { away: season?.teams[g.away.abbr]?.usual, home: season?.teams[g.home.abbr]?.usual } : null;
  return `<div class="sec">${esc(howTitle(g))}</div><div class="why tc hw"><table><colgroup><col><col class="n"><col class="n"></colgroup><tr class="g"><th scope="col">Points from</th>${hd(g.away)}${hd(g.home)}</tr>${KINDS.map((k) => row(NAMES[k], k, (t) => g.how![us(t)][k].pts, usual?.away && usual.home ? { under: (t) => `usually ${Math.round(usual[us(t)]![k])}` } : {})).join("")}</table></div><p class="src">A fast break is a chance taken within eight seconds of a steal or a defensive rebound.${esc(techNote(g))}</p>`;
}
/** Both teams side by side: where the points came from (adds up to the score), then the team stats. The better number is bold, and one that is unusual
 *  for an NBA game sits on a color from halftime on (his pick "Color the unusual ones", Dec 29 2026; it replaced shading the bigger edge in the team's color). */
export function teamTable(g: LiveGame, norms: Norms | null = null): string {
  if (!g.teams) return "";
  const { away: a, home: h } = g.teams, row = rowOf(g, norms);
  const made = (name: string, k: "rim" | "rest" | "twos" | "paint" | "mid" | "three" | "ft", worth: number, shots: (t: TeamLine) => { m: number; a: number }, part = false) => row(name, k, (t) => worth * shots(t).m, { shots, part });
  const spot = (k: "rim" | "paint" | "mid") => (t: TeamLine) => g.points![t === a ? "away" : "home"][k];
  const points = (g.points ? made(SPOTS.rim, "rim", 2, spot("rim")) + made(REST, "rest", 2, (t) => gameNumbers(g, t === a ? "away" : "home").rest!) + made(SPOTS.paint, "paint", 2, spot("paint"), true) + made(SPOTS.mid, "mid", 2, spot("mid"), true) : made("Twos", "twos", 2, (t) => ({ m: t.fgm - t.tpm, a: t.fga - t.tpa })))
    + made(SPOTS.three, "three", 3, (t) => ({ m: t.tpm, a: t.tpa })) + made(SPOTS.ft, "ft", 1, (t) => ({ m: t.ftm, a: t.fta }));
  const stats = row(TS, "ts", (t) => { const n = t.fga + 0.44 * t.fta; return n ? (50 * (2 * t.fgm + t.tpm + t.ftm)) / n : 0; }, { pct: true })
    + row(ORB, "orb", boards, { pct: true })
    + row("Rebounds", "reb", (t) => t.oreb + t.dreb) + row("Assists", "ast", (t) => t.ast) + row("Turnovers", "to", (t) => t.to, { less: true }) + row("Steals + blocks", "stk", (t) => t.stl + t.blk)
    + row("Points off turnovers", "offTo", (t) => t.offTo) + (g.second ? row("Second-chance points", "second", (t) => g.second![t === a ? "away" : "home"]) : "") + row("Fouls", "pf", (t) => t.pf, { less: true });
  const hd = (t: Side) => `<th scope="col">${esc(nick(t))}</th>`;
  return `<div class="sec">Team comparison</div>${normKey(norms, g, "", "hint")}<p class="hint">Tap a stat for what it means.</p><div class="why tc"><table><colgroup><col><col class="n"><col class="n"></colgroup><tr class="g"><th scope="col">Points from</th>${hd(g.away)}${hd(g.home)}</tr>${points}<tr class="g"><th scope="col">Team stats</th><td></td><td></td></tr>${stats}</table></div>`;
}

const KIND: Record<string, string> = { run: "Run", swing: "Swing", scoring: "Scoring", hot: "Shooting", cold: "Shooting", fouls: "Fouls" };
/** One why-row: kind tag on the left, the call (red) under it only when the rule actually makes one. */
export function whyRow(m: Moment): string {
  return `<tr><td class="k">${esc(KIND[m.kind] ?? m.kind)}${m.call ? `<em>${esc(m.call)}</em>` : ""}</td><td>${m.html}</td></tr>`;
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

function fullBox(g: LiveGame): string {
  const t = (s: "home" | "away") => {
    const rows = g.players.filter((p) => p.side === s).sort((a, b) => b.min - a.min);
    return `<div class="lab" style="margin-top:18px">${esc(g[s].name)}</div><div class="pbx"><div class="pbn">${rows.map((p) => `<a href="${playerHref(p.id)}">${esc(p.name)}</a>`).join("")}</div><div class="pbs" tabindex="0" role="region" aria-label="${esc(g[s].name)} box score, slides sideways"><table class="full"><tr><td></td><th>Min</th><th>Pts</th><th>Reb</th><th>Ast</th><th>FG</th><th>3P</th><th>TO</th><th>Fouls</th><th>+/-</th></tr>${rows.map((p) =>
      `<tr><th scope="row"><span>${esc(p.name)}</span></th><td>${p.min}</td><td class="b">${p.pts}</td><td>${p.reb}</td><td>${p.ast}</td><td>${p.fgm}-${p.fga}</td><td>${p.tpm}-${p.tpa}</td><td>${p.to}</td><td>${p.pf}</td><td>${p.pm > 0 ? "+" : ""}${p.pm}</td></tr>`).join("")}</table></div></div>`;
  };
  const n = Math.max(g.lines.home.length, g.lines.away.length);
  const ls = n ? `<div class="scroll"><table class="ls"><tr><th></th>${Array.from({ length: n }, (_, i) => `<th>${periodName(i + 1)}</th>`).join("")}<th>T</th></tr>${(["away", "home"] as const).map((s) => `<tr><td>${esc(g[s].abbr)}</td>${g.lines[s].map((v) => `<td>${esc(v)}</td>`).join("")}<td><b>${g[s].score}</b></td></tr>`).join("")}</table></div>` : "";
  return g.players.length ? `<div class="sec">Box score</div>${ls}${t("away")}${t("home")}` : "";
}

/** The luck-adjusted score, right under the real one so the two read together. */
const luckRow = (g: LiveGame) => { if (!g.luck) return ""; const l = g.luck, ink = inksOf(g), big = (s: "home" | "away") => `<div><b>${l[s]}</b><span>${teamDot(ink[s])}${esc(nick(g[s]))}</span></div>`;
  return opens("lk", `<b>${l.away}</b><span>Shooting luck-adjusted<i aria-hidden="true">i</i></span><b>${l.home}</b>`, "Shooting luck-adjusted score", `<div class="sv">${big("away")}${big("home")}</div><p>${esc(luckTake(l, { home: g.home.score, away: g.away.score }, { home: who(g.home).n, away: who(g.away).n }, g.state === "in"))}</p><p>${esc(luckNote(l))}</p>`); };
/** What the page says first after the score, in a space that never changes size, and what goes with it further down: the other side's case. A written verdict's first sentence is the headline. */
function headline(g: LiveGame, story: GameStory | null): { head: string; under: string } {
  if (story) { const m = /^(.+?[.!?])\s+(?=[A-Z])(.+)$/s.exec(story.verdict); return { head: m ? m[1] : story.verdict, under: m ? `<p class="dk">${esc(m[2])}</p>` : "" }; }
  const w = g.why; if (!w) return { head: "", under: "" }; if (!w.edges) return { head: w.verdict, under: "" }; // a report saved before edges, until it is reworked
  const t = topLines(g, w.edges, bigFact(g), w.moved), note = g.wp.length > 1 ? w.note.replace(/\s*ESPN's model[^.]*\./, "") : w.note; // the win chance graph already says who the model favors
  const said = new Set(w.rows.map((r) => w.heads[r.side])); if (w.rows.some((r) => ahead(g, r.side))) said.add("Thanks to"); // the rows under that heading already make the case
  return { head: t.head, under: `${t.under.filter((x) => !said.has(x.label)).map((x) => `<p class="dk"><b>${esc(x.label)}:</b> ${esc(x.text)}</p>`).join("")}${note ? `<p class="nt">${esc(note)}</p>` : ""}` };
}

const shortDay = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const ahead = (g: LiveGame, s: "home" | "away") => g[s].score > g[s === "home" ? "away" : "home"].score;
/** A hyphenated word in a headline stays on one line. */
const whole = (html: string) => html.replace(/[\w’]+(?:-[\w’]+)+/g, (x) => `<span class="nb">${x}</span>`);
/** Before tip: the read and the season, cut up for the three tabs. `head` is plain text. */
export interface Before { head: string; /** the line over the headline: each team's chance to win */ over?: string; sheet: string; game: string; teams: string; players: string }
/** The refreshable part of a game page: the score and three tabs (src/gamesheet.ts), each thing always in the same tab and in the same order. data-state lets the page stop polling after the final. */
export function renderGame(g: LiveGame, /** before tip, its three parts; after, the read as it was, for a card */ pre: Before | string = "", story: GameStory | null = null, /** the ask box, always the last thing on the page */ box = "", /** what each team usually scores in the half court and on the break */ season: SeasonBreaks | null = null, /** tonight's questions and their answers so far (src/gameplan.ts) */ plan = "", /** what is normal in a game this season */ norms: Norms | null = null, /** the pictures beside the reasons */ faces: GameFaces = {}): string {
  if (story) story = storyNames(story, g);
  const status = g.state === "in" ? `<b>${clockSecs(g.clock) > 0 || g.period > 4 ? `${esc(ORD(g.period))}</b><b>${esc(g.clock)}` : g.period === 2 ? "Half" : `End</b><b>${esc(ORD(g.period))}`}</b>` : g.state === "post" ? `<b>${esc(g.detail || "Final")}</b>` : `<b>${esc(tipET(g.start))}</b>${esc(tvChips(g).chips.join(" · "))}`;
  const ink = inksOf(g), pre0 = g.state === "pre", ahead = (s: "home" | "away") => g[s].score >= g[s === "home" ? "away" : "home"].score, team = (s: "home" | "away") => pre0 ? `<a class="tm" href="${teamHref(g[s].abbr)}">${teamDot(ink[s])} ${esc(nick(g[s]))}<small>${esc(g[s].record)}</small></a>` : s === "away" ? `<a class="tm" href="${teamHref(g.away.abbr)}">${teamDot(ink.away)}${esc(nick(g.away))}</a><strong${ahead("away") ? "" : ' class="lo"'}>${g.away.score}</strong>` : `<strong${ahead("home") ? "" : ' class="lo"'}>${g.home.score}</strong><a class="tm" href="${teamHref(g.home.abbr)}">${esc(nick(g.home))}${teamDot(ink.home)}</a>`;
  let part: Record<"game" | "teams" | "players", string>;
  if (g.state === "pre") { const b = typeof pre === "string" ? { head: "", sheet: "", game: pre, teams: "", players: "" } : pre; part = { game: (b.head || b.over ? headSpace(b.head, b.over ?? "", whole) : "") + b.sheet + b.game, teams: b.teams, players: b.players }; }
  else {
    const w = g.why, { head, under } = headline(g, g.state === "post" ? story : null), st = g.state === "post" ? story : null;
    // the written explanation takes the place of the automatic reasons, which it was written from
    const why = st ? `<div class="sec">How it was won</div>${under}${reasonRows(st)}` : w ? `${reasonList(w, g, faces, norms) || `<div class="sec">${g.state === "in" ? "What matters right now" : "What mattered"}</div><p class="none">Nothing is standing out yet.</p>`}${under}`
      : `<div class="sec">${g.state === "in" ? "What matters right now" : "What mattered"}</div><div class="why"><table>${g.moments.length ? g.moments.map(whyRow).join("") : `<tr><td class="none" colspan="2">Nothing unusual yet.</td></tr>`}</table></div>`;
    part = {
      game: `${headSpace(head, luckRow(g), whole)}${gameChart(g, st?.shade?.bands)}${st?.shade ? `<p class="shc">${esc(st.shade.caption)}</p>` : ""}${why}${plan}${st ? storyLast(st, g) : ""}${typeof pre === "string" && pre ? opens("hr fold", "What we said before tip", "What we said before tip", pre) : ""}${st ? storySources(st) : ""}`,
      teams: teamTable(g, norms) + howTable(g, season, norms),
      players: (st ? storyPlayers(st, g) : "") + fullBox(g) + rotationChart(g),
    };
  }
  // one line, only what changes how a number is read: how fresh it is, and whose the win chance is
  const cite = `${g.state === "in" ? `Updated ${ago(g.fetchedAt)}. ` : ""}${g.baseAsOf ? `Season numbers through ${shortDay(g.baseAsOf)}. ` : ""}${g.wp.length > 1 ? "Win chance is ESPN’s. " : ""}`;
  return `<div class="gm" data-state="${g.state}"><div class="hdr"><div class="sc${pre0 ? " pre0" : ""}">${back("/", "All games")}<div class="sr${`${nick(g.home)}${nick(g.away)}${g.home.score}${g.away.score}`.length > 18 || pre0 && `${nick(g.home)}${nick(g.away)}`.length > 13 ? " tight" : ""}">${team("away")}<div class="clk">${status}</div>${team("home")}</div></div>${tabBar()}</div>${tabPart("game", part.game)}${tabPart("teams", part.teams)}${tabPart("players", part.players)}<p class="src">${cite}</p><a class="er" href="https://www.espn.com/nba/game/_/gameId/${esc(g.id)}" rel="noopener">See it on ESPN</a>${box}</div>`;
}

/**
 * The Games page. Before the first tip it is the list in time order (`comingUp`); once a game has started, what to watch, what else is on, what is later and what is finished (`onNow`), both in src/gamelist.ts.
 * `full` holds the games that have more to show than a score. `today` = picks, stars, taps and saved margins; null when they couldn't be read, and the list then shows teams and times only. `best` = the night's best performances so far, last on the page so that nothing under a thumb moves when it changes. `strip` = the seven days on top (src/week.ts). A later night (`today.ahead`) is the same list, with nothing to open yet.
 */
export function renderBoard(games: GameRow[], night: string, fetchedAt: number, today: Today | null = null, full: Map<string, LiveGame> = new Map(), who: string | null = null, keep: string | null = null, best = "", strip = ""): string {
  const day = new Date(`${night.slice(0, 4)}-${night.slice(4, 6)}-${night.slice(6)}T12:00:00Z`), d = day.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });
  if (today?.ahead) return `<div data-state="in" data-night="${night}" data-ahead><div class="top"><h1>${NAME}</h1><span>${esc(d)}</span></div>${strip}${games.length ? injuryNote(today, fetchedAt) + nightHead(games, today, who) + comingUp(games, today, who) : lionHead("No games", "nap")}</div>`;
  if (!games.length) return `<div data-state="post" data-night="${night}"><div class="top"><h1>No games today</h1><span>${esc(d)}</span></div>${strip}${lionAsleep()}</div>`;
  const over = games.every((g) => g.state === "post"), begun = games.some((g) => g.state !== "pre"), body = begun ? onNow(games, today, full, who, keep) : nightHead(games, today, who) + comingUp(games, today, who);
  return `<div data-state="${over ? "post" : "in"}" data-night="${night}"${begun ? " data-begun" : ""}><div class="top"><h1>${NAME}</h1><span>${esc(d)}</span></div>${strip}${over ? "" : injuryNote(today, fetchedAt)}${body}${best}</div>`;
}

export const POLL = `${MOTION_JS}{const el=document.getElementById("live"),src=el.dataset.src;
// a thumb on either graph reads out that moment on both; they stay put while one is held
let held=null;const say=e=>{const {box,d,all}=held,r=box.getBoundingClientRect(),last=d.m[d.m.length-1][0],t=Math.max(0,Math.min(last,(e.clientX-r.left)/r.width*d.end)),at=a=>{let v=a[0];for(const q of a){if(q[0]>t)break;v=q}return v[1]},m=at(d.m),i=t<2880?Math.min(3,Math.floor(t/720)):4+Math.floor((Math.min(t,last-1)-2880)/300),l=i<4?720-(t-i*720):300-(t-2880-(i-4)*300),w=d.w.length>1?at(d.w):null,lead=m?(m>0?d.home:d.away)+" by "+Math.abs(m):"Tied",win=w===null?"":w===50?"Even odds":(w>50?d.home:d.away)+" "+Math.max(w,100-w)+"% to win";
all.forEach((x,k)=>{const c=x.box.querySelector(".cur"),tag=c.firstElementChild;c.style.left=t/d.end*100+"%";tag.textContent=(i<4?["1st","2nd","3rd","4th"][i]:i===4?"OT":i-3+"OT")+" "+Math.floor(l/60)+":"+String(Math.floor(l%60)).padStart(2,"0");tag.style.transform="translateX("+-t/d.end*100+"%)";if(x.out)x.out.textContent=k?win:lead;else tag.textContent+=" · "+lead})};
el.addEventListener("pointerdown",e=>{const box=e.target.closest(".wpb"),g=box&&box.closest("[data-drag]");if(!g||e.pointerType==="touch"&&e.clientX<26)return;/* that close to the edge it is a swipe back */const all=[...g.querySelectorAll(".wpb")].map(b=>{const out=b.previousElementSibling;if(out)out.style.minHeight=out.offsetHeight+"px";b.classList.add("on");return{box:b,out,was:out&&out.textContent}});held={box,all,d:JSON.parse(g.dataset.drag)};box.setPointerCapture(e.pointerId);say(e)});
el.addEventListener("pointermove",e=>{if(held)say(e)});const drop=()=>{if(!held)return;held.all.forEach(x=>{if(x.out){x.out.textContent=x.was;x.out.style.minHeight=""}x.box.classList.remove("on")});held=null};el.addEventListener("pointerup",drop);el.addEventListener("pointercancel",drop);
${ROT_JS}
${TABS_JS}
const mine=document.querySelector('meta[name=build]')?.content;let busy=false,seen=0,touched=0;const t0=Date.now();
// games change places as they go, so home is never redrawn under a moving or resting thumb: it waits a moment
if(el.dataset.keep!==undefined){const hand=()=>{touched=Date.now()};when(window,"scroll",hand);when(document,"pointerdown",hand)}
const bar=()=>{if(document.getElementById("newv"))return;const d=document.createElement("div");d.id="newv";d.style.cssText="position:fixed;left:12px;right:12px;top:calc(12px + env(safe-area-inset-top));z-index:9;background:#0c1220;color:#fff;border-radius:22px;padding:12px 16px;font-size:16px;text-align:center;cursor:pointer";d.innerHTML="New version ready. <b style='text-decoration:underline'>Tap to refresh</b>";d.onclick=()=>location.reload();document.body.appendChild(d)};
const fresh=v=>{if(!mine||!v||v===mine||mine==="dev"||!el.isConnected)return;if(app.busy())bar();else location.reload()};
// the ask box is never replaced: someone may be typing in it or reading an answer. Everything above it is, and the page is moved by as much as that grew, so the box stays under the thumb
const put=html=>{const b=el.querySelector("#box");if(!b){el.innerHTML=html;return}const t=document.createElement("template");t.innerHTML=html;const n=t.content.querySelector(".gm"),o=b.parentNode;if(!n)return;const nb=n.querySelector("#box"),y=b.getBoundingClientRect().top;
[...o.childNodes].forEach(c=>{if(c!==b)c.remove()});o.dataset.state=n.dataset.state;[...n.childNodes].forEach(c=>{if(c!==nb)o.insertBefore(c,b)});const y2=b.getBoundingClientRect().top;if(y<innerHeight){if(y2!==y)scrollBy(0,y2-y)}};
let again=false,miss=0,ac;const tick=async(force)=>{if(busy&&force==="day")again=true;if(busy&&force==="online"){again=true;ac.abort()}/* a try from before the signal came back is given up */if(busy||held||rot||(document.hidden&&!force))return;const day=el.dataset.day||"";const fin=el.firstElementChild?.dataset.state==="post";if(!force&&fin&&seen&&el.dataset.keep===undefined&&Date.now()-t0>900000)return;/* home goes on: the next day starts at 6 AM */if(!force&&fin&&Date.now()-seen<300000)return;busy=true;ac=new AbortController();const to=setTimeout((a=>()=>a.abort())(ac),10000);try{const r=await fetch(src+(day?"?day="+day:el.dataset.keep?"?keep="+el.dataset.keep:""),{cache:"no-store",signal:ac.signal});if(r.ok){const html=await r.text();while(Date.now()-touched<1500)await new Promise(k=>setTimeout(k,300));if(held||rot||day!==(el.dataset.day||""))return;const open=[...el.querySelectorAll("details[open] > summary")].map(x=>x.textContent);const was=motion.before(el);miss=0;app.line(el.closest("main"),0);put(html);tabs();motion.after(el,was);seen=Date.now();if(open.length)el.querySelectorAll("details > summary").forEach(x=>{if(open.includes(x.textContent))x.parentElement.open=true});fresh(r.headers.get("x-build"))}}catch(e){/* one miss can be a phone waking up; two in a row, or a phone that knows it has no signal, is said on the page */if(++miss>1||!navigator.onLine)app.line(el.closest("main"),seen||t0)}finally{clearTimeout(to);busy=false;if(again){again=false;tick(true)}}};
// another night was tapped on home: LIST_JS has already shown what it had, this gets the newest
el.addEventListener("day",()=>{touched=0;tick("day")});
const ages=()=>document.querySelectorAll(".ago").forEach(s=>{const d=Math.round((Date.now()-+s.dataset.at)/1000);s.textContent=d<5?"just now":d<90?d+"s ago":Math.round(d/60)+" min ago"});
every(tick,20000);every(ages,5000);ages();motion.pull(el.closest("main"),${JSON.stringify(lionMark)},()=>{touched=0;return tick(true)});when(document,"visibilitychange",()=>{if(!document.hidden)tick(true)});when(window,"pageshow",()=>{ages();tick(true)});when(window,"online",()=>tick("online"));tick(true)}`;

/** A game's page: the live updates, and the ask box. */
export const GAME_JS = `${POLL}{const el=document.getElementById("live");${TAIL_JS}${PERSON_JS}${ASK_BOX_JS}}`;

const errBox = (e: unknown) => `<div data-state="in"><div class="top"><h1>${NAME}</h1></div><div class="err"><b>ESPN isn't answering.</b> This page tries again every 20 seconds by itself. (${esc(String((e as Error)?.message ?? e))})</div></div>`;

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
/** A later night of the week, as saved. Null when it is the night home is about, over, or not known. `done` = tonight's games are all over: tomorrow's then open their pages. */
const aheadBoard = (a: Ahead, w: Week, night: string, from: string, who: string | null, done: boolean, hurt?: HurtTap): string | null => { const n = night > from ? aheadOf(a, w, night) : null, strip = n && weekStrip(w, from, night, who); return n && strip ? renderBoard(n.games, night, Date.parse(a.at), { ...n.today, hurt, opens: done && night === nextDay(from) }, new Map(), who, null, "", strip) : null; };
/** Whose marks a list shows: the reader's own (Daston and Deanna share theirs), nobody's for a visitor. */
const marksOf = (who: string | null) => ownerOf(who ?? "");
const weekOf = (env: Env, now: Date, who: string | null) => readWeek(env, now, marksOf(who)).catch((e) => { console.warn("the week ahead:", e); return null; });
/** Every later night at once, by date: home asks for them once it has loaded, so a tap on a day shows it at once. */
export async function weekBoards(env: Env, who: string | null = null, fetcher: typeof fetch = fetch, now = new Date()): Promise<Record<string, string>> {
  const [w, a, done] = await Promise.all([weekOf(env, now, who), readAhead(env, now), slateNow(fetcher, now).then((s) => s.games.length > 0 && s.games.every((g) => g.state === "post"), () => false)]), from = nightOf(now); if (!w || !a) return {};
  const hurt = await tapsFor(env, a.nights.flatMap((n) => n.games), now, !who);
  return Object.fromEntries(a.nights.flatMap((n) => { const b = aheadBoard(a, w, n.night, from, who, done, hurt); return b ? [[n.night, b]] : []; }));
}
/** `who` = the signed-in person, or null for a visitor: only a signed-in person can tap a game. `night` = a later night of the week, "20270102"; one we don't have gives tonight. */
export async function boardFragment(env: Env, who: string | null = null, keep: string | null = null, fetcher: typeof fetch = fetch, now = new Date(), night: string | null = null): Promise<string> {
  if (night && /^\d{8}$/.test(night)) { const b = (await weekBoards(env, who, fetcher, now).catch((e) => { console.warn("a later night:", e); return {} as Record<string, string>; }))[night]; if (b) return b; }
  try {
    const [{ games, day }, week] = await Promise.all([slateNow(fetcher, now), weekOf(env, now, who)]);
    const begun = games.some((g) => g.state !== "pre"), [today, hurt, full, before] = await Promise.all([todaysPicks(env, games, now, marksOf(who)).catch((e) => { console.warn("picks for the list:", e); return null; }), tapsFor(env, games, now, !who), fullGames(env, games, fetcher, now), begun ? earlier(env, day, now).catch((e) => { console.warn("best performances tonight:", e); return null; }) : null]);
    if (today) today.hurt = hurt;
    if (today && week) today.big = bigOf(week);
    return renderBoard(games, day, now.getTime(), today, full, who, keep, before ? bestTonight([...full.values()], before, now, games.every((g) => g.state === "post")) : "", weekStrip(week, day, day, who));
  } catch (e) { return errBox(e); }
}

/** Tonight's games, finished or not, until 6 AM (`nightOf`): the one answer to "which games is the list about". Tomorrow's are a tap away in the row of days. */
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
  if (!games.some((g) => g.id === id)) { const a = await readAhead(env, now), n = a?.nights.find((x) => x.night > day && x.games.some((g) => g.id === id)); if (n) ({ games, night: day } = n), picks = new Map(n.picks); } // a game later this week, on the list under its day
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
const WRITING = `<div class="src">Writing the pregame read. It takes a minute or two and shows up here by itself.</div>`;
export const gameFragment = async (env: Env, id: string, opts: GameOpts = {}): Promise<string> => (await gameView(env, id, opts)).html;
type GameOpts = { fetcher?: typeof fetch; now?: Date; waitUntil?: (p: Promise<unknown>) => void; budgetOk?: () => Promise<boolean>; visitor?: boolean; /** show an explanation that is not live yet */ peek?: boolean };
/** A game's page, and the game it read (none when it can't be read). */
async function gameView(env: Env, id: string, opts: GameOpts): Promise<{ html: string; g?: LiveGame }> {
  const now = opts.now ?? new Date();
  // A finished game is worked out once and saved (gamereport.ts): no fetch, and the numbers never drift with the season averages.
  // Asked for together, because every wait for the database is time the tapped page isn't there.
  const read = storedRead(env, id).catch(() => null), story = readStory(env, id, opts.peek).catch(() => null), done = await readReport(env, id).catch(() => null);
  const asks = readPlan(env.DB, id).catch(caught("game plan"));
  const faces = (g: LiveGame) => gameFaces(env, g).catch((e) => { console.warn("faces on a game page:", e); return {}; });
  const norms = readNorms(env, done?.season ?? seasonOf(now)).catch(caught("game norms"));
  const breaks = readBreaks(env, done?.season ?? seasonOf(now)).catch(caught("season breaks"));
  if (done) { const st = await read, plan = planHtml(await asks, done); return { g: done, html: renderGame(done, st?.status === "ok" && st.read ? renderRead(st.read, done, opts.visitor, undefined, !!plan) : "", await story, "", (await breaks) ?? null, plan, (await norms) ?? null, await faces(done)) }; }
  const absent = readNow(env, now).catch(caught("game page absences")); const pairs = readPairs(env, now).catch(caught("game page pairs"));
  if (!(await onBoard(id, opts.fetcher ?? fetch, now))) return { html: NOT_TONIGHT };
  try {
    const g = await loadGame(env, id, opts.fetcher ?? fetch, now);
    const [st, teams, duos, hurt] = await Promise.all([read, absent, pairs, g.state === "post" ? undefined : tapsFor(env, [g], now, !!opts.visitor)]), side = (s: "away" | "home") => ({ id: g[s].id, abbr: g[s].abbr, name: nick(g[s]) }), before = g.state === "pre", has = st?.status === "ok" && st.read ? st.read : null;
    const costs: Costs | undefined = before && teams ? (out) => costRows(teams, { away: side("away"), home: side("home") }, out, (abbr, men) => (duos ? stepLine(stepsUp(duos, String(g[g.away.abbr === abbr ? "away" : "home"].id), men.map((m) => ({ name: m.name, out: m.avail === "out" || m.avail === "doubtful" })))) : ""), hurt) : undefined; // once it starts the list is just who isn't playing
    const plan = planHtml(await asks, g, before ? st?.read?.out : []); let note = "";
    if (has) note = "";
    else if ((st?.status === "building" || st?.status === "queued") && now.getTime() / 1000 - st.at < BUILD_S) note = WRITING;
    else if (g.state !== "post" && opts.waitUntil && opts.budgetOk && (st?.status !== "failed" || now.getTime() / 1000 - st.at > 600)) {
      opts.waitUntil(queueRead(env, id, now).catch(caught("pregame read queue")));
      note = WRITING;
    } else if (st?.status === "failed" && g.state !== "post") note = `<div class="src">Pregame read failed to build; live stats are unaffected.</div>`;
    if (before) {
      const p = has && readParts(has, g, opts.visitor, costs, !!plan, hurt), m = /^(.+?[.!?])\s+(?=[A-Z])(.+)$/s.exec(p?.verdict ?? "");
      const [places, margin, out] = await Promise.all([seasonPlaces(env, seasonOf(now)).catch(caught("game page places")), readMargin(env.DB, id).catch(caught("chance to win")), p ? p.out : whosOut(env, g, now, costs, hurt).catch((e) => { console.warn("who's out:", e); return ""; })]);
      return { g, html: renderGame(g, { head: m ? m[1] : p?.verdict ?? "", over: chanceRow(chanceOf(margin, g)), sheet: placeSheet(g, places ?? null, teams ?? null), game: (m ? `<p class="dk">${esc(m[2])}</p>` : "") + plan + (p?.watch ?? "") + note + (p?.foot ?? ""), teams: (p?.season ?? "") + matchup(g, (await breaks) ?? null), players: out + (p?.players ?? "") }) };
    }
    return { g, html: renderGame(g, has ? renderRead(has, g, opts.visitor, undefined, !!plan, hurt) : "", null, await boxFor(env, g, opts.fetcher ?? fetch, now), null, plan + note, (await norms) ?? null, await faces(g)) };
  } catch (e) { return { html: errBox(e) }; }
}

/** Every minute: writes the pregame reads that opened games asked for. */
export async function queuedReadTick(env: Env, budgetOk: () => Promise<boolean>, fetcher: typeof fetch = fetch, build: typeof buildRead = buildRead): Promise<number> {
  const ids = await queuedReads(env); if (!ids.length || !(await budgetOk())) return 0;
  const done = await Promise.allSettled(ids.map(async (id) => build(env, await loadGame(env, id, fetcher), budgetOk)));
  for (const d of done) if (d.status === "rejected") console.warn("queued pregame read:", d.reason); // still queued, so the next minute tries again
  return ids.length;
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
  const last = await lastNight(env, before, peek, who).catch(() => "");
  return homeHtml(board, last, before, note ?? "");
}
/** `note` = who wants to join, for Daston. `before` = the night on the list, so the page can tell when the list has moved on and last night with it (LIST_JS). */
export const homeHtml = (board: string, last: string, before: string, note = "") => page(NAME, `${nav("games")}<div id="days">${COMEBACK}<div id="live" data-src="/api/live/board" data-keep="">${livePart(board)}</div><section class="last" data-b="${before.replace(/-/g, "")}">${last}</section></div><p class="me"><a href="/account" class="er">Account and alerts${note ? `<b>${esc(note)}</b>` : ""}</a></p>`, { link: "Tonight’s NBA games", css: HURT_CARD_CSS + LIVE_CSS + STORY_CSS + LIST_CSS + BEST_CSS + WEEK_CSS + COMEBACK_CSS, script: HASH + POLL + LIST_JS, lion: true });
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
export async function gamePage(env: Env, id: string, opts: GameOpts = {}) {
  const { html: frag, g } = await gameView(env, id, opts), q = opts.peek ? "?story=1" : "";
  return page(g ? `${g.away.short} vs ${g.home.short}` : "Game", `${nav("games")}<div id="live" data-src="/api/live/game/${esc(id)}${q}">${livePart(frag)}</div>`, { link: g && gameLink(g, opts.now ?? new Date()), css: LIVE_CSS + READ_CSS + HURT_CARD_CSS + COST_CSS + STEP_CSS + PLAN_CSS + STORY_CSS + ASK_BOX_CSS, script: GAME_JS });
}
