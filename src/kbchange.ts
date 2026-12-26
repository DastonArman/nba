import type { Env } from "./ingest";
import { hashSegments } from "./kbversion";

/**
 * Change-cost fixes (locked scaling plan, Dec 11 2026).
 *  F1 relabelInPlace: same words and boundaries, new speaker labels -> UPDATE in place, no re-extraction.
 *  F3 stageShadow / promoteStep: changed words -> build a hidden shadow item, gate it, wait for its vectors, swap, then retire the old build.
 *  F5 putArtifact: raw ASR word JSON and labeler output copied to R2.
 *  Readers serve only items.ep_status = 'live' (see visibleCond).
 */
const now = () => Math.floor(Date.now() / 1000);
const KINDS = new Set(["analysis", "banter", "ad", "report"]);
const chunk = <T>(a: T[], n: number) => { const o: T[][] = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
async function runBatch(env: Env, stmts: D1PreparedStatement[]) { for (const c of chunk(stmts, 50)) await env.DB.batch(c); }

export interface SegIn { speaker?: string | null; probably?: boolean; kind?: string; text: string }
const norm = (s: SegIn) => ({ speaker: s.speaker ?? null, probably: s.probably ? 1 : 0, kind: KINDS.has(s.kind ?? "") ? (s.kind as string) : "analysis", text: s.text.trim() });
export const itemBody = (segs: SegIn[]) => segs.filter((s) => s.kind !== "ad").map((s) => (s.speaker ? `[${s.speaker}${s.probably ? " (probably)" : ""}] ` : "") + s.text.trim()).join("\n\n");

/** SQL fragment for "this episode may be served". Alias is the items alias in the caller's query. */
export async function visibleCond(env: Env, alias = "i"): Promise<string> {
  let legacy = false;
  try { const r = await env.DB.prepare("SELECT value FROM jobs_settings WHERE key = 'exclude_legacy'").first<{ value: string }>(); legacy = r?.value === "1"; } catch { /* settings table missing */ }
  return `${alias}.ep_status = 'live'${legacy ? ` AND ${alias}.legacy = 0` : ""}`;
}
export const LIVE_ITEMS = "SELECT id FROM items WHERE ep_status = 'live'";

export async function hasDerived(env: Env, itemId: number): Promise<boolean> {
  for (const t of ["topic_blocks", "positions", "episode_digests"]) {
    try { if (await env.DB.prepare(`SELECT 1 x FROM ${t} WHERE item_id = ? LIMIT 1`).bind(itemId).first()) return true; } catch { /* table missing */ }
  }
  return false;
}

// ---------------------------------------------------------------- F1
export interface RelabelResult { ok: boolean; reason?: string; changed_segments?: number; positions_updated?: number; positions_held_split?: number[]; reembed?: number; rejudge?: number }

/** Same words, kinds and turn boundaries; only speaker/probably differ. Updates segments, positions, reactions, embeddings queue and the item body without touching quotes. */
export async function relabelInPlace(env: Env, itemId: number, segsIn: SegIn[]): Promise<RelabelResult> {
  const segs = segsIn.map(norm);
  const old = (await env.DB.prepare("SELECT id, idx, speaker, probably, kind, text FROM segments WHERE item_id = ? ORDER BY idx").bind(itemId).all<{ id: number; idx: number; speaker: string | null; probably: number; kind: string; text: string }>()).results;
  if (old.length !== segs.length) return { ok: false, reason: `boundaries changed: ${old.length} turns before, ${segs.length} now` };
  for (let i = 0; i < old.length; i++) if (old[i].text !== segs[i].text || old[i].kind !== segs[i].kind) return { ok: false, reason: `turn ${i} words or kind changed` };
  const changed = new Map<number, { speaker: string | null; probably: number }>();
  old.forEach((o, i) => { if ((o.speaker ?? null) !== segs[i].speaker || o.probably !== segs[i].probably) changed.set(o.id, { speaker: segs[i].speaker, probably: segs[i].probably }); });
  if (!changed.size) return { ok: true, changed_segments: 0, positions_updated: 0, positions_held_split: [], reembed: 0, rejudge: 0 };
  const label = new Map(old.map((o, i) => [o.id, { speaker: segs[i].speaker, probably: segs[i].probably }]));

  const stmts: D1PreparedStatement[] = [];
  for (const [id, v] of changed) stmts.push(env.DB.prepare("UPDATE segments SET speaker = ?, probably = ? WHERE id = ?").bind(v.speaker, v.probably, id));

  const ps = (await env.DB.prepare("SELECT id, speaker, holder, holder_kind, attribution, status FROM positions WHERE item_id = ?").bind(itemId).all<any>()).results;
  const qs = (await env.DB.prepare("SELECT position_id, segment_id FROM position_quotes WHERE position_id IN (SELECT id FROM positions WHERE item_id = ?)").bind(itemId).all<{ position_id: number; segment_id: number }>()).results;
  const by = new Map<number, number[]>();
  for (const q of qs) by.set(q.position_id, [...(by.get(q.position_id) ?? []), q.segment_id]);
  let updated = 0; const held: number[] = []; const reembed: number[] = [];
  for (const p of ps) {
    const segIds = by.get(p.id) ?? [];
    if (!segIds.some((s) => changed.has(s))) continue; // none of its evidence changed hands
    const who = segIds.map((s) => label.get(s)!);
    const names = new Set(who.map((w) => w.speaker));
    if (names.size !== 1 || names.has(null)) {
      // a quote whose speaker split, or lost its name: this position needs re-extraction, so hide it until then
      held.push(p.id);
      stmts.push(env.DB.prepare("UPDATE positions SET status = 'held', judge_version = 'relabel', judge_reason = 'speaker labels changed under its quotes; re-extract pending' WHERE id = ?").bind(p.id));
      stmts.push(env.DB.prepare("INSERT INTO kb_gate_log (item_id, stage, reason, detail) VALUES (?,?,?,?)").bind(itemId, "relabel", "speaker split under quotes", `position ${p.id}`));
      continue;
    }
    const S = [...names][0] as string, prob = who.some((w) => w.probably) ? "probably" : "verified";
    if (S === p.speaker && prob === p.attribution) continue;
    updated++; reembed.push(p.id);
    stmts.push(env.DB.prepare("UPDATE positions SET speaker = ?, holder = CASE WHEN holder_kind = 'speaker' THEN ? ELSE holder END, attribution = ?, status = CASE WHEN judge_version = 'noquote' THEN status ELSE 'ok' END, judge_entailed = NULL, judge_modality = NULL, judge_holder_ok = NULL, judge_needs_context = NULL, judge_reason = CASE WHEN judge_version = 'noquote' THEN judge_reason ELSE NULL END, judged_at = NULL, judge_version = CASE WHEN judge_version = 'noquote' THEN judge_version ELSE NULL END WHERE id = ?").bind(S, S, prob, p.id));
  }
  // reactions carry the speaker of the reacting turn
  for (const [id, v] of changed) if (v.speaker) stmts.push(env.DB.prepare("UPDATE reactions SET speaker = ? WHERE segment_id = ?").bind(v.speaker, id));
  // the position vector text is "speaker: summary": drop its embedded row so the embed job rewrites the same vector id
  for (const c of chunk(reembed, 50)) stmts.push(env.DB.prepare("DELETE FROM kb_embedded WHERE vec_id IN (SELECT 'p' || value FROM json_each(?))").bind(JSON.stringify(c)));
  stmts.push(env.DB.prepare("UPDATE items SET body = ? WHERE id = ?").bind(itemBody(segsIn), itemId));
  const h = await hashSegments(segs);
  stmts.push(env.DB.prepare("UPDATE kb_item_versions SET label_version = ? WHERE item_id = ?").bind(h.label, itemId));
  await runBatch(env, stmts);
  return { ok: true, changed_segments: changed.size, positions_updated: updated, positions_held_split: held, reembed: reembed.length, rejudge: updated };
}

// ---------------------------------------------------------------- F3
/** Removes an item and everything derived from it, in an order that never leaves a quote pointing at a deleted segment. Returns the vector ids to delete. */
const ensureDone = (env: Env) => env.DB.prepare("CREATE TABLE IF NOT EXISTS kb_done_items (item_id INTEGER PRIMARY KEY, tranche INTEGER NOT NULL, done_at INTEGER NOT NULL)").run(); // same shape as kbintake; fresh databases have not run intake yet
export async function deleteItemFully(env: Env, itemId: number): Promise<string[]> {
  await ensureDone(env);
  let vecs: string[] = [];
  try { vecs = (await env.DB.prepare("SELECT vec_id FROM kb_embedded WHERE item_id = ?").bind(itemId).all<{ vec_id: string }>()).results.map((r) => r.vec_id); } catch { /* embed table missing */ }
  // vectors first: if this is cut off, the rows that name them are still there for the next try
  const vec = (env as any).VEC;
  if (vec && vecs.length) for (const c of chunk(vecs, 100)) await vec.deleteByIds(c);
  const sqls = [
    "DELETE FROM reactions WHERE position_id IN (SELECT id FROM positions WHERE item_id = ?1)",
    "DELETE FROM position_quotes WHERE position_id IN (SELECT id FROM positions WHERE item_id = ?1)",
    "DELETE FROM positions WHERE item_id = ?1",
    "INSERT INTO topic_blocks_fts(topic_blocks_fts, rowid, title, outline) SELECT 'delete', id, title, COALESCE(outline,'') FROM topic_blocks WHERE item_id = ?1 AND id IN (SELECT id FROM topic_blocks_fts_docsize)",
    "DELETE FROM topic_blocks WHERE item_id = ?1",
    "DELETE FROM episode_digests WHERE item_id = ?1",
    "DELETE FROM kb_embedded WHERE item_id = ?1",
    "DELETE FROM kb_item_versions WHERE item_id = ?1",
    "DELETE FROM kb_done_items WHERE item_id = ?1",
    "DELETE FROM kb_test_items WHERE item_id = ?1",
    "DELETE FROM segments WHERE item_id = ?1",
    "DELETE FROM chunks WHERE item_id = ?1",
    "DELETE FROM items WHERE id = ?1",
  ];
  for (const q of sqls) { try { await env.DB.prepare(q).bind(itemId).run(); } catch (e) { if (!/no such table/i.test(String(e))) throw e; } }
  return vecs;
}

/** A changed transcript is written as a hidden shadow item next to the live one. The live item keeps serving until the shadow passes its gates and has vectors. */
export async function stageShadow(env: Env, live: { id: number; external_id: string; source_id: number; published_at: string }, it: { title: string; url?: string | null; author?: string | null }, segsIn: SegIn[], reason: string): Promise<{ shadow_item_id: number; build_id: string }> {
  // an unfinished earlier shadow for this item is replaced; a live item never is
  const prev = (await env.DB.prepare("SELECT build_id, shadow_item_id FROM kb_builds WHERE live_item_id = ? AND status IN ('staging','pending_vec','failed')").bind(live.id).all<{ build_id: string; shadow_item_id: number }>()).results;
  for (const p of prev) { await deleteItemFully(env, p.shadow_item_id); await env.DB.prepare("UPDATE kb_builds SET status = 'superseded', finished_at = ? WHERE build_id = ?").bind(now(), p.build_id).run(); }
  const segs = segsIn.map(norm), h = await hashSegments(segs);
  const build_id = `b${live.id}-${Date.now().toString(36)}`;
  const ins = await env.DB.prepare("INSERT INTO items (source_id, external_id, title, author, url, published_at, body, ep_status, build_of) VALUES (?,?,?,?,?,?,?, 'staging', ?)")
    .bind(live.source_id, `${live.external_id}#${build_id}`, it.title, it.author ?? null, it.url ?? null, live.published_at, itemBody(segsIn), live.id).run();
  const sid = ins.meta.last_row_id as number;
  const stmts = segs.map((s, i) => env.DB.prepare("INSERT INTO segments (item_id, idx, start_s, speaker, probably, conf, kind, text) VALUES (?,?,?,?,?,?,?,?)").bind(sid, i, (segsIn[i] as any).start ?? null, s.speaker, s.probably, (segsIn[i] as any).conf ?? null, s.kind, s.text));
  await runBatch(env, stmts);
  await env.DB.prepare("INSERT INTO kb_builds (build_id, live_item_id, shadow_item_id, reason, transcript_hash, label_version, created_at) VALUES (?,?,?,?,?,?,?)").bind(build_id, live.id, sid, reason, h.transcript, h.label, now()).run();
  return { shadow_item_id: sid, build_id };
}

export interface Gates { done: boolean; digest: boolean; main_positions: number; quoteless: number; orphan_quotes: number; no_primary_entity: number; unstamped: number; pass: boolean }
export async function runGates(env: Env, shadowId: number): Promise<Gates> {
  await ensureDone(env);
  const n = async (sql: string) => (await env.DB.prepare(sql).bind(shadowId).first<{ n: number }>())?.n ?? 0;
  const done = (await n("SELECT COUNT(*) n FROM kb_done_items WHERE item_id = ?1 AND tranche > 0")) > 0;
  const digest = (await n("SELECT COUNT(*) n FROM episode_digests WHERE item_id = ?1")) > 0;
  const main = await n("SELECT COUNT(*) n FROM positions WHERE item_id = ?1 AND variant = 'main'");
  const quoteless = await n("SELECT COUNT(*) n FROM positions p WHERE p.item_id = ?1 AND p.variant = 'main' AND NOT EXISTS (SELECT 1 FROM position_quotes q WHERE q.position_id = p.id)");
  const orphan = await n("SELECT COUNT(*) n FROM position_quotes q JOIN positions p ON p.id = q.position_id LEFT JOIN segments s ON s.id = q.segment_id WHERE p.item_id = ?1 AND (s.id IS NULL OR s.item_id != p.item_id)");
  const noPrimary = await n("SELECT COUNT(*) n FROM positions p WHERE p.item_id = ?1 AND p.variant = 'main' AND NOT EXISTS (SELECT 1 FROM position_entities e WHERE e.position_id = p.id AND e.role = 'primary')");
  const unstamped = await n("SELECT (SELECT COUNT(*) FROM positions WHERE item_id = ?1 AND version_id IS NULL) + (SELECT COUNT(*) FROM topic_blocks WHERE item_id = ?1 AND version_id IS NULL) n");
  return { done, digest, main_positions: main, quoteless, orphan_quotes: orphan, no_primary_entity: noPrimary, unstamped, pass: done && digest && main > 0 && quoteless === 0 && orphan === 0 && noPrimary === 0 && unstamped === 0 };
}

/** Every block and the digest of the shadow must have a vector row before the swap; positions are embedded as room allows and are not required. */
export async function vectorParity(env: Env, shadowId: number): Promise<{ ok: boolean; missing: number }> {
  const r = await env.DB.prepare(`SELECT (SELECT COUNT(*) FROM topic_blocks b WHERE b.item_id = ?1 AND NOT EXISTS (SELECT 1 FROM kb_embedded e WHERE e.vec_id = 'b' || b.id))
    + (SELECT COUNT(*) FROM episode_digests d WHERE d.item_id = ?1 AND NOT EXISTS (SELECT 1 FROM kb_embedded e WHERE e.vec_id = 'd' || d.item_id)) n`).bind(shadowId).first<{ n: number }>();
  return { ok: (r?.n ?? 1) === 0, missing: r?.n ?? -1 };
}

const ALERT_AFTER_S = 2 * 3600;
/** A cron run is cut off after about 30 s, so a pass stops starting new swaps and deletes after this long and the next one carries on. */
const PROMOTE_BUDGET_MS = 12_000;
/** Old builds whose delete was cut off after the swap: hidden already, still taking space. The external id is matched too, so a reused item id is never deleted. */
const LEFTOVERS = `SELECT i.id, k.build_id FROM kb_builds k JOIN items i ON i.id = k.live_item_id
  WHERE k.status = 'live' AND i.ep_status = 'retired' AND i.external_id LIKE '%#retired-' || k.build_id ORDER BY k.finished_at`;
/** One pass over open builds: staging -> (gates) -> pending_vec -> (vector parity) -> live, then the old item is deleted. Safe to call repeatedly.
 *  A result with status "more" means time ran out with work left: call again soon. */
export async function promoteStep(env: Env, budgetMs = PROMOTE_BUDGET_MS): Promise<{ build_id: string; status: string; detail?: unknown }[]> {
  await ensureDone(env);
  const t0 = Date.now(), spent = () => Date.now() - t0 >= budgetMs;
  const out: { build_id: string; status: string; detail?: unknown }[] = [];
  try {
    for (const l of (await env.DB.prepare(LEFTOVERS).all<{ id: number; build_id: string }>()).results) {
      if (spent()) { out.push({ build_id: l.build_id, status: "more", detail: "old builds left to delete" }); return out; }
      await deleteItemFully(env, l.id); out.push({ build_id: l.build_id, status: "cleaned" });
    }
  } catch { /* kb_builds missing, or one delete failed: swaps still go ahead and the next pass retries it */ }
  let builds: any[] = [];
  try { builds = (await env.DB.prepare("SELECT * FROM kb_builds WHERE status IN ('staging','pending_vec') ORDER BY created_at").all<any>()).results; } catch { return out; }
  // one lookup for all of them: a long queue still waiting for extraction must cost nothing here
  const tranche = new Map((await env.DB.prepare("SELECT d.item_id, d.tranche FROM kb_done_items d JOIN kb_builds k ON k.shadow_item_id = d.item_id WHERE k.status = 'staging'").all<{ item_id: number; tranche: number }>()).results.map((d) => [d.item_id, d.tranche]));
  for (const b of builds) {
    const t = tranche.get(b.shadow_item_id);
    if (b.status === "staging" && t === undefined) { out.push({ build_id: b.build_id, status: "staging", detail: "extraction not finished" }); continue; }
    if (spent()) { out.push({ build_id: b.build_id, status: "more", detail: "out of time, next pass continues" }); break; }
    if (b.status === "staging") {
      if (t! < 0) { await env.DB.prepare("UPDATE kb_builds SET status = 'failed', finished_at = ?, gates = ? WHERE build_id = ?").bind(now(), JSON.stringify({ reason: "tranche check failed" }), b.build_id).run(); out.push({ build_id: b.build_id, status: "failed", detail: "tranche check failed" }); continue; }
      const g = await runGates(env, b.shadow_item_id);
      if (!g.done) { out.push({ build_id: b.build_id, status: "staging", detail: "extraction not finished" }); continue; }
      if (!g.pass) { await env.DB.prepare("UPDATE kb_builds SET status = 'failed', finished_at = ?, gates = ? WHERE build_id = ?").bind(now(), JSON.stringify(g), b.build_id).run(); out.push({ build_id: b.build_id, status: "failed", detail: g }); continue; }
      await env.DB.batch([
        env.DB.prepare("UPDATE kb_builds SET status = 'pending_vec', gates = ?, pending_since = ? WHERE build_id = ?").bind(JSON.stringify(g), now(), b.build_id),
        env.DB.prepare("UPDATE items SET ep_status = 'pending_vec' WHERE id = ?").bind(b.shadow_item_id),
      ]);
      b.status = "pending_vec"; b.pending_since = now();
    }
    if (b.status === "pending_vec") {
      const par = await vectorParity(env, b.shadow_item_id);
      if (!par.ok) {
        const late = now() - (b.pending_since ?? now()) > ALERT_AFTER_S;
        if (late && !b.alerted) {
          await env.DB.batch([env.DB.prepare("UPDATE kb_builds SET alerted = 1 WHERE build_id = ?").bind(b.build_id), env.DB.prepare("INSERT INTO kb_gate_log (item_id, stage, reason, detail) VALUES (?,?,?,?)").bind(b.shadow_item_id, "pending_vec_alert", "vectors not ready after 2 h", `${par.missing} blocks/digest without a vector`)]);
        }
        out.push({ build_id: b.build_id, status: "pending_vec", detail: { missing: par.missing, alert: late } }); continue;
      }
      const live = await env.DB.prepare("SELECT id, external_id, legacy FROM items WHERE id = ?").bind(b.live_item_id).first<{ id: number; external_id: string; legacy: number }>();
      const sh = await env.DB.prepare("SELECT external_id FROM items WHERE id = ?").bind(b.shadow_item_id).first<{ external_id: string }>();
      if (!live || !sh) { out.push({ build_id: b.build_id, status: "pending_vec", detail: "item missing" }); continue; }
      const ext = live.external_id;
      // one atomic batch: the old build stops serving and the new one starts in the same transaction, so search never sees a gap or two copies
      await env.DB.batch([
        env.DB.prepare("UPDATE items SET ep_status = 'retired', external_id = ? WHERE id = ?").bind(`${ext}#retired-${b.build_id}`, live.id),
        env.DB.prepare("UPDATE items SET ep_status = 'live', external_id = ?, build_of = NULL, legacy = 0 WHERE id = ?").bind(ext, b.shadow_item_id),
        env.DB.prepare("UPDATE kb_builds SET status = 'live', finished_at = ? WHERE build_id = ?").bind(now(), b.build_id),
      ]);
      await deleteItemFully(env, live.id);
      out.push({ build_id: b.build_id, status: "live" });
    }
  }
  return out;
}

/** Stamp one version_id on every derived row of an episode build. Called when the digest lands (end of the chain for the episode). */
export async function stampVersion(env: Env, itemId: number, h: { transcript: string; label: string }, promptVersion: string): Promise<string> {
  const vid = `v:${h.transcript}:${h.label}:${promptVersion}`;
  for (const t of ["topic_blocks", "positions", "episode_digests"]) {
    try { await env.DB.prepare(`UPDATE ${t} SET version_id = ? WHERE item_id = ?`).bind(vid, itemId).run(); } catch { /* column missing before migration 0012 */ }
  }
  try { await env.DB.prepare("UPDATE kb_item_versions SET version_id = ? WHERE item_id = ?").bind(vid, itemId).run(); } catch { /* same */ }
  return vid;
}

// ---------------------------------------------------------------- F5
const safeKey = (s: string) => s.replace(/[^A-Za-z0-9:_.-]/g, "_").slice(0, 160);
export const ARTIFACT_KINDS = ["asr", "labels", "ingest", "overrides"]; // guard/mac/copies.py says what each one is
export const MAX_ARTIFACT_BYTES = 40 * 1024 * 1024;

export async function putArtifact(env: Env, externalId: string, kind: string, body: ArrayBuffer): Promise<{ r2_key: string; bytes: number; sha256: string }> {
  const r2 = (env as any).ASR as R2Bucket | undefined;
  if (!r2) throw new Error("R2 binding ASR is not configured");
  if (!ARTIFACT_KINDS.includes(kind)) throw new Error(`kind must be one of ${ARTIFACT_KINDS.join(", ")}`);
  if (!externalId || body.byteLength === 0 || body.byteLength > MAX_ARTIFACT_BYTES) throw new Error("empty or too large");
  const d = await crypto.subtle.digest("SHA-256", body);
  const sha = [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const key = `${safeKey(externalId)}/${kind}.json`;
  await r2.put(key, body, { httpMetadata: { contentType: "application/json" }, customMetadata: { sha256: sha, external_id: externalId } });
  await env.DB.prepare("INSERT OR REPLACE INTO kb_artifacts (external_id, kind, r2_key, bytes, sha256, created_at) VALUES (?,?,?,?,?,?)").bind(externalId, kind, key, body.byteLength, sha, now()).run();
  return { r2_key: key, bytes: body.byteLength, sha256: sha };
}

export async function getArtifact(env: Env, externalId: string, kind: string): Promise<R2ObjectBody | null> {
  const r2 = (env as any).ASR as R2Bucket | undefined;
  if (!r2 || !ARTIFACT_KINDS.includes(kind)) return null;
  return r2.get(`${safeKey(externalId)}/${kind}.json`);
}
