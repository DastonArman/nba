/**
 * "What to watch in the 2nd half", on the Game tab under the two graphs, at halftime only: who has been quiet, and who already has three fouls.
 * His pick "1. What to watch next" (Dec 31 2026), over a color tile a team and over the two quarters in rows: the only one that says what the page doesn't say already.
 * Rules, never a model; three rows at most (`MOST`: one or two quiet men, then a row a team for fouls), EVERY MAN IN ONE ROW ONLY (a quiet man's fouls stand on his line), no foul rows in a blowout (`BLOWOUT`: a lead of 20 at the half was won 49 times of 51), and no section when nobody qualifies (about 1 halftime in 6, and a few more since blowouts have no foul rows). It leaves when the 3rd quarter starts.
 *
 * Counted on all 493 games saved by Dec 30 2026 (points and fouls at the half from the plays, against each man's season so far):
 *  - quiet (`QUIET`: usually 6.5 or more by the half, and at least 5.7 behind that, the gap `farBelow` uses): 324 men in half of the games. They scored 10.1 in the second half and
 *    usually score 10.1 in one: a quiet half says nothing about the next one, which is what the card tells.
 *  - fouls (three or more, for a starter or a man who plays 20 minutes): 524 men. They played 1.4 minutes fewer than usual, 31% reached five fouls and 7% fouled out.
 * No row on how often a lead like this holds: the win chance right above says it. A man in the reasons under it has said his part there, and a foul row here isn't repeated there.
 */
import type { LiveGame, PlayerLine } from "./live";
import { besideUsual, usualBy } from "./livewhy";
import type { GameMen } from "./gamemen";
import { goFace, pageButtons } from "./nametap";
import { duo, hasPoster, poster } from "./playerart";
import { nick } from "./rows";
import { esc, opens, typo } from "./ui";

const MOST = 3, QUIET = { usual: 6.5, gap: 8 * Math.sqrt(0.5) }, FOULS = 3, REGULAR = 20, BLOWOUT = 20;
export const atHalf = (g: Pick<LiveGame, "state" | "period" | "clock">) => g.state === "in" && g.period === 2 && /^0*:?0*(\.0+)?$/.test(g.clock);

type Quiet = { kind: "quiet"; men: [PlayerLine]; gap: number; /** he is in foul trouble too */ fouls: boolean };
type Fouls = { kind: "fouls"; /** who plays most first */ men: PlayerLine[]; /** he stands alone here and has been quiet too */ quiet?: boolean };
export function watchFor(g: LiveGame, men: GameMen): (Quiet | Fouls)[] {
  if (!atHalf(g)) return [];
  const mpg = (p: PlayerLine) => men[p.id]?.mpg ?? 0, start = new Set(g.rot?.rows.filter((r) => r.start).map((r) => r.id)), told = new Set((g.why?.rows ?? []).filter((r) => !r.of && r.tag !== "Fouls").map((r) => r.key.split(":")[1]));
  const second = (p: PlayerLine) => !g.rot || !!g.rot.rows.find((r) => r.id === p.id)?.st.some(([, to]) => to > 720); // a man who never came back in the 2nd quarter may be hurt, not quiet
  const foul = (p: PlayerLine) => Math.abs(g.home.score - g.away.score) < BLOWOUT && p.pf >= FOULS && (start.has(p.id) || mpg(p) >= REGULAR);
  const quiet = g.players.flatMap((p): Quiet[] => {
    const m = men[p.id], u = m && m.gp >= 5 ? usualBy(m.avg, 0.5) : 0, gap = u - p.pts;
    return u >= QUIET.usual && gap >= QUIET.gap && p.min >= 8 && second(p) && !told.has(p.id) ? [{ kind: "quiet", men: [p], gap, fouls: foul(p) }] : [];
  }).sort((a, b) => +b.fouls - +a.fouls || b.gap - a.gap);
  const some = (k: number) => { // the first k quiet men, then a row a team for everyone else in foul trouble
    const first = quiet.slice(0, k), said = new Set(first.map((q) => q.men[0].id));
    return [...first, ...(["away", "home"] as const).flatMap((s): Fouls[] => { const f = g.players.filter((p) => p.side === s && foul(p) && !said.has(p.id)).sort((a, b) => mpg(b) - mpg(a)); return f.length ? [{ kind: "fouls", men: f, quiet: f.length === 1 && quiet.some((q) => q.men[0].id === f[0]!.id) }] : []; })
      .sort((a, b) => b.men.reduce((t, p) => t + mpg(p), 0) - a.men.reduce((t, p) => t + mpg(p), 0))];
  }, two = some(2); return two.length <= MOST ? two : some(1);
}
/** Whose foul trouble it says, so the reasons leave him out. */
export const foulsSaid = (g: LiveGame, men: GameMen) => new Set(watchFor(g, men).flatMap((x) => (x.kind === "fouls" || x.fouls ? x.men.map((p) => p.id) : [])));

const list = (n: string[]) => (n.length > 1 ? `${n.slice(0, -1).join(", ")} and ${n.at(-1)}` : n[0] ?? ""), cap = (s: string) => s[0]!.toUpperCase() + s.slice(1), some = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
export function halftime(g: LiveGame, men: GameMen): string {
  const rows = watchFor(g, men); if (!rows.length) return "";
  const pid = (p: PlayerLine) => men[p.id]?.pid ?? null, face = (p: PlayerLine) => goFace(pid(p), poster({ pid: pid(p), team: g[p.side].id }, 48, true, true)), min = (p: PlayerLine) => Math.round(men[p.id]?.mpg ?? 0);
  return `<div class="sec">What to watch in the 2nd half</div>${rows.map((r) => {
    const p = r.men[0]!; let say: string, under: string, num: string, unit: string, card: string, pic = face(p);
    if (r.kind === "quiet") {
      say = p.pts ? `${p.name} has been quiet` : `${p.name} hasn't scored`; under = r.fouls ? `${cap(besideUsual(men[p.id]!.avg, 0.5, false))}. Also has ${p.pf} fouls` : cap(besideUsual(men[p.id]!.avg, 0.5, false, " points")); num = String(p.pts); unit = p.pts === 1 ? "point" : "points";
      card = `<p>He has ${some(p.pts, "point")} on ${p.fgm} of ${p.fga} shooting in ${some(p.min, "minute")}. He averages ${Math.round(men[p.id]!.avg)} points a game.${r.fouls ? ` He also has ${p.pf} fouls: a sixth ends his night.` : ""}</p><p>Players this far behind at the half have still scored their usual in the second this season.</p>`;
    } else {
      const two = r.men.slice(0, 2), n = r.men.map((x) => x.pf), lo = Math.min(...n), hi = Math.max(...n), many = r.men.length > 1;
      say = many ? `${nick(g[p.side])} are in foul trouble` : `${p.name} is in foul trouble`; under = many ? list([...two.map((x) => x.name), ...(r.men.length > 2 ? [`${r.men.length - 2} more`] : [])]) : r.quiet ? `${p.pts ? `Only ${some(p.pts, "point")}` : "No points"}, ${besideUsual(men[p.id]!.avg, 0.5, false)}` : min(p) ? `Usually plays ${min(p)} minutes a game` : "";
      num = lo === hi ? String(lo) : `${lo} or ${hi}`; unit = many ? "fouls each" : "fouls";
      card = `<p>${r.men.map((x) => `${esc(x.name)} has ${x.pf} fouls${min(x) ? ` and usually plays ${min(x)} minutes a game` : ""}.`).join(" ")}</p><p>A sixth foul ends a player’s night. Of the regulars with 3 or more at the half this season, about 1 in 3 got to 5 and 1 in 14 fouled out.</p>`;
      if (many && two.every((x) => hasPoster(pid(x)))) pic = duo(pid(two[0]!), pid(two[1]!), g[p.side].id, goFace);
    }
    return opens("hr rr", `${pic}<span><b>${typo(say)}</b>${under ? `<small>${typo(under)}</small>` : ""}</span><strong>${esc(num)}<small>${unit}</small></strong>`, typo(say), card + pageButtons(r.men));
  }).join("")}`;
}
