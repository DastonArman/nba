// Research mode (Daston, Dec 26 2026): the Deep read, then up to two more rounds that look for what the first one missed.
// Each round is one cheap Haiku question ("what is missing?") plus a library search for the answers. The writer then sees everything.
// Budget: rounds stop for good once the question has spent SEARCH_STOP_USD, so the final write is always paid for inside the per-question cap.
import type { AnswerPack, Passage } from "./answerpack";
import { GROUPED, byTheme } from "./answertheme";

export const RESEARCH_CAP_USD = 0.25, SEARCH_STOP_USD = 0.13, MAX_ROUNDS = 2, MAX_NEW_PER_ROUND = 10;

// no maxItems: the Anthropic schema format refuses it (found on the first live run); cleanGaps keeps at most 3
export const GAP_SCHEMA = { type: "object", additionalProperties: false, required: ["enough", "gaps"], properties: {
  enough: { type: "boolean" },
  gaps: { type: "array", items: { type: "object", additionalProperties: false, required: ["query", "why"], properties: { query: { type: "string" }, why: { type: "string" } } } },
} };

export const GAP_SYSTEM = `You help answer an NBA question from a library of podcast and newsletter passages. You see the question and short previews of the passages already found. Decide whether anything important is missing, and if so name up to 3 library searches that would fill the gaps.
A gap is: a side of the question no passage covers (a different view, or the other team), a claim the passages lean on that has no support, a stat or name the question asks about that never appears, or only old passages on something that changes week to week.
Each search is a short plain query of at most 12 words, with names spelled as a fan would type them.
Do not invent problems to have something to say. If the passages cover the question, answer enough = true and give no searches.`;

const clip = (s: string, n: number) => s.replace(/\s+/g, " ").trim().slice(0, n);

/** What the gap finder reads: the question, today's date, and one short line per passage. */
export function gapPrompt(question: string, today: string, passages: Passage[]): string {
  return `Today is ${today}.\nQuestion: ${question}\nPassages found so far (${passages.length}):\n` + passages.slice(0, 40).map((p, i) => `[${i + 1}] ${p.speaker ?? "?"}, ${p.date}: ${clip(p.text, 170)}`).join("\n");
}

/** The searches to run: at most 3, plain text, none already tried. */
export function cleanGaps(data: any, tried: Set<string>): string[] {
  if (!data || data.enough === true) return [];
  const out: string[] = [];
  for (const g of Array.isArray(data.gaps) ? data.gaps : []) {
    const q = clip(String(g?.query ?? ""), 120), key = q.toLowerCase();
    if (q.split(" ").length < 2 || q.split(" ").length > 16 || tried.has(key)) continue;
    tried.add(key); out.push(q); if (out.length >= 3) break;
  }
  return out;
}

/** The first pack plus the passages a later round found, each segment once, regrouped by subject. */
export function mergePacks(base: AnswerPack, extra: AnswerPack[]): { pack: AnswerPack; added: Passage[] } {
  const seen = new Set(base.passages.map((p) => p.seg)), added: Passage[] = [];
  for (const e of extra) for (const p of [...e.passages].sort((a, b) => b.score - a.score)) {
    if (seen.has(p.seg) || added.length >= MAX_NEW_PER_ROUND * extra.length) continue;
    seen.add(p.seg); added.push({ ...p, why: p.why || "found in a follow-up round" });
  }
  const notes = base.notes.filter((n) => n.title !== GROUPED);
  const passages = [...base.passages, ...added];
  return { pack: byTheme({ ...base, passages, notes, chars: base.chars + added.reduce((a, p) => a + p.text.length, 0) }), added };
}

export interface RoundDeps {
  findGaps: (passages: Passage[]) => Promise<{ gaps: string[]; usd: number }>;
  search: (queries: string[]) => Promise<AnswerPack>;
  say: (d: string) => void;
  found: (added: Passage[]) => void;
}

/** Up to MAX_ROUNDS rounds of "what is missing?" then a search. Stops when nothing is missing, when nothing new turns up, or at SEARCH_STOP_USD. */
export async function researchRounds(base: AnswerPack, startUsd: number, d: RoundDeps): Promise<{ pack: AnswerPack; usd: number; rounds: { gaps: string[]; added: number }[] }> {
  let pack = base, usd = startUsd; const rounds: { gaps: string[]; added: number }[] = [], tried = new Set<string>();
  for (let r = 1; r <= MAX_ROUNDS; r++) {
    if (usd >= SEARCH_STOP_USD) { d.say("Budget for searching reached: writing now"); break; }
    d.say(r === 1 ? "Checking what the first read missed" : "Looking for what is still missing");
    const g = await d.findGaps(pack.passages); usd += g.usd;
    const qs = g.gaps.filter((q) => !tried.has(q.toLowerCase())); qs.forEach((q) => tried.add(q.toLowerCase()));
    if (!qs.length) { rounds.push({ gaps: [], added: 0 }); break; }
    d.say(`Round ${r + 1}: searching for ${qs.length === 1 ? "one gap" : `${qs.length} gaps`}`);
    const extra = await d.search(qs), m = mergePacks(pack, [extra]);
    rounds.push({ gaps: qs, added: m.added.length });
    if (!m.added.length) break;
    pack = m.pack; d.found(m.added);
  }
  return { pack, usd, rounds };
}
