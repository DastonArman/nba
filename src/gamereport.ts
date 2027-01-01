/**
 * One saved report per finished game. Every feature that talks about a finished game reads it here instead of working the game out again:
 * the live page's final view, chat, the brief, the finished-game explanations.
 *
 * Three layers in `game_reports` (nba-kb D1), one row per ESPN event id:
 *  - plain columns for lookups across games (night, teams, scores);
 *  - `facts`: the GameReport as JSON, readable from SQL with json_extract(facts, '$.why.parts.threes');
 *  - `inputs`: gzipped ESPN response (links and pictures cut) plus the season averages as they stood that night. When the reading improves, or a feature
 *    needs a fact nobody saved, raise REPORT_V: old games are worked out again from here with no fetch and no drift.
 *
 * No model runs here. One ESPN request when a game ends, one more a few hours later for ESPN's corrections.
 */
import { decidedAt, type Decided } from "./decided";
import { luckOff, luckSwitch } from "./luckswitch";
import type { Env } from "./ingest";
import { finalLuck, SHOT_MODEL } from "./luckmodel";
import { ESPN, shotBase, baselines, espnJson, idsIn, lineOf, nightOf, parseScoreboard, parseSummary, seasonOf, startersOf, type LiveGame } from "./live";
import { boxFrom, matchBox, parsePlays, type PlayerBase, type TeamBase, type WhyBase } from "./livewhy";

/** Raise when the facts or the reading change: the cron then reworks every saved game from its inputs. */
export const REPORT_V = 29;
/** The first version that says when a game was decided early, which the team ratings read. Raise it to REPORT_V only when that rule changes (src/decided.ts): the rankings then wait for the games to be worked out again. */
export const EARLY_V = 10;
/** The first version whose players have steals, blocks and offensive rebounds, which the best performances read (src/bestfive.ts). */
export const BOX_V = 17;

/**
 * Field guide. `teams`: ESPN's team line per side. `points`: makes and tries by spot, so raw points from threes = 3 x points.home.three.m.
 * `why.rows`: ranked reasons; a row with `big` is one player's big game. `why.parts`: the margin split, home minus away, against these shooters' season
 * rates: parts.threes is points ABOVE EXPECTED from threes, not points from threes. `why.diff` and `why.line`: margin and home win chance by game second.
 */
export interface GameReport extends LiveGame {
  v: number;
  /** ET night, YYYY-MM-DD: a 10:30 PM game belongs to the evening it was watched. */
  night: string; season: string; phase: "regular" | "playoffs" | "play-in";
  /** Where "his season rate" comes from: averages saved before this game counted, or the season with this game taken out (older games, filled in later). */
  usual: "before" | "without this game";
  /** Shots added to or dropped from ESPN's play list to match the box score. */
  playsOff: number;
  /** When it was decided early and the margin then, or null (src/decided.ts). The team rankings use it. */
  decided: Decided | null;
}
interface Base { asOf: string | null; usual: GameReport["usual"]; players: [string, PlayerBase][]; teams: [string, TeamBase][]; league: WhyBase["league"]; /** the shot model, as it stood that night (src/luckmodel.ts) */ shots?: WhyBase["shots"] }
interface Inputs { espn: any; base: Base }

const PHASE: Record<number, GameReport["phase"]> = { 2: "regular", 3: "playoffs", 5: "play-in" };
const comp = (j: any) => j?.header?.competitions?.[0];
const dash = (n: string) => `${n.slice(0, 4)}-${n.slice(4, 6)}-${n.slice(6)}`;

/** Pure: the same inputs always give the same report. */
export function buildReport({ espn: j, base }: Inputs, fetchedAt: number): GameReport {
  const c = comp(j); if (!c?.status?.type?.completed) throw new Error("not final");
  const phase = PHASE[j.header?.season?.type]; if (!phase) throw new Error("not a season or playoff game");
  const wb: WhyBase = { players: new Map(base.players), teams: new Map(base.teams), league: base.league, shots: base.shots };
  const g = parseSummary(j, new Map(base.players.map(([id, p]) => [id, lineOf(p)])), fetchedAt, wb), tip = new Date(c.date);
  if (g.state !== "post" || !g.id || !g.teams || !g.players.length || !(g.home.score + g.away.score)) throw new Error("no final box score");
  g.baseAsOf = base.asOf; if (g.why) g.moments = [];
  const evs = parsePlays(j, g.home.id), starters = startersOf(j);
  // ESPN leaves the period out of a finished game, so overtime is read from the score by quarter
  return { ...g, period: g.period || g.lines.home.length || 4, v: REPORT_V, decided: decidedAt(evs, starters), night: dash(nightOf(tip)), season: seasonOf(tip), phase, usual: base.usual, playsOff: matchBox(evs, g.players).off };
}

/** Season averages with this game taken out, for a game the averages already count. */
export function without(b: Base, j: any): Base {
  const hc = comp(j).competitors.find((c: any) => c.homeAway === "home"), g = parseSummary(j, new Map()), evs = matchBox(parsePlays(j, String(hc.team.id)), g.players).evs;
  const shot = boxFrom(evs).players, line = new Map(g.players.map((p) => [p.id, p])), less = (x: number, y: number) => Math.max(0, x - y);
  const players = b.players.flatMap(([id, p]): [string, PlayerBase][] => {
    const l = line.get(id); if (!l) return [[id, p]];
    const gp = p.gp - 1; if (gp <= 0) return [];
    const t = shot.get(id), z = (k: "three" | "rim" | "mid" | "ft") => { const m = less(p[k].m, t?.[k].m ?? 0); return { m, a: Math.max(m, less(p[k].a, t?.[k].a ?? 0)) }; };
    return [[id, { three: z("three"), rim: z("rim"), mid: z("mid"), ft: z("ft"), ppg: less(p.ppg * p.gp, l.pts) / gp, mpg: less(p.mpg * p.gp, l.min) / gp, gp }]];
  });
  const teams = b.teams.flatMap(([id, t]): [string, TeamBase][] => {
    const s = id === g.home.id ? "home" : id === g.away.id ? "away" : null, x = s && g.teams?.[s]; if (!x) return [[id, t]];
    const gp = t.gp - 1; return gp <= 0 ? [] : [[id, { to: less(t.to * t.gp, x.to) / gp, fta: less(t.fta * t.gp, x.fta) / gp, gp }]];
  });
  return { ...b, usual: "without this game", players, teams };
}

/* ---------- storage ---------- */
export const REPORT_DDL = [`CREATE TABLE IF NOT EXISTS game_reports (event_id TEXT PRIMARY KEY, v INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL CHECK (status IN ('ok','failed')),
  night TEXT, season TEXT, phase TEXT, home TEXT, away TEXT, home_score INTEGER, away_score INTEGER,
  settled INTEGER NOT NULL DEFAULT 0, tries INTEGER NOT NULL DEFAULT 0, note TEXT, saved_at INTEGER NOT NULL, facts TEXT, inputs BLOB)`, // the two big columns go last, so lookups never read through them
  "CREATE INDEX IF NOT EXISTS game_reports_night ON game_reports(night)"];
const through = async (b: BodyInit, t: ReadableWritablePair<any, any>) => new Uint8Array(await new Response(new Response(b).body!.pipeThrough(t)).arrayBuffer());
export const zip = (x: unknown) => through(JSON.stringify(x), new CompressionStream("gzip"));
export const unzip = async (b: Uint8Array | number[]) => JSON.parse(new TextDecoder().decode(await through(new Uint8Array(b as any), new DecompressionStream("gzip"))));
/** Everything a game fact could come from; links, pictures, news, odds and ads are left behind. */
export function trim(j: any): any {
  const cut = (x: any): any => Array.isArray(x) ? x.map(cut) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).filter(([k]) => !/^(links?|logos?|headshot|uid|guid|\$ref|images?)$/.test(k)).map(([k, v]) => [k, cut(v)])) : x;
  return cut({ header: j.header, boxscore: j.boxscore, plays: j.plays, winprobability: j.winprobability, injuries: j.injuries, gameInfo: j.gameInfo });
}
const has = (r: GameReport) => [r.id, r.v, r.night, r.season, r.phase, r.home.abbr, r.away.abbr, r.home.score, r.away.score, JSON.stringify(r)];

/** Do the stored season averages already count this game? Compares how many games they hold with how many had been played before it. */
async function counted(env: Env, j: any, b: WhyBase): Promise<boolean> {
  const tip = new Date(comp(j).date), held = [...b.teams.values()].reduce((n, t) => n + t.gp, 0) / 2; // box scores are filed under the tip's UTC day
  const r = await env.STATS_DB!.prepare(`SELECT COUNT(DISTINCT CASE WHEN source_as_of < ?1 THEN split END) before, COUNT(DISTINCT CASE WHEN source_as_of = ?1 THEN split END) that FROM snapshots
    WHERE source = 'espn' AND dataset = 'boxscore' AND status = 'ok' AND phase = 'regular-season' AND season = ?2`).bind(tip.toISOString().slice(0, 10), seasonOf(tip)).first<{ before: number; that: number }>();
  const before = r?.before ?? 0; if (before > 100 && b.teams.size !== 30) throw new Error(`season averages for ${b.teams.size} of 30 teams`); // fine in the first days of a season, a fault after that
  return held > before + 0.5 * Math.max(1, r?.that ?? 0);
}

/** Adds the shot model once it is on. Beliefs are kept from the first save, before they had learned from this game; the stats job's own score replaces the live one as soon as it is there. */
async function withShots(env: Env, id: string, j: any, base: Base): Promise<Base> {
  if (!SHOT_MODEL || !env.STATS_DB) return base;
  // games saved before Dec 28 2026 hold the older model's totals and score, which say nothing here
  const had = base.shots && "known" in base.shots ? base.shots : undefined, final = (await finalLuck(env.STATS_DB, id)) ?? had?.final ?? null, known = had?.known ?? (final ? null : (await shotBase(env.STATS_DB, j))?.known ?? null);
  return { ...base, shots: known || final ? { known, final } : undefined };
}
/** ESPN's list of games calls one over a few minutes before the game's own data does (3 of 15 games, Dec 30 and 31 2026). */
const PLAYING = "ESPN still has it in progress";
/** Safe to run twice. A second save keeps the season averages of the first, so a correction from ESPN can't move "usual". */
export async function saveReport(env: Env, id: string, now = new Date(), fetcher: typeof fetch = fetch): Promise<GameReport> {
  const old = await env.DB.prepare("SELECT inputs FROM game_reports WHERE event_id = ? AND status = 'ok'").bind(id).first<{ inputs: number[] }>();
  const j = trim(await espnJson(`${ESPN}/summary?event=${encodeURIComponent(id)}`, fetcher, now.getTime()));
  const is = comp(j)?.status?.type; if (!is?.completed) throw new Error(is?.state === "in" ? PLAYING : "not final");
  const tip = new Date(comp(j).date); let base: Base;
  if (old) base = ((await unzip(old.inputs)) as Inputs).base;
  else {
    const b = await baselines(env.STATS_DB, idsIn(j), seasonOf(tip)), inside = await counted(env, j, b.why);
    base = { asOf: b.asOf, usual: "before", players: [...b.why.players], teams: [...b.why.teams], league: b.why.league };
    if (PHASE[j.header?.season?.type] === "regular" && inside) base = without(base, j);
  }
  base = await withShots(env, id, j, base);
  const r = buildReport({ espn: j, base }, now.getTime()); if (r.id !== id) throw new Error(`asked for ${id}, got ${r.id}`);
  const settled = now.getTime() - tip.getTime() > 6 * 3600_000 ? 1 : 0; // ESPN corrects box scores in the first hours
  await env.DB.prepare(`INSERT INTO game_reports (event_id, v, night, season, phase, home, away, home_score, away_score, facts, status, inputs, settled, tries, saved_at) VALUES (?,?,?,?,?,?,?,?,?,?,'ok',?,?,1,?)
    ON CONFLICT(event_id) DO UPDATE SET v=excluded.v, night=excluded.night, season=excluded.season, phase=excluded.phase, home=excluded.home, away=excluded.away, home_score=excluded.home_score, away_score=excluded.away_score,
      facts=excluded.facts, status='ok', inputs=excluded.inputs, settled=excluded.settled, tries=game_reports.tries+1, note=NULL, saved_at=excluded.saved_at`)
    .bind(...has(r), await zip({ espn: j, base } satisfies Inputs), settled, Math.floor(now.getTime() / 1000)).run();
  return r;
}

const MAX_TRIES = 6, PER_RUN = 8;
/** Cron: every 5 minutes. Tonight's finals first, then corrections, then games saved by an older version, then finished games nobody saved. */
export async function reportTick(env: Env, now = new Date(), fetcher: typeof fetch = fetch): Promise<{ saved: string[]; reworked: string[]; failed: string[] } | null> {
  if (now.getUTCMinutes() % 5 || !env.STATS_DB) return null;
  for (const q of REPORT_DDL) await env.DB.prepare(q).run();
  const t = Math.floor(now.getTime() / 1000), out = { saved: [] as string[], reworked: [] as string[], failed: [] as string[] };
  const known = new Map((await env.DB.prepare("SELECT event_id, status, settled, tries, saved_at FROM game_reports").all<{ event_id: string; status: string; settled: number; tries: number; saved_at: number }>()).results.map((r) => [r.event_id, r]));
  const open = (id: string) => { const k = known.get(id); return !k || (k.status === "failed" && k.tries < MAX_TRIES && t - k.saved_at > 1800); };
  const tonight = await espnJson(`${ESPN}/scoreboard?dates=${nightOf(now)}`, fetcher, now.getTime()).then((s) => parseScoreboard(s).filter((g) => g.state === "post").map((g) => g.id)).catch(() => [] as string[]);
  const due = tonight.filter(open);
  for (const [id, k] of known) if (k.status === "ok" && !k.settled && k.tries < MAX_TRIES && t - k.saved_at > 3 * 3600) due.push(id);
  if (due.length < PER_RUN) due.push(...(await env.STATS_DB.prepare("SELECT split id, MAX(source_as_of) d FROM snapshots WHERE source = 'espn' AND dataset = 'boxscore' AND status = 'ok' AND phase <> 'preseason' GROUP BY split ORDER BY d DESC, id DESC").all<{ id: string }>()).results.map((r) => r.id).filter(open));
  for (const id of [...new Set(due)].slice(0, PER_RUN)) {
    try { await saveReport(env, id, now, fetcher); out.saved.push(id); } catch (e) {
      const note = String((e as Error).message).slice(0, 200);
      if (note === PLAYING && tonight.includes(id)) { console.warn("game report waits:", id, note); continue; } // asked again in 5 minutes, not in half an hour
      console.error("game report not saved:", e); out.failed.push(`${id}: ${note}`);
      await env.DB.prepare("INSERT INTO game_reports (event_id, status, tries, note, saved_at) VALUES (?, 'failed', 1, ?, ?) ON CONFLICT(event_id) DO UPDATE SET tries = tries + 1, note = excluded.note, saved_at = excluded.saved_at").bind(id, note, t).run(); // a failed correction leaves the good report in place
    }
  }
  for (const r of (await env.DB.prepare("SELECT event_id id, inputs, saved_at FROM game_reports WHERE status = 'ok' AND v <> ? ORDER BY v, night DESC LIMIT ?").bind(REPORT_V, 6 * PER_RUN).all<{ id: string; inputs: number[]; saved_at: number }>()).results) {
    try {
      const [, v, night, season, phase, home, away, hs, as, facts] = has(buildReport(await unzip(r.inputs).then(async (x: Inputs) => ({ ...x, base: await withShots(env, r.id, x.espn, x.base) })), r.saved_at * 1000));
      await env.DB.prepare("UPDATE game_reports SET v=?, night=?, season=?, phase=?, home=?, away=?, home_score=?, away_score=?, facts=?, note=NULL WHERE event_id=?").bind(v, night, season, phase, home, away, hs, as, facts, r.id).run(); out.reworked.push(r.id);
    } catch (e) { console.error("game report not reworked:", e); out.failed.push(`${r.id}: ${(e as Error).message}`); await env.DB.prepare("UPDATE game_reports SET note = ? WHERE event_id = ?").bind(`rework: ${(e as Error).message}`.slice(0, 200), r.id).run(); }
  }
  return out;
}

/* ---------- reading ---------- */
/** A finished game's report by ESPN event id, or null when it isn't saved (yet). */
export async function readReport(env: Env, id: string): Promise<GameReport | null> {
  const off = luckOff(env), r = await env.DB.prepare("SELECT facts FROM game_reports WHERE event_id = ? AND status = 'ok'").bind(id).first<{ facts: string }>();
  return r ? (await luckSwitch(env, [JSON.parse(r.facts) as GameReport], off))[0] : null;
}
/** Saved reports, newest first. `teams` are ESPN abbreviations (NY, GS, SA); two of them means the games between those two. `night` is the ET date, YYYY-MM-DD. */
export async function findReports(env: Env, q: { teams?: string[]; night?: string; since?: string; limit?: number }): Promise<GameReport[]> {
  const w = ["status = 'ok'"], b: unknown[] = [];
  for (const t of q.teams ?? []) { w.push("? IN (home, away)"); b.push(t); }
  if (q.night) { w.push("night = ?"); b.push(q.night); }
  if (q.since) { w.push("night >= ?"); b.push(q.since); }
  const r = await env.DB.prepare(`SELECT facts FROM game_reports WHERE ${w.join(" AND ")} ORDER BY night DESC, event_id DESC LIMIT ?`).bind(...b, q.limit ?? 5).all<{ facts: string }>();
  return luckSwitch(env, r.results.map((x) => JSON.parse(x.facts) as GameReport));
}
