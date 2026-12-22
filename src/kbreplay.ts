import type { Env } from "./ingest";
import { getSetting, setSetting } from "./jobs";
import { runKbTool } from "./kbtools";
import { getEvidence } from "./kbevidence";
import { checkAnswer } from "./kbanswercheck";

/** Answer-quality replay (Dec 16 plan). Two cheap layers:
 *  1. Retrieval eval ($0): runs the tool code directly on a fixed question set, in 'legacy' (search_corpus) and 'evidence' (get_evidence) modes,
 *     and records where the known source turn ranks. Driven by the cron, results in replay_eval.
 *  2. Model replay (Haiku 5.5 weekly, Sonnet 5.5 A/B only on request, at most monthly): Anthropic Messages API + MCP connector against the LIVE server,
 *     full tool trace stored. Every paid call goes through reserveEval(): HARD CAP $5/month for answer evals, enforced here in code. */
export const EVAL_CAP_USD = 5;
export const PRICES: Record<string, { in: number; out: number }> = { "claude-haiku-5-5": { in: 0.10, out: 0.50 }, "claude-sonnet-5-5": { in: 2, out: 10 }, "claude-sonnet-5-6": { in: 2, out: 10 } }; // USD per MTok, checked Dec 16 2026
export const MODELS = { haiku: "claude-haiku-5-5", sonnet: "claude-sonnet-5-5" };
export const MCP_BETA = "mcp-client-2025-11-20";
export const REPLAY_PREFIX = "[replay] ";
const now = () => Math.floor(Date.now() / 1000);
const monthStart = (t = now()) => { const d = new Date(t * 1000); return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000); };

export const REPLAY_DDL = [
  "CREATE TABLE IF NOT EXISTS replay_qs (qid TEXT PRIMARY KEY, set_name TEXT NOT NULL, question TEXT NOT NULL, speaker TEXT, expected_seg INTEGER, claim_terms TEXT, frozen TEXT, split TEXT, active INTEGER NOT NULL DEFAULT 1)",
  "CREATE TABLE IF NOT EXISTS replay_eval (run TEXT NOT NULL, qid TEXT NOT NULL, mode TEXT NOT NULL, rank INTEGER, via TEXT, n_hits INTEGER, top TEXT, ms INTEGER, err TEXT, PRIMARY KEY (run, qid, mode))",
  "CREATE TABLE IF NOT EXISTS replay_runs (id TEXT PRIMARY KEY, kind TEXT NOT NULL, model TEXT NOT NULL, tools_mode TEXT, sets TEXT, at INTEGER NOT NULL, status TEXT NOT NULL, usd REAL NOT NULL DEFAULT 0, note TEXT)",
  "CREATE TABLE IF NOT EXISTS replay_items (run_id TEXT NOT NULL, qid TEXT NOT NULL, question TEXT, answer TEXT, trace TEXT, in_tok INTEGER, out_tok INTEGER, usd REAL, err TEXT, scored TEXT, PRIMARY KEY (run_id, qid))",
  "CREATE TABLE IF NOT EXISTS eval_ledger (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, run_id TEXT, usd REAL NOT NULL, note TEXT)",
];
let ready: Promise<unknown> | undefined;
export const ensureReplay = (env: Env) => (ready ??= (async () => { for (const d of REPLAY_DDL) await env.DB.prepare(d).run(); })().catch((e) => { ready = undefined; throw e; }));

/** Monthly cap: $5 constant, lowered by eval_cap_usd, plus a one-time bonus only for the month it names (setting eval_cap_bonus="2026-12:1" = +$1 in Dec 2026, at most +$2). It expires on its own. */
export async function evalCap(env: Env): Promise<number> {
  const base = Math.min(EVAL_CAP_USD, Number(await getSetting(env, "eval_cap_usd")) || EVAL_CAP_USD);
  const m = /^(\d{4}-\d{2}):(\d+(?:\.\d+)?)$/.exec(await getSetting(env, "eval_cap_bonus"));
  return m && m[1] === new Date().toISOString().slice(0, 7) ? base + Math.min(2, Number(m[2])) : base;
}
/** Spend guard. Returns true and books `usd` when this month's eval spend plus usd stays within the cap; otherwise false and books nothing. */
export async function reserveEval(env: Env, usd: number, runId: string | null, note: string): Promise<boolean> {
  await ensureReplay(env);
  const cap = await evalCap(env);
  const r = await env.DB.prepare("INSERT INTO eval_ledger (ts, run_id, usd, note) SELECT ?, ?, ?, ? WHERE (SELECT COALESCE(SUM(usd),0) FROM eval_ledger WHERE ts >= ?) + ? <= ?").bind(now(), runId, usd, note, monthStart(), usd, cap).run();
  return (r.meta.changes ?? 0) > 0;
}
/** Replace a reservation with the real cost (never lets the ledger go negative). */
export const settleEval = (env: Env, runId: string | null, delta: number, note: string) => env.DB.prepare("INSERT INTO eval_ledger (ts, run_id, usd, note) VALUES (?,?,?,?)").bind(now(), runId, delta, note).run();
export async function evalSpent(env: Env): Promise<number> { await ensureReplay(env); return (await env.DB.prepare("SELECT COALESCE(SUM(usd),0) s FROM eval_ledger WHERE ts >= ?").bind(monthStart()).first<{ s: number }>())?.s ?? 0; }
export const costOf = (model: string, inTok: number, outTok: number) => { const p = PRICES[model] ?? PRICES["claude-sonnet-5-5"]; return (inTok * p.in + outTok * p.out) / 1e6; };

// ---------- 1. retrieval eval ($0) ----------
export function evidenceRank(out: any, seg: number): { rank: number | null; via: string | null } {
  const hs: any[] = out?.hits ?? [];
  const i = hs.findIndex((h) => h.segment_id === seg);
  return i >= 0 ? { rank: i + 1, via: "hits" } : { rank: null, via: null };
}
export function legacyRank(out: any, seg: number): { rank: number | null; via: string | null } {
  const ss: any[] = out?.segments?.results ?? [];
  const i = ss.findIndex((h) => h.segment_id === seg);
  if (i >= 0) return { rank: i + 1, via: "segments" };
  const rr: any[] = out?.ranked ?? [];
  const j = rr.findIndex((h) => h.segment_id === seg);
  return j >= 0 ? { rank: j + 1, via: "ranked-only" } : { rank: null, via: null };
}
const snip = (t: unknown) => String(t ?? "").replace(/\s+/g, " ").slice(0, 220);
async function evalOne(env: Env, run: string, q: any, mode: string) {
  const t0 = Date.now(); let out: any, err: string | null = null;
  try {
    const args: any = { query: q.question, ...(q.speaker ? { speaker: q.speaker } : {}) };
    out = mode.startsWith("evidence") ? await getEvidence(env, { ...args, ...(mode.includes(":") ? { rerank_variant: mode.split(":")[1] } : {}) }) : await runKbTool(env, "search_corpus", { ...args, limit: 8 });
  } catch (e) { err = String(e).slice(0, 200); }
  const r = q.expected_seg ? (mode.startsWith("evidence") ? evidenceRank(out, q.expected_seg) : legacyRank(out, q.expected_seg)) : { rank: null, via: null };
  const list: any[] = mode.startsWith("evidence") ? out?.hits ?? [] : [...(out?.segments?.results ?? []), ...(out?.ranked ?? [])];
  const top = list.slice(0, 5).map((h) => ({ seg: h.segment_id, who: h.speaker, show: h.show, text: snip(h.text) }));
  await env.DB.prepare("INSERT OR REPLACE INTO replay_eval (run, qid, mode, rank, via, n_hits, top, ms, err) VALUES (?,?,?,?,?,?,?,?,?)").bind(run, q.qid, mode, r.rank, r.via ? r.via + (out?.timings_ms ? ";" + JSON.stringify(out.timings_ms) : "") : out?.timings_ms ? ";" + JSON.stringify(out.timings_ms) : null, list.length, JSON.stringify(top), Date.now() - t0, err).run();
}
/** Cron step: while settings reval_run is set, run up to 4 pending (question, mode) pairs per tick. Start one by setting reval_run=<name> and reval_modes=legacy,evidence (and optional reval_sets). */
export async function revalTick(env: Env): Promise<void> {
  const run = await getSetting(env, "reval_run"); if (!run || run === "0") return;
  await ensureReplay(env);
  const modes = (await getSetting(env, "reval_modes")).split(",").filter((m) => m === "legacy" || m.startsWith("evidence")), sets = (await getSetting(env, "reval_sets")).split(",").filter(Boolean);
  if (!modes.length) return;
  const qs = (await env.DB.prepare("SELECT * FROM replay_qs WHERE active = 1 AND frozen IS NULL ORDER BY qid").all<any>()).results.filter((q) => !sets.length || sets[0] === "0" || sets.includes(q.set_name));
  const done = new Set((await env.DB.prepare("SELECT qid || '|' || mode k FROM replay_eval WHERE run = ?").bind(run).all<{ k: string }>()).results.map((r) => r.k));
  const todo: [any, string][] = []; for (const q of qs) for (const m of modes) if (!done.has(`${q.qid}|${m}`)) todo.push([q, m]);
  if (!todo.length) { await setSetting(env, "reval_run", "0"); return; }
  await Promise.all(todo.slice(0, Math.min(12, Math.max(1, Number(await getSetting(env, "reval_n")) || 4))).map(([q, m]) => evalOne(env, run, q, m)));
}
