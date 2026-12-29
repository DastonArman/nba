import type { Env } from "./ingest";
import { embedQuery, meaningHits } from "./kbembed";
import { passageLists } from "./kbpassages";
import { searchSegments, relayHint } from "./contract";
import { visibleCond } from "./kbchange";
import { cite } from "./kbcite";
import { keyFor, namesLive, teamHistory } from "./namelist";
import { fuseSegments, queryPositions, nameLikes, sentWindow, fold, like, link, coverage } from "./kbtools";
import { getSetting } from "./jobs";

/** get_evidence: one front-door tool that replaces lookup_entity, query_positions, search_corpus and search_segments.
 *  Resolves the entity in the question, runs keyword + meaning + position retrieval, reranks, dedupes, and returns
 *  6-8 verbatim hits (about 3-4k tokens), each led by the quote and carrying a ready citation line. Summaries are never returned as hits. */
export const TOOLS_MODE_KEY = "tools_mode";
/** Switch: jobs_settings tools_mode = 'evidence' exposes get_evidence and hides the four old search tools; anything else (default, or 'legacy') = the old tools. One setting rolls it back. */
export async function toolsMode(env: Env): Promise<"evidence" | "legacy"> {
  try { return (await getSetting(env, TOOLS_MODE_KEY)) === "evidence" ? "evidence" : "legacy"; } catch { return "legacy"; }
}

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
export const GET_EVIDENCE_TOOL = {
  name: "get_evidence",
  description: "Find what people said about a player, team, take or topic in Daston's NBA podcasts and newsletters. Returns 6-8 verbatim quotes, best first, each with speaker, show, episode, date, link and a ready `citation` line, plus dissenting views when the library has them. Use it first for any NBA question, including 'what does X think about Y', stats, trades and comparisons. Do not use it to read a whole episode (use browse) or to see what was said around a quote (use get_context). Example: get_evidence({query: \"Amen Thompson defense\", speaker: \"Nate Duncan\"}).",
  inputSchema: { type: "object", properties: {
    query: { type: "string", maxLength: 300, description: "The question or topic in plain words, with names spelled as people say them." },
    entity: { type: "string", maxLength: 80, description: "Optional: a player, team or topic to pull positions for. Usually detected from the query." },
    speaker: { type: "string", maxLength: 60, description: "Optional: only quotes from this person." },
    show: { type: "string", maxLength: 60 }, since: { type: "string", description: "YYYY-MM-DD" },
    polarity: { type: "string", enum: ["positive", "negative", "mixed"], description: "Optional: only positions with this stance on the entity." },
    exclude_segment_ids: { type: "array", items: { type: "integer" }, maxItems: 100, description: "Segment ids you already have, to get new ones." },
    limit: { type: "integer", minimum: 3, maximum: 10, description: "Default 8." } }, required: ["query"] },
  annotations: RO,
};

const STOP = new Set("the a an of and or to in on for with is are was were what who how why does do did about his her their they he she it that this from by at as be i me my you your vs think thinks say says said best worst good bad".split(" "));
/** Entity named in the query: longest 1-3 word n-gram that matches at least 2 stored position entities. */
async function detectEntity(env: Env, query: string): Promise<string | null> {
  const w = fold(query).replace(/[^a-z0-9' ]/g, " ").split(/\s+/).filter(Boolean), grams = new Set<string>();
  for (let n = 1; n <= 3; n++) for (let i = 0; i + n <= w.length; i++) { const g = w.slice(i, i + n); if (STOP.has(g[0]) || STOP.has(g[n - 1])) continue; const s = g.join(" "); if (s.length >= 4) grams.add(s); }
  if (!grams.size) return null;
  try {
    // what the extractor wrote ("steph curry", "curry"), before it was linked to a person
    const col = (await namesLive(env)) ? "heard" : "lower(entity)";
    const rows = (await env.DB.prepare(`SELECT ${col} e, COUNT(*) n FROM position_entities WHERE ${col} IN (SELECT value FROM json_each(?)) GROUP BY 1 HAVING n >= 2`).bind(JSON.stringify([...grams])).all<{ e: string; n: number }>()).results;
    rows.sort((a, b) => b.e.split(" ").length - a.e.split(" ").length || b.n - a.n);
    return rows[0]?.e ?? null;
  } catch { return null; }
}

interface Hit { segment_id: number; text: string; speaker: string | null; probably: boolean; show: string; episode: string; published: string; link: string | null; relaying: string | null; turn_chars: number; item_id?: number; position?: { position_id: number; stance: string; reliable: boolean } }

async function turnHits(env: Env, specs: { seg: number; quote?: string }[]): Promise<Map<number, Hit>> {
  const out = new Map<number, Hit>(); if (!specs.length) return out;
  const rows = (await env.DB.prepare(`SELECT sg.id, sg.text, sg.speaker, sg.probably, sg.start_s, sg.item_id, i.title, i.url, substr(i.published_at,1,10) published, s.name show FROM segments sg JOIN items i ON i.id = sg.item_id JOIN sources s ON s.id = i.source_id WHERE sg.id IN (SELECT value FROM json_each(?)) AND ${await visibleCond(env, "i")}`).bind(JSON.stringify(specs.map((s) => s.seg))).all<any>()).results;
  const q = new Map(specs.map((s) => [s.seg, s.quote ?? ""]));
  for (const r of rows) out.set(r.id, { segment_id: r.id, text: sentWindow(String(r.text), q.get(r.id) ?? ""), speaker: r.speaker ?? null, probably: !!r.probably, show: r.show, episode: r.title, published: r.published, link: link(r.url, r.start_s), relaying: relayHint(String(r.text)), turn_chars: String(r.text).length, item_id: r.item_id });
  return out;
}

/** withCoverage = false when the caller only wants the hits: an answer runs up to eight of these at once, so what it would throw away (counts, the other side, his past teams, how fresh the library is) is not looked up. */
export async function getEvidence(env: Env, a: Record<string, any>, withCoverage = true, /** ms the caller waits before it gives the search up: the ranking stops 2.5 s before that, and the hits come back in plain order */ waits = Infinity): Promise<unknown> {
  const query = String(a.query ?? "").trim().slice(0, 300); if (!query) throw new Error("query is required");
  const limit = Math.min(Math.max(Math.floor(+a.limit || 8), 3), 10);
  const filt = { show: a.show ? String(a.show) : undefined, since: a.since ? String(a.since) : undefined, speaker: a.speaker ? String(a.speaker) : undefined };
  const excl = new Set<number>(Array.isArray(a.exclude_segment_ids) ? a.exclude_segment_ids.map(Number).filter(Number.isFinite).slice(0, 100) : []);
  const T0 = Date.now(), tm: Record<string, number> = {};
  const tick = async <T,>(k: string, p: Promise<T>): Promise<T> => { const t = Date.now(); try { return await p; } finally { tm[k] = Date.now() - t; } };
  const rv = String(a.rerank_variant ?? (await getSetting(env, "ev_rerank"))), variant: "gpt50" | "gpt25" | "bge" | "l33" | "l4s" | "none" = rv === "gpt25" || rv === "bge" || rv === "l33" || rv === "l4s" || rv === "none" ? rv : "gpt50";
  const bare = !withCoverage, numbers = (env as any).VEC || (env as any).VECW ? embedQuery(env, query) : undefined;
  // Independent steps run together: keyword turns, passage lists, meaning search over positions, entity detection.
  const [seg, pl, meaningAll, entity] = await Promise.all([
    tick("seg", searchSegments(env, { query, ...filt, limit: 10, bare })),
    tick("passages", passageLists(env, query, filt, numbers)),
    tick("meaning", meaningHits(env, query, 20, numbers)),
    a.entity ? Promise.resolve(fold(String(a.entity))) : tick("entity", detectEntity(env, query)),
  ]);
  const specs: { seg: number; quote?: string; pos?: any }[] = [];
  const meaning = meaningAll.filter((h) => h.kind === "p");
  let posIds = meaning.map((h) => h.ref);
  // 1. passages + keyword turns, fused and AI-reranked (existing pipeline); runs while the position/entity work below proceeds
  const rerankP = tick("rerank", (async () => {
    const segS = pl.speakers.length ? await searchSegments(env, { query, ...filt, speaker: pl.speakers[0], limit: 10, bare }) : null;
    return fuseSegments(env, query, seg, segS, pl, 16, excl, variant, T0 + waits - 2500);
  })());
  if (filt.speaker && posIds.length) { const ok = new Set((await env.DB.prepare("SELECT id FROM positions WHERE id IN (SELECT value FROM json_each(?)) AND lower(speaker) LIKE ?").bind(JSON.stringify(posIds), like(filt.speaker)).all<{ id: number }>()).results.map((r) => r.id)); posIds = posIds.filter((id) => ok.has(id)); }
  let counter: any[] = [], entityInfo: any = null;
  const entityList: number[] = [];
  const entityP = tick("entity_work", (async () => {
    if (!entity) return;
    const qp: any = await queryPositions(env, { entity, speaker: filt.speaker, since: filt.since, polarity: a.polarity, limit: 6 }, false, withCoverage);
    counter = (qp.counter_views ?? []).slice(0, 3);
    for (const r of qp.results) { const q = r.quotes.find((x: any) => x.role === "thesis") ?? r.quotes[0]; if (q) { entityList.push(q.segment_id); specs.push({ seg: q.segment_id, quote: q.text, pos: { position_id: r.position_id, stance: r.stance.label, reliable: r.stance.reliable } }); } }
    if (bare) return;
    const pats = await nameLikes(env, entity);
    const ents = (await env.DB.prepare(`SELECT COUNT(DISTINCT p.id) positions, COUNT(DISTINCT p.item_id) episodes, GROUP_CONCAT(DISTINCT p.speaker) speakers, MIN(p.said_at) first, MAX(p.said_at) last FROM position_entities pe JOIN positions p ON p.id = pe.position_id JOIN items i ON i.id = p.item_id WHERE p.variant='main' AND p.status != 'held' AND ${await visibleCond(env, "i")} AND (${pats.map(() => "pe.entity LIKE ?").join(" OR ")})`).bind(...pats).first<any>());
    entityInfo = { name: entity, positions: ents?.positions ?? 0, episodes: ents?.episodes ?? 0, speakers: String(ents?.speakers ?? "").split(",").filter(Boolean).slice(0, 8), first: String(ents?.first ?? "").slice(0, 10), last: String(ents?.last ?? "").slice(0, 10) };
    // which team he was on when an old take was said
    const known = await keyFor(async (sql, args = []) => (await env.DB.prepare(sql).bind(...args).all<any>()).results, entity), teams = known?.kind === "person" && known.stats_id != null ? await teamHistory(env, known.stats_id).catch(() => null) : null;
    if (teams) entityInfo.teams_by_season = teams;
  })());
  const posQuote = posIds.length ? (await env.DB.prepare("SELECT q.position_id, q.segment_id, q.quote, p.polarity, p.polarity_basis FROM position_quotes q JOIN positions p ON p.id = q.position_id WHERE q.role = 'thesis' AND p.status != 'held' AND q.position_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(posIds)).all<any>()).results : [];
  const [passageHits] = await Promise.all([rerankP, entityP]) as [any[], void];
  tm.total = Date.now() - T0;
  const byPos = new Map(posQuote.map((r) => [r.position_id, r]));
  const meaningSegs: number[] = [];
  for (const id of posIds) { const r = byPos.get(id); if (r) { meaningSegs.push(r.segment_id); specs.push({ seg: r.segment_id, quote: r.quote, pos: { position_id: id, stance: r.polarity_basis === "firm" ? r.polarity : "leaning_" + r.polarity, reliable: r.polarity_basis === "firm" } }); } }

  // 3. order: the AI-reranked passage list leads (weight 3), meaning-search positions add recall (weight 1). Entity positions are newest-first, not relevance-ranked,
  //    so they never reorder anything: they only fill spare slots at the end. Only exact duplicates are dropped (adjacent turns can both be evidence).
  const posHits = await turnHits(env, specs.filter((s) => !excl.has(s.seg)));
  // top 5 = the reranked passage list unchanged (same as the legacy segments list); slots 6+ alternate remaining passages with meaning-search positions the passages missed
  const pidNum = passageHits.map((h) => h.segment_id as number), top5 = pidNum.slice(0, 5), rest = pidNum.slice(5), only = meaningSegs.filter((id) => !pidNum.includes(id));
  const mix: number[] = []; for (let i = 0; i < Math.max(rest.length, only.length); i++) { if (i < only.length) mix.push(only[i]); if (i < rest.length) mix.push(rest[i]); }
  const fused = [...top5, ...mix].filter((id) => !excl.has(id));
  const order = [...fused, ...entityList.filter((id) => !fused.includes(id))];
  const pById = new Map<number, any>(passageHits.map((h) => [h.segment_id, h]));
  const posMeta = new Map(specs.map((s) => [s.seg, s.pos]));
  // one daily show can fill a search by itself: 20 of 37 hits on a Rockets question were one show's game recaps (Dec 29 2026)
  const perShow = Math.floor(+a.per_show || 0), shows = new Map<string, number>();
  const hits: any[] = [], seen = new Set<number>();
  for (const id of order) {
    if (hits.length >= limit) break;
    if (seen.has(id)) continue;
    const p = pById.get(id), ph = posHits.get(id);
    const h: Hit | undefined = p ? { segment_id: id, text: p.text, speaker: p.speaker, probably: p.probably, show: p.show, episode: p.episode, published: p.published, link: p.link, relaying: p.relaying, turn_chars: p.turn_chars } : ph;
    if (!h || !String(h.text).trim()) continue;
    if (perShow) { const n = shows.get(h.show) ?? 0; if (n >= perShow) continue; shows.set(h.show, n + 1); }
    seen.add(id);
    hits.push({ n: hits.length + 1, text: h.text, citation: cite(h), speaker: h.speaker, ...(h.probably ? { probably: true } : {}), show: h.show, episode: h.episode, published: h.published, link: h.link, segment_id: id, ...(p?.also_here ? { also_here: p.also_here } : {}), ...(h.relaying ? { relaying: h.relaying } : {}), ...(h.turn_chars > 1100 ? { excerpt_of_longer_turn: true } : {}), ...(posMeta.get(id) ? { position: posMeta.get(id) } : {}) });
  }
  const cov = withCoverage ? await coverage(env) : null;
  return {
    hits, timings_ms: tm, ...(entityInfo ? { entity: entityInfo } : {}),
    ...(counter.length ? { dissent: counter.map((c: any) => ({ speaker: c.speaker, stance: c.polarity, citation: cite({ speaker: c.speaker, show: c.show, episode: c.episode, published: c.said_at }), quote: c.quotes?.[0]?.text ?? null, segment_id: c.quotes?.[0]?.segment_id ?? null })), dissent_note: "Report this dissent next to the take it disputes." } : {}),
    ...(cov ? { coverage: `${cov.episodes_with_positions} episodes with positions, ${String(cov.first ?? "").slice(0, 10)} to ${String(cov.last ?? "").slice(0, 10)}` } : {}),
    note: hits.length ? "Every hit is verbatim. Quote it, credit the speaker, cite with `citation`. If `relaying` is set, say who relayed it; read get_context before attributing. Excerpts of longer turns can drop the speaker's caveat: read get_context when it matters. Never claim someone did not say something because nothing was found." : "Nothing matched. The library can be incomplete: say so, and never claim someone did not say something because nothing was found.",
  };
}
