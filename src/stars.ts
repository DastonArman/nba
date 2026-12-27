/**
 * Each team's stars, 0 to 3, and whether each one is playing today: "is Steph playing?" is the first thing Daston and Deanna ask about a game (Dec 27 2026).
 * The only home of both. The list on the page, the picks (src/watch.ts) and anything else that says "star" read `todaysStars`.
 * Who counts comes from three facts, never from a hand-typed list of names on teams: honors won (below, each with its source), how good he is this season
 * (EPM and DARKO), and how much he scores. The team is the stats database's, today's status is ESPN's report read by `availOf`, the same code as the pregame read.
 */
import type { Env } from "./ingest";
import { availOf, recentGames, seasonFor, type Avail, type Q } from "./livepack";

/** Kept by `players.name_norm`. All-Star = named to the team, hurt or not. Add a year when the teams are announced (All-Star in February, All-NBA in May) and drop the oldest. */
export const HONORS: { what: "allstar" | "allnba"; year: number; source: string; names: string[] }[] = [
  { what: "allstar", year: 2026, source: "https://www.si.com/nba/all-star-game/rosters-finalized-after-kawhi-leonard-addition-us-stars-stripes-world", names: ["scottie barnes", "devin booker", "cade cunningham", "jalen duren", "anthony edwards", "chet holmgren", "jalen johnson", "tyrese maxey", "jaylen brown", "jalen brunson", "brandon ingram", "kevin durant", "lebron james", "kawhi leonard", "donovan mitchell", "norman powell", "giannis antetokounmpo", "deni avdija", "luka doncic", "alperen sengun", "nikola jokic", "jamal murray", "pascal siakam", "karl anthony towns", "victor wembanyama", "stephen curry", "shai gilgeous alexander"] },
  { what: "allstar", year: 2025, source: "https://www.nba.com/news/2025-nba-all-star-draft", names: ["lebron james", "stephen curry", "anthony davis", "kyrie irving", "jayson tatum", "kevin durant", "damian lillard", "james harden", "jaylen brown", "anthony edwards", "jalen brunson", "jaren jackson", "jalen williams", "darius garland", "evan mobley", "cade cunningham", "tyler herro", "nikola jokic", "shai gilgeous alexander", "victor wembanyama", "pascal siakam", "alperen sengun", "karl anthony towns", "donovan mitchell", "trae young", "giannis antetokounmpo"] },
  { what: "allstar", year: 2024, source: "https://www.cbssports.com/nba/news/2024-nba-all-star-game-rosters-starters-full-squads-as-game-returns-to-traditional-east-vs-west-format", names: ["giannis antetokounmpo", "tyrese haliburton", "damian lillard", "jayson tatum", "bam adebayo", "joel embiid", "paolo banchero", "jaylen brown", "jalen brunson", "tyrese maxey", "donovan mitchell", "trae young", "scottie barnes", "julius randle", "lebron james", "luka doncic", "kevin durant", "shai gilgeous alexander", "nikola jokic", "devin booker", "stephen curry", "anthony davis", "anthony edwards", "paul george", "kawhi leonard", "karl anthony towns"] },
  { what: "allnba", year: 2026, source: "https://www.hoopsrumors.com/2026/05/nba-announces-2025-26-all-nba-teams.html", names: ["shai gilgeous alexander", "nikola jokic", "victor wembanyama", "luka doncic", "cade cunningham", "jaylen brown", "kawhi leonard", "donovan mitchell", "kevin durant", "jalen brunson", "tyrese maxey", "jamal murray", "jalen johnson", "jalen duren", "chet holmgren"] },
  { what: "allnba", year: 2025, source: "https://www.cbssports.com/nba/news/2025-all-nba-teams-shai-gilgeous-alexander-headlines-first-team-lebron-james-gets-21st-selection-in-a-row", names: ["shai gilgeous alexander", "nikola jokic", "giannis antetokounmpo", "jayson tatum", "donovan mitchell", "jalen brunson", "evan mobley", "anthony edwards", "stephen curry", "lebron james", "tyrese haliburton", "karl anthony towns", "cade cunningham", "james harden", "jalen williams"] },
];
/** Players Daston and Deanna follow: always on the list, whatever the numbers say. */
export const FOLLOWED = new Set(["anthony edwards", "lamelo ball", "stephen curry", "lebron james"]);
/** What a fan calls him when it isn't his last name. */
const CALLED: Record<string, string> = { "stephen curry": "Steph", "lamelo ball": "LaMelo", "lebron james": "LeBron", "luka doncic": "Luka", "giannis antetokounmpo": "Giannis", "victor wembanyama": "Wemby", "shai gilgeous alexander": "Shai", "karl anthony towns": "Towns", "kawhi leonard": "Kawhi", "kyrie irving": "Kyrie", "jalen johnson": "Jalen Johnson", "jalen williams": "Jalen Williams", "jaren jackson": "Jaren Jackson", "trae young": "Trae", "zion williamson": "Zion", "cade cunningham": "Cade" };

/** What the page says about a star. A player ESPN calls probable, or says nothing about, is playing; "maybe" also covers a note about a game that is over. */
export type Playing = "playing" | "maybe" | "doubtful" | "out";
export const playingOf = (a: Avail | null): Playing => (a === null || a === "probable" ? "playing" : a === "out" || a === "doubtful" ? a : "maybe");
export interface Star { pid: number; name: string; short: string; /** how big a star, about 4 to 14 */ power: number; followed: boolean; playing: Playing }
export interface Stars { at: string; /** when ESPN's injury report was last read */ report: string | null; teams: Record<string, Star[]> }

export interface StarFacts { name_norm: string; epm: number | null; dpm: number | null; games: number; ppg: number; prevGames: number; prevPpg: number }
/** Rating points above an average player, plus his honors, plus his scoring over 15 a game. */
export function starPower(p: StarFacts): { power: number; honors: number } {
  const rate = p.epm != null && p.dpm != null ? (p.epm + p.dpm) / 2 : p.epm ?? p.dpm ?? 0, honors = HONORS.reduce((a, h) => a + (h.names.includes(p.name_norm) ? (h.what === "allnba" ? 1.5 : 1) : 0), 0);
  const ppg = p.games >= 10 ? p.ppg : Math.max(p.prevGames >= 10 ? p.prevPpg : 0, p.games >= 3 ? p.ppg : 0);
  return { power: Math.round(10 * (rate + honors + Math.max(0, ppg - 15) / 5)) / 10, honors };
}
/** Someone with honors has to still be good; someone without any has to play like an All-Star now. */
const BAR = { honored: 3, unknown: 5 }, MOST = 3;
export const isStar = (p: StarFacts) => { const s = starPower(p); return FOLLOWED.has(p.name_norm) || s.power >= (s.honors ? BAR.honored : BAR.unknown); };
export const shortName = (name: string, norm: string) => CALLED[norm] ?? name.replace(/\s+(?:Jr\.?|Sr\.?|II|III|IV)$/, "").split(" ").slice(1).join(" ");

/** Every team's stars with today's status, best first. Cheap enough for every ten minutes: a few thousand rows. */
export async function findStars(qs: Q, now = new Date()): Promise<Stars> {
  const { season, prev } = seasonFor(now), day = (n: number) => new Date(now.getTime() - n * 86400_000).toISOString().slice(0, 10);
  const totals = "SELECT vals FROM stat_latest WHERE source='pbpstats' AND dataset='totals' AND season=? AND phase='regular' AND split='player' AND entity_kind='player' AND entity_id=p.player_id";
  const [rows, rates, box, seen] = await Promise.all([
    qs(`SELECT p.player_id pid, p.name, p.name_norm, p.team_espn_id team, (${totals}) v, (${totals}) pv, i.status, i.short_comment c, i.reported_at ra
      FROM players p LEFT JOIN injury_latest i ON i.player_id = p.player_id WHERE p.active = 1 AND p.team_espn_id IS NOT NULL`, [season, prev]),
    qs("SELECT entity_id pid, source, vals FROM stat_latest WHERE entity_kind='player' AND season=? AND ((source='dunksandthrees' AND dataset='epm') OR (source='darko' AND dataset='dpm'))", [season]), // apart from the players: looked up one by one it read 286,000 rows
    qs(`SELECT s.split, s.source_as_of d, r.entity_id pid, p.team_espn_id team, r.vals FROM snapshots s JOIN stat_rows r ON r.snapshot_id = s.snapshot_id AND r.entity_kind='player' JOIN players p ON p.player_id = r.entity_id
      WHERE s.source='espn' AND s.dataset='boxscore' AND s.status='ok' AND s.source_as_of >= ?`, [day(21)]),
    qs("SELECT MAX(last_seen) t FROM injury_latest"),
  ]);
  const per = (j: string | null) => { const v = j ? JSON.parse(j) : {}, g = v.GamesPlayed ?? 0; return { g, p: g ? (v.Points ?? 0) / g : 0 }; };
  const epm = new Map<number, number>(), dpm = new Map<number, number>(); for (const r of rates) { const v = JSON.parse(r.vals); if (r.source === "darko") dpm.set(r.pid, v.dpm); else epm.set(r.pid, v.tot); }
  const teams: Record<string, Star[]> = {}, games = new Map<string, ReturnType<typeof recentGames>>();
  const played = (t: string) => games.get(t) ?? games.set(t, recentGames(box as any, t)).get(t)!;
  for (const r of rows) {
    const v = per(r.v), pv = per(r.pv), f: StarFacts = { name_norm: r.name_norm, epm: epm.get(r.pid) ?? null, dpm: dpm.get(r.pid) ?? null, games: v.g, ppg: v.p, prevGames: pv.g, prevPpg: pv.p };
    if (!isStar(f)) continue;
    let avail: Avail | null = null;
    if (r.status) { const gs = played(String(r.team)), i = gs.findIndex((x) => x.mins.has(r.pid)); avail = availOf(String(r.status), String(r.c ?? ""), now, r.ra, i < 0 ? gs.length : i); }
    (teams[String(r.team)] ??= []).push({ pid: r.pid, name: r.name, short: shortName(r.name, r.name_norm), power: starPower(f).power, followed: FOLLOWED.has(r.name_norm), playing: playingOf(avail) });
  }
  for (const t of Object.keys(teams)) teams[t] = teams[t].sort((a, b) => +b.followed - +a.followed || b.power - a.power).slice(0, MOST).sort((a, b) => b.power - a.power);
  return { at: now.toISOString(), report: seen[0]?.t ?? null, teams };
}

const KEY = "stars:now", OLD_MS = 3 * 3600_000;
/** Cron, every five minutes: works the list out ahead, so a page reads one row. */
export async function starsTick(env: Env, now = new Date()): Promise<boolean> {
  if (now.getUTCMinutes() % 5 !== 2 || !env.STATS_DB) return false;
  const db = env.STATS_DB, s = await findStars(async (sql, b = []) => (await db.prepare(sql).bind(...b).all<any>()).results, now);
  if (Object.keys(s.teams).length < 15) throw new Error(`stars for only ${Object.keys(s.teams).length} teams`); // the last good list stays, until it is too old to trust
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify(s)).run();
  return true;
}
/** Stars by ESPN team id. Null when the list is missing or hours old: saying nothing beats saying a hurt player is playing. */
export async function todaysStars(env: Env, now = new Date()): Promise<Stars | null> {
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>();
  const s = r ? (JSON.parse(r.value) as Stars) : null;
  return s && now.getTime() - Date.parse(s.at) < OLD_MS ? s : null;
}
