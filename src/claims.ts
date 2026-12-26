import type { Env } from "./ingest";
import { searchTerms } from "./ask";
import { sourceLink } from "./kbnames";
import { expandTerms, clampLimit, decodeCursor, encodeCursor, type ClaimResult, type Envelope, type SearchParams, type SegmentResult } from "./contract";

export const FACT_PREDICATES = ["team", "injury_status", "role", "contract", "coach"] as const;
export type FactPredicate = (typeof FACT_PREDICATES)[number];
/** Days without a fresh mention before a fact stops being current. Facts not listed stay until superseded. */
export const TTL_DAYS: Partial<Record<FactPredicate, number>> = { injury_status: 21 };
export const CONFIRM_SOURCES = 2;

export interface FactIn { subject: string; predicate: string; value: string; item_id: number; speaker?: string | null; quote: string; said_at: string }
export type FactOut = { ok: true; claim_id: number; status: string; created: boolean } | { ok: false; reason: string };

const fold = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
const day = (s: string) => /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
const addDays = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);

/** The quote must appear verbatim (case, spacing and curly quotes folded) in the item it cites. Otherwise it is dropped. */
export async function quoteInItem(env: Env, itemId: number, quote: string): Promise<boolean> {
  const q = fold(quote);
  if (q.length < 8) return false;
  const seg = await env.DB.prepare("SELECT 1 x FROM segments WHERE item_id = ? AND instr(lower(text), ?) > 0 LIMIT 1").bind(itemId, q).first();
  if (seg) return true;
  const it = await env.DB.prepare("SELECT body FROM items WHERE id = ?").bind(itemId).first<{ body: string }>();
  return !!it && fold(it.body).includes(q);
}

/** Record one fact. Deterministic: same input twice changes nothing; status moves only by the rules below. */
export async function recordFact(env: Env, f: FactIn): Promise<FactOut> {
  const subject = fold(String(f.subject ?? "")), value = fold(String(f.value ?? "")), predicate = String(f.predicate ?? "");
  const said = day(String(f.said_at ?? ""));
  if (!subject || !value) return { ok: false, reason: "empty subject or value" };
  if (!(FACT_PREDICATES as readonly string[]).includes(predicate)) return { ok: false, reason: "predicate is not a fact type" };
  if (!said) return { ok: false, reason: "said_at must be YYYY-MM-DD" };
  if (!Number.isInteger(f.item_id)) return { ok: false, reason: "item_id required" };
  if (!(await quoteInItem(env, f.item_id, String(f.quote ?? "")))) return { ok: false, reason: "quote not found verbatim in item" };

  let row = await env.DB.prepare("SELECT id FROM claims WHERE subject=? AND predicate=? AND value=?").bind(subject, predicate, value).first<{ id: number }>();
  const created = !row;
  if (!row) {
    await env.DB.prepare("INSERT INTO claims (subject,predicate,value,valid_at,last_said_at) VALUES (?,?,?,?,?)").bind(subject, predicate, value, said, said).run();
    row = (await env.DB.prepare("SELECT id FROM claims WHERE subject=? AND predicate=? AND value=?").bind(subject, predicate, value).first<{ id: number }>())!;
  }
  await env.DB.prepare("INSERT OR IGNORE INTO claim_sources (claim_id,item_id,speaker,quote,said_at) VALUES (?,?,?,?,?)")
    .bind(row.id, f.item_id, f.speaker ?? null, String(f.quote).trim(), said).run();
  await env.DB.prepare("UPDATE claims SET valid_at = MIN(valid_at, ?), last_said_at = MAX(last_said_at, ?) WHERE id = ?").bind(said, said, row.id).run();
  // A fresh mention revives an expired fact; a superseded one stays superseded until recomputed below.
  await env.DB.prepare("UPDATE claims SET status='reported', expired_at=NULL WHERE id=? AND status='expired'").bind(row.id).run();
  await env.DB.prepare(
    `UPDATE claims SET status='confirmed' WHERE id=? AND status='reported'
       AND (SELECT COUNT(DISTINCT item_id) FROM claim_sources WHERE claim_id=claims.id) >= ?`).bind(row.id, CONFIRM_SOURCES).run();
  await resolveSupersession(env, subject, predicate);
  const st = await env.DB.prepare("SELECT status FROM claims WHERE id=?").bind(row.id).first<{ status: string }>();
  return { ok: true, claim_id: row.id, status: st!.status, created };
}

/**
 * Per subject+predicate: the claim with the latest valid_at wins; earlier different values get invalid_at = winner.valid_at.
 * Ties on the same day stay unresolved and are shown as a conflict at read time (no winner picked).
 */
export async function resolveSupersession(env: Env, subject: string, predicate: string): Promise<void> {
  const rows = (await env.DB.prepare("SELECT id, valid_at, status FROM claims WHERE subject=? AND predicate=? AND status != 'expired' ORDER BY valid_at DESC, id").bind(subject, predicate).all<{ id: number; valid_at: string; status: string }>()).results;
  if (rows.length < 2) { for (const r of rows) if (r.status === "superseded") await env.DB.prepare("UPDATE claims SET status = CASE WHEN (SELECT COUNT(DISTINCT item_id) FROM claim_sources WHERE claim_id=claims.id) >= ? THEN 'confirmed' ELSE 'reported' END, invalid_at=NULL, superseded_by=NULL WHERE id=?").bind(CONFIRM_SOURCES, r.id).run(); return; }
  const top = rows[0].valid_at;
  for (const r of rows) {
    if (r.valid_at === top) {
      await env.DB.prepare("UPDATE claims SET invalid_at=NULL, superseded_by=NULL, status = CASE WHEN (SELECT COUNT(DISTINCT item_id) FROM claim_sources WHERE claim_id=claims.id) >= ? THEN 'confirmed' ELSE 'reported' END WHERE id=?").bind(CONFIRM_SOURCES, r.id).run();
    } else {
      const winner = rows.find((x) => x.valid_at === top)!;
      await env.DB.prepare("UPDATE claims SET status='superseded', invalid_at=?, superseded_by=? WHERE id=?").bind(top, winner.id, r.id).run();
    }
  }
}

/** Expire stale facts (e.g. injury status with no mention for 21 days). Safe to run on every cron tick. */
export async function expireClaims(env: Env, today: string): Promise<number> {
  let n = 0;
  for (const [p, ttl] of Object.entries(TTL_DAYS)) {
    const cutoff = addDays(today, -ttl!);
    const r = await env.DB.prepare("UPDATE claims SET status='expired', expired_at=? WHERE predicate=? AND status IN ('reported','confirmed') AND last_said_at < ?").bind(addDays(today, 0), p, cutoff).run();
    n += r.meta?.changes ?? 0;
  }
  return n;
}

interface ClaimRow { id: number; subject: string; predicate: string; value: string; status: string; valid_at: string; invalid_at: string | null; expired_at: string | null; last_said_at: string; superseded_by: number | null }

/** Facts that were true on `asOf` (default today). The date filter is always applied in SQL, never skipped. */
export async function searchFacts(env: Env, p: SearchParams & { as_of?: string }): Promise<Envelope<ClaimResult> | null> {
  const asOf = day(p.as_of ?? "") ?? new Date().toISOString().slice(0, 10);
  const limit = clampLimit(p.limit), offset = decodeCursor(p.cursor);
  const terms = await expandTerms(env, searchTerms(p.query));
  if (!terms.length) return null;
  const like = terms.map(() => "(c.subject LIKE ? OR c.value LIKE ?)").join(" OR ");
  const args: unknown[] = terms.flatMap((t) => [`%${t.toLowerCase()}%`, `%${t.toLowerCase()}%`]);
  const rows = (await env.DB.prepare(
    `SELECT c.* FROM claims c WHERE (${like}) AND c.valid_at <= ?
       AND (c.invalid_at IS NULL OR c.invalid_at > ?) AND (c.expired_at IS NULL OR c.expired_at > ?)
     ORDER BY c.valid_at DESC, c.id LIMIT ? OFFSET ?`).bind(...args, asOf, asOf, asOf, limit + 1, offset).all<ClaimRow>()).results;
  if (!rows.length) return null;
  const page = rows.slice(0, limit);
  const out: ClaimResult[] = [];
  for (const r of page) {
    const src = await env.DB.prepare(
      `SELECT cs.quote, cs.speaker, cs.said_at, i.title, i.url, s.name show FROM claim_sources cs JOIN items i ON i.id=cs.item_id JOIN sources s ON s.id=i.source_id
       WHERE cs.claim_id=? AND cs.said_at <= ? ORDER BY cs.said_at DESC LIMIT 1`).bind(r.id, asOf).first<{ quote: string; speaker: string | null; said_at: string; title: string; url: string | null; show: string }>();
    const others = (await env.DB.prepare("SELECT id, value FROM claims WHERE subject=? AND predicate=? AND id != ? AND valid_at <= ? AND (invalid_at IS NULL OR invalid_at > ?) AND (expired_at IS NULL OR expired_at > ?)")
      .bind(r.subject, r.predicate, r.id, asOf, asOf, asOf).all<{ id: number; value: string }>()).results;
    // Confirmation is judged as of the date asked about, not by today's status.
    const n = (await env.DB.prepare("SELECT COUNT(DISTINCT item_id) n FROM claim_sources WHERE claim_id=? AND said_at <= ?").bind(r.id, asOf).first<{ n: number }>())!.n;
    out.push({
      id: `claim_${r.id}`, quote: src?.quote ?? "", claim: `${r.subject}: ${r.predicate.replace("_", " ")} = ${r.value}`,
      type: r.predicate, status: n >= CONFIRM_SOURCES ? "confirmed" : "sourced_report",
      speaker: src?.speaker ? { name: src.speaker, probably: false, ratings: null, profile: null } : null, relaying: null,
      as_of: r.valid_at, context: others.length ? `CONFLICT: also reported as ${others.map((o) => o.value).join("; ")} (no winner chosen)` : null,
      superseded_by: r.superseded_by ? `claim_${r.superseded_by}` : null,
      show: src?.show ?? "", episode: src?.title ?? "", link: sourceLink(src?.url), entities: [r.subject],
    });
  }
  const base = await env.DB.prepare("SELECT MAX(ingested_at) m FROM items").first<{ m: string | null }>();
  return { as_of: base?.m ?? null, searched: out.length, returned: out.length, next: rows.length > limit ? encodeCursor(offset + limit) : null, fallback: null, pending: [], results: out };
}
export type { SegmentResult };
