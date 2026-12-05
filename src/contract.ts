import type { Env } from "./ingest";
import { searchTerms } from "./ask";

/** What every assistant-facing tool returns. Verbatim text and facts only; the assistant writes the answer. */
export interface Person { name: string; probably: boolean; ratings: Record<string, string> | null; profile: string | null }
export interface SegmentResult {
  id: string;
  text: string;
  speaker: Person | null;     // null until diarization lands; never a guess without probably=true
  relaying: string | null;
  show: string;
  episode: string;
  published: string;          // YYYY-MM-DD
  link: string | null;        // timestamp link when known
  kind: "content" | "analysis" | "banter" | "report";
  entities: string[];
  context_id: string;
}
export interface SearchResponse {
  as_of: string | null;       // newest ingest time in the library, UTC
  searched: number;
  returned: number;
  pending: string[];          // honest gaps: sources still processing
  results: SegmentResult[];
}
export interface SearchParams { query: string; show?: string; since?: string; limit?: number }

export async function searchSegments(env: Env, p: SearchParams): Promise<SearchResponse> {
  const limit = Math.min(Math.max(p.limit ?? 8, 1), 20);
  const terms = searchTerms(p.query);
  const snap = await env.DB.prepare("SELECT MAX(ingested_at) m FROM items").first<{ m: string | null }>();
  const pending = await pendingNotes(env);
  const base = { as_of: snap?.m ?? null, pending };
  if (!terms.length) return { ...base, searched: 0, returned: 0, results: [] };
  const match = terms.map((t) => `"${t.replace(/"/g, "")}"`).join(" OR ");
  const where = ["chunks_fts MATCH ?"], args: unknown[] = [match];
  if (p.show) { where.push("lower(s.name) LIKE ?"); args.push(`%${p.show.toLowerCase()}%`); }
  if (p.since) { where.push("i.published_at >= ?"); args.push(p.since); }
  const rows = (await env.DB.prepare(
    `SELECT c.id chunk_id, c.text, i.title, i.url, i.published_at, s.name show
     FROM chunks_fts JOIN chunks c ON c.id = chunks_fts.rowid JOIN items i ON i.id = c.item_id JOIN sources s ON s.id = i.source_id
     WHERE ${where.join(" AND ")} ORDER BY bm25(chunks_fts) LIMIT ?`,
  ).bind(...args, limit).all<{ chunk_id: number; text: string; title: string; url: string | null; published_at: string; show: string }>()).results;
  const results: SegmentResult[] = rows.map((r) => ({
    id: `seg_${r.chunk_id}`, text: r.text, speaker: null, relaying: null, show: r.show, episode: r.title,
    published: r.published_at.slice(0, 10), link: r.url, kind: "content", entities: [], context_id: `ctx_${r.chunk_id}`,
  }));
  return { ...base, searched: rows.length, returned: results.length, results };
}

async function pendingNotes(env: Env): Promise<string[]> {
  try {
    const r = await env.DB.prepare("SELECT source, COUNT(*) n FROM whisper_jobs WHERE status = 'pending' GROUP BY source").all<{ source: string; n: number }>();
    return r.results.map((x) => `${x.source}: ${x.n} episode${x.n === 1 ? "" : "s"} not processed yet`);
  } catch { return []; }
}
