/**
 * What is wrong with a player, in two or three words ("right knee", "torn ACL", "rest"), read from ESPN's own note. Every page that says it asks here.
 * ESPN usually puts it in brackets after the name. About three notes in ten, often the serious injuries, say it only in the sentence. "" when the note doesn't say.
 */
const PART = "(?:ACL and MCL|ACL|MCL|PCL|UCL|AC joint|Achilles(?: tendon)?|rotator cuff|labrum|meniscus|patellar tendon|pectoral tendon|pectoral|hamstring|quadriceps|quad|groin|adductor|calf|thigh|shin|tibia|fibula|knee|ankle|foot|heel|toe|hip|pelvis|oblique|abdom(?:en|inal)|ribs?|shoulder|elbow|forearm|biceps?|arm|wrist|hand|finger|thumb|neck|nose|eye|jaw|(?:lower )?back(?= (?:injury|soreness|spasms?|tightness|strain|surgery|contusion|issue)))";
const SIDE = "(?:(?:right|left) )?", KIND = "(?: (?:bone bruise|strain|sprain|soreness|contusion|bruise|fracture|tear|tendinitis|tendinopathy|inflammation|spasms?|tightness))?";
/** "a muscle strain/deep bruise in his right arm": the kind before the part, so it is turned around (Flagg, Dec 31 2026: the list said "no reason given"). */
const KIND_IN = new RegExp(`\\b(bone bruise|strain|sprain|soreness|contusion|bruise|fracture|tear|tendinitis|tendinopathy|inflammation|spasms?|tightness)\\b[^.()]{0,24}? (?:in|of|to) (?:his|the) (${SIDE}${PART})(?![\\w-])`, "i");
const TORN = new RegExp(`\\b(?:torn|ruptured|fractured|broken|dislocated|sprained|strained) ${SIDE}${PART}\\b`, "i");
const SORE = new RegExp(`\\b${SIDE}${PART}\\b${KIND}`, "i");
const ELSE = /\b(rest(?= (?:purposes|day)| on)|illness|migraine|concussion protocol|concussion|personal reasons)\b/i;
/** ESPN's words are kept; only the capital that opens a phrase goes ("Achilles" and "ACL" stay). */
const low = (s: string) => s.replace(/[A-Za-z]+/g, (w) => (/^(?:Achilles|[A-Z]{2,4})$/.test(w) ? w : w.toLowerCase())).trim();
export function whatHurts(note: string | null | undefined): string {
  const t = String(note ?? ""), said = /^[^()]{2,40}\(([a-z][a-z \-/]{2,39})\)/i.exec(t)?.[1];
  if (said) return low(said);
  // "a sprained right MCL sprain" is one sprain
  const turned = KIND_IN.exec(t), m = TORN.exec(t)?.[0] ?? (turned ? `${turned[2]} ${turned[1]}` : null) ?? SORE.exec(t)?.[0] ?? ELSE.exec(t)?.[0] ?? /\(([a-z][a-z \-/]{2,39})\)/i.exec(t)?.[1] ?? "";
  return low(m);
}
/** ESPN puts a trade in its injury report: "Green was traded to the Wizards on Tuesday", status day-to-day (Dec 29 2026: Davis, not hurt, stood on our list of hurt players). */
export const DEAL = /\b(?:was|were|been|being|is|are|got|gets) (?:being )?traded\b|\b(?:is|are) trading\b|\btrade pending\b|\(trade\)/i;
/** An injury in the longer text, which runs on about other things: "could end up back with the Warriors" is not a back. */
const NAMED = new RegExp(`\\b(?:torn|ruptured|fractured|broken|dislocated|sprained|strained) ${SIDE}${PART}\\b|\\b${SIDE}${PART} (?:injury|surgery|bone bruise|strain|sprain|soreness|contusion|bruise|fracture|tear|tendinitis|tendinopathy|inflammation|spasms?|tightness)\\b|\\billness\\b`, "i");
/** What is wrong with him, also when a trade has taken the place of the injury in the short note. */
export const hurtIs = (c: string | null | undefined, lc?: string | null): string => whatHurts(c) || (DEAL.test(c ?? "") ? low(NAMED.exec(lc ?? "")?.[0] ?? "") : "");
/** On the report because he was traded, with no injury named: he may miss a game, but he isn't hurt. */
export const onlyTraded = (c: string | null | undefined, lc?: string | null): boolean => DEAL.test(c ?? "") && !hurtIs(c, lc).replace(/^trade(?: pending)?$/, "");
/**
 * The injury in a word or two for a line beside his name ("knee bone bruise", "hamstring strain", "torn ACL"): Deanna's question about anyone who is out is always what the injury is, "very basic info" (Daston, Dec 29 2026).
 * Left or right goes, and so does what a fan has no use for; more than `most` letters leaves only the part of the body. "" when ESPN's note doesn't say: never fill it in.
 */
export const hurtShort = (c: string | null | undefined, lc?: string | null, most?: number): string => shortHurt(hurtIs(c, lc), most);
/** The same from words already read (`hurtIs`, `whatHurts`). `most` = 0 leaves the part of the body alone, for the tightest spots. */
export function shortHurt(what: string, most = 20): string {
  const w = what.replace(/^trade(?: pending)?$/, "").replace(/\b(?:left|right|external|internal|muscle) /g, "").replace(/ (?:injury management|injury|reasons|purposes|protocol)$/, "").replace(/-like symptoms$/, "").replace(/\bcontusion\b/, "bruise").replace(/\blumbar spine\b/, "back").replace(/ \/ .*$/, "").replace(/ and MCL$/, "")
    .replace(/^ruptured\b/, "torn").replace(/^fractured\b/, "broken").replace(/\b(Achilles|pectoral) tendon\b/, "$1").replace(/\bpatellar\b/, "knee").replace(/\bquadriceps\b/, "quad").trim();
  return w.length <= most ? w : new RegExp(`\\b(?:${PART}|back)\\b`, "i").exec(w)?.[0] ?? w;
}
