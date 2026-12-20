/**
 * Live game view ("Glance"): tonight's games list + one calm page per game.
 * Live data comes only from ESPN's keyless site API (the NBA's own CDN blocks cloud egress).
 * Season baselines come from the nba-stats D1 (PBPStats totals). Pregame takes come from the library (getEvidence), cached once per game.
 * Pure parsers/renderers are exported for scripts/live-test.ts.
 */
import type { Env } from "./ingest";
import { esc, nav, page } from "./ui";
import { getEvidence } from "./kbevidence";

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

const TV_KEEP = /League Pass|ESPN|ABC|NBC|Peacock|Prime|NBA TV|TNT|truTV|Max/i;
function side(c: any): Side {
  const t = c?.team ?? {};
  const rec = (c?.records ?? c?.record ?? []).find((r: any) => (r.type ?? "total") === "total") ?? (c?.records ?? c?.record ?? [])[0];
  return { id: String(t.id ?? ""), abbr: String(t.abbreviation ?? "?"), name: String(t.displayName ?? t.name ?? "?"), short: String(t.shortDisplayName ?? t.name ?? t.abbreviation ?? "?"),
    score: parseInt(c?.score?.displayValue ?? c?.score ?? "0") || 0, record: String(rec?.summary ?? rec?.displayValue ?? ""), color: /^[0-9a-f]{6}$/i.test(t.color ?? "") ? "#" + t.color : "#6f6a5f" };
}
function tvOf(comp: any): string[] {
  const names = new Set<string>();
  for (const b of comp?.broadcasts ?? []) for (const n of b.names ?? []) names.add(String(n));
  for (const g of comp?.geoBroadcasts ?? []) if (g?.media?.shortName) names.add(String(g.media.shortName));
  return [...names].filter((n) => TV_KEEP.test(n)).slice(0, 3);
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
/** Lens team first, then live, then upcoming by tip, then finals. */
export function sortBoard(games: GameRow[], lens: string): GameRow[] {
  const mine = (g: GameRow) => !!lens && [g.home, g.away].some((s) => s.name.includes(lens) || s.short === lens);
  const rank = (g: GameRow) => (mine(g) ? 0 : g.state === "in" ? 1 : g.state === "pre" ? 2 : 3);
  return [...games].sort((a, b) => rank(a) - rank(b) || a.start.localeCompare(b.start));
}

/* ---------- one game ---------- */
export interface PlayerLine { id: string; name: string; side: "home" | "away"; min: number; pts: number; reb: number; ast: number; to: number; pf: number; fgm: number; fga: number; tpm: number; tpa: number; pm: number }
export interface Baseline { ppg: number; fg: number | null; tp: number | null; tpa: number; gp: number }
export interface Moment { side: "home" | "away"; html: string; pri: number; kind: string; who?: string }
export interface LiveGame {
  id: string; state: "pre" | "in" | "post"; detail: string; period: number; clock: string; start: string;
  away: Side; home: Side; tv: string[]; lines: { away: string[]; home: string[] };
  players: PlayerLine[]; wp: number[]; moments: Moment[]; injuries: { side: "home" | "away"; name: string; status: string }[];
  baseAsOf: string | null; fetchedAt: number;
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
      const [fgm, fga] = pair("FG"), [tpm, tpa] = pair("3PT");
      out.push({ id: String(a.athlete?.id ?? ""), name: String(a.athlete?.shortName ?? a.athlete?.displayName ?? "?"), side: s,
        min: num(v[ix("MIN")]), pts: num(v[ix("PTS")]), reb: num(v[ix("REB")]), ast: num(v[ix("AST")]), to: num(v[ix("TO")]), pf: num(v[ix("PF")]),
        fgm, fga, tpm, tpa, pm: num(String(v[ix("+/-")] ?? "0").replace("+", "")) });
    }
  }
  return out;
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

export function parseSummary(j: any, base: Map<string, Baseline>, fetchedAt = Date.now()): LiveGame {
  const comp = j?.header?.competitions?.[0];
  if (!comp) throw new Error("ESPN summary has no header");
  const cs = comp.competitors ?? [];
  const hc = cs.find((c: any) => c.homeAway === "home"), ac = cs.find((c: any) => c.homeAway === "away");
  if (!hc || !ac) throw new Error("ESPN summary has no home/away teams");
  const home = side(hc), away = side(ac);
  const st = comp.status ?? {};
  const state: LiveGame["state"] = st.type?.state === "in" ? "in" : st.type?.state === "post" ? "post" : "pre";
  const period = num(st.period), clock = String(st.displayClock ?? "");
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
  return {
    id: String(j?.header?.id ?? ""), state, detail: String(st.type?.shortDetail ?? st.type?.detail ?? ""), period, clock, start: String(comp.date ?? ""),
    home, away, tv: tvOf(comp), lines: { home: (hc.linescores ?? []).map((l: any) => String(l.displayValue ?? l.value ?? "")), away: (ac.linescores ?? []).map((l: any) => String(l.displayValue ?? l.value ?? "")) },
    players, wp, moments: state === "pre" ? [] : pickMoments(g, scoringPlays(j), players, base), injuries, baseAsOf: null, fetchedAt,
  };
}

/** Season per-game baselines from nba-stats (PBPStats totals), keyed by ESPN athlete id. */
export async function baselines(db: D1Database | undefined, espnIds: string[], season: string): Promise<{ map: Map<string, Baseline>; asOf: string | null }> {
  const map = new Map<string, Baseline>(); if (!db || !espnIds.length) return { map, asOf: null };
  const rows = (await db.prepare(`SELECT p.espn_id, l.vals, s.source_as_of FROM players p
    JOIN stat_latest l ON l.entity_id = p.player_id AND l.entity_kind = 'player' AND l.source = 'pbpstats' AND l.dataset = 'totals' AND l.phase = 'regular' AND l.split = 'player' AND l.season = ?
    JOIN snapshots s ON s.snapshot_id = l.snapshot_id WHERE p.espn_id IN (SELECT value FROM json_each(?))`).bind(season, JSON.stringify(espnIds)).all<{ espn_id: string; vals: string; source_as_of: string }>()).results;
  let asOf: string | null = null;
  for (const r of rows) {
    const v = JSON.parse(r.vals) as Record<string, number>, gp = v.GamesPlayed ?? 0;
    if (!gp) continue;
    const fgm = (v.FG2M ?? 0) + (v.FG3M ?? 0), fga = (v.FG2A ?? 0) + (v.FG3A ?? 0);
    map.set(String(r.espn_id), { ppg: (v.Points ?? 0) / gp, fg: fga >= 40 ? pct(fgm, fga) : null, tp: (v.FG3A ?? 0) >= 20 ? pct(v.FG3M ?? 0, v.FG3A ?? 0) : null, tpa: v.FG3A ?? 0, gp });
    if (!asOf || r.source_as_of > asOf) asOf = r.source_as_of;
  }
  return { map, asOf };
}
const baseCache = new Map<string, { at: number; v: { map: Map<string, Baseline>; asOf: string | null } }>();

export async function loadGame(env: Env, id: string, fetcher: typeof fetch = fetch, now = new Date()): Promise<LiveGame> {
  const j = await espnJson(`${ESPN}/summary?event=${encodeURIComponent(id)}`, fetcher, now.getTime());
  const ids: string[] = [];
  for (const t of j?.boxscore?.players ?? []) for (const a of t.statistics?.[0]?.athletes ?? []) if (a.athlete?.id) ids.push(String(a.athlete.id));
  let b = baseCache.get(id);
  if (!b || now.getTime() - b.at > 600_000 || b.v.map.size === 0) {
    b = { at: now.getTime(), v: await baselines(env.STATS_DB, ids, seasonOf(now)).catch(() => ({ map: new Map<string, Baseline>(), asOf: null })) };
    baseCache.set(id, b);
  }
  const g = parseSummary(j, b.v.map, now.getTime());
  g.baseAsOf = b.v.asOf;
  return g;
}

/* ---------- pregame takes (library), fetched once per game and stored ---------- */
export interface Take { speaker: string; show: string; published: string; text: string; link: string | null }
async function ensureTakes(env: Env) { await env.DB.prepare("CREATE TABLE IF NOT EXISTS live_takes (event_id TEXT PRIMARY KEY, at TEXT NOT NULL, takes TEXT NOT NULL)").run(); }
export function trimQuote(t: string, max = 260): string {
  const s = t.replace(/\s+/g, " ").trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max), end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
  return (end > 80 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, "")) + " …";
}
export async function pregameTakes(env: Env, g: { id: string; home: Side; away: Side }, now = new Date()): Promise<Take[]> {
  await ensureTakes(env);
  const have = await env.DB.prepare("SELECT takes FROM live_takes WHERE event_id = ?").bind(g.id).first<{ takes: string }>();
  if (have) return JSON.parse(have.takes);
  const since = new Date(now.getTime() - 7 * 86400_000).toISOString().slice(0, 10);
  const takes: Take[] = [], seen = new Set<number>();
  let failed = false;
  for (const s of [g.away, g.home]) {
    const r: any = await getEvidence(env, { query: s.name, since, limit: 3 }).catch(() => { failed = true; return null; });
    for (const h of (r?.hits ?? []).slice(0, 2)) {
      if (seen.has(h.segment_id) || !h.speaker) continue;
      seen.add(h.segment_id);
      takes.push({ speaker: String(h.speaker), show: String(h.show), published: String(h.published ?? ""), text: trimQuote(String(h.text)), link: h.link ?? null });
    }
  }
  if (failed) return takes; // retry on the next load instead of caching a gap
  await env.DB.prepare("INSERT OR REPLACE INTO live_takes (event_id, at, takes) VALUES (?, ?, ?)").bind(g.id, now.toISOString(), JSON.stringify(takes)).run();
  return takes;
}

/* ---------- rendering ---------- */
export const LIVE_CSS = `
.gl{display:flex;flex-direction:column;gap:12px}
.sc{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;text-align:center;margin-top:4px}
.tm{font-weight:700;font-size:14px}.tm i{display:block;font-style:normal;font:600 44px/1 ui-serif,Georgia,serif}.tm small{display:block;font-weight:400;color:var(--mut);font-size:12px}
.clk{font-size:13px;color:var(--mut)}.clk b{display:block;color:var(--fg);font-size:16px}.lv{color:var(--warn);font-weight:700;font-size:12px}
.wpr{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center}.wp{display:block;width:100%;height:50px}.wpr b{font-size:15px}
.bx{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:10px 14px}
.lab{font-size:12px;color:var(--mut);margin-bottom:4px}
.mo{display:flex;gap:9px;padding:6px 0;border-top:1px solid var(--line);font-size:15px}.mo:first-of-type{border-top:0}
.dt{flex:none;width:9px;height:9px;border-radius:50%;margin-top:7px}
.pl{display:grid;grid-template-columns:minmax(0,1fr) auto 76px;gap:10px;padding:4px 0;font-size:15px}.pl span+span{color:var(--mut);font-variant-numeric:tabular-nums;text-align:right}
.pl.sep{border-top:1px solid var(--line);margin-top:4px;padding-top:8px}
.hot{color:var(--warn)}
.ls{font-size:13px}.ls td,.ls th{padding:4px 6px;text-align:center}.ls td:first-child,.ls th:first-child{text-align:left}
.full,.ls{white-space:nowrap;overflow-wrap:normal}.full td,.full th{padding:5px 5px;font-size:13px;text-align:right;font-variant-numeric:tabular-nums}.full td:first-child,.full th:first-child{text-align:left}
.src{font-size:12px;color:var(--mut)}
.err{border:1px solid var(--warn);color:var(--warn);border-radius:12px;padding:10px 12px;font-size:14px}
.tk p{margin:8px 0 0;font-size:14px}.tk .by{font-size:13px;color:var(--mut)}
.gm{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 10px;align-items:center;padding:12px 0;border-bottom:1px solid var(--line);text-decoration:none}
.gm .t{font-size:16px}.gm .t b{font-variant-numeric:tabular-nums}.gm .r{text-align:right;font-size:13px;color:var(--mut)}.gm .r.lv{color:var(--warn)}
.gm .tv{grid-column:1/-1;font-size:12px;color:var(--mut)}.mine{font-size:11px;font-weight:700;color:var(--acc);background:var(--chip);border-radius:999px;padding:1px 7px;margin-left:6px;vertical-align:2px}
details.more summary{cursor:pointer;color:var(--acc);font-weight:600;font-size:14px;padding:6px 0}
`;

const ago = (ms: number) => `<span class="ago" data-at="${ms}">just now</span>`;

function wpSvg(g: LiveGame): string {
  if (g.wp.length < 2) return "";
  const W = 300, H = 50, n = g.wp.length;
  const pts = g.wp.map((v, i) => `${((i / (n - 1)) * W).toFixed(1)},${((1 - v) * (H - 6) + 3).toFixed(1)}`).join(" ");
  const last = g.wp[n - 1], lead = last >= 0.5 ? g.home : g.away, p = Math.round((last >= 0.5 ? last : 1 - last) * 100);
  return `<div class="wpw"><div class="lab">Win chance, ${esc(g.home.abbr)} on top</div><div class="wpr"><svg class="wp" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Win chance: ${esc(lead.abbr)} ${p}%">
<line x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}" stroke="var(--line)" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>
<polyline fill="none" stroke="${lead.color}" stroke-width="2.2" vector-effect="non-scaling-stroke" points="${pts}"/></svg><b>${esc(lead.abbr)} ${p}%</b></div></div>`;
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
  return `<details class="more"><summary>Full box score</summary>${ls}${t("away")}${t("home")}</details>`;
}

function takesHtml(takes: Take[]): string {
  if (!takes.length) return "";
  const date = (d: string) => (d ? new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "");
  return `<details class="more tk"><summary>What your shows said this week (${takes.length})</summary>${takes.map((t) =>
    `<p>“${esc(t.text)}”</p><div class="by">${esc(t.speaker)}, ${esc(t.show)}, ${esc(date(t.published))}${t.link ? ` · <a href="${esc(t.link)}" rel="noopener">Listen</a>` : ""}</div>`).join("")}<p class="src">From your library, past 7 days. Fetched once before tip.</p></details>`;
}

/** The refreshable part of a game page. data-state lets the page stop polling after the final. */
export function renderGame(g: LiveGame, takes: Take[] = []): string {
  const status = g.state === "in" ? `<span class="lv">LIVE</span><b>${esc(periodName(g.period))} ${esc(g.clock)}</b>` : g.state === "post" ? `<b>${esc(g.detail || "Final")}</b>` : `<b>${esc(tipET(g.start))}</b>${esc(g.tv.join(" · "))}`;
  const team = (s: "home" | "away") => `<div class="tm"><i style="color:${g[s].color}">${g.state === "pre" ? "&nbsp;" : g[s].score}</i>${esc(g[s].abbr)}<small>${esc(g[s].record)}</small></div>`;
  let body = "";
  if (g.state === "pre") {
    const inj = g.injuries.length ? g.injuries.map((i) => `<div class="mo"><span class="dt" style="background:${g[i.side].color}"></span><span>${esc(i.name)} <b>${esc(i.status)}</b></span></div>`).join("") : `<div class="src">No one listed out.</div>`;
    body = `<div class="bx"><div class="lab">Injury report</div>${inj}</div>`;
  } else {
    const mo = g.moments.length ? g.moments.map((m) => `<div class="mo"><span class="dt" style="background:${g[m.side].color}"></span><span>${m.html}</span></div>`).join("") : `<div class="src">Nothing unusual yet.</div>`;
    const tops = (["away", "home"] as const).map((s, k) => top3(g.players, s).map((p, i) => `<div class="pl${k && !i ? " sep" : ""}"><span><span class="dt" style="display:inline-block;margin:0 8px 1px 0;background:${g[s].color}"></span>${esc(p.name)}</span><span>${p.pts} pts</span><span>${esc(secondary(p))}</span></div>`).join("")).join("");
    body = `${wpSvg(g)}<div class="bx"><div class="lab">${g.state === "in" ? "What matters right now" : "What mattered"}</div>${mo}</div>
<div class="bx"><div class="lab">Top 3 each</div>${tops}</div>${fullBox(g)}`;
  }
  const cite = `ESPN ${g.state === "in" ? "live" : "box score"}, updated ${ago(g.fetchedAt)}.${g.wp.length > 1 ? " Win % = ESPN model." : ""}${g.baseAsOf ? ` Season numbers: PBPStats, as of ${esc(g.baseAsOf)}.` : ""} <a href="https://www.espn.com/nba/game/_/gameId/${esc(g.id)}" rel="noopener">ESPN game page</a>`;
  return `<div class="gl" data-state="${g.state}"><div class="sc">${team("away")}<div class="clk">${status}</div>${team("home")}</div>${body}${takesHtml(takes)}<div class="src">${cite}</div></div>`;
}

export function renderBoard(games: GameRow[], lens: string, night: string, fetchedAt: number): string {
  const d = new Date(`${night.slice(0, 4)}-${night.slice(4, 6)}-${night.slice(6)}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  if (!games.length) return `<p class="sub">No games on ${esc(d)}.</p>`;
  const rows = sortBoard(games, lens).map((g) => {
    const mine = !!lens && [g.home, g.away].some((s) => s.name.includes(lens));
    const score = g.state === "pre" ? `${esc(g.away.abbr)} @ ${esc(g.home.abbr)}` : `${esc(g.away.abbr)} <b>${g.away.score}</b> @ ${esc(g.home.abbr)} <b>${g.home.score}</b>`;
    const right = g.state === "pre" ? esc(tipET(g.start)) : esc(g.detail);
    return `<a class="gm" href="/game/${esc(g.id)}"><span class="t">${score}${mine ? `<span class="mine">Your team</span>` : ""}</span><span class="r${g.state === "in" ? " lv" : ""}">${right}</span>${g.tv.length ? `<span class="tv">${esc(g.tv.join(" · "))}</span>` : ""}</a>`;
  }).join("");
  return `<div data-state="${games.some((g) => g.state !== "post") ? "in" : "post"}"><p class="sub">${esc(d)}</p>${rows}<p class="src">ESPN scoreboard, updated ${ago(fetchedAt)}.</p></div>`;
}

const POLL = `{const el=document.getElementById("live"),src=el.dataset.src;
const tick=async()=>{if(document.hidden||el.firstElementChild?.dataset.state==="post")return;try{const r=await fetch(src,{cache:"no-store"});if(r.ok)el.innerHTML=await r.text()}catch(e){}};
const ages=()=>document.querySelectorAll(".ago").forEach(s=>{const d=Math.round((Date.now()-+s.dataset.at)/1000);s.textContent=d<5?"just now":d<90?d+"s ago":Math.round(d/60)+" min ago"});
setInterval(tick,20000);setInterval(ages,5000);ages();document.addEventListener("visibilitychange",()=>{if(!document.hidden)tick()})}`;

const errBox = (e: unknown) => `<div data-state="in"><div class="err">ESPN didn't answer (${esc(String((e as Error)?.message ?? e))}). Trying again in 20s. Nothing shown is guessed.</div></div>`;

export async function boardFragment(env: Env, lens: string, fetcher: typeof fetch = fetch, now = new Date()): Promise<string> {
  void env;
  const night = nightOf(now);
  try { return renderBoard(parseScoreboard(await espnJson(`${ESPN}/scoreboard?dates=${night}`, fetcher, now.getTime())), lens, night, now.getTime()); }
  catch (e) { return errBox(e); }
}
export async function gameFragment(env: Env, id: string, fetcher: typeof fetch = fetch, now = new Date()): Promise<string> {
  try {
    const g = await loadGame(env, id, fetcher, now);
    const takes = await pregameTakes(env, g, now).catch(() => []);
    return renderGame(g, takes);
  } catch (e) { return errBox(e); }
}

export async function gamesPage(env: Env, user: { team: string }) {
  const frag = await boardFragment(env, user.team);
  return page("Games", `${nav("games")}<h1>Tonight</h1><div id="live" data-src="/api/live/board">${frag}</div>`, { css: LIVE_CSS, script: POLL });
}
export async function gamePage(env: Env, id: string) {
  const frag = await gameFragment(env, id);
  return page("Game", `${nav("games")}<p class="sub"><a href="/games">← Tonight</a></p><div id="live" data-src="/api/live/game/${esc(id)}">${frag}</div>`, { css: LIVE_CSS, script: POLL });
}
