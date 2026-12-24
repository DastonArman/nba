/** Retry a GET on network errors, 429 and 5xx (PBPStats returns 502/503 under load). Delays are module state so tests can zero them. */
export const retry = { delaysMs: [1500, 4000, 9000] };
export async function fetchRetry(url: string, init: RequestInit): Promise<Response> {
  let last: unknown;
  for (let i = 0; i <= retry.delaysMs.length; i++) {
    try {
      const r = await fetch(url, init);
      if (r.status < 500 && r.status !== 429) return r;
      last = new Error(url + " -> HTTP " + r.status);
      if (i === retry.delaysMs.length) return r; // out of tries: hand the real status back so the caller records it
    } catch (e) { last = e; if (i === retry.delaysMs.length) throw e; }
    await new Promise(res => setTimeout(res, retry.delaysMs[i]));
  }
  throw last;
}
