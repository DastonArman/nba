/**
 * Second look at a draft before anyone reads it: every line is held against the passages it cites, the short takes and the stats, and a wrong line is
 * rewritten or dropped. Haiku writes and Haiku checks (Daston, Dec 22 2026). The draft is cut into parts that are checked at the same time, because one
 * long check added 25 seconds. On 61 known mistakes a single check caught about 60%, so this lowers the error rate and does not end it.
 * Code decides what is accepted: a fix may not bring in a number the evidence lacks, grow the line, or remove the verdict.
 */
import type { AnswerPack } from "./answerpack";
import { passageBlock } from "./answerpack";

export const KINDS = ["none", "wrong_person", "reversed", "out_of_date", "wrong_unit", "too_strong", "already_played", "not_in_evidence"] as const;
export interface LineCheck { n: number; evidence: string; kind: (typeof KINDS)[number]; proof: string; problem: string; fix: string }
export type AskChecker = (system: string, user: string, schema: object) => Promise<{ data: any; usd: number }>;
export interface Checked { text: string; log: { line: string; problem: string; proof?: string; fix: string; used: boolean; why?: string }[]; usd: number; failed: number; parts: number }

const PARTS = 4, PART_MS = 20_000, EXTRA = 5;
const line = { type: "object", additionalProperties: false, required: ["n", "evidence", "kind", "proof", "problem", "fix"], properties: { n: { type: "integer" }, evidence: { type: "string" }, kind: { type: "string", enum: [...KINDS] }, proof: { type: "string" }, problem: { type: "string" }, fix: { type: "string" } } };
export const CHECK_SCHEMA = { type: "object", additionalProperties: false, required: ["lines"], properties: { lines: { type: "array", items: line } } };

export const CHECK_SYSTEM = `You check a draft answer about the NBA against its evidence, line by line. The evidence is podcast and newsletter passages, one-line summaries of other passages, and current stats. A number like [12] in the draft points at passage 12.

Give one entry for every numbered line you are asked to check, in order:
- evidence: for each claim in the line, what supports it: the passage number, who that passage is talking about by full name, its date, and up to 15 of its words. Or "stats:" and the number. Or "nothing found".
- kind: "none" when the line is right. Most lines are right, and "none" is a good answer. Do not invent a problem. Otherwise the one word that fits best.
- proof: the words in the evidence that show the line is wrong, copied exactly, 4 to 20 of them. Without such words the line stays as it is. Empty for "none" and for "not_in_evidence".
- problem: empty for "none". Otherwise one short sentence.
- fix: empty for "none". Otherwise the whole line rewritten so every claim is true, with the same markdown at the start, the same style, no longer than before, and the [12] marks kept. Change only what is wrong. Write DELETE when nothing true is left.

What counts as a problem
- wrong_person: the wrong person or team. A list show moves from player to player: a number belongs to the name nearest before it in the passage, so read back and find that name.
- reversed: turned around. Check who did what to whom: who got in foul trouble, who is being hidden, who is blamed.
- out_of_date: a number, slump, record or injury someone mentioned weeks ago, written as if it were true now. Use the current stat, or say when it was.
- wrong_unit: per game against per 100 possessions, a team's record against the record with one player on the floor, a percentile against a rank: 98th percentile is not first.
- too_strong: clearly stronger than the source: "maybe" became a fact, one person became "most analysts", one lineup became a pattern, "usually" for less than half.
- already_played: a game that has been played, written as still to come. A player who is likely out for the season, written as if a return is near.
- not_in_evidence: a number, an injury, or a view given to a named person, in a line with a mark, that the marked passage and the stats do not have.

What is not a problem
- A claim with no mark that you simply can't find. You see part of the research, so not finding it proves nothing. Change it only when something here contradicts it.
- The first bold line summing up the rest, as long as it agrees with the lines under it. If they say his view improved, the first line may too. When it says the opposite of a line under it or of a source, that is reversed, not too_strong: fix it.
- A conclusion that follows from the other lines, a fair paraphrase, a rounded number, or a missing date on an old view (dates are added later).
- An opinion stated without the name of the person who holds it. Never add a name or "X said" to a line that has none. When a view needs softening, write "it looks like" or "this is debated".
- Wording, style, or labels you would have picked differently. Do not make a clear line vaguer.
Never add a fact that is not in the evidence. Never mention passages or evidence in a fix.`;

const words = (t: string) => new Set(t.toLowerCase().match(/[a-z']{5,}/g) ?? []);
const marksIn = (t: string) => [...t.matchAll(/\[(\d{1,3}(?:\s*,\s*\d{1,3})*)\]/g)].flatMap((m) => m[1].split(",").map(Number));
const bare = (t: string) => t.replace(/\[\d{1,3}(?:\s*,\s*\d{1,3})*\]/g, "");
const numbers = (t: string): string[] => bare(t).replace(/^\s*(?:#+\s*)?(?:\*\*)?\d{1,2}\.\s/, "").match(/\d+-\d+|\d+(?:\.\d+)?/g) ?? [];
const opener = (t: string) => t.match(/^\s*(?:#{1,4}\s+|[-*]\s+|\d{1,2}\.\s+)?/)![0];

/** Lines grouped into at most four parts of about the same length. A heading stays with the line under it. */
export function partsOf(lines: string[], parts = PARTS): number[][] {
  const live = lines.map((_, i) => i).filter((i) => lines[i].trim()), total = live.reduce((a, i) => a + lines[i].length, 0), out: number[][] = [[]]; let size = 0;
  for (const i of live) {
    const last = out[out.length - 1], prev = last[last.length - 1];
    if (last.length && size >= (total / parts) * out.length && out.length < parts && !/^#{1,4}\s/.test(lines[prev])) out.push([]);
    out[out.length - 1].push(i); size += lines[i].length;
  }
  return out.filter((p) => p.length);
}

/** What a part is checked against: the passages it cites (for the part with the verdict, all that the answer cites, since it sums them up), the full passages closest to its words, every one-line take, and all the stats. */
export function evidenceFor(part: string, pack: AnswerPack, sums = ""): string {
  const want = words(bare(part)), cited = new Set(marksIn(part + sums).map((n) => n - 1).filter((i) => pack.passages[i]));
  const near = pack.passages.map((p, i) => ({ i, hit: p.gist || cited.has(i) ? 0 : [...words(p.text)].filter((w) => want.has(w)).length })).filter((x) => x.hit > 2).sort((a, b) => b.hit - a.hit).slice(0, EXTRA).map((x) => x.i);
  const keep = new Set([...cited, ...near]);
  return `${pack.passages.map((p, i) => (keep.has(i) || p.gist ? passageBlock(p, i) : "")).filter(Boolean).join("\n\n")}\n\n${pack.notes.map((n) => `## ${n.title}\n${n.text}`).join("\n\n")}`;
}

/** Numbers in a line that come from a passage over five days old and are in no current stat: the most common stale line, and code can see it. */
export function oldNumbers(line: string, pack: AnswerPack): string[] {
  const now = new Set(numbers(pack.notes.map((n) => n.text).join("\n")).flatMap((n) => (/^[\d.]+$/.test(n) ? [n, String(Math.round(+n))] : [n]))), from = Date.parse(pack.built) - 5 * 86400_000;
  const ps = marksIn(line).map((n) => pack.passages[n - 1]).filter(Boolean);
  return [...new Set(numbers(line))].filter((n) => (/[-.]/.test(n) || +n >= 10) && !now.has(n)).flatMap((n) => { const has = ps.filter((p) => numbers(p.gist ?? p.text).includes(n)), d = has.map((p) => p.date).sort().pop(); return d && Date.parse(d) < from ? [`${n} was said on ${d} and is not in the current stats`] : []; });
}

const plain = (t: string) => t.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[^a-z0-9.%'-]+/g, " ").replace(/(^| )[.'-]+|[.'-]+(?= |$)/g, "$1").replace(/ +/g, " ").trim();
/** Is there reason to touch the line at all? The first live round changed 45 lines in ten answers, a few of them for the worse, so a change now needs words from the evidence that code can find. */
export function noCase(c: LineCheck, before: string, evidence: string, first: boolean): string | null {
  if (c.kind === "not_in_evidence") return first ? "the verdict sums up the rest" : marksIn(before).length ? null : "no mark to check against";
  if (c.kind === "too_strong" && (first || /^#{1,4}\s/.test(before))) return "a verdict or heading is not softened";
  const proof = plain(c.proof ?? ""); if (proof.split(" ").length < 3) return "no proof given";
  return quoted(c.proof, evidence) ? null : "the proof is not in the evidence";
}
/** Are the proof words really there? Whole, or nearly: a checker drops an "um", skips with "..." or copies a stat without its label, so most of its three-word runs must be found (Dec 22: exact matching threw out more good fixes than bad ones). */
export function quoted(proof: string, evidence: string): boolean {
  const hay = ` ${plain(evidence)} `, bits = proof.replace(/^\s*(?:\[\d+\]|stats?:|chart:)\s*/i, "").split(/\.{3}|\u2026|\s\|\s/).map(plain).filter(Boolean);
  if (bits.length && bits.every((b) => b.split(" ").length >= 3 && hay.includes(` ${b} `))) return true;
  const runs = bits.flatMap((b) => { const w = b.split(" "); return w.slice(2).map((_, i) => ` ${w.slice(i, i + 3).join(" ")} `); });
  return runs.length >= 2 && runs.filter((x) => hay.includes(x)).length >= runs.length * 0.7;
}
/** The fix with the line's own bullet or number in front, once. A checker once sent back "**2. Name**" for "2. **Name**". */
export const reopen = (before: string, fix: string): string => { const o = opener(before), f = fix.trim(), body = f.slice(opener(f).length); return o + (/\d/.test(o) ? body.replace(/^(\*\*)?\d{1,2}\.\s+/, "$1") : body); };
const boldStart = (t: string) => t.slice(opener(t).length).startsWith("**");

/** Code has the last word on a fix. Returns why it was refused, or null. */
export function refuse(before: string, fix: string, evidence: string, first: boolean): string | null {
  if (/^DELETE\b/.test(fix.trim())) return first ? "the verdict stays" : null;
  if (/\n/.test(fix.trim())) return "more than one line";
  if (fix.length > Math.max(before.length * 1.5, before.length + 60)) return "longer than the line";
  if (boldStart(before) && !boldStart(fix)) return "lost its bold start";
  const talk = /\b(?:passages?|evidence|draft|the sources?|not (?:stated|supported|provided))\b/i; if (talk.test(fix) && !talk.test(before)) return "talks about the check";
  const seen = new Set([...numbers(before), ...numbers(evidence).flatMap((n) => (/^[\d.]+$/.test(n) ? [n, String(Math.round(+n)), String(Math.floor(+n))] : [n, ...n.split("-")]))]);
  const odd = numbers(fix).find((n) => !seen.has(n)); if (odd) return `number ${odd} is not in the evidence`;
  if (marksIn(fix).some((n) => !marksIn(before).includes(n) && !evidence.includes(`[${n}] `))) return "points at a passage it was not shown";
  return null;
}

export async function checkDraft(draft: string, pack: AnswerPack, question: string, today: string, ask: AskChecker, partMs = PART_MS): Promise<Checked> {
  const lines = draft.split("\n"), parts = partsOf(lines), out: Checked = { text: draft, log: [], usd: 0, failed: 0, parts: parts.length }, first = lines.findIndex((l) => l.trim());
  await Promise.all(parts.map(async (part) => {
    const text = part.map((i) => lines[i]).join("\n"), evidence = evidenceFor(text, pack, part.includes(first) ? draft : ""); const old = part.flatMap((i) => oldNumbers(lines[i], pack).map((x) => `line ${i + 1}: ${x}`)); let timer: ReturnType<typeof setTimeout> | undefined;
    const user = `${evidence}\n\nToday is ${today}. The question was: ${question}\n\nThe whole draft, so you can see what each line refers to:\n<draft>\n${draft}\n</draft>\n\nCheck only these lines:\n${part.map((i) => `${i + 1}: ${lines[i]}`).join("\n")}${old.length ? `\n\nKnown from the dates, make sure the line says when:\n${old.join("\n")}` : ""}`;
    try {
      const r = await Promise.race([ask(CHECK_SYSTEM, user, CHECK_SCHEMA), new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error("too slow")), partMs); })]); out.usd += r.usd;
      for (const c of (r.data?.lines ?? []) as LineCheck[]) {
        const i = c.n - 1; if (!part.includes(i) || c.kind === "none" || !c.fix?.trim()) continue;
        const before = draft.split("\n")[i], gone = /^DELETE\b/.test(c.fix.trim()), fix = gone ? "" : reopen(before, c.fix);
        if (fix === before) continue;
        const why = noCase(c, before, evidence, i === first) ?? refuse(before, gone ? "DELETE" : fix, evidence, i === first); out.log.push({ line: before, problem: c.problem, proof: c.proof, fix: gone ? "DELETE" : fix, used: !why, ...(why ? { why } : {}) });
        if (!why) lines[i] = gone ? "\u0000" : fix;
      }
    } catch { out.failed++; } finally { if (timer) clearTimeout(timer); } // a part that fails keeps its lines as written
  }));
  // a heading with nothing left under it goes too, and a numbered list keeps counting
  const kept = lines.filter((l) => l !== "\u0000").filter((l, i, a) => { if (!/^#{1,4}\s/.test(l)) return true; const next = a.slice(i + 1).find((x) => x.trim()); return !!next && !/^#{1,4}\s/.test(next); });
  let item = 0, head = 0; const cut = lines.includes("\u0000");
  // a list counts on from where it started, and a new list under the next heading starts again: one dropped line used to renumber every later list in the answer as one (1, 2 then 3, 4, 5 under the next heading)
  out.text = (cut ? kept.map((l) => { if (/^#{1,4}\s/.test(l)) item = 0; const m = /^(\d{1,2})\.\s/.exec(l); if (m) { item = item ? item + 1 : +m[1] === 2 ? 1 : +m[1]; return l.replace(/^\d{1,2}/, String(item)); } return /^#{1,4}\s+\d{1,2}\.\s/.test(l) ? l.replace(/\d{1,2}/, String(++head)) : l; }) : kept).join("\n").replace(/\n{3,}/g, "\n\n");
  return out;
}
