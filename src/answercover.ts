/**
 * Did an answer miss anything that matters? Two steps, both automatic.
 *  1. must: before looking at any answer, a stronger model reads a wide index of everything said on the subject this season (short summaries, not the
 *     passages the chat's own search picked) and lists what a good answer has to include.
 *  2. grade: each item is looked for in the research and in the finished answer. A miss gets one cause:
 *     search = the research never had it, trimmed = the right turn was found but the key part was cut away, writer = it was in front of the writer and left out.
 * A claimed hit counts only if code can find the sentence it points to.
 */
import { saidSummary } from "./kbnames";
import type { Env } from "./ingest";
import type { AnswerPack } from "./answerpack";
import { fold, FOLD_SQL, passageBlock, passageTitle } from "./answerpack";
import { visibleCond } from "./kbchange";

export interface Must { what: string; segs: number[] }
/** Something people said earlier this season that later events overtook. */
export interface Old { was: string; now: string }
export type Cause = "ok" | "writer" | "trimmed" | "search";
export interface Graded { what: string; cause: Cause; where: string | null }

const MAX_ROWS = 420;
/** Everything on the subject, one line per take. Independent of the chat's search: straight from the index, balanced across the season. */
export async function wideIndex(env: Env, pack: AnswerPack): Promise<{ id: number; seg: number; line: string }[]> {
  const vis = await visibleCond(env, "i"), names = [...new Set(pack.subjects.map((s) => fold(s.entity)))], words = [...new Set(pack.plan.focus.map((w) => w.toLowerCase()))].slice(0, 6);
  const base = `p.id, p.speaker, ${saidSummary()} summary, p.said_at d, p.centrality c, q.segment_id seg, s.name show FROM positions p JOIN items i ON i.id = p.item_id JOIN sources s ON s.id = i.source_id JOIN position_quotes q ON q.position_id = p.id AND q.role = 'thesis'`;
  const ok = `p.variant = 'main' AND p.status != 'held' AND p.said_at >= ? AND ${vis}`, rank = "CASE p.centrality WHEN 'headline' THEN 0 WHEN 'segment' THEN 1 ELSE 2 END";
  const rows = names.length
    ? (await env.DB.prepare(`SELECT DISTINCT ${base} JOIN position_entities pe ON pe.position_id = p.id AND pe.role != 'context' WHERE ${ok} AND ${FOLD_SQL("pe.entity")} IN (SELECT value FROM json_each(?)) ORDER BY ${rank}, p.said_at DESC LIMIT 1500`).bind(pack.season_start, JSON.stringify(names)).all<any>()).results
    : (await env.DB.prepare(`SELECT ${base} WHERE ${ok} AND (${words.length ? words.map(() => "p.summary LIKE ?").join(" OR ") : "p.centrality = 'headline'"}) ORDER BY ${rank}, p.said_at DESC LIMIT 1500`).bind(pack.season_start, ...words.map((w) => `%${w}%`)).all<any>()).results;
  // the same share from each half-month, so a loud week can't crowd out the rest
  const by = new Map<string, any[]>(); for (const r of rows) { const k = `${r.d.slice(0, 7)}${+r.d.slice(8, 10) > 15 ? "b" : "a"}`; by.set(k, [...(by.get(k) ?? []), r]); }
  const keep: any[] = []; for (let n = 0; keep.length < Math.min(MAX_ROWS, rows.length); n++) for (const g of by.values()) if (g[n] && keep.length < MAX_ROWS) keep.push(g[n]);
  keep.sort((a, b) => a.d.localeCompare(b.d) || a.id - b.id);
  return keep.map((r) => ({ id: r.id, seg: r.seg, line: `[${r.id}] ${r.d} ${r.speaker} (${r.show}): ${r.summary}` }));
}

export const MUST_SCHEMA = { type: "object", additionalProperties: false, required: ["items", "overtaken"], properties: { items: { type: "array", items: { type: "object", additionalProperties: false, required: ["what", "ids"], properties: { what: { type: "string" }, ids: { type: "array", items: { type: "integer" } } } } }, overtaken: { type: "array", items: { type: "object", additionalProperties: false, required: ["was", "now"], properties: { was: { type: "string" }, now: { type: "string" } } } } } };
export const mustPrompt = (question: string, today: string, lines: string[], notes: string) => `Today is ${today}. Someone will ask an NBA assistant this question: "${question}"

Below is an index of what trusted shows and newsletters said on the subject this season, one take per line with its number, and then current injuries and stats.

List what a good answer has to include: the facts and views a well-informed fan would feel misled without. Judge by the question. Leave out nice-to-haves.
- Three to eight items, most important first. Fewer is right when the question is narrow. Do not pad the list.
- Each item is one specific, checkable statement in one plain sentence ("Haliburton hurt his hamstring again on Dec 20"), not a topic.
- ids: the numbers of every line that supports it, up to eight. Leave ids empty if it rests on the injuries or stats.
- When takes changed over the season, the current one is the item.

Then list what has been overtaken: up to four things said or true earlier this season that are no longer true and that an out-of-date answer could repeat (was), with what is true now (now). An empty list is fine if nothing changed.

<index>
${lines.join("\n")}
</index>
<injuries_and_stats>
${notes}
</injuries_and_stats>`;

export const GRADE_SCHEMA = { type: "object", additionalProperties: false, required: ["items", "stale", "lasting_words"], properties: { lasting_words: { type: "string" }, items: { type: "array", items: { type: "object", additionalProperties: false, required: ["n", "answer_words", "passage", "in_notes"], properties: { n: { type: "integer" }, answer_words: { type: "string" }, passage: { type: "integer" }, in_notes: { type: "boolean" } } } }, stale: { type: "array", items: { type: "object", additionalProperties: false, required: ["n", "answer_words"], properties: { n: { type: "integer" }, answer_words: { type: "string" } } } } } };
export const gradePrompt = (items: Must[], old: Old[], answer: string, pack: AnswerPack) => `Check which of these points appear in an answer, and which appear in the research it was written from.

For each point give:
- answer_words: the words of the answer that make this point, copied exactly (6 to 20 words from one line). Other wording for the same fact counts. An empty string if the answer does not make the point.
- passage: the number of a research passage that states this point, or 0 if none does.
- in_notes: true if the notes state it.
A point that is missing is a normal result. Do not stretch to find one.

Then stale: for each overtaken statement that the answer presents as true today, its number and the answer's words, copied exactly. An answer that tells it as history, with a date or as something that changed, is not stale. Usually this list is empty.

lasting_words: words of the answer, copied exactly, that say whether a cause or trend is likely to last or is luck, a small sample or otherwise likely to fade. An empty string if it never says.

<points>
${items.map((x, i) => `${i + 1}. ${x.what}`).join("\n")}
</points>
<overtaken>
${old.map((x, i) => `${i + 1}. No longer true: ${x.was} Now: ${x.now}`).join("\n") || "none"}
</overtaken>
<answer>
${answer}
</answer>
<research>
${pack.passages.map(passageBlock).join("\n\n")}
</research>
<notes>
${notesOf(pack)}
</notes>`;
export const notesOf = (pack: AnswerPack) => pack.notes.map((n) => `${n.title}\n${n.text}`).join("\n\n");

const flat = (s: string) => fold(s).replace(/[*_#]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
/** Are these words in the answer? Exactly, or nearly all of them in one line: the grader tidies what it copies. */
const inAnswer = (words: string, answer: string, min = 3): boolean => {
  const w = flat(words).split(" ").filter(Boolean); if (w.length < min) return false; if (flat(answer).includes(w.join(" "))) return true;
  return w.length >= 6 && answer.split("\n").some((l) => { const have = new Set(flat(l).split(" ")); return w.filter((x) => have.has(x)).length / w.length >= 0.85; });
};
/** On a question about who thinks what, a point about a person is not made by an answer that never names them (Dec 22 2026: 7 of 7 given to an answer that left out three of the people). */
const otherPerson = (what: string, answer: string, pack: AnswerPack): boolean => {
  if (pack.plan?.kind !== "didhe") return false;
  const who = pack.passages.map((p) => p.speaker).find((n) => !!n && /\s/.test(n) && fold(what).startsWith(fold(n))) ?? what.match(/^[A-Z][a-z]+ [A-Z][a-zA-Z'-]+/)?.[0];
  return !!who && !fold(answer).includes(fold(who).split(" ").pop()!);
};
/** The model points, code decides: words it can't find in the answer are not a hit. */
export function causes(items: Must[], got: { n: number; answer_words: string; passage: number; in_notes: boolean }[], answer: string, pack: AnswerPack): Graded[] {
  const have = new Set(pack.passages.map((p) => p.seg)), lost = new Set(pack.dropped_segs ?? []);
  return items.map((x, i) => {
    const g = got.find((y) => y.n === i + 1);
    if (inAnswer(g?.answer_words ?? "", answer) && !otherPerson(x.what, answer, pack)) return { what: x.what, cause: "ok", where: g!.answer_words };
    if ((g && g.passage >= 1 && g.passage <= pack.passages.length) || g?.in_notes) return { what: x.what, cause: "writer", where: g!.passage ? passageTitle(pack.passages[g!.passage - 1]) : "notes" };
    return { what: x.what, cause: x.segs.some((s) => have.has(s) || lost.has(s)) ? "trimmed" : "search", where: null };
  });
}
/** A line that carries its date is history told as history, and a line about something else is not the old claim (3 of the first 3 flags were one of these). */
const DATE = /\b(?:Oct|Nov|Dec|Jan|Feb|Mar|Apr|May|Jun|Sep)[a-z]* \d{1,2}\b/, stem = (t: string) => new Set(flat(t).split(" ").filter((w) => w.length > 3).map((w) => w.slice(0, 5)));
const shared = (a: string, b: string) => { const y = stem(b); return [...stem(a)].filter((w) => y.has(w)).length; };
/** Out-of-date claims, the miss he said would bother him most. Again only with words code can find in the answer. */
export const staleOf = (old: Old[], got: { n: number; answer_words: string }[], answer: string) => got.filter((x) => old[x.n - 1] && inAnswer(x.answer_words, answer) && !DATE.test(x.answer_words) && shared(old[x.n - 1].was, x.answer_words) >= 2).map((x) => ({ ...old[x.n - 1], said: x.answer_words }));
/** Did the answer sort noise from what will last? Asked of the kinds where it matters. null = not that kind of question. */
export const sortsNoise = (kind: string, words: string, answer: string): boolean | null => (kind === "why" || kind === "checkin" ? inAnswer(words, answer, 2) : null);
export const tally = (g: Graded[], stale = 0, noise: boolean | null = null) => ({ stale, noise, items: g.length, ok: g.filter((x) => x.cause === "ok").length, writer: g.filter((x) => x.cause === "writer").length, trimmed: g.filter((x) => x.cause === "trimmed").length, search: g.filter((x) => x.cause === "search").length });
