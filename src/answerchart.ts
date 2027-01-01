/**
 * One simple chart for a pack answer, when a chart shows something the words can't. Code picks it and every number comes from the stats database:
 * the model never sees a chart request and can't make up a point. No fitting chart = no chart. Never a pie chart (Daston, Dec 18 2026).
 */
import { shortName } from "./shortnames";
import { TEAMS_FULL, type Plan } from "./answerplan";
import { fold } from "./answerpack";
import type { ShotMap } from "../stats/src/shotmap";
import { averageOf, leagueStrip, SHOT_AREAS, MARK_CSS, placeMark, SHOT_CSS, shotChart, shotAbout, shotNote, shotsSaid, shotSub, shotTitle, STRIP_CSS, TREND_CSS, TREND_OVER, trendChart, type Trend } from "./charts";
import { teamColor, paceOf, playerGames, teamGames, type PlayerGame, type TeamGame } from "./gamelog";
import { seasonOf } from "./live";
import { ASKS_GAME } from "./gamenotes";
import { nick } from "./rows";
import { PER } from "../stats/src/seasonmarks";
import type { People } from "./statspage";
import { TOUCH_CSS } from "./touch";
import { placeIn, placeOf, teamNumbers, type Counts, type TeamNums } from "../stats/src/teamnums";

type Qs = (sql: string, binds?: unknown[]) => Promise<any[]>;
export interface Point { x: string; y: number; hi?: boolean; label?: string; /** what the page calls it, when `x` is short for it */ name?: string; /** his place in the league: said first, with the number small behind it */ at?: number }
export interface Chart { /** made from the finished answer, so it stands under its list */ under?: boolean; form: "line" | "cols" | "rows" | "trend" | "shots" | "places"; /** teams side by side, each number's place among all of them (form "places"); `pts` is then empty */ places?: { teams: string[]; of: number; rows: { what: string; places: number[] }[] }; /** where a player shoots from and how well (form "shots"); `pts` is then his share of shots by area */ shots?: ShotMap; /** game by game (form "trend"); `pts` is then where it started and where it is now */ trend?: Trend; /** the line under a trend's title */ sub?: string; title: string; pts: Point[]; other?: { name: string; pts: Point[] }; name?: string; unit: "" | "%"; dec: number; note?: string; source: string; as_of: string | null; /** the team's color */ color?: string | null }

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const short = (season: string) => season.slice(2);
const SUMS = ["Points", "OffPoss", "OpponentPoints", "DefPoss", "FG3M", "FG3A"].map((k) => `SUM(json_extract(vals,'$.${k}')) ${k}`).join(", ");
const PBP = "source='pbpstats' AND dataset='totals' AND phase='regular' AND split='player' AND entity_kind='player'";
const asOf = async (qs: Qs, source: string, dataset: string): Promise<string | null> => { const r = (await qs("SELECT MAX(source_as_of) d FROM snapshots WHERE source=? AND dataset=? AND status='ok' AND season=(SELECT MAX(season) FROM snapshots WHERE source=? AND dataset=?)", [source, dataset, source, dataset]))[0]; return r?.d ? String(r.d).slice(0, 10) : null; };

const OFF = /\b(offen[cs]e|offensive|scoring)\b/i, DEF = /\b(defen[cs]e|defensive(?:ly)?|defend(?:ers?|ing)?|stops)\b/i, THREE = /\b(three|threes|3s|3-?pt|three-point|3-?point|from deep)\b/i, SHOTS = /\b(guard(?:ed|ing)?|shot (?:diet|mix|selection|chart|profile)|shots? come from|where (?:does|do|is|has) .{2,40} (?:shoot|shooting|shot|score|scoring)(?: from| best)?)\b/i;

/** Lists of the best at one thing, which one number for the whole player says little about. */
const ONE_SKILL = /\b(shoot(?:ers?|ing)|scor(?:ers?|ing)|pass(?:ers?|ing)|playmak(?:ers?|ing)|rebound(?:ers?|ing)|rim protect(?:ors?|ion)|shot block(?:ers?|ing)|clutch|handles?|dunk(?:ers?|s)?|finish(?:ers?|ing)|screen(?:ers?)?|contracts?|value)\b/i;

/** He asks how things have changed this season. */
const CHANGED = /\b(trend\w*|lately|recent(?:ly)?|slump\w*|streak\w*|turn(?:ed|ing)? (?:it |things |their season |his season )?around|improv\w*|declin\w*|regress\w*|fall(?:en|ing)? (?:off|apart)|fell (?:off|apart)|collaps\w*|chang(?:e|ed|ing)|(?:getting|gotten|got|become|been) (?:any |much |a lot )?(?:better|worse)|struggl\w*|wrong with|heat(?:ed|ing) up|cool(?:ed|ing) off|over the (?:course of the )?season|as the season|month (?:by|to) month|still (?:good|bad|elite)|anymore|hot|cold)\b/i;
/** He looks back past this season, so the chart goes by season. */
const SEASON = /\b(?:season|year|lately|so (?:many|much|often)|all the time|keeps?)\b/i;
const LOOKS_BACK = /\b(careers?|last (?:year|season)|(?:past|previous|recent|other) (?:years|seasons)|by season|each season|every season|over the years|year[- ]over[- ]year|all[- ]time|ever|prime|(?:since|in|from) (?:19|20)\d\d)\b/i;
/** A list of one team's players, misspelled or not ("top 5 playesr", Dec 27 2026). */
const RANKS_PLAYERS = /\b(?:top|best|worst|rank\w*)\b(?:\s+[\w']+){0,2}\s+play(?!off|ing|s\b|book|\b)\w+/i;
/** Fewer games than this and the first ten and the last ten are mostly the same games. */
const ENOUGH = 15;

export async function chartFor(question: string, plan: Plan, subjects: string[], qs: Qs | null, qk: Qs | null = null, now = new Date()): Promise<Chart | null> {
  if (!qs || plan.kind === "didhe" || plan.kind === "fresh" || plan.kind === "injury") return null;
  if (ASKS_GAME.test(question) && !SEASON.test(question)) return null; // one game: a season chart says nothing about it
  const teams = subjects.filter((s) => TEAMS_FULL.includes(s)), players = subjects.filter((s) => !TEAMS_FULL.includes(s));
  if (players.length === 1 && !(teams.length > 1)) return playerChart(question, players[0], qs, qk, now);
  if (players.length) return null;
  if (teams.length && (plan.rank_pool === "players" && plan.kind === "rank" || RANKS_PLAYERS.test(question))) return null; // "top 5 players on the Bulls": where the team ranks says nothing about them
  if (teams.length) return (qk && teams.length === 1 && CHANGED.test(question) && !LOOKS_BACK.test(question) ? await teamTrend(question, teams[0], qs, qk, now) : null) ?? teamChart(question, teams, qs, qk);
  if (THREE.test(question) && plan.kind !== "rank") return leagueThrees(qs); // under a list of the best shooters, the league by season says nothing about them
  return null;
}

const nice = (t: Trend, v: number) => `${v.toFixed(0).replace(/^-0$/, "0")}${t.pct ? "%" : ""}`;
/** The chart and what it says in two points: the first ten games and the last ten. */
function trendOf(title: string, t: Trend, better: "Higher" | "Lower" | null): Chart {
  const N = t.pts.length, d = niceDate(t.pts[N - 1].at);
  return { form: "trend", title, sub: `${t.label}, this season through ${d}.${better ? ` ${better} is better.` : ""}`, trend: t, pts: [{ x: `first ${TREND_OVER} games`, y: averageOf(t, 0, TREND_OVER) }, { x: `last ${TREND_OVER} games`, y: averageOf(t, N - TREND_OVER, N) }], unit: t.pct ? "%" : "", dec: 0, source: "ESPN box scores", as_of: t.pts[N - 1].at };
}

const SIDES = {
  def: { name: "defense", label: "Points allowed per 100 possessions", low: true, of: (g: TeamGame) => ({ n: g.opp, k: g.poss }) }, off: { name: "offense", label: "Points scored per 100 possessions", low: false, of: (g: TeamGame) => ({ n: g.pts, k: g.poss }) },
  tp: { name: "three-point shooting", label: "Three-point percentage", low: false, of: (g: TeamGame) => ({ n: g.tpm, k: g.tpa }) }, net: { name: "point margin", label: "Point margin per 100 possessions", low: false, of: (g: TeamGame) => ({ n: g.pts - g.opp, k: g.poss }) },
};
/** How a team has changed: its place among 30 in everyone's first ten games, and in everyone's last ten. */
async function teamTrend(question: string, team: string, qs: Qs, qk: Qs, now: Date): Promise<Chart | null> {
  const key = DEF.test(question) ? "def" : OFF.test(question) ? "off" : THREE.test(question) ? "tp" : "net", S = SIDES[key], season = seasonOf(now);
  const counts = (await qs("SELECT t.name, t.abbr, l.vals FROM stat_latest l JOIN teams t ON t.team_id=l.entity_id WHERE l.source='pbpstats' AND l.dataset='team_totals' AND l.phase='regular' AND l.split='team' AND l.entity_kind='team' AND l.season=?", [season])).map((r) => ({ name: String(r.name), abbr: String(r.abbr), v: JSON.parse(r.vals) as Counts }));
  const me = counts.find((c) => c.name === team); if (!me || counts.length < 25) return null;
  const all = await teamGames(qk, season, new Map(counts.flatMap((c) => { const p = paceOf(c.v); return p ? [[c.abbr, p] as const] : []; }))), G = all.get(me.abbr) ?? []; if (G.length < ENOUGH) return null;
  const trend = (g: TeamGame[]): Trend => ({ pts: g.map((x) => ({ at: x.night, ...S.of(x) })), mul: 100, pct: key === "tp", signed: key === "net", span: key === "tp" ? 10 : 12, label: S.label });
  const league = counts.map((c) => teamNumbers(c.v, {})[key]).filter(Number.isFinite), t = trend(G); t.ref = key === "net" ? { name: "even", v: 0, bare: true } : { name: "league", v: league.reduce((a, b) => a + b, 0) / league.length };
  t.color = G[G.length - 1].color;
  const others = [...all.values()].filter((x) => x.length >= ENOUGH).map(trend), place = (of: (t: Trend) => number) => ordinal(placeIn(others.map(of), of(t), !S.low)), was = place((x) => averageOf(x, 0, TREND_OVER)), is = place((x) => averageOf(x, x.pts.length - TREND_OVER, x.pts.length));
  const who = nick({ short: /Trail Blazers$/.test(team) ? "Trail Blazers" : team.split(" ").pop()! });
  const c = trendOf(was === is ? `${who} ${S.name}: ${is} in their first ${TREND_OVER} games and in their last ${TREND_OVER}` : `${who} ${S.name}: ${was} in their first ${TREND_OVER} games, ${is} in their last ${TREND_OVER}`, t, S.low ? "Lower" : "Higher");
  c.note = `Places are out of ${others.length} teams, each over its own first and last ${TREND_OVER} games.`; return c;
}

/** A few minutes before an injury can read as 60 points per 75: such a game is no dot. */
const SHORT = 10;
/** How a player has changed this season: points per 75 possessions with his minutes under it, or his threes when he is asked about them.
 *  `pace`: his possessions a minute this season (PBPStats), because a box score has none; the season then matches his page. */
function playerTrend(question: string, last: string, all: PlayerGame[], color: string | null, pace: number): Chart | null {
  const three = THREE.test(question), G = three ? all : all.filter((g) => g.min >= SHORT); if (G.length < ENOUGH || (!three && !(pace > 0))) return null;
  if (three && G.reduce((s, g) => s + g.tpa, 0) < 3 * G.length) return null; // one or two a night: every dot would be 0, 50 or 100
  const t: Trend = { pts: G.map((g) => (three ? { at: g.night, n: g.tpm, k: g.tpa } : { at: g.night, n: g.pts, k: g.min * pace })), mul: three ? 100 : PER, pct: three, span: three ? 10 : 12, color, label: three ? "Three-point percentage" : "Points per 75 possessions" };
  const [a, b] = [averageOf(t, 0, TREND_OVER), averageOf(t, G.length - TREND_OVER, G.length)].map((v) => nice(t, v)), what = three ? "on threes" : "points per 75", moved = Math.abs(parseFloat(a) - parseFloat(b)) >= (three ? 4 : 3);
  const c = trendOf(moved ? `${last}: ${a} ${what} at first, ${b} over the last ${TREND_OVER}` : `${last} has held at about ${nice(t, averageOf(t, 0, G.length))} ${what}`, t, null); if (three) return c;
  const mins = (x: PlayerGame[]) => Math.round(x.reduce((s, g) => s + g.min, 0) / x.length), was = mins(G.slice(0, TREND_OVER)), is = mins(G.slice(-TREND_OVER));
  c.note = `${was === is ? `He plays ${is} minutes a game.` : `Minutes a game: ${was} at first, ${is} over the last ${TREND_OVER}.`}${G.length < all.length ? ` Games under ${SHORT} minutes are left out.` : ""}`; return c;
}

async function leagueThrees(qs: Qs): Promise<Chart | null> {
  const rows = await qs(`SELECT season, ${SUMS} FROM stat_latest WHERE ${PBP} GROUP BY season ORDER BY season DESC LIMIT 11`);
  const pts = rows.reverse().filter((r) => n(r.FG3A) > 0).map((r) => ({ x: short(r.season), y: (n(r.FG3M) / n(r.FG3A)) * 100 }));
  return pts.length < 3 ? null : { form: "line", title: "League three-point percentage by season", pts, unit: "%", dec: 1, note: "This season is still in progress.", source: "PBPStats", as_of: await asOf(qs, "pbpstats", "totals") };
}

async function playerChart(question: string, name: string, qs: Qs, qk: Qs | null, now: Date): Promise<Chart | null> {
  const last = shortName(name), ids = (await qs("SELECT player_id, name, espn_id FROM players WHERE active=1")).filter((p) => fold(p.name) === fold(name));
  if (ids.length !== 1) return null;
  // this season, game by game, unless he asks about seasons past; how he defends and where he shoots from are only kept by season
  const log = qk && ids[0].espn_id ? await playerGames(qk, seasonOf(now), String(ids[0].espn_id)) : null;
  const asks = log && log.games.length >= ENOUGH && !LOOKS_BACK.test(question) && !SHOTS.test(question) && !DEF.test(question);
  const pace = asks ? Number((await qs(`SELECT json_extract(vals,'$.OffPoss') * 1.0 / NULLIF(json_extract(vals,'$.Minutes'), 0) pace FROM stat_latest WHERE ${PBP} AND season=? AND entity_id=?`, [seasonOf(now), ids[0].player_id]))[0]?.pace) || 0 : 0;
  const trend = asks ? playerTrend(question, last, log.games, log.color, pace) : null; if (trend) return trend;
  if (SHOTS.test(question) && !DEF.test(question) && !LOOKS_BACK.test(question) && ids[0].espn_id) { // too few shots to rank him: the plain shares below
    const f = (await qs("SELECT data, through FROM shot_maps WHERE season=? AND espn_id=?", [seasonOf(now), String(ids[0].espn_id)]))[0], m = f?.data ? (JSON.parse(f.data) as ShotMap) : null;
    if (m) return { form: "shots", title: shotTitle(last, m, shotAbout(question)), sub: shotSub(f.through), shots: m, pts: m.areas.map((a, i) => ({ x: SHOT_AREAS[i], y: a.share.n })), unit: "%", dec: 0, source: "ESPN play by play", as_of: f.through };
  }
  const rows = (await qs(`SELECT season, vals FROM stat_latest WHERE ${PBP} AND entity_id=? ORDER BY season DESC LIMIT 10`, [ids[0].player_id])).reverse().map((r) => ({ s: String(r.season), v: JSON.parse(r.vals) as Record<string, number> })).filter((r) => n(r.v.GamesPlayed) >= 5);
  if (rows.length < 2) return null; // one season has no trend
  const base = { color: log?.color, source: "PBPStats", as_of: await asOf(qs, "pbpstats", "totals") }, form = rows.length > 5 ? "line" as const : "cols" as const;
  if (SHOTS.test(question)) {
    const zone = (v: Record<string, number>) => { const t = n(v.FG2A) + n(v.FG3A); return [["Rim", n(v.AtRimFGA)], ["Short twos", n(v.ShortMidRangeFGA)], ["Long twos", n(v.LongMidRangeFGA)], ["Threes", n(v.FG3A)]].map(([x, y]) => ({ x: String(x), y: t ? (Number(y) / t) * 100 : 0 })); };
    const now = rows[rows.length - 1], was = rows[rows.length - 2];
    return { form: "rows", title: `Where ${last}'s shots come from`, name: short(now.s), pts: zone(now.v).map((p) => ({ ...p, hi: true })), other: { name: short(was.s), pts: zone(was.v) }, unit: "%", dec: 0, ...base };
  }
  if (DEF.test(question)) {
    const lg = new Map((await qs(`SELECT season, ${SUMS} FROM stat_latest WHERE ${PBP} AND season IN (SELECT value FROM json_each(?)) GROUP BY season`, [JSON.stringify(rows.map((r) => r.s))])).map((r) => [String(r.season), (n(r.OpponentPoints) / n(r.DefPoss)) * 100])); // the same count on both sides: every possession is in here once per player on the floor
    const ok = rows.filter((r) => n(r.v.DefPoss) > 0 && lg.has(r.s));
    return ok.length < 2 ? null : { form: "line", title: `Points allowed per 100 possessions with ${last} on the court`, name: `With ${last}`, pts: ok.map((r) => ({ x: short(r.s), y: (n(r.v.OpponentPoints) / n(r.v.DefPoss)) * 100 })), other: { name: "League average", pts: ok.map((r) => ({ x: short(r.s), y: lg.get(r.s)! })) }, unit: "", dec: 0, note: "Lower is better. His teammates shape this number too.", ...base };
  }
  if (THREE.test(question)) return { form, title: `${last}'s three-point percentage by season`, pts: rows.filter((r) => n(r.v.FG3A) > 0).map((r) => ({ x: short(r.s), y: (n(r.v.FG3M) / n(r.v.FG3A)) * 100 })), unit: "%", dec: 0, ...base };
  const had = rows.filter((r) => n(r.v.OffPoss) > 0), mins = (r: (typeof rows)[number]) => Math.round(n(r.v.Minutes) / n(r.v.GamesPlayed)); if (had.length < 2) return null;
  const [was, is] = had.slice(-2).map(mins);
  return { form, title: `${last}'s points per 75 possessions by season`, pts: had.map((r) => ({ x: short(r.s), y: (PER * n(r.v.Points)) / n(r.v.OffPoss) })), unit: "", dec: 0, note: is ? `He plays ${is} minutes a game this season${was && was !== is ? `, ${was} the season before` : ""}.` : undefined, ...base };
}

/** What two teams are compared on, in this order. The end he asks about goes first. */
const VERSUS: [what: string, k: keyof TeamNums][] = [["Point margin", "net"], ["Offense", "off"], ["Defense", "def"], ["Turnovers", "tov"], ["Rebounding", "reb"]];
/** Two or three teams (four names don't fit a phone): where each stands among all 30, the same places as on their own pages. */
async function teamPlaces(question: string, teams: string[], qs: Qs): Promise<Chart | null> {
  if (teams.length > 3) return null;
  const rows = await qs("SELECT t.name, l.split, l.vals FROM stat_latest l JOIN teams t ON t.team_id=l.entity_id WHERE l.source='pbpstats' AND l.dataset='team_totals' AND l.phase='regular' AND l.split IN ('team','opponent') AND l.entity_kind='team' AND l.season=(SELECT MAX(season) FROM stat_latest WHERE source='pbpstats' AND dataset='team_totals')");
  const own = new Map<string, Counts>(), opp = new Map<string, Counts>(); for (const r of rows) (r.split === "opponent" ? opp : own).set(String(r.name), JSON.parse(r.vals));
  const all = new Map([...own].map(([name, v]) => [name, teamNumbers(v, opp.get(name) ?? {})])); if (all.size < 25 || !teams.every((t) => all.has(t))) return null;
  const list = [...all.values()], full = (k: keyof TeamNums) => list.every((n) => Number.isFinite(n[k])), first = DEF.test(question) ? "def" : OFF.test(question) ? "off" : null;
  const at = await asOf(qs, "pbpstats", "team_totals"), names = teams.map((t) => nick({ short: /Trail Blazers$/.test(t) ? "Trail Blazers" : t.split(" ").pop()! }));
  return { form: "places", title: `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}, place by place`, sub: `Out of ${all.size} teams, this season through ${niceDate(at)}. #1 is best.`, pts: [], unit: "", dec: 0, source: "PBPStats", as_of: at,
    places: { teams: names, of: all.size, rows: VERSUS.filter(([, k]) => full(k)).sort((a, b) => +(b[1] === first) - +(a[1] === first)).map(([what, k]) => ({ what, places: teams.map((t) => placeOf(list, all.get(t)!, k)) })) } };
}

async function teamChart(question: string, teams: string[], qs: Qs, qk: Qs | null): Promise<Chart | null> {
  if (teams.length > 1) return teamPlaces(question, teams, qs);
  const def = DEF.test(question), off = !def && OFF.test(question);
  const rows = await qs("SELECT t.name, t.abbr, t.espn_id, l.vals FROM stat_latest l JOIN teams t ON t.team_id=l.entity_id WHERE l.source='pbpstats' AND l.dataset='team_totals' AND l.phase='regular' AND l.split='team' AND l.entity_kind='team' AND l.season=(SELECT MAX(season) FROM stat_latest WHERE source='pbpstats' AND dataset='team_totals')");
  const all = rows.map((r) => { const v = JSON.parse(r.vals), o = (n(v.Points) / n(v.OffPoss)) * 100, d = (n(v.OpponentPoints) / n(v.DefPoss)) * 100; return { x: String(r.abbr), name: nick({ short: /Trail Blazers$/.test(r.name) ? "Trail Blazers" : String(r.name).split(" ").pop()! }), y: def ? d : off ? o : o - d, hi: teams.includes(r.name) }; }).filter((p) => Number.isFinite(p.y)).sort((a, b) => (def ? a.y - b.y : b.y - a.y));
  if (all.length < 25 || !all.some((p) => p.hi)) return null;
  const pts = all.map((p, i) => ({ ...p, label: p.hi ? `${p.x}, ${ordinal(i + 1)}` : undefined })), at = await asOf(qs, "pbpstats", "team_totals");
  const mine = pts.filter((p) => p.hi), what = def ? "defense" : off ? "offense" : "point margin", label = def ? "Points allowed per 100 possessions" : off ? "Points scored per 100 possessions" : "Point margin per 100 possessions";
  return { form: "cols", title: `${mine[0].name} ${what}: ${ordinal(pts.indexOf(mine[0]) + 1)} of ${pts.length}`, sub: `${label}, this season through ${niceDate(at)}. ${def ? "Lower" : "Higher"} is better.`, pts, unit: "", dec: 0, source: "PBPStats", as_of: at, color: qk ? await teamColor(qk, String(rows.find((r) => r.name === teams[0])?.espn_id ?? "")) : null };
}

/** The players a numbered list in an answer ranks, in its order. null when a line isn't one player: then it isn't a ranking of players. */
export function rankedIn(answer: string, names: string[]): string[] | null {
  const heads = [...answer.matchAll(/^\s*(?:#+\s*)?(?:\*\*)?\d{1,2}[.)]\s*(?:\*\*)?([^:\n]{3,80})/gm)].map((m) => ` ${fold(m[1]).replace(/[^a-z0-9]+/g, " ")} `), known = names.map((n) => [n, ` ${fold(n).replace(/[^a-z0-9]+/g, " ").trim()} `] as const), out: string[] = [];
  if ((answer.match(/^\s*(?:#+\s*)?(?:\*\*)?1[.)]\s/gm) ?? []).length > 1) return null; // two lists (now, and in the future) are two different questions
  for (const h of heads) { const who = known.filter(([, k]) => h.includes(k)); if (who.length !== 1) return null; if (!out.includes(who[0][0])) out.push(who[0][0]); }
  return out;
}
/**
 * Under a ranking of players: EPM for exactly the players the answer ranks, so it can only be picked once the answer is written. It used to be the league's twelve best whatever was asked:
 * "Who is best sophomore" got Wembanyama, Curry and one sophomore (Dec 29 2026). The numbers are those of Best players on the Stats tab (`readPeople`), regular minutes included: Kawhi Leonard stood eighth after 52 minutes.
 * One player without the minutes is named under the chart; with more, or fewer than three to compare, there is none.
 */
export function rankedChart(question: string, plan: Plan, answer: string, people: Pick<People, "players" | "best" | "asOf" | "of"> | null): Chart | null {
  if (!people || plan.kind !== "rank" || !["players", "rookies"].includes(plan.rank_pool ?? "") || plan.rank_by === "worst" || plan.days > 0 || LOOKS_BACK.test(question)) return null; // EPM is this season's, so it says nothing about two weeks or a career
  if ([DEF, OFF, THREE, ONE_SKILL].some((r) => r.test(question))) return null;
  const who = rankedIn(answer, people.players.map((p) => p[1])); if (!who || who.length > 12) return null;
  const has = new Map(people.best.map((b) => [b.name, b])), none = who.filter((w) => !has.has(w)), pts = who.filter((w) => has.has(w)).map((w) => ({ x: w, y: has.get(w)!.epm[0], at: has.get(w)!.place[0], hi: true })).sort((a, b) => b.y - a.y);
  if (pts.length < 3 || none.length > 1) return null;
  return { form: "rows", under: true, title: `Their overall rank among ${people.of} players`, pts, unit: "", dec: 1, note: `${none.length ? `${none[0]} has played too few minutes this season. ` : ""}The small number is his EPM: points he adds over a whole game. It’s one way to rate players, so its order can differ from the answer’s.`, source: "Dunks & Threes", as_of: people.asOf };
}
const ordinal = (i: number) => `${i}${i % 100 > 10 && i % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][i % 10] ?? "th"}`;

/** What the chart shows, for the writer, so the words never contradict it ("no past seasons to compare" above a ten-season chart did happen). */
export function chartNote(c: Chart): { title: string; text: string } {
  const f = (p: Point) => `${p.x} ${p.at ? `#${p.at}, EPM ` : ""}${p.y.toFixed(c.dec)}${c.unit}`, hi = c.pts.filter((p) => p.hi && p.label);
  const main = c.places ? c.places.rows.map((r) => `${r.what}: ${r.places.map((p, i) => `${c.places!.teams[i]} ${ordinal(p)}`).join(", ")}`).join("; ") : c.shots ? shotsSaid(c.shots) : hi.length ? hi.map((p) => `${p.label}: ${p.y.toFixed(1)}${c.unit}`).join("; ") : c.pts.map(f).join(", ");
  return { title: "Chart shown under your answer", text: `${c.title}. ${c.trend ? `${c.sub} A dot for each game and a line for the average of the last ${TREND_OVER}. ` : ""}${c.name ? `${c.name}: ` : ""}${main}.${c.other ? ` ${c.other.name}: ${c.other.pts.map(f).join(", ")}.` : ""}${c.note ? ` ${c.note}` : ""} Source: ${c.source}. The reader sees it, so use what it shows if it matters, don't list its numbers, and never say this comparison is missing.` };
}

// ---------- drawing ----------
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const niceDate = (d: string | null) => (d ? new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : null);
/** The house trend chart, under a title that says what happened. */
const house = (title: string, sub: string, t: Trend, foot: string) => `<figure class="ch hc"><figcaption>${esc(title)}</figcaption><p class="chs">${esc(sub)}</p>${trendChart(t, true)}${foot ? `<div class="chn">${esc(foot)}</div>` : ""}</figure>`;
/** Plain SVG. Colors come from the page: --acc for the subject, --mut for everything else. */
export function chartSvg(c: Chart): string {
  if (/^EPM leaders:/.test(c.title)) return ""; // answers saved before Dec 30 2026: the league's best, whoever the answer was about
  const through = niceDate(c.as_of), credit = `${c.source}${through && c.form === "line" ? `, through ${through}` : ""}.`;
  if (c.shots) return `<figure class="ch hc"><figcaption>${esc(c.title)}</figcaption><p class="chs">${shotNote(c.sub ?? "")}</p>${shotChart(c.shots)}<div class="chn">${esc(credit)}</div></figure>`;
  if (c.places) return `<figure class="ch hc"><figcaption>${esc(c.title)}</figcaption><p class="chs">${esc(c.sub ?? "")}</p><table class="vs${c.places.teams.length > 2 ? " v3" : ""}"><tr><td></td>${c.places.teams.map((t) => `<th scope="col">${esc(t)}</th>`).join("")}</tr>${c.places.rows.map((r) => `<tr><th scope="row">${esc(r.what)}</th>${r.places.map((p) => `<td>${placeMark(p, c.places!.of)}</td>`).join("")}</tr>`).join("")}</table><div class="chn">${esc(credit)}</div></figure>`;
  if (c.trend) return house(c.title, c.sub ?? "", c.trend, `${c.note ? `${c.note} ` : ""}${credit}`);
  if (c.form === "line" && c.pts.length > 1) return house(c.title, `20${c.pts[0].x} to 20${c.pts[c.pts.length - 1].x}.`, { seasons: true, pts: c.pts.map((p) => ({ at: p.x, n: p.y })), pct: c.unit === "%", dec: c.dec, span: c.dec ? 4 : c.unit === "%" ? 10 : 12, color: c.color, label: c.title, ref: c.other ? { name: "league", v: c.other.pts.map((p) => p.y) } : null }, `${c.note ? `${c.note} ` : ""}${credit}`);
  // one team against the rest: the house drawing, for answers saved before it too. Two teams in an answer saved before Dec 29 2026 are still columns
  if (c.form === "cols" && c.pts.length > 25 && c.pts.filter((p) => p.hi).length === 1) { const name = (p: Point) => p.name ?? p.x, me = c.pts.find((p) => p.hi)!;
    return `<figure class="ch hc"><figcaption>${esc(c.title)}</figcaption><p class="chs">${esc(c.sub ?? `${(me.label ?? me.x)} of ${c.pts.length}, this season${through ? ` through ${through}` : ""}.${/Lower is better/.test(c.note ?? "") ? " Lower is better." : ""}`)}</p>${leagueStrip({ rows: c.pts.map((p) => [name(p), p.y]), me: name(me), color: c.color, signed: c.pts.some((p) => p.y < 0), label: c.title })}<div class="chn">${esc(credit)}</div></figure>`; }
  const f = (y: number, sign = false) => `${sign && Number(y.toFixed(c.dec)) > 0 ? "+" : ""}${y.toFixed(c.dec).replace(/^-(0(\.0+)?)$/, "$1")}${c.unit}`, bars = c.form === "rows", W = bars ? 350 : 420, A = "var(--acc,#b5541c)", M = "var(--mut,#75695a)";
  const t = (x: number, y: number, s: string, o = "") => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${bars ? 14 : 12}" fill="${M}" ${o}>${esc(s)}</text>`;
  let H = 170, g = "";
  if (c.form === "rows") {
    const pad = Math.min(175, Math.round(Math.max(...c.pts.map((p) => p.x.length)) * 7.6) + 12), rh = c.other ? 44 : 30, /* names as large as the text around them */ max = Math.max(...c.pts.map((p) => p.y), ...(c.other?.pts.map((p) => p.y) ?? []), 1e-9), w = (y: number) => Math.max(1, (Math.max(0, y) / max) * (W - pad - (c.pts.some((p) => p.at) ? 88 : 44))); H = c.pts.length * rh + 4;
    c.pts.forEach((p, i) => {
      const y = i * rh + 4, o = c.other?.pts[i]; g += t(pad - 8, y + (o ? 21 : 13), p.x, 'text-anchor="end"');
      g += `<rect x="${pad}" y="${y}" width="${w(p.y).toFixed(1)}" height="15" rx="2" fill="${A}"/>${p.at ? `<text x="${(pad + w(p.y) + 5).toFixed(1)}" y="${y + 12}" font-size="14" fill="${M}"><tspan font-weight="700" style="fill:var(--fg)">#${p.at}</tspan><tspan dx="6">${f(p.y, true)}</tspan></text>` : t(pad + w(p.y) + 5, y + 12, f(p.y), 'font-weight="600"')}`;
      if (o) g += `<rect x="${pad}" y="${y + 17}" width="${w(o.y).toFixed(1)}" height="13" rx="2" fill="${M}" opacity=".4"/>${t(pad + w(o.y) + 5, y + 28, f(o.y))}`;
    });
  } else if (c.form === "cols") {
    const lo = Math.min(0, ...c.pts.map((p) => p.y)), hi = Math.max(0, ...c.pts.map((p) => p.y)), top = 30, bot = c.pts.length > 12 ? 24 : 26, Y = (v: number) => top + ((hi - v) / (hi - lo || 1)) * (H - top - bot), step = W / c.pts.length, bw = Math.min(46, step * 0.72), many = c.pts.length > 12;
    const neigh = (i: number, low = false) => { const ys = c.pts.slice(Math.max(0, i - 5), i + 6).map((p) => p.y); return low ? Math.min(0, ...ys) : Math.max(0, ...ys); }; // the label is about ten bars wide
    c.pts.forEach((p, i) => {
      const x = i * step + step / 2, a = Y(Math.max(0, p.y)), b = Y(Math.min(0, p.y)), on = p.hi || !many; g += `<rect x="${(x - bw / 2).toFixed(1)}" y="${a.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, b - a).toFixed(1)}" rx="1.5" fill="${on ? A : M}"${on ? "" : ' opacity=".35"'}/>`;
      if (!many) g += t(x, a - 5, f(p.y), 'text-anchor="middle" font-weight="600"') + t(x, H - 8, p.x, 'text-anchor="middle"');
      else if (p.hi) { const s = `${p.label ?? p.x}: ${f(p.y, true)}`, anc = x < 70 ? "start" : x > W - 70 ? "end" : "middle"; g += t(anc === "start" ? x - bw / 2 : anc === "end" ? x + bw / 2 : x, p.y >= 0 ? Math.min(a, Y(neigh(i))) - 6 : Math.min(H - 8, Math.max(b, Y(neigh(i, true))) + 15), s, `text-anchor="${anc}" font-weight="700" style="fill:${A}"`); }
    });
    if (lo < 0) g += `<line x1="0" x2="${W}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" stroke="${M}" stroke-width="1" opacity=".6"/>`;
  }
  const key = c.other && c.name ? `<div class="chk"><span style="color:${A}">■</span> ${esc(c.name)} &nbsp; <span style="opacity:.6">■</span> ${esc(c.other.name)}</div>` : "";
  const d = niceDate(c.as_of), alt = `${c.title}: ${c.pts.map((p) => `${p.x} ${p.at ? `#${p.at}, ` : ""}${f(p.y)}`).join(", ")}`;
  return `<figure class="ch"><figcaption>${esc(c.title)}</figcaption>${key}<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(alt)}">${g}</svg><div class="chn">${c.note ? `${esc(c.note)} ` : ""}${esc(c.source)}${d ? `, through ${d}` : ""}.</div></figure>`;
}
export const CHART_CSS = `${STRIP_CSS}${TREND_CSS}${SHOT_CSS}${MARK_CSS}${TOUCH_CSS}.vs{width:100%;border-collapse:collapse;font-size:16px}.vs th,.vs td{border:0;font-size:16px;padding:7px 0;background:none;text-align:center;font-weight:400;color:var(--fg)}.vs tr:first-child th{font-weight:600}.v3 tr:first-child th{font-size:14px}.vs th[scope=row]{text-align:left}.vs tr+tr{border-top:1px solid var(--line)}.ch.hc{max-width:560px}.hc .chn{font-size:14px}.ch.hc figcaption{font-size:18px;font-weight:700;line-height:1.2;letter-spacing:-.015em;margin:0;text-wrap:balance}.chs{color:var(--mut);font-size:16px;line-height:1.4;margin:4px 0 10px}.ch{margin:18px 0 6px;max-width:460px}.ch figcaption{font-weight:650;font-size:16px;margin-bottom:6px}.ch>svg{display:block;width:100%;height:auto;overflow:visible;font-family:inherit}.chk,.chn{font-size:14px;color:var(--mut,#75695a)}.chk{margin-bottom:6px}.chn{margin-top:6px}`;
/** A chart as an answer shows it. One that is made from the finished list ("rk") stands under that list, every other one right after the short answer (src/chatui.ts). */
export const answerChart = (c: Chart): string => (c.under ? `<div class="rk">${chartSvg(c)}</div>` : chartSvg(c));
