/**
 * Where each of the 30 teams ranks, saved for the Stats tab (src/statspage.ts) and the team pages. Daston, Dec 27 2026, after turning down three versions full of season lines: "make it the simplest thing that achieves that job".
 * How good is each team really? All thirty in order. Its places on offense and defense, and the points per 100 possessions behind them, are the brief's and chat's own (leagueOf):
 * the map is drawn from the points, because a map of places put teams where they aren't (his words, Dec 28 2026: "The graph isn't even proportionally correct").
 * The rating is `asPlayed` from src/teamrating.ts. Worked out ahead of time by the cron and kept in kb_report, so nobody waits. $0: database reads.
 */
import { leagueOf } from "./briefdata";
import { EARLY_V } from "./gamereport";
import type { Env } from "./ingest";
import { seasonOf } from "./live";
import { nick } from "./rows";
import { teamRatings } from "./teamrating";

/** Raise when what is saved, or how it is worked out, changes. */
const RANK_V = 2, KEY = "rankings:latest", DAY = 86400_000;
/** Games every team needs before a ranking means anything. */
const MIN_GAMES = 10;
/** What is worth a note: this many places between the ranking and the record, or this many points a game gained or lost in four weeks. */
const PLACES = 5, MOVED = 3, WEEKS = 4;
/** Neighbors closer than this many points can't be told apart: one rating is good to about 2 points either way. A stretch of at least MIN_TIED of them gets a line. */
const CLOSE = 0.8, MIN_TIED = 5;

export interface RankedTeam { name: string; record: string; place: number; /** place by wins and losses */ byRecord: number; /** points a game against an average team */ rating: number; /** change over four weeks, null when it is too early to say */ moved: number | null; abbr: string; color: string; /** places on offense and defense, null when the season numbers couldn't be read */ off: number | null; def: number | null; /** points scored and allowed per 100 possessions, the numbers behind those two places */ o?: number | null; d?: number | null }
export interface Rankings { v: number; sig: string; at: string; season: string; /** last night counted */ through: string; /** the night `moved` compares with */ since: string | null; /** the morning the offense and defense places were read: they count games through the night before */ statsAsOf: string | null; /** empty until every team has played enough */ teams: RankedTeam[] }

export const ord = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th");
export const day = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const qOf = (db: D1Database) => async (sql: string, binds: unknown[] = []) => (await db.prepare(sql).bind(...binds).all<any>()).results;
const share = (record: string) => { const [w, l] = record.split("-").map(Number); return w / (w + l || 1); };

/** Places by win percentage; equal records share one. */
export const placed = (teams: { record: string }[]): number[] => teams.map((t) => 1 + teams.filter((u) => share(u.record) > share(t.record) + 1e-9).length);

/** The longest run of places where no team is clearly ahead of the next. */
export function tiedStretch(teams: RankedTeam[]): { from: number; to: number } | null {
  let best: [number, number] = [0, 0], s = 0;
  teams.forEach((t, i) => { if (i && teams[i - 1].rating - t.rating >= CLOSE) s = i; if (i - s > best[1] - best[0]) best = [s, i]; });
  return best[1] - best[0] + 1 >= MIN_TIED ? { from: best[0] + 1, to: best[1] + 1 } : null;
}
export function notesOf(t: RankedTeam, since: string | null): string[] {
  const out: string[] = [];
  if (Math.abs(t.byRecord - t.place) >= PLACES) out.push(`${ord(t.byRecord)} by record`);
  if (since && t.moved !== null && Math.abs(t.moved) >= MOVED) out.push(`${Math.round(Math.abs(t.moved))} points a game ${t.moved > 0 ? "better" : "worse"} since ${day(since)}`);
  return out;
}

/** What the saved ranking was made from; when this changes, it is made again. */
const signature = async (env: Env, season: string) => {
  const r = await env.DB.prepare("SELECT COUNT(*) n, MAX(saved_at) at, MAX(night) night, SUM(v < ?2) old FROM game_reports WHERE status='ok' AND season=?1 AND phase='regular'").bind(season, EARLY_V).first<{ n: number; at: number | null; night: string | null; old: number | null }>();
  const s = await env.STATS_DB!.prepare("SELECT MAX(snapshot_id) id FROM snapshots WHERE source='pbpstats' AND dataset='team_totals' AND season=? AND status='ok'").bind(season).first<{ id: number | null }>();
  return { sig: `${RANK_V}:${season}:${r?.n ?? 0}:${r?.at ?? 0}:${r?.old ?? 0}:${s?.id ?? 0}`, night: r?.night ?? null, mixed: (r?.old ?? 0) > (r?.n ?? 0) / 20 };
};

export async function buildRankings(env: Env, season: string, sig: string, through: string, now: Date): Promise<Rankings> {
  const qs = qOf(env.STATS_DB!), qk = qOf(env.DB), then = new Date(Date.parse(through) - WEEKS * 7 * DAY).toISOString().slice(0, 10);
  const [cur, old, rows, ids, L] = await Promise.all([teamRatings(qs, qk, season), teamRatings(qs, qk, season, then),
    // ESPN's own record after each team's last game. It sends none for the Cup final, which doesn't count in the standings, so that game is passed over.
    qk(`SELECT abbr, short, color, record, MAX(night) night FROM (SELECT home abbr, night, json_extract(facts,'$.home.color') color, json_extract(facts,'$.home.short') short, json_extract(facts,'$.home.record') record FROM game_reports WHERE status='ok' AND season=?1 AND phase='regular'
      UNION ALL SELECT away, night, json_extract(facts,'$.away.color'), json_extract(facts,'$.away.short'), json_extract(facts,'$.away.record') FROM game_reports WHERE status='ok' AND season=?1 AND phase='regular') WHERE record <> '' GROUP BY abbr`, [season]),
    qs("SELECT espn_id id, abbr FROM teams"),
    leagueOf(env, now).catch((e) => { console.warn("rankings: no offense and defense places:", e); return null; })]); // the list still goes out, and the next run tries again
  const idOf = new Map(ids.map((t) => [t.abbr as string, String(t.id)])), full = (r: typeof cur) => r.teams.size === 30 && [...r.teams.values()].every((t) => t.games >= MIN_GAMES), since = full(old) ? then : null;
  const base = { v: RANK_V, sig: L ? sig : "", statsAsOf: L?.asOf.slice(0, 10) ?? null, at: now.toISOString(), season, through, since };
  if (!full(cur)) return { ...base, teams: [] };
  const list = rows.map((r) => ({ name: nick({ short: r.short }), record: r.record as string, abbr: r.abbr as string, color: r.color as string, id: idOf.get(r.abbr)! })).sort((a, b) => cur.teams.get(b.id)!.asPlayed - cur.teams.get(a.id)!.asPlayed);
  if (list.length !== 30) throw new Error(`rankings: records for ${list.length} teams, not 30`);
  const by = placed(list), r2 = (x: number) => Math.round(x * 100) / 100;
  return { ...base, teams: list.map((t, i) => { const now = cur.teams.get(t.id)!.asPlayed, lt = L?.teams.find((x) => x.espn === t.id), k = lt?.rank; return { abbr: t.abbr, color: t.color, off: k?.off ?? null, def: k?.def ?? null, o: lt ? r2(lt.v.off) : null, d: lt ? r2(lt.v.def) : null, name: t.name, record: t.record, place: i + 1, byRecord: by[i], rating: r2(now), moved: since ? r2(now - old.teams.get(t.id)!.asPlayed) : null }; }) };
}

const saved = async (env: Env): Promise<Rankings | null> => { const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(); return r ? JSON.parse(r.value) : null; };

/** Cron, every ten minutes: works the ranking out again when a game has been added or reworked. Waits while over 5% of the saved games don't say yet when they were decided early: half with that rule, half without isn't a fair ranking. Any other new report version changes no margin, so it doesn't wait for one. */
export async function rankTick(env: Env, now = new Date()): Promise<boolean> {
  if (now.getUTCMinutes() % 10 !== 7 || !env.STATS_DB) return false;
  const season = seasonOf(now), { sig, night, mixed } = await signature(env, season);
  if (!night || mixed || (await saved(env))?.sig === sig) return false;
  const r = await buildRankings(env, season, sig, night, now);
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify(r)).run();
  return true;
}

/** `behind`: a game that ended over two hours ago isn't counted, so something has stopped. */
export async function readRankings(env: Env, now = new Date()): Promise<(Rankings & { behind: boolean }) | null> {
  const r = await saved(env); if (!r || r.season !== seasonOf(now)) return null;
  const late = await env.DB.prepare("SELECT 1 x FROM game_reports WHERE status='ok' AND season=? AND phase='regular' AND night > ? AND saved_at < ? LIMIT 1").bind(r.season, r.through, Math.floor(+now / 1000) - 7200).first();
  return { ...r, behind: !!late };
}
