/**
 * The lead in two parts that add up, right under "Why X leads" on the Game tab: fundamentals and shot making.
 * His pick "1. Under 'Why X leads'", Dec 29 2026, after turning down eight ways to show the shooting luck-adjusted score as a line, a second score, a reason or a section of its own
 * ("kinda a reason but also encompassing of many sub factors that also are reasons"). What it is for, in his words: "structured info somewhere as a way to help the brain anchor results more on the
 * fundamentals than just night to night shot making". Never on the Teams tab ("I don't want it in teams really").
 * It estimates nothing itself. Fundamentals is the margin of `LiveGame.luck`; shot making is the rest of the real margin, so the two always add up to the score above them. In the first 6 minutes
 * there is no estimate yet: the boxes say so and keep their place, so the reasons under them never move.
 */
import type { LiveGame } from "./live";
import { luckRange } from "./livewhy";
import { played } from "./norms";
import { inksOf, nick } from "./rows";
import { esc, opens, teamDot } from "./ui";

/** Points, home minus away. */
export interface LeadSplit { fundamentals: number; making: number }
export const splitOf = (g: LiveGame): LeadSplit | null => { if (!g.luck || g.state === "pre") return null; const f = g.luck.home - g.luck.away; return { fundamentals: f, making: g.home.score - g.away.score - f }; };

/** What the two parts are called, everywhere they are shown. */
const NAMES = ["Better play", "Hotter shooting"] as const;
/** What the two words mean, written out with this game's own numbers. */
function explain(g: LiveGame, s: LeadSplit | null, val: (x: number) => string): string {
  const live = g.state === "in", part = (i: 0 | 1, v: string, text: string) => `<div class="sx"><b>${NAMES[i]}</b><b>${v}</b><p>${text}</p></div>`;
  const one = "Who got better shots, more free throws and more rebounds, and who lost the ball less.", two = "Whether those shots went in more or less often than these players normally make them.", last = "Hot and cold shooting changes a lot from night to night, so the first number says more about the two teams.";
  if (!s) return part(0, "Too soon", one) + part(1, "Too soon", two) + `<p>${last}</p><p>The numbers come after about 6 minutes of play.</p>`;
  const l = g.luck!, m = g.home.score - g.away.score, n = (t: "home" | "away") => esc(nick(g[t])), first = m < 0 ? "away" : "home", then = first === "home" ? "away" : "home", by = luckRange(l), f = s.fundamentals;
  const off = (t: "home" | "away") => { const d = g[t].score - l[t], w = live ? "are" : "were"; return d ? `${n(t)} ${w} ${Math.abs(d)} point${Math.abs(d) === 1 ? "" : "s"} ${d > 0 ? "above" : "below"} normal` : `${n(t)} ${w} right at normal`; };
  const top = l[first] >= l[then] ? first : then, low = top === "home" ? "away" : "home";
  const sign = m < 0 ? -1 : 1, x = s.fundamentals * sign, y = s.making * sign, sum = y > x ? [y, x] : [x, y], eq = `${sum[0]} ${sum[1] < 0 ? "−" : "+"} ${Math.abs(sum[1])} = ${m ? `${n(first)} by ${Math.abs(m)}` : "tied"}`;
  const range = by === null ? "too close to call" : by ? `${n(f > 0 ? "home" : "away")} by ${by[0]} to ${by[1]}` : f ? `${n(f > 0 ? "home" : "away")} by about ${Math.abs(f)}` : "about even";
  return part(0, val(f), `${one} With shots falling at their normal rate it ${live ? "would be" : "would have been"} ${n(top)} ${l[top]}, ${n(low)} ${l[low]}.`) + part(1, val(s.making), `${two} ${off(first)}, ${off(then)}.`) + `<div class="sx"><b>Together</b><b>${eq}</b></div><p>${last}</p><p>It’s an estimate, because ${l.sd === undefined ? "it doesn't account for defense" : "it can't see how open a shot was"}. The likely range for ${NAMES[0].toLowerCase()}: ${range}.</p>`;
}
export function leadSplit(g: LiveGame): string {
  const s = splitOf(g), ink = inksOf(g), soon = !s && g.state === "in" && played(g) < 0.15; if (!s && !soon) return "";
  const val = (x: number) => { if (!x) return "Even"; const t = x > 0 ? "home" : "away", n = Math.abs(x); return `${teamDot(ink[t])}${esc(nick(g[t]))} +${n} pt${n === 1 ? "" : "s"}`; };
  const box = (i: 0 | 1, v: string) => `<span><small>${NAMES[i]}</small><b>${v}</b></span>`;
  return opens("sp", box(0, s ? val(s.fundamentals) : "Too soon") + box(1, s ? val(s.making) : "Too soon") + `<em aria-hidden="true">i</em>`, "What these two mean", explain(g, s, val));
}
/** `why` starts with its heading. The boxes go under the leader's: a list that opens with the other team's reasons gets that heading first. */
export function withSplit(g: LiveGame, why: string): string {
  const s = leadSplit(g); if (!s) return why;
  const w = g.why, m = g.home.score - g.away.score, lead = w?.heads[m > 0 ? "home" : "away"], head = !m ? "Why it’s tied" : lead ?? "", first = /^<div class="sec">([^<]*)<\/div>/.exec(why);
  const own = first && (!w?.rows.length || !head || first[1] === esc(head) || first[1] === "How it was won");
  return own ? why.replace(first[0], () => first[0] + s) : `<div class="sec">${esc(head)}</div>${s}${why}`;
}
export const SPLIT_CSS = `.sp{all:unset;position:relative;box-sizing:border-box;display:grid;grid-template-columns:1fr 1fr;width:100%;background:var(--pale);border-radius:12px;margin:6px 0}button.sp{cursor:pointer;touch-action:manipulation}button.sp:active{opacity:.55}button.sp:focus-visible{outline:2px solid var(--fg)}.sp>span{padding:12px 0 12px 12px;min-width:0}.sp>span+span{border-left:2px solid #fff}.sp small{display:block;font-size:14px;line-height:20px;color:var(--mut)}.sp b{display:block;font-size:16px;font-weight:600;line-height:24px;white-space:nowrap;font-variant-numeric:tabular-nums}.sp .t,.sx .t{margin-right:6px}.sp em{position:absolute;right:10px;top:13px;display:grid;place-items:center;width:17px;height:17px;border:1.3px solid;border-radius:50%;font-size:14px;line-height:1;font-weight:600;font-style:normal;color:var(--mut)}.sx{display:grid;grid-template-columns:1fr auto;gap:2px 12px;padding:12px 0;border-bottom:1px solid var(--line)}.sx b{color:var(--fg);font-size:16px;font-weight:600;font-variant-numeric:tabular-nums}.sx p{grid-column:1/-1;margin:2px 0 0}.sx+p{margin-top:14px}.sp+template+.hr{border-top:0}
@media(max-width:350px){.sp em{right:5px;top:14px;width:15px;height:15px;border-width:1px}.sp>span+span small{letter-spacing:-.02em}.sp b{font-size:14px}.sp .t{margin-right:4px}}`;
