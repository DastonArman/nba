/**
 * Each team's stars, up to 4, and whether each one is playing today: "is Steph playing?" is the first thing Daston and Deanna ask about a game (Dec 27 2026).
 * The only home of both. The list on the page, the picks (src/picks.ts) and anything else that says "star" read `todaysStars`.
 * Who counts, and who comes first (Daston, Dec 27 2026): "the top 3-4 players ranked on every team in terms of ability to impact winning if they did play (+ combo of them
 * being available to play)". So it is `worth` (src/teamrating.ts: EPM and DARKO for the minutes he plays) first, then a little for honors and scoring, which keep a rim-running
 * role player from passing an All-NBA scorer. He wants them picked "like how david thorpe might" (same day): Thorpe rates impact on winning over scoring, calls the
 * Thompson twins "impact winners" without a jump shot, and wants a star who plays most nights, so honors and scoring count little and missed games count. Someone hurt stays on the list, marked out: "I do want to show Kawhi". Plus the few players he named himself (NAMED); never a
 * hand-typed list of names on teams. The team is the stats database's, today's status is ESPN's report read by `availOf`, the same code as the pregame read.
 */
import { shortName } from "./shortnames";
import type { Env } from "./ingest";
import { availOf, lastDates, doneFor, laterOf, missedLately, recentGames, seasonFor, type Avail, type Q } from "./livepack";
import { nightOf, type LiveGame } from "./live";
import { normBare } from "../stats/src/links";
import { worth } from "./teamrating";

/** Kept by `players.name_norm`. All-Star = named to the team, hurt or not. Add a year when the teams are announced (All-Star in February, All-NBA in May) and drop the oldest. */
export const HONORS: { what: "allstar" | "allnba"; year: number; source: string; names: string[] }[] = [
  { what: "allstar", year: 2026, source: "https://www.si.com/nba/all-star-game/rosters-finalized-after-kawhi-leonard-addition-us-stars-stripes-world", names: ["scottie barnes", "devin booker", "cade cunningham", "jalen duren", "anthony edwards", "chet holmgren", "jalen johnson", "tyrese maxey", "jaylen brown", "jalen brunson", "brandon ingram", "kevin durant", "lebron james", "kawhi leonard", "donovan mitchell", "norman powell", "giannis antetokounmpo", "deni avdija", "luka doncic", "alperen sengun", "nikola jokic", "jamal murray", "pascal siakam", "karl anthony towns", "victor wembanyama", "stephen curry", "shai gilgeous alexander"] },
  { what: "allstar", year: 2025, source: "https://www.nba.com/news/2025-nba-all-star-draft", names: ["lebron james", "stephen curry", "anthony davis", "kyrie irving", "jayson tatum", "kevin durant", "damian lillard", "james harden", "jaylen brown", "anthony edwards", "jalen brunson", "jaren jackson", "jalen williams", "darius garland", "evan mobley", "cade cunningham", "tyler herro", "nikola jokic", "shai gilgeous alexander", "victor wembanyama", "pascal siakam", "alperen sengun", "karl anthony towns", "donovan mitchell", "trae young", "giannis antetokounmpo"] },
  { what: "allstar", year: 2024, source: "https://www.cbssports.com/nba/news/2024-nba-all-star-game-rosters-starters-full-squads-as-game-returns-to-traditional-east-vs-west-format", names: ["giannis antetokounmpo", "tyrese haliburton", "damian lillard", "jayson tatum", "bam adebayo", "joel embiid", "paolo banchero", "jaylen brown", "jalen brunson", "tyrese maxey", "donovan mitchell", "trae young", "scottie barnes", "julius randle", "lebron james", "luka doncic", "kevin durant", "shai gilgeous alexander", "nikola jokic", "devin booker", "stephen curry", "anthony davis", "anthony edwards", "paul george", "kawhi leonard", "karl anthony towns"] },
  { what: "allstar", year: 2023, source: "https://en.wikipedia.org/wiki/2023_NBA_All-Star_Game", names: ["kyrie irving", "donovan mitchell", "giannis antetokounmpo", "kevin durant", "jayson tatum", "jaylen brown", "demar derozan", "tyrese haliburton", "jrue holiday", "julius randle", "bam adebayo", "joel embiid", "pascal siakam", "stephen curry", "luka doncic", "nikola jokic", "lebron james", "zion williamson", "shai gilgeous alexander", "damian lillard", "ja morant", "paul george", "jaren jackson", "lauri markkanen", "domantas sabonis", "anthony edwards", "de aaron fox"] },
  { what: "allnba", year: 2026, source: "https://www.hoopsrumors.com/2026/05/nba-announces-2025-26-all-nba-teams.html", names: ["shai gilgeous alexander", "nikola jokic", "victor wembanyama", "luka doncic", "cade cunningham", "jaylen brown", "kawhi leonard", "donovan mitchell", "kevin durant", "jalen brunson", "tyrese maxey", "jamal murray", "jalen johnson", "jalen duren", "chet holmgren"] },
  { what: "allnba", year: 2025, source: "https://www.cbssports.com/nba/news/2025-all-nba-teams-shai-gilgeous-alexander-headlines-first-team-lebron-james-gets-21st-selection-in-a-row", names: ["shai gilgeous alexander", "nikola jokic", "giannis antetokounmpo", "jayson tatum", "donovan mitchell", "jalen brunson", "evan mobley", "anthony edwards", "stephen curry", "lebron james", "tyrese haliburton", "karl anthony towns", "cade cunningham", "james harden", "jalen williams"] },
];
/** Players Daston and Deanna follow: always on the list, whatever the numbers say. */
export const FOLLOWED = new Set(["anthony edwards", "lamelo ball", "stephen curry", "lebron james"]);

/**
 * Daston's own calls (Dec 27 2026): "Grizzlies have Coward + Ty Jerome ... Jazz have Markannen + JJJ", "Grizz alsoi have Edey". Coward and Jerome clear the bar by themselves;
 * the other three need this. Caleb Wilson is our reading of "Bulls have some possible ppl!" and the site's own answer he
 * then sent (chat_runs 122, best Bulls "now or projected to in the future"): he is the player they build around, back after missing 20 games. He also said the Bucks, Kings, Clippers and Hornets "have nobody": BAR is set so that they don't. Since Dec 31 2026 such a team shows its two best known men (`fillTo`).
 */
export const NAMED = new Set(["cedric coward", "ty jerome", "zach edey", "lauri markkanen", "jaren jackson", "caleb wilson"]);

/** What the page says about a star. A player ESPN calls probable, or says nothing about, is playing; "maybe" also covers a note about a game that is over. */
export type Playing = "playing" | "maybe" | "doubtful" | "out";
export const playingOf = (a: Avail | null): Playing => (a === null || a === "probable" ? "playing" : a === "out" || a === "doubtful" ? a : "maybe");
export interface Star { pid: number; /** his ESPN id, for the link to his page; lists saved before Dec 31 2026 have none */ espn?: string; name: string; short: string; /** how big a star, see starPower */ power: number; followed: boolean; playing: Playing; /** on a night after today, when it differs (`laterOf`) */ later?: Playing; /** out for the season (`doneFor`) */ gone?: true; /** what was said this morning, when it was something else (`since`) */ was?: Playing; /** no star, only the best his team has (`fillTo`): shown in a row, but he makes no game worth watching and no news */ fill?: true }
export interface Stars { at: string; /** when ESPN's injury report was last read */ report: string | null; teams: Record<string, Star[]>; /** what was said about each when the day began, at 6 AM in New York, by player id */ morning?: Record<string, Playing> }

/** `mpg` and `ppg` are this season's, the prev ones last season's. `share` = the part of his team's games he has played, 0 to 1. */
export interface StarFacts { name_norm: string; epm: number | null; dpm: number | null; games: number; ppg: number; mpg: number; prevGames: number; prevPpg: number; prevMpg: number; share: number }
/**
 * How big a star, about 2 to 10: points a night he adds when he plays, + 0.2 for each All-Star team and 0.3 for each All-NBA team since 2024 (0.1 for 2023), + a point for
 * every 25 he scores over 15 a game. Early in a season, or back from injury, last season's minutes and scoring stand in. `rank` takes up to two fifths off for the games he has missed: "Barnes ahead of Kawhi definitely" (Daston, Dec 27 2026, Kawhi with 2 games and Barnes with 20).
 */
export function starPower(p: StarFacts): { power: number; rank: number; /** All-Star or All-NBA: in the latest season, before that, or never */ won: "now" | "before" | "never" } {
  const won = HONORS.filter((h) => h.names.includes(p.name_norm)), honors = won.reduce((a, h) => a + (h.what === "allnba" ? 0.3 : h.year < 2024 ? 0.1 : 0.2), 0), last = Math.max(...HONORS.map((h) => h.year));
  const mpg = p.games >= 5 || !p.prevGames ? p.mpg : p.prevMpg, ppg = p.games >= 5 || !p.prevGames ? p.ppg : Math.max(p.prevPpg, p.games >= 3 ? p.ppg : 0), power = worth(p.epm, p.dpm, mpg) + honors + Math.max(0, ppg - 15) / 25;
  return { power: Math.round(10 * power) / 10, rank: power * (0.6 + 0.4 * Math.min(1, p.share)), won: won.some((h) => h.year === last) ? "now" : won.length ? "before" : "never" };
}
/** Points a night to count. Last season's All-Stars get the benefit of a slow start; anyone else has to be worth it now. */
const BAR = { now: 1.8, before: 2.5, never: 2.7 };
export const MOST = 4;
export const isStar = (p: StarFacts) => { const s = starPower(p); return FOLLOWED.has(p.name_norm) || NAMED.has(p.name_norm) || s.power >= BAR[s.won]; };
/** Biggest first, whatever his status tonight. Someone they follow is never the one cut. */
export function topStars<T extends { rank: number; followed: boolean }>(all: T[]): T[] {
  const by = [...all].sort((a, b) => b.rank - a.rank), room = MOST - by.filter((s) => s.followed).length; let n = 0;
  return by.filter((s) => s.followed || n++ < room);
}

/** "Each team needs at least 1-2 ppl lol" (Daston, Dec 31 2026, once the stars were faces on home): a team with fewer than two is filled up with its best known men. Here scoring counts for more
 * than in `starPower`, because these are the names a fan would say: by worth alone the Nets show Day'Ron Sharpe before Trey Murphy. */
export const LEAST = 2;
export const fillTo = <T extends { rank: number; ppg: number }>(stars: T[], rest: T[], least = LEAST): T[] => [...rest].sort((a, b) => known(b) - known(a)).slice(0, Math.max(0, least - stars.length));
const known = (m: { rank: number; ppg: number }) => m.rank + m.ppg / 6;

type Found = Star & { rank: number; ppg: number };

/** Daston's own list for a team, in his order (src/mystars.ts). `roster` = everyone on the team when he made it, so a star who comes later is told from one he left out. */
export interface Own { pids: number[]; roster: number[] }
/** "I'm def gonna work on the list of "stars" for each team and their exact order" (Daston, Dec 31 2026): his list wins over every rule here. A man who has left the team drops out, a star who has joined since
 * goes in where his size puts him, and with none of his men left the rules take over again. A man he chose is a star like any other, so `fill` is gone. */
export function ownStars<T extends { pid: number; rank: number; ppg: number; fill?: true }>(own: Own, all: T[]): T[] | null {
  const mine = own.pids.flatMap((p) => all.find((m) => m.pid === p) ?? []).map(({ fill, ...m }) => m as T); if (!mine.length) return null;
  for (const m of all.filter((x) => !x.fill && !own.roster.includes(x.pid)).sort((a, b) => b.rank - a.rank)) { const at = mine.findIndex((x) => x.rank < m.rank); mine.splice(at < 0 ? mine.length : at, 0, m); }
  return [...mine, ...fillTo(mine, all.filter((x) => !mine.some((m) => m.pid === x.pid)), Math.min(LEAST, own.pids.length))].slice(0, MOST);
}
/** Someone he can pick from, best known first. */
export interface Listed { pid: number; name: string }
/** Every team's stars with today's status, best first. Cheap enough for every ten minutes: a few thousand rows. */
export async function findStars(qs: Q, now = new Date(), own: Record<string, Own> = {}): Promise<Stars & { men: Record<string, Listed[]> }> {
  const { season, prev } = seasonFor(now), day = (n: number) => new Date(now.getTime() - n * 86400_000).toISOString().slice(0, 10);
  const totals = "SELECT vals FROM stat_latest WHERE source='pbpstats' AND dataset='totals' AND season=? AND phase='regular' AND split='player' AND entity_kind='player' AND entity_id=p.player_id";
  const [rows, rates, box, seen] = await Promise.all([
    qs(`SELECT p.player_id pid, p.espn_id espn, p.name, p.name_norm, p.team_espn_id team, (${totals}) v, (${totals}) pv, i.status, i.short_comment c, i.long_comment lc, i.reported_at ra
      FROM players p LEFT JOIN injury_latest i ON i.player_id = p.player_id WHERE p.active = 1 AND p.team_espn_id IS NOT NULL`, [season, prev]),
    qs("SELECT entity_id pid, source, vals FROM stat_latest WHERE entity_kind='player' AND season=? AND ((source='dunksandthrees' AND dataset='epm') OR (source='darko' AND dataset='dpm'))", [season]), // apart from the players: looked up one by one it read 286,000 rows
    qs(`SELECT s.split, s.source_as_of d, r.entity_id pid, p.team_espn_id team, r.vals FROM snapshots s JOIN stat_rows r ON r.snapshot_id = s.snapshot_id AND r.entity_kind='player' JOIN players p ON p.player_id = r.entity_id
      WHERE s.source='espn' AND s.dataset='boxscore' AND s.status='ok' AND s.source_as_of >= ?`, [day(21)]),
    qs("SELECT MAX(last_seen) t FROM injury_latest"),
  ]);
  const per = (j: string | null) => { const v = j ? JSON.parse(j) : {}, g = v.GamesPlayed ?? 0; return { g, p: g ? (v.Points ?? 0) / g : 0, m: g ? (v.Minutes ?? 0) / g : 0 }; };
  const epm = new Map<number, number>(), dpm = new Map<number, number>(); for (const r of rates) { const v = JSON.parse(r.vals); if (r.source === "darko") dpm.set(r.pid, v.dpm); else epm.set(r.pid, v.tot); }
  const teams: Record<string, { stars: Found[]; rest: Found[] }> = {}, most = new Map<string, number>(), games = new Map<string, ReturnType<typeof recentGames>>();
  const lastPlayed = lastDates(box as any), played = (t: string) => games.get(t) ?? games.set(t, recentGames(box as any, t)).get(t)!;
  for (const r of rows) most.set(String(r.team), Math.max(most.get(String(r.team)) ?? 1, per(r.v).g));
  for (const r of rows) {
    const v = per(r.v), pv = per(r.pv), f: StarFacts = { name_norm: r.name_norm, epm: epm.get(r.pid) ?? null, dpm: dpm.get(r.pid) ?? null, games: v.g, ppg: v.p, mpg: v.m, prevGames: pv.g, prevPpg: pv.p, prevMpg: pv.m, share: v.g / most.get(String(r.team))! };
    const star = isStar(f), { power, rank } = starPower(f), ppg = v.g >= 5 || !pv.g ? v.p : pv.p;
    let avail: Avail | null = null, later: Avail | null = null;
    if (r.status) { const missed = missedLately(played(String(r.team)), lastPlayed.get(r.pid)); avail = availOf(String(r.status), String(r.c ?? ""), now, r.ra, missed); later = laterOf(avail, String(r.c ?? ""), String(r.lc ?? ""), missed); }
    const t = (teams[String(r.team)] ??= { stars: [], rest: [] }); (star ? t.stars : t.rest).push({ pid: r.pid, ...(r.espn ? { espn: String(r.espn) } : {}), name: r.name, short: shortName(r.name), power, rank, ppg: ppg * (0.6 + 0.4 * Math.min(1, f.share)), followed: FOLLOWED.has(r.name_norm), playing: playingOf(avail), ...(playingOf(later) !== playingOf(avail) ? { later: playingOf(later) } : {}), ...(r.status && doneFor(String(r.c ?? ""), String(r.lc ?? "")) ? { gone: true as const } : {}), ...(star ? {} : { fill: true as const }) });
  }
  const by = <T>(f: (t: string, all: Found[]) => T) => Object.fromEntries(Object.entries(teams).map(([t, x]) => [t, f(t, [...x.stars, ...x.rest])]));
  return { at: now.toISOString(), report: seen[0]?.t ?? null, teams: by((t, all) => ((own[t] && ownStars(own[t], all)) ?? [...topStars(teams[t].stars), ...fillTo(teams[t].stars, teams[t].rest)]).map(({ rank, ppg, ...s }) => s)),
    men: by((_, all) => all.sort((a, b) => known(b) - known(a)).map((m) => ({ pid: m.pid, name: m.name }))) };
}

/** Today's list beside the one the day began with: `before` is the last one saved today, or nothing on the day's first run. Someone new to the list starts from what is said now, so he is never news by himself. */
export function since(s: Stars, before: Stars | null): Stars {
  const morning: Record<string, Playing> = { ...before?.morning }; for (const m of Object.values(s.teams).flat()) morning[m.pid] ??= m.playing;
  return { ...s, morning, teams: Object.fromEntries(Object.entries(s.teams).map(([t, l]) => [t, l.map((m) => (morning[m.pid] !== m.playing ? { ...m, was: morning[m.pid] } : m))])) };
}
/** Injury news since this morning on a game that hasn't started, in a few words: "KD and VanVleet now out" (Daston's pick "2. News on the game", Dec 30 2026). Someone out comes before someone back; a new doubt is the question mark on his name. */
export function injuryNews(men: Star[]): string {
  const say = (now: Playing, words: string) => { const l = men.filter((m) => m.was && m.playing === now).sort((a, b) => b.power - a.power).map((m) => m.short); return l.length ? `${l.length > 2 ? `${l[0]} and ${l.length - 1} others` : l.join(" and ")} ${words}` : ""; };
  return say("out", "now out") || say("playing", "set to play");
}

const KEY = "stars:now", NIGHT = "stars:night:", OLD_MS = 3 * 3600_000;
/** Cron, every five minutes: works the list out ahead, so a page reads one row. */
export const starsTick = async (env: Env, now = new Date()): Promise<boolean> => (now.getUTCMinutes() % 5 === 2 && !!env.STATS_DB ? !!(await saveStars(env, now)) : false);
export const OWN_KEY = "stars:own:", MEN_KEY = "stars:men";
/** Works the list out and saves it: from the cron, and at once when Daston changes his own (src/mystars.ts). */
export async function saveStars(env: Env, now = new Date()): Promise<Stars> {
  const db = env.STATS_DB!, mine = (await env.DB.prepare("SELECT key, value FROM kb_report WHERE key >= ? AND key < ?").bind(OWN_KEY, `${OWN_KEY}~`).all<{ key: string; value: string }>()).results, own = Object.fromEntries(mine.map((r) => [r.key.slice(OWN_KEY.length), JSON.parse(r.value) as Own]));
  const [{ men, ...found }, last] = await Promise.all([findStars(async (sql, b = []) => (await db.prepare(sql).bind(...b).all<any>()).results, now, own), env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(NIGHT + nightOf(now)).first<{ value: string }>()]);
  const s = since(found, last ? JSON.parse(last.value) : null);
  if (Object.keys(s.teams).length < 12) throw new Error(`stars for only ${Object.keys(s.teams).length} teams`); // the last good list stays, until it is too old to trust
  const save = env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)"), v = JSON.stringify(s);
  await env.DB.batch([save.bind(KEY, v), save.bind(NIGHT + nightOf(now), v), save.bind(MEN_KEY, JSON.stringify(men))]); // the second stays as it was when the night ended, for its page later
  return s;
}
/** Stars by ESPN team id. Null when the list is missing or hours old: saying nothing beats saying a hurt player is playing. */
export async function todaysStars(env: Env, now = new Date()): Promise<Stars | null> {
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>();
  const s = r ? (JSON.parse(r.value) as Stars) : null;
  return s && now.getTime() - Date.parse(s.at) < OLD_MS ? s : null;
}

type Done = Pick<LiveGame, "home" | "away" | "players">;
/**
 * Each team's stars in a finished game, and whether they played: the box score says who did, and for which team, so a trade since then changes nothing.
 * `night` = YYYY-MM-DD. The list is the one saved that night. Nights before Dec 28 2026 have none and use today's: a star who didn't play is then shown as out only if his
 * team is the only one he has played for this season, because nothing says which team a traded player was on that day.
 */
export async function starsThen(env: Env, night: string): Promise<(g: Done, s: "home" | "away") => Star[]> {
  const r = await env.DB.prepare("SELECT key, value FROM kb_report WHERE key IN (?, ?) ORDER BY key").bind(NIGHT + night.replace(/-/g, ""), KEY).all<{ key: string; value: string }>(), row = r.results.find((x) => x.key !== KEY) ?? r.results[0];
  if (!row) return () => [];
  const teams = (JSON.parse(row.value) as Stars).teams, all = Object.values(teams).flat(), moved = new Set<number>();
  if (row.key === KEY && env.STATS_DB) {
    const at = new Map(Object.entries(teams).flatMap(([t, l]) => l.map((m) => [m.pid, t] as const)));
    for (const x of (await env.STATS_DB.prepare("SELECT pt.player_id pid, t.espn_id team FROM player_teams pt JOIN teams t ON t.team_id = pt.team_id WHERE pt.season = ? AND pt.player_id IN (SELECT value FROM json_each(?))").bind(seasonFor(new Date(`${night}T17:00:00Z`)).season, JSON.stringify([...at.keys()])).all<{ pid: number; team: string }>()).results)
      if (String(x.team) !== at.get(x.pid)) moved.add(x.pid);
  }
  return (g, s) => {
    const on = (t: "home" | "away") => new Set(g.players.filter((p) => p.side === t && p.min > 0).map((p) => normBare(p.full))), mine = on(s), theirs = on(s === "home" ? "away" : "home"), own = teams[g[s].id] ?? [], has = (m: Star) => mine.has(normBare(m.name));
    const came = all.filter((m) => has(m) && !own.includes(m)).sort((a, b) => b.power - a.power);
    return [...own.filter((m) => has(m) || (!moved.has(m.pid) && !theirs.has(normBare(m.name)))), ...came].map((m) => ({ ...m, playing: has(m) ? "playing" : "out" }));
  };
}
