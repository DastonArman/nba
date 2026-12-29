import type { Env } from "./ingest";
import { callHaiku } from "./livepre";

/**
 * Replies under an answer (Daston, Dec 25 2026: "why can't I respond to an answer to a question and continue the thread? ... not just 'go deeper'").
 * A reply like "what about his defense?" means nothing to a search. So it is first rewritten as a full question, the research runs fresh on that, and the writer gets the
 * earlier exchange as background. jobs_settings chat_follow = 1 shows the reply box.
 */
export interface Turn { q: string; a: string; at: number; segs: number[] }
interface Row { id: number; question: string; answer_plain: string | null; sources: string | null; at: number; status: string }
const clean = (q: string) => q.replace(/^\[selftest\]\s*/, "").trim(), key = (q: string) => clean(q).toLowerCase();
const segsOf = (j: string | null): number[] => { try { return (JSON.parse(j ?? "[]") as any[]).map((s) => Number(s.seg)).filter((n) => n > 0); } catch { return []; } };

/** What was said before this question, oldest first. Asking the first question again (Go deeper) has nothing before it, so it stays a fresh answer. */
export function turnsBefore(rows: Row[], question: string, keep = 3): Turn[] {
  const same = rows.findIndex((r) => key(r.question) === key(question)), out = new Map<string, Turn>();
  for (const r of same >= 0 ? rows.slice(0, same) : rows) if (r.status === "ok" && r.answer_plain) { out.delete(key(r.question)); out.set(key(r.question), { q: clean(r.question), a: r.answer_plain, at: r.at, segs: segsOf(r.sources) }); } // a deeper rerun replaces the short one
  return [...out.values()].slice(-keep);
}
export async function talkOf(db: D1Database, qid: number, before: number, question: string): Promise<Turn[]> {
  return turnsBefore((await db.prepare("SELECT id, question, answer_plain, sources, at, status FROM chat_runs WHERE qid = ? AND id < ? ORDER BY id").bind(qid, before).all<Row>()).results, question);
}

const day = (at: number) => new Date(at * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });
/** The last answer nearly whole, older ones short. */
export const talkText = (talk: Turn[]) => talk.map((t, i) => { const max = i === talk.length - 1 ? 5000 : 1200; return `They asked (${day(t.at)}): ${t.q}\nThe answer they got:\n${t.a.length > max ? `${t.a.slice(0, max)}…` : t.a}`; }).join("\n\n");

export const FOLLOW_SYSTEM = `Someone is talking with an NBA expert who answers from a library of podcasts and newsletters. You get the conversation so far and their newest reply. Turn the reply into one question that can be understood with no conversation, for a search.
- Fill in who and what "he", "they", "that", "the second point" stand for, with full player and team names, exactly as the conversation has them. Never add a fact, a team or an opinion that is not there.
- Ask only what the reply asks, in about as many words. Add no angle, number or reason from the last answer that the reply did not bring up. Keep limits that still apply (a player, a team, a time), and drop the parts of the old question the reply has moved on from.
- "What about X?" asks the last question again about X. After "Is the Lakers' defense real?", "what about Kessler?" becomes "Is Walker Kessler's defense real?", not "Is Kessler's defense real given their 28th-ranked rebounding?"
- If they disagree or correct something, ask whether they are right: "Is Luka Doncic really out, or did he play this week?"
- If the reply is a new subject, or already complete, keep its words as they are.
- about_last: true only when the reply asks about the last answer itself: why it said that, what the evidence is, to explain or expand a point, or that it is wrong. Otherwise false.`;
export const FOLLOW_SCHEMA = { type: "object", additionalProperties: false, required: ["question", "about_last"], properties: { question: { type: "string" }, about_last: { type: "boolean" } } };

export interface Asked { question: string; about: boolean; usd: number; fallback: boolean }
export async function fullQuestion(env: Env, talk: Turn[], reply: string, ask: typeof callHaiku = callHaiku, ms = 8000, news = ""): Promise<Asked> {
  let t: ReturnType<typeof setTimeout> | undefined;
  try {
    const { data, usd } = await Promise.race([ask(env, FOLLOW_SYSTEM, `<conversation>\n${talkText(talk)}\n</conversation>\n${news}\nTheir newest reply: ${clean(reply)}`, FOLLOW_SCHEMA), new Promise<never>((_, no) => { t = setTimeout(() => no(new Error("timed out")), ms); })]);
    const q = String(data?.question ?? "").replace(/\s+/g, " ").trim().slice(0, 400);
    if (q.length < 3) throw Object.assign(new Error("no question"), { usd });
    return { question: q, about: data.about_last === true, usd, fallback: false };
  } catch (e) { return { question: `${clean(reply)} (following up on: ${talk[talk.length - 1].q})`.slice(0, 500), about: true, usd: Number((e as any)?.usd) || 0, fallback: true }; }
  finally { clearTimeout(t!); }
}

/** Goes right after the question, for the picker and the writer. */
export const followNote = (talk: Turn[], reply: string) => `This is a reply in a conversation. Their exact words were: "${clean(reply)}"
<earlier>
${talkText(talk)}
</earlier>
How to answer a reply (this wins over the form and the length above):
- They have read the earlier answer. Never repeat it. Start with what is new and answer exactly what they asked now.
- Only a reply that asks for one fact, or what a word meant, gets a short answer. A why, a pushback, a comparison or a new name gets the full depth: the bold verdict, then every reason as its own short bullet with its evidence, the case against, and what would change the view. Use bullets, never paragraphs of reasons.
- The earlier answer is background, not evidence. Every fact you write now comes from the research here. If the research or a current stat shows the earlier answer was wrong or is out of date, say so plainly and give the right version.
- If they push back, weigh it honestly. Agree when the evidence is on their side, and hold the point when it is not, with the reason.`;
