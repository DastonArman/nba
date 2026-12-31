/**
 * How a team plays, in plain words: what kind of team it is, the habits that set it apart at both ends, and how two teams' styles meet before a game. Rules only, never a model, $0.
 * His picks, Dec 31 2026 (all by tap): the 30 teams by kind, "How they play" as a part of its own on a team's page, up to three rows on the Game tab before tip, both ends of the floor, and the offense rank beside each team.
 * A habit is how often a team does something, never how well: over 493 games the share of threes repeats .95 from odd to even games, points off a pass .90, fast breaks .87, pace .79, free throws .64, and 3P% .09, which is luck.
 * The gap between two teams' styles says nothing about who wins beyond how good the teams are (every correlation within .05 of zero), so no line here ever says who a match-up helps.
 * Numbers come from `teamNumbers`, fast breaks from src/breaks.ts.
 */
import type { TeamNums } from "../stats/src/teamnums";

export type Habit = "rim" | "threes" | "mid" | "ast" | "fast" | "pace" | "oreb" | "tov" | "ftr" | "orim" | "othrees" | "omid" | "oftr" | "otov" | "ooreb" | "blk";
/** One team's habits: `v` = the number, `z` = how far from the average team in standard deviations, `p` = its place with the most first. */
export type Habits = Record<Habit, { v: number; z: number; p: number }>;
export interface Played { abbr: string; n: TeamNums; /** possessions a game */ pace: number; /** fast break points a game */ fast: number }
/** The average team and the two ends of the league, for the card behind a row. */
export interface League { mean: number; most: [abbr: string, v: number]; fewest: [abbr: string, v: number] }
export interface Styles { teams: Record<string, Habits>; league: Record<Habit, League>; /** last night counted */ through: string; /** what experts say about it, and the teams they put in another group (src/stylewhy.ts) */ why?: Record<string, Why>; moved?: Record<string, Moved> }
export interface Why { say: string; who: { name: string; show: string; day: string }[] }
export interface Moved { kind: Kind["key"]; line: string }

/** A habit this far from the average team is worth a row. About 1 team in 6 is, each way. */
const APART = 1;
const twos = (rim: number, threes: number) => 100 - rim - threes;
const READ: Record<Habit, (t: Played) => number> = {
  rim: (t) => t.n.rim, threes: (t) => t.n.threes, mid: (t) => twos(t.n.rim, t.n.threes), ast: (t) => t.n.ast, fast: (t) => t.fast / t.pace, pace: (t) => t.pace, oreb: (t) => t.n.oreb, tov: (t) => t.n.tov, ftr: (t) => t.n.ftr,
  orim: (t) => t.n.orim, othrees: (t) => t.n.othrees, omid: (t) => twos(t.n.orim, t.n.othrees), oftr: (t) => t.n.oftr, otov: (t) => t.n.otov, ooreb: (t) => 100 - t.n.dreb, blk: (t) => t.n.blk };
const OFFENSE: Habit[] = ["rim", "threes", "mid", "ast", "fast", "pace", "oreb", "tov", "ftr"], DEFENSE: Habit[] = ["orim", "othrees", "omid", "oftr", "otov", "ooreb", "blk"];
/** Every team's habits, or null until all 30 have numbers. Fast breaks are placed per possession, as everywhere on the site (src/breaks.ts), and shown per game. */
export function stylesOf(teams: Played[], through = ""): Styles | null {
  if (teams.length !== 30) return null; const out = Object.fromEntries(teams.map((t) => [t.abbr, {} as Habits])), league = {} as Styles["league"], seen = (k: Habit, t: Played) => (k === "fast" ? t.fast : READ[k](t));
  for (const k of [...OFFENSE, ...DEFENSE]) { const v = teams.map(READ[k]), mean = v.reduce((a, x) => a + x, 0) / 30, sd = Math.sqrt(v.reduce((a, x) => a + (x - mean) ** 2, 0) / 30); if (!(sd > 0)) return null;
    teams.forEach((t, i) => { out[t.abbr][k] = { v: seen(k, t), z: (v[i] - mean) / sd, p: 1 + v.filter((x) => x > v[i]).length }; });
    const by = [...teams].sort((a, b) => READ[k](b) - READ[k](a)), end = (t: Played): [string, number] => [t.abbr, seen(k, t)]; league[k] = { mean: teams.reduce((a, t) => a + seen(k, t), 0) / 30, most: end(by[0]), fewest: end(by[29]) };
  }
  return { teams: out, league, through };
}

const r0 = Math.round, nth = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th");
/** "Most threes in the league", "4th fewest threes". */
const placeSaid = (p: number, what: string) => { const top = p <= 15, q = top ? p : 31 - p, w = top ? "most" : "fewest"; return q === 1 ? `${w === "most" ? "Most" : "Fewest"} ${what} in the league` : `${nth(q)} ${w} ${what}`; };
/** For each habit: the title when a team does it a lot and when it rarely does, what is counted, the unit beside the number, and the few words for a list (both ways). */
export const SAY: Record<Habit, [much: string, little: string, what: string, unit: string, muchShort: string, littleShort: string]> = {
  rim: ["They get to the rim", "They rarely get to the rim", "shots at the rim", "of shots", "often at the rim", "rarely at the rim"], threes: ["They shoot lots of threes", "They shoot few threes", "threes", "of shots", "many threes", "few threes"],
  mid: ["They like the midrange", "They skip the midrange", "midrange shots", "of shots", "lots of midrange", "little midrange"], ast: ["They share the ball", "They go one on one", "points off a pass", "of points", "lots of passing", "little passing"],
  fast: ["They score on the break", "They rarely score on the break", "fast break points", "points a game", "many fast breaks", "few fast breaks"], pace: ["They speed the game up", "They slow the game down", "possessions a game", "possessions", "fast pace", "slow pace"],
  oreb: ["They chase their misses", "They rarely get second chances", "second chances", "of misses", "many second chances", "few off. rebounds"], tov: ["They lose the ball a lot", "They rarely lose the ball", "turnovers", "of plays", "many turnovers", "few turnovers"],
  ftr: ["They get to the line", "They rarely get to the line", "per 100 shots", "free throws", "often at the line", "rarely at the line"],
  orim: ["They let teams get to the rim", "They keep teams from the rim", "rim shots allowed", "of shots", "", ""], othrees: ["They let teams shoot threes", "They take away the three", "threes allowed", "of shots", "", ""],
  omid: ["They force midrange shots", "They allow few midrange shots", "midrange shots allowed", "of shots", "", ""], oftr: ["They foul a lot", "They rarely foul", "allowed per 100 shots", "free throws", "", ""],
  otov: ["They force turnovers", "They force few turnovers", "turnovers forced", "of plays", "", ""], ooreb: ["They give up second chances", "They allow few second chances", "second chances allowed", "of misses", "", ""], blk: ["They block shots", "They block few shots", "blocks", "of twos", "", ""] };
/** These are counts; the rest are shares. */
const COUNT = new Set<Habit>(["fast", "pace", "ftr", "oftr"]);
export const numOf = (k: Habit, v: number) => `${r0(v)}${COUNT.has(k) ? "" : "%"}`;
export interface StyleRow { k: Habit; title: string; under: string; num: string; unit: string }
const rowOf = (h: Habits, k: Habit): StyleRow => { const x = h[k], s = SAY[k]; return { k, title: s[x.z > 0 ? 0 : 1], under: placeSaid(x.p, s[2]), num: numOf(k, x.v), unit: s[3] }; };
/** Where shots come from adds up to 100, so a third row about it repeats the first two. */
const MIX = new Set<Habit>(["rim", "threes", "mid", "orim", "othrees", "omid"]);
function pickRows(h: Habits, of: Habit[], most: number, first?: Habit): StyleRow[] {
  // few midrange shots allowed is only the other side of the rim and the three
  const l = of.filter((k) => k !== first && Math.abs(h[k].z) >= APART && !(k === "omid" && h[k].z < 0)).sort((a, b) => Math.abs(h[b].z) - Math.abs(h[a].z)), got: Habit[] = first ? [first] : [];
  for (const k of l) { if (got.length >= most) break; if (MIX.has(k) && got.filter((x) => MIX.has(x)).length >= 2) continue; if ((k === "fast" && got.includes("pace")) || (k === "pace" && got.includes("fast"))) continue; got.push(k); }
  return got.map((k) => rowOf(h, k));
}
/** "How they play" on a team's page: what kind of team it is first, then what else stands out; up to three rows on offense and two on defense. */
export const playRows = (h: Habits): { offense: StyleRow[]; defense: StyleRow[] } => ({ offense: pickRows(h, OFFENSE, 3, kindOf(h).habit ?? undefined), defense: pickRows(h, DEFENSE, 2) });

/**
 * The kinds of team, in the order of the page. `about` = the gray line under the title (# = the average team's number), `said` = a team's own number in words. "move" holds only teams experts put there. The last one is for a team that is close to average in all of the others:
 * on Dec 30 2026 the Cavs, Pacers and Clippers, whose "biggest" habit was 7th, 10th and 14th in the league.
 */
export const KINDS = [
  { key: "rim", habit: "rim", up: 1, title: "They go to the rim", about: "Layups and dunks. Average team: # of shots", said: "# at the rim" },
  { key: "threes", habit: "threes", up: 1, title: "They shoot threes", about: "Average team: # of shots", said: "# threes" },
  { key: "mid", habit: "mid", up: 1, title: "They shoot midrange", about: "Twos away from the rim. Average team: # of shots", said: "# midrange" },
  { key: "break", habit: "fast", up: 1, title: "They score on the break", about: "Fast breaks. Average team: # points a game", said: "# points a game" },
  { key: "pass", habit: "ast", up: 1, title: "They pass", about: "Points off a teammate’s pass. Average team: #", said: "# off a pass" },
  { key: "solo", habit: "ast", up: -1, title: "They go one on one", about: "Fewer points off a pass. Average team: #", said: "Only # off a pass" },
  { key: "glass", habit: "oreb", up: 1, title: "They chase their misses", about: "Offensive rebounds. Average team: # of misses", said: "# of misses" },
  { key: "slow", habit: "pace", up: -1, title: "They slow it down", about: "Average team: # possessions a game", said: "# possessions" },
  { key: "move", habit: null, up: 1, title: "They keep moving", about: "What experts see. We have no number for it", said: "" },
  { key: "mixed", habit: null, up: 1, title: "No single style", about: "Close to average in most ways", said: "" },
] as const satisfies readonly { key: string; habit: Habit | null; up: 1 | -1; title: string; about: string; said: string }[];
export type Kind = (typeof KINDS)[number];
const MIXED = KINDS[KINDS.length - 1], CLEAR = 0.9;
/** The kind it is furthest from the average team in. */
export function kindOf(h: Habits): Kind { const far = (k: Kind) => (k.habit ? h[k.habit].z * k.up : -9), k = KINDS.reduce<Kind>((a, b) => (far(b) > far(a) ? b : a), MIXED); return far(k) >= CLEAR ? k : MIXED; }
/** Not among the five most in its own habit: here two experts who agree decide the group (his pick "Experts settle weak ones", Dec 31 2026). */
const STRONG = 5;
export const weak = (h: Habits): boolean => { const k = kindOf(h); return !k.habit || (k.up > 0 ? h[k.habit].p : 31 - h[k.habit].p) > STRONG; };
/** The group a team is shown in: the experts' where its own numbers are weak, otherwise the rule's. */
export const groupOf = (s: Styles, abbr: string): Kind => KINDS.find((k) => k.key === s.moved?.[abbr]?.kind) ?? kindOf(s.teams[abbr]);
export const aboutKind = (k: Kind, s: Styles): string => (k.habit ? k.about.replace("#", numOf(k.habit, s.league[k.habit].mean)) : k.about);
/** The teams of each kind, the most of it first, the ones experts put there last. */
export const byKind = (s: Styles): [Kind, string[]][] => KINDS.flatMap((k) => { const l = Object.keys(s.teams).filter((a) => groupOf(s, a) === k), h = k.habit, by = (a: string) => (s.moved?.[a] ? 1 : 0); return l.length ? [[k, h ? l.sort((a, b) => by(a) - by(b) || (s.teams[b][h].z - s.teams[a][h].z) * k.up) : l.sort()] as [Kind, string[]]] : []; });
/** What fits beside the face and the rank at 390 px, so every row is the same height. */
const ONE_LINE = 34;
/** A team's gray line in the list: its number, and the next thing on offense that sets it apart and fits, if anything does. */
export function lineOf(h: Habits): string {
  const k = kindOf(h), own = k.habit ? k.said.replace("#", numOf(k.habit, h[k.habit].v)) : "", rest = playRows(h).offense.map((r) => r.k).filter((x) => x !== k.habit).map((x) => SAY[x][h[x].z > 0 ? 4 : 5]);
  const next = rest.find((x) => !own || own.length + x.length + 2 <= ONE_LINE) ?? "", l = own && next ? `${own}, ${next}` : own || next; return l ? l[0].toUpperCase() + l.slice(1) : "Nothing stands out";
}

/** One way two styles meet. `teams` = whose habit it is: both, or the one with the ball. */
export interface Clash { k: Habit; title: string; under: string; teams: string[]; w: number }
const poss = (n: string) => `${n}${n.endsWith("s") ? "’" : "’s"}`;
/** Opposites on offense: each on its own side of average, and this far apart together. */
const SIDE = 0.8, OPPOSITE = 2.5, MOST = 3;
/** A question the page's reasons may ask already (src/gameplan.ts), by habit. */
const ASKED: Partial<Record<Habit, string>> = { threes: "tp", ftr: "ft", oreb: "or", tov: "to" };
/**
 * What to watch for in how two teams play, biggest first. `said` = the kinds of the reasons already on the page, so nothing is there twice. Never who it helps.
 */
export function clashes(a: { nick: string; h: Habits }, b: { nick: string; h: Habits }, said: string[] = []): Clash[] {
  const out: Clash[] = [], taken = new Set(said.map((k) => k.slice(0, 2)));
  const apart = (k: Habit, title: (hi: string, lo: string) => string, under: (hi: string, x: string, lo: string, y: string) => string) => { const [hi, lo] = a.h[k].z > b.h[k].z ? [a, b] : [b, a], gap = hi.h[k].z - lo.h[k].z; if (hi.h[k].z >= SIDE && lo.h[k].z <= -SIDE && gap >= OPPOSITE && !taken.has(ASKED[k] ?? "-")) out.push({ k, title: title(hi.nick, lo.nick), under: under(hi.nick, numOf(k, hi.h[k].v), lo.nick, numOf(k, lo.h[k].v)), teams: [hi.nick, lo.nick], w: gap }); };
  apart("ast", () => "Passing against one on one", (h, x, l, y) => `${x} of the ${poss(h)} points come off a pass, ${y} of the ${poss(l)}`);
  apart("pace", (h, l) => `${h} speed it up, ${l} slow it down`, (h, x, l, y) => `${x} possessions a game against ${y}`);
  apart("threes", (h) => `${h} shoot far more threes`, (h, x, l, y) => `${x} of the ${poss(h)} shots are threes, ${y} of the ${poss(l)}`);
  apart("rim", (h) => `${h} go to the rim far more`, (h, x, l, y) => `${x} of the ${poss(h)} shots are there, ${y} of the ${poss(l)}`);
  apart("fast", (h) => `${h} run far more`, (h, x, l, y) => `${x} fast break points a game against ${y}`);
  const meet = (k: Habit, d: Habit, more: (o: string, x: string) => string, moreUnder: (n: string, o: string, p: string) => string, less?: (o: string, x: string) => string, lessUnder = moreUnder) => { for (const [me, it] of [[a, b], [b, a]]) { const x = me.h[k], y = it.h[d], q = y.p <= 15 ? `${y.p === 1 ? "" : `${nth(y.p)} `}most` : `${y.p === 30 ? "" : `${nth(31 - y.p)} `}fewest`; if (x.z < APART || Math.abs(y.z) < APART || taken.has(ASKED[k] ?? "-")) continue; const w = (x.z + Math.abs(y.z)) * 0.9; if (y.z > 0) out.push({ k, title: more(me.nick, it.nick), under: moreUnder(numOf(k, x.v), it.nick, q), teams: [me.nick], w }); else if (less) out.push({ k, title: less(me.nick, it.nick), under: lessUnder(numOf(k, x.v), it.nick, q), teams: [me.nick, it.nick], w }); } };
  meet("threes", "othrees", (o) => `Expect plenty of ${o} threes`, (n, o, p) => `${n} of their shots, and the ${o} allow the ${p}`, (o, x) => `${o} shoot threes, ${x} take them away`);
  meet("rim", "orim", (o) => `Expect the ${o} at the rim a lot`, (n, o, p) => `${n} of their shots, and the ${o} allow the ${p} there`, (o, x) => `${o} go to the rim, ${x} guard it`);
  meet("ftr", "oftr", (o) => `Expect plenty of ${o} free throws`, (n, o, p) => `${n} per 100 shots, and the ${o} allow the ${p}`, (o, x) => `${o} get to the line, ${x} rarely foul`);
  meet("oreb", "ooreb", (o) => `Expect second chances for the ${o}`, (n, o, p) => `They get ${n} of their misses, and the ${o} allow the ${p}`);
  const got: Clash[] = []; for (const c of out.sort((x, y) => y.w - x.w)) { if (got.length >= MOST) break; if (got.some((g) => g.k === c.k || (MIX.has(g.k) && MIX.has(c.k)) || (/pace|fast/.test(g.k) && /pace|fast/.test(c.k)))) continue; got.push(c); }
  return got;
}

/** What a row counts, for its card. */
const COUNTED: Record<Habit, string> = {
  rim: "The share of their shots that are layups, dunks and other shots right at the basket.", threes: "The share of their shots that are threes.", mid: "The share of their shots that are twos away from the basket.", ast: "The share of their points from made shots that came straight off a teammate’s pass. Free throws are left out.",
  fast: "Points scored on the run, before the defense is set. The place counts how many possessions they play.", pace: "How many times a game they have the ball. More means a faster game.", oreb: "The share of their own misses they get back.", tov: "The share of their plays that end in a turnover.", ftr: "Free throws for every 100 shots they take.",
  orim: "The share of opponents’ shots that come right at the basket.", othrees: "The share of opponents’ shots that are threes.", omid: "The share of opponents’ shots that are twos away from the basket.", oftr: "Free throws for every 100 shots opponents take.", otov: "The share of opponents’ plays that end in a turnover.", ooreb: "The share of opponents’ misses that opponents get back.", blk: "The share of opponents’ twos they block." };
/** The card behind a row: what it counts, the average team and both ends of the league. */
export const cardOf = (k: Habit, s: Styles, nickOf: (abbr: string) => string): string[] => { const l = s.league[k], n = (v: number) => numOf(k, v); return [COUNTED[k], `Average team: ${n(l.mean)}. Most: ${nickOf(l.most[0])}, ${n(l.most[1])}. Fewest: ${nickOf(l.fewest[0])}, ${n(l.fewest[1])}.`]; };
