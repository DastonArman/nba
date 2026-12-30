import { ESPN, parseRoster, parseTeams } from "./espn";
import { fillPlayerTeams, FIRST_SEASON, parseCoach, saveCoaches, type Coach } from "./teamhist";
import { markUnresolved, upsertRoster, upsertTeams } from "./registry";
import { sha } from "./norm";
import { runInjuries } from "./injuries";
import { runBoxscores, fillBoxDays } from "./boxscore";
import { crossCheckMinutes } from "./check";
import { fillPlays, playsStatus } from "./plays";
import { fillPast, pastStatus } from "./pastplays";
import { runSkills } from "./skillrun";
import { runShotMaps } from "./shotmap";
import { fillQuotes, quotesStatus } from "./quotes";
import { runPbpPlayers, seedMetrics } from "./pbpstats";
import { runDarko, seedDarkoMetrics } from "./darko";
import { fillDarkoPast } from "./darkopast";
import { runEpm, seedEpmMetrics } from "./epm";
import { queryPlayer, queryHistory } from "./query";
import { seedTiers } from "./derive";
import { fillPastTeams, runPbpTeams, runPbpLineups } from "./team";
import { runSeasonMarks, runTeamMarks } from "./seasonmarks";
import { queryTeam } from "./teamquery";
import { fetchRetry } from "./retry";
import { catchUp } from "./daily";
import { freshness } from "./freshness";
import { safeEqual } from "./safe";

export interface Env { DB: D1Database; STATS_TOKEN: string }

const UA = "nba-stats-personal/0.1";
export async function getText(url: string) {
  const r = await fetchRetry(url, { headers: { "user-agent": UA, accept: "text/html,application/json" } });
  if (!r.ok) throw new Error(url + " -> HTTP " + r.status);
  return r.text();
}
export async function getJson(url: string) {
  // about every other morning from Dec 11 to 30 2026 PBPStats sent the same totals as the day before, which looks like a copy kept for a day on the way: ask for a fresh one (`missing` in src/daily.ts catches it when that isn't enough)
  const r = await fetchRetry(url, { headers: { "user-agent": UA, accept: "application/json" }, ...(url.includes("pbpstats.com") ? { cache: "no-store" as const } : {}) });
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
  return r.json();
}

/** Day-1 ESPN ingest: teams + 30 rosters. Contract checks first; a failing snapshot is recorded as rejected and changes nothing else. */
export async function runEspn(env: Env, now = new Date().toISOString()) {
  const db = env.DB;
  const teamsUrl = `${ESPN}/teams`;
  let snapUrl = teamsUrl;
  try {
    const teams = parseTeams(await getJson(teamsUrl));
    if (teams.length !== 30) throw new Error(`contract: expected 30 teams, got ${teams.length}`);
    const rosters: Record<string, ReturnType<typeof parseRoster>> = {}, heads = new Map<string, Coach>();
    for (const t of teams) {
      snapUrl = `${ESPN}/teams/${t.espn_id}/roster`;
      const j = await getJson(snapUrl), ps = parseRoster(j), head = parseCoach(j); if (head) heads.set(t.espn_id, head);
      if (ps.length < 10 || ps.length > 25) throw new Error(`contract: ${t.abbr} roster size ${ps.length}`);
      rosters[t.espn_id] = ps;
    }
    const total = Object.values(rosters).reduce((a, r) => a + r.length, 0);
    const last = await db.prepare(`SELECT row_count FROM snapshots WHERE source='espn' AND dataset='rosters' AND status='ok' ORDER BY snapshot_id DESC LIMIT 1`).first<{ row_count: number }>();
    if (last && Math.abs(total - last.row_count) / last.row_count > 0.15) throw new Error(`contract: row count ${total} vs last ${last.row_count} (>15%)`);
    await upsertTeams(db, teams, now);
    for (const t of teams) await upsertRoster(db, t.espn_id, rosters[t.espn_id], now);
    // ESPN is the registry source: every roster player has an espn_id, so all resolve by construction.
    const checksum = await sha(JSON.stringify(rosters));
    await db.prepare(`INSERT INTO snapshots(source,dataset,source_as_of,fetched_at,url,row_count,checksum,status) VALUES('espn','rosters',?,?,?,?,?,'ok')`)
      .bind(now.slice(0, 10), now, teamsUrl, total, checksum).run();
    if (heads.size) await saveCoaches(db, heads, now.slice(0, 10)).catch((e) => console.error("saving head coaches failed:", e)); // never costs us the rosters
    return { ok: true, teams: teams.length, players: total };
  } catch (e: any) {
    await db.prepare(`INSERT INTO snapshots(source,dataset,fetched_at,url,row_count,status,note) VALUES('espn','rosters',?,?,0,'rejected',?)`)
      .bind(now, snapUrl, String(e.message).slice(0, 300)).run();
    return { ok: false, error: String(e.message) };
  }
}

/** Reachability probe: can the Worker reach each host, how fast, how big. No secrets, read-only GETs, 1 request per host. */
const PROBES: [string, string][] = [
  ["espn", `${ESPN}/teams`],
  ["espn_scoreboard", `${ESPN}/scoreboard`],
  ["pbpstats", "https://api.pbpstats.com/get-totals/nba?Season=2025-26&SeasonType=Regular%20Season&Type=Player"],
  ["darko", "https://darko.app/"],
  ["dunksandthrees", "https://dunksandthrees.com/epm"],
];
export async function probe() {
  const out: any[] = [];
  for (const [name, url] of PROBES) {
    const t0 = Date.now();
    try {
      const r = await fetch(url, { headers: { "user-agent": UA } });
      const body = await r.text();
      out.push({ name, url, status: r.status, ms: Date.now() - t0, bytes: body.length, ctype: r.headers.get("content-type"), head: body.slice(0, 120) });
    } catch (e: any) { out.push({ name, url, error: String(e.message), ms: Date.now() - t0 }); }
  }
  return out;
}

/** NBA season string, e.g. "2026-27" (season rolls over in October). */
export function currentSeason(now = new Date()): string {
  const y = now.getUTCFullYear(), start = now.getUTCMonth() >= 9 ? y : y - 1;
  return start + "-" + String(start + 1).slice(2);
}

/** "2000-01".."2003-04" -> every season label, oldest first. */
export function seasonRange(from: string, to: string): string[] {
  const a = +from.slice(0, 4), b = +to.slice(0, 4), out: string[] = [];
  for (let y = a; y <= b && out.length < 60; y++) out.push(y + "-" + String((y + 1) % 100).padStart(2, "0"));
  return out;
}

/** YYYYMMDD in America/New_York, offset by N days. */
export function etDate(offsetDays: number, now = Date.now()): string {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
  return f.format(new Date(now + offsetDays * 86400000)).replace(/-/g, "");
}

/** Between the hourly runs, only the injury report: most stars are ruled in or out in the last hour before tip. */
const LATE_NEWS = "15,30,45 0-4,16-23 * * *";
/** Every season before this one that PBPStats has. */
const pastSeasons = () => seasonRange(FIRST_SEASON, currentSeason()).slice(0, -1);

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const u = new URL(req.url);
    const json = (o: unknown, s = 200) => new Response(JSON.stringify(o, null, 1), { status: s, headers: { "content-type": "application/json" } });
    if (u.pathname === "/health") return json({ ok: true });
    if (!env.STATS_TOKEN || !safeEqual(req.headers.get("authorization") ?? "", `Bearer ${env.STATS_TOKEN}`)) return json({ error: "unauthorized" }, 401);
    if (u.pathname === "/peek") { // recon helper: token-locked, allowlisted hosts, returns a slice of the raw body
      const t = u.searchParams.get("u") ?? "";
      if (!/^https:\/\/(site\.api\.espn\.com|api\.pbpstats\.com|darko\.app|dunksandthrees\.com)\//.test(t)) return json({ error: "host not allowed" }, 400);
      const off = +(u.searchParams.get("off") ?? 0), max = +(u.searchParams.get("max") ?? 6000);
      const r = await fetch(t, { headers: { "user-agent": UA } });
      return new Response((await r.text()).slice(off, off + max), { status: r.status, headers: { "content-type": "text/plain" } });
    }
    if (u.pathname === "/query") { // read-only: one block per source, never blended
      const q = u.searchParams; const pid = q.get("player_id");
      return json(await queryPlayer(env.DB, { player_id: pid ? +pid : undefined, name: q.get("name") ?? undefined, season: q.get("season") ?? undefined,
        phase: q.get("phase") === "playoffs" ? "playoffs" : "regular", tier: q.get("tier") === "core" ? "core" : "broad", keys: q.get("keys")?.split(",").filter(Boolean) }));
    }
    if (u.pathname === "/query-team") { const q = u.searchParams; return json(await queryTeam(env.DB, { team: q.get("team") ?? "", season: q.get("season") ?? undefined, phase: q.get("phase") === "playoffs" ? "playoffs" : "regular" })); }
    if (u.pathname === "/history") {
      const q = u.searchParams; const src = q.get("source") as "pbpstats" | "dunksandthrees" | "darko";
      if (!["pbpstats", "dunksandthrees", "darko"].includes(src) || !q.get("player_id") || !q.get("key")) return json({ error: "need player_id, source, key" }, 400);
      return json(await queryHistory(env.DB, { player_id: +q.get("player_id")!, source: src, key: q.get("key")!, phase: q.get("phase") ?? undefined }));
    }
    if (u.pathname === "/run/tiers") { await seedMetrics(env.DB); await seedDarkoMetrics(env.DB); await seedEpmMetrics(env.DB); await seedTiers(env.DB); return json({ ok: true }); }
    if (u.pathname === "/probe") return json(await probe());
    if (u.pathname === "/run/injuries") return json(await runInjuries(env, getJson));
    if (u.pathname === "/run/box") return json(await runBoxscores(env, getJson, u.searchParams.get("date") ?? etDate(-1)));
    if (u.pathname === "/run/pbp") {
      await seedMetrics(env.DB);
      const season = u.searchParams.get("season") ?? currentSeason();
      const seasonType = u.searchParams.get("type") === "playoffs" ? "Playoffs" : "Regular Season";
      return json(await runPbpPlayers(env, getJson, { season, seasonType, createInactive: u.searchParams.get("create") === "1", gapMs: 2000 }));
    }
    if (u.pathname === "/run/pbp-backfill") { // seasons from..to (default 3 past seasons), regular+playoffs, 3 s apart (PBPStats politeness); max 3 seasons per call
      await seedMetrics(env.DB); const out: unknown[] = [];
      const from = u.searchParams.get("from"), to = u.searchParams.get("to");
      const seasons = from ? seasonRange(from, to ?? from).slice(0, 3) : ["2025-26", "2024-25", "2023-24"];
      for (const season of seasons) for (const seasonType of ["Regular Season", "Playoffs"] as const) {
        out.push(await runPbpPlayers(env, getJson, { season, seasonType, createInactive: true, historical: !!from && +season.slice(0, 4) < 2023, gapMs: 2000 })); await new Promise(r => setTimeout(r, 3000));
      }
      return json(out);
    }
    if (u.pathname === "/run/pbp-teams") {
      const season = u.searchParams.get("season") ?? currentSeason(); const seasonType = u.searchParams.get("type") === "playoffs" ? "Playoffs" : "Regular Season";
      return json(await runPbpTeams(env, getJson, { season, seasonType }));
    }
    if (u.pathname === "/run/pbp-lineups") {
      const season = u.searchParams.get("season") ?? currentSeason(); const seasonType = u.searchParams.get("type") === "playoffs" ? "Playoffs" : "Regular Season";
      return json(await runPbpLineups(env, getJson, { season, seasonType, gapMs: 2000 }));
    }
    if (u.pathname === "/run/darko") { await seedDarkoMetrics(env.DB); return json(await runDarko(env, getText, currentSeason())); }
    if (u.pathname === "/run/darko-past") return json(await fillDarkoPast(env, getText, currentSeason()));
    if (u.pathname === "/run/epm") { await seedEpmMetrics(env.DB); return json(await runEpm(env, getText, currentSeason())); }
    if (u.pathname === "/run/espn") return json(await runEspn(env));
    if (u.pathname === "/freshness") return json(await freshness(env.DB));
    if (u.pathname === "/run/catchup") return json(await catchUp(env, getJson, getText));
    if (u.pathname === "/run/box-fill") { const y = +currentSeason().slice(0, 4); return json(await fillBoxDays(env, getJson, u.searchParams.get("from") ?? y + "1001", u.searchParams.get("to") ?? etDate(-1), Math.min(10, +(u.searchParams.get("days") ?? 5)))); }
    if (u.pathname === "/run/plays") return json(await fillPlays(env, getJson, Math.min(30, +(u.searchParams.get("max") ?? 15))));
    if (u.pathname === "/run/past-plays") return json(await fillPast(env, getJson, { max: Math.min(60, +(u.searchParams.get("max") ?? 10)) }));
    if (u.pathname === "/run/skills") return json(await runSkills(env));
    if (u.pathname === "/run/shot-maps") return json(await runShotMaps(env));
    if (u.pathname === "/run/past-teams") return json(await fillPastTeams(env, getJson, pastSeasons()));
    if (u.pathname === "/run/season-marks") return json({ players: await runSeasonMarks(env), teams: await runTeamMarks(env) });
    if (u.pathname === "/run/quotes") return json(await fillQuotes(env, getText, Math.min(40, +(u.searchParams.get("max") ?? 25))));
    if (u.pathname === "/run/check-minutes") return json(await crossCheckMinutes(env.DB, u.searchParams.get("season") ?? currentSeason(), u.searchParams.get("phase") === "playoffs" ? "playoffs" : "regular", new Date().toISOString(), true));
    if (u.pathname === "/status") {
      const [snaps, pl, unres, plays, quotes, past] = await Promise.all([
        env.DB.prepare(`SELECT source,dataset,status,row_count,fetched_at,note FROM snapshots ORDER BY snapshot_id DESC LIMIT 10`).all(),
        env.DB.prepare(`SELECT COUNT(*) n, SUM(team_espn_id IS NOT NULL) rostered FROM players`).first(),
        env.DB.prepare(`SELECT COUNT(*) n FROM id_unresolved`).first(),
        playsStatus(env.DB), quotesStatus(env.DB), pastStatus(env.DB)]);
      return json({ snapshots: snaps.results, players: pl, unresolved: unres, plays, quotes, past });
    }
    return json({ error: "not found" }, 404);
  },
  async scheduled(e: ScheduledController, env: Env) {
    const safe = async (f: () => Promise<unknown>) => { try { await f(); } catch (err) { console.error("stats job failed:", err); } };
    if (e.cron === LATE_NEWS) return safe(() => runInjuries(env, getJson));
    if (e.cron !== "30 10 * * *") await safe(() => runEspn(env)); // every run reads the 30 rosters, so a trade is on the site within the hour, not the next morning (Daston, Dec 30 2026: "rosters are always up to date")
    if (e.cron === "30 10 * * *") {
      await safe(() => runEspn(env)); await safe(() => runBoxscores(env, getJson, etDate(-1)));
      await safe(() => fillPlays(env, getJson)); await safe(() => fillQuotes(env, getText)); // 5:30 AM ET: most postgame quotes are up by now
      await safe(() => runPbpPlayers(env, getJson, { season: currentSeason(), seasonType: "Regular Season", gapMs: 2000 }));
      await safe(() => runDarko(env, getText, currentSeason()));
      await safe(() => runEpm(env, getText, currentSeason()));
      await safe(() => runPbpTeams(env, getJson, { season: currentSeason(), seasonType: "Regular Season" }));
    }
    if (e.cron === "30 22 * * *") await safe(() => runPbpLineups(env, getJson, { season: currentSeason(), seasonType: "Regular Season", gapMs: 2000 }));
    if (e.cron === "45 6 * * *") await safe(() => runBoxscores(env, getJson, etDate(-1))); // 1:45 AM ET: last night's finals, so they are answerable before the 5:30 AM run
    await safe(() => runInjuries(env, getJson));
    // same-day retry: any daily feed with no good snapshot in its window is asked again at every later run (not at the 10:30 run itself, which already retried in place)
    if (e.cron !== "30 10 * * *") await safe(() => catchUp(env, getJson, getText));
    await safe(() => fillPlayerTeams(env, getJson)); // last: up to 4 seasons of 30 requests while the past is being filled, then once a week
    await safe(() => runSkills(env)); // the shot model's score for each new final; 1,500 games a run while it works through past seasons
    await safe(() => runShotMaps(env)); // each player's shots on the floor, again when there are new finals
    await safe(() => fillPastTeams(env, getJson, pastSeasons())); // nothing left to ask for once every past season is saved
    await safe(() => runSeasonMarks(env)); await safe(() => runTeamMarks(env)); await safe(() => fillDarkoPast(env, getText, currentSeason())); // DARKO last: thirty of its pages a run, one every couple of seconds, until every player's past seasons are in, then once a season; before it, each player's percentiles and each team's places by season, again when the totals change
  },
};
