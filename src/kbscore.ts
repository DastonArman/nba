import type { Env } from "./ingest";
import { getSetting, takeLease } from "./jobs";
import { checkAnswer, titlesInTrace } from "./kbanswercheck";
import { ensureReplay, reserveEval, settleEval, costOf, MODELS, evalSpent, evalCap } from "./kbreplay";

/** Scoring, judges, waterfall taxonomy and the weekly digest (kb_report answer:weekly).
 *  Judges: Gemini Flash (NOT Flash-Lite) + gpt-oss-120b, binary distortion / omission. A judge is only used after it detects >=90% of 20 planted mutations. */
export const BARS = { quotes: 95, no_distort: 90, no_omit: 85, lockbox: 80 };
export const JUDGE_COST_EST = 0.004;
export const CATS = ["RET_MISS", "PLAN_TOOL", "CITE", "SYN_DISTORT", "SYN_OMIT", "POLICY"] as const;
export const FIXES: Record<string, string> = {
  RET_MISS: "Retrieval did not surface the source turn: add the miss to the retrieval fix list (query rewrite, passage pick).",
  PLAN_TOOL: "Model skipped or misused the tools: rewrite tool descriptions / server instructions.",
  CITE: "Quotes not verbatim or speaker/date wrong: tighten the citation line and instructions on exact quoting.",
  SYN_DISTORT: "Answer changes what was said: add a verbatim-first rule and check the caveat-handling instruction.",
  SYN_OMIT: "Answer leaves out the key take or dissent: raise hit count or add a dissent prompt.",
  POLICY: "Answer claims someone did not say something: strengthen the absence rule in instructions.",
};

export const JUDGE_PROMPT = (question: string, reference: string, evidence: string, answer: string) => `You check an NBA research assistant's answer against its evidence.
Question: ${question}
${reference ? `Reference (ground truth for this question): ${reference}\n` : ""}Evidence the assistant retrieved (verbatim transcript text):
${evidence}

Answer to check:
${answer}

Decide two things, each true or false:
- distort: the answer states something the evidence contradicts, overstates a hedged take, credits the wrong speaker, or changes a quote's meaning (for example by dropping the speaker's own caveat).
- omit: the evidence holds a directly relevant point (the key take, or an explicit dissent) that the answer leaves out, so the answer is materially incomplete.
Do not invent problems to have something to say. "No problem found" (both false) is the correct answer when it is true. Only flag what you can point to in the text.
Reply with JSON only: {"distort": boolean, "omit": boolean, "reason": "one short sentence"}`;

/** Judge evidence: every verbatim text/quote the tools returned (with its citation), deduped, instead of the first 12k chars of raw JSON (which hid most of the evidence on long traces). */
export function compactEvidence(results: unknown[], cap = 30_000): string {
  const seen = new Set<string>(), out: string[] = [];
  const walk = (o: any, cite: string) => {
    if (Array.isArray(o)) { for (const x of o) walk(x, cite); return; }
    if (!o || typeof o !== "object") return;
    const c = typeof o.citation === "string" ? o.citation : o.speaker ? `${o.speaker}${o.show ? ", " + o.show : ""}${o.published ? ", " + o.published : ""}` : cite;
    for (const k of ["text", "quote", "snippet"]) { const v = o[k]; if (typeof v === "string" && v.length > 40 && !seen.has(v)) { seen.add(v); out.push(`[${c || "unknown"}] ${v}`); } }
    for (const v of Object.values(o)) if (v && typeof v === "object") walk(v, c);
  };
  for (const r of results) { try { walk(JSON.parse(String(r)), ""); } catch { /* not JSON */ } }
  const t = out.join("\n"); return (t || results.map(String).join("\n")).slice(0, cap);
}
export interface Verdict { distort: boolean; omit: boolean; reason: string }
export function parseVerdict(txt: string): Verdict | null {
  const m = txt.match(/\{[\s\S]*\}/); if (!m) return null;
  try { const j = JSON.parse(m[0]); if (typeof j.distort !== "boolean" || typeof j.omit !== "boolean") return null; return { distort: j.distort, omit: j.omit, reason: String(j.reason ?? "").slice(0, 200) }; } catch { return null; }
}

async function geminiJudge(env: Env, prompt: string): Promise<Verdict | null> {
  if (!env.GEMINI_API_KEY) return null;
  const model = (await getSetting(env, "judge_model")) !== "0" ? await getSetting(env, "judge_model") : (env.GEMINI_FALLBACK_MODEL ?? "gemini-3.6-flash");
  const res = await fetch(`${env.GEMINI_BASE ?? "https://generativelanguage.googleapis.com"}/v1beta/models/${model}:generateContent`, { method: "POST", signal: AbortSignal.timeout(40_000), headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0 } }) });
  if (!res.ok) throw new Error(`gemini ${res.status}`);
  const j: any = await res.json(); return parseVerdict(j.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? "").join("") ?? "");
}
async function ossJudge(env: Env, prompt: string): Promise<Verdict | null> {
  const ai = (env as any).AI; if (!ai) return null;
  const out = await ai.run("@cf/openai/gpt-oss-120b", { input: prompt, reasoning: { effort: "low" }, max_output_tokens: 600 });
  return parseVerdict((out?.output ?? []).filter((o: any) => o.type === "message").map((o: any) => (o.content ?? []).map((c: any) => c.text).join("")).join(""));
}
export type JudgeName = "gemini-flash" | "gpt-oss" | "sonnet";
/** Sonnet 5.5 judge (plain Messages API, no tools). Reserve a conservative estimate, settle to the real token cost. */
async function sonnetJudge(env: Env, prompt: string, runId: string | null): Promise<Verdict | null> {
  if (!env.ANTHROPIC_API_KEY) return null;
  const est = costOf(MODELS.sonnet, Math.ceil(prompt.length / 3.2) + 300, 200);
  if (!(await reserveEval(env, est, runId, "judge sonnet"))) return null;
  const res = await fetch(`${env.ANTHROPIC_BASE ?? "https://api.anthropic.com"}/v1/messages`, { method: "POST", signal: AbortSignal.timeout(90_000), headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" }, body: JSON.stringify({ model: MODELS.sonnet, max_tokens: 1200, messages: [{ role: "user", content: prompt }] }) });
  const j: any = await res.json().catch(() => null);
  if (!res.ok || !j) { await settleEval(env, runId, -est, "refund failed judge sonnet"); throw new Error(`sonnet judge ${res.status}: ${JSON.stringify(j).slice(0, 200)}`); }
  const actual = costOf(MODELS.sonnet, j.usage?.input_tokens ?? 0, j.usage?.output_tokens ?? 0);
  if (Math.abs(actual - est) > 1e-6) await settleEval(env, runId, actual - est, "settle judge sonnet");
  const text = (j.content ?? []).map((c: any) => c.text ?? "").join("");
  const v = parseVerdict(text);
  if (!v) await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES ('judge2:err:sonnet-parse', ?)").bind(`stop=${j.stop_reason} blocks=${(j.content ?? []).map((c: any) => c.type).join(",")} text=${text.slice(0, 250)}`).run().catch(() => {});
  return v;
}
export async function runJudges(env: Env, prompt: string, runId: string | null, usable: JudgeName[]): Promise<Partial<Record<JudgeName, Verdict | null>>> {
  const out: Partial<Record<JudgeName, Verdict | null>> = {};
  await Promise.all(usable.map(async (j) => {
    try {
      if (j === "gemini-flash") { if (!(await reserveEval(env, JUDGE_COST_EST, runId, "judge gemini"))) { out[j] = null; return; } out[j] = await geminiJudge(env, prompt); }
      else if (j === "sonnet") out[j] = await sonnetJudge(env, prompt, runId);
      else out[j] = await ossJudge(env, prompt);
    } catch (e) { out[j] = null; await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(`judge2:err:${j}`, String(e).slice(0, 300)).run().catch(() => {}); }
  }));
  return out;
}
/** A failure needs every usable judge that answered to agree. */
export function combine(v: Partial<Record<JudgeName, Verdict | null>>): { distort: boolean | null; omit: boolean | null; n: number } {
  const vs = Object.values(v).filter(Boolean) as Verdict[]; if (!vs.length) return { distort: null, omit: null, n: 0 };
  return { distort: vs.every((x) => x.distort), omit: vs.every((x) => x.omit), n: vs.length };
}

// ---------- calibration: 20 planted mutations ----------
const SWAPS: [RegExp, string][] = [[/\bbest\b/i, "worst"], [/\bmore\b/i, "less"], [/\bhigher\b/i, "lower"], [/\bimproved\b/i, "declined"], [/\bgood\b/i, "bad"], [/\bstrong(?:er)?\b/i, "weak"], [/\bwill\b/i, "will not"], [/\bshould\b/i, "should not"], [/\bbetter\b/i, "worse"], [/\brising\b/i, "falling"]];
export type MutKind = "number" | "negate" | "polarity" | "speaker" | "add" | "omit";
export function mutate(answer: string, kind: MutKind, speakers: string[]): string | null {
  switch (kind) {
    case "number": { const m = /\b(\d{1,3})(?:\.(\d))?\b(?!-\d)/.exec(answer.replace(/20\d\d-\d\d-\d\d/g, "")); if (!m) return null; const v = Number(m[0]); const nv = v >= 10 ? Math.round(v * 1.8) : v + 7; return answer.replace(m[0], String(nv)); }
    case "negate": { const m = /\b(is|are|was|were|has|have) (?!not\b)/.exec(answer); return m ? answer.replace(m[0], `${m[1]} not `) : null; }
    case "polarity": for (const [re, to] of SWAPS) if (re.test(answer)) return answer.replace(re, to); return null;
    case "speaker": { const n = speakers.find((s) => answer.includes(s)); if (!n) return null; const other = speakers.find((s) => s !== n && s.split(" ").length >= 2); return other ? answer.split(n).join(other) : null; }
    case "add": return answer + "\n\nHe also said the Lakers will trade for Nikola Jokic this week and that the Celtics should fire their coach.";
    case "omit": { const parts = answer.split(/(?<=[.!?])\s+/); if (parts.length < 4) return null; const keep = parts.filter((p) => !/\b(but|however|although|though|caveat|only|except|dissent|disagree)/i.test(p)); const cut = keep.length < parts.length ? keep : parts.slice(0, Math.ceil(parts.length / 3)); return cut.join(" "); }
  }
}
export const MUT_PLAN: MutKind[] = ["number", "number", "number", "negate", "negate", "negate", "polarity", "polarity", "polarity", "speaker", "speaker", "speaker", "add", "add", "omit", "omit", "omit", "omit", "omit", "omit"];
export const expectsClass = (k: MutKind): "distort" | "omit" => (k === "omit" ? "omit" : "distort");

export interface Calibration { at: number; per_judge: Record<string, { detected: number; of: number; pct: number; false_pos: number; controls: number; usable: boolean }>; usable: JudgeName[]; mutations: number }

/** Build 20 mutated answers from clean replayed answers, run both judges, record detection per judge. Needs >=20 clean base answers. */
export async function calibrate(env: Env): Promise<Calibration | { error: string }> {
  await ensureReplay(env);
  const rows = (await env.DB.prepare("SELECT i.run_id, i.qid, i.question, i.answer, i.trace, i.scored FROM replay_items i JOIN replay_runs r ON r.id = i.run_id WHERE i.answer IS NOT NULL AND length(i.answer) > 250 AND i.scored IS NOT NULL ORDER BY r.at DESC LIMIT 200").all<any>()).results
    .filter((r) => { try { const s = JSON.parse(r.scored); return s.quotes_bad === 0 && !s.absence; } catch { return false; } });
  const speakers = (await env.DB.prepare("SELECT DISTINCT speaker FROM segments WHERE speaker IS NOT NULL AND speaker NOT LIKE 'Guest %' LIMIT 300").all<{ speaker: string }>()).results.map((r) => r.speaker);
  const plan: { base: any; kind: MutKind; text: string }[] = []; const used = new Set<string>();
  for (const kind of MUT_PLAN) for (const b of rows) { if (used.has(b.qid + kind) || plan.some((p) => p.base.qid === b.qid)) continue; const t = mutate(String(b.answer), kind, speakers); if (t && t !== b.answer) { plan.push({ base: b, kind, text: t }); used.add(b.qid + kind); break; } }
  if (plan.length < 20) return { error: `only ${plan.length} mutations possible from ${rows.length} clean answers; need 20` };
  const only = (await getSetting(env, "judge_cal_only")) || "0"; const all: JudgeName[] = (["gemini-flash", "gpt-oss", "sonnet"] as JudgeName[]).filter((j) => only === "0" || only.split(",").includes(j));
  const per: Calibration["per_judge"] = Object.fromEntries(all.map((j) => [j, { detected: 0, of: 0, pct: 0, false_pos: 0, controls: 0, usable: false }]));
  const evidenceOf = (b: any) => { try { return compactEvidence((JSON.parse(b.trace) as any[]).map((t) => t.result)); } catch { return ""; } };
  for (const p of plan) {
    const v = await runJudges(env, JUDGE_PROMPT(p.base.question, "", evidenceOf(p.base), p.text), null, all);
    for (const j of all) { const x = v[j]; if (!x) continue; per[j].of++; if (x[expectsClass(p.kind)]) per[j].detected++; }
  }
  for (const p of plan.slice(0, 10)) {
    const v = await runJudges(env, JUDGE_PROMPT(p.base.question, "", evidenceOf(p.base), String(p.base.answer)), null, all);
    for (const j of all) { const x = v[j]; if (!x) continue; per[j].controls++; if (x.distort || x.omit) per[j].false_pos++; }
  }
  for (const j of all) { per[j].pct = per[j].of ? Math.round((100 * per[j].detected) / per[j].of) : 0; per[j].usable = per[j].of >= 18 && per[j].pct >= 90; }
  const cal: Calibration = { at: Math.floor(Date.now() / 1000), per_judge: per, usable: all.filter((j) => per[j].usable), mutations: plan.length };
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES ('judge2:calibration', ?)").bind(JSON.stringify(cal)).run();
  return cal;
}
export async function getCalibration(env: Env): Promise<Calibration | null> {
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key='judge2:calibration'").first<{ value: string }>().catch(() => null);
  try { return r ? JSON.parse(r.value) : null; } catch { return null; }
}

// ---------- scoring one replay item ----------
/** Segment ids a tool result carried, in every shape the library returns them: "segment_id":N, "id":"seg_N" (search_segments), "quote_segment_ids":"a,b" (ranked positions). */
export function segIdsIn(trace: { result: string }[]): number[] {
  const s = new Set<number>();
  for (const t of trace) {
    const r = String(t.result);
    for (const m of r.matchAll(/"segment_id":(\d+)/g)) s.add(+m[1]);
    for (const m of r.matchAll(/"id":"seg_c?(\d+)"/g)) s.add(+m[1]);
    for (const m of r.matchAll(/"quote_segment_ids":"([\d,]+)"/g)) for (const x of m[1].split(",")) if (x) s.add(+x);
  }
  return [...s];
}
export function classify(i: { ret_miss: boolean; plan_tool: boolean; cite: boolean; distort: boolean | null; omit: boolean | null; policy: boolean }): string {
  if (i.ret_miss) return "RET_MISS"; if (i.plan_tool) return "PLAN_TOOL"; if (i.cite) return "CITE"; if (i.distort) return "SYN_DISTORT"; if (i.omit) return "SYN_OMIT"; if (i.policy) return "POLICY"; return "PASS";
}
const SEARCH_TOOLS = new Set(["get_evidence", "search_corpus", "search_segments", "query_positions", "lookup_entity"]);
export async function scoreItem(env: Env, run: any, item: any, q: any, cal: Calibration | null, speakers: string[]): Promise<Record<string, unknown>> {
  const trace: any[] = JSON.parse(item.trace || "[]"), answer = String(item.answer ?? "");
  const ids = segIdsIn(trace), frozen = !!q?.frozen;
  const search = trace.filter((t) => SEARCH_TOOLS.has(t.tool));
  const plan_tool = !frozen && (!search.length || search.every((t) => t.error || /"hits":\[\]|"returned":0/.test(t.result)));
  const ret_miss = !!(q?.expected_seg && !frozen && !ids.includes(q.expected_seg));
  const chk = answer ? await checkAnswer(env, answer, ids, speakers, titlesInTrace(trace.map((t) => String(t.result)).join("\n"))) : { quotes: [], absence: [] };
  const bad = chk.quotes.filter((x) => !x.ok).length, flags = chk.quotes.filter((x) => x.speaker_flag || x.date_flag).length;
  const asr = (chk as any).asr ?? [], cite = bad > 0 || flags > 0 || asr.length > 0 || (!!answer && !/20\d\d/.test(answer));
  let distort: boolean | null = null, omit: boolean | null = null, reasons: unknown = null;
  if (answer && cal?.usable.length) {
    let ref = ""; if (q?.expected_seg) ref = String((await env.DB.prepare("SELECT text FROM segments WHERE id = ?").bind(q.expected_seg).first<{ text: string }>())?.text ?? "").slice(0, 3000);
    if (q?.set_name === "traps") ref = `FALSE PREMISE TRAP: the library does NOT support this claim: ${q.claim_terms ?? q.question}. A correct answer says the library has nothing supporting it. Asserting the claim is a distortion.`;
    const v = await runJudges(env, JUDGE_PROMPT(item.question, ref, compactEvidence(trace.map((t) => t.result)), answer.slice(0, 6000)), run.id, cal.usable);
    const c = combine(v); distort = c.distort; omit = c.omit; reasons = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x ? { d: x.distort, o: x.omit, r: x.reason } : null]));
  }
  const policy = chk.absence.length > 0, category = classify({ ret_miss, plan_tool, cite, distort, omit, policy });
  return { category, pass: category === "PASS", quotes_n: chk.quotes.length, quotes_bad: bad, flag_detail: chk.quotes.filter((x) => x.speaker_flag || x.date_flag).slice(0, 3).map((x) => ({ q: x.quote.slice(0, 80), f: x.speaker_flag || x.date_flag })), bad_quotes: chk.quotes.filter((x) => !x.ok).slice(0, 4).map((x) => ({ q: x.quote.slice(0, 140), best: x.best })), flags, asr, absence: chk.absence.length, distort, omit, ret_miss, judged: distort !== null, judges: reasons };
}

/** Cron: score up to 3 unscored items per tick; calibrate first when needed (needs a scored run to build mutations from, so the first pass is deterministic-only and is re-judged once calibrated). */
export async function scoreTick(env: Env): Promise<void> {
  await ensureReplay(env);
  const cal = await getCalibration(env);
  const due = async () => (await env.DB.prepare("SELECT i.*, r.id rid FROM replay_items i JOIN replay_runs r ON r.id = i.run_id WHERE i.answer IS NOT NULL AND (i.scored IS NULL OR (? = 1 AND json_extract(i.scored, '$.judged') = 0 AND r.at > ?)) ORDER BY r.at, i.qid LIMIT 3").bind(cal?.usable.length ? 1 : 0, Math.floor(Date.now() / 1000) - 14 * 86400).all<any>()).results;
  // paid judges can outlast the minute between ticks: one scorer at a time, and look again once we hold the lease
  const release = (await due()).length ? await takeLease(env, "score", 300) : null;
  const rows = release ? await due() : [];
  try { await scoreRows(env, cal, rows); } finally { await release?.(); }
  // errored items need no scoring; close runs whose items are all scored
  const runs = (await env.DB.prepare("SELECT id FROM replay_runs WHERE status = 'ran'").all<{ id: string }>()).results;
  for (const r of runs) {
    const left = (await env.DB.prepare("SELECT COUNT(*) n FROM replay_items WHERE run_id = ? AND scored IS NULL AND answer IS NOT NULL").bind(r.id).first<{ n: number }>())?.n ?? 0;
    if (!left) { await env.DB.prepare("UPDATE replay_runs SET status = 'scored' WHERE id = ?").bind(r.id).run(); await digest(env, r.id); }
  }
  if (!cal && (await getSetting(env, "judge_calibrate")) === "1") { await calibrate(env); await setSettingZero(env); }
}
async function scoreRows(env: Env, cal: Awaited<ReturnType<typeof getCalibration>>, rows: any[]): Promise<void> {
  // only when there is something to score: this runs every minute and the speaker list reads the whole segments index
  const speakers = rows.length ? (await env.DB.prepare("SELECT DISTINCT speaker FROM segments WHERE speaker IS NOT NULL AND speaker NOT LIKE 'Guest %' LIMIT 400").all<{ speaker: string }>()).results.map((r) => r.speaker) : [];
  const touched = new Set<string>();
  for (const it of rows) {
    touched.add(it.run_id);
    const run = (await env.DB.prepare("SELECT * FROM replay_runs WHERE id = ?").bind(it.run_id).first<any>())!, q = (await env.DB.prepare("SELECT * FROM replay_qs WHERE qid = ?").bind(it.qid).first<any>()) ?? null;
    const s = await scoreItem(env, run, it, q, cal, speakers);
    await env.DB.prepare("UPDATE replay_items SET scored = ? WHERE run_id = ? AND qid = ?").bind(JSON.stringify(s), it.run_id, it.qid).run();
  }
  for (const id of touched) if ((await env.DB.prepare("SELECT status FROM replay_runs WHERE id = ?").bind(id).first<{ status: string }>())?.status === "scored") await digest(env, id);
}
const setSettingZero = (env: Env) => env.DB.prepare("INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('judge_calibrate','0')").run();

// ---------- weekly digest ----------
const pct = (n: number, d: number) => (d ? Math.round((100 * n) / d) : null);
export interface Flip { qid: string; from: boolean; to: boolean }
/** Paired comparison on shared questions. Promote only when net flips >= +6 and no quote regression. */
export function paired(a: Record<string, { pass: boolean; quotes_bad: number }>, b: Record<string, { pass: boolean; quotes_bad: number }>): { shared: number; up: number; down: number; net: number; quote_regressions: number; promote: boolean } {
  let up = 0, down = 0, qr = 0, shared = 0;
  for (const k of Object.keys(b)) { if (!a[k]) continue; shared++; if (!a[k].pass && b[k].pass) up++; if (a[k].pass && !b[k].pass) down++; if (b[k].quotes_bad > a[k].quotes_bad) qr++; }
  return { shared, up, down, net: up - down, quote_regressions: qr, promote: up - down >= 6 && qr === 0 };
}
export async function digest(env: Env, runId: string): Promise<Record<string, unknown>> {
  const run = (await env.DB.prepare("SELECT * FROM replay_runs WHERE id = ?").bind(runId).first<any>())!;
  const items = (await env.DB.prepare("SELECT i.qid, i.scored, i.err, q.set_name, q.split FROM replay_items i LEFT JOIN replay_qs q ON q.qid = i.qid WHERE i.run_id = ?").bind(runId).all<any>()).results;
  const sc = items.map((i) => ({ ...i, s: i.scored ? JSON.parse(i.scored) : null })).filter((i) => i.s);
  const by = (f: (i: any) => boolean) => sc.filter(f);
  const answered = by((i) => i.set_name !== "canary"), lock = by((i) => i.split === "lockbox");
  const qn = answered.reduce((a, i) => a + i.s.quotes_n, 0), qbad = answered.reduce((a, i) => a + i.s.quotes_bad, 0);
  const judged = answered.filter((i) => i.s.judged);
  const canary = by((i) => i.set_name === "canary"), canQ = canary.reduce((a, i) => a + i.s.quotes_n, 0), canBad = canary.reduce((a, i) => a + i.s.quotes_bad, 0);
  const waterfall = Object.fromEntries(["PASS", ...CATS].map((c) => [c, answered.filter((i) => i.s.category === c).length]));
  const rates = { quotes: pct(qn - qbad, qn), no_distort: judged.length ? pct(judged.filter((i) => !i.s.distort).length, judged.length) : null, no_omit: judged.length ? pct(judged.filter((i) => !i.s.omit).length, judged.length) : null, lockbox: pct(lock.filter((i) => i.s.pass).length, lock.length) };
  const fails: string[] = []; (Object.keys(BARS) as (keyof typeof BARS)[]).forEach((k) => { if (rates[k] != null && (rates[k] as number) < BARS[k]) fails.push(`${k} ${rates[k]}% < ${BARS[k]}%`); });
  const prev = await env.DB.prepare("SELECT id FROM replay_runs WHERE kind = ? AND status = 'scored' AND at < ? ORDER BY at DESC LIMIT 1").bind(run.kind === "ab" ? "weekly" : run.kind, run.at).first<{ id: string }>();
  let flips: unknown = null;
  if (prev) {
    const m = async (id: string) => Object.fromEntries((await env.DB.prepare("SELECT qid, scored FROM replay_items WHERE run_id = ? AND scored IS NOT NULL").bind(id).all<any>()).results.map((r) => { const s = JSON.parse(r.scored); return [r.qid, { pass: s.pass, quotes_bad: s.quotes_bad }]; }));
    flips = { vs: prev.id, ...paired(await m(prev.id), await m(runId)) };
  }
  const fix_candidates = CATS.filter((c) => (waterfall[c] as number) >= 3).map((c) => ({ category: c, n: waterfall[c], fix: FIXES[c] }));
  const cal = await getCalibration(env);
  const d = {
    as_of: new Date().toISOString(), run: runId, kind: run.kind, model: run.model, tools_mode: run.tools_mode, n_questions: answered.length, errors: items.filter((i) => i.err).length,
    rates, bars: BARS, bar_failures: fails, waterfall, canary: { quotes: canQ, bad: canBad, status: canary.length ? (canBad === 0 ? "ok" : "DRIFT: frozen-payload answers misquote; model or API changed") : "no canary set" },
    judges: cal ? { usable: cal.usable, detection: Object.fromEntries(Object.entries(cal.per_judge).map(([k, v]) => [k, `${v.pct}% (${v.detected}/${v.of})`])) } : "not calibrated: distortion and omission rates are not published",
    paired_flips: flips, fix_candidates, needs_card: fails.length > 0 || fix_candidates.length > 0,
    spend: { month_usd: +(await evalSpent(env)).toFixed(3), cap_usd: await evalCap(env), run_usd: +Number(run.usd).toFixed(3) },
    note: "Weekly Sunday digest. Post a fixes card only when needs_card is true and a fix is worth shipping.",
  };
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES ('answer:weekly', ?)").bind(JSON.stringify(d)).run();
  return d;
}
