import { DERIVED, SOURCE_METRICS, TYPE, NOISE, ATTEMPTS, n as nn, type Tier } from "./derive";
import { normName } from "./norm";

type Row = { entity_id: number; vals: string; snapshot_id: number };
export interface Metric { key: string; label: string; value: number | null; display: string; unit: string; pct_rank: number | null; tier: string; note?: string; stat_type?: string; noise?: string; attempts?: number }
export interface Block { sample?: { minutes: number; games: number }; source: string; model: string; dataset: string; season: string; phase: string; as_of: string | null; fetched_at: string | null; url: string; metrics: Metric[]; qualified?: boolean; flag?: string }
export interface Opts { player_id?: number; name?: string; season?: string; phase?: "regular" | "playoffs"; tier?: "core" | "broad"; keys?: string[] }

const SRC = {
  pbpstats: { dataset: "totals", split: "player", model: "PBPStats season totals (derived at query time)" },
  dunksandthrees: { dataset: "epm", split: "all", model: "Dunks & Threes EPM (Estimated Plus-Minus)" },
  darko: { dataset: "dpm", split: "all", model: "DARKO DPM (Daily Plus-Minus)" },
} as const;
const fmt = (v: number | null, dec: number, unit: string, signed = true) => v === null ? "n/a" : unit === "pct" ? Math.round(v) + "%" : (signed && dec === 1 && v > 0 ? "+" : "") + (dec === 0 ? String(Math.round(v)) : v.toFixed(dec));

export function currentSeasonOf(now = new Date()): string { const y = now.getUTCFullYear(), s = now.getUTCMonth() >= 9 ? y : y - 1; return s + "-" + String(s + 1).slice(2); }

/** Percentile among qualified players: share strictly below + half of ties, flipped for lower-is-better. Whole number 0-100. */
export function pctRank(all: number[], v: number, higherBetter: boolean): number {
  if (!all.length) return NaN;
  let below = 0, eq = 0; for (const x of all) { if (x < v) below++; else if (x === v) eq++; }
  const p = ((below + eq / 2) / all.length) * 100; return Math.round(higherBetter ? p : 100 - p);
}
/** Qualified = minutes >= 14 x the league's max games played so far (about 400 min at game 28; scales through the season). */
export function qualifiedIds(rows: { entity_id: number; vals: Record<string, number> }[]): Set<number> {
  const maxGp = Math.min(82, Math.max(0, ...rows.map(r => r.vals.GamesPlayed ?? 0)));
  return new Set(rows.filter(r => (r.vals.Minutes ?? 0) >= 14 * maxGp && maxGp > 0).map(r => r.entity_id));
}

async function load(db: D1Database, source: keyof typeof SRC, season: string, phase: string) {
  const c = SRC[source];
  const rows = (await db.prepare("SELECT entity_id,vals,snapshot_id FROM stat_latest WHERE source=? AND dataset=? AND season=? AND phase=? AND split=? AND entity_kind='player'").bind(source, c.dataset, season, phase, c.split).all<Row>()).results;
  const parsed = rows.map(r => ({ entity_id: r.entity_id, vals: JSON.parse(r.vals) as Record<string, number | null>, snapshot_id: r.snapshot_id }));
  const snap = await db.prepare("SELECT source_as_of,fetched_at,url FROM snapshots WHERE source=? AND dataset=? AND season=? AND phase=? AND split=? AND status='ok' ORDER BY snapshot_id DESC LIMIT 1").bind(source, c.dataset, season, phase, c.split).first<{ source_as_of: string; fetched_at: string; url: string }>();
  return { rows: parsed, snap };
}

export async function findPlayer(db: D1Database, o: { player_id?: number; name?: string }) {
  if (o.player_id) return (await db.prepare("SELECT player_id,name,team_espn_id FROM players WHERE player_id=?").bind(o.player_id).first<any>()) ? { ok: true as const, player: (await db.prepare("SELECT p.player_id,p.name,t.abbr team FROM players p LEFT JOIN teams t ON t.espn_id=p.team_espn_id WHERE p.player_id=?").bind(o.player_id).first<any>()) } : { ok: false as const, error: "no such player_id" };
  const n = normName(o.name ?? "");
  const c = (await db.prepare("SELECT p.player_id,p.name,t.abbr team,p.active FROM players p LEFT JOIN teams t ON t.espn_id=p.team_espn_id WHERE p.name_norm=?").bind(n).all<any>()).results;
  if (c.length === 1) return { ok: true as const, player: c[0] };
  if (c.length > 1) { const a = c.filter(x => x.active); if (a.length === 1) return { ok: true as const, player: a[0] }; return { ok: false as const, error: "ambiguous name", candidates: c.map(x => x.name + (x.team ? " (" + x.team + ")" : "")) }; }
  return { ok: false as const, error: "no player matches that name" };
}

/** One block per source, never blended. Percentiles among qualified players of the same season/phase. */
export async function queryPlayer(db: D1Database, o: Opts, now = new Date()) {
  const f = await findPlayer(db, o); if (!f.ok) return f;
  const season = o.season ?? currentSeasonOf(now), phase = o.phase ?? "regular";
  const want = (key: string, tier: string) => o.keys?.length ? o.keys.includes(key) : tier === "core" || (tier === "detail" && o.tier !== "core");
  const blocks: Block[] = [];
  const pb = await load(db, "pbpstats", season, phase);
  const qual = qualifiedIds(pb.rows.map(r => ({ entity_id: r.entity_id, vals: r.vals as Record<string, number> })));
  const pid = f.player.player_id as number;
  const mine = pb.rows.find(r => r.entity_id === pid);
  if (mine && pb.snap) {
    const b: Block = { source: "PBPStats", model: SRC.pbpstats.model, dataset: "totals", season, phase, as_of: pb.snap.source_as_of, fetched_at: pb.snap.fetched_at, url: pb.snap.url, metrics: [], qualified: qual.has(pid) };
    const dist = DERIVED.map(d => qual.size ? [...pb.rows.filter(r => qual.has(r.entity_id)).map(r => d.calc(r.vals as any)).filter((x): x is number => x !== null)] : []);
    DERIVED.forEach((d, i) => {
      if (!want(d.key, d.tier)) return;
      const v = d.calc(mine.vals as any);
      b.metrics.push({ key: d.key, label: d.label, value: v === null ? null : Math.round(v * 100) / 100, display: fmt(v, d.dec, d.unit, false), unit: d.unit, tier: d.tier, note: d.note,
        pct_rank: v !== null && b.qualified && dist[i].length ? pctRank(dist[i], v, d.higherBetter) : null });
    });
    b.sample = { minutes: Math.round(nn(mine.vals.Minutes)), games: nn(mine.vals.GamesPlayed) };
    // TS relative to the league (qualified players' pooled TS): points above/below average efficiency
    const q = pb.rows.filter(r => qual.has(r.entity_id)), lgDen = q.reduce((a, r) => a + 2 * (nn(r.vals.FG2A) + nn(r.vals.FG3A) + 0.44 * nn(r.vals.FTA)), 0), lgTs = lgDen > 0 ? (q.reduce((a, r) => a + nn(r.vals.Points), 0) / lgDen) * 100 : null;
    const tsD = DERIVED.find(d => d.key === "ts_pct")!, tsV = tsD.calc(mine.vals as any);
    if (lgTs !== null && tsV !== null && want("ts_rel", "core")) {
      const rel = tsV - lgTs, relDist = q.map(r => tsD.calc(r.vals as any)).filter((x): x is number => x !== null).map(x => x - lgTs);
      b.metrics.push({ key: "ts_rel", label: "TS vs league average (pct points)", value: Math.round(rel * 100) / 100, display: (rel > 0 ? "+" : "") + Math.round(rel), unit: "pct_pts", tier: "core", note: `league TS ${Math.round(lgTs)}%`, pct_rank: b.qualified ? pctRank(relDist, rel, true) : null });
    }
    for (const m of b.metrics) { const ty = TYPE[m.key]; if (ty) { m.stat_type = ty; m.noise = NOISE[ty]; } const at = ATTEMPTS[m.key]; if (at) m.attempts = Math.round(at(mine.vals as any)); }
    blocks.push(b);
  }
  for (const source of ["dunksandthrees", "darko"] as const) {
    const ds = await load(db, source, season, "regular");
    const me = ds.rows.find(r => r.entity_id === pid); if (!me || !ds.snap) continue;
    const b: Block = { source: source === "darko" ? "DARKO" : "Dunks & Threes", model: SRC[source].model, dataset: SRC[source].dataset, season, phase: "regular", as_of: ds.snap.source_as_of, fetched_at: ds.snap.fetched_at, url: ds.snap.url, metrics: [] };
    for (const m of SOURCE_METRICS.filter(x => x.source === source)) {
      if (!want(m.key, m.tier)) continue;
      const v = me.vals[m.key] ?? null; const unit = m.key === "p_usg" ? "pct" : "pts100";
      const shown = unit === "pct" && v !== null ? v * 100 : v;
      const dist = ds.rows.filter(r => qual.has(r.entity_id)).map(r => r.vals[m.key]).filter((x): x is number => typeof x === "number").map(x => unit === "pct" ? x * 100 : x);
      b.metrics.push({ key: m.key, label: m.label, value: shown === null ? null : Math.round(shown * 100) / 100, display: fmt(shown, m.dec, unit), unit, tier: m.tier,
        pct_rank: shown !== null && qual.has(pid) && dist.length ? pctRank(dist, shown, m.higherBetter) : null });
    }
    blocks.push(b);
  }
  const flag = disagreement(blocks);
  const context_line = impactContext(blocks);
  if (flag) for (const b of blocks) if (b.source !== "PBPStats") b.flag = flag;
  return { ok: true as const, player: f.player, season, phase, blocks, flag, context_line, notes: ["Each source is its own block; values are never averaged or merged.", "Percentiles are among qualified players (minutes >= 14 x league max games so far).", "EPM and DARKO are separate models; EPM/DARKO shown to 1 decimal, percentages whole."] };
}

/** One context line for the two impact models, one decimal, with the spread. Context only: never the headline verdict, never averaged. */
export function impactContext(blocks: Block[]): string | null {
  const e = blocks.find(b => b.source === "Dunks & Threes"), d = blocks.find(b => b.source === "DARKO"); if (!e || !d) return null;
  const a = e.metrics.find(m => m.key === "tot")?.value, c = d.metrics.find(m => m.key === "dpm")?.value; if (a == null || c == null) return null;
  const f = (x: number) => (x > 0 ? "+" : "") + x.toFixed(1);
  return `EPM ${f(a)} (${e.as_of}) vs DARKO ${f(c)} (${d.as_of}); spread ${Math.abs(a - c).toFixed(1)}. Context only, not a verdict; these are separate models.`;
}

/** Flag EPM vs DARKO gaps: any of total/offense/defense differing by >= 0.8. Reported, never resolved. */
export function disagreement(blocks: Block[]): string | null {
  const e = blocks.find(b => b.source === "Dunks & Threes"), d = blocks.find(b => b.source === "DARKO"); if (!e || !d) return null;
  const g = (b: Block, k: string) => b.metrics.find(m => m.key === k)?.value ?? null;
  const out: string[] = [];
  for (const [lab, ek, dk] of [["total", "tot", "dpm"], ["offense", "off", "o_dpm"], ["defense", "def", "d_dpm"]] as const) {
    const a = g(e, ek), c = g(d, dk); if (a === null || c === null) continue;
    if (Math.abs(a - c) >= 0.8) out.push(`${lab}: EPM ${a > 0 ? "+" : ""}${a.toFixed(1)} vs DARKO ${c > 0 ? "+" : ""}${c.toFixed(1)}`);
  }
  return out.length ? "Models split on " + out.join("; ") : null;
}

/** Over-time series for one metric: season arc (PBPStats, derived) or daily (EPM/DARKO history rows). Feeds charts later. */
export async function queryHistory(db: D1Database, o: { player_id: number; source: "pbpstats" | "dunksandthrees" | "darko"; key: string; phase?: string }) {
  if (o.source === "pbpstats") {
    const d = DERIVED.find(x => x.key === o.key); if (!d) return { ok: false as const, error: "unknown derived metric" };
    const rows = (await db.prepare("SELECT season,vals FROM stat_latest WHERE source='pbpstats' AND dataset='totals' AND phase=? AND split='player' AND entity_kind='player' AND entity_id=? ORDER BY season").bind(o.phase ?? "regular", o.player_id).all<{ season: string; vals: string }>()).results;
    return { ok: true as const, source: "PBPStats", key: o.key, label: d.label, points: rows.map(r => ({ x: r.season, y: d.calc(JSON.parse(r.vals)) })) };
  }
  const c = SRC[o.source];
  const rows = (await db.prepare("SELECT s.source_as_of x, r.vals FROM stat_rows r JOIN snapshots s ON s.snapshot_id=r.snapshot_id WHERE s.source=? AND s.dataset=? AND r.entity_kind='player' AND r.entity_id=? AND s.status='ok' ORDER BY s.source_as_of, s.snapshot_id").bind(o.source, c.dataset, o.player_id).all<{ x: string; vals: string }>()).results;
  const pts = new Map<string, number | null>(); for (const r of rows) pts.set(r.x, JSON.parse(r.vals)[o.key] ?? null);
  return { ok: true as const, source: o.source === "darko" ? "DARKO" : "Dunks & Threes", key: o.key, label: SOURCE_METRICS.find(m => m.source === o.source && m.key === o.key)?.label ?? o.key, points: [...pts].map(([x, y]) => ({ x, y })), note: "Written only when a player's row changes; gaps mean unchanged." };
}
