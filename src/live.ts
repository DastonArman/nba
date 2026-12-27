/**
 * Live game view ("Glance"): tonight's games list + one calm page per game.
 * Live data comes only from ESPN's keyless site API (the NBA's own CDN blocks cloud egress).
 * Season baselines come from the nba-stats D1 (PBPStats totals). The pregame read (src/livepre.ts) is built once, on the first open.
 * Nothing here runs on a schedule: opening a page is the only trigger.
 * Pure parsers/renderers are exported for scripts/live-test.ts.
 */
import { caught } from "./log";
import type { Env } from "./ingest";
import { esc, nav, page } from "./ui";
import { BUILD_S, buildRead, queuedReads, queueRead, renderRead, storedRead, READ_CSS } from "./livepre";
import { readReport } from "./gamereport";
import { readStory, type GameStory } from "./gamestory";
import { lastNight, nightResults, nightTitle, storyLast, storyPlayers, storyReasons, storySources, STORY_CSS } from "./gamestoryview";
import { tvChips, watchScore, loadStars, type StarRow } from "./watch";
import { luckSwitch } from "./luckswitch";
import { boxFrom, luckScore, luckTake, LUCK_NOTE, matchBox, topLines, parsePlays, who, whyNow, whyTable, sources, LEAGUE_DEFAULT, type LuckScore, type Sources, type Why, type PlayerBase, type WhyBase, type TeamBase } from "./livewhy";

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
/** The NBA "night" in ET: before 6 AM still counts as the previous night, so late West games stay on the list. */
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
const periodName = (p: number) => (p <= 4 ? `Q${p}` : p === 5 ? "OT" : `${p - 4}OT`);

/* ---------- scoreboard ---------- */
export interface Side { id: string; abbr: string; name: string; short: string; score: number; record: string; color: string }
export interface GameRow { id: string; state: "pre" | "in" | "post"; detail: string; start: string; away: Side; home: Side; tv: string[] }

function side(c: any): Side {
  const t = c?.team ?? {};
  const rec = (c?.records ?? c?.record ?? []).find((r: any) => (r.type ?? "total") === "total") ?? (c?.records ?? c?.record ?? [])[0];
  return { id: String(t.id ?? ""), abbr: String(t.abbreviation ?? "?"), name: String(t.displayName ?? t.name ?? "?"), short: String(t.shortDisplayName ?? t.name ?? t.abbreviation ?? "?"),
    score: parseInt(c?.score?.displayValue ?? c?.score ?? "0") || 0, record: String(rec?.summary ?? rec?.displayValue ?? ""), color: /^[0-9a-f]{6}$/i.test(t.color ?? "") ? "#" + t.color : "#6f6a5f" };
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
/** Live first, then upcoming best watch score first (tip time breaks ties), then finals. */
export function sortBoard(games: GameRow[], score: (g: GameRow) => number = () => 0): GameRow[] {
  const rank = (g: GameRow) => (g.state === "in" ? 0 : g.state === "pre" ? 1 : 2);
  return [...games].sort((a, b) => rank(a) - rank(b) || score(b) - score(a) || a.start.localeCompare(b.start));
}

/* ---------- one game ---------- */
export interface PlayerLine { id: string; name: string; /** first and last name, for writers */ full: string; side: "home" | "away"; min: number; pts: number; reb: number; ast: number; to: number; pf: number; fgm: number; fga: number; tpm: number; tpa: number; ftm: number; fta: number; pm: number }
export interface Baseline { ppg: number; fg: number | null; tp: number | null; tpa: number; gp: number }
export interface Moment { side: "home" | "away"; html: string; pri: number; kind: string; who?: string; call?: string }
/** ESPN's team line for one side, plus the makes and tries the four factors need. */
export interface TeamLine { fgm: number; fga: number; tpm: number; tpa: number; ftm: number; fta: number; oreb: number; dreb: number; ast: number; to: number; stl: number; blk: number; paint: number; fast: number; offTo: number; pf: number; big: number }
export interface LiveGame {
  teams: { home: TeamLine; away: TeamLine } | null;
  points: Record<"home" | "away", Sources> | null;
  /** Second-chance points: scored after an offensive rebound, before the other team gets the ball. ESPN has no such number, so it is counted from the plays. */
  second: Record<"home" | "away", number> | null;
  /** The shooting luck-adjusted score (luckScore in src/livewhy.ts), now and at each break. Null until there is enough to say. */
  luck: (LuckScore & { breaks: { period: number; real: LuckScore; luck: LuckScore }[] }) | null;
  id: string; state: "pre" | "in" | "post"; detail: string; period: number; clock: string; start: string;
  away: Side; home: Side; tv: string[]; lines: { away: string[]; home: string[] };
  players: PlayerLine[]; wp: number[]; moments: Moment[]; injuries: { side: "home" | "away"; name: string; status: string }[];
  baseAsOf: string | null; fetchedAt: number;
  /** The read (src/livewhy.ts). Null when ESPN sends no usable play-by-play; the page then falls back to `moments`. */
  why: (Why & { asOf: string | null }) | null;
}

const num = (s: unknown) => { const n = parseFloat(String(s ?? "")); return Number.isFinite(n) ? n : 0; };
export function parseBoxLines(j: any, homeId: string): PlayerLine[] {
  const out: PlayerLine[] = [];
  for (const t of j?.boxscore?.players ?? []) {
    const st = t.statistics?.[0]; if (!st) continue;
    const labels: string[] = (st.labels ?? st.names ?? []).map((l: string) => String(l).toUpperCase());
    const ix = (l: string) => labels.indexOf(l);
    const s = String(t.team?.id) === homeId ? "home" : "away";
    for (const a of st.athletes ?? []) {
      const v: string[] = a.stats ?? []; if (!v.length || a.didNotPlay) continue;
      const pair = (l: string) => { const m = /^(\d+)-(\d+)$/.exec(v[ix(l)] ?? ""); return m ? [+m[1], +m[2]] : [0, 0]; };
      const [fgm, fga] = pair("FG"), [tpm, tpa] = pair("3PT"), [ftm, fta] = pair("FT");
      out.push({ id: String(a.athlete?.id ?? ""), name: String(a.athlete?.shortName ?? a.athlete?.displayName ?? "?"), full: String(a.athlete?.displayName ?? a.athlete?.shortName ?? "?"), side: s,
        min: num(v[ix("MIN")]), pts: num(v[ix("PTS")]), reb: num(v[ix("REB")]), ast: num(v[ix("AST")]), to: num(v[ix("TO")]), pf: num(v[ix("PF")]),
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
  const injuries: LiveGame["injuries"] = [];
  for (const t of j?.injuries ?? []) {
    const s = String(t.team?.id) === home.id ? "home" : "away";
    for (const i of t.injuries ?? []) {
      const status = String(i.status ?? i.type?.description ?? "");
      if (/out|doubtful|questionable/i.test(status)) injuries.push({ side: s, name: String(i.athlete?.shortName ?? i.athlete?.displayName ?? "?"), status });
    }
  }
  const names = new Map<string, string>();
  for (const t of j?.boxscore?.players ?? []) for (const a of t.statistics?.[0]?.athletes ?? []) if (a.athlete?.id) names.set(String(a.athlete.id), String(a.athlete.shortName ?? a.athlete.displayName ?? "?"));
  const evs = state === "pre" ? [] : parsePlays(j, home.id), le = evs[evs.length - 1];
  const counted = state === "post" && evs.length && players.some((p) => p.fga > 0) ? matchBox(evs, players).evs : evs;
  // the plays can trail the score box by a basket, so a live read always takes the score the page shows: it once said "Tied" beside 105-102
  const why = state === "pre" || !le ? null : whyNow({ state, period: period || le.period, clock: period ? clock : le.clock, home: { ...home, score: state === "in" || counted !== evs ? home.score : le.home }, away: { ...away, score: state === "in" || counted !== evs ? away.score : le.away }, names, wp: (j?.winprobability ?? []).map((w: any) => ({ id: String(w.playId ?? ""), p: num(w.homeWinPercentage) })), evs, counted, base: whyBase });
  // same leader, one basket apart: the headline follows the score box above it
  const box = home.score - away.score, last = why ? why.diff[why.diff.length - 1].y : 0; if (why && box && Math.sign(box) === Math.sign(last) && Math.abs(box - last) <= 4) why.verdict = why.verdict.replace(/\bby \d+/, `by ${Math.abs(box)}`);
  const enough = le && (state === "post" || le.t >= 360) && why, luck: LiveGame["luck"] = enough ? { ...luckScore(boxFrom(counted), whyBase, { home: home.score, away: away.score }), breaks: Array.from({ length: le.period - 1 }, (_, i) => { const past = evs.filter((e) => e.period <= i + 1), end = past[past.length - 1], real = { home: end?.home ?? 0, away: end?.away ?? 0 }; return { period: i + 1, real, luck: luckScore(boxFrom(past), whyBase, real) }; }) } : null;
  return {
    luck, teams: state === "pre" ? null : parseTeamLines(j, home.id), points: evs.length ? sources(counted) : null, second: evs.length ? boxFrom(counted).second : null, why, id: String(j?.header?.id ?? ""), state, detail: String(st.type?.shortDetail ?? st.type?.detail ?? ""), period, clock, start: String(comp.date ?? ""),
    home, away, tv: tvOf(comp), lines: { home: (hc.linescores ?? []).map((l: any) => String(l.displayValue ?? l.value ?? "")), away: (ac.linescores ?? []).map((l: any) => String(l.displayValue ?? l.value ?? "")) },
    players, wp, moments: state === "pre" ? [] : pickMoments(g, scoringPlays(j), players, base), injuries, baseAsOf: null, fetchedAt,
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

/** ESPN ids of everyone in a game's box score. */
export const idsIn = (j: any): string[] => (j?.boxscore?.players ?? []).flatMap((t: any) => (t.statistics?.[0]?.athletes ?? []).map((a: any) => String(a.athlete?.id ?? ""))).filter(Boolean);
export async function loadGame(env: Env, id: string, fetcher: typeof fetch = fetch, now = new Date()): Promise<LiveGame> {
  const j = await espnJson(`${ESPN}/summary?event=${encodeURIComponent(id)}`, fetcher, now.getTime());
  const ids = idsIn(j);
  let b = baseCache.get(id);
  if (!b || now.getTime() - b.at > 600_000 || b.v.map.size === 0) {
    b = { at: now.getTime(), v: await baselines(env.STATS_DB, ids, seasonOf(now)).catch(() => ({ map: new Map<string, Baseline>(), asOf: null, why: emptyBase() })) };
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
export const LIVE_CSS = `
.gl{display:flex;flex-direction:column;gap:12px}
.sc{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;text-align:center;background:var(--acc);color:#fff;padding:12px 6px;margin-top:4px}
.tm i,.lk b{white-space:nowrap}.lk{grid-column:1/4;margin:9px 4px 0;padding-top:7px;border-top:1px solid #ffffff40}.lk summary{list-style:none;cursor:pointer}.lk summary::-webkit-details-marker{display:none}
.lk .r{display:flex;justify-content:center;align-items:center;gap:9px}.lk .t{font-size:11px;line-height:1.3;font-weight:600;opacity:.85;letter-spacing:.03em;text-transform:uppercase}.lk .w i{display:inline-block;width:14px;height:14px;margin-left:5px;border:1px solid;border-radius:50%;font:700 10px/13px Georgia,serif;text-align:center;opacity:.8}
.lk b{font:700 18px/1.1 "Helvetica Neue",Arial,system-ui;font-variant-numeric:tabular-nums}.lk u{text-decoration:none;border-bottom:2px solid;padding:0 2px}.lk b small{font:700 11px/1 system-ui;letter-spacing:.03em;margin:0 4px}.lk .w{display:block;font-size:12.5px;opacity:.85;line-height:1.35;margin-top:6px}.lk p{font-size:12px;line-height:1.4;margin:6px 8px 0;opacity:.85}
.tm{font-weight:700;font-size:13px;letter-spacing:.04em}.tm i{display:inline-block;font-style:normal;font:700 38px/1.05 "Helvetica Neue",Arial,system-ui;font-variant-numeric:tabular-nums;border-bottom:3px solid;padding:0 4px;margin-bottom:4px}
.tm small{display:block;font-weight:400;opacity:.75;font-size:11px;letter-spacing:0}.tm .ab{display:block}
.clk{font-size:11px;letter-spacing:.08em;text-transform:uppercase;opacity:.9}.clk b{display:block;font-size:15px;letter-spacing:.02em}.lv{font-weight:700;font-size:11px}.lv:before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:#fff;margin-right:5px;vertical-align:1px}
.sec{font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--acc);margin:6px 0 -6px}
.why{background:var(--card);border:1px solid var(--line);border-top:3px solid var(--acc);padding:0 10px}.why table{font-size:14.5px}
.why td{padding:9px 0;border-bottom:1px solid var(--line);vertical-align:top;line-height:1.4}.why tr:last-child td{border-bottom:0}
.why td.k{width:96px;padding-right:8px;font-size:11px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--fg);padding-top:11px}
.why td.k em{display:block;font-style:normal;text-transform:none;letter-spacing:0;font-size:12px;margin-top:2px;color:var(--call)}
.why td b+span{color:var(--mut)}
.why tr.g th{padding:9px 0 0;border:0;text-align:left;font:700 14.5px/1.3 Georgia,"Times New Roman",serif;letter-spacing:0;text-transform:none;color:var(--fg)}.why tr+tr.g th{padding-top:12px}
.vb{margin:4px 0 0}.vb .vd{margin:0;font-size:22px;line-height:1.22}.vb .dk{font-size:15px;line-height:1.45;margin:6px 0 0}.vb .nt{font-size:13px;color:var(--mut);margin:7px 0 0}
.vd{font-family:Georgia,"Times New Roman",serif;font-size:20px;line-height:1.25;font-weight:700;margin:4px 0 -2px}
.sec .asof{float:right;font-weight:400;letter-spacing:0;text-transform:none;color:var(--mut)}
.ct{font-family:Georgia,"Times New Roman",serif;font-weight:700;font-size:15px;margin:4px 0 -6px}
.cv{display:flex;flex-direction:column;gap:12px}.vm{display:none}[data-chart=margin] .vw{display:none}[data-chart=margin] .vm{display:flex}
.sw{display:grid;grid-template-columns:1fr 1fr;border:1px solid var(--acc);margin:4px 0 12px}.sw button{font:inherit;font-size:13px;font-weight:700;line-height:1.2;min-height:44px;margin:0;padding:6px 8px;border:0;border-radius:0;background:var(--card);color:var(--fg);cursor:pointer;white-space:normal}
.sw small{font-size:12px;font-weight:400;white-space:nowrap}.sw button:focus-visible{outline:2px solid var(--fg);outline-offset:2px}
.sw button[aria-pressed=true]{background:var(--acc);color:var(--card)}
.wpb{position:relative;margin-top:4px}.wpb .an{position:absolute;transform:translateX(-50%);font-size:11px;font-weight:700;line-height:13px;white-space:nowrap;text-shadow:0 0 3px var(--card),0 0 3px var(--card),0 0 3px var(--card)}
.wpb .sd{transform:none}
.wpb .tn{position:absolute;left:0;transform:translateY(-100%);font-size:9.5px;line-height:11px;color:var(--mut)}
.qt4{position:relative;height:14px;font-size:10.5px;color:var(--mut)}.qt4 span{position:absolute;white-space:nowrap;transform:translateX(-50%)}
.why .none{border:0;padding:10px 0;background:none;font-size:14px;color:var(--mut)}
.tc table{table-layout:fixed}.tc tr.g th{padding-bottom:4px}.tc col.n{width:66px}.tc td,.tc tr:not(.g) th{padding:3px 0;font-size:14.5px;line-height:1.25;border-bottom:1px solid var(--line);vertical-align:middle}.tc td{text-align:center;padding-left:4px;color:var(--mut);font-variant-numeric:tabular-nums}.tc td span{display:block;padding:5px 0;font-size:15px}.tc td small{color:inherit;line-height:1.2}.tc td.up{color:var(--fg);font-weight:700}
.tc tr:not(.g) th{text-align:left;font-weight:400;color:var(--fg);letter-spacing:0;text-transform:none}.tc small{display:block;font-size:11.5px;font-weight:400;color:var(--mut)}.tc tr:last-child th{border-bottom:0}.tc tr.g td{border:0}.tc tr.g th+th{text-align:center;padding-left:4px;font:700 12px "Helvetica Neue",Arial,sans-serif}.tc tr.g i{font-style:normal;border-bottom:3px solid}
.wpw{background:var(--card);border:1px solid var(--line);padding:8px 10px 4px}.wpw .lab b{color:var(--fg)}
.wp{display:block;width:100%}
.bx{background:var(--card);border:1px solid var(--line);padding:10px 12px}
.lab{font-size:12px;color:var(--mut);margin-bottom:4px}
.mo{display:flex;gap:9px;padding:6px 0;border-top:1px solid var(--line);font-size:15px}.mo:first-of-type{border-top:0}
.dt{flex:none;width:9px;height:9px;border-radius:0;margin-top:7px}
.pl{display:grid;grid-template-columns:minmax(0,1fr) auto 76px;gap:10px;padding:4px 0;font-size:15px}.pl span+span{color:var(--mut);font-variant-numeric:tabular-nums;text-align:right}
.pl.sep{border-top:1px solid var(--line);margin-top:4px;padding-top:8px}
.hot{color:var(--fg)}
.ls{font-size:13px;font-variant-numeric:tabular-nums}.ls td,.ls th{padding:4px 6px;text-align:center}.ls td:first-child,.ls th:first-child{text-align:left}
.full,.ls{white-space:nowrap;overflow-wrap:normal}.full td,.full th{padding:5px 5px;font-size:13px;text-align:right;font-variant-numeric:tabular-nums}.full td:first-child,.full th:first-child{text-align:left}
.src{font-size:12px;color:var(--mut)}
.err{border:1px solid var(--warn);color:var(--warn);background:var(--card);padding:10px 12px;font-size:14px}
.tk p{margin:8px 0 0;font-size:14px}.tk .by{font-size:13px;color:var(--mut)}
.bh{font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--acc);margin:0 2px 8px}
.gr{display:grid;grid-template-columns:64px minmax(0,1fr) auto;gap:10px;align-items:center;background:var(--card);border:1px solid var(--line);border-top:0;padding:11px 12px}
.bh+.gr{border-top:3px solid var(--acc)}
.gr .wh{font-size:11px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--fg);white-space:nowrap}.gr .lvt{color:var(--fg);display:block;white-space:normal;line-height:1.3;overflow-wrap:anywhere}.gr .lvt i{display:block;font-style:normal}.gr .lvt i:first-child:before{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--acc);margin-right:4px;vertical-align:1px}.gr .lvt:not(:has(i)):before{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--acc);margin-right:4px;vertical-align:1px}
.gr .tms{font-size:15px;line-height:1.35}.gr .tms>div{white-space:nowrap}.gr .tms .n{font-variant-numeric:tabular-nums}.gr .tms small{color:var(--mut);font-size:12px;margin-left:6px}
.chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:5px}.tvc{font-size:11px;padding:0 5px;border:1px solid var(--line);color:var(--mut);white-space:nowrap}.tvc.bad{border-color:var(--warn);color:var(--warn);font-weight:700}
.gr .rt{display:flex;flex-direction:column;align-items:flex-end;gap:6px}.wt{font-size:11px;text-align:right}.wt summary{list-style:none;cursor:pointer;border:1px solid;padding:0 6px;white-space:nowrap;display:inline-block;font-weight:700}.wt summary::-webkit-details-marker{display:none}.wt{position:relative}.wt .why{position:absolute;right:0;top:calc(100% + 4px);z-index:5;width:210px;font-size:12px;color:var(--fg);background:var(--card);border:1px solid var(--line);padding:8px 10px;box-shadow:0 4px 14px #0000001a;white-space:normal;text-align:left}.wt.must summary{color:var(--call);border-color:var(--call)}.wt.may summary,.wt.skip summary{color:var(--mut);border-color:var(--line)}
.op{font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--acc);text-decoration:none}
.startbox{text-align:center;padding:10px 0}.startbox button{padding:12px 34px;font-size:16px}.startbox .sub{max-width:420px;margin:10px auto 0}
details.more{background:var(--card);border:1px solid var(--line)}details.more>summary{cursor:pointer;font-weight:700;font-size:14px;padding:10px 12px;list-style:none;display:flex;justify-content:space-between}
details.more>summary::-webkit-details-marker{display:none}details.more>summary:after{content:"+";color:var(--mut)}details.more[open]>summary:after{content:"–"}
details.more>.inner{padding:0 12px 10px}
`;

const ago = (ms: number) => `<span class="ago" data-at="${ms}">just now</span>`;

/**
 * The game as one line, x = game clock, home above and away below, shaded in the team whose side it's on (team colors mean only the team).
 * "margin" = score margin, basket by basket: the quarter-by-quarter story. "wp" = ESPN's win chance. Labels sit on the biggest runs.
 */
function chartBox(g: LiveGame, view: "margin" | "wp", bands: { from: number; to: number }[] = []): string {
  const w = g.why, md = w && w.diff.length > 2 ? w.diff : null; if (view === "margin" ? !md : g.wp.length < 2) return "";
  const M = view === "margin", W = 300, H = 112, ln = M ? md! : w && w.line.length > 1 ? w.line.map((q) => ({ x: q.x, y: q.p })) : null;
  const end = ln ? Math.max(ln[ln.length - 1].x, g.state === "post" ? 2880 : 0) || 1 : 1;
  // margin: each side gets the room it used, at least 6 points, plus a little air, and always enough for its team's label; win chance is always 0 to 100
  const up = M ? Math.max(6, ...md!.map((q) => q.y)) * 1.12 : 1, dn = M ? Math.max(6, ...md!.map((q) => -q.y)) * 1.12 : 0;
  const hi = M ? Math.max(up, dn / 4) : 1, lo = M ? Math.max(dn, up / 4) : 0, yOf = (v: number) => ((hi - v) / (hi + lo)) * H, mid = M ? yOf(0) : H / 2;
  const xy: [number, number][] = [];
  if (!ln) g.wp.forEach((v, i) => xy.push([(i / (g.wp.length - 1)) * W, (1 - v) * H]));
  else for (const q of ln) { const x = (q.x / end) * W; if (M && xy.length) xy.push([x, xy[xy.length - 1][1]]); xy.push([x, yOf(q.y)]); } // a margin holds until the next basket
  const pts = xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" "), area = `${xy[0][0].toFixed(1)},${mid.toFixed(1)} ${pts} ${xy[xy.length - 1][0].toFixed(1)},${mid.toFixed(1)}`;
  const breaks = ln ? [720, 1440, 2160, 2880].filter((t) => t < end - 60).map((t) => ({ x: t / end, l: t === 1440 ? "Half" : `End Q${t / 720}` })) : [];
  const tens = M ? [-40, -30, -20, -10, 10, 20, 30, 40].filter((v) => v < hi && v > -lo) : [];
  // each label takes the spot nearest its run that covers the least line and no earlier label (a label is about 31% wide, 13px tall)
  const put: [number, number, number][] = [], seen = Array.from({ length: 100 }, () => [Infinity, -Infinity]);
  for (let i = 1; i < xy.length; i++) for (let k = Math.floor(xy[i - 1][0] / 3); k <= Math.min(99, Math.floor(xy[i][0] / 3)); k++) { seen[k][0] = Math.min(seen[k][0], xy[i - 1][1], xy[i][1]); seen[k][1] = Math.max(seen[k][1], xy[i - 1][1], xy[i][1]); }
  // each team's label sits inside its own half: the outer left corner, or the nearest spot there that is clear of the line
  const side = (t: LiveGame["home"], a: number, b: number, edge: number, text: string) => {
    let best = { x: 0, top: 0, n: Infinity };
    for (let x = 0; x <= 75; x += 5) for (let top = a; top <= Math.max(a, b - 13); top += 1) {
      const n = seen.slice(x, x + 26).filter(([p, q]) => q > top - 1 && p < top + 14).length * 10 + x / 5 + Math.abs(top - edge) / 6 + (x < 8 && tens.some((v) => yOf(v) > 10 && yOf(v) - 11 < top + 13 && yOf(v) > top) ? 1.5 : 0);
      if (n < best.n) best = { x, top, n };
    }
    put.push([best.x + 12.5, best.top, 12.5]);
    return `<span class="an sd" style="left:${best.x}%;top:${best.top.toFixed(1)}px;color:${t.color}">${esc(t.abbr)} ${text}</span>`;
  };
  const sides = side(g.home, 1, mid - 1, 1, M ? "ahead" : "above") + side(g.away, mid + 1, H - 1, H - 14, M ? "ahead" : "below");
  const nums = tens.filter((v) => yOf(v) > 10 && !put.some(([a, b, h]) => a - h < 8 && yOf(v) - 11 < b + 13 && yOf(v) > b)); // a gridline number never sits under a team name
  const labels = ln ? [...w!.labels].sort((a, b) => a.x - b.x).map((l) => {
    const c = Math.min(82, Math.max(18, (100 * l.x) / end)), at = seen[Math.min(99, Math.floor((100 * l.x) / end))], y0 = Number.isFinite(at[0]) ? (at[0] + at[1]) / 2 : mid; let best = { x: c, top: 0, n: Infinity };
    for (const x of [c, c - 8, c + 8, c - 16, c + 16]) for (let top = 0; top <= H - 13; top += 3) {
      if (x < 17 || x > 83) continue;
      const n = seen.filter(([a, b], k) => Math.abs(k - x) < 16 && b > top - 1 && a < top + 14).length + (put.some(([a, b, h]) => Math.abs(a - x) < h + 16.5 && Math.abs(b - top) < 14) ? 1e4 : 0) + (mid > top && mid < top + 13 ? 2 : 0) + Math.abs(x - c) / 20 + Math.abs(top + 6 - y0) / 30;
      if (n < best.n) best = { x, top, n };
    }
    put.push([best.x, best.top, 16.5]);
    return `<span class="an" style="left:${best.x.toFixed(1)}%;top:${best.top}px">${esc(l.text)}</span>`; }).join("") : "";
  const { lead, p } = wpNow(g), title = M ? w!.title : wpTitle(g);
  const k = `${M ? "m" : "w"}${g.id}-${Math.round(end)}`, hl = (y: number, c: string) => `<line x1="0" y1="${y.toFixed(1)}" x2="${W}" y2="${y.toFixed(1)}" stroke="${c}" stroke-width="1" vector-effect="non-scaling-stroke"/>`;
  return `<div class="cv ${M ? "vm" : "vw"}"><p class="ct">${esc(title)}</p><div class="wpw">${M ? "" : `<div class="lab">ESPN's model</div>`}<div class="wpb"><svg class="wp" style="height:${H}px" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${M ? `Score margin over time, now ${g.home.score === g.away.score ? "tied" : `${esc((g.home.score > g.away.score ? g.home : g.away).abbr)} by ${Math.abs(g.home.score - g.away.score)}`}` : `Win chance: ${esc(lead.abbr)} ${p}%`}">
<defs><clipPath id="${k}u"><rect width="${W}" height="${mid.toFixed(1)}"/></clipPath><clipPath id="${k}d"><rect y="${mid.toFixed(1)}" width="${W}" height="${(H - mid).toFixed(1)}"/></clipPath></defs>${ln ? bands.map((b) => `<rect x="${((b.from / end) * W).toFixed(1)}" width="${(((b.to - b.from) / end) * W).toFixed(1)}" y="0" height="${H}" fill="var(--acc)" opacity=".13"/>`).join("") : ""}
<polygon points="${area}" fill="${g.home.color}" opacity=".2" clip-path="url(#${k}u)"/><polygon points="${area}" fill="${g.away.color}" opacity=".2" clip-path="url(#${k}d)"/>
${breaks.map((b) => `<line x1="${(b.x * W).toFixed(1)}" x2="${(b.x * W).toFixed(1)}" y1="0" y2="${H}" stroke="var(--line)" stroke-width="1" vector-effect="non-scaling-stroke"/>`).join("")}${tens.map((v) => hl(yOf(v), "var(--line)")).join("")}${hl(mid, "var(--mut)")}
<polyline fill="none" stroke="var(--fg)" stroke-width="1.8" stroke-linejoin="round" vector-effect="non-scaling-stroke" points="${pts}"/></svg>${nums.map((v) => `<span class="tn" style="top:${yOf(v).toFixed(1)}px">${Math.abs(v)}</span>`).join("")}${sides}${labels}</div>
${breaks.length ? `<div class="qt4">${breaks.map((b) => `<span style="left:${(100 * b.x).toFixed(1)}%">${b.l}</span>`).join("")}</div>` : ""}</div></div>`;
}
/** Win chances in game order. ESPN appends late corrections to its own list, so that list's last entry can be a quarter old. */
const wps = (g: LiveGame) => (g.why && g.why.line.length > 1 ? g.why.line.map((q) => q.p) : g.wp);
const wpNow = (g: LiveGame) => { const v = wps(g)[wps(g).length - 1] ?? 0.5; return { lead: v >= 0.5 ? g.home : g.away, p: Math.round(Math.max(v, 1 - v) * 100) }; };
/** Live: where the model stands. Final: how close the loser got, by the model. */
function wpTitle(g: LiveGame): string {
  const nm = (s: "home" | "away") => { const t = g[s], x = who({ id: t.id, abbr: t.abbr, name: t.name, short: t.short, score: t.score }); return { n: x.n[0].toUpperCase() + x.n.slice(1), have: x.pl ? "have" : "has", ps: x.n.endsWith("s") ? "'" : "'s" }; };
  if (g.state !== "post") { const { lead, p } = wpNow(g), t = nm(lead === g.home ? "home" : "away"); return p <= 52 ? "About a coin flip right now" : `${t.n} ${t.have} ${p === 8 || p === 11 || p === 18 || (p >= 80 && p < 90) ? "an" : "a"} ${p}% chance to win`; }
  const t = nm(g.home.score > g.away.score ? "away" : "home"), best = Math.round(100 * Math.max(...wps(g).map((v) => (g.home.score > g.away.score ? 1 - v : v))));
  return `${t.n}${t.ps} win chance ${best > 50 ? "got as high as" : "never topped"} ${best}%`;
}
/** One chart spot, two views. The choice lives on #live (data-chart), outside what the 20-second refresh replaces; win probability shows first (his pick). */
/** `bands` shades stretches of the game, the same in both views. */
export function gameChart(g: LiveGame, bands: { from: number; to: number }[] = []): string {
  const m = chartBox(g, "margin", bands), w = chartBox(g, "wp", bands); if (!m || !w) return (m || w).replace(/class="cv v[mw]"/, 'class="cv"');
  const { lead, p } = wpNow(g), tab = (v: string, on: boolean, t: string) => `<button type="button" data-view="${v}" aria-pressed="${on}">${t}</button>`;
  return `<div class="gc"><div class="sw" role="group" aria-label="Chart">${tab("wp", true, `Win probability${g.state === "post" ? "" : ` <small>${esc(lead.abbr)} ${p}%</small>`}`)}${tab("margin", false, "Score margin")}</div>${w}${m}</div>`;
}

/** How far apart two teams usually finish, from 13 games on Dec 21-22 2026: the yardstick for how dark a cell gets. */
const GAP = { rim: 12, paint: 6, mid: 4.5, three: 15, ft: 7, efg: 11, orb: 11, reb: 11, ast: 7, to: 6, stk: 6, fast: 7.5, offTo: 7, second: 8, pf: 4 };
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const lum = (c: number[]) => c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
/** A cell in the team's color: a light tint for a clear edge, the full color for a big one. Text turns dark on light team colors (Golden State's yellow). */
export function shade(hex: string, big: boolean): string {
  const c = rgb(hex), L = lum(c), card = [251, 250, 247], ink = lum([43, 37, 32]);
  if (!big) return `background:rgb(${c.map((v, i) => Math.round(0.2 * v + 0.8 * card[i])).join(",")})`;
  return `background:${hex};color:${1.05 / (L + 0.05) >= (L + 0.05) / (ink + 0.05) ? "#fff" : "var(--fg)"}`;
}

/** Both teams side by side: where the points came from (adds up to the score), then the team stats. The better number is bold, and shaded in the
 *  team's color once the edge is more than small change for this point of the game. */
export function teamTable(g: LiveGame): string {
  if (!g.teams) return "";
  const { away: a, home: h } = g.teams, scale = Math.sqrt(g.state === "post" ? 1 : Math.min(1, Math.max(0.1, elapsedFrac(g.period, g.clock))));
  const row = (name: string, k: keyof typeof GAP, f: (t: TeamLine, o: TeamLine) => number, o: { less?: boolean; pct?: boolean; note?: string; shots?: (t: TeamLine) => { m: number; a: number } } = {}) => {
    const x = f(a, h), y = f(h, a), t = (v: number) => `${Math.round(v)}${o.pct ? "%" : ""}`, d = t(x) === t(y) ? 0 : (x - y) * (o.less ? -1 : 1), z = Math.abs(d) / (GAP[k] * scale);
    const td = (v: number, on: boolean, s: Side, q = o.shots?.(s === g.away ? a : h)) => `<td${on ? ' class="up"' : ""}><span${on && z >= 0.4 ? ` style="${shade(s.color, z >= 1.2)}"` : ""}>${t(v)}${q ? `<small>${q.m} of ${q.a}</small>` : ""}</span></td>`;
    return `<tr><th scope="row">${name}${o.note ? `<small>${o.note}</small>` : ""}</th>${td(x, d > 0, g.away)}${td(y, d < 0, g.home)}</tr>`;
  };
  const made = (name: string, k: "rim" | "paint" | "mid" | "three" | "ft", worth: number, shots: (t: TeamLine) => { m: number; a: number }) => row(name, k, (t) => worth * shots(t).m, { shots });
  const spot = (k: "rim" | "paint" | "mid") => (t: TeamLine) => g.points![t === a ? "away" : "home"][k];
  const points = (g.points ? made("At the rim", "rim", 2, spot("rim")) + made("Rest of the paint", "paint", 2, spot("paint")) + made("Other twos", "mid", 2, spot("mid")) : made("Twos", "rim", 2, (t) => ({ m: t.fgm - t.tpm, a: t.fga - t.tpa })))
    + made("Threes", "three", 3, (t) => ({ m: t.tpm, a: t.tpa })) + made("Free throws", "ft", 1, (t) => ({ m: t.ftm, a: t.fta }));
  const stats = row("Shooting", "efg", (t) => (t.fga ? (100 * (t.fgm + 0.5 * t.tpm)) / t.fga : 0), { pct: true, note: "threes count extra" })
    + row("Offensive boards", "orb", (t, o) => (t.oreb + o.dreb ? (100 * t.oreb) / (t.oreb + o.dreb) : 0), { pct: true, note: "share of own misses" })
    + row("Rebounds", "reb", (t) => t.oreb + t.dreb) + row("Assists", "ast", (t) => t.ast) + row("Turnovers", "to", (t) => t.to, { less: true }) + row("Steals + blocks", "stk", (t) => t.stl + t.blk)
    + row("Fast-break points", "fast", (t) => t.fast) + row("Points off turnovers", "offTo", (t) => t.offTo) + (g.second ? row("Second-chance points", "second", (t) => g.second![t === a ? "away" : "home"]) : "") + row("Fouls", "pf", (t) => t.pf, { less: true });
  const hd = (t: Side) => `<th scope="col"><i style="border-color:${t.color}">${esc(t.abbr)}</i></th>`;
  return `<div class="sec">Team comparison</div><div class="why tc"><table><colgroup><col><col class="n"><col class="n"></colgroup><tr class="g"><th scope="col">Points from</th>${hd(g.away)}${hd(g.home)}</tr>${points}<tr class="g"><th scope="col">Team stats</th><td></td><td></td></tr>${stats}</table></div>`;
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
    return `<div class="lab" style="margin-top:10px">${esc(g[s].name)}</div><div class="scroll"><table class="full"><tr><th>Player</th><th>MIN</th><th>PTS</th><th>REB</th><th>AST</th><th>FG</th><th>3P</th><th>TO</th><th>PF</th><th>+/-</th></tr>${rows.map((p) =>
      `<tr><td>${esc(p.name)}</td><td>${p.min}</td><td>${p.pts}</td><td>${p.reb}</td><td>${p.ast}</td><td>${p.fgm}-${p.fga}</td><td>${p.tpm}-${p.tpa}</td><td>${p.to}</td><td>${p.pf}</td><td>${p.pm > 0 ? "+" : ""}${p.pm}</td></tr>`).join("")}</table></div>`;
  };
  const n = Math.max(g.lines.home.length, g.lines.away.length);
  const ls = n ? `<div class="scroll"><table class="ls"><tr><th></th>${Array.from({ length: n }, (_, i) => `<th>${periodName(i + 1)}</th>`).join("")}<th>T</th></tr>${(["away", "home"] as const).map((s) => `<tr><td>${esc(g[s].abbr)}</td>${g.lines[s].map((v) => `<td>${esc(v)}</td>`).join("")}<td><b>${g[s].score}</b></td></tr>`).join("")}</table></div>` : "";
  return `<details class="more"><summary>Full box score</summary><div class="inner">${ls}${t("away")}${t("home")}</div></details>`;
}

/** The luck-adjusted score, right under the real one so the two read together. */
const luckRow = (g: LiveGame) => { if (!g.luck) return ""; const n = (s: "home" | "away") => `<u style="border-color:${g[s].color}">${g.luck![s]}</u>`;
  return `<details class="lk"><summary><span class="r"><b><small>${esc(g.away.abbr)}</small>${n("away")}</b><span class="t">Shooting luck-adjusted</span><b>${n("home")}<small>${esc(g.home.abbr)}</small></b></span><span class="w">${esc(luckTake(g.luck, { home: g.home.score, away: g.away.score }, { home: who(g.home).n, away: who(g.away).n }, g.state === "in"))}<i>i</i></span></summary><p>${esc(LUCK_NOTE)}</p></details>`; };
/** What the page says first after the score: one headline, then the other side's case. */
function headline(g: LiveGame): string {
  const w = g.why; if (!w) return ""; if (!w.edges) return `<p class="vd">${esc(w.verdict)}</p>`; // a report saved before edges, until it is reworked
  const t = topLines(g, w.edges);
  return `<div class="vb"><p class="vd">${esc(t.head)}</p>${t.under.map((x) => `<p class="dk"><b>${esc(x.label)}:</b> ${esc(x.text)}</p>`).join("")}${w.note ? `<p class="nt">${esc(w.note)}</p>` : ""}</div>`;
}
/** A written verdict: its first sentence is the headline, the rest reads as plain text under it. */
function storyTop(v: string): string {
  const m = /^(.+?[.!?])\s+(?=[A-Z])(.+)$/s.exec(v); return `<div class="vb"><p class="vd">${esc(m ? m[1] : v)}</p>${m ? `<p class="dk">${esc(m[2])}</p>` : ""}</div>`;
}

/** The refreshable part of a game page. data-state lets the page stop polling after the final. */
export function renderGame(g: LiveGame, pre = "", story: GameStory | null = null): string {
  const status = g.state === "in" ? `<span class="lv">LIVE</span><b>${clockSecs(g.clock) > 0 || g.period > 4 ? `${esc(periodName(g.period))} ${esc(g.clock)}` : g.period === 2 ? "Half" : `End ${esc(periodName(g.period))}`}</b>` : g.state === "post" ? `<b>${esc(g.detail || "Final")}</b>` : `<b>${esc(tipET(g.start))}</b>${esc(tvChips(g).chips.join(" · "))}`;
  const team = (s: "home" | "away") => `<div class="tm"><i style="border-color:${g[s].color}">${g.state === "pre" ? esc(g[s].abbr) : g[s].score}</i>${g.state === "pre" ? "" : `<span class="ab">${esc(g[s].abbr)}</span>`}<small>${esc(g[s].record)}</small></div>`;
  let body = "";
  if (g.state === "pre") {
    const inj = g.injuries.length ? g.injuries.map((i) => `<tr><td class="k">${esc(g[i.side].abbr)}</td><td>${esc(i.name)} <b>${esc(i.status)}</b></td></tr>`).join("") : `<tr><td class="none" colspan="2">No one listed out.</td></tr>`;
    body = `<div class="sec">Injury report</div><div class="why"><table>${inj}</table></div>`;
  } else {
    const w = g.why, mo = w ? whyTable(w.rows, w.heads) || `<tr><td class="none" colspan="2">Nothing is standing out yet.</td></tr>` : g.moments.length ? g.moments.map(whyRow).join("") : `<tr><td class="none" colspan="2">Nothing unusual yet.</td></tr>`;
    const tops = (["away", "home"] as const).map((s, k) => top3(g.players, s).map((p, i) => `<div class="pl${k && !i ? " sep" : ""}"><span><span class="dt" style="display:inline-block;margin:0 8px 1px 0;background:${g[s].color}"></span>${esc(p.name)}</span><span>${p.pts} pts</span><span>${esc(secondary(p))}</span></div>`).join("")).join("");
    body = `${headline(g)}<div class="sec">${w ? (g.state === "in" ? "Why" : "What decided it") : g.state === "in" ? "What matters right now" : "What mattered"}${w?.asOf ? `<span class="asof">${esc(w.asOf)}</span>` : ""}</div><div class="why"><table>${mo}</table></div>${teamTable(g)}${gameChart(g)}`;
    if (story && g.state === "post") body = `${storyTop(story.verdict)}${gameChart(g, story.shade?.bands)}${story.shade ? `<p class="shc">${esc(story.shade.caption)}</p>` : ""}${storyReasons(story)}${storyPlayers(story, g)}${storyLast(story, g)}${teamTable(g)}`; // the written explanation takes the place of the automatic reasons, which it was written from
    const players = `<details class="more"><summary>Top players</summary><div class="inner">${tops}</div></details>${fullBox(g)}`;
    body = body + "%%PRE%%" + players + (story ? storySources(story) : "");
  }
  const cite = `ESPN ${g.state === "in" ? "live" : g.state === "post" ? "box score" : "game data"}, updated ${ago(g.fetchedAt)}.${g.wp.length > 1 ? " Win % = ESPN model." : ""}${g.baseAsOf ? ` Season numbers: PBPStats, as of ${esc(g.baseAsOf)}.` : ""} <a href="https://www.espn.com/nba/game/_/gameId/${esc(g.id)}" rel="noopener">ESPN game page</a>`;
  const main = g.state === "pre" ? pre + body : body.replace("%%PRE%%", pre);
  return `<div class="gl" data-state="${g.state}"><div class="sc">${team("away")}<div class="clk">${status}</div>${team("home")}${luckRow(g)}</div>${main}<div class="src">${cite}</div></div>`;
}

/** Live status for the board's narrow time column: "10:01 - 4th" becomes the period over the clock; "Halftime" and "End of 2nd" wrap by word. */
export function liveWhen(detail: string): string {
  const d = detail.trim().replace(/^halftime$/i, "Half").replace(/^end of /i, "End "); // same short words as the game page
  const m = /^(.+?) - (.+)$/.exec(d);
  return `<span class="lvt">${m ? `<i>${esc(m[2])}</i><i>${esc(m[1])}</i>` : esc(d)}</span>`;
}

export function renderBoard(games: GameRow[], night: string, fetchedAt: number, stars: StarRow[] = []): string {
  const d = new Date(`${night.slice(0, 4)}-${night.slice(4, 6)}-${night.slice(6)}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  if (!games.length) return `<div data-state="post"><p class="sub">No games on ${esc(d)}.</p></div>`;
  const info = new Map(games.map((g) => { const tv = tvChips(g); return [g.id, { tv, w: watchScore(g, stars, tv) }]; }));
  const sorted = sortBoard(games, (g) => info.get(g.id)!.w.score);
  const best = [...games].filter((g) => g.state !== "post").sort((a, b) => info.get(b.id)!.w.score - info.get(a.id)!.w.score)[0]?.id;
  const rows = sorted.map((g) => {
    const { tv, w } = info.get(g.id)!;
    const tm = (s: "away" | "home") => `<b>${esc(g[s].abbr)}</b>${g.state === "pre" ? "" : ` <b class="n">${g[s].score}</b>`}<small>${esc(g[s].record)}</small>`;
    const when = g.state === "pre" ? esc(tipET(g.start).replace(/\s*ET$/, "")) : g.state === "in" ? liveWhen(g.detail) : esc(g.detail || "Final");
    const chips = tv.chips.map((c) => `<span class="tvc${tv.cantWatch ? " bad" : ""}">${esc(c)}</span>`).join("") + (tv.cantWatch ? `<span class="tvc bad">Can't watch</span>` : "");
    const label = w.tier === "Skip" ? "Low interest" : w.tier;
    const tier = g.state === "post" ? "" : `<details class="wt ${w.tier === "Must watch" || (g.id === best && games.length > 1) ? "must" : w.tier === "Maybe" ? "may" : "skip"}"><summary>${g.id === best && games.length > 1 ? "Best tonight" : label}</summary><div class="why">${esc(w.why.join(", ") || "No teams or players you follow")} (score ${w.score})</div></details>`;
    return `<div class="gr"><div class="wh">${when}</div><div class="mt"><div class="tms"><div>${tm("away")}</div><div>${tm("home")}</div></div><div class="chips">${chips}</div></div><div class="rt">${tier}<a class="op" href="/game/${esc(g.id)}">Open</a></div></div>`;
  }).join("");
  return `<div data-state="${games.some((g) => g.state !== "post") ? "in" : "post"}" data-night="${night}"><div class="bh">Tonight · ${esc(d)} · ET</div>${rows}<p class="src">ESPN scoreboard, updated ${ago(fetchedAt)}. Watch labels are a rough first pass from the teams and players you like or skip, national TV, and ESPN injuries. Tap one to see why.</p></div>`;
}

export const POLL = `{const el=document.getElementById("live"),src=el.dataset.src;
const chart=v=>{if(v){el.dataset.chart=v;try{localStorage.setItem("chart",v)}catch(e){}}el.querySelectorAll(".sw button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.view===(el.dataset.chart||"wp")))};
try{if(localStorage.getItem("chart")==="margin")el.dataset.chart="margin"}catch(e){}chart();
el.addEventListener("click",e=>{const b=e.target.closest(".sw button");if(b)chart(b.dataset.view)});
const mine=document.querySelector('meta[name=build]')?.content;let busy=false,seen=0;
const bar=()=>{if(document.getElementById("newv"))return;const d=document.createElement("div");d.id="newv";d.style.cssText="position:fixed;left:12px;right:12px;bottom:12px;z-index:9;background:#1d1d1b;color:#fff;border-radius:12px;padding:12px 14px;font:14px system-ui;text-align:center";d.innerHTML="New version ready. <b style='text-decoration:underline'>Tap to refresh</b>";d.onclick=()=>location.reload();document.body.appendChild(d)};
const fresh=v=>{if(!mine||!v||v===mine||mine==="dev")return;const q=document.getElementById("q"),o=document.getElementById("out");if((q&&q.value)||(o&&o.children.length)||document.activeElement===q)bar();else location.reload()};
const tick=async(force)=>{if(busy||(document.hidden&&!force))return;if(!force&&el.firstElementChild?.dataset.state==="post"&&Date.now()-seen<300000)return;busy=true;const ac=new AbortController(),to=setTimeout(()=>ac.abort(),10000);try{const r=await fetch(src,{cache:"no-store",signal:ac.signal});if(r.ok){const html=await r.text(),open=[...el.querySelectorAll("details[open] > summary")].map(x=>x.textContent);el.innerHTML=html;seen=Date.now();if(open.length)el.querySelectorAll("details > summary").forEach(x=>{if(open.includes(x.textContent))x.parentElement.open=true});chart();fresh(r.headers.get("x-build"))}}catch(e){}finally{clearTimeout(to);busy=false}};
const ages=()=>document.querySelectorAll(".ago").forEach(s=>{const d=Math.round((Date.now()-+s.dataset.at)/1000);s.textContent=d<5?"just now":d<90?d+"s ago":Math.round(d/60)+" min ago"});
setInterval(tick,20000);setInterval(ages,5000);ages();document.addEventListener("visibilitychange",()=>{if(!document.hidden)tick(true)});addEventListener("pageshow",()=>tick(true));addEventListener("online",()=>tick(true));tick(true)}`;

const errBox = (e: unknown) => `<div data-state="in"><div class="err">ESPN didn't answer (${esc(String((e as Error)?.message ?? e))}). Trying again in 20s. Nothing shown is guessed.</div></div>`;

let starCache: { at: number; rows: StarRow[] } | null = null;
async function stars(env: Env, now: number): Promise<StarRow[]> {
  if (starCache && now - starCache.at < 600_000) return starCache.rows;
  const rows = await loadStars(env.STATS_DB).catch(() => starCache?.rows ?? []);
  starCache = { at: now, rows };
  return rows;
}
const etHour = (d: Date) => +new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }).format(d);
const nextDay = (ymd: string) => { const d = new Date(`${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6)}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10).replace(/-/g, ""); };
export async function boardFragment(env: Env, fetcher: typeof fetch = fetch, now = new Date()): Promise<string> {
  const night = nightOf(now);
  try {
    const [sb, st] = await Promise.all([espnJson(`${ESPN}/scoreboard?dates=${night}`, fetcher, now.getTime()), stars(env, now.getTime())]);
    let games = parseScoreboard(sb), day = night;
    if (games.length && games.every((g) => g.state === "post") && etHour(now) < 12) {
      day = nextDay(night);
      const nx = parseScoreboard(await espnJson(`${ESPN}/scoreboard?dates=${day}`, fetcher, now.getTime()));
      if (nx.length) games = nx; else day = night;
    }
    return renderBoard(games, day, now.getTime(), st);
  } catch (e) { return errBox(e); }
}

/* ---------- Start: nothing per-game is fetched or written until someone taps Start (shared by both users) ---------- */
const STARTED_DDL = "CREATE TABLE IF NOT EXISTS live_started (event_id TEXT PRIMARY KEY, started_by TEXT NOT NULL, at INTEGER NOT NULL)";
export async function isStarted(env: Env, id: string): Promise<boolean> {
  await env.DB.prepare(STARTED_DDL).run();
  return !!(await env.DB.prepare("SELECT 1 x FROM live_started WHERE event_id = ?").bind(id).first());
}
export async function startGame(env: Env, id: string, user: string, now = new Date()): Promise<void> {
  await env.DB.prepare(STARTED_DDL).run();
  await env.DB.prepare("INSERT OR IGNORE INTO live_started (event_id, started_by, at) VALUES (?, ?, ?)").bind(id, user, Math.floor(now.getTime() / 1000)).run();
}
/** Before Start: only the scoreboard row (shared, cached 15s with the homepage). */
async function basicsFragment(id: string, fetcher: typeof fetch, now: Date): Promise<string> {
  let g: GameRow | undefined;
  try { g = parseScoreboard(await espnJson(`${ESPN}/scoreboard?dates=${nightOf(now)}`, fetcher, now.getTime())).find((x) => x.id === id); } catch { /* basics are optional */ }
  const tv = g ? tvChips(g) : null;
  const team = (s: "home" | "away") => g ? `<div class="tm"><i style="color:${g[s].color}">${g.state === "pre" ? "&nbsp;" : g[s].score}</i>${esc(g[s].abbr)}<small>${esc(g[s].record)}</small></div>` : "";
  const status = !g ? "" : g.state === "in" ? `<span class="lv">LIVE</span><b>${esc(g.detail)}</b>` : g.state === "post" ? `<b>${esc(g.detail || "Final")}</b>` : `<b>${esc(tipET(g.start))}</b>${esc(tv!.chips.join(" · "))}`;
  return `<div class="gl" data-state="idle">${g ? `<div class="sc">${team("away")}<div class="clk">${status}</div>${team("home")}</div>` : `<p class="sub">This game isn't on tonight's board.</p>`}
<div class="startbox"><button type="button" onclick="this.disabled=true;fetch('/api/live/start/${esc(id)}',{method:'POST'}).then(()=>location.reload())">Start</button>
<p class="sub">Loads the live stats and writes the pregame read. Nothing else runs for this game until then. Starting it starts it for both of you.</p></div></div>`;
}

/** Opening a game is the opt-in: the first open before or during the game queues the pregame read (Haiku, saved once). Finished games never build one. */
const WRITING = `<div class="src">Writing the pregame read. It takes a minute or two and shows up here by itself.</div>`;
export async function gameFragment(env: Env, id: string, opts: { fetcher?: typeof fetch; now?: Date; waitUntil?: (p: Promise<unknown>) => void; budgetOk?: () => Promise<boolean>; /** show an explanation that is not live yet */ peek?: boolean } = {}): Promise<string> {
  const now = opts.now ?? new Date();
  // A finished game is worked out once and saved (gamereport.ts): no fetch, no Start tap, and the numbers never drift with the season averages.
  const done = await readReport(env, id).catch(() => null);
  if (done) { const st = await storedRead(env, id).catch(() => null); return renderGame(done, st?.status === "ok" && st.read ? renderRead(st.read, done, false) : "", await readStory(env, id, opts.peek).catch(() => null)); }
  if (!(await isStarted(env, id).catch(() => false))) return basicsFragment(id, opts.fetcher ?? fetch, now);
  try {
    const g = await loadGame(env, id, opts.fetcher ?? fetch, now);
    let pre = "";
    const st = await storedRead(env, id).catch(() => null);
    if (st?.status === "ok" && st.read) pre = renderRead(st.read, g, g.state === "pre");
    else if ((st?.status === "building" || st?.status === "queued") && now.getTime() / 1000 - st.at < BUILD_S) pre = WRITING;
    else if (g.state !== "post" && opts.waitUntil && opts.budgetOk && (st?.status !== "failed" || now.getTime() / 1000 - st.at > 600)) {
      opts.waitUntil(queueRead(env, id, now).catch(caught("pregame read queue")));
      pre = WRITING;
    } else if (st?.status === "failed" && g.state !== "post") pre = `<div class="src">Pregame read failed to build; live stats are unaffected.</div>`;
    return renderGame(g, pre);
  } catch (e) { return errBox(e); }
}

/** Every minute: writes the pregame reads that opened games asked for. */
export async function queuedReadTick(env: Env, budgetOk: () => Promise<boolean>, fetcher: typeof fetch = fetch, build: typeof buildRead = buildRead): Promise<number> {
  const ids = await queuedReads(env); if (!ids.length || !(await budgetOk())) return 0;
  const done = await Promise.allSettled(ids.map(async (id) => build(env, await loadGame(env, id, fetcher), budgetOk)));
  for (const d of done) if (d.status === "rejected") console.warn("queued pregame read:", d.reason); // still queued, so the next minute tries again
  return ids.length;
}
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

export async function gamesPage(env: Env, peek = false) {
  const frag = await boardFragment(env), n = /data-night="(\d{4})(\d\d)(\d\d)"/.exec(frag), before = n ? n.slice(1).join("-") : new Date(Date.now() + 86400_000).toISOString().slice(0, 10);
  return page("Games", `${nav("games")}<div id="live" data-src="/api/live/board">${frag}</div>${await lastNight(env, before, peek).catch(() => "")}`, { css: LIVE_CSS + STORY_CSS, script: POLL });
}
/** An earlier night's results. */
export async function nightPage(env: Env, night: string, peek = false) {
  const l = await nightResults(env, night, peek).catch(() => "");
  return page(`Games, ${nightTitle(night)}`, `${nav("games")}<p class="sub"><a href="/games${peek ? "?story=1" : ""}">← Games</a></p><div class="bh">${nightTitle(night)}</div>${l || `<p class="sub">No finished games saved for this night.</p>`}`, { css: LIVE_CSS + STORY_CSS });
}
export async function gamePage(env: Env, id: string, opts: Parameters<typeof gameFragment>[2] = {}) {
  const frag = await gameFragment(env, id, opts), q = opts?.peek ? "?story=1" : "";
  return page("Game", `${nav("games")}<p class="sub"><a href="/games${q}">← Games</a></p><div id="live" data-src="/api/live/game/${esc(id)}${q}">${frag}</div>`, { css: LIVE_CSS + READ_CSS + STORY_CSS, script: POLL });
}
