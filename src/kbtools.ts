import { visibleCond } from "./kbchange";
import { aiOf } from "./spend";
import { meaningHits, rrf } from "./kbembed";
import { passageLists, type PassageHit } from "./kbpassages";
import type { Env } from "./ingest";
import { keyFor, unconfirmed } from "./namelist";
import { searchSegments, expandTerms, relayHint } from "./contract";
import { searchTerms } from "./ask";
import { cite, BLOCK_NOTE } from "./kbcite";
import { sourceLink, saidSummary } from "./kbnames";

/** Position tools for Claude/Gemini over the knowledge layer. Positions are an INDEX into verbatim quotes: always quote, never rely on the summary alone. */
export const fold = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const POS_NOTE = "Positions are an index to verbatim quotes and can differ between extraction runs: quote the verbatim text, credit the speaker, and never claim someone did not say something because no position was found. polarity is only reliable when reliable=true (firm takes); hedged takes are shown as 'leaning'. A name that ends in '(unsure)' was heard but nobody has confirmed who it is: say so if you use it, and never credit it to a particular person.";

export const KB_TOOLS = [
  { name: "lookup_entity", description: "Find what the library holds on a player, team, person or topic: matching entity names, how many positions, which speakers and episodes, date range, and each speaker's firm polarity counts. Start here for 'what does X think about Y'.",
    inputSchema: { type: "object", properties: { name: { type: "string", maxLength: 80, description: "Player, team or topic, e.g. 'Amen Thompson' or 'defensive rebounding'." } }, required: ["name"] }, annotations: RO },
  { name: "query_positions", description: "List positions (a speaker's take on a subject) with verbatim quotes, newest first. Filter by entity, speaker, facet, date or polarity. Each result has the speaker, polarity with reliability, summary, episode, date and quotes with segment ids.",
    inputSchema: { type: "object", properties: { entity: { type: "string", maxLength: 80 }, speaker: { type: "string", maxLength: 60 }, facet: { type: "string", maxLength: 60 }, since: { type: "string", description: "YYYY-MM-DD" }, polarity: { type: "string", enum: ["positive", "negative", "mixed"] }, firm_only: { type: "boolean" }, include_held: { type: "boolean", description: "Also return positions that failed the automatic quote check (flagged held). Default false." }, limit: { type: "integer", minimum: 1, maximum: 15 }, cursor: { type: "string" } } }, annotations: RO },
  { name: "search_corpus", description: "Search verbatim transcript segments by keyword, plus topic blocks, positions and episode digests by keyword AND meaning (fused ranking in ranked, so paraphrases still hit). Use when positions miss: segments return exact words with speaker; verify ranked hits with get_context.",
    inputSchema: { type: "object", properties: { query: { type: "string", maxLength: 300 }, show: { type: "string" }, since: { type: "string" }, speaker: { type: "string" }, limit: { type: "integer", minimum: 1, maximum: 10 }, exclude_segment_ids: { type: "array", items: { type: "integer" }, maxItems: 100, description: "Optional: segment ids you have already seen, to skip them." } }, required: ["query"] }, annotations: RO },
  { name: "get_context", description: "Read the turns around a segment id (from any other tool) to see the question or setup before a quote.",
    inputSchema: { type: "object", properties: { segment_id: { type: "integer" }, before: { type: "integer", minimum: 0, maximum: 8 }, after: { type: "integer", minimum: 0, maximum: 8 } }, required: ["segment_id"] }, annotations: RO },
  { name: "browse", description: "Episodes the knowledge layer has processed: kind 'episodes' lists them with summary and tone; pass episode (id or title words) for the full digest, takeaways with their positions, host disagreements and topic blocks.",
    inputSchema: { type: "object", properties: { episode: { type: "string", maxLength: 120 }, since: { type: "string" }, limit: { type: "integer", minimum: 1, maximum: 20 } } }, annotations: RO },
  { name: "flag_position", description: "Report a position whose summary does not match its quote, so it is re-extracted. Does not change any text.",
    inputSchema: { type: "object", properties: { position_id: { type: "integer" }, reason: { type: "string", maxLength: 300 } }, required: ["position_id", "reason"] }, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false } },
];
export const KB_TOOL_NAMES = new Set(KB_TOOLS.map((t) => t.name));

export const like = (s: string) => `%${fold(s).replace(/[%_]/g, "")}%`;
/** The confirmed person or team a name means, or, when nobody on the list fits, LIKE patterns for the name plus every misspelling/canonical form of its words (WORDS in src/nameseed.ts). Stored quote text is never rewritten. */
export async function nameLikes(env: Env, name: string): Promise<string[]> {
  const known = await keyFor(async (sql, a = []) => (await env.DB.prepare(sql).bind(...a).all<any>()).results, name); if (known) return [known.key];
  const n = fold(name), toks = [...new Set(n.split(/\s+/).filter((t) => t.length >= 4))], pats = new Set([like(n)]);
  for (const w of expandTerms(toks)) if (!toks.includes(w)) pats.add(like(w));
  return [...pats].slice(0, 12);
}
const anyLike = (col: string, pats: string[]) => `(${pats.map(() => `${col} LIKE ?`).join(" OR ")})`;
export const link = sourceLink;
let covCache: { at: number; v: Awaited<ReturnType<typeof countCoverage>> } | null = null;
/** Library size and date range. Counting reads every position, so the answer is kept for 10 minutes. */
export async function coverage(env: Env) {
  if (!covCache || Date.now() - covCache.at > 600_000) covCache = { at: Date.now(), v: await countCoverage(env) };
  return covCache.v;
}
async function countCoverage(env: Env) {
  const vis = await visibleCond(env, "i");
  const c = await env.DB.prepare(`SELECT COUNT(DISTINCT p.item_id) episodes, COUNT(*) positions, MIN(p.said_at) first, MAX(p.said_at) last, SUM(p.status='held') held FROM positions p JOIN items i ON i.id = p.item_id WHERE p.variant='main' AND ${vis}`).first<any>();
  const t = await env.DB.prepare(`SELECT COUNT(*) n FROM items i WHERE ${vis} AND EXISTS (SELECT 1 FROM segments s WHERE s.item_id = i.id)`).first<{ n: number }>();
  return { episodes_with_positions: c?.episodes ?? 0, positions: (c?.positions ?? 0) - (c?.held ?? 0), held_hidden: c?.held ?? 0, first: c?.first, last: c?.last, speaker_labeled_episodes_in_library: t?.n ?? 0 };
}

async function lookupEntity(env: Env, a: any) {
  const name = fold(String(a.name ?? "")); if (!name) throw new Error("name is required");
  const pats = await nameLikes(env, name), cond = anyLike("pe.entity", pats);
  const m = (await env.DB.prepare(`SELECT pe.entity, COUNT(DISTINCT p.id) positions, COUNT(DISTINCT p.item_id) episodes, GROUP_CONCAT(DISTINCT p.speaker) speakers, MIN(p.said_at) first, MAX(p.said_at) last
    FROM position_entities pe JOIN positions p ON p.id = pe.position_id JOIN items i ON i.id = p.item_id WHERE p.variant='main' AND p.status != 'held' AND ${await visibleCond(env, "i")} AND ${cond} GROUP BY pe.entity ORDER BY positions DESC LIMIT 8`).bind(...pats).all<any>()).results;
  const roll = m.length ? (await env.DB.prepare(`SELECT p.speaker, SUM(p.polarity='positive' AND p.polarity_basis='firm') firm_positive, SUM(p.polarity='negative' AND p.polarity_basis='firm') firm_negative, SUM(p.polarity='mixed' AND p.polarity_basis='firm') firm_mixed, SUM(p.polarity_basis='soft') hedged, COUNT(*) total
    FROM positions p JOIN items i ON i.id = p.item_id WHERE p.variant='main' AND p.status != 'held' AND ${await visibleCond(env, "i")} AND +p.id IN (SELECT position_id FROM position_entities WHERE ${anyLike("entity", pats)}) GROUP BY p.speaker ORDER BY total DESC LIMIT 10`).bind(...pats).all<any>()).results : [];
  return { coverage: await coverage(env), matches: m, by_speaker: roll, note: m.length ? POS_NOTE : "No position mentions this name. Try search_corpus for raw text; absence of positions is not proof nobody said it." };
}

// "+p.id" below keeps SQLite from looking up every matching id once per episode: 1.7M rows read and 0.6 s without it, 0.1M and 0.02 s with it, same results (Dec 22 2026).
export async function queryPositions(env: Env, a: any, withCoverage = true, /** false: the other side of the argument is not looked up */ dissent = true) {
  const limit = Math.min(Math.max(Math.floor(+a.limit || 8), 1), 15), offset = (() => { try { const m = atob(String(a.cursor ?? "")).match(/^o:(\d{1,5})$/); return m ? +m[1] : 0; } catch { return 0; } })();
  const w = ["p.variant='main'", await visibleCond(env, "i")], b: unknown[] = [];
  if (a.include_held !== true) w.push("p.status != 'held'");
  if (a.entity) { const pats = await nameLikes(env, String(a.entity)); w.push(`+p.id IN (SELECT position_id FROM position_entities WHERE ${anyLike("entity", pats)})`); b.push(...pats); }
  if (a.speaker) { w.push("lower(p.speaker) LIKE ?"); b.push(like(String(a.speaker))); }
  if (a.facet) { w.push("(p.facet LIKE ? OR lower(p.subfacet) LIKE ?)"); b.push(like(String(a.facet)).replace(/ /g, "_"), like(String(a.facet))); }
  if (a.since) { w.push("p.said_at >= ?"); b.push(String(a.since)); }
  if (["positive", "negative", "mixed"].includes(a.polarity)) { w.push("p.polarity = ?"); b.push(a.polarity); }
  if (a.firm_only === true) w.push("p.polarity_basis = 'firm'");
  const rows = (await env.DB.prepare(`SELECT p.id, p.item_id, p.speaker, p.holder, p.holder_kind, p.attributed_source, p.facet, p.subfacet, p.kind, p.speech_act, p.polarity, p.polarity_basis, p.conviction, p.centrality, ${saidSummary()} summary, p.said_at, p.attribution, p.flagged, p.status, p.judge_entailed, p.judge_reason, p.judge_version, i.title episode, i.url, s.name show
    FROM positions p JOIN items i ON i.id = p.item_id JOIN sources s ON s.id = i.source_id WHERE ${w.join(" AND ")}
    ORDER BY p.said_at DESC, CASE p.centrality WHEN 'headline' THEN 0 WHEN 'segment' THEN 1 ELSE 2 END, p.id LIMIT ? OFFSET ?`).bind(...b, limit + 1, offset).all<any>()).results;
  const page = rows.slice(0, limit), ids = JSON.stringify(page.map((r) => r.id));
  const ents = page.length ? (await env.DB.prepare("SELECT position_id, entity, role, inferred FROM position_entities WHERE position_id IN (SELECT value FROM json_each(?))").bind(ids).all<any>()).results : [];
  const qs = page.length ? (await env.DB.prepare("SELECT q.position_id, q.segment_id, q.quote, q.role, sg.speaker, sg.start_s FROM position_quotes q JOIN segments sg ON sg.id = q.segment_id WHERE q.position_id IN (SELECT value FROM json_each(?)) ORDER BY q.position_id, q.role").bind(ids).all<any>()).results : [];
  const unsure = await unconfirmed(env, page.flatMap((r) => [r.speaker, r.attributed_source]));
  const results = page.map((r) => ({
    position_id: r.id, speaker: r.speaker, ...(unsure.has("speaker:" + r.speaker) ? { speaker_unconfirmed: true } : {}), ...(unsure.has("source:" + r.attributed_source) ? { source_unconfirmed: true } : {}), probably: r.attribution === "probably", holder: r.holder, holder_kind: r.holder_kind, attributed_source: r.attributed_source,
    entities: ents.filter((e) => e.position_id === r.id).map((e) => ({ name: e.entity, role: e.role, ...(e.inferred ? { inferred: true } : {}) })), facet: r.facet, subfacet: r.subfacet, kind: r.kind, speech_act: r.speech_act,
    stance: { label: r.polarity_basis === "firm" ? r.polarity : "leaning_" + r.polarity, reliable: r.polarity_basis === "firm" }, conviction: r.conviction, centrality: r.centrality, summary: r.summary,
    said_at: r.said_at, show: r.show, episode: r.episode, flagged: !!r.flagged,
    ...(r.status === "held" ? { held: true, held_reason: r.judge_reason ?? "failed the automatic check" } : {}),
    judge_status: r.status === "ok" && r.judge_entailed && r.judge_version !== "noquote" ? "verified" : "unverified",
    ...(r.judge_entailed === "partial" ? { note: "summary may overstate; rely on the quotes" } : {}),
    quotes: qs.filter((q) => q.position_id === r.id).map((q) => ({ segment_id: q.segment_id, speaker: q.speaker, role: q.role, text: q.quote, link: link(r.url, q.start_s) })) }));
  const counter_views = dissent && a.entity && !a.polarity && results.length ? await counterViews(env, a, page, w.slice(0, 2)) : [];
  return { ...(withCoverage ? { coverage: await coverage(env) } : {}), note: POS_NOTE, returned: results.length, next: rows.length > limit ? btoa(`o:${offset + limit}`) : null, results, ...(counter_views.length ? { counter_views, counter_views_note: "Positions on the same entity and facet, in the same date range, that do NOT share the stance of most results above (opposite or mixed, hedged included). Report dissent next to the take it disputes; do not drop it." } : {}) };
}

/** Dissent pass: when the page leans one way on an entity, fetch up to 3 firm opposite-polarity positions (same entity, speaker and date filters) so the answer can show the other side. Adds a field only; never changes the main results. */
async function counterViews(env: Env, a: any, page: any[], baseW: string[]) {
  const pos = page.filter((r) => r.polarity === "positive").length, neg = page.filter((r) => r.polarity === "negative").length;
  if (pos === neg) return [];
  const dominant = pos > neg ? "positive" : "negative";
  const facets = [...new Set(page.map((r) => r.facet).filter(Boolean))], dates = page.map((r) => String(r.said_at)).sort();
  if (!facets.length) return [];
  // Same entity AND same facet as the main results, inside their date range (+/- 7 days), not the dominant polarity (opposite or mixed, hedged takes included), not already shown.
  const w = [...baseW, "p.status != 'held'", "p.polarity != ?", "p.id NOT IN (SELECT value FROM json_each(?))", "p.facet IN (SELECT value FROM json_each(?))", "p.said_at >= date(?, '-7 days')", "p.said_at <= date(?, '+7 days')"];
  const pats = await nameLikes(env, String(a.entity)); w.push(`+p.id IN (SELECT position_id FROM position_entities WHERE ${anyLike("entity", pats)} AND role = 'primary')`);
  const binds: unknown[] = [dominant, JSON.stringify(page.map((r) => r.id)), JSON.stringify(facets), dates[0], dates[dates.length - 1], ...pats];
  if (a.speaker) { w.push("lower(p.speaker) LIKE ?"); binds.push(like(String(a.speaker))); }
  const rows = (await env.DB.prepare(`SELECT p.id, p.speaker, p.attributed_source, ${saidSummary()} summary, p.said_at, p.polarity, p.polarity_basis, p.facet, i.title episode, s.name show FROM positions p JOIN items i ON i.id = p.item_id JOIN sources s ON s.id = i.source_id WHERE ${w.join(" AND ")} ORDER BY CASE p.polarity_basis WHEN 'firm' THEN 0 ELSE 1 END, p.said_at DESC LIMIT 3`).bind(...binds).all<any>()).results;
  if (!rows.length) return [];
  const qs = (await env.DB.prepare("SELECT q.position_id, q.segment_id, q.quote, q.role FROM position_quotes q WHERE q.position_id IN (SELECT value FROM json_each(?)) ORDER BY q.position_id, q.role").bind(JSON.stringify(rows.map((r) => r.id))).all<any>()).results;
  return rows.map((r) => ({ position_id: r.id, speaker: r.speaker, attributed_source: r.attributed_source, stance: r.polarity_basis === "firm" ? r.polarity : "leaning_" + r.polarity, facet: r.facet, summary: r.summary, said_at: r.said_at, show: r.show, episode: r.episode, quotes: qs.filter((q) => q.position_id === r.id).slice(0, 2).map((q) => ({ segment_id: q.segment_id, role: q.role, text: q.quote })) }));
}

/** Sponsor reads ("today's episode is brought to you by FanDuel ...") are host speech, so they match sports questions and crowd real answers (Q40: five FanDuel reads in the top 8).
 *  "Brought to you by", a promo code or an official-partner line, or two distinct sponsor markers, in one passage = a read. Reads sort after everything else (kept as a last resort), unless the question itself is about betting or sponsors. */
const SPONSOR_MARK = /fanduel|draftkings|betmgm|sportsbook|promo code|brought to you by|presented by|new customers|terms (?:and conditions )?apply|21\+|gambling problem|1-800-gambler|download the [\w ]{0,20}app|casino/gi;
const SPONSOR_STRONG = /brought to you by|promo code|official (?:beer|sportsbook|partner)|use code |gives fans more ways/i;
export const isSponsorRead = (t: string) => SPONSOR_STRONG.test(String(t)) || new Set((String(t).match(SPONSOR_MARK) ?? []).map((m) => m.toLowerCase())).size >= 2;

/** Hard cap on the listwise AI rerank (observed 4.9s and 7.6s on search_corpus, everything else under 0.5s). On timeout the fused order is used, same as any rerank error. */
const RERANK_TIMEOUT_MS = 12000;
const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T> => Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);

/** Fuse whole-turn keyword ranking with passage keyword and passage meaning rankings (RRF k=60); return the best verbatim passage of each turn. */
export async function fuseSegments(env: Env, qtext: string, seg: any, segS: any, pl: { kw: PassageHit[]; vec: PassageHit[]; kwS: PassageHit[]; vecS: PassageHit[] }, limit: number, exclude = new Set<number>(), variant: "gpt50" | "gpt25" | "bge" | "l33" | "l4s" | "none" = "gpt50", /** the clock time (ms) the ranking must be done by: past it the plain order is used, so a slow ranking model never costs the search */ until = Infinity) {
  const left = () => Math.max(0, Math.min(RERANK_TIMEOUT_MS, until - Date.now()));
  const segIds: number[] = seg.results.filter((r: any) => /^seg_\d/.test(String(r.id))).map((r: any) => Number(String(r.id).slice(4)));
  const uniq = (l: PassageHit[]) => [...new Set(l.map((h) => h.seg_id))].map(String);
  const segSIds: number[] = (segS?.results ?? []).filter((r: any) => /^seg_\d/.test(String(r.id))).map((r: any) => Number(String(r.id).slice(4)));
  if (!segIds.length && !pl.kw.length && !pl.vec.length) return seg.results.map((r: any) => ({ segment_id: Number(String(r.id).replace(/^seg_c?/, "")), speaker: r.speaker?.name ?? null, probably: r.speaker?.probably ?? false, text: r.text, show: r.show, episode: r.episode, published: r.published, link: r.link }));
  const fusedRaw = rrf([segIds.map(String), uniq(pl.kw), uniq(pl.vec), segSIds.map(String), uniq(pl.kwS), uniq(pl.vecS)], 60).map((r) => Number(r.key)).filter((id) => !exclude.has(id)).slice(0, 50);
  const best = new Map<number, PassageHit>(); for (const h of [...pl.vecS, ...pl.vec, ...pl.kwS, ...pl.kw]) if (!best.has(h.seg_id)) best.set(h.seg_id, h);
  let fusedAll = fusedRaw;
  if (!(String(qtext ?? "").match(SPONSOR_MARK)?.length)) {
    try {
      const miss = fusedRaw.filter((id) => !best.has(id));
      const first = new Map<number, string>();
      if (miss.length) for (const r of (await env.DB.prepare("SELECT seg_id, text FROM passages WHERE seg_id IN (SELECT value FROM json_each(?)) AND off = 0").bind(JSON.stringify(miss)).all<any>()).results) first.set(r.seg_id, r.text);
      // A short turn that is mostly sponsor copy (half or more of its passages read as a sponsor) is a read even when the best-matching window is the plain lead-in (Q40: 105555, 105652).
      const frac = new Map<number, number>();
      const sh = (await env.DB.prepare("SELECT p.seg_id, p.text FROM passages p JOIN segments g ON g.id = p.seg_id WHERE p.seg_id IN (SELECT value FROM json_each(?)) AND length(g.text) <= 3500").bind(JSON.stringify(fusedRaw)).all<any>()).results;
      const cnt = new Map<number, [number, number]>(); for (const r of sh) { const c = cnt.get(r.seg_id) ?? [0, 0]; c[1]++; if (isSponsorRead(r.text)) c[0]++; cnt.set(r.seg_id, c); }
      for (const [k, [a, b]] of cnt) frac.set(k, a / b);
      const ad = (id: number) => isSponsorRead(best.get(id)?.text ?? first.get(id) ?? "") || (frac.get(id) ?? 0) >= 0.5;
      fusedAll = [...fusedRaw.filter((id) => !ad(id)), ...fusedRaw.filter(ad)];
    } catch { /* keep the fused order */ }
  }
  let order = fusedAll.slice(0, limit + 10); // a few spare so folding adjacent turns can refill the page
  const ai = aiOf(env), query = String(qtext ?? "");
  if (ai && query && fusedAll.length > 1 && variant !== "none" && left() > 0) {
    try {
      const need = fusedAll.filter((id) => !best.has(id));
      if (need.length) for (const r of (await env.DB.prepare("SELECT seg_id, id, text FROM passages WHERE seg_id IN (SELECT value FROM json_each(?)) AND off = 0").bind(JSON.stringify(need)).all<any>()).results) best.set(r.seg_id, { passage_id: r.id, seg_id: r.seg_id, text: r.text, via: "kw" });
      const cand = fusedAll.filter((id) => best.has(id)).slice(0, variant === "gpt50" ? 50 : 30);
      // Dec 14 (Daston: test AI rerank): listwise rerank of the top 50 by gpt-oss-120b on Workers AI (about $0.002 per search).
      // Offline on 100 questions: fresh 50 top-8 40 -> 46, same 50 33 -> 39. The model's picks go first, the fused order fills the rest.
      const prompt = `You rank podcast transcript passages for a question. Question: ${query.slice(0, 300)}\nPassages:\n` + cand.map((id, k) => `[${k + 1}] ${best.get(id)!.text.slice(0, variant === "gpt50" ? 450 : 320).replace(/\s+/g, " ")}`).join("\n") + "\n\nList the numbers of the passages that directly answer the question, best first, at most 8. Output only a JSON array of numbers.";
      const LLM: Record<string, string> = { l33: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", l4s: "@cf/meta/llama-4-scout-17b-16e-instruct" };
      let txt = "";
      if (LLM[variant]) { const o: any = await withTimeout<any>(ai.run(LLM[variant], { messages: [{ role: "user", content: prompt }], max_tokens: 60, temperature: 0 }), left()); txt = String(o?.response ?? o?.choices?.[0]?.message?.content ?? ""); }
      else if (variant !== "bge") {
        const out: any = await withTimeout<any>(ai.run("@cf/openai/gpt-oss-120b", { input: prompt, reasoning: { effort: "low" }, max_output_tokens: variant === "gpt25" ? 450 : 700 }), left());
        txt = (out?.output ?? []).filter((o: any) => o.type === "message").map((o: any) => (o.content ?? []).map((c: any) => c.text).join("")).join("");
      }
      const m = txt.match(/\[[\d,\s]*\]/);
      const picked: number[] = m ? [...new Set<number>((JSON.parse(m[0]) as number[]).map((n) => cand[n - 1]).filter((x) => x != null))] : [];
      if (picked.length) order = [...picked, ...cand.filter((id) => !picked.includes(id))].slice(0, limit + 10);
      else {
        // model gave nothing usable: cross-encoder blend over the top 30, else the fused order
        const c30 = cand.slice(0, 30);
        const rr: any = await withTimeout<any>(ai.run("@cf/baai/bge-reranker-base", { query: query.slice(0, 500), contexts: c30.map((id) => ({ text: best.get(id)!.text.slice(0, 1500) })), top_k: c30.length }), left());
        const ranked: number[] = [...(rr?.response ?? [])].sort((a: any, b: any) => b.score - a.score).map((x: any) => c30[x.id]).filter((x: any) => x != null);
        if (ranked.length) order = rrf([c30.map(String), ranked.map(String)], 60).slice(0, limit + 10).map((r) => Number(r.key));
      }
    } catch { /* rerankers unavailable: fused order */ }
  }
  const rows = (await env.DB.prepare("SELECT sg.id, sg.item_id, sg.text, sg.speaker, sg.probably, sg.start_s, i.title, i.url, i.published_at, s.name show FROM segments sg JOIN items i ON i.id = sg.item_id JOIN sources s ON s.id = i.source_id WHERE sg.id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(order)).all<any>()).results;
  const by = new Map<number, any>(rows.map((r) => [r.id, r]));
  // Fold turns of the same speaker in the same episode into one result (the best one leads, the rest ride along as also_here), so one long conversation cannot fill the page.
  const lead = new Map<string, number>(), also = new Map<number, number[]>(), folded: number[] = [];
  for (const id of order) { const r = by.get(id); if (!r) continue; const k = `${r.item_id}|${r.speaker ?? ""}`, l = lead.get(k); if (l !== undefined) { also.get(l)!.push(id); continue; } lead.set(k, id); also.set(id, []); folded.push(id); }
  return folded.slice(0, limit).map((id) => by.get(id) && ((r) => {
    const p = best.get(id), long = String(r.text).length > 1100;
    return { segment_id: id, citation: cite({ speaker: r.speaker, probably: !!r.probably, show: r.show, episode: r.title, published: String(r.published_at) }), speaker: r.speaker ?? null, probably: !!r.probably, relaying: relayHint(String(r.text)), text: long ? (p ? p.text : String(r.text).slice(0, 900)) : r.text, passage_of_long_turn: long, turn_chars: String(r.text).length, show: r.show, episode: r.title, published: String(r.published_at).slice(0, 10), link: sourceLink(r.url, r.start_s), ...(also.get(id)?.length ? { also_here: also.get(id)!.slice(0, 3).map((sid) => ({ segment_id: sid, text: String(best.get(sid)?.text ?? by.get(sid).text).slice(0, 300) })) } : {}) };
  })(by.get(id))).filter(Boolean);
}

async function searchCorpus(env: Env, a: any) {
  const query = String(a.query ?? "").trim().slice(0, 300); if (!query) throw new Error("query is required");
  const limit = Math.min(Math.max(+a.limit || 8, 1), 10), filt = { show: a.show ? String(a.show) : undefined, since: a.since ? String(a.since) : undefined, speaker: a.speaker ? String(a.speaker) : undefined };
  const excl = Array.isArray(a.exclude_segment_ids) ? a.exclude_segment_ids.map(Number).filter(Number.isFinite).slice(0, 100) : [];
  const seg = await searchSegments(env, { query, ...filt, limit: 10 });
  const pl = await passageLists(env, query, filt);
  const segS = pl.speakers.length ? await searchSegments(env, { query, ...filt, speaker: pl.speakers[0], limit: 10 }) : null; // a speaker named in the question gets its own ranking list
  const terms = expandTerms(searchTerms(query)), match = terms.map((t) => `"${t.replace(/"/g, "")}"`).join(" OR ");
  let blocks: any[] = [];
  if (terms.length && !a.speaker) { try { blocks = (await env.DB.prepare(`SELECT b.id block_id, b.item_id, b.title, b.outline, b.tone, i.title episode, i.published_at, s.name show FROM topic_blocks_fts JOIN topic_blocks b ON b.id = topic_blocks_fts.rowid JOIN items i ON i.id = b.item_id JOIN sources s ON s.id = i.source_id WHERE topic_blocks_fts MATCH ? AND ${await visibleCond(env, "i")} ORDER BY bm25(topic_blocks_fts) LIMIT 5`).bind(match).all<any>()).results; } catch { /* no blocks yet */ } }
  // Stage 0 card (Dec 13): plan retrieval fix = rank fusion k=60 over keyword (FTS5 blocks) + Vectorize top 20; wider list, 12 fused results
  let hits = await meaningHits(env, query, 20);
  if (a.speaker) {
    // vectors carry no speaker: with a speaker filter keep only position hits whose speaker matches; blocks and digests are multi-speaker, so they drop out
    const pos = hits.filter((h) => h.kind === "p").map((h) => h.ref);
    const ok = pos.length ? new Set((await env.DB.prepare("SELECT id FROM positions WHERE id IN (SELECT value FROM json_each(?)) AND lower(speaker) LIKE ?").bind(JSON.stringify(pos), like(String(a.speaker))).all<{ id: number }>()).results.map((r) => r.id)) : new Set<number>();
    hits = hits.filter((h) => h.kind === "p" && ok.has(h.ref));
  }
  const fused = hits.length || blocks.length ? rrf([blocks.map((b: any) => "b" + b.block_id), hits.map((h) => h.key)], 60).slice(0, 8) : [];
  const ranked = await resolveRanked(env, fused);
  const segs = await fuseSegments(env, query, seg, segS, pl, limit, new Set<number>(excl));
  const inRanked = new Set(ranked.filter((r: any) => r.kind === "block").map((r: any) => r.id));
  const blocksOut = blocks.filter((b: any) => !inRanked.has(b.block_id)).map((b: any) => ({ kind: "block", block_id: b.block_id, title: b.title, outline_summary_not_a_quote: b.outline, tone: b.tone, show: b.show, episode: b.episode, published: String(b.published_at).slice(0, 10), citation: cite({ show: b.show, episode: b.episode, published: String(b.published_at) }) }));
  return { ranked, meaning: hits.length ? "on" : "off (keyword only)", segments: { returned: segs.length, fallback: seg.fallback, passages: "text is the best-matching verbatim passage of the turn; get_context(segment_id) returns the full turn", results: segs }, blocks: blocksOut, ...(blocksOut.length || ranked.some((r: any) => r.kind === "block") ? { block_note: BLOCK_NOTE } : {}) };
}

async function getContext(env: Env, a: any) {
  const id = Math.floor(+a.segment_id); if (!id) throw new Error("segment_id is required");
  const s = await env.DB.prepare(`SELECT g.item_id FROM segments g JOIN items i ON i.id = g.item_id WHERE g.id = ? AND ${await visibleCond(env, "i")}`).bind(id).first<{ item_id: number }>(); if (!s) throw new Error("unknown segment_id");
  const bf = Math.min(Math.max(Math.floor(+a.before || 3), 0), 8), af = Math.min(Math.max(Math.floor(+a.after || 3), 0), 8);
  const rows = (await env.DB.prepare("SELECT id, speaker, probably, kind, text FROM segments WHERE item_id = ? AND id BETWEEN ? AND ? ORDER BY id").bind(s.item_id, id - bf, id + af).all<any>()).results;
  return { segment_id: id, turns: rows.map((r) => ({ segment_id: r.id, speaker: r.speaker, probably: !!r.probably, kind: r.kind, text: r.text, is_target: r.id === id })) };
}

/** Every word must be in the title, in any order. The database refuses a LIKE pattern over 50 characters, and most full titles are longer (two lookups failed that way, Dec 22 and 26 2026). */
export const titleWords = (t: string) => { const w = t.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((x) => x.length > 1); return w.length ? [...new Set(w)] : [t.toLowerCase()]; };
async function browse(env: Env, a: any) {
  const ep = a.episode ? String(a.episode).trim() : "";
  if (!ep) {
    const w = [await visibleCond(env, "i")], b: unknown[] = []; if (a.since) { w.push("i.published_at >= ?"); b.push(String(a.since)); }
    const rows = (await env.DB.prepare(`SELECT i.id episode_id, i.title, substr(i.published_at,1,10) published, s.name show, d.summary, d.tone FROM episode_digests d JOIN items i ON i.id = d.item_id JOIN sources s ON s.id = i.source_id WHERE ${w.join(" AND ")} ORDER BY i.published_at DESC LIMIT ?`).bind(...b, Math.min(Math.max(+a.limit || 10, 1), 20)).all<any>()).results;
    return { coverage: await coverage(env), episodes: rows };
  }
  const it = /^\d+$/.test(ep) ? await env.DB.prepare("SELECT i.id, i.title FROM items i WHERE i.id = ? AND i.ep_status = 'live'").bind(+ep).first<any>() : await env.DB.prepare("SELECT i.id, i.title FROM items i JOIN episode_digests d ON d.item_id = i.id WHERE i.ep_status = 'live' AND NOT EXISTS (SELECT 1 FROM json_each(?) w WHERE instr(lower(i.title), w.value) = 0) ORDER BY i.published_at DESC LIMIT 1").bind(JSON.stringify(titleWords(ep))).first<any>();
  if (!it) return { error: "no processed episode matches", hint: "call browse with no arguments to list episodes" };
  const d = await env.DB.prepare("SELECT d.*, substr(i.published_at,1,10) published, s.name show FROM episode_digests d JOIN items i ON i.id = d.item_id JOIN sources s ON s.id = i.source_id WHERE d.item_id = ?").bind(it.id).first<any>();
  if (!d) return { error: "episode has no digest yet" };
  const tk = JSON.parse(d.takeaways || "[]"), hd = JSON.parse(d.host_disagreements || "[]");
  const ids = [...new Set([...tk.flatMap((t: any) => t.position_ids), ...hd.flatMap((x: any) => [x.a, x.b])])].slice(0, 40);
  const ps = ids.length ? (await env.DB.prepare(`SELECT p.id, p.speaker, ${saidSummary()} summary FROM positions p WHERE p.id IN (SELECT value FROM json_each(?))`).bind(JSON.stringify(ids)).all<any>()).results : [];
  const pm = new Map(ps.map((p) => [p.id, p]));
  const blocks = (await env.DB.prepare("SELECT id block_id, title, outline, tone FROM topic_blocks WHERE item_id = ? ORDER BY idx").bind(it.id).all<any>()).results;
  return { episode_id: it.id, title: it.title, show: d.show, published: d.published, summary: d.summary, tone: d.tone, coverage_note: d.coverage,
    takeaways: tk.map((t: any) => ({ text: t.text, positions: t.position_ids.map((id: number) => pm.get(id)).filter(Boolean) })),
    host_disagreements: hd.map((x: any) => ({ topic: x.topic, a: pm.get(x.a) ?? null, b: pm.get(x.b) ?? null })), topic_blocks: blocks };
}

async function flagPosition(env: Env, a: any) {
  const id = Math.floor(+a.position_id), reason = String(a.reason ?? "").slice(0, 300); if (!id || !reason) throw new Error("position_id and reason are required");
  const p = await env.DB.prepare("SELECT item_id FROM positions WHERE id = ?").bind(id).first<{ item_id: number }>(); if (!p) throw new Error("unknown position_id");
  await env.DB.batch([env.DB.prepare("UPDATE positions SET flagged = 1 WHERE id = ?").bind(id), env.DB.prepare("INSERT INTO kb_gate_log (item_id, stage, reason, detail) VALUES (?,?,?,?)").bind(p.item_id, "flag", "flagged by assistant", `#${id}: ${reason}`)]);
  return { flagged: id, note: "queued for re-extraction" };
}

export async function runKbTool(env: Env, name: string, a: Record<string, unknown>): Promise<unknown> {
  switch (name) {
    case "lookup_entity": return lookupEntity(env, a);
    case "query_positions": return queryPositions(env, a);
    case "search_corpus": return searchCorpus(env, a);
    case "get_context": return getContext(env, a);
    case "browse": return browse(env, a);
    case "flag_position": return flagPosition(env, a);
    default: throw new Error(`Unknown tool: ${name}`);
  }
}

/** Turns fused keys ('b12' block, 'p7' position, 'd3' digest) into readable rows. `in` = which lists matched (0 keyword, 1 meaning). */
async function resolveRanked(env: Env, fused: { key: string; score: number; in: number[] }[]) {
  const ids = (k: string) => JSON.stringify(fused.filter((f) => f.key[0] === k).map((f) => +f.key.slice(1)));
  const rows = new Map<string, any>();
  const run = async (kind: string, sql: string, k: string) => { if (ids(k) === "[]") return; try { for (const r of (await env.DB.prepare(sql).bind(ids(k)).all<any>()).results) rows.set(k + r.id, { kind, ...r }); } catch { /* table missing */ } };
  await run("block", "SELECT b.id, b.item_id, b.title, b.outline, i.title episode, substr(i.published_at,1,10) published, s.name show FROM topic_blocks b JOIN items i ON i.id = b.item_id JOIN sources s ON s.id = i.source_id WHERE b.id IN (SELECT value FROM json_each(?))", "b");
  await run("position", `SELECT p.id, p.item_id, p.speaker, ${saidSummary()} summary, p.polarity, p.status, i.title episode, substr(i.published_at,1,10) published, s.name show, (SELECT group_concat(q.segment_id) FROM position_quotes q WHERE q.position_id = p.id AND q.role = 'thesis') quote_segment_ids FROM positions p JOIN items i ON i.id = p.item_id JOIN sources s ON s.id = i.source_id WHERE p.status != 'held' AND p.id IN (SELECT value FROM json_each(?))`, "p");
  await run("digest", "SELECT d.item_id id, d.item_id, d.summary, d.tone, i.title episode, substr(i.published_at,1,10) published, s.name show FROM episode_digests d JOIN items i ON i.id = d.item_id JOIN sources s ON s.id = i.source_id WHERE d.item_id IN (SELECT value FROM json_each(?))", "d");
  return enrichRanked(env, fused.filter((f) => rows.has(f.key)).map((f) => ({ matched: f.in.map((x) => (x === 0 ? "keyword" : "meaning")), ...rows.get(f.key) })));
}

/** Stage 0 fix S1 (Dec 13): answer-facing ranked hits carry the quote text, not just segment ids.
 *  Position hits get a +-500-char sentence window around the thesis quote (whole turn when <= 1,100 chars), ~250 chars of the previous turn when the
 *  primary entity is not named in the turn, and a header "[rank] show | episode | date | speaker | segment id". Position summaries are not returned. */
export function sentWindow(turn: string, quote: string, full = 1100, half = 500): string {
  if (turn.length <= full) return turn;
  const at = Math.max(0, quote ? turn.toLowerCase().indexOf(quote.toLowerCase().slice(0, 60)) : 0);
  let s = Math.max(0, at - half), e = Math.min(turn.length, at + quote.length + half);
  if (s > 0) { const m = turn.slice(s, s + 120).search(/[.?!]\s/); if (m >= 0) s += m + 2; }
  if (e < turn.length) { const tail = turn.slice(Math.max(0, e - 120), e), k = Math.max(tail.lastIndexOf(". "), tail.lastIndexOf("? "), tail.lastIndexOf("! ")); if (k >= 0) e = e - Math.min(120, e) + k + 1; }
  return (s > 0 ? "… " : "") + turn.slice(s, e).trim() + (e < turn.length ? " …" : "");
}
async function enrichRanked(env: Env, ranked: any[]) {
  const out: any[] = [];
  for (let i = 0; i < ranked.length; i++) {
    const r = { ...ranked[i] }, rank = i + 1;
    if (r.kind === "position") {
      const q = await env.DB.prepare("SELECT q.quote, g.id seg, g.item_id, g.idx, g.speaker, g.text FROM position_quotes q JOIN segments g ON g.id = q.segment_id WHERE q.position_id = ? ORDER BY (q.role = 'thesis') DESC LIMIT 1").bind(r.id).first<any>();
      delete r.summary; delete r.polarity;
      if (q) {
        const ent = (await env.DB.prepare("SELECT entity FROM position_entities WHERE position_id = ? AND role = 'primary' LIMIT 1").bind(r.id).first<{ entity: string }>())?.entity ?? "";
        const low = String(q.text).toLowerCase(), named = !ent || ent.split(" ").some((w) => w.length >= 4 && low.includes(w));
        let text = sentWindow(String(q.text), String(q.quote));
        if (!named) { const prev = await env.DB.prepare("SELECT speaker, text FROM segments WHERE item_id = ? AND idx < ? AND kind != 'ad' ORDER BY idx DESC LIMIT 1").bind(q.item_id, q.idx).first<any>(); if (prev) text = `[previous turn, ${prev.speaker ?? "UNKNOWN"}] …${String(prev.text).slice(-250)}\n${text}`; }
        r.text = text; r.segment_id = q.seg; r.speaker = q.speaker ?? r.speaker;
      } else continue; // position with no quote: nothing to cite, drop it
    }
    if (r.kind === "block") { r.outline_summary_not_a_quote = r.outline; delete r.outline; }
    if (r.kind === "digest") { r.summary_not_a_quote = r.summary; delete r.summary; }
    r.rank = rank;
    r.citation = cite({ speaker: r.speaker, show: r.show, episode: r.episode, published: r.published });
    r.header = `[${rank}] ${r.show ?? ""} | ${r.episode ?? ""} | ${r.published ?? ""} | ${r.speaker ?? ""} | segment ${r.segment_id ?? ""}`.replace(/ \| segment $/, "");
    out.push(r);
  }
  return out;
}
