import type { Env } from "./ingest";
import { queryPlayer } from "../stats/src/query";

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
export const QUERY_STATS_TOOL = {
  name: "query_stats",
  description: "Current-season player stats from the stats database: PBPStats (shooting zones, rim/floater-range/corner-3, creation, turnovers, rates computed from raw counts), Dunks & Threes EPM and DARKO DPM. Returns ONE BLOCK PER SOURCE with its as-of date and url, plus percentiles among qualified players (minutes >= 14 x league max games). Never average or merge sources; if `flag` is set, report that EPM and DARKO disagree. Cite each number as 'PBPStats, as of <date>' etc. Use it when a question needs a player's numbers; use get_evidence for what people said. Not for team ratings, on/off or lineups (not stored yet). Example: query_stats({player: \"Alperen Sengun\"}).",
  inputSchema: { type: "object", properties: {
    player: { type: "string", maxLength: 80, description: "Full player name." },
    season: { type: "string", description: "e.g. 2026-27. Default: current season." },
    phase: { type: "string", enum: ["regular", "playoffs"] },
    tier: { type: "string", enum: ["broad", "core"], description: "broad (default, 24 metrics) or core (14)." },
    metrics: { type: "array", items: { type: "string" }, maxItems: 30, description: "Optional metric keys, e.g. rim_fg, ts_pct, tot, dpm, x_pts_100. Overrides tier." } }, required: ["player"] },
  annotations: RO,
};

/** Compact, source-separated output: one line per metric ("True shooting %: 102% (96th pct)"). */
export async function queryStats(env: Env, a: any) {
  if (!env.STATS_DB) throw new Error("stats database is not connected");
  const r: any = await queryPlayer(env.STATS_DB, { name: String(a.player ?? ""), season: a.season ? String(a.season) : undefined,
    phase: a.phase === "playoffs" ? "playoffs" : "regular", tier: a.tier === "core" ? "core" : "broad", keys: Array.isArray(a.metrics) ? a.metrics.map(String).slice(0, 30) : undefined });
  if (!r.ok) return { error: r.error, candidates: r.candidates };
  const ord = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as any)[n % 10] ?? "th");
  return {
    player: r.player.name, team: r.player.team ?? null, season: r.season, phase: r.phase,
    blocks: r.blocks.map((b: any) => ({ source: b.source, model: b.model, as_of: b.as_of, url: b.url, ...(b.qualified === false ? { not_qualified: "below the minutes cutoff, so no percentiles" } : {}),
      values: b.metrics.map((m: any) => `${m.label}: ${m.display}${m.pct_rank != null ? ` (${ord(m.pct_rank)} pct)` : ""}${m.note ? ` [${m.note}]` : ""}`) })),
    ...(r.flag ? { flag: r.flag } : {}), notes: r.notes,
  };
}
