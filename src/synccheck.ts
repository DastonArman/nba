/**
 * Nightly check that features which show the same fact still agree on real games (the same idea as scripts/sync-test.ts, on live data). $0: database reads only.
 * Runs once a day from the watchdog after the overnight stats refresh, and again each half hour while something is wrong, so a fix clears the alert by itself.
 */
import type { Env } from "./ingest";
import { queryTeam } from "../stats/src/teamquery";
import { leagueOf } from "./briefdata";
import { findReports, REPORT_V, type GameReport } from "./gamereport";
import { gameText } from "./gamenotes";
import type { Ask } from "./gameplan";
import { elapsedFrac, type LiveGame } from "./live";
import { besideUsual, farAbove } from "./livewhy";

/**
 * One game page's parts about the same player agree, live or finished: his points in the reasons and the headline are the box score's, and a man far above his usual
 * is never left out of the reasons (Flagg's 34, usually 22 by now, stood in the pregame answers and nowhere in "Why Dallas leads", Dec 29 2026). `avg` = points a game by player id.
 */
export function nightProblems(g: LiveGame, avg: Map<string, number>): string[] {
  if (!g.why || g.state === "pre") return []; const out: string[] = [], share = g.state === "post" ? 1 : elapsedFrac(g.period, g.clock), named = (n: string) => g.why!.rows.some((r) => r.fact.startsWith(`${n} `));
  const box = (n: string) => g.players.filter((p) => p.name === n);
  const same = (n: string, pts: number, where: string) => { const l = box(n); if (l.length && !l.some((p) => p.pts === pts)) out.push(`${n} has ${pts} points in ${where} and ${l[0].pts} in the box score`); };
  for (const r of g.why.rows) { const m = /^(.+?) (\d+) pts/.exec(r.fact); if (m) same(m[1], +m[2], "the reasons"); }
  for (const e of [...g.why.edges.home, ...g.why.edges.away]) { const m = /^(.+)'s (\d+) points$/.exec(e); if (!m) continue; same(m[1], +m[2], "the headline"); if (!named(m[1])) out.push(`${m[1]} is in the headline and not in the reasons`); }
  for (const p of g.players) { const u = avg.get(p.id); if (u !== undefined && p.min >= 8 && farAbove(p.pts, u, share) && p.pts >= p.fga + 0.44 * p.fta && !named(p.name)) out.push(`${p.name} has ${p.pts} points, ${besideUsual(u, share, g.state === "post")}, and the reasons leave him out`); }
  return out;
}

/** What must hold inside one report: every way it states a fact gives the same number. */
export function reportProblems(r: GameReport, /** the averages saved with the questions before tip */ avg = new Map<string, number>()): string[] {
  const out: string[] = [], name = `${r.away.abbr} at ${r.home.abbr} ${r.night}`, bad = (s: string) => out.push(`${name}: ${s}`);
  if (!r.teams || !r.points || !r.why) { bad("the report is missing its comparison or its reasons"); return out; }
  for (const s of ["home", "away"] as const) {
    const p = r.points[s], t = r.teams[s], abbr = r[s].abbr, pts = 3 * p.three.m + 2 * (p.rim.m + p.paint.m + p.mid.m) + p.ft.m, quarters = r.lines[s].reduce((n, x) => n + Number(x), 0);
    if (pts !== r[s].score) bad(`${abbr} points by spot add up to ${pts}, final ${r[s].score}`);
    if (r.lines[s].length && quarters !== r[s].score) bad(`${abbr} quarters add up to ${quarters}, final ${r[s].score}`);
    if (p.three.m !== t.tpm || p.three.a !== t.tpa) bad(`${abbr} threes are ${p.three.m} of ${p.three.a} in the reasons and ${t.tpm} of ${t.tpa} in the box score`);
  }
  const m = r.home.score - r.away.score, sum = Object.values(r.why.parts).reduce((a, b) => a + b, 0);
  if (Math.abs(sum - m) > 0.01) bad(`the margin split adds up to ${sum.toFixed(1)}, margin ${m}`);
  if (r.luck && r.luck.sd === undefined && Math.abs(r.luck.home - r.luck.away - (m - r.why.parts.threes - r.why.parts.ftmake)) > 1.01) bad("the shooting luck-adjusted score doesn't match the margin split");
  const to = r.why.rows.find((x) => x.key === "to" && /points off turnovers/i.test(x.sub)); // the row under the headline and the comparison table once said 28 and 26
  if (to && !(["home", "away"] as const).every((s) => to.sub.includes(`${r[s].abbr} ${r.teams![s].offTo}`))) bad(`points off turnovers are ${r.away.abbr} ${r.teams.away.offTo}, ${r.home.abbr} ${r.teams.home.offTo} in the comparison, but the reasons say: ${to.sub}`);
  for (const x of nightProblems(r, avg)) bad(x);
  if (!gameText(r).includes(`${Math.max(r.home.score, r.away.score)}, `)) bad("the words don't carry the final score");
  return out;
}

/** A roster the site has wrong: a man played for a team after his line here was last changed, and we have him on another one or on none. A box score beats a roster. */
export function rosterProblems(reports: Pick<GameReport, "night" | "home" | "away" | "players">[], men: { espn: string; name: string; abbr: string | null; changed: string }[]): string[] {
  const last = new Map<string, { night: string; abbr: string }>();
  for (const r of reports) for (const p of r.players ?? []) if (p.min > 0 && r.night >= (last.get(p.id)?.night ?? "")) last.set(p.id, { night: r.night, abbr: r[p.side].abbr });
  return men.flatMap((m) => { const g = last.get(m.espn); return g && g.abbr !== m.abbr && m.changed.slice(0, 10) < g.night ? [`${m.name} played for ${g.abbr} on ${g.night}, but our roster has him ${m.abbr ? `on ${m.abbr}` : "on no team"}`] : []; });
}

export interface SyncResult { at: string; games: number; teams: string[]; problems: string[] }
export async function syncCheck(env: Env, now = new Date()): Promise<SyncResult> {
  const db = env.STATS_DB; if (!db) throw new Error("stats database is not connected");
  const problems: string[] = [], from = new Date(now.getTime() - 3 * 86400_000).toISOString().slice(0, 10), settled = new Date(now.getTime() - 6 * 3600_000).toISOString();
  // 1. every finished game of the last days has a report, and it agrees with the box score the stats side stored on its own
  const reports = new Map((await findReports(env, { since: new Date(Date.parse(from) - 86400_000).toISOString().slice(0, 10), limit: 80 })).map((r) => [r.id, r]));
  const box = (await db.prepare(`SELECT s.split id, SUM(json_extract(v.vals, '$.PTS')) pts, SUM(json_extract(v.vals, '$."3PTM"')) tpm, SUM(json_extract(v.vals, '$.FTM')) ftm, COUNT(*) n, s.row_count rows FROM snapshots s JOIN stat_rows v ON v.snapshot_id = s.snapshot_id
    WHERE s.source = 'espn' AND s.dataset = 'boxscore' AND s.status = 'ok' AND s.phase <> 'preseason' AND s.source_as_of >= ? AND s.fetched_at < ? GROUP BY s.snapshot_id`).bind(from, settled).all<{ id: string; pts: number; tpm: number; ftm: number; n: number; rows: number }>()).results;
  for (const b of box) {
    const r = reports.get(b.id); if (!r) { problems.push(`game ${b.id} has a box score but no saved report`); continue; }
    if (r.v !== REPORT_V) problems.push(`game ${b.id} is still on report version ${r.v}, not ${REPORT_V}`);
    if (b.n < b.rows || !r.teams) continue; // a player the stats side couldn't match: the totals can't be compared
    const t = r.teams, name = `${r.away.abbr} at ${r.home.abbr} ${r.night}`;
    for (const [what, here, there] of [["points", r.home.score + r.away.score, b.pts], ["threes", t.home.tpm + t.away.tpm, b.tpm], ["free throws", t.home.ftm + t.away.ftm, b.ftm]] as const) if (here !== there) problems.push(`${name}: ${what} are ${here} in the report and ${there} in the stats database`);
  }
  const asked = new Map((await env.DB.prepare("SELECT event_id id, json_extract(facts, '$.asks') asks FROM pregame_estimates WHERE event_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify([...reports.keys()])).all<{ id: string; asks: string | null }>().catch((e) => { console.warn("the averages before tip:", e); return { results: [] }; })).results.map((x) => [x.id, new Map((JSON.parse(x.asks ?? "[]") as Ask[]).flatMap((a) => (a.k === "men" ? a.men.map((m) => [m.id, m.avg] as [string, number]) : [])))]));
  for (const r of reports.values()) problems.push(...reportProblems(r, asked.get(r.id)));
  // rosters: read lately, and nobody has since played for another team than the one we have him on
  const read = (await db.prepare("SELECT MAX(fetched_at) at FROM snapshots WHERE source='espn' AND dataset='rosters' AND status='ok'").first<{ at: string | null }>())?.at;
  if (!read || now.getTime() - Date.parse(read) > 14 * 3600_000) problems.push(`the rosters were last read from ESPN ${read ?? "never"}`);
  problems.push(...rosterProblems([...reports.values()], (await db.prepare("SELECT p.espn_id espn, p.name, t.abbr, p.updated_at changed FROM players p LEFT JOIN teams t ON t.espn_id = p.team_espn_id WHERE p.espn_id IS NOT NULL").all<{ espn: string; name: string; abbr: string | null; changed: string }>()).results));
  // the shot model's score of a finished game is the stats job's, on every page
  const judged = (await db.prepare("SELECT event_id id, home, away FROM shot_luck WHERE event_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify([...reports.values()].filter((r) => r.luck?.sd !== undefined).map((r) => r.id))).all<{ id: string; home: number; away: number }>()).results;
  for (const s of judged) { const r = reports.get(s.id)!, l = r.luck!; if (Math.max(Math.abs(l.home - s.home), Math.abs(l.away - s.away)) > 1.5) problems.push(`${r.away.abbr} at ${r.home.abbr} ${r.night}: the shooting luck-adjusted score is ${l.away}-${l.home} on the page and ${s.away.toFixed(1)}-${s.home.toFixed(1)} in the shot model`); }
  // 2. the brief and chat give the same season numbers (three teams a day, all thirty every ten days)
  const L = await leagueOf(env, now), k = Math.floor(now.getTime() / 86400_000) % 10, teams = [...L.teams].sort((a, b) => a.name.localeCompare(b.name)).slice(3 * k, 3 * k + 3), r1 = (x: number) => Math.round(x * 10) / 10;
  for (const t of teams) {
    const q: any = await queryTeam(db, { team: t.name, topOnOff: 0 }, now); if (!q.ok) { problems.push(`chat has no season numbers for ${t.name}`); continue; }
    const says = (list: any[], label: string) => list.find((x) => x.label === label)?.value;
    for (const [what, chat, brief] of [["net rating", says(q.ratings, "Net rating"), t.v.net], ["turnovers", says(q.four_factors.offense, "TOV%"), t.v.tov], ["offensive rebounds", says(q.four_factors.offense, "OREB%"), t.v.orb]] as const)
      if (Math.abs(chat - r1(brief)) > 0.051) problems.push(`${t.name} ${what}: ${chat} in chat, ${r1(brief)} in the brief`);
  }
  return { at: now.toISOString(), games: box.length, teams: teams.map((t) => t.name), problems };
}
