import type { Env } from "./ingest";
import { enqueue, JobError, type Handler } from "./jobs";

/**
 * Position judge (Dec 10, from the pipeline audit). A second model family (Gemini Flash-Lite) reads every extracted position next to the
 * verbatim quotes and the surrounding turns and answers four strict questions. Failed positions get status 'held': query tools hide them by
 * default and show them only when asked. Nothing is ever deleted. Price (OpenRouter, Dec 2026): $0.30 in / $2.50 out per MTok.
 */
export const JUDGE_VERSION = "j1";
const JPRICE_IN = 0.30, JPRICE_OUT = 2.5; // $/MTok
const JBATCH = 6;                         // positions per tick (each = one Gemini call; stays under 50 subrequests with D1 writes)
const jclip = (s: string, n: number) => (s.length > n ? s.slice(0, n) + "..." : s);
const jnowS = () => Math.floor(Date.now() / 1000);

export const JUDGE_COLS = ["status TEXT NOT NULL DEFAULT 'ok'", "judge_entailed TEXT", "judge_modality TEXT", "judge_holder_ok TEXT", "judge_needs_context TEXT", "judge_reason TEXT", "judge_version TEXT", "judged_at TEXT"];

export interface Verdict { entailed: "yes" | "partial" | "no"; modality: "own_view" | "hypothetical" | "quoting_other" | "sarcasm_or_devils_advocate"; holder_ok: "yes" | "no"; needs_context: "yes" | "no"; reason: string }

export function parseVerdict(text: string): Verdict | null {
  let j: any = null;
  const t = String(text).trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try { j = JSON.parse(t); } catch { const m = t.match(/\{[\s\S]*\}/); if (m) { try { j = JSON.parse(m[0]); } catch { /* fall through */ } } }
  if (Array.isArray(j)) j = j[0];
  if (!j || typeof j !== "object") return null;
  const ent = String(j.entailed ?? "").toLowerCase(), mod = String(j.modality ?? "").toLowerCase(), ho = String(j.holder_matches_speaker ?? j.holder_ok ?? "").toLowerCase(), nc = String(j.needs_context ?? "").toLowerCase();
  if (!["yes", "partial", "no"].includes(ent) || !["own_view", "hypothetical", "quoting_other", "sarcasm_or_devils_advocate"].includes(mod) || !["yes", "no"].includes(ho)) return null;
  return { entailed: ent as any, modality: mod as any, holder_ok: ho as any, needs_context: nc === "yes" ? "yes" : "no", reason: jclip(String(j.reason ?? "").replace(/\s+/g, " ").trim(), 160) };
}

/** Fail = entailed no, or holder wrong, or the speaker was not stating their own view although extraction called it genuine. Pure. */
export function isFail(v: Verdict, speechAct: string, summary = ""): boolean {
  const hypoOk = v.modality === "hypothetical" && v.entailed === "yes" && /\b(floats?|suggests?|if)\b/i.test(summary); // audit rule Dec 10: a supported summary that itself marks the idea as hypothetical is fine
  return v.entailed === "no" || v.holder_ok === "no" || (v.modality !== "own_view" && speechAct === "genuine" && !hypoOk);
}

export interface JudgeInput { show: string; date: string; holder: string; speaker: string; speech_act: string; summary: string; quotes: { role: string; quote: string; turn: string; speaker: string | null }[]; context: { speaker: string | null; text: string; quoted: boolean }[] }
/** Window of a long turn around the place where the quote sits (the quote can be deep inside a turn of several thousand characters). */
export function excerpt(turn: string, quote: string, pad = 450): string {
  const i = Math.max(0, turn.toLowerCase().indexOf(quote.toLowerCase().slice(0, 50))), a = Math.max(0, i - pad), b = Math.min(turn.length, i + quote.length + pad);
  return (a > 0 ? "..." : "") + turn.slice(a, b) + (b < turn.length ? "..." : "");
}
export function buildPrompt(p: JudgeInput): string {
  const q = p.quotes.map((x, i) => `Q${i + 1} [${x.role}] ${x.speaker ?? "Unknown"}: "${jclip(x.quote, 500)}"\n   stored turn around it: ${excerpt(x.turn, x.quote)}`).join("\n");
  const c = p.context.map((x) => `${x.quoted ? ">>" : "  "} ${x.speaker ?? "Unknown"}: ${jclip(x.text, 1200)}`).join("\n");
  return `You audit one extracted record from a basketball podcast knowledge base. Judge ONLY from the text below.
Show: ${p.show}, ${p.date}. Record holder (the person the summary credits): ${p.holder}. Speaker of the quotes: ${p.speaker}. Extraction labelled the speech act "${p.speech_act}".
SUMMARY: ${p.summary}
QUOTES (verbatim, each with the stored turn text around it):
${q}
SURROUNDING TURNS (>> marks a quoted turn):
${c}

Return only JSON: {"entailed":"yes|partial|no","modality":"own_view|hypothetical|quoting_other|sarcasm_or_devils_advocate","holder_matches_speaker":"yes|no","needs_context":"yes|no","reason":"max 20 words"}
entailed: do the quotes (with the surrounding turns) support the summary? yes = fully, partial = the summary overstates, adds or generalizes beyond what was said, no = contradicts or unsupported.
modality: is the speaker stating their own view (own_view), a hypothetical or "if/what if", relaying someone else's view (quoting_other), or sarcasm / playing devil's advocate?
holder_matches_speaker: does the holder named above equal the person actually speaking the quotes (or, for a relayed view, the correct attributed source)?
needs_context: would the quotes mislead without the surrounding turns?`;
}

async function callGemini(env: Env, prompt: string): Promise<{ text: string; usd: number }> {
  const key = env.GEMINI_API_KEY; if (!key) throw new JobError("GEMINI_API_KEY missing", false);
  const model = (env as any).GEMINI_JUDGE_MODEL ?? "gemini-3.5-flash-lite";
  const r = await fetch(`${env.GEMINI_BASE ?? "https://generativelanguage.googleapis.com"}/v1beta/models/${model}:generateContent`, { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0, maxOutputTokens: 400 } }) });
  if (!r.ok) throw new JobError(`gemini ${r.status}`, [408, 429, 500, 502, 503, 504].includes(r.status));
  const j: any = await r.json();
  const u = j.usageMetadata ?? {};
  const usd = ((u.promptTokenCount ?? 0) * JPRICE_IN + ((u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0)) * JPRICE_OUT) / 1e6;
  return { text: (j.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? "").join(""), usd };
}

/** Load everything the judge reads for one position. */
export async function loadInput(env: Env, id: number): Promise<JudgeInput | null> {
  const p = await env.DB.prepare("SELECT p.id, p.item_id, p.speaker, p.holder, p.speech_act, p.summary, substr(p.said_at,1,10) said, s.name show FROM positions p JOIN items i ON i.id = p.item_id JOIN sources s ON s.id = i.source_id WHERE p.id = ?").bind(id).first<any>();
  if (!p) return null;
  const qs = (await env.DB.prepare("SELECT q.segment_id, q.quote, q.role, sg.speaker, sg.text FROM position_quotes q JOIN segments sg ON sg.id = q.segment_id WHERE q.position_id = ? ORDER BY q.role, q.segment_id").bind(id).all<any>()).results;
  if (!qs.length) return null;
  const ids = qs.map((q) => q.segment_id), lo = Math.min(...ids), hi = Math.max(...ids);
  const around = (await env.DB.prepare("SELECT id, speaker, text FROM segments WHERE item_id = ? AND kind != 'ad' AND id BETWEEN ? AND ? ORDER BY id").bind(p.item_id, lo - 40, hi + 40).all<any>()).results;
  const idx = (id2: number) => around.findIndex((a) => a.id === id2);
  const a0 = Math.max(0, Math.min(...ids.map(idx).filter((x) => x >= 0)) - 2), a1 = Math.min(around.length - 1, Math.max(...ids.map(idx)) + 2);
  const turns = around.slice(a0, a1 + 1).slice(0, 12);
  return { show: p.show, date: p.said, holder: p.holder ?? p.speaker, speaker: p.speaker, speech_act: p.speech_act, summary: p.summary,
    quotes: qs.map((q) => ({ role: q.role, quote: q.quote, turn: q.text, speaker: q.speaker })), context: turns.map((t) => { const qq = qs.find((x) => x.segment_id === t.id); return { speaker: t.speaker, text: qq ? excerpt(t.text, qq.quote, 300) : t.text, quoted: !!qq }; }) };
}

/** Judge one position `votes` times; a fail needs every vote to fail. Returns the stored labels and cost. */
export async function judgeOne(env: Env, id: number, votes = 1): Promise<{ v: Verdict; fail: boolean; usd: number; all: Verdict[] } | null> {
  const inp = await loadInput(env, id); if (!inp) return null;
  const prompt = buildPrompt(inp), all: Verdict[] = []; let usd = 0;
  for (let k = 0; k < votes; k++) {
    let v: Verdict | null = null;
    for (let tries = 0; tries < 2 && !v; tries++) { const g = await callGemini(env, prompt); usd += g.usd; v = parseVerdict(g.text); }
    if (!v) throw new JobError("judge: unparsable output", false);
    all.push(v);
  }
  const fails = all.map((v) => isFail(v, inp.speech_act, inp.summary));
  const fail = fails.every(Boolean);
  const v = (fail ? all[fails.findIndex(Boolean)] : all[fails.findIndex((f) => !f)] ?? all[0]);
  return { v, fail, usd, all };
}

export async function saveVerdict(env: Env, id: number, r: { v: Verdict; fail: boolean }) {
  await env.DB.prepare("UPDATE positions SET judge_entailed=?, judge_modality=?, judge_holder_ok=?, judge_needs_context=?, judge_reason=?, judge_version=?, judged_at=datetime('now'), status=? WHERE id=?")
    .bind(r.v.entailed, r.v.modality, r.v.holder_ok, r.v.needs_context, r.v.reason, JUDGE_VERSION, r.fail ? "held" : "ok", id).run();
}

async function jsetting(env: Env, k: string, d: number) { const r = await env.DB.prepare("SELECT value FROM jobs_settings WHERE key = ?").bind(k).first<{ value: string }>(); const n = r ? Number(r.value) : NaN; return Number.isFinite(n) ? n : d; }

export async function judgeStatus(env: Env) {
  const r = (await env.DB.prepare("SELECT COUNT(*) total, SUM(judge_version IS NOT NULL) judged, SUM(status='held') held, SUM(judge_entailed='partial') partial, SUM(judge_entailed='no') ent_no, SUM(judge_holder_ok='no') holder_no, SUM(judge_modality!='own_view') modality_other, SUM(judge_needs_context='yes') needs_ctx FROM positions WHERE variant='main'").first<any>());
  return r;
}

/** Self-looping job: judges unjudged main positions (every position that has at least one verbatim quote (quote-less positions are the old quote-loss rows and wait for the re-extract)), then sleeps. Setting judge_votes (default 1, 2 if the flip rate is over 10%) and judge_paused. */
export const JUDGE_HANDLER: Handler = {
  estimate: (p) => (p?.n ?? JBATCH) * 0.004,
  async run(env, payload) {
    if (await jsetting(env, "judge_paused", 0)) { await enqueue(env, "kb_judge", "main", jnowS() + "-" + Math.random().toString(36).slice(2, 6), {}, { run_after: jnowS() + 1800 }); return { result: { paused: true }, usd: 0 }; }
    const votes = (await jsetting(env, "judge_votes", 1)) >= 2 ? 2 : 1;
    const rows = (await env.DB.prepare("SELECT id FROM positions WHERE variant='main' AND judge_version IS NULL AND EXISTS (SELECT 1 FROM position_quotes q WHERE q.position_id = positions.id) ORDER BY id LIMIT ?").bind(JBATCH).all<{ id: number }>()).results;
    let usd = 0, held = 0, done = 0, skipped = 0;
    for (const { id } of rows) {
      try {
        const r = await judgeOne(env, id, votes);
        if (!r) { await env.DB.prepare("UPDATE positions SET judge_version=?, judge_reason='no quotes to judge', judged_at=datetime('now') WHERE id=?").bind(JUDGE_VERSION, id).run(); skipped++; continue; }
        usd += r.usd; await saveVerdict(env, id, r); done++; if (r.fail) held++;
      } catch (e) { if (done === 0 && e instanceof JobError && e.retry) throw e; skipped++; }
    }
    await enqueue(env, "kb_judge", "main", jnowS() + "-" + Math.random().toString(36).slice(2, 6), {}, { run_after: jnowS() + (rows.length === JBATCH ? 20 : 900) });
    return { result: { judged: done, held, skipped, votes }, usd, vendor: "google", model: "gemini-flash-lite" };
  },
};
