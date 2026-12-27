import { ESPN } from "./espn";

/** One play. Order is ESPN's. x/y are ESPN court feet, null when the play has no spot. wp = home win chance after the play, 0-1000. */
export interface Play {
  id: string; type: string; team: string | null; period: number; clock: string; home: number; away: number;
  scoring: boolean; pts: number; shot: boolean; att: number;
  /** ESPN athlete ids. Substitution: [in, out]. Made shot: [shooter, assister]. */
  who: string[]; x: number | null; y: number | null; text: string; wp: number | null;
}
export interface GameTeam { id: string; abbr: string; home: boolean; score: number; line: number[] }
export interface GamePlayer { id: string; name: string; team: string; starter: boolean }
export interface GamePlays { v: 1; event_id: string; tip: string | null; season: string | null; phase: string | null; teams: GameTeam[]; players: GamePlayer[]; plays: Play[] }

const COLS = ["id", "type", "team", "period", "clock", "home", "away", "scoring", "pts", "shot", "att", "who", "x", "y", "text", "wp"] as const;
const PHASE: Record<number, string> = { 1: "preseason", 2: "regular-season", 3: "post-season", 5: "play-in-season" };

/** ESPN's play list in our shape. Works on a game still being played. */
export function playsOf(j: any): Play[] {
  const wp = new Map<string, number>((j.winprobability ?? []).map((w: any) => [String(w.playId), Math.round(w.homeWinPercentage * 1000)]));
  const spot = (n: any) => (typeof n === "number" && Math.abs(n) < 1000 ? n : null); // ESPN writes about -214748340 for "no spot"
  return (j?.plays ?? []).map((p: any) => ({
    id: String(p.id), type: String(p.type?.text ?? ""), team: p.team?.id ? String(p.team.id) : null, period: p.period?.number ?? 0, clock: String(p.clock?.displayValue ?? ""),
    home: p.homeScore ?? 0, away: p.awayScore ?? 0, scoring: !!p.scoringPlay, pts: p.scoreValue ?? 0, shot: !!p.shootingPlay, att: p.pointsAttempted ?? 0,
    who: (p.participants ?? []).map((x: any) => String(x.athlete?.id ?? "")), x: spot(p.coordinate?.x), y: spot(p.coordinate?.y), text: String(p.text ?? ""), wp: wp.get(String(p.id)) ?? null }));
}

/** ESPN summary -> the parts a game explanation needs. Throws when it is not a complete final game: a cut-off feed must never be stored as the whole game. */
export function parsePlays(j: any, eventId: string): { game: GamePlays; missing_pts: number } {
  const comp = j?.header?.competitions?.[0];
  if (!comp?.status?.type?.completed) throw new Error("contract: game not final");
  if (!Array.isArray(j.plays) || j.plays.length < 200) throw new Error("contract: only " + (j.plays?.length ?? 0) + " plays");
  const teams: GameTeam[] = (comp.competitors ?? []).map((c: any) => ({
    id: String(c.id ?? c.team?.id), abbr: String(c.team?.abbreviation ?? ""), home: c.homeAway === "home", score: parseInt(c.score),
    line: (c.linescores ?? []).map((l: any) => parseInt(l.displayValue ?? l.value)) }));
  const home = teams.find(t => t.home), away = teams.find(t => !t.home);
  if (teams.length !== 2 || !home || !away || !Number.isFinite(home.score) || !Number.isFinite(away.score)) throw new Error("contract: no final score");
  const plays = playsOf(j);
  const last = plays[plays.length - 1];
  if (last.home !== home.score || last.away !== away.score) throw new Error(`contract: plays end ${last.away}-${last.home}, final ${away.score}-${home.score}`);
  const players: GamePlayer[] = (j.boxscore?.players ?? []).flatMap((t: any) => (t.statistics?.[0]?.athletes ?? [])
    .filter((a: any) => a.athlete?.id && !a.didNotPlay).map((a: any) => ({ id: String(a.athlete.id), name: String(a.athlete.displayName ?? ""), team: String(t.team?.id), starter: !!a.starter })));
  const missing_pts = home.score + away.score - plays.reduce((s, p) => s + (p.scoring ? p.pts : 0), 0);
  return { missing_pts, game: { v: 1, event_id: eventId, tip: comp.date ?? null, season: null, phase: PHASE[j.header?.season?.type] ?? null, teams, players, plays } };
}

const pipe = async (b: BodyInit, t: ReadableWritablePair<any, any>) => new Uint8Array(await new Response(new Response(b).body!.pipeThrough(t)).arrayBuffer());
/** Plays go in as rows of values under one column list, which keeps the row near 10 KB. */
export function pack(g: GamePlays): Promise<Uint8Array> {
  return pipe(JSON.stringify({ ...g, cols: COLS, plays: g.plays.map(p => COLS.map(c => p[c])) }), new CompressionStream("gzip"));
}
/** D1 hands a BLOB back as an array of byte values. */
export async function unpack(data: Uint8Array | number[]): Promise<GamePlays> {
  const { cols, ...g } = JSON.parse(new TextDecoder().decode(await pipe(new Uint8Array(data as any), new DecompressionStream("gzip"))));
  return { ...g, plays: g.plays.map((r: any[]) => Object.fromEntries(cols.map((c: string, i: number) => [c, r[i]]))) };
}
export async function readPlays(db: D1Database, eventId: string): Promise<GamePlays | null> {
  const r = await db.prepare("SELECT data FROM game_plays WHERE event_id=? AND status='ok'").bind(eventId).first<{ data: number[] }>();
  return r ? unpack(r.data) : null;
}

export async function savePlays(db: D1Database, game: GamePlays, missing_pts: number, now: string) {
  const h = game.teams.find(t => t.home)!, a = game.teams.find(t => !t.home)!;
  await db.prepare(`INSERT INTO game_plays(event_id,season,phase,tip_utc,home_espn_id,away_espn_id,home_score,away_score,n_plays,missing_pts,data,status,tries,fetched_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,'ok',1,?)
    ON CONFLICT(event_id) DO UPDATE SET season=excluded.season,phase=excluded.phase,tip_utc=excluded.tip_utc,home_espn_id=excluded.home_espn_id,away_espn_id=excluded.away_espn_id,home_score=excluded.home_score,away_score=excluded.away_score,
      n_plays=excluded.n_plays,missing_pts=excluded.missing_pts,data=excluded.data,status='ok',tries=game_plays.tries+1,note=NULL,fetched_at=excluded.fetched_at`)
    .bind(game.event_id, game.season, game.phase, game.tip, h.id, a.id, h.score, a.score, game.plays.length, missing_pts, await pack(game), now).run();
}

export const MAX_TRIES = 6;
/** Save plays for games whose final box score is stored, newest first, at most `max` per call. Idempotent. Also re-asks failed games (up to MAX_TRIES),
 *  and asks once more, a day later, for a game whose feed left points out. A failed re-ask never replaces plays already saved. */
export async function fillPlays(env: { DB: D1Database }, getJson: (u: string) => Promise<any>, max = 15, now = new Date().toISOString()) {
  const db = env.DB, dayAgo = new Date(Date.parse(now) - 20 * 3600_000).toISOString();
  const due = (await db.prepare(`SELECT s.split id, MAX(s.season) season, MAX(s.phase) phase, MAX(g.status) had FROM snapshots s LEFT JOIN game_plays g ON g.event_id=s.split
    WHERE s.source='espn' AND s.dataset='boxscore' AND s.status='ok'
      AND (g.event_id IS NULL OR (g.status='rejected' AND g.tries<?) OR (g.status='ok' AND g.missing_pts!=0 AND g.tries<2 AND g.fetched_at<?))
    GROUP BY s.split ORDER BY (g.event_id IS NOT NULL), MAX(s.source_as_of) DESC, s.split DESC LIMIT ?`).bind(MAX_TRIES, dayAgo, max).all<{ id: string; season: string | null; phase: string | null; had: string | null }>()).results;
  const saved: string[] = [], failed: string[] = [];
  for (const d of due) {
    try {
      const { game, missing_pts } = parsePlays(await getJson(ESPN + "/summary?event=" + d.id), d.id);
      game.season = d.season; game.phase = d.phase ?? game.phase;
      await savePlays(db, game, missing_pts, now);
      saved.push(d.id);
    } catch (e: any) {
      const note = String(e.message).slice(0, 300);
      await db.prepare(`INSERT INTO game_plays(event_id,season,phase,status,tries,note,fetched_at) VALUES(?,?,?,'rejected',1,?,?)
        ON CONFLICT(event_id) DO UPDATE SET tries=game_plays.tries+1,note=excluded.note,fetched_at=excluded.fetched_at`).bind(d.id, d.season, d.phase, note, now).run();
      failed.push(d.id + ": " + note);
    }
  }
  return { saved: saved.length, failed, ...(await playsStatus(db)) };
}

/** Every finished game we hold a box score for, split by whether its plays are saved. */
export async function playsStatus(db: D1Database) {
  return (await db.prepare(`SELECT COUNT(*) games, SUM(g.status='ok') with_plays, SUM(g.event_id IS NULL) waiting, SUM(g.status='rejected') rejected, SUM(g.status='ok' AND g.missing_pts!=0) with_missing_points
    FROM (SELECT DISTINCT split FROM snapshots WHERE source='espn' AND dataset='boxscore' AND status='ok') s LEFT JOIN game_plays g ON g.event_id=s.split`)
    .first<{ games: number; with_plays: number; waiting: number; rejected: number; with_missing_points: number }>())!;
}
