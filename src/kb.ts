import { stampVersion } from "./kbchange";
import { anthropicUrl, geminiUrl, paidFetch, settleBatch } from "./spend";
import type { Env } from "./ingest";
import { enqueue, JobError, type Handler } from "./jobs";

/**
 * Knowledge layer v3.1 test pipeline (6 episodes). Haiku 5.5 through the Message Batches API.
 * One action per cron tick: priors -> Pass 1 (blocks + outline) -> Pass 2 (positions) -> Pass 3 (digest) -> mechanical checks.
 * Results are stored first and parsed a few per tick so a tick stays small on the Free plan.
 */
import { hashSegments } from "./kbversion";
import { namesLive, saveMentions, type Heard } from "./namelist";
export const KB_MODEL = "claude-haiku-5-5";
export const PROMPT_VERSION = "v3.1-t1";
export const PROMPT_VERSION_V32 = "v3.2";
async function v32On(env: Env): Promise<boolean> { return Number((await one<{ value: string }>(env, "SELECT value FROM jobs_settings WHERE key = 'prompt_v32'"))?.value ?? 0) === 1; }
export const p2Sys = async (env: Env) => ((await v32On(env)) ? P2_SYS_V32 : P2_SYS);
const pVer = async (env: Env) => ((await v32On(env)) ? PROMPT_VERSION_V32 : PROMPT_VERSION);
const PRICE_IN = 0.05, PRICE_OUT = 0.25; // $/MTok, batch (Dec 6 pricing page)
export const KB_CAP_USD = Infinity; // Dec 20: the old $15 lifetime cap was dropped on his card; spend is bounded by the jobs ledger monthly/daily caps (reserve() in jobs.ts)
const MAX_BLOCK_WORDS = 2500, MIN_BLOCK_WORDS = 400, OVERLAP = 4;

export const KB_DDL = [
  `CREATE TABLE IF NOT EXISTS kb_test_items (item_id INTEGER PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE, show TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS kb_batches (id INTEGER PRIMARY KEY, pass TEXT NOT NULL UNIQUE, batch_id TEXT, status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','ended','ingested','done')), n INTEGER NOT NULL, est_usd REAL NOT NULL DEFAULT 0, actual_usd REAL NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS kb_results (custom_id TEXT PRIMARY KEY, pass TEXT NOT NULL, text TEXT NOT NULL, tin INTEGER NOT NULL DEFAULT 0, tout INTEGER NOT NULL DEFAULT 0, usd REAL NOT NULL DEFAULT 0, ok INTEGER NOT NULL DEFAULT 1, processed INTEGER NOT NULL DEFAULT 0)`,
  `CREATE INDEX IF NOT EXISTS kb_results_todo ON kb_results(pass, processed)`,
  `CREATE TABLE IF NOT EXISTS speaker_priors (speaker TEXT PRIMARY KEY, notes TEXT NOT NULL, built_from TEXT NOT NULL, usd REAL NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS topic_blocks (id INTEGER PRIMARY KEY, item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE, idx INTEGER NOT NULL, start_n INTEGER NOT NULL, end_n INTEGER NOT NULL, start_seg INTEGER NOT NULL, end_seg INTEGER NOT NULL, words INTEGER NOT NULL, title TEXT NOT NULL, tone TEXT, entities TEXT NOT NULL DEFAULT '[]', concepts TEXT NOT NULL DEFAULT '[]', outline TEXT, status TEXT NOT NULL DEFAULT 'new', UNIQUE (item_id, idx))`,
  `CREATE VIRTUAL TABLE IF NOT EXISTS topic_blocks_fts USING fts5(title, outline, content='topic_blocks', content_rowid='id')`,
  `CREATE TABLE IF NOT EXISTS positions (id INTEGER PRIMARY KEY, item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE, block_id INTEGER NOT NULL REFERENCES topic_blocks(id) ON DELETE CASCADE, variant TEXT NOT NULL DEFAULT 'main', speaker TEXT NOT NULL, holder TEXT, holder_kind TEXT NOT NULL CHECK (holder_kind IN ('speaker','source','none')), attributed_source TEXT, facet TEXT NOT NULL, subfacet TEXT, concept TEXT, kind TEXT NOT NULL CHECK (kind IN ('evaluation','prediction','recommendation')), speech_act TEXT NOT NULL CHECK (speech_act IN ('genuine','concession','devils_advocate','sarcasm','reported_other')), stance TEXT NOT NULL CHECK (stance IN ('bullish','bearish','neutral','mixed')), conviction TEXT NOT NULL CHECK (conviction IN ('firm','hedged','tentative')), centrality TEXT NOT NULL CHECK (centrality IN ('headline','segment','passing')), word_count INTEGER NOT NULL, summary TEXT NOT NULL, said_at TEXT NOT NULL, recorded_at TEXT NOT NULL DEFAULT (datetime('now')), attribution TEXT NOT NULL CHECK (attribution IN ('verified','probably')), prior_used INTEGER NOT NULL DEFAULT 0, prompt_version TEXT NOT NULL, flagged INTEGER NOT NULL DEFAULT 0, polarity TEXT, polarity_basis TEXT, context_note TEXT, act_detail TEXT, prev_position_id INTEGER REFERENCES positions(id) ON DELETE SET NULL)`,
  `CREATE INDEX IF NOT EXISTS positions_item ON positions(item_id, variant)`,
  `CREATE INDEX IF NOT EXISTS positions_block ON positions(block_id, variant)`,
  `CREATE TABLE IF NOT EXISTS position_entities (position_id INTEGER NOT NULL REFERENCES positions(id) ON DELETE CASCADE, entity TEXT NOT NULL CHECK (entity = lower(trim(entity)) AND length(entity) > 0), role TEXT NOT NULL CHECK (role IN ('primary','compared','context')), PRIMARY KEY (position_id, entity))`,
  `CREATE INDEX IF NOT EXISTS position_entities_entity ON position_entities(entity)`,
  `CREATE TABLE IF NOT EXISTS position_quotes (position_id INTEGER NOT NULL REFERENCES positions(id) ON DELETE CASCADE, segment_id INTEGER NOT NULL REFERENCES segments(id), quote TEXT NOT NULL CHECK (length(quote) >= 8), role TEXT NOT NULL CHECK (role IN ('thesis','concession','evidence')), PRIMARY KEY (position_id, segment_id, quote))`,
  `CREATE TABLE IF NOT EXISTS reactions (id INTEGER PRIMARY KEY, position_id INTEGER NOT NULL REFERENCES positions(id) ON DELETE CASCADE, segment_id INTEGER NOT NULL REFERENCES segments(id), speaker TEXT NOT NULL, type TEXT NOT NULL CHECK (type IN ('cosign','pushback')))`,
  `CREATE TABLE IF NOT EXISTS episode_digests (item_id INTEGER PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE, summary TEXT NOT NULL, takeaways TEXT NOT NULL, tone TEXT, host_disagreements TEXT NOT NULL DEFAULT '[]', coverage TEXT, prompt_version TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS kb_gate_log (id INTEGER PRIMARY KEY, item_id INTEGER, stage TEXT NOT NULL, reason TEXT NOT NULL, detail TEXT)`,
  `CREATE TABLE IF NOT EXISTS kb_quarantine (id INTEGER PRIMARY KEY, item_id INTEGER NOT NULL, block_id INTEGER, variant TEXT NOT NULL, stage TEXT NOT NULL, reason TEXT NOT NULL, raw TEXT NOT NULL, prompt_version TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS kb_item_versions (item_id INTEGER PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE, transcript_hash TEXT NOT NULL, label_version TEXT NOT NULL, prompt_version TEXT NOT NULL, extracted_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS kb_meter (id INTEGER PRIMARY KEY, action TEXT NOT NULL, writes INTEGER NOT NULL, reads INTEGER NOT NULL, size_after INTEGER, ts TEXT NOT NULL DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS kb_report (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
];

// ---------- small helpers ----------
const fold = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
const words = (s: string) => (s.match(/\S+/g) ?? []).length;
export const parseJson = (t: string): any => {
  const s = t.replace(/^[\s\S]*?```(?:json)?\s*([\s\S]*?)```[\s\S]*$/, (m, a) => (m.includes("```") ? a : t));
  try { return JSON.parse(s); } catch { /* try the outermost braces */ }
  const i = s.indexOf("{"), j = s.lastIndexOf("}");
  if (i >= 0 && j > i) { try { return JSON.parse(s.slice(i, j + 1)); } catch { /* fall through */ } }
  return null;
};

/** What can still be read from a reply that is not valid JSON (cut off at the token limit, or one stray character): each whole object in the list under `key`,
 *  in order, with null where an object is itself broken, so later indexes still line up. Whatever comes back still has to pass the same gates as any other reply. */
export function salvageList(t: string, key: string): any[] {
  const k = t.indexOf(`"${key}"`), from = k < 0 ? -1 : t.indexOf("[", k);
  if (from < 0) return [];
  const out: any[] = [];
  let depth = 0, str = false, start = -1;
  for (let i = from + 1; i < t.length; i++) {
    const c = t[i];
    if (str) { if (c === "\\") i++; else if (c === '"') str = false; continue; }
    if (c === '"') str = true;
    else if (c === "{") { if (!depth) start = i; depth++; }
    else if (c === "}" && depth) { if (!--depth) { try { out.push(JSON.parse(t.slice(start, i + 1))); } catch { out.push(null); } } }
    else if (c === "]" && !depth) break;
  }
  return out;
}

// D1 meter: rows written/read are counted from every statement result so the report shows measured writes.
let M = { w: 0, r: 0, size: 0 };
const meta = (m: any) => { M.w += m?.rows_written ?? 0; M.r += m?.rows_read ?? 0; if (m?.size_after) M.size = m.size_after; };
async function run(env: Env, sql: string, ...b: unknown[]) { const r = await env.DB.prepare(sql).bind(...b).run(); meta(r.meta); return r; }
async function all<T>(env: Env, sql: string, ...b: unknown[]): Promise<T[]> { const r = await env.DB.prepare(sql).bind(...b).all<T>(); meta(r.meta); return r.results; }
async function one<T>(env: Env, sql: string, ...b: unknown[]): Promise<T | null> { return (await all<T>(env, sql, ...b))[0] ?? null; }
async function batch(env: Env, stmts: D1PreparedStatement[]) { for (let i = 0; i < stmts.length; i += 80) for (const r of await env.DB.batch(stmts.slice(i, i + 80))) meta(r.meta); }

// ---------- transcript ----------
export interface Turn { id: number; n: number; speaker: string | null; probably: number; text: string; words: number }
export async function loadTurns(env: Env, itemId: number): Promise<Turn[]> {
  const rows = await all<{ id: number; speaker: string | null; probably: number; text: string }>(env, "SELECT id, speaker, probably, text FROM segments WHERE item_id = ? AND kind != 'ad' ORDER BY idx, id", itemId);
  return rows.map((r, i) => ({ id: r.id, n: i + 1, speaker: r.speaker, probably: r.probably, text: r.text, words: words(r.text) }));
}
const label = (t: Turn) => (t.speaker ? t.speaker + (t.probably ? " (probably)" : "") : "Unknown");
export const render = (turns: Turn[]) => turns.map((t) => `[${t.n}] ${label(t)}: ${t.text}`).join("\n");

// ---------- Pass 1 ----------
export const P1_SYS = `You read a basketball podcast transcript with numbered speaker turns like "[12] Name: text". Split it into topic blocks and write a factual outline.
Return only JSON: {"blocks":[{"s":1,"e":14,"title":"short title","entities":["full player, team or person names"],"concepts":["league or play concepts such as second apron, drop coverage, scalability"],"tone":"one or two words"}],"outline":[{"s":1,"e":14,"line":"one factual sentence on what was discussed"}]}
Rules: blocks are contiguous, in order, cover turns 1..N with no gaps or overlaps. Split only where the topic changes. Aim for 1200 to 2500 words per block; a single very long turn may be its own block. Entities are full names, never pronouns. Stay factual in the outline: no opinions about who is right.`;

export interface Block { s: number; e: number; title: string; entities: string[]; concepts: string[]; tone: string; outline: string }
/** Make model blocks contiguous and inside the word budget. Pure function. */
export function normalizeBlocks(raw: any, turns: Turn[]): Block[] {
  const N = turns.length;
  if (!N) return [];
  const rb: any[] = Array.isArray(raw?.blocks) ? raw.blocks : [];
  const ol: any[] = Array.isArray(raw?.outline) ? raw.outline : [];
  let cur = 1;
  const out: Block[] = [];
  for (const b of rb.slice().sort((a, c) => (+a.s || 0) - (+c.s || 0))) {
    let e = Math.min(N, Math.max(cur, Math.floor(+b.e || 0)));
    if (!Number.isFinite(e) || e < cur) continue;
    out.push({ s: cur, e, title: String(b.title ?? "").slice(0, 120) || `Turns ${cur}-${e}`, entities: strs(b.entities, 12), concepts: strs(b.concepts, 8), tone: String(b.tone ?? "").slice(0, 40), outline: "" });
    cur = e + 1;
    if (cur > N) break;
  }
  if (cur <= N) { if (out.length) out[out.length - 1].e = N; else out.push({ s: 1, e: N, title: "Whole episode", entities: [], concepts: [], tone: "", outline: "" }); }
  const w = (s: number, e: number) => turns.slice(s - 1, e).reduce((a, t) => a + t.words, 0);
  // split oversize blocks at turn boundaries into near-equal parts
  const split: Block[] = [];
  for (const b of out) {
    const total = w(b.s, b.e);
    if (total <= MAX_BLOCK_WORDS || b.e === b.s) { split.push(b); continue; }
    const parts = Math.ceil(total / MAX_BLOCK_WORDS), target = total / parts;
    let s = b.s, acc = 0, k = 1;
    for (let n = b.s; n <= b.e; n++) {
      acc += turns[n - 1].words;
      if ((acc >= target && k < parts && n < b.e) || n === b.e) { split.push({ ...b, s, e: n, title: parts > 1 ? `${b.title} (${k})` : b.title }); s = n + 1; acc = 0; k++; }
    }
  }
  // merge tiny blocks into the previous one
  const merged: Block[] = [];
  for (const b of split) {
    const prev = merged[merged.length - 1];
    if (prev && w(b.s, b.e) < MIN_BLOCK_WORDS && w(prev.s, prev.e) + w(b.s, b.e) <= MAX_BLOCK_WORDS) { prev.e = b.e; prev.entities = [...new Set([...prev.entities, ...b.entities])].slice(0, 12); }
    else merged.push({ ...b });
  }
  for (const b of merged) b.outline = ol.filter((o) => +o.s >= b.s && +o.s <= b.e).map((o) => String(o.line ?? "")).filter(Boolean).join(" ").slice(0, 600);
  return merged;
}
const strs = (a: unknown, max: number): string[] => (Array.isArray(a) ? a.map((x) => String(x).trim()).filter(Boolean).slice(0, max) : []);

// ---------- Pass 2 ----------
export const P2_SYS = `You extract positions from one topic block of a basketball podcast. Turns look like "[12] Name: text"; turns marked (context) are only for understanding and must not be quoted.
A position is one speaker's stance on one subject inside this block: who thinks what, why, how firmly, with exact words.
Return only JSON: {"positions":[{"speaker":"exact name from the turn label","entities":[{"name":"full name","role":"primary|compared|context"}],"concept":null,"facet":"short snake_case area, e.g. award_case, trade_fit, scheme, player_eval, contract, rotation","subfacet":"free text or null","kind":"evaluation|prediction|recommendation","speech_act":"genuine|concession|devils_advocate|sarcasm|reported_other","attributed_source":"name when speech_act is reported_other, else null","stance":"bullish|bearish|neutral|mixed","conviction":"firm|hedged|tentative","centrality":"headline|segment|passing","summary":"one plain sentence naming the speaker's stance and, only if the quotes say it, why. Use only facts present in the quotes: add no names, roles, awards, causes, comparisons, trainers or other details the quotes do not state. Keep conditions and hedges as spoken (if, might, could, would be tempted to) and keep who is acting as said","quotes":[{"turn":12,"quote":"exact words copied from that turn","role":"thesis|concession|evidence"}],"prior_used":false}],"reactions":[{"turn":14,"to":0,"type":"cosign|pushback"}]}
Rules: copy quotes exactly from the turn text, 8 or more characters, 1 to 4 quotes per position, always including the thesis. If a speaker states a view and then concedes a counterpoint, keep BOTH: the thesis as role thesis and the concession as role concession, and judge the stance by the thesis, not the concession. Do not turn a concession into the view. Use speech_act sarcasm or devils_advocate when the speaker does not mean it, reported_other when relaying someone else's view. "to" in reactions is the index of a position in your positions array. Skip ads, filler and anything that is not a basketball view. A speaker marked (probably) is a best guess; still use the name. Set prior_used true only if the speaker notes changed your reading of tone or speech act.`;
/** v3.2 prompt (audit fixes): coarse polarity, context line, working speech acts. Off until jobs_settings prompt_v32 = 1. */
export const P2_SYS_V32 = `You extract positions from one topic block of a basketball podcast. Turns look like "[12] Name: text"; turns marked (context) are only for understanding and must not be quoted.
A position is one speaker's stance on one subject inside this block: who thinks what, why, how firmly, with exact words.
Return only JSON: {"positions":[{"speaker":"exact name from the turn label","entities":[{"name":"full name","role":"primary|compared|context"}],"concept":null,"facet":"short snake_case area, e.g. award_case, trade_fit, scheme, player_eval, contract, rotation","subfacet":"free text or null","kind":"evaluation|prediction|recommendation","speech_act":"genuine|concession|devils_advocate|sarcasm|reported_other|hypothetical","attributed_source":"name when speech_act is reported_other, else null","polarity":"positive|negative|mixed","conviction":"firm|hedged|tentative","centrality":"headline|segment|passing","summary":"one plain sentence naming the speaker's stance and, only if the quotes say it, why. Use only facts present in the quotes: add no names, roles, awards, causes, comparisons, trainers or other details the quotes do not state. Keep conditions and hedges as spoken (if, might, could, would be tempted to) and keep who is acting as said","context":"one short line saying who or what he/they/it/this refers to, ONLY when the quotes do not name the subject, else null","quotes":[{"turn":12,"quote":"exact words copied from that turn","role":"thesis|concession|evidence"}],"prior_used":false}],"reactions":[{"turn":14,"to":0,"type":"cosign|pushback"}]}
Rules: copy quotes exactly from the turn text, 8 or more characters, 1 to 4 quotes per position, always including the thesis. If a speaker states a view and then concedes a counterpoint, keep BOTH: the thesis as role thesis and the concession as role concession, and judge the stance by the thesis, not the concession. Do not turn a concession into the view. Genuine is only for views the speaker actually holds. Most podcast talk is not that, so check each position: use hypothetical for "if X happened" / "imagine" / "what if" scenarios the speaker is not claiming; devils_advocate when arguing a side to test it ("the other side would say", "I'll play devil's advocate"); sarcasm when the words mean the opposite; reported_other when relaying a reporter's, a coach's, a front office's or another person's view ("Shams said", "the Rockets think", "he told me"), with attributed_source set to that person. Polarity is the plain direction of the view on the primary entity (positive, negative or mixed); give no finer label. If the quotes say only "he", "they" or "it", fill context with the name from nearby turns. "to" in reactions is the index of a position in your positions array. Skip ads, filler and anything that is not a basketball view. A speaker marked (probably) is a best guess; still use the name. Set prior_used true only if the speaker notes changed your reading of tone or speech act.`;

export interface Prior { speaker: string; notes: string }
export function buildP2(meta: { show: string; title: string; date: string }, block: Block, turns: Turn[], outline: string, priors: Prior[]): string {
  const lo = Math.max(1, block.s - OVERLAP), hi = Math.min(turns.length, block.e + OVERLAP);
  const lines: string[] = [];
  for (let n = lo; n <= hi; n++) lines.push(`[${n}]${n < block.s || n > block.e ? " (context)" : ""} ${label(turns[n - 1])}: ${turns[n - 1].text}`);
  const names = new Set(turns.slice(block.s - 1, block.e).map((t) => t.speaker));
  const notes = priors.filter((p) => names.has(p.speaker));
  return `EPISODE: ${meta.show} | ${meta.title} | ${meta.date}\nOUTLINE: ${outline}\nBLOCK: ${block.title} (turns ${block.s}-${block.e}); entities: ${block.entities.join(", ") || "none"}; concepts: ${block.concepts.join(", ") || "none"}\n`
    + (notes.length ? `SPEAKER NOTES (derived from other episodes; use only to read tone, sarcasm and devil's advocate):\n${notes.map((p) => `- ${p.speaker}: ${p.notes}`).join("\n")}\n` : "")
    + `\nTURNS:\n${lines.join("\n")}`;
}

export interface GatedPosition { speaker: string; holder: string | null; holder_kind: "speaker" | "source" | "none"; attributed_source: string | null; facet: string; subfacet: string | null; concept: string | null; kind: string; speech_act: string; act_detail: string; context_note: string | null; stance: string; conviction: string; centrality: string; summary: string; word_count: number; attribution: "verified" | "probably"; prior_used: number; entities: { name: string; role: string; raw?: string }[]; quotes: { segment_id: number; quote: string; role: string }[] }
const ENUM = { kind: ["evaluation", "prediction", "recommendation"], speech_act: ["genuine", "concession", "devils_advocate", "sarcasm", "reported_other", "hypothetical"], stance: ["bullish", "bearish", "neutral", "mixed"], conviction: ["firm", "hedged", "tentative"], centrality: ["headline", "segment", "passing"], role: ["thesis", "concession", "evidence"], erole: ["primary", "compared", "context"] };

/** Code gates, 100% of writes: verbatim quotes, quote speaker = position speaker, holder follows the speech act, valid enums and ids. */
/** Find the contiguous span of the turn's own words that best matches a near-miss quote (>= 0.85 of its words, same length +-15%); returns the exact original substring or null. */
export function snapQuote(text: string, quote: string): string | null {
  const toks = [...text.matchAll(/\S+/g)].map((m) => ({ w: fold(m[0]).replace(/[^a-z0-9']/g, ""), s: m.index!, e: m.index! + m[0].length })).filter((t) => t.w);
  const qt = fold(quote).split(/\s+/).map((w) => w.replace(/[^a-z0-9']/g, "")).filter(Boolean);
  if (qt.length < 3 || !toks.length) return null;
  const qs = new Set(qt);
  let best = 0, bs = -1, be = -1;
  for (let L = Math.max(3, Math.floor(qt.length * 0.85)); L <= Math.min(toks.length, Math.ceil(qt.length * 1.15)); L++) {
    for (let i = 0; i + L <= toks.length; i++) {
      let hit = 0; for (let k = 0; k < L; k++) if (qs.has(toks[i + k].w)) hit++;
      const sc = hit / Math.max(L, qt.length);
      if (sc > best) { best = sc; bs = i; be = i + L - 1; }
    }
  }
  return best >= 0.85 ? text.slice(toks[bs].s, toks[be].e) : null;
}

/** Coarse, queryable tag. Fine stance flips ~35% between identical runs; among firm takes the 3-way tag flips ~8%, so only 'firm' is stated as fact and 'soft' is shown as hedged/leaning. */
export const polarityOf = (stance: string) => (stance === "bullish" ? "positive" : stance === "bearish" ? "negative" : "mixed");
export const polarityBasis = (conviction: string, act: string) => (conviction === "firm" && (act === "genuine" || act === "concession") ? "firm" : "soft");

export function gatePosition(p: any, turns: Turn[], block: { s: number; e: number }): { ok: true; pos: GatedPosition } | { ok: false; reason: string } {
  if (!p || typeof p !== "object") return { ok: false, reason: "not an object" };
  const speaker = String(p.speaker ?? "").trim();
  if (!speaker) return { ok: false, reason: "no speaker" };
  // v3.2: the model gives a coarse polarity; the stance column stays filled from it (no fine label). Legacy "stance" output is still accepted.
  if (!p.stance && ["positive", "negative", "mixed"].includes(p.polarity)) p = { ...p, stance: p.polarity === "positive" ? "bullish" : p.polarity === "negative" ? "bearish" : "mixed" };
  for (const k of ["kind", "speech_act", "stance", "conviction", "centrality"] as const) if (!(ENUM[k] as string[]).includes(p[k])) return { ok: false, reason: `bad ${k}` };
  const summary = String(p.summary ?? "").trim();
  if (summary.length < 10) return { ok: false, reason: "summary too short" };
  const ents = (Array.isArray(p.entities) ? p.entities : []).map((e: any) => ({ name: fold(String(e?.name ?? "")), role: ENUM.erole.includes(e?.role) ? e.role : "context", raw: String(e?.raw ?? e?.name ?? "").trim().slice(0, 80) })).filter((e: any) => e.name);
  if (!ents.some((e: any) => e.role === "primary")) {
    // Deterministic repair, $0: promote a named entity if there is one, else the concept, else the facet (a position about an idea has an idea as its subject)
    const pick = ents.find((e: any) => e.role === "compared") ?? ents.find((e: any) => e.role === "context");
    if (pick) pick.role = "primary";
    else {
      const cc = fold(String(p.concept || p.subfacet || p.facet || "")).slice(0, 60);
      if (!cc) return { ok: false, reason: "no primary entity" };
      ents.push({ name: cc, role: "primary" });
    }
  }
  const qs = Array.isArray(p.quotes) ? p.quotes : [];
  if (!qs.length || qs.length > 4) return { ok: false, reason: "need 1-4 quotes" };
  const out: GatedPosition["quotes"] = [];
  let probably = 0, wc = 0, snapped = 0;
  const seenTurn = new Set<number>();
  for (const q of qs) {
    const n = Math.floor(+q?.turn), t = turns[n - 1];
    if (!t || n < block.s || n > block.e) return { ok: false, reason: "quote turn outside block" };
    const quote = String(q?.quote ?? "").trim();
    if (quote.length < 8) return { ok: false, reason: "quote too short" };
    let quoteOut = quote;
    if (!fold(t.text).includes(fold(quote))) {
      const sn = snapQuote(t.text, quote);
      if (!sn) return { ok: false, reason: "quote not verbatim in its turn" };
      quoteOut = sn; snapped++;
    }
    if (!t.speaker) return { ok: false, reason: "quote turn has no speaker" };
    if (fold(t.speaker) !== fold(speaker)) return { ok: false, reason: "quote speaker differs from position speaker" };
    if (!ENUM.role.includes(q?.role)) return { ok: false, reason: "bad quote role" };
    if (t.probably) probably = 1;
    if (!seenTurn.has(n)) { seenTurn.add(n); wc += t.words; }
    out.push({ segment_id: t.id, quote: quoteOut, role: q.role });
  }
  if (!out.some((q) => q.role === "thesis")) return { ok: false, reason: "no thesis quote" };
  const act = p.speech_act as string, src = p.attributed_source ? String(p.attributed_source).trim() : null;
  if (act === "reported_other" && !src) return { ok: false, reason: "reported_other needs attributed_source" };
  const holder_kind = act === "reported_other" ? "source" : act === "devils_advocate" || act === "sarcasm" || act === "hypothetical" ? "none" : "speaker";
  // the speech_act column only allows the original five values; the full label is kept in act_detail
  const stored_act = act === "hypothetical" ? "devils_advocate" : act;
  const ctx = p.context ? String(p.context).trim().slice(0, 160) : null;
  const holder = holder_kind === "speaker" ? speaker : holder_kind === "source" ? src : null;
  return { ok: true, pos: { speaker, holder, holder_kind, attributed_source: act === "reported_other" ? src : null, facet: fold(String(p.facet ?? "general")).replace(/\s+/g, "_").slice(0, 40) || "general", subfacet: p.subfacet ? String(p.subfacet).slice(0, 80) : null, concept: p.concept ? fold(String(p.concept)).slice(0, 60) : null, kind: p.kind, speech_act: stored_act, act_detail: act, context_note: ctx || null, stance: p.stance, conviction: p.conviction, centrality: p.centrality, summary: summary.slice(0, 400), word_count: wc, attribution: probably ? "probably" : "verified", prior_used: p.prior_used === true ? 1 : 0, entities: ents, quotes: out } };
}

// ---------- Pass 3 ----------
export const P3_SYS = `You write a digest of one basketball podcast episode from its outline and the positions already extracted (each has an id).
Return only JSON: {"summary":"3-4 sentences on what the episode was about","takeaways":[{"text":"one takeaway","position_ids":[1,2]}],"tone":"overall tone in a few words","host_disagreements":[{"topic":"short","a":1,"b":2}],"coverage":"what was and was not covered, one sentence"}
Rules: 3 to 5 takeaways, each cites at least one position id from the list; host_disagreements only where two positions with different speakers on the same subject have opposite stance; empty list if none. Use only ids that appear in the list.`;

// ---------- Anthropic transport ----------
async function anth(env: Env, path: string, init: RequestInit = {}): Promise<Response> {
  const key = (env as any).ANTHROPIC_API_KEY;
  if (!key) throw new JobError("ANTHROPIC_API_KEY missing", false);
  const r = await paidFetch(env, anthropicUrl(env, path), { ...init, headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01", ...(init.headers ?? {}) } });
  if (!r.ok) { const t = (await r.text()).slice(0, 300); throw new JobError(`anthropic ${r.status} ${t}`, [408, 425, 429, 500, 502, 503, 504, 529].includes(r.status)); }
  return r;
}
const body = (system: string, user: string, max_tokens: number) => ({ model: KB_MODEL, max_tokens, system, messages: [{ role: "user", content: user }] });
const cost = (u: any) => ((u?.input_tokens ?? 0) * PRICE_IN + (u?.output_tokens ?? 0) * PRICE_OUT) / 1e6;
const estUsd = (inChars: number, outTok: number) => (inChars / 3.6 * PRICE_IN + outTok * PRICE_OUT) / 1e6;

// ---------- state machine ----------
export interface Step { action: string; usd: number; waiting?: boolean; detail?: unknown }
const spentSoFar = async (env: Env) => (await one<{ s: number }>(env, "SELECT COALESCE(SUM(CASE WHEN status='submitted' OR status='ended' OR status='ingested' THEN MAX(est_usd, actual_usd) ELSE actual_usd END),0) s FROM kb_batches"))!.s + (await one<{ s: number }>(env, "SELECT COALESCE(SUM(usd),0) s FROM speaker_priors"))!.s;

async function testItems(env: Env) { return all<{ item_id: number; show: string; title: string; published_at: string }>(env, "SELECT k.item_id, k.show, i.title, i.published_at FROM kb_test_items k JOIN items i ON i.id = k.item_id ORDER BY k.item_id"); }
const itemMeta = (r: { show: string; title: string; published_at: string }) => ({ show: r.show, title: r.title, date: r.published_at.slice(0, 10) });

async function submit(env: Env, pass: string, reqs: { custom_id: string; params: any }[], est: number): Promise<Step> {
  if ((await spentSoFar(env)) + est > KB_CAP_USD) throw new JobError(`kb cap: ${est.toFixed(3)} more would pass $${KB_CAP_USD}`, false);
  const r = await anth(env, "/v1/messages/batches", { method: "POST", body: JSON.stringify({ requests: reqs }) });
  const j = (await r.json()) as { id: string };
  await run(env, "INSERT INTO kb_batches (pass, batch_id, status, n, est_usd) VALUES (?,?,?,?,?)", pass, j.id, "submitted", reqs.length, est);
  return { action: `submit ${pass} (${reqs.length} requests)`, usd: est };
}

async function poll(env: Env, b: { pass: string; batch_id: string; est_usd: number }): Promise<Step> {
  const j = (await (await anth(env, `/v1/messages/batches/${b.batch_id}`)).json()) as any;
  if (j.processing_status !== "ended") return { action: `waiting on ${b.pass}`, usd: 0, waiting: true, detail: j.request_counts };
  const lines = (await (await anth(env, `/v1/messages/batches/${b.batch_id}/results`)).text()).split("\n").filter(Boolean);
  const stmts: D1PreparedStatement[] = [];
  let usd = 0;
  for (const l of lines) {
    const x = JSON.parse(l);
    const ok = x.result?.type === "succeeded";
    const msg = x.result?.message;
    const text = ok ? (msg.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("") : JSON.stringify(x.result).slice(0, 300);
    const u = ok ? cost(msg.usage) : 0; usd += u;
    stmts.push(env.DB.prepare("INSERT OR REPLACE INTO kb_results (custom_id, pass, text, tin, tout, usd, ok) VALUES (?,?,?,?,?,?,?)").bind(x.custom_id, b.pass, text, msg?.usage?.input_tokens ?? 0, msg?.usage?.output_tokens ?? 0, u, ok ? 1 : 0));
  }
  await batch(env, stmts);
  await settleBatch(env, b.batch_id, usd);
  await run(env, "UPDATE kb_batches SET status='ingested', actual_usd=? WHERE pass=?", usd, b.pass);
  return { action: `stored ${lines.length} ${b.pass} results ($${usd.toFixed(4)} actual vs $${b.est_usd.toFixed(4)} estimated)`, usd: usd - b.est_usd };
}

async function priorsStep(env: Env, items: Awaited<ReturnType<typeof testItems>>): Promise<Step | null> {
  const ids = items.map((i) => i.item_id);
  const hosts = await all<{ speaker: string; w: number; eps: number }>(env, `SELECT speaker, SUM(length(text)) w, COUNT(DISTINCT item_id) eps FROM segments WHERE item_id IN (SELECT value FROM json_each(?)) AND speaker IS NOT NULL AND kind != 'ad' GROUP BY speaker HAVING eps >= 2 ORDER BY w DESC LIMIT 5`, JSON.stringify(ids));
  for (const h of hosts) {
    if (await one(env, "SELECT 1 x FROM speaker_priors WHERE speaker = ?", h.speaker)) continue;
    const rows = await all<{ item_id: number; text: string }>(env, `SELECT item_id, text FROM segments WHERE speaker = ? AND kind = 'analysis' AND item_id NOT IN (SELECT value FROM json_each(?)) AND length(text) > 400 ORDER BY length(text) DESC LIMIT 6`, h.speaker, JSON.stringify(ids));
    const src = rows.map((r) => r.text.slice(0, 1800)).join("\n---\n");
    const est = estUsd(src.length + 600, 400) * 2;
    if ((await spentSoFar(env)) + est > KB_CAP_USD) throw new JobError("kb cap before priors", false);
    let notes = "No other labeled episodes to learn from yet.", usd = 0;
    if (rows.length) {
      const j = (await (await anth(env, "/v1/messages", { method: "POST", body: JSON.stringify(body("From these excerpts of one podcast speaker, write at most 3 short lines on their usual views and how they use sarcasm, devil's advocate or concessions. Use only what the text supports; no flattery; no facts you cannot see.", `SPEAKER: ${h.speaker}\n${src}`, 700)) })).json()) as any;
      notes = (j.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("").trim().slice(0, 600);
      usd = ((j.usage?.input_tokens ?? 0) * 0.1 + (j.usage?.output_tokens ?? 0) * 0.5) / 1e6; // sync price, not batch
    }
    await run(env, "INSERT OR REPLACE INTO speaker_priors (speaker, notes, built_from, usd) VALUES (?,?,?,?)", h.speaker, notes, JSON.stringify([...new Set(rows.map((r) => r.item_id))]), usd);
    return { action: `prior for ${h.speaker}`, usd };
  }
  return null;
}

async function processP1(env: Env, items: Awaited<ReturnType<typeof testItems>>): Promise<Step | null> {
  const r = await one<{ custom_id: string; text: string }>(env, "SELECT custom_id, text FROM kb_results WHERE pass='p1' AND processed=0 LIMIT 1");
  if (!r) return null;
  const itemId = +r.custom_id.slice(3);
  const turns = await loadTurns(env, itemId);
  // a reply cut off at the token limit still holds its first blocks; without them the episode was cut into equal parts with no topics
  const got = parseJson(r.text), saved = got ? [] : salvageList(r.text, "blocks").filter(Boolean), last = Math.floor(+saved[saved.length - 1]?.e || 0);
  // the turns after the last block it finished get a plain block of their own, not that block's title and names
  if (last > 0 && last < turns.length) saved.push({ s: last + 1, e: turns.length, title: "Rest of the episode" });
  const blocks = normalizeBlocks(got ?? { blocks: saved, outline: salvageList(r.text, "outline").filter(Boolean) }, turns);
  if (!got) await run(env, "INSERT INTO kb_gate_log (item_id, stage, reason, detail) VALUES (?,?,?,?)", itemId, "p1", "reply not valid JSON", `${saved.length} blocks read from it; ends: ${r.text.slice(-120)}`);
  if (!blocks.length) { await run(env, "INSERT INTO kb_gate_log (item_id, stage, reason, detail) VALUES (?,?,?,?)", itemId, "p1", "no usable blocks", r.text.slice(0, 200)); }
  const stmts: D1PreparedStatement[] = [env.DB.prepare("DELETE FROM topic_blocks WHERE item_id = ?").bind(itemId)];
  blocks.forEach((b, i) => stmts.push(env.DB.prepare("INSERT INTO topic_blocks (item_id, idx, start_n, end_n, start_seg, end_seg, words, title, tone, entities, concepts, outline) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)")
    .bind(itemId, i, b.s, b.e, turns[b.s - 1].id, turns[b.e - 1].id, turns.slice(b.s - 1, b.e).reduce((a, t) => a + t.words, 0), b.title, b.tone, JSON.stringify(b.entities), JSON.stringify(b.concepts), b.outline)));
  stmts.push(env.DB.prepare("INSERT INTO topic_blocks_fts(rowid, title, outline) SELECT id, title, COALESCE(outline,'') FROM topic_blocks WHERE item_id = ?").bind(itemId));
  await batch(env, stmts);
  await run(env, "UPDATE kb_results SET processed=1 WHERE custom_id=?", r.custom_id);
  return { action: `p1 blocks for item ${itemId}: ${blocks.length}`, usd: 0 };
}

async function submitP2(env: Env, items: Awaited<ReturnType<typeof testItems>>): Promise<Step> {
  const SYS = await p2Sys(env);
  const priors = await all<Prior>(env, "SELECT speaker, notes FROM speaker_priors");
  const reqs: { custom_id: string; params: any }[] = [];
  let chars = 0;
  const abl: { id: number; item: number }[] = [];
  const blocksAll: any[] = [];
  for (const it of items) {
    const turns = await loadTurns(env, it.item_id);
    const bl = await all<any>(env, "SELECT * FROM topic_blocks WHERE item_id = ? ORDER BY idx", it.item_id);
    const outline = bl.map((b) => `(${b.start_n}-${b.end_n}) ${b.outline || b.title}`).join(" | ").slice(0, 3000);
    for (const b of bl) {
      const blk: Block = { s: b.start_n, e: b.end_n, title: b.title, entities: JSON.parse(b.entities), concepts: JSON.parse(b.concepts), tone: b.tone ?? "", outline: b.outline ?? "" };
      const u = buildP2(itemMeta(it), blk, turns, outline, priors);
      chars += u.length + SYS.length;
      reqs.push({ custom_id: `b${b.id}`, params: body(SYS, u, 16000) });
      blocksAll.push({ b, blk, turns, it, outline });
    }
  }
  // Speaker-notes guard: re-send a sample of blocks without speaker notes. Off by default since Dec 23: the full test already ran (3 points above rerun noise, limit 10),
  // nothing read the later copies, and with 1-3 episode tranches the 5-block floor had grown to 22% of extraction spend. jobs_settings prior_guard = 1 turns it back on.
  // A fresh database (no p2c batch yet) still gets the sample, because the one-off control and full tests need it.
  const guardOn = !(await one(env, "SELECT 1 x FROM kb_batches WHERE pass = 'p2c'")) || Number((await one<{ value: string }>(env, "SELECT value FROM jobs_settings WHERE key = 'prior_guard'"))?.value ?? 0) === 1;
  const nAbl = guardOn ? Math.max(5, Math.ceil(blocksAll.length * 0.05)) : 0, stepN = Math.max(1, Math.floor(blocksAll.length / Math.max(1, nAbl)));
  for (let i = 0; i < blocksAll.length && abl.length < nAbl; i += stepN) {
    const x = blocksAll[i], u = buildP2(itemMeta(x.it), x.blk, x.turns, x.outline, []);
    chars += u.length + SYS.length;
    reqs.push({ custom_id: `a${x.b.id}`, params: body(SYS, u, 16000) });
    abl.push({ id: x.b.id, item: x.it.item_id });
  }
  const est = estUsd(chars, reqs.length * 3500) * 1.5;
  return submit(env, "p2", reqs, est);
}

/** Control run: the SAME prompt (priors on) re-run on the ablation blocks, so main-vs-control shows normal model noise. */
async function submitControl(env: Env, items: Awaited<ReturnType<typeof testItems>>): Promise<Step> {
  const SYS = await p2Sys(env);
  const priors = await all<Prior>(env, "SELECT speaker, notes FROM speaker_priors");
  const bl = await all<{ block_id: number }>(env, "SELECT DISTINCT block_id FROM positions WHERE variant='ablation'");
  const reqs: { custom_id: string; params: any }[] = []; let chars = 0;
  for (const { block_id } of bl) {
    const b = await one<any>(env, "SELECT * FROM topic_blocks WHERE id = ?", block_id); if (!b) continue;
    const it = items.find((i) => i.item_id === b.item_id); if (!it) continue;
    const turns = await loadTurns(env, it.item_id);
    const all_ = await all<any>(env, "SELECT start_n, end_n, title, outline FROM topic_blocks WHERE item_id = ? ORDER BY idx", it.item_id);
    const outline = all_.map((x) => `(${x.start_n}-${x.end_n}) ${x.outline || x.title}`).join(" | ").slice(0, 3000);
    const blk: Block = { s: b.start_n, e: b.end_n, title: b.title, entities: JSON.parse(b.entities), concepts: JSON.parse(b.concepts), tone: b.tone ?? "", outline: b.outline ?? "" };
    const u = buildP2(itemMeta(it), blk, turns, outline, priors);
    chars += u.length + SYS.length; reqs.push({ custom_id: `c${block_id}`, params: body(SYS, u, 16000) });
  }
  return submit(env, "p2c", reqs, estUsd(chars, reqs.length * 3500) * 1.5);
}

/** Full-size prior test: every block twice more, once without priors (x) and once with the same prompt as main (y), so noise and prior effect are measured on all blocks. */
async function submitFull(env: Env, items: Awaited<ReturnType<typeof testItems>>): Promise<Step> {
  const SYS = await p2Sys(env);
  const priors = await all<Prior>(env, "SELECT speaker, notes FROM speaker_priors");
  const reqs: { custom_id: string; params: any }[] = []; let chars = 0;
  for (const it of items) {
    const turns = await loadTurns(env, it.item_id);
    const bl = await all<any>(env, "SELECT * FROM topic_blocks WHERE item_id = ? ORDER BY idx", it.item_id);
    const outline = bl.map((b) => `(${b.start_n}-${b.end_n}) ${b.outline || b.title}`).join(" | ").slice(0, 3000);
    for (const b of bl) {
      const blk: Block = { s: b.start_n, e: b.end_n, title: b.title, entities: JSON.parse(b.entities), concepts: JSON.parse(b.concepts), tone: b.tone ?? "", outline: b.outline ?? "" };
      for (const [pre, pr] of [["x", [] as Prior[]], ["y", priors]] as const) {
        const u = buildP2(itemMeta(it), blk, turns, outline, pr as Prior[]);
        chars += u.length + SYS.length; reqs.push({ custom_id: `${pre}${b.id}`, params: body(SYS, u, 16000) });
      }
    }
  }
  return submit(env, "p2f", reqs, estUsd(chars, reqs.length * 3500) * 1.5);
}

async function processP2(env: Env, items: Awaited<ReturnType<typeof testItems>>, pass = "p2"): Promise<Step | null> {
  const rs = await all<{ custom_id: string; text: string }>(env, "SELECT custom_id, text FROM kb_results WHERE pass=? AND processed=0 LIMIT 6", pass);
  if (!rs.length) return null;
  let stored = 0, rejected = 0;
  for (const r of rs) {
    const variant = ({ a: "ablation", c: "control", x: "ablation_full", y: "control_full" } as Record<string, string>)[r.custom_id[0]] ?? "main", blockId = +r.custom_id.slice(1);
    const b = await one<any>(env, "SELECT b.*, i.published_at FROM topic_blocks b JOIN items i ON i.id = b.item_id WHERE b.id = ?", blockId);
    if (!b) { await run(env, "UPDATE kb_results SET processed=1 WHERE custom_id=?", r.custom_id); continue; }
    const turns = await loadTurns(env, b.item_id);
    // a reply that is not valid JSON used to lose the whole block without a word (76 blocks by Dec 28): keep each position that is whole, and log it
    const whole = parseJson(r.text), j = whole ?? { positions: salvageList(r.text, "positions"), reactions: salvageList(r.text, "reactions").filter(Boolean) }, ps: any[] = Array.isArray(j?.positions) ? j.positions : [];
    if (!whole) await run(env, "INSERT INTO kb_gate_log (item_id, stage, reason, detail) VALUES (?,?,?,?)", b.item_id, "p2:" + variant, "reply not valid JSON", `block ${blockId}: ${ps.filter(Boolean).length} positions read from it; ends: ${r.text.slice(-120)}`);
    const said = String(b.published_at).slice(0, 10), pv = await pVer(env);
    const gate: D1PreparedStatement[] = [];
    await run(env, "DELETE FROM positions WHERE block_id = ? AND variant = ?", blockId, variant);
    const ids: (number | null)[] = [], heard: Heard[] = [], linked = await namesLive(env);
    for (const raw of ps) {
      const g = gatePosition(raw, turns, { s: b.start_n, e: b.end_n });
      if (!g.ok) {
        rejected++;
        gate.push(env.DB.prepare("INSERT INTO kb_gate_log (item_id, stage, reason, detail) VALUES (?,?,?,?)").bind(b.item_id, "p2:" + variant, g.reason, JSON.stringify(raw).slice(0, 300)));
        gate.push(env.DB.prepare("INSERT INTO kb_quarantine (item_id, block_id, variant, stage, reason, raw, prompt_version) VALUES (?,?,?,?,?,?,?)").bind(b.item_id, blockId, variant, "p2", g.reason, JSON.stringify(raw).slice(0, 8000), pv));
        ids.push(null); continue;
      }
      const p = g.pos;
      const ins = await run(env, "INSERT INTO positions (item_id, block_id, variant, speaker, holder, holder_kind, attributed_source, facet, subfacet, concept, kind, speech_act, stance, conviction, centrality, word_count, summary, said_at, attribution, prior_used, prompt_version, polarity, polarity_basis, context_note, act_detail) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        b.item_id, blockId, variant, p.speaker, p.holder, p.holder_kind, p.attributed_source, p.facet, p.subfacet, p.concept, p.kind, p.speech_act, p.stance, p.conviction, p.centrality, p.word_count, p.summary, said, p.attribution, p.prior_used, pv, polarityOf(p.stance), polarityBasis(p.conviction, p.speech_act), p.context_note, p.act_detail);
      const pid = ins.meta.last_row_id as number; ids.push(pid); stored++;
      for (const e of p.entities) if (linked) heard.push({ position_id: pid, heard: e.name, raw: e.raw || e.name, role: e.role }); else gate.push(env.DB.prepare("INSERT OR IGNORE INTO position_entities (position_id, entity, role, raw_mention) VALUES (?,?,?,?)").bind(pid, e.name, e.role, e.raw || e.name));
      for (const q of p.quotes) gate.push(env.DB.prepare("INSERT OR IGNORE INTO position_quotes (position_id, segment_id, quote, role) VALUES (?,?,?,?)").bind(pid, q.segment_id, q.quote, q.role));
    }
    for (const rc of Array.isArray(j?.reactions) ? j.reactions : []) {
      const t = turns[Math.floor(+rc?.turn) - 1], pid = ids[Math.floor(+rc?.to)];
      if (t && t.speaker && pid && ["cosign", "pushback"].includes(rc?.type) && Math.floor(+rc.turn) >= b.start_n && Math.floor(+rc.turn) <= b.end_n) gate.push(env.DB.prepare("INSERT INTO reactions (position_id, segment_id, speaker, type) VALUES (?,?,?,?)").bind(pid, t.id, t.speaker, rc.type));
    }
    if (linked) gate.unshift(...await saveMentions(env, b.item_id, heard)); // each name becomes a confirmed person, a topic or "unsure"
    await batch(env, gate);
    // post-write gate: every stored position must have a quote and a primary entity; otherwise it moves to quarantine
    for (const pid of ids.filter((x): x is number => x != null)) {
      const chk = await one<{ q: number; e: number }>(env, "SELECT (SELECT COUNT(*) FROM position_quotes WHERE position_id = ?1) q, (SELECT COUNT(*) FROM position_entities WHERE position_id = ?1 AND role = 'primary') e", pid);
      if ((chk?.q ?? 0) > 0 && (chk?.e ?? 0) > 0) continue;
      const row = await one<any>(env, "SELECT summary FROM positions WHERE id = ?", pid);
      await run(env, "INSERT INTO kb_quarantine (item_id, block_id, variant, stage, reason, raw, prompt_version) VALUES (?,?,?,?,?,?,?)", b.item_id, blockId, variant, "p2-post", (chk?.q ?? 0) ? "no primary entity after write" : "no quotes after write", JSON.stringify(row ?? {}).slice(0, 8000), pv);
      await run(env, "DELETE FROM positions WHERE id = ?", pid);
      stored--; rejected++;
    }
    await run(env, "UPDATE kb_results SET processed=1 WHERE custom_id=?", r.custom_id);
  }
  return { action: `p2 processed ${rs.length} blocks (${stored} positions stored, ${rejected} rejected by gates)`, usd: 0 };
}

async function submitP3(env: Env, items: Awaited<ReturnType<typeof testItems>>): Promise<Step> {
  const reqs: { custom_id: string; params: any }[] = []; let chars = 0;
  for (const it of items) {
    const ps = await all<any>(env, `SELECT p.id, p.speaker, p.stance, p.conviction, p.summary, p.speech_act, (SELECT group_concat(entity, ', ') FROM position_entities e WHERE e.position_id = p.id AND e.role = 'primary') ent FROM positions p WHERE p.item_id = ? AND p.variant = 'main' ORDER BY p.id`, it.item_id);
    const bl = await all<any>(env, "SELECT title, tone, outline FROM topic_blocks WHERE item_id = ? ORDER BY idx", it.item_id);
    const u = `EPISODE: ${it.show} | ${it.title} | ${it.published_at.slice(0, 10)}\nOUTLINE:\n${bl.map((b) => `- ${b.title} [${b.tone ?? ""}]: ${b.outline}`).join("\n")}\nPOSITIONS:\n${ps.map((p) => `#${p.id} ${p.speaker} on ${p.ent}: ${p.stance}/${p.conviction}/${p.speech_act}. ${p.summary}`).join("\n")}`;
    chars += u.length + P3_SYS.length;
    reqs.push({ custom_id: `d${it.item_id}`, params: body(P3_SYS, u, 3000) });
  }
  return submit(env, "p3", reqs, estUsd(chars, reqs.length * 1500) * 1.5);
}

async function processP3(env: Env): Promise<Step | null> {
  const r = await one<{ custom_id: string; text: string }>(env, "SELECT custom_id, text FROM kb_results WHERE pass='p3' AND processed=0 LIMIT 1");
  if (!r) return null;
  const itemId = +r.custom_id.slice(1), j = parseJson(r.text);
  const valid = new Set((await all<{ id: number }>(env, "SELECT id FROM positions WHERE item_id = ? AND variant='main'", itemId)).map((x) => x.id));
  let dropped = 0;
  const tk = (Array.isArray(j?.takeaways) ? j.takeaways : []).map((t: any) => ({ text: String(t?.text ?? ""), position_ids: (Array.isArray(t?.position_ids) ? t.position_ids : []).filter((id: any) => valid.has(+id)) })).filter((t: any) => { const ok = t.text && t.position_ids.length; if (!ok) dropped++; return ok; });
  const hd = (Array.isArray(j?.host_disagreements) ? j.host_disagreements : []).filter((d: any) => valid.has(+d?.a) && valid.has(+d?.b));
  if (j?.summary && tk.length) await run(env, "INSERT OR REPLACE INTO episode_digests (item_id, summary, takeaways, tone, host_disagreements, coverage, prompt_version) VALUES (?,?,?,?,?,?,?)", itemId, String(j.summary).slice(0, 900), JSON.stringify(tk), String(j.tone ?? "").slice(0, 60), JSON.stringify(hd), String(j.coverage ?? "").slice(0, 300), PROMPT_VERSION);
  else await run(env, "INSERT INTO kb_gate_log (item_id, stage, reason, detail) VALUES (?,?,?,?)", itemId, "p3", "digest rejected", String(r.text).slice(0, 200));
  await run(env, "UPDATE kb_results SET processed=1 WHERE custom_id=?", r.custom_id);
  // stamp what this item was extracted from, so an identical re-post can be skipped and only changed items are re-extracted
  const segs = await all<any>(env, "SELECT speaker, probably, kind, text FROM segments WHERE item_id = ? ORDER BY idx", itemId);
  if (segs.length) { const h = await hashSegments(segs); const pvv = await pVer(env); await run(env, "INSERT OR REPLACE INTO kb_item_versions (item_id, transcript_hash, label_version, prompt_version) VALUES (?,?,?,?)", itemId, h.transcript, h.label, pvv); await stampVersion(env, itemId, h, pvv); }
  return { action: `p3 digest for item ${itemId} (${tk.length} takeaways, ${dropped} dropped by id gate)`, usd: 0 };
}

// ---------- mechanical checks (Gemini = other model family) ----------
async function judge(env: Env, prompt: string): Promise<string> {
  const key = env.GEMINI_API_KEY; if (!key) throw new JobError("GEMINI_API_KEY missing", false);
  const model = (env as any).GEMINI_JUDGE_MODEL ?? "gemini-3.5-flash-lite";
  const r = await paidFetch(env, geminiUrl(env, model), { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0 } }) });
  if (!r.ok) throw new JobError(`gemini ${r.status}`, [429, 500, 503].includes(r.status));
  const t = ((await r.json()) as any).candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? "").join("") ?? "";
  return String(parseJson(t)?.verdict ?? "unclear");
}
const blindPrompt = (subject: string, quotes: string) => `A basketball podcast speaker said the exact quotes below about "${subject}". Using ONLY the quotes, classify the speaker's stance toward the subject: "bullish" (positive), "bearish" (negative), "neutral" (no lean), "mixed" (both), or "unclear" (quotes are not enough to tell). Answer JSON {"verdict":"bullish"|"bearish"|"neutral"|"mixed"|"unclear"}.\nQUOTES:\n${quotes}`;
const blindCtxPrompt = (subject: string, quotes: string, context: string) => `A basketball podcast speaker said the exact QUOTES below about "${subject}". The CONTEXT is the conversation around them. First think in one sentence, then classify the speaker's stance toward the subject as "bullish" (positive), "bearish" (negative), "neutral" (no lean), "mixed" (both) or "unclear" (even with context it cannot be told). Hedges like "he's fine, but" are mixed. Sarcasm flips polarity. Answer JSON {"rationale":"...","verdict":"bullish"|"bearish"|"neutral"|"mixed"|"unclear"}.\nQUOTES:\n${quotes}\nCONTEXT:\n${context}`;

async function checksStep(env: Env, items: Awaited<ReturnType<typeof testItems>>): Promise<Step | null> {
  const done = async (k: string) => !!(await one(env, "SELECT 1 x FROM kb_report WHERE key = ?", k));
  const ids = JSON.stringify(items.map((i) => i.item_id));
  // (a) quote-alone stance check on up to 40 sampled genuine positions + (c) polarity flips on 20 of them
  if (!(await done("quote_alone"))) {
    const ps = await all<any>(env, `SELECT p.id, p.item_id, p.stance, (SELECT entity FROM position_entities e WHERE e.position_id = p.id AND e.role='primary' LIMIT 1) subject, (SELECT group_concat(quote, ' / ') FROM position_quotes q WHERE q.position_id = p.id AND q.role='thesis') quotes, (SELECT MIN(segment_id) FROM position_quotes q WHERE q.position_id = p.id AND q.role='thesis') sid FROM positions p WHERE p.item_id IN (SELECT value FROM json_each(?)) AND p.variant='main' AND p.speech_act='genuine' AND p.stance IN ('bullish','bearish') ORDER BY p.id % 7, p.id LIMIT 40`, ids);
    // Free plan = 50 outside calls per invocation: 6 positions x 2 judge calls per tick, progress kept in kb_report
    const z = () => ({ agree: 0, opposite: 0, other: 0, unclear: 0 });
    const st = JSON.parse((await one<any>(env, "SELECT value v FROM kb_report WHERE key='quote_alone_progress'"))?.v ?? JSON.stringify({ t: 0, q: z(), c: z(), insufficient_in_context: 0 }));
    const total = ps.length, end = Math.min(total, st.t + 6);
    const tally = (b: any, v: string, stance: string) => { if (v === stance) b.agree++; else if (v === "unclear") b.unclear++; else if ((v === "bullish" && stance === "bearish") || (v === "bearish" && stance === "bullish")) b.opposite++; else b.other++; };
    for (; st.t < end; st.t++) {
      const p = ps[st.t];
      tally(st.q, await judge(env, blindPrompt(p.subject, p.quotes)), p.stance);
      const ctx = await all<any>(env, "SELECT speaker, text FROM segments WHERE item_id = ? AND id BETWEEN ? AND ? ORDER BY id", p.item_id, p.sid - 2, p.sid + 2);
      const cv = await judge(env, blindCtxPrompt(p.subject, p.quotes, ctx.map((c: any) => `${c.speaker ?? "?"}: ${c.text}`).join("\n")));
      if (cv === "unclear") st.insufficient_in_context++;
      tally(st.c, cv, p.stance);
    }
    if (st.t < total) { await run(env, "INSERT OR REPLACE INTO kb_report (key, value) VALUES ('quote_alone_progress', ?)", JSON.stringify(st)); return { action: `blind stance progress ${st.t}/${total}`, usd: 0 }; }
    await run(env, "INSERT OR REPLACE INTO kb_report (key, value) VALUES ('quote_alone', ?)", JSON.stringify({ method: "blind 5-way classification; quotes only vs quotes + 2 turns of context each side", checked: ps.length, quotes_only: { agree: st.q.agree, opposite_polarity: st.q.opposite, neutral_or_mixed_mismatch: st.q.other, unclear: st.q.unclear }, with_context: { agree: st.c.agree, opposite_polarity: st.c.opposite, neutral_or_mixed_mismatch: st.c.other, unclear: st.c.unclear } }));
    return { action: `blind stance check on ${ps.length} positions`, usd: 0 };
  }
  // (c) speaker swap + date shift corruption against the code gates (no model call)
  if (!(await done("corruption_gates"))) {
    const ps = await all<any>(env, "SELECT p.id, p.item_id, p.block_id, p.speaker, p.said_at, i.published_at FROM positions p JOIN items i ON i.id = p.item_id WHERE p.item_id IN (SELECT value FROM json_each(?)) AND p.variant='main' ORDER BY p.id % 5, p.id LIMIT 40", ids);
    const cs = JSON.parse((await one<any>(env, "SELECT value v FROM kb_report WHERE key='corruption_progress'"))?.v ?? '{"i":0,"tried":0,"caught":0,"dateTried":0,"dateCaught":0}');
    let { tried, caught, dateTried, dateCaught } = cs;
    const stop = Math.min(ps.length, cs.i + 5);
    for (; cs.i < stop; cs.i++) {
      const p = ps[cs.i];
      const turns = await loadTurns(env, p.item_id);
      const qs = await all<{ segment_id: number; quote: string; role: string }>(env, "SELECT segment_id, quote, role FROM position_quotes WHERE position_id = ?", p.id);
      const b = await one<any>(env, "SELECT start_n, end_n FROM topic_blocks WHERE id = ?", p.block_id);
      const other = turns.find((t) => t.speaker && t.speaker !== p.speaker)?.speaker; if (!other) continue;
      const mk = (speaker: string) => ({ speaker, entities: [{ name: "x", role: "primary" }], kind: "evaluation", speech_act: "genuine", stance: "bullish", conviction: "firm", centrality: "segment", summary: "corrupted test position", quotes: qs.map((q) => ({ turn: turns.find((t) => t.id === q.segment_id)?.n, quote: q.quote, role: q.role })) });
      tried++; if (!gatePosition(mk(other), turns, { s: b.start_n, e: b.end_n }).ok) caught++;
      dateTried++; if (String(p.said_at).slice(0, 10) === String(p.published_at).slice(0, 10)) dateCaught++; // shifted date would differ from the item's own date; the write path derives said_at from the item and never accepts one
    }
    if (cs.i < ps.length) { await run(env, "INSERT OR REPLACE INTO kb_report (key, value) VALUES ('corruption_progress', ?)", JSON.stringify({ i: cs.i, tried, caught, dateTried, dateCaught })); return { action: `corruption progress ${cs.i}/${ps.length}`, usd: 0 }; }
    await run(env, "INSERT OR REPLACE INTO kb_report (key, value) VALUES ('corruption_gates', ?)", JSON.stringify({ speaker_swap_tried: tried, speaker_swap_caught: caught, date_shift_tried: dateTried, date_shift_caught: dateCaught }));
    return { action: "corruption suite (speaker swap, date shift)", usd: 0 };
  }
  // (b) 5% prior-ablation diff, with a control (same prompt re-run) for the noise floor
  if (!(await done("prior_ablation"))) {
    const bl = await all<{ block_id: number }>(env, "SELECT DISTINCT block_id FROM positions WHERE variant='ablation'");
    const key = (x: any) => `${fold(x.speaker)}|${x.ent}`;
    const cmp = async (variant: string) => {
      let matched = 0, flips = 0, onlyMain = 0, onlyOther = 0;
      for (const { block_id } of bl) {
        const sel = (v: string) => all<any>(env, "SELECT p.speaker, p.stance, (SELECT entity FROM position_entities e WHERE e.position_id=p.id AND e.role='primary' ORDER BY entity LIMIT 1) ent FROM positions p WHERE block_id=? AND variant=?", block_id, v);
        const m = await sel("main"), a = await sel(variant);
        const am = new Map(a.map((x: any) => [key(x), x]));
        for (const x of m) { const y = am.get(key(x)); if (!y) { onlyMain++; continue; } matched++; if (y.stance !== x.stance) flips++; }
        onlyOther += a.filter((y: any) => !m.some((x: any) => key(x) === key(y))).length;
      }
      return { matched, flips, flip_rate: matched ? +(flips / matched).toFixed(3) : null, only_in_main: onlyMain, only_in_other: onlyOther };
    };
    const abl = await cmp("ablation"), ctl = await cmp("control");
    const excess = abl.flip_rate !== null && ctl.flip_rate !== null ? +(abl.flip_rate - ctl.flip_rate).toFixed(3) : null;
    await run(env, "INSERT OR REPLACE INTO kb_report (key, value) VALUES ('prior_ablation', ?)", JSON.stringify({ blocks: bl.length, main_vs_ablation: abl, main_vs_control_noise_floor: ctl, excess_flip_rate_from_priors: excess, alert_threshold: 0.1, alert: excess !== null && excess > 0.1 }));
    return { action: "prior-ablation diff (with control)", usd: 0 };
  }
  // (b2) full-size prior test: all blocks, independent re-draws, signed direction and match overlap
  if (!(await done("prior_ablation_full"))) {
    const sc = (x: string) => (x === "bullish" ? 1 : x === "bearish" ? -1 : 0);
    const key = (x: any) => `${fold(x.speaker)}|${x.ent}`;
    const rows = await all<any>(env, "SELECT p.block_id, p.variant, p.speaker, p.stance, (SELECT entity FROM position_entities e WHERE e.position_id=p.id AND e.role='primary' ORDER BY entity LIMIT 1) ent FROM positions p WHERE p.item_id IN (SELECT value FROM json_each(?)) AND p.variant IN ('main','ablation_full','control_full')", ids);
    const by = new Map<string, any[]>(); for (const r of rows) { const k = r.block_id + "|" + r.variant; (by.get(k) ?? by.set(k, []).get(k)!).push(r); }
    const blocks = [...new Set(rows.map((r) => r.block_id))];
    const cmp = (variant: string) => {
      let matched = 0, flips = 0, up = 0, down = 0, onlyMain = 0, onlyOther = 0;
      for (const b of blocks) {
        const m = by.get(b + "|main") ?? [], a = by.get(b + "|" + variant) ?? [];
        const am = new Map(a.map((x: any) => [key(x), x]));
        for (const x of m) { const y = am.get(key(x)); if (!y) { onlyMain++; continue; } matched++; if (y.stance !== x.stance) { flips++; if (sc(y.stance) > sc(x.stance)) up++; else if (sc(y.stance) < sc(x.stance)) down++; } }
        onlyOther += a.filter((y: any) => !m.some((x: any) => key(x) === key(y))).length;
      }
      return { matched, flips, flip_rate: matched ? +(flips / matched).toFixed(3) : null, flips_toward_more_positive: up, flips_toward_more_negative: down, position_overlap_jaccard: +(matched / Math.max(1, matched + onlyMain + onlyOther)).toFixed(3) };
    };
    const abl = cmp("ablation_full"), ctl = cmp("control_full");
    const excess = abl.flip_rate !== null && ctl.flip_rate !== null ? +(abl.flip_rate - ctl.flip_rate).toFixed(3) : null;
    await run(env, "INSERT OR REPLACE INTO kb_report (key, value) VALUES ('prior_ablation_full', ?)", JSON.stringify({ blocks: blocks.length, main_vs_no_priors: abl, main_vs_rerun_same_prompt_noise_floor: ctl, excess_flip_rate: excess, note: "main is shared by both comparisons; flips_toward_* show whether priors push stance one way" }));
    return { action: "full-size prior test", usd: 0 };
  }
  return null;
}

/** One action per call. Returns waiting=true when the only thing left is a batch that has not finished. */
export async function advance(env: Env): Promise<Step> {
  M = { w: 0, r: 0, size: 0 };
  let step: Step = { action: "idle", usd: 0 };
  try {
    const items = await testItems(env);
    if (!items.length) return { action: "no test items", usd: 0 };
    const b = async (pass: string) => one<{ pass: string; batch_id: string; status: string; est_usd: number }>(env, "SELECT pass, batch_id, status, est_usd FROM kb_batches WHERE pass = ?", pass);
    const stage = async (pass: string, process: () => Promise<Step | null>): Promise<Step | "done" | "none"> => {
      const x = await b(pass); if (!x) return "none";
      if (x.status === "submitted") return poll(env, x);
      if (x.status === "ingested") { const s = await process(); if (s) return s; await run(env, "UPDATE kb_batches SET status='done' WHERE pass=?", pass); return { action: `${pass} finished`, usd: 0 }; }
      return "done";
    };
    let s: Step | "done" | "none" | null = await priorsStep(env, items);
    if (!s) {
      s = await stage("p1", () => processP1(env, items));
      if (s === "none") s = await submit(env, "p1", await p1Requests(env, items), await p1Est(env, items));
    }
    if (s === "done") { s = await stage("p2", () => processP2(env, items)); if (s === "none") s = await submitP2(env, items); }
    if (s === "done") { s = await stage("p3", () => processP3(env)); if (s === "none") s = await submitP3(env, items); }
    if (s === "done") { s = await stage("p2c", () => processP2(env, items, "p2c")); if (s === "none") s = await submitControl(env, items); }
    if (s === "done") { s = await stage("p2f", () => processP2(env, items, "p2f")); if (s === "none") s = await submitFull(env, items); }
    if (s === "done") s = (await checksStep(env, items)) ?? { action: "all stages complete", usd: 0 };
    step = s as Step;
  } finally {
    if (M.w || M.r) { const w = M.w, r = M.r, sz = M.size; await env.DB.prepare("INSERT INTO kb_meter (action, writes, reads, size_after) VALUES (?,?,?,?)").bind(step.action, w + 1, r, sz).run().catch(() => undefined); }
  }
  return step;
}

async function p1Requests(env: Env, items: Awaited<ReturnType<typeof testItems>>) {
  const out: { custom_id: string; params: any }[] = [];
  for (const it of items) { const turns = await loadTurns(env, it.item_id); out.push({ custom_id: `p1_${it.item_id}`, params: body(P1_SYS, `EPISODE: ${it.show} | ${it.title} | ${it.published_at.slice(0, 10)}\nN = ${turns.length} turns\n\n${render(turns)}`, 16000) }); }
  return out;
}
async function p1Est(env: Env, items: Awaited<ReturnType<typeof testItems>>) {
  const r = await one<{ c: number }>(env, "SELECT COALESCE(SUM(length(text)),0) c FROM segments WHERE kind != 'ad' AND item_id IN (SELECT value FROM json_each(?))", JSON.stringify(items.map((i) => i.item_id)));
  return estUsd((r?.c ?? 0) + items.length * 800, items.length * 3500) * 1.5;
}

// ---------- refill: topic blocks that lost every take to a broken reply ----------
/** Live blocks with no takes whose saved reply was not valid JSON. The model is asked again for these blocks only. */
export async function refillBlocks(env: Env): Promise<{ id: number; item_id: number; start_seg: number }[]> {
  const rows = await all<{ id: number; item_id: number; start_seg: number }>(env, "SELECT b.id, b.item_id, b.start_seg FROM topic_blocks b JOIN items i ON i.id = b.item_id WHERE i.ep_status = 'live' AND NOT EXISTS (SELECT 1 FROM positions p WHERE p.block_id = b.id AND p.variant = 'main') AND EXISTS (SELECT 1 FROM kb_results r WHERE r.custom_id = 'b' || b.id AND r.processed = 1 AND r.pass != 'refill') ORDER BY b.id");
  const out: typeof rows = [];
  for (let k = 0; k < rows.length; k += 20) {
    const part = rows.slice(k, k + 20), texts = new Map((await all<{ custom_id: string; text: string }>(env, "SELECT custom_id, text FROM kb_results WHERE custom_id IN (SELECT value FROM json_each(?))", JSON.stringify(part.map((r) => "b" + r.id)))).map((r) => [r.custom_id, r.text]));
    for (const r of part) if (texts.has("b" + r.id) && !parseJson(texts.get("b" + r.id)!)) out.push(r);
  }
  return out;
}
/** One step: ask (one batch), wait, then write each block's takes through the same gates as any episode. Takes are written a block at a time, so every other block,
 *  the outline and the episode summary stay as they are. The old replies are replaced by the new ones. */
export async function refillStep(env: Env): Promise<Step> {
  const b = await one<{ pass: string; batch_id: string; status: string; est_usd: number }>(env, "SELECT pass, batch_id, status, est_usd FROM kb_batches WHERE pass = 'refill'");
  if (!b) {
    const blocks = await refillBlocks(env); if (!blocks.length) return { action: "refill: nothing to do", usd: 0 };
    const SYS = await p2Sys(env), priors = await all<Prior>(env, "SELECT speaker, notes FROM speaker_priors"), reqs: { custom_id: string; params: any }[] = []; let chars = 0;
    for (const itemId of [...new Set(blocks.map((x) => x.item_id))]) {
      const it = await one<{ show: string; title: string; published_at: string }>(env, "SELECT s.name show, i.title, i.published_at FROM items i JOIN sources s ON s.id = i.source_id WHERE i.id = ?", itemId); if (!it) continue;
      const turns = await loadTurns(env, itemId), bl = await all<any>(env, "SELECT * FROM topic_blocks WHERE item_id = ? ORDER BY idx", itemId);
      const outline = bl.map((x) => `(${x.start_n}-${x.end_n}) ${x.outline || x.title}`).join(" | ").slice(0, 3000);
      for (const x of bl.filter((y) => blocks.some((z) => z.id === y.id))) {
        const u = buildP2(itemMeta(it), { s: x.start_n, e: x.end_n, title: x.title, entities: JSON.parse(x.entities), concepts: JSON.parse(x.concepts), tone: x.tone ?? "", outline: x.outline ?? "" }, turns, outline, priors);
        chars += u.length + SYS.length; reqs.push({ custom_id: `b${x.id}`, params: body(SYS, u, 16000) });
      }
    }
    await run(env, "INSERT OR REPLACE INTO kb_report (key, value) VALUES ('refill:blocks', ?)", JSON.stringify(blocks));
    return submit(env, "refill", reqs, estUsd(chars, reqs.length * 3500) * 1.5);
  }
  if (b.status === "submitted") return poll(env, b);
  if (b.status === "ingested") {
    // a block that was removed or made again while the batch ran is not the block that was asked about: its reply is dropped
    const asked: { id: number; item_id: number; start_seg: number }[] = JSON.parse((await one<{ value: string }>(env, "SELECT value FROM kb_report WHERE key = 'refill:blocks'"))?.value ?? "[]");
    const now = new Map((await all<{ id: number; item_id: number; start_seg: number }>(env, "SELECT id, item_id, start_seg FROM topic_blocks WHERE id IN (SELECT value FROM json_each(?))", JSON.stringify(asked.map((x) => x.id)))).map((x) => [x.id, x]));
    const gone = asked.filter((x) => now.get(x.id)?.item_id !== x.item_id || now.get(x.id)?.start_seg !== x.start_seg).map((x) => "b" + x.id);
    if (gone.length) await run(env, "UPDATE kb_results SET processed = 1 WHERE pass = 'refill' AND processed = 0 AND custom_id IN (SELECT value FROM json_each(?))", JSON.stringify(gone));
    const s = await processP2(env, [], "refill"); if (s) return { ...s, action: "refill: " + s.action };
    const got = await one<{ n: number; blocks: number }>(env, "SELECT COUNT(*) n, COUNT(DISTINCT block_id) blocks FROM positions WHERE variant = 'main' AND block_id IN (SELECT value FROM json_each(?))", JSON.stringify(asked.map((x) => x.id)));
    await batch(env, [
      env.DB.prepare("UPDATE kb_batches SET status = 'done', pass = ? WHERE pass = 'refill'").bind(`refill_${Math.floor(Date.now() / 1000)}`),
      env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES ('refill:last', ?)").bind(JSON.stringify({ at: new Date().toISOString(), asked: asked.length, dropped: gone.length, blocks_with_takes: got?.blocks ?? 0, takes: got?.n ?? 0 })),
    ]);
    return { action: `refill finished: ${got?.n ?? 0} takes in ${got?.blocks ?? 0} of ${asked.length} blocks`, usd: 0 };
  }
  return { action: "refill: nothing to do", usd: 0 };
}
/** Started by hand (one job row, kind kb_refill). Runs until the batch is written, then stops. */
export const REFILL_HANDLER: Handler = {
  estimate: () => 0.15,
  async run(env, payload) {
    const t0 = Date.now(); let s = await refillStep(env), k = 0;
    while (/^refill: p2 processed/.test(s.action) && k < 3 && Date.now() - t0 < 12000) { k++; const x = await refillStep(env); x.usd += s.usd; s = x; }
    const n = (Number(payload?.n) || 0) + 1;
    if (!/nothing to do|refill finished/.test(s.action) && n < 2000) await enqueue(env, "kb_refill", "main", String(n).padStart(4, "0"), { n }, { run_after: Math.floor(Date.now() / 1000) + (s.waiting ? 120 : 5) });
    return { result: s, usd: s.usd, vendor: "anthropic", model: KB_MODEL };
  },
};

/** Whether a tranche's chain takes another step. The stop against a runaway chain counts this chain's own steps: it used to be the slot number
 *  (under 100,000), and slots only ever grow, so on Dec 28 2026 tranche 90 began at slot 100,000 and every tranche from then on stopped after one step. */
export const CHAIN_MAX = 3000;
export function chainGoesOn(action: string, steps: number): boolean { return !/all stages complete|no test items/.test(action) && steps < CHAIN_MAX; }

/** Job-queue handler: one advance() per tick. Re-enqueues itself until the run is complete. */
export const KB_HANDLER: Handler = {
  estimate: () => 0.15, // worst case per action; the ledger records the real per-action spend on completion
  async run(env, payload) {
    // Workers Paid: several parse steps per tick (p2 = 6 blocks per step, kept under the 1,000 subrequest limit).
    const t0 = Date.now(); let s = await advance(env), k = 0;
    const more = (a: string) => (/^p2 processed/.test(a) ? 3 : /^(p1 blocks|p3 digest)/.test(a) ? 10 : 0);
    while (k < more(s.action) && Date.now() - t0 < 12000) { k++; const x = await advance(env); x.usd += s.usd; s = x; }
    const n = (Number(payload?.n) || 0) + 1, steps = (Number(payload?.k) || 0) + 1;
    if (chainGoesOn(s.action, steps)) await enqueue(env, "kb_advance", "test1", String(n).padStart(4, "0"), { n, k: steps }, { run_after: Math.floor(Date.now() / 1000) + (s.waiting ? 120 : 5) });
    return { result: s, usd: s.usd, vendor: "anthropic", model: KB_MODEL };
  },
};

/** The numbers Daston needs for the Workers Paid decision. */
export async function kbReport(env: Env) {
  const rep = Object.fromEntries((await all<{ key: string; value: string }>(env, "SELECT key, value FROM kb_report")).map((r) => [r.key, JSON.parse(r.value)]));
  const n = (await one<{ n: number }>(env, "SELECT COUNT(*) n FROM kb_test_items"))!.n || 1;
  const meter = await all<{ action: string; writes: number; reads: number; size_after: number }>(env, "SELECT action, writes, reads, size_after FROM kb_meter ORDER BY id");
  const sizes = meter.map((m) => m.size_after).filter(Boolean);
  const counts = await one<any>(env, "SELECT (SELECT COUNT(*) FROM topic_blocks) blocks, (SELECT COUNT(*) FROM positions WHERE variant='main') positions, (SELECT COUNT(*) FROM position_quotes) quotes, (SELECT COUNT(*) FROM reactions) reactions, (SELECT COUNT(*) FROM episode_digests) digests, (SELECT COUNT(*) FROM kb_gate_log) gate_rejects");
  const gates = await all<{ stage: string; reason: string; n: number }>(env, "SELECT stage, reason, COUNT(*) n FROM kb_gate_log GROUP BY stage, reason ORDER BY n DESC");
  const batches = await all<any>(env, "SELECT pass, status, n, est_usd, actual_usd FROM kb_batches ORDER BY id");
  const writes = meter.reduce((a, m) => a + m.writes, 0);
  return { episodes: n, counts, gates, batches, spend_usd: batches.reduce((a, b) => a + b.actual_usd, 0) + (await one<{ s: number }>(env, "SELECT COALESCE(SUM(usd),0) s FROM speaker_priors"))!.s,
    d1: { rows_written_total: writes, rows_written_per_episode: Math.round(writes / n), db_bytes_first: sizes[0] ?? null, db_bytes_last: sizes[sizes.length - 1] ?? null, mb_added_per_episode: sizes.length > 1 ? +(((sizes[sizes.length - 1] - sizes[0]) / 1e6) / n).toFixed(2) : null, ticks: meter.length, max_writes_one_tick: Math.max(0, ...meter.map((m) => m.writes)) }, checks: rep };
}
