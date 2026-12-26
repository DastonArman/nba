import type { Env } from "./ingest";
import { keyFor, namesLive } from "./namelist";
import { buildLinks } from "../stats/src/links";

/** Link new library entities (position_entities.entity) to the stats registry. Adds links only; existing ones are never rewritten. Unmatched entities are retried on later runs
 *  (new players join the registry). Result summary goes to kb_report 'entity_links:latest'. */
export async function refreshEntityLinks(env: Env) {
  if (!env.STATS_DB) return { skipped: "no stats database" };
  const have = new Set((await env.DB.prepare("SELECT entity FROM entity_links").all<{ entity: string }>()).results.map((r) => r.entity));
  const all = (await env.DB.prepare("SELECT DISTINCT entity FROM position_entities").all<{ entity: string }>()).results.map((r) => r.entity);
  const todo = all.filter((e) => !have.has(e));
  const players = (await env.STATS_DB.prepare("SELECT player_id, name FROM players").all<{ player_id: number; name: string }>()).results;
  const teams = (await env.STATS_DB.prepare("SELECT team_id, name, abbr FROM teams").all<{ team_id: number; name: string; abbr: string }>()).results;
  if (players.length < 300 || teams.length !== 30) return { skipped: `stats registry looks incomplete (${players.length} players, ${teams.length} teams)` };
  const { links, ambiguous } = buildLinks(todo, players, teams);
  const ins = links.map((l) => env.DB.prepare("INSERT OR IGNORE INTO entity_links (entity, kind, stats_id, stats_name, method) VALUES (?, ?, ?, ?, ?)").bind(l.entity, l.kind, l.id, l.name, l.method));
  for (let i = 0; i < ins.length; i += 50) await env.DB.batch(ins.slice(i, i + 50));
  const by: Record<string, number> = {}; for (const l of links) by[l.method] = (by[l.method] ?? 0) + 1;
  const total = (await env.DB.prepare("SELECT COUNT(*) n FROM entity_links").first<{ n: number }>())?.n ?? 0;
  const out = { at: new Date().toISOString(), entities: all.length, linked_total: total, linked_now: links.length, by_method: by, ambiguous_left: ambiguous.length, unlinked_left: all.length - total };
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES ('entity_links:latest', ?)").bind(JSON.stringify(out)).run();
  return out;
}

/** Daily, after 08:00 UTC. */
export async function linkTick(env: Env): Promise<void> {
  const now = new Date(); if (now.getUTCHours() < 8) return;
  const day = now.toISOString().slice(0, 10);
  const cur = await env.DB.prepare("SELECT value FROM kb_report WHERE key='entity_links:last'").first<{ value: string }>().catch(() => null);
  if (cur?.value === day || await namesLive(env)) return; // the confirmed name list (src/namelist.ts) has taken over
  await refreshEntityLinks(env);
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES ('entity_links:last', ?)").bind(day).run();
}

/** A library entity text ("steph curry") -> stats player_id, only if a link exists. */
export async function linkedPlayerId(env: Env, text: string): Promise<{ id: number; name: string } | null> {
  const k = env.DB ? await keyFor(async (sql, a = []) => (await env.DB.prepare(sql).bind(...a).all<any>()).results, text) : null; if (k) return k.kind === "person" && k.stats_id != null ? { id: k.stats_id, name: k.name } : null;
  try { return (await env.DB.prepare("SELECT stats_id id, stats_name name FROM entity_links WHERE entity = ? AND kind = 'player'").bind(text.toLowerCase().trim()).first<{ id: number; name: string }>()) ?? null; }
  catch { return null; } // table missing or no library DB (stats-only tests): no link, no guess
}
