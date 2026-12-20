/**
 * Rough Watch Score for tonight's board (seed weights from the project spec; tune later).
 * Player-to-team placement comes ONLY from the stats DB (ESPN rosters), injuries from ESPN's report there.
 * Tiers: Must watch >= 60, Maybe 30-59, Skip < 30.
 */
import type { GameRow, Side } from "./live";

export const PLAYER_W: Record<string, number> = {
  "anthony edwards": 60, "lamelo ball": 60, "stephen curry": 55, "lebron james": 35,
  "luka doncic": -25, "nikola jokic": -10, "kevin durant": -10, "jayson tatum": -10, "jaylen brown": -10,
};
/** Team weights by ESPN team id (stable ids, not names). */
export const TEAM_W: Record<string, { w: number; label: string }> = {
  "9": { w: 50, label: "Warriors" }, "18": { w: 45, label: "Knicks" }, "20": { w: 35, label: "Sixers" }, "10": { w: 20, label: "Rockets" }, "24": { w: 10, label: "Spurs" },
};
const NATIONAL = /^(ESPN|ESPN2|ABC|NBC|Peacock|Prime Video|Prime|Amazon Prime|NBA TV|TNT|truTV|Max)$/i;
const NY_LOCAL = /\b(MSG|YES)\b/i; // ESPN writes e.g. "MSG", "DAZN (YES)"
const NY_TEAMS = new Set(["18", "17"]); // Knicks, Nets

export interface StarRow { name_norm: string; team_espn_id: string | null; status: string | null }
export interface Tv { chips: string[]; cantWatch: boolean; national: boolean }
export interface Watch { score: number; tier: "Must watch" | "Maybe" | "Skip"; why: string[] }

/** Chips to show and the NYC blackout flag: a Knicks or Nets game with no national TV is MSG/YES only, and League Pass blacks it out in New York. */
export function tvChips(g: Pick<GameRow, "tv" | "home" | "away">): Tv {
  const national = g.tv.filter((n) => NATIONAL.test(n.trim()));
  const ny = g.tv.filter((n) => NY_LOCAL.test(n.trim()));
  const nyGame = NY_TEAMS.has(g.home.id) || NY_TEAMS.has(g.away.id);
  if (national.length) return { chips: [...new Set(national.map((n) => (/prime/i.test(n) ? "Prime" : n)))], cantWatch: false, national: true };
  if (nyGame) return { chips: ny.length ? [...new Set(ny.map((n) => n.match(NY_LOCAL)![1].toUpperCase()))] : ["MSG/YES"], cantWatch: true, national: false };
  return { chips: ["League Pass"], cantWatch: false, national: false };
}

const pct = (rec: string) => { const m = rec.match(/^(\d+)-(\d+)/); return m && +m[1] + +m[2] >= 10 ? +m[1] / (+m[1] + +m[2]) : null; };

/** Injuries never adjust finished games. */
export function watchScore(g: GameRow, stars: StarRow[], tv: Tv): Watch {
  let score = 0; const why: string[] = [];
  const add = (n: number, label: string) => { if (!n) return; score += n; why.push(`${label} ${n > 0 ? "+" : "−"}${Math.abs(n)}`); };
  const ids = [g.away.id, g.home.id];
  for (const [i, id] of ids.entries()) {
    const t = TEAM_W[id]; if (!t) continue;
    add(t.w, t.label);
    if (id === "10") { const opp = ids[1 - i] === g.home.id ? g.home : g.away; const p = pct(opp.record); if (p != null && p >= 0.6) add(30, "Rockets vs strong team"); }
  }
  for (const s of stars) {
    if (!s.team_espn_id || !ids.includes(s.team_espn_id)) continue;
    const w = PLAYER_W[s.name_norm]; if (w == null) continue;
    const name = s.name_norm.replace(/\b\w/g, (c) => c.toUpperCase());
    const st = g.state === "post" ? "" : String(s.status ?? "");
    if (/^out$/i.test(st)) { if (w > 0) add(-15, `${name} out`); else add(10, `${name} out`); }
    else if (/day-to-day|questionable|doubtful/i.test(st)) add(Math.round(w / 2), `${name} (questionable)`);
    else add(w, name);
  }
  if (tv.national) add(10, "National TV");
  if (tv.cantWatch) add(-20, "Blacked out");
  return { score, tier: score >= 60 ? "Must watch" : score >= 30 ? "Maybe" : "Skip", why };
}

export async function loadStars(db: D1Database | undefined): Promise<StarRow[]> {
  if (!db) return [];
  const names = Object.keys(PLAYER_W);
  const q = `SELECT p.name_norm, p.team_espn_id, i.status FROM players p LEFT JOIN injury_latest i ON i.player_id = p.player_id WHERE p.active = 1 AND p.name_norm IN (${names.map(() => "?").join(",")})`;
  return (await db.prepare(q).bind(...names).all<StarRow>()).results;
}
export type { Side };
