/**
 * Each team's chance to win, before tip (Daston, Dec 29 2026: "Pregame win chance ... stuff to start"). The only home of the number. It is our own: the margin saved before tip (`pregame_estimates`, src/pregame.ts) turned into a chance.
 * One number does it: how far finals land from an expected margin. The rule for judging it was written before any fit, and the best fit was 13.75 on 6,584 games of six seasons (player ratings from a stand-in) and 15.25 (13.25 to 18.25 fit about as well)
 * on 400 games of 2026-27 with the live formula. 14 sits inside both. Said 70 to 75%: won 72%. Said 80 to 85%: won 84%. A second or third number in the formula didn't help.
 * Against ESPN's chance at tip on the same 400 games, ESPN was better early in the season (.624 against .642, lower is better, the gap .018 +/- .012) and level once both teams had 10 games (.652 against .655). So before that we say nothing.
 * Once a game starts the page's chance is ESPN's live one, about 8 points from ours on average, so ours is shown before tip only and never beside a score. Never print the margin itself.
 */
import { opens } from "./ui";
import type { Side } from "./live";

/** Points: how far a final typically lands from the margin we expected. */
export const SPREAD = 14;
/** Games both teams need before our chance is as good as ESPN's. */
const ENOUGH = 10;
type Teams = { home: Pick<Side, "record">; away: Pick<Side, "record"> };

/** The normal curve's share below x, to 7 decimals (Abramowitz and Stegun 7.1.26). */
export function below(x: number): number {
  const z = Math.abs(x) / Math.SQRT2, t = 1 / (1 + 0.3275911 * z), e = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return x < 0 ? (1 - e) / 2 : (1 + e) / 2;
}
const played = (record: string) => { const m = /^(\d+)-(\d+)/.exec(record); return m ? +m[1] + +m[2] : 0; };
/** Both chances as whole numbers that add up to 100, or null when it is too early in the season or no margin is saved. `margin` = home minus away. */
export function chanceOf(margin: number | null | undefined, g: Teams): { home: number; away: number } | null {
  if (margin == null || !Number.isFinite(margin) || Math.min(played(g.home.record), played(g.away.record)) < ENOUGH) return null;
  const home = Math.min(99, Math.max(1, Math.round(100 * below(margin / SPREAD)))); return { home, away: 100 - home };
}
/** The margin saved for one game, or null. */
export async function readMargin(db: D1Database, id: string): Promise<number | null> {
  return (await db.prepare("SELECT margin FROM pregame_estimates WHERE event_id = ?").bind(id).first<{ margin: number }>().catch((e) => { if (/no such table/.test(String(e))) return null; throw e; }))?.margin ?? null;
}
/** The line under the tabs of a game's page before tip, over the headline; it leaves at tip (src/leadsplit.ts holds what the estimate of the score without shooting luck became). Visitor on the left, home on the right. */
export function chanceRow(c: { home: number; away: number } | null): string {
  if (!c) return "";
  return opens("lk", `<b>${c.away}%</b><span>Chance to win<i aria-hidden="true">i</i></span><b>${c.home}%</b>`, "Chance to win", `<p>Our own estimate, from how good each team has been, who is out, home court and rest. It changes with the injury news until tip.</p><p>In past games where it said about 70%, that team won 69% of the time.</p>`);
}
