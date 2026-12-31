/**
 * Rim defense on the pages: the league's list (/stats/rim, his pick "1. All ranks", Dec 29 2026) and the lines on a center's own page (his pick "1. Lines", the same day). The numbers and who counts are src/rim.ts; nothing is worked out here.
 * Stories on top, the same shape as With and without and Most changed, from src/rimstories.ts (Daston, Dec 30 2026: "Rim defense seems primed for adding stories at the top like the other stat pages Deanna liked"); the list is under them.
 * The columns are named under two headings, so each one says whose it is without a tap ("The league table titles aren't clear tho, need to be updated, and make sure matches styling in other stats pages", his words). The rows are Best players' (src/statspage.ts).
 */
import { MARK_CSS, placeMark } from "./charts";
import type { Env } from "./ingest";
import { playerHref } from "./links";
import { heroColors, poster, standing } from "./playerart";
import { day, typo } from "./posterpage";
import { readRim, RIM_KEYS, type Rim, type RimKey, type RimMan } from "./rim";
import { rimStories, type RimStory } from "./rimstories";
import { STORY_PAGE_CSS } from "./changetable";
import { teamNick } from "./rows";
import { shortNames } from "./shortnames";
import { nameTap, RIM_NAMES } from "./statnames";
import { back, emptyPage, goRows, nav, page, tapNote } from "./ui";

const TITLE = "Rim defense";
/** The two headings over the columns, each column's name, and the line over the list once it is sorted by it. */
const GROUPS: [string, RimKey[]][] = [["Opponents at the rim", ["pts", "att", "fg"]], ["His own", ["blk", "foul"]]];
const HEAD: Record<RimKey, string> = { pts: "Points", att: "Shots", fg: "FG%", blk: "Blocks", foul: "Fouls" };
const SORTED: Record<RimKey, string> = {
  pts: "Who cuts opponents’ points at the rim the most, compared with when he sits.",
  att: "Who cuts opponents’ shots at the rim the most, compared with when he sits.",
  fg: "Who lowers opponents’ FG% at the rim the most, compared with when he sits.",
  blk: "Who blocks the largest share of opponents’ shots at the rim.",
  foul: "Who commits the fewest shooting fouls at the rim, per 75 possessions.",
};
const orderOf = (men: RimMan[], k: RimKey) => men.map((_, i) => i).sort((a, b) => men[a].place[k] - men[b].place[k] || men[a].place.pts - men[b].place.pts);

function lead(s: RimStory, n: number): string {
  const m = s.man, c = heroColors(m.team), him = standing(m.pid, c.jersey, 190), r = Math.round;
  const more = `The biggest drop of ${n} centers.${m.place.blk === 1 ? ` He also blocks the most shots there, ${r(m.blk)}%.` : ""}`;
  return `<a class="ld${him ? "" : " no"}" href="${playerHref(m.espn)}" style="background:${c.back};color:${c.ink}"><b class="lh">${typo(s.title)}</b><span class="lt"><span class="ln"><span><b class="bg">${r(m.on.pts)}</b><small>opponents’ points at the rim with him on the floor</small></span><span><b>${r(m.off.pts)}</b><small>without him</small></span></span><small>${more}</small></span>${him ? `<span class="lp">${him}</span>` : ""}</a>`;
}
const story = (s: RimStory) => `<a class="sr" href="${playerHref(s.man.espn)}"><span class="fc">${poster({ pid: s.man.pid, team: s.man.team }, 56, true, true)}</span><span><b>${typo(s.title)}</b><small>${typo(s.under)}</small></span></a>`;
export function rimList(d: Rim, nickOf: (team: string) => string): string {
  const men = d.men, told = rimStories(men), short = shortNames(men.map((m) => m.name)), n = men.length;
  const row = (i: number) => { const m = men[i]; return `<li data-o="${RIM_KEYS.map((k) => m.place[k]).join()}"><a href="${playerHref(m.espn)}">${poster({ pid: m.pid, team: m.team }, 36, true, true)}<span><b>${typo(short.get(m.name) ?? m.name)}</b><small>${typo(nickOf(m.team))}</small></span>${RIM_KEYS.map((k) => placeMark(m.place[k], n)).join("")}</a></li>`; };
  return `<h1>${TITLE}</h1>${tapNote(`Last season and this one, through ${day(d.through)}`, TITLE, "Which centers protect the basket, and how. Points and shots are per 100 possessions, about a full game.")}${told.map((s, i) => (i || s.lesson !== "best" ? story(s) : lead(s, n))).join("")}
<h2 class="t2">Every center</h2><p class="sub">Ranks among ${n} centers. #1 is the best defense.</p>
<div class="rg">${GROUPS.map(([t, k]) => `<b style="--n:${k.length}">${t}</b>`).join("")}</div><div class="rs" id="rs" role="group" aria-label="Sort by">${RIM_KEYS.map((k, i) => `<button type="button" aria-pressed="${!i}" data-w="${SORTED[k]}">${HEAD[k]}</button>`).join("")}</div>
<p class="rw" id="rw" aria-live="polite">${SORTED.pts}</p><ol class="rl" id="rl">${orderOf(men, "pts").map(row).join("")}</ol>`;
}
export const rimHtml = (d: Rim, nickOf: (team: string) => string): Response => page(TITLE, `${nav("stats")}${back("/stats", "Stats")}${rimList(d, nickOf)}`, { css: STORY_PAGE_CSS + RIM_CSS, script: RIM_JS, about: "Which centers protect the basket, and how" });
export async function rimPage(env: Env, now = new Date()): Promise<Response> {
  const [d, t] = await Promise.all([readRim(env, now), env.STATS_DB?.prepare("SELECT espn_id id, name FROM teams").all<{ id: string; name: string }>()]), by = new Map(t?.results.map((x) => [String(x.id), teamNick(x.name)]));
  return d ? rimHtml(d, (id) => by.get(id) ?? "") : emptyPage(TITLE, `${nav("stats")}<h1>${TITLE}</h1><p class="sub">Not enough games yet to rank the centers.</p>${goRows(["/stats", "Stats"])}`);
}

/** On a center's own page: what it comes to in one sentence, then the four parts, each with its real number and his place. Nothing for anyone who isn't ranked. */
export interface RimHim { man: RimMan; of: number }
export const himIn = (d: Rim | null, espn: string): RimHim | null => { const man = d?.men.find((m) => m.espn === espn); return man ? { man, of: d!.men.length } : null; };
const r0 = Math.round;
export function rimLines(x: RimHim | null): string {
  if (!x) return ""; const m = x.man, by = r0(m.off.pts) - r0(m.on.pts), line = (k: RimKey, real: string) => `<div class="rmi" data-row><span>${nameTap(RIM_NAMES[k])}<small>${real}</small></span>${placeMark(m.place[k], x.of)}</div>`;
  const say = by ? `Opponents score ${Math.abs(by)} ${by > 0 ? "fewer" : "more"} point${Math.abs(by) === 1 ? "" : "s"} at the rim with him on the floor` : "Opponents score as much at the rim with him as without him";
  return `<h2 class="big">${TITLE}</h2><div class="rmd">${placeMark(m.place.pts, x.of)}<div><b>${say}</b><small>Per 100 possessions: ${r0(m.on.pts)} with him, ${r0(m.off.pts)} without him.</small></div></div>${line("att", `${r0(m.on.att)} per 100 possessions, ${r0(m.off.att)} without him`)}${line("fg", `${r0(m.on.fg)}%, ${r0(m.off.fg)}% without him`)}${line("blk", `He blocks ${r0(m.blk)}% of them`)}${line("foul", `${m.foul.toFixed(1)} per 75 possessions`)}${tapNote(`Ranks among ${x.of} centers, last season and this one`, TITLE, "How good his backup is counts too, except in blocks and fouls.")}<p class="me"><a class="er" href="/stats/rim">All ${x.of} centers</a></p>`;
}
export const RIM_LINES_CSS = ".rmd{display:flex;gap:14px;align-items:flex-start;padding:12px 0 14px}.rmd div>b{display:block;font-size:18px;line-height:1.3}.rmd small,.rmi small{display:block;font-size:14px;line-height:1.4;color:var(--mut)}.rmd small{margin-top:4px}.rmi{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:0 0 10px;border-top:1px solid var(--line)}.rmi>span{flex:1;min-width:0}.rmi .nmb{width:100%;font-weight:600;min-height:44px;margin-bottom:-8px}.rmi .pl{margin-top:10px}";
export const RIM_JS = `{const l=document.getElementById("rl"),w=document.getElementById("rw");if(l){const A=[...l.children],b=[...document.getElementById("rs").children];b.forEach((x,i)=>x.addEventListener("click",()=>{b.forEach((y,j)=>y.setAttribute("aria-pressed",String(i===j)));w.textContent=x.dataset.w;const at=(r,k)=>+r.dataset.o.split(",")[k];l.replaceChildren(...A.slice().sort((p,q)=>at(p,i)-at(q,i)||at(p,0)-at(q,0)))}))}}`;
export const RIM_CSS = `${MARK_CSS}.rg,.rs{display:flex;justify-content:flex-end;--w:42px}.rg b{box-sizing:border-box;width:calc(var(--n)*var(--w));padding:0 3px;font-size:14px;line-height:1.2;text-align:center;display:flex;flex-direction:column;justify-content:flex-end}.rg b:first-child{width:calc(var(--n)*var(--w) + 26px);white-space:nowrap;letter-spacing:-.02em}.rg b:after{content:"";height:2px;background:var(--line);margin-top:6px}
.rs button{all:unset;box-sizing:border-box;white-space:nowrap;width:var(--w);height:44px;text-align:center;font-size:14px;color:var(--mut);letter-spacing:-.03em;cursor:pointer;touch-action:manipulation}.rs button[aria-pressed=true]{color:var(--fg);font-weight:700;text-decoration:underline;text-underline-offset:4px}.rs button:focus-visible{outline:2px solid var(--fg)}main .rw{font-size:14px;line-height:1.4;min-height:40px;margin:4px 0 8px;color:var(--fg)}
.rl{list-style:none;margin:0;padding:0}.rl li{border-top:1px solid var(--line)}.rl a{display:flex;align-items:center;min-height:58px;padding:8px 0;box-sizing:border-box;text-decoration:none;color:var(--fg)}.rl a:active{opacity:.55}.rl svg{flex:none;margin-right:7px}.rl span{flex:1;min-width:0}.rl span b{display:block;font-size:16px;font-weight:600;line-height:1.25}.rl small{display:block;font-size:14px;line-height:1.25;color:var(--mut)}.rl .pl:not(svg){width:39px;min-width:39px;margin-left:3px;padding:6px 0;font-size:16px;line-height:1.1}
@media(max-width:374px){.rl svg{display:none}.rg,.rs{--w:40px}.rs button{letter-spacing:-.06em}.rl .pl:not(svg){width:37px;min-width:37px;font-size:14px}.rl span b{font-size:14px}}`;
