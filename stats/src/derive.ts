import { loadOf, PER } from "./seasonmarks";

/** Derived player metrics ("Broad 24" = 14 core + 10 detail). Raw counts are stored; every rate is computed here at query time. */
export type Vals = Record<string, number | null | undefined>;
export type Tier = "core" | "detail";
export interface Derived {
  key: string; label: string; tier: Tier; source: "pbpstats" | "dunksandthrees" | "darko";
  unit: "pct" | "per75" | "num" | "rate" | "pts100" | "pts75";
  /** 1-decimal exception applies to EPM/DARKO only; percentages and rates are whole numbers. */
  dec: number; higherBetter: boolean; note?: string;
  calc: (v: Vals) => number | null;
}
export const n = (x: number | null | undefined) => (typeof x === "number" && Number.isFinite(x) ? x : 0);
const div = (a: number, b: number): number | null => (b > 0 ? a / b : null);
/** Players are counted per 75 possessions, about a star's full night, as on their pages (Daston's rule, Dec 29 2026). */
const per75 = (num: number, poss: number) => div(num * PER, poss);
/** The share of his team's plays he runs, the same number as on his page. */
const load = (v: Vals) => (n(v.OffPoss) > 0 ? loadOf(Object.fromEntries(["OffPoss", "Points", "FTA", "FG2A", "FG3A", "FG3M", "Assists", "Turnovers"].map((k) => [k, n(v[k])]))) : null);

export const DERIVED: Derived[] = [
  // ---- core (pbpstats; EPM and DARKO are source metrics, see SOURCE_METRICS) ----
  { key: "mpg", label: "Minutes per game", tier: "core", source: "pbpstats", unit: "num", dec: 1, higherBetter: true, calc: v => div(n(v.Minutes), n(v.GamesPlayed)) },
  { key: "ts_pct", label: "True shooting %", tier: "core", source: "pbpstats", unit: "pct", dec: 0, higherBetter: true, calc: v => { const d = 2 * (n(v.FG2A) + n(v.FG3A) + 0.44 * n(v.FTA)); return d > 0 ? (n(v.Points) / d) * 100 : null; } },
  { key: "pts75", label: "Points per 75 poss", tier: "core", source: "pbpstats", unit: "pts75", dec: 0, higherBetter: true, calc: v => per75(n(v.Points), n(v.OffPoss)) },
  { key: "rim_fg", label: "Rim FG %", tier: "core", source: "pbpstats", unit: "pct", dec: 0, higherBetter: true, calc: v => pct(n(v.AtRimFGM), n(v.AtRimFGA)) },
  { key: "rim_share", label: "Rim share of FGA", tier: "core", source: "pbpstats", unit: "pct", dec: 0, higherBetter: true, calc: v => pct(n(v.AtRimFGA), n(v.FG2A) + n(v.FG3A)) },
  { key: "floater_fg", label: "Floater-range FG % (short mid, ~4-14 ft)", tier: "core", source: "pbpstats", unit: "pct", dec: 0, higherBetter: true, note: "PBPStats short mid-range, not tracked floaters", calc: v => pct(n(v.ShortMidRangeFGM), n(v.ShortMidRangeFGA)) },
  { key: "fg3_pct", label: "3P %", tier: "core", source: "pbpstats", unit: "pct", dec: 0, higherBetter: true, calc: v => pct(n(v.FG3M), n(v.FG3A)) },
  { key: "fg3a_share", label: "3PA share of FGA", tier: "core", source: "pbpstats", unit: "pct", dec: 0, higherBetter: true, calc: v => pct(n(v.FG3A), n(v.FG2A) + n(v.FG3A)) },
  { key: "corner3_pct", label: "Corner 3 %", tier: "core", source: "pbpstats", unit: "pct", dec: 0, higherBetter: true, calc: v => pct(n(v.Corner3FGM), n(v.Corner3FGA)) },
  { key: "ast75", label: "Assists per 75 poss", tier: "core", source: "pbpstats", unit: "per75", dec: 0, higherBetter: true, calc: v => per75(n(v.Assists), n(v.OffPoss)) },
  { key: "unast2_share", label: "Unassisted share of 2-pt points", tier: "core", source: "pbpstats", unit: "pct", dec: 0, higherBetter: true, note: "self-creation proxy", calc: v => pct(n(v.PtsUnassisted2s), n(v.PtsUnassisted2s) + n(v.PtsAssisted2s)) },
  { key: "tov_pct", label: "Turnovers, share of the plays he runs", tier: "core", source: "pbpstats", unit: "pct", dec: 0, higherBetter: false, note: "his shots, turnovers and shots he sets up for others, so passers are compared fairly", calc: v => pct(100 * n(v.Turnovers), n(v.OffPoss) * (load(v) ?? 0)) },
  { key: "load_pct", label: "Offensive load", tier: "core", source: "pbpstats", unit: "pct", dec: 0, higherBetter: true, note: "share of his team's plays where he shoots, sets up a shot or loses the ball; a size of role, not of skill", calc: load },
  { key: "stlblk75", label: "Steals + blocks per 75 def poss", tier: "core", source: "pbpstats", unit: "per75", dec: 0, higherBetter: true, calc: v => per75(n(v.Steals) + n(v.Blocks), n(v.DefPoss)) },
  // ---- detail ----
  { key: "longmid_fg", label: "Long mid FG %", tier: "detail", source: "pbpstats", unit: "pct", dec: 0, higherBetter: true, calc: v => pct(n(v.LongMidRangeFGM), n(v.LongMidRangeFGA)) },
  { key: "arc3_pct", label: "Above-break 3 %", tier: "detail", source: "pbpstats", unit: "pct", dec: 0, higherBetter: true, calc: v => pct(n(v.Arc3FGM), n(v.Arc3FGA)) },
  { key: "oreb75", label: "Offensive rebounds per 75 poss", tier: "detail", source: "pbpstats", unit: "per75", dec: 0, higherBetter: true, calc: v => per75(n(v.OffRebounds), n(v.OffPoss)) },
  { key: "dreb75", label: "Defensive rebounds per 75 def poss", tier: "detail", source: "pbpstats", unit: "per75", dec: 0, higherBetter: true, calc: v => per75(n(v.DefRebounds), n(v.DefPoss)) },
  { key: "ft_rate", label: "Free-throw rate (FTA per FGA)", tier: "detail", source: "pbpstats", unit: "pct", dec: 0, higherBetter: true, calc: v => pct(n(v.FTA), n(v.FG2A) + n(v.FG3A)) },
  { key: "fouls_drawn75", label: "Fouls drawn per 75 poss", tier: "detail", source: "pbpstats", unit: "per75", dec: 0, higherBetter: true, calc: v => per75(n(v.FoulsDrawn), n(v.OffPoss)) },
  { key: "ast_pts75", label: "Assist points per 75 poss", tier: "detail", source: "pbpstats", unit: "per75", dec: 0, higherBetter: true, calc: v => per75(n(v.AssistPoints), n(v.OffPoss)) },
  { key: "rim_ast75", label: "Rim assists per 75 poss", tier: "detail", source: "pbpstats", unit: "per75", dec: 0, higherBetter: true, calc: v => per75(n(v.AtRimAssists), n(v.OffPoss)) },
  { key: "badpass_tov75", label: "Bad-pass turnovers per 75 poss", tier: "detail", source: "pbpstats", unit: "per75", dec: 0, higherBetter: false, note: "vs lost-ball below", calc: v => per75(n(v.BadPassTurnovers), n(v.OffPoss)) },
  { key: "lostball_tov75", label: "Lost-ball turnovers per 75 poss", tier: "detail", source: "pbpstats", unit: "per75", dec: 0, higherBetter: false, calc: v => per75(n(v.LostBallTurnovers), n(v.OffPoss)) },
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

export type StatType = "style" | "efficiency" | "impact" | "volume";
/** Stat type drives the noise tag (Analytics Gold rules, Dec 18): style/usage stabilize fast; player shooting % is small-sample until about a season; per-75 rates in between. */
export const TYPE: Record<string, StatType> = {
  mpg: "volume", rim_share: "style", fg3a_share: "style", unast2_share: "style", ft_rate: "style", ast75: "style", oreb75: "style", dreb75: "style", fouls_drawn75: "style", rim_ast75: "style", ast_pts75: "style",
  pts75: "volume", ts_pct: "efficiency", ts_rel: "efficiency", rim_fg: "efficiency", floater_fg: "efficiency", fg3_pct: "efficiency", corner3_pct: "efficiency", longmid_fg: "efficiency", arc3_pct: "efficiency",
  tov_pct: "style", load_pct: "style", badpass_tov75: "style", lostball_tov75: "style", stlblk75: "impact", shots_blocked_rate: "style" };
export const NOISE: Record<StatType, string> = {
  style: "Style/shot-mix numbers stabilize quickly (a few weeks).",
  volume: "Role and scoring volume are fairly stable; points are a volume stat, so read them with TS.",
  efficiency: "Shooting percentages are small-sample until about a full season; treat early-season gaps as noise.",
  impact: "Steals and blocks are noisy and role-dependent; do not read them as defensive impact." };
/** Attempts behind a percentage, so the answer can show sample size. */
export const ATTEMPTS: Record<string, (v: Vals) => number> = {
  rim_fg: v => n(v.AtRimFGA), floater_fg: v => n(v.ShortMidRangeFGA), fg3_pct: v => n(v.FG3A), corner3_pct: v => n(v.Corner3FGA), arc3_pct: v => n(v.Arc3FGA), longmid_fg: v => n(v.LongMidRangeFGA),
  ts_pct: v => n(v.FG2A) + n(v.FG3A) + 0.44 * n(v.FTA) };
