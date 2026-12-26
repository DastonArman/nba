import { HEARD } from "./nameseed";

const SPELT = new Map(Object.entries(HEARD).map(([full, xs]) => [full, xs.split(" ")]));
const key = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\./g, "").replace(/\s+(jr|sr|ii|iii)$/, "").trim();
/** Other ways the transcripts write this person's name, given any stored spelling of the full name. */
export const heardAs = (names: string[]): string[] => [...new Set(names.flatMap((n) => SPELT.get(key(n)) ?? []))];
