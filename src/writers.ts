/** The models outside Claude that can write for the site: their prices, and how to read a reply. Which one writes what is set where it is used. */
export interface Reply { text: string; inTok: number; outTok: number; stop: string }
/** Dollars per million tokens, Dec 22 2026. Thinking is billed as output everywhere. */
export const WRITERS: Record<string, { model: string; in: number; out: number; extra?: Record<string, unknown> }> = {
  terra: { model: "openai/gpt-6.1-terra", in: 1.05, out: 5.25, extra: { reasoning_effort: "medium" } }, // with Cloudflare's 5% credit fee
};
export const costOf = (arm: string, i: number, o: number) => (i * WRITERS[arm].in + o * WRITERS[arm].out) / 1e6;

export function readChat(r: any): Reply {
  const c = r?.choices?.[0];
  return { text: c?.message?.content ?? "", inTok: r?.usage?.prompt_tokens ?? 0, outTok: r?.usage?.completion_tokens ?? 0, stop: c?.finish_reason ?? "none" };
}
