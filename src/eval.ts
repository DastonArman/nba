import type { Env } from "./ingest";
import { buildUser, quoteInText, retrieve, SCHEMA, SYSTEM } from "./ask";
import { generateOne } from "./llm";

/** Which shows a claim sentence may name. Used for the attribution check only. */
const NAMES: Record<string, string[]> = {
  "Zach Lowe": ["lowe", "zach"],
  "TrueHoop": ["truehoop", "abbott", "henry"],
  "Dunc'd On Prime": ["dunc", "nate", "danny", "leroux", "duncan"],
};
const named = (claim: string): string[] => {
  const c = claim.toLowerCase();
  return Object.entries(NAMES).filter(([, ws]) => ws.some((w) => new RegExp(`\\b${w}`).test(c))).map(([k]) => k);
};

interface Job { id: number; question: string; model: string }

export async function evalStep(env: Env, perTick = 6): Promise<number> {
  const jobs = (await env.DB.prepare("SELECT id, question, model FROM eval_jobs WHERE status='pending' ORDER BY id LIMIT ?").bind(perTick).all<Job>()).results;
  for (const j of jobs) {
    const t0 = Date.now();
    let error: string | null = null, claims = 0, ok = 0, nNamed = 0, nAttr = 0, retrieved = 0;
    const detail: unknown[] = [];
    try {
      const ex = await retrieve(env, j.question);
      retrieved = ex.length;
      if (ex.length) {
        const data = (await generateOne(env, j.model, SYSTEM, buildUser(j.question, ex), SCHEMA)) as { claims?: { claim: string; excerpt: number; quote: string }[] };
        for (const c of data.claims ?? []) {
          claims++;
          const e = ex.find((x) => x.n === c.excerpt);
          const pass = !!e && !!c.claim && quoteInText(c.quote ?? "", e.text);
          if (pass) ok++;
          const names = named(c.claim ?? "");
          if (e && names.length) { nNamed++; if (names.includes(e.source) && names.length === 1) nAttr++; }
          detail.push({ n: c.excerpt, src: e?.source, ok: pass, names, claim: String(c.claim).slice(0, 220), quote: String(c.quote).slice(0, 160) });
        }
      }
    } catch (e) { error = String((e as Error).message ?? e).slice(0, 300); }
    const ms = Date.now() - t0;
    await env.DB.prepare("UPDATE eval_jobs SET status='done', ms=?, retrieved=?, claims=?, quotes_ok=?, attr_named=?, attr_ok=?, error=?, detail=?, ran_at=? WHERE id=?")
      .bind(ms, retrieved, claims, ok, nNamed, nAttr, error, JSON.stringify(detail), new Date().toISOString(), j.id).run();
  }
  return jobs.length;
}
