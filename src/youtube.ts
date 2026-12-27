import type { Env } from "./ingest";
/** The one way to call YouTube's data API: a free key, 100 searches a day shared by chat and the morning list. The key goes in a header, so no address or log holds it. */
export async function ytGet(env: Env, path: "search" | "videos", q: Record<string, string>, fetcher: typeof fetch = fetch): Promise<any> {
  if (!env.YOUTUBE_API_KEY) throw new Error("youtube: no key");
  const r = await fetcher(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams(q)}`, { headers: { "x-goog-api-key": env.YOUTUBE_API_KEY }, signal: AbortSignal.timeout(5000) }), j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`youtube ${r.status}: ${String(j?.error?.message ?? "").slice(0, 160)}`);
  return j;
}
