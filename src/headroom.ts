// Headroom check (Dec 27 2026, his card): how many must-know points could a Deep answer have made that it didn't?
// For one saved Deep run this lists the points the whole pool Deep found supports (plus a few hand-picked extra searches), read in batches
// by a model that is not the writer, and notes whether each point's evidence was inside the writer's 30. Result: kb_report key headroom:<run id>.
// Run it by setting jobs_settings headroom_job to {"run":<chat_runs id>,"facets":["extra search", ...]}; the every-minute job takes it.
import type { Env } from "./ingest";
import { getSetting, setSetting } from "./jobs";
import { callHaiku } from "./livepre";
import { researchFor, today } from "./answerrun";

export const BATCH = 50, MAX_USD = 0.15;
export interface Point { id: string; point: string; vital: boolean; ids: number[] }
export interface Row { id: number; text: string; speaker: string | null; date: string; show: string }

export const SCHEMA = { type: "object", additionalProperties: false, required: ["points"], properties: { points: { type: "array", items: { type: "object", additionalProperties: false, required: ["id", "point", "vital", "ids"], properties: { id: { type: "string" }, point: { type: "string" }, vital: { type: "boolean" }, ids: { type: "array", items: { type: "integer" } } } } } } };

export const SYSTEM = `You list the must-know points that a library of NBA podcast and newsletter passages supports for one question. You read the passages in batches and keep a running list.
A point is one atomic claim a fan asking this question would want to know: a fact, a view with its reason, or a disagreement. Not trivia, not a tangent, not a quote.
Each batch: add points that batch supports, add passage ids to points it also supports, merge duplicates, and never drop a point. Return the whole updated list, at most 40 points. Each point lists up to 5 supporting passage ids, using only ids shown in the batches so far.
vital = true only if leaving the point out would leave an answer to this question meaningfully incomplete. Most points are not vital.
Do not invent points: fewer is fine, and adding nothing for a batch is fine. Never use anything that is not in the passages. Newer passages beat older ones on records, injuries and standings.`;

/** Same order every time for one seed, so a rerun reads the same batches. */
export function shuffled<T>(xs: T[], seed = 7): T[] {
  const a = [...xs]; let s = seed;
  for (let i = a.length - 1; i > 0; i--) { s = (s * 1664525 + 1013904223) >>> 0; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const batchesOf = <T>(xs: T[], n = BATCH): T[][] => { const o: T[][] = []; for (let i = 0; i < xs.length; i += n) o.push(xs.slice(i, i + n)); return o; };

/** Keeps the list tidy: ids the reader has not been shown are dropped, at most 5 ids a point, at most 40 points, vital ones first. */
export function tidy(points: any, shown: Set<number>): Point[] {
  const out: Point[] = [], seen = new Set<string>();
  for (const p of Array.isArray(points) ? points : []) {
    const text = String(p?.point ?? "").replace(/\s+/g, " ").trim(), key = text.toLowerCase();
    const ids = [...new Set<number>((Array.isArray(p?.ids) ? p.ids : []).map(Number).filter((n: number) => shown.has(n)))].slice(0, 5);
    if (!text || !ids.length || seen.has(key)) continue; seen.add(key);
    out.push({ id: String(p?.id ?? `p${out.length + 1}`), point: text.slice(0, 300), vital: p?.vital === true, ids });
  }
  return out.sort((a, b) => Number(b.vital) - Number(a.vital)).slice(0, 40);
}

/** Where a point's evidence sits: any supporting passage inside the writer's 30 counts as inside. */
export function placeOf(p: Point, picked: Set<number>, pool: Set<number>): "in30" | "pool" | "manual" {
  if (p.ids.some((i) => picked.has(i))) return "in30";
  return p.ids.some((i) => pool.has(i)) ? "pool" : "manual";
}

const line = (r: Row) => `[${r.id}] ${r.speaker ?? "?"}, ${r.show}, ${r.date}: ${r.text.replace(/\s+/g, " ").slice(0, 1400)}`;

export async function readPool(question: string, rows: Row[], read: (user: string) => Promise<{ data: any; usd: number }>, capUsd = MAX_USD): Promise<{ points: Point[]; usd: number; batches: number; stoppedEarly: boolean }> {
  let points: Point[] = [], usd = 0, n = 0; const shown = new Set<number>();
  for (const b of batchesOf(shuffled(rows))) {
    if (usd >= capUsd) return { points, usd, batches: n, stoppedEarly: true };
    b.forEach((r) => shown.add(r.id));
    const user = `Today is ${today()}.\nQuestion: ${question}\nCurrent list:\n${points.length ? points.map((p) => JSON.stringify({ id: p.id, point: p.point, vital: p.vital, ids: p.ids })).join("\n") : "(empty)"}\nNew batch of passages:\n${b.map(line).join("\n")}`;
    const r = await read(user); usd += r.usd; n++;
    points = tidy(r.data?.points, shown);
  }
  return { points, usd, batches: n, stoppedEarly: false };
}

async function rowsOf(env: Env, ids: number[]): Promise<Row[]> {
  const out: Row[] = [];
  for (let i = 0; i < ids.length; i += 80) out.push(...(await env.DB.prepare("SELECT sg.id, sg.text, sg.speaker, substr(i.published_at,1,10) date, s.name show FROM segments sg JOIN items i ON i.id = sg.item_id JOIN sources s ON s.id = i.source_id WHERE sg.id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(ids.slice(i, i + 80))).all<Row>()).results);
  return out;
}

/** Cron hook. Takes the job, then reads one saved Deep run's pool. Costs well under MAX_USD (Haiku reads, no writer). */
export async function headroomTick(env: Env): Promise<void> {
  const raw = await getSetting(env, "headroom_job");
  if (!raw || raw === "0") return;
  await setSetting(env, "headroom_job", "0");
  const job = JSON.parse(raw) as { run: number; facets?: string[] };
  const run = await env.DB.prepare("SELECT question, trace FROM chat_runs WHERE id = ?").bind(job.run).first<{ question: string; trace: string }>();
  if (!run) throw new Error("headroom: no such run");
  const t = JSON.parse(run.trace) as any[], question = run.question.replace(/^\[selftest\] /, "");
  const poolIds = [...new Set<number>((t.find((s) => s.step === "research")?.segs ?? []).map((x: any) => Number(x[0])))];
  const picked = new Set<number>((t.find((s) => s.step === "write")?.picked ?? []).map(Number));
  const manual: number[] = [];
  if (job.facets?.length) {
    const plan = t.find((s) => s.step === "plan")?.plan;
    const extra = await researchFor(env, { ...plan, queries: job.facets, keep: undefined, deep: true }, question);
    for (const p of extra.passages) if (!poolIds.includes(p.seg) && !manual.includes(p.seg)) manual.push(p.seg);
  }
  const rows = await rowsOf(env, [...poolIds, ...manual]);
  const r = await readPool(question, rows, (user) => callHaiku(env, SYSTEM, user, SCHEMA));
  const pool = new Set(poolIds);
  const points = r.points.map((p) => ({ ...p, at: placeOf(p, picked, pool) }));
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(`headroom:${job.run}`, JSON.stringify({ at: new Date().toISOString(), question, run: job.run, pool: poolIds.length, manual: manual.length, picked: [...picked], batches: r.batches, usd: r.usd, stoppedEarly: r.stoppedEarly, points })).run();
}

// Judge for the Deep writer test (Dec 27 2026): scores saved answers against one question's point list (kb_report headroom:<run>), blind to which writer made them.
export const JUDGE_SCHEMA = { type: "object", additionalProperties: false, required: ["points", "unsupported"], properties: { points: { type: "array", items: { type: "object", additionalProperties: false, required: ["id", "verdict"], properties: { id: { type: "string" }, verdict: { type: "string", enum: ["covered", "partly", "missing"] } } } }, unsupported: { type: "array", items: { type: "string" } } } };
export const JUDGE_SYSTEM = `You check one answer to an NBA question against a list of must-know points and the passages the answer was written from.
For each point, give a verdict. covered = the answer states the point's substance, in any wording. partly = the answer touches it but leaves out its key detail (a name, a number, the reason). missing = the answer does not say it. Be strict: a vague nod is partly, not covered.
Then list up to 5 claims in the answer that no passage supports or that a passage contradicts (a wrong number, a wrong name, a view given to the wrong person). Check only against the passages given. Do not invent problems: an empty list is the right answer when every claim is supported.`;
export const scoreOf = (verdicts: { id: string; verdict: string }[], vitalIds: Set<string>) => {
  const v = verdicts.filter((x) => vitalIds.has(x.id)), missed = v.filter((x) => x.verdict !== "covered").length;
  return { vital: v.length, missed };
};

/** Cron hook. jobs_settings headroom_judge = {"run":<headroom run>,"answers":{"<label>":<chat_runs id>}}. Result: kb_report headroom_judge:<run>:<label>. */
export async function headroomJudgeTick(env: Env): Promise<void> {
  const raw = await getSetting(env, "headroom_judge");
  if (!raw || raw === "0") return;
  await setSetting(env, "headroom_judge", "0");
  const job = JSON.parse(raw) as { run: number; answers: Record<string, number> };
  const rep = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(`headroom:${job.run}`).first<{ value: string }>();
  if (!rep) throw new Error("headroom judge: no point list");
  const list = JSON.parse(rep.value) as { question: string; points: (Point & { at: string })[] };
  const vital = new Set(list.points.filter((p) => p.vital).map((p) => p.id));
  for (const [label, id] of Object.entries(job.answers)) {
    const r = await env.DB.prepare("SELECT answer_plain, trace FROM chat_runs WHERE id = ?").bind(id).first<{ answer_plain: string; trace: string }>();
    if (!r) continue;
    const picked = ((JSON.parse(r.trace) as any[]).find((s) => s.step === "write")?.picked ?? []).map(Number) as number[];
    const rows = await rowsOf(env, picked);
    const user = `Question: ${list.question}\n\nMust-know points:\n${list.points.map((p) => `${p.id}: ${p.point}`).join("\n")}\n\nPassages the answer was written from:\n${rows.map(line).join("\n")}\n\nAnswer to check:\n${r.answer_plain}`;
    const j = await callHaiku(env, JUDGE_SYSTEM, user, JUDGE_SCHEMA);
    const verdicts = (j.data?.points ?? []) as { id: string; verdict: string }[];
    await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(`headroom_judge:${job.run}:${label}`, JSON.stringify({ at: new Date().toISOString(), run: job.run, label, answer: id, usd: j.usd, words: r.answer_plain.split(/\s+/).length, ...scoreOf(verdicts, vital), allPoints: verdicts.length, allMissed: verdicts.filter((x) => x.verdict !== "covered").length, verdicts, unsupported: j.data?.unsupported ?? [] })).run();
  }
}
