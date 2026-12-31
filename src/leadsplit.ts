/**
 * The actual margin beside the shooting luck-adjusted margin, right under "Why X leads" on the Game tab, with one line that says what is between them ("Luck is helping the Hornets by 23 pts").
 * The spot is his pick "1. Under 'Why X leads'", Dec 29 2026, after turning down eight ways to show the luck-adjusted score as a line, a second score, a reason or a section of its own. What it is for,
 * in his words: "structured info somewhere as a way to help the brain anchor results more on the fundamentals than just night to night shot making". Never on the Teams tab ("I don't want it in teams really").
 * The two names are his, Dec 30 2026, after two parts called Fundamentals and Shot making: "I was actually confused what your two numbers were and how they relate".
 * It estimates nothing itself. The adjusted margin is the margin of `LiveGame.luck`; luck is the rest of the real margin. In the first 6 minutes there is no estimate yet: the box says so.
 * Its height never changes on a phone, so the reasons under it never move.
 */
import type { LiveGame } from "./live";
import { luckRange } from "./livewhy";
import { played } from "./norms";
import { inksOf, nick } from "./rows";
import { esc, opens, teamDot, typo } from "./ui";

/** Points, home minus away. */
export interface LeadSplit { adjusted: number; luck: number }
export const splitOf = (g: LiveGame): LeadSplit | null => { if (!g.luck || g.state === "pre") return null; const f = g.luck.home - g.luck.away; return { adjusted: f, luck: g.home.score - g.away.score - f }; };

/** What the two margins are called, everywhere they are shown: his names, Dec 30 2026. */
const NAMES = ["Actual margin", "Shooting luck-adjusted margin"] as const;
export function leadSplit(g: LiveGame): string {
  const s = splitOf(g), ink = inksOf(g), live = g.state === "in", soon = !s && live && played(g) < 0.15; if (!s && !soon) return "";
  const m = g.home.score - g.away.score, up = (x: number) => (x > 0 ? "home" as const : "away" as const), n = (t: "home" | "away") => esc(nick(g[t]));
  const by = (x: number, none = "Tied") => (x ? `${teamDot(ink[up(x)])}${n(up(x))} by ${Math.abs(x)}` : none), pts = (x: number) => `${Math.abs(x)} pts`;
  const adj = s ? by(s.adjusted, "Even") : "Too soon", luck = !s ? "Shown after about 6 minutes of play" : Math.abs(s.luck) <= 2 ? `Luck ${live ? "is" : "was"} about even` : `Luck ${live ? "is helping" : "helped"} the ${n(up(s.luck))} by ${pts(s.luck)}`;
  const row = (k: string, v: string) => `<span><small>${k}</small><b>${v}</b></span>`;
  return opens("sp", row(NAMES[0], by(m)) + row(NAMES[1].replace("luck-adjusted", '<span style="white-space:nowrap">$&</span>'), adj) + `<em class="lu">${luck}</em>` + `<em aria-hidden="true" class="nf">i</em>`, NAMES[1], explain(g, s, by(m), adj));
}
/** What the two margins mean and how one becomes the other, written out with this game's own numbers. */
function explain(g: LiveGame, s: LeadSplit | null, real: string, adj: string): string {
  const live = g.state === "in", are = live ? "are" : "were", n = (t: "home" | "away") => esc(nick(g[t])), part = (k: string, v: string, text: string) => `<div class="sx"><b>${k}</b><b>${v}</b><p>${text}</p></div>`, two = (h: number, a: number) => (h >= a ? `${n("home")} ${h}, ${n("away")} ${a}` : `${n("away")} ${a}, ${n("home")} ${h}`);
  const real2 = part(NAMES[0], real, `The real score: ${two(g.home.score, g.away.score)}.`), what = "The margin if every player had made his shots at his normal rate.", kept = "Turnovers, rebounds and trips to the line stay as they happened.", why = "How well a team shoots changes a lot from night to night, so this says more about how the two teams are playing than the score does.";
  if (!s) return real2 + part(NAMES[1], adj, `${what} ${kept}`) + `<p>${why}</p><p>It shows after about 6 minutes of play.</p>`;
  const l = g.luck!, first = s.luck < 0 ? "away" : "home", then = first === "home" ? "away" : "home", range = luckRange(l), f = s.adjusted, gap = Math.abs(s.luck);
  const off = (t: "home" | "away") => { const d = g[t].score - l[t]; return d ? `the ${n(t)} ${are} ${Math.abs(d)} point${Math.abs(d) === 1 ? "" : "s"} ${d > 0 ? "above" : "below"} normal` : `the ${n(t)} ${are} right at normal`; };
  const cap = (x: string) => x[0]!.toUpperCase() + x.slice(1), lead = n(f > 0 ? "home" : "away");
  return real2 + part("Shooting luck", gap ? `${n(first)} +${gap} pt${gap === 1 ? "" : "s"}` : "Even", `Made shots, next to how often these players normally make them. ${cap(off(first))}, ${off(then)}.`)
    + part(NAMES[1], adj, `${what} The score would ${live ? "be" : "have been"} ${two(l.home, l.away)}. ${kept}`)
    + `<p>${live ? why : why.replace("are playing", "played")}</p><p>It’s an estimate, because ${l.sd === undefined ? "it doesn’t account for defense" : "it can't see how open a shot was"}. ${range === null ? "It’s too close to call who’d be ahead." : range ? `The likely range: ${lead} by ${range[0]} to ${range[1]}.` : ""}</p>`;
}
/** `why` starts with its heading. The boxes go under the leader's: a list that opens with the other team's reasons gets that heading first. */
export function withSplit(g: LiveGame, why: string): string {
  const s = leadSplit(g); if (!s) return why;
  const w = g.why, m = g.home.score - g.away.score, lead = w?.heads[m > 0 ? "home" : "away"], head = !m ? "Why it’s tied" : lead ?? "", first = /^<div class="sec">([^<]*)<\/div>/.exec(why);
  const own = first && (!w?.rows.length || !head || first[1] === typo(head) || first[1] === "How it was won");
  return own ? why.replace(first[0], () => first[0] + s) : `<div class="sec">${typo(head)}</div>${s}${why}`;
}
export const SPLIT_CSS = `.sp{all:unset;box-sizing:border-box;position:relative;display:grid;width:100%;background:var(--pale);border-radius:12px;margin:6px 0;padding:10px 12px;cursor:pointer;touch-action:manipulation}.sp:active{opacity:.55}.sp:focus-visible{outline:2px solid var(--fg)}.sp small{font-size:14px;line-height:20px;color:var(--mut)}.sp b{font-size:16px;font-weight:600;line-height:24px;white-space:nowrap;font-variant-numeric:tabular-nums}.sp .t,.sx .t{margin-right:6px}.sp em{font-style:normal}.sp .nf{margin:0;position:absolute;right:12px;bottom:10px;display:grid;place-items:center;width:17px;height:17px;border:1.3px solid;border-radius:50%;font-size:14px;line-height:1;font-weight:600;color:var(--mut)}.sp .lu{font-size:14px;line-height:20px;color:var(--fg);padding:8px 26px 0 0;margin-top:8px;border-top:2px solid #fff;grid-column:1/-1}
.sp{grid-template-columns:auto 1fr;column-gap:12px}.sp>span:first-child{min-width:132px}.sp>span{display:flex;flex-direction:column;justify-content:space-between}.sp>span+span{border-left:2px solid #fff;padding-left:12px}
.sx{display:grid;grid-template-columns:1fr auto;gap:2px 12px;padding:12px 0;border-bottom:1px solid var(--line)}.sx b{color:var(--fg);font-size:16px;font-weight:600;font-variant-numeric:tabular-nums}.sx p{grid-column:1/-1;margin:2px 0 0}.sx+p{margin-top:14px}.sp+template+.hr{border-top:0}
@media(max-width:350px){.sp b{font-size:14px}.sp .t{margin-right:4px}.sp .lu{min-height:48px}.sp{column-gap:8px}.sp>span:first-child{min-width:112px}.sp>span+span{padding-left:8px}}`;
