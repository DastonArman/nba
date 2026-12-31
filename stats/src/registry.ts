import { normName } from "./norm";
import type { EspnPlayer, EspnTeam } from "./espn";

export async function upsertTeams(db: D1Database, teams: EspnTeam[], now: string) {
  await db.batch(teams.map(t => db.prepare(
    `INSERT INTO teams(espn_id,abbr,name,updated_at) VALUES(?,?,?,?)
     ON CONFLICT(espn_id) DO UPDATE SET abbr=excluded.abbr,name=excluded.name,updated_at=excluded.updated_at
     WHERE abbr<>excluded.abbr OR name<>excluded.name`).bind(t.espn_id, t.abbr, t.name, now)));
}

/** ESPN roster ingest for one team. Team assignment comes only from here. Writes only on change. */
export async function upsertRoster(db: D1Database, teamEspnId: string, ps: EspnPlayer[], now: string) {
  const stmts: D1PreparedStatement[] = [];
  for (const p of ps) {
    stmts.push(db.prepare(
      `INSERT INTO players(name,name_norm,espn_id,birth_date,position,height,birth_city,birth_state,birth_country,team_espn_id,active,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,1,?)
       ON CONFLICT(espn_id) DO UPDATE SET name=excluded.name,name_norm=excluded.name_norm,
         birth_date=COALESCE(excluded.birth_date,birth_date),position=excluded.position,height=COALESCE(excluded.height,height),
         birth_city=COALESCE(excluded.birth_city,birth_city),birth_state=COALESCE(excluded.birth_state,birth_state),birth_country=COALESCE(excluded.birth_country,birth_country),
         team_espn_id=excluded.team_espn_id,active=1,updated_at=excluded.updated_at
       WHERE team_espn_id IS NOT excluded.team_espn_id OR active<>1 OR name<>excluded.name
          OR position IS NOT excluded.position OR birth_date IS NOT COALESCE(excluded.birth_date,birth_date)
          OR height IS NOT COALESCE(excluded.height,height) OR birth_city IS NOT COALESCE(excluded.birth_city,birth_city)`)
      .bind(p.name, normName(p.name), p.espn_id, p.birth_date, p.position, p.height, p.city, p.state, p.country, teamEspnId, now));
  }
  // anyone previously on this team and absent from today's roster loses the team (ESPN is truth)
  const ids = ps.map(p => p.espn_id);
  if (ids.length >= 5) stmts.push(db.prepare(
    `UPDATE players SET team_espn_id=NULL, updated_at=? WHERE team_espn_id=? AND espn_id NOT IN (${ids.map(() => "?").join(",")})`)
    .bind(now, teamEspnId, ...ids));
  if (stmts.length) await db.batch(stmts);
}

export type Resolved = { player_id: number } | { unresolved: string };
/** Match order: exact source id -> normalized name + birth date -> normalized name + team. Ambiguous => unresolved, never a guess. */
export async function resolvePlayer(db: D1Database, q: { espn_id?: string; nba_id?: string; name: string; birth_date?: string | null; team_espn_id?: string | null }): Promise<Resolved> {
  for (const [col, v] of [["espn_id", q.espn_id], ["nba_id", q.nba_id]] as const) {
    if (!v) continue;
    const r = await db.prepare(`SELECT player_id FROM players WHERE ${col}=?`).bind(v).first<{ player_id: number }>();
    if (r) return { player_id: r.player_id };
  }
  const n = normName(q.name);
  const cands = (await db.prepare(`SELECT player_id,birth_date,team_espn_id FROM players WHERE name_norm=?`).bind(n).all<any>()).results;
  if (!cands.length) return { unresolved: "no_name_match" };
  if (q.birth_date) {
    const m = cands.filter(c => c.birth_date === q.birth_date);
    if (m.length === 1) return { player_id: m[0].player_id };
    if (m.length > 1) return { unresolved: "ambiguous" };
  }
  if (cands.length === 1 && !q.birth_date && !q.team_espn_id) return { player_id: cands[0].player_id };
  if (q.team_espn_id) {
    const m = cands.filter(c => c.team_espn_id === q.team_espn_id);
    if (m.length === 1) return { player_id: m[0].player_id };
  }
  return { unresolved: cands.length > 1 ? "ambiguous" : "name_only_unverified" };
}
export async function markUnresolved(db: D1Database, source: string, key: string, name: string, teamHint: string | null, reason: string, now: string) {
  await db.prepare(`INSERT INTO id_unresolved(source,source_key,name,team_hint,first_seen,last_tried,tries,reason) VALUES(?,?,?,?,?,?,1,?)
    ON CONFLICT(source,source_key) DO UPDATE SET last_tried=excluded.last_tried,tries=tries+1,reason=excluded.reason`)
    .bind(source, key, name, teamHint, now, now, reason).run();
}
