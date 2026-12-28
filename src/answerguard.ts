/**
 * Step 4 of a pack answer: every quote is checked against the turn it came from before the answer is final.
 * Code finds the quote and looks for a dropped "but". One small model call then reads each quote next to the sentences around it.
 * A quote that lost its caveat is lengthened in place so the caveat shows. Only a standalone bullet can be dropped, never a sentence inside the prose
 * unless it puts words in the wrong mouth. Everything changed is logged.
 */
import type { AnswerPack, Passage } from "./answerpack";
import { personKey } from "./answerpack";
import { containment } from "./kbanswercheck";
import { SAMPLE_NAMES } from "./answerstyle";

export interface GuardLog { quote: string; seg: number | null; action: "ok" | "unquoted" | "expanded" | "dropped" | "respoken"; why: string }
export interface Guarded { text: string; log: GuardLog[]; segs: number[]; quotes: number; verbatim: number; unmarked: string[]; absence_dropped: string[]; numbers_unseen: string[]; leaked: string[] }
export type Verdict = "preserves" | "qualifies" | "reverses";
export type Judge = (items: { claim: string; quote: string; context: string }[]) => Promise<Verdict[]>;

const norm = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
const words = (s: string) => norm(s).split(" ").filter(Boolean).length;
export const sentencesOf = (t: string) => (t.replace(/\s+/g, " ").match(/[^.!?]+(?:[.!?]+["”')\]]*(?=\s|$)|$)|[^.!?]+[.!?]+/g) ?? [t]).map((s) => s.trim()).filter(Boolean);
/** Quotes of three or more words, with where they sit. */
export function quotesIn(text: string): { q: string; at: number; end: number }[] {
  const out: { q: string; at: number; end: number }[] = [];
  for (const m of text.matchAll(/[“"]([^“”"\n]{8,900})[”"]/g)) if (words(m[1]) >= 3) out.push({ q: m[1], at: m.index!, end: m.index! + m[0].length });
  return out;
}
/** Where a quote sits in a turn as sentence indexes, comparing letters and digits only. */
export function locate(quote: string, sents: string[]): { a: number; b: number } | null {
  const flat = (s: string) => s.toLowerCase().replace(/[‘’']/g, "").replace(/[^a-z0-9]+/g, " ").trim(), q = flat(quote); if (!q) return null;
  let all = ""; const ends: number[] = []; for (const s of sents) { all += (all ? " " : "") + flat(s); ends.push(all.length); }
  const at = all.indexOf(q); if (at < 0) return null;
  const idx = (pos: number) => ends.findIndex((e) => pos < e);
  return { a: idx(at), b: Math.max(idx(at), idx(at + q.length - 1)) };
}
const TURN = /^(?:and |now,? |so,? )?(?:but|however|though|although|except|aside from|that said|then again|on the other hand|having said that)\b/i;
const MIDTURN = /^[,;]?\s*(?:but|though|although|except|however)\b/i;
/** The sentences around a quote, and whether the speaker turns right after it ("But...", "that said..."). */
export function quoteContext(quote: string, turn: string): { found: boolean; cut: boolean; context: string; sents: string[]; loc: { a: number; b: number } | null } {
  const sents = sentencesOf(turn), loc = locate(quote, sents); if (!loc) return { found: false, cut: false, context: turn.slice(0, 1500), sents, loc };
  const tail = (sents[loc.b] ?? "").toLowerCase().split(norm(quote).toLowerCase().replace(/[.,;!?]+$/, "")).slice(1).join(" ");
  return { found: true, cut: TURN.test(sents[loc.b + 1] ?? "") || MIDTURN.test(tail), context: sents.slice(Math.max(0, loc.a - 2), loc.b + 3).join(" ").slice(0, 2400), sents, loc };
}
const NOTHING_NEW = /\b(?:no|nothing|not any|isn't any|aren't any)\b[^.!?]{0,60}\b(?:passages?|coverage|mentions?|episodes?|recent|library|research)\b[^.!?]{0,60}\b(?:since|after|recent|later|past|library|newer|lately)\b|\b(?:library|research|coverage)\b[^.!?]{0,40}\b(?:stops|ends|runs out|goes quiet)\b/i;

/** Runs of nine or more words lifted from a passage with no quotation marks around them. Counted, not changed. */
export function unmarkedRuns(text: string, turns: Map<number, string>): string[] {
  const w = (s: string) => s.toLowerCase().replace(/[‘’']/g, "").match(/[a-z0-9]+/g) ?? [], grams = new Set<string>(), N = 9, out: string[] = [];
  for (const t of turns.values()) { const x = w(t); for (let i = 0; i + N <= x.length; i++) grams.add(x.slice(i, i + N).join(" ")); }
  for (const part of text.split(/[“"][^“”"\n]*[”"]|\n/)) { const x = w(part); let last = -N; for (let i = 0; i + N <= x.length; i++) { const k = x.slice(i, i + N).join(" "); if (!grams.has(k)) continue; if (i > last + 1) out.push(k); last = i; } }
  return out;
}

/** "Nick Vecenie" for Sam Vecenie: a full name nobody in the research has, whose last name belongs to exactly one speaker, becomes that speaker. */
export function fixNames(text: string, speakers: string[], research: string): string {
  const known = research.toLowerCase(), byLast = new Map<string, Set<string>>();
  for (const s of speakers) { const w = s.split(/\s+/); if (w.length === 2) byLast.set(w[1], (byLast.get(w[1]) ?? new Set()).add(s)); }
  return text.replace(/\b([A-Z][a-z]+) ([A-Z][A-Za-z'-]+)\b/g, (m, first: string, last: string, at: number) => {
    const own = byLast.get(last.replace(/'s$/, "")); if (!own || own.size !== 1 || known.includes(`${first} ${last.replace(/'s$/, "")}`.toLowerCase())) return m;
    const [sp] = own, [sf] = sp.split(" "); if (/(?:^|[.!?"”:]\s*|\n)$/.test(text.slice(0, at)) && COMMON.has(first)) return m;
    return `${sf} ${last}`;
  });
}
/** Words that open a sentence right before a last name used alone: "But Duncan said". */
const COMMON = new Set("But And So When While After Before Then Yet Even Only As If Since Because Though Although Still Also Later Both Neither What Where Why How Like Unlike For With By On In At To From Now Once Here There That This".split(" "));

export async function guardAnswer(answer: string, pack: AnswerPack, turns: Map<number, string>, question: string, judge: Judge | null): Promise<Guarded> {
  let text = answer.replace(/⟦[\d,]+⟧/g, "").replace(/ +([,;:!?]|\.(?!\d))/g, "$1").replace(/[ \t]{2,}/g, " ").replace(/\s*—\s*/g, ", ").trim();
  const log: GuardLog[] = [], segs = new Set<number>(), absence: string[] = []; let verbatim = 0, total = 0;
  const speakers = [...new Set(pack.passages.map((p) => p.speaker).filter((s): s is string => !!s))];
  text = text.replace(/\bShea\b(?! (?:Serrano|Stadium|butter))/g, "Shai"); // how the transcripts spell Shai Gilgeous-Alexander (577 turns)
  text = fixNames(text, speakers, pack.passages.map((p) => `${p.speaker ?? ""} ${p.show ?? ""} ${p.episode ?? ""} ${turns.get(p.seg) ?? p.text} ${p.before ?? ""}`).join(" ") + pack.notes.map((x) => x.text).join(" "));
  const titles = new Set(pack.passages.map((p) => norm(p.episode ?? "").toLowerCase()));
  const pending: { q: string; p: Passage; sents: string[]; loc: { a: number; b: number }; line: string; ctx: ReturnType<typeof quoteContext> }[] = [];
  const lineOf = (at: number) => { const a = text.lastIndexOf("\n", at - 1) + 1, b = text.indexOf("\n", at); return { a, b: b < 0 ? text.length : b, s: text.slice(a, b < 0 ? text.length : b) }; };
  const isBullet = (l: string) => /^\s*[-*•]\s/.test(l);
  const replaceQuote = (q: string, by: string) => { const k = quotesIn(text).find((x) => x.q === q); if (k) text = text.slice(0, k.at) + by + text.slice(k.end); };
  const dropAt = (q: string, bulletOnly: boolean): boolean => {
    const k = quotesIn(text).find((x) => x.q === q); if (!k) return false; const l = lineOf(k.at);
    if (isBullet(l.s)) { text = text.slice(0, l.a) + text.slice(Math.min(text.length, l.b + 1)); return true; }
    if (bulletOnly) return false;
    // sentence bounds inside the line, treating the quote as one piece
    const pre = l.s.slice(0, k.at - l.a), post = l.s.slice(k.end - l.a), s0 = Math.max(pre.lastIndexOf(". "), pre.lastIndexOf("? "), pre.lastIndexOf("! "), pre.lastIndexOf("** ") - 0), m = /[.!?]["”]?$/.test(q) && /^\s+[A-Z]|^\s*$/.test(post) ? 0 : post.search(/[.!?](?:\s|$)/) + 1;
    const from = s0 >= 0 ? l.a + s0 + 2 : l.a, to = k.end + Math.max(0, m); text = (text.slice(0, from) + text.slice(to)).replace(/ {2,}/g, " "); return true;
  };

  for (const { q, at } of quotesIn(text)) {
    if (titles.has(norm(q).toLowerCase()) || norm(question).toLowerCase().includes(norm(q).toLowerCase())) continue;
    total++;
    const line = lineOf(at).s, near = text.slice(Math.max(0, at - 260), at + q.length + 200).toLowerCase();
    const cands = pack.passages.map((p) => ({ p, c: containment(q, turns.get(p.seg) ?? p.text) })).filter((x) => x.c >= 0.6);
    const namedNear = speakers.filter((s) => new RegExp(`\\b${personKey(s).split(" ").pop()!}\\b`).test(near)); // a whole word: "allowed" and "slower" are not Zach Lowe, and a quote lost its line for sitting near one
    cands.sort((x, y) => y.c - x.c || Number(namedNear.includes(y.p.speaker!)) - Number(namedNear.includes(x.p.speaker!)));
    const best = cands[0];
    const pieces = q.split(/\s*(?:…|\.\.\.)\s*/).filter((x) => words(x) >= 2);
    const src = best ? turns.get(best.p.seg) ?? best.p.text : "", sents = sentencesOf(src), loc = best ? locate(q, sents) : null;
    if (!best || (!loc && !(best.c >= 0.95 && pieces.length > 1 && pieces.every((x) => locate(x, sents))))) {
      // not the speaker's words: keep the point, lose the quotation marks
      replaceQuote(q, q); log.push({ quote: q, seg: best?.p.seg ?? null, action: "unquoted", why: best ? `only ${Math.round(best.c * 100)}% of the words match` : "not in the research" }); continue;
    }
    verbatim++; segs.add(best.p.seg);
    if (best.p.speaker && namedNear.length && !namedNear.includes(best.p.speaker) && !best.p.relayed) { dropAt(q, false); log.push({ quote: q, seg: best.p.seg, action: "dropped", why: `said by ${best.p.speaker}, answer credits ${namedNear[0]}` }); continue; }
    if (!loc) { log.push({ quote: q, seg: best.p.seg, action: "ok", why: "pieces" }); continue; }
    pending.push({ q, p: best.p, sents, loc, line, ctx: quoteContext(q, src) });
  }

  const flagged = new Map<string, Verdict>();
  for (const x of pending) if (x.ctx.cut) flagged.set(x.q, "qualifies");
  if (judge && pending.length) {
    try {
      const v = await judge(pending.map((x) => ({ claim: x.line.replace(/\*\*/g, ""), quote: x.q, context: x.ctx.context })));
      pending.forEach((x, i) => { if (v[i] === "reverses" || (v[i] === "qualifies" && !flagged.has(x.q))) flagged.set(x.q, v[i]); });
    } catch { /* the model check is extra: the code checks above still ran */ }
  }
  for (const x of pending) {
    const v = flagged.get(x.q);
    if (!v) { log.push({ quote: x.q, seg: x.p.seg, action: "ok", why: "" }); continue; }
    if (v === "reverses" && dropAt(x.q, true)) { log.push({ quote: x.q, seg: x.p.seg, action: "dropped", why: "the surrounding words say the opposite" }); continue; }
    // a few words worked into a sentence can't be lengthened without breaking it
    const starts = locate(x.q.split(/\s+/).slice(0, 4).join(" "), [x.sents[x.loc.a]]) && norm(x.sents[x.loc.a]).toLowerCase().replace(/[^a-z0-9]+/g, "").startsWith(norm(x.q).toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 20));
    const k = quotesIn(text).find((y) => y.q === x.q), alone = !!k && /(?:^|\n|[:,]|\b(?:said|says|wrote|writes|added))\s*$/.test(text.slice(0, k.at)) && /^[.,;]?\s*(?:$|\n|\(|[A-Z])/.test(text.slice(k.end)); // "he can look "..." at times" has no room for a longer quote
    if (!starts || !alone || words(x.q) < 6) { log.push({ quote: x.q, seg: x.p.seg, action: "ok", why: `caveat nearby (${v})` }); continue; }
    // lengthen to whole sentences plus the one that carries the caveat
    let full = x.sents.slice(x.loc.a, x.loc.b + 2).join(" ");
    if (words(full) > 75) full = x.sents.slice(x.loc.a, x.loc.b + 1).join(" ");
    if (words(full) > 75 || norm(full).length <= norm(x.q).length + 2) { log.push({ quote: x.q, seg: x.p.seg, action: "ok", why: `caveat too long to show (${v})` }); continue; }
    replaceQuote(x.q, `"${full.replace(/"/g, "'")}"`); log.push({ quote: x.q, seg: x.p.seg, action: "expanded", why: v });
  }

  if (pack.subjects.some((s) => s.turns14 > 0) || pack.passages.some((p) => p.date >= new Date(Date.parse(pack.built) - 14 * 86400_000).toISOString().slice(0, 10)))
    text = text.split("\n").map((l) => (NOTHING_NEW.test(l) ? sentencesOf(l).filter((s) => { const bad = NOTHING_NEW.test(s); if (bad) absence.push(s); return !bad; }).join(" ") : l)).join("\n");
  const pool = new Set((pack.passages.map((p) => (turns.get(p.seg) ?? p.text) + p.date + (p.before ?? "")).join(" ") + pack.notes.map((n) => n.text).join(" ")).replace(/,(?=\d{3})/g, "").match(/\d+(?:\.\d+)?/g) ?? []);
  const whole = new Set([...pool].map((n) => String(Math.round(+n))));
  const numbers = [...new Set(text.replace(/^\s*\d+\.\s/gm, "").replace(/,(?=\d{3})/g, "").match(/\d+(?:\.\d+)?/g) ?? [])].filter((n) => !pool.has(n) && !whole.has(n) && +n > 12);
  return { unmarked: unmarkedRuns(text, turns), text: text.replace(/\n{3,}/g, "\n\n").trim(), log, segs: [...segs], quotes: total, verbatim, absence_dropped: absence, numbers_unseen: numbers, leaked: SAMPLE_NAMES.filter((n) => text.includes(n)) };
}

export const JUDGE_PROMPT = (items: { claim: string; quote: string; context: string }[]) => `You check whether quotes keep their meaning. For each item, read the answer's sentence, the quote it uses, and the speaker's surrounding words.
Verdicts:
- preserves: a listener would agree the quote, as used, reflects what the speaker meant. Normal shortening is fine.
- qualifies: the speaker attached a condition or caveat right there that materially changes the point, and the answer's sentence leaves it out.
- reverses: the speaker's point in context is the opposite of how the quote is used, or it was a joke, a hypothetical, or someone else's view being rejected.
Most quotes are fine. "preserves" is the expected answer; do not look for problems that are not there.
${items.map((x, i) => `\nItem ${i + 1}\nAnswer's sentence: ${x.claim.slice(0, 700)}\nQuote: "${x.quote}"\nSpeaker's surrounding words: ${x.context}`).join("\n")}

Output only a JSON array of ${items.length} strings, one verdict per item in order.`;
export function parseVerdicts(txt: string, n: number): Verdict[] {
  const m = txt.match(/\[[^\[\]]*\](?![\s\S]*\[[^\[\]]*\])/); const a = m ? (JSON.parse(m[0]) as unknown[]) : [];
  if (a.length !== n) throw new Error(`expected ${n} verdicts, got ${a.length}`);
  return a.map((x) => (x === "qualifies" || x === "reverses" ? x : "preserves"));
}
