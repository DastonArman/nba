/**
 * Trades ESPN has reported but not made yet: who is on the way to which team. ESPN moves the men on its rosters only when a deal is official, often the next morning
 * (Dec 29 2026: Anthony Davis to the Warriors was known at 1:30 PM ET), and says who goes where in the notes of its injury report: "Green was traded to the Wizards on Tuesday as part of a deal that sends Anthony Davis to the Warriors".
 * Team strength counts such a deal at once (`knownMen` in src/teamrating.ts); rosters and pages wait for ESPN. Never read from a headline or a post.
 * A deal counts only when it can be read at both ends, somebody going each way: taking a star in without taking anyone out tested worse than doing nothing (see `rateTeams`). It stops counting when ESPN has moved the men,
 * when no note speaks of the trade any more, when one says it is off, and after `DAYS` whatever the notes say.
 */
import { DEAL } from "./hurt";

export interface TradeNote { pid: number; c: string; ra: string }
export interface Man { pid: number; name: string; team: string; /** his note in the injury report now */ c?: string | null }
export interface TeamName { id: string; name: string }
export interface Move { from: string; to: string; at: string }
export const DAYS = 5;
const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[‘’]/g, "'").replace(/\./g, "").trim();
const OFF = /\b(?:void(?:ed|ing)?|rescind(?:ed|ing)?|fell through|fall(?:en|ing|s) through|called off|nixed|collapsed)\b/i;

/** Every way ESPN's notes name a team: "the Wizards", "Washington", "Washington Wizards". A city with two teams names neither. */
function teamWords(teams: TeamName[]): { re: string; id: (s: string) => string } {
  const at = new Map<string, Set<string>>(), add = (w: string, id: string) => (at.get(w.toLowerCase()) ?? at.set(w.toLowerCase(), new Set()).get(w.toLowerCase())!).add(id);
  for (const t of teams) { const w = t.name.split(" "), k = t.name === "Portland Trail Blazers" ? 2 : 1, city = w.slice(0, -k).join(" "); add(t.name, t.id); add(w.slice(-k).join(" "), t.id); add(city === "LA" ? "Los Angeles" : city, t.id); }
  const sure = [...at].filter(([, s]) => s.size === 1).map(([w]) => w).sort((a, b) => b.length - a.length);
  return { re: sure.join("|"), id: (s) => [...at.get(s.toLowerCase())!][0] };
}

export function reportedMoves(notes: TradeNote[], men: Man[], teams: TeamName[], now: Date): Map<number, Move> {
  const out = new Map<number, Move>(), T = teamWords(teams); if (!teams.length || !notes.length) return out;
  const HIM = new RegExp(`\\b(?:was|were|is being|is|has been|got) (?:traded|dealt)\\b(?:(?! to )[^.;])*? to (?:the )?(${T.re})\\b`, "i"), OTHERS = new RegExp(`\\bsend(?:s|ing)? ([^.;]{3,120}?) to (?:the )?(${T.re})\\b`, "gi");
  const by = new Map(men.map((m) => [m.pid, m])), named = new Map<string, Man | null>(); for (const m of men) { const k = fold(m.name); named.set(k, named.has(k) ? null : m); } // two men with one name: neither
  const talk = (m: Man | undefined) => !!m && DEAL.test(m.c ?? ""), off = (m: Man | undefined) => OFF.test(m?.c ?? "");
  for (const n of [...notes].sort((a, b) => a.ra.localeCompare(b.ra))) {
    if (!(+now - Date.parse(n.ra) < DAYS * 86400_000) || OFF.test(n.c)) continue;
    const src = by.get(n.pid), still = !!src && (src.c ?? "") === n.c, put = (m: Man | undefined | null, to: string) => { if (m && !off(m) && !off(src) && (still || talk(m))) out.set(m.pid, { from: m.team, to, at: n.ra }); };
    const him = HIM.exec(n.c); if (him) put(src, T.id(him[1]));
    for (const x of n.c.matchAll(OTHERS)) for (const name of x[1].split(/,| and | & /)) put(named.get(fold(name)), T.id(x[2]));
  }
  for (const [pid, m] of out) if (m.from === m.to) out.delete(pid); // ESPN has moved him
  for (let cut = true; cut; ) { cut = false; const gives = new Set([...out.values()].map((m) => m.from)), gets = new Set([...out.values()].map((m) => m.to)); for (const [pid, m] of out) if (!gives.has(m.to) || !gets.has(m.from)) { out.delete(pid); cut = true; } }
  return out;
}

/** The notes and team names `reportedMoves` reads. */
export async function readReported(qs: (sql: string, binds?: unknown[]) => Promise<any[]>, men: Man[], now: Date): Promise<Map<number, Move>> {
  const [notes, teams] = await Promise.all([qs("SELECT player_id pid, short_comment c, reported_at ra FROM injury_history WHERE kind='set' AND reported_at >= ? AND (short_comment LIKE '%trade%' OR short_comment LIKE '%dealt%' OR short_comment LIKE '%send%')", [new Date(+now - DAYS * 86400_000).toISOString()]), qs("SELECT espn_id id, name FROM teams WHERE espn_id IS NOT NULL")]);
  return reportedMoves(notes as TradeNote[], men, teams.filter((t) => t.name).map((t) => ({ id: String(t.id), name: String(t.name) })), now);
}
