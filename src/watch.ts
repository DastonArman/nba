/**
 * Rough Watch Score for tonight's board (seed weights from the project spec; tune later).
 * Player-to-team placement comes ONLY from the stats DB (ESPN rosters), injuries from ESPN's report there.
 */
import type { GameRow, Side } from "./live";

/** Favorites only (no dislike penalties). Boosts are modest so a bad team you like can't outrank a great matchup. */
export const PLAYER_W: Record<string, number> = { "anthony edwards": 30, "lamelo ball": 30, "stephen curry": 28, "lebron james": 18 };
/** Team boosts by ESPN team id (stable ids, not names). */
export const TEAM_W: Record<string, { w: number; label: string }> = {
  "9": { w: 25, label: "Warriors" }, "18": { w: 22, label: "Knicks" }, "20": { w: 18, label: "Sixers" }, "10": { w: 10, label: "Rockets" }, "24": { w: 5, label: "Spurs" },
};
const NATIONAL = /^(ESPN|ESPN2|ABC|NBC|NBCSN|NBC Sports Network|Peacock|Prime Video|Prime|Amazon Prime|NBA TV|TNT|truTV|Max)$/i;
const NY_LOCAL = /\b(MSG|YES)\b/i; // ESPN writes e.g. "MSG", "DAZN (YES)"
const NY_TEAMS = new Set(["18", "17"]); // Knicks, Nets

const NAMES: Record<string, string> = { "lamelo ball": "LaMelo Ball", "lebron james": "LeBron James" }; // the rest are plain capitals

export interface StarRow { name_norm: string; team_espn_id: string | null; status: string | null }
export interface Tv { chips: string[]; cantWatch: boolean; national: boolean }
export interface Watch { score: number; tier: "Must watch" | "Maybe" | "Skip"; why: string[] }

/** Chips to show and the NYC blackout flag: a Knicks or Nets game with no national TV is MSG/YES only, and League Pass blacks it out in New York. */
export function tvChips(g: Pick<GameRow, "tv" | "home" | "away">): Tv {
  const national = g.tv.filter((n) => NATIONAL.test(n.trim()));
  const ny = g.tv.filter((n) => NY_LOCAL.test(n.trim()));
  const nyGame = NY_TEAMS.has(g.home.id) || NY_TEAMS.has(g.away.id);
  if (national.length) return { chips: [...new Set(national.map((n) => (/prime/i.test(n) ? "Prime" : /^(NBCSN|NBC Sports Network)$/i.test(n.trim()) ? "Peacock" : n)))], cantWatch: false, national: true };
  if (nyGame) return { chips: ny.length ? [...new Set(ny.map((n) => n.match(NY_LOCAL)![1].toUpperCase()))] : ["MSG/YES"], cantWatch: true, national: false };
  return { chips: ["League Pass"], cantWatch: false, national: false };
}

const pct = (rec: string) => { const m = rec.match(/^(\d+)-(\d+)/); return m && +m[1] + +m[2] >= 10 ? +m[1] / (+m[1] + +m[2]) : 0.5; };

/**
 * Matchup first: both teams' win% (0-100 for two .500 teams = 50) plus up to 15 for an even matchup,
 * then favorites, national TV +10, NYC blackout -20. Injuries never adjust finished games.
 * Tiers: Must watch >= 75, Maybe 55-74, Skip < 55. The board ranks the night best first.
 */
export function watchScore(g: GameRow, stars: StarRow[], tv: Tv): Watch {
  let score = 0; const why: string[] = [];
  const add = (n: number, label: string) => { n = Math.round(n); if (!n) return; score += n; why.push(`${label} ${n > 0 ? "+" : "−"}${Math.abs(n)}`); };
  const pa = pct(g.away.record), ph = pct(g.home.record);
  add(50 * (pa + ph), "Team quality (records)");
  add(15 * Math.max(0, 1 - 2 * Math.abs(pa - ph)), "Even matchup");
  const ids = [g.away.id, g.home.id], base = score;
  for (const id of ids) { const t = TEAM_W[id]; if (t) add(t.w, t.label); }
  for (const s of stars) {
    if (!s.team_espn_id || !ids.includes(s.team_espn_id)) continue;
    const w = PLAYER_W[s.name_norm]; if (w == null) continue;
    const name = NAMES[s.name_norm] ?? s.name_norm.replace(/\b\w/g, (c) => c.toUpperCase());
    const st = g.state === "post" ? "" : String(s.status ?? "");
    if (/^out$/i.test(st)) continue;
    add(/day-to-day|questionable|doubtful/i.test(st) ? w / 2 : w, /day-to-day|questionable|doubtful/i.test(st) ? `${name} (questionable)` : name);
  }
  // favorites (teams + players) add at most +30 together, so a bad team you like can't top a great matchup
  const fav = score - base;
  if (fav > 30) { score -= fav - 30; why.push(`favorites capped at +30`); }
  if (tv.national) add(10, "National TV");
  if (tv.cantWatch) add(-20, "Blacked out");
  return { score, tier: score >= 75 ? "Must watch" : score >= 55 ? "Maybe" : "Skip", why };
}

export async function loadStars(db: D1Database | undefined): Promise<StarRow[]> {
  if (!db) return [];
  const names = Object.keys(PLAYER_W);
  const q = `SELECT p.name_norm, p.team_espn_id, i.status FROM players p LEFT JOIN injury_latest i ON i.player_id = p.player_id WHERE p.active = 1 AND p.name_norm IN (${names.map(() => "?").join(",")})`;
  return (await db.prepare(q).bind(...names).all<StarRow>()).results;
}
export type { Side };
