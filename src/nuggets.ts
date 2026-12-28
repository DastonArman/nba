// "Found so far" lines for the waiting screen (Daston, Dec 26 2026): short real quotes from the passages the search found.
// Rules: every line is an exact stretch of a passage's own words (so it can't say anything the library didn't), at most 15 words, with who said it and when.
import type { Passage } from "./answerpack";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (d: string) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(d); return m ? `${MON[+m[2] - 1]} ${+m[3]}` : ""; };
const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const FILLER = /^(yeah|so|um|uh|well|okay|right|and|but|like|i mean|you know)\b[,\s]*/i;

/** The words that say a sentence is about what was asked: a player's last name, a team's city and nickname. */
export const aboutWords = (subjects: { name: string; kind: "player" | "team" }[]): string[] =>
  subjects.flatMap((s) => { const w = s.name.replace(/ (?:Jr|Sr|II|III|IV)\.?$/, "").split(/\s+/); return s.kind === "team" ? [w.slice(0, -1).join(" "), /^Blazers$/i.test(w[w.length - 1]) ? "Blazers" : w[w.length - 1]] : [w[w.length - 1]]; }).filter((w) => w.length > 2);

/**
 * Up to `max` lines. A line is one sentence of 8 to 15 words that holds a number or a name, from the best-scored passages, one per speaker and episode.
 * When the question names a player or team (`about`), the sentence has to name one of them: a long turn found for the Rockets also holds small talk,
 * and "New Year's here now, All-Star be here before you know it" was shown under "Why did the Rockets lose today" (Dec 28 2026).
 */
export function nuggetsOf(passages: Passage[], max = 6, about: string[] = []): string[] {
  const on = about.length ? new RegExp(`\\b(?:${about.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "i") : null;
  const out: string[] = [], seen = new Set<string>();
  for (const p of [...passages].filter((x) => !x.gist && x.seg > 0).sort((a, b) => b.score - a.score)) {
    const key = `${p.item}|${p.speaker ?? ""}`; if (seen.has(key)) continue;
    const sents = clean(p.text).split(/(?<=[.!?])\s+/).map((s) => s.replace(FILLER, "").replace(/^[“"…\s]+|[”"…\s]+$/g, "")).filter((s) => { const n = s.split(" ").length; return n >= 8 && n <= 15 && (!on || on.test(s)); });
    const pick = sents.find((s) => /\d/.test(s)) ?? sents.find((s) => /\b[A-Z][a-z]{2,}\b/.test(s.slice(1)));
    if (!pick || !p.speaker) continue;
    seen.add(key); out.push(`“${pick}” ${p.speaker.trim().split(" ").slice(-1)[0]}, ${day(p.date)}`);
    if (out.length >= max) break;
  }
  return out;
}
