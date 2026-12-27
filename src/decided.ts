/**
 * When a finished game was decided, by Cleaning the Glass's rule: in the fourth quarter one side is up 25 (12 to 9 minutes left), 20 (9 to 6) or 10 (under 6), at most
 * two starters are left on the floor counting both teams, and it stays that way to the end. No game that went to overtime was decided early.
 * The team rankings leave out what came after (Daston, Dec 27 2026). It doesn't make them predict better; it is closer to how good a team is when both sides are trying.
 */
import { stints, type Ev } from "./livewhy";

/** `margin`: home minus away at that moment. `full`: the same margin stretched to a whole game's worth of plays, so a short night counts like any other. */
export interface Decided { t: number; clock: string; margin: number; full: number }

const need = (left: number) => (left > 540 ? 25 : left > 360 ? 20 : 10);
/** Shots, trips to the line, turnovers, less offensive rebounds: both teams' possessions, near enough. */
const plays = (evs: Ev[]) => evs.reduce((n, e) => n + (e.k === "three" || e.k === "rim" || e.k === "mid" || e.k === "to" ? 1 : e.k === "ft" ? 0.44 : e.k === "oreb" ? -1 : 0), 0);

export function decidedAt(evs: Ev[], starters: Set<string>): Decided | null {
  if (!evs.length || evs.some((e) => e.period > 4)) return null;
  const on = [...stints(evs, 2880)].filter(([id]) => starters.has(id)).flatMap(([, l]) => l), left = (t: number) => on.filter(([a, b]) => a <= t && t < b).length;
  let at = -1;
  for (let i = evs.length - 1; i >= 0 && evs[i].period === 4; i--) {
    const e = evs[i]; if (e.t >= 2880) continue;
    if (Math.abs(e.home - e.away) < need(2880 - e.t) || left(e.t) > 2) break;
    at = i;
  }
  if (at < 0) return null;
  const e = evs[at], margin = e.home - e.away, before = plays(evs.slice(0, at + 1));
  return { t: e.t, clock: e.clock, margin, full: Math.round((margin * plays(evs) * 10) / before) / 10 };
}
