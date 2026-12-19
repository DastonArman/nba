import { glossaryHits } from "./kbglossary";
import type { Env } from "./ingest";

/** Nightly deterministic checker on log_answer text: every quoted span must be (near-)verbatim in the stored transcript,
 *  speaker and date named beside a quote must match the matched segment, and absence claims are flagged (policy: never claim someone did not say something).
 *  No model calls, $0. Results: table answer_checks, rolled into kb_report usage:latest.answer_checks. */
export const CHECK_DDL = ["CREATE TABLE IF NOT EXISTS answer_checks (answer_id INTEGER PRIMARY KEY, at INTEGER NOT NULL, quotes_n INTEGER NOT NULL, quotes_ok INTEGER NOT NULL, detail TEXT)"];
export const MIN_QUOTE_CHARS = 25, PASS = 0.95;

const norm = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
const toks = (s: string) => norm(s).split(" ").filter(Boolean);

/** Quoted spans in an answer: “…” or "…" with at least MIN_QUOTE_CHARS characters. Ellipsis and [...] split a quote into pieces that are checked separately. */
export function extractQuotes(answer: string): { quote: string; pos: number; pieces: string[] }[] {
  // Pair quote marks properly: curly pairs are explicit; straight marks pair 1st-2nd, 3rd-4th... so a closing mark is never read as an opening one. Spans over MIN chars only.
  const spans: { q: string; pos: number }[] = [];
  for (const m of answer.matchAll(/“([^”]*)”/g)) spans.push({ q: m[1], pos: m.index ?? 0 });
  const straight = [...answer.matchAll(/"/g)].map((m) => m.index ?? 0);
  for (let i = 0; i + 1 < straight.length; i += 2) spans.push({ q: answer.slice(straight[i] + 1, straight[i + 1]), pos: straight[i] });
  const out: { quote: string; pos: number; pieces: string[] }[] = [];
  for (const { q: raw, pos } of spans) {
    const q = raw.trim();
    if (q.length < MIN_QUOTE_CHARS || q.length > 1200 || /\n\s*\n/.test(q) || q.includes("**")) continue;
    const pieces = q.split(/\s*(?:…|\.\.\.|\[\s*(?:…|\.\.\.)?\s*\])\s*/).map((p) => p.replace(/\[[^\]]*\]/g, " ").replace(/^>\s*/gm, "").trim()).filter((p) => toks(p).length >= 5);
    if (pieces.length) out.push({ quote: q, pos, pieces });
  }
  return out;
}

/** Fraction of the piece's token 3-grams that occur in the text (1 = verbatim up to punctuation and case). */
export function containment(piece: string, text: string): number {
  const p = toks(piece), t = toks(text);
  if (p.length < 3) return t.join(" ").includes(p.join(" ")) ? 1 : 0;
  const grams = new Set<string>(); for (let i = 0; i + 3 <= t.length; i++) grams.add(t.slice(i, i + 3).join(" "));
  let hit = 0, n = 0; for (let i = 0; i + 3 <= p.length; i++) { n++; if (grams.has(p.slice(i, i + 3).join(" "))) hit++; }
  return n ? hit / n : 0;
}

export const ABSENCE_RE = /\b(?:never (?:said|mentioned|talked|discussed|addressed|brought up|commented)|did(?:n't| not) (?:say|mention|talk about|discuss|address|comment)|has(?:n't| not) (?:said|mentioned|talked|discussed|addressed)|no one (?:has )?(?:said|discussed|mentioned|talked)|nobody (?:has )?(?:said|discussed|mentioned|talked)|not (?:once|a single)|there is no (?:evidence|record|mention)|(?:library|transcripts?) (?:has|have|contains?) nothing)\b/i;
export function absenceClaims(answer: string): string[] {
  const out: string[] = []; for (const s of answer.split(/(?<=[.!?])\s+/)) { const m = ABSENCE_RE.exec(s); if (m) out.push(s.slice(0, 200)); } return out;
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
/** Dates written next to a quote (ISO or 'Month D, YYYY' / 'Month D'), as YYYY-MM-DD or MM-DD. */
export function datesNear(s: string): string[] {
  const out: string[] = [];
  for (const m of s.matchAll(/\b(20\d\d)-(\d\d)-(\d\d)\b/g)) out.push(`${m[1]}-${m[2]}-${m[3]}`);
  for (const m of s.matchAll(new RegExp(`\\b(${MONTHS.join("|")})\\.? (\\d{1,2})(?:,? (20\\d\\d))?`, "gi"))) { const mm = String(MONTHS.indexOf(m[1].toLowerCase()) + 1).padStart(2, "0"), dd = m[2].padStart(2, "0"); out.push(m[3] ? `${m[3]}-${mm}-${dd}` : `${mm}-${dd}`); }
  return out;
}
export const dateOk = (claimed: string, published: string) => claimed.length === 10 ? claimed === published : published.endsWith(claimed);

interface Cand { id: number; text: string; speaker: string | null; show: string; published: string; title: string }
async function candidates(env: Env, piece: string, ids: number[]): Promise<Cand[]> {
  const sel = "SELECT sg.id, sg.text, sg.speaker, s.name show, substr(i.published_at,1,10) published, i.title FROM segments sg JOIN items i ON i.id = sg.item_id JOIN sources s ON s.id = i.source_id";
  const out = new Map<number, Cand>();
  if (ids.length) for (const r of (await env.DB.prepare(`${sel} WHERE sg.id IN (SELECT value FROM json_each(?))`).bind(JSON.stringify(ids)).all<Cand>()).results) out.set(r.id, r);
  const w = [...new Set(toks(piece))].filter((x) => x.length >= 5).sort((a, b) => b.length - a.length).slice(0, 6);
  if (w.length >= 3) { try { for (const r of (await env.DB.prepare(`${sel} JOIN segments_fts ON segments_fts.rowid = sg.id WHERE segments_fts MATCH ? ORDER BY bm25(segments_fts) LIMIT 15`).bind(w.map((x) => `"${x}"`).join(" AND ")).all<Cand>()).results) out.set(r.id, r); } catch { /* fts unavailable */ } }
  return [...out.values()];
}

export interface QuoteResult { quote: string; best: number; ok: boolean; segment_id: number | null; speaker_flag?: string; date_flag?: string }
/** Quoted spans that are really episode titles (the model quotes titles when citing) are not claims about what someone said. */
export const isTitle = (quote: string, titles: string[]): boolean => { const n = norm(quote); return titles.some((t) => { const m = norm(t); return m === n || m.includes(n) || n.includes(m); }); };
export const titlesInTrace = (text: string): string[] => [...new Set([...text.matchAll(/"episode":"((?:[^"\\]|\\.)+)"/g)].map((m) => m[1].replace(/\\"/g, '"')))];
export async function checkAnswer(env: Env, answer: string, seenIds: number[], speakers: string[], titles: string[] = []): Promise<{ quotes: QuoteResult[]; absence: string[]; asr: string[] }> {
  const quotes: QuoteResult[] = [];
  for (const q of extractQuotes(answer)) {
    if (isTitle(q.quote, titles)) continue;
    let best = 1, seg: Cand | null = null;
    for (const piece of q.pieces) {
      let pb = 0, ps: Cand | null = null;
      for (const c of await candidates(env, piece, seenIds)) { const s = containment(piece, c.text); if (s > pb) { pb = s; ps = c; } }
      if (pb < best) { best = pb; seg = ps; } else if (!seg) seg = ps;
    }
    const r: QuoteResult = { quote: q.quote.slice(0, 160), best: +best.toFixed(2), ok: best >= PASS, segment_id: seg?.id ?? null };
    if (r.ok && seg) {
      const near = answer.slice(Math.max(0, q.pos - 220), q.pos + q.quote.length + 220), low = near.toLowerCase();
      const named = speakers.filter((n) => low.includes(n.toLowerCase()));
      if (named.length && seg.speaker && !named.some((n) => n.toLowerCase() === seg!.speaker!.toLowerCase())) r.speaker_flag = `answer names ${named[0]}, segment speaker is ${seg.speaker}`;
      const d = datesNear(near); if (d.length && !d.some((x) => dateOk(x, seg!.published))) r.date_flag = `answer says ${d[0]}, segment is ${seg.published}`;
    }
    quotes.push(r);
  }
  return { quotes, absence: absenceClaims(answer), asr: glossaryHits(answer) };
}

/** Process up to `max` unchecked answers. Called nightly (and safe to call any time). */
export async function checkAnswers(env: Env, max = 60): Promise<{ checked: number }> {
  for (const d of CHECK_DDL) await env.DB.prepare(d).run();
  const rows = (await env.DB.prepare("SELECT a.id, a.answer, a.usage_ids FROM usage_answers a WHERE NOT EXISTS (SELECT 1 FROM answer_checks c WHERE c.answer_id = a.id) ORDER BY a.id LIMIT ?").bind(max).all<any>()).results;
  if (!rows.length) return { checked: 0 };
  const speakers = (await env.DB.prepare("SELECT DISTINCT speaker FROM segments WHERE speaker IS NOT NULL AND speaker NOT LIKE 'Guest %' LIMIT 400").all<{ speaker: string }>()).results.map((r) => r.speaker);
  for (const r of rows) {
    const uids: number[] = JSON.parse(r.usage_ids || "[]");
    const seen: number[] = [];
    if (uids.length) for (const u of (await env.DB.prepare("SELECT result_ids FROM usage_log WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(uids)).all<{ result_ids: string }>()).results) { try { for (const x of JSON.parse(u.result_ids || "[]")) if (typeof x === "number") seen.push(x); } catch { /* skip */ } }
    const titles = seen.length ? (await env.DB.prepare("SELECT DISTINCT i.title FROM items i JOIN segments sg ON sg.item_id = i.id WHERE sg.id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(seen.slice(0, 200))).all<{ title: string }>()).results.map((x) => x.title) : [];
    const res = await checkAnswer(env, String(r.answer), seen.slice(0, 200), speakers, titles);
    await env.DB.prepare("INSERT OR REPLACE INTO answer_checks (answer_id, at, quotes_n, quotes_ok, detail) VALUES (?,?,?,?,?)").bind(r.id, Math.floor(Date.now() / 1000), res.quotes.length, res.quotes.filter((q) => q.ok).length, JSON.stringify(res).slice(0, 6000)).run();
  }
  return { checked: rows.length };
}

/** Roll-up for usage:latest. */
export async function checkSummary(env: Env, since: number): Promise<Record<string, unknown>> {
  try {
    await env.DB.prepare(CHECK_DDL[0]).run();
    const t = await env.DB.prepare("SELECT COUNT(*) answers, SUM(quotes_n) quotes, SUM(quotes_ok) ok FROM answer_checks WHERE at >= ?").bind(since).first<any>();
    const rows = (await env.DB.prepare("SELECT answer_id, detail FROM answer_checks WHERE at >= ? ORDER BY answer_id DESC LIMIT 200").bind(since).all<any>()).results;
    const bad: any[] = [], flags: any[] = []; let absence = 0, speakerF = 0, dateF = 0, asrN = 0; const asrEx: any[] = [];
    for (const r of rows) { let d: any; try { d = JSON.parse(r.detail); } catch { continue; } absence += d.absence?.length ?? 0; if (d.asr?.length) { asrN++; if (asrEx.length < 5) asrEx.push({ answer_id: r.answer_id, forms: d.asr }); }
      for (const q of d.quotes ?? []) { if (!q.ok && bad.length < 8) bad.push({ answer_id: r.answer_id, best: q.best, quote: q.quote }); if (q.speaker_flag) { speakerF++; if (flags.length < 8) flags.push({ answer_id: r.answer_id, flag: q.speaker_flag }); } if (q.date_flag) { dateF++; if (flags.length < 8) flags.push({ answer_id: r.answer_id, flag: q.date_flag }); } } }
    return { answers_checked: t?.answers ?? 0, quotes: t?.quotes ?? 0, quote_pass_rate: t?.quotes ? Math.round((100 * t.ok) / t.quotes) : null, bar: 95, speaker_flags: speakerF, date_flags: dateF, absence_claims: absence, asr_misspellings: asrN, asr_examples: asrEx, failing_quotes: bad, flags };
  } catch (e) { return { error: String(e).slice(0, 120) }; }
}

/** Nightly: once per UTC day after 07:00 UTC (3 AM ET). */
export async function checkTick(env: Env): Promise<void> {
  const now = new Date(); if (now.getUTCHours() < 7) return;
  const day = now.toISOString().slice(0, 10);
  const cur = await env.DB.prepare("SELECT value FROM kb_report WHERE key='answercheck:last'").first<{ value: string }>().catch(() => null);
  if (cur?.value === day) return;
  await checkAnswers(env);
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES ('answercheck:last', ?)").bind(day).run();
}
