/**
 * The margin we expected before tip, saved while it can still be known: "biggest surprises" and any win chance are measured against it. Last night's list shows it after the game (src/surprise.ts).
 * The number is the pregame read's own (`paperOf` in src/livepack.ts). $0: ESPN's scoreboard and database reads.
 * The last save before the scheduled tip wins; the first one of the day stays beside it. After tip nothing is written, so a result can never leak in.
 */
import type { Env } from "./ingest";
import { buildPack, seasonFor, type PackSide } from "./livepack";
import { caught } from "./log";
import { loadTrial, saveTrial, type TrialData } from "./playersfirst";
import { ESPN, espnJson, parseScoreboard, type Side } from "./live";

const DDL = `CREATE TABLE IF NOT EXISTS pregame_estimates (event_id TEXT PRIMARY KEY, night TEXT NOT NULL, tip TEXT NOT NULL, home TEXT NOT NULL, away TEXT NOT NULL,
  v INTEGER NOT NULL, margin REAL NOT NULL, facts TEXT NOT NULL, stats_as_of TEXT, saved_at TEXT NOT NULL, first_margin REAL NOT NULL, first_at TEXT NOT NULL)`;
const MIN = 60_000, etDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const qOf = (db: D1Database) => async (sql: string, binds: unknown[] = []) => (await db.prepare(sql).bind(...binds).all<any>()).results;
const r2 = (x: number) => Math.round(x * 100) / 100;

/** Cron, every ten minutes: today's games that haven't tipped. Redone hourly, and every ten minutes in the last 40 before tip, when late scratches come in. */
export async function pregameTick(env: Env, now = new Date(), fetcher: typeof fetch = fetch): Promise<{ saved: string[]; failed: string[] } | null> {
  if (now.getUTCMinutes() % 10 !== 4 || !env.STATS_DB) return null;
  const today = etDay(now), sb = await espnJson(`${ESPN}/scoreboard?dates=${today.replace(/-/g, "")}`, fetcher, now.getTime());
  const open = parseScoreboard(sb).filter((g) => g.state === "pre" && Date.parse(g.start) > now.getTime() && etDay(new Date(g.start)) === today), out = { saved: [] as string[], failed: [] as string[] };
  if (!open.length) return out;
  await env.DB.prepare(DDL).run();
  const had = new Map((await env.DB.prepare("SELECT event_id, saved_at FROM pregame_estimates WHERE night = ?").bind(today).all<{ event_id: string; saved_at: string }>()).results.map((r) => [r.event_id, Date.parse(r.saved_at)]));
  const side = (s: Side): PackSide => ({ espn_id: s.id, abbr: s.abbr, name: s.name, short: s.short, record: s.record });
  let trial: Promise<TrialData> | undefined; // read once, for all of tonight's games
  for (const g of open) {
    const last = had.get(g.id), wait = Date.parse(g.start) - now.getTime() <= 40 * MIN ? 9 : 59;
    if (last !== undefined && now.getTime() - last < wait * MIN) continue;
    try {
      const { paper, asks, stats_as_of } = await buildPack(qOf(env.STATS_DB), qOf(env.DB), { away: side(g.away), home: side(g.home) }, now, { paperOnly: true });
      if (!paper) throw new Error("no season numbers or rating for one of the teams");
      const at = now.toISOString(), m = r2(paper.margin);
      await env.DB.prepare(`INSERT INTO pregame_estimates (event_id, night, tip, home, away, v, margin, facts, stats_as_of, saved_at, first_margin, first_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(event_id) DO UPDATE SET night=excluded.night, tip=excluded.tip, v=excluded.v, margin=excluded.margin, facts=excluded.facts, stats_as_of=excluded.stats_as_of, saved_at=excluded.saved_at`)
        .bind(g.id, today, g.start, g.home.abbr, g.away.abbr, paper.v, m, JSON.stringify({ lost: paper.lost, rating: { away: paper.sides.away.rating, home: paper.sides.home.rating }, home_edge: paper.home_edge, b2b: { away: paper.sides.away.b2b, home: paper.sides.home.b2b }, men: { away: paper.sides.away.men, home: paper.sides.home.men }, asks }), stats_as_of, at, m, at).run();
      out.saved.push(g.id);
      await (trial ??= loadTrial(qOf(env.STATS_DB), qOf(env.DB), seasonFor(now), now)).then((d) => saveTrial(env, d, { id: g.id, night: today, tip: g.start, home: g.home, away: g.away }, paper, now)).catch(caught("players-first trial"));
    } catch (e) { console.warn("pregame estimate not saved:", e); out.failed.push(g.id); } // asked again in ten minutes; a game that ends without one raises the watchdog's alert
  }
  return out;
}

/** Finished games of the last three nights that never got an estimate. They can't be made afterwards, so the watchdog says so. */
export async function missingEstimates(env: Env, now = new Date()): Promise<string[]> {
  const since = etDay(new Date(now.getTime() - 3 * 86400_000));
  try {
    return (await env.DB.prepare(`SELECT away || ' at ' || home || ' ' || night g FROM game_reports r WHERE status = 'ok' AND night >= ? AND night >= (SELECT MIN(night) FROM pregame_estimates)
      AND NOT EXISTS (SELECT 1 FROM pregame_estimates p WHERE p.event_id = r.event_id) ORDER BY night`).bind(since).all<{ g: string }>()).results.map((r) => r.g);
  } catch (e) { if (/no such table/.test(String(e))) return []; throw e; }
}
