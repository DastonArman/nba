/**
 * One-time test (Daston's card, Dec 22 2026, up to $2): other companies' cheaper models write the same ten answers Sonnet already wrote, from the same saved prompts.
 * Idle unless jobs_settings writer_test names the arms to run ("terra,helium,deepseek,gemma"). Prompts sit in kb_report as taste:xm:<qid>, answers land in taste:xmout:<arm>:<qid>.
 * To run one again, delete its answer row. Nothing on the site reads these.
 */
import type { Env } from "./ingest";
import { getSetting, setSetting } from "./jobs";

export interface Reply { text: string; inTok: number; outTok: number; stop: string }
type Ai = { run(m: string, i: unknown, o?: unknown): Promise<any> };
/** Dollars per million tokens, Dec 22 2026. Thinking is billed as output everywhere. */
export const WRITERS: Record<string, { model: string; in: number; out: number; via: "ai" | "google"; extra?: Record<string, unknown> }> = {
  terra: { model: "openai/gpt-6.1-terra", in: 1.05, out: 5.25, via: "ai", extra: { reasoning_effort: "medium" } }, // with Cloudflare's 5% credit fee
  helium: { model: "gemini-helium", in: 1.5, out: 7.5, via: "google" },
  deepseek: { model: "@cf/deepseek-ai/deepseek-v4.1-flash-1214", in: 0.3, out: 1.2, via: "ai", extra: { reasoning_effort: "high" } }, // its "medium" is an alias for high
  gemma: { model: "@cf/google/gemma-4-26b-a4b-it", in: 0.1, out: 0.3, via: "ai" },
};
export const CAP_USD = 1.9, PER_TICK = 4, MAX_OUT = 16000, WAIT_MS = 280_000;
export const costOf = (arm: string, i: number, o: number) => (i * WRITERS[arm].in + o * WRITERS[arm].out) / 1e6;
/** The most one call can cost: 20,000 tokens in and every output token used. */
export const worstOf = (arm: string) => costOf(arm, 20_000, MAX_OUT);

export function readChat(r: any): Reply {
  const c = r?.choices?.[0];
  return { text: c?.message?.content ?? "", inTok: r?.usage?.prompt_tokens ?? 0, outTok: r?.usage?.completion_tokens ?? 0, stop: c?.finish_reason ?? "none" };
}
export function readGemini(r: any): Reply {
  const c = r?.candidates?.[0], u = r?.usageMetadata ?? {};
  return { text: (c?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? "").join(""), inTok: u.promptTokenCount ?? 0, outTok: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0), stop: String(c?.finishReason ?? "none").toLowerCase() };
}

async function ask(env: Env, arm: string, p: { system: string; user: string }): Promise<Reply> {
  const w = WRITERS[arm];
  if (w.via === "google") {
    if (!env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY missing");
    const res = await fetch(`${env.GEMINI_BASE ?? "https://generativelanguage.googleapis.com"}/v1beta/models/${w.model}:generateContent`, { method: "POST", signal: AbortSignal.timeout(WAIT_MS), headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: p.system }] }, contents: [{ role: "user", parts: [{ text: p.user }] }], generationConfig: { maxOutputTokens: MAX_OUT, thinkingConfig: { thinkingLevel: "medium" } } }) });
    if (!res.ok) throw new Error(`gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return readGemini(await res.json());
  }
  const ai = (env as Env & { AI?: Ai }).AI; if (!ai) throw new Error("no AI binding");
  const input = { messages: [{ role: "system", content: p.system }, { role: "user", content: p.user }], max_completion_tokens: MAX_OUT, ...w.extra };
  const call = w.model.startsWith("@cf/") ? ai.run(w.model, input) : ai.run(w.model, input, { gateway: { id: "default" } });
  return readChat(await Promise.race([call, new Promise<never>((_, no) => setTimeout(() => no(new Error("timed out")), WAIT_MS))]));
}

/** Cron hook. Each answer is claimed with an insert before any money is spent, so two ticks never pay for the same one. A failed or unfinished one counts at its worst price. */
export async function writerTestTick(env: Env): Promise<void> {
  const arms = (await getSetting(env, "writer_test")).split(",").filter((a) => WRITERS[a]); if (!arms.length) return;
  const qids = (await env.DB.prepare("SELECT substr(key, 10) q FROM kb_report WHERE key LIKE 'taste:xm:%' ORDER BY key").all<{ q: string }>()).results.map((r) => r.q);
  const done = (await env.DB.prepare("SELECT key, json_extract(value, '$.usd') usd FROM kb_report WHERE key LIKE 'taste:xmout:%'").all<{ key: string; usd: number | null }>()).results, have = new Set(done.map((d) => d.key));
  const todo = qids.flatMap((q) => arms.map((arm) => ({ arm, q, key: `taste:xmout:${arm}:${q}` }))).filter((t) => !have.has(t.key)).slice(0, PER_TICK);
  if (!todo.length) { await setSetting(env, "writer_test", "0"); return; }
  const spent = done.reduce((a, d) => a + (d.usd ?? 0), 0);
  if (spent + todo.reduce((a, t) => a + worstOf(t.arm), 0) > CAP_USD) { await setSetting(env, "writer_test", "0"); return; }
  await Promise.all(todo.map(async (t) => {
    const claim = await env.DB.prepare("INSERT OR IGNORE INTO kb_report (key, value) VALUES (?, ?)").bind(t.key, JSON.stringify({ status: "running", usd: worstOf(t.arm) })).run();
    if (!claim.meta.changes) return;
    const save = (v: unknown) => env.DB.prepare("UPDATE kb_report SET value = ? WHERE key = ?").bind(JSON.stringify(v), t.key).run(), t0 = Date.now();
    try {
      const row = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(`taste:xm:${t.q}`).first<{ value: string }>();
      const r = await ask(env, t.arm, JSON.parse(row!.value));
      await save({ status: "ok", ...r, usd: costOf(t.arm, r.inTok, r.outTok), ms: Date.now() - t0 });
    } catch (e) { await save({ status: "error", error: String(e).slice(0, 400), usd: worstOf(t.arm), ms: Date.now() - t0 }); }
  }));
}
