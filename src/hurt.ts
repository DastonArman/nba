/**
 * What is wrong with a player, in two or three words ("right knee", "torn ACL", "rest"), read from ESPN's own note. Every page that says it asks here.
 * ESPN usually puts it in brackets after the name. About three notes in ten, often the serious injuries, say it only in the sentence. "" when the note doesn't say.
 */
const PART = "(?:ACL and MCL|ACL|MCL|PCL|UCL|AC joint|Achilles(?: tendon)?|rotator cuff|labrum|meniscus|patellar tendon|pectoral tendon|pectoral|hamstring|quadriceps|quad|groin|adductor|calf|thigh|shin|tibia|fibula|knee|ankle|foot|heel|toe|hip|pelvis|oblique|abdom(?:en|inal)|ribs?|shoulder|elbow|forearm|wrist|hand|finger|thumb|neck|nose|eye|jaw|(?:lower )?back(?= (?:injury|soreness|spasms?|tightness|strain|surgery|contusion|issue)))";
const SIDE = "(?:(?:right|left) )?", KIND = "(?: (?:bone bruise|strain|sprain|soreness|contusion|bruise|fracture|tear|tendinitis|tendinopathy|inflammation|spasms?|tightness))?";
const TORN = new RegExp(`\\b(?:torn|ruptured|fractured|broken|dislocated|sprained|strained) ${SIDE}${PART}\\b`, "i");
const SORE = new RegExp(`\\b${SIDE}${PART}\\b${KIND}`, "i");
const ELSE = /\b(rest(?= (?:purposes|day)| on)|illness|migraine|concussion protocol|concussion|personal reasons)\b/i;
/** ESPN's words are kept; only the capital that opens a phrase goes ("Achilles" and "ACL" stay). */
const low = (s: string) => s.replace(/[A-Za-z]+/g, (w) => (/^(?:Achilles|[A-Z]{2,4})$/.test(w) ? w : w.toLowerCase())).trim();
export function whatHurts(note: string | null | undefined): string {
  const t = String(note ?? ""), said = /^[^()]{2,40}\(([a-z][a-z \-/]{2,39})\)/i.exec(t)?.[1];
  if (said) return low(said);
  // "a sprained right MCL sprain" is one sprain
  const m = TORN.exec(t)?.[0] ?? SORE.exec(t)?.[0] ?? ELSE.exec(t)?.[0] ?? /\(([a-z][a-z \-/]{2,39})\)/i.exec(t)?.[1] ?? "";
  return low(m);
}
