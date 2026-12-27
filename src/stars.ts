/**
 * Each team's stars, 0 to 3, and whether each one is playing today: "is Steph playing?" is the first thing Daston and Deanna ask about a game (Dec 27 2026).
 * The only home of both. The list on the page, the picks (src/watch.ts) and anything else that says "star" read `todaysStars`.
 * Who counts, and who comes first, is who a fan tunes in to see (Daston, Dec 27 2026: "we def need to rank stars within this list better"): how good he is this season
 * (EPM and DARKO), how much he scores, honors won, and how famous he is. All four are facts with a source, never a hand-typed list of names on teams. Biggest name
 * first whether or not he plays, so a team that is missing Wembanyama still starts with him. The team is the stats database's, today's status is ESPN's report read by `availOf`, the same code as the pregame read.
 */
import type { Env } from "./ingest";
import { availOf, recentGames, seasonFor, type Avail, type Q } from "./livepack";

/** Kept by `players.name_norm`. All-Star = named to the team, hurt or not. Add a year when the teams are announced (All-Star in February, All-NBA in May) and drop the oldest. */
export const HONORS: { what: "allstar" | "allnba"; year: number; source: string; names: string[] }[] = [
  { what: "allstar", year: 2026, source: "https://www.si.com/nba/all-star-game/rosters-finalized-after-kawhi-leonard-addition-us-stars-stripes-world", names: ["scottie barnes", "devin booker", "cade cunningham", "jalen duren", "anthony edwards", "chet holmgren", "jalen johnson", "tyrese maxey", "jaylen brown", "jalen brunson", "brandon ingram", "kevin durant", "lebron james", "kawhi leonard", "donovan mitchell", "norman powell", "giannis antetokounmpo", "deni avdija", "luka doncic", "alperen sengun", "nikola jokic", "jamal murray", "pascal siakam", "karl anthony towns", "victor wembanyama", "stephen curry", "shai gilgeous alexander"] },
  { what: "allstar", year: 2025, source: "https://www.nba.com/news/2025-nba-all-star-draft", names: ["lebron james", "stephen curry", "anthony davis", "kyrie irving", "jayson tatum", "kevin durant", "damian lillard", "james harden", "jaylen brown", "anthony edwards", "jalen brunson", "jaren jackson", "jalen williams", "darius garland", "evan mobley", "cade cunningham", "tyler herro", "nikola jokic", "shai gilgeous alexander", "victor wembanyama", "pascal siakam", "alperen sengun", "karl anthony towns", "donovan mitchell", "trae young", "giannis antetokounmpo"] },
  { what: "allstar", year: 2024, source: "https://www.cbssports.com/nba/news/2024-nba-all-star-game-rosters-starters-full-squads-as-game-returns-to-traditional-east-vs-west-format", names: ["giannis antetokounmpo", "tyrese haliburton", "damian lillard", "jayson tatum", "bam adebayo", "joel embiid", "paolo banchero", "jaylen brown", "jalen brunson", "tyrese maxey", "donovan mitchell", "trae young", "scottie barnes", "julius randle", "lebron james", "luka doncic", "kevin durant", "shai gilgeous alexander", "nikola jokic", "devin booker", "stephen curry", "anthony davis", "anthony edwards", "paul george", "kawhi leonard", "karl anthony towns"] },
  { what: "allstar", year: 2023, source: "https://en.wikipedia.org/wiki/2023_NBA_All-Star_Game", names: ["kyrie irving", "donovan mitchell", "giannis antetokounmpo", "kevin durant", "jayson tatum", "jaylen brown", "demar derozan", "tyrese haliburton", "jrue holiday", "julius randle", "bam adebayo", "joel embiid", "pascal siakam", "stephen curry", "luka doncic", "nikola jokic", "lebron james", "zion williamson", "shai gilgeous alexander", "damian lillard", "ja morant", "paul george", "jaren jackson", "lauri markkanen", "domantas sabonis", "anthony edwards", "de aaron fox"] },
  { what: "allnba", year: 2026, source: "https://www.hoopsrumors.com/2026/05/nba-announces-2025-26-all-nba-teams.html", names: ["shai gilgeous alexander", "nikola jokic", "victor wembanyama", "luka doncic", "cade cunningham", "jaylen brown", "kawhi leonard", "donovan mitchell", "kevin durant", "jalen brunson", "tyrese maxey", "jamal murray", "jalen johnson", "jalen duren", "chet holmgren"] },
  { what: "allnba", year: 2025, source: "https://www.cbssports.com/nba/news/2025-all-nba-teams-shai-gilgeous-alexander-headlines-first-team-lebron-james-gets-21st-selection-in-a-row", names: ["shai gilgeous alexander", "nikola jokic", "giannis antetokounmpo", "jayson tatum", "donovan mitchell", "jalen brunson", "evan mobley", "anthony edwards", "stephen curry", "lebron james", "tyrese haliburton", "karl anthony towns", "cade cunningham", "james harden", "jalen williams"] },
];
/**
 * How famous: people opening his English Wikipedia page in a normal month, in thousands (the middle one of Dec 2025 to Nov 2026, so one injury or trade doesn't count).
 * Read Dec 27 2026 from Wikimedia's public page counts; do it again with HONORS. Someone missing here counts as little known.
 */
const FAME = new Map("lebron james 477; stephen curry 266; victor wembanyama 251; kevin durant 192; giannis antetokounmpo 164; luka doncic 157; shai gilgeous alexander 136; jalen brunson 123; nikola jokic 119; lamelo ball 116; cooper flagg 114; ben simmons 102; bronny james 100; kawhi leonard 100; klay thompson 96; anthony edwards 96; james harden 95; karl anthony towns 93; jayson tatum 91; kyrie irving 87; jaylen brown 86; anthony davis 78; cade cunningham 76; damian lillard 74; ja morant 72; bam adebayo 68; aj dybantsa 66; draymond green 65; donovan mitchell 63; jimmy butler 59; cameron boozer 58; og anunoby 57; joel embiid 57; devin booker 57; vj edgecombe 56; paul george 55; tyrese maxey 54; stephon castle 54; kristaps porzingis 53; austin reaves 53; zion williamson 53; dylan harper 53; trae young 52; tyrese haliburton 51; chet holmgren 49; demar derozan 44; jalen duren 43; deni avdija 42; kon knueppel 40; paolo banchero 39; de aaron fox 38; jrue holiday 36; rudy gobert 35; dillon brooks 35; scottie barnes 35; jalen williams 34; amen thompson 33; jalen green 32; darryn peterson 32; julius randle 31; jamal murray 31; alperen sengun 31; payton pritchard 30; brandon ingram 29; michael porter 28; zach edey 27; tyler herro 27; jalen johnson 26; josh giddey 26; domantas sabonis 26; ausar thompson 25; zach lavine 25; matas buzelis 23; derrick white 22; norman powell 22; rj barrett 22; cj mccollum 21; jaden mcdaniels 21; ace bailey 21; fred vanvleet 20; bradley beal 20; jaren jackson 20; lauri markkanen 20; evan mobley 19; pascal siakam 19; nickeil alexander walker 18; ajay mitchell 18; desmond bane 18; dejounte murray 18; dyson daniels 17; naz reid 17; walker kessler 17; darius garland 15; keyonte george 15; cedric coward 14; franz wagner 14; coby white 13; trey murphy 12; jarrett allen 12; ty jerome 10; darius acuff 10; shaedon sharpe 8".split("; ").map((x) => { const i = x.lastIndexOf(" "); return [x.slice(0, i), +x.slice(i + 1)] as const; }));
const UNKNOWN = 10, ORDINARY = 25;
/** Players Daston and Deanna follow: always on the list, whatever the numbers say. */
export const FOLLOWED = new Set(["anthony edwards", "lamelo ball", "stephen curry", "lebron james"]);
/** What a fan calls him when it isn't his last name. */
const CALLED: Record<string, string> = { "stephen curry": "Steph", "lamelo ball": "LaMelo", "lebron james": "LeBron", "luka doncic": "Luka", "giannis antetokounmpo": "Giannis", "victor wembanyama": "Wemby", "shai gilgeous alexander": "Shai", "karl anthony towns": "Towns", "kawhi leonard": "Kawhi", "kyrie irving": "Kyrie", "jalen johnson": "Jalen Johnson", "jalen williams": "Jalen Williams", "jaren jackson": "Jaren Jackson", "trae young": "Trae", "zion williamson": "Zion", "cade cunningham": "Cade", "bam adebayo": "Bam", "og anunoby": "OG", "paolo banchero": "Paolo", "paul george": "Paul George" };

/** What the page says about a star. A player ESPN calls probable, or says nothing about, is playing; "maybe" also covers a note about a game that is over. */
export type Playing = "playing" | "maybe" | "doubtful" | "out";
export const playingOf = (a: Avail | null): Playing => (a === null || a === "probable" ? "playing" : a === "out" || a === "doubtful" ? a : "maybe");
export interface Star { pid: number; name: string; short: string; /** how big a star, see starPower */ power: number; followed: boolean; playing: Playing }
export interface Stars { at: string; /** when ESPN's injury report was last read */ report: string | null; teams: Record<string, Star[]> }

export interface StarFacts { name_norm: string; epm: number | null; dpm: number | null; games: number; ppg: number; prevGames: number; prevPpg: number }
/**
 * How big a star, about 3 to 20: rating points above an average player + honors + scoring over 15 a game + fame, where twice as many readers is two points.
 * Fame alone never gets anyone in: Bronny James is read about more than most All-Stars.
 */
export function starPower(p: StarFacts): { power: number; honors: number; /** how good, without honors or fame */ play: number } {
  const rate = p.epm != null && p.dpm != null ? (p.epm + p.dpm) / 2 : p.epm ?? p.dpm ?? 0, honors = HONORS.reduce((a, h) => a + (h.names.includes(p.name_norm) ? (h.what === "allnba" ? 1.5 : h.year < 2024 ? 0.5 : 1) : 0), 0);
  const ppg = p.games >= 10 ? p.ppg : Math.max(p.prevGames >= 10 ? p.prevPpg : 0, p.games >= 3 ? p.ppg : 0), fame = 2 * Math.log2((FAME.get(p.name_norm) ?? UNKNOWN) / ORDINARY), play = rate + Math.max(0, ppg - 15) / 5;
  return { power: Math.round(10 * (play + honors + fame)) / 10, honors, play };
}
/** Someone with honors has to still be good; someone without any has to play or draw like an All-Star now. */
const BAR = { honored: 3.4, unknown: 5 };
/** Three a team; a fourth only when he is a big name in his own right (the Sixers have four). */
const MOST = 3, FOURTH = 7.5;
export const isStar = (p: StarFacts) => { const s = starPower(p); return FOLLOWED.has(p.name_norm) || (s.honors ? s.power >= BAR.honored : Math.max(s.power, s.play) >= BAR.unknown); };
/** Biggest first, whatever his status. Someone they follow keeps his place among the three. */
export function topStars(all: Star[]): Star[] {
  const by = [...all].sort((a, b) => b.power - a.power), kept = by.filter((s, i) => i < MOST || s.followed || (i === MOST && s.power >= FOURTH));
  return kept.length > MOST + 1 ? kept.filter((s, i) => s.followed || i < MOST) : kept;
}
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
  for (const t of Object.keys(teams)) teams[t] = topStars(teams[t]);
  return { at: now.toISOString(), report: seen[0]?.t ?? null, teams };
}

const KEY = "stars:now", OLD_MS = 3 * 3600_000;
/** Cron, every five minutes: works the list out ahead, so a page reads one row. */
export async function starsTick(env: Env, now = new Date()): Promise<boolean> {
  if (now.getUTCMinutes() % 5 !== 2 || !env.STATS_DB) return false;
  const db = env.STATS_DB, s = await findStars(async (sql, b = []) => (await db.prepare(sql).bind(...b).all<any>()).results, now);
  if (Object.keys(s.teams).length < 12) throw new Error(`stars for only ${Object.keys(s.teams).length} teams`); // the last good list stays, until it is too old to trust
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify(s)).run();
  return true;
}
/** Stars by ESPN team id. Null when the list is missing or hours old: saying nothing beats saying a hurt player is playing. */
export async function todaysStars(env: Env, now = new Date()): Promise<Stars | null> {
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>();
  const s = r ? (JSON.parse(r.value) as Stars) : null;
  return s && now.getTime() - Date.parse(s.at) < OLD_MS ? s : null;
}
