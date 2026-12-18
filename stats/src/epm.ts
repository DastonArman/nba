import { resolveAll, type PbpRow } from "./pbpstats";
import { rejectSnapshot, storeRows } from "./store";

export const EPM_URL = "https://dunksandthrees.com/epm";
export const EPM_KEYS = ["off", "def", "tot", "tot_change", "p_mp_48", "p_usg", "n"];
export interface EpmRow { nba_id: string; name: string; team: string; vals: Record<string, number | null> }

/** Free /epm page: SvelteKit embeds the full table as a JS object literal (unquoted keys, ".5" numbers). Swap this parser for the Premium CSV later; the rest of the pipeline stays. */
export function parseEpm(html: string): { rows: EpmRow[]; asOf: string } {
  const d = html.indexOf("data: [");
  const a = html.indexOf("stats:[{season:", d < 0 ? 0 : d); if (a < 0) throw new Error("epm: stats block not found");
  const dm = /date:"(\d{4}-\d{2}-\d{2})",stats:\[\{season:/.exec(html.slice(Math.max(0, a - 40), a + 20)); if (!dm) throw new Error("epm: date not found");
  let depth = 0, end = -1, inStr = false;
  for (let i = a + "stats:".length; i < html.length; i++) { // find matching ]
    const ch = html[i];
    if (ch === '"' && html[i - 1] !== "\\") inStr = !inStr;
    if (inStr) continue;
    if (ch === "[") depth++; else if (ch === "]") { depth--; if (depth === 0) { end = i; break; } }
  }
  if (end < 0) throw new Error("epm: stats array end not found");
  const raw = html.slice(a + "stats:".length, end + 1);
  let arr: any[];
  try {
    arr = JSON.parse(raw.replace(/([{,])([A-Za-z_][A-Za-z0-9_]*):/g, '$1"$2":').replace(/:(-?)\.(\d)/g, ":$10.$2").replace(/\bvoid 0\b/g, "null").replace(/\bNaN\b/g, "null"));
  } catch (e: any) { throw new Error("epm: could not parse stats array: " + e.message); }
  for (const k of ["player_id", "player_name", "off", "def", "tot"]) if (!arr.some(r => r[k] !== undefined)) throw new Error("epm: required column " + k + " missing");
  const rows = arr.map(r => {
    const vals: Record<string, number | null> = {};
    for (const k of EPM_KEYS) vals[k] = typeof r[k] === "number" && Number.isFinite(r[k]) ? r[k] : null;
    return { nba_id: String(r.player_id), name: String(r.player_name), team: String(r.team_alias ?? ""), vals };
  });
  return { rows, asOf: dm[1] };
}

export async function runEpm(env: { DB: D1Database }, getText: (u: string) => Promise<string>, season: string, now = new Date().toISOString()) {
  const db = env.DB; const key = { source: "dunksandthrees", dataset: "epm", season, phase: "regular", split: "all", url: EPM_URL };
  try {
    const { rows, asOf } = parseEpm(await getText(EPM_URL));
    if (rows.length < 300) throw new Error("contract: only " + rows.length + " rows");
    for (const r of rows) {
      const t = r.vals.tot, o = r.vals.off, df = r.vals.def;
      if ([t, o, df].some(v => v !== null && Math.abs(v) > 25)) throw new Error("contract: EPM out of range for " + r.name);
      if (t !== null && o !== null && df !== null && Math.abs(o + df - t) > 0.05) throw new Error("contract: off+def != tot for " + r.name);
    }
    const last = await db.prepare("SELECT row_count FROM snapshots WHERE source='dunksandthrees' AND dataset='epm' AND season=? AND status='ok' ORDER BY snapshot_id DESC LIMIT 1").bind(season).first<{ row_count: number }>();
    if (last && rows.length < last.row_count * 0.85) throw new Error("contract: row count " + rows.length + " vs last " + last.row_count);
    const asRows: PbpRow[] = rows.map(r => ({ nba_id: r.nba_id, team_nba_id: "", team_abbr: r.team, name: r.name, sample: r.vals.p_mp_48 ?? 0, vals: {} }));
    const rs = await resolveAll(db, asRows, now, false, "dunksandthrees");
    const sig = asRows.filter(r => r.sample >= 10);
    const idRate = sig.length ? sig.filter(r => rs.map.has(r.nba_id)).length / sig.length : 1;
    if (idRate < 0.97) throw new Error("contract: only " + Math.round(idRate * 100) + "% of players with >=10 mp/48 resolved");
    const out = rows.filter(r => rs.map.has(r.nba_id)).map(r => ({ pid: rs.map.get(r.nba_id)!, sample: r.vals.n, vals: r.vals }));
    const w = await storeRows(db, { ...key, asOf }, out, now, rows.length);
    return { ok: true, asOf, rows: rows.length, changed: w.changed, unresolved: rs.unresolved, idRate: Math.round(idRate * 100) };
  } catch (e: any) { await rejectSnapshot(db, key, now, String(e.message)); return { ok: false, error: String(e.message) }; }
}

export async function seedEpmMetrics(db: D1Database) {
  const lab: Record<string, string> = { off: "EPM offense", def: "EPM defense", tot: "EPM total", tot_change: "EPM change vs prior day", p_mp_48: "Minutes per 48 team minutes", p_usg: "Usage rate (D&T)", n: "Possessions-based sample (D&T n)" };
  await db.batch(EPM_KEYS.map(k => db.prepare("INSERT INTO metrics(metric_key,source,model,label,unit,higher_better,definition_url) VALUES(?,?,?,?,?,1,?) ON CONFLICT(metric_key) DO NOTHING")
    .bind("dunksandthrees." + k, "dunksandthrees", "Dunks & Threes EPM (Estimated Plus-Minus)", lab[k], /off|def|tot/.test(k) ? "pts/100 poss" : "", "https://dunksandthrees.com/about")));
}
