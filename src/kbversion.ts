/** Per-item version stamps: transcript_hash (words + kinds) and label_version (who said each turn). An identical re-post changes neither, so it is skipped and nothing is re-extracted. */
export interface HashSeg { speaker: string | null; probably: number | boolean; kind: string; text: string }

async function sha(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hashSegments(segs: HashSeg[]): Promise<{ transcript: string; label: string }> {
  return {
    transcript: await sha(segs.map((s) => `${s.kind}\t${s.text}`).join("\n")),
    label: await sha(segs.map((s) => `${s.speaker ?? ""}\t${s.probably ? 1 : 0}`).join("\n")),
  };
}
