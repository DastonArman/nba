/**
 * A test nobody sees on the site: team strength built from the players first, beside the margin we use today (Daston's pick "Test beside it first", Dec 29 2026).
 * A team = .7 x its expected players' ratings (EPM) for their expected minutes, plus a team term learned from what the players leave unexplained, held close to zero.
 * On 2,901 past games, with a stand-in for EPM, this landed closer to the betting line than the simpler ways (squared gap -2.68 +/- 0.30).
 * Method and frozen settings: best-ranking/settings.json (B4) in the project files. Nothing here may change while the test runs; if it must, raise TRIAL_V and the count starts again.
 * THE RULE, written before the first game: on the first 300 games that have a line and a result, squared distance from the closing line, players first minus today's margin, standard error by night.
 * It passes when it is closer by more than 2 standard errors. The miss on final margins is reported beside it. Read once, at 300; until then only the count is kept.
 * EPM is Dunks & Threes' "Expected" one (their /epm page): a forecast from earlier games only, which is the right kind for this.
 */
import type { Env } from "./ingest";
import { availOf, type Avail, type Paper, type Q } from "./livepack";
import { ESPN, espnJson } from "./live";
import { caught } from "./log";
import { once } from "./once";
import { HOME, HOME_WEIGHT, nightBefore, seasonGames, solve, TIRED, type RatedGame } from "./teamrating";

export const TRIAL_V = 1, TRIAL_GAMES = 300;
/** WEIGHT = how much of the players' sum counts. SHRINK = games of zero mixed into each team term. TOP = how many men share the minutes, CAP = the most one man gets. */
const WEIGHT = 0.7, SHRINK = 100, TOP = 9, CAP = 40;
/** Expected minutes: this season's average, with PRIOR games at last season's average mixed in; NEW for a man with no last season. UNRATED = a man EPM doesn't rate, taken for a 10-minute player. */
const PRIOR = 5, NEW = 12, UNRATED = -3;
/** A healthy man counts tonight if he played in the last RECENT days, or came off the injury report in the last BACK days. Otherwise he isn't in the rotation. */
const RECENT = 14, BACK = 5;
const DAY = 86400_000, KEY = "trial:players-first";

/** The rating of these men on the floor together, points per 100 possessions: the TOP by minutes, scaled to 240 minutes, nobody over CAP. */
export function floorRating(men: { min: number; rating: number }[]): number {
  const top = [...men].filter((m) => m.min > 0).sort((a, b) => b.min - a.min).slice(0, TOP); if (!top.length) return 0;
  const total = top.reduce((s, m) => s + m.min, 0); let share = top.map((m) => (m.min / total) * 5);
  for (let i = 0; i < 3; i++) {
    const over = share.map((x) => x > CAP / 48), n = over.filter(Boolean).length, rest = share.reduce((s, x, k) => s + (over[k] ? 0 : x), 0);
    if (!n || !rest) break;
    share = share.map((x, k) => (over[k] ? CAP / 48 : (x * (5 - (n * CAP) / 48)) / rest));
  }
  return top.reduce((s, m, k) => s + share[k] * m.rating, 0);
}

export interface Strength { home: number; team: Map<string, number>; minutes: (pid: number) => number }
/** The team terms after these games. Each game's players are rated as they stood that night, by the minutes known before it. */
export function teamTerms(played: RatedGame[], epm: (pid: number, night: string) => number, before: Map<number, number>): Strength {
  const games = [...played].sort((a, b) => a.night.localeCompare(b.night)), teams = [...new Set(games.flatMap((g) => [g.home, g.away]))].sort(), at = new Map(teams.map((t, i) => [t, i])), n = teams.length;
  const A = Array.from({ length: n + 1 }, (_, r) => Array.from({ length: n + 1 }, (_, c) => (r !== c ? 0 : r === n ? HOME_WEIGHT : SHRINK))), B = Array.from({ length: n + 1 }, (_, r) => [r === n ? HOME * HOME_WEIGHT : 0]);
  const log = new Map<number, { g: number; m: number }>(), last = new Map<string, string>();
  const minutes = (pid: number) => { const x = log.get(pid) ?? { g: 0, m: 0 }; return (x.m + PRIOR * (before.get(pid) ?? NEW)) / (x.g + PRIOR); };
  for (let i = 0; i < games.length; ) {
    const night = games[i].night, tonight: RatedGame[] = []; while (games[i]?.night === night) tonight.push(games[i++]);
    for (const g of tonight) {
      if (g.mins.home.size < 5 || g.mins.away.size < 5) continue; // no box score yet: nothing to say about the players
      const eve = nightBefore(night), tired = (last.get(g.home) === eve ? TIRED : 0) - (last.get(g.away) === eve ? TIRED : 0);
      const men = (s: "home" | "away") => floorRating([...g.mins[s].keys()].map((pid) => ({ min: minutes(pid), rating: epm(pid, night) })));
      const y = g.margin + tired - WEIGHT * (men("home") - men("away")), x: [number, number][] = [[at.get(g.home)!, 1], [at.get(g.away)!, -1], [n, 1]];
      for (const [r, v] of x) { for (const [c, u] of x) A[r][c] += v * u; B[r][0] += v * y; }
    }
    for (const g of tonight) for (const s of ["home", "away"] as const) {
      last.set(g[s], night);
      for (const [pid, m] of g.mins[s]) { const p = log.get(pid) ?? { g: 0, m: 0 }; log.set(pid, { g: p.g + 1, m: p.m + m }); }
    }
  }
  const X = solve(A, B);
  return { home: X[n][0], team: new Map(teams.map((t, i) => [t, X[i][0]])), minutes };
}

/** How likely he plays, as `manCost` in src/livepack.ts has it: a coin flip when nobody knows. */
const chance = (a: Avail | null) => (a === "out" || a === "doubtful" ? 0 : a === null || a === "probable" ? 1 : 0.5);
interface Man { pid: number; name: string; min: number; rating: number; plays: number }
export interface TrialData { strength: Strength; men: Map<string, Man[]>; epm_as_of: string | null }

/** Everything the night's games need, read once. Teams by ESPN id. */
export async function loadTrial(qs: Q, qk: Q, { season, prev }: { season: string; prev: string }, now: Date): Promise<TrialData> {
  const [{ games, epm: latest }, days, was, roster] = await Promise.all([
    seasonGames(qs, qk, season),
    qs(`SELECT s.source_as_of d, r.entity_id pid, json_extract(r.vals,'$.tot') t FROM stat_rows r JOIN snapshots s ON s.snapshot_id = r.snapshot_id WHERE r.entity_kind='player' AND s.snapshot_id IN
      (SELECT MAX(snapshot_id) FROM snapshots WHERE source='dunksandthrees' AND dataset='epm' AND status='ok' AND season=? GROUP BY source_as_of) ORDER BY d`, [season]),
    qs("SELECT entity_id pid, json_extract(vals,'$.Minutes') / json_extract(vals,'$.GamesPlayed') m FROM stat_latest WHERE source='pbpstats' AND dataset='totals' AND phase='regular' AND split='player' AND entity_kind='player' AND season=? AND json_extract(vals,'$.GamesPlayed') > 0", [prev]),
    qs(`SELECT p.player_id pid, p.name, p.team_espn_id team, i.status, i.short_comment c, i.reported_at ra, (SELECT MAX(h.seen_at) FROM injury_history h WHERE h.player_id = p.player_id AND h.kind = 'cleared') cleared
      FROM players p LEFT JOIN injury_latest i ON i.player_id = p.player_id WHERE p.active = 1 AND p.team_espn_id IS NOT NULL`),
  ]);
  const byDay = new Map<string, Map<number, number>>();
  for (const r of days) if (r.t != null) (byDay.get(r.d) ?? byDay.set(r.d, new Map()).get(r.d)!).set(r.pid, r.t);
  const dates = [...byDay.keys()].sort();
  // the rating as it stood that night. Saved since Dec 10 2026: an earlier night takes the first one saved
  const epm = (pid: number, night: string) => byDay.get(dates.filter((d) => d <= night).pop() ?? dates[0])?.get(pid) ?? latest.get(pid) ?? UNRATED;
  const strength = teamTerms(games, epm, new Map(was.map((r) => [r.pid, r.m])));
  const seen = new Map<number, string>(), nights = new Map<string, RatedGame[]>();
  for (const g of [...games].sort((a, b) => a.night.localeCompare(b.night))) for (const s of ["home", "away"] as const) {
    (nights.get(g[s]) ?? nights.set(g[s], []).get(g[s])!).unshift(g); for (const pid of g.mins[s].keys()) seen.set(pid, g.night);
  }
  const ago = (d: string | null | undefined) => (d ? (now.getTime() - Date.parse(d.length === 10 ? d + "T23:00:00Z" : d)) / DAY : Infinity), men = new Map<string, Man[]>();
  for (const r of roster) {
    const team = String(r.team), L = nights.get(team) ?? [], i = L.findIndex((g) => g.mins.home.has(r.pid) || g.mins.away.has(r.pid));
    const avail = r.status ? availOf(String(r.status), String(r.c ?? ""), now, r.ra, i < 0 ? L.length : i) : null;
    const plays = avail === null && ago(seen.get(r.pid)) > RECENT && ago(r.cleared) > BACK ? 0 : chance(avail);
    if (plays) (men.get(team) ?? men.set(team, []).get(team)!).push({ pid: r.pid, name: r.name, min: strength.minutes(r.pid), rating: latest.get(r.pid) ?? UNRATED, plays });
  }
  return { strength, men, epm_as_of: dates[dates.length - 1] ?? null };
}

const r2 = (x: number) => Math.round(x * 100) / 100;
/** Players-first margin for one game. Rest comes from `paper`, so both forecasts know the same things. */
export function trialMargin(d: TrialData, home: string, away: string, paper: Paper) {
  const side = (id: string, b2b: boolean) => {
    const men = d.men.get(id), team = d.strength.team.get(id); if (!men || men.length < 5 || team === undefined) throw new Error("no players or no team term for one of the teams");
    return { players: floorRating(men.map((m) => ({ min: m.min * m.plays, rating: m.rating }))), team, b2b, men: [...men].sort((a, b) => b.min * b.plays - a.min * a.plays).slice(0, TOP + 1).map((m) => [m.name, r2(m.min), r2(m.rating), m.plays]) };
  };
  const h = side(home, paper.sides.home.b2b), a = side(away, paper.sides.away.b2b);
  return { margin: WEIGHT * (h.players - a.players) + h.team - a.team + d.strength.home - (h.b2b ? TIRED : 0) + (a.b2b ? TIRED : 0), home_edge: d.strength.home, home: h, away: a, epm_as_of: d.epm_as_of };
}

const DDL = `CREATE TABLE IF NOT EXISTS strength_trial (event_id TEXT PRIMARY KEY, night TEXT NOT NULL, tip TEXT NOT NULL, home TEXT NOT NULL, away TEXT NOT NULL, v INTEGER NOT NULL,
  margin REAL NOT NULL, today REAL NOT NULL, today_v INTEGER NOT NULL, facts TEXT NOT NULL, saved_at TEXT NOT NULL, line REAL, books INTEGER, line_at TEXT)`;
const table = (env: Env) => once(env.DB, "strength_trial", () => env.DB.prepare(DDL).run());
export async function saveTrial(env: Env, d: TrialData, g: { id: string; night: string; tip: string; home: { id: string; abbr: string }; away: { id: string; abbr: string } }, paper: Paper, now: Date) {
  const { margin, ...facts } = trialMargin(d, g.home.id, g.away.id, paper); if (!Number.isFinite(margin)) throw new Error("margin is not a number");
  await table(env);
  await env.DB.prepare(`INSERT INTO strength_trial (event_id, night, tip, home, away, v, margin, today, today_v, facts, saved_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(event_id) DO UPDATE SET night=excluded.night, tip=excluded.tip, v=excluded.v, margin=excluded.margin, today=excluded.today, today_v=excluded.today_v, facts=excluded.facts, saved_at=excluded.saved_at`)
    .bind(g.id, g.night, g.tip, g.home.abbr, g.away.abbr, TRIAL_V, r2(margin), r2(paper.margin), paper.v, JSON.stringify(facts), now.toISOString()).run();
}

/** The closing line as home minus away, from the game's own summary (DraftKings; ESPN's separate odds server refuses our site). If there are several books, the middle one, without the ones that keep moving during the game. ESPN writes the spread from the home side, minus = favored. */
export function lineOf(j: any): { line: number; books: number } | null {
  const xs = (j?.pickcenter ?? []).filter((x: any) => !/live/i.test(x?.provider?.name ?? "") && typeof x?.spread === "number" && Number.isFinite(x.spread)).map((x: any) => -x.spread).sort((a: number, b: number) => a - b);
  const m = xs.length >> 1; return xs.length ? { line: xs.length % 2 ? xs[m] : (xs[m - 1] + xs[m]) / 2, books: xs.length } : null;
}
export interface TrialRow { night: string; margin: number; today: number; line: number; final: number }
/** The one look. d = squared, players first minus today's: below zero means players first is better. */
export function judgeTrial(rows: TrialRow[]) {
  const sq = (f: (r: TrialRow) => number) => rows.map((r) => f(r) ** 2), mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const pair = (a: number[], b: number[]) => {
    const d = a.map((x, i) => x - b[i]), m = mean(d), by = new Map<string, number>(); rows.forEach((r, i) => by.set(r.night, (by.get(r.night) ?? 0) + d[i] - m));
    const G = by.size, se = Math.sqrt((G / (G - 1)) * [...by.values()].reduce((s, x) => s + x * x, 0)) / rows.length;
    return { players_first: r2(Math.sqrt(mean(a))), today: r2(Math.sqrt(mean(b))), d: r2(m), se: r2(se), better: m + 2 * se < 0 };
  };
  const line = pair(sq((r) => r.margin - r.line), sq((r) => r.today - r.line));
  return { games: rows.length, nights: new Set(rows.map((r) => r.night)).size, pass: line.better, from_line: line, from_final: pair(sq((r) => r.margin - r.final), sq((r) => r.today - r.final)), line_miss: r2(Math.sqrt(mean(sq((r) => r.line - r.final)))) };
}

/** Cron, once an hour: the closing line of games that ended, then the count. Free: ESPN and the database. */
export async function trialTick(env: Env, now = new Date(), fetcher: typeof fetch = fetch): Promise<{ lined: number } | null> {
  if (now.getUTCMinutes() !== 27) return null;
  await table(env); const iso = (ms: number) => new Date(now.getTime() - ms).toISOString();
  // tips are saved as ESPN writes them ("2026-12-29T00:00Z"), so the first 16 characters are compared
  const open = (await env.DB.prepare("SELECT event_id id FROM strength_trial WHERE line IS NULL AND substr(tip,1,16) < ? AND substr(tip,1,16) > ? ORDER BY tip LIMIT 20").bind(iso(DAY / 6).slice(0, 16), iso(5 * DAY).slice(0, 16)).all<{ id: string }>()).results;
  let lined = 0;
  for (const g of open) {
    const l = await espnJson(`${ESPN}/summary?event=${g.id}`, fetcher, now.getTime()).then(lineOf).catch(caught("trial closing line"));
    if (l) { await env.DB.prepare("UPDATE strength_trial SET line=?, books=?, line_at=? WHERE event_id=?").bind(l.line, l.books, now.toISOString(), g.id).run(); lined++; }
  }
  const rows = (await env.DB.prepare(`SELECT t.night, t.margin, t.today, t.line, r.home_score - r.away_score final FROM strength_trial t JOIN game_reports r ON r.event_id = t.event_id
    WHERE t.v = ? AND t.line IS NOT NULL AND r.status = 'ok' AND r.home_score IS NOT NULL AND r.away_score IS NOT NULL ORDER BY t.tip, t.event_id LIMIT ?`).bind(TRIAL_V, TRIAL_GAMES).all<TrialRow>()).results;
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify({ at: now.toISOString(), v: TRIAL_V, of: TRIAL_GAMES, ...(rows.length < TRIAL_GAMES ? { games: rows.length } : { result: judgeTrial(rows) }) })).run();
  return { lined };
}
