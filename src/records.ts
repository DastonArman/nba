/**
 * Whose record is better or worse than the team: what each of the 30 records would be without luck in close games and in shooting. Daston, Dec 31 2026: "clearly see whose record is over or under performing their true team quality",
 * "whose record is more fraud or paper tiger vs. teams to watch out for", "where the standings page might mislead someone". Rules, never a model. The only home of these numbers.
 * THREE PARTS THAT ADD UP TO THE GAP, so nothing is counted twice: close games (the record against what the points say), the schedule (the points against who they were scored on), shooting luck (`shot_luck`, the shot model's own score of each
 * game, summed up). Injuries are no luck of this kind and stay out: they are `readNow`'s. Points become wins with `SPREAD`, the same number as the chance before tip; 13.75 fitted 90 team seasons best.
 * TESTED Dec 31 2026 on 2023-24 to 2025-26, every team cut at about 33 games, 90 in all. About half of a gap was gone in the rest of the season (close games kept .57 +/- .21 of theirs, shooting luck .27 +/- .22).
 * The 15 most flattered had won 59%, played like 49% and then won 53%; the 15 most unlucky 33%, 46%, then 43%. Of two teams with the same record and 3 wins between their gaps, the better one did better from there in 30 of 42 pairs.
 * As a forecast "played like" beat the record itself only slightly (a typical miss of 9.0 wins in 82 against 9.3), so a page never says a record means nothing, and never what comes next.
 * His experts do the same: Nate Duncan sets luck-adjusted net rating beside the real one (the Grizzlies, Nov 16 2026), Danny Leroux the 76ers' record beside their net rating.
 */
import type { Env } from "./ingest";
import { seasonOf } from "./live";
import { readRankings } from "./rankings";
import { HOME } from "./teamrating";
import { below, SPREAD } from "./winchance";

/** Raise when what is saved, or how it is worked out, changes. */
const RECORDS_V = 1, KEY = "records:latest";
/** Wins: under this a page calls a record about right. Our choice, not measured: on Dec 31 2026 ten teams were past it. */
export const TELLS = 3;
/** A close game: decided by this many points or fewer. */
export const CLOSE = 5;

export interface RecordGame { home: string; away: string; /** the final, home minus away */ final: number; /** without the minutes after it was decided (src/decided.ts) */ margin: number; /** the final without shooting luck; null when the shot model hasn't judged it */ fair: number | null; /** points each side scored above what its shots were worth; missing like `fair` */ above?: { home: number; away: number } | null }
export interface TeamRecord { abbr: string; w: number; l: number; /** wins it has played like, a whole number */ like: number; /** real wins minus `like`: what a page shows */ gap: number; /** where the gap comes from, in wins, adding up to the gap before rounding */ close: number; schedule: number; luck: number; /** points a game, real finals */ points: number; /** points a game that were shooting luck, for both teams' shots */ luckPoints: number; /** the opponents' half of it, exact: points a game they scored above what their shots were worth (src/defluck.ts reads it) */ their?: number; /** record in close games */ near: [w: number, l: number] }
export interface Records { v: number; sig: string; at: string; season: string; through: string; teams: TeamRecord[] }

const r1 = (x: number) => Math.round(x * 10) / 10 + 0;
/** `strength` = points a game against an average team (`rating` in src/rankings.ts), for the schedule. */
export function recordsOf(games: RecordGame[], strength: Map<string, number>): TeamRecord[] {
  return [...strength.keys()].flatMap((abbr): TeamRecord[] => {
    let n = 0, w = 0, real = 0, margin = 0, luck = 0, their = 0, faced = 0; const near: [number, number] = [0, 0];
    for (const g of games) {
      const d = g.home === abbr ? 1 : g.away === abbr ? -1 : 0; if (!d) continue;
      const won = g.final * d > 0; n++; w += +won; real += g.final * d; margin += g.margin * d; luck += g.fair === null ? 0 : (g.final - g.fair) * d; their += (d > 0 ? g.above?.away : g.above?.home) ?? 0;
      faced += (strength.get(d > 0 ? g.away : g.home) ?? 0) - HOME * d; if (Math.abs(g.final) <= CLOSE) near[won ? 0 : 1]++;
    }
    if (!n) return [];
    const wins = (points: number) => n * below(points / n / SPREAD), byPoints = wins(margin), bySchedule = wins(margin + faced), fair = wins(margin + faced - luck), like = Math.round(fair);
    return [{ abbr, w, l: n - w, like, gap: w - like, close: r1(w - byPoints), schedule: r1(byPoints - bySchedule), luck: r1(bySchedule - fair), points: r1(real / n), luckPoints: r1(luck / n), their: their / n, near }];
  }).sort((a, b) => b.w / (b.w + b.l) - a.w / (a.w + a.l) || b.w - a.w || a.abbr.localeCompare(b.abbr));
}

const saved = async (env: Env): Promise<Records | null> => { const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(); return r ? JSON.parse(r.value) : null; };
/** Cron, a minute after the rankings: again when they have changed or the shot model has judged another game. $0: database reads. */
export async function recordsTick(env: Env, now = new Date()): Promise<boolean> {
  if (now.getUTCMinutes() % 10 !== 8 || !env.STATS_DB) return false;
  const season = seasonOf(now), ranks = await readRankings(env, now); if (!ranks?.teams.length) return false;
  const judged = (await env.STATS_DB.prepare("SELECT l.event_id id, l.home, l.away FROM shot_luck l JOIN game_plays p ON p.event_id = l.event_id WHERE p.season = ? AND p.phase = 'regular-season'").bind(season).all<{ id: string; home: number; away: number }>()).results;
  // "b": saved again once with `their`, which a page does without until then
  const sig = `${RECORDS_V}b:${ranks.at}:${judged.length}`; if ((await saved(env))?.sig === sig) return false;
  // the Cup final is in no record: ESPN sends none for it
  const games = (await env.DB.prepare("SELECT event_id id, home, away, home_score hs, away_score aws, home_score - away_score final, json_extract(facts,'$.decided.full') early FROM game_reports WHERE status = 'ok' AND season = ? AND phase = 'regular' AND night <= ? AND json_extract(facts,'$.home.record') <> ''").bind(season, ranks.through).all<{ id: string; home: string; away: string; hs: number; aws: number; final: number; early: number | null }>()).results;
  const fair = new Map(judged.map((j) => [String(j.id), j]));
  const teams = recordsOf(games.map((g) => { const f = fair.get(String(g.id)); return { home: g.home, away: g.away, final: g.final, margin: g.early ?? g.final, fair: f ? f.home - f.away : null, above: f ? { home: g.hs - f.home, away: g.aws - f.away } : null }; }), new Map(ranks.teams.map((t) => [t.abbr, t.rating])));
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify({ v: RECORDS_V, sig, at: now.toISOString(), season, through: ranks.through, teams } satisfies Records)).run();
  return true;
}
/** Nothing from an older version or last season. */
export const readRecords = async (env: Env, now = new Date()): Promise<Records | null> => { const r = await saved(env); return r && r.v === RECORDS_V && r.season === seasonOf(now) && r.teams.length === 30 ? r : null; };
