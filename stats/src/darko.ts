import { resolveAll, type PbpRow } from "./pbpstats";
import { rejectSnapshot, storeRows } from "./store";

export const DARKO_URL = "https://darko.app/";
export const DARKO_KEYS = ["dpm", "o_dpm", "d_dpm", "box_dpm", "on_off_dpm", "market_rating", "x_minutes", "x_pace", "x_pts_100", "x_ast_100", "x_fg_pct", "x_fg3_pct", "x_ft_pct", "season_games", "career_game_num"];
const REQ = ["nba_id", "player_name", "dpm", "o_dpm", "d_dpm", "box_dpm"];

export interface DarkoRow { nba_id: string; name: string; team: string; vals: Record<string, number | null> }
/** darko.app embeds the leaderboard (the same data its Download CSV button exports) in the page as columnar JS: players:{keys:[…],values:[[col]…]}. */
export function parseDarko(html: string): { rows: DarkoRow[]; asOf: string } {
  const a = html.indexOf("players:{keys:["); if (a < 0) throw new Error("darko: embedded players block not found");
  const kEnd = html.indexOf("],values:[", a); if (kEnd < 0) throw new Error("darko: values block not found");
  const keys: string[] = JSON.parse(html.slice(a + "players:{keys:".length, kEnd + 1));
  const vStart = kEnd + "],values:".length;
  const vEnd = html.indexOf("]]}", vStart); if (vEnd < 0) throw new Error("darko: values end not found");
  const cols: any[][] = JSON.parse(html.slice(vStart, vEnd + 2).replace(/\bvoid 0\b/g, "null").replace(/\bNaN\b/g, "null").replace(/\bInfinity\b/g, "null").replace(/([,\[])(-?)\.(\d)/g, (_m, a, b, c) => a + b + "0." + c));
  if (cols.length !== keys.length) throw new Error("darko: " + cols.length + " columns vs " + keys.length + " keys");
  for (const k of REQ) if (!keys.includes(k)) throw new Error("darko: required column " + k + " missing");
  const ix = (k: string) => keys.indexOf(k);
  const n = cols[0].length; const rows: DarkoRow[] = [];
  for (let i = 0; i < n; i++) {
    const vals: Record<string, number | null> = {};
    for (const k of DARKO_KEYS) if (keys.includes(k)) { const v = cols[ix(k)][i]; vals[k] = typeof v === "number" && Number.isFinite(v) ? v : null; }
    rows.push({ nba_id: String(cols[ix("nba_id")][i]), name: String(cols[ix("player_name")][i]), team: String(cols[ix("team_name")]?.[i] ?? ""), vals });
  }
  const m = /ratingsThrough:"(\d{4}-\d{2}-\d{2})"/.exec(html);
  if (!m) throw new Error("darko: ratingsThrough date not found");
  return { rows, asOf: m[1] };
}

export async function runDarko(env: { DB: D1Database }, getText: (u: string) => Promise<string>, season: string, now = new Date().toISOString()) {
  const db = env.DB; const key = { source: "darko", dataset: "dpm", season, phase: "regular", split: "all", url: DARKO_URL };
  try {
    const { rows, asOf } = parseDarko(await getText(DARKO_URL));
    if (rows.length < 300) throw new Error("contract: only " + rows.length + " rows");
    for (const r of rows) if (r.vals.dpm !== null && Math.abs(r.vals.dpm) > 20) throw new Error("contract: dpm out of range for " + r.name);
    const last = await db.prepare("SELECT row_count FROM snapshots WHERE source='darko' AND dataset='dpm' AND season=? AND status='ok' ORDER BY snapshot_id DESC LIMIT 1").bind(season).first<{ row_count: number }>();
    if (last && rows.length < last.row_count * 0.85) throw new Error("contract: row count " + rows.length + " vs last " + last.row_count);
    const asRows: PbpRow[] = rows.map(r => ({ nba_id: r.nba_id, team_nba_id: "", team_abbr: r.team, name: r.name, sample: r.vals.x_minutes ?? 0, vals: {} }));
    const rs = await resolveAll(db, asRows, now, false, "darko");
    const sig = asRows.filter(r => r.sample >= 10);
    const idRate = sig.length ? sig.filter(r => rs.map.has(r.nba_id)).length / sig.length : 1;
    if (idRate < 0.97) throw new Error("contract: only " + Math.round(idRate * 100) + "% of players with x_minutes>=10 resolved");
    const out = rows.filter(r => rs.map.has(r.nba_id)).map(r => ({ pid: rs.map.get(r.nba_id)!, sample: r.vals.x_minutes, vals: r.vals }));
    const w = await storeRows(db, { ...key, asOf }, out, now, rows.length);
    return { ok: true, asOf, rows: rows.length, changed: w.changed, unresolved: rs.unresolved, idRate: Math.round(idRate * 100) };
  } catch (e: any) { await rejectSnapshot(db, key, now, String(e.message)); return { ok: false, error: String(e.message) }; }
}

export async function seedDarkoMetrics(db: D1Database) {
  const lab: Record<string, string> = { dpm: "DARKO DPM (overall)", o_dpm: "DARKO offensive DPM", d_dpm: "DARKO defensive DPM", box_dpm: "DARKO box-score DPM", on_off_dpm: "DARKO on/off DPM", market_rating: "DARKO market rating" };
  await db.batch(DARKO_KEYS.map(k => db.prepare("INSERT INTO metrics(metric_key,source,model,label,unit,higher_better,definition_url) VALUES(?,?,?,?,?,1,?) ON CONFLICT(metric_key) DO NOTHING")
    .bind("darko." + k, "darko", "DARKO DPM (Daily Plus-Minus)", lab[k] ?? "DARKO " + k, /dpm/.test(k) ? "pts/100 poss" : "", "https://darko.app/about")));
}
