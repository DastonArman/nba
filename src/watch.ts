/** Where a game can be watched from New York. */
import type { GameRow, Side } from "./live";

const NATIONAL = /^(ESPN|ESPN2|ABC|NBC|NBCSN|NBC Sports Network|Peacock|Prime Video|Prime|Amazon Prime|NBA TV|TNT|truTV|Max)$/i;
const NY_LOCAL = /\b(MSG|YES)\b/i; // ESPN writes e.g. "MSG", "DAZN (YES)"
const NY_TEAMS = new Set(["18", "17"]); // Knicks, Nets

export interface Tv { chips: string[]; cantWatch: boolean; national: boolean }

/** Chips to show and the NYC blackout flag: a Knicks or Nets game with no national TV is MSG/YES only, and League Pass blacks it out in New York. */
export function tvChips(g: Pick<GameRow, "tv" | "home" | "away">): Tv {
  const national = g.tv.filter((n) => NATIONAL.test(n.trim()));
  const ny = g.tv.filter((n) => NY_LOCAL.test(n.trim()));
  const nyGame = NY_TEAMS.has(g.home.id) || NY_TEAMS.has(g.away.id);
  if (national.length) return { chips: [...new Set(national.map((n) => (/prime/i.test(n) ? "Prime" : /^(NBCSN|NBC Sports Network)$/i.test(n.trim()) ? "Peacock" : n)))], cantWatch: false, national: true };
  if (nyGame) return { chips: ny.length ? [...new Set(ny.map((n) => n.match(NY_LOCAL)![1].toUpperCase()))] : ["MSG/YES"], cantWatch: true, national: false };
  return { chips: ["League Pass"], cantWatch: false, national: false };
}

export type { Side };
