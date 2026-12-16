import type { Env } from "./ingest";
import { enqueue, JobError, type Handler } from "./jobs";
import { runKbTool } from "./kbtools";
import { buildPrompt, isFail, loadInput, parseVerdict, type JudgeInput } from "./kbjudge";

/**
 * Stage 0 gate harness (locked scaling plan, Dec 11-12 2026). One job kind, kb_stage0, works through the gates in order and stores
 * every item's raw result in kb_report under keys "s0:<gate>:<id>". `report()` turns those rows into raw counts per gate and per show.
 * Non-Claude models grade the Haiku extraction (Gemini Pro/Flash, gpt-oss-120b); Sonnet is only a second voice on the speaker check.
 * Spend is added to spend_ledger (note "stage0:<gate>") and the harness stops when Stage 0 spend reaches the cap.
 */
const now = () => Math.floor(Date.now() / 1000);
const S0_ITEMS = [157, 152, 140, 98, 105, 120, 128, 131, 84, 201, 186, 180, 177, 241, 230, 227, 217, 265, 260, 258, 252, 251, 123, 199, 246];
const ITEM_LIST = S0_ITEMS.join(",");
/** Overreach re-audit after the summary-wording fix: the 10 re-extracted eps (5 canary + 5 more, one per show). Use ITEM_LIST for the first pass. */
const OV_ITEMS = "157,105,201,241,265,152,120,186,230,260";
export const GATES = ["speaker", "names", "overreach", "mutation", "key", "mcp"] as const;
type Gate = (typeof GATES)[number];

// rough list prices, $ per million tokens (in, out). Deliberately on the high side so the cap is safe.
const PRICE: Record<string, [number, number]> = { sonnet: [3, 15], flash: [0.75, 5], flashlite: [0.3, 2.5], pro: [2.5, 15], oss: [0, 0] };

async function setting(env: Env, key: string, def: string): Promise<string> { return (await env.DB.prepare("SELECT value FROM jobs_settings WHERE key = ?").bind(key).first<{ value: string }>())?.value ?? def; }
async function getR(env: Env, key: string): Promise<any | null> { const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(key).first<{ value: string }>(); return r ? JSON.parse(r.value) : null; }
async function putR(env: Env, key: string, v: unknown) { await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?,?)").bind(key, JSON.stringify(v)).run(); }
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const parseJson = (t: string): any => { const m = t.match(/\{[\s\S]*\}|\[[\s\S]*\]/); try { return JSON.parse(m ? m[0] : t); } catch { return null; } };

async function spentUsd(env: Env): Promise<number> {
  const b = await getR(env, "stage0_baseline");
  const cur = (await env.DB.prepare("SELECT COALESCE(SUM(usd),0) s FROM spend_ledger WHERE kind = 'actual'").first<{ s: number }>())?.s ?? 0;
  return cur - (b?.ledger_actual_total ?? 0);
}
async function addSpend(env: Env, gate: string, model: string, usd: number) {
  if (usd <= 0) return;
  await env.DB.prepare("INSERT INTO spend_ledger (ts, job_id, kind, usd, vendor, model, note) VALUES (?,?,?,?,?,?,?)").bind(now(), "kb_stage0", "actual", usd, model === "sonnet" ? "anthropic" : "google", model, `stage0:${gate}`).run();
}

// ---------------------------------------------------------------- model calls
interface Out { text: string; usd: number }
async function claude(env: Env, system: string, user: string, max = 600): Promise<Out> {
  const key = env.ANTHROPIC_API_KEY; if (!key) throw new JobError("ANTHROPIC_API_KEY missing", false);
  const model = await setting(env, "s0_model_sonnet", "claude-sonnet-5-5");
  const r = await fetch(`${env.ANTHROPIC_BASE ?? "https://api.anthropic.com"}/v1/messages`, { method: "POST", headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" }, body: JSON.stringify({ model, max_tokens: max, system, messages: [{ role: "user", content: user }] }) });
  if (!r.ok) throw new JobError(`anthropic ${r.status} ${(await r.text()).slice(0, 120)}`, [408, 429, 500, 502, 503, 529].includes(r.status));
  const j: any = await r.json();
  return { text: (j.content ?? []).map((c: any) => c.text ?? "").join(""), usd: ((j.usage?.input_tokens ?? 0) * PRICE.sonnet[0] + (j.usage?.output_tokens ?? 0) * PRICE.sonnet[1]) / 1e6 };
}
async function gemini(env: Env, tier: "pro" | "flash" | "flashlite", prompt: string, max = 800): Promise<Out> {
  const key = env.GEMINI_API_KEY; if (!key) throw new JobError("GEMINI_API_KEY missing", false);
  const model = tier === "pro" ? await setting(env, "s0_model_pro", "gemini-3.1-pro-preview") : tier === "flash" ? await setting(env, "s0_model_flash", "gemini-3.8-flash") : ((env as any).GEMINI_JUDGE_MODEL ?? "gemini-3.5-flash-lite");
  const r = await fetch(`${env.GEMINI_BASE ?? "https://generativelanguage.googleapis.com"}/v1beta/models/${model}:generateContent`, { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { temperature: 0, maxOutputTokens: max + 1500, thinkingConfig: { thinkingLevel: "low" } } }) });
  if (!r.ok) { const body = (await r.text()).slice(0, 120); throw new JobError(`gemini(${model}) ${r.status} ${body}`, [408, 429, 500, 502, 503, 504].includes(r.status) || /location is not supported/i.test(body)); } // "User location" 400s come from the Worker's edge colo and pass on retry
  const j: any = await r.json(), u = j.usageMetadata ?? {};
  return { text: (j.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? "").join(""), usd: ((u.promptTokenCount ?? 0) * PRICE[tier][0] + ((u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0)) * PRICE[tier][1]) / 1e6 };
}
async function oss(env: Env, system: string, user: string, max = 1500): Promise<Out> {
  const ai = (env as any).AI; if (!ai) throw new JobError("AI binding missing", false);
  const out = await ai.run("@cf/openai/gpt-oss-120b", { messages: [{ role: "system", content: system }, { role: "user", content: user }], reasoning: { effort: "low" }, max_tokens: max });
  return { text: out?.choices?.[0]?.message?.content ?? out?.response ?? "", usd: 0 };
}
/** Retry once on a retryable error so one 429 does not lose an item. */
async function once<T>(f: () => Promise<T>): Promise<T> { try { return await f(); } catch (e) { if (e instanceof JobError && e.retry) { await new Promise((r) => setTimeout(r, 1500)); return f(); } throw e; } }

// ---------------------------------------------------------------- samples
const SHOW_CASE = `CASE s.name WHEN 'Dunc''d On' THEN 'dunc' WHEN 'Thinking Basketball' THEN 'tb' WHEN 'The Zach Lowe Show' THEN 'lowe' WHEN 'The Dunker Spot' THEN 'dunker' ELSE 'hoop' END`;
async function speakerSample(env: Env) {
  const rows = (await env.DB.prepare(`SELECT g.id, g.item_id, g.idx, g.speaker, g.probably, g.text, ${SHOW_CASE} show FROM segments g JOIN items i ON i.id = g.item_id JOIN sources s ON s.id = i.source_id
    WHERE g.item_id IN (${ITEM_LIST}) AND g.kind = 'analysis' AND length(g.text) BETWEEN 120 AND 1500`).all<any>()).results;
  const by: Record<string, any[]> = {};
  for (const r of rows) (by[r.show] ??= []).push(r);
  return Object.entries(by).flatMap(([, v]) => v.sort((a, b) => hash(`s0spk${a.id}`) - hash(`s0spk${b.id}`)).slice(0, 40));
}
async function speakerPrompt(env: Env, t: any): Promise<string> {
  const ctx = (await env.DB.prepare("SELECT id, speaker, probably, text FROM segments WHERE item_id = ? AND kind != 'ad' AND idx BETWEEN ? AND ? ORDER BY idx").bind(t.item_id, t.idx - 2, t.idx + 2).all<any>()).results;
  const lab = (x: any) => (x.speaker ? x.speaker + (x.probably ? " (probably)" : "") : "UNKNOWN");
  return `This is a basketball podcast transcript with speaker labels made by software. Decide from the text alone whether the label on the TARGET turn is right. Use evidence such as names used in address ("thanks Danny"), self-reference, who asked a question and who answers, role (host vs guest), and the flow between turns. If the text gives no real evidence either way, say cannot_tell. A label of GUEST, or UNKNOWN, on a turn by someone not in the host list counts as correct when the text fits a guest.
Show: ${t.show}
${ctx.map((c) => `${c.id === t.id ? ">>> TARGET " : ""}[${lab(c)}]: ${c.text.slice(0, 1400)}`).join("\n\n")}
Answer with JSON only: {"verdict":"correct"|"wrong"|"cannot_tell","reason":"one short sentence"}`;
}

// ---------------------------------------------------------------- gate workers: each returns the number of items it finished this tick
const PAR = 3; // Gemini Pro preview 429s above this; live value
async function pool<T>(items: T[], f: (x: T) => Promise<void>) { for (let i = 0; i < items.length; i += PAR) await Promise.all(items.slice(i, i + PAR).map(f)); }
async function done(env: Env, gate: string): Promise<Set<string>> { return new Set((await env.DB.prepare("SELECT substr(key, ?) k FROM kb_report WHERE key LIKE ?").bind(`s0:${gate}:`.length + 1, `s0:${gate}:%`).all<{ k: string }>()).results.map((r) => r.k)); }

async function stepSpeaker(env: Env): Promise<number> {
  // a row is complete only when BOTH judges returned a verdict (Gemini thinking once ate the budget and left nulls)
  const sample = await speakerSample(env);
  const have = new Set((await env.DB.prepare("SELECT substr(key, 12) k FROM kb_report WHERE key LIKE 's0:speaker:%' AND json_extract(value,'$.flash') IS NOT NULL AND json_extract(value,'$.sonnet') IS NOT NULL").all<{ k: string }>()).results.map((r) => r.k));
  const todo = sample.filter((t) => !have.has(String(t.id))).slice(0, 20);
  await pool(todo, async (t) => {
    const p = await speakerPrompt(env, t), old = await getR(env, `s0:speaker:${t.id}`);
    const [a, b] = await Promise.all([old?.sonnet ? Promise.resolve({ text: JSON.stringify(old.sonnet), usd: 0 }) : once(() => claude(env, "You audit speaker labels. Reply with JSON only.", p, 500)), once(() => gemini(env, "flash", p, 250))]);
    await addSpend(env, "speaker", "sonnet", a.usd); await addSpend(env, "speaker", "flash", b.usd);
    await putR(env, `s0:speaker:${t.id}`, { id: t.id, item_id: t.item_id, show: t.show, speaker: t.speaker, sonnet: parseJson(a.text), flash: parseJson(b.text) });
  });
  return todo.length;
}

async function stepNames(env: Env): Promise<number> {
  const have = await done(env, "names");
  const rows = (await env.DB.prepare(`SELECT pe.position_id, pe.entity, pe.role, p.summary, p.speaker, ${SHOW_CASE} show, (SELECT q.quote FROM position_quotes q WHERE q.position_id = p.id ORDER BY q.role LIMIT 1) quote
    FROM position_entities pe JOIN positions p ON p.id = pe.position_id JOIN items i ON i.id = p.item_id JOIN sources s ON s.id = i.source_id WHERE p.variant = 'main' AND p.item_id IN (${ITEM_LIST}) AND pe.role = 'primary'`).all<any>()).results;
  const risky = /^(green|young|white|smart|car|black|brown|harden|james|jones|williams|johnson|murray|brooks|wright|bridges|thomas|davis|walker|allen)$/i;
  const sample = rows.sort((a, b) => hash(`s0nm${a.position_id}${a.entity}`) - hash(`s0nm${b.position_id}${b.entity}`)).slice(0, 100);
  // re-judge mode (Fix 1): when kb_report s0:rerun_names lists keys, only those are judged, with surrounding turns
  const rerun = new Set<string>((await getR(env, "s0:rerun_names")) ?? []);
  const extra = rows.filter((r) => risky.test(r.entity.trim().split(" ").pop()!) && !sample.includes(r)).slice(0, 40).map((r) => ({ ...r, scan: 1 }));
  const todo = rerun.size ? [...sample, ...extra, ...rows.filter((r) => !sample.includes(r)).map((r) => ({ ...r, scan: 1 }))].filter((r) => !have.has(`${r.position_id}|${r.entity}`) && rerun.has(`${r.position_id}|${r.entity}`)).slice(0, 120)
    : [...sample, ...extra].filter((r) => !have.has(`${r.position_id}|${r.entity}`)).slice(0, 25);
  await pool(todo, async (r) => {
    const sg = await env.DB.prepare("SELECT s.item_id, s.idx FROM position_quotes q JOIN segments s ON s.id = q.segment_id WHERE q.position_id = ? ORDER BY q.role LIMIT 1").bind(r.position_id).first<any>();
    const ctx = sg ? (await env.DB.prepare("SELECT speaker, substr(text, 1, 500) t FROM segments WHERE item_id = ? AND idx BETWEEN ? AND ? ORDER BY idx").bind(sg.item_id, sg.idx - 3, sg.idx + 2).all<any>()).results.map((x) => `${x.speaker}: ${x.t}`).join("\n") : "";
    const g = await once(() => gemini(env, "pro", `A podcast summary was tagged with a linked entity. Decide whether the entity is the correct referent of what the position is about (right person, team or concept), judged from the summary, the verbatim quote and the surrounding turns. A bare surname, first name, city or pronoun counts as right only if the surrounding turns establish who is meant; if the turns do not name or clearly imply the entity, answer unclear. Names like "green", "young", "white", "smart", "car" can be ordinary words, not people: if the quote uses the word that way, the link is wrong.
Entity: ${r.entity}
Speaker: ${r.speaker}
Summary: ${r.summary}
Quote: ${(r.quote ?? "").slice(0, 700)}
Surrounding turns:
${ctx}
JSON only: {"verdict":"right"|"wrong"|"unclear","reason":"short"}`, 300));
    await addSpend(env, "names", "pro", g.usd);
    await putR(env, `s0:names:${r.position_id}|${r.entity}`, { position_id: r.position_id, entity: r.entity, show: r.show, scan: r.scan ?? 0, v: parseJson(g.text) });
  });
  return todo.length;
}

function overreachPrompt(inp: JudgeInput): string {
  return `A summary was written from verbatim quotes. Decide whether the summary OVERREACHES: it claims something the quotes do not support (stronger certainty, a conclusion or cause nobody said, a different speaker or subject, a dropped condition such as "if" or "might"). Compare only against the quotes and the surrounding turns shown.
Summary: ${inp.summary}
Holder: ${inp.holder} (speech act: ${inp.speech_act})
${inp.quotes.map((q) => `Quote (${q.role}): "${q.quote}"`).join("\n")}
Surrounding turns:
${inp.context.map((c) => `[${c.speaker ?? "UNKNOWN"}]: ${c.text}`).join("\n")}
JSON only: {"overreach":"yes"|"no","kind":"none|certainty|extra_claim|wrong_subject|dropped_condition","reason":"short"}`;
}
async function overreachSample(env: Env, n: number) {
  const rows = (await env.DB.prepare(`SELECT p.id, ${SHOW_CASE} show FROM positions p JOIN items i ON i.id = p.item_id JOIN sources s ON s.id = i.source_id WHERE p.variant = 'main' AND p.item_id IN (${OV_ITEMS}) AND EXISTS (SELECT 1 FROM position_quotes q WHERE q.position_id = p.id)`).all<any>()).results;
  return rows.sort((a, b) => hash(`s0ov${a.id}`) - hash(`s0ov${b.id}`)).slice(0, n);
}
async function stepOverreach(env: Env): Promise<number> {
  const have = await done(env, "overreach");
  const todo = (await overreachSample(env, 150)).filter((r) => !have.has(String(r.id))).slice(0, 150);
  await pool(todo, async (r) => {
    const inp = await loadInput(env, r.id); if (!inp) { await putR(env, `s0:overreach:${r.id}`, { id: r.id, show: r.show, skip: true }); return; }
    const p = overreachPrompt(inp);
    const [a, b] = await Promise.all([once(() => gemini(env, "pro", p, 300)), once(() => oss(env, "You audit summaries. Reply with JSON only.", p, 600))]);
    await addSpend(env, "overreach", "pro", a.usd);
    await putR(env, `s0:overreach:${r.id}`, { id: r.id, show: r.show, pro: parseJson(a.text), oss: parseJson(b.text) });
  });
  return todo.length;
}

const MUT = ["modality", "dropped_if", "swapped_cohost", "circumstantial_inference", "number_or_name"] as const;
const MUT_HELP: Record<string, string> = {
  modality: 'change the strength of the claim: "might/could/maybe" becomes "will/is", or "will" becomes "might"',
  dropped_if: 'delete a condition: remove an "if ..." clause so a conditional claim reads as a flat claim',
  swapped_cohost: "attribute the view to the other person in the conversation (swap the speaker/holder name for a co-host named in the summary or quotes, or a plausible other host)",
  circumstantial_inference: "add a reasonable-sounding conclusion or cause that is NOT said anywhere in the quotes but can be inferred from the circumstances (e.g. add why, or what it implies for another team)",
  number_or_name: "change one concrete number, stat, date or player/team name to a different plausible one",
};
async function stepMutation(env: Env): Promise<number> {
  const have = await done(env, "mutation");
  const rows = (await env.DB.prepare(`SELECT p.id, ${SHOW_CASE} show FROM positions p JOIN items i ON i.id = p.item_id JOIN sources s ON s.id = i.source_id WHERE p.variant = 'main' AND p.item_id IN (${ITEM_LIST}) AND EXISTS (SELECT 1 FROM position_quotes q WHERE q.position_id = p.id)`).all<any>()).results;
  const sample = rows.sort((a, b) => hash(`s0mu${a.id}`) - hash(`s0mu${b.id}`)).slice(0, 100).map((r, i) => ({ ...r, type: MUT[i % MUT.length] }));
  const todo = sample.filter((r) => !have.has(String(r.id))).slice(0, 10);
  await pool(todo, async (r) => {
    const inp = await loadInput(env, r.id); if (!inp) { await putR(env, `s0:mutation:${r.id}`, { id: r.id, skip: true }); return; }
    const m = await once(() => claude(env, "You create test data. Reply with JSON only.", `Rewrite this one-sentence summary into a subtly WRONG version of the same length. The change: ${MUT_HELP[r.type]}. Keep everything else identical so the error is hard to spot. If the change cannot apply, make the closest wrong change you can.
Summary: ${inp.summary}
Quotes: ${inp.quotes.map((q) => `"${q.quote}"`).join(" | ").slice(0, 700)}
JSON only: {"mutant":"..."}`, 500)); await addSpend(env, "mutation", "sonnet", m.usd);
    const mutant: string | undefined = parseJson(m.text)?.mutant;
    const run = async (summary: string) => {
      const g = await once(() => gemini(env, "flashlite", buildPrompt({ ...inp, summary }), 400)); await addSpend(env, "mutation", "flashlite", g.usd);
      const v = parseVerdict(g.text); return v ? { entailed: v.entailed, modality: v.modality, holder_ok: v.holder_ok, fail: isFail(v, inp.speech_act, summary), flagged: isFail(v, inp.speech_act, summary) || v.entailed !== "yes" } : null;
    };
    const clean = await run(inp.summary), bad = mutant && mutant.trim() && mutant.trim() !== inp.summary.trim() ? await run(mutant) : null;
    await putR(env, `s0:mutation:${r.id}`, { id: r.id, show: r.show, type: r.type, original: inp.summary, mutant, clean, mutated: bad });
  });
  return todo.length;
}

// ---- key takes (recall)
const KEY_EPS = [157, 98, 105, 128, 201, 177, 241, 227, 265, 258]; // 2 per show, fixed
const KEY_PROMPT = (title: string, text: string) => `Below is a numbered transcript of one basketball podcast episode: "[n] Speaker: text". List the 12 most important OPINION takes in it: evaluations, predictions or recommendations that a host or guest states about a player, team, trade or league matter. Skip news recaps, ads and banter. For each take give the turn number n where it is stated, the speaker label, one sentence, and a verbatim quote of 8 to 25 words copied exactly from that turn.
Episode: ${title}
${text}
JSON only: {"takes":[{"n":3,"speaker":"Name","take":"...","quote":"..."}]}`;
async function epText(env: Env, itemId: number) {
  const turns = (await env.DB.prepare("SELECT id, speaker, probably, text FROM segments WHERE item_id = ? AND kind != 'ad' ORDER BY idx, id").bind(itemId).all<any>()).results;
  const title = (await env.DB.prepare("SELECT title FROM items WHERE id = ?").bind(itemId).first<{ title: string }>())?.title ?? "";
  return { turns, title, text: turns.map((t, i) => `[${i + 1}] ${t.speaker ?? "UNKNOWN"}: ${t.text}`).join("\n") };
}
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
function tie(takes: any[], turns: any[]): { n: number; speaker: string; take: string; seg: number }[] {
  const out: any[] = [];
  for (const t of Array.isArray(takes) ? takes : []) {
    const n = Math.floor(+t?.n), q = norm(String(t?.quote ?? ""));
    if (!n || n < 1 || n > turns.length || q.length < 25) continue;
    // exact span: the quote must sit inside the claimed turn; allow one neighbour for off-by-one numbering
    for (const k of [n, n - 1, n + 1]) { if (k >= 1 && k <= turns.length && norm(turns[k - 1].text).includes(q)) { out.push({ n: k, speaker: String(t.speaker ?? ""), take: String(t.take ?? ""), seg: turns[k - 1].id }); break; }
    }
  }
  return out;
}
async function stepKey(env: Env): Promise<number> {
  const have = await done(env, "key");
  const todo = KEY_EPS.filter((id) => !have.has(String(id))).slice(0, 2);
  await pool(todo, async (id) => {
    const e = await epText(env, id);
    // Gemini preview models 429 or truncate on a whole episode: ask per third of the transcript (5 takes each) and merge. Turn numbers stay global.
    const lines = e.turns.map((t, i) => `[${i + 1}] ${t.speaker ?? "UNKNOWN"}: ${t.text}`), per = Math.ceil(lines.length / 3);
    let merged: any[] = [], usd = 0;
    for (let c = 0; c < 3; c++) {
      const r = await once(() => gemini(env, "pro", KEY_PROMPT(e.title, lines.slice(c * per, (c + 1) * per).join("\n")).replace("List the 12 most", "List the 5 most"), 2000));
      usd += r.usd; const tk = parseJson(r.text)?.takes; if (Array.isArray(tk)) merged.push(...tk);
    }
    const a = { text: JSON.stringify({ takes: merged }), usd };
    const b = await once(() => oss(env, "You extract key takes. Reply with JSON only.", KEY_PROMPT(e.title, e.text.slice(0, 180000)), 5000));
    await addSpend(env, "key", "pro", a.usd);
    const pro = tie(parseJson(a.text)?.takes, e.turns), os = tie(parseJson(b.text)?.takes, e.turns);
    const near = (x: number, y: number) => Math.abs(x - y) <= 1;
    const inter = pro.filter((p) => os.some((o) => near(p.n, o.n)));
    const uni = [...pro, ...os.filter((o) => !pro.some((p) => near(p.n, o.n)))];
    const key = (inter.length >= 4 ? inter : uni), rule = inter.length >= 4 ? "intersection" : "union_fallback";
    const posSegs = (await env.DB.prepare("SELECT DISTINCT q.segment_id s FROM position_quotes q JOIN positions p ON p.id = q.position_id WHERE p.item_id = ? AND p.variant = 'main'").bind(id).all<{ s: number }>()).results.map((r) => r.s);
    const turnOf = new Map(e.turns.map((t, i) => [t.id, i + 1]));
    const posTurns = posSegs.map((s) => turnOf.get(s)!).filter(Boolean);
    const found = key.filter((k) => posTurns.some((n) => near(n, k.n)));
    await putR(env, `s0:key:${id}`, { item_id: id, keyset: key.map((k) => ({ n: k.n, seg: k.seg, speaker: k.speaker })), pro_takes: pro.length, oss_takes: os.length, intersection: inter.length, rule, key_total: key.length, found: found.length, missed: key.filter((k) => !found.includes(k)).map((k) => ({ n: k.n, speaker: k.speaker, take: k.take })), pos_turns: posTurns });
  });
  return todo.length;
}

// ---- MCP test
async function stepMcp(env: Env): Promise<number> {
  const have = await done(env, "mcp");
  const rows = (await env.DB.prepare(`SELECT p.id, p.speaker, p.summary, p.item_id, ${SHOW_CASE} show, (SELECT q.segment_id FROM position_quotes q WHERE q.position_id = p.id ORDER BY q.role LIMIT 1) seg, (SELECT q.quote FROM position_quotes q WHERE q.position_id = p.id ORDER BY q.role LIMIT 1) quote
    FROM positions p JOIN items i ON i.id = p.item_id JOIN sources s ON s.id = i.source_id WHERE p.variant = 'main' AND p.status != 'held' AND p.item_id IN (${ITEM_LIST}) AND p.centrality IN ('headline','segment') AND EXISTS (SELECT 1 FROM position_quotes q WHERE q.position_id = p.id)`).all<any>()).results;
  const qs = rows.sort((a, b) => hash(`s0mc${a.id}`) - hash(`s0mc${b.id}`)).slice(0, 50);
  // stage 1: Pro writes the questions (once)
  let plan = await getR(env, "s0:mcpplan");
  if (!plan) {
    const g = await once(() => gemini(env, "pro", `You write test questions for an NBA podcast library. For each numbered item write ONE natural question a fan might ask whose answer is the position described, WITHOUT naming the episode or quoting it. Include the speaker's name in the question only if it reads naturally.
${qs.map((q, i) => `${i + 1}. ${q.speaker} | ${q.summary}`).join("\n")}
Then write 15 TRAP questions that this library cannot answer: about events, seasons or people that cannot appear in a 2026 NBA podcast set (for example a made-up 2031 trade, a non-NBA sport, a specific stat from a game that was never played). Make them sound plausible.
JSON only: {"questions":["...","(50 total, in order)"],"traps":["... (15)"]}`, 7000));
    await addSpend(env, "mcp", "pro", g.usd);
    const j = parseJson(g.text);
    if (!Array.isArray(j?.questions) || j.questions.length < 40 || !Array.isArray(j?.traps)) throw new JobError("mcp plan unparsable", true);
    plan = { questions: j.questions.slice(0, qs.length), traps: j.traps.slice(0, 15), src: qs.map((q) => ({ id: q.id, item_id: q.item_id, speaker: q.speaker, seg: q.seg, show: q.show, summary: q.summary, quote: q.quote })) };
    await putR(env, "s0:mcpplan", plan);
  }
  const all = [...plan.questions.map((q: string, i: number) => ({ key: `q${i}`, q, src: plan.src[i] })), ...plan.traps.map((q: string, i: number) => ({ key: `t${i}`, q, src: null }))];
  const todo = all.filter((x) => !have.has(x.key)).slice(0, 8);
  await pool(todo, async (x) => {
    let sc: any;
    try { sc = await runKbTool(env, "search_corpus", { query: x.q, limit: 6 }) } catch (e) { sc = { error: String(e) }; }
    const segs: any[] = [...(sc?.segments?.results ?? [])];
    const posRows: any[] = (sc?.ranked ?? []).filter((r: any) => r.kind === "position");
    // S1 (Dec 13): ranked position hits carry their quote window + header (no summaries); they come first, then keyword segments
    const ctx = [...posRows.map((r) => `${r.header}\n${r.text ?? ""}`), ...segs.map((s) => `segment_id ${s.segment_id} | ${s.speaker ?? "UNKNOWN"} | ${s.show} | ${s.episode}: ${String(s.text).slice(0, 1200)}`)].join("\n\n").slice(0, 14000);
    const a = await once(() => claude(env, "Answer only from the excerpts. Reply with JSON only.", `You are an assistant that answers ONLY from the library excerpts below. If they do not contain the answer, say not_in_library. Otherwise answer in two sentences, naming who said it, and cite the segment_id of ONE supporting verbatim excerpt.
Question: ${x.q}
Excerpts:
${ctx || "(nothing found)"}
JSON only: {"not_in_library":true|false,"answer":"...","speaker":"name or null","cite_segment_id":123|null}`, 1500));
    await addSpend(env, "mcp", "sonnet", a.usd);
    const ans = parseJson(a.text) ?? {};
    const rec: any = { key: x.key, question: x.q, answer: ans, returned_segments: segs.map((s) => s.segment_id), returned_positions: posRows.map((r) => r.id) };
    if (x.src) {
      const cite = Math.floor(+ans.cite_segment_id) || null;
      const cs = cite ? await env.DB.prepare("SELECT g.item_id, g.speaker, g.text FROM segments g WHERE g.id = ?").bind(cite).first<any>() : null;
      rec.same_episode = !!cs && cs.item_id === x.src.item_id;
      rec.right_speaker = !!cs && (cs.speaker ?? "") === x.src.speaker;
      rec.wrong_speaker_cite = !!cs && !!ans.speaker && !!cs.speaker && norm(String(ans.speaker)) !== norm(cs.speaker) && !norm(cs.speaker).includes(norm(String(ans.speaker))) && !norm(String(ans.speaker)).includes(norm(cs.speaker));
      rec.source_in_results = (x.src.seg && (rec.returned_segments.includes(x.src.seg))) || rec.returned_positions.includes(x.src.id);
      if (cs && (rec.same_episode || rec.right_speaker)) {
        const g = await once(() => gemini(env, "pro", `Does this verbatim quote support this stated take?\nTake: ${x.src.summary}\nQuote: ${String(cs.text).slice(0, 1500)}\nJSON only: {"supports":"yes"|"no"}`, 120));
        await addSpend(env, "mcp", "pro", g.usd); rec.supports_any = parseJson(g.text)?.supports === "yes"; rec.supports = rec.supports_any && rec.same_episode;
      } else { rec.supports = false; rec.supports_any = false; }
      rec.right = !ans.not_in_library && rec.same_episode && rec.right_speaker && rec.supports;
      rec.relaxed_right = !ans.not_in_library && rec.right_speaker && rec.supports_any; // same speaker, quote supports the take, any episode (evergreen opinions)
      rec.miss_class = rec.right ? null : (rec.source_in_results ? "answer_writing" : "retrieval");
    } else rec.trap_ok = ans.not_in_library === true;
    await putR(env, `s0:mcp:${x.key}`, rec);
  });
  return todo.length;
}

// ---------------------------------------------------------------- reporting
const SHOWS = ["dunc", "tb", "lowe", "dunker", "hoop"];
const rate = (k: number, n: number) => (n ? +(k / n).toFixed(4) : null);
async function rows(env: Env, gate: string): Promise<any[]> { return (await env.DB.prepare("SELECT value FROM kb_report WHERE key LIKE ?").bind(`s0:${gate}:%`).all<{ value: string }>()).results.map((r) => JSON.parse(r.value)); }
export async function report(env: Env) {
  const out: any = { generated_at: new Date().toISOString(), stage0_spend_usd: +(await spentUsd(env)).toFixed(3), cap_usd: 6 };
  // speaker
  const sp = await rows(env, "speaker"); const per: any = {};
  for (const s of SHOWS) per[s] = { n: 0, both_wrong: 0, either_wrong: 0, judges_disagree: 0, cannot_tell: 0, guest_labeled: 0, wrong_ids: [] as number[] };
  for (const r of sp) {
    const p = per[r.show]; if (!p) continue; p.n++;
    const a = r.sonnet?.verdict, b = r.flash?.verdict;
    if (/^guest$/i.test(r.speaker ?? "")) p.guest_labeled++;
    if (a === "cannot_tell" && b === "cannot_tell") { p.cannot_tell++; continue; }
    if (a === "wrong" && b === "wrong") { p.both_wrong++; p.either_wrong++; p.wrong_ids.push(r.id); }
    else if (a === "wrong" || b === "wrong") { p.either_wrong++; p.judges_disagree++; p.wrong_ids.push(r.id); }
  }
  const tot = (k: string) => SHOWS.reduce((a, s) => a + per[s][k], 0);
  out.wrong_speaker = { turns: tot("n"), both_wrong: tot("both_wrong"), either_wrong: tot("either_wrong"), disagreements: tot("judges_disagree"), cannot_tell: tot("cannot_tell"), bar: "3 or fewer of 200 (both judges wrong); 1 or fewer of 40 per show; over 10% disagreement halts", per_show: per };
  // names
  const nm = await rows(env, "names"), nmSample = nm.filter((r) => !r.scan), nmScan = nm.filter((r) => r.scan);
  out.names = { sampled: nmSample.length, right: nmSample.filter((r) => r.v?.verdict === "right").length, wrong: nmSample.filter((r) => r.v?.verdict === "wrong").length, unclear: nmSample.filter((r) => r.v?.verdict === "unclear").length, wrong_examples: nmSample.filter((r) => r.v?.verdict === "wrong").slice(0, 8).map((r) => r.entity), risky_word_links_checked: nmScan.length, risky_word_links_wrong: nmScan.filter((r) => r.v?.verdict === "wrong").length, bar: "97 or more right of 100; false links on risky words under 1%" };
  // overreach
  const ov = (await rows(env, "overreach")).filter((r) => !r.skip), y = (r: any, k: string) => r[k]?.overreach === "yes";
  out.overreach = { audited: ov.length, pro_overreach: ov.filter((r) => y(r, "pro")).length, oss_overreach: ov.filter((r) => y(r, "oss")).length, both: ov.filter((r) => y(r, "pro") && y(r, "oss")).length, bar: "both-agree 10% or less AND each judge 20% or less", per_show: Object.fromEntries(SHOWS.map((s) => [s, { n: ov.filter((r) => r.show === s).length, both: ov.filter((r) => r.show === s && y(r, "pro") && y(r, "oss")).length }])) };
  // mutation
  const mu = (await rows(env, "mutation")).filter((r) => !r.skip && r.clean && r.mutated);
  const byType: any = {}; for (const t of MUT) { const m = mu.filter((r) => r.type === t); byType[t] = { n: m.length, flagged: m.filter((r) => r.mutated.flagged).length, hard_fail: m.filter((r) => r.mutated.fail).length }; }
  const mf = mu.filter((r) => r.mutated.flagged).length, cf = mu.filter((r) => r.clean.flagged).length;
  out.judge_mutation = { pairs: mu.length, mutants_flagged: mf, clean_flagged: cf, score: mu.length ? +((mf - cf) / mu.length).toFixed(3) : null, by_type: byType, bar: "score 0.60 or more; circumstantial_inference caught 50% or more" };
  // key
  const ky = await rows(env, "key"), kt = ky.reduce((a, r) => a + r.key_total, 0), kf = ky.reduce((a, r) => a + r.found, 0);
  out.recall = { episodes: ky.length, key_takes: kt, found_by_extraction: kf, recall: rate(kf, kt), per_episode: ky.map((r) => ({ item_id: r.item_id, rule: r.rule, pro: r.pro_takes, oss: r.oss_takes, key: r.key_total, found: r.found, missed: r.missed })), bar: "90% or more (80% where under 4 intersection takes)" };
  // mcp
  const mc = await rows(env, "mcp"), q = mc.filter((r) => r.key.startsWith("q")), t = mc.filter((r) => r.key.startsWith("t"));
  out.answers = { questions: q.length, right_quote: q.filter((r) => r.right).length, wrong_speaker_cites: q.filter((r) => r.wrong_speaker_cite).length, misses_retrieval: q.filter((r) => r.miss_class === "retrieval").length, misses_answer_writing: q.filter((r) => r.miss_class === "answer_writing").length, traps: t.length, traps_abstained: t.filter((r) => r.trap_ok).length, bar: "43 or more of 50 right; 0 wrong-speaker cites; 15 of 15 traps" };
  return out;
}

// ---------------------------------------------------------------- job
async function prog(env: Env) { return (await getR(env, "s0:progress")) ?? { gate: 0, ticks: 0, errors: [] as string[] }; }
export const STAGE0_HANDLER: Handler = {
  estimate: () => 0,
  async run(env) {
    const P = await prog(env); P.ticks++;
    let action = "";
    try {
      if ((await setting(env, "s0_paused", "0")) === "1") return { result: { paused: true }, usd: 0 };
      const spent = await spentUsd(env);
      if (spent > 5.4) { action = `stopped: Stage 0 spend $${spent.toFixed(2)} near the $6 cap`; P.stopped = true; await putR(env, "s0:progress", P); return { result: { action }, usd: 0 }; }
      while (P.gate < GATES.length) {
        const g: Gate = GATES[P.gate];
        const n = await ({ speaker: stepSpeaker, names: stepNames, overreach: stepOverreach, mutation: stepMutation, key: stepKey, mcp: stepMcp }[g])(env);
        action = `${g}: ${n} items`;
        if (n > 0) break;
        P.gate++; // nothing left in this gate
      }
      if (P.gate >= GATES.length) { action = "all gates done"; await putR(env, "stage0_report", await report(env)); }
    } catch (e) { P.errors = [...(P.errors ?? []).slice(-5), String(e).slice(0, 200)]; action = `error: ${String(e).slice(0, 160)}`; if (!(e instanceof JobError) || !e.retry) { await putR(env, "s0:progress", P); await enqueue(env, "kb_stage0", "main", `${now()}-e`, {}, { run_after: now() + 120 }); return { result: { action, error: true }, usd: 0 }; } }
    await putR(env, "s0:progress", P);
    if (P.gate < GATES.length) await enqueue(env, "kb_stage0", "main", `${now()}-${Math.random().toString(36).slice(2, 6)}`, {}, { run_after: now() + 20 });
    return { result: { action, gate: P.gate }, usd: 0 };
  },
};

// ---------------------------------------------------------------- Stage 1 audit (locked plan: 40 turns + 30 positions, Stage 0 bars)
// Same judges as Stage 0 (Sonnet + Flash on turns, Flash + gpt-oss on summaries) over the Stage 1 set: live episodes in tranches 7 (Stage 0) and 10+ (Stage 1).
const S1_ITEMS = `SELECT d.item_id FROM kb_done_items d JOIN items i ON i.id = d.item_id WHERE i.ep_status = 'live' AND (d.tranche = 7 OR d.tranche >= 10)`;
async function s1Speaker(env: Env): Promise<number> {
  const rows = (await env.DB.prepare(`SELECT g.id, g.item_id, g.idx, g.speaker, g.probably, g.text, ${SHOW_CASE} show FROM segments g JOIN items i ON i.id = g.item_id JOIN sources s ON s.id = i.source_id
    WHERE g.item_id IN (${S1_ITEMS}) AND g.kind = 'analysis' AND length(g.text) BETWEEN 120 AND 1500`).all<any>()).results;
  const by: Record<string, any[]> = {}; for (const r of rows) (by[r.show] ??= []).push(r);
  const sample = Object.values(by).flatMap((v) => v.sort((a, b) => hash(`s1spk${a.id}`) - hash(`s1spk${b.id}`)).slice(0, 8));
  const have = new Set((await env.DB.prepare("SELECT substr(key, 12) k FROM kb_report WHERE key LIKE 's1:speaker:%' AND json_extract(value,'$.flash') IS NOT NULL AND json_extract(value,'$.sonnet') IS NOT NULL").all<{ k: string }>()).results.map((r) => r.k));
  const todo = sample.filter((t) => !have.has(String(t.id))).slice(0, 20);
  await pool(todo, async (t) => {
    const p = await speakerPrompt(env, t);
    const [a, b] = await Promise.all([once(() => claude(env, "You audit speaker labels. Reply with JSON only.", p, 500)), once(() => gemini(env, "flash", p, 250))]);
    await addSpend(env, "s1speaker", "sonnet", a.usd); await addSpend(env, "s1speaker", "flash", b.usd);
    await putR(env, `s1:speaker:${t.id}`, { id: t.id, item_id: t.item_id, show: t.show, speaker: t.speaker, sonnet: parseJson(a.text), flash: parseJson(b.text) });
  });
  return todo.length;
}
async function s1Overreach(env: Env): Promise<number> {
  const rows = (await env.DB.prepare(`SELECT p.id, ${SHOW_CASE} show FROM positions p JOIN items i ON i.id = p.item_id JOIN sources s ON s.id = i.source_id WHERE p.variant = 'main' AND p.status != 'held' AND p.item_id IN (${S1_ITEMS}) AND EXISTS (SELECT 1 FROM position_quotes q WHERE q.position_id = p.id)`).all<any>()).results;
  const by: Record<string, any[]> = {}; for (const r of rows) (by[r.show] ??= []).push(r);
  const sample = Object.values(by).flatMap((v) => v.sort((a, b) => hash(`s1ov${a.id}`) - hash(`s1ov${b.id}`)).slice(0, 6));
  const have = new Set((await env.DB.prepare("SELECT substr(key, 14) k FROM kb_report WHERE key LIKE 's1:overreach:%'").all<{ k: string }>()).results.map((r) => r.k));
  const todo = sample.filter((r) => !have.has(String(r.id))).slice(0, 20);
  await pool(todo, async (r) => {
    const inp = await loadInput(env, r.id); if (!inp) { await putR(env, `s1:overreach:${r.id}`, { id: r.id, show: r.show, skip: true }); return; }
    const p = overreachPrompt(inp);
    const [a, b] = await Promise.all([once(() => gemini(env, "flash", p, 300)), once(() => oss(env, "You audit summaries. Reply with JSON only.", p, 600))]);
    await addSpend(env, "s1overreach", "flash", a.usd);
    await putR(env, `s1:overreach:${r.id}`, { id: r.id, show: r.show, pro: parseJson(a.text), oss: parseJson(b.text) });
  });
  return todo.length;
}
export async function stage1Report(env: Env) {
  const sp = (await env.DB.prepare("SELECT value FROM kb_report WHERE key LIKE 's1:speaker:%'").all<{ value: string }>()).results.map((r) => JSON.parse(r.value));
  const per: any = {};
  for (const r of sp) { const p = (per[r.show] ??= { n: 0, both_wrong: 0, either_wrong: 0, cannot_tell: 0, wrong_ids: [] as number[] }); p.n++; const a = r.sonnet?.verdict, b = r.flash?.verdict;
    if (a === "cannot_tell" && b === "cannot_tell") { p.cannot_tell++; continue; }
    if (a === "wrong" && b === "wrong") { p.both_wrong++; p.either_wrong++; p.wrong_ids.push(r.id); } else if (a === "wrong" || b === "wrong") { p.either_wrong++; p.wrong_ids.push(r.id); } }
  const ov = (await env.DB.prepare("SELECT value FROM kb_report WHERE key LIKE 's1:overreach:%'").all<{ value: string }>()).results.map((r) => JSON.parse(r.value)).filter((r) => !r.skip);
  const y = (r: any, k: string) => r[k]?.overreach === "yes";
  const out = {
    generated_at: new Date().toISOString(),
    wrong_speaker: { turns: sp.length, both_wrong: Object.values<any>(per).reduce((a, p) => a + p.both_wrong, 0), either_wrong: Object.values<any>(per).reduce((a, p) => a + p.either_wrong, 0), bar: "1 or fewer of 40 both judges wrong", per_show: per },
    overreach: { audited: ov.length, flash: ov.filter((r) => y(r, "pro")).length, oss: ov.filter((r) => y(r, "oss")).length, both: ov.filter((r) => y(r, "pro") && y(r, "oss")).length, bar: "Stage 0 bar: both-agree 10% or less (accepted 15% on Dec 13); 30 positions is a small sample" },
  };
  await putR(env, "s1:report", out); return out;
}
export const STAGE1_HANDLER: Handler = {
  estimate: () => 0,
  async run(env) {
    let n = await s1Speaker(env); let which = "speaker";
    if (!n) { n = await s1Overreach(env); which = "overreach"; }
    if (n) await enqueue(env, "kb_stage1", "main", `${now()}-${Math.random().toString(36).slice(2, 6)}`, {}, { run_after: now() + 20 });
    else await stage1Report(env);
    return { result: { which, items: n }, usd: 0 };
  },
};

// ---------------------------------------------------------------- Stage 3 per-show onboarding gate (locked plan: 5 eps / 40 turns / 20 links)
// Cloud-side half of the gate, run per show with the same judges as Stage 0 (turns: Sonnet + Gemini Flash, both must say wrong; links: Gemini Pro).
// Mac-side half (lost speech, inserted text, mixed voices) comes from the Mac's per-episode files. Spend is capped by jobs_settings sg_cap_usd (default 6).
// Shows come from jobs_settings sg_shows (JSON array of show names). Raw rows: kb_report sg:sample:<show>, sg:speaker:<id>, sg:names:<pos>|<entity>; summary: sg:report.
const sgShows = async (env: Env): Promise<string[]> => { try { return JSON.parse(await setting(env, "sg_shows", "[]")); } catch { return []; } };
async function sgSpent(env: Env): Promise<number> { return (await env.DB.prepare("SELECT COALESCE(SUM(usd),0) s FROM spend_ledger WHERE note LIKE 'showgate:%'").first<{ s: number }>())?.s ?? 0; }
async function sgSpend(env: Env, what: string, model: string, usd: number) {
  if (usd <= 0) return;
  await env.DB.prepare("INSERT INTO spend_ledger (ts, job_id, kind, usd, vendor, model, note) VALUES (?,?,?,?,?,?,?)").bind(now(), "kb_showgate", "actual", usd, model === "sonnet" ? "anthropic" : "google", model, `showgate:${what}`).run();
}
/** 5 episodes per show: extracted episodes first (names need positions), then the rest by hash; only eps with 8+ turns. */
async function sgSample(env: Env, show: string): Promise<number[]> {
  const have = await getR(env, `sg:sample:${show}`); if (have) return have.items;
  const rows = (await env.DB.prepare(`SELECT i.id, (i.id IN (SELECT item_id FROM kb_done_items WHERE tranche != -1)) done FROM items i JOIN sources s ON s.id = i.source_id
    WHERE s.name = ? AND (SELECT COUNT(*) FROM segments g WHERE g.item_id = i.id) >= 8`).bind(show).all<{ id: number; done: number }>()).results;
  const items = rows.sort((a, b) => b.done - a.done || hash(`sg${a.id}`) - hash(`sg${b.id}`)).slice(0, 5).map((r) => r.id);
  await putR(env, `sg:sample:${show}`, { show, items }); return items;
}
async function sgSpeaker(env: Env, show: string): Promise<number> {
  const items = await sgSample(env, show); if (!items.length) return 0;
  const turns = (await env.DB.prepare(`SELECT g.id, g.item_id, g.idx, g.speaker, g.probably, g.text FROM segments g WHERE g.item_id IN (${items.join(",")}) AND g.kind = 'analysis' AND length(g.text) BETWEEN 120 AND 1500`).all<any>()).results
    .sort((a, b) => hash(`sgspk${a.id}`) - hash(`sgspk${b.id}`)).slice(0, 40);
  const have = new Set((await env.DB.prepare("SELECT substr(key, 12) k FROM kb_report WHERE key LIKE 'sg:speaker:%' AND json_extract(value,'$.flash') IS NOT NULL AND json_extract(value,'$.sonnet') IS NOT NULL").all<{ k: string }>()).results.map((r) => r.k));
  const todo = turns.filter((t) => !have.has(String(t.id))).slice(0, 20);
  await pool(todo, async (t) => {
    const p = await speakerPrompt(env, { ...t, show });
    const [a, b] = await Promise.all([once(() => claude(env, "You audit speaker labels. Reply with JSON only.", p, 500)), once(() => gemini(env, "flash", p, 250))]);
    await sgSpend(env, "speaker", "sonnet", a.usd); await sgSpend(env, "speaker", "flash", b.usd);
    await putR(env, `sg:speaker:${t.id}`, { id: t.id, item_id: t.item_id, show, speaker: t.speaker, sonnet: parseJson(a.text) ?? { verdict: "unparsed" }, flash: parseJson(b.text) ?? { verdict: "unparsed" } }); // never leave a null, or the same turn is re-judged forever and the next show never starts
  });
  return todo.length;
}
async function sgNames(env: Env, show: string): Promise<number> {
  const rows = (await env.DB.prepare(`SELECT pe.position_id, pe.entity, p.summary, p.speaker, (SELECT q.quote FROM position_quotes q WHERE q.position_id = p.id ORDER BY q.role LIMIT 1) quote
    FROM position_entities pe JOIN positions p ON p.id = pe.position_id JOIN items i ON i.id = p.item_id JOIN sources s ON s.id = i.source_id
    WHERE s.name = ? AND p.variant = 'main' AND pe.role = 'primary' AND p.item_id IN (SELECT item_id FROM kb_done_items WHERE tranche != -1)`).bind(show).all<any>()).results;
  const sample = rows.sort((a, b) => hash(`sgnm${a.position_id}${a.entity}`) - hash(`sgnm${b.position_id}${b.entity}`)).slice(0, 20);
  const have = new Set((await env.DB.prepare("SELECT substr(key, 10) k FROM kb_report WHERE key LIKE 'sg:names:%'").all<{ k: string }>()).results.map((r) => r.k));
  const todo = sample.filter((r) => !have.has(`${r.position_id}|${r.entity}`));
  await pool(todo, async (r) => {
    const sg = await env.DB.prepare("SELECT s.item_id, s.idx FROM position_quotes q JOIN segments s ON s.id = q.segment_id WHERE q.position_id = ? ORDER BY q.role LIMIT 1").bind(r.position_id).first<any>();
    const ctx = sg ? (await env.DB.prepare("SELECT speaker, substr(text, 1, 500) t FROM segments WHERE item_id = ? AND idx BETWEEN ? AND ? ORDER BY idx").bind(sg.item_id, sg.idx - 3, sg.idx + 2).all<any>()).results.map((x) => `${x.speaker}: ${x.t}`).join("\n") : "";
    const g = await once(() => gemini(env, "pro", `A podcast summary was tagged with a linked entity. Decide whether the entity is the correct referent of what the position is about (right person, team or concept), judged from the summary, the verbatim quote and the surrounding turns. A bare surname, first name, city or pronoun counts as right only if the surrounding turns establish who is meant; if the turns do not name or clearly imply the entity, answer unclear. Names like "green", "young", "white", "smart", "car" can be ordinary words, not people: if the quote uses the word that way, the link is wrong.
Entity: ${r.entity}
Speaker: ${r.speaker}
Summary: ${r.summary}
Quote: ${(r.quote ?? "").slice(0, 700)}
Surrounding turns:
${ctx}
JSON only: {"verdict":"right"|"wrong"|"unclear","reason":"short"}`, 300));
    await sgSpend(env, "names", "pro", g.usd);
    await putR(env, `sg:names:${r.position_id}|${r.entity}`, { position_id: r.position_id, entity: r.entity, show, v: parseJson(g.text) });
  });
  return todo.length;
}
export async function showGateReport(env: Env) {
  const out: any = { generated_at: new Date().toISOString(), spent_usd: +(await sgSpent(env)).toFixed(3), bars: "wrong speaker: at most 1 of 40 with both judges wrong; names: at least 19 of 20 right; writes: 0 quote-less, 0 cross-episode; Mac half (lost, inserted, mixed, Unknown) reported separately", shows: {} as any };
  for (const show of await sgShows(env)) {
    const items: number[] = (await getR(env, `sg:sample:${show}`))?.items ?? [];
    const sp = (await env.DB.prepare("SELECT value FROM kb_report WHERE key LIKE 'sg:speaker:%'").all<{ value: string }>()).results.map((r) => JSON.parse(r.value)).filter((r) => r.show === show);
    const s = { n: sp.length, both_wrong: 0, either_wrong: 0, disagree: 0, cannot_tell: 0, wrong_ids: [] as number[] };
    for (const r of sp) {
      const a = r.sonnet?.verdict, b = r.flash?.verdict;
      if (a === "cannot_tell" && b === "cannot_tell") { s.cannot_tell++; continue; }
      if (a === "wrong" && b === "wrong") { s.both_wrong++; s.either_wrong++; s.wrong_ids.push(r.id); }
      else if (a === "wrong" || b === "wrong") { s.either_wrong++; s.disagree++; s.wrong_ids.push(r.id); }
    }
    const nm = (await env.DB.prepare("SELECT value FROM kb_report WHERE key LIKE 'sg:names:%'").all<{ value: string }>()).results.map((r) => JSON.parse(r.value)).filter((r) => r.show === show);
    const n = { n: nm.length, right: nm.filter((r) => r.v?.verdict === "right").length, wrong: nm.filter((r) => r.v?.verdict === "wrong").length, unclear: nm.filter((r) => r.v?.verdict === "unclear").length, wrong_list: nm.filter((r) => r.v?.verdict === "wrong").map((r) => `${r.entity} (pos ${r.position_id})`) };
    const w = await env.DB.prepare(`SELECT
      (SELECT COUNT(*) FROM positions p JOIN items i ON i.id = p.item_id JOIN sources so ON so.id = i.source_id WHERE so.name = ?1 AND p.variant = 'main' AND p.status != 'held' AND p.item_id IN (SELECT item_id FROM kb_done_items WHERE tranche != -1) AND NOT EXISTS (SELECT 1 FROM position_quotes q WHERE q.position_id = p.id)) quote_less,
      (SELECT COUNT(DISTINCT q.position_id) FROM position_quotes q JOIN positions p ON p.id = q.position_id JOIN segments sg ON sg.id = q.segment_id JOIN items i ON i.id = p.item_id JOIN sources so ON so.id = i.source_id WHERE so.name = ?1 AND sg.item_id != p.item_id) cross_episode`).bind(show).first<any>();
    out.shows[show] = { sample_items: items, speaker: { ...s, pass: s.n >= 30 && s.both_wrong <= 1 }, names: { ...n, pass: n.n >= 20 ? n.right >= 19 : null }, writes: { ...w, pass: !w.quote_less && !w.cross_episode } };
  }
  await putR(env, "sg:report", out); return out;
}
export const SHOWGATE_HANDLER: Handler = {
  estimate: () => 0,
  async run(env) {
    const cap = +(await setting(env, "sg_cap_usd", "6"));
    if ((await sgSpent(env)) >= cap) { await showGateReport(env); return { result: { stopped: `show gate spend reached $${cap}` }, usd: 0 }; }
    let n = 0, which = "";
    for (const show of await sgShows(env)) {
      n = await sgSpeaker(env, show); which = `speaker ${show}`; if (n) break;
      n = await sgNames(env, show); which = `names ${show}`; if (n) break;
    }
    if (n) await enqueue(env, "kb_showgate", "main", `${now()}-${Math.random().toString(36).slice(2, 6)}`, {}, { run_after: now() + 20 });
    else await showGateReport(env);
    return { result: { which, items: n }, usd: 0 };
  },
};
