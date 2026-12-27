import type { Env } from "./ingest";
import { anthropicUrl, paidFetch } from "./spend";
import { getSetting, takeLease } from "./jobs";
import { sha256Hex } from "./oauth";
import { MODELS, MCP_BETA, REPLAY_PREFIX, costOf, ensureReplay, reserveEval, settleEval } from "./kbreplay";

/** Model replay: Anthropic Messages API + MCP connector against the LIVE library server, one request per question (the connector runs the tool loop server-side).
 *  Full trace stored. Calls to the library are tagged by the "[replay] " question prefix so usage:latest and the log_answer trial ignore them. */
const DEFAULT_MCP_URL = "https://nba-kb.nba-kb-sh4q6.workers.dev/mcp";
export const SYSTEM = `You answer one NBA question using the connected NBA library tools (podcast and newsletter transcripts). Answer the way a careful research assistant would: quote verbatim, credit the speaker by name, cite show, episode and date, report dissent, say plainly when the library has nothing.
This is an automated replay: on EVERY tool call pass the optional \`question\` argument as "${REPLAY_PREFIX}" followed by the question text, and do NOT call log_answer.`;
const EST_IN_TOK = 90_000, EST_OUT_TOK = 4_000, MAX_TOOL_LOOPS = 2;

export const estimateUsd = (model: string) => costOf(model, EST_IN_TOK, EST_OUT_TOK);

/** Pull the answer text and a compact trace out of a Messages response. */
export function parseResponse(j: any): { answer: string; trace: { tool: string; input: unknown; result: string; error: boolean }[]; in_tok: number; out_tok: number; stop: string | null } {
  const content: any[] = j?.content ?? [], trace: any[] = [], uses = new Map<string, any>();
  for (const b of content) {
    if (b.type === "mcp_tool_use" || b.type === "tool_use") { const t = { tool: b.name, input: b.input, result: "", error: false }; uses.set(b.id, t); trace.push(t); }
    else if (b.type === "mcp_tool_result" || b.type === "tool_result") { const t = uses.get(b.tool_use_id); const txt = typeof b.content === "string" ? b.content : (b.content ?? []).map((c: any) => c.text ?? "").join(""); if (t) { t.result = txt.slice(0, 40_000); t.error = !!b.is_error; } }
  }
  const answer = content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
  return { answer, trace, in_tok: j?.usage?.input_tokens ?? 0, out_tok: j?.usage?.output_tokens ?? 0, stop: j?.stop_reason ?? null };
}

async function mintToken(env: Env): Promise<{ token: string; hash: string }> {
  const raw = crypto.getRandomValues(new Uint8Array(24)), token = "rp_" + [...raw].map((b) => b.toString(16).padStart(2, "0")).join(""), hash = await sha256Hex(token);
  await env.DB.prepare("INSERT INTO oauth_tokens (token_hash, kind, client_id, family, expires_at) VALUES (?,?,?,?,?)").bind(hash, "access", "replay", "replay", Math.floor(Date.now() / 1000) + 1800).run();
  return { token, hash };
}

async function callMessages(env: Env, body: unknown, signal: AbortSignal): Promise<any> {
  if (!env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY not set");
  const res = await paidFetch(env, anthropicUrl(env), { method: "POST", signal, headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "anthropic-beta": MCP_BETA }, body: JSON.stringify(body) });
  const txt = await res.text(); if (!res.ok) throw new Error(`messages ${res.status}: ${txt.slice(0, 300)}`);
  return JSON.parse(txt);
}

async function runQuestion(env: Env, run: any, q: any, token: string): Promise<void> {
  const est = estimateUsd(run.model);
  if (!(await reserveEval(env, est, run.id, `reserve ${run.model} ${q.qid}`))) { await env.DB.prepare("UPDATE replay_runs SET status='capped', note='monthly eval cap reached' WHERE id = ?").bind(run.id).run(); return; }
  let used = { in: 0, out: 0 }, err: string | null = null, parsed: ReturnType<typeof parseResponse> | null = null;
  try {
    const frozen = q.frozen as string | null;
    const base: any = { model: run.model, max_tokens: 4000, system: frozen ? "You answer one NBA question using ONLY the library results provided. Quote verbatim, credit the speaker, cite show, episode and date; say plainly when the results do not answer it." : SYSTEM };
    let messages: any[] = [{ role: "user", content: frozen ? `${q.question}\n\nLibrary results:\n${frozen}` : q.question }];
    const url = (await getSetting(env, "replay_mcp_url")) !== "0" ? await getSetting(env, "replay_mcp_url") : DEFAULT_MCP_URL;
    const ac = AbortSignal.timeout(110_000);
    for (let loop = 0; loop <= MAX_TOOL_LOOPS; loop++) {
      const body = frozen ? { ...base, messages } : { ...base, messages, mcp_servers: [{ type: "url", url, name: "nba", authorization_token: token }], tools: [{ type: "mcp_toolset", mcp_server_name: "nba" }] };
      const j = await callMessages(env, body, ac), p = parseResponse(j);
      used = { in: used.in + p.in_tok, out: used.out + p.out_tok };
      parsed = parsed ? { ...p, trace: [...parsed.trace, ...p.trace], answer: p.answer || parsed.answer } : p;
      if (j.stop_reason !== "pause_turn") break;
      messages = [...messages, { role: "assistant", content: j.content }];
    }
  } catch (e) { err = String(e).slice(0, 300); }
  const actual = costOf(run.model, used.in, used.out);
  await settleEval(env, run.id, actual - est, `settle ${run.model} ${q.qid}`);
  await env.DB.prepare("INSERT OR REPLACE INTO replay_items (run_id, qid, question, answer, trace, in_tok, out_tok, usd, err) VALUES (?,?,?,?,?,?,?,?,?)").bind(run.id, q.qid, q.question, parsed?.answer ?? null, JSON.stringify(parsed?.trace ?? []).slice(0, 400_000), used.in, used.out, actual, err).run();
  await env.DB.prepare("UPDATE replay_runs SET usd = usd + ? WHERE id = ?").bind(actual, run.id).run();
}

/** Create a run over the given sets. kind: weekly | ab | adhoc. */
export async function createRun(env: Env, o: { kind: string; model?: string; sets: string[]; note?: string }): Promise<string> {
  await ensureReplay(env);
  const id = `${o.kind}-${new Date().toISOString().slice(0, 10)}-${Math.random().toString(36).slice(2, 6)}`;
  await env.DB.prepare("INSERT INTO replay_runs (id, kind, model, tools_mode, sets, at, status, note) VALUES (?,?,?,?,?,?,?,?)").bind(id, o.kind, o.model ?? MODELS.haiku, await getSetting(env, "tools_mode"), o.sets.join(","), Math.floor(Date.now() / 1000), "running", o.note ?? null).run();
  return id;
}

/** Cron: weekly Haiku run on Sundays after 08:00 UTC; then 2 questions per tick for the oldest running run. */
export async function replayTick(env: Env): Promise<void> {
  if (!env.ANTHROPIC_API_KEY) return;
  await ensureReplay(env);
  const d = new Date();
  if (d.getUTCDay() === 0 && d.getUTCHours() >= 8 && (await getSetting(env, "replay_weekly")) !== "off") {
    const last = await env.DB.prepare("SELECT MAX(at) t FROM replay_runs WHERE kind='weekly'").first<{ t: number | null }>();
    if (!last?.t || Date.now() / 1000 - last.t > 6 * 86400) {
      await refreshRealSet(env);
      await createRun(env, { kind: "weekly", sets: ["dev", "lockbox", "real", "canary", "audit"] });
    }
  }
  const run = await env.DB.prepare("SELECT * FROM replay_runs WHERE status = 'running' ORDER BY at LIMIT 1").first<any>();
  if (!run) return;
  // a question can take 110 s and the cron fires every 60 s: without this the next tick pays for the same question again
  const release = await takeLease(env, "replay", 240);
  if (!release) return;
  try { await replayStep(env, run); } finally { await release(); }
}

async function replayStep(env: Env, run: any): Promise<void> {
  const sets = String(run.sets).split(",");
  const qs = (await env.DB.prepare("SELECT * FROM replay_qs WHERE active = 1 ORDER BY qid").all<any>()).results.filter((q) => sets.includes(q.set_name) || (q.split && sets.includes(q.split)));
  const done = new Set((await env.DB.prepare("SELECT qid FROM replay_items WHERE run_id = ?").bind(run.id).all<{ qid: string }>()).results.map((r) => r.qid));
  const todo = qs.filter((q) => !done.has(q.qid));
  if (!todo.length) { await env.DB.prepare("UPDATE replay_runs SET status = 'ran' WHERE id = ? AND status = 'running'").bind(run.id).run(); return; }
  const { token, hash } = await mintToken(env);
  try { await Promise.all(todo.slice(0, 2).map((q) => runQuestion(env, run, q, token))); }
  finally { await env.DB.prepare("UPDATE oauth_tokens SET revoked = 1 WHERE token_hash = ?").bind(hash).run(); }
}

/** Real questions from the last 7 days of log_answer (distinct, newest first, max 10, never replay rows) become the 'real' set. */
export async function refreshRealSet(env: Env): Promise<number> {
  await env.DB.prepare("UPDATE replay_qs SET active = 0 WHERE set_name = 'real'").run();
  const rs = (await env.DB.prepare("SELECT id, question FROM usage_answers WHERE at >= ? AND question IS NOT NULL AND question NOT LIKE ? ORDER BY id DESC LIMIT 60").bind(Math.floor(Date.now() / 1000) - 7 * 86400, REPLAY_PREFIX + "%").all<{ id: number; question: string }>()).results;
  const seen = new Set<string>(); let n = 0;
  for (const r of rs) { const k = r.question.toLowerCase().slice(0, 60); if (seen.has(k) || n >= 10) continue; seen.add(k); n++; await env.DB.prepare("INSERT OR REPLACE INTO replay_qs (qid, set_name, question, active) VALUES (?, 'real', ?, 1)").bind(`real-${r.id}`, r.question.slice(0, 300)).run(); }
  return n;
}
