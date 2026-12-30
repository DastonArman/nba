import { runEspn, currentSeason, etDate, type Env } from "./index";
import { runPbpPlayers } from "./pbpstats";
import { runPbpTeams, runPbpLineups } from "./team";
import { runDarko } from "./darko";
import { runEpm } from "./epm";
import { fillBoxDays, runBoxscores } from "./boxscore";
import { crossCheckMinutes } from "./check";
import { fillPlays } from "./plays";
import { fillQuotes } from "./quotes";

type J = (u: string) => Promise<any>; type T = (u: string) => Promise<string>;
/** Most recent HH:00 UTC at or before now, as ISO. A daily job "ran today" if it has an ok snapshot at or after this. */
export function windowStart(now: Date, hourUtc: number): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hourUtc));
  if (d.getTime() > now.getTime()) d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString();
}
export const MAX_ATTEMPTS = 6; // failed snapshots per job per window before we stop asking the source

/**
 * Teams (or players) whose saved season totals miss a game that was already final when we last asked. PBPStats can answer "ok" with yesterday's numbers: on Dec 30 2026 the
 * 5:30 AM read brought nothing new and all nine games of the night before were missing from every page until the next morning, because one good answer a day was enough.
 */
export async function missing(db: D1Database, kind: "team" | "player", season: string, now: Date): Promise<number> {
  const ds = kind === "team" ? "team_totals" : "totals", day = new Date(now.getTime() - 36 * 3600_000).toISOString();
  const r = await db.prepare(`SELECT COUNT(DISTINCT r.entity_id) men FROM snapshots b JOIN stat_rows r ON r.snapshot_id = b.snapshot_id JOIN players p ON p.player_id = r.entity_id JOIN teams t ON t.espn_id = p.team_espn_id
    JOIN stat_latest l ON l.source = 'pbpstats' AND l.dataset = ?1 AND l.season = b.season AND l.phase = 'regular' AND l.split = ?2 AND l.entity_kind = ?2 AND l.entity_id = ${kind === "team" ? "t.team_id" : "r.entity_id"} JOIN snapshots s ON s.snapshot_id = l.snapshot_id
    WHERE b.source = 'espn' AND b.dataset = 'boxscore' AND b.status = 'ok' AND b.season = ?3 AND b.phase = 'regular-season' AND b.fetched_at > ?4 AND b.fetched_at > s.fetched_at AND r.sample > 0
      AND b.fetched_at < (SELECT MAX(fetched_at) FROM snapshots WHERE source = 'pbpstats' AND dataset = ?1 AND season = ?3 AND split = ?2 AND status = 'ok')
    GROUP BY t.team_id HAVING men >= 5`).bind(ds, kind, season, day).all<{ men: number }>(); // five men, so a trade the same night isn't read as a missing game
  return r.results.length;
}

interface Job { /** it answered, but without last night's games */ behind?: () => Promise<number>; id: string; source: string; dataset: string; split?: string; hourUtc: number; run: () => Promise<{ ok?: boolean; error?: string }> }

/** The daily jobs. Each is skipped when it already has an ok snapshot in its window (with last night's games in it, for the season totals), and re-run (up to MAX_ATTEMPTS) when it does not. */
export function jobs(env: Env, getJson: J, getText: T, now = new Date()): Job[] {
  const season = currentSeason(now);
  return [
    { id: "espn_rosters", source: "espn", dataset: "rosters", hourUtc: 10, run: () => runEspn(env) },
    { id: "pbp_players", source: "pbpstats", dataset: "totals", split: "player", hourUtc: 10, behind: () => missing(env.DB, "player", season, now), run: () => runPbpPlayers(env, getJson, { season, seasonType: "Regular Season", gapMs: 2000 }) },
    { id: "darko", source: "darko", dataset: "dpm", hourUtc: 10, run: () => runDarko(env, getText, season) },
    { id: "epm", source: "dunksandthrees", dataset: "epm", hourUtc: 10, run: () => runEpm(env, getText, season) },
    { id: "pbp_teams", source: "pbpstats", dataset: "team_totals", split: "team", hourUtc: 10, behind: () => missing(env.DB, "team", season, now), run: () => runPbpTeams(env, getJson, { season, seasonType: "Regular Season" }) },
    { id: "pbp_lineups", source: "pbpstats", dataset: "lineups", hourUtc: 22, run: () => runPbpLineups(env, getJson, { season, seasonType: "Regular Season", gapMs: 2000 }) },
  ];
}

export async function jobState(db: D1Database, j: Pick<Job, "source" | "dataset" | "split" | "hourUtc">, now: Date) {
  const since = windowStart(now, j.hourUtc);
  const q = async (status: string) => (await db.prepare(`SELECT COUNT(*) n FROM snapshots WHERE source=? AND dataset=? AND (? IS NULL OR split=?) AND status=? AND fetched_at>=?`).bind(j.source, j.dataset, j.split ?? null, j.split ?? null, status, since).first<{ n: number }>())?.n ?? 0;
  return { since, ok: await q("ok"), rejected: await q("rejected") };
}

/** Same-day retry: runs every scheduled hit except the 10:30 UTC daily run itself. Re-runs a daily job that has no ok snapshot in its window, then fills missing season box-score days
 *  and refreshes the minutes cross-check. Returns what it did, for logs and the /run/catchup route. */
export async function catchUp(env: Env, getJson: J, getText: T, now = new Date()) {
  const out: Record<string, unknown> = {};
  for (const j of jobs(env, getJson, getText, now)) {
    const st = await jobState(env.DB, j, now);
    const late = st.ok > 0 && st.ok < MAX_ATTEMPTS && j.behind ? await j.behind().catch((e) => { console.error("season totals, are games missing:", e); return 0; }) : 0;
    if (st.ok > 0 && !late) { out[j.id] = "ok already"; continue; }
    // the scheduled run happens at hourUtc:30; before that it is not late yet
    if (now.getTime() < new Date(st.since).getTime() + 30 * 60_000) { out[j.id] = "not due yet"; continue; }
    if (st.rejected >= MAX_ATTEMPTS) { out[j.id] = `gave up after ${st.rejected} failed tries this window`; continue; }
    try { out[j.id] = await j.run(); } catch (e: any) { out[j.id] = { ok: false, error: String(e.message) }; }
  }
  // box scores: last night's finals again (cheap, idempotent), then the season gap fill, then the cross-check
  const season = currentSeason(now); const startYear = +season.slice(0, 4);
  try { out.box_yesterday = await runBoxscores(env, getJson, etDate(-1, now.getTime()), now.toISOString()); } catch (e: any) { out.box_yesterday = { error: String(e.message) }; }
  try { out.box_fill = await fillBoxDays(env, getJson, startYear + "1001", etDate(-1, now.getTime()), 6, now.toISOString()); } catch (e: any) { out.box_fill = { error: String(e.message) }; }
  try { out.plays = await fillPlays(env, getJson, 15, now.toISOString()); } catch (e: any) { out.plays = { error: String(e.message) }; } // after the box scores: it saves plays for every stored final that has none
  try { out.quotes = await fillQuotes(env, getText, 25, now.toISOString()); } catch (e: any) { out.quotes = { error: String(e.message) }; } // after the plays: posts are matched to games whose plays are saved
  try { out.minutes_check = await crossCheckMinutes(env.DB, season, "regular", now.toISOString()); } catch (e: any) { out.minutes_check = { error: String(e.message) }; }
  return out;
}
