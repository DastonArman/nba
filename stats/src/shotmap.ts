/**
 * A player's shots on the floor, for the house shot chart: hexagons colored by points per shot against the league, and percentiles among all players.
 * Points per shot, not TS%: his pick, Dec 27 2026 ("TS% may be a lil too confusing").
 *
 * Fouls count (Daston asked, Dec 27 2026: "if you get fouled a ton of shots from somewhere are we incorporating that efficiency?"). ESPN never lists a fouled miss as
 * a shot, but it gives every shooting foul a spot. So two or three free throws right after one are a shot from there, worth the free throws that went in, and a single
 * free throw is added to the make before it. On those makes the foul's spot is within 3 feet of the shot's 94 times in 100 (2,007 of them, Oct to Dec 2026).
 */
import { unpack, type Play } from "./plays";

/** Raise it when the math changes: every row is then worked out again. */
export const MAP_V = 2;
/** x: feet from the middle of the court, y: feet out from the hoop, seen from above with the hoop at the bottom. pts includes free throws from a foul on the shot. */
export interface Try { who: string; x: number; y: number; three: boolean; pts: number }
/** n: the number itself, p: his percentile (100 is the highest) */
export type Mark = { n: number; p: number };
export interface ShotMap {
  /** at the rim, short twos, long twos, threes: the share of his shots in whole percent, and his points per shot there. Null when he has too few there to rank */ areas: { share: Mark; pps: Mark | null }[];
  /** hexagons with two shots or more: "row:column.shots+heat column.shots+heat|row:...", heat a (cold) to e (hot) */ hex: string;
  /** what a finger on the floor reads: every spot he has shot from, singles too, "row:column.shots.points.expected column...|row:...". expected: ten times what the league scores on the same shots. Not in maps saved before Dec 29 2026 */ spots?: string;
}
/** Shots he needs to be ranked at all, and in each area before how well he shoots there is ranked. */
export const RANKED = 150, NEED = [40, 40, 20, 60];
/** With fewer ranked players than this a percentile says little (the first weeks of a season). */
export const POOL = 60;

const isFt = (p: Play) => /^Free Throw - \d of \d/.test(p.type);
export function triesOf(P: Play[]): Try[] {
  const out: Try[] = [], made = new Map<string, { at: string; t: Try }>(), at = (p: Play) => `${p.period} ${p.clock}`;
  P.forEach((p, i) => {
    const who = p.who[0]; if (!who) return;
    const first = /^Free Throw - 1 of ([123])/.exec(p.type);
    if (first) {
      const of = +first[1]; let foul: Play | undefined; for (let k = i - 1; k >= 0 && at(P[k]) === at(p); k--) if (P[k].type === "Shooting Foul") { foul = P[k]; break; }
      if (!foul) return; // a bonus, technical or flagrant foul: not on a shot
      let went = 0; for (let k = i, seen = 0; k < Math.min(P.length, i + 14) && seen < of; k++) if (isFt(P[k]) && P[k].who[0] === who) { seen++; if (P[k].scoring) went++; }
      if (of === 1) { const m = made.get(who); if (m?.at === at(p)) m.t.pts += went; } else if (foul.x !== null && foul.y !== null) out.push({ who, x: 25 - foul.x, y: foul.y, three: of === 3, pts: went });
    } else if (p.shot && !/^Free Throw/.test(p.type) && p.x !== null && p.y !== null) {
      // ESPN counts x from the shooter's left as he faces the hoop. Seen from above with the hoop at the bottom, his left is on the right
      const three = p.att === 3, t: Try = { who, x: 25 - p.x, y: p.y, three, pts: p.scoring ? (three ? 3 : 2) : 0 }; out.push(t); if (p.scoring) made.set(who, { at: at(p), t });
    }
  });
  return out;
}
export const areaOf = (t: Try) => { const d = Math.hypot(t.x, t.y); return t.three ? 3 : d < 4.5 ? 0 : d < 14 ? 1 : 2; };

/** The share of the others he is above, ties counted half. */
export function percentile(all: number[], x: number): number { let below = 0, same = 0; for (const v of all) if (v < x) below++; else if (v === x) same++; return Math.round((100 * (below + (same - 1) / 2)) / Math.max(1, all.length - 1)); }

/* ---------- hexagons ---------- */
const DX = 2, DY = Math.sqrt(3); // two feet across
interface Cell { c: number; r: number; x: number; y: number; three: boolean; n: number; v: number }
function cellsOf(T: Try[]): Cell[] {
  const M = new Map<string, Cell>();
  for (const t of T) {
    const near = Math.round(t.y / DY); let best: { d: number; c: number; r: number } | null = null;
    for (const r of [near - 1, near, near + 1]) { const odd = Math.abs(r % 2), c = Math.round((t.x - odd) / DX), d = (c * DX + odd - t.x) ** 2 + (r * DY - t.y) ** 2; if (!best || d < best.d) best = { d, c, r }; }
    const { c, r } = best!, k = `${c},${r},${t.three}`, q = M.get(k) ?? { c, r, x: c * DX + Math.abs(r % 2), y: r * DY, three: t.three, n: 0, v: 0 }; q.n++; q.v += t.pts; M.set(k, q);
  }
  return [...M.values()];
}
const HEAT = [-0.16, -0.06, 0.06, 0.16]; // points per shot against the league
/** What the league scores around each spot, twos and threes apart. */
function leagueAt(L: Cell[]) {
  const seen = new Map<string, number>();
  return (q: Cell) => { const k = `${q.c},${q.r},${q.three}`; let v = seen.get(k); if (v === undefined) { let a = 0, b = 0; for (const l of L) { const d = (l.x - q.x) ** 2 + (l.y - q.y) ** 2; if (l.three !== q.three || d > 9) continue; const w = Math.exp(-d / 4); a += w * l.v; b += w * l.n; } v = b ? a / b : 0; seen.set(k, v); } return v; };
}
function hexOf(T: Try[], league: (q: Cell) => number): string {
  const H = cellsOf(T), spots = new Map<string, { c: number; r: number; n: number; top: number; e: number }>();
  for (const q of H) {
    // a few shots in one spot are mostly luck, so each takes in his shots nearby and leans on the league's rate when there are few
    let a = 0, b = 0; for (const z of H) { const d = (z.x - q.x) ** 2 + (z.y - q.y) ** 2; if (z.three !== q.three || d > 64) continue; const w = Math.exp(-d / 18); a += w * (z.v - z.n * league(z)); b += w * z.n; }
    const k = `${q.c},${q.r}`, o = spots.get(k), e = a / (b + 4); if (!o) spots.set(k, { c: q.c, r: q.r, n: q.n, top: q.n, e }); else { o.n += q.n; if (q.n > o.top) { o.top = q.n; o.e = e; } }
  }
  const rows = new Map<number, string[]>(); for (const s of [...spots.values()].filter((s) => s.n > 1 && s.r * DY <= 31).sort((p, q) => p.r - q.r || p.c - q.c)) { const l = rows.get(s.r) ?? []; l.push(`${s.c}.${s.n}${"abcde"[HEAT.filter((h) => s.e > h).length]}`); rows.set(s.r, l); }
  return [...rows].map(([r, l]) => `${r}:${l.join(" ")}`).join("|");
}
/** Every spot, in rows from the hoop out. */
function spotsOf(T: Try[], league: (q: Cell) => number): string {
  const at = new Map<string, { c: number; r: number; n: number; v: number; e: number }>(); for (const q of cellsOf(T)) { if (q.r * DY > 31) continue; const k = `${q.c},${q.r}`, o = at.get(k) ?? { c: q.c, r: q.r, n: 0, v: 0, e: 0 }; o.n += q.n; o.v += q.v; o.e += q.n * league(q); at.set(k, o); }
  const rows = new Map<number, string[]>(); for (const s of [...at.values()].sort((p, q) => p.r - q.r || p.c - q.c)) { const l = rows.get(s.r) ?? []; l.push(`${s.c}.${s.n}.${s.v}.${Math.round(10 * s.e)}`); rows.set(s.r, l); }
  return [...rows].map(([r, l]) => `${r}:${l.join(" ")}`).join("|");
}

/** Every ranked player's map. */
export function mapsOf(T: Try[]): Map<string, ShotMap> {
  const by = new Map<string, Try[]>(); for (const t of T) { const l = by.get(t.who); if (l) l.push(t); else by.set(t.who, [t]); }
  const P = [...by].filter(([, l]) => l.length >= RANKED).map(([who, l]) => { const z = NEED.map(() => ({ n: 0, v: 0 })); for (const t of l) { const a = z[areaOf(t)]; a.n++; a.v += t.pts; } return { who, l, n: l.length, z }; });
  if (P.length < POOL) return new Map();
  const league = leagueAt(cellsOf(T)), share = NEED.map((_, i) => P.map((p) => p.z[i].n / p.n)), pps = NEED.map((need, i) => P.filter((p) => p.z[i].n >= need).map((p) => p.z[i].v / p.z[i].n));
  return new Map(P.map((p) => [p.who, { areas: p.z.map((a, i) => ({ share: { n: Math.round((100 * a.n) / p.n), p: percentile(share[i], a.n / p.n) }, pps: a.n >= NEED[i] ? { n: +(a.v / a.n).toFixed(2), p: percentile(pps[i], a.v / a.n) } : null })), hex: hexOf(p.l, league), spots: spotsOf(p.l, league) }]));
}

/** Works out this season's maps again when a game has been added. Reads every game of the season (about 12 KB each), so it runs once per batch of finals. */
export async function runShotMaps(env: { DB: D1Database }): Promise<{ players: number; games: number }> {
  const db = env.DB, G = "status='ok' AND phase='regular-season'";
  const now = await db.prepare(`SELECT season, COUNT(*) games, MAX(tip_utc) tip FROM game_plays WHERE ${G} AND season=(SELECT MAX(season) FROM game_plays WHERE ${G})`).first<{ season: string | null; games: number; tip: string }>(); if (!now?.season) return { players: 0, games: 0 };
  const had = await db.prepare("SELECT games, v FROM shot_maps WHERE season=? LIMIT 1").bind(now.season).first<{ games: number; v: number }>(); if (had?.games === now.games && had.v === MAP_V) return { players: 0, games: 0 };
  const ids = (await db.prepare(`SELECT event_id id FROM game_plays WHERE ${G} AND season=? ORDER BY event_id`).bind(now.season).all<{ id: string }>()).results.map((r) => r.id), T: Try[] = [];
  for (let i = 0; i < ids.length; i += 50) { const part = ids.slice(i, i + 50); for (const r of (await db.prepare(`SELECT data FROM game_plays WHERE event_id IN (${part.map(() => "?").join(",")})`).bind(...part).all<{ data: number[] }>()).results) for (const t of triesOf((await unpack(r.data)).plays)) T.push(t); }
  const maps = mapsOf(T), through = new Date(now.tip).toLocaleDateString("en-CA", { timeZone: "America/New_York" }); if (!maps.size) return { players: 0, games: now.games };
  // in parts: D1 takes at most 2 MB in one value, and a full season of everyone's spots comes close
  const list = [...maps].map(([who, m]) => [who, JSON.stringify(m)]), parts = Array.from({ length: Math.ceil(list.length / 100) }, (_, i) => list.slice(i * 100, i * 100 + 100));
  await db.batch([db.prepare("DELETE FROM shot_maps WHERE season=?").bind(now.season), ...parts.map((l) => db.prepare("INSERT INTO shot_maps(season,espn_id,v,games,through,data) SELECT ?,value->>0,?,?,?,value->>1 FROM json_each(?)").bind(now.season, MAP_V, now.games, through, JSON.stringify(l)))]);
  return { players: maps.size, games: now.games };
}
