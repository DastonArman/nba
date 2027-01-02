/**
 * What a player's page (src/playerpage.ts) and a team's page (src/teampage.ts) share: the poster on top, three places, and two lists of what is good and what isn't.
 * His pick "Poster" (Dec 28 2026) with three of five small changes ("345"): his name stays on top as you scroll, the block is the team's main color and never gray, and a hurt player is gray, not faded.
 * Left out by him the same day: a giant name behind the player, and a sentence saying what changed.
 */
import { whatHurts } from "./hurt";
import { MARK_CSS, placeMark, textWidth } from "./charts";
import { heroColors } from "./playerart";
import { topColor } from "./app";
import type { Avail } from "./livepack";
import { endWord } from "./levels";
import { back, esc, opens } from "./ui";

export const ord = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th");
export const day = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export const avg = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
export const typo = (s: string) => esc(s).replace(/&#39;/g, "’");

/** What is wrong, from ESPN's note: "Cunningham (knee) has...". */
export const part = whatHurts;
/** His status as a word or two. `missed`: his team's games since he last played. A note about a game that is over says only that he missed it. */
export function statusOf(a: Avail | null, missed: number): { word: string; out: boolean } | null {
  if (a === null || a === "probable") return null;
  if (a === "out") return { word: "Out", out: true };
  if (a === "doubtful") return { word: "Doubtful", out: true };
  if (a === "unclear") return missed > 0 ? { word: "Out last game", out: true } : null;
  return { word: "Questionable", out: false };
}

/** What stands beside the name in the bar: a long name comes first, so "31 points a game" is cut to "31 points" beside Shai Gilgeous-Alexander, and on the smallest phones it goes. */
const BAR = 296, BAR_SMALL = 244;
export function beside(name: string, right: string): string {
  const w = (r: string) => textWidth(name, 18, 700) + textWidth(r, 15), r = w(right) > BAR ? right.replace(/ a game$/, "") : right;
  return `<span${w(r) > BAR_SMALL ? ' class="lg"' : ""}>${typo(r)}</span>`;
}

/** The block of color on top, and the bar with the name that takes its place once it has scrolled away. `title` is HTML-free, one line each. `art` is drawn in the block. */
export function top(o: { team: string | null; title: string[]; name: string; right: string; under: string; /** what sits across from the back arrow */ corner?: string; art: string; cls: string; href: string }): string {
  const c = heroColors(o.team), fit = 280 / (Math.max(...o.title.map((t) => textWidth(t, 100, 700))) * 0.98 / 100), size = fit >= 44 ? 44 : fit >= 36 ? 36 : 28;
  // reached from many places, so the arrow goes to the one he came from (`data-any`, src/app.ts), and to `href` when there is none
  const arrow = back(o.href, "Back").replace("<a ", "<a data-any ");
  return `<div class="slim" style="background:${c.back};color:${c.ink}" aria-hidden="true">${arrow.replace("<a ", '<a tabindex="-1" ')}<b>${typo(o.name)}</b>${beside(o.name, o.right)}</div>
<div class="hero ${o.cls}${o.art ? "" : " none"}" style="background:${c.back};color:${c.ink}">${arrow}${o.corner ?? ""}<h1 style="font-size:${size}px">${o.title.map(typo).join("<br>")}</h1><p>${o.under}</p>${o.art}</div>`;
}
/** The strip behind the phone's clock wears the team's color, and so does the name bar that slides in over it: the color never breaks at the clock (his pick "Team color stays", Dec 28 2026).
 * The strip lies over the name bar here. Under it, the iPhone took the bar for the strip, and as the bar faded out the clock's background went white for two seconds (his recording, Dec 28 2026). */
export const clockCss = (team: string | null) => topColor(heroColors(team).back) + `#clock{z-index:5}`;
/** Three places in the league, each with what it is and one small line. */
export const three = (x: [place: number, what: string, small: string, /** the card it opens, with its title */ card: [title: string, html: string]][], of: number) => `<div class="n3">${x.map(([n, l, s, [t, html]]) => `<div>${opens("n3b", `${placeMark(n, of)}<span>${esc(l)}</span><small>${esc(s)}</small>`, esc(t), html)}</div>`).join("")}</div>`;
/**
 * A player's rating by EPM: the whole on top, offense and defense inside it under "Made up of" (his pick "1. One and its parts", Jan 1 2027, after Deanna couldn't tell that EPM "is the basic stat of an overall rating and then split by offense and defense").
 * Plain words on the page, EPM named once beside its number, the two ends' own numbers on a tap. Same order and cards as `three`.
 */
/** A team's box has the same shape (`teamBox` in src/teamlevels.ts): `o` is its own words. */
export interface BoxWords { title: string; /** beside the big place, and under that */ overall: [string, string]; /** how good a place at one end is */ end: (place: number) => string; /** between the whole and its parts, safe HTML */ scale?: string; /** inside the defense box, under its words, safe HTML */ def?: string }
export const ratingBox = (x: Parameters<typeof three>[0], of: number, o: BoxWords = { title: "His overall rating", overall: ["Overall", `of ${of} players`], end: (n) => endWord(n, of) }): string => {
  const [all, off, def] = x, part = ([n, , , [t, html]]: (typeof x)[number], w: string, more = "") => opens("eend", `${placeMark(n, of)}<span>${w}</span><small>${o.end(n)}</small>${more}`, esc(t), html);
  return `<section class="era"><h2>${o.title}</h2><div>${opens("eall", `${placeMark(all[0], of)}<span>${o.overall[0]}<small>${o.overall[1]}</small></span>${all[2] ? `<em>${esc(all[2])}<small>${esc(all[1])}</small></em>` : ""}`, esc(all[3][0]), all[3][1])}${o.scale ?? ""}<p>Made up of</p><div>${part(off, "Offense")}${part(def, "Defense", o.def)}</div></div></section>`;
};
/** Good on the left, bad on the right; each row is one button (`rowTap` in src/statcard.ts). A side with nothing on it says so in `none`, so a one-sided man doesn't leave a hole. */
export const twoLists = (a: [head: string, rows: string[]], b: [head: string, rows: string[]], /** what every number in them is, said once on top */ over = "") => `<div class="two">${[a, b].map(([h, r]) => `<div><h2>${h}</h2>${r.length ? `${over ? `<p class="ov" aria-hidden="true">${over}</p>` : ""}<ul>${r.map((x) => `<li>${x}</li>`).join("")}</ul>` : `<p class="note">Nothing stands out.</p>`}</div>`).join("")}</div>`;

const RATING_CSS = `.era{margin:0 0 20px}.era h2{margin:0 0 12px;font-size:18px;font-weight:700}.era>div{border-radius:16px;background:var(--pale);padding:14px}.eall,.eend{all:unset;box-sizing:border-box;cursor:pointer;touch-action:manipulation}.eall:active,.eend:active{opacity:.55}.eall:focus-visible,.eend:focus-visible{outline:2px solid var(--fg);outline-offset:2px;border-radius:12px}
.eall{display:flex;align-items:center;gap:12px;width:100%;font-size:18px;font-weight:600}.era small{display:block;font-size:14px;font-weight:400;line-height:1.35;color:var(--mut)}.era .pl{box-sizing:border-box;text-align:center;font-weight:800;letter-spacing:-.03em;border-radius:12px}.eall .pl{font-size:36px;min-width:104px;padding:10px 6px}.eall .pl:not([style]){background:#fff}.eall em{margin-left:auto;text-align:right;font-style:normal;font-weight:400;font-variant-numeric:tabular-nums}
.era p{margin:14px 0 8px;font-size:14px;color:var(--mut)}.era>div>div{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.eend{display:block;width:100%;background:#fff;border-radius:12px;padding:10px}.eend .pl{display:inline-block;font-size:22px;min-width:58px;padding:10px 7px}.eend .pl:not([style]){background:var(--pale)}.eend span{display:block;margin-top:8px;font-size:18px;font-weight:600;line-height:1.3}`;
export const POSTER_CSS = `${RATING_CSS}.hero{position:relative;margin:calc(-16px - env(safe-area-inset-top)) -18px 20px;padding:calc(20px + env(safe-area-inset-top)) 18px 0;height:calc(418px + env(safe-area-inset-top));overflow:hidden}.hero.none{height:auto;padding-bottom:22px}
.hero h1{line-height:1;font-weight:800;letter-spacing:-.045em;margin:6px 0 9px;position:relative;z-index:1;text-wrap:initial}.hero p{margin:0;font-size:16px;font-weight:600;line-height:1.5;position:relative;z-index:1}.hero p a:not(.toman){display:inline-block;padding:9px 0;margin:-9px 0;text-decoration:none}.hero p a:not(.toman):after{content:"";display:inline-block;width:7px;height:7px;border:solid currentColor;border-width:2px 2px 0 0;transform:rotate(45deg);margin:0 0 1px 6px}.hero .back{color:inherit;position:relative;z-index:2}.hero .co{position:absolute;right:18px;top:calc(10px + env(safe-area-inset-top));z-index:2;height:44px;display:flex;align-items:center;font-size:16px;font-weight:600;color:inherit;text-decoration:none}.hero .co:active{opacity:.6}.hero a.co span{display:flex;align-items:center;height:34px;box-sizing:border-box;padding:0 13px;border:1.5px solid;border-radius:18px}.hero .co i{width:7px;height:7px;border:solid currentColor;border-width:2px 2px 0 0;transform:rotate(45deg);margin-left:6px}.hero.one>.st{position:absolute;right:-34px;bottom:0}.st{display:block}.hurt{filter:grayscale(1)}
.slim{position:fixed;z-index:4;top:0;left:0;right:0;padding:calc(3px + env(safe-area-inset-top)) max(18px,calc(50vw - 302px)) 0;height:calc(53px + env(safe-area-inset-top));display:flex;align-items:center;gap:4px;visibility:hidden;opacity:0;transform:translateY(-8px);transition:opacity .18s,transform .18s,visibility .18s}.slim.on{visibility:visible;opacity:1;transform:none}.slim .back{margin:0 0 0 -12px;flex:none;color:inherit}.slim b{font-size:18px;letter-spacing:-.01em;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.slim span{font-size:16px;white-space:nowrap}@media(max-width:374px){.slim .lg{display:none}}
@media(prefers-reduced-motion:reduce){.slim{transition:none}}
@media(display-mode:standalone){.slim{padding-top:calc(12px + env(safe-area-inset-top));height:calc(62px + env(safe-area-inset-top))}}
.n3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:0 0 6px;text-align:center}.n3b{all:unset;box-sizing:border-box;display:block;width:100%;cursor:pointer;touch-action:manipulation}.n3b:active{opacity:.55}.n3b:focus-visible{outline:2px solid var(--fg);outline-offset:4px;border-radius:8px}.n3 .pl{display:block;font-size:36px;font-weight:800;letter-spacing:-.03em;padding:12px 0;border-radius:12px}/* the middle fifth has no color, but here it keeps its block, or one number floats beside two that have one (Daston, Dec 31 2026) */.n3 .pl:not([style]){background:var(--pale)}.n3 span{display:block;font-weight:600;font-size:16px;margin-top:7px}.n3 small{display:block;font-size:14px;line-height:1.3;color:var(--mut)}.note{font-size:14px;color:var(--mut);margin:8px 0 0}
.two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;margin-top:24px}.two h2{margin:0 0 6px}.two .ov{border-top:1px solid var(--line);margin:0;padding-top:7px;font-size:14px;line-height:1.2;text-align:right;color:var(--mut)}.two .ov+ul>li:first-child{border-top:0}.two ul{list-style:none;margin:0;padding:0}.two li{border-top:1px solid var(--line);padding:2px 0;display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:16px;line-height:1.25;min-height:50px;box-sizing:border-box}
.gt{margin-top:32px}.gt th{vertical-align:bottom}.gt h2{margin:0;color:var(--fg)}.gt td{font-size:18px;padding:0 8px 0 0}.gt .n{width:52px;white-space:nowrap}.gt td a{display:block;padding:10px 0;text-decoration:none;font-weight:600}.gt td a:active{opacity:.55}.gt small{display:block;font-size:14px;font-weight:400;color:var(--mut)}.gt em{font-style:normal;font-size:14px;font-weight:400;background:var(--pale);border-radius:6px;padding:1px 7px;margin-left:3px;white-space:nowrap}.gt .ms em{margin-left:0}
@media(min-width:677px){.hero{border-radius:0 0 24px 24px}}${MARK_CSS}@media(max-width:350px){.hero.one>.st{right:-58px}.n3{gap:8px}.n3 .pl{font-size:28px}.two{gap:14px}.two li{font-size:16px;gap:6px}.two .pw{width:52px}.two .pw small{letter-spacing:-.02em}.two .nmb>span:first-child{font-size:14px;letter-spacing:-.03em}.two .pl{font-size:16px;min-width:40px;padding:5px 4px}.gt .n{width:44px}}`;
/** The name bar shows once the block's title has gone under the top of the screen. */
export const POSTER_JS = `{const h=document.querySelector(".hero h1"),s=document.querySelector(".slim");if(h&&s){const go=()=>{const on=h.getBoundingClientRect().bottom<50;if(on!==s.classList.contains("on")){s.classList.toggle("on",on);s.setAttribute("aria-hidden",String(!on));s.querySelector("a").tabIndex=on?0:-1}};when(window,"scroll",go);when(window,"pageshow",go);go()}}`;
