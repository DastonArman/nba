import { unpack } from "./plays";
import { LEAGUE, SKILL_V } from "./shotleague";
import { judge, learn, night, readTries, type Known } from "./shotskill";

/** The key in `shot_beliefs` that holds the team ratings; every other key is a player, team or building. */
export const RATINGS = "ratings";
export function known(rows: { k: string; data: string }[]): Known {
  const K: Known = { beliefs: new Map(), ratings: null };
  for (const r of rows) { const x = JSON.parse(r.data); if (r.k === RATINGS) K.ratings = x; else K.beliefs.set(r.k, x); }
  return K;
}
/** Judges finished games the model hasn't seen, oldest first, then learns from them. Beliefs and games are saved together or not at all, so no game is learned twice. */
export async function runSkills(env: { DB: D1Database }, max = 1500, now = new Date().toISOString()): Promise<{ games: number; left: number }> {
  const db = env.DB;
  if (await db.prepare("SELECT 1 FROM shot_luck WHERE v<>? LIMIT 1").bind(SKILL_V).first()) await db.batch([db.prepare("DELETE FROM shot_luck"), db.prepare("DELETE FROM shot_beliefs")]);
  const due = (await db.prepare(`SELECT p.event_id id FROM game_plays p LEFT JOIN shot_luck s ON s.event_id=p.event_id
    WHERE p.status='ok' AND p.phase<>'preseason' AND s.event_id IS NULL ORDER BY p.tip_utc, p.event_id`).all<{ id: string }>()).results;
  if (!due.length) return { games: 0, left: 0 };
  const K = known((await db.prepare("SELECT k,data FROM shot_beliefs").all<{ k: string; data: string }>()).results), changed = new Set<string>(), games: unknown[] = [], todo = due.slice(0, max);
  for (let i = 0; i < todo.length; i += 50) {
    const part = todo.slice(i, i + 50), rows = new Map((await db.prepare(`SELECT event_id,season,tip_utc,home_espn_id,away_espn_id,home_score,away_score,data FROM game_plays WHERE event_id IN (${part.map(() => "?").join(",")})`)
      .bind(...part.map((x) => x.id)).all<any>()).results.map((r) => [String(r.event_id), r]));
    for (const { id } of part) {
      const r = rows.get(id); if (!r) continue;
      const g = { home: String(r.home_espn_id), away: String(r.away_espn_id), season: String(r.season), day: night(r.tip_utc) };
      if (!Number.isFinite(g.day)) throw new Error(`shot skills: game ${id} has no tip time`);
      const j = judge(K, readTries(await unpack(r.data), LEAGUE), g, { home: r.home_score, away: r.away_score });
      if (![j.home, j.away, j.sd].every(Number.isFinite)) throw new Error(`shot skills: game ${id} has no score`);
      games.push([id, j.away, j.home, j.sd]);
      for (const k of learn(K, g, j)) changed.add(k);
    }
  }
  const beliefs = [...changed].map((k) => [k, JSON.stringify(K.beliefs.get(k))]).concat([[RATINGS, JSON.stringify(K.ratings)]]);
  await db.batch([
    db.prepare("INSERT INTO shot_luck(event_id,v,away,home,sd,made_at) SELECT value->>0,?,value->>1,value->>2,value->>3,? FROM json_each(?)").bind(SKILL_V, now, JSON.stringify(games)),
    db.prepare("INSERT OR REPLACE INTO shot_beliefs(k,data) SELECT value->>0,value->>1 FROM json_each(?)").bind(JSON.stringify(beliefs)),
  ]);
  return { games: games.length, left: due.length - games.length };
}
