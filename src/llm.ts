import type { Env } from "./ingest";

/** One swappable call: system + user prompt in, parsed JSON out. Add a provider here (e.g. Claude) and set LLM_PROVIDER. */
export async function generateJson(env: Env, system: string, user: string, schema: object): Promise<unknown> {
  const provider = env.LLM_PROVIDER ?? "gemini";
  if (provider === "gemini") return gemini(env, system, user, schema);
  throw new Error(`Unknown LLM_PROVIDER "${provider}"`);
}

export const modelName = (env: Env) => env.GEMINI_MODEL ?? "gemini-2.5-flash";

export class LlmError extends Error {
  constructor(msg: string, public status = 0) { super(msg); }
}

async function gemini(env: Env, system: string, user: string, schema: object): Promise<unknown> {
  if (!env.GEMINI_API_KEY) throw new LlmError("GEMINI_API_KEY is not set on the Worker yet.");
  const model = modelName(env);
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    signal: AbortSignal.timeout(25_000),
    headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: { responseMimeType: "application/json", responseSchema: schema, temperature: 0.2, ...(model.startsWith("gemini-2.5") ? { thinkingConfig: { thinkingBudget: 0 } } : {}) },
    }),
  });
  const raw = await res.text();
  if (!res.ok) {
    let msg = raw.slice(0, 300);
    try { msg = JSON.parse(raw).error?.message ?? msg; } catch { /* keep raw */ }
    throw new LlmError(`Gemini ${res.status}: ${msg}`, res.status);
  }
  const text = JSON.parse(raw).candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
  try { return JSON.parse(text); } catch { throw new LlmError("Model returned unreadable JSON."); }
}
