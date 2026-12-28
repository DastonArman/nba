/**
 * One team's or player's season, game by game: the only home of per-game numbers for a chart or a sentence about how someone has changed.
 * Read from the finished games saved in `game_reports`, so it agrees with each game's own page and no fetch is made.
 *
 * Possessions: a box score gives an estimate that runs about 2% high. Each team's are scaled so that its season comes out at PBPStats' pace, the count behind
 * `teamNumbers`; points per 100 possessions here and there then agree.
 */
type Q = (sql: string, binds?: unknown[]) => Promise<any[]>;
export interface TeamGame { night: string; pts: number; opp: number; poss: number; tpm: number; tpa: number; otpm: number; otpa: number; color: string | null }
export interface PlayerGame { night: string; min: number; pts: number; reb: number; ast: number; tpm: number; tpa: number }

const FINISHED = "g.status='ok' AND g.phase='regular' AND g.season=?1", BOX_RUNS_HIGH = 1.0245; // used only for a team PBPStats hasn't counted yet

/** Every team's games in order, by ESPN abbreviation. `pace` = possessions a game from PBPStats, by the same abbreviation. */
export async function teamGames(qk: Q, season: string, pace: Map<string, number>): Promise<Map<string, TeamGame[]>> {
  const out = new Map<string, TeamGame[]>();
  for (const g of await qk(`SELECT g.night, g.home, g.away, g.home_score hs, g.away_score aws, json_extract(g.facts,'$.teams') t, json_extract(g.facts,'$.home.color') hc, json_extract(g.facts,'$.away.color') ac FROM game_reports g WHERE ${FINISHED} ORDER BY g.night`, [season])) {
    const t = JSON.parse(g.t ?? "null"); if (!t?.home?.fga || !t?.away?.fga) continue; // a final saved before its box score
    const used = (x: any) => x.fga + 0.44 * x.fta + x.to - x.oreb, poss = (used(t.home) + used(t.away)) / 2;
    for (const [me, us, them, pts, opp, color] of [[g.home, t.home, t.away, g.hs, g.aws, g.hc], [g.away, t.away, t.home, g.aws, g.hs, g.ac]] as const)
      out.set(me, [...(out.get(me) ?? []), { night: g.night, pts, opp, poss, tpm: us.tpm, tpa: us.tpa, otpm: them.tpm, otpa: them.tpa, color }]);
  }
  for (const [team, G] of out) { const real = pace.get(team), high = real ? G.reduce((s, x) => s + x.poss, 0) / G.length / real : BOX_RUNS_HIGH; for (const x of G) x.poss /= high; }
  return out;
}

/** The games a player played in, for any team, and the color of the team he last played for. */
export async function playerGames(qk: Q, season: string, espnId: string): Promise<{ games: PlayerGame[]; color: string | null }> {
  if (!/^\d+$/.test(espnId)) return { games: [], color: null };
  const rows = await qk(`SELECT g.night, p.value p, json_extract(g.facts, '$.' || json_extract(p.value,'$.side') || '.color') color FROM game_reports g, json_each(g.facts,'$.players') p
    WHERE ${FINISHED} AND instr(g.facts, ?2) > 0 AND json_extract(p.value,'$.id') = ?3 ORDER BY g.night`, [season, `"id":"${espnId}"`, espnId]); // instr first: it skips the games he isn't in without reading every line of them
  const games = rows.map((r) => ({ ...JSON.parse(r.p), night: r.night })).filter((p) => p.min > 0).map((p) => ({ night: p.night, min: p.min, pts: p.pts, reb: p.reb, ast: p.ast, tpm: p.tpm, tpa: p.tpa }));
  return { games, color: rows[rows.length - 1]?.color ?? null };
}

export interface TeamNight { night: string; /** his team's margin */ m: number; /** his minutes, null when he didn't play */ min: number | null }
/** Every game his team has played this season, with or without him. For someone who changed teams, only the games since. */
export async function teamNights(qk: Q, season: string, espnId: string, team: string): Promise<TeamNight[]> {
  if (!/^\d+$/.test(espnId)) return [];
  const him = "(SELECT json_extract(p.value,'$.side') || ':' || json_extract(p.value,'$.min') FROM json_each(g.facts,'$.players') p WHERE json_extract(p.value,'$.id') = ?2)";
  const [rows, else_] = await Promise.all([
    qk(`SELECT g.night, g.home, g.home_score hs, g.away_score aws, ${him} him FROM game_reports g WHERE ${FINISHED} AND (g.home = ?3 OR g.away = ?3) ORDER BY g.night`, [season, espnId, team]),
    qk(`SELECT max(g.night) night FROM game_reports g WHERE ${FINISHED} AND g.home <> ?3 AND g.away <> ?3 AND instr(g.facts, ?2) > 0`, [season, `"id":"${espnId}"`, team])]);
  const all = rows.map((r) => { const home = r.home === team, [side, min] = String(r.him ?? "").split(":"); return { night: r.night as string, m: home ? r.hs - r.aws : r.aws - r.hs, min: side === (home ? "home" : "away") && +min > 0 ? +min : null, against: !!r.him && side !== (home ? "home" : "away") }; });
  const from = [else_[0]?.night ?? "", ...all.filter((x) => x.against).map((x) => x.night)].sort().pop()!;
  return all.filter((x) => x.night > from).map(({ night, m, min }) => ({ night, m, min }));
}

/** Possessions a game for `teamGames`, from the season counts behind `teamNumbers`. */
export const paceOf = (v: { OffPoss?: number; DefPoss?: number; GamesPlayed?: number }) => (v.OffPoss && v.DefPoss && v.GamesPlayed ? (v.OffPoss + v.DefPoss) / 2 / v.GamesPlayed : undefined);
