/**
 * All-NBA and the All-Stars: each player's chance to make First Team, Second or better, Third or better, and to be an All-Star. OUR OWN ESTIMATE, and the pages say so: no price for these may be shown
 * (Kalshi and Polymarket have them and forbid it; ESPN's list and The Odds API don't have them; checked Dec 31 2026).
 * His ask, Dec 30 2026: "we are missing odds for all star and all nba teams first second and third (accounting for probability of being eligible for those awards in the end). Maybe we show odds of 1st, 2nd+ team, 3rd+ team (cumulative running total increasing, if you get what I mean)".
 * His pick Dec 31: "2 Teams, then table": the fifteen likeliest as three teams, then the three running totals for everyone in the running.
 *
 * HOW. A score of what voters like (points, rebounds, assists, steals and blocks, efficiency, his team's wins; for All-Stars also the share of games he has missed), and a bar set so that the chances add up to the places there are:
 *   chance = chance to reach 65 games x how likely his score is to end above the bar.
 * The weights were fitted on five finished seasons, 2021-22 to 2025-26, at four or five dates in each. TESTED one season left out at a time, at the end of December: of the chances between 50% and 75% it said 64% and 64% came true (87 of them), above 75% it said 80% and 83% came true (35).
 * All-Stars, same test: said 64%, 68% came true (40); said 84%, 85% (20); above 90%, said 98%, 95% (66). Not counting the 65 games was clearly worse in the three seasons that have the rule.
 * The scripts, the data and what else was tried: nba-kb/award-odds/teams/ in the project files. New weights: test them there first, then raise TEAMS_V.
 * RETESTED Dec 31 2026 (nba-kb/award-odds/retest/, rules written first). Weights fitted on 2021-22 to 2023-24 only and judged on the next two seasons at Dec 30: said 64%, 67% came true (39); said 82%, 92% (12); All-Stars said 63%, 65% (17).
 * A second derivation by another route (play out the season, then let voters pick) agrees man by man (.945, All-Stars .994) and is no better. The score puts 57 of 75 All-NBA players in its top 15 on 2016-17 to 2020-21, which it never saw.
 * The one miss: a 50 to 70% chance of 65 games came true 39% and 41% of the time in 2024-25 and 2025-26, and 62 to 75% in the three seasons before. Over five seasons it is right (62% said, 58%), so seasons differ more than luck within one: read it as rough.
 *
 * AN ESTIMATE STILL: the first five in the fan vote get half of what they lack (fans are half of the vote for starters). In the test 47 of 50 such men were picked, but the model already had them at 91%, so it neither helped nor hurt.
 * Not counted: an exception to the 65 games for a season-ending injury or a birth. Return dates are ESPN's notes, read by `backOn`.
 */
import type { Env } from "./ingest";
import { onlyTraded } from "./hurt";
import { playerHref } from "./links";
import { seasonOf } from "./live";
import { backOn, soonest } from "./newshurt";
import { poster } from "./playerart";
import { shortNames } from "./shortnames";
import { AWARD } from "./statnames";
import { back, esc, nav, page, tapNote } from "./ui";

/** [average, spread, weight] of each part of the score, among men with 24 minutes a game. */
type Weights = Record<string, readonly [number, number, number]>;
const NBA: Weights = { pts: [15.819, 5.9727, 1.8754], reb: [5.459, 2.5029, 0.3398], ast: [3.6137, 2.0732, 0.3912], stk: [1.5715, 0.6122, 0.3434], eff: [0.1303, 1.27, 0.2748], w: [0.4968, 0.1574, 1.0982] }, NBA_LATE = 0.8833;
const STAR: Weights = { pts: [15.8283, 6.0112, 1.6899], reb: [5.4676, 2.4967, 0.2999], ast: [3.5997, 2.0867, 0.447], stk: [1.5774, 0.6107, 0.373], eff: [0.1314, 1.2613, 0.2214], w: [0.4947, 0.1561, 0.9725], miss: [0.1811, 0.1882, -0.6983] }, STAR_LATE = 0.8212;
const GAMES = [0.0805, 0.7335, -0.9702, -0.925, -0.763, 0.5499];
/** Games needed, and how many of 15 to 20 minutes may be among them. */
const NEED = 65, SHORT_OK = 2, SEASON = 82, TEAMS = [5, 10, 15] as const;
/** Twelve a conference, and one more on average for the injured: 0 to 3 a season were replaced. */
const PLACES = 12.95, VOTED_AT = 44, /** nobody who had played less than this share of his team's games by late January was picked in five seasons */ ENOUGH = 0.45, FAN = 0.5;
/** A team's games in a day, All-Star break included. */
const PER_DAY = 0.47;
/** The five fans vote for most in each conference, by ESPN id: the newest count the NBA has published (nba.com, Dec 29 2026; the next ones are due Jan 12 and with the starters). And the day the All-Stars start to be named, when a chance says nothing any more. */
const VOTE: Record<string, { ids: string[]; until: string }> = { "2026-27": { ids: ["5104157", "3945274", "3975", "5041939", "4278073", "3032977", "4065648", "4433134", "3934672", "1966"], until: "2027-01-25" } };
const EAST = new Set("ATL BOS BKN CHA CHI CLE DET IND MIA MIL NY ORL PHI TOR WSH".split(" "));

export interface Line { id: string; pid: number; name: string; team: string; abbr: string; gp: number; /** games of 20 minutes, and of 15 to 20 */ q: number; near: number; min: number; pts: number; reb: number; ast: number; stk: number; tsa: number; /** his team: games, wins, games since he last played */ tg: number; wins: number; out: number; /** games he is still expected to miss, by the injury report; null = out for the season */ wait: number | null; /** the share of last season he played */ last: number }
export interface Chance { id: string; pid: number; name: string; team: string; east: boolean; gp: number; /** how many more he can miss and still reach 65: under zero he can't */ spare: number; got: boolean; elig: number; /** First, Second or better, Third or better */ p: [number, number, number]; star: number; /** would likely be an All-Star, and has played too little to be one */ few: boolean }

/** The normal curve, right to a ten-millionth (Abramowitz and Stegun 7.1.26). */
export function phi(x: number): number { const z = Math.abs(x) / Math.SQRT2, t = 1 / (1 + 0.3275911 * z), e = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z); return x < 0 ? (1 - e) / 2 : (1 + e) / 2; }
/** Everyone's chance to be among `places`, given his score and the chance that he may be chosen at all. */
export function shares(score: number[], may: number[], places: number): number[] {
  if (may.reduce((a, b) => a + b, 0) <= places) return may; // fewer men than places
  let lo = Math.min(...score) - 9, hi = Math.max(...score) + 9; for (let i = 0; i < 45; i++) { const m = (lo + hi) / 2; if (score.reduce((s, x, j) => s + may[j] * phi(x - m), 0) > places) lo = m; else hi = m; }
  return score.map((x, j) => may[j] * phi(x - (lo + hi) / 2));
}
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
/** The chance to play 65 games: from the ones he has, the ones left, how often he has played this season and last, and whether he is out now. */
export function reach(l: Pick<Line, "q" | "near" | "tg" | "out" | "wait" | "min" | "last">): number {
  const has = l.q + Math.min(SHORT_OK, l.near); if (has >= NEED) return 1; if (l.wait === null) return 0;
  const tg = l.tg + l.wait, left = SEASON - tg, need = NEED - has; if (need > left) return 0;
  const R = Math.max(1, left), r = clamp((has + 12 * (0.3 * l.last + 0.7 * 0.82)) / (tg + 12), 0.05, 0.97), sd = Math.sqrt(R * r * (1 - r) * 3 + (R * 0.12) ** 2), req = need / R;
  const x = [1, (R * r - need + 0.5) / sd, (l.wait ? 0 : Math.min(15, l.out)) / 5, +(req > 0.95), 5 * +(req > 1), l.min / 36 - 1]; return 1 / (1 + Math.exp(-x.reduce((s, v, i) => s + v * GAMES[i], 0)));
}
/** The chances of everyone with 24 minutes a game, the likeliest first. `ts`: the league's true shooting, points per shot chance over two. */
export function chancesOf(lines: Line[], ts: number, fans: string[] = []): Chance[] {
  const L = lines.filter((l) => l.min >= 24 && l.gp >= 3 && l.tg > 0); if (L.length < 40) return [];
  const f = L.reduce((s, l) => s + l.tg, 0) / L.length / SEASON - 0.4;
  const score = (l: Line, w: Weights, late: number, most = 1) => { const v: Record<string, number> = { pts: l.pts, reb: l.reb, ast: l.ast, stk: l.stk, eff: l.pts - 2 * ts * l.tsa, w: l.wins / l.tg, miss: Math.min(most, 1 - l.gp / (l.tg + (l.wait ?? SEASON - l.tg))) }; return Object.entries(w).reduce((s, [k, [m, sd, b]]) => s + ((v[k] - m) / sd) * b, 0) * Math.exp(late * f); };
  const s = L.map((l) => score(l, NBA, NBA_LATE)), may = L.map(reach), p = TEAMS.map((n) => shares(s, may, n));
  const star = L.map(() => 0), few = L.map(() => false);
  for (const east of [true, false]) {
    const at = L.map((_, i) => i).filter((i) => EAST.has(L[i].abbr) === east), sc = at.map((i) => score(L[i], STAR, STAR_LATE)), end = (l: Line) => Math.max(VOTED_AT, l.tg), ok = at.map((i) => +((L[i].gp + Math.max(0, end(L[i]) - L[i].tg - (L[i].wait ?? 99))) / end(L[i]) >= ENOUGH));
    const v = shares(sc, ok, PLACES), all = shares(at.map((i) => score(L[i], STAR, STAR_LATE, 0.2)), ok.map(() => 1), PLACES); at.forEach((i, j) => { star[i] = ok[j] && fans.includes(L[i].id) ? 1 - (1 - v[j]) * FAN : v[j]; few[i] = !ok[j] && all[j] >= 0.7; });
  }
  return L.map((l, i): Chance => { const has = l.q + Math.min(SHORT_OK, l.near); return { id: l.id, pid: l.pid, name: l.name, team: l.team, east: EAST.has(l.abbr), gp: l.gp, spare: has + SEASON - l.tg - (l.wait ?? SEASON - l.tg) - NEED, got: has >= NEED, elig: may[i], p: [p[0][i], p[1][i], p[2][i]], star: star[i], few: few[i] }; })
    .sort((a, b) => b.p[0] + b.p[1] + b.p[2] - a.p[0] - a.p[1] - a.p[2] || b.star - a.star);
}
/** Games he will still miss: ESPN's date turned into games. 0 when there is none, and then the games he has missed in a row speak; null when he is done for the season. */
export function waitOf(n: { status: string; c: string | null; lc: string | null; ra: string | null } | undefined, now: Date): number | null {
  if (!n || onlyTraded(n.c, n.lc)) return 0; const b = backOn(n, now), d = soonest(b, now); return b === "Next season" ? null : d >= 500 ? 0 : Math.round(d * PER_DAY);
}

// ---------- saved for the pages ----------
export interface AwardTeams { v: number; at: string; season: string; /** the last night counted */ through: string; men: Chance[] }
const KEY = "awards:teams", TEAMS_V = 1, /** before this many games a team the test says nothing */ FROM = 18;
export async function buildTeams(env: Env, now: Date): Promise<AwardTeams | null> {
  const season = seasonOf(now), before = `${+season.slice(0, 4) - 1}-${season.slice(2, 4)}`, all = <T>(db: D1Database, sql: string, ...b: unknown[]) => db.prepare(sql).bind(...b).all<T>().then((r) => r.results), WHERE = "g.status = 'ok' AND g.phase = 'regular' AND g.season = ?";
  // The Cup final is not one of the 82, and ESPN sends no records for it: left out of a team's games. It does count toward a man's 65, so his own line keeps it.
  const [men, games, players, notes] = await Promise.all([
    all<{ id: string; gp: number; q: number; near: number; min: number; pts: number; reb: number; ast: number; stk: number; fga: number; fta: number; last: string }>(env.DB, `SELECT id, COUNT(*) gp, SUM(min >= 20) q, SUM(min >= 15 AND min < 20) near, SUM(min) min, SUM(pts) pts, SUM(reb) reb, SUM(ast) ast, SUM(stl + blk) stk, SUM(fga) fga, SUM(fta) fta, MAX(night) last FROM (SELECT g.night, json_extract(p.value,'$.id') id, json_extract(p.value,'$.min') min, json_extract(p.value,'$.pts') pts, json_extract(p.value,'$.reb') reb, json_extract(p.value,'$.ast') ast, json_extract(p.value,'$.stl') stl, json_extract(p.value,'$.blk') blk, json_extract(p.value,'$.fga') fga, json_extract(p.value,'$.fta') fta FROM game_reports g, json_each(json_extract(g.facts,'$.players')) p WHERE ${WHERE}) WHERE min > 0 GROUP BY id`, season),
    all<{ night: string; home: string; away: string; hs: number; aws: number }>(env.DB, `SELECT night, home, away, home_score hs, away_score aws FROM game_reports g WHERE ${WHERE} AND json_extract(g.facts,'$.home.record') <> '' ORDER BY night`, season),
    all<{ id: string; pid: number; name: string; team: string; abbr: string; lastgp: number | null }>(env.STATS_DB!, "SELECT p.espn_id id, p.player_id pid, p.name, p.team_espn_id team, t.abbr, json_extract(m.data,'$.gp') lastgp FROM players p JOIN teams t ON t.espn_id = p.team_espn_id LEFT JOIN season_marks m ON m.player_id = p.player_id AND m.season = ? WHERE p.espn_id IS NOT NULL", before),
    all<{ pid: number; status: string; c: string | null; lc: string | null; ra: string | null }>(env.STATS_DB!, "SELECT player_id pid, status, short_comment c, long_comment lc, reported_at ra FROM injury_latest")]);
  const nights = new Map<string, { night: string; won: boolean }[]>(); for (const g of games) for (const [t, won] of [[g.home, g.hs > g.aws], [g.away, g.aws > g.hs]] as const) nights.set(t, [...(nights.get(t) ?? []), { night: g.night, won }]);
  const tg = [...nights.values()].map((x) => x.length).sort((a, b) => a - b); if (tg.length < 30 || tg[15] < FROM) return null;
  const who = new Map(players.map((p) => [String(p.id), p])), note = new Map(notes.map((n) => [n.pid, n])), sum = (k: "pts" | "fga" | "fta") => men.reduce((s, m) => s + m[k], 0), ts = sum("pts") / 2 / (sum("fga") + 0.44 * sum("fta"));
  const lines = men.flatMap((m): Line[] => {
    const p = who.get(String(m.id)), G = p && nights.get(p.abbr); if (!p || !G) return []; const n = note.get(p.pid), a = (v: number) => v / m.gp;
    return [{ id: String(m.id), pid: p.pid, name: p.name, team: String(p.team), abbr: p.abbr, gp: m.gp, q: m.q, near: m.near, min: a(m.min), pts: a(m.pts), reb: a(m.reb), ast: a(m.ast), stk: a(m.stk), tsa: a(m.fga + 0.44 * m.fta), tg: G.length, wins: G.filter((x) => x.won).length, out: n && onlyTraded(n.c, n.lc) ? 0 : G.filter((x) => x.night > m.last).length, wait: waitOf(n, now), last: p.lastgp === null ? 0.6 : Math.min(1, p.lastgp / SEASON) }];
  });
  const found = chancesOf(lines, ts, VOTE[season]?.ids); if (!found.length) return null;
  return { v: TEAMS_V, at: now.toISOString(), season, through: games.at(-1)!.night, men: found.filter((m) => m.p[2] >= 0.005 || m.star >= 0.01 || m.few).map((m) => ({ ...m, elig: r3(m.elig), star: r3(m.star), p: m.p.map(r3) as Chance["p"] })) };
}
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const saved = async (env: Env): Promise<AwardTeams | null> => { const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(); return r ? JSON.parse(r.value) : null; };
/** Cron: once an hour, for the night's games and the injury report. */
export async function teamsTick(env: Env, now = new Date()): Promise<boolean> {
  if (!env.STATS_DB || now.getUTCMinutes() % 10 !== 4) return false;
  const old = await saved(env); if (old?.v === TEAMS_V && old.season === seasonOf(now) && +now - Date.parse(old.at) < 3600_000 - 60_000) return false;
  const d = await buildTeams(env, now); if (!d) return false;
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify(d)).run(); return true;
}
/** Null when there is nothing for this season. */
export const readTeams = async (env: Env, now = new Date()): Promise<AwardTeams | null> => { const d = await saved(env); return d && d.v === TEAMS_V && d.season === seasonOf(now) ? d : null; };
/** The All-Stars leave once they start to be named. */
export const starsOpen = (d: AwardTeams, now: Date): boolean => { const u = VOTE[d.season]?.until; return !!u && now.toLocaleDateString("en-CA", { timeZone: "America/New_York" }) < u; };

// ---------- what they say ----------
const pc = (v: number) => (v < 0.01 ? "&lt;1%" : `${Math.min(99, Math.round(100 * v))}%`), COUNT = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const list = (x: string[]) => (x.length < 3 ? x.join(" and ") : `${x.slice(0, -1).join(", ")} and ${x.at(-1)}`), cap = (s: string) => s[0].toUpperCase() + s.slice(1), num = (n: number) => COUNT[n] ?? String(n);
const day = (d: string) => new Date(`${d}T12:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
/** Who would make First Team nine times out of ten once he has his 65 games. */
const LOCK = 0.9;
export function sayTeams(men: Chance[], S: (m: Chance) => string): string {
  const safe = men.filter((m) => m.elig >= 0.25 && m.p[0] / m.elig >= LOCK), done = safe.filter((m) => m.got); if (!safe.length) return `First Team is open, and ${S([...men].sort((a, b) => b.p[0] - a.p[0])[0])} leads`;
  return `${list(safe.map(S))} ${safe.length > 1 ? "look" : "looks"} safe for First Team${done.length === safe.length ? "" : ` if ${safe.length > 1 ? "they play" : "he plays"} 65 games`}`;
}
export function sayStars(men: Chance[]): string {
  const sure = men.filter((m) => m.star >= 0.985).length, one = (east: boolean) => { const M = men.filter((m) => m.east === east), n = M.filter((m) => m.star >= 0.35 && m.star < 0.8).length, spots = 12 - M.filter((m) => m.star >= 0.8).length; return { east, n, spots }; };
  const [a] = [one(true), one(false)].filter((x) => x.spots > 0 && x.n > x.spots).sort((x, y) => y.n - y.spots - (x.n - x.spots)), first = sure ? `${cap(num(sure))} ${sure > 1 ? "players look" : "player looks"} certain` : "";
  return [first, a ? `${cap(num(a.n))} are fighting for the last ${a.spots > 1 ? `${num(a.spots)} spots` : "spot"} in the ${a.east ? "East" : "West"}` : ""].filter(Boolean).join(". ");
}
/** The likeliest five for First Team, the next five by Second or better, the next by Third or better. */
export function three(men: Chance[]): Chance[][] { const left = [...men]; return [0, 1, 2].map((k) => { left.sort((a, b) => b.p[k] - a.p[k]); return left.splice(0, 5); }); }
const spare = (m: Chance) => (m.got ? "Has his 65 games" : m.spare > 0 ? `Can miss ${m.spare} game${m.spare === 1 ? "" : "s"}` : "Can’t miss a game");

// ---------- the pages ----------
const face = (m: Chance, s: number) => poster({ pid: m.pid, team: m.team }, s, true, true), note = (d: AwardTeams, title: string, rest: string) => tapNote(`Our estimate through ${day(d.through)}, not betting odds.`, title, rest);
const shell = (title: string, say: string, rest: string, about: string) => page(title, `${nav("stats")}${back("/stats/awards", "Awards")}<h1>${title}</h1><p class="dw">${esc(say)}.</p>${rest}`, { css: TEAMS_CSS, about });
export function allNbaHtml(d: AwardTeams): Response {
  const men = d.men.filter((m) => m.p[2] >= 0.05).slice(0, 25), short = shortNames(d.men.map((m) => m.name)), S = (m: Chance) => short.get(m.name) ?? m.name;
  const five = (h: string, k: number, what: string, M: Chance[]) => `<section class="t5"><h2>${h}</h2><p>${what}</p><div>${M.map((m) => `<a href="${playerHref(m.id)}">${face(m, 58)}<b>${esc(S(m))}</b><i>${pc(m.p[k])}</i></a>`).join("")}</div></section>`, T = three(d.men);
  const rows = men.map((m) => `<li><a href="${playerHref(m.id)}">${face(m, 40)}<span><b>${esc(S(m))}</b><small>${spare(m)}</small></span>${m.p.map((v) => `<i>${pc(v)}</i>`).join("")}</a></li>`).join("");
  return shell("All-NBA", sayTeams(d.men, S), `${note(d, "All-NBA", `${AWARD.NBA[1]} The chance here comes from his numbers, his team’s wins and how likely he is to reach 65 games. We tested it on the last five seasons at this time of year: of the players it gave about 64%, 64% made it.`)}
${five("First Team", 0, "Chance to make it", T[0])}${five("Second Team", 1, "Chance to make Second or better", T[1])}${five("Third Team", 2, "Chance to make Third or better", T[2])}<h2 class="tw">Everyone in the running</h2><div class="th" aria-hidden="true"><i>1st<br>team</i><i>2nd or<br>better</i><i>3rd or<br>better</i></div><ul class="t3">${rows}</ul>`, "Who makes First, Second and Third Team");
}
export function allStarsHtml(d: AwardTeams): Response {
  const short = shortNames(d.men.map((m) => m.name)), S = (m: Chance) => esc(short.get(m.name) ?? m.name), few = d.men.filter((m) => m.few);
  const side = (east: boolean) => { const M = d.men.filter((m) => m.east === east).sort((a, b) => b.star - a.star), next = M.slice(12, 17).filter((m) => m.star >= 0.05), out = few.filter((m) => m.east === east); return `<h2 class="tw">${east ? "East" : "West"}</h2><div class="t12">${M.slice(0, 12).map((m) => `<a href="${playerHref(m.id)}">${face(m, 62)}<b>${S(m)}</b><i>${pc(m.star)}</i></a>`).join("")}</div>${next.length ? `<p class="tx"><b>Next in line</b> ${next.map((m) => `<span>${S(m)} ${pc(m.star)}</span>`).join(", ")}</p>` : ""}${out.length ? `<p class="tx">${list(out.map(S))} ${out.length > 1 ? "have" : "has"} played too few games.</p>` : ""}`; };
  return shell("All-Stars", sayStars(d.men), `${note(d, "All-Stars", `${AWARD.STARS[1]} The chance here comes from his numbers, his team’s wins, the games he has missed and the first count of the fan vote. We tested it on the last five seasons at this time of year: of the players it gave about 64%, 68% were picked.`)}${side(true)}${side(false)}`, "Who will be an All-Star");
}
/** Their two posters on the Awards page, after the seven races. */
export function teamPosters(d: AwardTeams | null, now: Date): string {
  if (!d) return ""; const one = (href: string, name: string, say: string, men: Chance[]) => `<a class="pc pt" href="${href}" style="background:#0c1220;color:#fff"><span class="pa">${name}</span><b>${say}</b><span class="p3">${men.map((m) => face(m, 44)).join("")}</span></a>`;
  return one("/award/nba", "All-NBA", "The 15 likeliest", three(d.men)[0].slice(0, 5)) + (starsOpen(d, now) ? one("/award/stars", "All-Stars", "East and West", [...d.men].sort((a, b) => b.star - a.star).slice(0, 5)) : "");
}
export const POSTERS_CSS = `.pc .p3{position:absolute;left:12px;right:0;bottom:12px;display:flex;flex-wrap:wrap;gap:4px;line-height:0}.pc.pt:last-child:nth-child(even){grid-column:1/-1;height:150px}@media(max-width:350px){.p3 svg{width:38px;height:38px}}`;
const TEAMS_CSS = `.dw{font-size:18px;line-height:1.35;font-weight:700;margin:0 0 6px}.t5{margin-top:26px}.t5 h2,.tw{font-size:18px;margin:0}.t5 p{font-size:14px;color:var(--mut);margin:2px 0 10px}.t5 div{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:0 4px}.t5 a,.t12 a{display:grid;grid-row:span 3;grid-template-rows:subgrid;justify-items:center}.t5 a,.t12 a{text-align:center;text-decoration:none;min-width:0}.t5 a:active,.t12 a:active,.t3 a:active{opacity:.55}.t5 svg,.t12 svg{display:block;margin:0 auto}.t5 b,.t12 b{display:block;font-size:14px;font-weight:600;line-height:1.3;margin-top:5px}.t5 i,.t12 i,.t3 i,.th i{font-style:normal;font-size:16px;font-variant-numeric:tabular-nums}
.tw{margin:30px 0 10px}.th{display:flex;justify-content:flex-end;padding-bottom:6px;color:var(--mut)}.th i{font-size:14px;line-height:1.2}.th i,.t3 i{flex:none;width:52px;text-align:right}.t3{list-style:none;margin:0;padding:0}.t3 li{border-top:1px solid var(--line)}.t3 a{display:flex;align-items:center;min-height:62px;text-decoration:none}.t3 span{flex:1;min-width:0;margin-left:10px}.t3 b{display:block;font-size:16px;font-weight:600;line-height:1.25}.t3 small{display:block;font-size:14px;color:var(--mut);line-height:1.3}.t3 i:last-child{font-weight:700}
.t12{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0 4px;max-width:560px}.t12 a{padding-bottom:16px}.t12:has(+.tx){margin-bottom:-16px}.tx{line-height:1.45;color:var(--mut);margin:14px 0 0}.tx b{color:var(--fg)}.tx span{white-space:nowrap}@media(max-width:350px){.th i,.t3 i{width:44px}.th i{letter-spacing:-.4px}.t3 span{margin-left:8px}.t3 svg{width:32px;height:32px}.t3 small{letter-spacing:-.3px}.t3 i{width:41px;font-size:14px}.th i{width:41px;letter-spacing:-.5px}.th i{white-space:nowrap}.th i:first-child{width:36px;margin-right:5px}.t5 svg{width:50px;height:50px}}`;
