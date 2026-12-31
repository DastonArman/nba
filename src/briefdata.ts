/**
 * What the daily brief is made from: yesterday's takes from the shows, scored and grouped, plus this morning's team and player numbers in one shape.
 * No model runs here. Trial numbers that set the filters: Dec 18 to 24 2026 (seven days, 230 to 460 takes a day).
 */
import { saidSummary } from "./kbnames";
import type { ShotMap } from "../stats/src/shotmap";
import type { Env } from "./ingest";
import { fold, ratingsFrom, personKey } from "./answerpack";
import { placeIn, teamNumbers } from "../stats/src/teamnums";
import { seasonOf } from "./live";

/* ---------- takes ---------- */
export interface TakeRow { id: number; item_id: number; speaker: string; facet: string; centrality: string; conviction: string; summary: string; said_at: string; show: string; ents: string[]; iq: string | null }
export type Take = TakeRow & { score: number };
/** League business, awards and shoes: never an insight about how a team plays. Substring match on the take's topic. */
export const OFF_COURT = /expansion|protect|all_star|award|mvp|penalt|punish|sanction|tamper|front_office|gm_|general_manager|ownership|owner_|brand|nike|shoe|endorse|media|league_|cba|draft|lottery|hall_of|legacy|career|cereal|disney|fan|naming|enforce|firing|franchise|sponsor|political|song|personal|college|nil_|relocation|scandal|investig|legal|executive|circumvent|secret|precedent|discipline|betting|gambling|reporting|arena|schedule_/i;
export const TRADE = /trade|contract|cap_|_cap|salary|tax|untouch|asset|pick|free_agen|finance|payroll|apron|dead_money/i;
const NOT_BASKETBALL = /nike|adam silver|seattle|vegas|expansion|national basketball|^nba$|horst|sparks|plum|mercury|sky|kanter/;
const MAIN_MAX = 110, TRADE_MAX = 18;

/** Drops repeats and off-court topics, scores what is left, and keeps the day's best. Main takes stay next to others about the same subject. */
export function sortTakes(rows: TakeRow[]): { main: Take[]; trade: Take[] } {
  const seen = new Set<string>(), shows = new Map<string, Set<string>>(), main: Take[] = [], trade: Take[] = [];
  const kept = rows.filter((r) => {
    if (!r.ents.length || OFF_COURT.test(r.facet) || r.ents.some((e) => NOT_BASKETBALL.test(e))) return false;
    const k = [r.item_id, r.speaker, [...r.ents].sort().join("+"), r.summary.slice(0, 40)].join("|"); // two passes store most takes twice
    return !seen.has(k) && !!seen.add(k);
  });
  for (const r of kept) shows.set(r.ents[0], (shows.get(r.ents[0]) ?? new Set()).add(r.show));
  for (const r of kept) {
    const score = (r.iq === "Gold" ? 3 : r.iq === "Expert" ? 1.5 : 0) + (r.centrality === "headline" ? 1.5 : 0.5) + (/\d/.test(r.summary) ? 1 : 0) + (r.conviction === "firm" ? 0.3 : 0) + (shows.get(r.ents[0])!.size > 1 ? 1 : 0);
    (TRADE.test(r.facet) ? trade : main).push({ ...r, score });
  }
  const best = (l: Take[], n: number) => l.sort((a, b) => b.score - a.score).slice(0, n), top = best(main, MAIN_MAX), order = [...new Set(top.map((t) => t.ents[0]))];
  return { main: order.flatMap((e) => top.filter((t) => t.ents[0] === e)), trade: best(trade, TRADE_MAX) };
}
/** His basketball IQ rating of a speaker, matched the way chat and the pregame read match it: "Steve Jones" in a transcript is "Steve Jones Jr." in the ratings. */
export async function iqRatings(env: Env): Promise<(speaker: string) => string | null> {
  const m = ratingsFrom((await env.DB.prepare("SELECT person, strength, rating FROM source_ratings WHERE strength = 'iq'").all<any>()).results);
  return (speaker) => m.get(personKey(speaker))?.iq ?? null;
}
/** Shows land 2 to 24 hours after they are published, so the window runs on when a take was stored, not when it was said. */
export async function takesBetween(env: Env, from: Date, to: Date): Promise<TakeRow[]> {
  const t = (d: Date) => d.toISOString().slice(0, 19).replace("T", " ");
  const iq = await iqRatings(env), r = await env.DB.prepare(`SELECT p.id, p.item_id, p.speaker, p.facet, p.centrality, p.conviction, ${saidSummary()} summary, substr(p.said_at,1,10) said_at, s.name show,
      (SELECT json_group_array(entity) FROM position_entities WHERE position_id = p.id AND role = 'primary' AND entity NOT LIKE '% (unsure)') ents
    FROM positions p JOIN items i ON i.id = p.item_id JOIN sources s ON s.id = i.source_id
    WHERE p.variant = 'main' AND p.status != 'held' AND i.ep_status = 'live' AND p.speech_act = 'genuine' AND p.centrality != 'passing' AND p.recorded_at >= ? AND p.recorded_at < ? AND i.published_at >= ? ORDER BY p.id`)
    .bind(t(from), t(to), new Date(to.getTime() - 4 * 86400_000).toISOString().slice(0, 10)).all<any>();
  return r.results.map((x) => ({ ...x, iq: iq(x.speaker), show: showName(x.show), ents: JSON.parse(x.ents) }));
}
export const showName = (s: string) => s.replace(/\s*\(audio\)\s*$/i, "");
const takeLine = (t: Take, n: number) => `${n}. ${t.speaker}${t.iq === "Gold" || t.iq === "Expert" ? ` (${t.iq})` : ""}, ${t.show}, ${t.said_at}: ${t.summary}`;
/** The numbered list the model chooses from. ids[n] is the take numbered n. */
export function pickText(s: { main: Take[]; trade: Take[] }): { text: string; ids: number[] } {
  const ids = [0], out: string[] = []; let on = "";
  for (const t of s.main) { if (t.ents[0] !== on) { on = t.ents[0]; out.push(`${out.length ? "\n" : ""}## ${on}`); } out.push(takeLine(t, ids.push(t.id) - 1)); }
  if (s.trade.length) { out.push("\n# Trade and cap takes"); for (const t of s.trade) out.push(takeLine(t, ids.push(t.id) - 1)); }
  return { text: out.join("\n"), ids };
}

/* ---------- league numbers ---------- */
type V = Record<string, number>;
/** name: how a stat line spells it. sub: under a graph. low: a smaller number is better, so rank 1 is the smallest. */
export const METRICS = {
  off: { name: "Points scored per 100", sub: "Points scored per 100 possessions", low: false, pct: false }, def: { name: "Points allowed per 100", sub: "Points allowed per 100 possessions", low: true, pct: false },
  net: { name: "Net points per 100", sub: "Point margin per 100 possessions", low: false, pct: false }, threepct: { name: "Three-point percentage", sub: "Three-point percentage", low: false, pct: true },
  threerate: { name: "Share of shots from three", sub: "Share of shots taken from three", low: false, pct: true }, rimrate: { name: "Share of shots at the rim", sub: "Share of shots taken at the rim", low: false, pct: true },
  orb: { name: "Offensive rebound rate", sub: "Share of its own misses rebounded", low: false, pct: true }, drb: { name: "Defensive rebound rate", sub: "Share of opponents' misses rebounded", low: false, pct: true },
  tov: { name: "Turnover rate", sub: "Share of plays ending in a turnover", low: true, pct: true }, otov: { name: "Turnover rate forced", sub: "Share of opponents’ plays ending in a turnover", low: false, pct: true },
  opp3: { name: "Opponents three-point percentage", sub: "Opponents' three-point percentage", low: true, pct: true }, opp3rate: { name: "Opponents share of shots from three", sub: "Opponents' share of shots from three", low: true, pct: true },
  opprim: { name: "Opponents share of shots at the rim", sub: "Opponents' share of shots at the rim", low: true, pct: true }, opprimpct: { name: "Opponents makes at the rim", sub: "Opponents' percentage at the rim", low: true, pct: true },
} as const;
export type Metric = keyof typeof METRICS;
export const METRIC_KEYS = Object.keys(METRICS) as Metric[];
export interface Team { id: number; espn: string; name: string; nick: string; city: string; gp: number; v: Record<Metric, number>; rank: Record<Metric, number> }
export interface Hurt { status: string; comment: string | null; reported: string | null }
/** His season on the floor (stats/src/shotmap.ts), with the last day counted. */
export interface Floor { map: ShotMap; through: string }
export interface Player { id: number; espn?: string | null; /** set for the lead's players only; null when he has too few shots to rank */ floor?: Floor | null; name: string; team: Team | null; cur: V | null; last: V | null; hurt: Hurt | null; /** Games for his team now, when he played for another one earlier this season. */ joined?: number }
export interface League { teams: Team[]; avg: Record<Metric, number>; players: Player[]; asOf: string }

const div = (a: number, b: number) => (b ? a / b : 0);
function metricsOf(t: V, o: V): Record<Metric, number> {
  const n = teamNumbers(t, o) as Record<string, number>; for (const k in n) if (!Number.isFinite(n[k])) n[k] = 0;
  return { off: n.off, def: n.def, net: n.net, threepct: n.tp, threerate: n.threes, rimrate: n.rim, orb: n.oreb, drb: n.dreb, tov: n.tov, otov: n.otov, opp3: n.otp, opp3rate: n.othrees, opprim: n.orim, opprimpct: n.orimpct };
}
export async function leagueOf(env: Env, now = new Date()): Promise<League> {
  const db = env.STATS_DB; if (!db) throw new Error("stats database is not connected");
  const season = seasonOf(now), y = +season.slice(0, 4), before = `${y - 1}-${String(y % 100).padStart(2, "0")}`;
  const all = async (sql: string, ...b: unknown[]) => (await db.prepare(sql).bind(...b).all<any>()).results;
  const [tr, pr, inj, snap, two] = await Promise.all([
    all(`SELECT t.team_id id, t.espn_id espn, t.name, l.split, l.vals FROM teams t JOIN stat_latest l ON l.entity_kind = 'team' AND l.entity_id = t.team_id AND l.source = 'pbpstats' AND l.dataset = 'team_totals' AND l.phase = 'regular' AND l.season = ?`, season),
    all(`SELECT p.player_id id, p.name, p.espn_id pid, p.team_espn_id espn, (SELECT vals FROM stat_latest WHERE source='pbpstats' AND dataset='totals' AND season=?1 AND phase='regular' AND split='player' AND entity_kind='player' AND entity_id=p.player_id) cur,
      (SELECT vals FROM stat_latest WHERE source='pbpstats' AND dataset='totals' AND season=?2 AND phase='regular' AND split='player' AND entity_kind='player' AND entity_id=p.player_id) last FROM players p WHERE p.active = 1`, season, before),
    all("SELECT player_id id, status, short_comment c, reported_at r FROM injury_latest"),
    all("SELECT MAX(source_as_of) a FROM snapshots WHERE source = 'pbpstats' AND dataset = 'team_totals' AND season = ? AND phase = 'regular' AND status = 'ok'", season), // a team that hasn't played keeps its older row
    all("SELECT p.player_id id, COALESCE(SUM(CASE WHEN t.espn_id = p.team_espn_id THEN pt.games END), 0) games FROM player_teams pt JOIN players p ON p.player_id = pt.player_id JOIN teams t ON t.team_id = pt.team_id WHERE pt.season = ? GROUP BY p.player_id HAVING SUM(t.espn_id != p.team_espn_id) > 0", season),
  ]);
  const own = tr.filter((r) => r.split === "team"), opp = new Map(tr.filter((r) => r.split === "opponent").map((r) => [r.id, JSON.parse(r.vals) as V]));
  const teams: Team[] = own.filter((r) => opp.has(r.id)).map((r) => {
    const v = JSON.parse(r.vals) as V, nick = /Trail Blazers$/.test(r.name) ? "Trail Blazers" : r.name.split(" ").pop()!;
    return { id: r.id, espn: String(r.espn), name: r.name, nick, city: r.name.slice(0, -nick.length - 1), gp: v.GamesPlayed, v: metricsOf(v, opp.get(r.id)!), rank: {} as Record<Metric, number> };
  });
  if (teams.length !== 30) throw new Error(`team stats for ${teams.length} of 30 teams`); // a rank out of 28 would be wrong
  const avg = {} as Record<Metric, number>;
  for (const m of METRIC_KEYS) {
    avg[m] = teams.reduce((a, t) => a + t.v[m], 0) / 30;
    const all = teams.map((t) => t.v[m]); for (const t of teams) t.rank[m] = placeIn(all, t.v[m], !METRICS[m].low);
  }
  const byEspn = new Map(teams.map((t) => [t.espn, t])), joined = new Map(two.map((r) => [r.id, Number(r.games)])), hurt = new Map(inj.map((r) => [r.id, { status: r.status, comment: r.c, reported: r.r }]));
  return { teams, avg, asOf: String(snap[0].a), players: pr.map((r) => ({ id: r.id, espn: r.pid === null ? null : String(r.pid), name: r.name, team: byEspn.get(String(r.espn)) ?? null, cur: r.cur ? JSON.parse(r.cur) : null, last: r.last ? JSON.parse(r.last) : null, hurt: hurt.get(r.id) ?? null, joined: joined.get(r.id) })) };
}

/* ---------- names ---------- */
export const plainName = (s: string) => fold(s).replace(/[.]/g, "").replace(/[^a-z0-9' -]+/g, " ").replace(/\s+/g, " ").trim();
const noSuffix = (s: string) => s.replace(/ (?:jr|sr|ii|iii|iv)$/, "");
export const lastName = (s: string) => noSuffix(plainName(s)).split(" ").pop()!;
/** How people and the transcripts say it, against how the stats spell it. */
const ALSO: [RegExp, string][] = [[/\blos angeles clippers\b/g, "la clippers"], [/\bsixers\b/g, "76ers"], [/(?<!trail )\bblazers\b/g, "trail blazers"], [/\bcavs\b/g, "cavaliers"], [/\bmavs\b/g, "mavericks"], [/\bwolves\b/g, "timberwolves"], [/\bmichael brown jr\b/g, "mikel brown jr"], [/\bsteph curry\b/g, "stephen curry"]];
export function resolve(L: League, text: string): { teams: Team[]; players: Player[] } {
  const t = ` ${ALSO.reduce((s, [a, b]) => s.replace(a, b), plainName(text))} `.replace(/'s /g, " "), at = (s: string) => t.indexOf(` ${s} `), by = <T>(l: T[], f: (x: T) => number) => l.map((x) => [f(x), x] as const).filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  return { teams: by(L.teams, (x) => at(plainName(x.nick))), players: by(L.players, (p) => at(noSuffix(plainName(p.name)))) };
}
/** The team a subject belongs to, so one brief never has two lines about the same team. */
export function teamOf(L: League, subject: string): Team | null { const r = resolve(L, subject); return r.teams[0] ?? r.players[0]?.team ?? null; }
/** Any team or player a reader would recognize: city, nickname or last name. */
export function namesSomeone(L: League, text: string): boolean {
  const t = ` ${plainName(text).replace(/'s?(?= |$)/g, "")} `, has = (s: string) => t.includes(` ${s} `);
  return L.teams.some((x) => has(plainName(x.nick)) || (x.city !== "LA" && has(plainName(x.city)))) || L.players.some((p) => { const l = lastName(p.name); return l.length > 3 && has(l); });
}

/* ---------- stat lines ---------- */
const f1 = (x: number) => x.toFixed(1), p1 = (a: number, b: number) => `${String(+(100 * div(a, b)).toFixed(1))}%`;
export const teamLine = (L: League, t: Team) => `${t.name}, ${t.gp} games. ${METRIC_KEYS.map((m) => `${METRICS[m].name} ${f1(t.v[m])} (${t.rank[m]} of 30, average ${f1(L.avg[m]).replace("-0.0", "0.0")})`).join("; ")}. Rank 1 is always the best or highest, and for things a defense wants low, the lowest.`;
export const AREAS = [["At the rim", "rim", "AtRim"], ["Short midrange", "short midrange", "ShortMidRange"], ["Long midrange", "long midrange", "LongMidRange"], ["Threes", "threes", "FG3"]] as const;
export const areaOf = (v: V, k: string): { m: number; a: number } => (k === "FG3" ? { m: v.FG3M ?? 0, a: v.FG3A ?? 0 } : { m: v[`${k}FGM`] ?? 0, a: v[`${k}FGA`] ?? 0 });
export const shots = (v: V | null) => (v ? (v.FG2A ?? 0) + (v.FG3A ?? 0) : 0);
function seasonLine(v: V): string {
  const g = v.GamesPlayed || 1, per = (k: string) => f1((v[k] ?? 0) / g), n = shots(v), poss = ((v.OffPoss ?? 0) + (v.DefPoss ?? 0)) / 2;
  return `${g} games, ${Math.round((v.Minutes ?? 0) / g)} min and ${per("Points")} points a game, ${v.OffPoss ? `${f1((75 * (v.Points ?? 0)) / v.OffPoss)} points per 75 possessions (the one to use when comparing him with another season or player), ` : ""}true shooting ${p1(v.Points ?? 0, 2 * (n + 0.44 * (v.FTA ?? 0)))}, threes ${v.FG3M ?? 0}/${v.FG3A ?? 0} (${p1(v.FG3M ?? 0, v.FG3A ?? 0)}), twos ${p1(v.FG2M ?? 0, v.FG2A ?? 0)}, shots by area: ${AREAS.map(([, w, k]) => { const a = areaOf(v, k); return `${w} ${p1(a.a, n)}${k === "FG3" ? "" : ` (makes ${p1(a.m, a.a)})`}`; }).join(", ")}; per game: ${per("Assists")} assists, ${per("Turnovers")} turnovers, ${per("Rebounds")} rebounds, ${f1(n / g)} shots, ${per("FTA")} free throws; team ${f1(100 * div(v.PlusMinus ?? 0, poss))} per 100 with him on`;
}
/** Too new for his team's season numbers to say much about him. Dec 27 2026: Denver's rank over 29 games was shown as what Dunn's pressure left behind, and he had played 4. */
export const newHere = (p: Player | undefined, t: Team) => p?.joined !== undefined && p.team?.id === t.id && p.joined < t.gp / 2;
/** Says only that he is listed. Code writes the injury line itself: the report's own words name games that are over by morning. */
export const playerLine = (p: Player) => `${p.name}, ${p.team?.name ?? "no team"}. ${p.team && p.joined !== undefined ? `Joined during the season: ${p.joined} of the ${p.team.name}' ${p.team.gp} games. ` : ""}${p.cur ? `This season: ${seasonLine(p.cur)}.` : "No games this season."}${p.last ? ` Last season: ${seasonLine(p.last)}.` : ""}${p.hurt ? ` On the injury report now (${p.hurt.status}). A separate line will say so.` : ""}`;

/** Reads the saved shot maps of these players. */
export async function floorsOf(env: Env, players: Player[], now = new Date()): Promise<void> {
  const ids = players.flatMap((p) => (p.espn ? [p.espn] : [])); if (!ids.length || !env.STATS_DB) return;
  const got = new Map((await env.STATS_DB.prepare("SELECT espn_id id, data, through FROM shot_maps WHERE season = ? AND espn_id IN (SELECT value FROM json_each(?))").bind(seasonOf(now), JSON.stringify(ids)).all<{ id: string; data: string; through: string }>()).results.map((r) => [r.id, r]));
  for (const p of players) { const r = p.espn ? got.get(p.espn) : undefined; p.floor = r ? { map: JSON.parse(r.data), through: r.through } : null; }
}
