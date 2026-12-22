/**
 * Two repairs made in code while the writer's [12] marks still say which passage each sentence came from:
 *  1. an older take with no date gets one, so a November slump can't read as today's;
 *     When several takes back one line, the date is that of the person the last sentence names (an October view read as December, seen Dec 22 2026).
 *     A sentence that carries a number from today's stats is left alone, so a current stat never looks weeks old;
 *  2. a take credited to the wrong person goes to the person who said it. Seen Dec 22 2026: Tim MacMahon on a show named after Brian Windhorst.
 */
import type { AnswerPack, Passage } from "./answerpack";
import { personKey } from "./answerpack";

const MARKS = /(?:\s?\[\d{1,3}(?:\s*,\s*\d{1,3})*\])+/g, OLD_DAYS = 10;
const MONTH = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\\.?", DATED = new RegExp(`\\b${MONTH} \\d{1,2}\\b|\\b(?:in|early|mid|late|since)[- ]${MONTH}\\b|\\b(?:January|February|March|April|June|July|August|September|October|November|December)\\b`);
const SAID = "(?:\\s*\\([^)]*\\))?(?:,)?\\s+(?:also\\s+|even\\s+|has\\s+|recently\\s+)?(?:said|says|called|calls|thinks|thought|noted|notes|argued|argues|pointed|points|wondered|questioned|described|describes|wrote|writes|expects|doubted|doubts)\\b";
const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const numbers = (s: string) => s.match(/\d+-\d+|\d+(?:\.\d+)?/g) ?? [];
/** True when the sentence has a number that is in the stats notes and not in the passages it cites. Notes print decimals and answers round them, so whole numbers match either way. */
export function hasCurrentStat(part: string, cited: string, notes: string): boolean {
  const own = new Set(numbers(cited)), now = new Set(numbers(notes).flatMap((n) => (/^[\d.]+$/.test(n) ? [n, String(Math.round(+n))] : [n])));
  return numbers(part).some((n) => (/-|\./.test(n) || +n >= 10) && !own.has(n) && now.has(n));
}
/** Trust labels are for the writer. One slipped out as "one Gold voice doubts it" (Dec 22 2026). */
export const noLabels = (s: string) => s.replace(/\b(?:Gold|Expert)(?:[- ](?:rated|level|tier))?(?= (?:voices?|analysts?|sources?)\b)/g, "top").replace(/\b(a|A)n top\b/g, "$1 top");
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), last = (s: string) => s.replace(/ (?:Jr|Sr)\.?$/, "").split(" ").pop()!;

/** The cited takes by the people the last sentence names. All of them when it names nobody, or names two people who were cited. */
function takesNamed(part: string, ps: Passage[]): Passage[] {
  const tail = part.trim().split(/(?<=[.!?])\s+/).pop()!, own = ps.filter((p) => p.speaker && /\s/.test(p.speaker) && new RegExp(`\\b${esc(last(p.speaker))}\\b`).test(tail));
  return own.length && new Set(own.map((p) => personKey(p.speaker!))).size === 1 ? own : ps;
}
export function stamp(raw: string, pack: AnswerPack): { text: string; log: string[] } {
  const log: string[] = [], speakers = [...new Set(pack.passages.map((p) => p.speaker).filter((s): s is string => !!s && /\s/.test(s)))], cutoff = Date.parse(pack.built) - OLD_DAYS * 86400_000;
  const notes = (pack.notes ?? []).map((n) => n.text).join("\n"); let section = "";
  const text = raw.split("\n").map((line) => {
    if (/^#{1,4}\s|^\*\*[^*]+\*\*$/.test(line)) { section = line; return line; }
    let out = "", from = 0, dated = DATED.test(section);
    for (const m of [...line.matchAll(MARKS)]) {
      let part = line.slice(from, m.index); const ps = (m[0].match(/\d+/g) ?? []).map((n) => pack.passages[+n - 1]).filter((p): p is Passage => !!p);
      if (ps.length) {
        const who = [...new Set(ps.map((p) => p.speaker))], blob = ps.map((p) => `${p.text} ${p.before ?? ""} ${p.relayed ?? ""} ${p.speaker ?? ""} ${p.episode ?? ""}`).join(" ").toLowerCase();
        if (who.length === 1 && who[0] && /\s/.test(who[0]) && !ps.some((p) => p.probably)) for (const s of speakers) {
          if (personKey(s) === personKey(who[0]) || blob.includes(last(s).toLowerCase())) continue; // the passage names them, so this may be a relayed view
          const re = new RegExp(`\\b(?:${esc(s)}|${esc(last(s))})(?=${SAID})`); if (last(s) === last(who[0]) && !new RegExp(`\\b${esc(s)}\\b`).test(part)) continue;
          if (re.test(part)) { part = part.replace(re, who[0]); log.push(`credit: ${s} -> ${who[0]}`); }
        }
        if (DATED.test(part)) dated = true;
        const src = takesNamed(part, ps);
        if (!dated && src.every((p) => Date.parse(p.date) < cutoff) && !hasCurrentStat(part, blob, notes)) {
          const d = day(src.map((p) => p.date).sort().pop()!), end = part.match(/[.!?]?["”]?\s*$/)![0];
          part = `${part.slice(0, part.length - end.length)}${/["”]/.test(end) ? `${end.trim()} (${d})` : ` (${d})${end}`}`; dated = true; log.push(`date: ${d}`);
        }
      }
      out += part + m[0]; from = m.index! + m[0].length;
    }
    return out + line.slice(from);
  }).join("\n");
  return { text: noLabels(text), log };
}
