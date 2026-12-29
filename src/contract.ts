import { WORDS } from "./nameseed";
import { visibleCond } from "./kbchange";
import type { Env } from "./ingest";
import { searchTerms } from "./ask";
import { sourceLink } from "./kbnames";

/** What every assistant-facing tool returns. Verbatim text and facts only; the assistant writes the answer. */
export const STRENGTHS = ["basketball_iq", "trade_cap", "insider", "off_court", "analytics"] as const;
export type Strength = (typeof STRENGTHS)[number];
export type Grade = "Gold" | "Expert" | "Average" | "Below Average";
export const CLAIM_STATUS = ["confirmed", "sourced_report", "informed_opinion", "hot_take"] as const;
export type ClaimStatus = (typeof CLAIM_STATUS)[number];

export interface Person { name: string; probably: boolean; ratings: Record<Strength, Grade> | null; profile: string | null }
export interface SegmentResult {
  /** BM25 relevance, higher = better (-bm25), rounded; additive field for usage logging and judging weak matches. */
  score?: number;
  id: string; text: string;
  speaker: Person | null;     // null until diarization lands; never a guess without probably=true
  relaying: string | null;
  show: string; episode: string;
  published: string;          // YYYY-MM-DD
  link: string | null;        // timestamp link when known
  kind: "content" | "analysis" | "banter" | "report";
  entities: string[]; context_id: string;
}
export interface ClaimResult {
  id: string; quote: string; claim: string;
  type: string;               // from a fixed list owned by the data-model thread
  status: ClaimStatus;
  speaker: Person | null; relaying: string | null;
  as_of: string;              // when it was said, not when ingested
  context: string | null; superseded_by: string | null;
  show: string; episode: string; link: string | null; entities: string[];
}
export interface ProfileSentence { sentence: string; cites: string[] }
export interface EntityProfile {
  entity: { name: string; type: "player" | "team" | "person"; team_now: string | null };
  profile: ProfileSentence[]; generated: string; unsupported_sentences_dropped: number;
}
export interface TimelineEntry { date: string; kind: "event" | "claim"; text: string; ref: string }

/** Same envelope for every tool. `next` is an opaque cursor; the cap per call is MAX_LIMIT. */
export interface Envelope<T> {
  as_of: string | null;
  searched: number; returned: number;
  next: string | null;
  fallback: "segments" | "chunks" | null;  // "segments": claims empty, text search answered; "chunks": no speaker-attributed segment matched, unattributed text answered
  pending: string[];            // honest gaps: sources still processing
  results: T[];
}
export const DEFAULT_LIMIT = 8, MAX_LIMIT = 20;
export interface SearchParams { query: string; show?: string; since?: string; limit?: number; cursor?: string; as_of?: string }

export const clampLimit = (n?: number) => Math.min(Math.max(Math.floor(n ?? DEFAULT_LIMIT) || DEFAULT_LIMIT, 1), MAX_LIMIT);
export const encodeCursor = (offset: number) => btoa(`o:${offset}`);
export function decodeCursor(c?: string): number {
  if (!c) return 0;
  try { const m = atob(c).match(/^o:(\d{1,6})$/); return m ? Number(m[1]) : 0; } catch { return 0; }
}

const GRADE_SCORE: Record<Grade, number> = { Gold: 3, Expert: 2, Average: 1, "Below Average": 0 };
const STATUS_SCORE: Record<ClaimStatus, number> = { confirmed: 3, sourced_report: 2, informed_opinion: 1, hot_take: 0 };

/** Ranking: recency first, then the speaker's rating on the relevant strength, then claim status. */
export function rankClaims(items: ClaimResult[], strength?: Strength): ClaimResult[] {
  const g = (c: ClaimResult) => (strength && c.speaker?.ratings ? GRADE_SCORE[c.speaker.ratings[strength]] : GRADE_SCORE.Average);
  return [...items].sort((a, b) =>
    b.as_of.localeCompare(a.as_of) || g(b) - g(a) || STATUS_SCORE[b.status] - STATUS_SCORE[a.status]);
}

async function meta(env: Env) {
  const snap = await env.DB.prepare("SELECT MAX(ingested_at) m FROM items").first<{ m: string | null }>();
  return { as_of: snap?.m ?? null, pending: await pendingNotes(env) };
}

/** Expand each term with the other ways it is written, both directions (e.g. coronet <-> kornet). The list is WORDS in src/nameseed.ts. */
const GROUPS = new Map<string, string[]>();
for (const l of WORDS.split("\n")) { const [right, heard] = l.split("="), all = [right, ...heard.split(" ")]; for (const w of all) GROUPS.set(w, w === right ? all : [w, right]); }
export const expandTerms = (terms: string[]): string[] => (terms.length ? [...new Set(terms.flatMap((t) => [t, ...(GROUPS.get(t) ?? [])]))].slice(0, 24) : terms);

export interface SegmentParams extends SearchParams { speaker?: string; include_banter?: boolean; exclude_segment_ids?: number[]; /** Only the results: how fresh the library is and what it lacks are not looked up. */ bare?: boolean }

/** Heuristic: a turn that relays someone else's words ("Doc Rivers talked about this on ...", "Shams reported that ..."). Returns the named person, or "someone else" when the pattern matches without a clear name. Hint only: read the turn before crediting the speaker. */
const RELAY_RE = /\b((?:[A-Z][a-z'’.-]+)(?: [A-Z][a-z'’.-]+){0,2}) (?:talked about (?:this|that|it)|said|told|wrote|reported|mentioned|tweeted|posted|noted|texted|(?:was|were) saying) (?:this |that |on |in |to |about |earlier|last|the )/;
const NOT_NAME = new Set(["I", "He", "She", "They", "We", "It", "You", "And", "But", "So", "Yeah", "Well", "Like", "Because", "Then", "Oh", "Okay", "Now", "Look"]);
export function relayHint(text: string): string | null {
  const m = RELAY_RE.exec(text); if (!m) return null;
  const toks = m[1].trim().split(" "); while (toks.length && NOT_NAME.has(toks[0])) toks.shift();
  return toks.length ? toks.join(" ") : null;
}

interface SegRow { id: number; text: string; speaker: string | null; probably: number; kind: string; start_s: number | null; title: string; url: string | null; published_at: string; show: string; bm: number | null }

/** Segments first (speaker-credited, ads and banter off by default). Falls back to unattributed text chunks only when no segment matches. */
export async function searchSegments(env: Env, p: SegmentParams): Promise<Envelope<SegmentResult>> {
  const limit = clampLimit(p.limit), offset = decodeCursor(p.cursor);
  const base = p.bare ? { as_of: null, pending: [] as string[] } : await meta(env);
  const terms = expandTerms(searchTerms(p.query));
  const empty = { ...base, searched: 0, returned: 0, next: null, fallback: null, results: [] };
  if (!terms.length) return empty;
  const match = terms.map((t) => `"${t.replace(/"/g, "")}"`).join(" OR ");

  const where = ["segments_fts MATCH ?", await visibleCond(env, "i")], args: unknown[] = [match];
  if (!p.include_banter) where.push("sg.kind NOT IN ('ad', 'banter')"); else where.push("sg.kind != 'ad'");
  if (p.show) { where.push("lower(s.name) LIKE ?"); args.push(`%${p.show.toLowerCase()}%`); }
  if (p.since) { where.push("i.published_at >= ?"); args.push(p.since); }
  if (p.speaker) { where.push("lower(sg.speaker) LIKE ?"); args.push(`%${p.speaker.toLowerCase()}%`); }
  let segRows: SegRow[] = [];
  try {
    segRows = (await env.DB.prepare(
      `SELECT sg.id, sg.text, sg.speaker, sg.probably, sg.kind, sg.start_s, i.title, i.url, i.published_at, s.name show, bm25(segments_fts) bm
       FROM segments_fts JOIN segments sg ON sg.id = segments_fts.rowid JOIN items i ON i.id = sg.item_id JOIN sources s ON s.id = i.source_id
       WHERE ${where.join(" AND ")} ORDER BY bm25(segments_fts) LIMIT ? OFFSET ?`,
    ).bind(...args, limit + 1 + (p.exclude_segment_ids?.length ?? 0), offset).all<SegRow>()).results;
    if (p.exclude_segment_ids?.length) { const ex = new Set(p.exclude_segment_ids); segRows = segRows.filter((r) => !ex.has(r.id)); }
  } catch { /* segments table not migrated yet */ }
  if (segRows.length) {
    const more = segRows.length > limit;
    const results: SegmentResult[] = segRows.slice(0, limit).map((r) => ({
      id: `seg_${r.id}`, score: r.bm == null ? undefined : Math.round(-r.bm * 100) / 100, text: r.text,
      speaker: r.speaker ? { name: r.speaker, probably: !!r.probably, ratings: null, profile: null } : null,
      relaying: relayHint(r.text), show: r.show, episode: r.title, published: r.published_at.slice(0, 10),
      link: sourceLink(r.url, r.start_s),
      kind: (r.kind === "report" ? "report" : "analysis"), entities: [], context_id: `ctx_seg_${r.id}`,
    }));
    return { ...base, searched: results.length, returned: results.length, next: more ? encodeCursor(offset + limit) : null, fallback: null, results };
  }
  if (p.speaker) return empty; // chunks carry no speaker, so a speaker filter cannot be answered from them

  const cw = ["chunks_fts MATCH ?", await visibleCond(env, "i")], ca: unknown[] = [match];
  if (p.show) { cw.push("lower(s.name) LIKE ?"); ca.push(`%${p.show.toLowerCase()}%`); }
  if (p.since) { cw.push("i.published_at >= ?"); ca.push(p.since); }
  const rows = (await env.DB.prepare(
    `SELECT c.id chunk_id, c.text, i.title, i.url, i.published_at, s.name show
     FROM chunks_fts JOIN chunks c ON c.id = chunks_fts.rowid JOIN items i ON i.id = c.item_id JOIN sources s ON s.id = i.source_id
     WHERE ${cw.join(" AND ")} AND NOT EXISTS (SELECT 1 FROM segments x WHERE x.item_id = i.id) ORDER BY bm25(chunks_fts) LIMIT ? OFFSET ?`,
  ).bind(...ca, limit + 1, offset).all<{ chunk_id: number; text: string; title: string; url: string | null; published_at: string; show: string }>()).results;
  const more = rows.length > limit;
  const results: SegmentResult[] = rows.slice(0, limit).map((r) => ({
    id: `seg_c${r.chunk_id}`, text: r.text, speaker: null, relaying: null, show: r.show, episode: r.title,
    published: r.published_at.slice(0, 10), link: sourceLink(r.url), kind: "content", entities: [], context_id: `ctx_${r.chunk_id}`,
  }));
  return { ...base, searched: results.length, returned: results.length, next: more ? encodeCursor(offset + limit) : null, fallback: results.length ? "chunks" : null, results };
}

/** Fact claims first (as-of filtered); falls back to text search when none match. */
export async function searchClaims(env: Env, p: SearchParams): Promise<Envelope<ClaimResult | SegmentResult>> {
  try {
    const { searchFacts } = await import("./claims");
    const f = await searchFacts(env, p);
    if (f) return f;
  } catch { /* claims table not migrated yet */ }
  const seg = await searchSegments(env, p);
  return { ...seg, fallback: "segments" };
}

/** Episodes on the old transcription list (Dec 5 2026) that never came in. The Mac has since brought in more than half of that list by another road, so the list alone said 173 were missing when 77 were. */
export const NOT_IN_LIBRARY = "w.status = 'pending' AND w.title NOT IN (SELECT title FROM items WHERE ep_status = 'live')";
export async function pendingNotes(env: Env): Promise<string[]> {
  try {
    const r = await env.DB.prepare(`SELECT source, COUNT(*) n, substr(MIN(published_at), 1, 10) a, substr(MAX(published_at), 1, 10) b FROM whisper_jobs w WHERE ${NOT_IN_LIBRARY} GROUP BY source`).all<{ source: string; n: number; a: string; b: string }>();
    return r.results.map((x) => `${x.source}: ${x.n === 1 ? `the episode of ${x.a} is` : `${x.n} episodes from ${x.a} to ${x.b} are`} not in the library`);
  } catch { return []; }
}
