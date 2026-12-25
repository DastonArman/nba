import type { Env } from "./ingest";
import { queryPlayer, queryHistory, findPlayer } from "../stats/src/query";
import { queryTeam } from "../stats/src/teamquery";
import { linkedPlayerId } from "./kblinks";

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
export const QUERY_STATS_TOOL = {
  name: "query_stats",
  description: "Current-season player stats from the stats database: PBPStats (shooting zones, rim/floater-range/corner-3, creation, turnovers, rates computed from raw counts), Dunks & Threes EPM and DARKO DPM. Returns ONE BLOCK PER SOURCE with its as-of date and url, plus percentiles among qualified players (minutes >= 14 x league max games). Never average or merge sources; if `flag` is set, report that EPM and DARKO disagree. Cite each number as 'PBPStats, as of <date>' etc. Use it when a question needs a player's numbers; use get_evidence for what people said. Pass `team` instead of `player` for team ratings, four factors, on/off for the top 5 players by minutes (read with the minutes shown) and lineups with 100+ possessions. Team values carry `rank` among the 30 teams (1 = best): when you compare teams, lead with the rank and add the value only when its size is the point. Read each value's noise tag and sample before drawing conclusions; EPM/DARKO are context, not the verdict. Rules for using stats: docs/analyst-playbook.md. Example: query_stats({player: \"Alperen Sengun\"}) or query_stats({team: \"Rockets\"}).",
  inputSchema: { type: "object", properties: {
    player: { type: "string", maxLength: 80, description: "Full player name." },
    team: { type: "string", maxLength: 40, description: "Team name or abbreviation, e.g. Rockets or HOU. Use instead of player." },
    season: { type: "string", description: "e.g. 2026-27. Default: current season." },
    phase: { type: "string", enum: ["regular", "playoffs"] },
    history: { type: "object", description: "For over-time asks about one player: {source: pbpstats|dunksandthrees|darko, key: metric key e.g. rim_fg, ts_pct, tot}. Returns the series (PBPStats by season back to 2000-01, EPM/DARKO by date) plus a chart hint. Draw a simple line chart from it; never a pie.", properties: { source: { type: "string", enum: ["pbpstats", "dunksandthrees", "darko"] }, key: { type: "string" } }, required: ["source", "key"] },
    tier: { type: "string", enum: ["broad", "core"], description: "broad (default, 24 metrics) or core (14)." },
    metrics: { type: "array", items: { type: "string" }, maxItems: 30, description: "Optional metric keys, e.g. rim_fg, ts_pct, tot, dpm, x_pts_100. Overrides tier." } } },
  annotations: RO,
};

/** Compact, source-separated output: one line per metric ("True shooting %: 102% (96th pct)"). */
export async function queryStats(env: Env, a: any) {
  if (!env.STATS_DB) throw new Error("stats database is not connected");
  if (a.team && !a.player) {
    const t: any = await queryTeam(env.STATS_DB, { team: String(a.team), season: a.season ? String(a.season) : undefined, phase: a.phase === "playoffs" ? "playoffs" : "regular" });
    return t.ok ? t : { error: t.error };
  }
  if (!a.player) throw new Error("pass player or team");
  if (a.history) {
    let f: any = await findPlayer(env.STATS_DB, { name: String(a.player) });
    if (!f.ok && !f.candidates) { const l = await linkedPlayerId(env, String(a.player)); if (l) f = await findPlayer(env.STATS_DB, { player_id: l.id }); } // library nickname ("steph curry"), linked only when unambiguous
    if (!f.ok) return { error: f.error, candidates: f.candidates };
    const h: any = await queryHistory(env.STATS_DB, { player_id: f.player.player_id, source: a.history.source, key: String(a.history.key), phase: a.phase === "playoffs" ? "playoffs" : "regular" });
    if (!h.ok) return { error: h.error };
    const pts = h.points.filter((p: any) => p.y !== null && p.y !== undefined);
    return { player: f.player.name, source: h.source, metric: h.label, points: pts.map((p: any) => `${p.x}: ${Math.round(p.y * 10) / 10}`),
      chart: { type: "line", x: a.history.source === "pbpstats" ? "season" : "date", y: h.label, n: pts.length, note: "Simple line chart, label the source and keep sample-size caveats (shooting % is noisy in short seasons)." }, ...(h.note ? { note: h.note } : {}) };
  }
  let pid: number | undefined;
  if (!(await findPlayer(env.STATS_DB, { name: String(a.player ?? "") })).ok) { const l = await linkedPlayerId(env, String(a.player ?? "")); if (l) pid = l.id; }
  const r: any = await queryPlayer(env.STATS_DB, { player_id: pid, name: String(a.player ?? ""), season: a.season ? String(a.season) : undefined,
    phase: a.phase === "playoffs" ? "playoffs" : "regular", tier: a.tier === "core" ? "core" : "broad", keys: Array.isArray(a.metrics) ? a.metrics.map(String).slice(0, 30) : undefined });
  if (!r.ok) return { error: r.error, candidates: r.candidates };
  const ord = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as any)[n % 10] ?? "th");
  return {
    player: r.player.name, team: r.player.team ?? null, season: r.season, phase: r.phase,
    blocks: r.blocks.map((b: any) => ({ source: b.source, model: b.model, as_of: b.as_of, url: b.url, ...(b.qualified === false ? { not_qualified: "below the minutes cutoff, so no percentiles" } : {}),
      ...(b.sample ? { sample: `${b.sample.minutes} min in ${b.sample.games} games` } : {}),
      values: b.metrics.map((m: any) => `${m.label}: ${m.display}${m.pct_rank != null ? `, ${ord(m.pct_rank)} percentile` : ""}${m.attempts != null ? `, on ${m.attempts} attempts` : ""}${m.note ? `; ${m.note}` : ""}${m.stat_type ? ` (stat type: ${m.stat_type})` : ""}`),
      ...(b.metrics.some((m: any) => m.noise) ? { noise_by_type: Object.fromEntries(b.metrics.filter((m: any) => m.noise).map((m: any) => [m.stat_type, m.noise])) } : {}) })),
    ...(r.context_line ? { context_line: r.context_line } : {}), ...(r.flag ? { flag: r.flag } : {}), notes: r.notes,
  };
}
