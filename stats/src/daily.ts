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

interface Job { id: string; source: string; dataset: string; split?: string; hourUtc: number; run: () => Promise<{ ok?: boolean; error?: string }> }

/** The daily jobs. Each is skipped when it already has an ok snapshot in its window, and re-run (up to MAX_ATTEMPTS) when it does not. */
export function jobs(env: Env, getJson: J, getText: T): Job[] {
  const season = currentSeason();
  return [
    { id: "espn_rosters", source: "espn", dataset: "rosters", hourUtc: 10, run: () => runEspn(env) },
    { id: "pbp_players", source: "pbpstats", dataset: "totals", split: "player", hourUtc: 10, run: () => runPbpPlayers(env, getJson, { season, seasonType: "Regular Season", gapMs: 2000 }) },
    { id: "darko", source: "darko", dataset: "dpm", hourUtc: 10, run: () => runDarko(env, getText, season) },
    { id: "epm", source: "dunksandthrees", dataset: "epm", hourUtc: 10, run: () => runEpm(env, getText, season) },
    { id: "pbp_teams", source: "pbpstats", dataset: "team_totals", split: "team", hourUtc: 10, run: () => runPbpTeams(env, getJson, { season, seasonType: "Regular Season" }) },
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
  for (const j of jobs(env, getJson, getText)) {
    const st = await jobState(env.DB, j, now);
    if (st.ok > 0) { out[j.id] = "ok already"; continue; }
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
