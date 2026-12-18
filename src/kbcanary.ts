/** Canary: 5 frozen episodes are re-run on every code, prompt or model change. Hard gates block on any violation; the
 * overlap check is coarse ((speaker, primary entity) per episode) because identical-prompt reruns overlap only ~45% on whole positions. */
import type { Env } from "./ingest";

export const CANARY_DDL = [
  `CREATE TABLE IF NOT EXISTS kb_canary_items (item_id INTEGER PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE, frozen_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS kb_canary_baseline (item_id INTEGER NOT NULL, key TEXT NOT NULL, PRIMARY KEY (item_id, key))`,
  `CREATE TABLE IF NOT EXISTS kb_canary_runs (id INTEGER PRIMARY KEY, code_version TEXT NOT NULL, prompt_version TEXT NOT NULL, model TEXT NOT NULL, overlap REAL, quoteless INTEGER NOT NULL, speaker_mismatch INTEGER NOT NULL, verdict TEXT NOT NULL, detail TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
];
export const MIN_OVERLAP = 0.5;

export const keyOf = (speaker: string, entity: string) => `${speaker.toLowerCase().trim()}|${entity.toLowerCase().trim()}`;

export function compareKeys(base: Set<string>, now: Set<string>): { overlap: number; lost: string[]; added: string[] } {
  const inter = [...base].filter((k) => now.has(k));
  const union = new Set([...base, ...now]).size;
  return { overlap: union ? inter.length / union : 1, lost: [...base].filter((k) => !now.has(k)), added: [...now].filter((k) => !base.has(k)) };
}

export function verdict(r: { overlap: number; quoteless: number; speaker_mismatch: number }): "pass" | "block" {
  return r.quoteless === 0 && r.speaker_mismatch === 0 && r.overlap >= MIN_OVERLAP ? "pass" : "block";
}

async function currentKeys(env: Env, ids: number[]): Promise<Map<number, Set<string>>> {
  const out = new Map<number, Set<string>>(ids.map((i) => [i, new Set<string>()]));
  const rows = (await env.DB.prepare("SELECT p.item_id, p.speaker, e.entity FROM positions p JOIN position_entities e ON e.position_id = p.id AND e.role = 'primary' WHERE p.variant = 'main' AND p.item_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(ids)).all<{ item_id: number; speaker: string; entity: string }>()).results;
  for (const r of rows) out.get(r.item_id)!.add(keyOf(r.speaker, r.entity));
  return out;
}

/** Freeze the given episodes (their current extraction becomes the baseline). */
export async function freezeCanary(env: Env, ids: number[]): Promise<number> {
  for (const d of CANARY_DDL) await env.DB.prepare(d).run();
  const cur = await currentKeys(env, ids);
  let n = 0;
  for (const [id, keys] of cur) {
    await env.DB.prepare("INSERT OR IGNORE INTO kb_canary_items (item_id) VALUES (?)").bind(id).run();
    for (const k of keys) { await env.DB.prepare("INSERT OR IGNORE INTO kb_canary_baseline (item_id, key) VALUES (?,?)").bind(id, k).run(); n++; }
  }
  return n;
}

/** Compare the canary episodes' fresh extraction against the frozen baseline and record the run. */
export async function canaryCheck(env: Env, versions: { code: string; prompt: string; model: string }): Promise<{ verdict: "pass" | "block"; overlap: number; quoteless: number; speaker_mismatch: number }> {
  for (const d of CANARY_DDL) await env.DB.prepare(d).run();
  const ids = (await env.DB.prepare("SELECT item_id FROM kb_canary_items").all<{ item_id: number }>()).results.map((r) => r.item_id);
  const base = new Map<number, Set<string>>(ids.map((i) => [i, new Set<string>()]));
  for (const r of (await env.DB.prepare("SELECT item_id, key FROM kb_canary_baseline").all<{ item_id: number; key: string }>()).results) base.get(r.item_id)?.add(r.key);
  const cur = await currentKeys(env, ids);
  let inter = 0, uni = 0;
  for (const id of ids) { const c = compareKeys(base.get(id)!, cur.get(id)!); const u = new Set([...base.get(id)!, ...cur.get(id)!]).size; uni += u; inter += Math.round(c.overlap * u); }
  const overlap = uni ? inter / uni : 1;
  const j = JSON.stringify(ids);
  const quoteless = (await env.DB.prepare("SELECT COUNT(*) n FROM positions p WHERE p.variant='main' AND p.item_id IN (SELECT value FROM json_each(?)) AND NOT EXISTS (SELECT 1 FROM position_quotes q WHERE q.position_id = p.id)").bind(j).first<{ n: number }>())?.n ?? 0;
  const mismatch = (await env.DB.prepare("SELECT COUNT(*) n FROM position_quotes q JOIN positions p ON p.id = q.position_id JOIN segments s ON s.id = q.segment_id WHERE p.variant='main' AND p.item_id IN (SELECT value FROM json_each(?)) AND lower(trim(s.speaker)) != lower(trim(p.speaker)) AND p.holder_kind = 'speaker'").bind(j).first<{ n: number }>())?.n ?? 0;
  const v = verdict({ overlap, quoteless, speaker_mismatch: mismatch });
  await env.DB.prepare("INSERT INTO kb_canary_runs (code_version, prompt_version, model, overlap, quoteless, speaker_mismatch, verdict) VALUES (?,?,?,?,?,?,?)").bind(versions.code, versions.prompt, versions.model, overlap, quoteless, mismatch, v).run();
  return { verdict: v, overlap, quoteless, speaker_mismatch: mismatch };
}
