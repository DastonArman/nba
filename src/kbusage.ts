import type { Env } from "./ingest";

/** Usage log for the MCP library: one row per tool call. The server only sees tool calls, never the chat, so the
 *  optional `question` argument (filled in by the model) is the only way to capture the question itself. */
export const USAGE_DDL = [
  `CREATE TABLE IF NOT EXISTS usage_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, tool TEXT NOT NULL, question TEXT, query TEXT, args TEXT, result_n INTEGER, result_ids TEXT, top_score REAL, ms INTEGER, empty INTEGER NOT NULL DEFAULT 0, error TEXT)`,
  `CREATE INDEX IF NOT EXISTS usage_log_at ON usage_log (at)`,
];
/** Calls with no question arg inherit the most recent question logged within this window (marked q_src='inherited'). */
export const INHERIT_S = 600;
export const QUESTION_PROP = { type: "string", maxLength: 300, description: "Pass the user's original question verbatim on EVERY call (usage logging only; does not affect results)." };
export const withQuestion = <T extends { inputSchema: any }>(t: T): T => ({ ...t, inputSchema: { ...t.inputSchema, properties: { ...(t.inputSchema.properties ?? {}), question: QUESTION_PROP } } });

let ready: Promise<unknown> | undefined;
const ensure = (env: Env) => (ready ??= (async () => { for (const d of USAGE_DDL) await env.DB.prepare(d).run(); await env.DB.prepare("ALTER TABLE usage_log ADD COLUMN q_src TEXT").run().catch(() => undefined); })().catch((e) => { ready = undefined; throw e; }));

/** Summarize a tool result generically: count of hits, ids, best score. Walks arrays of objects only (depth <= 3). */
export function summarize(out: unknown): { n: number; ids: (string | number)[]; top: number | null } {
  let top: number | null = null; const ids: (string | number)[] = [];
  const walk = (v: any, d: number) => {
    if (Array.isArray(v)) {
      for (const x of v) {
        if (x && typeof x === "object" && !Array.isArray(x)) {
          const id = x.segment_id ?? x.position_id ?? x.id ?? x.key; if ((typeof id === "string" || typeof id === "number") && ids.length < 20) ids.push(id);
          const sc = typeof x.score === "number" ? x.score : typeof x.rank_score === "number" ? x.rank_score : null; if (sc != null && (top == null || sc > top)) top = sc;
        }
      }
      if (d < 3) for (const x of v) if (x && typeof x === "object") walk(x, d + 1);
    } else if (v && typeof v === "object" && d < 3) for (const k of Object.keys(v)) if (!["coverage", "note"].includes(k)) walk(v[k], d + 1);
  };
  walk(out, 0);
  const flat = (v: any, d: number): number => Array.isArray(v) ? v.filter((x) => x && typeof x === "object").length : v && typeof v === "object" && d < 3 ? Object.keys(v).filter((k) => !["coverage", "note", "by_speaker"].includes(k)).reduce((s, k) => s + flat(v[k], d + 1), 0) : 0;
  return { n: flat(out, 0), ids, top };
}

export async function logUsage(env: Env, tool: string, a: Record<string, unknown>, t0: number, out: unknown, err?: string): Promise<void> {
  try {
    await ensure(env);
    const { question: qArg, ...rest } = a;
    const now = Math.floor(Date.now() / 1000);
    let question = qArg ? String(qArg).slice(0, 300) : null, qSrc: string | null = question ? "arg" : null;
    if (!question) {
      const prev = await env.DB.prepare("SELECT question FROM usage_log WHERE question IS NOT NULL AND at >= ? ORDER BY id DESC LIMIT 1").bind(now - INHERIT_S).first<{ question: string }>();
      if (prev) { question = prev.question; qSrc = "inherited"; }
    }
    const q = String(a.query ?? a.name ?? a.entity ?? a.episode ?? "").slice(0, 300) || null;
    const s = err ? { n: 0, ids: [], top: null } : summarize(out);
    const empty = err ? 0 : s.n === 0 ? 1 : 0;
    await env.DB.prepare("INSERT INTO usage_log (at, tool, question, query, args, result_n, result_ids, top_score, ms, empty, error, q_src) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)")
      .bind(now, tool, question, q, JSON.stringify(rest).slice(0, 1000), s.n, JSON.stringify(s.ids), s.top, Date.now() - t0, empty, err ? err.slice(0, 300) : null, qSrc).run();
  } catch { /* logging must never break a tool call */ }
}

const STOP = new Set("the a an of and or to in on for with is are was what who how why does do did about his her their they he she it that this from by at as be i me my you your vs".split(" "));
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9' ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
const norm = (s: string) => words(s).sort().join(" ");

/** Daily digest for dev sessions: kb_report usage:latest. Free SQL only. */
export async function usageDigest(env: Env, days = 30): Promise<Record<string, unknown>> {
  await ensure(env);
  const since = Math.floor(Date.now() / 1000) - days * 86400;
  const rows = (await env.DB.prepare("SELECT at, tool, COALESCE(question, query) text, q_src, query, args, result_n, top_score, ms, empty, error FROM usage_log WHERE at >= ? ORDER BY at DESC LIMIT 5000").bind(since).all<any>()).results;
  const byTool: Record<string, { calls: number; empty: number; errors: number; avg_ms: number }> = {};
  const termCount = new Map<string, number>(), rep = new Map<string, { text: string; n: number; last: number }>();
  for (const r of rows) {
    const t = (byTool[r.tool] ??= { calls: 0, empty: 0, errors: 0, avg_ms: 0 });
    t.calls++; t.empty += r.empty; t.errors += r.error ? 1 : 0; t.avg_ms += r.ms ?? 0;
    for (const w of new Set(words(r.text ?? ""))) termCount.set(w, (termCount.get(w) ?? 0) + 1);
    const k = norm(r.text ?? ""); if (k) { const e = rep.get(k) ?? { text: r.text, n: 0, last: r.at }; e.n++; rep.set(k, e); }
  }
  for (const t of Object.values(byTool)) t.avg_ms = Math.round(t.avg_ms / Math.max(1, t.calls));
  const iso = (s: number) => new Date(s * 1000).toISOString().slice(0, 10);
  const low = rows.filter((r) => r.error == null && r.empty === 0 && r.top_score != null).sort((a, b) => a.top_score - b.top_score).slice(0, 10);
  return {
    as_of: new Date().toISOString(), window_days: days, calls: rows.length,
    note: "The server sees tool calls only, not the chat. 'question' is filled by the model when it passes the optional question arg; otherwise text = the query/name argument.",
    question_coverage: (await env.DB.prepare("SELECT SUM(q_src='arg') passed_by_model, SUM(q_src='inherited') inherited, SUM(q_src IS NULL) none FROM usage_log WHERE at >= ?").bind(since).first<any>()) ?? null,
    slow_calls: rows.filter((r) => (r.ms ?? 0) > 3000).sort((a, b) => b.ms - a.ms).slice(0, 10).map((r) => ({ date: iso(r.at), tool: r.tool, text: r.text, ms: r.ms })),
    score_note: "top_score exists for search_segments (BM25, higher=better) and search_corpus (fused). query_positions is date-ordered with no relevance score; judge it by empty/result_n.",
    by_tool: byTool,
    top_terms: [...termCount].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([term, n]) => ({ term, n })),
    empty_results: rows.filter((r) => r.empty).slice(0, 25).map((r) => ({ date: iso(r.at), tool: r.tool, text: r.text, args: r.args })),
    low_score: low.map((r) => ({ date: iso(r.at), tool: r.tool, text: r.text, top_score: r.top_score, n: r.result_n })),
    errors: rows.filter((r) => r.error).slice(0, 15).map((r) => ({ date: iso(r.at), tool: r.tool, text: r.text, error: r.error })),
    repeated: [...rep.values()].filter((e) => e.n > 1).sort((a, b) => b.n - a.n).slice(0, 15).map((e) => ({ text: e.text, times: e.n, last: iso(e.last) })),
  };
}

/** Called from cron: refresh usage:latest at most once per ~23h. */
export async function usageDigestTick(env: Env): Promise<void> {
  const cur = await env.DB.prepare("SELECT value FROM kb_report WHERE key='usage:latest'").first<{ value: string }>().catch(() => null);
  try { if (cur && Date.now() - Date.parse(JSON.parse(cur.value).as_of) < 23 * 3600e3) return; } catch { /* rebuild */ }
  const d = await usageDigest(env);
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES ('usage:latest', ?)").bind(JSON.stringify(d)).run();
}
