/** The off switch for the shooting luck-adjusted score: jobs_settings luck_score = off hides it everywhere (pages, reasons, writers' notes) on the next load, with no deploy. */
import type { Env } from "./ingest";
import type { LiveGame } from "./live";

/** One game without the estimate. */
export const hideLuck = <T extends LiveGame>(g: T): T => ({ ...g, luck: null, why: g.why && { ...g.why, rows: g.why.rows.map((r) => ({ ...r, sub: r.sub.replace(/Shooting luck-adjusted score: [^.]*\.\s*/, "") })) } });
/** Every game read for a page or a writer goes through here. */
export async function luckSwitch<T extends LiveGame>(env: Env, games: T[]): Promise<T[]> {
  if (!games.length) return games;
  const s = await env.DB.prepare("SELECT value FROM jobs_settings WHERE key = 'luck_score'").first<{ value: string }>().catch((e) => { console.warn("luck switch not read:", e); return null; });
  return s?.value === "off" ? games.map(hideLuck) : games;
}
