import type { Env } from "./ingest";

/** One swappable call: system + user prompt in, parsed JSON out. Add a provider here (e.g. Claude) and set LLM_PROVIDER. */
export async function generateJson(env: Env, system: string, user: string, schema: object): Promise<{ data: unknown; model: string }> {
  const provider = env.LLM_PROVIDER ?? "gemini";
  if (provider !== "gemini") throw new Error(`Unknown LLM_PROVIDER "${provider}"`);
  // Fast model first, then the slower one that is known to work. Any failure on the first falls through.
  const chain = [modelName(env), env.GEMINI_FALLBACK_MODEL ?? "gemini-3.6-flash"].filter((m, i, a) => a.indexOf(m) === i);
  let lastErr: unknown;
  for (const [i, model] of chain.entries()) {
    try {
      return { data: await gemini(env, model, system, user, schema, i === 0 && chain.length > 1 ? 12_000 : 25_000), model };
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

export const modelName = (env: Env) => env.GEMINI_MODEL ?? "gemini-3.5-flash-lite";

/** Eval-only: run exactly one model, no fallback. "workers-ai/<id>" uses the AI binding; anything else is a Gemini model id. */
export async function generateOne(env: Env, model: string, system: string, user: string, schema: object): Promise<unknown> {
  if (!model.startsWith("workers-ai/")) return gemini(env, model, system, user, schema, 30_000);
  const ai = (env as Env & { AI?: { run(m: string, i: unknown): Promise<any> } }).AI;
  if (!ai) throw new LlmError("AI binding missing");
  const id = "@cf/" + model.slice("workers-ai/".length);
  const sys = system + '\nReply with JSON only, no prose, exactly: {"claims":[{"claim":string,"excerpt":number,"quote":string}]}';
  const out = await ai.run(id, { messages: [{ role: "system", content: sys }, { role: "user", content: user }], reasoning: { effort: "low" }, max_tokens: 2000 });
  const text: string = out?.choices?.[0]?.message?.content ?? out?.response ?? "";
  const m = text.match(/\{[\s\S]*\}/);
  try { return JSON.parse(m ? m[0] : text); } catch { throw new LlmError(`${model}: unreadable JSON.`); }
}

export class LlmError extends Error {
  constructor(msg: string, public status = 0) { super(msg); }
}

async function gemini(env: Env, model: string, system: string, user: string, schema: object, timeoutMs: number): Promise<unknown> {
  if (!env.GEMINI_API_KEY) throw new LlmError("GEMINI_API_KEY is not set on the Worker yet.");
  const res = await fetch(`${env.GEMINI_BASE ?? "https://generativelanguage.googleapis.com"}/v1beta/models/${model}:generateContent`, {
    method: "POST",
    signal: AbortSignal.timeout(timeoutMs),
    headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: { responseMimeType: "application/json", responseSchema: schema, temperature: 0.2 },
    }),
  });
  const raw = await res.text();
  if (!res.ok) {
    let msg = raw.slice(0, 300);
    try { msg = JSON.parse(raw).error?.message ?? msg; } catch { /* keep raw */ }
    throw new LlmError(`${model}: ${res.status} ${msg}`, res.status);
  }
  const text = JSON.parse(raw).candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
  try { return JSON.parse(text); } catch { throw new LlmError(`${model}: unreadable JSON.`); }
}
