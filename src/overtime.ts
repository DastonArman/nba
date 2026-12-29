/**
 * The last part of a player's page and of a team's page: every season as a table, then one stat at a time through this season's games.
 * His picks (Dec 28 and 29 2026): "Tables for each season, but one stat for by game this season", and "2 with an option to show absolute value instead in a selector
 * not too annoying looking and 3". So the table shows one kind of number at a time, and the stats to pick from sit in one row that slides.
 * It works nothing out: the numbers come from stats/src/seasonmarks.ts, the games from src/gamelog.ts.
 */
import { trendChart, TREND_OVER, type Trend } from "./charts";
import { esc } from "./ui";

export interface Cell { /** its mark, ready drawn, or "" when it can't be ranked */ mark: string; /** the plain number with its unit */ val: string }
export interface Season { /** 2026-27 */ y: string; gp: number; cells: (Cell | null)[] }
/** Seasons shown before he asks for the rest. */
export const FIRST = 6;
/**
 * `kinds`: what the table can show, the one it opens with first. Newest season on top. Both numbers are always in the cell, so switching moves nothing.
 * The seasons stand beside the part that slides, never on top of it, so a mark and its heading are cut by the same edge and nothing overlaps (his "Fix the UI scrolling
 * overlapping issues", Dec 29 2026). It stops on whole columns. The lines between rows belong to the box around both, so they never break.
 */
export function seasonTable(o: { names: string[]; seasons: Season[]; kinds: [string, string] }): string {
  const S = o.seasons, more = S.length > FIRST, old = (j: number) => (j >= FIRST ? ' class="old"' : ""), games = (s: Season) => `${s.gp} ${s.gp === 1 ? "game" : "games"}`; if (!S.length) return "";
  return `<section class="ot"><div class="hd"><h2>By season</h2><div class="ks" role="group" aria-label="What the table shows">${o.kinds.map((k, i) => `<button type="button" data-kind="${i}" aria-pressed="${!i}" data-t="${esc(k)}">${esc(k)}</button>`).join("")}</div></div>${more ? `<button type="button" class="al" aria-expanded="false">All ${S.length} seasons</button>` : ""}
<div class="tb"><div class="ys" aria-hidden="true">${S.map((s, j) => `<div${old(j)}>${esc(s.y.slice(2))}<small>${games(s)}</small></div>`).join("")}</div><div class="sx" tabindex="0" role="region" aria-label="Every season, slides sideways"><table class="ht"><tr><td class="vh">Season</td>${o.names.map((n) => `<th scope="col">${esc(n)}</th>`).join("")}</tr>${S.map((s, j) => `<tr${old(j)}><th scope="row" class="vh">${esc(s.y)}, ${games(s)}</th>${s.cells.map((c) => `<td><div><span class="k0">${c?.mark || "–"}</span><span class="k1">${c ? esc(c.val) : "–"}</span></div></td>`).join("")}</tr>`).join("")}</table></div></div></section>`;
}

export interface GameStat { name: string; /** the mark for his last ten games, or "" */ mark: string; /** "28 points a game" with the number first */ val: string; unit: string; trend: Trend }
/** One stat at a time, game by game, with the average of the last ten. A stat with too few games for a line isn't offered. */
export function gamePicker(stats: GameStat[]): string {
  const S = stats.map((s) => ({ s, chart: trendChart(s.trend) })).filter((x) => x.chart); if (!S.length) return "";
  return `<section class="gp"><h2>This season, game by game</h2>${S.length > 1 ? `<div class="cs" role="group" aria-label="Pick a stat">${S.map(({ s }, i) => `<button type="button" data-stat="${i}" aria-pressed="${!i}">${esc(s.name)}</button>`).join("")}</div>` : ""}<div class="gw">${S.map(({ s, chart }, i) => `<div data-of="${i}"${i ? " hidden" : ""}><p class="rd">${s.mark}<span><b>${esc(s.val)}</b> ${esc(s.unit)}<small>Average of the last ${TREND_OVER}</small></span></p>${chart}</div>`).join("")}</div></section>`;
}

/** Goes after STRIP_CSS and TREND_CSS (src/charts.ts). */
export const OVER_CSS = `.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.ot,.gp{margin-top:32px}.ot h2,.gp h2{margin:0}.hd{display:flex;justify-content:space-between;align-items:center;min-height:44px}
.ks{display:flex;gap:4px}.ks button,.al{all:unset;box-sizing:border-box;min-height:44px;display:flex;align-items:center;padding:0 8px;font-size:15px;color:var(--mut);cursor:pointer}.ks button{display:grid;place-content:center;justify-items:center}.ks button:last-child{padding-right:0}.ks button:after{content:attr(data-t);height:0;overflow:hidden;visibility:hidden;font-weight:700}.ks button[aria-pressed=true]{color:var(--fg);font-weight:700}.ks button:focus-visible,.al:focus-visible,.cs button:focus-visible{outline:2px solid var(--fg);outline-offset:-2px}
.al{padding:0;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:3px;margin-top:-6px}.al[aria-expanded=true]{color:var(--fg)}.ot:not(.all) .old{display:none!important}
.tb{--h:46px;--r:52px;--w:84px;display:flex;margin-right:-18px;background:repeating-linear-gradient(var(--line) 0 1px,transparent 1px var(--r)) 0 var(--h)/100% calc(100% - var(--h)) no-repeat}.ys{flex:none;width:72px;padding-top:var(--h);font-size:15px;font-weight:600;line-height:1.25}.ys div{height:var(--r);box-sizing:border-box;padding-top:8px;white-space:nowrap}.ys small{display:block;font-size:14px;font-weight:400;color:var(--mut)}
.sx{flex:1;min-width:0;overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x mandatory;scrollbar-width:none;position:relative;container-type:inline-size}.sx::-webkit-scrollbar,.cs::-webkit-scrollbar{display:none}.sx.off{-webkit-mask:linear-gradient(90deg,transparent,#000 14px);mask:linear-gradient(90deg,transparent,#000 14px)}
.ht{display:block;width:max-content;font-size:16px;text-align:center;padding-right:calc(var(--c)/2)}.ht{--c:calc(100cqw/3.5)}.ht tbody{display:block}.ht tr{display:flex;height:var(--r);align-items:center}.ht tr:first-child{height:var(--h)}.ht tr>:not(.vh){box-sizing:border-box;flex:none;width:var(--c);padding:0 3px;border:0;scroll-snap-align:start}.ht tr>.vh{position:absolute;padding:0;border:0}.ht th{font-size:14px;font-weight:600;line-height:1.15;color:var(--fg);text-align:center}.ht td div{display:grid;place-items:center}.ht td span{grid-area:1/1;white-space:nowrap}.ht tr>:not(.vh){animation:cut linear both;animation-timeline:view(inline);animation-range:exit 0% exit 22%}@keyframes cut{to{opacity:0}}.ot:not(.k) .k1,.ot.k .k0{visibility:hidden}
@container(max-width:260px){.ht{--c:calc(100cqw/2.5)}}@container(min-width:400px){.ht{--c:calc(100cqw/5.5)}}
.cs{display:flex;gap:8px;overflow-x:auto;margin:10px -18px 0;padding:0 18px;scrollbar-width:none;overscroll-behavior-x:contain}.cs button{all:unset;box-sizing:border-box;flex:none;min-height:44px;padding:0 14px;display:grid;place-items:center;border-radius:22px;background:var(--pale);font-size:15px;font-weight:600;cursor:pointer}.cs button[aria-pressed=true]{background:var(--fg);color:#fff}
.gw{margin-top:16px;display:grid}.gw>div{grid-area:1/1;min-width:0}.gw>[hidden]{display:block;visibility:hidden}.rd{display:flex;align-items:center;gap:12px;margin:0 0 10px;min-height:48px;font-size:17px;line-height:1.3}.rd span b{font-size:20px}.rd small{display:block;font-size:14px;color:var(--mut)}`;
/** Listens on its own buttons only, so it needs nothing from the page. */
export const OVER_JS = `for(const t of document.querySelectorAll(".ot"))t.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;if(b.dataset.kind){const k=b.dataset.kind==="1";t.classList.toggle("k",k);for(const x of t.querySelectorAll("[data-kind]"))x.setAttribute("aria-pressed",String(x===b))}else{const on=t.classList.toggle("all");b.setAttribute("aria-expanded",String(on))}});
for(const x of document.querySelectorAll(".sx"))x.addEventListener("scroll",()=>x.classList.toggle("off",x.scrollLeft>2),{passive:true});
for(const g of document.querySelectorAll(".gp"))g.addEventListener("click",e=>{const b=e.target.closest("[data-stat]");if(!b)return;for(const x of g.querySelectorAll("[data-stat]"))x.setAttribute("aria-pressed",String(x===b));for(const d of g.querySelectorAll("[data-of]"))d.hidden=d.dataset.of!==b.dataset.stat});`;
