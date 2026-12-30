/** Data freshness per source, read from the snapshot log. One row per feed: when we last fetched it OK, what date the data runs through, whether the latest try failed.
 *  Thresholds are the feed's own cadence plus slack (daily feeds 30 h, injuries and rosters 14 h, though both are read hourly from 7 AM to midnight ET). Never repaired by guessing: a stale feed says so. */
export interface Feed { id: string; label: string; source: string; dataset: string; split?: string; maxAgeH: number; maxLagDays?: number }
export const FEEDS: Feed[] = [
  { id: "espn_rosters", label: "ESPN rosters/teams", source: "espn", dataset: "rosters", maxAgeH: 14 },
  { id: "espn_injuries", label: "ESPN injuries", source: "espn", dataset: "injuries", maxAgeH: 14 },
  { id: "espn_boxscore", label: "ESPN final box scores", source: "espn", dataset: "boxscore", maxAgeH: 40 },
  { id: "pbp_players", label: "PBPStats player totals", source: "pbpstats", dataset: "totals", split: "player", maxAgeH: 30 },
  { id: "pbp_teams", label: "PBPStats team totals", source: "pbpstats", dataset: "team_totals", split: "team", maxAgeH: 30 },
  { id: "pbp_lineups", label: "PBPStats lineups", source: "pbpstats", dataset: "lineups", maxAgeH: 30 },
  { id: "darko", label: "DARKO DPM", source: "darko", dataset: "dpm", maxAgeH: 30, maxLagDays: 4 },
  { id: "epm", label: "Dunks & Threes EPM", source: "dunksandthrees", dataset: "epm", maxAgeH: 30, maxLagDays: 4 },
];

export interface FeedStatus { id: string; label: string; status: "fresh" | "stale" | "failing" | "never"; last_ok: string | null; age_hours: number | null; data_through: string | null; last_try_failed: string | null; failed_tries_since_ok: number; note?: string }

export async function freshness(db: D1Database, now = new Date()): Promise<{ as_of: string; feeds: FeedStatus[]; stale: string[]; minutes_check: unknown }> {
  const feeds: FeedStatus[] = [];
  for (const f of FEEDS) {
    const b = [f.source, f.dataset, f.split ?? null, f.split ?? null] as const;
    // box scores only get a snapshot when a game finishes, so an off-day would look stale: the box_days ledger (a closed scoreboard check) is the real heartbeat
    const ok = f.id === "espn_boxscore"
      ? await db.prepare("SELECT checked_at fetched_at, day source_as_of FROM box_days ORDER BY checked_at DESC LIMIT 1").first<{ fetched_at: string; source_as_of: string | null }>().catch(() => null)
        ?? await db.prepare("SELECT fetched_at, source_as_of FROM snapshots WHERE source='espn' AND dataset='boxscore' AND status='ok' ORDER BY fetched_at DESC LIMIT 1").first<{ fetched_at: string; source_as_of: string | null }>()
      : await db.prepare("SELECT fetched_at, source_as_of FROM snapshots WHERE source=? AND dataset=? AND (? IS NULL OR split=?) AND status='ok' ORDER BY fetched_at DESC LIMIT 1").bind(...b).first<{ fetched_at: string; source_as_of: string | null }>();
    const bad = await db.prepare("SELECT fetched_at, note FROM snapshots WHERE source=? AND dataset=? AND (? IS NULL OR split=?) AND status!='ok' AND fetched_at>? ORDER BY fetched_at DESC LIMIT 1").bind(...b, ok?.fetched_at ?? "").first<{ fetched_at: string; note: string | null }>();
    const nBad = bad ? ((await db.prepare("SELECT COUNT(*) n FROM snapshots WHERE source=? AND dataset=? AND (? IS NULL OR split=?) AND status!='ok' AND fetched_at>?").bind(...b, ok?.fetched_at ?? "").first<{ n: number }>())?.n ?? 0) : 0;
    if (!ok) { feeds.push({ id: f.id, label: f.label, status: "never", last_ok: null, age_hours: null, data_through: null, last_try_failed: bad?.fetched_at ?? null, failed_tries_since_ok: nBad, note: bad?.note ?? undefined }); continue; }
    const age = Math.round((now.getTime() - new Date(ok.fetched_at).getTime()) / 360000) / 10;
    const through = f.id === "espn_boxscore" ? ok.source_as_of?.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3") ?? null : f.dataset === "totals" || f.dataset === "team_totals" || f.dataset === "lineups" ? null : ok.source_as_of; // PBPStats as_of is the fetch date, not a data date
    const lag = through && f.maxLagDays != null ? (now.getTime() - new Date(through).getTime()) / 86400000 : 0;
    const stale = age > f.maxAgeH || lag > f.maxLagDays!;
    feeds.push({ id: f.id, label: f.label, status: bad && stale ? "failing" : stale ? "stale" : "fresh", last_ok: ok.fetched_at, age_hours: age, data_through: through,
      last_try_failed: bad?.fetched_at ?? null, failed_tries_since_ok: nBad, ...(bad ? { note: String(bad.note ?? "").slice(0, 160) } : lag > (f.maxLagDays ?? 99) ? { note: `data runs through ${through}` } : {}) });
  }
  const mc = await db.prepare("SELECT season, phase, run_at, n_compared, n_off, n_gp_mismatch, status, detail FROM source_checks WHERE check_name='minutes_espn_vs_pbpstats' ORDER BY run_at DESC LIMIT 1").first<any>().catch(() => null);
  const d = mc ? JSON.parse(mc.detail) : null;
  return { as_of: now.toISOString(), feeds, stale: feeds.filter(x => x.status !== "fresh").map(x => `${x.label}: ${x.status}`),
    minutes_check: mc ? { status: mc.status, compared: mc.n_compared, off: mc.n_off, game_count_mismatch: mc.n_gp_mismatch, run_at: mc.run_at, worst: d.worst?.slice(0, 3), note: d.note } : null };
}
