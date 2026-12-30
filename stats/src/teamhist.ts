/** Teams by season. A name said in June 2026 belongs to the team the player was on then, not the one he is on today. */
import { currentSeason, seasonRange } from "./index";
import { PBP, parsePbp } from "./pbpstats";

type J = (u: string) => Promise<any>;
export const FIRST_SEASON = "2000-01"; // where PBPStats starts

/** One season: one request per team, saved together or not at all. */
export async function runPlayerTeams(env: { DB: D1Database }, getJson: J, o: { season: string; gapMs?: number }, now = new Date().toISOString()) {
  const db = env.DB, base = `${PBP}/get-totals/nba?Season=${o.season}&SeasonType=Regular%20Season&Type=Player`;
  const note = (status: "ok" | "rejected", n: number, msg: string | null) => db.prepare("INSERT INTO snapshots(source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status,note) VALUES('pbpstats','player_teams',?,'regular','player',?,?,?,?,?,?)").bind(o.season, now.slice(0, 10), now, base, n, status, msg).run();
  try {
    const teams = (await db.prepare("SELECT team_id,nba_id FROM teams WHERE nba_id IS NOT NULL").all<{ team_id: number; nba_id: string }>()).results;
    const ids = new Map((await db.prepare("SELECT player_id,nba_id FROM players WHERE nba_id IS NOT NULL").all<{ player_id: number; nba_id: string }>()).results.map((p) => [p.nba_id, p.player_id]));
    const rows: { p: number; t: number; g: number; m: number }[] = []; let played = 0, seen = 0, unknown = 0;
    for (const t of teams) {
      // a franchise that did not play that season answers with no rows
      const j = await getJson(`${base}&TeamId=${t.nba_id}`), ps = Array.isArray(j?.multi_row_table_data) && !j.multi_row_table_data.length ? [] : parsePbp(j, "Player");
      if (ps.length) { played++; if (ps.length < 8) throw new Error(`contract: only ${ps.length} players for team ${t.nba_id}`); if (ps.some((r) => r.team_nba_id && r.team_nba_id !== t.nba_id)) throw new Error(`contract: asked for team ${t.nba_id}, got another`); }
      for (const r of ps) { seen++; const p = ids.get(r.nba_id); if (p) rows.push({ p, t: t.team_id, g: r.vals.GamesPlayed ?? 0, m: r.sample }); else unknown++; }
      if (o.gapMs) await new Promise((r) => setTimeout(r, o.gapMs));
    }
    if (played < 29) throw new Error(`contract: only ${played} teams have players`); // 29 teams until 2004
    if (unknown / seen > 0.05) throw new Error(`contract: ${unknown} of ${seen} players are not in the registry`);
    const put = db.prepare("INSERT INTO player_teams(player_id,team_id,season,games,minutes) SELECT value->>'p', value->>'t', ?1, value->>'g', value->>'m' FROM json_each(?2) WHERE true ON CONFLICT(player_id,season,team_id) DO UPDATE SET games=excluded.games, minutes=excluded.minutes");
    await db.batch(Array.from({ length: Math.ceil(rows.length / 400) }, (_, i) => put.bind(o.season, JSON.stringify(rows.slice(i * 400, i * 400 + 400)))));
    await note("ok", rows.length, unknown ? `${unknown} players not in the registry` : null);
    return { ok: true, season: o.season, rows: rows.length, unknown };
  } catch (e: any) { await note("rejected", 0, String(e.message).slice(0, 300)); return { ok: false, season: o.season, error: String(e.message) }; }
}

/** What to fetch next: this season once a week, and a day after a roster changes (a man traded twice in a week would lose his games for the team in the middle), then past seasons not saved yet, newest first. A season that failed 3 times today waits for tomorrow. */
export async function nextSeasons(db: D1Database, now: Date, max: number): Promise<string[]> {
  const cur = currentSeason(now), day = (n: number) => new Date(now.getTime() - n * 86400_000).toISOString();
  const ok = new Map((await db.prepare("SELECT season, MAX(fetched_at) at FROM snapshots WHERE dataset='player_teams' AND status='ok' GROUP BY season").all<{ season: string; at: string }>()).results.map((r) => [r.season, r.at]));
  const bad = new Map((await db.prepare("SELECT season, COUNT(*) n FROM snapshots WHERE dataset='player_teams' AND status='rejected' AND fetched_at>=? GROUP BY season").bind(day(1)).all<{ season: string; n: number }>()).results.map((r) => [r.season, r.n]));
  const moved = (await db.prepare("SELECT MAX(updated_at) at FROM players WHERE active=1").first<{ at: string | null }>())?.at ?? "", due = (at: string) => at < day(7) || (at < day(1) && moved > at);
  const past = seasonRange(FIRST_SEASON, cur).reverse().filter((s) => (s === cur ? now.getUTCMonth() !== 9 && due(ok.get(s) ?? "") : !ok.has(s)));
  return past.filter((s) => (bad.get(s) ?? 0) < 3).slice(0, max);
}
export async function fillPlayerTeams(env: { DB: D1Database }, getJson: J, max = 4, gapMs = 1500, now = new Date()) {
  const out = []; for (const season of await nextSeasons(env.DB, now, max)) out.push(await runPlayerTeams(env, getJson, { season, gapMs }, now.toISOString()));
  return out;
}

export interface Coach { espn_id: string; name: string }
/** The head coach on ESPN's team page, or null when it names none or several. */
export function parseCoach(j: any): Coach | null {
  const c = Array.isArray(j?.coach) ? j.coach : [], name = `${c[0]?.firstName ?? ""} ${c[0]?.lastName ?? ""}`.trim();
  return c.length === 1 && c[0].id && name.includes(" ") ? { espn_id: String(c[0].id), name } : null;
}
export const saveCoaches = (db: D1Database, cs: Map<string, Coach>, day: string) => db.batch([...cs].map(([team, c]) => db.prepare("INSERT INTO coaches(espn_id,team_espn_id,name,first_seen,last_seen) VALUES(?1,?2,?3,?4,?4) ON CONFLICT(espn_id,team_espn_id) DO UPDATE SET name=excluded.name,last_seen=excluded.last_seen").bind(c.espn_id, team, c.name, day)));
