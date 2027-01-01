/**
 * Draws why a team is up or down (src/teamwhy.ts): the poster on its page, under the three places, and the page it opens, `/team/<abbr>/why`.
 * His picks, Dec 31 2026: "2. A poster that opens its own page", "2. The answer and its number" with "I'm fine if it's flexible to show that extra info on that poster or not whenever it might make sense or not", "1. One poster, then rows".
 */
import { playerHref, seasonHref, teamHref, whyHref } from "./links";
import { goFace } from "./nametap";
import { heroColors, poster, standing } from "./playerart";
import { day, typo } from "./posterpage";
import { leadStory, LINES_CSS, TOP_CSS, twoLines } from "./topstories";
import { back, nav, page } from "./ui";
import type { Why } from "./teamwhy";
import { voiceFace } from "./voiceface";

/** A record, "#28" and what follows a number are never cut in two. */
export const say = (s: string) => typo(s).replace(/\b\d+-\d+\b/g, "<nobr>$&</nobr>");
export function whyPoster(w: Why): string {
  const c = heroColors(w.id), him = standing(w.pid, c.jersey, w.nums ? 170 : 118);
  return `<a class="wy${w.nums ? " nu" : ""}" href="${whyHref(w.abbr)}" style="background:${c.back};color:${c.ink}"><b class="wt">${say(w.title)}</b>${w.nums ? twoLines(w.nums) : `<span class="wq">Why, and ${w.up ? "will it last" : "can it change"}?</span>`}${him}</a>`;
}
export const row = (art: string, title: string, text: string, by = "") => `<div class="wr${art ? "" : " no"}">${art ? `<span class="wf">${art}</span>` : ""}<div><b>${say(title)}</b><p>${say(text)}</p>${by ? `<small>${typo(by)}</small>` : ""}</div></div>`;
export function renderWhy(w: Why, espn: string): string {
  return `${leadStory({ href: playerHref(espn), pid: w.pid, team: w.id, title: w.title, say: w.say, ...(w.nums ? { nums: w.nums } : {}) })}
${w.rows.map((r) => row(goFace(r.face.pid, poster(r.face, 56, true, true)), r.title, r.text)).join("")}
<h2>${w.ask}</h2><p class="wv">${say(w.verdict)}</p>${w.said.map((x) => row(voiceFace(x.name, 56), x.why, x.text, x.name)).join("")}
${w.need ? `<h2>What they need</h2><p class="wv">${say(w.need)}</p>` : ""}
<a class="er" href="${seasonHref(w.abbr)}">Their season in chapters</a>
<details class="ws"><summary>Sources</summary><p>${w.sources.map((x) => `${typo(x.name)}, ${typo(x.show)}, ${day(x.day)}`).join("<br>")}<br>Stats: PBPStats, this season so far.</p></details>`;
}
export const WHY_CSS = `${LINES_CSS}.wy{display:block;position:relative;overflow:hidden;box-sizing:border-box;border-radius:14px;margin:24px 0 0;padding:16px;min-height:128px;text-decoration:none;touch-action:manipulation}.wy:active{opacity:.7}.wt{display:block;font-size:18px;line-height:1.2;max-width:calc(100% - 118px);letter-spacing:-.01em;text-wrap:balance}.wq{display:block;font-size:14px;line-height:1.35;margin-top:8px;max-width:calc(100% - 118px)}.wy .st{position:absolute;right:-4px;bottom:0}
.wy.nu{min-height:236px;display:flex;flex-direction:column;justify-content:space-between;gap:14px}.nu .wt{font-size:22px;line-height:1.15;letter-spacing:-.02em;max-width:none}.wy.nu .qq{width:min(176px,52%);position:relative;z-index:1}@media(max-width:350px){.wy.nu .wt{font-size:18px}.wy.nu .qq{width:160px}.wy.nu .st{right:-22px;transform:scale(.82);transform-origin:100% 100%}}`;
export const PAGE_CSS = `${TOP_CSS}.wb{display:flex;align-items:center;gap:2px}.wb .back{margin-bottom:0}.wb b{font-size:18px;margin-top:-8px}.wb+.ld{margin-top:4px}.ld:not(.nu) .lw,.ld:not(.nu) .lh+*{margin-top:8px}.wr{display:grid;grid-template-columns:56px minmax(0,1fr);gap:12px;align-items:center;padding:14px 0;border-bottom:1px solid var(--line)}.wr.no{grid-template-columns:1fr}.wf svg{display:block}.wr b{display:block;font-size:18px;line-height:1.25;text-wrap:balance}.wr p{margin:3px 0 0;font-size:16px;line-height:1.4;color:var(--mut);text-wrap:pretty}main h2{font-size:22px;line-height:1.2;letter-spacing:-.02em;margin:28px 0 4px}.wr small{display:block;margin-top:5px;font-size:14px;color:var(--mut)}.wv{font-size:16px;line-height:1.4;margin:0;text-wrap:pretty}.wv+.er{margin-top:28px}.wr+.er{border-top:0}.ws{margin-top:20px;font-size:16px;color:var(--mut)}.ws summary{padding:10px 0}.ws p{margin:4px 0 0;font-size:14px;line-height:1.7}`;
export const whyHtml = (w: Why, nick: string, espn: string): Response => page(`Why the ${nick} are ${w.up ? "up" : "down"}`, `${nav("none")}<div class="wb">${back(teamHref(w.abbr), nick)}<b>${typo(nick)}</b></div>${renderWhy(w, espn)}`, { css: PAGE_CSS, link: w.title, about: `The ${nick} this season: why, and ${w.up ? "will it last" : "can it change"}?` });
