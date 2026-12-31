/**
 * One team's or player's season, game by game: the only home of per-game numbers for a chart or a sentence about how someone has changed.
 * Read from the finished games saved in `game_reports`, so it agrees with each game's own page and no fetch is made.
 *
 * Possessions: a box score gives an estimate that runs about 2% high. Each team's are scaled so that its season comes out at PBPStats' pace, the count behind
 * `teamNumbers`; points per 100 possessions here and there then agree.
 */
type Q = (sql: string, binds?: unknown[]) => Promise<any[]>;
/** A team's own counts in one game, as the box score has them. */
export interface TeamBox { fgm: number; fga: number; tpm: number; tpa: number; fta: number; oreb: number; dreb: number; to: number }
export interface TeamGame { night: string; pts: number; opp: number; poss: number; tpm: number; tpa: number; otpm: number; otpa: number; color: string | null; us: TeamBox; them: TeamBox }
export interface PlayerGame { night: string; min: number; pts: number; reb: number; ast: number; tpm: number; tpa: number }

const FINISHED = "g.status='ok' AND g.phase='regular' AND g.season=?1", BOX_RUNS_HIGH = 1.0245; // used only for a team PBPStats hasn't counted yet

/** A team's color on its charts: the one ESPN gave for its newest game. Null when it can't be read, and the chart is drawn in the site's own ink. */
export const teamColor = async (qk: Q, espn: string): Promise<string | null> => { try { const r = await qk(["home", "away"].map((s) => `SELECT json_extract(facts,'$.${s}.color') color, night FROM game_reports WHERE status = 'ok' AND json_extract(facts,'$.${s}.id') = ?1`).join(" UNION ALL ") + " ORDER BY night DESC LIMIT 1", [espn]); return r[0]?.color ?? null; } catch (e) { console.warn("no team color:", String(e).slice(0, 200)); return null; } };
/** Every team's games in order, by ESPN abbreviation. `pace` = possessions a game from PBPStats, by the same abbreviation. `team`: read only the games it played in (its opponents are then incomplete). */
export async function teamGames(qk: Q, season: string, pace: Map<string, number>, team?: string): Promise<Map<string, TeamGame[]>> {
  const out = new Map<string, TeamGame[]>();
  for (const g of await qk(`SELECT g.night, g.home, g.away, g.home_score hs, g.away_score aws, json_extract(g.facts,'$.teams') t, json_extract(g.facts,'$.home.color') hc, json_extract(g.facts,'$.away.color') ac FROM game_reports g WHERE ${FINISHED}${team ? " AND (g.home = ?2 OR g.away = ?2)" : ""} ORDER BY g.night`, team ? [season, team] : [season])) {
    const t = JSON.parse(g.t ?? "null"); if (!t?.home?.fga || !t?.away?.fga) continue; // a final saved before its box score
    const used = (x: any) => x.fga + 0.44 * x.fta + x.to - x.oreb, poss = (used(t.home) + used(t.away)) / 2;
    for (const [me, us, them, pts, opp, color] of [[g.home, t.home, t.away, g.hs, g.aws, g.hc], [g.away, t.away, t.home, g.aws, g.hs, g.ac]] as const)
      out.set(me, [...(out.get(me) ?? []), { night: g.night, pts, opp, poss, tpm: us.tpm, tpa: us.tpa, otpm: them.tpm, otpa: them.tpa, color, us, them }]);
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

export interface TeamNight { night: string; /** his team's margin */ m: number; /** his minutes, null when he didn't play */ min: number | null; /** the Cup final: ESPN sends an empty record with it, and the standings leave it out */ cup?: true }
/** Wins and losses as the standings count them: the one place a list of nights becomes a record. */
export const recordOf = (g: TeamNight[]): string => { const l = g.filter((x) => !x.cup); return `${l.filter((x) => x.m > 0).length}-${l.filter((x) => x.m < 0).length}`; };
/** Every game his team has played this season, with or without him. For someone who changed teams, only the games since. */
export async function teamNights(qk: Q, season: string, espnId: string, team: string): Promise<TeamNight[]> {
  if (!/^\d+$/.test(espnId)) return [];
  const him = "(SELECT json_extract(p.value,'$.side') || ':' || json_extract(p.value,'$.min') FROM json_each(g.facts,'$.players') p WHERE json_extract(p.value,'$.id') = ?2)";
  const [rows, else_] = await Promise.all([
    qk(`SELECT g.night, g.home, g.home_score hs, g.away_score aws, json_extract(g.facts,'$.home.record') = '' cup, ${him} him FROM game_reports g WHERE ${FINISHED} AND (g.home = ?3 OR g.away = ?3) ORDER BY g.night`, [season, espnId, team]),
    qk(`SELECT max(g.night) night FROM game_reports g WHERE ${FINISHED} AND g.home <> ?3 AND g.away <> ?3 AND instr(g.facts, ?2) > 0`, [season, `"id":"${espnId}"`, team])]);
  const all = rows.map((r) => { const home = r.home === team, [side, min] = String(r.him ?? "").split(":"); return { night: r.night as string, m: home ? r.hs - r.aws : r.aws - r.hs, min: side === (home ? "home" : "away") && +min > 0 ? +min : null, cup: !!r.cup, against: !!r.him && side !== (home ? "home" : "away") }; });
  const from = [else_[0]?.night ?? "", ...all.filter((x) => x.against).map((x) => x.night)].sort().pop()!;
  return all.filter((x) => x.night > from).map(({ night, m, min, cup }) => ({ night, m, min, ...(cup ? { cup: true as const } : {}) }));
}

/** `teamNights` for many players in one read, by ESPN id: the same games by the same rule (scripts/hurtlist-test.ts holds them equal). `moved` collects those who played for another team earlier in the season. */
export async function manyNights(qk: Q, season: string, men: { espn: string; abbr: string }[], moved?: Set<string>): Promise<Map<string, TeamNight[]>> {
  const rows = await qk(`SELECT g.night, g.home, g.away, g.home_score hs, g.away_score aws, json_extract(g.facts,'$.home.record') = '' cup, (SELECT group_concat(json_extract(p.value,'$.id') || ':' || json_extract(p.value,'$.side') || ':' || json_extract(p.value,'$.min')) FROM json_each(g.facts,'$.players') p WHERE json_extract(p.value,'$.id') IN (SELECT value FROM json_each(?2))) men
    FROM game_reports g WHERE ${FINISHED} ORDER BY g.night`, [season, JSON.stringify(men.map((m) => m.espn))]);
  const games = rows.map((r) => ({ night: r.night as string, home: r.home as string, away: r.away as string, m: r.hs - r.aws, cup: !!r.cup, men: new Map(String(r.men ?? "").split(",").filter(Boolean).map((x) => { const [id, side, min] = x.split(":"); return [id, { team: (side === "home" ? r.home : r.away) as string, min: +min || 0 }] as const; })) }));
  return new Map(men.map(({ espn, abbr }) => {
    const before = games.filter((g) => g.men.has(espn) && g.men.get(espn)!.team !== abbr).pop()?.night ?? ""; // another team's box score: only the games since count
    if (before) moved?.add(espn);
    return [espn, games.filter((g) => g.night > before && (g.home === abbr || g.away === abbr)).map((g) => ({ night: g.night, m: g.home === abbr ? g.m : -g.m, min: g.men.get(espn)?.min || null, ...(g.cup ? { cup: true as const } : {}) }))];
  }));
}

/** The rest of a line is missing from a game saved before box scores were kept whole: then it is left out of a chart, never counted as zero. */
export interface Line { min: number; pts: number; reb: number; ast: number; stl?: number; blk?: number; to?: number; fgm?: number; fga?: number; tpm?: number; tpa?: number; ftm?: number; fta?: number }
export interface BoxGame { id: string; night: string; home: boolean; /** the other team, by ESPN's abbreviation and its short name */ opp: string; oppShort: string; us: number; them: number; /** everyone on this team who played, by ESPN id */ lines: Map<string, Line>; /** the Cup final, which is in no record (`recordOf`) */ cup?: true }
/** Every game these teams have played this season, each from that team's side, with its players' lines. One team for its page; for a player, every team he has played for this season. */
export async function boxGames(qk: Q, season: string, teams: string[]): Promise<Map<string, BoxGame[]>> {
  const out = new Map<string, BoxGame[]>(teams.map((t) => [t, []])), list = JSON.stringify(teams); if (!teams.length) return out;
  const rows = await qk(`SELECT g.event_id id, g.night, g.home, g.away, g.home_score hs, g.away_score aws, json_extract(g.facts,'$.home.short') hn, json_extract(g.facts,'$.away.short') an, json_extract(g.facts,'$.home.record') = '' cup, json_extract(g.facts,'$.players') p
    FROM game_reports g WHERE ${FINISHED} AND (g.home IN (SELECT value FROM json_each(?2)) OR g.away IN (SELECT value FROM json_each(?2))) ORDER BY g.night`, [season, list]);
  for (const r of rows) {
    const all = JSON.parse(r.p ?? "[]") as (Line & { id: string; side: string })[];
    for (const home of [true, false]) {
      const me = home ? r.home : r.away, G = out.get(me); if (!G) continue;
      G.push({ id: r.id, night: r.night, home, opp: home ? r.away : r.home, oppShort: (home ? r.an : r.hn) ?? "", us: home ? r.hs : r.aws, them: home ? r.aws : r.hs, ...(r.cup ? { cup: true as const } : {}),
        lines: new Map(all.filter((p) => p.side === (home ? "home" : "away") && p.min > 0).map((p) => [p.id, { min: p.min, pts: p.pts, reb: p.reb, ast: p.ast, stl: p.stl, blk: p.blk, to: p.to, fgm: p.fgm, fga: p.fga, tpm: p.tpm, tpa: p.tpa, ftm: p.ftm, fta: p.fta }])) });
    }
  }
  return out;
}

/** Possessions a game for `teamGames`, from the season counts behind `teamNumbers`. */
export const paceOf = (v: { OffPoss?: number; DefPoss?: number; GamesPlayed?: number }) => (v.OffPoss && v.DefPoss && v.GamesPlayed ? (v.OffPoss + v.DefPoss) / 2 / v.GamesPlayed : undefined);

/** Averages a game before a night and from it on, for everyone who has played on both sides of it, by ESPN id. */
export interface Half { gp: number; min: number; pts: number; fga: number; ast: number }
export interface Window { now: Half; was: Half }
export async function windowsOf(qk: Q, season: string, since: string): Promise<Map<string, Window>> {
  const K = ["min", "pts", "fga", "ast"] as const, rows = await qk(`SELECT json_extract(p.value,'$.id') id, g.night >= ?2 late, COUNT(*) gp, ${K.map((k) => `AVG(json_extract(p.value,'$.${k}')) ${k}`).join(", ")} FROM game_reports g, json_each(g.facts,'$.players') p WHERE ${FINISHED} AND json_extract(p.value,'$.min') > 0 GROUP BY 1, 2`, [season, since]), out = new Map<string, Window>();
  const half = (r: any): Half => ({ gp: r.gp, min: r.min, pts: r.pts, fga: r.fga, ast: r.ast }), late = new Map(rows.filter((r) => r.late).map((r) => [String(r.id), r])); for (const r of rows) if (!r.late && late.has(String(r.id))) out.set(String(r.id), { now: half(late.get(String(r.id))), was: half(r) }); return out;
}
