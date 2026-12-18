import { KEEP, PBP, phaseOf } from "./pbpstats";
import { rejectSnapshot, storeRows } from "./store";

export const TEAM_KEEP = [...KEEP, "SecondsPlayed", "TotalPoss"];
const ABBR: Record<string, string> = { GS: "GSW", SA: "SAS", NY: "NYK", NO: "NOP", UTAH: "UTA", WSH: "WAS", PHO: "PHX", BRK: "BKN", CHO: "CHA" };
const ab = (s: string) => ABBR[s] ?? s;
export interface TeamRow { nba_id: string; abbr: string; name: string; vals: Record<string, number> }

export function parseTeams(j: any): TeamRow[] {
  const rows = j?.multi_row_table_data; if (!Array.isArray(rows)) throw new Error("pbpstats team: no multi_row_table_data");
  for (const k of ["GamesPlayed", "OffPoss", "DefPoss", "Points", "OpponentPoints", "Turnovers", "OffRebounds", "DefRebounds"]) if (!rows.some((r: any) => typeof r[k] === "number")) throw new Error("pbpstats team: required column " + k + " missing");
  return rows.map((r: any) => { const vals: Record<string, number> = {}; for (const k of TEAM_KEEP) vals[k] = typeof r[k] === "number" ? r[k] : 0;
    return { nba_id: String(r.TeamId ?? r.EntityId), abbr: ab(String(r.TeamAbbreviation ?? r.ShortName ?? "")), name: String(r.Name ?? ""), vals }; });
}

/** teams.nba_id is filled on first sight by ESPN abbreviation (ESPN stays the registry source). Unknown (defunct/renamed) teams are skipped, not created. */
async function resolveTeams(db: D1Database, rows: TeamRow[], now: string) {
  const reg = (await db.prepare("SELECT team_id,nba_id,abbr FROM teams").all<{ team_id: number; nba_id: string | null; abbr: string }>()).results;
  const map = new Map<string, number>(); const st: D1PreparedStatement[] = []; let skipped = 0;
  for (const r of rows) {
    const hit = reg.find(t => t.nba_id === r.nba_id) ?? reg.find(t => !t.nba_id && ab(t.abbr) === r.abbr);
    if (!hit) { skipped++; continue; }
    map.set(r.nba_id, hit.team_id);
    if (!hit.nba_id) st.push(db.prepare("UPDATE teams SET nba_id=?, updated_at=? WHERE team_id=? AND nba_id IS NULL").bind(r.nba_id, now, hit.team_id));
  }
  for (let i = 0; i < st.length; i += 50) await db.batch(st.slice(i, i + 50));
  return { map, skipped };
}

/** Team + Opponent totals. Contract: the Opponent table's points must match the Team table's OpponentPoints (within 1.5%), so the two tables are one consistent view. */
export async function runPbpTeams(env: { DB: D1Database }, getJson: (u: string) => Promise<any>, o: { season: string; seasonType: "Regular Season" | "Playoffs" }, now = new Date().toISOString()) {
  const db = env.DB, phase = phaseOf(o.seasonType);
  const url = (t: string) => PBP + "/get-totals/nba?Season=" + o.season + "&SeasonType=" + encodeURIComponent(o.seasonType) + "&Type=" + t;
  const key = { source: "pbpstats", dataset: "team_totals", season: o.season, phase, split: "team", url: url("Team") };
  try {
    const team = parseTeams(await getJson(url("Team"))), opp = parseTeams(await getJson(url("Opponent")));
    if (team.length < 20 || opp.length !== team.length) throw new Error("contract: team rows " + team.length + " / opponent rows " + opp.length);
    const oppBy = new Map(opp.map(r => [r.nba_id, r]));
    for (const t of team) {
      const p = oppBy.get(t.nba_id); if (!p) throw new Error("contract: no opponent row for " + t.abbr);
      if (t.vals.OpponentPoints > 0 && Math.abs(p.vals.Points - t.vals.OpponentPoints) / t.vals.OpponentPoints > 0.015) throw new Error("contract: opponent points mismatch for " + t.abbr);
      const net = ((t.vals.Points - t.vals.OpponentPoints) / Math.max(1, t.vals.OffPoss)) * 100;
      if (Math.abs(net) > 30) throw new Error("contract: net rating out of range for " + t.abbr);
    }
    const rs = await resolveTeams(db, team, now);
    if (rs.map.size < team.length * 0.9) throw new Error("contract: only " + rs.map.size + " of " + team.length + " teams resolved");
    const asOf = now.slice(0, 10);
    const mk = (rows: TeamRow[]) => rows.filter(r => rs.map.has(r.nba_id)).map(r => ({ pid: rs.map.get(r.nba_id)!, sample: r.vals.OffPoss, vals: r.vals as Record<string, number | null> }));
    const a = await storeRows(db, { ...key, asOf }, mk(team), now, team.length, "team");
    const b = await storeRows(db, { ...key, split: "opponent", url: url("Opponent"), asOf }, mk(opp), now, opp.length, "team");
    return { ok: true, teams: team.length, resolved: rs.map.size, skipped: rs.skipped, changed: a.changed + b.changed };
  } catch (e: any) { await rejectSnapshot(db, key, now, String(e.message)); return { ok: false, error: String(e.message) }; }
}

export const LINEUP_MIN_POSS = 100;
/** Lineups with >= 100 offensive possessions, one fetch per team (the 500-row cap is by minutes, so everything above 100 possessions is inside it). */
export async function runPbpLineups(env: { DB: D1Database }, getJson: (u: string) => Promise<any>, o: { season: string; seasonType: "Regular Season" | "Playoffs"; gapMs?: number }, now = new Date().toISOString()) {
  const db = env.DB, phase = phaseOf(o.seasonType);
  const base = PBP + "/get-totals/nba?Season=" + o.season + "&SeasonType=" + encodeURIComponent(o.seasonType) + "&Type=Lineup&TeamId=";
  const teams = (await db.prepare("SELECT team_id,nba_id,abbr FROM teams WHERE nba_id IS NOT NULL").all<{ team_id: number; nba_id: string; abbr: string }>()).results;
  if (teams.length < 20) return { ok: false, error: "team ids not resolved yet: run /run/pbp-teams first" };
  const snap = await db.prepare("INSERT INTO snapshots(source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES('pbpstats','lineups',?,?,'lineup',?,?,?,0,'ok')").bind(o.season, phase, now.slice(0, 10), now, base + "<team>").run() as any;
  const sid = snap.meta.last_row_id as number; let kept = 0, bad = 0; const failed: string[] = [];
  for (const t of teams) {
    try {
      const rows = (await getJson(base + t.nba_id))?.multi_row_table_data; if (!Array.isArray(rows)) throw new Error("no rows");
      const st: D1PreparedStatement[] = [db.prepare("DELETE FROM lineup_latest WHERE season=? AND phase=? AND team_id=?").bind(o.season, phase, t.team_id)];
      for (const r of rows) {
        if (typeof r.OffPoss !== "number" || r.OffPoss < LINEUP_MIN_POSS) continue;
        if (!/^\d+(-\d+){4}$/.test(String(r.EntityId))) { bad++; continue; }
        const vals: Record<string, number> = { Minutes: r.Minutes ?? 0 }; for (const k of TEAM_KEEP) if (typeof r[k] === "number") vals[k] = r[k];
        st.push(db.prepare("INSERT INTO lineup_latest(season,phase,team_id,lineup_key,names,vals,snapshot_id) VALUES(?,?,?,?,?,?,?)").bind(o.season, phase, t.team_id, String(r.EntityId), String(r.Name ?? ""), JSON.stringify(vals), sid)); kept++;
      }
      for (let i = 0; i < st.length; i += 50) await db.batch(st.slice(i, i + 50));
    } catch (e: any) { failed.push(t.abbr + ": " + String(e.message).slice(0, 60)); }
    if (o.gapMs) await new Promise(r => setTimeout(r, o.gapMs));
  }
  await db.prepare("UPDATE snapshots SET row_count=?, note=? WHERE snapshot_id=?").bind(kept, failed.length ? "failed: " + failed.join("; ").slice(0, 250) : null, sid).run();
  return { ok: failed.length < teams.length * 0.2, kept, badIds: bad, failed };
}
