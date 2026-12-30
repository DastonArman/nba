import { applyGlossary } from "./kbglossary";
import { hashSegments } from "./kbversion";
import { hasDerived, relabelInPlace, stageShadow } from "./kbchange";
import { notOnboarded } from "./kbintake";
import { addTextSegments, isPromoPost, newsletterAuthor, textSegments } from "./kbtext";
export interface Env {
  DB: D1Database;
  SESSION_SECRET: string;
  INGEST_TOKEN: string;
  GEMINI_API_KEY?: string;
  YOUTUBE_API_KEY?: string; // a key that can only use the free YouTube Data API; without it no videos are looked up
  ODDS_API_KEY?: string; // free key of the-odds-api.com for the title odds; without it that list is not offered
  GEMINI_BASE?: string; // tests only: point at a mock server
  GEMINI_MODEL?: string;
  GEMINI_FALLBACK_MODEL?: string;
  ANTHROPIC_API_KEY?: string;
  ANTHROPIC_BASE?: string; // tests only: point at a mock server
  STATS_DB?: D1Database; // nba-stats D1 (read-only use): query_stats
  CF_VERSION_METADATA?: { id: string }; // Cloudflare version metadata: lets open pages notice a new deploy
  TEST_COPY?: string; // "1" in a private test copy (wrangler.toml [previews])
  CHAT_RUN?: DurableObjectNamespace; // one object per chat question: runs it, keeps it, streams it (src/chatrun.ts)
  ASSETS?: Fetcher; // the files in public/, read from inside the Worker (src/sharedraw.ts)
  STRANGERS?: RateLimit; CONNECT?: RateLimit; // counters at the door (src/door.ts)
  ACCESS_TEAM?: string; ACCESS_AUD?: string; ACCESS_GOOGLE_AUD?: string; ACCESS_ADMIN_AUD?: string; // Cloudflare Access: whose note counts, and for which door (src/access.ts)
  OAUTH_KV?: KVNamespace; // connected apps' codes and tokens, kept by Cloudflare's library (src/connect.ts)
  COPIES: { list(): Promise<{ key: string; size: number }[]>; file(key: string): Promise<ReadableStream | null> }; // read-only view of the backups (guard/src/index.ts)
  ASR?: R2Bucket; // raw ASR word JSON and labeler output (F5)
}

export interface InMessage {
  id: string;       // Gmail message id
  from: string;     // "Name <addr@host>"
  subject: string;
  date: string;     // ISO 8601
  body: string;     // plain-text body
}

/** An episode is stored in several writes. If a later one fails, take the item back out, or the retry sees it as "already have it" and it stays empty for good. */
async function wholeOrNothing<T>(env: Env, itemId: number, write: () => Promise<T>): Promise<T> {
  try { return await write(); } catch (e) {
    await env.DB.batch(["DELETE FROM segments WHERE item_id = ?", "DELETE FROM chunks WHERE item_id = ?", "DELETE FROM items WHERE id = ?"].map((q) => env.DB.prepare(q).bind(itemId)));
    throw e;
  }
}

const CHUNK = 1200;

export function chunkText(text: string): string[] {
  const out: string[] = [];
  let cur = "";
  for (const p of text.split(/\n{2,}/)) {
    if (cur && cur.length + p.length > CHUNK) { out.push(cur.trim()); cur = ""; }
    cur += (cur ? "\n\n" : "") + p;
    while (cur.length > CHUNK * 1.5) { out.push(cur.slice(0, CHUNK)); cur = cur.slice(CHUNK); }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export function parseFrom(from: string): { name: string; addr: string } {
  const m = from.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  return m ? { name: m[1].trim(), addr: m[2].trim().toLowerCase() } : { name: "", addr: from.trim().toLowerCase() };
}

/** Pull the "view on the web" link from the first lines; tracking-free and optional. */
export function findUrl(body: string): string | null {
  for (const line of body.split("\n").slice(0, 8)) {
    if (!/view|browser|web|read/i.test(line)) continue;
    const m = line.match(/https?:\/\/[^\s<>)\]]+/);
    if (m) return m[0];
  }
  return null;
}

export function cleanBody(body: string): string {
  return body.replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export async function ingest(env: Env, msgs: InMessage[]) {
  const sources = (await env.DB.prepare("SELECT id, name, match FROM sources").all<{ id: number; name: string; match: string }>()).results;
  let added = 0, duplicate = 0, skipped = 0;
  const skippedSenders = new Set<string>();
  for (const m of msgs) {
    const { name, addr } = parseFrom(m.from ?? "");
    const src = sources.find((s) => addr.includes(s.match));
    const body = cleanBody(m.body ?? "");
    const pub = new Date(m.date);
    if (!src || !m.id || !body || isNaN(pub.getTime())) { skipped++; if (!src) skippedSenders.add(addr); continue; }
    const ext = `gmail:${m.id}`;
    const ins = await env.DB.prepare(
      "INSERT OR IGNORE INTO items (source_id, external_id, title, author, url, published_at, body) VALUES (?,?,?,?,?,?,?)",
    ).bind(src.id, ext, m.subject || "(no subject)", name || src.name, findUrl(body), pub.toISOString(), body).run();
    if (!ins.meta.changes) { duplicate++; continue; }
    const itemId = ins.meta.last_row_id;
    const stmts = chunkText(body).map((t, i) =>
      env.DB.prepare("INSERT INTO chunks (item_id, idx, text) VALUES (?,?,?)").bind(itemId, i, t));
    await wholeOrNothing(env, itemId, async () => {
      for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
      await addTextSegments(env, itemId, newsletterAuthor(name || src.name), body, !isPromoPost(m.subject || ""));
    });
    added++;
  }
  return { added, duplicate, skipped, skippedSenders: [...skippedSenders] };
}

export interface InItem {
  source: string;        // show name, e.g. "Dunc'd On"
  external_id: string;   // stable id, e.g. "yt:<videoId>" or "pod:<guid>"
  title: string;
  url?: string | null;
  published_at: string;  // ISO 8601
  body: string;          // transcript, paragraphs split by blank lines, optional "[mm:ss] " prefixes
  author?: string | null;
  via?: string;          // how it was transcribed, e.g. "youtube-captions", "whisper"
}

/** Generic ingest for transcripts. Creates the source on first sight. */
export async function ingestItems(env: Env, items: InItem[]) {
  let added = 0, duplicate = 0, skipped = 0;
  const cache = new Map<string, number>();
  for (const it of items) {
    const body = cleanBody(it.body ?? "");
    const pub = new Date(it.published_at);
    if (!it.source || !it.external_id || !it.title || !body || isNaN(pub.getTime())) { skipped++; continue; }
    let sid = cache.get(it.source);
    if (!sid) {
      const kind = it.via ?? "transcript";
      await env.DB.prepare("INSERT OR IGNORE INTO sources (name, kind, match) VALUES (?,?,?)")
        .bind(it.source, kind, `transcript:${it.source.toLowerCase()}`).run();
      sid = (await env.DB.prepare("SELECT id FROM sources WHERE match = ?").bind(`transcript:${it.source.toLowerCase()}`).first<{ id: number }>())!.id;
      cache.set(it.source, sid);
    }
    const ins = await env.DB.prepare(
      "INSERT OR IGNORE INTO items (source_id, external_id, title, author, url, published_at, body) VALUES (?,?,?,?,?,?,?)",
    ).bind(sid, it.external_id, it.title, it.author ?? it.source, it.url ?? null, pub.toISOString(), body).run();
    if (!ins.meta.changes) { duplicate++; continue; }
    const stmts = chunkText(body).map((t, i) =>
      env.DB.prepare("INSERT INTO chunks (item_id, idx, text) VALUES (?,?,?)").bind(ins.meta.last_row_id, i, t));
    await wholeOrNothing(env, ins.meta.last_row_id, async () => {
      for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
      await addTextSegments(env, ins.meta.last_row_id, it.author ?? it.source, body);
    });
    added++;
  }
  return { added, duplicate, skipped };
}

/** What an article said before it was updated, and what it says now. */
export interface Changed { id: number; was: { title: string; body: string }; title: string; body: string }
/** Articles of the last two days that their site has rewritten since they were saved. Paragraphs that did not change keep their id, because answers point at them. */
export async function refreshItems(env: Env, items: InItem[], now = new Date()): Promise<Changed[]> {
  const fresh = items.filter((it) => +now - Date.parse(it.published_at) < 2 * 86400_000); if (!fresh.length) return [];
  const old = new Map((await env.DB.prepare("SELECT id, external_id, title, body, author FROM items WHERE external_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(fresh.map((x) => x.external_id))).all<{ id: number; external_id: string; title: string; body: string; author: string }>()).results.map((r) => [r.external_id, r]));
  const out: Changed[] = [];
  for (const it of fresh) {
    const o = old.get(it.external_id), body = cleanBody(it.body ?? ""); if (!o || !body || !it.title || (o.body === body && o.title === it.title)) continue;
    const segs = textSegments(body), had = (await env.DB.prepare("SELECT idx, text FROM segments WHERE item_id = ? ORDER BY idx").bind(o.id).all<{ idx: number; text: string }>()).results;
    let same = 0; while (same < had.length && same < segs.length && had[same].text === segs[same]) same++;
    // one batch is one transaction: the article is never half old and half new
    await env.DB.batch([env.DB.prepare("UPDATE items SET title = ?, body = ? WHERE id = ?").bind(it.title, body, o.id), env.DB.prepare("DELETE FROM chunks WHERE item_id = ?").bind(o.id), ...chunkText(body).map((t, i) => env.DB.prepare("INSERT INTO chunks (item_id, idx, text) VALUES (?,?,?)").bind(o.id, i, t)),
      env.DB.prepare("DELETE FROM segments WHERE item_id = ? AND idx >= ?").bind(o.id, same), ...segs.slice(same).map((t, i) => env.DB.prepare("INSERT INTO segments (item_id, idx, start_s, speaker, probably, conf, kind, text) VALUES (?,?,NULL,?,0,NULL,'analysis',?)").bind(o.id, same + i, it.author ?? it.source, t))]);
    out.push({ id: o.id, was: { title: o.title, body: o.body }, title: it.title, body });
  }
  return out;
}

/** Which external ids we already hold, so a sync can skip them before transcribing. */
export async function knownIds(env: Env, ids: string[]): Promise<string[]> {
  const out: string[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const part = ids.slice(i, i + 50);
    const rows = await env.DB.prepare(`SELECT external_id FROM items WHERE external_id IN (${part.map(() => "?").join(",")})`)
      .bind(...part).all<{ external_id: string }>();
    out.push(...rows.results.map((r) => r.external_id));
  }
  return out;
}

export interface InSegment {
  start?: number | null;     // seconds from episode start
  speaker?: string | null;   // null when unknown
  probably?: boolean;        // best guess, shown to the reader as "probably"
  conf?: number | null;
  kind?: "analysis" | "banter" | "ad" | "report";
  text: string;
}
export interface InSegItem extends Omit<InItem, "body"> { segments: InSegment[]; replace?: boolean }

const KINDS = new Set(["analysis", "banter", "ad", "report"]);
export const MAX_SEGMENTS_PER_CALL = 1500;

/** Speaker-attributed transcripts from the Mac pipeline. Idempotent on external_id; replace:true re-labels an episode. */
export async function ingestSegments(env: Env, items: InSegItem[]) {
  let added = 0, replaced = 0, duplicate = 0, skipped = 0, segments = 0, relabeled = 0, staged = 0;
  const notes: unknown[] = [];
  const cache = new Map<string, number>();
  const hidden = new Set(await notOnboarded(env));
  for (const it of items) {
    const pub = new Date(it.published_at);
    // Spelling fixes first: stored text has them, so a relabel or an identical re-post must be compared (and staged) with them too
    const segs = (it.segments ?? []).filter((s) => s && typeof s.text === "string" && s.text.trim()).map((s) => ({ ...s, text: applyGlossary(s.text.trim()).text }));
    if (!it.source || !it.external_id || !it.title || !segs.length || isNaN(pub.getTime())) { skipped++; continue; }
    let sid = cache.get(it.source);
    if (!sid) {
      await env.DB.prepare("INSERT OR IGNORE INTO sources (name, kind, match) VALUES (?,?,?)")
        .bind(it.source, it.via ?? "whisper", `transcript:${it.source.toLowerCase()}`).run();
      sid = (await env.DB.prepare("SELECT id FROM sources WHERE match = ?").bind(`transcript:${it.source.toLowerCase()}`).first<{ id: number }>())!.id;
      cache.set(it.source, sid);
    }
    // body keeps the item page and old search working: speaker-prefixed text, ads removed
    const body = segs.filter((s) => s.kind !== "ad").map((s) => (s.speaker ? `[${s.speaker}${s.probably ? " (probably)" : ""}] ` : "") + s.text).join("\n\n");
    const existing = await env.DB.prepare("SELECT id FROM items WHERE external_id = ?").bind(it.external_id).first<{ id: number }>();
    let itemId: number;
    if (existing && !it.replace) { duplicate++; continue; }
    if (existing) {
      // identical words and labels as when it was extracted: nothing changed, so keep its segments, quotes and positions
      try {
        const v = await env.DB.prepare("SELECT transcript_hash, label_version FROM kb_item_versions WHERE item_id = ?").bind(existing.id).first<{ transcript_hash: string; label_version: string }>();
        if (v) {
          const h = await hashSegments(segs.map((s) => ({ speaker: s.speaker ?? null, probably: s.probably ? 1 : 0, kind: KINDS.has(s.kind ?? "") ? (s.kind as string) : "analysis", text: s.text.trim() })));
          if (h.transcript === v.transcript_hash && h.label === v.label_version) { duplicate++; continue; }
        }
      } catch { /* version table not created yet */ }
      itemId = existing.id;
      // An item with derived rows (blocks, positions, quotes) is never deleted in place:
      //  - same words and turn boundaries, new labels  -> UPDATE the labels in place (F1), nothing is re-extracted
      //  - changed words or boundaries                -> write a hidden shadow build next to it; it replaces the live one only after its gates pass (F3)
      if (await hasDerived(env, itemId)) {
        const rl = await relabelInPlace(env, itemId, segs);
        if (rl.ok) { relabeled++; notes.push({ external_id: it.external_id, relabel: rl }); continue; }
        const live = (await env.DB.prepare("SELECT id, external_id, source_id, published_at FROM items WHERE id = ?").bind(itemId).first<any>())!;
        const sh = await stageShadow(env, live, it, segs, rl.reason ?? "text_change");
        staged++; segments += segs.length; notes.push({ external_id: it.external_id, staged: sh, why: rl.reason });
        continue;
      }
      // nothing derived yet: safe to replace in place
      for (const sql of ["DELETE FROM kb_done_items WHERE item_id = ?"]) {
        try { await env.DB.prepare(sql).bind(itemId).run(); } catch { /* KB tables not created yet */ }
      }
      await env.DB.batch([
        env.DB.prepare("DELETE FROM segments WHERE item_id = ?").bind(itemId),
        env.DB.prepare("DELETE FROM chunks WHERE item_id = ?").bind(itemId),
        env.DB.prepare("UPDATE items SET title = ?, url = ?, body = ?, author = ? WHERE id = ?").bind(it.title, it.url ?? null, body, it.author ?? it.source, itemId),
      ]);
      replaced++;
    } else {
      const ins = await env.DB.prepare(
        "INSERT INTO items (source_id, external_id, title, author, url, published_at, body) VALUES (?,?,?,?,?,?,?)",
      ).bind(sid, it.external_id, it.title, it.author ?? it.source, it.url ?? null, pub.toISOString(), body).run();
      itemId = ins.meta.last_row_id;
      added++;
    }
    const stmts = segs.map((s, i) => env.DB.prepare(
      "INSERT INTO segments (item_id, idx, start_s, speaker, probably, conf, kind, text) VALUES (?,?,?,?,?,?,?,?)",
    ).bind(itemId, i, s.start ?? null, s.speaker ?? null, s.probably ? 1 : 0, s.conf ?? null, KINDS.has(s.kind ?? "") ? s.kind : "analysis", s.text));
    const write = async () => { for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50)); };
    await (existing ? write() : wholeOrNothing(env, itemId, write)); // a failed re-post of an existing episode is retried with replace:true
    segments += stmts.length;
    // Shows not yet through the onboarding gate stay hidden: the Mac re-posts them as live (Dec 14 and Dec 17 leaks), so retire on arrival.
    if (hidden.has(it.source)) await env.DB.prepare("UPDATE items SET ep_status = 'retired' WHERE id = ? AND ep_status = 'live'").bind(itemId).run();
  }
  return { added, replaced, relabeled, staged, duplicate, skipped, segments, ...(notes.length ? { notes } : {}) };
}
