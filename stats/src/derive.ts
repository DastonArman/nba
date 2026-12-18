/** Derived player metrics ("Broad 24" = 14 core + 10 detail). Raw counts are stored; every rate is computed here at query time. */
export type Vals = Record<string, number | null | undefined>;
export type Tier = "core" | "detail";
export interface Derived {
  key: string; label: string; tier: Tier; source: "pbpstats" | "dunksandthrees" | "darko";
  unit: "pct" | "per100" | "num" | "rate" | "pts100";
  /** 1-decimal exception applies to EPM/DARKO only; percentages and rates are whole numbers. */
  dec: number; higherBetter: boolean; note?: string;
  calc: (v: Vals) => number | null;
}
const n = (x: number | null | undefined) => (typeof x === "number" && Number.isFinite(x) ? x : 0);
const div = (a: number, b: number): number | null => (b > 0 ? a / b : null);
const per100 = (num: number, poss: number) => div(num * 100, poss);

export const DERIVED: Derived[] = [
  // ---- core (pbpstats; EPM and DARKO are source metrics, see SOURCE_METRICS) ----
  { key: "mpg", label: "Minutes per game", tier: "core", source: "pbpstats", unit: "num", dec: 1, higherBetter: true, calc: v => div(n(v.Minutes), n(v.GamesPlayed)) },
  { key: "ts_pct", label: "True shooting %", tier: "core", source: "pbpstats", unit: "pct", dec: 0, higherBetter: true, calc: v => { const d = 2 * (n(v.FG2A) + n(v.FG3A) + 0.44 * n(v.FTA)); return d > 0 ? (n(v.Points) / d) * 100 : null; } },
  { key: "pts100", label: "Points per 100 poss", tier: "core", source: "pbpstats", unit: "pts100", dec: 0, higherBetter: true, calc: v => per100(n(v.Points), n(v.OffPoss)) },
  { key: "rim_fg", label: "Rim FG %", tier: "core", source: "pbpstats", unit: "pct", dec: 0, higherBetter: true, calc: v => pct(n(v.AtRimFGM), n(v.AtRimFGA)) },
  { key: "rim_share", label: "Rim share of FGA", tier: "core", source: "pbpstats", unit: "pct", dec: 0, higherBetter: true, calc: v => pct(n(v.AtRimFGA), n(v.FG2A) + n(v.FG3A)) },
  { key: "floater_fg", label: "Floater-range FG % (short mid, ~4-14 ft)", tier: "core", source: "pbpstats", unit: "pct", dec: 0, higherBetter: true, note: "PBPStats short mid-range, not tracked floaters", calc: v => pct(n(v.ShortMidRangeFGM), n(v.ShortMidRangeFGA)) },
  { key: "fg3_pct", label: "3P %", tier: "core", source: "pbpstats", unit: "pct", dec: 0, higherBetter: true, calc: v => pct(n(v.FG3M), n(v.FG3A)) },
  { key: "fg3a_share", label: "3PA share of FGA", tier: "core", source: "pbpstats", unit: "pct", dec: 0, higherBetter: true, calc: v => pct(n(v.FG3A), n(v.FG2A) + n(v.FG3A)) },
  { key: "corner3_pct", label: "Corner 3 %", tier: "core", source: "pbpstats", unit: "pct", dec: 0, higherBetter: true, calc: v => pct(n(v.Corner3FGM), n(v.Corner3FGA)) },
  { key: "ast100", label: "Assists per 100 poss", tier: "core", source: "pbpstats", unit: "per100", dec: 0, higherBetter: true, calc: v => per100(n(v.Assists), n(v.OffPoss)) },
  { key: "unast2_share", label: "Unassisted share of 2-pt points", tier: "core", source: "pbpstats", unit: "pct", dec: 0, higherBetter: true, note: "self-creation proxy", calc: v => pct(n(v.PtsUnassisted2s), n(v.PtsUnassisted2s) + n(v.PtsAssisted2s)) },
  { key: "tov100", label: "Turnovers per 100 poss", tier: "core", source: "pbpstats", unit: "per100", dec: 0, higherBetter: false, calc: v => per100(n(v.Turnovers), n(v.OffPoss)) },
  { key: "stlblk100", label: "Steals + blocks per 100 def poss", tier: "core", source: "pbpstats", unit: "per100", dec: 0, higherBetter: true, calc: v => per100(n(v.Steals) + n(v.Blocks), n(v.DefPoss)) },
  // ---- detail ----
  { key: "longmid_fg", label: "Long mid FG %", tier: "detail", source: "pbpstats", unit: "pct", dec: 0, higherBetter: true, calc: v => pct(n(v.LongMidRangeFGM), n(v.LongMidRangeFGA)) },
  { key: "arc3_pct", label: "Above-break 3 %", tier: "detail", source: "pbpstats", unit: "pct", dec: 0, higherBetter: true, calc: v => pct(n(v.Arc3FGM), n(v.Arc3FGA)) },
  { key: "oreb100", label: "Offensive rebounds per 100 poss", tier: "detail", source: "pbpstats", unit: "per100", dec: 0, higherBetter: true, calc: v => per100(n(v.OffRebounds), n(v.OffPoss)) },
  { key: "dreb100", label: "Defensive rebounds per 100 def poss", tier: "detail", source: "pbpstats", unit: "per100", dec: 0, higherBetter: true, calc: v => per100(n(v.DefRebounds), n(v.DefPoss)) },
  { key: "ft_rate", label: "Free-throw rate (FTA per FGA)", tier: "detail", source: "pbpstats", unit: "pct", dec: 0, higherBetter: true, calc: v => pct(n(v.FTA), n(v.FG2A) + n(v.FG3A)) },
  { key: "fouls_drawn100", label: "Fouls drawn per 100 poss", tier: "detail", source: "pbpstats", unit: "per100", dec: 0, higherBetter: true, calc: v => per100(n(v.FoulsDrawn), n(v.OffPoss)) },
  { key: "ast_pts100", label: "Assist points per 100 poss", tier: "detail", source: "pbpstats", unit: "per100", dec: 0, higherBetter: true, calc: v => per100(n(v.AssistPoints), n(v.OffPoss)) },
  { key: "rim_ast100", label: "Rim assists per 100 poss", tier: "detail", source: "pbpstats", unit: "per100", dec: 0, higherBetter: true, calc: v => per100(n(v.AtRimAssists), n(v.OffPoss)) },
  { key: "badpass_tov100", label: "Bad-pass turnovers per 100 poss", tier: "detail", source: "pbpstats", unit: "per100", dec: 0, higherBetter: false, note: "vs lost-ball below", calc: v => per100(n(v.BadPassTurnovers), n(v.OffPoss)) },
  { key: "lostball_tov100", label: "Lost-ball turnovers per 100 poss", tier: "detail", source: "pbpstats", unit: "per100", dec: 0, higherBetter: false, calc: v => per100(n(v.LostBallTurnovers), n(v.OffPoss)) },
  { key: "shots_blocked_rate", label: "Shots blocked rate (of FGA)", tier: "detail", source: "pbpstats", unit: "pct", dec: 0, higherBetter: false, calc: v => pct(n(v.Fg2aBlocked) + n(v.Fg3aBlocked), n(v.FG2A) + n(v.FG3A)) },
];
function pct(a: number, b: number): number | null { return b > 0 ? (a / b) * 100 : null; }

/** Source-model metrics shown as their own blocks. Never blended across sources. */
export interface SourceMetric { source: "dunksandthrees" | "darko"; key: string; label: string; tier: Tier | "hidden"; dec: number; higherBetter: boolean }
export const SOURCE_METRICS: SourceMetric[] = [
  { source: "dunksandthrees", key: "tot", label: "EPM total", tier: "core", dec: 1, higherBetter: true },
  { source: "dunksandthrees", key: "off", label: "EPM offense", tier: "core", dec: 1, higherBetter: true },
  { source: "dunksandthrees", key: "def", label: "EPM defense", tier: "core", dec: 1, higherBetter: true },
  { source: "dunksandthrees", key: "p_usg", label: "Usage (D&T)", tier: "core", dec: 0, higherBetter: true },
  { source: "darko", key: "dpm", label: "DARKO DPM", tier: "core", dec: 1, higherBetter: true },
  { source: "darko", key: "o_dpm", label: "DARKO offense", tier: "core", dec: 1, higherBetter: true },
  { source: "darko", key: "d_dpm", label: "DARKO defense", tier: "core", dec: 1, higherBetter: true },
  { source: "darko", key: "box_dpm", label: "DARKO box part", tier: "detail", dec: 1, higherBetter: true },
  { source: "darko", key: "on_off_dpm", label: "DARKO on/off part", tier: "detail", dec: 1, higherBetter: true },
  // stored, never shown unless asked by name
  ...["x_minutes", "x_pace", "x_pts_100", "x_ast_100", "x_fg_pct", "x_fg3_pct", "x_ft_pct", "market_rating", "season_games", "career_game_num"].map(k => ({ source: "darko" as const, key: k, label: "DARKO " + k, tier: "hidden" as const, dec: 1, higherBetter: true })),
  { source: "dunksandthrees", key: "tot_change", label: "EPM daily change", tier: "hidden", dec: 1, higherBetter: true },
  { source: "dunksandthrees", key: "p_mp_48", label: "Minutes per 48 (D&T)", tier: "hidden", dec: 1, higherBetter: true },
  { source: "dunksandthrees", key: "n", label: "D&T sample", tier: "hidden", dec: 0, higherBetter: true },
];

/** Registry tier seed. Raw PBPStats counts stay hidden; derived metrics are keyed pbpstats.derived.<key>. */
export async function seedTiers(db: D1Database) {
  const st: D1PreparedStatement[] = [];
  for (const d of DERIVED) st.push(db.prepare("INSERT INTO metrics(metric_key,source,model,label,unit,higher_better,tier,definition_url) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(metric_key) DO UPDATE SET tier=excluded.tier,label=excluded.label")
    .bind("pbpstats.derived." + d.key, "pbpstats", "PBPStats season totals (derived at query time)", d.label, d.unit, d.higherBetter ? 1 : 0, d.tier, "https://www.pbpstats.com/totals/nba/player"));
  for (const s of SOURCE_METRICS) st.push(db.prepare("UPDATE metrics SET tier=? WHERE metric_key=?").bind(s.tier, s.source + "." + s.key));
  for (let i = 0; i < st.length; i += 50) await db.batch(st.slice(i, i + 50));
}
