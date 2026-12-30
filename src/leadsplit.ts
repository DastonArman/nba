/**
 * The lead in two parts that add up, right under "Why X leads" on the Game tab: fundamentals and shot making.
 * His pick "1. Under 'Why X leads'", Dec 29 2026, after turning down eight ways to show the shooting luck-adjusted score as a line, a second score, a reason or a section of its own
 * ("kinda a reason but also encompassing of many sub factors that also are reasons"). What it is for, in his words: "structured info somewhere as a way to help the brain anchor results more on the
 * fundamentals than just night to night shot making". Never on the Teams tab ("I don't want it in teams really").
 * It estimates nothing itself. Fundamentals is the margin of `LiveGame.luck`; shot making is the rest of the real margin, so the two always add up to the score above them. In the first 6 minutes
 * there is no estimate yet: the boxes say so and keep their place, so the reasons under them never move.
 */
import type { LiveGame } from "./live";
import { luckNote, luckTake, who } from "./livewhy";
import { played } from "./norms";
import { inksOf, nick } from "./rows";
import { esc, opens, teamDot } from "./ui";

/** Points, home minus away. */
export interface LeadSplit { fundamentals: number; making: number }
export const splitOf = (g: LiveGame): LeadSplit | null => { if (!g.luck || g.state === "pre") return null; const f = g.luck.home - g.luck.away; return { fundamentals: f, making: g.home.score - g.away.score - f }; };

export function leadSplit(g: LiveGame): string {
  const s = splitOf(g), ink = inksOf(g), box = (name: string, val: string) => `<span><small>${name}</small><b>${val}</b></span>`;
  if (!s) return g.state === "in" && played(g) < 0.15 ? `<div class="sp">${box("Fundamentals", "Too soon")}${box("Shot making", "Too soon")}</div>` : "";
  const val = (x: number) => { if (!x) return "Even"; const t = x > 0 ? "home" : "away", n = Math.abs(x); return `${teamDot(ink[t])}${esc(nick(g[t]))} +${n} pt${n === 1 ? "" : "s"}`; };
  const l = g.luck!, big = (t: "home" | "away") => `<div><b>${l[t]}</b><span>${teamDot(ink[t])}${esc(nick(g[t]))}</span></div>`;
  return opens("sp", box("Fundamentals", val(s.fundamentals)) + box("Shot making", val(s.making)), "Fundamentals and shot making",
    `<p><b>Fundamentals</b> are what each team’s shots, turnovers, rebounds and free throws would be worth if everyone made shots at his normal rate.</p><p><b>Shot making</b> is the rest of the margin: shots going in more or less often than they normally do. That changes a lot from night to night.</p>
    <p><b>Score on fundamentals alone</b></p><div class="sv">${big("away")}${big("home")}</div><p>${esc(luckTake(l, { home: g.home.score, away: g.away.score }, { home: who(g.home).n, away: who(g.away).n }, g.state === "in"))}</p><p>${esc(luckNote(l))}</p>`);
}
/** `why` starts with its heading. The boxes go under the leader's: a list that opens with the other team's reasons gets that heading first. */
export function withSplit(g: LiveGame, why: string): string {
  const s = leadSplit(g); if (!s) return why;
  const w = g.why, m = g.home.score - g.away.score, lead = w?.heads[m > 0 ? "home" : "away"], head = !m ? "Why it’s tied" : lead ?? "", first = /^<div class="sec">([^<]*)<\/div>/.exec(why);
  const own = first && (!w?.rows.length || !head || first[1] === esc(head) || first[1] === "How it was won");
  return own ? why.replace(first[0], () => first[0] + s) : `<div class="sec">${esc(head)}</div>${s}${why}`;
}
export const SPLIT_CSS = `.sp{all:unset;box-sizing:border-box;display:grid;grid-template-columns:1fr 1fr;width:100%;background:var(--pale);border-radius:12px;margin:6px 0}button.sp{cursor:pointer;touch-action:manipulation}button.sp:active{opacity:.55}button.sp:focus-visible{outline:2px solid var(--fg)}.sp>span{padding:12px 0 12px 12px;min-width:0}.sp>span+span{border-left:2px solid #fff}.sp small{display:block;font-size:14px;line-height:20px;color:var(--mut)}.sp b{display:block;font-size:16px;font-weight:600;line-height:24px;white-space:nowrap;font-variant-numeric:tabular-nums}.sp .t{margin-right:6px}.sp+template+.hr{border-top:0}
@media(max-width:350px){.sp b{font-size:14px}.sp .t{margin-right:4px}}`;
