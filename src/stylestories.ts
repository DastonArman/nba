/**
 * What the thirty styles come to: the team that plays least like anyone else, then four that lead or trail the league in one habit. On top of /stats/styles (Daston's pick "1. Poster and faces", Dec 31 2026).
 * Rules, never a model, from the habits themselves (src/styles.ts). Every number stands beside the average team's, because hardly anyone knows whether 22% at the rim is a lot. A habit is how often, never how well.
 */
import { teamHref } from "./links";
import { numOf, SAY, type Habit, type Styles } from "./styles";
import { ord } from "./rankings";
import type { Side } from "./stylespage";
import type { TopStory } from "./topstories";

/** What the number counts, in a sentence. */
const COUNTS: Record<Habit, string> = {
  rim: "# of their shots are at the rim", threes: "# of their shots are threes", mid: "# of their shots are midrange", ast: "# of their points come off a pass", fast: "# fast break points a game", pace: "# possessions a game", oreb: "They get back # of their misses", tov: "# of their plays end in a turnover", ftr: "# free throws for every 100 shots",
  orim: "# of shots against them are at the rim", othrees: "# of shots against them are threes", omid: "# of shots against them are midrange", oftr: "They allow # free throws for every 100 shots", otov: "# of plays against them end in a turnover", ooreb: "Opponents get back # of their misses", blk: "They block # of twos" };
/** The same over two numbers on the poster: the average team's and this one's. */
const CAP: Record<Habit, string> = {
  rim: "Share of their shots at the rim", threes: "Share of their shots that are threes", mid: "Share of their shots from midrange", ast: "Share of their points off a pass", fast: "Fast break points a game", pace: "Possessions a game", oreb: "Share of their misses they get back", tov: "Share of their plays that end in a turnover", ftr: "Free throws for every 100 shots",
  orim: "Share of shots against them at the rim", othrees: "Share of shots against them that are threes", omid: "Share of shots against them from midrange", oftr: "Free throws allowed for every 100 shots", otov: "Share of plays against them that end in a turnover", ooreb: "Share of their own misses opponents get back", blk: "Share of twos they block" };
/** Two habits that tell the same thing: once one is told, the other isn't. */
const TWIN: Partial<Record<Habit, Habit[]>> = { fast: ["pace"], pace: ["fast"], rim: ["mid"], mid: ["rim"], omid: ["orim"], orim: ["omid"] };
const ROWS = 4;
export function styleStories(s: Styles, of: Record<string, Side>): TopStory[] {
  type X = { a: string; k: Habit; z: number; v: number; p: number }; const all: X[] = Object.entries(s.teams).filter(([a]) => of[a]).flatMap(([a, h]) => (Object.keys(COUNTS) as Habit[]).map((k) => ({ a, k, ...h[k] })));
  const ends = all.filter((x) => (x.p === 1 || x.p === 30) && !(x.k === "omid" && x.z < 0)).sort((x, y) => Math.abs(y.z) - Math.abs(x.z)); if (!ends.length) return [];
  const verb = (x: X) => SAY[x.k][x.z > 0 ? 0 : 1].replace(/^They /, ""), num = (x: X) => numOf(x.k, x.v), avg = (x: X) => numOf(x.k, s.league[x.k].mean);
  const face = (a: string) => ({ href: teamHref(a), pid: of[a].pid ?? 0, team: of[a].id }), told = new Set<Habit>(), led = new Set<string>(), tell = (x: X) => { told.add(x.k); for (const t of TWIN[x.k] ?? []) told.add(t); led.add(x.a); };
  // the lead: first or last in two things that aren't the same thing, furthest from the average team in both together; without one, simply the furthest
  const twos = [...new Set(ends.map((x) => x.a))].flatMap((a) => { const [x, ...l] = ends.filter((q) => q.a === a), y = l.find((q) => !TWIN[x.k]?.includes(q.k)); return y ? [{ x, y, w: Math.abs(x.z) + Math.abs(y.z) }] : []; }).sort((a, b) => b.w - a.w)[0], x = twos?.x ?? ends[0], y = twos?.y;
  const why = s.why?.[x.a]?.say, end = (q: X) => `${q.p === 1 ? "most" : q.k === "pace" ? "slowest" : "fewest"} in the league`, out: TopStory[] = [];
  const count = (q: X) => { const t = COUNTS[q.k].replace("#", num(q)); return `${t[0].toLowerCase()}${t.slice(1)}`; };
  const line = (q: X) => { const t = COUNTS[q.k].replace("#", num(q)); return `${q.p === 30 && t[0] < ":" && q.k !== "pace" ? "Only " : ""}${t}, the ${q.k === "pace" && q.p === 1 ? "fastest in the league" : end(q)}. Average: ${avg(q)}.`; };
  const off = of[x.a].off, own = (q?: X) => !!q && !/^o(?!reb)|^blk/.test(q.k), rank = off && own(x) && own(y) ? `${off > 15 ? " Still, their" : " Their"} offense ranks ${ord(off)}.` : ""; // how often is not how well
  tell(x); if (y) tell(y);
  out.push({ lesson: "own", ...face(x.a), title: `The ${of[x.a].nick} ${verb(x)}${y ? ` and ${verb(y).replace(/^(let|keep) teams/, "$1 them")}` : ""}`.replace(/( get to the \w+ and) get to /, "$1 "), under: y ? `${line(x)} ${line(y)}` : line(x), nums: { cap: CAP[x.k], rows: [["Average team", avg(x), false], [of[x.a].nick, num(x), true]] }, note: y ? `${x.p === y.p ? `The ${x.p === 1 ? "most" : "fewest"} in the league in both.` : "First or last in the league in both."} Also ${count(y)}. Average: ${avg(y)}.${rank}` : why && why.length <= 130 ? why : `The ${end(x)}.` });
  for (const q of ends) { if (out.length > ROWS) break; if (told.has(q.k) || led.has(q.a)) continue; tell(q); out.push({ lesson: q.k, ...face(q.a), title: `The ${of[q.a].nick} ${verb(q)}`, under: line(q) }); }
  return out;
}
