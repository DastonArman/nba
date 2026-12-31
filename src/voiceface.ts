/**
 * The picture beside a voice from the shows, by the name we show for him (Daston, Dec 31 2026: "I want to add ... media and journalists and our podcast and video and article authors"). The only place that turns such a name into a drawing.
 * Only a name we are sure of gets one: never "Probably Zach Lowe", a guest or a first name alone. Someone nobody has drawn gets "": his name stands alone, never a stand-in figure.
 */
import { personKey } from "./answerpack";
import { hasPoster, poster, voicePid } from "./playerart";
import { VOICES } from "./voiceface.data";

// made on first use: answerpack.ts and this file reach each other through the pages they serve
let made: { at: Map<string, number>; list: [key: string, name: string][] } | null = null;
const voices = () => (made ??= { at: new Map(VOICES.map((n, i) => [personKey(n), voicePid(i + 1)])), list: VOICES.map((n) => [personKey(n), n.replace(/ Jr\.$/, "")]) });
export const voiceFace = (name: string | null | undefined, size: number): string => { const pid = voices().at.get(personKey(name ?? null)); return hasPoster(pid) ? poster({ pid, team: null }, size, true, true) : ""; };
const VERB = "says?|said|thinks?|thought|calls?|called|notes?|noted|argues?|argued|has argued|sees|saw|likes?|liked|gives?|gave|believes?|believed|expects?|expected|wonders?|wondered|worries|worried|doubts?|doubted|points?|pointed|puts?|picks?|picked|would|warns?|warned|adds?|added|credits?|credited";
const SAYS = new RegExp(`(\\p{Lu}[\\p{L}'’.-]+(?: \\p{Lu}[\\p{L}'’.-]+)+) (?:${VERB})(?![\\p{L}])`, "gu");
const word = (w: string) => new RegExp(`(?<![\\p{L}\\d])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\d])`, "u");
/** A point's bold words as a key that is the same before and after the browser has dressed them: letters and digits only (`vk` in src/chatui.ts). */
export const pointKey = (head: string) => head.replace(/[^\p{L}\d]/gu, "").toLowerCase();
/**
 * The points of an answer that are one expert's view, and his face for each: it takes the place of the dot (Daston's pick "Both", Dec 31 2026, for his own answers and the card on a shared one).
 * One expert only, drawn, by his full name, and the first person the point names: a face beside "Kris Dunn is the best defender Denver has had, and Steve Jones agrees" would look like Dunn. A point with two experts, or with a player named before him, keeps its dot.
 * Only points that are finished (a line after them): a second name can still come. `players`: the players named in the answer, as written.
 */
export function voicePoints(text: string, players: string[], whole = true): Record<string, string> {
  const out: Record<string, string> = {}, lines = text.replace(/⟦[\d,]*⟧?/g, "").split("\n"); if (!whole) lines.pop();
  const named = voices().list.filter(([, n]) => word(n).test(text));
  for (const l of lines) {
    const m = /^\s*[-*•]\s+\*\*([^*]+?):?\*\*:?\s+(.+)$/.exec(l); if (!m) continue;
    const body = m[2].replace(/\*/g, ""), all = `${m[1].replace(/[.!?]$/, "")}. ${body}`, who = named.filter(([, n]) => word(n).test(all)); if (who.length !== 1) continue;
    const [key, name] = who[0], at = all.search(word(name)), rest = all.replaceAll(name, ""), last = name.split(" ").at(-1)!;
    if (named.some(([k, n]) => k !== key && n.split(" ").at(-1) !== last && word(n.split(" ").at(-1)!).test(rest))) continue;
    if ([...all.matchAll(SAYS)].some((x) => !x[1].endsWith(name) && !name.startsWith(x[1]))) continue; // someone nobody has drawn has a say in it too
    if (players.some((p) => word(p).test(all.slice(0, at)))) continue;
    out[pointKey(m[1])] = voiceFace(name, 34);
  }
  return out;
}
/** For a short list where each has a face: all of them, or none when one is missing, so the words stay in one line. */
export const voiceFaces = (names: string[], size: number): string[] => { const f = names.map((n) => voiceFace(n, size)); return f.every(Boolean) ? f : names.map(() => ""); };
