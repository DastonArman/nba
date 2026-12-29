import { saidSummary } from "./kbnames";
import type { Env } from "./ingest";
import { aiOf } from "./spend";
import { enqueue, type Handler } from "./jobs";
import { visibleCond } from "./kbchange";

/**
 * Meaning search (Vectorize) on Workers Paid, sized to the INCLUDED allowances so it costs $0 extra.
 * Embeds episode digests, topic blocks and main positions (never raw segments) with bge-small-en-v1.5 (384 dims).
 * Allowances (pricing pages, Dec 8-9 2026): Vectorize 10M stored dims + 50M queried dims/month; Workers AI 10,000 neurons/day free,
 * bge-small = 1,841 neurons per million input tokens. Guards stop embedding at 30M stored dims or 8,000 estimated neurons/day.
 */
export const EMBED_MODEL = "@cf/baai/bge-small-en-v1.5";
export const DIMS = 384;
export const STORED_DIMS_CAP = 30_000_000; // Dec 17: raised from 9M on his card (Workers Paid: 10M included, then $0.05 per 100M stored dims)
export const DAILY_NEURON_CAP = 8000;
const NEURONS_PER_MTOK = 1841, SAFETY = 1.5, BATCH = 40, MAX_CHARS = 1500;

export const EMBED_DDL = [
  "CREATE TABLE IF NOT EXISTS kb_embedded (vec_id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('d','b','p')), ref INTEGER NOT NULL, item_id INTEGER, chars INTEGER NOT NULL, ts INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS kb_embedded_item ON kb_embedded(item_id)", // deleting an old episode build looks its vectors up by item
  "CREATE TABLE IF NOT EXISTS kb_embed_usage (day INTEGER PRIMARY KEY, neurons REAL NOT NULL DEFAULT 0, queries INTEGER NOT NULL DEFAULT 0)",
];
const now = () => Math.floor(Date.now() / 1000);
const day = () => { const t = now(); return t - (t % 86400); };
export const estNeurons = (chars: number) => (chars / 4) * NEURONS_PER_MTOK / 1e6 * SAFETY;

/** Reciprocal rank fusion: score = sum over lists of 1 / (k + rank). Lists are arrays of keys, best first. */
export function rrf(lists: string[][], k = 60): { key: string; score: number; in: number[] }[] {
  const m = new Map<string, { score: number; in: number[] }>();
  lists.forEach((l, li) => l.forEach((key, i) => { const e = m.get(key) ?? { score: 0, in: [] }; e.score += 1 / (k + i + 1); e.in.push(li); m.set(key, e); }));
  return [...m.entries()].map(([key, v]) => ({ key, ...v })).sort((a, b) => b.score - a.score);
}

async function pending(env: Env, limit: number): Promise<{ vec_id: string; kind: "d" | "b" | "p"; ref: number; item_id: number; text: string }[]> {
  const q = async (sql: string) => (await env.DB.prepare(sql).bind(limit).all<any>()).results;
  let rows = await q(`SELECT 'd' || d.item_id AS vec_id, 'd' AS kind, d.item_id AS ref, d.item_id AS item_id, d.summary || ' ' || d.takeaways AS text FROM episode_digests d WHERE NOT EXISTS (SELECT 1 FROM kb_embedded e WHERE e.vec_id = 'd' || d.item_id) LIMIT ?`);
  if (!rows.length) rows = await q(`SELECT 'b' || b.id AS vec_id, 'b' AS kind, b.id AS ref, b.item_id AS item_id, b.title || '. ' || COALESCE(b.outline, '') AS text FROM topic_blocks b WHERE NOT EXISTS (SELECT 1 FROM kb_embedded e WHERE e.vec_id = 'b' || b.id) LIMIT ?`);
  if (!rows.length) rows = await q(`SELECT 'p' || p.id AS vec_id, 'p' AS kind, p.id AS ref, p.item_id AS item_id, p.speaker || ': ' || ${saidSummary()} AS text FROM positions p WHERE p.variant = 'main' AND NOT EXISTS (SELECT 1 FROM kb_embedded e WHERE e.vec_id = 'p' || p.id) LIMIT ?`);
  return rows.map((r) => ({ ...r, text: String(r.text).slice(0, MAX_CHARS) }));
}

export async function embedBatch(env: Env): Promise<{ action: string; more: boolean }> {
  for (const d of EMBED_DDL) await env.DB.prepare(d).run();
  const ai = aiOf(env), vec = (env as any).VEC;
  if (!ai || !vec) return { action: "no AI or VEC binding", more: false };
  const stored = (await env.DB.prepare("SELECT COUNT(*) n FROM kb_embedded").first<{ n: number }>())?.n ?? 0;
  if ((stored + BATCH) * DIMS > STORED_DIMS_CAP) return { action: `guard: ${stored * DIMS} stored dims, cap ${STORED_DIMS_CAP}`, more: false };
  const used = (await env.DB.prepare("SELECT neurons FROM kb_embed_usage WHERE day = ?").bind(day()).first<{ neurons: number }>())?.neurons ?? 0;
  const rows = await pending(env, BATCH);
  if (!rows.length) return { action: "nothing to embed", more: false };
  const est = estNeurons(rows.reduce((a, r) => a + r.text.length, 0));
  if (used + est > DAILY_NEURON_CAP) return { action: `guard: ${used.toFixed(1)} neurons used today, cap ${DAILY_NEURON_CAP}`, more: false };
  const out = await ai.run(EMBED_MODEL, { text: rows.map((r) => r.text) });
  const data: number[][] = out?.data ?? [];
  if (data.length !== rows.length || data.some((v) => v.length !== DIMS)) throw new Error(`embedding shape ${data.length}/${rows.length} dims ${data[0]?.length}`);
  await vec.upsert(rows.map((r, i) => ({ id: r.vec_id, values: data[i], metadata: { k: r.kind, r: r.ref, i: r.item_id } })));
  const t = now();
  await env.DB.batch([
    ...rows.map((r) => env.DB.prepare("INSERT OR REPLACE INTO kb_embedded (vec_id, kind, ref, item_id, chars, ts) VALUES (?,?,?,?,?,?)").bind(r.vec_id, r.kind, r.ref, r.item_id, r.text.length, t)),
    env.DB.prepare("INSERT INTO kb_embed_usage (day, neurons) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET neurons = neurons + excluded.neurons").bind(day(), est),
  ]);
  return { action: `embedded ${rows.length} (${rows[0].kind}), ${((stored + rows.length) * DIMS / 1e6).toFixed(2)}M dims stored`, more: rows.length === BATCH };
}

/** A search looks a query up by meaning twice, in the notes and in the spoken words: it is turned into numbers once for both. Null when that can't be done. */
export async function embedQuery(env: Env, query: string): Promise<number[] | null> {
  const ai = aiOf(env); if (!ai) return null;
  try { return (await ai.run(EMBED_MODEL, { text: [query.slice(0, 500)] }))?.data?.[0] ?? null; } catch { return null; }
}

/** Meaning hits for a query, best first: [{ key: 'b12', score, kind, ref }]. Empty list when Vectorize or AI is unavailable. */
export async function meaningHits(env: Env, query: string, k = 12, numbers?: Promise<number[] | null>): Promise<{ key: string; score: number; kind: string; ref: number; item_id: number }[]> {
  const vec = (env as any).VEC, at = vec ? await (numbers ?? embedQuery(env, query)) : null; if (!at) return [];
  try {
    const res = await vec.query(at, { topK: k, returnMetadata: "all" });
    await env.DB.prepare("INSERT INTO kb_embed_usage (day, neurons, queries) VALUES (?, 0, 1) ON CONFLICT(day) DO UPDATE SET queries = queries + 1").bind(day()).run().catch(() => undefined);
    const hits: { key: string; score: number; kind: string; ref: number; item_id: number }[] = (res.matches ?? []).map((m: any) => ({ key: String(m.id), score: m.score, kind: m.metadata?.k, ref: m.metadata?.r, item_id: m.metadata?.i as number }));
    // vectors of hidden builds (staging, pending_vec, retired) or legacy-excluded episodes are never served
    if (!hits.length) return hits;
    const vis = await visibleCond(env, "i");
    const ok = new Set((await env.DB.prepare(`SELECT i.id FROM items i WHERE ${vis} AND i.id IN (SELECT value FROM json_each(?))`).bind(JSON.stringify([...new Set(hits.map((h) => h.item_id))])).all<{ id: number }>()).results.map((r) => r.id));
    return hits.filter((h) => ok.has(h.item_id));
  } catch { return []; }
}

export async function embedStatus(env: Env) {
  for (const d of EMBED_DDL) await env.DB.prepare(d).run();
  const by = (await env.DB.prepare("SELECT kind, COUNT(*) n FROM kb_embedded GROUP BY kind").all<any>()).results;
  const stored = by.reduce((a: number, r: any) => a + r.n, 0);
  const u = await env.DB.prepare("SELECT COALESCE(SUM(queries),0) q, COALESCE(SUM(CASE WHEN day = ? THEN neurons ELSE 0 END),0) today FROM kb_embed_usage").bind(day()).first<any>();
  return { by_kind: by, vectors: stored, stored_dims: stored * DIMS, stored_dims_allowance: 10_000_000, stored_dims_guard: STORED_DIMS_CAP, neurons_today_est: +(u?.today ?? 0).toFixed(2), neurons_daily_guard: DAILY_NEURON_CAP, neurons_daily_allowance: 10000, queries_total: u?.q ?? 0 };
}

/** Embeds a few batches per run (12 s budget), then sleeps 5 minutes, or 10 seconds while work remains. */
export const EMBED_HANDLER: Handler = {
  estimate: () => 0,
  async run(env) {
    const t0 = Date.now(); let r = await embedBatch(env), n = 1;
    while (r.more && n < 8 && Date.now() - t0 < 12000) { r = await embedBatch(env); n++; }
    await enqueue(env, "kb_embed", "main", String(now()), {}, { run_after: now() + (r.more ? 10 : 300) });
    return { result: { ...r, batches: n }, usd: 0 };
  },
};
