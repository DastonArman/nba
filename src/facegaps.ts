/**
 * Who shows up on the site without a face, most seen first, so the next drawings go to the right men ("I hate missing photos", Daston, Dec 28 2026).
 * Saved once a day in `kb_report` key `faces:missing`; on no page. A new player, or one back from injury, joins the list by himself; he leaves it when his poster is in src/playerart.data.ts.
 * Drawing is still done by hand (docs/parts.json, `playerart`). $0: database reads only.
 */
import type { Env } from "./ingest";
import { seasonOf } from "./live";
import { hasPoster } from "./playerart";

const KEY = "faces:missing";
/** Under this many minutes this season a player hardly ever comes up. A night's best five counts whatever his minutes, and so does being out hurt: the injury lists show him then. */
export const ENOUGH = 100;
export interface Gap { pid: number; espn: string; name: string; team: string; min: number; /** nights he made the best five */ five: number; /** out hurt today */ out?: number }
export interface Gaps { at: string; season: string; /** players with ENOUGH minutes, a best five or an injury that keeps them out, and how many of them have a face */ of: number; drawn: number; missing: Gap[] }

export function gapsOf(players: Gap[], drawn: (pid: number) => boolean): Omit<Gaps, "at" | "season"> {
  const seen = players.filter((p) => p.min >= ENOUGH || p.five > 0 || p.out), missing = seen.filter((p) => !drawn(p.pid));
  // one night in the best five is worth about ten games of minutes: it puts his name on home
  return { of: seen.length, drawn: seen.length - missing.length, missing: missing.sort((a, b) => b.min + 300 * b.five - (a.min + 300 * a.five) || a.pid - b.pid) };
}

export async function faceTick(env: Env, now = new Date()): Promise<boolean> {
  if (now.getUTCHours() < 12 || now.getUTCMinutes() % 10 !== 6 || !env.STATS_DB) return false; // after the overnight stats
  const old = await env.DB.prepare("SELECT json_extract(value,'$.at') a FROM kb_report WHERE key = ?").bind(KEY).first<{ a: string }>();
  if (old?.a?.slice(0, 10) === now.toISOString().slice(0, 10)) return false;
  const season = seasonOf(now), [men, five] = await Promise.all([
    env.STATS_DB.prepare("SELECT p.player_id pid, p.espn_id espn, p.name, p.team_espn_id team, COALESCE(json_extract(s.vals,'$.Minutes'),0) min, EXISTS (SELECT 1 FROM injury_latest i WHERE i.player_id = p.player_id AND i.status = 'Out') out FROM players p LEFT JOIN stat_latest s ON s.entity_kind = 'player' AND s.entity_id = p.player_id AND s.source = 'pbpstats' AND s.dataset = 'totals' AND s.split = 'player' AND s.phase = 'regular' AND s.season = ? WHERE p.active = 1 AND p.team_espn_id IS NOT NULL AND p.espn_id IS NOT NULL").bind(season).all<Omit<Gap, "five">>(),
    env.DB.prepare("SELECT json_extract(b.value,'$.id') id, COUNT(*) n FROM kb_report k, json_each(k.value,'$.nights') d, json_each(d.value) b WHERE k.key = 'best:nights' GROUP BY 1").all<{ id: string; n: number }>(),
  ]);
  const nights = new Map(five.results.map((r) => [String(r.id), r.n]));
  const found = gapsOf(men.results.map((p) => ({ ...p, espn: String(p.espn), team: String(p.team), min: Math.round(Number(p.min) || 0), five: nights.get(String(p.espn)) ?? 0 })), hasPoster);
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify({ at: now.toISOString(), season, ...found } satisfies Gaps)).run();
  return true;
}
