/**
 * Who has played best lately, from box scores: the candidates of a "top players over the last few weeks" answer, and the numbers its writer gets.
 * His pick "Add box scores" (Dec 29 2026), after a top 10 drawn only from who experts praised left out Barnes, Booker and Harden, all top 15 by their games.
 * The order is `gameScore` in `src/bestfive.ts`, the same rule as the night's five best, averaged over the window. A riser is measured against his own
 * games before the window (`best:season`, saved by `bestTick`). The score orders and is never printed: the writer gets minutes a game, then points, rebounds and assists per 75 possessions
 * (players are compared per possession: CLAUDE.md), and TS%. A box score has no possessions, so his season's pace is used, as on his page.
 */
import { gameScore, type Box, type Seen } from "./bestfive";
import { BOX_V } from "./gamereport";
import { PER } from "../stats/src/seasonmarks";

type Q = (sql: string, binds?: unknown[]) => Promise<any[]>;
const FIELDS = ["pts", "fgm", "fga", "ftm", "fta", "oreb", "reb", "ast", "stl", "blk", "pf", "to"] as const;
/** A regular's minutes, the most players by games, the most risers, and how far above his own season a riser is (game score points). */
export const MINUTES = 20, BEST = 25, RISERS = 8, RISE = 4, EARLIER = 8;

export interface Form { id: string; games: number; min: number; pts: number; reb: number; ast: number; ts: number | null; gs: number; /** above his games before the window, when he has enough of them */ up: number | null }

/** `rows`: one per finished game in the window, `l` as `[espn id, minutes, ...FIELDS]` per player. `by`: everyone's game scores this season, in order, the window's included. */
export function formFrom(rows: { l: string }[], by: Seen): Form[] {
  const m = new Map<string, { n: number; min: number; gs: number; b: Record<string, number> }>();
  for (const r of rows) for (const [id, min, ...x] of JSON.parse(r.l ?? "[]") as [string, number, ...number[]][]) {
    if (!(min > 0)) continue;
    const b = Object.fromEntries(FIELDS.map((f, k) => [f, x[k] ?? 0])), p = m.get(String(id)) ?? { n: 0, min: 0, gs: 0, b: {} }; m.set(String(id), p);
    p.n++; p.min += min; p.gs += gameScore(b as unknown as Box); for (const f of FIELDS) p.b[f] = (p.b[f] ?? 0) + b[f];
  }
  const most = Math.max(0, ...[...m.values()].map((p) => p.n)), need = Math.max(2, Math.ceil(most / 2)); // half of the games anyone had: one hot night is not a stretch
  const out: Form[] = [];
  for (const [id, p] of m) {
    if (p.n < need || p.min / p.n < MINUTES) continue;
    const all = by[id] ?? [], was = all.length - p.n >= EARLIER ? all.slice(0, all.length - p.n) : null, shots = 2 * (p.b.fga + 0.44 * p.b.fta), gs = p.gs / p.n;
    out.push({ id, games: p.n, min: p.min / p.n, pts: p.b.pts / p.n, reb: p.b.reb / p.n, ast: p.b.ast / p.n, ts: shots ? (100 * p.b.pts) / shots : null, gs, up: was ? gs - was.reduce((a, v) => a + v, 0) / was.length : null });
  }
  return out.sort((a, b) => b.gs - a.gs);
}

/** The best by their games, then the ones furthest above their own season who aren't among them. */
export function formPicks(all: Form[]): { best: Form[]; risers: Form[] } {
  const best = all.slice(0, BEST), ids = new Set(best.map((f) => f.id));
  return { best, risers: all.filter((f) => !ids.has(f.id) && (f.up ?? 0) >= RISE).sort((a, b) => b.up! - a.up!).slice(0, RISERS) };
}

/** `pace`: possessions a minute this season, null before PBPStats has him. */
type Named = Form & { name: string; abbr: string; pace: number | null };
export interface Lately { since: string; games: number; best: Named[]; risers: Named[] }

/** Read for one answer: the window's games (about 40 ms for two weeks) and each player's name and team today from the stats database. Null when there is nothing to say. */
export async function formLately(qk: Q, qs: Q, season: string, since: string): Promise<Lately | null> {
  const [rows, saved] = await Promise.all([
    qk(`SELECT (SELECT json_group_array(json_array(json_extract(p.value,'$.id'),json_extract(p.value,'$.min'),${FIELDS.map((f) => `json_extract(p.value,'$.${f}')`).join(",")})) FROM json_each(facts,'$.players') p) l
      FROM game_reports WHERE status='ok' AND phase='regular' AND season=? AND v>=? AND night>=? ORDER BY night`, [season, BOX_V, since]),
    qk("SELECT value FROM kb_report WHERE key = 'best:season'")]);
  if (rows.length < 8) return null; // a night or two of games is the night's five, not a stretch
  const { best, risers } = formPicks(formFrom(rows, (JSON.parse(saved[0]?.value ?? "{}").by ?? {}) as Seen)), ids = [...best, ...risers].map((f) => f.id);
  if (!ids.length) return null;
  const who = new Map((await qs(`SELECT p.espn_id id, p.name, t.abbr, (SELECT json_extract(vals,'$.OffPoss') * 1.0 / NULLIF(json_extract(vals,'$.Minutes'), 0) FROM stat_latest WHERE source = 'pbpstats' AND dataset = 'totals' AND season = ?2 AND phase = 'regular' AND split = 'player' AND entity_kind = 'player' AND entity_id = p.player_id) pace
    FROM players p LEFT JOIN teams t ON t.espn_id = p.team_espn_id WHERE p.espn_id IN (SELECT value FROM json_each(?1))`, [JSON.stringify(ids), season])).map((r) => [String(r.id), r]));
  const named = (l: Form[]) => l.flatMap((f) => { const w = who.get(f.id); return w?.name ? [{ ...f, name: String(w.name), abbr: String(w.abbr ?? ""), pace: Number(w.pace) || null }] : []; });
  return { since, games: rows.length, best: named(best), risers: named(risers) };
}

const line = (f: Named) => { const k = f.pace ? PER / (f.min * f.pace) : null, per = (v: number) => Math.round(v * k!); return `${f.name}${f.abbr ? ` (${f.abbr})` : ""}: ${f.games} games, ${Math.round(f.min)} minutes a game${k ? `, per 75: ${per(f.pts)} points, ${per(f.reb)} rebounds, ${per(f.ast)} assists` : ""}${f.ts == null ? "" : `, ${Math.round(f.ts)}% TS`}${(f.up ?? 0) >= RISE ? "; well above his own season before this" : ""}`; };
/** What the writer reads. Minutes a game and the rest per 75 possessions, whole numbers; the order says who played best, and the score behind it stays out. */
export function formNotes(l: Lately): { title: string; text: string }[] {
  const out = [{ title: `Who has played best since ${l.since}, by box score (${l.games} league games, best first; per 75 possessions is about a star's full night, so read it with his minutes). A list of the best lately starts from these and from who experts praise; it is production, not impact or defense`, text: l.best.map((f, i) => `${i + 1}. ${line(f)}`).join("\n") }];
  if (l.risers.length) out.push({ title: `Playing well above their own season since ${l.since} (biggest jump first; not among the best above)`, text: l.risers.map(line).join("\n") });
  return out;
}
