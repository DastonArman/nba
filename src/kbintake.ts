import type { Env } from "./ingest";
import { enqueue, type Handler } from "./jobs";
import { promoteStep } from "./kbchange";

/**
 * Tranche intake (Workers Paid, Dec 9 2026). Keeps the knowledge layer fed as the Mac posts labeled episodes:
 * when no kb_advance chain is running, take up to `kb_tranche_size` labeled episodes (named speakers on >= 90% of the spoken words, ads excluded, at least 8 turns) that are not in kb_done_items,
 * archive the finished p1/p2/p3 batches (p2c/p2f stay done so the one-off checks never rerun), make the tranche the
 * run's item set, and start a kb_advance chain. When that chain says "all stages complete" the tranche is marked done.
 * Spend: refuses to start a tranche that would pass the monthly or daily ledger cap.
 */
export const INTAKE_DDL = [
  "CREATE TABLE IF NOT EXISTS kb_done_items (item_id INTEGER PRIMARY KEY, tranche INTEGER NOT NULL, done_at INTEGER NOT NULL)",
];
const now = () => Math.floor(Date.now() / 1000);
const EST_PER_EP = 0.03; // measured $0.02/ep on 24 eps (Dec 7), plus margin

async function setting(env: Env, key: string, def: number): Promise<number> {
  const r = await env.DB.prepare("SELECT value FROM jobs_settings WHERE key = ?").bind(key).first<{ value: string }>();
  const v = r ? Number(r.value) : NaN; return Number.isFinite(v) ? v : def;
}
const put = (env: Env, key: string, v: number) => env.DB.prepare("INSERT OR REPLACE INTO jobs_settings (key, value) VALUES (?, ?)").bind(key, String(v)).run();

export async function intakeStep(env: Env): Promise<{ action: string; fast?: boolean }> {
  for (const d of INTAKE_DDL) await env.DB.prepare(d).run();
  const t = now();
  if (await setting(env, "intake_paused", 0)) return { action: "paused (intake_paused=1; the watchdog alerts after 24h and resumes at intake_paused_until)" };
  if (!(await setting(env, "intake_seeded", 0))) {
    await env.DB.prepare("INSERT OR IGNORE INTO kb_done_items (item_id, tranche, done_at) SELECT item_id, 0, ? FROM kb_test_items").bind(t).run();
    await put(env, "intake_seeded", 1); await put(env, "intake_tranche", 0); await put(env, "intake_open", 0); await put(env, "intake_next_n", 400);
  }
  // staged shadow builds (re-posted transcripts) are extracted like live episodes; once a shadow passes its gates and has vectors this swaps it in. No model calls.
  // Out of time with swaps left: end this run cleanly and come back in a minute, instead of being cut off and burning an attempt.
  // Only when this pass moved something, so a build that never gets ready cannot hold up new episodes.
  try { const p = await promoteStep(env); if (p.some((b) => b.status === "more") && p.some((b) => b.status === "live" || b.status === "cleaned")) return { action: "swapping re-posted episodes, more to do", fast: true }; } catch { /* kb_builds missing or a build errored: next tick retries */ }
  const busy = await env.DB.prepare("SELECT COUNT(*) n FROM jobs WHERE kind = 'kb_advance' AND status IN ('pending','running')").first<{ n: number }>();
  if ((busy?.n ?? 0) > 0) return { action: `busy: tranche ${await setting(env, "intake_open", 0)} running` };
  const open = await setting(env, "intake_open", 0);
  if (open > 0) {
    const last = await env.DB.prepare("SELECT status, result, error FROM jobs WHERE kind = 'kb_advance' ORDER BY rowid DESC LIMIT 1").first<{ status: string; result: string | null; error: string | null }>();
    if (last?.status === "done" && /all stages complete/.test(last.result ?? "")) {
      // post-tranche check: a main position with no quotes means the extraction lost its evidence
      const bad = (await env.DB.prepare("SELECT DISTINCT p.item_id FROM positions p WHERE p.variant = 'main' AND p.item_id IN (SELECT item_id FROM kb_test_items) AND NOT EXISTS (SELECT 1 FROM position_quotes q WHERE q.position_id = p.id)").all<{ item_id: number }>()).results.map((x) => x.item_id);
      const r = await env.DB.prepare("INSERT OR IGNORE INTO kb_done_items (item_id, tranche, done_at) SELECT item_id, ?, ? FROM kb_test_items WHERE item_id NOT IN (SELECT value FROM json_each(?))").bind(open, t, JSON.stringify(bad)).run();
      if (bad.length) await env.DB.prepare("INSERT OR IGNORE INTO kb_done_items (item_id, tranche, done_at) SELECT value, -1, ? FROM json_each(?)").bind(t, JSON.stringify(bad)).run(); // tranche -1 = failed check, held out
      await put(env, "intake_open", 0);
      return { action: bad.length ? `tranche ${open} CHECK FAILED: ${bad.length} eps have positions with no quotes (${bad.slice(0, 10).join(",")}); held out (tranche -1)` : `tranche ${open} complete (${r.meta.changes} eps)`, fast: true };
    }
    return { action: `stalled: tranche ${open} chain ended as ${last?.status} ${(last?.error ?? last?.result ?? "").slice(0, 120)}` };
  }
  const size = await setting(env, "kb_tranche_size", 30), minBatch = await setting(env, "kb_tranche_min", 10);
  const cands = (await env.DB.prepare(
    `${ELIGIBLE_SQL} ORDER BY i.published_at DESC LIMIT ?`).bind(JSON.stringify(await notOnboarded(env)), size).all<{ item_id: number; show: string }>()).results;
  if (!cands.length) return { action: "idle: no labeled episodes waiting" };
  const lastStart = await setting(env, "intake_last_start", 0);
  if (cands.length < minBatch && t - lastStart < 6 * 3600) return { action: `waiting: ${cands.length} labeled episodes, tranche starts at ${minBatch} or after 6h` };
  const d = new Date(t * 1000), monthStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000, dayStart = t - (t % 86400);
  const spend = async (from: number) => (await env.DB.prepare("SELECT COALESCE(SUM(usd), 0) s FROM spend_ledger WHERE kind = 'actual' AND ts >= ?").bind(from).first<{ s: number }>())?.s ?? 0;
  const est = cands.length * EST_PER_EP;
  if ((await spend(monthStart)) + est > (await setting(env, "monthly_cap_usd", 0))) return { action: `monthly cap: ${cands.length} eps would cost about $${est.toFixed(2)}` };
  if ((await spend(dayStart)) + est > (await setting(env, "daily_cap_usd", 0))) return { action: `daily cap: ${cands.length} eps would cost about $${est.toFixed(2)}` };
  const tr = (await setting(env, "intake_tranche", 0)) + 1; let n = await setting(env, "intake_next_n", 400);
  // Dec 13 bug: a reused job slot made enqueue() a no-op and the tranche read an old "all stages complete" as done. Take the first free slot.
  for (let k = 0; k < 200 && await env.DB.prepare("SELECT 1 x FROM jobs WHERE id = ?").bind(`kb_advance:test1:${String(n).padStart(4, "0")}`).first(); k++) n += 1;
  const stmts = ["p1", "p2", "p3"].flatMap((p) => [
    env.DB.prepare("UPDATE kb_batches SET pass = ? WHERE pass = ?").bind(`a${tr - 1}_${p}`, p),
    env.DB.prepare("UPDATE kb_results SET pass = ? WHERE pass = ?").bind(`a${tr - 1}_${p}`, p),
  ]);
  stmts.push(env.DB.prepare("DELETE FROM kb_test_items"));
  for (const c of cands) stmts.push(env.DB.prepare("INSERT INTO kb_test_items (item_id, show) VALUES (?, ?)").bind(c.item_id, c.show));
  await env.DB.batch(stmts);
  await put(env, "intake_tranche", tr); await put(env, "intake_open", tr); await put(env, "intake_next_n", n + 1000); await put(env, "intake_last_start", t);
  await enqueue(env, "kb_advance", "test1", String(n).padStart(4, "0"), { n }, { run_after: t });
  return { action: `tranche ${tr} started: ${cands.length} eps, chain from slot ${n}`, fast: true };
}

/** Episodes intake would extract: live (or a staged shadow build of a re-posted transcript, Dec 18), onboarded show (bind 1 = JSON list of NOT_ONBOARDED), not done, >= 8 turns (or a single-narrator read: one named speaker, any turn count; his Dec 17 card), named speakers on >= 90% of non-ad text, probably <= 5%.
 *  Shared with the watchdog so "waiting for extraction" means exactly what intake would pick up. */
// A short episode (3 to 7 turns) is taken only when every turn has a speaker, none is a guess, and there is real talk in it: three short news shows had waited for weeks under the plain 8-turn rule (Dec 28 2026).
export const ELIGIBLE_SQL = `SELECT i.id AS item_id, s.name AS show, MIN(i.ingested_at) AS ingested_at FROM items i JOIN sources s ON s.id = i.source_id JOIN segments g ON g.item_id = i.id
     WHERE i.id NOT IN (SELECT item_id FROM kb_done_items) AND (i.ep_status = 'live' OR (i.ep_status = 'staging' AND EXISTS (SELECT 1 FROM kb_builds b WHERE b.shadow_item_id = i.id AND b.status = 'staging'))) AND s.name NOT IN (SELECT value FROM json_each(?))
     GROUP BY i.id HAVING (COUNT(*) >= 8 OR COUNT(DISTINCT g.speaker) = 1 OR (COUNT(*) >= 3 AND SUM(g.speaker IS NULL) = 0 AND SUM(g.probably) = 0 AND SUM(LENGTH(g.text)) >= 3000)) AND SUM(CASE WHEN g.kind != 'ad' AND g.speaker IS NOT NULL THEN LENGTH(g.text) ELSE 0 END) * 1.0 / MAX(1, SUM(CASE WHEN g.kind != 'ad' THEN LENGTH(g.text) ELSE 0 END)) >= 0.9 AND SUM(g.probably) * 1.0 / COUNT(*) <= 0.05`;

/** Shows not yet through the per-show onboarding gate (Stage 3). Intake never extracts them; their episodes stay hidden (ep_status retired). */
export const NOT_ONBOARDED = ["The Ringer NBA Show", "The ALL NBA Podcast", "Locked On Warriors", "TrueHoop TV"];
/** Live list: jobs_settings.not_onboarded (JSON array of show names) overrides the default above, so a show passing its gate is onboarded with one SQL write, no deploy. */
export async function notOnboarded(env: Env): Promise<string[]> {
  const v = (await env.DB.prepare("SELECT value FROM jobs_settings WHERE key = 'not_onboarded'").first<{ value: string }>())?.value;
  if (v) { try { const a = JSON.parse(v); if (Array.isArray(a)) return a.map(String); } catch { /* fall back to the default */ } }
  return NOT_ONBOARDED;
}

/** Every 10 minutes (1 minute right after a tranche changes state). Makes no model calls itself. */
export const INTAKE_HANDLER: Handler = {
  estimate: () => 0,
  async run(env) {
    const r = await intakeStep(env);
    await enqueue(env, "kb_intake", "main", String(now()), {}, { run_after: now() + (r.fast ? 60 : 600) });
    return { result: r, usd: 0 };
  },
};
