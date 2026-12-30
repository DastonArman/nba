/** Who changed most since last season (/stats/changed): the lead story on his team's color, five short ones, then every change (his pick "1. Stories first", Dec 29 2026). It has With and without's shape on purpose; the rules and numbers are src/changed.ts. */
import { TRACKED, readChanged, type Changed, type Shift, type Tracked } from "./changed";
import { changeTable, CHANGE_JS, STORY_PAGE_CSS, TINTED } from "./changetable";
import type { Env } from "./ingest";
import { playerHref } from "./links";
import { heroColors, poster, standing } from "./playerart";
import { day, typo } from "./posterpage";
import { PAIR, TS } from "./statnames";
import { back, emptyPage, goRows, nav, page } from "./ui";

export const TITLE = "Most changed";
const NAME: Record<Tracked, string> = { pts: "Points", ts: TS, load: "Off. load", made: "Shots created" }, UNIT: Record<Tracked, string> = { pts: "", ts: "%", load: "%", made: "" };
const MEANS: Record<Tracked, string> = { pts: PAIR.pts[1], ts: "Short for true shooting: how well he shoots, threes and free throws counted.", load: "Share of the offense that runs through him: shots, set-ups and turnovers.", made: "Good shots he gets for teammates in a full game, about 36 minutes. An estimate." };
const face = (pid: number, team: string, size: number) => `<span class="fc">${poster({ pid, team }, size, true, true)}</span>`, then = (s: Shift) => `last season${s.from ? ` with the ${s.from}` : ""}`;
/** What the number under a title means, whole. */
export const under = (s: Shift): string => (s.stat === "load" ? `Part of ${s.now}% of his team’s plays when he’s on the floor, ${s.was}% ${then(s)}` : s.stat === "pts" ? `${s.now} points per 75 possessions, ${s.was} ${then(s)}` : `Creates about ${s.now} shots for teammates per 75 possessions, ${s.was} ${then(s)}`);
const LEAD: Record<Shift["stat"], string> = { pts: "points per 75 possessions", load: "of his team’s plays run through him", made: "shots created per 75 possessions" };
function lead(s: Shift): string {
  const c = heroColors(s.team), him = standing(s.pid, c.jersey, 190), rank = s.place && s.place <= 10 ? (s.place === 1 ? "Nobody in the league scores at a higher rate." : `Only ${s.place - 1} player${s.place > 2 ? "s" : ""} in the league score${s.place > 2 ? "" : "s"} at a higher rate.`) : "";
  return `<a class="ld${him ? "" : " no"}" href="${playerHref(s.espn)}" style="background:${c.back};color:${c.ink}"><b class="lh">${typo(s.title)}</b><span class="lt"><span class="ln"><span><b class="bg">${s.now}${UNIT[s.stat]}</b><small>${LEAD[s.stat]}</small></span><span><b>${s.was}${UNIT[s.stat]}</b><small>${typo(then(s))}</small></span></span>${rank ? `<small>${rank}</small>` : ""}</span>${him ? `<span class="lp">${him}</span>` : ""}</a>`;
}
const row = (s: Shift) => `<a class="sr" href="${playerHref(s.espn)}">${face(s.pid, s.team, 56)}<span><b>${typo(s.title)}</b><small>${typo(under(s))}</small></span></a>`;
export function renderChanged(d: Changed): string {
  const [first, ...rest] = d.stories, orders = [["Highest last season first", "Lowest last season first"], ["Highest this season first", "Lowest this season first"], ["Biggest change first, up or down", "Biggest rise first", "Biggest drop first"]];
  const table = changeTable({ tabs: TRACKED.filter((k) => d.all[k]).map((k) => ({ name: NAME[k], means: MEANS[k], unit: UNIT[k], lines: d.all[k]!.map(([i, ...x]) => [i, i, ...x]) })), heads: ["Before", "Now"], orders, men: d.men.map(([espn, pid, name, team]) => ({ href: playerHref(espn), name, face: face(pid, team, 36) })), subs: d.men.map((m) => (m[5] ? `${m[4]}, was ${m[5]}` : m[4])) });
  return `<h1>${TITLE}</h1><p class="sub">Since last season. Players with regular minutes in both${d.through ? `, through ${day(d.through)}` : ""}.</p>${first ? lead(first) + rest.map(row).join("") : ""}
<h2 class="t2">Every change</h2><p class="sub">${d.all.pts[0]?.length > 4 ? `${TINTED} ` : ""}Gray changes could be luck.</p>${table}`;
}
export const changedHtml = (d: Changed): Response => page(TITLE, `${nav("stats")}${back("/stats", "Stats")}${renderChanged(d)}`, { css: STORY_PAGE_CSS, script: CHANGE_JS, about: "Who scores more, does less or runs the offense now" });
export async function changedPage(env: Env, now = new Date()): Promise<Response> {
  const d = await readChanged(env, now); return d ? changedHtml(d) : emptyPage(TITLE, `${nav("stats")}<h1>${TITLE}</h1><p class="sub">Not enough games yet to compare with last season.</p>${goRows(["/stats", "Stats"])}`);
}
