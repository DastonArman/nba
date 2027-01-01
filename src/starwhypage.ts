/**
 * Draws what is going on with a star (src/starwhy.ts): the poster on his page, under his three places, and the page it opens, `/player/<ESPN id>/why`.
 * His pick, Dec 31 2026: "1. Poster with the number", no second picture of him on his own page because he stands on top of it. The page is the team's (src/teamwhypage.ts), its rows without faces: they are all about him.
 */
import { playerHref, starWhyHref } from "./links";
import { heroColors } from "./playerart";
import { day, typo } from "./posterpage";
import { shortName } from "./shortnames";
import type { StarWhy } from "./starwhy";
import { PAGE_CSS, row, say } from "./teamwhypage";
import { leadStory, LINES_CSS, twoLines } from "./topstories";
import { back, nav, page } from "./ui";
import { voiceFace } from "./voiceface";

export function starPoster(w: StarWhy): string {
  const c = heroColors(w.team);
  return `<a class="sy" href="${starWhyHref(w.espn)}" style="background:${c.back};color:${c.ink}"><b>${say(w.title)}</b>${w.nums ? twoLines(w.nums) : ""}<span>${typo(w.ask)}</span></a>`;
}
export const STAR_CSS = `${LINES_CSS}.sy{display:block;box-sizing:border-box;border-radius:14px;margin:24px 0;padding:18px 16px 16px;text-decoration:none;touch-action:manipulation}.sy:active{opacity:.7}.sy b:first-child{display:block;font-size:22px;line-height:1.15;letter-spacing:-.02em;text-wrap:balance}.sy .qq{margin:16px 0 0}.sy>span:last-child{display:block;font-size:16px;margin-top:14px}`;
export const renderStar = (w: StarWhy): string => `${leadStory({ href: playerHref(w.espn), pid: w.pid, team: w.team, title: w.title, say: w.say, ...(w.nums ? { nums: w.nums } : {}) })}
${w.rows.map((r) => row("", r.title, r.text)).join("")}
<h2>${typo(w.ask)}</h2><p class="wv">${say(w.verdict)}</p>${w.said.map((x) => row(voiceFace(x.name, 56), x.why, x.text, x.name)).join("")}
<details class="ws"><summary>Sources</summary><p>${w.sources.map((x) => `${typo(x.name)}, ${typo(x.show)}, ${day(x.day)}`).join("<br>")}<br>Stats: PBPStats and EPM, this season so far.</p></details>`;
export const starHtml = (w: StarWhy): Response => page(`${w.name} this season`, `${nav("none")}<div class="wb">${back(playerHref(w.espn), shortName(w.name))}<b>${typo(shortName(w.name))}</b></div>${renderStar(w)}`, { css: PAGE_CSS, link: w.title, about: `${w.name} this season: what is different, and what the experts make of it.` });
