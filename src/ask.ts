import type { Env } from "./ingest";
import { generateJson, LlmError, modelName } from "./llm";

export interface Excerpt {
  n: number; chunk_id: number; text: string; item_id: number; title: string;
  url: string | null; published_at: string; author: string; source: string;
}
export interface Evidence {
  id: number;            // display number, matches summary cites
  quote: string;
  who: string;           // speaker/author named in the excerpt, "" if unknown
  relaying: string;      // original reporter when the speaker is relaying someone else's report
  strength: 1 | 2 | 3;   // 3 = direct take on the subject, 1 = incidental
  excerpt: Excerpt;
}
export interface SummaryPoint { text: string; cites: number[]; split: boolean }
export interface Answer {
  status: "ok" | "none" | "error";
  summary: SummaryPoint[];
  evidence: Evidence[];
  dropped: number;
  retrieved: number;
  error?: string;
  model: string;
}

const STOP = new Set(("what who whom whose which when where why how does did do doing done is are was were be been being has have had having " +
  "the and for with about from that this these those there their they them his her its you your our can could would should will just " +
  "think thinks thought thoughts people say says said saying talk talking lately recently season seasons year years new any some " +
  "tell give show me us all more most much many very really also than then into out over under up down off on in at by of to an a it as or if but not").split(" "));
const ALIASES: Record<string, string[]> = { wemby: ["wembanyama"], kd: ["durant"], giannis: ["antetokounmpo"], jokic: ["jokić"], luka: ["doncic", "dončić"] };

export function searchTerms(q: string): string[] {
  const out = new Set<string>();
  for (const w of q.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []) {
    const t = w.replace(/'s$/, "");
    if (t.length < 3 || STOP.has(t)) continue;
    out.add(t);
    for (const a of ALIASES[t] ?? []) out.add(a);
  }
  return [...out].slice(0, 12);
}

export async function retrieve(env: Env, q: string, limit = 10): Promise<Excerpt[]> {
  const terms = searchTerms(q);
  if (!terms.length) return [];
  const match = terms.map((t) => `"${t.replace(/"/g, "")}"`).join(" OR ");
  const rows = (await env.DB.prepare(
    `SELECT c.id chunk_id, c.text, i.id item_id, i.title, i.url, i.published_at, i.author, s.name source
     FROM chunks_fts JOIN chunks c ON c.id = chunks_fts.rowid JOIN items i ON i.id = c.item_id JOIN sources s ON s.id = i.source_id
     WHERE chunks_fts MATCH ? ORDER BY bm25(chunks_fts) LIMIT ?`,
  ).bind(match, limit).all<Omit<Excerpt, "n">>()).results;
  return rows.map((r, i) => ({ ...r, n: i + 1 }));
}

// NFKC folds non-breaking hyphens, fullwidth marks and similar lookalikes (gpt-oss emits U+2011); the rest maps dashes and curly quotes.
export const norm = (s: string) =>
  s.normalize("NFKC").toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[\u2010-\u2015\u2212]/g, "-").replace(/\s+/g, " ").trim();

/** A quote is verified only if it appears verbatim (modulo whitespace/quote style) in the cited excerpt. "…" splits it into parts that must each appear. */
export function quoteInText(quote: string, text: string): boolean {
  const t = norm(text);
  const parts = norm(quote).split(/…|\.\.\./).map((p) => p.trim()).filter((p) => p.length >= 8);
  return parts.length > 0 && parts.every((p) => t.includes(p));
}

const SYSTEM = `You answer questions about NBA using ONLY the numbered excerpts provided. No outside knowledge; never state which team a player is on unless an excerpt says so.
Step 1, "evidence": pick the passages that directly answer the question (max 8). Each has: excerpt number; a VERBATIM quote copied exactly from that excerpt (max 300 characters, trim to the strongest sentence); "who", the person speaking or writing if the excerpt names them, else ""; "relaying", the original reporter if the speaker is passing along someone else's report (e.g. "Brian Windhorst, ESPN"), else ""; "strength": 3 = a clear opinion, analysis or report about the subject, 2 = useful context, 1 = incidental (play-by-play, ballots or lists without reasoning, passing mentions, ads).
Skip passages that do not say anything about the subject.
Step 2, "summary": 2 to 4 points answering the question directly, each under 25 words, plain language, no "the speaker" or "the host". Name the person or show. Each point lists "cites": the 1-based positions of the evidence items that support it. Set "split" true when the point is about a disagreement or uncertainty between sources. If excerpts disagree, say so in a split point.
If the excerpts do not address the question, return empty lists.`;

const SCHEMA = {
  type: "OBJECT",
  properties: {
    evidence: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { excerpt: { type: "INTEGER" }, quote: { type: "STRING" }, who: { type: "STRING" }, relaying: { type: "STRING" }, strength: { type: "INTEGER" } },
        required: ["excerpt", "quote", "who", "relaying", "strength"],
      },
    },
    summary: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { text: { type: "STRING" }, cites: { type: "ARRAY", items: { type: "INTEGER" } }, split: { type: "BOOLEAN" } },
        required: ["text", "cites", "split"],
      },
    },
  },
  required: ["evidence", "summary"],
};

export async function answer(env: Env, q: string): Promise<{ result: Answer; excerpts: Excerpt[] }> {
  const model = modelName(env);
  const excerpts = await retrieve(env, q);
  const base = { summary: [] as SummaryPoint[], evidence: [] as Evidence[], dropped: 0, retrieved: excerpts.length, model };
  if (!excerpts.length) return { result: { ...base, status: "none" }, excerpts };
  const user = `Question: ${q}\n\n` + excerpts.map((e) =>
    `[${e.n}] ${e.source} — "${e.title}" (${e.published_at.slice(0, 10)})\n${e.text}`).join("\n\n---\n\n");
  try {
    const { data, model: used } = await generateJson(env, SYSTEM, user, SCHEMA);
    base.model = used;
    const v = verify(data as Raw, excerpts);
    return { result: { ...base, ...v }, excerpts };
  } catch (e) {
    const err = e as Error;
    const msg = e instanceof LlmError && e.status === 429 ? "Free-tier limit hit. Try again in a minute."
      : err.name === "TimeoutError" || err.name === "AbortError" ? "Gemini timed out. Try again, or ask a narrower question." : err.message;
    return { result: { ...base, status: "error", error: msg }, excerpts };
  }
}

interface Raw {
  evidence?: { excerpt: number; quote: string; who?: string; relaying?: string; strength?: number }[];
  summary?: { text: string; cites?: number[]; split?: boolean }[];
}

/** Keep only evidence whose quote appears verbatim in its excerpt; renumber; keep only summary points that still cite something real. */
export function verify(raw: Raw, excerpts: Excerpt[]): { summary: SummaryPoint[]; evidence: Evidence[]; dropped: number; status: "ok" | "none" } {
  const remap = new Map<number, number>();
  const evidence: Evidence[] = [];
  let dropped = 0;
  (raw.evidence ?? []).forEach((c, i) => {
    const ex = excerpts.find((e) => e.n === c.excerpt);
    if (!ex || !quoteInText(c.quote ?? "", ex.text)) { dropped++; return; }
    const who = (c.who ?? "").trim(), relaying = (c.relaying ?? "").trim();
    // A name the excerpt never mentions is a guess; drop it rather than show it.
    const named = (n: string) => !n || n.split(/\s+/).every((w) => norm(ex.text + " " + ex.author).includes(norm(w)));
    const id = evidence.length + 1;
    remap.set(i + 1, id);
    evidence.push({ id, quote: c.quote, who: named(who) ? who : "", relaying: named(relaying) ? relaying : "",
      strength: Math.min(3, Math.max(1, Math.round(c.strength ?? 2))) as 1 | 2 | 3, excerpt: ex });
  });
  const summary: SummaryPoint[] = [];
  for (const p of raw.summary ?? []) {
    const cites = [...new Set((p.cites ?? []).map((c) => remap.get(c)).filter((c): c is number => !!c))].sort((a, b) => a - b);
    if (p.text && cites.length) summary.push({ text: p.text.trim(), cites, split: !!p.split }); else dropped++;
  }
  return { summary: summary.slice(0, 4), evidence, dropped, status: evidence.length && summary.length ? "ok" : "none" };
}
