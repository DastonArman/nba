/** A Cloudflare KV namespace in memory, enough for the library that connects apps (src/connect.ts). `before` runs once, just before the next write of a key that starts with `on`: the worst moment for something else to happen. */
export function fakeKv() {
  const kv = new Map<string, { v: string; m?: unknown }>(), at: { on: string; before: (() => Promise<unknown>) | null } = { on: "grant:", before: null };
  return { at, OAUTH_KV: {
    get: async (k: string, o?: any) => { const r = kv.get(k); return r ? ((o?.type ?? o) === "json" ? JSON.parse(r.v) : r.v) : null; },
    put: async (k: string, v: string, o?: any) => { if (at.before && k.startsWith(at.on)) { const h = at.before; at.before = null; await h(); } kv.set(k, { v, m: o?.metadata }); },
    delete: async (k: string) => { kv.delete(k); },
    list: async ({ prefix = "" }: any) => ({ keys: [...kv].filter(([k]) => k.startsWith(prefix)).map(([name, r]) => ({ name, metadata: r.m })), list_complete: true }),
  } };
}
