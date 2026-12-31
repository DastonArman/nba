/**
 * Next stars (/stats/next): who is rising and who does less lately as cards you swipe, one of them large, then the top 25: experts' words for ten, a few words for the rest.
 * Daston's picks from mocks, Dec 31 2026: "1. Cards you swipe", "1. Two numbers", "1. Top 10 in full". The rules and numbers are src/young.ts; this file only draws. A name or face opens his page.
 */
import { STORY_PAGE_CSS } from "./changetable";
import type { Env } from "./ingest";
import { savedHurt } from "./hurtlist";
import { playerHref } from "./links";
import { heroColors, poster, standing } from "./playerart";
import { ord, typo } from "./posterpage";
import { back, emptyPage, goRows, nav, page } from "./ui";
import { did, FULL, readYoung, type Man, type Move, type Young } from "./young";

export const TITLE = "Next stars";
const WHAT = { min: "minutes a game", fga: "shots a game", pts: "points a game" } as const, cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const face = (m: Man, size: number) => `<span class="fc">${poster({ pid: m.pid, team: m.team }, size, true, true)}</span>`;
function large(m: Man, v: Move): string {
  const c = heroColors(m.team), him = standing(m.pid, c.jersey, 190), r = Math.round, more = v.stat !== "pts" ? `Points went from ${r(v.pts[1])} to ${r(v.pts[0])} a game.` : v.ast ? `Assists went from ${v.ast[1]} to ${v.ast[0]} a game.` : "";
  return `<a class="ld${him ? "" : " no"}" href="${playerHref(m.espn)}" style="background:${c.back};color:${c.ink}"><b class="lh">${typo(`${m.name} ${did(v)}`)}</b><span class="lt"><span class="ln"><span><b class="bg">${v.now}</b><small>${WHAT[v.stat]}</small></span><span><b>${v.was}</b><small>before</small></span></span>${more ? `<small>${more}</small>` : ""}</span>${him ? `<span class="lp">${him}</span>` : ""}</a>`;
}
function card(m: Man, v: Move): string {
  const c = heroColors(m.team), [first, ...last] = m.name.split(" "), him = standing(m.pid, c.jersey, 120);
  return `<a href="${playerHref(m.espn)}" style="background:${c.back};color:${c.ink}"><small>${typo(m.nick)}</small><b>${typo(first)}<br>${typo(last.join(" "))}</b><small>${cap(did(v))}</small><strong>${v.now}</strong><small>${WHAT[v.stat]},<br>${v.was} before</small>${him ? `<span class="p">${him}</span>` : ""}</a>`;
}
const swipe = (d: Young, moves: Move[]) => { const of = new Map(d.men.map((m) => [m.pid, m])); return moves.length ? `<div class="sw">${moves.flatMap((v) => { const m = of.get(v.pid); return m ? [card(m, v)] : []; }).join("")}</div>` : ""; };
/** Few games so far, or hurt, or a new place: what a reader has to know beside his team. */
export function besides(d: Young, m: Man, hurt: Set<number>, most: number): string {
  const few = m.gp < most / 2 ? `${m.gp} game${m.gp === 1 ? "" : "s"} so far` : "", h = hurt.has(m.pid) ? ["Hurt", few].filter(Boolean).join(", ") : few, was = d.moved[m.pid];
  return [`${m.age}, ${m.nick}${m.rookie ? ", rookie" : ""}`, h, was ? `Was ${ord(was)} a month ago` : ""].filter(Boolean).join(". ");
}
export function renderYoung(d: Young, hurt: Set<number>): string {
  const of = new Map(d.men.map((m) => [m.pid, m])), top = d.up.find((v) => v.pid === d.led[d.led.length - 1]) ?? d.up[0], big = top && of.get(top.pid), most = Math.max(0, ...d.men.map((m) => m.gp));
  const row = (pid: number, i: number) => { const m = of.get(pid)!, w = d.words[pid], n = `<b class="no">${i + 1}</b>`, who = `<span><b>${typo(m.name)}</b><small>${typo(besides(d, m, hurt, most))}</small>`;
    return i < FULL ? `<a class="yf" href="${playerHref(m.espn)}"><span class="yt">${n}${face(m, 48)}${who}</span></span>${w ? `<span class="yw">${typo(w.text)}</span><small>${typo(w.by.join(", "))}</small>` : ""}</a>` : `<a class="sr" href="${playerHref(m.espn)}">${n}${face(m, 48)}${who}${w ? `<small class="ys">${typo(w.short)}</small>` : ""}</span></a>`; };
  return `<h1>${TITLE}</h1><p class="sub">Everyone 23 or under, and every rookie.</p>${big ? `<h2 class="t2">Rising</h2><p class="sub">Last four weeks against the rest of the season.</p>${large(big, top)}${swipe(d, d.up.filter((v) => v !== top))}` : ""}${d.down.length ? `<h2 class="t2">Doing less lately</h2>${big ? "" : `<p class="sub">Last four weeks against the rest of the season.</p>`}${swipe(d, d.down)}` : ""}${d.list.length ? `<h2 class="t2">The top ${d.list.length}</h2><p class="sub">Who could be the best one day. Our order, from the numbers and what experts said in ${d.month}.</p>${d.list.filter((p) => of.has(p)).map(row).join("")}` : ""}`;
}
export const YOUNG_CSS = `${STORY_PAGE_CSS}.sw{display:flex;gap:10px;overflow-x:auto;margin:12px -18px 0;padding:0 18px;scrollbar-width:none;-webkit-overflow-scrolling:touch}.sw::-webkit-scrollbar{display:none}.sw>a{flex:0 0 148px;box-sizing:border-box;border-radius:18px;padding:14px 14px 0;overflow:hidden;display:flex;flex-direction:column;text-decoration:none;touch-action:manipulation}.sw>a:active,.yf:active{opacity:.6}.sw b{white-space:nowrap;letter-spacing:-.02em;font-size:18px;line-height:1.2;margin:4px 0}.sw strong{font-size:28px;line-height:1;margin-top:10px}.sw small{font-size:14px;line-height:1.3}.sw strong+small{margin-top:3px}.sw .p{margin:auto -14px 0;display:flex;justify-content:center;padding-top:8px}.sw .p svg{display:block;margin-bottom:-6px}
.no{width:26px;text-align:center;flex:none}.sr .no,.yt .no{font-size:18px}.sr>span:last-child,.yt>span:last-child{min-width:0}.sr .ys{color:var(--fg)}.yf{display:block;padding:16px 0;border-bottom:1px solid var(--line);color:var(--fg);text-decoration:none}.yt{display:flex;gap:12px;align-items:center}.yt b{display:block;font-size:18px;line-height:1.25}.yf small{display:block;font-size:14px;line-height:1.35;color:var(--mut)}.yw{display:block;margin:10px 0 2px;font-size:16px;line-height:1.4}`;
export const youngHtml = (d: Young, hurt: Set<number>): Response => page(TITLE, `${nav("stats")}${back("/stats", "Stats")}${renderYoung(d, hurt)}`, { css: YOUNG_CSS, about: "The best young players, who is rising, and who could be the best one day" });
export async function youngPage(env: Env, now = new Date()): Promise<Response> {
  const [d, h] = await Promise.all([readYoung(env, now), savedHurt(env)]); return d ? youngHtml(d, new Set((h?.men ?? []).map((m) => m.pid))) : emptyPage(TITLE, `${nav("stats")}<h1>${TITLE}</h1><p class="sub">Not enough games yet to see who is rising.</p>${goRows(["/stats", "Stats"])}`);
}
