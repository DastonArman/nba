/** ESPN-vs-PBPStats minutes cross-check. ESPN box scores (summed per player) against PBPStats season totals, two independent sources of the same thing.
 *  Rules: compare only players whose game counts match (a lagging source is a different problem than wrong minutes); tolerance covers ESPN's per-game whole-minute rounding.
 *  Nothing here edits stat data: it records status per player and a summary, so a bad number is flagged, never repaired by guessing. */
export const CHECK = "minutes_espn_vs_pbpstats";
export const tol = (gp: number) => 1 + 0.9 * Math.sqrt(gp); // rounding error per game is uniform +-0.5 min (sd 0.29); 3 sd of the sum + 1 min slack
const ESPN_PHASE: Record<string, string> = { regular: "regular-season", playoffs: "post-season" };

export async function crossCheckMinutes(db: D1Database, season: string, phase: "regular" | "playoffs" = "regular", now = new Date().toISOString(), force = false, minCompared = 50) {
  const pb = await db.prepare("SELECT snapshot_id, source_as_of FROM snapshots WHERE source='pbpstats' AND dataset='totals' AND split='player' AND season=? AND phase=? AND status='ok' ORDER BY snapshot_id DESC LIMIT 1").bind(season, phase).first<{ snapshot_id: number; source_as_of: string }>();
  if (!pb) return { ok: false as const, error: "no PBPStats totals snapshot for " + season + " " + phase };
  const eg = await db.prepare("SELECT COUNT(*) n, MIN(source_as_of) mn, MAX(source_as_of) mx FROM snapshots WHERE source='espn' AND dataset='boxscore' AND status='ok' AND season=? AND phase=?").bind(season, ESPN_PHASE[phase]).first<{ n: number; mn: string; mx: string }>();
  if (!eg || !eg.n) return { ok: false as const, error: "no ESPN box scores stored for " + season + " " + phase };
  const sig = pb.snapshot_id + ":" + eg.n;
  const prev = await db.prepare("SELECT detail FROM source_checks WHERE check_name=? AND season=? AND phase=?").bind(CHECK, season, phase).first<{ detail: string }>();
  if (!force && prev && JSON.parse(prev.detail).sig === sig) return { ok: true as const, skipped: true as const };

  const espn = (await db.prepare(`SELECT r.entity_id pid, SUM(r.sample) min, COUNT(*) gp FROM stat_rows r JOIN snapshots s ON s.snapshot_id=r.snapshot_id
    WHERE s.source='espn' AND s.dataset='boxscore' AND s.status='ok' AND s.season=? AND s.phase=? AND r.sample IS NOT NULL GROUP BY r.entity_id`).bind(season, ESPN_PHASE[phase]).all<{ pid: number; min: number; gp: number }>()).results;
  const pbp = new Map((await db.prepare("SELECT entity_id, vals FROM stat_latest WHERE source='pbpstats' AND dataset='totals' AND season=? AND phase=? AND split='player' AND entity_kind='player'").bind(season, phase).all<{ entity_id: number; vals: string }>()).results
    .map(r => { const v = JSON.parse(r.vals); return [r.entity_id, { min: Number(v.Minutes ?? 0), gp: Number(v.GamesPlayed ?? 0) }] as const; }));
  const names = new Map((await db.prepare("SELECT player_id, name FROM players").all<{ player_id: number; name: string }>()).results.map(r => [r.player_id, r.name]));
  const rows: { pid: number; em: number; eg: number; pm: number; pg: number; diff: number; status: "ok" | "off" | "gp_mismatch" }[] = []; let onlyEspn = 0;
  for (const e of espn) {
    const p = pbp.get(e.pid); if (!p) { onlyEspn++; continue; }
    const diff = Math.round((p.min - e.min) * 10) / 10;
    rows.push({ pid: e.pid, em: Math.round(e.min * 10) / 10, eg: e.gp, pm: Math.round(p.min * 10) / 10, pg: p.gp, diff, status: e.gp !== p.gp ? "gp_mismatch" : Math.abs(diff) <= tol(e.gp) ? "ok" : "off" });
  }
  const n = (s: string) => rows.filter(r => r.status === s).length;
  const compared = n("ok") + n("off"), mism = n("gp_mismatch");
  // one-sided lag: PBPStats a game behind shows as ESPN GP = PBPStats GP + 1 for many players of the same teams
  const lag = rows.filter(r => r.status === "gp_mismatch" && r.eg === r.pg + 1).length;
  const offRate = compared ? n("off") / compared : 0;
  const status = compared < minCompared || mism > 0.25 * rows.length ? "incomplete" : offRate > 0.02 ? "warn" : "pass";
  const worst = rows.filter(r => r.status === "off").sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)).slice(0, 8).map(r => `${names.get(r.pid)}: PBPStats ${r.pm} vs ESPN ${r.em} min in ${r.eg} games (${r.diff > 0 ? "+" : ""}${r.diff})`);
  const detail = { sig, pbp_as_of: pb.source_as_of, espn_games: eg.n, espn_from: eg.mn, espn_through: eg.mx, only_in_espn: onlyEspn, pbp_one_game_behind: lag,
    note: status === "incomplete" ? "too many players with different game counts (box scores not fully backfilled, or PBPStats a day behind); no verdict on minutes yet" : undefined, worst };
  await db.prepare("DELETE FROM minutes_check WHERE season=? AND phase=?").bind(season, phase).run();
  const ins = rows.map(r => db.prepare("INSERT INTO minutes_check(season,phase,player_id,espn_min,espn_gp,pbp_min,pbp_gp,diff,status,checked_at) VALUES(?,?,?,?,?,?,?,?,?,?)").bind(season, phase, r.pid, r.em, r.eg, r.pm, r.pg, r.diff, r.status, now));
  for (let i = 0; i < ins.length; i += 50) await db.batch(ins.slice(i, i + 50));
  await db.prepare("INSERT INTO source_checks(check_name,season,phase,run_at,n_compared,n_ok,n_off,n_gp_mismatch,status,detail) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(check_name,season,phase) DO UPDATE SET run_at=excluded.run_at,n_compared=excluded.n_compared,n_ok=excluded.n_ok,n_off=excluded.n_off,n_gp_mismatch=excluded.n_gp_mismatch,status=excluded.status,detail=excluded.detail")
    .bind(CHECK, season, phase, now, compared, n("ok"), n("off"), mism, status, JSON.stringify(detail)).run();
  return { ok: true as const, status, compared, ok_n: n("ok"), off: n("off"), gp_mismatch: mism, ...detail };
}
