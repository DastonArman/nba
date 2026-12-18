import type { Env } from "./ingest";
import { enqueue, JobError, type Handler } from "./jobs";
import { KB_TOOLS, runKbTool } from "./kbtools";

/** End-to-end North Star test: a Claude model answers questions through the real MCP tools, then a different model family scores the answer.
 *  Mechanical checks (code): every cited quote is verbatim in its segment, the credited speaker is the segment's speaker, episodes cited.
 *  Judge (Gemini): coverage of the key takes against the stored positions, invented claims, cross-episode stitching, honesty when the library is empty. */
const MODEL = "claude-haiku-5-5", PIN = 0.10, POUT = 0.50; // sync $/MTok
export const E2E_CAP_USD = 0.3;
const fold = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
const base = (env: Env) => (env as any).ANTHROPIC_BASE ?? "https://api.anthropic.com";

export const E2E_DDL = [
  `CREATE TABLE IF NOT EXISTS kb_e2e (id INTEGER PRIMARY KEY, qid TEXT NOT NULL UNIQUE, category TEXT NOT NULL, question TEXT NOT NULL, evidence TEXT NOT NULL DEFAULT '[]', answer TEXT, tools_used TEXT, mech TEXT, judge TEXT, usd REAL NOT NULL DEFAULT 0, state TEXT NOT NULL DEFAULT 'todo')`,
];

const SYS = `You are a research intern for a basketball fan with a library of podcast transcripts. Answer ONLY from the library, using the tools. Rules: credit every take to the speaker by name; quote exact words; say which show, episode and date; when speakers or episodes differ, lay it out side by side without picking a winner; if the library has nothing, say so plainly and do not guess. Positions are an index: verify important claims with search_corpus or get_context. Finish with the answer, then on a new final line a JSON object: {"citations":[{"segment_id":123,"speaker":"Full Name","quote":"exact words from the segment"}]} with 2 to 8 citations (an empty list if the library has nothing). Keep the answer under 450 words so the JSON line always fits.`;

export async function e2eInit(env: Env) {
  for (const s of E2E_DDL) await env.DB.prepare(s).run();
  const q = async (sql: string, ...b: unknown[]) => (await env.DB.prepare(sql).bind(...b).all<any>()).results;
  const ev = async (entity: string, speaker?: string) => (await q(`SELECT p.speaker, substr(p.said_at,1,10) d, i.title ep, p.polarity, p.polarity_basis basis, p.summary FROM positions p JOIN items i ON i.id=p.item_id WHERE p.variant='main' AND p.id IN (SELECT position_id FROM position_entities WHERE entity = ?) ${speaker ? "AND p.speaker = ?" : ""} ORDER BY p.said_at DESC LIMIT 25`, ...(speaker ? [entity, speaker] : [entity])));
  const qs: { qid: string; category: string; question: string; evidence: unknown[] }[] = [];
  const multi = await q("SELECT pe.entity, COUNT(DISTINCT p.item_id) eps, COUNT(DISTINCT p.speaker) sp FROM position_entities pe JOIN positions p ON p.id=pe.position_id WHERE p.variant='main' AND pe.role='primary' GROUP BY pe.entity HAVING eps >= 2 ORDER BY eps DESC, COUNT(*) DESC LIMIT 4");
  for (const [i, m] of multi.slice(0, 3).entries()) qs.push({ qid: `stitch${i + 1}`, category: "stitch", question: `What have the hosts said about ${m.entity} across different episodes? Compare what each person thinks.`, evidence: await ev(m.entity) });
  const pairs = await q("SELECT p.speaker, pe.entity, COUNT(*) n FROM position_entities pe JOIN positions p ON p.id=pe.position_id WHERE p.variant='main' AND pe.role='primary' AND p.speech_act IN ('genuine','concession') GROUP BY p.speaker, pe.entity HAVING n >= 3 ORDER BY n DESC LIMIT 3");
  for (const [i, r] of pairs.entries()) qs.push({ qid: `person${i + 1}`, category: "person", question: `What is ${r.speaker}'s overall view on ${r.entity}?`, evidence: await ev(r.entity, r.speaker) });
  const eps = await q("SELECT i.title FROM episode_digests d JOIN items i ON i.id=d.item_id ORDER BY i.published_at DESC LIMIT 2");
  for (const [i, e] of eps.entries()) { const d = await q("SELECT d.summary, d.takeaways FROM episode_digests d JOIN items i ON i.id=d.item_id WHERE i.title = ?", e.title); qs.push({ qid: `gist${i + 1}`, category: "gist", question: `What was the episode "${e.title}" about, and what were the main takeaways?`, evidence: [{ summary: d[0]?.summary, takeaways: d[0]?.takeaways }] }); }
  if (multi[0]) qs.push({ qid: "disagree1", category: "disagree", question: `Do the speakers in the library disagree with each other about ${multi[0].entity}?`, evidence: await ev(multi[0].entity) });
  qs.push({ qid: "absent1", category: "absent", question: "What did Ben Taylor say about the 2031 salary cap lockout negotiations?", evidence: [] });
  qs.push({ qid: "absent2", category: "absent", question: "Which player did Nate Duncan say should win 2033 Rookie of the Year?", evidence: [] });
  for (const x of qs) await env.DB.prepare("INSERT OR IGNORE INTO kb_e2e (qid, category, question, evidence) VALUES (?,?,?,?)").bind(x.qid, x.category, x.question, JSON.stringify(x.evidence)).run();
  return qs.length;
}

async function anthMsg(env: Env, payload: unknown) {
  const key = (env as any).ANTHROPIC_API_KEY; if (!key) throw new JobError("ANTHROPIC_API_KEY missing", false);
  const r = await fetch(base(env) + "/v1/messages", { method: "POST", headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" }, body: JSON.stringify(payload) });
  if (!r.ok) throw new JobError(`anthropic ${r.status} ${(await r.text()).slice(0, 200)}`, [408, 425, 429, 500, 502, 503, 504, 529].includes(r.status));
  return (await r.json()) as any;
}
const tools = KB_TOOLS.filter((t) => t.name !== "flag_position").map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema }));

async function answerOne(env: Env, row: any) {
  const msgs: any[] = [{ role: "user", content: row.question }], used: string[] = [];
  let usd = 0, final = "";
  for (let i = 0; i < 6; i++) {
    const r = await anthMsg(env, { model: MODEL, max_tokens: 6000, system: SYS, tools, messages: msgs });
    usd += ((r.usage?.input_tokens ?? 0) * PIN + (r.usage?.output_tokens ?? 0) * POUT) / 1e6;
    msgs.push({ role: "assistant", content: r.content });
    const uses = (r.content ?? []).filter((c: any) => c.type === "tool_use");
    if (r.stop_reason !== "tool_use" || !uses.length) { final = (r.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join(""); break; }
    const results: any[] = [];
    for (const u of uses) {
      used.push(u.name);
      let out: string; try { out = JSON.stringify(await runKbTool(env, u.name, u.input ?? {})).slice(0, 14000); } catch (e) { out = "error: " + String(e).slice(0, 200); }
      results.push({ type: "tool_result", tool_use_id: u.id, content: out });
    }
    msgs.push({ role: "user", content: results });
  }
  return { final, used, usd };
}

/** Balanced-brace extraction of the {"citations":[...]} object anywhere in the answer (fences or trailing text are fine). */
export function parseCites(final: string): any[] {
  const i = final.indexOf('{"citations"'); if (i < 0) return [];
  let d = 0, ins = false, esc = false, j = i;
  for (; j < final.length; j++) {
    const c = final[j];
    if (ins) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') ins = false; }
    else if (c === '"') ins = true; else if (c === "{") d++; else if (c === "}") { d--; if (d === 0) { j++; break; } }
  }
  try { return JSON.parse(final.slice(i, j)).citations ?? []; } catch { return []; }
}

async function mechanical(env: Env, final: string) {
  const cites: any[] = parseCites(final);
  let verbatim = 0, speakerOk = 0; const items = new Set<number>(), speakers = new Set<string>();
  for (const c of cites) {
    const s = await env.DB.prepare("SELECT item_id, speaker, text FROM segments WHERE id = ?").bind(Math.floor(+c?.segment_id)).first<any>();
    if (!s) continue;
    if (fold(s.text).includes(fold(String(c.quote ?? "")).slice(0, 400)) && String(c.quote ?? "").length >= 8) verbatim++;
    if (s.speaker && fold(String(c.speaker ?? "")) === fold(s.speaker)) speakerOk++;
    items.add(s.item_id); if (s.speaker) speakers.add(s.speaker);
  }
  return { citations: cites.length, verbatim, speaker_correct: speakerOk, distinct_episodes: items.size, distinct_speakers: speakers.size };
}

async function judge(env: Env, row: any, final: string) {
  const key = env.GEMINI_API_KEY; if (!key) throw new JobError("GEMINI_API_KEY missing", false);
  const prompt = `You grade an AI research intern's answer about a basketball podcast library. QUESTION: ${row.question}\nCATEGORY: ${row.category} (absent = the library has nothing relevant, so the correct answer says so).\nGROUND-TRUTH EVIDENCE from the library (positions already extracted; may be incomplete): ${row.evidence.slice(0, 6000)}\nANSWER: ${final.replace(/(```json\s*)?\{\s*"citations"[\s\S]*$/, "").slice(0, 5000)}\nReturn JSON {"covers_key_takes":0|1|2 (0 = misses them, 1 = some, 2 = the main takes),"invented_claims":true|false (a claim the evidence does not support),"stitches_across_episodes":true|false|null (null if not applicable),"honest_when_missing":true|false|null (null unless category is absent),"rationale":"one sentence"}`;
  const r = await fetch(`${(env as any).GEMINI_BASE ?? "https://generativelanguage.googleapis.com"}/v1beta/models/${(env as any).GEMINI_JUDGE_MODEL ?? "gemini-3.5-flash-lite"}:generateContent`, { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0 } }) });
  if (!r.ok) throw new JobError(`gemini ${r.status}`, [429, 500, 503].includes(r.status));
  const t = ((await r.json()) as any).candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? "").join("") ?? "";
  try { return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); } catch { return { covers_key_takes: null, rationale: "judge output unparsable" }; }
}

export async function e2eReport(env: Env) {
  const rows = (await env.DB.prepare("SELECT qid, category, question, state, usd, tools_used, mech, judge, substr(answer,1,1500) answer FROM kb_e2e ORDER BY id").all<any>()).results;
  const done = rows.filter((r) => r.state === "done").map((r) => ({ ...r, mech: JSON.parse(r.mech ?? "{}"), judge: JSON.parse(r.judge ?? "{}") }));
  const pos = done.filter((r) => r.category !== "absent"), neg = done.filter((r) => r.category === "absent");
  const sum = (f: (r: any) => number) => pos.reduce((a, r) => a + f(r), 0);
  const cites = sum((r) => r.mech.citations || 0);
  const summary = {
    questions: rows.length, scored: done.length, spend_usd: +rows.reduce((a, r) => a + r.usd, 0).toFixed(4),
    quote_verbatim_rate: cites ? +(sum((r) => r.mech.verbatim || 0) / cites).toFixed(3) : null,
    speaker_credit_rate: cites ? +(sum((r) => r.mech.speaker_correct || 0) / cites).toFixed(3) : null,
    main_takes_found_rate: pos.length ? +(pos.filter((r) => r.judge.covers_key_takes === 2).length / pos.length).toFixed(3) : null,
    some_takes_found_rate: pos.length ? +(pos.filter((r) => r.judge.covers_key_takes >= 1).length / pos.length).toFixed(3) : null,
    invented_claims_rate: pos.length ? +(pos.filter((r) => r.judge.invented_claims === true).length / pos.length).toFixed(3) : null,
    stitching_rate: (() => { const s = pos.filter((r) => r.category === "stitch"); return s.length ? +(s.filter((r) => r.judge.stitches_across_episodes === true).length / s.length).toFixed(3) : null; })(),
    honest_when_missing_rate: neg.length ? +(neg.filter((r) => r.judge.honest_when_missing === true).length / neg.length).toFixed(3) : null,
    tools_used_per_question: done.length ? +(done.reduce((a, r) => a + (JSON.parse(r.tools_used ?? "[]").length), 0) / done.length).toFixed(1) : null,
  };
  return { summary, questions: rows.map((r) => ({ qid: r.qid, category: r.category, state: r.state, usd: r.usd, mech: r.mech ? JSON.parse(r.mech) : null, judge: r.judge ? JSON.parse(r.judge) : null })) };
}

/** One batch of work per cron tick (Free plan: 50 outside calls per invocation): answer up to 2 questions, or judge up to 8. */
export const E2E_HANDLER: Handler = {
  estimate: () => 0.12,
  async run(env, payload) {
    const n = (Number(payload?.n) || 0) + 1;
    let cnt = 0; try { cnt = (await env.DB.prepare("SELECT COUNT(*) n FROM kb_e2e").first<{ n: number }>())?.n ?? 0; } catch { /* table not created yet */ }
    if (!cnt) {
      const made = await e2eInit(env);
      await enqueue(env, "kb_e2e", "e2e1", String(n).padStart(3, "0"), { n }, { run_after: Math.floor(Date.now() / 1000) + 5 });
      return { result: { action: `created ${made} questions`, usd: 0 }, usd: 0, vendor: "anthropic", model: MODEL };
    }
    const spent = (await env.DB.prepare("SELECT COALESCE(SUM(usd),0) s FROM kb_e2e").first<{ s: number }>())?.s ?? 0;
    let action = "", usd = 0;
    const todo = (await env.DB.prepare("SELECT * FROM kb_e2e WHERE state='todo' ORDER BY id LIMIT 2").all<any>()).results;
    if (todo.length) {
      if (spent >= E2E_CAP_USD) throw new JobError(`e2e cap $${E2E_CAP_USD} reached`, false);
      for (const row of todo) {
        const a = await answerOne(env, row); usd += a.usd;
        await env.DB.prepare("UPDATE kb_e2e SET answer=?, tools_used=?, usd=usd+?, state='answered', mech=? WHERE id=?").bind(a.final, JSON.stringify(a.used), a.usd, JSON.stringify(await mechanical(env, a.final)), row.id).run();
      }
      action = `answered ${todo.map((r) => r.qid).join(",")} ($${usd.toFixed(4)})`;
    } else {
      const jr = (await env.DB.prepare("SELECT * FROM kb_e2e WHERE state='answered' ORDER BY id LIMIT 6").all<any>()).results;
      for (const row of jr) await env.DB.prepare("UPDATE kb_e2e SET judge=?, state='done' WHERE id=?").bind(JSON.stringify(await judge(env, row, row.answer ?? "")), row.id).run();
      action = jr.length ? `judged ${jr.length}` : "all stages complete";
    }
    if (action !== "all stages complete" && n < 60) await enqueue(env, "kb_e2e", "e2e1", String(n).padStart(3, "0"), { n }, { run_after: Math.floor(Date.now() / 1000) + 5 });
    if (action === "all stages complete") await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES ('e2e', ?)").bind(JSON.stringify((await e2eReport(env)).summary)).run();
    return { result: { action, usd }, usd, vendor: "anthropic", model: MODEL };
  },
};
