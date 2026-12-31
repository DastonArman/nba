/**
 * What a player is called on the site: "KD", "Wemby", "Steph", "Embiid". The only home of short names; anything that shows a player in a tight space reads
 * `shortNames` (several players shown together) or `shortName` (one). The test for a name is whether a casual fan knows who it is at a glance.
 *
 * Only where it is tight: a row with room shows the full name (Daston, Dec 29 2026: "a spot where you have room to just put their full name instead of their short name").
 *
 *  1. Someone fans call something other than his last name, or a star who owns a shared last name, is in CALLED.
 *  2. Everyone else is his last name, so a rookie or a call-up needs no entry.
 *  3. A last name that says nothing alone (shared, someone else's first name, a city or a plain word) shows the full name.
 *
 * Chosen Dec 27 2026 from how the library's hosts say each name, counted only in episodes that say his full name and no namesake's. Transcripts misspell bare
 * first names ("Shea", "Denny"), so those spellings were counted too. Where hosts really use a short, clear name, it wins over the last name: "Podz" is Daston's favorite kind (Dec 27 2026). Daston's own picks are marked: don't change them.
 */
import { normName } from "../stats/src/norm";

/** Keyed like `players.name_norm`. */
export const CALLED: Record<string, string> = {
  // Daston's picks, Dec 27 2026 (Embiid, Maxey, Tatum, Jokic, Sengun and Flagg are his too, and are last names already)
  "kevin durant": "KD", "victor wembanyama": "Wemby", "damian lillard": "Dame", "lebron james": "LeBron", "shai gilgeous alexander": "SGA", "jaylen brown": "JB", "amen thompson": "Amen", "luka doncic": "Luka", "kyrie irving": "Kyrie", "jaren jackson": "JJJ",
  // hosts use this far more than the last name
  "stephen curry": "Steph", "giannis antetokounmpo": "Giannis", "lamelo ball": "LaMelo", "anthony edwards": "Ant", "kawhi leonard": "Kawhi", "draymond green": "Draymond", "klay thompson": "Klay", "ausar thompson": "Ausar", "zion williamson": "Zion",
  "cade cunningham": "Cade", "chet holmgren": "Chet", "bam adebayo": "Bam", "paolo banchero": "Paolo", "franz wagner": "Franz", "scoot henderson": "Scoot", "deni avdija": "Deni", "og anunoby": "OG", "trae young": "Trae", "anthony davis": "AD",
  "karl anthony towns": "KAT", "kentavious caldwell pope": "KCP", "michael porter": "MPJ", "yaxel lendeborg": "Yaxel", "tari eason": "Tari", "ayo dosunmu": "Ayo", "jabari smith": "Jabari", "rui hachimura": "Rui", "dejounte murray": "Dejounte", "brandin podziemski": "Podz", "jalen williams": "J-Dub", "sandro mamukelashvili": "Mamu", "bronny james": "Bronny",
  // the one people mean by a shared last name; the others show their full name
  "donovan mitchell": "Mitchell", "scottie barnes": "Barnes", "dylan harper": "Harper", "norman powell": "Powell", "brandon ingram": "Ingram", "andrew nembhard": "Nembhard", "reed sheppard": "Sheppard",
  "darryn peterson": "Peterson", "brook lopez": "Lopez", "max christie": "Christie", "dillon brooks": "Brooks", "mikal bridges": "Bridges",
  // a full name, the way it is said
  "naz reid": "Naz Reid", "herbert jones": "Herb Jones", "cameron johnson": "Cam Johnson", "cameron thomas": "Cam Thomas", "robert williams": "Rob Williams", "moritz wagner": "Mo Wagner", "p j washington": "PJ Washington", "yanic konan niederhauser": "Niederhauser",
};
const set = (s: string) => new Set(s.split(" "));
/** Last names that don't say who on their own. Surnames of the players above are added by the code. */
const VAGUE = new Set([
  ...set("johnson wiggins wilson carter george harper robinson white williams brown mann nelson porter sharpe allen anderson miller collins jones smith bryant thomas martin green reed jackson murray nance walker dunn spencer black gillespie champagnie davis king lee hill moore scott taylor clark"), // shared now, or common enough that the next draft brings another
  ...set("dennis austin cooper payton grant ryan jordan isaac bradley walter paul james harrison"), // someone else's first name
  ...set("joe washington battle post love wade houston hall small key fall dick jerome"), // a plain word, a city, or a retired star
]);
const SUFFIX = /\s+(?:Jr\.?|Sr\.?|II|III|IV|V)$/;
/** The name without "Jr." and without accents, which one source writes and the next leaves out. */
const plain = (full: string) => full.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(SUFFIX, "");
const lastOf = (full: string) => plain(full).split(" ").slice(1).join(" ");
const OWNED = new Set(Object.keys(CALLED).map((n) => n.split(" ").pop()!));

/** One player, from his full name. */
export function shortName(full: string): string {
  const said = CALLED[normName(full)]; if (said) return said;
  const last = lastOf(full), key = normName(last); if (!last) return full.trim();
  return VAGUE.has(key) || OWNED.has(key) ? plain(full) : last[0].toUpperCase() + last.slice(1);
}
const OWNERS = Object.keys(CALLED).map((n) => n.split(" ").pop()!);
/** What a man is called in running text beside his full name. `nick`: a name only he has ("Steph", "KD"), so it says who without his full name near. `last`: his last name, once the text is known to be about him ("Curry"); "" when it could be someone else's. */
export function inText(full: string): { nick: string; last: string } {
  const last = lastOf(full), k = normName(last), said = CALLED[normName(full)] ?? "", owners = OWNERS.filter((x) => x === k).length;
  return { nick: said && normName(said) !== k && !/ /.test(said) && said !== "Amen" ? said : "", last: !last || VAGUE.has(k) || owners > (said ? 1 : 0) ? "" : last };
}
/** Players shown together, full name to short name. Two who would read the same both get their full name. */
export function shortNames(fulls: Iterable<string>): Map<string, string> {
  const all = [...new Set(fulls)], out = new Map(all.map((f) => [f, shortName(f)])), n = new Map<string, number>();
  for (const s of out.values()) n.set(s, (n.get(s) ?? 0) + 1);
  for (const [f, s] of out) if (n.get(s)! > 1 && !CALLED[normName(f)]) out.set(f, plain(f));
  const again = new Map<string, number>(); for (const s of out.values()) again.set(s, (again.get(s) ?? 0) + 1);
  for (const [f, s] of out) if (again.get(s)! > 1 && !CALLED[normName(f)]) out.set(f, f); // the same name but for "Jr."
  return out;
}

/** Whether a capital letter after `before` can be the start of a name, and not its second word. */
export const startsSentence = (before: string) => LEADS.test(before);
export const plainName = (full: string) => full.trim().replace(SUFFIX, "");
export const LEADS = /(?:^|[.!?:;,(]\s*|\b(?:If|With|Without|Losing|Missing|Guarding|When|While|And|But|Even|Can|Has|Is|As|After|Before|Both|Only|Since|Because|Unless|So|Then|Now|For|On|To|From|By|No)\s+)$/;
/** Players with a nickname who are written out in full in a text: a star who sat is in no box score, but the page still says "Luka". */
export function writtenOut(text: string): string[] {
  const w = text.split(/\s+/).map((x) => x.replace(/^[^\p{L}]+|['’]s?\W*$|[^\p{L}]+$/gu, ""));
  return w.slice(1).map((x, i) => `${w[i]} ${x}`).filter((n) => /^\p{Lu}\S* \p{Lu}/u.test(n) && Object.hasOwn(CALLED, normName(n)));
}
/** The same names inside a sentence a model wrote, so a page never lists "Luka" and then says "Doncic". `fulls` is everyone in the game. A quote stays as it was said, and a last name that could be somebody else is left alone (except "James" with both Jameses in the game: nobody calls Bronny that). */
export function inShort(text: string, fulls: Iterable<string>): string {
  const called = shortNames(new Map([...fulls, ...writtenOut(text)].map((n) => [normName(n), n] as const).reverse()).values()), to = new Map<string, string>(), lasts = new Map<string, string[]>();
  for (const [f, s] of called) { to.set(f, s); to.set(plain(f), s); const l = lastOf(f); if (l && s !== "Bronny") lasts.set(l, [...(lasts.get(l) ?? []), s]); }
  const bare = new Map([...lasts].filter(([l, s]) => new Set(s).size === 1 && !s[0].endsWith(l)).map(([l, s]) => [l, s[0]]));
  const words = [...new Set([...to.keys(), ...bare.keys()])].sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")); if (!words.length) return text;
  const re = new RegExp(`(?<![\\p{L}\\d'’-])(?:${words.join("|")})(?![\\p{L}\\d-])`, "gu");
  return text.split(/(“[^”]*”|"[^"]*")/).map((part, i) => (i % 2 ? part : part.replace(re, (w, at: number) => {
    if (to.has(w)) return to.get(w)! + (/\.$/.test(w) && /^(?:$|\s+\p{Lu})/u.test(part.slice(at + w.length)) ? "." : ""); // the dot in "Jr." also ended the sentence
    const before = part.slice(0, at), someoneElse = /\p{Lu}[\p{L}.'’-]*\s+$/u.test(before) && !LEADS.test(before), more = VAGUE.has(normName(w)) && /^\s+\p{Lu}/u.test(part.slice(at + w.length));
    return someoneElse || more ? w : bare.get(w)!;
  }))).join("");
}
