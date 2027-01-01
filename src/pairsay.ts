/**
 * What the page of two teammates comes to, in one title and a line or two: who changes when the other one sits, and who doesn't (Daston's pick "2. A poster", Dec 31 2026).
 * Rules, never a model. A change is said only when it is bigger than luck (`isReal` in src/pairs.ts), otherwise the page says that they stay about the same: a true answer, and for a quarter of all pairs the only one.
 * Never the gap between two of the four ranks (tested: luck), never "because". Numbers are the whole ones of the table under it.
 */
import { standsAt } from "./pairstories";
import { isReal, shownChange, type Half, type Pair, type Stat } from "./pairs";
import { shortNames } from "./shortnames";
import type { Cuts } from "../stats/src/seasonmarks";

/** Under this many minutes together the page says that it can still change. `STAR`: the share of regulars he scores more than, to be called a star. */
export const FEW = 400, STAR = 96;
export interface Side { half: Half; name: string; /** the stat that tells his part, points unless only another one changes */ stat: "pts" | "ast" | "load"; with: number; without: number; real: boolean }
export interface PairSay { title: string; under: string; /** what the numbers count, over them when only one man has numbers */ cap: string; /** he who changes most first */ sides: [Side, Side]; kind: "one" | "both" | "none" }
const WORD = { pts: "points", ast: "assists", load: "load" } as const;
export function pairSay(p: Pair, cuts: Cuts = {}): PairSay {
  const s = shortNames([p.a.name, p.b.name]);
  const side = (h: Half): Side => { const stat = (["pts", "ast", "load"] as const).find((k) => isReal(h, k as Stat)) ?? "pts"; return { half: h, name: s.get(h.name) ?? h.name, stat, with: Math.round(h.on[stat]), without: Math.round(h.off[stat]), real: isReal(h, stat as Stat) }; };
  const size = (x: Side) => (x.real ? (x.stat === "pts" ? 200 : x.stat === "ast" ? 100 : 0) + Math.abs(shownChange(x.half, x.stat)) : -1), l = [side(p.a), side(p.b)].sort((x, y) => size(y) - size(x)) as [Side, Side], [x, y] = l;
  const min = Math.round(p.cells[0].min / 10) * 10, few = p.cells[0].min < FEW ? ` Only ${min} minutes together, so this can still change.` : "";
  const up = (q: Side) => q.without > q.with, pts = (q: Side) => q.real && q.stat === "pts", P = (q: Side, k: "on" | "off") => Math.round(q.half[k].pts);
  const same = (q: Side) => (P(q, "on") === P(q, "off") ? `${q.name} scores ${P(q, "on")} either way.` : `${q.name} scores about the same, ${P(q, "on")} with ${q === x ? y.name : x.name} and ${P(q, "off")} without.`);
  if (!x.real) return { kind: "none", cap: "", sides: l, title: `Their scoring barely changes without each other`, under: `Points per 75 possessions.${few}` };
  if (pts(x) && pts(y) && up(x) === up(y) && x.without - x.with < 2 * (y.without - y.with)) return { kind: "both", cap: "", sides: l, title: up(x) ? `Both score more without the other` : `Both score less without the other`, under: `Points per 75 possessions.${few}` };
  const star = pts(x) && up(x) && (standsAt(cuts, "pts", x.half.off.pts) ?? 0) >= STAR && (standsAt(cuts, "pts", x.half.on.pts) ?? 100) < STAR;
  const title = x.stat === "pts" ? `${x.name} scores ${star ? "like a star" : up(x) ? "more" : "less"} without ${y.name}` : x.stat === "ast" ? `${x.name} passes ${up(x) ? "more" : "less"} without ${y.name}` : `${x.name} runs ${up(x) ? "more" : "less"} of the offense without ${y.name}`;
  return { kind: "one", sides: l, title, cap: x.stat === "load" ? "Plays he runs, out of every 100" : `${WORD[x.stat][0].toUpperCase()}${WORD[x.stat].slice(1)} per 75 possessions`, under: `${pts(y) ? `${y.name} ${up(y) === up(x) ? "also " : ""}scores ${up(y) ? "more" : "less"} without ${x.name}, ${y.without} instead of ${y.with}.` : same(y)}${few}` };
}
