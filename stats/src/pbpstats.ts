import { normName, sha } from "./norm";

export const PBP = "https://api.pbpstats.com";
/** Headline subset kept per row (full payload has ~250 keys; storing all would blow the 500 MB db budget). */
export const KEEP = ["Minutes","GamesPlayed","PlusMinus","OffPoss","DefPoss","Points","OpponentPoints","FtPoints","FTA","FG2M","FG2A","FG3M","FG3A",
  "AtRimFGM","AtRimFGA","ShortMidRangeFGM","ShortMidRangeFGA","LongMidRangeFGM","LongMidRangeFGA","Corner3FGM","Corner3FGA","Arc3FGM","Arc3FGA",
  "Assists","AtRimAssists","Corner3Assists","Arc3Assists","AssistPoints","PtsAssisted2s","PtsUnassisted2s","PtsAssisted3s","PtsUnassisted3s",
  "Rebounds","OffRebounds","DefRebounds","Steals","Blocks","Turnovers","BadPassTurnovers","LostBallTurnovers","Fouls","FoulsDrawn","ShootingFouls",
  "FirstChancePoints","SecondChancePoints","Fg2aBlocked","Fg3aBlocked"];
const REQUIRED = ["Minutes", "GamesPlayed", "Points", "Assists", "Rebounds"];
const ABBR: Record<string, string> = { GS: "GSW", SA: "SAS", NY: "NYK", NO: "NOP", UTAH: "UTA", WSH: "WAS", PHO: "PHX", BRK: "BKN", CHO: "CHA" };
const ab = (s: string) => ABBR[s] ?? s;

export interface PbpRow { nba_id: string; team_nba_id: string; team_abbr: string; name: string; sample: number; vals: Record<string, number> }
export function parsePbp(j: any, kind: "Player" | "Team"): PbpRow[] {
  const rows = j?.multi_row_table_data;
  if (!Array.isArray(rows)) throw new Error("pbpstats: no multi_row_table_data");
  // PBPStats omits zero-valued count columns per row, so a missing key means 0. Schema drift is caught
  // at payload level: every REQUIRED column must appear as a number in at least one row.
  for (const k of REQUIRED) if (!rows.some((r: any) => typeof r[k] === "number")) throw new Error("pbpstats: required column " + k + " missing/non-numeric");
  const present = new Set<string>(); for (const r of rows) for (const k of KEEP) if (typeof r[k] === "number") present.add(k);
  return rows.map((r: any) => {
    const vals: Record<string, number> = {};
    for (const k of KEEP) if (present.has(k)) vals[k] = typeof r[k] === "number" ? r[k] : 0;
    return { nba_id: String(r.EntityId), team_nba_id: String(r.TeamId ?? ""), team_abbr: String(r.TeamAbbreviation ?? ""), name: String(r.Name ?? r.ShortName ?? ""), sample: typeof r.Minutes === "number" ? r.Minutes : 0, vals };
  });
}

/** historical: seasons before the live registry. Match by nba_id only (never bind a namesake by name); unknown ids become inactive players. */
/** The 500-row cut keeps the top players by minutes. Per-team fetches (TeamId=) return every player's stint with that team: add any player the base set lacks, summing stints (counts add). */
export function mergeTeamStints(base: PbpRow[], stints: PbpRow[][]): { rows: PbpRow[]; added: number } {
  const have = new Set(base.map(r => r.nba_id)); const extra = new Map<string, PbpRow>();
  for (const st of stints) for (const r of st) {
    if (have.has(r.nba_id)) continue;
    const e = extra.get(r.nba_id);
    if (!e) { extra.set(r.nba_id, { ...r, vals: { ...r.vals } }); continue; }
    for (const [k, v] of Object.entries(r.vals)) e.vals[k] = (e.vals[k] ?? 0) + v;
    if (r.sample > e.sample - r.sample) { e.team_abbr = r.team_abbr; e.team_nba_id = r.team_nba_id; }
    e.sample += r.sample;
  }
  return { rows: [...base, ...extra.values()], added: extra.size };
}

export interface PbpOpts { season: string; seasonType: "Regular Season" | "Playoffs"; createInactive?: boolean; historical?: boolean; /** wait between per-team fetches (ms) */ gapMs?: number }
/** PBPStats returned exactly this many player rows for past seasons Dec 9 (real seasons have 550+), so a count of exactly 500 is treated as a truncated payload. */
export const CAP_SUSPECT = 500;
export const phaseOf = (t: string) => (t === "Playoffs" ? "playoffs" : "regular");

/** Resolve PBPStats players to registry ids: nba_id first, then unique normalized name (team breaks ties). Team mismatch is only counted, ESPN wins. */
export async function resolveAll(db: D1Database, rows: PbpRow[], now: string, createInactive: boolean, source = "pbpstats", historical = false) {
  const reg = (await db.prepare("SELECT p.player_id,p.name_norm,p.nba_id,t.abbr FROM players p LEFT JOIN teams t ON t.espn_id=p.team_espn_id").all<{ player_id: number; name_norm: string; nba_id: string | null; abbr: string | null }>()).results;
  const byNba = new Map(reg.filter(r => r.nba_id).map(r => [r.nba_id!, r.player_id]));
  const byName = new Map<string, typeof reg>();
  for (const r of reg) byName.set(r.name_norm, [...(byName.get(r.name_norm) ?? []), r]);
  const map = new Map<string, number>(); const stmts: D1PreparedStatement[] = []; let unresolved = 0, created = 0, teamMismatch = 0;
  for (const r of rows) {
    let pid = byNba.get(r.nba_id);
    if (!pid && !historical) {
      const c = (byName.get(normName(r.name)) ?? []).filter(x => !x.nba_id);
      const pick = c.length === 1 ? c[0] : c.filter(x => x.abbr && ab(x.abbr) === ab(r.team_abbr)).length === 1 ? c.find(x => x.abbr && ab(x.abbr) === ab(r.team_abbr)) : undefined;
      if (pick) { pid = pick.player_id; stmts.push(db.prepare("UPDATE players SET nba_id=?, updated_at=? WHERE player_id=? AND nba_id IS NULL").bind(r.nba_id, now, pid)); byNba.set(r.nba_id, pid); if (pick.abbr && ab(pick.abbr) !== ab(r.team_abbr)) teamMismatch++; }
    }
    if (!pid && createInactive && (historical || !(byName.get(normName(r.name)) ?? []).length)) {
      const res = await db.prepare("INSERT INTO players(name,name_norm,nba_id,active,updated_at) VALUES(?,?,?,0,?)").bind(r.name, normName(r.name), r.nba_id, now).run() as any;
      pid = res.meta.last_row_id as number; created++; byNba.set(r.nba_id, pid);
      byName.set(normName(r.name), [...(byName.get(normName(r.name)) ?? []), { player_id: pid, name_norm: normName(r.name), nba_id: r.nba_id, abbr: null }]);
    }
    if (pid) map.set(r.nba_id, pid);
    else { unresolved++; stmts.push(db.prepare("INSERT INTO id_unresolved(source,source_key,name,team_hint,first_seen,last_tried,tries,reason) VALUES(?,?,?,?,?,?,1,'no_unique_match') ON CONFLICT(source,source_key) DO UPDATE SET last_tried=excluded.last_tried,tries=tries+1").bind(source, r.nba_id, r.name, r.team_abbr, now, now)); }
  }
  for (let i = 0; i < stmts.length; i += 50) await db.batch(stmts.slice(i, i + 50));
  return { map, unresolved, created, teamMismatch };
}

export async function runPbpPlayers(env: { DB: D1Database }, getJson: (u: string) => Promise<any>, o: PbpOpts, now = new Date().toISOString()) {
  const db = env.DB; const phase = phaseOf(o.seasonType);
  const url = PBP + "/get-totals/nba?Season=" + o.season + "&SeasonType=" + encodeURIComponent(o.seasonType) + "&Type=Player";
  const fail = async (msg: string) => { await db.prepare("INSERT INTO snapshots(source,dataset,season,phase,split,fetched_at,url,row_count,status,note) VALUES('pbpstats','totals',?,?,'player',?,?,0,'rejected',?)").bind(o.season, phase, now, url, msg.slice(0, 300)).run(); return { ok: false, error: msg }; };
  try {
    let rows = parsePbp(await getJson(url), "Player");
    if (!rows.length) return await fail("contract: empty payload");
    let completed = 0;
    if (rows.length === CAP_SUSPECT) { // cut at 500 by minutes: complete with one fetch per team
      const ids = [...new Set(rows.map(r => r.team_nba_id).filter(Boolean))]; const stints: PbpRow[][] = [];
      for (const id of ids) { stints.push(parsePbp(await getJson(url + "&TeamId=" + id), "Player")); if (o.gapMs) await new Promise(r => setTimeout(r, o.gapMs)); }
      const m = mergeTeamStints(rows, stints); rows = m.rows; completed = m.added;
    }
    // traded players are one combined row, so games can exceed 82 (Buddy Hield: 84 in 2023-24); 100 is a sanity ceiling
    for (const r of rows) {
      if (r.vals.GamesPlayed > 100 || r.vals.Minutes < 0 || r.vals.Minutes > 60 * r.vals.GamesPlayed + 1) return await fail("contract: out of range for " + r.name);
    }
    const last = await db.prepare("SELECT row_count FROM snapshots WHERE source='pbpstats' AND dataset='totals' AND season=? AND phase=? AND split='player' AND status='ok' ORDER BY snapshot_id DESC LIMIT 1").bind(o.season, phase).first<{ row_count: number }>();
    if (last && Math.abs(rows.length - last.row_count) / last.row_count > 0.15 && rows.length < last.row_count) return await fail("contract: row count " + rows.length + " vs last " + last.row_count);
    const rs = await resolveAll(db, rows, now, !!o.createInactive || !!o.historical, "pbpstats", !!o.historical);
    const sig = rows.filter(r => r.sample >= 50);
    const idRate = sig.length ? sig.filter(r => rs.map.has(r.nba_id)).length / sig.length : 1;
    if (idRate < 0.99) return await fail("contract: only " + Math.round(idRate * 100) + "% of players with >=50 min resolved (unresolved queued)");
    const latest = new Map((await db.prepare("SELECT entity_id,row_hash FROM stat_latest WHERE source='pbpstats' AND dataset='totals' AND season=? AND phase=? AND split='player'").bind(o.season, phase).all<{ entity_id: number; row_hash: string }>()).results.map(r => [r.entity_id, r.row_hash]));
    const snap = await db.prepare("INSERT INTO snapshots(source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES('pbpstats','totals',?,?,'player',?,?,?,?,'ok')").bind(o.season, phase, now.slice(0, 10), now, url, rows.length).run() as any;
    const sid = snap.meta.last_row_id as number; const stmts: D1PreparedStatement[] = []; let changed = 0;
    for (const r of rows) {
      const pid = rs.map.get(r.nba_id); if (!pid) continue;
      const v = JSON.stringify(r.vals); const h = await sha(v);
      if (latest.get(pid) === h) continue;
      changed++;
      stmts.push(db.prepare("INSERT INTO stat_rows(snapshot_id,entity_kind,entity_id,sample,vals,row_hash) VALUES(?,'player',?,?,?,?)").bind(sid, pid, r.sample, v, h));
      stmts.push(db.prepare("INSERT INTO stat_latest(source,dataset,season,phase,split,entity_kind,entity_id,vals,row_hash,snapshot_id) VALUES('pbpstats','totals',?,?,'player','player',?,?,?,?) ON CONFLICT(source,dataset,season,phase,split,entity_kind,entity_id) DO UPDATE SET vals=excluded.vals,row_hash=excluded.row_hash,snapshot_id=excluded.snapshot_id").bind(o.season, phase, pid, v, h, sid));
    }
    for (let i = 0; i < stmts.length; i += 50) await db.batch(stmts.slice(i, i + 50));
    if (completed) await db.prepare("UPDATE snapshots SET note=? WHERE snapshot_id=?").bind("completed past the 500-row cut with per-team fetches: +" + completed + " players", sid).run();
    return { ok: true, season: o.season, phase, rows: rows.length, completed, changed, unresolved: rs.unresolved, created: rs.created, teamMismatch: rs.teamMismatch };
  } catch (e: any) { return await fail(String(e.message)); }
}

export async function seedMetrics(db: D1Database) {
  await db.batch(KEEP.map(k => db.prepare("INSERT INTO metrics(metric_key,source,model,label,unit,higher_better,min,definition_url) VALUES(?,?,?,?,?,1,0,?) ON CONFLICT(metric_key) DO NOTHING")
    .bind("pbpstats." + k, "pbpstats", "PBPStats season totals (raw counts)", k, /Minutes/.test(k) ? "minutes" : "count", "https://api.pbpstats.com/docs")));
}
