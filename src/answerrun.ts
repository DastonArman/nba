/**
 * Runs a pack answer end to end: plan -> research -> write -> check quotes. Used by the website chat when jobs_settings chat_mode = 'pack',
 * and by the taste test queue (table taste_runs), where every arm can be handed the same saved research.
 */
import type { Env } from "./ingest";
import { aiOf, anthropicUrl, paidFetch } from "./spend";
import { getSetting, setSetting } from "./jobs";
import { MODELS, PRICES } from "./kbreplay";
import { getEvidence } from "./kbevidence";
import { queryStats } from "./kbstats";
import { visibleCond } from "./kbchange";
import { callHaiku } from "./livepre";
import { teamFor, cleanPlan, guessed, offRoster, teamsIn, comparesPast, planFallback, DEEP_PLAN_SCHEMA, DEEP_PLAN_SYSTEM, PLAN_SCHEMA, PLAN_SYSTEM, type Plan } from "./answerplan";
import { buildAnswerPack, fold, packHeader, passageBlock, teamsOfPlayers, type AnswerPack, type Passage } from "./answerpack";
import { asksBroadly, asPassages, popularVideos, videoPassages, webStories } from "./offcourt";
import { byTheme } from "./answertheme";
import { earlyReactions } from "./freshnews";
import { packSystem, QUICK_STYLE, type StyleOver } from "./answerstyle";
import { chartFor, chartNote } from "./answerchart";
import { lastSeasonNote, nowNote } from "./answernow";
import { gameNote } from "./gamenotes";
import { factNotes } from "./answerfacts";
import { stamp } from "./answerstamp";
import { askLine, pickAndWrite } from "./answerwriter";
import { checkDraft, type Checked } from "./answercheck";
import { causes, GRADE_SCHEMA, gradePrompt, MUST_SCHEMA, mustPrompt, notesOf, sortsNoise, staleOf, tally, wideIndex, type Must, type Old } from "./answercover";
import { guardAnswer, JUDGE_PROMPT, parseVerdicts, quoteContext, type Guarded, type Judge, sentencesOf } from "./answerguard";

export const today = () => new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "America/New_York" });

/** A stuck call must never leave the reader waiting: twice on Dec 22 2026 a research run hung with no error. */
const PLAN_MS = 12_000, SEARCH_MS = 15_000, RESEARCH_MS = 40_000;
const within = <T>(ms: number, p: Promise<T>): Promise<T> => { let t: ReturnType<typeof setTimeout>; return Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error(`timed out after ${ms / 1000} s`)), ms); })]).finally(() => clearTimeout(t)); };

/** The deeper answers stay off until jobs_settings chat_depth = 1. Test packs whose version starts with "deep" use them either way. */
export const deepOn = async (env: Env) => (await getSetting(env, "chat_depth")) === "1";
/** Finding more (answernames.ts): off until jobs_settings chat_wide = 1. Test packs whose version starts with "deepw" use it either way. */
export const wideOn = async (env: Env) => (await getSetting(env, "chat_wide")) === "1";
/** Two more switches, each off until its setting is 1. Test packs: "deepwn" = players, "deepwq" = players and the fast search. */
/** 1 = on, "test" = only for [selftest] questions, "people" = for everyone but those (so a switch can be live while another test runs without it), anything else = off. */
export const switchOn = async (env: Env, key: string, question: string) => { const v = String(await getSetting(env, key)); const own = question.startsWith("[selftest]"); return v === "1" || (v === "test" && own) || (v === "people" && !own); };
/** chat_own: 1 = on, "test" = only for [selftest] questions, anything else = off. */
export const extrasOn = async (env: Env, ver = "", question = ""): Promise<Pick<Plan, "byPlayer" | "quick" | "change" | "own" | "offcourt" | "sharper">> => ({ sharper: !ver && (await switchOn(env, "chat_sharper", question)), offcourt: !ver && (await switchOn(env, "chat_offcourt", question)), own: !ver && ["1", ...(question.startsWith("[selftest]") ? ["test"] : [])].includes(String(await getSetting(env, "chat_own"))), byPlayer: /^deepw[nqc]/.test(ver) || (!ver && (await getSetting(env, "chat_players")) === "1"), quick: ver.startsWith("deepwq") || (!ver && (await getSetting(env, "chat_quick")) === "1"), change: ver.startsWith("deepwc") || (!ver && (await getSetting(env, "chat_change")) === "1") });
/** `offRoster` with the stats database's rosters. If they can't be read the plan stays as it is: the check never holds up an answer. */
export async function onRoster(env: Env, plan: Plan, question: string): Promise<ReturnType<typeof offRoster>> {
  const who = guessed(plan.players, question); if (!who.length || !teamsIn(question).length || !env.STATS_DB) return { plan, dropped: [] };
  try { const rows = (await env.STATS_DB.prepare("SELECT p.name, t.name team FROM players p JOIN teams t ON t.espn_id = p.team_espn_id WHERE p.active = 1").all<{ name: string; team: string }>()).results; return offRoster(plan, question, new Map(who.flatMap((n) => { const r = rows.find((x) => fold(x.name) === fold(n)); return r ? [[n.toLowerCase(), r.team] as [string, string]] : []; }))); }
  catch (e) { console.warn("the plan's players were not checked against rosters:", String(e).slice(0, 200)); return { plan, dropped: [] }; }
}
export async function planQuestion(env: Env, question: string, team: string | null, deep = false, wide = false, news = ""): Promise<{ plan: Plan; usd: number; fallback: boolean; dropped?: [string, string][] }> {
  team = teamFor(question, team); const reach = deep && (await switchOn(env, "chat_reach", question));
  try {
    const { data, usd } = await within(PLAN_MS, callHaiku(env, deep ? DEEP_PLAN_SYSTEM : PLAN_SYSTEM, `Today is ${today()}.${team ? ` The asker follows the ${team} ("my team", "we").` : ""}${news}\nQuestion: ${question}`, deep ? DEEP_PLAN_SCHEMA : PLAN_SCHEMA));
    const first = cleanPlan(data, question, reach), checked = await onRoster(env, first, question);
    return { plan: { ...checked.plan, deep, wide: deep && wide, ...(reach ? { reach } : {}) }, usd, fallback: false, ...(checked.dropped.length ? { dropped: checked.dropped } : {}) };
  } catch { return { plan: { ...planFallback(question), deep, wide: deep && wide }, usd: 0, fallback: true }; }
}

const MORE_SYSTEM = `You help research one NBA question in a library of podcast transcripts and newsletters. A first round of searches has run. You see the question, those searches, and one line for each of the best passages found so far.
Say what the question asks that these passages do not yet answer, then write up to 3 new searches for exactly that: 4 to 10 words each, phrased the way a host would say it out loud, each on a different gap. Use the names and the specific things the passages mention when that helps (a player, a lineup, a change they keep coming back to). Never repeat a search already run or reword one. If the passages already answer every part of the question, return no searches.`;
const MORE_SCHEMA = { type: "object", additionalProperties: false, required: ["missing", "queries"], properties: { missing: { type: "string" }, queries: { type: "array", items: { type: "string" } } } };
const MORE_MS = 7000;
/** A second round of searches, written after the first results are read (his card, Dec 29 2026: "Free fixes plus a second search", about 0.3 cents an answer). The first round is written blind, so its searches reword each other. */
export async function moreSearches(env: Env, question: string, plan: Plan, found: string[]): Promise<{ queries: string[]; usd: number; missing?: string }> {
  try {
    const { data, usd } = await within(MORE_MS, callHaiku(env, MORE_SYSTEM, `Today is ${today()}.\nQuestion: ${question}\n\nSearches already run:\n${plan.queries.map((q) => `- ${q}`).join("\n")}\n\nBest passages so far:\n${found.slice(0, 60).map((x) => `- ${x.slice(0, 220)}`).join("\n")}`, MORE_SCHEMA));
    const ran = new Set(plan.queries.map((q) => q.toLowerCase().trim()));
    return { queries: (Array.isArray(data?.queries) ? data.queries : []).map((q: unknown) => String(q).trim().slice(0, 120)).filter((q: string) => q.length > 8 && !ran.has(q.toLowerCase())).slice(0, 3), usd, missing: String(data?.missing ?? "").slice(0, 300) };
  } catch (e) { console.warn("second round of searches failed", String(e).slice(0, 200)); return { queries: [], usd: 0 }; }
}

/** Whether more searches are written once the first results are read: Deep only. Not `plan.quick`, which Deep can carry too (chat_quick: the fast ranking). */
export const searchesAgain = (plan: Plan, question: string) => !!plan.reach && !plan.once && !!question;

export async function researchFor(env: Env, plan: Plan, question = "", rerank?: string): Promise<AnswerPack> {
  const q = (db: D1Database) => async (sql: string, binds: unknown[] = []) => (await db.prepare(sql).bind(...binds).all<any>()).results;
  plan = { ...plan, change: !!plan.change && comparesPast(question), offcourt: !!plan.offcourt && asksBroadly(plan, question) };
  const waits: Record<string, number> = {}; let nth = 0; // where each search's time went, kept with the answer
  const pack = await within(RESEARCH_MS, buildAnswerPack(plan, {
    qk: q(env.DB), qs: env.STATS_DB ? q(env.STATS_DB) : null, visible: await visibleCond(env, "i"),
    stats: (a) => queryStats(env, a),
    more: searchesAgain(plan, question) ? (found) => moreSearches(env, question, plan, found) : undefined,
    search: async (query, o) => { const me = `s${++nth}`, r = (await within(SEARCH_MS, getEvidence(env, { query, since: o.since, speaker: o.speaker, limit: 10, ...(plan.reach ? { per_show: 3 } : {}), ...(rerank ? { rerank_variant: rerank } : o.strong && !plan.quick ? {} : { rerank_variant: "bge" }) }, false, SEARCH_MS))) as any; for (const k of ["total", "rerank", "entity_work"]) if (r.timings_ms?.[k] != null) waits[`${me}_${k}`] = r.timings_ms[k]; return r.hits.map((h: any) => ({ seg: h.segment_id, quote: String(h.text).replace(/^…\s*/, "").slice(0, 80) })); },
  }));
  Object.assign(pack.ms, waits);
  // extras: an answer never waits long on them or fails because of them
  const extra = <T>(p: Promise<T | null>) => Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), 4000))]).catch(() => null);
  const tx = Date.now(), tick = <T>(k: string, p: Promise<T | null>) => p.then((v) => { pack.ms[`x_${k}`] = Date.now() - tx; return v; });
  const [chart, now, facts, past, game] = await Promise.all([
    question && env.STATS_DB ? tick("chart", extra(chartFor(question, plan, pack.subjects.map((s) => s.name), q(env.STATS_DB), q(env.DB)))) : null,
    plan.kind === "didhe" ? null : tick("now", extra(teamsAsked(env, pack).then((t) => (t.length || !pack.subjects.length ? nowNote(t) : null)))),
    env.STATS_DB ? tick("facts", extra(factNotes(q(env.STATS_DB), pack, question))) : null,
    plan.change ? extra(teamsAsked(env, pack).then((t) => (t.length ? lastSeasonNote(t) : null))) : null,
    question ? tick("game", extra(teamsAsked(env, pack).then((t) => gameNote(env, question, t)))) : null,
  ]);
  pack.ms.extras = Date.now() - tx;
  pack.chart = chart; if (past) pack.notes.unshift(past); if (now) pack.notes.unshift(now); if (facts) pack.notes.unshift(...facts); if (game) pack.notes.unshift(game);
  if (pack.chart) pack.notes.push(chartNote(pack.chart));
  return byTheme(pack);
}

/** The teams a question is about: named outright, or the team of the player asked about. */
async function teamsAsked(env: Env, pack: AnswerPack): Promise<string[]> {
  const teams = pack.subjects.filter((s) => s.kind === "team").map((s) => s.name), ps = pack.subjects.filter((s) => s.kind === "player" && !s.staff).map((s) => fold(s.name));
  if (teams.length || !ps.length || !env.STATS_DB) return teams;
  return teamsOfPlayers(async (sql, binds = []) => (await env.STATS_DB!.prepare(sql).bind(...binds).all<any>()).results, ps);
}
/** The web half of off-court news (jobs_settings chat_web), run beside the library search. null = switched off, or not a broad question. */
export async function webFor(env: Env, plan: Plan, question: string): Promise<{ passages: Passage[]; usd: number; ms: number; found: number; error?: string; seen?: string[] } | null> {
  if (!(plan.fresh || asksBroadly(plan, question)) || !(await switchOn(env, "chat_web", question))) return null;
  const who = plan.players[0] ?? plan.staff?.[0] ?? plan.teams[0], day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
  if (plan.fresh) { const r = await earlyReactions(env, plan.fresh, day); return { passages: r.passages, usd: r.usd, ms: r.ms, found: r.passages.length, ...(r.error ? { error: r.error } : {}) }; }
  const team = plan.players[0] && env.STATS_DB ? (await teamsOfPlayers(async (sql, binds = []) => (await env.STATS_DB!.prepare(sql).bind(...binds).all<any>()).results, [who]).catch(() => []))[0] ?? null : null;
  const [r, y] = await Promise.all([webStories(env, who, team, day), popularVideos(env, who)]), error = [r.error, y.error].filter(Boolean).join(" | ");
  return { passages: [...asPassages(r.stories), ...videoPassages(y.videos, who)], usd: r.usd, ms: Math.max(r.ms, y.ms), found: r.stories.length + y.videos.length, seen: y.seen, ...(error ? { error } : {}) };
}

/**
 * Numbered passages as plain text, then the counts and stats, then the question. Not native search results on purpose: with citations on,
 * the model pastes a speaker's words into its sentence and drops the quotation marks, because the cited span is the quote (seen in 5 of 5 answers read, Dec 22 2026).
 */
export const packMessage = (pack: AnswerPack, question: string) => [{ role: "user", content: [
  { type: "text", text: pack.passages.map(passageBlock).join("\n\n") },
  { type: "text", text: packHeader(pack) }, { type: "text", text: askLine(pack, question) }] }];
/** [12] marks, and the labels the writer sometimes makes up for the notes, like [stats] or [ESPN injury report]. */
const MARK = /\s?\[(?:\d{1,3}(?:\s*,\s*\d{1,3})*|(?:stats?|notes?|chart|espn|injur|pbp|dunks|darko|epm)[^\]\n]{0,60})\]/gi;
/** Takes the [12] marks out of the finished text. For each passage marked, keeps the part of it that best matches the sentence, to show under Sources. */
export function readMarks(raw: string, pack: AnswerPack): { text: string; cited: Map<number, string> } {
  const cited = new Map<number, string>(), key = (t: string) => new Set(t.toLowerCase().match(/[a-z0-9']{4,}/g) ?? []);
  for (const m of raw.matchAll(MARK)) {
    const before = raw.slice(0, m.index).replace(MARK, ""), want = key(sentencesOf(before.slice(before.lastIndexOf("\n") + 1)).pop() ?? "");
    if (/[a-z]/i.test(m[0])) continue;
    for (const n of m[0].match(/\d+/g)!) {
      const p = pack.passages[+n - 1]; if (!p || cited.has(p.seg)) continue;
      const ss = sentencesOf(p.text), hit = ss.map((x) => [...key(x)].filter((w) => want.has(w)).length), at = hit.indexOf(Math.max(...hit));
      cited.set(p.seg, ss.slice(Math.max(0, at - 1), at + 2).join(" "));
    }
  }
  return { text: raw.replace(MARK, ""), cited };
}
/** The same for text still arriving: holds back anything that could be the start of a mark. */
export function markFilter(out: (d: string) => void): { push: (d: string) => void; end: () => void } {
  let buf = "";
  return { push: (d) => { buf = (buf + d).replace(MARK, ""); const k = buf.search(/\s?(?:\[[^\]\n]{0,70})?$/), send = buf.slice(0, k); buf = buf.slice(k); if (send) out(send); }, end: () => { if (buf) out(buf); buf = ""; } };
}

export async function turnTexts(env: Env, pack: AnswerPack): Promise<Map<number, string>> {
  const m = new Map<number, string>();
  for (let i = 0; i < pack.passages.length; i += 80) for (const r of (await env.DB.prepare("SELECT id, text FROM segments WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(pack.passages.slice(i, i + 80).map((p) => p.seg))).all<{ id: number; text: string }>()).results) m.set(r.id, r.text);
  return m;
}
/** The model half of the quote check caught 10 of 20 planted errors and flagged 5 of 20 good quotes (Dec 22 2026), so it stays off. The code half always runs. */
export const judgeFor = async (env: Env): Promise<Judge | null> => ((await getSetting(env, "guard_judge")) === "1" ? ossJudge(env) : null);
const ossJudge = (env: Env): Judge | null => aiOf(env) ? async (items) => {
  const out: any = await Promise.race([aiOf(env)!.run("@cf/openai/gpt-oss-120b", { input: JUDGE_PROMPT(items), reasoning: { effort: "low" }, max_output_tokens: 2500 }), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 15000))]);
  return parseVerdicts((out?.output ?? []).filter((o: any) => o.type === "message").map((o: any) => (o.content ?? []).map((c: any) => c.text).join("")).join(""), items.length);
} : null;

export interface PackSource { n: number; seg: number; show: string | null; episode: string | null; speaker: string | null; date: string; link: string | null; quote: string }
const srcOf = (p: Passage, n: number, quote: string): PackSource => ({ n, seg: p.seg, show: p.show, episode: p.episode, speaker: p.speaker, date: p.date, link: p.link, quote: quote.slice(0, 600) });
/** Sources shown under the answer: passages the model cited plus every passage a checked quote came from. */
export function sourcesFor(pack: AnswerPack, cited: Map<number, string>, g: Guarded): PackSource[] {
  const out: PackSource[] = [], by = new Map(pack.passages.map((p) => [p.seg, p])), qOf = new Map(g.log.filter((l) => l.seg != null && l.action !== "dropped" && l.action !== "unquoted").map((l) => [l.seg!, l.quote]));
  for (const seg of new Set([...g.segs, ...cited.keys()])) { const p = by.get(seg); if (p) out.push(srcOf(p, out.length + 1, qOf.get(seg) ?? cited.get(seg) ?? "")); }
  return out;
}
/** Checks that need no opinion: is the takeaway backed by a trusted voice, how long is it, what did the quote check change. */
export function metricsOf(pack: AnswerPack, g: Guarded, srcs: PackSource[]) {
  const tiers = new Map(pack.passages.map((p) => [p.seg, p.tier])), head = g.text.split(/\n\s*\n/).slice(0, 3).join(" ").toLowerCase();
  const trusted = [...new Set(pack.passages.filter((p) => p.tier >= 2 && p.speaker).map((p) => p.speaker!))];
  return { words: g.text.split(/\s+/).length, quotes: g.quotes, verbatim: g.verbatim, unmarked: g.unmarked, changed: g.log.filter((l) => l.action !== "ok").length, passages: pack.passages.length, trusted_available: trusted.length, trusted_cited: srcs.filter((s) => (tiers.get(s.seg) ?? 0) >= 2).length, trusted_up_front: trusted.some((t) => head.includes(t.toLowerCase().split(" ").pop()!)), numbers_unseen: g.numbers_unseen, leaked: g.leaked, absence_dropped: g.absence_dropped.length };
}

// ---------- taste test queue ----------
export const TASTE_CAP_USD = 7.0; // raised once from 6 on his card, Dec 22 2026, for the sealed 30; to 7 on his card, Dec 25, for ten deeper answers
const DDL = [
  "CREATE TABLE IF NOT EXISTS taste_packs (qid TEXT NOT NULL, ver TEXT NOT NULL, at INTEGER NOT NULL, question TEXT NOT NULL, pack TEXT NOT NULL, usd REAL NOT NULL DEFAULT 0, ms INTEGER, PRIMARY KEY (qid, ver))",
  "CREATE TABLE IF NOT EXISTS taste_runs (id INTEGER PRIMARY KEY AUTOINCREMENT, qid TEXT NOT NULL, arm TEXT NOT NULL, ver TEXT NOT NULL, question TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'queued', at INTEGER, answer TEXT, raw TEXT, sources TEXT, guard TEXT, metrics TEXT, in_tok INTEGER, out_tok INTEGER, usd REAL NOT NULL DEFAULT 0, ms INTEGER, error TEXT, UNIQUE (qid, arm, ver))",
];
const SONNET = "claude-sonnet-5-6";
const EST: Record<string, number> = { qs_fb: 0.001, qs_base: 0.005, qs_none: 0.005, qe_low_8: 0.02, q_low_8: 0.02, q_medium_25: 0.03, q_low_25: 0.02, mist: 0.02, haiku: 0.02, sonnet: 0.2, pack: 0.002, old: 0.02, must: 0.12, grade: 0.03, grade_sonnet: 0.03, terra: 0.024 };
const QUICK = "(substr(arm, 1, 2) = 'q_' OR substr(arm, 1, 3) = 'qe_' OR substr(arm, 1, 3) = 'qs_' OR substr(arm, 1, 5) = 'mist_')", THINK = "substr(arm, 1, 3) = 'dq_'";
/** The Quick-mode writer test (Dec 26 2026, his $1) has its own cap, so the main taste cap, which was nearly spent, neither stops it nor gets its money. */
export const QUICK_CAP_USD = 1.3;
export const quickSpent = async (env: Env) => (await env.DB.prepare(`SELECT COALESCE(SUM(usd),0) s FROM taste_runs WHERE ${QUICK}`).first<{ s: number }>())?.s ?? 0;
/** How much Terra should think before a Deep answer (his card "Test on 3 questions", Dec 29 2026, about 25 cents; 5 more on "Finish the third question first"): its own hard stop, apart from the other two. */
export const THINK_CAP_USD = 0.35;
const thinkSpent = async (env: Env) => (await env.DB.prepare(`SELECT COALESCE(SUM(usd),0) s FROM taste_runs WHERE ${THINK}`).first<{ s: number }>())?.s ?? 0;
export const tasteSpent = async (env: Env) => { const r = await env.DB.prepare(`SELECT (SELECT COALESCE(SUM(usd),0) FROM taste_runs WHERE NOT ${QUICK} AND NOT ${THINK}) + (SELECT COALESCE(SUM(usd),0) FROM taste_packs WHERE ver NOT LIKE 'dq%') s`).first<{ s: number }>(); return r?.s ?? 0; };

/** The second look at a draft. On unless jobs_settings pack_check = "off". */
export const checkOn = async (env: Env) => (await getSetting(env, "pack_check")) !== "off";
export const factCheck = (env: Env, draft: string, pack: AnswerPack, question: string) => checkDraft(draft, pack, question, today(), (system, user, schema) => callHaiku(env, system, user, schema));

const styleFor = async (env: Env, ver: string | null): Promise<StyleOver> => { if (ver === "quick1") return QUICK_STYLE; const v = ver ? await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(`taste:style:${ver}`).first<{ value: string }>() : null; if (ver && !v) throw new Error(`no style ${ver}`); return v ? JSON.parse(v.value) : {}; };
async function writeOnce(env: Env, model: string, pack: AnswerPack, question: string, effort: string, over: StyleOver): Promise<{ text: string; cited: Map<number, string>; inTok: number; outTok: number; usd: number; written: string; check: Checked | null; checkMs: number }> {
  const res = await paidFetch(env, anthropicUrl(env), { method: "POST", signal: AbortSignal.timeout(180_000), headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY!, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model, max_tokens: 16000, system: packSystem(pack.plan.kind, today(), null, over, pack.plan.deep), messages: packMessage(pack, question), thinking: { type: "adaptive" }, output_config: { effort } }) });
  if (!res.ok) throw new Error(`messages ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const j: any = await res.json(), written = (j.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
  const p = PRICES[model] ?? PRICES[MODELS.sonnet], inTok = j.usage?.input_tokens ?? 0, outTok = j.usage?.output_tokens ?? 0;
  if (j.stop_reason !== "end_turn") throw Object.assign(new Error(`stopped: ${j.stop_reason}`), { usd: (inTok * p.in + outTok * p.out) / 1e6 }); // a cut-off answer still costs money
  const t0 = Date.now(), check = (await checkOn(env)) ? await factCheck(env, written, pack, question) : null, { text, cited } = readMarks(stamp(check?.text ?? written, pack).text, pack);
  return { text, cited, inTok, outTok, usd: (inTok * p.in + outTok * p.out) / 1e6 + (check?.usd ?? 0), written, check, checkMs: Date.now() - t0 };
}

/** One-time check of the quote checker: kb_report taste:cal_set holds planted and clean items, jobs_settings taste_calibrate = 1 runs it. Bar: 18 of 20 planted caught, at most 2 of 20 clean flagged. */
export async function calibrateTick(env: Env): Promise<void> {
  if ((await getSetting(env, "taste_calibrate")) !== "1") return;
  await setSetting(env, "taste_calibrate", "0");
  const get = async (k: string) => (await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(k).first<{ value: string }>())?.value;
  const set = JSON.parse((await get("taste:cal_set")) ?? "[]") as { pos: number; claim: string; quote: string; planted: number }[], judge = ossJudge(env); if (!set.length || !judge) return;
  const texts = new Map((await env.DB.prepare("SELECT q.position_id id, g.text FROM position_quotes q JOIN segments g ON g.id = q.segment_id WHERE q.role = 'thesis' AND q.position_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(set.map((x) => x.pos))).all<{ id: number; text: string }>()).results.map((r) => [r.id, r.text]));
  const out: unknown[] = []; let caught = 0, alarms = 0, errors = 0;
  // groups of four, mixed, the size of a real answer
  const order = set.map((x, i) => ({ x, k: (i * 7) % set.length })).sort((a, b) => a.k - b.k).map((o) => o.x);
  const groups: (typeof set)[] = []; for (let i = 0; i < order.length; i += 4) groups.push(order.slice(i, i + 4));
  await Promise.all(groups.map(async (g) => {
    const items = g.map((x) => ({ x, c: quoteContext(x.quote, texts.get(x.pos) ?? "") }));
    let v: string[] = []; try { v = await judge(items.map((i) => ({ claim: i.x.claim, quote: i.x.quote, context: i.c.context }))); } catch (e) { errors++; out.push({ error: String(e).slice(0, 120) }); }
    items.forEach((i, k) => { const flag = i.c.cut || (v[k] != null && v[k] !== "preserves"); if (i.x.planted) caught += flag ? 1 : 0; else alarms += flag ? 1 : 0; out.push({ pos: i.x.pos, planted: i.x.planted, code: i.c.cut, model: v[k] ?? null, found: i.c.found }); });
  }));
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES ('taste:cal', ?)").bind(JSON.stringify({ at: new Date().toISOString(), caught, of: set.filter((x) => x.planted).length, alarms, clean: set.filter((x) => !x.planted).length, errors, out })).run();
}

/** Cron hook, idle unless rows are queued and jobs_settings taste_run = 1. Hard stop at the approved cap, and when December nears its cap. */
export async function tasteTick(env: Env, runOld: (question: string) => Promise<{ text: string; sources: string; usd: number }>): Promise<void> {
  if ((await getSetting(env, "taste_run")) !== "1") return;
  for (const s of DDL) await env.DB.prepare(s).run();
  await env.DB.prepare("ALTER TABLE taste_runs ADD COLUMN sver TEXT").run().catch(() => undefined); // which style wording, null = the one in code
  const per = Math.min(Number(await getSetting(env, "taste_per_tick")) || 1, 6);
  // a run the platform killed stays "running" forever, so call it failed and say so
  await env.DB.prepare("UPDATE taste_runs SET status = 'error', error = 'timed out' WHERE status = 'running' AND at < ?").bind(Math.floor(Date.now() / 1000) - 900).run();
  let rows = (await env.DB.prepare("SELECT * FROM taste_runs WHERE status = 'queued' ORDER BY CASE WHEN arm = 'pack' THEN 0 WHEN arm = 'must' THEN 1 WHEN arm LIKE 'grade%' THEN 3 ELSE 2 END, id LIMIT ?").bind(per).all<any>()).results;
  if (!rows.length) { await setSetting(env, "taste_run", "0"); return; }
  const need = rows.reduce((a, r) => a + (EST[r.arm] ?? (/^(q_|qe_|qs_|mist_)/.test(r.arm) ? 0.03 : 0.2)), 0);
  const quickNeed = rows.filter((r) => /^(q_|qe_|qs_|mist_)/.test(r.arm)).reduce((a, r) => a + (EST[r.arm] ?? 0.03), 0);
  if (quickNeed && (await quickSpent(env)) + quickNeed > QUICK_CAP_USD) { await setSetting(env, "taste_run", "0"); await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES ('taste:quick_stopped', ?)").bind(`quick cap $${QUICK_CAP_USD} at ${new Date().toISOString()}`).run(); return; }
  const others = rows.some((r) => !/^(q_|qe_|qs_|mist_|dq_)/.test(r.arm)); // the Deep thinking test checks its own stop, run by run
  if (others && (await tasteSpent(env)) + (need - quickNeed) > TASTE_CAP_USD) { await setSetting(env, "taste_run", "0"); await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES ('taste:stopped', ?)").bind(`cap $${TASTE_CAP_USD} at ${new Date().toISOString()}`).run(); return; }
  const at = Math.floor(Date.now() / 1000);
  // two ticks can read the same rows: run only the ones this tick claimed, so no answer is ever paid for twice
  const mine = new Set((await env.DB.prepare("UPDATE taste_runs SET status = 'running', at = ? WHERE id IN (SELECT value FROM json_each(?)) AND status = 'queued' RETURNING id").bind(at, JSON.stringify(rows.map((r) => r.id))).all<{ id: number }>()).results.map((r) => r.id));
  rows = rows.filter((r) => mine.has(r.id));
  // one at a time: several research runs in one cron call hang on the connection limit
  const ev = await getSetting(env, "taste_effort"), effort = ["low", "medium", "high"].includes(ev) ? ev : "medium"; // an unset setting reads as "0"
  for (const r of rows) {
    const t0 = Date.now(); let usd = 0;
    try {
      if (r.arm === "old") { const o = await runOld(r.question); await env.DB.prepare("UPDATE taste_runs SET status='ok', answer=?, sources=?, usd=?, ms=? WHERE id=?").bind(o.text, o.sources, o.usd, Date.now() - t0, r.id).run(); continue; }
      if (r.arm === "qs_fb") { // search timing only, with no planning call: the rule-based plan, so the search can start at once
        const pl = { plan: { ...planFallback(r.question), deep: false, wide: false } }, pack = await researchFor(env, { ...pl.plan, quick: true }, r.question);
        await env.DB.prepare("UPDATE taste_runs SET status='ok', metrics=?, usd=0, ms=? WHERE id=?").bind(JSON.stringify({ plan_ms: 0, search_ms: Date.now() - t0, stages: pack.ms, passages: pack.passages.length, chars: pack.chars, segs: pack.passages.map((x) => x.seg), plan: pack.plan, subjects: pack.subjects.map((x) => x.name) }), Date.now() - t0, r.id).run(); continue;
      }
      if (r.arm === "qs_base" || r.arm === "qs_none") { // search timing only (no writer): plan, then research, with every stage's time and the passages kept
        const pl = await planQuestion(env, r.question, null, false, false), tPlan = Date.now() - t0, pack = await researchFor(env, { ...pl.plan, quick: true }, r.question, r.arm === "qs_none" ? "none" : undefined); usd = pl.usd;
        await env.DB.prepare("UPDATE taste_runs SET status='ok', metrics=?, usd=?, ms=? WHERE id=?").bind(JSON.stringify({ plan_ms: tPlan, search_ms: Date.now() - t0 - tPlan, stages: pack.ms, passages: pack.passages.length, chars: pack.chars, segs: pack.passages.map((x) => x.seg) }), usd, Date.now() - t0, r.id).run(); continue;
      }
      const qe = /^qe_(none|low|medium|high)_(\d+)$/.exec(r.arm); // Quick wait test (Daston's card, Dec 26 2026, about 15c): plan, search and write live, each timed, nothing reused. No pack is saved, so the main cap is untouched.
      if (qe) {
        const pl = await planQuestion(env, r.question, null, false, false), tPlan = Date.now() - t0, pack = await researchFor(env, { ...pl.plan, quick: true }, r.question), tFound = Date.now() - t0;
        let first = 0; const w = await pickAndWrite(env, pack, r.question, today(), null, await styleFor(env, r.sver), undefined, undefined, { waitMs: 150_000, effort: qe[1], take: +qe[2], live: { text: () => { first ||= Date.now() - t0; }, restart: () => undefined } }); usd = pl.usd + w.usd;
        const { text: raw } = readMarks(stamp(w.text, w.pack).text, w.pack);
        await env.DB.prepare("UPDATE taste_runs SET status='ok', answer=?, raw=?, metrics=?, in_tok=?, out_tok=?, usd=?, ms=? WHERE id=?").bind(raw, w.text, JSON.stringify({ plan_ms: tPlan, found_ms: tFound, first_word_ms: first, search_ms: tFound - tPlan, write_ms: w.writeMs, words: raw.split(/\s+/).length, passages: w.pack.passages.length, plan_fallback: pl.fallback, total_ms: Date.now() - t0 }), w.inTok, w.outTok, usd, Date.now() - t0, r.id).run(); continue;
      }
      const dq = /^dq_(low|medium)$/.exec(r.arm);
      if (dq) { // medium goes first: it plans, searches and picks as a real Deep question does, and low then writes from exactly those passages, so only the thinking differs
        if ((await thinkSpent(env)) + 0.05 > THINK_CAP_USD) throw new Error(`stopped at the test's own limit of $${THINK_CAP_USD}`);
        const saved = await env.DB.prepare("SELECT pack FROM taste_packs WHERE qid = ? AND ver = ?").bind(r.qid, r.ver).first<{ pack: string }>(); if (!saved && dq[1] === "low") throw new Error("needs the medium answer first");
        let pack: AnswerPack, planUsd = 0;
        if (saved) pack = JSON.parse(saved.pack); else { const pl = await planQuestion(env, r.question, null, true, true); pack = await researchFor(env, { ...pl.plan, ...(await extrasOn(env, "", r.question)) }, r.question); planUsd = pl.usd + (pack.more?.usd ?? 0); }
        const tFound = Date.now() - t0; let began = 0, first = 0;
        const w = await pickAndWrite(env, pack, r.question, today(), null, {}, (s) => { if (s === "write") began = Date.now(); }, undefined, { waitMs: 150_000, effort: dq[1], picked: !!saved, live: { text: () => { first ||= Date.now(); }, restart: () => { first = 0; } } }); usd = planUsd + w.usd;
        if (!saved) await env.DB.prepare("INSERT OR REPLACE INTO taste_packs (qid, ver, at, question, pack, usd, ms) VALUES (?,?,?,?,?,0,?)").bind(r.qid, r.ver, at, r.question, JSON.stringify(w.pack), tFound).run();
        const { text: raw, cited } = readMarks(stamp(w.text, w.pack).text, w.pack), g = await guardAnswer(raw, w.pack, await turnTexts(env, w.pack), r.question, null), srcs = sourcesFor(w.pack, cited, g);
        await env.DB.prepare("UPDATE taste_runs SET status='ok', answer=?, raw=?, sources=?, guard=?, metrics=?, in_tok=?, out_tok=?, usd=?, ms=? WHERE id=?").bind(g.text, w.text, JSON.stringify(srcs), JSON.stringify(g.log), JSON.stringify({ ...metricsOf(w.pack, g, srcs), found_ms: tFound, stages: pack.ms, pick_ms: w.pickMs, think_ms: first - began, write_ms: w.writeMs, tries: w.tries }), w.inTok, w.outTok, usd, Date.now() - t0, r.id).run(); continue;
      }
      let row = await env.DB.prepare("SELECT pack FROM taste_packs WHERE qid = ? AND ver = ?").bind(r.qid, r.ver).first<{ pack: string }>();
      if (!row) {
        const pl = await planQuestion(env, r.question, null, String(r.ver).startsWith("deep"), String(r.ver).startsWith("deepw")), pack = await researchFor(env, { ...pl.plan, ...(await extrasOn(env, String(r.ver))) }, r.question), js = JSON.stringify(pack);
        await env.DB.prepare("INSERT OR REPLACE INTO taste_packs (qid, ver, at, question, pack, usd, ms) VALUES (?,?,?,?,?,?,?)").bind(r.qid, r.ver, at, r.question, js, pl.usd, Date.now() - t0).run(); row = { pack: js };
      }
      if (r.arm === "pack") { await env.DB.prepare("UPDATE taste_runs SET status='ok', ms=? WHERE id=?").bind(Date.now() - t0, r.id).run(); continue; }
      if (r.arm === "must") { // written from the wide index only: no answer and none of the chat's passages are read here
        const pk = JSON.parse(row.pack) as AnswerPack, wide = await wideIndex(env, pk), seg = new Map(wide.map((w) => [w.id, w.seg]));
        const { data, usd: cost } = await callHaiku(env, "You decide what an answer about the NBA must not leave out.", mustPrompt(r.question, today(), wide.map((w) => w.line), notesOf(pk)), MUST_SCHEMA, { model: SONNET, think: true }); usd = cost;
        const items: Must[] = (data.items ?? []).slice(0, 8).map((x: any) => ({ what: String(x.what), segs: (x.ids ?? []).map((i: number) => seg.get(i)).filter((s: any) => s != null) }));
        await env.DB.prepare("UPDATE taste_runs SET status='ok', answer=?, metrics=?, usd=?, ms=? WHERE id=?").bind(JSON.stringify({ items, old: (data.overtaken ?? []).slice(0, 4) }), JSON.stringify({ index_rows: wide.length }), usd, Date.now() - t0, r.id).run(); continue;
      }
      if (String(r.arm).startsWith("grade")) { // one list per question, shared by every version of the answer
        const pk = JSON.parse(row.pack) as AnswerPack, get = (arm: string, ver: string | null) => env.DB.prepare(`SELECT answer FROM taste_runs WHERE qid = ? AND arm = ? AND status = 'ok' ${ver ? "AND ver = ?" : ""} ORDER BY id DESC LIMIT 1`).bind(r.qid, arm, ...(ver ? [ver] : [])).first<{ answer: string }>();
        const m = await get("must", null), a = await get(r.arm === "grade_sonnet" ? "sonnet" : "haiku", r.ver); if (!m || !a) throw new Error("needs a must list and an answer first");
        const { items, old } = JSON.parse(m.answer) as { items: Must[]; old: Old[] }, { data, usd: cost } = await callHaiku(env, "You check answers against a list of points.", gradePrompt(items, old, a.answer, pk), GRADE_SCHEMA); usd = cost;
        const g = causes(items, data.items ?? [], a.answer, pk), stale = staleOf(old, data.stale ?? [], a.answer);
        await env.DB.prepare("UPDATE taste_runs SET status='ok', answer=?, metrics=?, usd=?, ms=? WHERE id=?").bind(JSON.stringify({ items: g, stale }), JSON.stringify(tally(g, stale.length, sortsNoise(pk.plan.kind, String(data.lasting_words ?? ""), a.answer))), usd, Date.now() - t0, r.id).run(); continue;
      }
      const q = /^q_(none|low|medium|high)_(\d+)(?:_\w+)?$/.exec(r.arm); // Quick-mode test (Daston's card, Dec 26 2026, about $1): Terra at one reasoning level, N best-scored passages, no Haiku pick. The pack used is kept so the check can read it.
      if (q) {
        const w = await pickAndWrite(env, JSON.parse(row.pack) as AnswerPack, r.question, today(), null, await styleFor(env, r.sver), undefined, undefined, { waitMs: 150_000, effort: q[1], take: +q[2] }); usd = w.usd;
        const { text: raw } = readMarks(stamp(w.text, w.pack).text, w.pack);
        await env.DB.prepare("UPDATE taste_runs SET status='ok', answer=?, raw=?, metrics=?, in_tok=?, out_tok=?, usd=?, ms=? WHERE id=?").bind(raw, w.text, JSON.stringify({ pack: w.pack, words: raw.split(/\s+/).length, passages: w.pack.passages.length, write_ms: w.writeMs, tries: w.tries }), w.inTok, w.outTok, usd, Date.now() - t0, r.id).run(); continue;
      }
      const m = /^mist_(.+)$/.exec(r.arm); // counts lines the same Haiku checker would change, in the answer an arm wrote for this question and version
      if (m) {
        const a = await env.DB.prepare("SELECT raw, metrics FROM taste_runs WHERE qid = ? AND arm = ? AND ver = ? AND status = 'ok'").bind(r.qid, m[1], r.ver).first<{ raw: string; metrics: string }>(), pk = a ? (JSON.parse(a.metrics).pack as AnswerPack | undefined) : undefined;
        if (!a || !pk) throw new Error("needs a Quick-test answer first");
        const ck = await checkDraft(a.raw, pk, r.question, today(), (system, user, schema) => callHaiku(env, system, user, schema)); usd = ck.usd;
        const g = await guardAnswer(a.raw, pk, await turnTexts(env, pk), r.question, null);
        await env.DB.prepare("UPDATE taste_runs SET status='ok', answer=?, metrics=?, usd=?, ms=? WHERE id=?").bind(JSON.stringify(ck.log), JSON.stringify({ lines: a.raw.split("\n").filter((l) => l.trim()).length, problems: ck.log.length, changed: ck.log.filter((l) => l.used).length, failed_parts: ck.failed, parts: ck.parts, quote_changes: g.log.filter((l) => l.action !== "ok").length, quotes: g.quotes, words: a.raw.split(/\s+/).length }), usd, Date.now() - t0, r.id).run(); continue;
      }
      if (r.arm === "terra") { // the live writer, and no fallback here: a failure should show
        const w = await pickAndWrite(env, JSON.parse(row.pack) as AnswerPack, r.question, today(), null, await styleFor(env, r.sver), undefined, undefined, { waitMs: 150_000, fast: (await getSetting(env, "taste_tier")) === "fast" }); usd = w.usd;
        const { text: raw, cited } = readMarks(stamp(w.text, w.pack).text, w.pack), g = await guardAnswer(raw, w.pack, await turnTexts(env, w.pack), r.question, await judgeFor(env)), srcs = sourcesFor(w.pack, cited, g);
        await env.DB.prepare("UPDATE taste_runs SET status='ok', answer=?, raw=?, sources=?, guard=?, metrics=?, in_tok=?, out_tok=?, usd=?, ms=? WHERE id=?").bind(g.text, raw, JSON.stringify(srcs), JSON.stringify(g.log), JSON.stringify({ ...metricsOf(w.pack, g, srcs), written: w.text, picked: w.pack.passages.filter((p) => !p.gist).map((p) => p.seg), lines: w.pack.passages.filter((p) => p.gist).length, pick_ms: w.pickMs, write_ms: w.writeMs, tries: w.tries }), w.inTok, w.outTok, usd, Date.now() - t0, r.id).run(); continue;
      }
      const pack = JSON.parse(row.pack) as AnswerPack, model = r.arm === "sonnet" ? SONNET : MODELS.haiku;
      const w = await writeOnce(env, model, pack, r.question, effort, await styleFor(env, r.sver)); usd = w.usd;
      const g = await guardAnswer(w.text, pack, await turnTexts(env, pack), r.question, await judgeFor(env)), srcs = sourcesFor(pack, w.cited, g);
      await env.DB.prepare("UPDATE taste_runs SET status='ok', answer=?, raw=?, sources=?, guard=?, metrics=?, in_tok=?, out_tok=?, usd=?, ms=? WHERE id=?").bind(g.text, w.text, JSON.stringify(srcs), JSON.stringify(g.log), JSON.stringify({ ...metricsOf(pack, g, srcs), check: w.check ? { ms: w.checkMs, usd: w.check.usd, failed: w.check.failed, parts: w.check.parts, log: w.check.log } : null, written: w.written }), w.inTok, w.outTok, usd, Date.now() - t0, r.id).run();
    } catch (e) { await env.DB.prepare("UPDATE taste_runs SET status='error', error=?, usd=?, ms=? WHERE id=?").bind(String(e).slice(0, 400), usd || ((e as any)?.usd ?? 0), Date.now() - t0, r.id).run(); }
  }
}
