import type { Env } from "./ingest";
import { aiOf } from "./spend";
import { enqueue, type Handler } from "./jobs";
import { visibleCond } from "./kbchange";
import { EMBED_MODEL, DIMS, embedQuery } from "./kbembed";
import { searchTerms } from "./ask";
import { expandTerms } from "./contract";

/**
 * Sub-turn passages (Dec 13, Stage 1 search fix). Long multi-topic turns lose to short ones under whole-turn bm25 and have no
 * meaning vector, so every turn is cut into ~900-char passages at word boundaries: keyword index (passages_fts) + meaning index
 * (Vectorize nba-kb-passages, binding VECW, vector id 'w<passage id>'). Passages are verbatim substrings of their turn.
 * Rows cascade with their segment; vectors of deleted passages are dropped at read time (the join to passages fails).
 */
const W = 900, OV = 200, MIN = 25, BATCH = 64, NEURONS_PER_MTOK = 1841, DAILY_PASSAGE_NEURONS = 15000;
const now = () => Math.floor(Date.now() / 1000);
const day = () => { const t = now(); return t - (t % 86400); };

export function windowText(t: string): { off: number; text: string }[] {
  const n = t.length; if (n < MIN) return [];
  const out: { off: number; text: string }[] = []; let start = 0;
  for (;;) {
    let end = Math.min(n, start + W);
    if (n - start <= W + 150) end = n;
    else {
      const from = start + W - 200, seg = t.slice(from, end);
      const k = Math.max(seg.lastIndexOf(". "), seg.lastIndexOf("? "), seg.lastIndexOf("! "));
      if (k >= 0) end = from + k + 1; else { const s = seg.lastIndexOf(" "); if (s >= 0) end = from + s; }
    }
    out.push({ off: start, text: t.slice(start, end) });
    if (end >= n) break;
    let ns = t.indexOf(" ", Math.max(end - OV, start + 1)); ns = ns < 0 || ns >= end ? end : ns + 1;
    start = ns > start ? ns : end;
  }
  return out;
}

/** One pass: cut passages for live turns that have none, else embed a few batches of live passages. Returns what it did. */
export async function passageStep(env: Env): Promise<{ action: string; more: boolean }> {
  const todo = (await env.DB.prepare(`SELECT g.id, g.item_id, g.text FROM segments g JOIN items i ON i.id = g.item_id WHERE g.kind != 'ad' AND length(g.text) >= ${MIN} AND i.ep_status = 'live' AND NOT EXISTS (SELECT 1 FROM passages p WHERE p.seg_id = g.id) ORDER BY g.id LIMIT 300`).all<{ id: number; item_id: number; text: string }>()).results;
  if (todo.length) {
    const stmts = todo.flatMap((s) => windowText(s.text).map((w) => env.DB.prepare("INSERT INTO passages (seg_id, item_id, off, text) VALUES (?,?,?,?)").bind(s.id, s.item_id, w.off, w.text)));
    for (let i = 0; i < stmts.length; i += 80) await env.DB.batch(stmts.slice(i, i + 80));
    return { action: `cut ${stmts.length} passages from ${todo.length} turns`, more: true };
  }
  const ai = aiOf(env), vec = (env as any).VECW;
  if (!ai || !vec) return { action: "no AI or VECW binding", more: false };
  const used = (await env.DB.prepare("SELECT neurons FROM kb_embed_usage WHERE day = ?").bind(day() + 1).first<{ neurons: number }>())?.neurons ?? 0; // day+1 = passage ledger, separate from the digest/block/position one
  if (used > DAILY_PASSAGE_NEURONS) return { action: `guard: ${used.toFixed(0)} passage neurons today`, more: false };
  const rows = (await env.DB.prepare("SELECT p.id, p.seg_id, p.item_id, p.text FROM passages p JOIN items i ON i.id = p.item_id WHERE p.embedded = 0 AND i.ep_status = 'live' ORDER BY p.id LIMIT ?").bind(BATCH).all<{ id: number; seg_id: number; item_id: number; text: string }>()).results;
  if (!rows.length) return { action: "nothing to embed", more: false };
  const out = await ai.run(EMBED_MODEL, { text: rows.map((r) => r.text.slice(0, 1500)) });
  const data: number[][] = out?.data ?? [];
  if (data.length !== rows.length || data.some((v) => v.length !== DIMS)) throw new Error(`passage embedding shape ${data.length}/${rows.length}`);
  await vec.upsert(rows.map((r, i) => ({ id: "w" + r.id, values: data[i], metadata: { i: r.item_id, s: r.seg_id } })));
  const est = rows.reduce((a, r) => a + Math.min(r.text.length, 1500), 0) / 4 * NEURONS_PER_MTOK / 1e6 * 1.5;
  await env.DB.batch([
    env.DB.prepare("UPDATE passages SET embedded = 1 WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(rows.map((r) => r.id))),
    env.DB.prepare("INSERT INTO kb_embed_usage (day, neurons) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET neurons = neurons + excluded.neurons").bind(day() + 1, est),
  ]);
  return { action: `embedded ${rows.length} passages`, more: rows.length === BATCH };
}

/** Keeps passages current for new, re-posted and promoted episodes. Runs a few steps (15 s budget), then sleeps 10 s while work remains or 5 minutes. */
export const PASSAGE_HANDLER: Handler = {
  estimate: () => 0,
  async run(env) {
    const t0 = Date.now(); let r = await passageStep(env), n = 1;
    while (r.more && n < 12 && Date.now() - t0 < 15000) { r = await passageStep(env); n++; }
    await enqueue(env, "kb_passages", "main", String(now()), {}, { run_after: now() + (r.more ? 10 : 300) });
    return { result: { ...r, steps: n }, usd: 0 };
  },
};

async function readSpeakers(env: Env): Promise<Map<string, Set<string>>> {
  const rows = (await env.DB.prepare(`SELECT x.speaker FROM (SELECT speaker FROM segments WHERE speaker IS NOT NULL AND speaker NOT LIKE 'Guest%' GROUP BY speaker HAVING COUNT(*) >= 100) x WHERE EXISTS (SELECT 1 FROM segments sg CROSS JOIN items i ON i.id = sg.item_id WHERE sg.speaker = x.speaker AND ${await visibleCond(env, "i")})`).all<{ speaker: string }>()).results;
  const owners = new Map<string, Set<string>>();
  for (const r of rows) for (const t of r.speaker.toLowerCase().split(/\s+/)) if (t.length >= 4) { if (!owners.has(t)) owners.set(t, new Set()); owners.get(t)!.add(r.speaker); }
  return owners;
}
let spkCache: { at: number; owners: Promise<Map<string, Set<string>>> } | null = null;
/** Speakers named in a query by a unique first or last name token (e.g. "lowe", "nekias"), from speakers with 100+ turns and a live episode. Counted on the speaker index alone: joining every turn to its episode took 0.1 to 1.3 s, and an answer asks this eight times at once. */
export async function speakersIn(env: Env, query: string): Promise<string[]> {
  // the read itself is kept, not only its result: an answer's five searches start together, and each used to read every turn again
  if (!spkCache || Date.now() - spkCache.at > 600_000) {
    const mine = { at: Date.now(), owners: readSpeakers(env) }; spkCache = mine;
    mine.owners.catch(() => { if (spkCache === mine) spkCache = null; });
  }
  const owners = await spkCache.owners;
  const out = new Set<string>();
  for (const t of searchTerms(query)) { const o = owners.get(t); if (o && o.size === 1) o.forEach((x) => out.add(x)); }
  return [...out];
}

export interface PassageHit { passage_id: number; seg_id: number; text: string; via: "kw" | "vec" }
const like = (s: string) => `%${s.toLowerCase().replace(/[%_]/g, " ")}%`;

/** Best passages for a query by keyword (bm25) and by meaning, each best first, restricted to visible turns. */
export async function passageLists(env: Env, query: string, f: { show?: string; since?: string; speaker?: string }, numbers?: Promise<number[] | null>): Promise<{ kw: PassageHit[]; vec: PassageHit[]; kwS: PassageHit[]; vecS: PassageHit[]; speakers: string[] }> {
  const speakers = f.speaker ? [] : await speakersIn(env, query);
  const vis = await visibleCond(env, "i");
  const where = [vis, "sg.kind != 'ad'"], args: unknown[] = [];
  if (f.show) { where.push("lower(s.name) LIKE ?"); args.push(like(f.show)); }
  if (f.since) { where.push("i.published_at >= ?"); args.push(f.since); }
  if (f.speaker) { where.push("lower(sg.speaker) LIKE ?"); args.push(like(f.speaker)); }
  const from = "FROM passages p JOIN segments sg ON sg.id = p.seg_id JOIN items i ON i.id = p.item_id JOIN sources s ON s.id = i.source_id";
  let kw: PassageHit[] = [];
  const terms = expandTerms(searchTerms(query));
  if (terms.length) {
    const match = terms.map((t) => `"${t.replace(/"/g, "")}"`).join(" OR ");
    try { kw = (await env.DB.prepare(`SELECT p.id passage_id, p.seg_id, p.text FROM passages_fts JOIN passages p ON p.id = passages_fts.rowid JOIN segments sg ON sg.id = p.seg_id JOIN items i ON i.id = p.item_id JOIN sources s ON s.id = i.source_id WHERE passages_fts MATCH ? AND ${where.join(" AND ")} ORDER BY bm25(passages_fts) LIMIT 60`).bind(match, ...args).all<any>()).results.map((r) => ({ ...r, via: "kw" as const })); } catch { /* passages not migrated */ }
  }
  let vecs: PassageHit[] = [];
  const vec = (env as any).VECW, at = vec ? await (numbers ?? embedQuery(env, query)) : null;
  if (at) {
    try {
      const res = await vec.query(at, { topK: 100, returnMetadata: "none" });
      const ids = (res.matches ?? []).map((m: any) => Number(String(m.id).slice(1))).filter((n: number) => n > 0);
      if (ids.length) {
        const rows = (await env.DB.prepare(`SELECT p.id passage_id, p.seg_id, p.text, sg.speaker ${from} WHERE p.id IN (SELECT value FROM json_each(?)) AND ${where.join(" AND ")}`).bind(JSON.stringify(ids), ...args).all<any>()).results;
        const by = new Map<number, any>(rows.map((r) => [r.passage_id, r]));
        vecs = ids.map((id: number) => by.get(id)).filter(Boolean).map((r: any) => ({ ...r, via: "vec" as const }));
      }
    } catch { /* meaning search unavailable: keyword passages only */ }
  }
  const spk = new Set(speakers);
  let kwS: PassageHit[] = [];
  if (speakers.length) {
    const terms2 = expandTerms(searchTerms(query));
    if (terms2.length) { try { kwS = (await env.DB.prepare(`SELECT p.id passage_id, p.seg_id, p.text FROM passages_fts JOIN passages p ON p.id = passages_fts.rowid JOIN segments sg ON sg.id = p.seg_id JOIN items i ON i.id = p.item_id JOIN sources s ON s.id = i.source_id WHERE passages_fts MATCH ? AND ${where.join(" AND ")} AND sg.speaker IN (SELECT value FROM json_each(?)) ORDER BY bm25(passages_fts) LIMIT 60`).bind(terms2.map((t) => `"${t.replace(/"/g, "")}"`).join(" OR "), ...args, JSON.stringify(speakers)).all<any>()).results.map((r) => ({ ...r, via: "kw" as const })); } catch { /* not migrated */ } }
  }
  return { kw, vec: vecs.slice(0, 100), kwS, vecS: vecs.filter((h: any) => spk.has(h.speaker)), speakers };
}
