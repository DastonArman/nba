import { unpack } from "./plays";
import { judge, learn, readShots, type State } from "./shotmodel";
import { SHOT_V, WEIGHTS } from "./shotweights";

const short = (a: number[]) => a.map((x) => Math.round(x * 100) / 100);
/** Judges finished games the shot model hasn't seen, oldest first, then learns from them. Totals and games are saved together or not at all, so no game is learned twice. */
export async function runShots(env: { DB: D1Database }, max = 600, now = new Date().toISOString()): Promise<{ games: number; left: number }> {
  const db = env.DB;
  const old = await db.prepare("SELECT 1 FROM shot_games WHERE v<>? LIMIT 1").bind(SHOT_V).first();
  if (old) await db.batch([db.prepare("DELETE FROM shot_games"), db.prepare("DELETE FROM shot_totals")]);
  const due = (await db.prepare(`SELECT p.event_id id FROM game_plays p LEFT JOIN shot_games s ON s.event_id=p.event_id
    WHERE p.status='ok' AND p.phase<>'preseason' AND s.event_id IS NULL ORDER BY p.tip_utc, p.event_id`).all<{ id: string }>()).results;
  if (!due.length) return { games: 0, left: 0 };
  const st: State = new Map((await db.prepare("SELECT k,r,w,d FROM shot_totals").all<{ k: string; r: number; w: number; d: number }>()).results.map(({ k, ...t }) => [k, t]));
  const changed = new Set<string>(), games: unknown[] = [], todo = due.slice(0, max);
  for (let i = 0; i < todo.length; i += 50) {
    const part = todo.slice(i, i + 50), rows = new Map((await db.prepare(`SELECT event_id,season,tip_utc,home_espn_id,away_espn_id,home_score,away_score,data FROM game_plays WHERE event_id IN (${part.map(() => "?").join(",")})`)
      .bind(...part.map((x) => x.id)).all<any>()).results.map((r) => [String(r.event_id), r]));
    for (const { id } of part) {
      const r = rows.get(id); if (!r) continue;
      const shots = readShots(await unpack(r.data)), g = { home: String(r.home_espn_id), away: String(r.away_espn_id), season: String(r.season), day: Date.parse(r.tip_utc) / 864e5 };
      if (!Number.isFinite(g.day)) throw new Error(`shot model: game ${id} has no tip time`);
      const j = judge(st, WEIGHTS, shots, g, { home: r.home_score, away: r.away_score }), side = (s: typeof j.sides.home) => ({ n: s.n, over: short(s.over) });
      games.push([id, j.away, j.home, j.sd, JSON.stringify({ home: side(j.sides.home), away: side(j.sides.away) })]);
      for (const k of learn(st, WEIGHTS, shots, g)) changed.add(k);
    }
  }
  await db.batch([
    db.prepare("INSERT INTO shot_games(event_id,v,away,home,sd,sides,made_at) SELECT value->>0,?,value->>1,value->>2,value->>3,value->>4,? FROM json_each(?)").bind(SHOT_V, now, JSON.stringify(games)),
    db.prepare("INSERT OR REPLACE INTO shot_totals(k,r,w,d) SELECT value->>0,value->>1,value->>2,value->>3 FROM json_each(?)").bind(JSON.stringify([...changed].map((k) => { const t = st.get(k)!; return [k, t.r, t.w, t.d]; }))),
  ]);
  return { games: games.length, left: due.length - games.length };
}
