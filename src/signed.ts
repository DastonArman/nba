/** Reading a signed note (a JWT) from someone we trust: Google (src/google.ts) or Cloudflare Access (src/access.ts). Only the signature is checked here, against the sender's own public keys; what the note says is for the caller to judge. */
export const unB64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** What the note says, once its signature holds. Throws on anything else: another algorithm, an unknown key, one changed letter. */
export async function readSigned(note: string, keysUrl: string, fetcher: typeof fetch = fetch): Promise<Record<string, unknown>> {
  const [h, p, s, more] = note.split("."); if (!s || more !== undefined || note.length > 8192) throw new Error("not a signed note");
  const text = (x: string) => JSON.parse(new TextDecoder().decode(unB64(x))), head = text(h) as { alg?: string; kid?: string }, c = text(p) as Record<string, unknown>;
  if (head.alg !== "RS256" || !head.kid) throw new Error("signed in a way the sender doesn't use");
  const r = await fetcher(keysUrl, { signal: AbortSignal.timeout(10_000) }); if (!r.ok) throw new Error(`the sender's keys: ${r.status}`);
  const jwk = ((await r.json()) as { keys?: (JsonWebKey & { kid?: string })[] }).keys?.find((k) => k.kid === head.kid && k.kty === "RSA"); if (!jwk) throw new Error("signed with a key that isn't the sender's");
  const key = await crypto.subtle.importKey("jwk", { kty: "RSA", n: jwk.n, e: jwk.e }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  if (!(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, unB64(s), new TextEncoder().encode(`${h}.${p}`)))) throw new Error("the signature is wrong");
  if (!c || typeof c !== "object") throw new Error("says nothing");
  return c;
}
