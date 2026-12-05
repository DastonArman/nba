import type { Env } from "./ingest";
import { generateJson, LlmError, modelName } from "./llm";

export interface Excerpt {
  n: number; chunk_id: number; text: string; item_id: number; title: string;
  url: string | null; published_at: string; author: string; source: string;
}
export interface Claim { claim: string; quote: string; excerpt: Excerpt }
export interface Answer {
  status: "ok" | "none" | "error";
  claims: Claim[];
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

export async function retrieve(env: Env, q: string, limit = 8): Promise<Excerpt[]> {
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

export const SYSTEM = `You answer questions about NBA using ONLY the numbered excerpts provided. No outside knowledge; never state which team a player is on unless an excerpt says so.
Return claims. Each claim: one sentence in your own words attributing the view to its author or source, the excerpt number, and a VERBATIM quote (max 300 characters) copied exactly from that excerpt.
If excerpts disagree, give each side as its own claim. If the excerpts do not address the question, return an empty claims list. Max 6 claims.`;

export const SCHEMA = {
  type: "OBJECT",
  properties: {
    claims: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { claim: { type: "STRING" }, excerpt: { type: "INTEGER" }, quote: { type: "STRING" } },
        required: ["claim", "excerpt", "quote"],
      },
    },
  },
  required: ["claims"],
};

export const buildUser = (q: string, excerpts: Excerpt[]) => `Question: ${q}\n\n` + excerpts.map((e) =>
  `[${e.n}] ${e.source} — "${e.title}" (${e.published_at.slice(0, 10)})\n${e.text}`).join("\n\n---\n\n");

export async function answer(env: Env, q: string): Promise<{ result: Answer; excerpts: Excerpt[] }> {
  const model = modelName(env);
  const excerpts = await retrieve(env, q);
  const base = { claims: [] as Claim[], dropped: 0, retrieved: excerpts.length, model };
  if (!excerpts.length) return { result: { ...base, status: "none" }, excerpts };
  const user = buildUser(q, excerpts);
  try {
    const { data, model: used } = await generateJson(env, SYSTEM, user, SCHEMA);
    base.model = used;
    const out = data as { claims?: { claim: string; excerpt: number; quote: string }[] };
    const claims: Claim[] = [];
    let dropped = 0;
    for (const c of out.claims ?? []) {
      const ex = excerpts.find((e) => e.n === c.excerpt);
      if (ex && c.claim && quoteInText(c.quote ?? "", ex.text)) claims.push({ claim: c.claim, quote: c.quote, excerpt: ex });
      else dropped++;
    }
    return { result: { ...base, status: claims.length ? "ok" : "none", claims, dropped }, excerpts };
  } catch (e) {
    const err = e as Error;
    const msg = e instanceof LlmError && e.status === 429 ? "Free-tier limit hit. Try again in a minute."
      : err.name === "TimeoutError" || err.name === "AbortError" ? "Gemini timed out. Try again, or ask a narrower question." : err.message;
    return { result: { ...base, status: "error", error: msg }, excerpts };
  }
}
