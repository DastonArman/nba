import { followNote, fullQuestion, talkOf } from "./answerfollow";
import { bigSince, freshOf, freshPlan, newsLines, newsNow, sinceNote, tradeNote, tradeSince, type Newest } from "./freshnews";
import { readSeason } from "./chapters";
import { teamsOfPlayers } from "./answerpack";
import { steadyDb } from "./steady";
import { anthropicUrl, isSpendStop, paidFetch, payer, pots, type Pot } from "./spend";
import { visitorGuard } from "./shortquotes";
import { withInjuries } from "./injuries";
import { stamp } from "./answerstamp";
import type { Env } from "./ingest";
import { getSetting, setSetting } from "./jobs";
import { MODELS, PRICES } from "./kbreplay";
import { getEvidence, toolsMode } from "./kbevidence";
import { queryStats } from "./kbstats";
import { KB_TOOL_NAMES, link, runKbTool } from "./kbtools";
import { cite } from "./kbcite";
import { logAnswer, logUsage } from "./kbusage";
import { visibleTools } from "./mcp";
import { visibleCond } from "./kbchange";
import type { UserId } from "./auth";
import { homeSql, isVisitor, ownerOf } from "./house";
import { liveReadSpend } from "./livepre";
import { cleanShow, cleanSpeaker, cleanSrc } from "./kbnames";
import { deepOn, switchOn, extrasOn, wideOn, checkOn, factCheck, judgeFor, markFilter, metricsOf, packMessage, planQuestion, readMarks, researchFor, sourcesFor, today, turnTexts, webFor, type PackSource } from "./answerrun";
import { packSystem } from "./answerstyle";
import { aboutWords, nuggetsOf } from "./nuggets";
import { teamNick } from "./rows";
import { QUICK_READ_STYLE, QUICK_STYLE } from "./answerstyle";
import { pickAndWrite, pickFor, DEEP_SLOW_MS, SLOW_MS, TERRA_EST, withBackup, writerOf, type WriteOpt } from "./answerwriter";
import { answerChart, rankedChart } from "./answerchart";
import { readPeople } from "./statspage";
import { guardAnswer } from "./answerguard";
import { cast, COVER_SQL, dressRuns, topper, type Dressed } from "./answertop";

/** Website chat (Phase 1). Messages API (Haiku 5.5), tools run in process,
 *  hits go back as search_result blocks so the API's native citations come out as source chips. Everything is traced in D1
 *  and mirrored into usage_log / usage_answers so the answer-quality loop and the quote checker see website answers too. */
const EST = { haiku: 0.03, deep: 0.08 }; // reserved before the call, replaced by the real cost after
const MAX_LOOPS = 5;
const NBA_TEAMS = ["Hawks", "Celtics", "Nets", "Hornets", "Bulls", "Cavaliers", "Mavericks", "Nuggets", "Pistons", "Warriors", "Rockets", "Pacers", "Clippers", "Lakers", "Grizzlies", "Heat", "Bucks", "Timberwolves", "Pelicans", "Knicks", "Thunder", "Magic", "76ers", "Suns", "Trail Blazers", "Kings", "Spurs", "Raptors", "Jazz", "Wizards"];

export const CHAT_DDL = [
  `CREATE TABLE IF NOT EXISTS chat_runs (id INTEGER PRIMARY KEY AUTOINCREMENT, qid INTEGER NOT NULL DEFAULT 0, user_id TEXT NOT NULL, team TEXT, question TEXT NOT NULL,
    model TEXT NOT NULL, deeper INTEGER NOT NULL DEFAULT 0, tools_mode TEXT, at INTEGER NOT NULL, status TEXT NOT NULL, answer TEXT, answer_plain TEXT, sources TEXT, citations TEXT,
    trace TEXT, reasoning TEXT, in_tok INTEGER, out_tok INTEGER, cache_read_tok INTEGER, cache_write_tok INTEGER, usd REAL NOT NULL DEFAULT 0, ms INTEGER, error TEXT, usage_answer_id INTEGER)`,
  "CREATE INDEX IF NOT EXISTS chat_runs_at ON chat_runs (at)",
  "CREATE INDEX IF NOT EXISTS chat_runs_qid ON chat_runs (qid)",
  "ALTER TABLE chat_runs ADD COLUMN rid TEXT", // request id of the Durable Object that ran it (null for old runs)
];
let ready: Promise<unknown> | undefined;
export const ensureChat = (env: Env) => (ready ??= (async () => { for (const d of CHAT_DDL) { try { await env.DB.prepare(d).run(); } catch (e) { if (!/duplicate column/i.test(String(e))) throw e; } } })().catch((e) => { ready = undefined; throw e; }));

/** Whether a question can still be asked. The money itself is kept in one place, src/spend.ts. */
export async function chatBudget(env: Env, pot: Pot = "home") {
  await ensureChat(env);
  const p = (await pots(env))[pot];
  return { cap: p.month, spent: p.spent, left: p.left, follow: (await getSetting(env, "chat_follow")) === "1", deeper_ok: EST.deep <= p.left, haiku_ok: EST.haiku <= p.left };
}
/** Pregame reads are the site's own work, written once per game however many people open it, and may use up to $3 a month of that budget. */
export async function readsOk(env: Env): Promise<boolean> {
  const d = new Date(), since = Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000);
  return (await pots(env)).auto.left >= EST.haiku && (await liveReadSpend(env, since)) < 3;
}
export const costOf = (model: string, u: { in: number; out: number; cr: number; cw: number }) => {
  const p = PRICES[model] ?? PRICES[MODELS.sonnet];
  return (u.in * p.in + u.cw * p.in * 1.25 + u.cr * p.in * 0.1 + u.out * p.out) / 1e6;
};

/** Players whose old team a model remembers. Names only: the team comes from tonight's roster table, so a trade changes the prompt by itself. */
const MOVED = ["LaMelo Ball", "LeBron James", "Jaylen Brown", "James Harden", "Paul George", "DeMar DeRozan", "Kevin Huerter", "Isaiah Joe", "John Collins", "Yaxel Lendeborg"];
export async function teamsNow(env: Env): Promise<string> {
  const rows = await env.STATS_DB?.prepare("SELECT p.name, t.name team FROM players p JOIN teams t ON t.espn_id = p.team_espn_id WHERE p.active = 1 AND p.name IN (SELECT value FROM json_each(?))").bind(JSON.stringify(MOVED)).all<{ name: string; team: string }>().then((r) => r.results).catch(() => []);
  return rows?.length ? `On ESPN's rosters today: ${rows.map((r) => `${r.name}, ${r.team}`).join("; ")}.` : "";
}
export const systemPrompt = (team: string | null, teams = "") => `You answer NBA questions for Daston and Deanna from their private library of podcast transcripts and newsletters (Zach Lowe, TrueHoop, Dunc'd On, Thinking Basketball and others). Today is ${today()}.

Rules
- Use ONLY what the tools return. Search first, at most 6 searches; when several searches are independent, issue them together in one turn. Use get_context before attributing a relayed or surprising quote.
- Report what people said: credit the speaker by name, and name the show and date when it matters. Write each claim in your own words next to the passage that supports it; citations attach automatically.
- Never place a player on a team, or state a stat, from memory. ${teams}
- The library is a sample of NBA media, not the league. If nothing answers the question, say "Not in the library." and what you did find, if anything. Never claim someone did not say something because nothing was found.
- "espn_injury_report" in a result is that player's status right now. If he is hurt, the first line says so, with the date of the report, and what it says about a return. If no return date has been given, say exactly that. For an injury question, then list what has been reported or said about the recovery, newest first with dates. Never say the library has nothing recent when a passage from the last weeks is there.
- When speakers disagree, show both sides. If a hit has \`relaying\`, credit the person being relayed, not the speaker.
- Attribute a claim only to the speaker whose own passage supports it. Never merge two speakers' passages into one claim.
- Name the speaker, show and date in plain words inside the sentence, like "Lowe, Nov 2". Never write citation markers, numbers or a source list: the app shows sources. Quote only short phrases, verbatim, in plain quotation marks. If a transcript misspells a name, use the right name in your own words and keep the quote as is.
- Stats from query_stats: write them in plain English, never copy field labels, brackets or braces. Write "true shooting 56%, about 1 point below league average" or "34% from three on 138 attempts", never "TS vs league average (pct points): -1" or "[138 att]".
- Shape for analytical questions (trend, projection, comps, evaluation):
  1. First line: a bold verdict in one sentence, 14 words at most.
  2. Short sections with "## " headings chosen from what the question needs, such as Vs. expectations, Trend, Projection, Comps, Dissent, Risks. Skip any section the library cannot support.
  3. Bullets start with a bold label, then one or two sentences. Use the concrete numbers people gave, with who and when.
  4. Projection: label it "(my read, from what they said)". Give ranges, never one number, and do not invent stats that no passage contains.
  5. Comps: when two or more comps appear, a ranked markdown table with columns Comp, Why it fits, Where it breaks, naming who made each comp.
  6. Always include what the dissenters said, and end with Risks. Add one line on coverage gaps if relevant episodes are missing.
  7. Any number or fact that no passage contains must be dropped or marked "outside the library" with its source and date. Keep a speaker's own caveat in the same sentence as their claim (for example "maybe that's not kind enough"). Do not characterize beyond the quote: report what was said, not what it implies. For "vs expectations" questions show each speaker's before and after with dates. Show dissent with dates. Own projection: short, labeled, ranges only, no invented percentages unless asked.
  Simple factual questions get a verdict line and at most three bullets, no sections. Whole numbers. No preamble, no closing offer.${team ? `\n- Team lens: the asker follows the ${team}. Use it only when the question says "my team" or leaves the team implicit. It never changes what the evidence says.` : ""}`;

// ---------- tools ----------
const HIDE = new Set(["log_answer", "flag_position", "source_status", "search_segments"]);
async function chatTools(env: Env) {
  const tools = (await visibleTools(env)).filter((t: any) => !HIDE.has(t.name)).map((t: any) => {
    const { question: _q, ...props } = t.inputSchema?.properties ?? {};
    return { name: t.name, description: t.description, input_schema: { ...t.inputSchema, properties: props } };
  });
  return tools;
}

export { cleanSpeaker, cleanShow, cleanSrc };

interface Src { n: number; seg: number; show: string | null; episode: string | null; speaker: string | null; date: string | null; link: string | null; quote?: string }
interface Hit { segment_id: number; text: string; speaker?: string | null; probably?: boolean; show?: string | null; episode?: string | null; published?: string | null; link?: string | null; relaying?: string | null }

async function segMeta(env: Env, ids: number[]): Promise<Map<number, any>> {
  const out = new Map<number, any>(); if (!ids.length) return out;
  const rows = (await env.DB.prepare(`SELECT sg.id, sg.speaker, sg.probably, sg.start_s, i.title, i.url, substr(i.published_at,1,10) published, s.name show FROM segments sg JOIN items i ON i.id = sg.item_id JOIN sources s ON s.id = i.source_id WHERE sg.id IN (SELECT value FROM json_each(?)) AND ${await visibleCond(env, "i")}`).bind(JSON.stringify(ids)).all<any>()).results;
  for (const r of rows) out.set(r.id, r);
  return out;
}

/** Pulls every verbatim passage out of any tool result shape; the rest of the result stays as plain text. */
export function extractHits(out: any): { hits: Hit[]; rest: any } {
  const hits: Hit[] = [], rest: any = { ...(out ?? {}) };
  const add = (h: any, over: Partial<Hit> = {}) => { if (h && h.segment_id != null && typeof h.text === "string" && h.text.trim()) hits.push({ segment_id: Number(h.segment_id), text: h.text, speaker: h.speaker ?? null, probably: !!h.probably, show: h.show ?? null, episode: h.episode ?? null, published: h.published ?? null, link: h.link ?? null, relaying: h.relaying ?? null, ...over }); };
  if (Array.isArray(out?.hits)) { out.hits.forEach((h: any) => add(h)); delete rest.hits; }
  if (Array.isArray(out?.dissent)) { out.dissent.forEach((d: any) => add({ segment_id: d.segment_id, text: d.quote, speaker: d.speaker })); delete rest.dissent; }
  if (Array.isArray(out?.segments?.results)) { out.segments.results.forEach((h: any) => add(h)); rest.segments = { ...out.segments, results: undefined }; }
  if (Array.isArray(out?.ranked)) { out.ranked.forEach((h: any) => add(h)); rest.ranked = out.ranked.filter((h: any) => !(h.segment_id != null && h.text)).map((h: any) => ({ ...h, text: undefined })); }
  if (Array.isArray(out?.results)) { for (const r of out.results) for (const q of r.quotes ?? []) add({ ...q, show: r.show, episode: r.episode, published: String(r.said_at ?? "").slice(0, 10) }); delete rest.results; }
  if (Array.isArray(out?.counter_views)) { for (const c of out.counter_views) for (const q of c.quotes ?? []) add({ ...q, show: c.show, episode: c.episode, published: String(c.said_at ?? "").slice(0, 10) }); delete rest.counter_views; }
  if (Array.isArray(out?.turns)) { out.turns.forEach((t: any) => add(t)); delete rest.turns; }
  const seen = new Set<number>(), uniq = hits.filter((h) => !seen.has(h.segment_id) && seen.add(h.segment_id)).slice(0, 12);
  return { hits: uniq, rest };
}

interface State { srcs: Src[]; bySeg: Map<number, Src>; sr: number[]; trace: any[] }

async function toolResult(env: Env, st: State, entry: any, out: any): Promise<any[]> {
  const { hits, rest } = extractHits(out);
  const need = hits.filter((h) => !h.show || !h.published).map((h) => h.segment_id);
  const meta = await segMeta(env, need);
  const blocks: any[] = [];
  let skipped = 0;
  for (const h of hits) {
    const m = meta.get(h.segment_id);
    if (m) { h.show ??= m.show; h.episode ??= m.title; h.published ??= m.published; h.speaker ??= m.speaker; h.link ??= link(m.url, m.start_s); }
    if (st.bySeg.has(h.segment_id)) { skipped++; continue; }
    const src: Src = { n: st.srcs.length + 1, seg: h.segment_id, show: cleanShow(h.show ?? null), episode: h.episode ?? null, speaker: cleanSpeaker(h.speaker ?? null), date: h.published ? String(h.published).slice(0, 10) : null, link: h.link ?? null };
    st.srcs.push(src); st.bySeg.set(h.segment_id, src); st.sr.push(src.n);
    blocks.push({ type: "search_result", source: h.link || `nba-kb:segment/${h.segment_id}`, title: cite({ speaker: cleanSpeaker(h.speaker ?? null), probably: h.probably, show: cleanShow(h.show ?? null), episode: h.episode, published: h.published }) + (h.relaying ? ` [relayed: ${h.relaying}]` : "") + ` [segment ${h.segment_id}]`, content: [{ type: "text", text: h.text }], citations: { enabled: true } });
  }
  // The API requires every block of a tool result to be a search_result once any is. The non-hit info rides in one more search_result;
  // its slot in st.sr is 0, so a citation pointing at it never becomes a chip.
  const note = JSON.stringify(rest).slice(0, 5000);
  const noteText = (blocks.length || skipped ? `${blocks.length} new passages${skipped ? `, ${skipped} already shown earlier` : ""}.\n` : "") + (note.length > 4 ? note : "") || "No results.";
  blocks.push({ type: "search_result", source: "nba-kb:notes", title: "Library notes (not a quote)", content: [{ type: "text", text: noteText }], citations: { enabled: true } });
  st.sr.push(0);
  entry.hits = hits.map((h) => ({ seg: h.segment_id, speaker: h.speaker, show: h.show, episode: h.episode, date: h.published, text: h.text.slice(0, 1200) }));
  return blocks;
}

/** `keep` false: nothing about the question goes in the shared log of lookups, which belongs to nobody and would outlive a deleted account. A visitor's lookups are in their own run's trace. */
export async function runTool(env: Env, name: string, input: Record<string, unknown>, question: string, keep: boolean): Promise<unknown> {
  const t0 = Date.now(); let out: unknown;
  try {
    if (name === "get_evidence") out = await withInjuries(env, await visibleCond(env, "i"), question, input, await getEvidence(env, input));
    else if (name === "query_stats") out = await withInjuries(env, await visibleCond(env, "i"), "", input, await queryStats(env, input));
    else if (KB_TOOL_NAMES.has(name) && name !== "flag_position") out = await runKbTool(env, name, input);
    else throw new Error(`Unknown tool: ${name}`);
    if (keep) await logUsage(env, name, { ...input, question }, t0, out);
    return out;
  } catch (e) { if (keep) await logUsage(env, name, { ...input, question }, t0, null, String(e)); throw e; }
}

// ---------- Anthropic streaming ----------
const MARK = (ns: number[]) => `⟦${[...new Set(ns)].join(",")}⟧`;
export const stripMarks = (s: string) => s.replace(/⟦[\d,]+⟧/g, "").replace(/ +([.,;:!?])/g, "$1").replace(/[ \t]{2,}/g, " ").trim();

interface Streamed { content: any[]; stop: string | null; usage: { in: number; out: number; cr: number; cw: number } }
async function streamOnce(env: Env, body: unknown, on: { text: (d: string) => void; cite: (c: any) => void; thinking: (d: string) => void }, signal: AbortSignal): Promise<Streamed> {
  if (!env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY not set");
  let res: Response | undefined, lastErr = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    res = await paidFetch(env, anthropicUrl(env), { method: "POST", signal, headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" }, body: JSON.stringify({ ...(body as object), stream: true }) });
    if (res.ok) break;
    lastErr = `messages ${res.status}: ${(await res.text()).slice(0, 300)}`;
    if (![408, 429, 500, 502, 503, 529].includes(res.status)) throw new Error(lastErr);
    await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
  }
  if (!res?.ok || !res.body) throw new Error(lastErr || "no response");
  const blocks: any[] = [], usage = { in: 0, out: 0, cr: 0, cw: 0 }; let stop: string | null = null, buf = "";
  const rd = res.body.getReader(), dec = new TextDecoder();
  const handle = (ev: any) => {
    switch (ev.type) {
      case "message_start": { const u = ev.message?.usage ?? {}; usage.in = u.input_tokens ?? 0; usage.cr = u.cache_read_input_tokens ?? 0; usage.cw = u.cache_creation_input_tokens ?? 0; usage.out = u.output_tokens ?? 0; break; }
      case "content_block_start": { const b = ev.content_block ?? {}; blocks[ev.index] = b.type === "text" ? { type: "text", text: "" } : b.type === "tool_use" ? { type: "tool_use", id: b.id, name: b.name, input: {}, _json: "" } : b.type === "thinking" ? { type: "thinking", thinking: b.thinking ?? "", signature: b.signature ?? "" } : { ...b }; break; }
      case "content_block_delta": {
        const b = blocks[ev.index], d = ev.delta ?? {}; if (!b) break;
        if (d.type === "text_delta") { b.text += d.text; on.text(d.text); }
        else if (d.type === "citations_delta") { (b.citations ??= []).push(d.citation); on.cite(d.citation); }
        else if (d.type === "thinking_delta") { b.thinking += d.thinking; on.thinking(d.thinking); }
        else if (d.type === "signature_delta") b.signature = (b.signature ?? "") + d.signature;
        else if (d.type === "input_json_delta") b._json += d.partial_json;
        break;
      }
      case "content_block_stop": { const b = blocks[ev.index]; if (b?.type === "tool_use") { try { b.input = b._json ? JSON.parse(b._json) : {}; } catch { b.input = {}; } delete b._json; } break; }
      case "message_delta": { stop = ev.delta?.stop_reason ?? stop; if (ev.usage?.output_tokens != null) usage.out = ev.usage.output_tokens; break; }
      case "error": throw new Error(`stream error: ${ev.error?.type}: ${String(ev.error?.message ?? "").slice(0, 200)}`);
    }
  };
  for (;;) {
    const { value, done } = await rd.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
      const data = chunk.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("");
      if (data) { try { handle(JSON.parse(data)); } catch (e) { if (String(e).includes("stream error")) throw e; } }
    }
  }
  return { content: blocks.filter(Boolean), stop, usage };
}

// ---------- the run ----------
export interface AskIn { question: string; deeper?: boolean; qid?: number; lens?: string | null; /** Quick (one fast read, Terra at low effort on the 8 best passages) or Deep (today's way). Read only while jobs_settings chat_modes = 1. */ mode?: "quick" | "deep" }
type Send = (o: Record<string, unknown>) => void;

export async function runChat(env: Env, user: { id: UserId | `v:${string}` | (string & {}); name: string; team: string }, a: AskIn, send: Send, force?: "pack" | "tools"): Promise<void> {
  env = { ...env, DB: steadyDb(env.DB) };
  await ensureChat(env);
  const question = String(a.question ?? "").trim().slice(0, 500);
  const visitor = isVisitor(user.id), pot: Pot = visitor ? "visitor" : question.startsWith("[selftest]") ? "auto" : "home"; // the site's own test questions don't use up theirs
  const guard = visitor ? visitorGuard(send) : null; if (guard) { send = guard.send; force = "pack"; }
  env = payer(env, pot);
  if (question.length < 3) { send({ t: "error", d: "Ask a question." }); return; }
  const deeper = a.deeper === true && !visitor, model = MODELS.haiku; // Go deeper is the Deep answer (his pick, Dec 27 2026)
  const lens = a.lens === "none" ? null : NBA_TEAMS.includes(String(a.lens)) ? String(a.lens) : user.team || null;
  const mode = await toolsMode(env), est = deeper ? EST.deep : EST.haiku;
  const b = await chatBudget(env, pot), left = b.left, now = Math.floor(Date.now() / 1000);
  // A question starts only if its budget has room for it and for the ones already running in the same budget. src/spend.ts then checks every paid call inside it.
  const mine = visitor ? `NOT ${homeSql("user_id")}` : pot === "auto" ? "question LIKE '[selftest]%'" : `${homeSql("user_id")} AND question NOT LIKE '[selftest]%'`;
  const ins = await env.DB.prepare(`INSERT INTO chat_runs (qid, user_id, team, question, model, deeper, tools_mode, at, status, usd)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, 'running', ? WHERE (SELECT COALESCE(SUM(usd),0) FROM chat_runs WHERE status = 'running' AND at > ? AND ${mine}) + ? <= ?`)
    .bind(a.qid ?? 0, user.id, lens, question, model, deeper ? 1 : 0, mode, now, est, now - 300, est, left).run();
  if (!(ins.meta.changes > 0)) { send({ t: "error", code: "cap", d: deeper ? "Go deeper is off for the rest of this month." : "The budget for questions is used up for now." }); return; }
  const id = Number(ins.meta.last_row_id);
  if (!a.qid) await env.DB.prepare("UPDATE chat_runs SET qid = id WHERE id = ?").bind(id).run();
  const qid = a.qid || id;
  send({ t: "start", id, qid, model: "", who: user.name });

  const t0 = Date.now(), st: State = { srcs: [], bySeg: new Map(), sr: [], trace: [] };
  const cited = new Map<number, string>(), citations: any[] = [];
  let asked = question, marked = "", reasoning = "", usd = 0, err: string | null = null;
  const tot = { in: 0, out: 0, cr: 0, cw: 0 }; let lastThink = 0;
  let packed: { text: string; srcs: PackSource[] } | null = null;
  try {
    // a reply: what was said before it, and the reply as a question that stands on its own (answerfollow.ts)
    const tn = Date.now(), [talk, newest] = await Promise.all([a.qid ? talkOf(env.DB, qid, id, question) : [], newsNow(env, question)]), news = newest.news; let follow: Follow | null = null; st.trace.push({ step: "news", mode: kindOf(a), ms: Date.now() - tn, late: !!newest.reading, newest: news[0]?.title ?? null });
    if (talk.length) {
      send({ t: "status", d: "Reading the conversation", n: 0 });
      const tf = Date.now(), f = await fullQuestion(env, talk, question, undefined, undefined, newsLines(news)); asked = f.question; usd = f.usd;
      follow = { note: followNote(talk, question), keep: f.about ? talk[talk.length - 1].segs.slice(0, 10) : [] };
      st.trace.push({ step: "follow", ms: Date.now() - tf, asked, about: f.about, turns: talk.length, fallback: f.fallback, usd: f.usd });
    }
    if ((force ?? (await chatMode(env))) === "pack") {
      const modes = (await getSetting(env, "chat_modes")) === "1", r = await runPack(env, { question: asked, typed: question, newest, follow, lens, model, modes, quick: modes && a.mode === "quick" && !deeper, guard, send, trace: st.trace, tot, onReason: (d) => { reasoning += d; } });
      packed = { text: r.text, srcs: r.srcs }; usd += r.extraUsd; marked = r.text; err = r.err;
    } else {
    const tools = await chatTools(env), system = systemPrompt(lens, await teamsNow(env));
    // jobs_settings chat_effort_haiku (low|medium|high) tunes thinking depth without a deploy; default medium
    const ev = await getSetting(env, "chat_effort_haiku"), effort = ["low", "medium", "high"].includes(ev) ? ev : "medium";
    const ac = AbortSignal.timeout(150_000);
    const messages: any[] = [...talk.flatMap((t) => [{ role: "user", content: t.q }, { role: "assistant", content: t.a }]), { role: "user", content: question }];
    for (let loop = 0; loop <= MAX_LOOPS; loop++) {
      const body: any = { model, max_tokens: 8000, cache_control: { type: "ephemeral" }, system, messages,
        thinking: { type: "adaptive", display: "summarized" }, output_config: { effort: effort },
        ...(loop < MAX_LOOPS ? { tools } : {}) };
      const tm = Date.now(); let ttft = 0;
      const r = await streamOnce(env, body, {
        text: (d) => { ttft ||= Date.now() - tm; marked += d; send({ t: "text", d }); },
        thinking: (d) => { ttft ||= Date.now() - tm; reasoning += d; const t = Date.now(); if (t - lastThink > 500) { lastThink = t; send({ t: "status", d: "…" + reasoning.slice(-110).replace(/\s+/g, " ") }); } },
        cite: (c) => {
          const n = c?.type === "search_result_location" ? st.sr[c.search_result_index] : undefined;
          if (!n) return;
          const s = st.srcs[n - 1];
          if (!cited.has(n)) { cited.set(n, String(c.cited_text ?? "")); send({ t: "src", s: { ...s, quote: String(c.cited_text ?? "").slice(0, 600) } }); }
          citations.push({ n, cited_text: c.cited_text, source: c.source, title: c.title });
          const m = MARK([n]); marked += m; send({ t: "text", d: m });
        },
      }, ac);
      st.trace.push({ model_turn: loop, effort, ms: Date.now() - tm, ttft_ms: ttft, out_tok: r.usage.out, stop: r.stop });
      tot.in += r.usage.in; tot.out += r.usage.out; tot.cr += r.usage.cr; tot.cw += r.usage.cw;
      if (r.stop === "refusal") { err = "The model declined this question."; break; }
      if (r.stop !== "tool_use") { if (r.stop === "max_tokens") err = "Answer was cut off."; break; }
      messages.push({ role: "assistant", content: r.content.filter((b) => !(b.type === "text" && !b.text)) });
      const results: any[] = [], uses = r.content.filter((x) => x.type === "tool_use");
      for (const b of uses) send({ t: "status", d: statusLine(b.name, b.input), n: 1 });
      // independent tool calls from one model turn run together; results are folded in order so source numbers stay stable
      const outs = await Promise.all(uses.map(async (b) => { const tt = Date.now(); try { return { out: await runTool(env, b.name, b.input ?? {}, question, !visitor), ms: Date.now() - tt } as any; } catch (e) { return { e, ms: Date.now() - tt } as any; } }));
      for (let i = 0; i < uses.length; i++) {
        const b = uses[i], o = outs[i], entry: any = { tool: b.name, input: b.input, ms: o.ms };
        st.trace.push(entry);
        if (o.e) { entry.error = String(o.e).slice(0, 200); results.push({ type: "tool_result", tool_use_id: b.id, is_error: true, content: `Library error: ${String(o.e).slice(0, 200)}` }); }
        else results.push({ type: "tool_result", tool_use_id: b.id, content: await toolResult(env, st, entry, o.out) });
      }
      if (loop === MAX_LOOPS - 1) results.push({ type: "text", text: "Answer now with what you have." }); // the next call has no tools
      messages.push({ role: "user", content: results });
    }
    }
  } catch (e) { err = String(e).slice(0, 300); }
  if (err) (isSpendStop(err) ? console.warn : console.error)("chat answer failed:", err);

  usd += costOf(model, tot);
  const plain = stripMarks(marked), srcs = packed ? packed.srcs : st.srcs.filter((s) => cited.has(s.n)).map((s) => ({ ...s, quote: cited.get(s.n)!.slice(0, 600) }));
  let uaId: number | null = null;
  if (plain && !err && !visitor) { try { const r = (await logAnswer(env, { question: asked, answer: plain, why: `web chat run ${id} (${user.id}, ${model}${deeper ? ", deeper" : ""})` })) as { id: number }; uaId = r.id; } catch { /* log only */ } }
  await env.DB.prepare(`UPDATE chat_runs SET status=?, answer=?, answer_plain=?, sources=?, citations=?, trace=?, reasoning=?, in_tok=?, out_tok=?, cache_read_tok=?, cache_write_tok=?, usd=?, ms=?, error=?, usage_answer_id=? WHERE id=?`)
    .bind(err ? "error" : "ok", marked, plain, JSON.stringify(srcs), JSON.stringify(citations).slice(0, 200_000), JSON.stringify(st.trace).slice(0, 900_000), reasoning.slice(0, 20_000), tot.in, tot.out, tot.cr, tot.cw, usd, Date.now() - t0, err, uaId, id).run();
  if (err) send({ t: "error", ...(isSpendStop(err) ? { code: "cap" } : {}), d: friendlyError(err), id }); else send({ t: "done", id, qid, usd, ...(st.trace.some((x) => x.plan?.deep) ? { deep: true } : {}) });
}

/** 'pack' = fixed research steps, then one written answer, then the quote check. Anything else = the tool loop above. One setting switches back. */
export const chatMode = async (env: Env): Promise<"pack" | "tools"> => ((await getSetting(env, "chat_mode")) === "pack" ? "pack" : "tools");

/** Which way a question was asked, for the line over it. "" = the choice wasn't offered (a friend's box, a follow-up). */
export const kindOf = (a: Pick<AskIn, "mode" | "deeper">): "quick" | "deep" | "" => (a.deeper ? "deep" : a.mode ?? "");
/** What the question was read as being about, for the first step of the wait (src/chatui.ts): "About Alperen Sengun and the Warriors". Three names at most, as many as fit on two lines of a small phone, and none that is still spelled the way it was typed. */
export function aboutLine(p: { players: string[]; teams: string[]; people: string[] }): string {
  const l = [...p.players, ...p.people, ...p.teams.map((t) => `the ${teamNick(t)}`)].filter((n) => /^the |^\p{Lu}.* /u.test(n)).slice(0, 3);
  while (l.join(", ").length > 52 && l.length > 1) l.pop();
  return l.length ? `About ${l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l.at(-1)}` : l[0]}` : "";
}
interface Follow { note: string; keep: number[] }
async function runPack(env: Env, o: { question: string; /** the words as they were typed: a rewrite drops a pasted report */ typed: string; newest: Newest; follow?: Follow | null; lens: string | null; model: string; modes?: boolean; quick?: boolean; guard?: ReturnType<typeof visitorGuard> | null; send: Send; trace: any[]; tot: { in: number; out: number; cr: number; cw: number }; onReason: (d: string) => void }): Promise<{ text: string; srcs: PackSource[]; extraUsd: number; err: string | null }> {
  let t = Date.now(); const lap = () => { const x = Date.now() - t; t = Date.now(); return x; };
  const top = topper(o.question, env.STATS_DB ? cast(env, new Date()).catch((e) => { console.warn("no one to stand beside an answer:", String(e).slice(0, 200)); return null; }) : Promise.resolve(null), o.send); let soFar = ""; // who the answer is about, never waited for
  o.send({ t: "status", d: "Working out what to look up", n: 0 });
  let quick = !!o.quick; const readQuick = quick && (await switchOn(env, "chat_quick_read", o.question)); // Quick plans like Deep (each part of the question, owners and coaches by name) but still searches the short way
  let pl = await planQuestion(env, o.question, o.lens, readQuick || (!quick && (await deepOn(env))), !quick && (await wideOn(env)), newsLines(o.newest.news));
  if (readQuick && pl.plan.kind !== "rank") pl.plan.deep = false;
  if (quick && pl.plan.kind === "rank") { // a ranked list needs more than 8 passages, and Quick made up lines for slots it had no evidence for: it goes the Deep way
    quick = false; o.send({ t: "status", d: "A ranking: reading more of the library", n: 0, long: true });
    const p2 = await planQuestion(env, o.question, o.lens, await deepOn(env), await wideOn(env), newsLines(o.newest.news)); p2.usd += pl.usd; pl = p2;
  }
  Object.assign(pl.plan, await extrasOn(env, "", o.question), quick ? { quick: true, once: true } : {}, o.follow?.keep.length ? { keep: o.follow.keep } : {});
  const fresh = await freshOf(env, o.question, pl.plan, o.newest.news, undefined, o.newest.reading).then((f) => f ?? (o.typed !== o.question ? freshOf(env, o.typed, pl.plan, o.newest.news, undefined, o.newest.reading) : null)).catch((e) => { console.warn("fresh news not matched", String(e).slice(0, 200)); return null; }); if (fresh) pl.plan = freshPlan(pl.plan, fresh);
  o.trace.push({ step: "plan", ms: lap(), plan: pl.plan, fallback: pl.fallback, ...(pl.dropped ? { dropped: pl.dropped } : {}) });
  const who = [...pl.plan.players, ...(pl.plan.staff ?? []), ...pl.plan.teams, ...pl.plan.people].slice(0, 3).join(", ");
  o.send({ t: "status", d: who ? `Going through everything on ${who}` : "Going through the library", n: 1, about: aboutLine(pl.plan) });
  const [found, web] = await Promise.all([researchFor(env, pl.plan, o.question), webFor(env, pl.plan, o.question)]);
  let pack = found; if (web?.passages.length) { pack.passages.push(...web.passages); pack.plan.offcourt = true; } if (web) { pl.usd += web.usd; o.trace.push({ step: "web", ms: web.ms, usd: web.usd, found: web.found, stories: web.passages.map((p) => [p.speaker, p.link, p.text]), videosSeen: web.seen, ...(web.error ? { error: web.error } : {}) }); }
  if (o.follow) pack.talk = o.follow.note;
  const sharper = !!pl.plan.sharper;
  const dated = await switchOn(env, "chat_tradedate", o.question), statsQ = async (sql: string, binds: unknown[] = []) => (await env.STATS_DB!.prepare(sql).bind(...binds).all<any>()).results;
  const mates = (dated || (sharper && o.newest.news.length)) && pl.plan.players.length && env.STATS_DB ? await teamsOfPlayers(statsQ, pl.plan.players).catch(() => []) : [];
  if (dated && env.STATS_DB) { // the picker and both writers are told when a trade remade a team asked about
    const names = [...new Set([...pl.plan.teams, ...mates])].slice(0, 3), abbrs = names.length ? (await statsQ("SELECT abbr FROM teams WHERE name IN (SELECT value FROM json_each(?1))", [JSON.stringify(names)]).catch(() => [])).map((r) => String(r.abbr)) : [];
    const traded = tradeSince(pl.plan, (await Promise.all(abbrs.map((a) => readSeason(env, a).catch(() => null)))).flatMap((t) => (t ? [t] : [])));
    if (traded.length) { pack.notes.unshift(tradeNote(traded)); o.trace.push({ step: "traded", teams: traded.map((t) => [t.nick, t.at]) }); }
  }
  if (sharper && o.newest.news.length) { // big news about them goes on top of the writer's notes, for both writers
    const big = bigSince(pl.plan, mates, o.newest.news); if (big.length) { pack.notes.unshift(sinceNote(big)); o.trace.push({ step: "since", news: big.map((n) => [n.id, n.kind, n.at.slice(0, 10), n.title]) }); }
  }
  o.trace.push({ step: "research", ms: lap(), timings: pack.ms, chars: pack.chars, dropped: pack.dropped, subjects: pack.subjects, segs: pack.passages.map((p) => [p.seg, p.why, p.tier]), ...(pack.more ? { more: pack.more } : {}) }); pl.usd += pack.more?.usd ?? 0;
  if (!pack.passages.length && !pack.notes.length) return { text: "I couldn't find anything on that in the shows you follow.", srcs: [], extraUsd: pl.usd, err: null };
  if (o.modes) { const lines = nuggetsOf(pack.passages, 6, aboutWords(pack.subjects)); if (lines.length) o.send({ t: "nuggets", d: lines }); }
  o.send({ t: "status", d: `Reading ${pack.passages.length} passages`, n: 2 });
  if (pack.chart) o.send({ t: "chart", d: answerChart(pack.chart) }); // it stands right after the short answer, so it has to be there before what follows (a ranking's own chart comes at the end, under its list)
  type Draft = { by: "terra" | "haiku"; pack: typeof pack; st: ReturnType<typeof stamp>; seen: string; err: string | null };
  let extraUsd = pl.usd;
  const full = pack; if (o.guard) o.guard.passages([...full.passages.map((p) => p.text), ...(await turnTexts(env, full)).values()]); // the whole turn, because the writer may be shown more of it than the pack holds
  // Terra's words go out as they are written (jobs_settings chat_stream = 1; "test" = self-tests only). Nothing re-reads Terra's draft, so waiting for the end only cost time; the quote check still corrects the text once it is done.
  const cs = await getSetting(env, "chat_stream"), streaming = cs === "1" || (cs === "test" && o.question.startsWith("[selftest]"));
  let over = false, first = 0, sentAny = false; const w0 = Date.now(), show = (d: string) => { if (over) return; first ||= Date.now() - w0; sentAny = true; top.see(soFar += d); o.send({ t: "text", d }); };
  // The backup writer reads what was chosen for the main one, not the whole pile (review of saved answers, Dec 31 2026: 5 real answers by it, from 164 to 394 passages, all flawed)
  let narrowed: typeof pack | null = null, picking = false, pickOpt: WriteOpt = {}, gotPick: (p: typeof pack | null) => void = () => undefined; const pickDone = new Promise<typeof pack | null>((ok) => { gotPick = ok; });
  const chosen = async (): Promise<typeof pack> => {
    if (!sharper) return full;
    const got = narrowed ?? (picking ? await pickDone : null); if (got) return got;
    try { const r = await pickFor(env, full, o.question, () => undefined, undefined, { read: pickOpt.read, take: pickOpt.take }); extraUsd += r.usd; return r.pack; } catch (e) { console.warn("no pick for the backup writer, it reads everything", String(e).slice(0, 200)); return full; }
  };
  const terra = async (began: () => void, fastRead = false): Promise<Draft> => {
    let out = markFilter(show);
    const live = streaming ? { text: (d: string) => out.push(d), restart: () => { out = markFilter(show); if (sentAny && !over) { sentAny = false; soFar = ""; o.send({ t: "fix", d: "" }); } } } : undefined;
    const less = !fastRead && !!pl.plan.deep && (await getSetting(env, "chat_effort_deep")) === "low"; // how much Terra thinks before a Deep answer: medium unless he picks low (waiting on his card, Dec 29 2026)
    pickOpt = { live, onPick: (p) => { narrowed = p; gotPick(p); }, ...(fastRead ? { effort: "low", read: readQuick, take: Math.min(30, Math.max(4, Number(await getSetting(env, "chat_quick_take")) || 8)) } : less ? { effort: "low" } : {}) }; picking = true;
    const w = await pickAndWrite(env, full, o.question, today(), o.lens, fastRead ? (readQuick ? QUICK_READ_STYLE : QUICK_STYLE) : {}, (s) => { if (s === "write") began(); o.send({ t: "status", d: s === "pick" ? "Choosing the best evidence" : "Writing the answer", n: s === "pick" ? 2 : 3 }); }, undefined, pickOpt).catch((e) => { gotPick(narrowed); throw e; });
    if (live) out.end();
    extraUsd += w.usd;
    o.trace.push({ step: "write", writer: "terra", ...(less ? { effort: "low" } : {}), ms: w.pickMs + w.writeMs, pick_ms: w.pickMs, tries: w.tries, in_tok: w.inTok, out_tok: w.outTok, usd: w.usd, ...(live ? { first_ms: first } : {}), picked: w.pack.passages.filter((p) => !p.gist).map((p) => p.seg), lines: w.pack.passages.filter((p) => p.gist).length });
    return { by: "terra", pack: w.pack, st: stamp(w.text, w.pack), seen: live ? readMarks(w.text, w.pack).text : "", err: null };
  };
  const haiku = async (quiet: boolean): Promise<Draft> => {
    const t0 = Date.now(); let marked = "";
    const ev = await getSetting(env, "pack_effort_haiku"), effort = ["low", "medium", "high"].includes(ev) ? ev : "medium";
    const from = await chosen(), style = sharper && quick ? (readQuick ? QUICK_READ_STYLE : QUICK_STYLE) : {}; // Quick stays Quick whoever writes it
    const checking = await checkOn(env), live = markFilter((d) => { if (!checking && !quiet) o.send({ t: "text", d }); }); // a draft that is still to be checked is never shown
    const r = await streamOnce(env, { model: o.model, max_tokens: 16000, system: packSystem(pl.plan.kind, today(), o.lens, style, pl.plan.deep), messages: packMessage(from, o.question), thinking: { type: "adaptive", display: "summarized" }, output_config: { effort } }, {
      text: (d) => { marked += d; live.push(d); }, thinking: o.onReason, cite: () => undefined,
    }, AbortSignal.timeout(150_000));
    live.end(); const wrote = Date.now() - t0;
    o.tot.in += r.usage.in; o.tot.out += r.usage.out; o.tot.cr += r.usage.cr; o.tot.cw += r.usage.cw;
    o.trace.push({ step: "write", writer: "haiku", effort, ms: wrote, out_tok: r.usage.out, stop: r.stop, ...(from !== full ? { picked: from.passages.filter((p) => !p.gist).map((p) => p.seg), lines: from.passages.filter((p) => p.gist).length } : {}) });
    if (checking && !quiet) o.send({ t: "status", d: "Checking every line against the sources", n: 3, say: "Checking every line" });
    const second = checking && r.stop === "end_turn" ? await factCheck(env, marked, from, o.question) : null; extraUsd += second?.usd ?? 0;
    if (second) o.trace.push({ step: "factcheck", ms: Date.now() - t0 - wrote, usd: second.usd, failed: second.failed, log: second.log });
    const err = r.stop === "refusal" ? "The model declined this question." : r.stop === "max_tokens" ? "Answer was cut off." : null;
    if (quiet && err) throw new Error(err); // Terra is still writing and may yet finish
    return { by: "haiku", pack: from, st: stamp(second?.text ?? marked, from), seen: checking || quiet ? "" : readMarks(marked, from).text, err };
  };
  // Haiku picks the passages and Terra writes. If Terra fails, Haiku writes instead, with its check; if Terra is only slow, both run and the first one done is shown.
  let d: Draft;
  if (quick) { // one writer, no second one racing it: Quick is the cheap path
    try { d = await terra(() => undefined, true); } catch (e) { extraUsd += (e as any)?.usd ?? 0; o.trace.push({ step: "write", writer: "terra", mode: "quick", error: String(e).slice(0, 200) }); d = await haiku(false); }
  } else if (!(o.question.startsWith("[selftest]") && (await getSetting(env, "chat_selftest_writer")) === "haiku") && (await writerOf(env)) === "terra") { // a self-test can ask for the backup writer, so it can be read without the main one failing
    let slow = false;
    const r = await withBackup(terra, () => haiku(slow), full.plan.deep ? DEEP_SLOW_MS : SLOW_MS, () => { slow = true; }); over = true;
    if (r.error) { extraUsd += (r.error as any)?.usd ?? 0; o.trace.push({ step: "write", writer: "terra", error: String(r.error).slice(0, 200) }); }
    if (r.both) { extraUsd += r.by === "backup" ? TERRA_EST : EST.haiku / 2; // the other one is billed too
      o.trace.push({ step: "slow", shown: r.got.by }); }
    d = r.got;
  } else d = await haiku(false);
  lap(); pack = d.pack; const { st, seen, err } = d;
  const { text: raw, cited } = readMarks(st.text, pack);
  const g = await guardAnswer(raw, pack, await turnTexts(env, pack), o.question, await judgeFor(env)), srcs = sourcesFor(pack, cited, g);
  o.trace.push({ step: "check", ms: lap(), log: g.log, stamped: st.log, metrics: metricsOf(pack, g, srcs) });
  const cover = await top.end(g.text); o.trace.push({ step: "cover", cover });
  if (o.guard || g.text !== seen) o.send({ t: "fix", d: g.text });
  for (const s of srcs) o.send({ t: "src", s });
  if (!pack.chart && !err && pl.plan.kind === "rank") pack.chart = rankedChart(o.question, pl.plan, g.text, await readPeople(env).catch(() => null)); // compares the players the answer ranks, so it waits for the answer
  const chart = pack.chart && !err ? answerChart(pack.chart) : null; if (chart) o.send({ t: "chart", d: chart });
  o.trace.push({ step: "chart", chart: pack.chart ?? null });
  return { text: o.guard ? o.guard.whole(g.text) : g.text, srcs: o.guard ? srcs.map((s) => ({ ...s, quote: "" })) : srcs, extraUsd, err };
}

/** Raw API/JSON errors stay in D1 (chat_runs.error); people see one short line. */
export function friendlyError(raw: string | null): string {
  const e = String(raw ?? "");
  if (/^(The model declined|Answer was cut off)/.test(e)) return e;
  if (isSpendStop(e)) return "The budget for questions is used up for now.";
  return "Couldn't answer that just now. Try again in a minute.";
}

/** chat_selftest_mode = quick | deep picks the mode the run uses (unset: as before). Cron hook: set jobs_settings chat_selftest=1 and the next minute runs one real question end to end (real Anthropic call, real library). Result is the newest chat_runs row with a [selftest] question. */
export async function chatSelftestTick(env: Env): Promise<void> {
  if ((await getSetting(env, "chat_selftest")) !== "1") return;
  await setSetting(env, "chat_selftest", "0");
  await runChat(env, { id: "daston", name: "Daston", team: "Rockets" }, { qid: Number(await getSetting(env, "chat_selftest_qid")) || 0, deeper: (await getSetting(env, "chat_selftest_deeper")) === "1", ...(["quick", "deep"].includes(String(await getSetting(env, "chat_selftest_mode"))) ? { mode: (await getSetting(env, "chat_selftest_mode")) as "quick" | "deep" } : {}), question: "[selftest] " + (((await getSetting(env, "chat_selftest_q")) !== "0" && (await getSetting(env, "chat_selftest_q"))) || "What have the hosts said about Victor Wembanyama's defense?") }, () => undefined);
}

function statusLine(name: string, input: any): string {
  const q = String(input?.query ?? input?.name ?? input?.entity ?? input?.episode ?? "").slice(0, 60);
  return name === "get_context" ? "Reading the surrounding turns" : name === "browse" ? "Browsing episodes" : q ? `Searching: ${q}` : "Searching";
}

export function chatStream(env: Env, ctx: ExecutionContext, user: { id: string; name: string; team: string }, a: AskIn): Response {
  const { readable, writable } = new TransformStream(), w = writable.getWriter(), enc = new TextEncoder();
  const send: Send = (o) => { w.write(enc.encode(`data: ${JSON.stringify(o)}\n\n`)).catch(() => undefined); };
  ctx.waitUntil(runChat(env, user, a, send).catch((e) => send({ t: "error", d: String(e).slice(0, 200) })).finally(() => w.close().catch(() => undefined)));
  return new Response(readable, { headers: { "content-type": "text/event-stream", "cache-control": "no-store", "x-accel-buffering": "no" } });
}

// ---------- reads for pages ----------
export interface RunRow { id: number; qid: number; user_id: string; team: string | null; question: string; model: string; deeper: number; at: number; status: string; answer: string | null; sources: string | null; usd: number; error: string | null; chart?: string | null; rid?: string | null; /** Written the Deep way. */ deep?: number; /** How it was asked: `kindOf`. */ mode?: string | null; /** Who stands on top, as saved (src/answertop.ts), and the same drawn. */ cover?: string | null; top?: Dressed }
/** `who`: Daston or Deanna for the questions of the house, anyone else for only their own (src/house.ts). `q` is looked for with instr: the database refuses a LIKE pattern over 50 characters, so searching for a whole past question failed. One still being answered is in the list from the moment it is sent (his recording, Dec 29 2026: "No questions yet" while his was being written); its page picks up the live answer. */
export async function recentQuestions(env: Env, who: string, q: string, before: number, limit = 30) {
  await ensureChat(env);
  return (await env.DB.prepare(`SELECT c.id, c.qid, c.user_id, c.question, c.at, c.model, c.status, substr(c.answer_plain,1,160) snip FROM chat_runs c
    WHERE c.id = c.qid AND c.question NOT LIKE '[selftest]%' AND ${isVisitor(who) ? "c.user_id = ?" : `(${homeSql("c.user_id")} OR 0 = length(?))`} AND instr(lower(c.question), lower(?)) > 0 AND c.at < ? ORDER BY c.at DESC LIMIT ?`).bind(who, q, before, limit).all<{ id: number; qid: number; user_id: string; question: string; at: number; model: string; status: string; snip: string | null }>()).results;
}
export async function runsOf(env: Env, qid: number, who: string): Promise<RunRow[]> {
  await ensureChat(env);
  return dressRuns(env, (await env.DB.prepare(`SELECT id, qid, user_id, team, question, model, deeper, at, status, answer, sources, usd, error, rid, CASE WHEN json_valid(trace) THEN (SELECT json_extract(value,'$.chart') FROM json_each(trace) WHERE json_extract(value,'$.step') = 'chart') END chart, CASE WHEN json_valid(trace) THEN EXISTS (SELECT 1 FROM json_each(trace) WHERE json_extract(value,'$.plan.deep') = 1) ELSE 0 END deep, CASE WHEN json_valid(trace) THEN (SELECT json_extract(value,'$.mode') FROM json_each(trace) WHERE json_extract(value,'$.step') = 'news') END mode, ${COVER_SQL} FROM chat_runs WHERE qid = ? ORDER BY id`).bind(qid).all<RunRow>()).results.filter((r) => ownerOf(r.user_id) === ownerOf(who)));
}
export async function traceOf(env: Env, id: number) {
  await ensureChat(env);
  return env.DB.prepare("SELECT * FROM chat_runs WHERE id = ?").bind(id).first();
}

/** One answer from the tool loop for the side-by-side test, stored as a [selftest] run so it never shows in History. */
export async function oldAnswer(env: Env, question: string): Promise<{ text: string; sources: string; usd: number }> {
  let id = 0; await runChat(env, { id: "daston", name: "Daston", team: "Rockets" }, { question: "[selftest] " + question, lens: "none" }, (o) => { if (o.t === "start") id = Number(o.id); }, "tools");
  const r = await env.DB.prepare("SELECT answer_plain, sources, usd, error FROM chat_runs WHERE id = ?").bind(id).first<any>();
  if (!r || r.error) throw new Error(r?.error ?? "no run");
  return { text: r.answer_plain, sources: r.sources, usd: r.usd };
}

/** Past the longest real run. */
const STUCK_S = 200, NEVER_FINISHED = "Interrupted: the run never finished.";
/** Every minute: a question that died without saying so is closed, whether or not anyone is looking at it. Run 68 said "running" for nine hours because only opening it would have closed it. */
export async function closeStuck(env: Env, now = Math.floor(Date.now() / 1000)): Promise<number> {
  await ensureChat(env);
  const n = (await env.DB.prepare("UPDATE chat_runs SET status = 'error', error = ? WHERE status = 'running' AND at < ? AND at > ?").bind(NEVER_FINISHED, now - STUCK_S, now - 7 * 86400).run()).meta.changes ?? 0;
  if (n) console.error("question never finished: closed by the every-minute job");
  return n;
}

/** One run's current state, for a phone whose stream dropped before the answer arrived. */
export async function runStatus(env: Env, id: number): Promise<RunRow | null> {
  await ensureChat(env);
  const r = await env.DB.prepare(`SELECT id, qid, user_id, team, question, model, deeper, at, status, answer, sources, usd, error, CASE WHEN json_valid(trace) THEN (SELECT json_extract(value,'$.chart') FROM json_each(trace) WHERE json_extract(value,'$.step') = 'chart') END chart, ${COVER_SQL} FROM chat_runs WHERE id = ?`).bind(id).first<RunRow>();
  // a run the Worker never finished would poll forever
  if (r && r.status === "running" && Date.now() / 1000 - r.at > STUCK_S) { await closeStuck(env); r.status = "error"; r.error = NEVER_FINISHED; }
  return r && (await dressRuns(env, [r]))[0];
}
